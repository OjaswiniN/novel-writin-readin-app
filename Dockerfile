FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=registry_ca if [ -f /run/secrets/registry_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/registry_ca; fi; npm ci --legacy-peer-deps --no-audit --no-fund
COPY App.tsx app.json app.config.js tsconfig.json ./
COPY src ./src
ARG EXPO_PUBLIC_GOOGLE_CLIENT_ID
RUN EXPO_OFFLINE=1 npm run typecheck && EXPO_OFFLINE=1 npm run build:web

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY server ./server
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 PORT=3000 DB_PATH=/data/catalog.sqlite
VOLUME /data
EXPOSE 3000
CMD ["node","server/index.mjs"]
