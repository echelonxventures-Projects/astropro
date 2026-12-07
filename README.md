# Consultancy Platform (astropro)

A full-stack consultancy platform: NestJS API + Next.js frontend, backed by PostgreSQL and Redis.

## 🏗️ Architecture

- **Frontend**: Next.js 15 (React 19) with TypeScript, TailwindCSS
- **Backend**: NestJS 10 with TypeScript, Prisma ORM
- **Database**: PostgreSQL 16, Redis 7
- **Authentication**: JWT + refresh-token rotation with reuse detection, httpOnly cookies + Bearer support
- **Infrastructure**: Docker Compose (dev + prod overlays), GitHub Actions CI

## 🚀 Quick Start

### Prerequisites
- Node.js 22+
- Docker & Docker Compose
- PostgreSQL 16 (or use Docker)
- Redis 7 (or use Docker)

### Development Setup

```bash
# 1. Install dependencies
make install

# 2. Set up environment variables
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# Edit .env files with your configuration

# 3. Start infrastructure (Postgres + Redis)
docker compose up -d postgres redis

# 4. Run database migrations
make db-migrate

# 5. Seed database (optional)
make db-seed

# 6. Start development servers
make dev
```

### Access Points
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001/api/v1
- **Health Check**: http://localhost:3001/health
- **Prisma Studio**: `make db-studio`

## 📁 Project Structure

```
astropro/
├── backend/            # NestJS API (src/, prisma/, Dockerfile)
├── frontend/           # Next.js app (src/app/, src/components/, Dockerfile)
├── docker-compose.yml          # Development services
├── docker-compose.override.yml # Local traefik proxy overrides
├── docker-compose.prod.yml     # Production overlay (secrets, no exposed ports)
├── Makefile
└── .github/workflows/ci.yml    # CI: typecheck, tests, builds, docker build
```

## 🔧 Available Commands

| Command | Description |
|---------|-------------|
| `make help` | Show all available commands |
| `make install` | Install all dependencies |
| `make dev` | Start postgres/redis + backend/frontend locally |
| `make dev-up` / `make dev-down` | Start/stop all Docker services |
| `make db-migrate` | Run database migrations |
| `make db-seed` | Seed the database |
| `make db-studio` | Open Prisma Studio |
| `make test` | Run all tests |
| `make lint` | Lint all code |
| `make build-backend` / `make build-frontend` | Production builds |
| `make docker-build` / `make docker-build-prod` | Build Docker images |

## 📋 What's Implemented

### Backend
- ✅ JWT auth: register, login, refresh-token rotation with reuse detection, logout with access-token blacklisting (Redis)
- ✅ Failed-login lockout (5 attempts / 30-minute window), 2FA (TOTP)
- ✅ GDPR-style consent recording at registration
- ✅ Users (profile, avatar upload, admin status), Consultants directory, Appointments booking + availability calendar
- ✅ Role-based access control (global JWT guard + roles guard), logging/transform/timeout interceptors
- ✅ 18 unit tests covering the auth service core logic
- ✅ Prisma schema + migrations + seed

### Backend (optional modules — env-gated, no keys = graceful fallback)
- ✅ **Payments** — Stripe + Razorpay intents, webhook reconciliation, refunds with platform-fee split (`STRIPE_SECRET_KEY`, `RAZORPAY_KEY_ID`, `PLATFORM_FEE_PERCENTAGE`)
- ✅ **Documents** — upload with MIME/size limits, AES-256-GCM at-rest encryption (local disk or S3 with SSE), sharing with access levels, audit trail (`DOCUMENTS_*`, `AWS_*`)
- ✅ **AI chat** — persisted sessions/messages, OpenRouter or OpenAI provider, prompts from the database (`OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `AI_*`)
- ✅ **Notifications** — SendGrid email, Twilio SMS, in-app/push channels; missing keys degrade to log-only delivery (`SENDGRID_API_KEY`, `TWILIO_*`)
- ✅ **Admin** — SUPER_ADMIN dashboard: platform counters, revenue aggregates, appointment trends, audit log, verification queue
- ✅ **Websockets** — socket.io `/realtime` namespace, JWT-authenticated handshake, per-user and per-appointment rooms
- ✅ **Search** — Elasticsearch when `ELASTICSEARCH_URL` is set, parameterised Postgres fallback when not; admin reindex endpoint

### Frontend
- ✅ Home, login and register pages wired to the API (cookie sessions), theme provider, route middleware
- ✅ Type-checked and builds clean

## 🚧 Not Yet Implemented

The original design (see ARCHITECTURE.md) covers far more; the following were part of that
vision but are **not built**:

- OAuth (Google) login
- Kubernetes / Terraform deployment automation

## 📖 Documentation

- [Architecture Specification](./ARCHITECTURE.md) - Complete system design
- [API Documentation](./docs/api/openapi.yaml) - OpenAPI spec
- [Database Schema](./docs/database/erd.md) - Entity relationship diagram
- [Deployment Guide](./docs/deployment/guide.md) - Production deployment

## 🧪 Testing

```bash
make test          # all tests
make test-backend  # backend (jest unit tests)
make test-frontend # frontend (jest)
```

## 🚢 Deployment

### Docker Compose
```bash
# Development
make dev-up

# Production (requires .env with real secrets — the stack fails to start otherwise)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

The production overlay (`docker-compose.prod.yml`) uses the multi-stage non-root
Dockerfiles, does not publish Postgres/Redis ports, and runs Prisma migrations as a
one-shot service before the API starts. Required environment variables:
`POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_SECRET`, `APP_URL`, `CORS_ORIGINS`.

### CI
`.github/workflows/ci.yml` runs on push/PR to `main`:
1. Backend: install → prisma generate → `tsc --noEmit` → unit tests → build
2. Frontend: install → build
3. Docker: builds both images

## 🔐 Environment Variables

See `.env.example` files in `backend/` and `frontend/` directories for all required environment variables.

## 📄 License

Proprietary - All rights reserved.
