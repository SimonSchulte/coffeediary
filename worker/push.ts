import {base64url} from 'jose';
import {SessionUser} from './auth';
import {Env} from './env';
import {HttpError, json, readJson} from './http';
import {deriveVapidKeys, encrypt, PushTarget, VapidKeys, vapidHeader} from './webpush';

export interface PushMessage {
  title: string;
  body: string;
  /** Pfad in der App, den ein Tippen auf die Nachricht öffnet. */
  url: string;
}

/**
 * Nur an diese Dienste wird geschickt. Die Adresse kommt vom Browser; ohne die Liste könnte jemand den Worker beliebige
 * Server aufrufen lassen.
 */
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|jmt17\.google\.com|[\w.-]+\.push\.services\.mozilla\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
const MAX_DEVICES_PER_USER = 10;
/** Im Free-Tarif sind je Anfrage 50 ausgehende Aufrufe erlaubt. */
const MAX_DEVICES_PER_MESSAGE = 40;
const TTL_SECONDS = 60 * 60 * 24;
const TIMEOUT_MS = 10_000;

let vapid: {secret: string; keys: Promise<VapidKeys>} | undefined;

function vapidKeys(env: Env): Promise<VapidKeys> {
  if (vapid?.secret !== env.SESSION_SECRET) {
    vapid = {secret: env.SESSION_SECRET, keys: deriveVapidKeys(env.SESSION_SECRET)};
  }
  return vapid.keys;
}

/** `/api/push`: Push-Nachrichten auf diesem Gerät ein- und ausschalten. */
export async function handlePush(
  request: Request,
  env: Env,
  user: SessionUser,
): Promise<Response> {
  if (request.method === 'GET') return json({publicKey: (await vapidKeys(env)).publicKey});
  if (request.method === 'PUT') {
    await subscribe(env, user, readSubscription(await readJson(request)));
    return new Response(null, {status: 204});
  }
  if (request.method === 'DELETE') {
    const {endpoint} = await readJson(request);
    if (typeof endpoint !== 'string') throw new HttpError(400, 'endpoint fehlt');
    await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_email = ?')
      .bind(endpoint, user.email)
      .run();
    return new Response(null, {status: 204});
  }
  throw new HttpError(405, 'Methode nicht erlaubt');
}

async function subscribe(env: Env, user: SessionUser, target: PushTarget): Promise<void> {
  await env.DB.batch([
    // Meldet sich auf dem Gerät jemand anderes an und schaltet Push ein, gehört es dieser Person.
    env.DB.prepare(
      `INSERT INTO push_subscriptions (endpoint, user_email, p256dh, auth) VALUES (?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_email = excluded.user_email, p256dh = excluded.p256dh, auth = excluded.auth`,
    ).bind(target.endpoint, user.email, target.p256dh, target.auth),
    env.DB.prepare(
      `DELETE FROM push_subscriptions WHERE user_email = ?1 AND endpoint NOT IN (
         SELECT endpoint FROM push_subscriptions WHERE user_email = ?1
         ORDER BY created_at DESC, rowid DESC LIMIT ?2)`,
    ).bind(user.email, MAX_DEVICES_PER_USER),
  ]);
}

/**
 * Schickt eine Nachricht an alle Geräte der genannten Personen mit Zugang. Fehler einzelner Geräte werden nur
 * protokolliert; abgemeldete Geräte werden vergessen. Liefert die Adressen der erreichten Personen.
 */
export async function sendPush(
  env: Env,
  origin: string,
  emails: string[],
  message: PushMessage,
): Promise<Set<string>> {
  const reached = new Set<string>();
  if (emails.length === 0) return reached;
  const {results} = await env.DB.prepare(
    `SELECT s.* FROM push_subscriptions s JOIN users u ON u.email = s.user_email
     WHERE u.active = 1 AND s.user_email IN (SELECT value FROM json_each(?))
     ORDER BY s.created_at DESC LIMIT ?`,
  )
    .bind(JSON.stringify(emails), MAX_DEVICES_PER_MESSAGE)
    .all<PushTarget & {user_email: string}>();
  if (results.length === 0) return reached;

  // Apple nimmt als Absender nur https-Adressen an.
  const subject = `https://${new URL(origin).host}`;
  const keys = await vapidKeys(env);
  const headers = new Map<string, Promise<string>>();
  const payload = JSON.stringify(message);
  const gone: string[] = [];

  await Promise.all(
    results.map(async (target) => {
      try {
        const audience = new URL(target.endpoint).origin;
        const authorization = headers.get(audience) ?? vapidHeader(keys, audience, subject);
        headers.set(audience, authorization);
        const response = await fetch(target.endpoint, {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: {
            Authorization: await authorization,
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: String(TTL_SECONDS),
            Urgency: 'high',
          },
          body: await encrypt(target, payload),
        });
        await response.body?.cancel();
        if (response.ok) reached.add(target.user_email);
        else if (response.status === 404 || response.status === 410) gone.push(target.endpoint);
        else console.warn(`Push abgelehnt: ${response.status} von ${audience}`);
      } catch (error) {
        console.warn('Push fehlgeschlagen', error instanceof Error ? error.name : 'unbekannt');
      }
    }),
  );

  if (gone.length > 0) {
    await env.DB.prepare(
      'DELETE FROM push_subscriptions WHERE endpoint IN (SELECT value FROM json_each(?))',
    )
      .bind(JSON.stringify(gone))
      .run();
  }
  return reached;
}

function readSubscription(body: Record<string, unknown>): PushTarget {
  const {endpoint, keys} = body;
  const {p256dh, auth} = (keys && typeof keys === 'object' ? keys : {}) as Record<string, unknown>;
  if (typeof endpoint !== 'string' || endpoint.length > 2000 || !isPushService(endpoint)) {
    throw new HttpError(400, 'Unbekannter Push-Dienst');
  }
  if (typeof p256dh !== 'string' || typeof auth !== 'string') {
    throw new HttpError(400, 'Schlüssel fehlen');
  }
  if (byteLength(p256dh) !== 65 || byteLength(auth) !== 16) {
    throw new HttpError(400, 'Ungültige Schlüssel');
  }
  return {endpoint, p256dh, auth};
}

function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const {protocol, hostname, port} = new URL(endpoint);
  return protocol === 'https:' && port === '' && PUSH_HOSTS.test(hostname);
}

function byteLength(value: string): number {
  try {
    return base64url.decode(value).length;
  } catch {
    return -1;
  }
}
