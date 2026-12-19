# Package the tested web export. Run npm run build:web first.
FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node server/package*.json ./
RUN --mount=type=secret,id=registry_ca \
    if [ -f /run/secrets/registry_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/registry_ca; fi; \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund && mkdir /data && chown node:node /data
COPY --chown=node:node server/*.mjs ./server/
COPY --chown=node:node dist ./dist
USER node
ENV HOST=0.0.0.0 PORT=3000 DB_PATH=/data/catalog.sqlite
VOLUME /data
EXPOSE 3000
CMD ["node","server/index.mjs"]
