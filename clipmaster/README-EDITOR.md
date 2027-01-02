# ✏️ ClipMaster Editor Manual

## 🎯 O que é?

Interface web completa para **editar manualmente** os clips gerados automaticamente pelo ClipMaster AI.

## 🚀 Como Acessar

```
http://localhost:8000/editor?video=IvA0GQ7txPI
```

Substitua `IvA0GQ7txPI` pelo ID do seu vídeo.

---

## 🎨 Funcionalidades

### 📊 Timeline Visual
- **Barra de timeline** mostrando o vídeo completo
- **Segmentos coloridos** representando cada clip
- **Clique nos segmentos** para selecionar o clip
- **Indicador de duração** do vídeo original

### ✂️ Edição de Clips

#### 1. **Ajustar Tempo (Start/End)**
- **Sliders visuais** para definir início e fim
- **Tempo real** mostrado em formato MM:SS
- **Validação automática** (mínimo 5 segundos)
- **Atualização automática** no servidor

#### 2. **Editar Título**
- **Campo editável** inline
- **Salva automaticamente** ao mudar
- **Reflete na interface** instantaneamente

#### 3. **Editar Transcrição**
- **Área de texto** para editar legendas
- **Útil para corrigir** erros de transcrição
- **Sincroniza com SRT** gerado

#### 4. **Reordenar Clips**
- **Drag and drop** intuitivo
- **Arraste o ícone ⋮⋮** para reordenar
- **Re-indexação automática** dos IDs
- **Salva a nova ordem** no servidor

#### 5. **Adicionar Clip Manual**
- **Botão "Adicionar Clip Manual"**
- Define tempo de início e fim
- **Transcrição automática** das legendas
- **Pronto para renderizar**

#### 6. **Remover Clip**
- **Botão 🗑** em cada clip
- **Confirmação** antes de deletar
- **Remove arquivos** associados (MP4, SRT, thumbnail)

#### 7. **Re-renderizar**
- **Botão "🔄 Re-renderizar"**
- **Gera novo vídeo** com os tempos ajustados
- **Progresso em tempo real**
- **Atualiza automaticamente** ao concluir

### 👁️ Preview
- **Player de vídeo** integrado
- **Clique em qualquer clip** para visualizar
- **Stats em tempo real**: duração, score, início, fim
- **Interface 9:16** para preview fiel

### 📦 Ações Globais
- **Baixar Todos (ZIP)**: Exporta tudo de uma vez
- **Voltar ao Início**: Retorna para a página principal
- **Adicionar Clip**: Cria novo clip manual

---

## 🔧 Endpoints da API

### GET `/api/clips/{video_id}`
Lista todos os clips com metadados completos.

```json
{
  "video_id": "IvA0GQ7txPI",
  "video_info": {"duration": 656, "path": "/static/videos/..."},
  "clips": [...],
  "total_clips": 6
}
```

### PUT `/api/clip/{video_id}/{clip_id}`
Atualiza propriedades de um clip.

```json
{
  "start_time": 30,
  "end_time": 102,
  "title": "Novo título",
  "transcript": "Texto da transcrição"
}
```

### DELETE `/api/clip/{video_id}/{clip_id}`
Remove um clip e seus arquivos.

### POST `/api/clips/reorder`
Reordena clips pela lista de IDs.

```json
["clip_003", "clip_001", "clip_002"]
```

### POST `/api/clip/add`
Adiciona novo clip manual.

```json
{
  "start_time": 100,
  "end_time": 130
}
```

### POST `/api/clip/render`
Re-renderiza um clip específico (processamento em background).

---

## 💡 Fluxo de Trabalho Típico

### 1. **Gerar Clips Automaticamente**
- Use a página principal (`http://localhost:8000`)
- Cole o link do YouTube
- Aguarde a geração automática

### 2. **Abrir o Editor**
- Acesse `http://localhost:8000/editor?video=VIDEO_ID`
- Visualize todos os clips gerados

### 3. **Ajustar Tempos**
- Clique em um clip para expandir
- Ajuste os sliders de início/fim
- Observe o preview atualizado

### 4. **Editar Conteúdo**
- Corrija títulos
- Ajuste transcrições
- Reordene se necessário

### 5. **Re-renderizar**
- Clique em "🔄 Re-renderizar"
- Aguarde o processamento
- Preview atualizado automaticamente

### 6. **Exportar**
- Baixe clips individuais
- Ou baixe tudo em ZIP

---

## 🎯 Casos de Uso

### 📱 Criadores de Conteúdo
- Ajustar clips para timing perfeito
- Corrigir transcrições antes de postar
- Reordenar para narrativa ideal

### 🎬 Editores Profissionais
- Refinar cortes automáticos
- Adicionar clips manuais específicos
- Preparar para edição final em Premiere/DaVinci

### 📊 Analistas de Conteúdo
- Testar diferentes durações
- Comparar scores de viralidade
- Otimizar para engajamento

---

## 🔍 Dicas

### ⚡ Atalhos
- **Clique no segmento da timeline** → Seleciona clip
- **Clique no título** → Edita inline
- **Arraste ⋮⋮** → Reordena
- **Slider** → Ajusta tempo (atualiza automaticamente)

### 🎯 Boas Práticas
1. **Sempre visualize antes de renderizar**
2. **Mínimo 5 segundos** por clip (recomendado)
3. **Máximo 90 segundos** para shorts virais
4. **Teste múltiplas durações** para encontrar o ideal

### 🚨 Limitações Conhecidas
- **Re-renderização** leva 1-3 minutos por clip
- **Preview** só funciona se clip já foi renderizado
- **Drag & drop** funciona melhor em desktop

---

## 📁 Arquivos

```
clipmaster/
├── templates/
│   └── editor.html          # Interface do editor
├── main.py                  # Backend (endpoints do editor)
├── static/
│   ├── videos/              # Clips gerados
│   └── thumbnails/          # Thumbnails
└── README-EDITOR.md         # Este arquivo
```

---

## 🚀 Próximas Melhorias (Roadmap)

### Fase 1 (Atual)
- ✅ Edição de tempo
- ✅ Edição de título
- ✅ Edição de transcrição
- ✅ Reordenar (drag & drop)
- ✅ Adicionar clip manual
- ✅ Remover clip
- ✅ Re-renderizar
- ✅ Preview integrado

### Fase 2 (Em Desenvolvimento)
- ⏳ Edição visual de legendas (word-by-word)
- ⏳ Preview em tempo real durante edição
- ⏳ Undo/Redo
- ⏳ Templates de clips
- ⏳ Exportar projeto (JSON)

### Fase 3 (Futuro)
- 🔮 Edição de múltiplos vídeos
- 🔮 Colaboração em equipe
- 🔮 Versionamento de clips
- 🔮 Integração com Adobe Premiere
- 🔮 API GraphQL

---

**✨ Editor Manual - Controle total sobre seus clips! ✨**
