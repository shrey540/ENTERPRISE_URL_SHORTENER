import { sha256, generateApiKeyRaw } from './crypto.util';

describe('crypto.util', () => {
  it('hashes deterministically', () => {
    expect(sha256('test')).toBe(sha256('test'));
    expect(sha256('test')).not.toBe(sha256('other'));
  });

  it('generates api keys with prefix', () => {
    const key = generateApiKeyRaw();
    expect(key.raw.startsWith(key.prefix)).toBe(true);
    expect(key.prefix.startsWith('usk_')).toBe(true);
  });
});
