import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, Target, Users, Calendar, TrendingUp, Zap,
  Download, Eye, Edit3, Plus, Trash2, Copy, Share2,
  CheckCircle2, Clock, AlertCircle, Image as ImageIcon,
  Video, Hash, AtSign, Globe, Instagram, Facebook, Twitter,
  ChevronDown, ChevronUp, Save, RefreshCw, Sparkles, BarChart3,
  Wifi
} from 'lucide-react';

// Styles
import '../styles/FootballContent.css';

// Componentes
import FootballVisualGenerator from '../components/FootballVisualGenerator';
import FootballStandings from '../components/FootballStandings';
import FootballLiveMatches from '../components/FootballLiveMatches';

// Templates de conteúdo
const CONTENT_TEMPLATES = [
  {
    id: 'pre-match',
    name: 'Pré-Jogo',
    icon: '🏟️',
    color: '#3b82f6',
    description: 'Antevisão do jogo, análise tática, escalação provável',
    platforms: ['Instagram', 'Facebook', 'Twitter'],
    fields: ['home_team', 'away_team', 'competition', 'date', 'time', 'stadium', 'key_players', 'tactical_analysis']
  },
  {
    id: 'lineup',
    name: 'Escalação',
    icon: '👥',
    color: '#8b5cf6',
    description: 'Onze inicial, formação tática, substitutos',
    platforms: ['Instagram', 'Facebook', 'Twitter'],
    fields: ['team', 'formation', 'starting_xi', 'substitutes', 'coach', 'opposition']
  },
  {
    id: 'live-match',
    name: 'Durante Jogo',
    icon: '⚽',
    color: '#ef4444',
    description: 'Goloooo, momentos chave, atualizações em tempo real',
    platforms: ['Instagram Stories', 'Twitter', 'Facebook'],
    fields: ['home_team', 'away_team', 'score', 'scorer', 'minute', 'event_type', 'description']
  },
  {
    id: 'post-match',
    name: 'Pós-Jogo',
    icon: '🏆',
    color: '#10b981',
    description: 'Resultado final, resumo, melhores momentos, análise',
    platforms: ['Instagram', 'Facebook', 'Twitter'],
    fields: ['home_team', 'away_team', 'final_score', 'key_moments', 'motm', 'stats', 'quotes']
  },
  {
    id: 'player-highlight',
    name: 'Destaque Jogador',
    icon: '⭐',
    color: '#f59e0b',
    description: 'Perfil de jogador, estatísticas, conquistas',
    platforms: ['Instagram', 'Facebook'],
    fields: ['player_name', 'position', 'team', 'age', 'nationality', 'stats', 'achievements', 'quote']
  },
  {
    id: 'transfer',
    name: 'Transferência',
    icon: '💼',
    color: '#ec4899',
    description: 'Contratação, renovação, saída de jogador',
    platforms: ['Instagram', 'Facebook', 'Twitter'],
    fields: ['player_name', 'from_team', 'to_team', 'fee', 'contract_length', 'quote', 'shirt_number']
  },
  {
    id: 'training',
    name: 'Treino',
    icon: '💪',
    color: '#06b6d4',
    description: 'Sessão de treino, preparação, bastidores',
    platforms: ['Instagram Stories', 'Facebook'],
    fields: ['team', 'focus', 'attendance', 'highlights', 'quote', 'next_match']
  },
  {
    id: 'news',
    name: 'Notícia',
    icon: '📰',
    color: '#64748b',
    description: 'Últimas notícias, rumores, comunicados oficiais',
    platforms: ['Instagram', 'Facebook', 'Twitter'],
    fields: ['headline', 'summary', 'source', 'tags', 'image_url', 'full_text']
  },
  {
    id: 'stats',
    name: 'Estatísticas',
    icon: '📊',
    color: '#a855f7',
    description: 'Dados, números, recordes, classificações',
    platforms: ['Instagram', 'Twitter'],
    fields: ['title', 'stat_type', 'player_or_team', 'value', 'comparison', 'context']
  },
  {
    id: 'matchday',
    name: 'Dia de Jogo',
    icon: '🔥',
    color: '#f97316',
    description: 'Informações do dia, horário, onde assistir, expectativas',
    platforms: ['Instagram', 'Facebook', 'Twitter'],
    fields: ['home_team', 'away_team', 'competition', 'kickoff', 'venue', 'tv_channels', 'referee', 'weather']
  }
];

// Competições populares
const COMPETITIONS = [
  'Liga Portuguesa',
  'Premier League',
  'La Liga',
  'Serie A',
  'Bundesliga',
  'Ligue 1',
  'Champions League',
  'Europa League',
  'Conference League',
  'Copa do Mundo',
  'Euro',
  'Copa América',
  'Supertaça',
  'Taça de Portugal',
  'Taça da Liga'
];

// Posições
const POSITIONS = [
  'Guarda-Redes',
  'Defesa Central',
  'Lateral Direito',
  'Lateral Esquerdo',
  'Médio Defensivo',
  'Médio Centro',
  'Médio Ofensivo',
  'Extremo Direito',
  'Extremo Esquerdo',
  'Avançado Centro'
];

function FootballContentPage() {
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [formData, setFormData] = useState({});
  const [generatedContent, setGeneratedContent] = useState(null);
  const [savedContents, setSavedContents] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState('create'); // create, history, visual, standings
  const [editingContent, setEditingContent] = useState(null);
  const [visualMode, setVisualMode] = useState('cards'); // cards, standings

  // Carregar conteúdos guardados
  useEffect(() => {
    const saved = localStorage.getItem('football-contents');
    if (saved) {
      try {
        setSavedContents(JSON.parse(saved));
      } catch (e) {
        console.error('Erro ao carregar conteúdos guardados:', e);
      }
    }
  }, []);

  const handleTemplateSelect = (template) => {
    setSelectedTemplate(template);
    setFormData({});
    setGeneratedContent(null);
    setEditingContent(null);
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const generateContent = () => {
    if (!selectedTemplate || Object.keys(formData).length === 0) {
      alert('Preencha todos os campos obrigatórios');
      return;
    }

    setIsGenerating(true);

    // Simular geração de conteúdo (aqui pode integrar com IA real)
    setTimeout(() => {
      const content = createContentFromTemplate(selectedTemplate, formData);
      setGeneratedContent(content);
      setIsGenerating(false);
    }, 1500);
  };

  const createContentFromTemplate = (template, data) => {
    const now = new Date();
    const dateStr = now.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });

    let caption = '';
    let hashtags = [];

    switch (template.id) {
      case 'pre-match':
        caption = `🏟️ PRÉ-JOGO\n\n${data.home_team} vs ${data.away_team}\n🏆 ${data.competition}\n📅 ${data.date || dateStr} | ⏰ ${data.time || '--:--'}\n📍 ${data.stadium || 'A definir'}\n\n${data.tactical_analysis || 'Análise tática em breve...'}\n\nJogadores chave: ${data.key_players || 'A confirmar'}`;
        hashtags = ['#PréJogo', '#Futebol', data.competition?.replace(/\s/g, '') || '#Competição', `#${data.home_team?.replace(/\s/g, '') || 'Casa'}`, `#${data.away_team?.replace(/\s/g, '') || 'Visitante'}`];
        break;

      case 'lineup':
        caption = `👥 ESCALAÇÃO OFICIAL\n\n${data.team}\n📋 Formação: ${data.formation}\n👨‍💼 Treinador: ${data.coach}\n\nXI Inicial:\n${data.starting_xi}\n\nSuplentes:\n${data.substitutes}\n\nVamos ${data.team}! 💪`;
        hashtags = ['#Escalação', '#XI', '#Futebol', `#${data.team?.replace(/\s/g, '') || 'Time'}`, '#Vamos'];
        break;

      case 'live-match':
        caption = `${data.event_type === 'goal' ? '⚽ GOOOOOLOOOOO! 🎉' : data.event_type === 'red' ? '🟥 CARTÃO VERMELHO!' : '⚽ AÇÃO!'}\n\n${data.minute}' - ${data.home_team} ${data.score || '0-0'} ${data.away_team}\n\n${data.scorer ? `Marcador: ${data.scorer}` : ''}\n${data.description || ''}`;
        hashtags = ['#GOLO', '#Futebol', '#AoVivo', `#${data.home_team?.replace(/\s/g, '') || 'Casa'}`, `#${data.away_team?.replace(/\s/g, '') || 'Visitante'}`];
        break;

      case 'post-match':
        caption = `🏆 RESULTADO FINAL\n\n${data.home_team} ${data.final_score} ${data.away_team}\n\n🔥 Momentos chave:\n${data.key_moments}\n\n⭐ Jogador do jogo: ${data.motm}\n\n${data.quotes || ''}\n\nParabéns ${data.home_team}! 🎉`;
        hashtags = ['#PósJogo', '#Vitória', '#Futebol', '#Resultado', '#FimDeJogo'];
        break;

      case 'player-highlight':
        caption = `⭐ DESTAQUE: ${data.player_name}\n\n🎯 Posição: ${data.position}\n🏢 Clube: ${data.team}\n🎂 Idade: ${data.age}\n🌍 Nacionalidade: ${data.nationality}\n\n📊 Estatísticas:\n${data.stats}\n\n🏆 Conquistas:\n${data.achievements}\n\n"${data.quote || 'Sempre a dar tudo em campo!'}"`;
        hashtags = ['#Destaque', '#Jogador', '#Futebol', '#Estatísticas', `#${data.player_name?.replace(/\s/g, '') || 'Jogador'}`];
        break;

      case 'transfer':
        caption = `💼 TRANSFERÊNCIA CONFIRMADA!\n\n${data.player_name} junta-se ao ${data.to_team}!\n\nDe: ${data.from_team}\nPara: ${data.to_team}\n💰 Valor: ${data.fee}\n📝 Contrato: ${data.contract_length}\n👕 Camisa: #${data.shirt_number}\n\n"${data.quote || 'Feliz por estar aqui!'}"\n\nBem-vindo! 🎉`;
        hashtags = ['#Transferência', '#Contratação', '#Futebol', '#Mercado', '#NovoJogador'];
        break;

      default:
        caption = `Conteúdo gerado em ${dateStr} às ${timeStr}\n\n${JSON.stringify(data, null, 2)}`;
        hashtags = ['#Futebol', '#Conteúdo'];
    }

    return {
      id: Date.now(),
      template: template.id,
      templateName: template.name,
      templateIcon: template.icon,
      templateColor: template.color,
      caption,
      hashtags: hashtags.join(' '),
      platforms: template.platforms,
      data,
      createdAt: now.toISOString(),
      status: 'draft'
    };
  };

  const saveContent = () => {
    if (!generatedContent) return;

    const updatedContents = [...savedContents, generatedContent];
    setSavedContents(updatedContents);
    localStorage.setItem('football-contents', JSON.stringify(updatedContents));
    alert('Conteúdo guardado com sucesso!');
  };

  const deleteContent = (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este conteúdo?')) return;

    const updatedContents = savedContents.filter(c => c.id !== id);
    setSavedContents(updatedContents);
    localStorage.setItem('football-contents', JSON.stringify(updatedContents));
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    alert('Copiado para a área de transferência!');
  };

  const getFieldLabel = (field) => {
    const labels = {
      home_team: 'Time da Casa',
      away_team: 'Time Visitante',
      competition: 'Competição',
      date: 'Data',
      time: 'Horário',
      stadium: 'Estádio',
      key_players: 'Jogadores Chave',
      tactical_analysis: 'Análise Tática',
      team: 'Time',
      formation: 'Formação (ex: 4-3-3)',
      starting_xi: 'XI Inicial',
      substitutes: 'Suplentes',
      coach: 'Treinador',
      opposition: 'Adversário',
      score: 'Placar',
      scorer: 'Marcador',
      minute: 'Minuto',
      event_type: 'Tipo de Evento',
      description: 'Descrição',
      final_score: 'Placar Final',
      key_moments: 'Momentos Chave',
      motm: 'Jogador do Jogo',
      stats: 'Estatísticas',
      quotes: 'Declarações',
      player_name: 'Nome do Jogador',
      position: 'Posição',
      age: 'Idade',
      nationality: 'Nacionalidade',
      achievements: 'Conquistas',
      quote: 'Citação',
      from_team: 'Time de Origem',
      to_team: 'Time de Destino',
      fee: 'Valor da Transferência',
      contract_length: 'Duração do Contrato',
      shirt_number: 'Número da Camisa',
      focus: 'Foco do Treino',
      attendance: 'Presentes',
      highlights: 'Destaques',
      next_match: 'Próximo Jogo',
      headline: 'Título',
      summary: 'Resumo',
      source: 'Fonte',
      tags: 'Tags',
      image_url: 'URL da Imagem',
      full_text: 'Texto Completo',
      title: 'Título',
      stat_type: 'Tipo de Estatística',
      player_or_team: 'Jogador ou Time',
      value: 'Valor',
      comparison: 'Comparação',
      context: 'Contexto',
      kickoff: 'Horário de Início',
      venue: 'Local',
      tv_channels: 'Canais de TV',
      referee: 'Árbitro',
      weather: 'Clima'
    };
    return labels[field] || field;
  };

  const renderFieldInput = (field) => {
    const value = formData[field] || '';
    
    if (field === 'competition') {
      return (
        <select
          value={value}
          onChange={(e) => handleInputChange(field, e.target.value)}
          className="fc-input"
        >
          <option value="">Selecione uma competição</option>
          {COMPETITIONS.map(comp => (
            <option key={comp} value={comp}>{comp}</option>
          ))}
        </select>
      );
    }

    if (field === 'position') {
      return (
        <select
          value={value}
          onChange={(e) => handleInputChange(field, e.target.value)}
          className="fc-input"
        >
          <option value="">Selecione uma posição</option>
          {POSITIONS.map(pos => (
            <option key={pos} value={pos}>{pos}</option>
          ))}
        </select>
      );
    }

    if (field === 'event_type') {
      return (
        <select
          value={value}
          onChange={(e) => handleInputChange(field, e.target.value)}
          className="fc-input"
        >
          <option value="">Selecione o tipo</option>
          <option value="goal">Golo</option>
          <option value="red">Cartão Vermelho</option>
          <option value="yellow">Cartão Amarelo</option>
          <option value="substitution">Substituição</option>
          <option value="penalty">Penálti</option>
          <option value="injury">Lesão</option>
        </select>
      );
    }

    if (field === 'formation') {
      return (
        <select
          value={value}
          onChange={(e) => handleInputChange(field, e.target.value)}
          className="fc-input"
        >
          <option value="">Selecione uma formação</option>
          <option value="4-3-3">4-3-3</option>
          <option value="4-4-2">4-4-2</option>
          <option value="3-5-2">3-5-2</option>
          <option value="4-2-3-1">4-2-3-1</option>
          <option value="5-3-2">5-3-2</option>
          <option value="4-5-1">4-5-1</option>
          <option value="3-4-3">3-4-3</option>
        </select>
      );
    }

    if (['tactical_analysis', 'key_moments', 'stats', 'achievements', 'description', 'full_text'].includes(field)) {
      return (
        <textarea
          value={value}
          onChange={(e) => handleInputChange(field, e.target.value)}
          placeholder={getFieldLabel(field)}
          className="fc-textarea"
          rows={4}
        />
      );
    }

    return (
      <input
        type="text"
        value={value}
        onChange={(e) => handleInputChange(field, e.target.value)}
        placeholder={getFieldLabel(field)}
        className="fc-input"
      />
    );
  };

  return (
    <div className="fc-page">
      <div className="fc-header">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1>
            <Trophy size={28} color="#10b981" />
            Conteúdos de Futebol
          </h1>
          <p className="fc-subtitle">
            Crie conteúdos profissionais para redes sociais em segundos
          </p>
        </motion.div>

        <div className="fc-badges">
          <span className="fc-badge">⚽ 10 Templates</span>
          <span className="fc-badge">🎨 Personalizável</span>
          <span className="fc-badge">📱 Multi-plataforma</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="fc-tabs">
        <button
          className={`fc-tab ${activeTab === 'create' ? 'active' : ''}`}
          onClick={() => setActiveTab('create')}
        >
          <Plus size={18} />
          Criar Conteúdo
        </button>
        <button
          className={`fc-tab ${activeTab === 'visual' ? 'active' : ''}`}
          onClick={() => setActiveTab('visual')}
        >
          <ImageIcon size={18} />
          Cards Visuais
        </button>
        <button
          className={`fc-tab ${activeTab === 'standings' ? 'active' : ''}`}
          onClick={() => setActiveTab('standings')}
        >
          <BarChart3 size={18} />
          Classificação
        </button>
        <button
          className={`fc-tab ${activeTab === 'live' ? 'active' : ''}`}
          onClick={() => setActiveTab('live')}
        >
          <Wifi size={18} color="#ef4444" />
          <span style={{ color: '#ef4444' }}>LIVE</span>
        </button>
        <button
          className={`fc-tab ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          <Clock size={18} />
          Histórico ({savedContents.length})
        </button>
      </div>

      {/* Create Tab */}
      {activeTab === 'create' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fc-create"
        >
          {!selectedTemplate ? (
            <>
              <h2>Escolha um template</h2>
              <div className="fc-templates-grid">
                {CONTENT_TEMPLATES.map((template) => (
                  <motion.div
                    key={template.id}
                    className="fc-template-card"
                    style={{ borderColor: template.color }}
                    whileHover={{ scale: 1.02, y: -4 }}
                    onClick={() => handleTemplateSelect(template)}
                  >
                    <div className="fc-template-icon" style={{ background: `${template.color}20` }}>
                      {template.icon}
                    </div>
                    <h3>{template.name}</h3>
                    <p>{template.description}</p>
                    <div className="fc-template-platforms">
                      {template.platforms.map(platform => (
                        <span key={platform} className="fc-platform-tag">{platform}</span>
                      ))}
                    </div>
                  </motion.div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="fc-editor-header">
                <button
                  className="fc-back-btn"
                  onClick={() => {
                    setSelectedTemplate(null);
                    setFormData({});
                    setGeneratedContent(null);
                  }}
                >
                  ← Voltar
                </button>
                <div className="fc-editor-info">
                  <span className="fc-editor-icon">{selectedTemplate.icon}</span>
                  <h2>{selectedTemplate.name}</h2>
                </div>
              </div>

              {!generatedContent ? (
                <div className="fc-form-section">
                  <h3>Preencha os dados</h3>
                  <div className="fc-form-grid">
                    {selectedTemplate.fields.map(field => (
                      <div key={field} className="fc-form-field">
                        <label>{getFieldLabel(field)}</label>
                        {renderFieldInput(field)}
                      </div>
                    ))}
                  </div>

                  <button
                    className="fc-generate-btn"
                    onClick={generateContent}
                    disabled={isGenerating}
                  >
                    {isGenerating ? (
                      <>
                        <RefreshCw size={18} className="fc-spin" />
                        Gerando...
                      </>
                    ) : (
                      <>
                        <Sparkles size={18} />
                        Gerar Conteúdo
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="fc-preview-section">
                  <h3>Conteúdo gerado</h3>
                  
                  <div className="fc-preview-card">
                    <div className="fc-preview-header">
                      <span className="fc-preview-template">
                        {generatedContent.templateIcon} {generatedContent.templateName}
                      </span>
                      <span className="fc-preview-date">
                        {new Date(generatedContent.createdAt).toLocaleString('pt-PT')}
                      </span>
                    </div>

                    <div className="fc-preview-caption">
                      {generatedContent.caption}
                    </div>

                    <div className="fc-preview-hashtags">
                      {generatedContent.hashtags}
                    </div>

                    <div className="fc-preview-platforms">
                      <span>Publicar em:</span>
                      {generatedContent.platforms.map(platform => (
                        <span key={platform} className="fc-platform-badge">{platform}</span>
                      ))}
                    </div>

                    <div className="fc-preview-actions">
                      <button className="fc-action-btn primary" onClick={saveContent}>
                        <Save size={16} />
                        Guardar
                      </button>
                      <button
                        className="fc-action-btn"
                        onClick={() => copyToClipboard(`${generatedContent.caption}\n\n${generatedContent.hashtags}`)}
                      >
                        <Copy size={16} />
                        Copiar
                      </button>
                      <button
                        className="fc-action-btn"
                        onClick={() => setGeneratedContent(null)}
                      >
                        <Edit3 size={16} />
                        Editar
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </motion.div>
      )}

      {/* Visual Cards Tab */}
      {activeTab === 'visual' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fc-visual"
        >
          <h2>📊 Criar Cards Visuais</h2>
          <p className="fc-visual-subtitle">
            Gere cards profissionais com placares, logos e estatísticas
          </p>
          <FootballVisualGenerator />
        </motion.div>
      )}

      {/* Standings Tab */}
      {activeTab === 'standings' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fc-visual"
        >
          <h2>🏆 Criar Tabela de Classificação</h2>
          <p className="fc-visual-subtitle">
            Gere tabelas de classificação com logos, pontos e estatísticas
          </p>
          <FootballStandings />
        </motion.div>
      )}

      {/* Live Tab */}
      {activeTab === 'live' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fc-live"
        >
          <FootballLiveMatches />
        </motion.div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fc-history"
        >
          {savedContents.length === 0 ? (
            <div className="fc-empty-state">
              <Trophy size={64} color="#64748b" />
              <h3>Nenhum conteúdo guardado</h3>
              <p>Comece a criar conteúdos profissionais agora!</p>
              <button
                className="fc-empty-btn"
                onClick={() => setActiveTab('create')}
              >
                <Plus size={18} />
                Criar primeiro conteúdo
              </button>
            </div>
          ) : (
            <div className="fc-history-grid">
              {savedContents.map(content => (
                <motion.div
                  key={content.id}
                  className="fc-history-card"
                  style={{ borderColor: content.templateColor }}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="fc-history-header">
                    <span className="fc-history-icon">{content.templateIcon}</span>
                    <div className="fc-history-meta">
                      <h3>{content.templateName}</h3>
                      <span>{new Date(content.createdAt).toLocaleDateString('pt-PT')}</span>
                    </div>
                  </div>

                  <div className="fc-history-preview">
                    {content.caption.substring(0, 150)}...
                  </div>

                  <div className="fc-history-actions">
                    <button
                      className="fc-history-btn"
                      onClick={() => copyToClipboard(`${content.caption}\n\n${content.hashtags}`)}
                      title="Copiar"
                    >
                      <Copy size={16} />
                    </button>
                    <button
                      className="fc-history-btn danger"
                      onClick={() => deleteContent(content.id)}
                      title="Excluir"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}

export default FootballContentPage;
