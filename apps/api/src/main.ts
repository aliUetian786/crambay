import './load-env';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app-setup';
import { env } from './config/env';

async function bootstrap() {
  const config = env(); // fail fast on bad configuration
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app, config);
  app.enableShutdownHooks();

  await app.listen(config.PORT, '0.0.0.0');
  Logger.log(`NoteLoop API running on ${config.API_PUBLIC_URL}/api`, 'Bootstrap');
}

void bootstrap();
