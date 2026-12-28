# Central Dark

Dashboard unificado com identidade visual própria e abas para:

- Central
- Publicações
- Agendados
- Mensagens
- Análises
- Gerador de vídeos
- Contas
- Configurações
- Ajuda

## Estúdio de vídeo (Gerador de vídeos)

A aba **Gerador de vídeos** é um estúdio completo com modo simples e modo avançado, em três formatos: vídeo narrado, cartão de quote (PNG) e API externa opcional.

- **Fluxo automático (1 clique)**: escreva só o tema — o endpoint `/auto-script` monta o roteiro e encadeia narração → legendas → MP4. Duas opções no estúdio: **IA grátis** (Pollinations, sem chave; português, inglês ou espanhol — o estúdio usa a voz do idioma escolhido) ou **modelos PT-BR determinísticos** (5 estruturas: pergunta, gancho, história, 3 pilares, erro comum — nada é inventado). Sem chave, o plano anónimo do Pollinations limita a ≈1 texto/45 s por rede; se a IA falhar em português, o estúdio cai automaticamente para os modelos PT-BR e avisa (inglês/espanhol devolvem aviso honesto). Defina `POLLINATIONS_API_KEY` no serviço para uso sem limite. Roteiro editável, inclusive para rever o texto da IA antes de publicar.
- **Emoji nas legendas**: emojis escritos no roteiro (ou incluídos pela IA) aparecem nas legendas queimadas e no `.srt`; a voz TTS nunca os pronuncia (são removidos do texto da narração e devolvidos às legendas depois). Em fundos de slide/cartões (texto renderizado por PIL, sem suporte a glifos de emoji), os emojis são omitidos — nunca aparecem caixas "tofu". Em produção, o Docker instala `fonts-noto-color-emoji` e o libass desenha os emojis a preto-e-branco (sem caixas).
- **Legendas avançadas**: 6 estilos por palavra (destaque karaoke, pop com escala, caixa, neon com glow, mínimo, palavra-chave para contas profissionais) + cor/tamanho/posição. Regras baseadas em pesquisa de retenção (≥1 s por linha, teto de ~34 chars/linha em vertical, quebra em pontuação, 1 cor de acento) — ver `docs/CENTRAL_DARK_CAPTIONS_RESEARCH.md`.
- **Imagens na web (grátis)**: pesquisa no Wikimedia Commons (licença CC/domínio público) e download direto no estúdio (`/images/search`, `/images/download`) — crédito de autor/licença visível.
- **Imagem gerada por IA (grátis ou GPU próprio)**: crie o visual direto no estúdio a partir de um prompt (`/images/generate`, até 480 caracteres): 6 estilos (cinematic, anime, cartoon, 3D, pintura, neon) × 3 formatos, pré-visualização com seed reutilizável e botão "Usar como fundo". Cadeia de fontes grátis→própria: **1)** com `GPU_WORKER_URL`+`GPU_WORKER_KEY` no serviço `dark-fb`: worker próprio na Northflank (FLUX schnell, sem marca d'água, sem limite); **2)** com `CLOUDFLARE_ACCOUNT_ID`+`CLOUDFLARE_API_TOKEN` (conta Cloudflare grátis, sem cartão): **Cloudflare Workers AI** — FLUX.1 schnell, 10.000 neurónios/dia por conta (~170 imagens 1024×1024, reseta 00:00 UTC), sem marca d'água, saída sempre ~1024×1024 (o estúdio recorta ao formato); **3)** sem nada configurado: Pollinations/Sana anónimo (≈1 imagem/45 s, com marca d'água pollinations.ai). Se a fonte preferida falhar (ex.: worker em baixo ou quota do Cloudflare esgotada), cai automaticamente para a seguinte. O provider que gerou cada imagem é devolvido no JSON e mostrado no estúdio. O microcopy do estúdio avisa: personagens protegidos (ex.: Naruto, Kurama) podem ser experimentados em privado, mas não publicados comercialmente sem licença. Se a montagem xfade falhar, o vídeo é montado na mesma (fallback para concat) em vez de falhar o trabalho. Ver `NORTHFLANK_GPU.md` (worker GPU: estado honesto do código, checklist de deploy, custos, licenças).
- **B-roll grátis (Pexels)**: vídeos reais em movimento como fundo do vídeo (`/broll/search` + `/broll/download`) — o salto de "slideshow" para "minidocumentário". Pesquisa com orientação correta por formato (portrait/landscape/square), clips loopados até à narração, marca própria desenhada no vídeo (barra de progresso, contador de cena, @centraldark) e legendas por cima. Crédito do autor visível no estúdio (obrigatório sob os termos da Pexels). Precisa de `PEXELS_API_KEY` no serviço (chave grátis em pexels.com/api, 200 pedidos/h · 20.000/mês); sem a chave, a secção avisa e nada parte. O caminho de vídeo-como-fundo foi validado de ponta-a-ponta com um clip de teste (ver `showcase/broll/teste-broll-pipeline.mp4`); a pesquisa Pexels em si só foi testada quando a chave for configurada.
- **Movimento & transições**: Ken Burns sincronizado por cena (arranca e termina em z=1.0 — a moldura nunca é cortada) com 3 presets + 6 transições xfade (dissolvência, fade negro, slide, círculo, wipe, corte seco).
- Ver também `docs/CENTRAL_DARK_COMPETITOR_MAP.md` (mapa da concorrência: UI, preços e o que adotámos).
- **Modo simples**: escolha voz, formato (9:16, 16:9 ou 1:1), ative/desative legendas e gere — um clique.
- **Modo avançado**: roteiro por cenas; 11 vozes edge-tts (pt-BR/pt-PT/en-US/es-ES) com velocidade, tom e volume + pré-escuta; legendas com cor (5 opções), tamanho e posição (baixo/centro/topo); fundo em gradiente premium ou imagem enviada; música ambiente, nenhuma ou MP3 enviado; marca d'água opcional; histórico das últimas criações (localStorage).
- **Cartão de quote**: gera PNG 1080×1080/1080×1920 com 6 paletas, texto e kicker.
- **Pré-visualização de voz**: sintetiza 10s com as ajustes atuais.
- **API externa opcional**: o backend usa `VIDEO_API_URL` e `VIDEO_API_KEY`; a chave nunca é exposta no frontend.

Arquitetura: React → API Node (`/api/video/*`) → proxy multipart para o serviço Python em `video_site` (narração edge-tts + slides Pillow + FFmpeg com zoompan, fades, ASS burn-in com karaoke e loudnorm). MP4 H.264 + AAC, com SRT separado.

### Variáveis de ambiente

### Variáveis de ambiente

| Variável | Função |
| --- | --- |
| `VIDEO_GENERATOR_ENABLED` | Ativa o serviço local. Define como `false` para desligar. |
| `VIDEO_PORT` | Porta interna do gerador Python. Padrão: `5001`. |
| `PYTHON_BIN` | Binário Python. Padrão: `python3`. |
| `VIDEO_API_URL` | Endpoint da API externa de vídeo. |
| `VIDEO_API_KEY` | Chave da API externa, somente no backend. |
| `VIDEO_API_TIMEOUT_MS` | Timeout da chamada externa. Padrão: `120000`. |

### Execução local

```bash
python -m pip install -r video_site/requirements.txt
npm install
VIDEO_GENERATOR_ENABLED=true npm run dev
```

O backend inicia o serviço Python automaticamente quando `VIDEO_GENERATOR_ENABLED` não é `false`.

### Docker / Northflank

O `Dockerfile` instala Python, pip, ffmpeg-free (via imageio-ffmpeg), `fonts-liberation`, `fonts-dejavu-core` e `fonts-noto-color-emoji` (necessárias para queimar as legendas ASS, incluindo emojis) e as dependências do gerador. O backend inicia o serviço Python internamente e expõe a API pelo proxy `/api/video` (`/generate`, `/status`, `/videos/*`, `/upload`, `/voice-preview`, `/quote`).

## Limitações honestas

- O gerador local cria cenas com texto e fundo; não replica clipes de IA avançados do Higgsfield.
- Não é possível garantir resultados superiores a IAs pagas sem benchmarks.
- A narração online depende de conexão e pode variar.
- A API externa depende do provedor, dos limites e dos custos.

## Segurança

- Nunca commite tokens, `.env` ou arquivos de credenciais.
- Como um token do GitHub foi compartilhado neste chat, recomendo revogá-lo e gerar um novo após o push.
