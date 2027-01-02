# ⚡ ClipMaster AI PRO 2.0 - Guia Completo

## 🎯 O que há de novo na versão 2.0?

### 🎬 Legendas Premium Estilizadas
- **Fonte profissional**: Montserrat Bold (estilo TikTok/Reels)
- **Caixa de fundo semi-transparente** para legibilidade
- **Bordas grossas** pretas para contraste
- **Posicionamento inteligente** no terço inferior
- **Sincronização precisa** com o áudio original

### 📱 4 Formatos de Saída
| Formato | Dimensões | Uso Ideal |
|---|---|---|
| 9:16 | 1080x1920 | TikTok, Instagram Reels, YouTube Shorts |
| 1:1 | 1080x1080 | Feed Instagram, Facebook |
| 4:5 | 1080x1350 | Feed Facebook, Instagram retrato |
| 16:9 | 1920x1080 | YouTube, apresentações |

### 🎯 Resolução 1080p Full HD
- **CRF 18**: Qualidade visual premium
- **30 FPS**: Movimentos suaves
- **Codec H.264**: Compatibilidade universal
- **Bitrate otimizado**: ~2-4 Mbps para qualidade máxima

### 🧠 IA de Viralidade Avançada
O algoritmo analisa **5 fatores** para calcular o score de viralidade:

1. **Palavras-chave de impacto** (40pts) - 100+ palavras analisadas
2. **Perguntas e exclamações** (20pts) - Ganchos emocionais
3. **Densidade de conteúdo** (20pts) - Ritmo da fala
4. **Energia de áudio** (10pts) - Picos de volume
5. **Duração ideal** (10pts) - 30-90s é o melhor para shorts

### 🔊 Análise de Áudio Inteligente
- Detecta **picos de volume** em cada clip
- Identifica **momentos de alta energia**
- Calcula **dB médio e máximo**
- Mostra percentual de energia no preview

### 🎨 Color Grading Cinematográfico
| Estilo | Efeito | Uso |
|---|---|---|
| Vibrant | Saturação +40%, contraste +15% | TikTok, conteúdo jovem |
| Cinematic | Contraste +10%, saturação +20% | Narrativas, storytelling |
| Warm | Tons quentes, dourados | Motivacional, lifestyle |
| Cool | Tons frios, azulados | Tech, corporativo |
| Clean | Sem filtros | Conteúdo autêntico |

### 📝 Exportação SRT Profissional
- **Legendas sincronizadas** no formato SRT
- **Compatível** com Premiere, Final Cut, DaVinci Resolve
- **Editável** para ajustes finos
- **Unicode** para caracteres especiais

### 📦 Download em Lote (ZIP)
- Todos os **vídeos MP4**
- Todos os **arquivos SRT**
- Todas as **thumbnails** em alta resolução
- **Um único arquivo** para download

---

## 🎨 Estilos de Legenda

### TikTok (Padrão)
```
✅ Caixa preta semi-transparente no fundo
✅ Fonte grande (56px) Montserrat Bold
✅ Bordas grossas pretas (3px)
✅ Alto contraste para leitura em mobile
```

### Reels
```
✅ Sombra suave no texto
✅ Fonte média (48px)
✅ Cor de destaque rosa (#FF6B6B)
✅ Visual clean e moderno
```

### Cinematic
```
✅ Texto com borda fina
✅ Fonte elegante (42px)
✅ Cor dourada para destaques
✅ Visual dramático
```

### Clean
```
✅ Texto simples
✅ Fonte padrão (36px)
✅ Sem caixas ou efeitos
✅ Minimalista
```

---

## 📊 Métricas e Analytics

Cada clip gerado inclui:

| Métrica | Descrição |
|---|---|
| **Score de Viralidade** | 0-100 (quanto maior, mais potencial viral) |
| **Pico de Áudio** | Volume máximo em dB |
| **Duração** | Tempo do clip em segundos |
| **Formato** | Proporção de aspecto |
| **Resolução** | Qualidade em pixels |
| **Palavras-chave** | Termos de engajamento detectados |

---

## 🚀 Como Usar

### 1. Via Interface Web (Recomendado)
```
1. Acesse http://localhost:8000
2. Cole o link do YouTube
3. Escolha formato, resolução e estilo
4. Clique em "🚀 Gerar Shorts PRO"
5. Aguarde o processamento (~5-10 min)
6. Preview e download individual ou em lote
```

### 2. Via API
```bash
# Processar vídeo
curl -X POST "http://localhost:8000/api/process?url=URL&format=9:16&resolution=1080p&style=tiktok"

# Verificar status
curl http://localhost:8000/api/status/VIDEO_ID

# Download individual
curl -O http://localhost:8000/api/download/VIDEO_ID/clip_001

# Download SRT
curl -O http://localhost:8000/api/download-srt/VIDEO_ID/clip_001

# Download completo (ZIP)
curl -O http://localhost:8000/api/download-all/VIDEO_ID
```

---

## 🎯 Casos de Uso

### 📱 Criadores de Conteúdo
- Transformar vídeos longos em shorts virais
- Maximizar alcance em múltiplas plataformas
- Legendas automáticas para acessibilidade

### 🏢 Marketing Digital
- Criar anúncios em vídeo rapidamente
- Testar diferentes formatos e estilos
- A/B testing de conteúdo

### 🎓 Educação
- Transformar aulas em clips didáticos
- Legendas para estudantes
- Conteúdo para redes sociais educacionais

### 🎙️ Podcasts
- Cortes dos melhores momentos
- Legendas estilizadas estilo podcast
- Teasers para episodes completos

---

## ⚙️ Configurações Avançadas

### Ajustar Sensibilidade da IA
No arquivo `main.py`, modifique:
```python
# Threshold mínimo de score (mais baixo = mais clips)
if viral_score > 10:  # padrão: 10

# Número máximo de candidatos
for clip in candidates[:30]:  # padrão: 30
```

### Adicionar Novas Palavras-chave
```python
HIGHLIGHT_WORDS = {
    # Adicione suas palavras aqui
    'sua_palavra', 'outra_palavra',
    ...
}
```

### Novos Estilos de Legenda
```python
STYLE_PRESETS["meu_estilo"] = {
    "subtitles": "premium",
    "font_size": 50,
    "font_color": "white",
    "highlight_color": "#FF0000",
    "stroke_color": "black",
    "stroke_width": 3,
}
```

---

## 📈 Performance

| Vídeo | Duração | Clips | Tempo | Tamanho |
|---|---|---|---|---|
| Curto (5 min) | ~5 min | 3-5 | ~3 min | ~50 MB |
| Médio (15 min) | ~15 min | 5-8 | ~7 min | ~150 MB |
| Longo (60 min) | ~60 min | 8-12 | ~15 min | ~400 MB |

---

## 🔧 Troubleshooting

### Legendas não aparecem
- Verifique se o vídeo tem legendas disponíveis
- O YouTube precisa ter legendas em PT-BR, PT ou EN
- Vídeos sem legendas não são processados

### Processamento lento
- 1080p com legendas é mais pesado
- Use 720p para testes rápidos
- Feche outros programas que usam CPU

### Qualidade baixa
- Use resolução 1080p
- Escolha estilo "TikTok" para máximo contraste
- Ajuste o color grading para "Vibrant"

---

## 🎉 Resultados do Vídeo de Teste

**Vídeo**: "DISCIPLINA VENCE TUDO | Bernardinho"  
**Duração original**: 10:57  
**Clips gerados**: 4 shorts premium  
**Resolução**: 1080p Full HD  
**Formato**: 9:16 vertical  
**Legendas**: Estilo TikTok premium  
**Score médio**: 64 pontos de viralidade  
**Tamanho total**: 93 MB

---

**⚡ ClipMaster AI PRO 2.0 - Transforme vídeos em conteúdo viral!**
