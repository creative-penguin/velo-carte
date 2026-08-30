import { randomUUID } from 'node:crypto';

import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';

import { LOGGER, type Logger } from '../logger';

interface RequestWithId extends Request {
  id?: string;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithId>();
    const res = http.getResponse<Response>();

    const requestId = (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
    req.id = requestId;
    res.setHeader('x-request-id', requestId);
    const startedAt = Date.now();

    const logCompletion = (): void => {
      this.logger.info(
        {
          requestId,
          method: req.method,
          url: req.originalUrl,
          status: res.statusCode,
          durationMs: Date.now() - startedAt,
        },
        'request completed',
      );
    };

    return next.handle().pipe(tap({ next: logCompletion, error: logCompletion }));
  }
}
