import pino, { type Logger } from 'pino';

import type { Env } from '../config/env.schema';

export const LOGGER = Symbol('LOGGER');
export type { Logger };

export function createLogger(env: Env): Logger {
  return pino({
    level: env.LOG_LEVEL,
    ...(env.NODE_ENV === 'development'
      ? { transport: { target: 'pino-pretty', options: { colorize: true, singleLine: true } } }
      : {}),
  });
}
