# Where2Open API image. Build from the REPOSITORY ROOT (the API needs packages/scoring):
#   docker build -f apps/api/Dockerfile -t where2open-api .
# Runtime settings come from environment variables (see DEPLOY.md). No secret is baked into the image.

FROM node:24-slim AS build
WORKDIR /repo
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable

# Dependency layer: only the manifests, so it is cached until a dependency changes.
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/scoring/package.json packages/scoring/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@where2open/api..."

COPY packages/scoring packages/scoring
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN pnpm --filter @where2open/scoring build \
  && pnpm --filter @where2open/contracts build \
  && DATABASE_URL="postgresql://build:build@localhost:5432/build" pnpm --filter @where2open/api exec prisma generate \
  && pnpm --filter @where2open/api build \
  && pnpm --filter @where2open/api deploy --prod --legacy /out \
  && cp -r apps/api/prisma /out/prisma \
  && cp apps/api/prisma.config.ts /out/prisma.config.ts \
  && mkdir -p /out/.cache \
  && cd /out \
  && (XDG_CACHE_HOME=/out/.cache DATABASE_URL="postgresql://build:build@localhost:5432/build" ./node_modules/.bin/prisma migrate status || true) \
  && ls node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines/schema-engine-*

FROM node:24-slim AS run
ENV NODE_ENV=production
ENV XDG_CACHE_HOME=/app/.cache
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /out/ ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||process.env.API_PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/main.js"]
