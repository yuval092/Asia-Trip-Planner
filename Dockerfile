# syntax=docker/dockerfile:1
# ───────────────────────────────────────────────────────────────────────────
# Asia Backpacking Trip Planner — Multi-stage Dockerfile
#
# Stage 1 (builder): install deps with Bun, build the Next.js standalone output.
# Stage 2 (runner): slim production image; copies the standalone server, ships
#                   the prisma CLI for automatic schema push on startup.
#
# The standalone output bundles server.js + a traced node_modules, so the
# runner image does not need a full `bun install`.
# ───────────────────────────────────────────────────────────────────────────

# ─── Stage 1: Builder ───────────────────────────────────────────────────────
FROM oven/bun:latest AS builder

WORKDIR /app

# Disable Next.js telemetry during the build for cleaner logs.
ENV NEXT_TELEMETRY_DISABLED=1
# Build-time DATABASE_URL — Next.js may evaluate route modules at build time,
# so provide a valid (throwaway) SQLite path. The runtime URL is set in stage 2.
ENV DATABASE_URL="file:/app/db/build.db"

# Install dependencies first (cached layer).
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy all source (respect .dockerignore).
COPY . .

# Generate Prisma client before building (required by Next.js page data collection)
RUN bunx prisma generate

# Build Next.js standalone output.
RUN bun run build

# ─── Stage 2: Runner ────────────────────────────────────────────────────────
FROM oven/bun:latest AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Runtime DB path — /app/db is mounted as a volume in docker-compose.yml for
# persistence across container restarts.
ENV DATABASE_URL="file:/app/db/dev.db"
# Next.js standalone server listens on PORT at HOSTNAME.
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Copy the standalone build output: server.js + traced node_modules + the
# .next/static + public/ that the build script placed inside standalone/.
COPY --from=builder /app/.next/standalone ./

# Copy the prisma schema so `prisma db push` can apply it on startup.
COPY --from=builder /app/prisma ./prisma

# Install the prisma CLI globally so it stays out of the standalone's traced
# node_modules (which would otherwise be overwritten by a fresh install).
RUN bun add -g prisma@^6.11.1

# Create an empty db directory. In docker-compose this is mounted as a named
# volume so SQLite data persists across rebuilds/restarts.
RUN mkdir -p /app/db

EXPOSE 3000

# Push the prisma schema to the SQLite DB (idempotent — no-op if already in
# sync), then start the standalone Next.js server with Bun.
CMD ["sh", "-c", "prisma db push --skip-generate && bun server.js"]
