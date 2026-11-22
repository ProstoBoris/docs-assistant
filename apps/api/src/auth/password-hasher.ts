import { Injectable } from '@nestjs/common';
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
) => Promise<Buffer>;

// One of the scrypt settings OWASP recommends: about 32 MiB of memory per
// hash, which keeps brute-forcing expensive without exhausting a small
// container's memory when several people log in at once.
const COST = { N: 2 ** 15, r: 8, p: 3 };
const SALT_BYTES = 16;
const KEY_BYTES = 64;

/**
 * Hashes passwords with scrypt from Node's built-in crypto module.
 * The result stores the cost settings and salt next to the hash,
 * e.g. "scrypt$32768$8$3$<salt>$<hash>", so the settings can be
 * raised later without breaking existing passwords.
 */
@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const { N, r, p } = COST;
    const key = await derive(password, salt, N, r, p, KEY_BYTES);
    return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')]
      .map(String)
      .join('$');
  }

  async verify(password: string, stored: string): Promise<boolean> {
    const [algorithm, N, r, p, salt, key] = stored.split('$');
    if (algorithm !== 'scrypt' || !key) {
      return false;
    }

    const expected = Buffer.from(key, 'base64');
    const actual = await derive(
      password,
      Buffer.from(salt, 'base64'),
      Number(N),
      Number(r),
      Number(p),
      expected.length,
    );
    // Compares in constant time, so response timing reveals nothing.
    return timingSafeEqual(actual, expected);
  }
}

function derive(
  password: string,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
  keyLength: number,
): Promise<Buffer> {
  // NFKC normalization makes visually identical passwords, typed on
  // different keyboards or devices, hash to the same value.
  return scrypt(password.normalize('NFKC'), salt, keyLength, {
    N,
    r,
    p,
    maxmem: 256 * N * r,
  });
}
