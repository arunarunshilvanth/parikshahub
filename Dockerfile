FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates postgresql-15 redis-server && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY portal/package*.json ./portal/
RUN npm ci --include=dev && npm --prefix portal ci --include=dev
COPY . .
RUN DATABASE_URL=postgresql://localhost/postgres node node_modules/prisma/build/index.js generate --config prisma.config.ts && npm run portal:build
ENV PATH="/usr/lib/postgresql/15/bin:$PATH"
USER node
CMD ["bash","demo/start.sh"]
