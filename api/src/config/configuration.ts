export default () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  appName: process.env.APP_NAME || 'enterprise-url-shortener',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  apiPrefix: process.env.API_PREFIX || 'api/v1',
  logLevel: process.env.LOG_LEVEL || 'info',
  databaseUrl: process.env.DATABASE_URL,
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || '',
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  security: {
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || '12', 10),
  },
  throttle: {
    ttlMs: parseInt(process.env.THROTTLE_TTL_MS || '60000', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
    authLimit: parseInt(process.env.AUTH_THROTTLE_LIMIT || '10', 10),
  },
  shortener: {
    aliasLength: parseInt(process.env.ALIAS_LENGTH || '8', 10),
    maxUrlLength: parseInt(process.env.MAX_URL_LENGTH || '2048', 10),
    softDeleteRetentionDays: parseInt(
      process.env.SOFT_DELETE_RETENTION_DAYS || '30',
      10,
    ),
    cacheTtlSeconds: parseInt(process.env.CACHE_TTL_SECONDS || '300', 10),
  },
  quotas: {
    activeLinks: parseInt(process.env.QUOTA_ACTIVE_LINKS || '1000', 10),
    createsPerDay: parseInt(process.env.QUOTA_CREATES_PER_DAY || '200', 10),
    apiKeys: parseInt(process.env.QUOTA_API_KEYS || '5', 10),
  },
});
