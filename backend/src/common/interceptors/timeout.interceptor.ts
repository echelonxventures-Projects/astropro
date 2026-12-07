import {
  CallHandler,
  ExecutionContext,
  Injectable,
  RequestTimeoutException,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

/**
 * Fails requests that take longer than the configured timeout (default 30s)
 * with a 408 instead of leaving the client hanging.
 */
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  constructor(private readonly timeoutMs: number = 30_000) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      timeout(this.timeoutMs),
      catchError((error: unknown) => {
        if (error instanceof TimeoutError) {
          throw new RequestTimeoutException('Request timed out');
        }
        throw error;
      }),
    );
  }
}