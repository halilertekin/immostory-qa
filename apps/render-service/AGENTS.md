# Start Script Standardization - Agent Rules

Bu dokumantasyon, tum projelerde kullanilacak standart `start.sh` script yapisini ve kurallarini tanimlar.

## Genel Kural

**Tum projelerde `start.sh` scripti bulunmali ve asagidaki standart komutlari desteklemelidir.**

## Zorunlu Komutlar (Tum Projeler)

| Komut | Aciklama |
| --- | --- |
| `./start.sh dev` | Development modunda baslat |
| `./start.sh prod` | Production modunda baslat |
| `./start.sh up [mod]` | Docker Compose ile baslat |
| `./start.sh down [mod]` | Docker Compose durdur |
| `./start.sh restart` | Yeniden baslat |
| `./start.sh logs [mod]` | Loglari goster |
| `./start.sh status` | Durum kontrolu |
| `./start.sh build` | Production build |
| `./start.sh test` | Testleri calistir |
| `./start.sh rebuild` | Cache olmadan rebuild |
| `./start.sh cleanup` | Cache temizligi |

## Proje Tipine Gore Ek Komutlar

### NestJS / Backend Projeleri

```bash
./start.sh migrate [dev|prod]   # Database migration
./start.sh seed [mod]           # Database seed
```

### Meteor.js Projeleri

```bash
./start.sh reset               # meteor reset (veritabani temizle)
./start.sh build:css           # Tailwind CSS build
```

### React Native / Mobile Projeleri

```bash
./start.sh ios                 # iOS simulator
./start.sh android             # Android emulator
./start.sh pod                 # Pod install
```

### Next.js / Frontend Projeleri

```bash
./start.sh lint                # ESLint calistir
./start.sh format              # Prettier formatla
```

## Script Yazim Standartlari

### 1. Shebang ve Strict Mode

```bash
#!/usr/bin/env bash
set -euo pipefail
```

### 2. Renkli Log Fonksiyonlari

```bash
GREEN='\\033[0;32m'
YELLOW='\\033[1;33m'
RED='\\033[0;31m'
BLUE='\\033[0;34m'
NC='\\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*" >&2; }
log_step()  { echo -e "${BLUE}[STEP]${NC} $*"; }
```

### 3. Zorunlu Helper Fonksiyonlar

```bash
check_dependencies()   # Bagimlilik kontrolu (node, meteor, pnpm vb.)
check_docker()         # Docker daemon kontrolu
kill_ports()           # Port temizleme
stop_process()         # Process durdurma
load_env()             # Environment dosyasi yukleme
```

### 4. Environment Dosya Yapisi

```
.env                   # Varsayilan (development)
.env.local             # Lokal gelistirme (gitignore'da)
.env.development       # Development (alternatif)
.env.prod              # Production
.env.production        # Production (alternatif)
```

### 5. Docker Compose Dosya Yapisi

```
docker-compose.yml          # Development (varsayilan)
docker-compose.dev.yml      # Development (alternatif)
docker-compose.prod.yml     # Production
docker-compose.test.yml     # Test ortami
```

## Referans Ornekleri

| Proje Tipi | Ornek Lokasyon |
| --- | --- |
| NestJS Backend | `/Users/halil/code/habil/mamapapa.be/backend/start.sh` |
| Meteor.js | `/Users/halil/code/habil/genderreveal/start.sh` |

## Yeni Proje Kurulumu Checklist

- [ ] `start.sh` dosyasi olustur
- [ ] `chmod +x start.sh` ile calistirilabilir yap
- [ ] Zorunlu komutlari implemente et
- [ ] Proje tipine gore ek komutlari ekle
- [ ] README.md'ye komut dokumantasyonu ekle
- [ ] CLAUDE.md/AGENTS.md'yi guncelle
