import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const passwordKeyLength = 64;
const passwordOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, passwordKeyLength, passwordOptions);
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${Buffer.from(key).toString('base64url')}`;
}

export async function verifyPassword(password, encoded) {
  const [algorithm, n, r, p, saltValue, keyValue] = String(encoded || '').split('$');
  if (algorithm !== 'scrypt' || !saltValue || !keyValue) return false;
  const expected = Buffer.from(keyValue, 'base64url');
  if (expected.length !== passwordKeyLength) return false;
  try {
    const actual = Buffer.from(await scrypt(password, Buffer.from(saltValue, 'base64url'), expected.length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
    }));
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

// AES-256-GCM for secrets we must be able to read back (AI provider keys).
// `context` is authenticated, so a row copied to another workspace or provider fails to decrypt.
const secretKeyMaterial = () => String(process.env.AI_KEY_ENCRYPTION_SECRET || '').trim();

export const canEncryptSecrets = () => secretKeyMaterial().length >= 32;

function secretKey() {
  if (!canEncryptSecrets()) throw new Error('AI_KEY_ENCRYPTION_SECRET must be set to at least 32 characters.');
  return Buffer.from(hkdfSync('sha256', secretKeyMaterial(), 'uniflow', 'ai-provider-credentials', 32));
}

export function encryptSecret(value, context) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), body]);
}

export function decryptSecret(payload, context) {
  if (payload[0] !== 1) throw new Error('Unknown secret format.');
  const decipher = createDecipheriv('aes-256-gcm', secretKey(), payload.subarray(1, 13));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(payload.subarray(13, 29));
  return Buffer.concat([decipher.update(payload.subarray(29)), decipher.final()]).toString('utf8');
}
