import {
  isReservedAlias,
  isValidAliasFormat,
  normalizeAlias,
} from './alias.util';

describe('alias.util', () => {
  it('normalizes aliases to lowercase', () => {
    expect(normalizeAlias('Launch-2026')).toBe('launch-2026');
  });

  it('rejects reserved aliases', () => {
    expect(isReservedAlias('admin')).toBe(true);
    expect(isReservedAlias('launch')).toBe(false);
  });

  it('validates alias format', () => {
    expect(isValidAliasFormat('abc')).toBe(true);
    expect(isValidAliasFormat('launch-2026')).toBe(true);
    expect(isValidAliasFormat('ab')).toBe(false);
    expect(isValidAliasFormat('-bad')).toBe(false);
  });
});
