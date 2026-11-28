import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DbService } from './db/db.service';
import { ExperimentsController } from './experiments/experiments.controller';
import { ExperimentsService } from './experiments/experiments.service';
import { ModelsService } from './experiments/models.service';
import { ROOT } from './paths';
import { HermesRunnerService } from './runs/hermes-runner.service';
import { JudgeService } from './scoring/judge.service';
import { DatasetsService } from './datasets/datasets.service';

@Module({
  controllers: [ExperimentsController],
  providers: [DbService, DatasetsService, HermesRunnerService, JudgeService, ExperimentsService, ModelsService],
})
class AppModule {}

async function bootstrap() {
  process.loadEnvFile?.(path.join(ROOT, '.env'));
  const app = await NestFactory.create(AppModule, { logger: ['log', 'warn', 'error'] });
  // Serve the built web app when it exists (npm start). In dev, Vite serves it and proxies /api here.
  const web = path.join(ROOT, 'apps', 'web', 'dist');
  if (fs.existsSync(web)) {
    const express = app.getHttpAdapter().getInstance();
    const serveStatic = require('express').static;
    express.use(serveStatic(web));
    express.get(/^(?!\/api).*/, (_req: unknown, res: { sendFile: (p: string) => void }) => res.sendFile(path.join(web, 'index.html')));
  }
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`Agent Evals API on http://localhost:${port}`);
}
bootstrap();
