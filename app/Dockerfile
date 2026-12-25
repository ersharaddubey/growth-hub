# syntax=docker/dockerfile:1
# Growth Hub production image.
#   docker build -t growth-hub .
#   docker run -p 3000:3000 -v growth-hub-storage:/app/storage growth-hub

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
RUN addgroup -S growth-hub && adduser -S growth-hub -G growth-hub
COPY --from=build --chown=growth-hub:growth-hub /app/.next ./.next
COPY --from=build --chown=growth-hub:growth-hub /app/node_modules ./node_modules
COPY --from=build --chown=growth-hub:growth-hub /app/public ./public
COPY --from=build --chown=growth-hub:growth-hub /app/scripts ./scripts
COPY --from=build --chown=growth-hub:growth-hub /app/package.json /app/server.js /app/next.config.ts ./
RUN mkdir -p storage && chown growth-hub:growth-hub storage
USER growth-hub
VOLUME ["/app/storage"]
EXPOSE 3000
CMD ["node", "server.js"]
