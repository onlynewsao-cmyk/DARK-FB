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

## Gerador de vídeos

A aba **Gerador de vídeos** oferece duas opções:

1. **Local gratuito**: React → API Node → proxy para o serviço Python em `video_site` → narração `edge-tts` (pt-BR/pt-PT) + slides Pillow premium (gradiente diagonal, glows, vinheta, tipografia centrada, marca d'água numérica e barra de progresso) + movimento Ken Burns no FFmpeg (zoom/pan alternado, fade in/out) + pad ambiente opcional (`AMBIENT_MUSIC=false` desliga) → MP4 H.264 1080×1920 (ou 1280×720).
2. **API externa opcional**: o backend usa `VIDEO_API_URL` e `VIDEO_API_KEY`; a chave nunca é exposta no frontend.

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

O `Dockerfile` instala Python, pip e as dependências do gerador. O backend inicia o serviço Python internamente e expõe a API pelo proxy `/api/video`.

## Limitações honestas

- O gerador local cria cenas com texto e fundo; não replica clipes de IA avançados do Higgsfield.
- Não é possível garantir resultados superiores a IAs pagas sem benchmarks.
- A narração online depende de conexão e pode variar.
- A API externa depende do provedor, dos limites e dos custos.

## Segurança

- Nunca commite tokens, `.env` ou arquivos de credenciais.
- Como um token do GitHub foi compartilhado neste chat, recomendo revogá-lo e gerar um novo após o push.
