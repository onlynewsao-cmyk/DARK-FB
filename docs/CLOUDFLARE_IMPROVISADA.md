# ⚡ GPU improvisada — Tier grátis (Cloudflare Workers AI)

A grelha do estúdio escolhe o melhor provedor disponível automaticamente:
**GPU próprio → Cloudflare Workers AI (FLUX.1 schnell) → Pollinations (grátis, marca d'água)**.
Esta página explica o caminho grátis mais próximo de uma GPU própria — **sem pagamento**.

## Porquê Cloudflare e não o servidor Northflank

- Northflank não tem GPU sem crédito pré-pago ≥ $50 (verificado via `/v1/plans`).
- `pe-game` está parado (0 instâncias, fora de cobrança).
- Cloudflare Workers AI (plano grátis, **sem cartão**): 10 000 neurónios/dia;
  FLUX.1 schnell ≈ 57 neurónios por imagem 1024×1024 (4 passos) ⇒ **~170 imagens/dia**.
- GPU próprio: fica documentado em `NORTHFLANK_GPU.md` (requer ≥$50 de crédito).

## Configuração (2 segredos + redeploy — ~10 min)

1. Cria a conta gratuita em **dash.cloudflare.com** (sem cartão).
2. Workers & Pages → AI → Workers AI → **"Use REST API"**.
3. Account ID → painel da conta (sidebar direito).
4. API Token: dash.cloudflare.com → My Profile → API Tokens → Create Token →
   template "Workers AI" (ou Permissions: Workers Scripts:Read, AI:Run).
5. No serviço Northflank **dark-fb** → Variables:
   - `CLOUDFLARE_ACCOUNT_ID` = o account id
   - `CLOUDFLARE_API_TOKEN` = o token
6. Redeploy → verificar:

```bash
curl -s https://<url>/api/video/images/generate -X POST \
  -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"prompt":"a mysterious hooded warrior before a ruined temple","style":"cinematic","aspect":"vertical"}'
```

Resposta com `"provider": "cloudflare-workers-ai"` = GPU improvisada a funcionar.

## O que fica claro ao utilizador

- Resultado: 1024×1024, 4 passos, **sem marca d'água**.
- Limite: 10 000 neurónios/dia (plano grátis, reset 00:00 UTC) — ~170 imagens/dia.
- Falha silenciosa → fallback automático para Pollinations (funcional, marca d'água).
- Sem chave: o estúdio usa só Pollinations (grátis, 1 imagem/45 s, marca d'água).

## O que falta / não fazer

- GPU self-hosted (FLUX/Wan) — exige crédito Northflank ≥$50 (ver `NORTHFLANK_GPU.md`).
- Não inventar créditos Cloudflare: a conta deve ser criada pelo utilizador (dá acesso a dados de pagamento).

## Verificação ao vivo (sem gastar quota)

`/api/health` devolve `imageProviders` (booleans — sem segredos):

```json
{"imageProviders": {"northflankGpu": false, "cloudflareWorkersAi": false, "pollinations": true}}
```

O mesmo no Flask interno (`/health`): `image_provider_active` mostra qual provedor
irá servir a próxima imagem (`pollinations.ai` hoje → `cloudflare-workers-ai` quando as 2 chaves estiverem definidas).

**Testado (2026-12-29)**: ligação de saída a `api.cloudflare.com` funciona; com token fictício a Cloudflare devolve 404 (account fictício) e a aplicação captura a recusa e faz fallback limpo. O caminho de sucesso **requer as chaves reais do teu Cloudflare** — não inventei uma imagem gerada.
