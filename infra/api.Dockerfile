# Local/trial dev-stack image for apps/api. Not the production image (Phase 10 /
# docs/DEPLOYMENT.md builds a bundled, hardened image) — this runs the TypeScript source
# directly via @swc-node/register (SWC, not esbuild-based tsx, because Nest's DI needs real
# emitDecoratorMetadata output), which is simplest while packages/shared and packages/geo
# ship no separate build step of their own.
FROM node:22-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS runtime
WORKDIR /repo
ENV NODE_ENV=production
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/geo/package.json packages/geo/package.json
COPY apps/api/package.json apps/api/package.json
RUN pnpm install --frozen-lockfile
COPY packages ./packages
COPY apps/api ./apps/api
EXPOSE 3000
CMD ["pnpm", "--filter", "api", "start"]
