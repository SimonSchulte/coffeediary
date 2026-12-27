import {forgetAccess, SessionUser} from './auth';
import {Env} from './env';
import {HttpError, json, readJson} from './http';

interface UserRow {
  email: string;
  name: string | null;
  role: string;
  active: number;
}

const COLUMNS = 'email, name, role, active';

/** `/api/users`: Zugänge verwalten, nur für Admins. Adressen stehen im Body, damit sie nicht in URL-Logs landen. */
export async function handleUsers(
  request: Request,
  env: Env,
  actor: SessionUser,
): Promise<Response> {
  if (actor.role !== 'admin') throw new HttpError(403, 'Nur für Admins');
  if (request.method === 'GET') return json(await listUsers(env));
  if (request.method === 'POST') {
    return json(await inviteUser(env, await readJson(request)), {status: 201});
  }
  if (request.method === 'PATCH')
    return json(await updateUser(env, actor, await readJson(request)));
  throw new HttpError(405, 'Methode nicht erlaubt');
}

async function listUsers(env: Env) {
  const {results} = await env.DB.prepare(
    `SELECT ${COLUMNS} FROM users ORDER BY active DESC, name COLLATE NOCASE, email`,
  ).all<UserRow>();
  return results.map(toJson);
}

async function inviteUser(env: Env, body: Record<string, unknown>) {
  const row = await env.DB.prepare(
    `INSERT INTO users (email, name, role) VALUES (?, ?, ?)
     ON CONFLICT (email) DO NOTHING RETURNING ${COLUMNS}`,
  )
    .bind(readEmail(body), readName(body), 'role' in body ? readRole(body) : 'member')
    .first<UserRow>();
  if (!row) throw new HttpError(409, 'Diese Adresse ist schon eingetragen');
  return toJson(row);
}

async function updateUser(env: Env, actor: SessionUser, body: Record<string, unknown>) {
  const email = readEmail(body);
  const values: Record<string, unknown> = {};
  if ('name' in body) values['name'] = readName(body);
  if ('role' in body) values['role'] = readRole(body);
  if ('active' in body) {
    if (typeof body['active'] !== 'boolean')
      throw new HttpError(400, 'active muss true oder false sein');
    values['active'] = body['active'] ? 1 : 0;
  }
  const columns = Object.keys(values);
  if (columns.length === 0) throw new HttpError(400, 'Keine gültigen Felder');
  if (email === actor.email && ('role' in values || 'active' in values)) {
    throw new HttpError(400, 'Rolle und Zugang kann nur ein anderer Admin ändern');
  }

  // Die Admin-Prüfung steht auch im Statement: Entziehen sich zwei Admins gleichzeitig die Rolle, gewinnt nur einer.
  const row = await env.DB.prepare(
    `UPDATE users SET ${columns.map((c) => `${c} = ?`).join(', ')}
     WHERE email = ? AND EXISTS (
       SELECT 1 FROM users WHERE email = ? AND role = 'admin' AND active = 1
     ) RETURNING ${COLUMNS}`,
  )
    .bind(...Object.values(values), email, actor.email)
    .first<UserRow>();
  forgetAccess(email);
  if (!row) throw new HttpError(404, 'Nicht gefunden');
  return toJson(row);
}

function readEmail(body: Record<string, unknown>): string {
  const email = typeof body['email'] === 'string' ? body['email'].trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Ungültige E-Mail-Adresse');
  }
  return email;
}

function readName(body: Record<string, unknown>): string {
  const name = typeof body['name'] === 'string' ? body['name'].trim() : '';
  if (!name || name.length > 80) throw new HttpError(400, 'Name fehlt oder ist zu lang');
  return name;
}

function readRole(body: Record<string, unknown>): string {
  const role = body['role'];
  if (role !== 'admin' && role !== 'member') throw new HttpError(400, 'Ungültige Rolle');
  return role;
}

function toJson(row: UserRow) {
  return {...row, active: row.active === 1};
}
