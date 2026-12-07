import { registerAs } from '@nestjs/config';

export default registerAs('oauth', () => ({
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleCallbackUrl: `${process.env.APP_URL || 'http://localhost:3001'}/api/v1/auth/oauth/google/callback`,
}));
