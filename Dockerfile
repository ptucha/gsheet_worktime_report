# syntax=docker/dockerfile:1
# Версии базового образа — в одном месте, digest закрепляет точное содержимое
ARG NODE_VERSION=24
ARG NODE_DIGEST=sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

FROM node:${NODE_VERSION}-bookworm-slim@${NODE_DIGEST} AS client-build
WORKDIR /src/client
COPY client/package.json client/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY client/ ./
RUN npm run build

FROM node:${NODE_VERSION}-bookworm-slim@${NODE_DIGEST} AS server-build
WORKDIR /src/server
COPY server/package.json server/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY server/ ./
RUN npm run build

FROM node:${NODE_VERSION}-bookworm-slim@${NODE_DIGEST} AS runtime
WORKDIR /app/server
ENV NODE_ENV=production

# Только прод-зависимости сервера
COPY --link server/package.json server/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# Скомпилированный сервер и миграции Flyway
COPY --link --from=server-build /src/server/dist ./dist
COPY --link server/migrations ./migrations

# Собранный клиент: server/dist/index.ts ищет ../../client/dist от своей директории
COPY --link --from=client-build /src/client/dist /app/client/dist

# Кэш скачанного Flyway CLI (node-flyway кладёт его в ~/.node-flyway).
# Каталог создаём заранее с владельцем node, чтобы named volume унаследовал права.
RUN mkdir -p /home/node/.node-flyway && chown -R node:node /home/node/.node-flyway

# Flyway пишет report.json в рабочий каталог — он должен быть доступен node
RUN chown node:node /app/server

USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
