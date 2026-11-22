import { PasswordHasher } from './password-hasher.js';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('verifies the original password', async () => {
    const hash = await hasher.hash('correct horse battery staple');

    expect(await hasher.verify('correct horse battery staple', hash)).toBe(
      true,
    );
  });

  it('rejects a different password', async () => {
    const hash = await hasher.hash('correct horse battery staple');

    expect(await hasher.verify('correct horse battery stapler', hash)).toBe(
      false,
    );
  });

  it('salts every hash, so equal passwords get different hashes', async () => {
    const first = await hasher.hash('same password');
    const second = await hasher.hash('same password');

    expect(first).not.toBe(second);
  });

  it('stores the algorithm and cost settings with the hash', async () => {
    const hash = await hasher.hash('any password');

    expect(hash).toMatch(/^scrypt\$32768\$8\$3\$[^$]+\$[^$]+$/);
  });

  it('rejects a malformed stored hash', async () => {
    expect(await hasher.verify('any password', 'not-a-hash')).toBe(false);
  });
});
