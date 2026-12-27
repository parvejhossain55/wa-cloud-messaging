#!/bin/sh
set -e

echo "[entrypoint] Applying PostgreSQL Prisma migrations..."
./node_modules/.bin/prisma migrate deploy

echo "[entrypoint] Running SaaS seed (plans & default admin)..."
node dist-seed/prisma/seed.js

echo "[entrypoint] Starting WA Cloud SaaS NestJS server..."
exec node dist/main.js
