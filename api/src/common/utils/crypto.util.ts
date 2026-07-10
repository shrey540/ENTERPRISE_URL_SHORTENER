import { createHash, randomBytes } from 'crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hashIp(ip: string | undefined): string | undefined {
  if (!ip) return undefined;
  return sha256(ip).slice(0, 32);
}

export function generateApiKeyRaw(): { raw: string; prefix: string } {
  const prefix = `usk_${randomBytes(4).toString('hex')}`;
  const secret = randomBytes(24).toString('hex');
  return { raw: `${prefix}_${secret}`, prefix };
}
