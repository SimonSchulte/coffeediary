import {authenticate, loginWithGoogle, logout} from './auth';
import {handleCoffees} from './coffees';
import {Env} from './env';
import {HttpError, json} from './http';
import {handleInvitation} from './invitations';
import {handlePush} from './push';
import {handleResource, RESOURCES} from './resources';
import {handleUsers} from './users';

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return serveApp(request, env, url);
    }

    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: cors ? 204 : 403, headers: cors ?? {}});
    }

    let response: Response;
    try {
      response = await handleApi(request, env, ctx, url.pathname);
    } catch (error) {
      if (error instanceof HttpError) {
        response = json({error: error.message}, {status: error.status});
      } else {
        console.error(error);
        response = json({error: 'Interner Fehler'}, {status: 500});
      }
    }

    if (cors) {
      response = new Response(response.body, response);
      for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
    }
    return response;
  },
} satisfies ExportedHandler<Env>;

/**
 * Kommt nur dran, wenn es keine passende Datei gibt. App-Routen bekommen die Startseite, fehlende Dateien ein 404:
 * Mit dem Fallback von Static Assets käme für ein fehlendes Skript HTML zurück, das der Browser wegen `_headers`
 * ein Jahr lang behalten würde.
 */
function serveApp(request: Request, env: Env, url: URL): Promise<Response> | Response {
  if (/\.[a-z0-9]+$/i.test(url.pathname)) {
    return new Response('Nicht gefunden', {
      status: 404,
      headers: {'Cache-Control': 'no-store'},
    });
  }
  return env.ASSETS.fetch(new Request(new URL('/', url), request));
}

async function handleApi(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  pathname: string,
): Promise<Response> {
  const segments = pathname.split('/').filter(Boolean).slice(1); // ohne "api"

  if (segments[0] === 'auth') {
    if (segments[1] === 'config' && request.method === 'GET') {
      return json({googleClientId: env.GOOGLE_CLIENT_ID});
    }
    if (request.method !== 'POST') throw new HttpError(405, 'Methode nicht erlaubt');
    if (segments[1] === 'google') return loginWithGoogle(request, env);
    if (segments[1] === 'logout') return logout();
    throw new HttpError(404, 'Nicht gefunden');
  }

  // App-Start und Personenverwaltung prüfen Zugang und Rolle immer direkt in der Datenbank.
  const fresh = segments[0] === 'me' || segments[0] === 'users';
  const user = await authenticate(request, env, {fresh});

  if (segments[0] === 'me' && segments.length === 1) {
    return json(user);
  }
  if (segments[0] === 'users' && segments.length === 1) {
    return handleUsers(request, env, user);
  }

  if (segments[0] === 'push' && segments.length === 1) {
    return handlePush(request, env, user);
  }
  if (segments[0] === 'invitations' && segments[1] && segments.length <= 3) {
    return handleInvitation(request, env, user, segments[1], segments[2]);
  }

  if (segments[0] === 'coffees' && segments.length <= 2) {
    return handleCoffees(request, env, parseId(segments[1]));
  }

  const [resource, rawId, sub, rawPullId, pullSub, ...rest] = segments;
  const config = resource ? RESOURCES[resource] : undefined;
  if (!config || rest.length > 0) throw new HttpError(404, 'Nicht gefunden');

  return handleResource(
    request,
    env,
    ctx,
    user,
    config,
    parseId(rawId),
    sub,
    parseId(rawPullId),
    pullSub,
  );
}

function parseId(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Ungültige ID');
  return id;
}

/** CORS nur für explizit erlaubte Origins (z. B. die Capacitor-App); same-origin braucht keine Header. */
function corsHeaders(request: Request, env: Env): Record<string, string> | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  if (!allowed.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
