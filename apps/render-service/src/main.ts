import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'error', 'warn', 'debug', 'verbose'],
  });

  // Enable validation
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
  }));

  // Enable CORS for internal communication
  app.enableCors({
    origin: ['http://localhost:3234', 'http://localhost:4000'],
    credentials: true,
  });

  const port = process.env.PORT || 4000;
  await app.listen(port);

  console.log(`Render Service is running on: http://localhost:${port}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Max Workers: ${process.env.RENDER_MAX_WORKERS || 4}`);
  console.log(`Max Concurrent Renders: ${process.env.RENDER_MAX_CONCURRENT || 2}`);
}

bootstrap();
