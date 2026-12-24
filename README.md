# WA Cloud SaaS

Stateless, Dockerized multi-tenant WhatsApp Cloud Gateway SaaS built with **NestJS**, **PostgreSQL + Prisma**, **Redis + BullMQ**, **MinIO / S3-Compatible Object Storage**, **Baileys v7**, and **React + Vite (Nginx)**.

## Clean SaaS Architecture (Stateless Backend Container)

- **Backend (`server/`)**: NestJS 11 (TypeScript), Prisma ORM + PostgreSQL 16, BullMQ + Redis 7, JWT Auth + Role-Based Admin Guard, Swagger OpenAPI (`/api/docs`), User-scoped SSE real-time streams (`/api/events`).
- **WhatsApp Sessions in PostgreSQL**: Baileys auth credentials & Signal keys are stored in PostgreSQL (`whatsapp_auth_states` table) with an in-memory read cache — no `sessions/` disk folder or volume required.
- **Media Storage in S3 / MinIO**: Uploaded images, PDFs, and documents are stored in S3-compatible object storage (`StorageModule` via `@aws-sdk/client-s3`) under per-tenant prefixes (`tenants/{userId}/...`). Runs against **MinIO** in Docker locally, and switches to **Cloudflare R2** or **AWS S3** in production with zero code changes (`.env` only).
- **SaaS Multi-Tenancy & Quotas**:
  - Self-serve signup & login (`/api/auth/register`, `/api/auth/login`)
  - Strict per-user isolation across devices, messages, campaigns, auto-replies, webhooks, and SSE streams
  - Subscription Plans (**Free**, **Starter**, **Pro**) with monthly quotas on devices, outbound messages, bulk campaigns, and auto-replies
  - Platform Admin dashboard (`/api/admin/users`) to manage tenant plans and account status
- **Queues (Redis + BullMQ)**:
  - Bulk campaigns execute via delayed BullMQ jobs with anti-ban random delays and instant pause/cancel
  - Incoming message webhooks deliver via BullMQ with 3 automatic exponential-backoff retries
- **Frontend (`client/`)**: Mobile-first responsive React 19 + Vite SaaS dashboard served via Nginx with SSE-safe reverse proxy.

## Prerequisites

- **Docker & Docker Compose** — On Windows/macOS, make sure **Docker Desktop is running** (with **Linux containers** enabled on Windows) before running any `docker compose` command.
- **Node.js 20+ & npm/pnpm** — Required only for Local Development (Hot Reload).

## Quick Start (Full Docker)

```bash
cp .env.example .env
docker compose up --build -d
```

- **Web App**: http://localhost:8080
- **NestJS API Health**: http://localhost:4000/api/health
- **Swagger API Docs**: http://localhost:4000/api/docs
- **MinIO Console**: http://localhost:9001 (`minioadmin` / `minioadmin123`)
- **Default Seeded Admin**: `admin@wacloud.local` / `admin123456`

## Switching Media Storage to Cloudflare R2 / AWS S3 in Production

Update these variables in `.env` (no code changes needed):

```env
S3_ENDPOINT_DOCKER=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=your-production-bucket
S3_ACCESS_KEY=your-r2-access-key
S3_SECRET_KEY=your-r2-secret-key
S3_FORCE_PATH_STYLE=false
```

## Local Development (Hot Reload)

1. Start PostgreSQL, Redis, and MinIO via Docker:
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
2. Run NestJS backend:
   ```bash
   cd server
   cp .env.example .env
   npm install
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:seed
   npm run start:dev
   ```
3. Run React frontend:
   ```bash
   cd client
   npm install
   npm run dev
   ```
