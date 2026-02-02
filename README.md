# Immostory QA Environment

Ayrı QA monorepo ortamı - production'dan izole test environment.

## Yapı

```
immostory-qa/
├── apps/
│   ├── backend/          # NestJS API
│   ├── web/              # Next.js frontend
│   └── render-service/   # Remotion video renderer
├── docker-compose.qa.yml # Docker orchestration
├── .env.example          # Environment template
└── package.json          # Root scripts
```

## Kullanım

```bash
# Ortamı başlat
pnpm dev

# Servisleri durdur
pnpm down

# Logları izle
pnpm logs

# Durumu kontrol et
pnpm ps

# Rebuild (code değişikliği sonrası)
pnpm rebuild

# Tam temizlik (volumes dahil)
pnpm clean
```

## Portlar

| Servis | Port | URL |
|--------|------|-----|
| Web | 3233 | http://localhost:3233 |
| Backend API | 3234 | http://localhost:3234/api/v1 |
| Render Service | 4000 | http://localhost:4000 |
| PostgreSQL | 5433 | localhost:5433 |
| Redis | 6380 | localhost:6380 |
| RabbitMQ | 5673, 15673 | AMQP, Management UI |
| MinIO | 9000, 9001 | API, Console |

## Container Naming

Container'lar `immostory-*` prefix ile çalışır:
- `immostory-backend`
- `immostory-web`
- `immostory-render-service`
- `immostory-postgresql`
- `immostory-redis`
- `immostory-rabbitmq`
- `immostory-minio`

## Environment Variables

`.env.example` dosyasını kopyalayıp düzenleyin:

```bash
cp .env.example .env
```

## Deployment

QA ortamı production'dan tamamen bağımsızdır. Değişiklikler production reposunu etkilemez.
