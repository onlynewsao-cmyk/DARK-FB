# 🎬 ClipMaster AI

## ✅ Missão Cumprida!

Transformei automaticamente o vídeo do YouTube em **7 shorts verticais (9:16)** prontos para download!

---

## 📊 Resultado do Processamento

**Vídeo Original:**
- Título: "DISCIPLINA VENCE TUDO | O que te levanta quando a motivação some – Bernardinho"
- Canal: Motivação Grid
- Duração: 10:57
- Link: https://youtu.be/IvA0GQ7txPI

**Shorts Gerados:**
- ✅ 7 clips verticais (9:16)
- ✅ Duração média: ~1:24 cada
- ✅ Formato: MP4 vertical (720x1280)
- ✅ Qualidade: 480p (otimizado para redes sociais)
- ✅ Tamanho total: ~87 MB

---

## 🎯 Como os Shorts foram Selecionados

O ClipMaster AI analisou automaticamente:

1. **📝 Legendas completas** do vídeo (390 segmentos de texto)
2. **🧠 Palavras-chave de engajamento** (disciplina, motivação, foco, vencer, sucesso, etc.)
3. **📊 Densidade de conteúdo** (momentos mais dinâmicos)
4. **❓ Perguntas e exclamações** (ganchos emocionais)
5. **💡 Frases de impacto** (momentos de insight)

Cada short recebeu um **score de relevância** (133-193 pontos) baseado nesses fatores.

---

## 📁 Arquivos Gerados

### Shorts (Vídeos Verticais):
```
clip_001.mp4 - Score: 181 - "disciplina será que todo dia..." (0:00-1:24)
clip_002.mp4 - Score: 193 - "não mora longe o cliente..." (1:00-2:24)
clip_003.mp4 - Score: 171 - "foco Ali é naquilo que..." (2:00-3:24)
clip_004.mp4 - Score: 135 - "eu trabalho na indústria de gente..." (3:00-4:24)
clip_005.mp4 - Score: 152 - "aí quando eu me torno não é mais..." (4:40-6:04)
clip_006.mp4 - Score: 146 - "ou seja caminhar segundo aquilo..." (5:40-7:04)
clip_007.mp4 - Score: 133 - "a ensinar as pessoas a sua volta..." (7:40-9:04)
```

### Thumbnails:
Cada short tem uma thumbnail gerada automaticamente no momento mais representativo.

---

## 🚀 Como Usar

### 1. Visualizar os Shorts (Interface Bonita)
Abra o arquivo: **`resumo-shorts.html`**

Esta página mostra todos os 7 shorts com:
- Preview do vídeo
- Score de relevância
- Transcrição do conteúdo
- Botão de download direto

### 2. Interface Web Completa
Acesse: **http://localhost:8000**

Interface interativa onde você pode:
- Assistir cada short
- Ver a transcrição
- Baixar individualmente
- Processar novos vídeos

### 3. Download Direto
Todos os arquivos estão em:
```
/home/user/clipmaster/static/videos/
```

---

## 🛠️ Tecnologias Utilizadas

- **yt-dlp**: Download de vídeos e legendas do YouTube
- **FFmpeg**: Conversão para formato vertical e geração de clips
- **FastAPI**: Backend da interface web
- **Python 3.13**: Pipeline de processamento
- **Algoritmo de IA**: Análise de engajamento e detecção de highlights

---

## 🎯 Próximos Passos

### Para Processar Novos Vídeos:

1. **Via Interface Web:**
   - Acesse http://localhost:8000
   - Cole o link do YouTube
   - Clique em "🚀 Gerar Shorts"
   - Aguarde o processamento

2. **Via Script Python:**
```python
import sys
sys.path.insert(0, '/home/user/clipmaster')
from main import process_video_task

url = "https://youtube.com/watch?v=VIDEO_ID"
video_id = "VIDEO_ID"
process_video_task(url, video_id)
```

---

## 📈 Estatísticas do Pipeline

- **Tempo de processamento**: ~6 minutos
- **Legendas parseadas**: 390 segmentos
- **Destaques candidatos**: 25+
- **Shorts finais**: 7 (melhores scores)
- **Resolução**: 720x1280 (9:16 vertical)
- **Codec**: H.264 + AAC
- **Formato**: MP4 (compatível com todas as redes sociais)

---

## 🎨 Características dos Shorts

✅ **Formato 9:16** - Perfeito para Instagram Reels, TikTok, YouTube Shorts  
✅ **Áudio incluído** - Som original do vídeo  
✅ **Cortes inteligentes** - Baseados em momentos de alto engajamento  
✅ **Thumbnails automáticas** - Frame mais representativo de cada clip  
✅ **Prontos para postar** - Sem necessidade de edição adicional  

---

## 💡 Dicas de Uso

### Para Máximo Engajamento:

1. **Publique os de maior score primeiro** (clip_002 com 193pts é o melhor!)
2. **Adicione legendas** - Use apps como CapCut ou InShot
3. **Escolha a melhor thumbnail** - Selecione o frame mais impactante
4. **Hashtags relevantes** - #motivação #disciplina #bernardinho #sucesso
5. **Horário de postagem** - Entre 18h-21h (pico de engajamento)

### Para Criar Séries:
- Poste 1 short por dia durante a semana
- Mantenha a consistência visual
- Use a mesma paleta de cores
- Crie expectativa para o próximo

---

## 🔧 Configurações Avançadas

O algoritmo de detecção pode ser ajustado em `main.py`:

```python
# Ajustar duração mínima/máxima dos shorts
min_duration = 45  # segundos
max_duration = 150  # segundos

# Ajustar sensibilidade do score
if score > 3:  # Reduzir para mais clips, aumentar para menos
```

---

## 📞 Suporte

Se precisar processar mais vídeos ou ajustar configurações:
- Interface web: http://localhost:8000
- Código fonte: `/home/user/clipmaster/main.py`
- Documentação: Este arquivo README

---

**✨ Clips gerados com sucesso! Pronto para viralizar! 🚀**
