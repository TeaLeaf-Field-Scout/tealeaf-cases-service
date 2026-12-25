import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

const API_GLOBAL_PREFIX = 'api/v1';
const SWAGGER_PATH = 'docs';
const LISTEN_HOST = '127.0.0.1';
const DEFAULT_PORT = 3004;

/** Bootstraps the NestJS HTTP server with strict DTO validation, CORS, and OpenAPI docs. */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  app.enableCors({
    origin: configService.getOrThrow<string>('webOrigin'),
    credentials: true,
  });

  app.useGlobalFilters(new HttpExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('TeaLeaf Cases API')
    .setDescription('Member 4 — Cases, Diagnosis & Disease Catalog microservice')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(SWAGGER_PATH, app, document);

  app.enableShutdownHooks();

  const port = configService.get<number>('port', DEFAULT_PORT);
  await app.listen(port, LISTEN_HOST);
}

void bootstrap();
