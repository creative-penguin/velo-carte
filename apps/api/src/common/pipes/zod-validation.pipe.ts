import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';
import type { ZodSchema } from 'zod';

import { ZodValidationException } from './zod-validation.exception';

interface MetatypeWithSchema {
  schema?: ZodSchema;
}

/**
 * Global validation pipe for zod-backed DTOs (see `createZodDto`). Route parameters typed
 * with a plain class or primitive are passed through unchanged, so this is safe to register
 * globally alongside routes that do not use a zod DTO.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const metatype = metadata.metatype as MetatypeWithSchema | undefined;
    if (!metatype?.schema) {
      return value;
    }

    const result = metatype.schema.safeParse(value);
    if (!result.success) {
      throw new ZodValidationException(result.error);
    }
    return result.data;
  }
}
