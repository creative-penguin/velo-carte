import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { PROBLEM_BASE_URI, PROBLEM_TYPES, type ProblemDetails } from '@velo/shared';
import type { Response } from 'express';

import { LOGGER, type Logger } from '../logger';
import { ZodValidationException } from '../pipes/zod-validation.exception';

interface MappedException {
  status: number;
  type: string;
  title: string;
  detail?: string;
  errors?: Array<{ path: string; message: string }>;
}

/** Converts every thrown exception into an RFC 9457 `application/problem+json` body. */
@Injectable()
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const mapped = this.mapException(exception);

    if (mapped.status >= 500) {
      this.logger.error({ err: exception }, 'unhandled exception');
    }

    const body: ProblemDetails = {
      type: `${PROBLEM_BASE_URI}${mapped.type}`,
      title: mapped.title,
      status: mapped.status,
      ...(mapped.detail ? { detail: mapped.detail } : {}),
      ...(mapped.errors ? { errors: mapped.errors } : {}),
    };

    response.status(mapped.status).type('application/problem+json').send(JSON.stringify(body));
  }

  private mapException(exception: unknown): MappedException {
    if (exception instanceof ZodValidationException) {
      return {
        status: HttpStatus.BAD_REQUEST,
        type: PROBLEM_TYPES.validationFailed,
        title: 'Validation failed',
        errors: exception.zodError.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const detail =
        typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      return {
        status,
        type: this.typeForStatus(status),
        title: exception.name.replace(/Exception$/, '') || 'Error',
        ...(detail ? { detail: Array.isArray(detail) ? detail.join(', ') : detail } : {}),
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      type: 'internal-error',
      title: 'Internal server error',
    };
  }

  private typeForStatus(status: number): string {
    const known: Record<number, string> = {
      [HttpStatus.BAD_REQUEST]: PROBLEM_TYPES.validationFailed,
      [HttpStatus.UNAUTHORIZED]: PROBLEM_TYPES.unauthorized,
      [HttpStatus.FORBIDDEN]: PROBLEM_TYPES.forbidden,
      [HttpStatus.NOT_FOUND]: PROBLEM_TYPES.notFound,
      [HttpStatus.CONFLICT]: PROBLEM_TYPES.conflict,
      [HttpStatus.TOO_MANY_REQUESTS]: PROBLEM_TYPES.rateLimited,
    };
    return known[status] ?? 'error';
  }
}
