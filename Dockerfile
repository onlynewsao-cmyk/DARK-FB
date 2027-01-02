# Central Dark — imagem única (API + dashboard + bot do jogo + gerador de vídeo + ClipMaster AI)
FROM node:22-bookworm-slim

# Chromium para o Playwright (gamebot) + ferramentas para FFmpeg
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium ca-certificates fonts-liberation fonts-dejavu-core fonts-noto-color-emoji python3 python3-pip \
    && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    CHROMIUM_PATH=/usr/bin/chromium \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    NODE_ENV=production \
    PORT=3000 \
    CLIPMASTER_PORT=8000

WORKDIR /app

# Workspaces (raiz + backend + frontend)
COPY package.json package-lock.json* ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm install --workspaces --include-workspace-root || npm install

COPY . .

# Gerador local de vídeos Central Dark (narração + cenas + MP4)
RUN python3 -m pip install --no-cache-dir --break-system-packages -r video_site/requirements.txt

# ClipMaster AI - dependências Python para geração de shorts
RUN python3 -m pip install --no-cache-dir --break-system-packages \
    yt-dlp fastapi uvicorn python-multipart pillow aiofiles httpx imageio-ffmpeg

# Build do dashboard (CRA) — API relativa ao mesmo host
ENV REACT_APP_API_URL=/api \
    VIDEO_GENERATOR_ENABLED=true \
    VIDEO_PORT=5001 \
    PYTHON_BIN=python3 \
    CLIPMASTER_ENABLED=true
RUN npm run build --workspace=frontend || (cd frontend && npm run build)

EXPOSE 3000

# Script de startup que roda Node + ClipMaster em paralelo
CMD ["bash", "-c", "cd clipmaster && nohup python3 main.py > /tmp/clipmaster.log 2>&1 & sleep 2 && cd /app && node backend/server.js"]
