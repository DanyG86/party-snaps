# syntax=docker/dockerfile:1.7

# ---------- Build ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev

# ---------- Runtime ----------
FROM node:22-bookworm-slim AS runtime
LABEL org.opencontainers.image.title="party-snaps" \
      org.opencontainers.image.description="Fotos & Videos einer Feier per QR-Code sammeln" \
      org.opencontainers.image.source="https://github.com/DanyG86/party-snaps"

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg tini ca-certificates \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    MEDIA_DIR=/media \
    MIGRATIONS_DIR=/app/drizzle \
    BODY_SIZE_LIMIT=Infinity \
    ADDRESS_HEADER=X-Forwarded-For \
    XFF_DEPTH=1 \
    REQUEST_TIMEOUT=3600 \
    TZ=Europe/Berlin

# Wird von der GitHub-Action aus dem Git-Tag gesetzt (lokale Builds: "dev").
ARG APP_VERSION=dev
ARG APP_REVISION=
ENV APP_VERSION=$APP_VERSION \
    APP_REVISION=$APP_REVISION

WORKDIR /app
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server.js ./server.js

RUN mkdir -p /media && chown node:node /media
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.js"]
