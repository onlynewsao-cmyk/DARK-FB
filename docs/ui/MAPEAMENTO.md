# Mapeamento avançado — zone.api.br → DARK-FB

> **Mesma tecnologia, estrutura própria.** O que se copia é o *design system* (tokens,
> componentes, padrões visais); o que NÃO se copia é a *estrutura* do site (landing page,
> hero, menu lateral de marketing, decoração sazonal). Fonte: CSS real do zone.api.br
> (`docs/ui/zone-home.css`) + screenshots de referência.

##1. Tokens (valores exatos)

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#09090b` | fundo da página (preto quase puro) |
| `--bg-2` | `#0e0e11` | fundo secundário / sidebar / drawer |
| `--card` | `#111114` | cartões, painéis |
| `--card-2` | `#17171b` | hover de cartões, chips |
| `--line` | `rgba(255,255,255,.07)` | bordas finas, **linhas do grid** |
| `--line-2` | `rgba(255,255,255,.12)` | bordas em foco/hover, inputs |
| `--text` | `#ededef` | texto principal (nunca branco puro) |
| `--text-2` | `#a1a1aa` | texto secundário |
| `--text-3` | `#6b6b74` | legendas, KPI labels |
| `--accent` | `#e5484d` | vermelho principal (botões, ativo) |
| `--accent-2` | `#ff6369` | hover / realces |
| `--accent-soft` | `rgba(229,72,77,.12)` | fundo de ativo/seleção |
| `--ok` | `#3ecf8e` | sucesso / badges verdes |
| `--mono` | Geist Mono / ui-monospace | números de estado, endpoints, labels técnicos |
| `--ease` | `cubic-bezier(.2,0,0,1)` | todas as transições |
| `--top-h` | `64px` | altura da barra superior |

##2. Padrões visais (assinatura)

1. **Grid de fundo** — `linear-gradient(--line 1px, transparent 1px)` ×2 a **56px**:
   textura técnica subtil em toda a área de conteúdo.
2. **Glow radial vermelho** — `radial-gradient(50% 45% at 70% 35%, rgba(229,72,77,.16), transparent 70%)`
   por cima do grid, no topo do conteúdo/hero.
3. **Título gradiente** — `linear-gradient(90deg, #fff 0%, #ffb4b6 45%, #e5484d 100%)`
   com `background-clip:text` (branco → rosa → vermelho).
4. **Botões pill** — `border-radius:999px`, altura ~38px, `padding:0 16px`;
   primário com glow `box-shadow:0 8px 24px -10px rgba(229,72,77,.7)`;
   ghost com `1px solid --line-2`. Transições `0.15s var(--ease)`.
5. **Topbar de vidro** — `rgba(9,9,11,.8)` + `backdrop-filter:saturate(160%) blur(16px)`
   + `border-bottom:1px solid --line`.
6. **Badges mono** — `font:60011px --mono`, `border-radius:6px`;
   verde `--ok` sobre `rgba(62,207,142,.12)`; vermelho `--accent` sobre `--accent-soft`.
7. **KPIs** — label `12.5px --text-3`, número grande **800** com tracking negativo.
8. **Menu** — itens `height:46px; border-radius:12px`; hover `--card-2`; ativo `--accent-soft` + `--accent`.
9. **Eyebrow técnico** — `60012px --mono`, `uppercase`, `letter-spacing:.08em`, cor `--accent-2`.
10. **Foco/seleção** — `::selection` vermelho suave; `:focus-visible` outline `2px --accent`.

##3. Aplicação no DARK-FB (estrutura mantida)

| Onde | O que foi aplicado |
|---|---|
| Área de conteúdo (`.main-content`) | grid56px + glow radial vermelho |
| Barra superior (`.navbar`) | vidro saturate+blur, borda `--line` |
| Sidebar | fundo `#0e0e11`, itens arredondados12px (estilo drawer), ativo `--accent-soft` |
| Botões (`.btn*`) | pill999, glow vermelho, ghost com `--line-2`, sm também pill |
| Cartões (`/stat-card/auth-card`) | `#111114`, borda `--line`, radius14 |
| Títulos (`.page-title h1`) |28px **800**, tracking `-0.02em` |
| Números KPI (`.stat-info h3`) |32px **800**, tracking `-0.02em` |
| Badges de estado | mono11, radius6, chips `--ok`/`--accent` |
| Tabelas | `th` mono11 uppercase tracking `.06em` |
| Labels de secção/sidebar | mono11 uppercase `.08em` |
| Login/Registo | fundo `#09090b` com grid+glow, cartão `#111114` borda `--line-2`, **h1 gradiente** |
| Global | `::selection`, `:focus-visible`, transições `--ease` |

##4. O que NÃO foi copiado (estrutura)

- Landing hero ("Uma API. Todos os endpoints."), estatísticas de marketing, floats de endpoints.
- Menu drawer de navegação do site (o nosso é sidebar de app).
- Decoração sazonal (cordão de luzes de Natal) — sazonal, não faz parte do design system.
- Secções Planos/Scripts/Bots/Aluguéis — não aplicam a um dashboard.

##5. Referências

- `docs/ui/zone-home.css` — CSS extraído do zone.api.br (tokens e componentes originais).
- Screenshots de referência: landing + menu mobile (janeiro/2026).
- Tecnologia: **CSS puro com variáveis** — sem frameworks, igual ao original.
