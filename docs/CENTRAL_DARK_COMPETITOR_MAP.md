# Central Dark × Concorrência — Mapa competitivo (dez. 2026)

Mapeamento do que as melhores ferramentas do mercado fazem (UI, fluxo, funcionalidades) e o que o Central Dark adota, o que já tem e o que fica de fora — com fontes.

## 1. Painel comparativo

| Recurso | Pictory | InVideo AI | Submagic | OpusClip | VEED | CapCut | **Central Dark** |
|---|---|---|---|---|---|---|---|
| Roteiro → vídeo local | parcial (nuvem) | ✅ prompt completo | ✗ (só legenda) | ✗ (repurposing) | ✗ | ✗ | ✅ **local, grátis** |
| Fluxo 1-clique (tema → MP4) | ✅ (3) | ✅ Autopilot | ✗ | ✗ | ✗ | ✗ | ✅ **/auto-script (modelos PT-BR)** |
| Narração neural | 170+ vozes, 29 línguas | 50+ vozes | via upload | via upload | via upload | via upload/TTS | ✅ 7 vozes edge-tts (BR/PT/multilingue), rate/pitch/volume + pré-escuta |
| Legenda palavra-a-palavra karaoke | ✅ | ✅ | ✅ 35+ estilos animados | ✅ destaque keyword + emoji | ✅ Karaoke/Box/Impact Pop/Colour Highlight/Dynamic | ✅ karaoke + templates trending | ✅ karaoke + **5 estilos (destaque, pop, caixa, neon, mínimo)** |
| Emoji automático nas legendas | ✗ | ✗ | ✅ (78% contexto) | ✅ pago | ✅ (stickers) | ✅ efeitos | ✗ (fora de escopo — exige LLM) |
| Biblioteca de imagens/vídeos stock | ✅ Getty/Storyblocks (pago) | ✅ 16M+ iStock/Storyblocks (pago) | via Storyblocks (pago) | ✗ | ✗ | ✅ efeitos/templates | ✅ **Wikimedia Commons (grátis, CC/DP) com pesquisa + download** |
| Imagem por IA no editor | ✅ AI Studio (créditos) | ✅ Sora 2/Veo/Kling | ✗ | ✗ | ✗ | ✗ | ✗ (sem serviço grátis estável — decisão honesta) |
| Transições animadas entre cenas | ✅ | ✅ automáticas | ✗ | ✗ | ✅ | ✅ | ✅ **xfade (dissolve, fadeblack, slideleft, circleopen, wipeleft)** |
| Ken Burns / movimento de câmara | ✅ | ✅ | ✗ | ✗ | ✅ | ✅ | ✅ **3 presets: cinematográfico / dinâmico / estático** |
| Legendas SRT exportáveis | ✅ .srt/.vtt/.txt | ✅ | ✅ grátis | ✅ | ✅ .srt/.vtt/.txt | ✗ | ✅ **.srt sempre incluído** |
| Brand kit (logo, fonte, cor) | ✅ | ✅ | ✅ (cores/fontes/logo) | ✅ Brand Kit completo | ✅ Brand Kit | ✅ (Teams) | ◐ parcial (marca d'água, @handle, cores das legendas) |
| Virality score / IA de seleção | ✅ auto-resumo | ✅ | ✅ Auto-Edit | ✅ 0–99 hook/flow/trend | ✗ | ✗ | ✗ (exige LLM — não falsificamos) |
| Multi-formato 9:16 / 16:9 / 1:1 | ✅ | ✅ | ✅ 3 presets | ✅ | ✅ | ✅ | ✅ **3 formatos** |
| Cartão quote 1-clique | ✗ | ✗ | ✗ | ✗ | ✗ | ✅ templates | ✅ **gerador dedicado (6 paletas)** |
| Preço | $25–119/mês | $0–60/mês | $19–39/mês | $0–29/mês | $0–39/mês | $0–20/mês | **0,00 € — 100% local** |
| Marca d'água própria removida | ✅ pago | ✅ pago | ✅ Starter+ | ✅ pago | ✅ pago | ✅ | ✅ sempre (grátis) |

**Preço Central Dark: zero.** O custo dos concorrentes é pago; o nosso é o servidor.

## 2. O que as UIs de elite fazem (e como copiamos)

1. **Um clique para o vídeo** (InVideo Autopilot, Pictory 3): tema → vídeo sem timeline. → *Copiado: secção "Fluxo automático" no Studio.*
2. **Legenda é a estrela** (Submagic: "2,3× completion rate" com karaoke animado): estilo dominante do short-form. → *Copiado: 5 estilos animados de legenda, cores/tamanho/posição.*
3. **Media grátis dentro do editor** (Pictory: Getty/Storyblocks; InVideo: 16M+ clips): o utilizador nunca sai para procurar fundo. → *Copiado (versão grátis): pesquisa e download direto de imagens CC/DP do Wikimedia Commons, filtradas por licença, com crédito visível.*
4. **Brand kit** (todos): cor/fonte/logo aplicados sozinhos. → *Parcial: rodapé, handle, cores e marca d'água configuráveis; kit completo é roadmap.*
5. **Estrutura em "cenas", nunca timeline** (todos os tools de faceless): o utilizador escreve ou aceita o roteiro e vê cenas. → *Copiado: cenas separadas por linha em branco; preview de ~N cenas.*
6. **Exportações por rede** (todos): presets 9:16/16:9/1:1. → *Copiado: presets com nome das redes.*
7. **Microcopy honesto e estados de progresso** (InVideo, Pictory): sempre diz o que está a acontecer. → *Copiado: status em português + progresso %.*
8. **Histórico local das criações** (Submagic/OpusClip guardam projetos): → *Copiado: histórico em localStorage.*

## 3. O que NOSSOS concorrentes fazem que NÃO vamos copiar (e porquê)

- **Stock de vídeo pago (Getty/Storyblocks)**: preço proibitivo e licenciamento — a nossa resposta é Wikimedia Commons + fundo cinematográfico procedural.
- **Virality score / IA que "adivinha" hits**: exige LLM e histórico de engagement — não fingimos precisão que não temos.
- **Emoji automático por palavra**: exige LLM de contexto — fica no roadmap como upgrade honesto (quando houver API).
- **Dubbing multi-idioma com clonagem**: custo/legal fora do âmbito agora.
- **AI b-roll gerativo (Sora/Veo)**: sem serviço grátis estável — não expomos botão que falha.
- **Timeline editor completa**: Canva/CapCut já são timelines; o nosso nicho é faceless 1-clique — timeline é outra categoria.
- **watermark de plataformas terceiras**: nunca existiu no nosso.

## 4. Implementado nesta ronda (avançado)

- **5 estilos de legenda** com animação por palavra (destaque karaoke, pop com escala, caixa, neon com glow, mínimo).
- **Movimentos de câmara**: cinematográfico (suave), dinâmico (amplo), estático.
- **Transições entre cenas** via xfade do FFmpeg: dissolução, fade black, slide left, circle open, wipe left (ou nenhuma = corte com fade clássico).
- **Imagens CC grátis**: pesquisa no Wikimedia Commons + download server-side + uso direto como fundo (com crédito autor/licença no estúdio).
- **Resumo do projeto** passou a mostrar estilo de legenda, movimento, transição e créditos da imagem.

## 5. Roadmap honesto (por ordem de valor)

1. Emojis contextuais na legenda (precisa LLM com API key — a definir).
2. Kit de marca completo (logo PNG → watermark posicionável; fonte própria).
3. Múltiplas línguas de legenda (PT/EN) a partir do mesmo áudio (tradução manual assistida).
4. Agendamento direto para TikTok/YouTube (OAuth por plataforma).
5. Análise de retenção pós-publicação (insights, não "adivinhação").
6. Avatar/rosto opcional (serviço de avatar pago — só com consentimento explícito do utilizador).

## Fontes

- Pictory — pricing e features 2026: https://pictory.ai/pricing/ · https://affninja.com/pictory-review/ · https://youraisoft.com/pictory-review/
- InVideo AI — faceless generator, stock 16M+ iStock/Storyblocks/Shutterstock, Magic Box: https://invideo.io/make/ai-faceless-video-generator/ · https://unite.ai/invideo-review/ · https://generateur-video-ia.com/en/reviews/invideo-review
- Submagic — 35+ estilos animados, 118 línguas, brand kit, auto-edit: https://www.submagic.co/ai-caption · https://triedbyhumans.com/tools/submagic/review · https://ai.miraheze.org/wiki/Submagic
- OpusClip — vírality score 0–99, captions keyword highlight/emoji, reframe 9:16: https://www.opus.pro/tools/ai-video-captioning · https://aivideopicks.com/posts/opus-clip-review-2026.html · https://autoposting.ai/blog/opus-clip-review
- VEED — estilos animados (Karaoke, Box Highlight, Impact Pop, Dynamic), Brand Kit, 125 línguas: https://www.veed.io/tools/add-subtitles/animated-subtitles
- CapCut — auto captions karaoke + templates trending, mobile-first: https://listicler.com/best/best-video-editing-tools-with-happy-auto-caption-generation (ver listicles citados) · https://darebay.com/en/tools/auto-caption-apps
- Captions, Kapwing, Vizard — comparação de tiers grátis/pago: https://darebay.com/en/tools/auto-caption-apps
