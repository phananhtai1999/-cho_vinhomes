import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { AppModule } from './app.module';
import { loadAppConfig } from './config/env.config';

async function bootstrap() {
  const config = loadAppConfig();
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const expressApp = app.getHttpAdapter().getInstance() as {
    set: (key: string, val: unknown) => void;
    use: (fn: (req: Request & { id?: string }, res: Response, next: NextFunction) => void) => void;
  };
  expressApp.set('trust proxy', config.trustProxy);
  expressApp.use((req, res, next) => {
    const reqId = (req.headers['x-request-id'] as string | undefined)?.trim() || randomUUID();
    req.id = reqId;
    res.setHeader('x-request-id', reqId);
    next();
  });

  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.enableCors({
    origin: config.corsAllowedOrigins,
    credentials: true,
  });

  app.setGlobalPrefix(config.apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  if (config.enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(`${config.brandName} API`)
      .setDescription('Multi-vendor residential marketplace API (Vietnamese-first, VND integer)')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(config.port);
}

bootstrap();
