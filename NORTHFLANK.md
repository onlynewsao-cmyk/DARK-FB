# 🚀 Northflank — Central Dark

> ⚠️ **Nota de estado (2026-12-27)**: o domínio `dark-fb.northflank.app` deixou de resolver (NXDOMAIN via DoH) — provavelmente por esgotamento de créditos/trial da conta Northflank (a mesma barreira dos $50 do GPU). O código está seguro no GitHub (`main`); para voltar ao ar: Northflank → Settings → Billing (adicionar crédito / rever o plano) e, se necessário, recriar o serviço pela secção 1 abaixo. Confirmar o estado no painel antes de assumir que está no ar.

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
- **MongoDB** — recomendo [MongoDB Atlas free tier](https://www.mongodb.com/atlas):
  1. Cria cluster grátis → Database Access: utilizador+password → Network Access: `0.0.0.0/0`
  2. Copia o *connection string*: `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/dark-fb`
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
| `MONGODB_URI` | connection string do Atlas | ✅ |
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
| `POLLINATIONS_API_KEY` | chave do Pollinations (enter.pollinations.ai) — remove o limite anónimo (≈1 texto/45 s) do roteiro por IA e da geração de imagens | ⛔ opcional |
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
- MongoDB Atlas: mantém `0.0.0.0/0` só se não houver alternativa; prefere IP fixo da Northflank
