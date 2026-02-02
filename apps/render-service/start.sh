#!/usr/bin/env bash
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*" >&2; }
log_step()  { echo -e "${BLUE}[STEP]${NC} $*"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

DEFAULT_PORT=4000

check_dependencies() {
    log_step "Checking dependencies..."
    if ! command -v node >/dev/null 2>&1; then
        log_error "Node.js is not installed"
        exit 1
    fi
    if ! command -v pnpm >/dev/null 2>&1; then
        log_error "pnpm is not installed"
        exit 1
    fi
    if ! command -v ffmpeg >/dev/null 2>&1; then
        log_warn "FFmpeg is not installed (required for rendering)"
    fi
    log_info "Dependencies check passed"
}

check_docker() {
    if ! command -v docker >/dev/null 2>&1; then
        return 1
    fi
    if ! docker info >/dev/null 2>&1; then
        return 1
    fi
    return 0
}

docker_compose() {
    if docker compose version >/dev/null 2>&1; then
        docker compose "$@"
    else
        docker-compose "$@"
    fi
}

resolve_compose_file() {
    local mode=${1:-dev}
    local candidates=()

    case "$mode" in
        prod|production)
            candidates=(../docker-compose.prod.yml ../docker-compose.production.yml docker-compose.prod.yml docker-compose.production.yml docker-compose.render-service.yml docker-compose.yml)
            ;;
        test)
            candidates=(docker-compose.test.yml docker-compose.render-service.yml docker-compose.yml)
            ;;
        dev|development|"")
            candidates=(docker-compose.dev.yml docker-compose.render-service.yml docker-compose.yml)
            ;;
        *)
            candidates=("docker-compose.${mode}.yml" "docker-compose.${mode}.yaml" docker-compose.render-service.yml docker-compose.yml)
            ;;
    esac

    for file in "${candidates[@]}"; do
        if [ -f "$file" ]; then
            echo "$file"
            return 0
        fi
    done

    return 1
}

kill_ports() {
    local ports=("$@")
    if [ ${#ports[@]} -eq 0 ]; then
        ports=($DEFAULT_PORT)
    fi

    for port in "${ports[@]}"; do
        log_step "Killing processes on port $port..."
        local pids
        pids=$(lsof -ti:"$port" 2>/dev/null || true)
        if [ -n "$pids" ]; then
            echo "$pids" | xargs kill -9 2>/dev/null || true
            log_info "Killed processes on port $port"
            sleep 1
        else
            log_info "No process found on port $port"
        fi
    done
}

stop_process() {
    kill_ports "$@"
}

load_env() {
    local mode=${1:-dev}
    local candidates=()

    if [ -f "$mode" ]; then
        candidates=("$mode")
    else
        case "$mode" in
            prod|production)
                candidates=(.env.prod .env.production .env)
                ;;
            dev|development|"")
                candidates=(.env.local .env.development .env)
                ;;
            *)
                candidates=(".env.${mode}" .env)
                ;;
        esac
    fi

    for file in "${candidates[@]}"; do
        if [ -f "$file" ]; then
            log_info "Loading environment from $file"
            set -a
            source "$file"
            set +a
            return 0
        fi
    done

    log_warn "No environment file found for mode '$mode'"
}

ensure_node_modules() {
    if [ ! -d "node_modules" ]; then
        log_step "Installing dependencies..."
        pnpm install
    fi
}

has_script() {
    local script_name=$1
    node -e "const s=require('./package.json').scripts||{}; process.exit(s['${script_name}']?0:1)"
}

build_project() {
    log_step "Building project..."
    ensure_node_modules
    pnpm run build
    log_info "Build completed"
}

cmd_dev() {
    log_step "Starting development server..."
    kill_ports "$DEFAULT_PORT"
    load_env dev
    check_dependencies
    ensure_node_modules
    log_info "Starting NestJS dev server on port $DEFAULT_PORT..."
    PORT=$DEFAULT_PORT pnpm run start:dev
}

cmd_prod() {
    log_step "Starting production (Docker Compose)..."
    load_env prod
    check_docker || { log_error "Docker is not available"; exit 1; }

    local compose_file
    compose_file=$(resolve_compose_file prod) || {
        log_error "No docker-compose file found for production"
        exit 1
    }

    log_info "Using compose file: $compose_file"
    docker_compose -f "$compose_file" up -d --build
}

cmd_build() {
    log_step "Building project..."
    check_dependencies
    build_project
}

cmd_test() {
    log_step "Running tests..."
    check_dependencies
    ensure_node_modules
    pnpm run test
}

cmd_rebuild() {
    log_step "Rebuilding from scratch..."
    cmd_cleanup
    cmd_build
}

cmd_cleanup() {
    log_step "Cleaning build artifacts..."
    rm -rf dist .turbo node_modules/.cache coverage
    log_info "Cleanup completed"
}

cmd_up() {
    local mode=${1:-dev}
    check_docker || { log_error "Docker is not available"; exit 1; }

    local compose_file
    compose_file=$(resolve_compose_file "$mode") || {
        log_error "No docker-compose file found for mode '$mode'"
        exit 1
    }

    log_step "Starting Docker Compose ($compose_file)..."
    docker_compose -f "$compose_file" up -d --build
}

cmd_down() {
    local mode=${1:-dev}
    check_docker || { log_error "Docker is not available"; exit 1; }

    local compose_file
    compose_file=$(resolve_compose_file "$mode") || {
        log_error "No docker-compose file found for mode '$mode'"
        exit 1
    }

    log_step "Stopping Docker Compose ($compose_file)..."
    docker_compose -f "$compose_file" down
}

cmd_logs() {
    local mode=${1:-dev}
    check_docker || { log_error "Docker is not available"; exit 1; }

    local compose_file
    compose_file=$(resolve_compose_file "$mode") || {
        log_error "No docker-compose file found for mode '$mode'"
        exit 1
    }

    log_step "Showing Docker Compose logs ($compose_file)..."
    docker_compose -f "$compose_file" logs -f
}

cmd_status() {
    log_step "Status"
    if lsof -i:"$DEFAULT_PORT" >/dev/null 2>&1; then
        log_info "Server is listening on port $DEFAULT_PORT"
    else
        log_warn "No process detected on port $DEFAULT_PORT"
    fi

    if check_docker; then
        local compose_file
        if compose_file=$(resolve_compose_file prod 2>/dev/null); then
            log_info "Docker Compose (prod): $compose_file"
            docker_compose -f "$compose_file" ps
        fi
        if compose_file=$(resolve_compose_file dev 2>/dev/null); then
            log_info "Docker Compose (dev): $compose_file"
            docker_compose -f "$compose_file" ps
        fi
        if ! compose_file=$(resolve_compose_file prod 2>/dev/null) && ! compose_file=$(resolve_compose_file dev 2>/dev/null); then
            log_warn "No docker-compose file found for status"
        fi
    else
        log_warn "Docker not available"
    fi
}

cmd_restart() {
    local mode=${1:-dev}
    log_step "Restarting ($mode)..."
    stop_process "$DEFAULT_PORT"
    case "$mode" in
        dev|development|"") cmd_dev ;;
        prod|production) cmd_prod ;;
        *)
            log_error "Unknown restart mode: $mode"
            exit 1
            ;;
    esac
}

cmd_migrate() {
    local mode=${1:-dev}
    log_step "Running migrations ($mode)..."
    load_env "$mode"
    check_dependencies
    ensure_node_modules

    if has_script "db:migrate"; then
        pnpm run db:migrate
    else
        log_error "No db:migrate script configured in package.json"
        exit 1
    fi
}

cmd_seed() {
    local mode=${1:-dev}
    log_step "Running seed ($mode)..."
    load_env "$mode"
    check_dependencies
    ensure_node_modules

    if has_script "db:seed"; then
        pnpm run db:seed
    elif has_script "seed"; then
        pnpm run seed
    else
        log_error "No seed script configured in package.json"
        exit 1
    fi
}

show_help() {
    cat <<'EOL'
Render Service - Start Script

Usage: ./start.sh [command]

Commands:
  dev                Start development server
  prod               Start production server
  up [mod]            Start Docker Compose
  down [mod]          Stop Docker Compose
  restart [mod]       Restart (default: dev)
  logs [mod]          Show Docker Compose logs
  status             Show service status
  build              Build production
  test               Run tests
  rebuild            Rebuild without cache
  cleanup            Clean caches/artifacts
  migrate [dev|prod]  Run database migrations
  seed [mod]          Run database seed
  help               Show this help
EOL
}

main() {
    local command=${1:-dev}
    shift || true

    case "$command" in
        dev) cmd_dev ;;
        prod) cmd_prod ;;
        up) cmd_up "${1:-dev}" ;;
        down) cmd_down "${1:-dev}" ;;
        restart) cmd_restart "${1:-dev}" ;;
        logs) cmd_logs "${1:-dev}" ;;
        status) cmd_status ;;
        build) cmd_build ;;
        test) cmd_test ;;
        rebuild) cmd_rebuild ;;
        cleanup) cmd_cleanup ;;
        migrate) cmd_migrate "${1:-dev}" ;;
        seed) cmd_seed "${1:-dev}" ;;
        help|--help|-h) show_help ;;
        *)
            log_error "Unknown command: $command"
            show_help
            exit 1
            ;;
    esac
}

main "$@"
