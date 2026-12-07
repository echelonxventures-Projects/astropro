import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

/**
 * Wraps successful responses in a consistent `{ data: ... }` envelope.
 * Controllers that already return `{ data: ... }` pass through untouched.
 */
@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((body) => {
        if (
          body !== null &&
          typeof body === 'object' &&
          'data' in (body as Record<string, unknown>)
        ) {
          return body;
        }
        return { data: body };
      }),
    );
  }
}