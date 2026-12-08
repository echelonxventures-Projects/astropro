import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import {
  API_VERSION_KEY,
  API_DEPRECATED_KEY,
} from './api-version.decorator';

export interface ApiVersionConfig {
  supportedVersions: string[];
  defaultVersion: string;
  deprecatedVersions: Record<string, { sunsetDate: string; alternative?: string }>;
  versionHeader: string;
  strictMode: boolean;
}

@Injectable()
export class VersioningGuard implements CanActivate {
  private readonly logger = new Logger(VersioningGuard.name);
  private readonly config: ApiVersionConfig;

  constructor(private reflector: Reflector) {
    // Default configuration - in production, this would come from ConfigService
    this.config = {
      supportedVersions: ['1.0', '1.1', '2.0'],
      defaultVersion: '1.0',
      deprecatedVersions: {
        '1.0': {
          sunsetDate: '2026-12-31',
          alternative: '/api/v2/',
        },
      },
      versionHeader: 'Accept-Version',
      strictMode: false,
    };
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const handler = context.getHandler();
    const controller = context.getClass();

    // Get version requirements from decorators
    const endpointVersions = this.reflector.getAllAndOverride<string[]>(API_VERSION_KEY, [
      handler,
      controller,
    ]);

    const minVersion = this.reflector.getAllAndOverride<string>('api_min_version', [
      handler,
      controller,
    ]);

    const maxVersion = this.reflector.getAllAndOverride<string>('api_max_version', [
      handler,
      controller,
    ]);

    // Get deprecation info
    const deprecationInfo = this.reflector.getAllAndOverride<{
      sunsetDate: string;
      alternative?: string;
    }>(API_DEPRECATED_KEY, [handler, controller]);

    // Extract version from request
    const requestedVersion = this.extractVersion(request);

    // Validate version
    const validationResult = this.validateVersion(
      requestedVersion,
      endpointVersions,
      minVersion,
      maxVersion,
    );

    if (!validationResult.valid) {
      this.logger.warn(
        `API version validation failed: ${validationResult.reason} for ${request.method} ${request.path}`,
      );
      throw new HttpException(
        {
          statusCode: HttpStatus.GONE,
          error: 'API Version Not Supported',
          message: validationResult.reason,
          supportedVersions: this.config.supportedVersions,
          requestedVersion,
        },
        HttpStatus.GONE,
      );
    }

    // Add deprecation headers if applicable
    this.addDeprecationHeaders(request, deprecationInfo);

    // Attach version info to request for use in controllers
    (request as any).apiVersion = validationResult.version;
    (request as any).apiVersionDeprecated = !!deprecationInfo;

    return true;
  }

  /**
   * Extract API version from request headers or URL
   */
  private extractVersion(request: Request): string {
    // 1. Check Accept-Version header (custom)
    const headerVersion = request.headers[this.config.versionHeader.toLowerCase()];
    if (headerVersion) {
      return Array.isArray(headerVersion) ? headerVersion[0] : headerVersion;
    }

    // 2. Check Accept header for version (media type versioning)
    const acceptHeader = request.headers.accept;
    if (acceptHeader) {
      const versionMatch = acceptHeader.match(/application\/vnd\.astropro\.v(\d+(?:\.\d+)?)\+json/);
      if (versionMatch) {
        return versionMatch[1];
      }
    }

    // 3. Extract from URL path (/api/v1/, /api/v2/, etc.)
    const urlMatch = request.path.match(/^\/api\/v(\d+(?:\.\d+)?)\//);
    if (urlMatch) {
      return urlMatch[1];
    }

    // 4. Check query parameter (?version=1.0)
    const queryVersion = request.query.version as string | string[] | undefined;
    if (queryVersion) {
      return Array.isArray(queryVersion) ? queryVersion[0] : queryVersion;
    }

    // 5. Return default version
    return this.config.defaultVersion;
  }

  /**
   * Validate requested version against constraints
   */
  private validateVersion(
    requestedVersion: string,
    endpointVersions?: string[],
    minVersion?: string,
    maxVersion?: string,
  ): { valid: boolean; version: string; reason?: string } {
    // Normalize version (ensure it has major.minor)
    const normalizedVersion = this.normalizeVersion(requestedVersion);

    // Check if version is supported
    if (!this.config.supportedVersions.includes(normalizedVersion)) {
      if (this.config.strictMode) {
        return {
          valid: false,
          version: normalizedVersion,
          reason: `API version ${normalizedVersion} is not supported. Supported versions: ${this.config.supportedVersions.join(', ')}`,
        };
      } else {
        // In non-strict mode, fall back to default version
        this.logger.warn(
          `Unsupported version ${normalizedVersion}, falling back to ${this.config.defaultVersion}`,
        );
        return { valid: true, version: this.config.defaultVersion };
      }
    }

    // Check endpoint-specific version constraints
    if (endpointVersions && endpointVersions.length > 0) {
      if (!endpointVersions.includes(normalizedVersion)) {
        return {
          valid: false,
          version: normalizedVersion,
          reason: `Endpoint does not support version ${normalizedVersion}. Supported: ${endpointVersions.join(', ')}`,
        };
      }
    }

    // Check minimum version
    if (minVersion && this.compareVersions(normalizedVersion, minVersion) < 0) {
      return {
        valid: false,
        version: normalizedVersion,
        reason: `Minimum API version required: ${minVersion}`,
      };
    }

    // Check maximum version
    if (maxVersion && this.compareVersions(normalizedVersion, maxVersion) > 0) {
      return {
        valid: false,
        version: normalizedVersion,
        reason: `Maximum API version supported: ${maxVersion}`,
      };
    }

    return { valid: true, version: normalizedVersion };
  }

  /**
   * Add deprecation headers to response
   */
  private addDeprecationHeaders(
    request: Request,
    deprecationInfo?: { sunsetDate: string; alternative?: string },
  ): void {
    // Get response object to set headers
    const response = (request as any).res;
    if (!response) return;

    // Add Sunset header for deprecated endpoints
    if (deprecationInfo) {
      response.setHeader('Sunset', deprecationInfo.sunsetDate);
      response.setHeader('Deprecation', 'true');

      if (deprecationInfo.alternative) {
        response.setHeader('Link', `<${deprecationInfo.alternative}>; rel="successor-version"`);
      }
    }

    // Add version info headers
    response.setHeader('X-API-Version', (request as any).apiVersion || this.config.defaultVersion);
    response.setHeader('X-API-Supported-Versions', this.config.supportedVersions.join(', '));
  }

  /**
   * Compare two semantic versions
   * Returns: -1 if v1 < v2, 0 if v1 == v2, 1 if v1 > v2
   */
  private compareVersions(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    const maxLen = Math.max(parts1.length, parts2.length);

    for (let i = 0; i < maxLen; i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;

      if (p1 < p2) return -1;
      if (p1 > p2) return 1;
    }

    return 0;
  }

  /**
   * Normalize version string to major.minor format
   */
  private normalizeVersion(version: string): string {
    const parts = version.split('.').map(Number);
    if (parts.length === 1) {
      return `${parts[0]}.0`;
    }
    return `${parts[0]}.${parts[1]}`;
  }
}