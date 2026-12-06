import { createHash, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

export async function hashSecret(value: string): Promise<string> {
  return bcrypt.hash(value, SALT_ROUNDS);
}

export async function verifySecret(value: string, hash: string): Promise<boolean> {
  return bcrypt.compare(value, hash);
}

/**
 * Hash high-entropy tokens (e.g. JWT refresh tokens) with SHA-256 to avoid
 * bcrypt's 72-byte truncation limit.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyTokenHash(token: string, expectedHexHash: string): boolean {
  const actual = Buffer.from(hashToken(token), 'hex');
  const expected = Buffer.from(expectedHexHash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
