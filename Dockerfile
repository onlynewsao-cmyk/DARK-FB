# Central Dark — imagem única (API + dashboard + bot do jogo + gerador de vídeo)
FROM node:22-bookworm-slim

# Chromium para o Playwright (gamebot)
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium ca-certificates fonts-liberation fonts-dejavu-core fonts-noto-color-emoji python3 python3-pip \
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

# Gerador local de vídeos Central Dark (narração + cenas + MP4)
RUN python3 -m pip install --no-cache-dir --break-system-packages -r video_site/requirements.txt

# Build do dashboard (CRA) — API relativa ao mesmo host
ENV REACT_APP_API_URL=/api \
    VIDEO_GENERATOR_ENABLED=true \
    VIDEO_PORT=5001 \
    PYTHON_BIN=python3
RUN npm run build --workspace=frontend || (cd frontend && npm run build)

EXPOSE 3000
CMD ["node", "backend/server.js"]
