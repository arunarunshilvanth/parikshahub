FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY portal/package.json portal/package-lock.json ./portal/
RUN npm ci --include=dev && npm --prefix portal ci --include=dev
COPY . .
RUN DATABASE_URL=postgresql://hub:build@postgres:5432/parikshahub node node_modules/prisma/build/index.js generate --config prisma.config.ts \
    && npm run portal:build && npm run typecheck && node review/bind.mjs \
    && mkdir -p /run/ph /app/.portal-accounts /app/checks/local \
    && ln -s /run/ph/review.env .env
ENV NODE_OPTIONS=--import=/app/review/network.mjs
CMD ["node","portal/server.mjs"]
