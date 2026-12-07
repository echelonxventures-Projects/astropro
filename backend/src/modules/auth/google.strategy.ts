import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';

/**
 * Google OAuth 2.0 strategy.
 *
 * When Google OAuth is not configured (no client ID / callback URL) the module
 * provider below is *not* registered — see AuthModule's `providers` factory.
 * This class is a plain provider then (never instantiated) and the strategy is
 * harmless. When it IS instantiated the constructor below runs with real values.
 */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    private configService: ConfigService,
    private authService: AuthService,
  ) {
    super({
      clientID: configService.get<string>('oauth.googleClientId') || 'unset',
      clientSecret: configService.get<string>('oauth.googleClientSecret') || 'unset',
      callbackURL: configService.get<string>('oauth.googleCallbackUrl') || 'http://localhost/unset',
      scope: ['email', 'profile'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): Promise<void> {
    const { id, name, emails, photos } = profile;
    const user = await this.authService.validateOAuthUser({
      provider: 'google',
      providerId: id,
      email: emails?.[0]?.value || '',
      firstName: name?.givenName || '',
      lastName: name?.familyName || '',
      avatarUrl: photos?.[0]?.value || undefined,
      accessToken,
      refreshToken: refreshToken || undefined,
    });
    done(null, user);
  }
}