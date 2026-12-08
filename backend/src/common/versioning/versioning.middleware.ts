import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

/**
 * Versioning Middleware
 *
 * Adds API version headers to all responses for client discovery.
 * This runs before the VersioningGuard and provides headers even for
 * endpoints that don't have version decorators.
 */
@Injectable()
export class VersioningMiddleware implements NestMiddleware {
  private readonly supportedVersions = ['1.0', '1.1', '2.0'];
  private readonly defaultVersion = '1.0';
  private readonly versionHeader = 'Accept-Version';

  use(req: Request, res: Response, next: NextFunction): void {
    // Add version discovery headers to all API responses
    if (req.path.startsWith('/api/')) {
      res.setHeader('X-API-Supported-Versions', this.supportedVersions.join(', '));
      res.setHeader('X-API-Default-Version', this.defaultVersion);
      res.setHeader('X-API-Version-Header', this.versionHeader);
    }

    // Parse and store version early for use in route handlers
    const version = this.extractVersion(req);
    (req as any).apiVersion = version;

    next();
  }

  /**
   * Extract API version from request
   */
  private extractVersion(req: Request): string {
    // 1. Check Accept-Version header
    const headerVersion = req.headers[this.versionHeader.toLowerCase()];
    if (headerVersion) {
      return Array.isArray(headerVersion) ? headerVersion[0] : headerVersion;
    }

    // 2. Check Accept header for media type versioning
    const acceptHeader = req.headers.accept;
    if (acceptHeader) {
      const versionMatch = acceptHeader.match(/application\/vnd\.astropro\.v(\d+(?:\.\d+)?)\+json/);
      if (versionMatch) {
        return versionMatch[1];
      }
    }

    // 3. Extract from URL path
    const urlMatch = req.path.match(/^\/api\/v(\d+(?:\.\d+)?)\//);
    if (urlMatch) {
      return urlMatch[1];
    }

    // 4. Check query parameter
    const queryVersion = req.query.version as string | string[] | undefined;
    if (queryVersion) {
      return Array.isArray(queryVersion) ? queryVersion[0] : queryVersion;
    }

    // 5. Return default
    return this.defaultVersion;
  }
}