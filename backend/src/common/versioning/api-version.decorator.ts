import { SetMetadata } from '@nestjs/common';

export const API_VERSION_KEY = 'api_version';
export const API_DEPRECATED_KEY = 'api_deprecated';

/**
 * Decorator to specify API version(s) for a controller or route
 *
 * @example
 * @ApiVersion('1.0')
 * @Controller('users')
 * export class UsersController {}
 *
 * @example
 * @ApiVersion(['1.0', '2.0'])
 * @Get('profile')
 * getProfile() {}
 */
export const ApiVersion = (versions: string | string[]) =>
  SetMetadata(API_VERSION_KEY, Array.isArray(versions) ? versions : [versions]);

/**
 * Decorator to mark an endpoint as deprecated
 *
 * @example
 * @DeprecatedApi('2026-06-01', 'Use /api/v2/users instead')
 * @Get('legacy-profile')
 * getLegacyProfile() {}
 */
export const DeprecatedApi = (sunsetDate: string, alternative?: string) =>
  SetMetadata(API_DEPRECATED_KEY, { sunsetDate, alternative });

/**
 * Decorator to specify minimum supported version
 *
 * @example
 * @MinApiVersion('1.5')
 * @Get('advanced-feature')
 * getAdvancedFeature() {}
 */
export const MinApiVersion = (version: string) =>
  SetMetadata('api_min_version', version);

/**
 * Decorator to specify maximum supported version
 *
 * @example
 * @MaxApiVersion('1.9')
 * @Get('legacy-feature')
 * getLegacyFeature() {}
 */
export const MaxApiVersion = (version: string) =>
  SetMetadata('api_max_version', version);