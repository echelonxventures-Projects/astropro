import { registerAs } from '@nestjs/config';

/**
 * JWT secrets are mandatory in production. Fail fast at boot instead of
 * silently falling back to a well-known development secret that would let
 * anyone forge tokens.
 */
export default registerAs('jwt', () => {
  const isProd = process.env.NODE_ENV === 'production';

  const accessSecret = process.env.JWT_ACCESS_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;

  if (isProd && (!accessSecret || !refreshSecret)) {
    throw new Error(
      'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production',
    );
  }

  return {
    accessSecret: accessSecret || 'dev-access-secret',
    refreshSecret: refreshSecret || 'dev-refresh-secret',
    accessExpiration: process.env.JWT_ACCESS_EXPIRATION || '15m',
    refreshExpiration: process.env.JWT_REFRESH_EXPIRATION || '30d',
    issuer: 'consultancy-platform',
    audience: 'consultancy-platform-users',
  };
});