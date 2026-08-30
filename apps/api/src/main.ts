import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { LOGGER, type Logger } from './common/logger';
import { ZodValidationPipe } from './common/pipes/zod-validation.pipe';
import type { Env } from './config/env.schema';
import { ENV } from './config/env.tokens';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const env = app.get<Env>(ENV);
  const logger = app.get<Logger>(LOGGER);

  app.use(helmet());
  app.enableCors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') });
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(app.get(ProblemDetailsFilter));
  app.useGlobalInterceptors(new LoggingInterceptor(logger));

  if (env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Vélo Carte API')
      .setDescription('Backend-for-frontend for the Vélo Carte mobile app.')
      .setVersion(env.API_VERSION)
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('v1/docs', app, document);
  }

  await app.listen(env.PORT);
  logger.info(`API listening on port ${env.PORT} (${env.NODE_ENV})`);
}

void bootstrap();
