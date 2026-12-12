import './load-env';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import type { IncomingMessage, ServerResponse } from 'http';
import { AppModule } from './app.module';
import { configureApp } from './app-setup';
import { env } from './config/env';

/**
 * Vercel serverless entry (apps/api/api/index.js). The Nest app is created once per warm
 * function instance and reused for later requests.
 */
let server: Promise<express.Express> | null = null;

async function createServer() {
  const config = env();
  const instance = express();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(instance));
  configureApp(app, config);
  await app.init();
  return instance;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  server ??= createServer().catch((err) => {
    server = null; // let the next request retry a failed cold start
    throw err;
  });
  const app = await server;
  app(req as express.Request, res as express.Response);
}
