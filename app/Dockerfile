# syntax=docker/dockerfile:1
# Image produksi untuk Dokku. Build: docker build -t warin .

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Dependency minimal untuk scripts/migrate.mjs (predeploy Dokku)
FROM node:24-alpine AS migrator
WORKDIR /m
RUN npm init -y >/dev/null && npm install --omit=dev --ignore-scripts drizzle-orm@0.45.4 pg@8.23.1

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
# ESM mencari node_modules dari folder script ke atas, jadi taruh di scripts/node_modules
COPY --from=migrator /m/node_modules ./scripts/node_modules
COPY --chown=app:app drizzle ./drizzle
COPY --chown=app:app scripts/migrate.mjs ./scripts/migrate.mjs
COPY --chown=app:app app.json ./app.json
USER app
EXPOSE 3000
CMD ["node", "server.js"]
