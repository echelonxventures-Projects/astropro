# Backend Dockerfile - Production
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

# Production stage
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

USER nestjs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

CMD ["node", "dist/main.js"]