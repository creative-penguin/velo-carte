import type { ZodSchema } from 'zod';

/**
 * A class whose static `schema` property a Nest route can use as the `@Body()`/`@Query()`/
 * `@Param()` type. `ZodValidationPipe` looks for this property on `metadata.metatype`.
 */
export interface ZodDto<T = unknown> {
  new (): T;
  schema: ZodSchema<T>;
}

/** Turns a zod schema into a class Nest can use as a DTO type for validation and Swagger. */
export function createZodDto<T>(schema: ZodSchema<T>): ZodDto<T> {
  class AugmentedZodDto {
    static schema = schema;
  }
  return AugmentedZodDto as unknown as ZodDto<T>;
}
