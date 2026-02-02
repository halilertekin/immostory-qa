# DakDak Web

DakDak'in Next.js (App Router) tabanli web uygulamasi.

## Gereksinimler

- Node.js 20+
- pnpm 9+

## Gelistirme

Root dizinde:

```bash
pnpm dev --filter @dakdak/web
```

Alternatif olarak:

```bash
cd apps/web
pnpm dev
```

Tarayicida `http://localhost:3000` adresini acin.

## Start Script (Standard)

```bash
./start.sh dev            # Development modunda baslat
./start.sh prod           # Production modunda baslat
./start.sh up [mod]       # Docker Compose ile baslat
./start.sh down [mod]     # Docker Compose durdur
./start.sh restart [mod]  # Yeniden baslat
./start.sh logs [mod]     # Loglari goster
./start.sh status         # Durum kontrolu
./start.sh build          # Production build
./start.sh test           # Testleri calistir
./start.sh rebuild        # Cache olmadan rebuild
./start.sh cleanup        # Cache temizligi
./start.sh lint           # ESLint calistir
./start.sh format         # Prettier formatla
```

## Ortam Degiskenleri

Yerel gelistirme icin `apps/web/.env.example` dosyasini kopyalayip
`apps/web/.env.local` olarak olusturun:

```bash
cp apps/web/.env.example apps/web/.env.local
```

- `NEXT_PUBLIC_API_URL`: Backend API adresi (ornegin `http://localhost:3002/api/v1`)
- `NEXT_PUBLIC_APP_URL`: Web uygulamasi base URL (ornegin `http://localhost:3001`)

## Bagimliliklar

- `@dakdak/shared` yerel `packages/shared` uzerinden baglidir.

## Dizin Yapisi

- `src/app/`: App Router sayfalari ve layout'lar
- `src/components/`: UI bilesenleri
- `src/contexts/`: React context'leri
- `src/lib/`: API client vb. yardimci moduller

## Notlar

- Root layout `src/app/layout.tsx` icindedir.
- Legal sayfalar: `/{lang}/terms` ve `/{lang}/privacy` (EN/NL).
- Register akisi, hesap olustururken Terms/Privacy kabulunu zorunlu kilar.
- E2E test ciktisi ve raporlar `.gitignore` ile dislanir.
