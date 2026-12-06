# The Heron site and its source library in one small server: docker build -t heron:latest .
FROM node:26-alpine AS build
WORKDIR /heron
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/ai/package.json packages/ai/
COPY packages/export/package.json packages/export/
COPY packages/models/package.json packages/models/
COPY packages/player/package.json packages/player/
COPY packages/schema/package.json packages/schema/
COPY packages/server/package.json packages/server/
COPY packages/site/package.json packages/site/
RUN npm install --global --silent "$(node -p "require('./package.json').packageManager")" \
 && pnpm install --frozen-lockfile
COPY . .
# Node strips types only outside node_modules, so the server keeps the layout of the workspace:
# @heron/models is a link to packages/models, as in development, and not a copy in node_modules.
# The server also needs @heron/schema and @heron/ai, which check and draft lessons.
RUN pnpm build \
 && mkdir -p /server/packages \
 && cp package.json pnpm-workspace.yaml pnpm-lock.yaml /server/ \
 && cp -r packages/server packages/models packages/schema packages/ai /server/packages/ \
 && cd /server \
 && rm -rf packages/*/node_modules \
 && find packages -name '*.test.ts' -delete \
 && pnpm install --prod --frozen-lockfile --filter '@heron/server...'

FROM node:26-alpine
ENV NODE_ENV=production HERON_SITE=/app/site HERON_DATA=/data HOST=0.0.0.0 PORT=80
WORKDIR /app
COPY --from=build /server ./
COPY --from=build /heron/packages/site/dist ./site
# The folder of the library is mounted here and belongs to this user.
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO /dev/null http://127.0.0.1/
CMD ["node", "packages/server/src/main.ts"]
