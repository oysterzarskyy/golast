FROM node:25-alpine AS web-build

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:25-alpine AS api-dependencies

WORKDIR /app/api
COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev

FROM node:25-alpine AS runtime

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    WEB_DIST_DIR=/app/web \
    GOLAST_DATA_DIR=/data

WORKDIR /app/api
COPY --from=api-dependencies /app/api/node_modules ./node_modules
COPY api/package.json api/package-lock.json ./
COPY api/src ./src
COPY --from=web-build /app/web/dist /app/web

RUN mkdir -p /data && chown -R node:node /app /data
USER node

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]