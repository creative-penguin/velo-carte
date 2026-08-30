import { Global, Module } from '@nestjs/common';

import { validateEnv } from './env.schema';
import { ENV } from './env.tokens';

@Global()
@Module({
  // useFactory (not useValue) so validation runs when Nest resolves the provider, not when
  // this module is imported — the latter fires too early for tests that set process.env
  // before compiling the testing module.
  providers: [{ provide: ENV, useFactory: () => validateEnv(process.env) }],
  exports: [ENV],
})
export class ConfigModule {}
