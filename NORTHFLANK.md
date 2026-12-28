# 🚀 Northflank — Central Dark

> ⚠️ **Nota de estado (2026-12-28)**: `dark-fb.northflank.app` devolve NXDOMAIN — **não é billing/suspensão** (verificado via API em 2026-12-28: build SUCCESS 02:24Z, deploy COMPLETED 02:25Z, `main@938927d` no ar). O serviço responde no domínio atribuído pela Northflank: **https://p01--dark-fb--f5dq7fptkmfj.code.run** (confirmar com `/api/health`). Se quiseres o domínio `dark-fb.northflank.app` de volta, é preciso remapear o domínio na porta `p01` do serviço (Northflank → Services → dark-fb → Ports → Domains) — ou apontar um CNAME se for domínio próprio.

Passo a passo para pôr o **dashboard completo + API + bot do jogo** online na Northflank.

## O que vai online

Um único **Serviço (Docker)** na Northflank:

- **Dashboard** (React) em `/` — SPA servida pelo backend (Central Dark)
- **API** em `/api/*` (posts, mensagens, análises, auth, facebook)
- **Docs** em `/api-docs` (Swagger)
- **Gerador de vídeos local** em `/videos` (Flask + TTS + FFmpeg, interno na porta `VIDEO_PORT`, ligado por defeito)
- **API externa de vídeo** opcional via `VIDEO_API_URL` + `VIDEO_API_KEY` (a chave fica só no servidor)
- **Bot do jogo** (opcional) via env `GAMEBOT_ENABLED=1` + `LOOP=1`

## 0. Pré-requisitos

- Conta na [Northflank](https://northflank.com)
- **MongoDB** — o serviço `dark-fb-db` já existe no projeto `default` (MongoDB próprio dos deployments Northflank) e `MONGODB_URI` já aponta para ele (`mongodb://darkfb:***@dark-fb-db:27017/darkfb?authSource=admin`). Não é preciso Atlas para este projeto. Se recreares do zero **ou** preferires base externa: [MongoDB Atlas free tier](https://www.mongodb.com/atlas) — cria cluster grátis → Database Access → Network Access `0.0.0.0/0` → copia a connection string.
- Repo GitHub `onlynewsao-cmyk/DARK-FB` com o código atual (rebranded → DARK-FB)

## 1. Criar o serviço

Northflank → **Create → Service → Repository**:

| Campo | Valor |
|---|---|
| Name | `dark-fb` |
| Repository | `onlynewsao-cmyk/DARK-FB` |
| Branch | `main` |
| Build method | **Dockerfile** (detectado na raiz) |
| Port | `3000` |

## 2. Variáveis de ambiente (Secrets/Variables)

| Nome | Valor | Obrigatório |
|---|---|---|
| `MONGODB_URI` | connection string do MongoDB (ex.: `dark-fb-db` interno, ou Atlas) | ✅ |
| `NODE_ENV` | `production` | ✅ |
| `PORT` | `3000` | ✅ (o serviço já expõe 3000) |
| `JWT_SECRET` | string longa aleatória | ✅ |
| `SESSION_SECRET` | string longa aleatória | ✅ |
| `CORS_ORIGIN` | `https://dark-fb.northflank.app` (URL do serviço) | ✅ |
| `FRONTEND_URL` | igual ao `CORS_ORIGIN` | ✅ |
| `VIDEO_GENERATOR_ENABLED` | `true` (ligar/desligar o gerador local) | ⛔ default ligado |
| `VIDEO_PORT` | `5001` (porta interna do gerador Python) | ⛔ default 5001 |
| `VIDEO_API_URL` | URL do endpoint externo de geração de vídeo | ⛔ API externa |
| `VIDEO_API_KEY` | chave da API externa de vídeo | ⛔ API externa |
| `PEXELS_API_KEY` | chave grátis de pexels.com/api — liga a secção "B-roll grátis (Pexels)" do estúdio | ⛔ grátis |
| `POLLINATIONS_API_KEY` | chave do Pollinations (enter.pollinations.ai) — remove o limite (≈1 texto/45 s) do roteiro por IA; as IMAGENS no tier grátis continuam a ~1 imagem/45 s por rede (a chave só remove esse limite com upgrade de imagens; ver tab limites em enter.pollinations.ai) | ⛔ opcional |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID da Cloudflare (conta grátis) — liga a geração de imagens FLUX.1 schnell via Workers AI | ⛔ grátis |
| `CLOUDFLARE_API_TOKEN` | API token da Cloudflare com permissão Workers AI (dash.cloudflare.com → AI → Workers AI → "Use REST API") | ⛔ grátis |
| `GAMEBOT_ENABLED` | `0` (pôr `1` só para ligar turnos) | ⛔ bot |
| `LOOP` | `1` (relança estação a cada ciclo) | ⛔ bot |
| `INTERVAL_MS` | `3600000` (1 hora) | ⛔ bot |

> **Bot do jogo**: por defeito vem `GAMEBOT_ENABLED` ausente = **dry-run** (só decide, não clica).
> O `state.json` (login do jogo) tem de ser carregado como **ficheiro/secret** em
> `gamebot/state.json` antes de ativar — ver `gamebot/README.md`.

## 3. Deploy

1. **Deploy** → a Northflank corre o `Dockerfile`:
   - instala workspaces (backend+frontend)
   - faz `npm run build` do dashboard (CRA)
   - arranca `node backend/server.js`
2. Quando ficar **Healthy**, abres a URL pública `https://<nome>-<equipa>.northflank.app`
3. **Regista-te** no dashboard (`/register`) — primeiro utilizador criado pela API

## 4. Healthchecks

- `GET /api/health` → `{ status: "ok" }` (usar como health check do serviço)
- `GET /api-docs` → Swagger

## 5. Bot do jogo (opcional)

1. Copia `gamebot/slots.example.json` → `gamebot/slots.json`
2. Coloca o `state.json` válido (login Playwright) em `gamebot/state.json`
3. Como o contentor já traz Chromium + `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`:
   - seco: `node gamebot/estacao.js`
   - ligado: env `GAMEBOT_ENABLED=1 LOOP=1` (1 turno/hora por slot, ações manuais para prémios/comer)

## 6. Rollout de atualizações

Push a `main` → Northflank faz build automático (se *auto-deploy* ativo) ou clicas **Redeploy**.

## Notas de segurança

- Nunca commitas `.env`, `gamebot/state.json`, `gamebot/slots.json` (já em `.gitignore`)
- `CORS_ORIGIN` tem de ser exatamente a URL pública do serviço
- Preferir o MongoDB interno da Northflank (`dark-fb-db`, rede interna, sem exposição pública); Atlas só como alternativa com `0.0.0.0/0` e senha forte
