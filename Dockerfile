# MemoryOS Core — Production Dockerfile
# Bun runtime — no compilation step, runs TypeScript natively.

FROM oven/bun:1-alpine AS base
WORKDIR /app

# Install dependencies
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile --production

# Copy source
COPY src ./src
COPY tsconfig.json ./

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM oven/bun:1-alpine AS runtime

WORKDIR /app

COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/src ./src
COPY --from=base /app/tsconfig.json ./
COPY --from=base /app/package.json ./

# Data directory for SQLite
RUN mkdir -p /data

# Non-root user for security
RUN addgroup -g 1001 -S memoryos && \
    adduser -S memoryos -u 1001 -G memoryos
RUN chown -R memoryos:memoryos /app /data
USER memoryos

EXPOSE 3000

ENV NODE_ENV=production
ENV DATABASE_URL=file:/data/memoryos.db
ENV HOST=0.0.0.0
ENV PORT=3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/v1/health || exit 1

CMD ["bun", "src/index.ts"]
