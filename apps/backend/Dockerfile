# DakDak Backend - Production Dockerfile
# Multi-stage build for NestJS application
# Build context: project root

# Stage 1: Dependencies
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat python3 make g++
ENV PUPPETEER_SKIP_DOWNLOAD=1
WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Copy packages directory (isolated in packages/)
COPY packages ./packages

# Install pnpm and dependencies
RUN npm install -g pnpm@latest && pnpm install --frozen-lockfile

# Stage 2: Builder
FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat python3 make g++
RUN npm install -g pnpm@latest
ENV PUPPETEER_SKIP_DOWNLOAD=1
WORKDIR /app

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages ./packages

# Copy pre-built package dists (built locally to avoid Docker build issues)
COPY packages/shared/dist ./packages/shared/dist
COPY packages/database/dist ./packages/database/dist

# Copy source and config files
COPY src ./src
COPY package.json ./
COPY tsconfig.json ./
COPY tsconfig.base.json ./
COPY tsconfig.build.json ./
COPY nest-cli.json ./

# Build application
RUN pnpm exec -- nest build

# Stage 3: Runner
FROM node:20-alpine AS runner
RUN apk add --no-cache \
  libc6-compat \
  ffmpeg \
  ffmpeg-libs \
  libass \
  chromium \
  nss \
  freetype \
  harfbuzz \
  ca-certificates \
  ttf-freefont \
  bash \
  wget

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3002
ENV PUPPETEER_SKIP_DOWNLOAD=1
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Create non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nestjs

# Copy built application
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./

# Copy packages dist for runtime
COPY --from=builder --chown=nestjs:nodejs /app/packages ./packages

# Create storage directories
RUN mkdir -p /app/storage /app/tmp && chown -R nestjs:nodejs /app/storage /app/tmp

USER nestjs

EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD sh -c 'wget --no-verbose --tries=1 --spider "http://localhost:${PORT:-3234}/api/v1/health" || exit 1'

CMD ["node", "dist/main.js"]
