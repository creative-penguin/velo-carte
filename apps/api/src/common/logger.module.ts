import { Global, Module } from '@nestjs/common';

import type { Env } from '../config/env.schema';
import { ENV } from '../config/env.tokens';

import { LOGGER, createLogger } from './logger';

@Global()
@Module({
  providers: [{ provide: LOGGER, inject: [ENV], useFactory: (env: Env) => createLogger(env) }],
  exports: [LOGGER],
})
export class LoggerModule {}
