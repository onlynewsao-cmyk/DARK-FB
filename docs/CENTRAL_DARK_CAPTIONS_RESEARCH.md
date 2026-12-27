# Legendas de narração: pesquisa e o que o Central Dark adotou

Documento de fundamentos — as decisões do motor de legendas do estúdio não são gosto:
são baseadas nas fontes listadas no fim. Atualizado em 2026-12-27.

## O que os melhores do mercado fazem (2026)

| Fonte | Achado principal |
|---|---|
| Submagic / OpusClip | Palavra-a-palavra com destaque é o padrão viral; 35+ estilos, brand kit, accuracy ~99% (alegado pelo fornecedor) |
| RealTake | Karaoke para explicações; Hormozi para hooks; ênfase por palavra-chave para contas profissionais; linhas de 4–6 palavras; DCMP 130–160 wpm; 2 linhas máx. |
| ClipForge | +26% retenção com legendas; palavras-chave seletivas vencem "animar tudo"; amarelo é o highlight com melhor engajamento (+8%); evitar azul |
| Increditors | ≤40 chars/linha (35 em vertical 9:16); quebra em fronteiras linguísticas, não em contagem arbitrária; linha no ar ≥1 s; transição de entrada 0.1–0.15 s |
| Tapescribe | Fonte sans-serif bold; amarelo vs outras cores +8%; barra escura semi-transparente +23% legibilidade em fundos claros; tamanho 64–88 px em 1080×1920 |
| Reelwords.ai | Safe zones (abaixo do chin, acima de 20% do fundo; 80% central); 3–5 palavras/linha em fala rápida; 2 linhas máx.; 1 cor de acento; ênfase a cada 1–2 frases, não em cada palavra |
| Subclip | 15–25% de margem inferior (UI de TikTok/Reels); SRT separado sempre que possível; não animar demais |

## Regras que o motor de legendas do Central Dark implementa

1. **Teto de caracteres por linha** — 34 (vertical), 38 (quadrado), 44 (horizontal) —
   abaixo dos 40/35 da literatura; evita overflow de frame e queda de leitura.
2. **Máx. 5 palavras por grupo, quebra em pontuação forte** (.!?;:) — frase nunca
   esticada no meio; palavras ficam no ar ≥1 s por linha, nunca sobrepondo a próxima.
3. **Estilo "Destaque" (karaoke)** — a palavra ativa é colorida palavra-a-palavra.
   É o estilo nº 1 para narração/explicação (YouTube Shorts).
4. **Estilo "Palavra-chave" (novo)** — frase branca calma + **somente** números,
   percentagens e valores em cor de acento (máx. 2 por linha, 0 se não houver).
   É o estilo "profissional discreto" (advisors, consultores) da RealTake.
5. **Pop** — escala 100→132→100 em 120 ms (transição curta, dentro dos 0.1–0.15 s da literatura).
6. **Uma cor de acento** — branco + 1 acento (amarelo padrão, o de melhor
   engajamento medido); contorno escuro; sem azul.
7. **Safe zones** — posição inferior a ~13–14% da altura, 80% central da largura;
   nunca no canto inferior direito (botões do TikTok).
8. **SRT separado sempre gerado** — para upload como faixa de legendas no YouTube
   (acessibilidade + SEO), além das legendas embutidas.
9. **Quebra de frase = fronteira linguística** — grupos quebram em pontuação ou
   por estouro de caracteres, nunca cortando um sintagma no meio de propósito.

## O que deliberadamente NÃO fazemos (e porquê)

- **Animar cada palavra com escala/cor diferentes** — fadiga visual; a literatura
  recomenda ênfase a cada 1–2 frases, não em cada palavra. O karaoke "Destaque"
  muda só a cor da palavra ativa, nada mais.
- **Mais de 2 linhas** — densidade destrói leitura no mobile.
- **Caixa opaca estilo "buraco negro"** — legibilidade +23% mas "menos premium";
  a nossa "Caixa" usa alpha 50% escura, comprometido.
- **Simulação de 130–160 wpm DCMP** — não forçamos ritmo; o edge-tts controla a fala.

## Fontes

- https://realtake.ai/blog/best-caption-styles-for-reels/ (2026-10-26)
- https://clip-forge.io/blog/ai-caption-styles-engagement-data-2026 (2026-07-05)
- https://increditors.com/caption-styles-retention/ (2026-09-23)
- https://tapescribe.com/blog/video-captions-best-practices-2026 (2026-04-08)
- https://reelwords.ai/blog/animated-captions (2026-11-30)
- https://www.subclip.app/blogs/animated-captions-2026-best-practices-reels-shorts-x-exporting-srt (2026-05-28)
- https://www.submagic.co/ai-caption (capturado 2026-12)
- https://www.opus.pro/blog/best-video-editors-with-caption-features (2026-12-03)
