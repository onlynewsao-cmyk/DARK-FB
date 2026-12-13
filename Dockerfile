# ZONE.Api.br — imagem única (API + dashboard + bot do jogo)
FROM node:22-bookworm-slim

# Chromium para o Playwright (gamebot)
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium ca-certificates fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    CHROMIUM_PATH=/usr/bin/chromium \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    NODE_ENV=production \
    PORT=3000

WORKDIR /app

# Workspaces (raiz + backend + frontend)
COPY package.json package-lock.json* ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm install --workspaces --include-workspace-root || npm install

COPY . .

# Build do dashboard (CRA) — API relativa ao mesmo host
ENV REACT_APP_API_URL=/api
RUN npm run build --workspace=frontend || (cd frontend && npm run build)

EXPOSE 3000
CMD ["node", "backend/server.js"]
