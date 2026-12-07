import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    private configService: ConfigService,
    private authService: AuthService,
  ) {
    super({
      clientID: configService.get<string>('oauth.googleClientId'),
      clientSecret: configService.get<string>('oauth.googleClientSecret'),
      callbackURL: configService.get<string>('oauth.googleCallbackUrl'),
      scope: ['email', 'profile'],
    });
  }

  async validate(
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): Promise<void> {
    try {
      const { id, emails, photos, name } = profile;
      const email = emails?.[0]?.value;
      const avatarUrl = photos?.[0]?.value;
      const firstName = name?.givenName || '';
      const lastName = name?.familyName || '';

      if (!email) {
        return done(new Error('Google profile missing email'), undefined);
      }

      const result = await this.authService.validateOAuthUser({
        provider: 'google',
        providerId: id,
        email,
        firstName,
        lastName,
        avatarUrl,
        accessToken,
        refreshToken,
      });

      done(null, result);
    } catch (error) {
      done(error as Error, undefined);
    }
  }
}