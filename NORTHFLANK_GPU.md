# 🚀 Northflank GPU — Central Dark (worker próprio de IA)

Guia para colocar no ar o **GPU worker** (`gpu-worker/`): imagens FLUX sem marca d'água,
clips Wan 2.2 (Apache 2.0), e o estúdio a usá-los automaticamente.

> ⚠️ **Estado honesto do código**: escrito em 2026-12-27, **ainda não foi executado** —
> não há GPU disponível no ambiente de desenvolvimento. A 1.ª execução é o próprio
> primeiro deploy. Seguir o checklist abaixo e manda-me os logs se algo falhar.
> Nada aqui foi testado — trata isto como um runbook, não como garantia.

## 0. Pré-requisito obrigatório: crédito GPU

A Northflank **não lista planos GPU sem crédito pré-pago de ≥ $50** na conta
(verificado via `/v1/plans` em 2026-12-27: só planos CPU). Sem o crédito, não há GPU — ponto.
Depois de comprares crédito em **Settings → Billing → Add credit**, os planos GPU aparecem.

| Plano GPU | VRAM | Preço/h (2026-12) | Para quê |
|---|---|---|---|
| **L4** | 24 GB | $0,80 | Imagens FLUX (e Wan 2.2 5B com CPU-offload, apertado) |
| **A100 40 GB** | 40 GB | $1,42 | FLUX folga + Wan 2.2 TI2V-5B confortável |
| **A100 80 GB** | 80 GB | $1,76 | Wan 2.2 A14B / LTX-2.5 (áudio+vídeo) |
| **RTX PRO 6000** | 96 GB | $3,00 | margem máxima para vídeo |

Faturação **por segundo**. Persistent volume paga à parte — recomendo PV de 50 GB montado em `/models`
(sem ele, os ~15–40 GB de pesos re-descarregam a cada build/cold start).

## 1. Criar o serviço na Northflank

1. **Create → Service → Git repository**: `onlynewsao-cmyk/DARK-FB`, branch `main`
2. Build method: **Dockerfile** → path `/gpu-worker/Dockerfile`, workdir `/gpu-worker`
3. **Deployment plan**: escolhe o GPU (L4 para começar)
4. **Port**: `8000`, protocolo HTTP, **public** (o estúdio chama de fora) — ou `vpcAccessible` se a mesma rede for usada
5. **Persistent Volume** (recomendado): 50 GB montado em `/models`
6. **Variables**:
   - `GPU_WORKER_KEY` = string aleatória longa (ex.: `openssl rand -hex 32`) — **obrigatório**
   - `GPU_OFFLOAD` = `1` se L4 apertado / `0` se A100+
   - `PORT` = `8000`
7. **Instances: 1** (o worker faz fila interna; >1 duplicaria a VRAM e a conta)

## 2. Ligar o estúdio ao worker (no serviço `dark-fb`)

Settings → **Variables** do serviço `dark-fb` adicionar:

- `GPU_WORKER_URL` = `https://web--<nome-do-worker>--f5dq7fptkmfj.code.run` (a DNS interna da Northflank também serve se ambos estiverem na mesma VPC)
- `GPU_WORKER_KEY` = o mesmo valor do passo anterior

Redeploy do `dark-fb`. A partir daí, **"Gerar imagem por IA"** no estúdio usa o teu GPU
(sem marca d'água, sem limite de 45 s) e só cai para o plano gratuito do Pollinations
se o worker estiver em baixo (fallback automático no código).

## 3. Checklist de validação (na 1.ª vez)

```bash
# 1) saúde + GPU visível (não carrega modelos)
curl -s https://<worker-dns>/health
# esperado: {"status":"ok","available":true,"name":"NVIDIA L4"...}

# 2) imagem de teste (1.º pedido demora: descarrega ~15-23 GB de pesos para /models)
curl -s -X POST https://<worker-dns>/image \
  -H 'Content-Type: application/json' -H 'X-Worker-Key: <KEY>' \
  -d '{"prompt":"a mysterious hooded warrior before a ruined greek temple, lightning, cinematic","width":576,"height":1024,"seed":4242}' \
  --output teste.png && file teste.png

# 3) clip de 5s (A100 recomendado; 1.º pedido descarrega ~18 GB)
curl -s -X POST https://<worker-dns>/clip \
  -H 'Content-Type: application/json' -H 'X-Worker-Key: <KEY>' \
  -d '{"prompt":"a storm over ancient ruins, embers in the wind","seconds":5,"seed":777}' \
  --output clip.mp4 && ls -la clip.mp4
```

Falhas típicas:
- `out of memory` → `GPU_OFFLOAD=1`, ou sobe a um A100; FLUX schnell já vem em 4 passos.
- `401` → a `GPU_WORKER_KEY` enviada não é a do worker.
- `GPU ocupada` (429) → um pedido de cada vez; o estúdio avisa e podes tentar de novo.
- Descarga lenta/interrompida → confirma PV em `/models`; pesos ficam em cache.

## 4. Custos reais (faturação por segundo — exemplos)

| Operação | GPU | Tempo típico | Custo |
|---|---|---|---|
| 1 imagem FLUX | L4 | 10–30 s | ~$0,003–0,007 |
| 1 clip Wan 5B, 5 s | A100 40 GB | 2–6 min | ~$0,05–0,15 |

**Custo fixo só do PV** (ex.: 50 GB) enquanto o worker existir. O serviço ficar ligado 24/7
não é necessário — mas cuidado: em Northflank o custo do plano de deployment corre com as
instâncias ligadas. Se quiseres escala-zero, configura o mínimo a 0 e aceita o cold start
com re-descarga dos pesos (por isso o PV é essencial).

## 5. Licenças e direitos (para não nos dores de cabeça)

- **FLUX.1 schnell** — Apache 2.0; imagens tuas, uso comercial livre.
- **Wan 2.2 TI2V-5B / A14B** — Apache 2.0; sem restrição de receita/território.
- **LTX-2.5** (próxima fase, áudio+vídeo) — LTX Community License, grátis <$10M/ano de receita.
- **HunyuanVideo 1.5** — exclui UE/UK/KR; evitamos.
- Pesos abertos ≠ personagens protegidos: **Naruto/Kurama continuam a não poder ser
  publicados comercialmente**; os modelos servem para criar personagens originais.

## 6. O que falta / próximos passos

1. Tu compras ≥$50 de crédito GPU na Northflank → dizes-me e eu confirmo os planos via API.
2. Crias o serviço (ou me dás permissão para criar via API) → eu faço o checklist do §3.
3. Fase LTX-2.5 (áudio+vídeo multi-shot): quando o Wan estiver validado.
