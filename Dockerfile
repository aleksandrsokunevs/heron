# The Heron site as static files behind nginx: docker build -t heron:latest .
FROM node:26-alpine AS build
WORKDIR /heron
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/export/package.json packages/export/
COPY packages/models/package.json packages/models/
COPY packages/player/package.json packages/player/
COPY packages/schema/package.json packages/schema/
COPY packages/site/package.json packages/site/
RUN npm install --global --silent "$(node -p "require('./package.json').packageManager")" \
 && pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM nginx:1.29-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /heron/packages/site/dist /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO /dev/null http://127.0.0.1/
