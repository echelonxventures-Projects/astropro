import { registerAs } from '@nestjs/config';

/** APP_SECRET is required in production: fail fast instead of booting
 *  with a well-known development secret. */
export default registerAs('app', () => {
  const isProd = process.env.NODE_ENV === 'production';
  const appSecret = process.env.APP_SECRET;

  if (isProd && !appSecret) {
    throw new Error('APP_SECRET must be set in production');
  }

  return {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3001', 10),
  appUrl: process.env.APP_URL || 'http://localhost:3001',
  appSecret: appSecret || 'dev-secret-change-in-production',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000').split(','),
  rateLimitTtl: parseInt(process.env.RATE_LIMIT_TTL || '60', 10),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
  logFormat: process.env.LOG_FORMAT || 'json',
  sentryDsn: process.env.SENTRY_DSN || '',
  };
});
