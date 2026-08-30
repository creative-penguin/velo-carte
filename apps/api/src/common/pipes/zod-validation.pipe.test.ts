import type { ArgumentMetadata } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { createZodDto } from '../zod-dto';

import { ZodValidationException } from './zod-validation.exception';
import { ZodValidationPipe } from './zod-validation.pipe';

const sampleSchema = z.object({ q: z.string().min(2) });
const SampleDto = createZodDto(sampleSchema);
const metadata: ArgumentMetadata = { type: 'query', metatype: SampleDto, data: undefined };

describe('ZodValidationPipe', () => {
  it('passes validated, parsed data through', () => {
    const pipe = new ZodValidationPipe();
    expect(pipe.transform({ q: 'paris' }, metadata)).toEqual({ q: 'paris' });
  });

  it('throws ZodValidationException for invalid input', () => {
    const pipe = new ZodValidationPipe();
    expect(() => pipe.transform({ q: 'p' }, metadata)).toThrow(ZodValidationException);
  });

  it('passes non-DTO values through unchanged', () => {
    const pipe = new ZodValidationPipe();
    const passthroughMeta: ArgumentMetadata = { type: 'param', metatype: String, data: 'id' };
    expect(pipe.transform('abc', passthroughMeta)).toBe('abc');
  });
});
