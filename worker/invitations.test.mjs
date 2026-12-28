// Läuft gegen den echten Worker mit lokaler D1. Google und der Push-Dienst sind nachgestellt.
import assert from 'node:assert/strict';
import {createDecipheriv, createECDH, hkdfSync, randomBytes} from 'node:crypto';
import {after, before, beforeEach, test} from 'node:test';
import {exportJWK, generateKeyPair, importJWK, jwtVerify, SignJWT} from 'jose';
import {createTestHarness} from 'wrangler';

const ORIGIN = 'https://coffee.test';
const CLIENT_ID = 'test-client';
const ADMIN = 'admin@example.com';
const MEMBER = 'mia@example.com';
const PULL = '/api/espressos/1/pulls/1';
const SCORES = {aroma: 4, flavor: 4, aftertaste: 4, acidity: 4, sweetness: 4, body: 4, balance: 4};

let server, db, google, jwks, sent, pushStatus;

before(async () => {
  google = await generateKeyPair('RS256');
  jwks = {keys: [{...(await exportJWK(google.publicKey)), kid: 'k', alg: 'RS256'}]};
  // Aufrufe des Workers nach außen laufen über das fetch dieses Prozesses.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (['localhost', '127.0.0.1'].includes(url.hostname)) return realFetch(request);
    if (url.hostname === 'www.googleapis.com') return Response.json(jwks);
    if (url.hostname !== 'fcm.googleapis.com') throw new Error(`Unerwarteter Aufruf: ${url}`);
    sent.push({
      auth: request.headers.get('Authorization'),
      body: Buffer.from(await request.arrayBuffer()),
    });
    return new Response(null, {status: pushStatus});
  };
  server = createTestHarness({
    workers: [
      {
        configPath: './wrangler.jsonc',
        vars: {GOOGLE_CLIENT_ID: CLIENT_ID},
        secrets: {SESSION_SECRET: 'x'.repeat(40), DEV_USER_EMAIL: ''},
      },
    ],
  });
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations('DB');
  db = (await worker.getEnv()).DB;
});

after(() => server?.close());

beforeEach(async () => {
  sent = [];
  pushStatus = 201;
  await db.batch(
    [
      'DELETE FROM users',
      'DELETE FROM coffees',
      "INSERT INTO coffees (id, name) VALUES (1, 'Brazil 60/40')",
      'INSERT INTO espressos (id, coffee_id, grinder_setting) VALUES (1, 1, 10)',
      'INSERT INTO espresso_pulls (id, espresso_id, runtime) VALUES (1, 1, 25)',
      `INSERT INTO users (email, name, role) VALUES ('${ADMIN}', 'Simon', 'admin'), ('${MEMBER}', 'Mia', 'member')`,
    ].map((sql) => db.prepare(sql)),
  );
});

async function login(email, invitation, name = 'Neu Hier') {
  const idToken = await new SignJWT({email, email_verified: true, name})
    .setProtectedHeader({alg: 'RS256', kid: 'k'})
    .setIssuer('https://accounts.google.com')
    .setAudience(CLIENT_ID)
    .setExpirationTime('5m')
    .sign(google.privateKey);
  const response = await call('POST', '/api/auth/google', null, {idToken, invitation});
  return {status: response.status, ...(await response.json())};
}

function call(method, path, token, body) {
  return server.fetch(ORIGIN + path, {
    method,
    headers: token ? {Authorization: `Bearer ${token}`} : {},
    body: body && JSON.stringify(body),
  });
}

async function invite(token, path = PULL) {
  const response = await call('POST', `${path}/invitation`, token);
  assert.equal(response.status, 201);
  return response.json();
}

/** Ein Browser mit eingeschaltetem Push, der seine Nachrichten entschlüsseln kann (RFC 8291). */
async function device(token, id) {
  const ecdh = createECDH('prime256v1');
  const receiver = ecdh.generateKeys();
  const auth = randomBytes(16);
  const endpoint = `https://fcm.googleapis.com/fcm/send/${id}`;
  const keys = {p256dh: receiver.toString('base64url'), auth: auth.toString('base64url')};
  assert.equal((await call('PUT', '/api/push', token, {endpoint, keys})).status, 204);
  return {
    endpoint,
    read(body) {
      const hkdf = (ikm, salt, info, length) => Buffer.from(hkdfSync('sha256', ikm, salt, info, length));
      const salt = body.subarray(0, 16);
      const sender = body.subarray(21, 21 + body[20]);
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), receiver, sender]);
      const ikm = hkdf(ecdh.computeSecret(sender), auth, info, 32);
      const key = hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16);
      const nonce = hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12);
      const cipher = body.subarray(21 + body[20]);
      const decipher = createDecipheriv('aes-128-gcm', key, nonce);
      decipher.setAuthTag(cipher.subarray(-16));
      const plain = Buffer.concat([decipher.update(cipher.subarray(0, -16)), decipher.final()]);
      assert.equal(plain.at(-1), 2);
      return JSON.parse(plain.subarray(0, -1).toString());
    },
  };
}

const waitForPush = async () => {
  for (let i = 0; i < 50 && sent.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
};

test('Link eines Admins schaltet eine neue Person als Mitglied frei und führt zum Bezug', async () => {
  const admin = await login(ADMIN);
  const {token, grantsAccess} = await invite(admin.token);
  assert.equal(grantsAccess, true);
  assert.equal((await login('neu@example.com')).status, 403);

  const guest = await login('neu@example.com', token);
  assert.equal(guest.status, 200);
  assert.deepEqual([guest.user.name, guest.user.role], ['Neu Hier', 'member']);
  const target = await (await call('GET', `/api/invitations/${token}`, guest.token)).json();
  assert.deepEqual(target, {resource: 'espressos', entryId: 1, pullId: 1});
  assert.equal((await call('PUT', `${PULL}/rating`, guest.token, SCORES)).status, 200);
});

test('Nach 24 Stunden schaltet der Link niemanden mehr frei, öffnet aber weiter', async () => {
  const admin = await login(ADMIN);
  const {token} = await invite(admin.token);
  const age = (hours) =>
    db
      .prepare("UPDATE invitations SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)")
      .bind(`-${hours} hours`)
      .run();
  await age(25);
  assert.equal((await login('neu@example.com', token)).status, 403);
  assert.equal((await call('GET', `/api/invitations/${token}`, admin.token)).status, 200);
  await age(23);
  assert.equal((await login('neu@example.com', token)).status, 200);
});

test('Links von Mitgliedern und von früheren Admins schalten niemanden frei', async () => {
  const member = await login(MEMBER);
  const own = await invite(member.token);
  assert.equal(own.grantsAccess, false);
  assert.equal((await login('neu@example.com', own.token)).status, 403);

  const {token} = await invite((await login(ADMIN)).token);
  await db.prepare("UPDATE users SET role = 'member' WHERE email = ?").bind(ADMIN).run();
  assert.equal((await login('neu@example.com', token)).status, 403);
});

test('Entzogener Zugang bleibt entzogen, Rolle und Name bekannter Personen bleiben', async () => {
  const {token} = await invite((await login(ADMIN)).token);
  await db.prepare('UPDATE users SET active = 0 WHERE email = ?').bind(MEMBER).run();
  assert.equal((await login(MEMBER, token)).status, 403);
  assert.deepEqual(
    [(await login(ADMIN, token, 'Anders')).user.role, (await login(ADMIN, token, 'Anders')).user.name],
    ['admin', 'Simon'],
  );
});

test('Falsche Links und fremde Bezüge werden abgewiesen', async () => {
  const {token} = await login(ADMIN);
  for (const bad of ['x', 'A'.repeat(22), {}, "' OR 1=1 --"]) {
    assert.equal((await login('neu@example.com', bad)).status, 403);
  }
  assert.equal((await call('GET', `/api/invitations/${'A'.repeat(22)}`, token)).status, 404);
  assert.equal((await call('POST', '/api/espressos/2/pulls/1/invitation', token)).status, 404);
  assert.equal((await call('POST', `${PULL}/invitation`)).status, 401);
});

test('Gelöschter Kaffee nimmt seine Einladungen mit', async () => {
  const {token: session} = await login(ADMIN);
  const {token} = await invite(session);
  assert.equal((await call('DELETE', '/api/espressos/1', session)).status, 200);
  assert.equal((await call('GET', `/api/invitations/${token}`, session)).status, 404);
  assert.equal((await login('neu@example.com', token)).status, 403);
});

test('Einladung per Push kommt lesbar und mit gültigem Absendernachweis an', async () => {
  const admin = await login(ADMIN);
  const member = await login(MEMBER);
  assert.deepEqual((await invite(admin.token)).people, []);
  const phone = await device(member.token, 'mia');
  const {token, people} = await invite(admin.token);
  assert.deepEqual(people.map((p) => Object.keys(p).sort()), [['id', 'name']]);
  assert.equal(people[0].name, 'Mia');

  const response = await call('POST', `/api/invitations/${token}/notify`, admin.token, {people: [people[0].id]});
  assert.deepEqual(await response.json(), {reached: 1});
  assert.equal(sent.length, 1);
  assert.deepEqual(phone.read(sent[0].body), {
    title: 'Simon lädt dich zum Verkosten ein',
    body: 'Brazil 60/40',
    url: `/einladung/${token}`,
  });

  const [, jwt, k] = sent[0].auth.match(/^vapid t=(.+), k=(.+)$/);
  const {publicKey} = await (await call('GET', '/api/push', member.token)).json();
  assert.equal(k, publicKey);
  const raw = Buffer.from(k, 'base64url');
  const jwk = {kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url')};
  const {payload} = await jwtVerify(jwt, await importJWK(jwk, 'ES256'), {audience: 'https://fcm.googleapis.com'});
  assert.equal(payload.sub, ORIGIN);

  // Nur wer eingeladen hat, darf im Namen der Einladung Nachrichten verschicken.
  assert.equal(
    (await call('POST', `/api/invitations/${token}/notify`, member.token, {people: [people[0].id]})).status,
    403,
  );
});

test('Wer eingeladen hat, erfährt nur von der ersten Bewertung anderer', async () => {
  const admin = await login(ADMIN);
  const member = await login(MEMBER);
  const phone = await device(admin.token, 'simon');
  await invite(admin.token);
  await call('PUT', `${PULL}/rating`, admin.token, SCORES);
  await call('PUT', `${PULL}/rating`, member.token, SCORES);
  await waitForPush();
  await call('PUT', `${PULL}/rating`, member.token, {...SCORES, body: 5});
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(sent.length, 1);
  assert.equal(phone.read(sent[0].body).title, 'Mia hat bewertet');
});

test('Gesperrte Personen bekommen nichts, abgemeldete Geräte werden vergessen', async () => {
  const admin = await login(ADMIN);
  const member = await login(MEMBER);
  await device(member.token, 'mia');
  const {token, people} = await invite(admin.token);
  const notify = async () =>
    (await call('POST', `/api/invitations/${token}/notify`, admin.token, {people: [people[0].id]})).json();

  await db.prepare('UPDATE users SET active = 0 WHERE email = ?').bind(MEMBER).run();
  assert.deepEqual(await notify(), {reached: 0});
  assert.equal(sent.length, 0);

  await db.prepare('UPDATE users SET active = 1 WHERE email = ?').bind(MEMBER).run();
  pushStatus = 500;
  assert.deepEqual(await notify(), {reached: 0});
  assert.equal((await invite(admin.token)).people.length, 1);
  pushStatus = 410;
  assert.deepEqual(await notify(), {reached: 0});
  assert.deepEqual((await invite(admin.token)).people, []);
});

test('Nur bekannte Push-Dienste und gültige Schlüssel; ausschalten geht nur für eigene Geräte', async () => {
  const admin = await login(ADMIN);
  const member = await login(MEMBER);
  const good = await device(member.token, 'mia');
  const keys = {p256dh: Buffer.alloc(65).toString('base64url'), auth: Buffer.alloc(16).toString('base64url')};
  for (const endpoint of [
    'https://example.com/x',
    'http://fcm.googleapis.com/x',
    'https://fcm.googleapis.com.example.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://localhost/x',
    'quatsch',
  ]) {
    assert.equal((await call('PUT', '/api/push', member.token, {endpoint, keys})).status, 400, endpoint);
  }
  const short = {endpoint: good.endpoint, keys: {...keys, auth: 'AA'}};
  assert.equal((await call('PUT', '/api/push', member.token, short)).status, 400);

  await call('DELETE', '/api/push', admin.token, {endpoint: good.endpoint});
  assert.equal((await invite(admin.token)).people.length, 1);
  await call('DELETE', '/api/push', member.token, {endpoint: good.endpoint});
  assert.equal((await invite(admin.token)).people.length, 0);
});
