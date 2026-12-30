import {base64url} from 'jose';
import {SessionUser} from './auth';
import {Env} from './env';
import {HttpError, json, readJson} from './http';
import {sendPush} from './push';
import {ResourceConfig, RESOURCES} from './resources';

/** So lange schaltet der Link eines Admins neue Leute frei. */
const ACCESS_HOURS = 24;
const TOKEN = /^[\w-]{22}$/;
const MAX_PEOPLE = 20;

interface Invitation {
  created_by: string;
  resource: string;
  entryId: number;
  pullId: number;
  coffee: string;
}

/** Spalte in `invitations`, z. B. `espresso_pull_id`. */
const pullColumn = (config: ResourceConfig) => `${config.method}_pull_id`;

/** POST `/api/<resource>/<id>/pulls/<pullId>/invitation`: neuer Link und die Personen, die Push eingeschaltet haben. */
export async function createInvitation(
  env: Env,
  user: SessionUser,
  config: ResourceConfig,
  entryId: number,
  pullId: number,
) {
  const token = base64url.encode(crypto.getRandomValues(new Uint8Array(16)));
  const {pulls} = config;
  // `users` hat keine eigene Nummer; die rowid steht für die Person, damit keine E-Mail-Adresse nach außen geht.
  const [created, people] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare(
      `INSERT INTO invitations (token, created_by, ${pullColumn(config)})
       SELECT ?, ?, id FROM ${pulls.table} WHERE id = ? AND ${pulls.parentKey} = ? RETURNING token`,
    ).bind(token, user.email, pullId, entryId),
    env.DB.prepare(
      `SELECT u.rowid AS id, coalesce(u.name, substr(u.email, 1, instr(u.email, '@') - 1)) AS name
       FROM users u WHERE u.active = 1 AND u.email <> ?
         AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_email = u.email)
       ORDER BY name COLLATE NOCASE`,
    ).bind(user.email),
  ]);
  if (created.results.length === 0) throw new HttpError(404, 'Nicht gefunden');
  return {token, grantsAccess: user.role === 'admin', people: people.results};
}

/** `/api/invitations/<token>[/notify]` */
export async function handleInvitation(
  request: Request,
  env: Env,
  user: SessionUser,
  token: string,
  sub: string | undefined,
): Promise<Response> {
  const invitation = await findInvitation(env, token);
  if (sub === undefined && request.method === 'GET') {
    const {resource, entryId, pullId} = invitation;
    return json({resource, entryId, pullId});
  }
  if (sub === 'notify' && request.method === 'POST') {
    if (invitation.created_by !== user.email) throw new HttpError(403, 'Nicht deine Einladung');
    const emails = await readPeople(env, user, await readJson(request));
    const reached = await sendPush(env, new URL(request.url).origin, emails, {
      title: `${displayName(user)} lädt dich zum Verkosten ein`,
      body: invitation.coffee,
      url: `/einladung/${token}`,
    });
    return json({reached: reached.size});
  }
  throw new HttpError(405, 'Methode nicht erlaubt');
}

/** Sagt allen, die zu diesem Bezug eingeladen haben, dass jemand bewertet hat. */
export async function notifyInviters(
  env: Env,
  origin: string,
  user: SessionUser,
  config: ResourceConfig,
  pullId: number,
): Promise<void> {
  const {results} = await env.DB.prepare(
    `SELECT created_by, max(token) AS token FROM invitations
     WHERE ${pullColumn(config)} = ? AND created_by <> ? GROUP BY created_by`,
  )
    .bind(pullId, user.email)
    .all<{created_by: string; token: string}>();
  if (results.length === 0) return;
  const {coffee} = await findInvitation(env, results[0].token);
  await sendPush(
    env,
    origin,
    results.map((row) => row.created_by),
    {
      title: `${displayName(user)} hat bewertet`,
      body: coffee,
      url: `/einladung/${results[0].token}`,
    },
  );
}

/**
 * Schaltet eine neue Person frei, wenn der Link von einem Admin stammt und noch frisch ist. Bekannte Adressen bleiben
 * unverändert: Wem der Zugang entzogen wurde, den holt kein Link zurück.
 */
export async function redeemInvitation(
  env: Env,
  token: unknown,
  email: string,
  name: unknown,
): Promise<void> {
  if (typeof token !== 'string' || !TOKEN.test(token)) return;
  const displayed = typeof name === 'string' ? name.trim().slice(0, 80) : '';
  await env.DB.prepare(
    `INSERT INTO users (email, name)
     SELECT ?, ? FROM invitations i JOIN users u ON u.email = i.created_by
     WHERE i.token = ? AND u.role = 'admin' AND u.active = 1
       AND i.created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-${ACCESS_HOURS} hours')
     ON CONFLICT (email) DO NOTHING`,
  )
    .bind(email, displayed || email.split('@')[0], token)
    .run();
}

async function findInvitation(env: Env, token: string): Promise<Invitation> {
  const row = TOKEN.test(token)
    ? await env.DB.prepare('SELECT * FROM invitations WHERE token = ?')
        .bind(token)
        .first<Record<string, unknown>>()
    : null;
  const [resource, config] =
    Object.entries(RESOURCES).find(([, c]) => row && row[pullColumn(c)] !== null) ?? [];
  if (!row || !resource || !config) throw new HttpError(404, 'Nicht gefunden');

  const {table, pulls} = config;
  const pullId = Number(row[pullColumn(config)]);
  const pull = await env.DB.prepare(
    `SELECT t.id, c.name FROM ${pulls.table} p JOIN ${table} t ON t.id = p.${pulls.parentKey}
     JOIN coffees c ON c.id = t.coffee_id WHERE p.id = ?`,
  )
    .bind(pullId)
    .first<{id: number; name: string}>();
  if (!pull) throw new HttpError(404, 'Nicht gefunden');
  return {
    created_by: String(row['created_by']),
    resource,
    entryId: pull.id,
    pullId,
    coffee: pull.name,
  };
}

async function readPeople(
  env: Env,
  user: SessionUser,
  body: Record<string, unknown>,
): Promise<string[]> {
  const people = body['people'];
  if (
    !Array.isArray(people) ||
    people.length === 0 ||
    people.length > MAX_PEOPLE ||
    !people.every(Number.isInteger)
  ) {
    throw new HttpError(400, 'Keine gültige Auswahl');
  }
  const {results} = await env.DB.prepare(
    'SELECT email FROM users WHERE email <> ? AND rowid IN (SELECT value FROM json_each(?))',
  )
    .bind(user.email, JSON.stringify(people))
    .all<{email: string}>();
  return results.map((row) => row.email);
}

function displayName(user: SessionUser): string {
  return user.name ?? user.email.split('@')[0];
}
