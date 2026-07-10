/** Aliases reserved for platform routes and system integrity (PRD DR). */
export const RESERVED_ALIASES = new Set([
  'api',
  'admin',
  'login',
  'logout',
  'register',
  'health',
  'metrics',
  'static',
  'assets',
  'dashboard',
  'app',
  'support',
  'help',
  'privacy',
  'terms',
  'webhook',
  'webhooks',
  'export',
  'exports',
  'docs',
  'swagger',
  'auth',
  'users',
  'urls',
  'analytics',
]);

export const ALIAS_REGEX = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$|^[a-z0-9]{3,64}$/;

export function normalizeAlias(alias: string): string {
  return alias.trim().toLowerCase();
}

export function isValidAliasFormat(alias: string): boolean {
  const normalized = normalizeAlias(alias);
  if (normalized.length < 3 || normalized.length > 64) {
    return false;
  }
  return ALIAS_REGEX.test(normalized);
}

export function isReservedAlias(alias: string): boolean {
  return RESERVED_ALIASES.has(normalizeAlias(alias));
}
