# DakDak Backend

NestJS tabanli API uygulamasi.

## Gereksinimler

- Node.js 20+
- pnpm 9+

## Gelistirme

```bash
pnpm dev
```

## Start Script (Standard)

```bash
./start.sh dev                 # Development modunda baslat
./start.sh prod                # Production modunda baslat
./start.sh up [mod]            # Docker Compose ile baslat
./start.sh down [mod]          # Docker Compose durdur
./start.sh restart [mod]       # Yeniden baslat
./start.sh logs [mod]          # Loglari goster
./start.sh status              # Durum kontrolu
./start.sh build               # Production build
./start.sh test                # Testleri calistir
./start.sh rebuild             # Cache olmadan rebuild
./start.sh cleanup             # Cache temizligi
./start.sh migrate [dev|prod]  # Database migration
./start.sh seed [mod]          # Database seed
```

## Video Job API (URL -> Video)

- `POST /api/v1/jobs/preview` : URL scrape eder, onizleme verisini dondurur (approval akisi)
- `POST /api/v1/jobs/:id/approve` : Onizlemeyi onaylar ve video olusturmayi baslatir
- `POST /api/v1/jobs/:id/cancel` : Pending / awaiting approval durumundaki job'u iptal eder
- `GET /api/v1/jobs/:id` : Job durumu ve delivery URL (signedUrl) dondurur
- `POST /api/v1/jobs` : Legacy akisi (preview/approve yerine)
- `POST /api/v1/jobs/webhooks/update` : Worker callback (HMAC + IP whitelist)

Payload notlari:

- `url` sadece `immoweb.be`, `immoscoop.be`, `zimmo.be` domainlerine izin verir
- `attested` zorunlu (kullanim onayi)
- `duration` 30-60 saniye araliginda

## Auth / Register Notu (Legal Kabul)

Register endpoint'i artik zorunlu olarak sunlari ister:

- `termsAccepted: true`
- `privacyAccepted: true`

DB audit icin `users.terms_accepted_at`, `users.privacy_accepted_at`, `users.terms_version`, `users.privacy_version` alanlari doldurulur.

## Veritabani Migrasyonlari

Drizzle migrations `packages/database/src/migrations/` altindadir.

```bash
# Ornek (DATABASE_URL'yi kendi lokal DB'nize gore ayarlayin)
DATABASE_URL="postgresql://dakdak:dakdak@localhost:5432/dakdak" pnpm --dir packages/database db:migrate
```

## Smoke Test: Immoweb URL -> Preview -> Approve -> MP4

Bu smoke test **gercek scraping + gercek story + TTS + altyazi + ffmpeg render** akisini dogrular ve:

- `video_jobs.metadata.timings` alanlarini
- `jobs/:id` response icindeki `metrics` alanini
- mp4/mp3/srt dosyalarinin olusup olusmadigini

kontrol eder.

Onkosullar:

- Backend calisiyor olmali (`pnpm dev`)
- DB migrate edilmis olmali (yukariya bakiniz)
- Backend process env'lerinde AI anahtarlari olmali (`OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`)
- ElevenLabs ses listesinin cache suresi icin `ELEVENLABS_VOICES_TTL_MS` ayarlanabilir (varsayilan: 600000ms)

Calistirma:

```bash
pnpm smoke:video
```

## Ortam Degiskenleri (MVP Guardrails)

Root `/.env.example` dosyasinda bulunur:

- `DISABLE_VIDEO_RENDERING`
- `JOB_RATE_LIMIT_PER_DAY`
- `JOB_CACHE_HOURS`
- `SIGNED_URL_TTL_HOURS`
- `ASSET_RETENTION_DAYS`
- `SCRAPE_DATA_RETENTION_HOURS`
- `JOB_MIN_DURATION`
- `JOB_MAX_DURATION`
- `JOB_DEFAULT_DURATION`
- `JOB_MAX_IMAGES`

## Bagimliliklar

- `@dakdak/shared` yerel `packages/shared` uzerinden baglidir.
- `@dakdak/database` yerel `packages/database` uzerinden baglidir.

## Dizin Yapisi

- `src/`: Uygulama kodu
- `packages/`: Yerel paylasilan paketler
