import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/http-exception.filter';
import type { Env } from './config/env';

/** Middleware and settings shared by the long-running server (main.ts) and the Vercel function (serverless.ts). */
export function configureApp(app: NestExpressApplication, config: Env) {
  app.set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.enableCors({
    origin: config.CORS_ORIGINS.length ? config.CORS_ORIGINS : [config.WEB_URL],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Client', 'X-Device-Id', 'X-Device-Name'],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalFilters(new AllExceptionsFilter());
}
