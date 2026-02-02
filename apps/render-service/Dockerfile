# Multi-stage build for Render Service
# Stage 1: Base with dependencies (Debian-based for Remotion compatibility)
FROM node:20-slim AS base

# Install build dependencies for Remotion/FFmpeg
# CRITICAL: Chromium is required for Remotion video rendering
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    make \
    g++ \
    libcairo2-dev \
    libjpeg62-turbo-dev \
    libpango1.0-dev \
    libgif-dev \
    libpixman-1-dev \
    libjpeg-dev \
    libfreetype6-dev \
    libvips-dev \
    libexif-dev \
    # Chromium and Puppeteer dependencies for Remotion
    chromium \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpangocairo-1.0-0 \
    libxshmfence1 \
    fonts-freefont-ttf \
    fonts-noto \
    fonts-noto-cjk \
    ca-certificates \
    wget \
    && rm -rf /var/lib/apt/lists/*

# Do NOT set PUPPETEER_EXECUTABLE_PATH - let Remotion download its own compatible browser
# The system chromium uses old headless mode which is deprecated
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=false

WORKDIR /app

# Stage 2: Dependencies
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN corepack enable pnpm && pnpm install --frozen-lockfile

# Stage 3: Build
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Copy Remotion project (it's in the same directory as Dockerfile)
COPY remotion ./remotion

RUN corepack enable pnpm && pnpm build

# Stage 4: Production
FROM base AS runner

WORKDIR /app

ENV NODE_ENV=production

# Create directories for temporary video files and remotion cache BEFORE copying node_modules
RUN mkdir -p /app/tmp/videos /app/tmp/avatars /app/tmp/audio /app/tmp/assets /tmp/remotion-cache /tmp/webpack-cache && \
    mkdir -p /tmp/webpack-cache && \
    chown -R node:node /app/tmp && \
    chmod -R 777 /app/tmp && \
    chown -R node:node /tmp/remotion-cache && \
    chown -R node:node /tmp/webpack-cache && \
    chmod -R 777 /tmp/webpack-cache && \
    chmod -R 777 /tmp/remotion-cache

# Copy built application - copy node_modules first so we can modify it as root
COPY --from=build /app/node_modules ./node_modules

# Remove .cache and create symlink for webpack cache (must be done as root before USER node)
RUN rm -rf /app/node_modules/.cache && \
    ln -sfn /tmp/webpack-cache /app/node_modules/.cache

# Create .remotion directory with proper permissions
RUN mkdir -p /app/node_modules/.remotion && \
    chmod -R 777 /app/node_modules/.remotion && \
    chown -R node:node /app/node_modules/.remotion

# Now copy the rest with proper ownership
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/remotion ./remotion

# Fix ownership of node_modules (but preserve the symlink)
RUN chown -R node:node /app/node_modules

# Set resource limits (recommended)
ENV REMOTION_CONCURRENCY=2
ENV REMOTION_MAX_MEMORY=4096
ENV RENDER_MAX_CONCURRENT=2

# Remotion cache directory (avoid permission issues with node_modules/.remotion)
ENV REMOTION_CACHE_DIR=/tmp/remotion-cache

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=10s --retries=3 --start-period=40s \
    CMD node -e "require('http').get('http://localhost:4000/health', (r) => {if(r.statusCode !== 200) throw new Error('Health check failed')})"

CMD ["node", "dist/main.js"]
