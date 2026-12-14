# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app
ENV PNPM_HOME="/pnpm"
ENV PATH="${PNPM_HOME}:${PATH}"
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# Install dependencies before copying source so dependency layers are reusable.
FROM base AS dependencies
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/api-client-react/package.json ./packages/api-client-react/package.json
COPY packages/api-server/package.json ./packages/api-server/package.json
COPY packages/api-zod/package.json ./packages/api-zod/package.json
COPY packages/db/package.json ./packages/db/package.json
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY . .
ARG VITE_PUBLIC_SITE_URL
ENV VITE_PUBLIC_SITE_URL=${VITE_PUBLIC_SITE_URL}
ENV PORT=8080
ENV BASE_PATH=/
RUN pnpm run build
RUN pnpm --filter @workspace/api-server run build

# Install only production dependencies for the API in the final image.
FROM base AS production-dependencies
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/api-client-react/package.json ./packages/api-client-react/package.json
COPY packages/api-server/package.json ./packages/api-server/package.json
COPY packages/api-zod/package.json ./packages/api-zod/package.json
COPY packages/db/package.json ./packages/db/package.json
RUN pnpm install --prod --frozen-lockfile --filter '@workspace/api-server...'

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV STATIC_DIR=/app/public
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=production-dependencies --chown=node:node /app/packages ./packages
COPY --from=build --chown=node:node /app/packages/api-server/dist ./packages/api-server/dist
COPY --from=build --chown=node:node /app/dist/public ./public
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "--enable-source-maps", "packages/api-server/dist/index.mjs"]
