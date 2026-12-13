# 🎮 gamebot — Vida na Banda (ZONE.Api.br)

Decisão + execução **controlada** do jogo [vidanabanda.com](https://vidanabanda.com/), da conta do Dark.

## Postura (ACTIVO4 — não é farm)

- **Dry-run por omissão**: `node estacao.js` só decide e grava `status.json`.
- Só com `GAMEBOT_ENABLED=1` executa a **única acção testada**: turno de trabalho.
- Prémios, comer, dormir e promoção ficam em **manual** (bloqueios conhecidos).
- 1 acção por slot por ciclo; ciclo ≥ 1h (`INTERVAL_MS`).
- Slots (`slots.json`) e logins (`state.json`) **nunca** são commitados.

## Ficheiros

| Ficheiro | O que faz |
|---|---|
| `decide.js` | Só leitura: estado + recomendação P0–P5 → `decide-latest.json` |
| `estacao.js` | Estação: decide + executa turnos aprovados (1/h por slot) |
| `lib-fast.js` | Helpers (openGame, jsClick, sleep) |
| `slots.example.json` | Template de contas |

## Uso

```bash
npm i playwright && npx playwright install chromium-headless-shell
cp slots.example.json slots.json   # e coloca o teu state.json
node decide.js                     # recomendação rápida
GAMEBOT_ENABLED=1 node estacao.js  # executa turnos aprovados
```
