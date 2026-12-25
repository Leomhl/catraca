FROM node:24.24.0-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS gates
RUN npm ci --no-audit --no-fund
COPY . .
CMD ["sh", "-c", "npm run lint && npm run typecheck && npm run artifacts && npm test"]

FROM base AS app
RUN npm ci --omit=dev --no-audit --no-fund
COPY migrations ./migrations
COPY src ./src
USER node
CMD ["sh", "-c", "node src/seed.ts && exec node src/server.ts"]
