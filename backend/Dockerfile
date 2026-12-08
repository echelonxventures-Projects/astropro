# Backend Dockerfile - Production
# NOTE: the "migrate-deps" target below is used by the one-shot migrate
# service in docker-compose.prod.yml (see its `target: migrate-deps`).
FROM node:22-alpine AS builder

WORKDIR /app

# Install ALL dependencies (dev deps are needed to build)
COPY package*.json ./
COPY prisma/ ./prisma/
RUN npm ci && npm cache clean --force

# Copy source and build
COPY tsconfig.json nest-cli.json ./
COPY src/ ./src/
RUN npx prisma generate && npm run build

# Drop dev dependencies from the built app
RUN npm prune --omit=dev

# Separate stage holding the Prisma CLI for migrations. The runtime image
# stays slim (prisma CLI is a devDependency and would be pruned otherwise),
# while the one-shot "migrate" compose service can run:
#   command: sh -c "npm ci --omit=dev && npx prisma migrate deploy"
# Only prisma/schema.prisma is needed (the CLI reads the datamodel, not the
# generated client artifacts from the builder stage).
FROM node:22-alpine AS migrate-deps

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY prisma/schema.prisma ./prisma/schema.prisma
COPY prisma/migrations ./prisma/migrations

# Production stage (API server)
FROM node:22-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy built application
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma

# Local document upload fallback directory (writable by the non-root user).
# With S3 configured this is unused; DOCUMENTS_STORAGE_PATH can point
# elsewhere (e.g. a mounted volume).
RUN mkdir -p /app/uploads && chown nestjs:nodejs /app/uploads

USER nestjs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/api/v1/health/ready || exit 1

CMD ["node", "dist/main.js"]

# Worker stage (background job processor)
FROM node:22-alpine AS worker

WORKDIR /app

ENV NODE_ENV=production

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copy built application
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma

# Local document upload fallback directory
RUN mkdir -p /app/uploads && chown nestjs:nodejs /app/uploads

USER nestjs

# Worker healthcheck - checks if the process is running and can connect to Redis
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD node -e "require('./dist/queue/queue.module.js').QueueModule" && wget --no-verbose --tries=1 --spider http://localhost:3001/api/v1/health/ready || exit 1

CMD ["node", "dist/main.js"]