import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap() {
  const __runId = 'pre-fix';

  // #region agent log H2
  fetch('http://127.0.0.1:7244/ingest/4d0a9f29-d310-416e-b57a-15dd510579e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: __runId,
      hypothesisId: 'H2',
      location: 'apps/backend/src/main.ts:bootstrap:entry',
      message: 'bootstrap() entry',
      data: {
        nodeEnv: process.env.NODE_ENV ?? null,
        portEnv: process.env.PORT ?? null,
        pid: process.pid,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => { });
  // #endregion

  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'error', 'warn', 'debug', 'verbose'],
  });

  // Ensure graceful shutdown releases the port (important for watch restarts)
  app.enableShutdownHooks();

  // #region agent log H1
  fetch('http://127.0.0.1:7244/ingest/4d0a9f29-d310-416e-b57a-15dd510579e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: __runId,
      hypothesisId: 'H1',
      location: 'apps/backend/src/main.ts:after-create',
      message: 'NestFactory.create() resolved',
      data: { pid: process.pid },
      timestamp: Date.now(),
    }),
  }).catch(() => { });
  // #endregion

  // CORS - Must be before helmet for CORS to work properly
  const isProduction = process.env.NODE_ENV === 'production';
  const corsOrigins = process.env.CORS_ORIGINS?.split(',') || [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3233',
    'http://localhost:8081',
  ];

  // #region agent log H4
  fetch('http://127.0.0.1:7244/ingest/4d0a9f29-d310-416e-b57a-15dd510579e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: __runId,
      hypothesisId: 'H4',
      location: 'apps/backend/src/main.ts:cors',
      message: 'CORS/env computed',
      data: {
        isProduction,
        corsOriginsCount: corsOrigins.length,
        portEnv: process.env.PORT ?? null,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => { });
  // #endregion

  app.enableCors({
    // Development ortamında tüm originlere izin ver (Mobil ve farklı IP'ler için)
    origin: isProduction ? corsOrigins : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Webhook-Signature',
      'X-Webhook-Timestamp',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    preflightContinue: false,
    optionsSuccessStatus: 204,
  });

  // Security - After CORS
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    }),
  );

  // Swagger BEFORE setGlobalPrefix so it registers at /docs (adapter-level, no prefix).
  // Enabled in development or when SWAGGER_ENABLED=true (e.g. QA Docker).
  const swaggerEnabled = !isProduction || process.env.SWAGGER_ENABLED === 'true';
  if (swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('Immostory API')
      .setDescription('Belgian Real Estate Automation Platform API')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('auth', 'Authentication endpoints')
      .addTag('users', 'User management endpoints')
      .addTag('listings', 'Real estate listings endpoints')
      .addTag('videos', 'Video generation endpoints')
      .addTag('workflows', 'n8n workflow integration endpoints')
      .addTag('social', 'Social media publishing endpoints')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document, { useGlobalPrefix: false });
  }

  // Global prefix (API routes under /api, Swagger already registered at /docs)
  app.setGlobalPrefix('api');

  // API Versioning
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global HTTP Request/Response Logging
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Varsayılan portu 3234 olarak ayarla (Web/Mobil ile uyumlu)
  const port = process.env.PORT || 3234;

  // #region agent log H3
  fetch('http://127.0.0.1:7244/ingest/4d0a9f29-d310-416e-b57a-15dd510579e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: __runId,
      hypothesisId: 'H3',
      location: 'apps/backend/src/main.ts:before-listen',
      message: 'About to listen()',
      data: { port: String(port), pid: process.pid },
      timestamp: Date.now(),
    }),
  }).catch(() => { });
  // #endregion

  // 0.0.0.0 üzerinden dinle (Ağ erişimi için)
  await app.listen(port, '0.0.0.0');

  // #region agent log H3
  fetch('http://127.0.0.1:7244/ingest/4d0a9f29-d310-416e-b57a-15dd510579e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: __runId,
      hypothesisId: 'H3',
      location: 'apps/backend/src/main.ts:after-listen',
      message: 'listen() resolved',
      data: { port: String(port), pid: process.pid },
      timestamp: Date.now(),
    }),
  }).catch(() => { });
  // #endregion

  console.log(`🚀 Immostory API running on: http://localhost:${port}/api`);
  if (swaggerEnabled) {
    console.log(`📚 API Documentation: http://localhost:${port}/docs`);
  }
  console.log('✅ SYSTEM READY & LOGGING ACTIVE - LEVEL: VERBOSE');
}

bootstrap().catch((err: unknown) => {
  // Provide a clear, actionable message for the most common dev failure.
  // (This is intentionally console-based so it shows even if Nest logging is confusing.)
  const isAddrInUse =
    (typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 'EADDRINUSE') ||
    (err instanceof Error && err.message.includes('EADDRINUSE'));

  if (isAddrInUse) {
    const port = process.env.PORT || 3234;
    // eslint-disable-next-line no-console
    console.error(
      [
        '',
        '❌ Backend başlatılamadı: PORT zaten kullanımda (EADDRINUSE)',
        `- PORT: ${port}`,
        '- Çözüm: Aynı portu kullanan eski backend prosesini durdur (Ctrl+C) veya PORT değiştir.',
        '- Not: Monorepo’da aynı anda birden fazla backend komutu çalıştırırsan bu hatayı alırsın.',
        '',
      ].join('\n'),
    );
  }

  // #region agent log H3
  fetch('http://127.0.0.1:7244/ingest/4d0a9f29-d310-416e-b57a-15dd510579e5', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: 'debug-session',
      runId: 'pre-fix',
      hypothesisId: 'H3',
      location: 'apps/backend/src/main.ts:bootstrap:catch',
      message: 'bootstrap() threw',
      data: {
        name: err instanceof Error ? err.name : typeof err,
        message: err instanceof Error ? err.message : null,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => { });
  // #endregion

  throw err;
});
