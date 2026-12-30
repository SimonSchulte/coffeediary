import {base64url, SignJWT} from 'jose';

/** Verschlüsselung (RFC 8291, aes128gcm) und Absendernachweis (VAPID, RFC 8292) für Web Push. */

export interface PushTarget {
  endpoint: string;
  /** Öffentlicher Schlüssel des Browsers, base64url. */
  p256dh: string;
  /** Gemeinsames Geheimnis des Browsers, base64url. */
  auth: string;
}

export interface VapidKeys {
  /** Unkomprimierter Punkt, base64url; der Browser braucht ihn beim Einschalten. */
  publicKey: string;
  privateKey: CryptoKey;
}

const P256 = {name: 'ECDH', namedCurve: 'P-256'} as const;
const RECORD_SIZE = 4096;
/** PKCS#8-Rahmen für einen P-256-Schlüssel ohne öffentlichen Teil; danach folgen die 32 Bytes des Schlüssels. */
const PKCS8_PREFIX = new Uint8Array([
  0x30, 0x41, 0x02, 0x01, 0x00, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a,
  0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x04, 0x27, 0x30, 0x25, 0x02, 0x01, 0x01, 0x04, 0x20,
]);

/** Leitet das Schlüsselpaar fest aus einem Geheimnis ab, damit kein zweites Secret nötig ist. */
export async function deriveVapidKeys(secret: string): Promise<VapidKeys> {
  const scalar = await hkdf(text(secret), text('coffeediary'), text('vapid-p256'), 32);
  const algorithm = {name: 'ECDSA', namedCurve: 'P-256'};
  const extractable = await crypto.subtle.importKey(
    'pkcs8',
    concat(PKCS8_PREFIX, scalar),
    algorithm,
    true,
    ['sign'],
  );
  const jwk = (await crypto.subtle.exportKey('jwk', extractable)) as JsonWebKey;
  const publicKey = concat(
    new Uint8Array([4]),
    base64url.decode(jwk.x!),
    base64url.decode(jwk.y!),
  );
  const privateKey = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['sign']);
  return {publicKey: base64url.encode(publicKey), privateKey};
}

/** Wert des Authorization-Headers für einen Push-Dienst; gilt für alle Geräte bei diesem Dienst. */
export async function vapidHeader(
  keys: VapidKeys,
  audience: string,
  subject: string,
): Promise<string> {
  const token = await new SignJWT({})
    .setProtectedHeader({alg: 'ES256', typ: 'JWT'})
    .setAudience(audience)
    .setSubject(subject)
    .setExpirationTime('12h')
    .sign(keys.privateKey);
  return `vapid t=${token}, k=${keys.publicKey}`;
}

/** Verschlüsselt eine Nachricht so, dass nur der Browser hinter `target` sie lesen kann. */
export async function encrypt(target: PushTarget, message: string): Promise<Uint8Array> {
  const receiverRaw = base64url.decode(target.p256dh);
  const receiver = await crypto.subtle.importKey('raw', receiverRaw, P256, false, []);
  const sender = (await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair;
  const senderRaw = new Uint8Array(
    (await crypto.subtle.exportKey('raw', sender.publicKey)) as ArrayBuffer,
  );
  // Die Workers-Typen nennen das Feld `$public`, die Laufzeit erwartet wie der Standard `public`.
  const ecdh = {name: 'ECDH', public: receiver} as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(ecdh, sender.privateKey, 256));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyInfo = concat(text('WebPush: info\0'), receiverRaw, senderRaw);
  const ikm = await hkdf(shared, base64url.decode(target.auth), keyInfo, 32);
  const contentKey = await hkdf(ikm, salt, text('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, text('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  // Das Byte 2 markiert den letzten (hier einzigen) Abschnitt.
  const plain = concat(text(message), new Uint8Array([2]));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, key, plain),
  );

  const header = new Uint8Array(5);
  new DataView(header.buffer).setUint32(0, RECORD_SIZE);
  header[4] = senderRaw.length;
  return concat(salt, header, senderRaw, cipher);
}

async function hkdf(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  bytes: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const params = {name: 'HKDF', hash: 'SHA-256', salt, info};
  return new Uint8Array(await crypto.subtle.deriveBits(params, key, bytes * 8));
}

function text(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
