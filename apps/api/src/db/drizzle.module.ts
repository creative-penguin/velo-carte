import { Global, Module } from '@nestjs/common';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import type { Env } from '../config/env.schema';
import { ENV } from '../config/env.tokens';

import * as schema from './schema';

export const DRIZZLE = Symbol('DRIZZLE');
export type DrizzleDb = PostgresJsDatabase<typeof schema>;

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE,
      inject: [ENV],
      useFactory: (env: Env): DrizzleDb => drizzle(postgres(env.DATABASE_URL), { schema }),
    },
  ],
  exports: [DRIZZLE],
})
export class DrizzleModule {}
