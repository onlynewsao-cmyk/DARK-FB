import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, RefreshCw, Clock, Zap, Download, Share2,
  CheckCircle2, AlertCircle, Loader2, Calendar, TrendingUp,
  Play, Pause, Wifi, WifiOff, Globe, Instagram, Facebook
} from 'lucide-react';

// Styles
import '../styles/FootballLive.css';

// API-Football (gratuita até 100 req/dia)
// Registar em: https://www.api-football.com/
const API_FOOTBALL_BASE = 'https://v3.football.api-sports.io';
const API_KEY = localStorage.getItem('football-api-key') || '';

// Ligas disponíveis (mundial)
const LEAGUES = {
  // Europa
  1: { name: 'Liga Portuguesa', country: 'Portugal', flag: '🇵🇹' },
  39: { name: 'Premier League', country: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  140: { name: 'La Liga', country: 'Espanha', flag: '🇪🇸' },
  135: { name: 'Serie A', country: 'Itália', flag: '🇮🇹' },
  78: { name: 'Bundesliga', country: 'Alemanha', flag: '🇩🇪' },
  61: { name: 'Ligue 1', country: 'França', flag: '🇫🇷' },
  2: { name: 'Champions League', country: 'Europa', flag: '🏆' },
  3: { name: 'Europa League', country: 'Europa', flag: '🏆' },
  848: { name: 'Conference League', country: 'Europa', flag: '🏆' },
  // Américas
  71: { name: 'Brasileirão Série A', country: 'Brasil', flag: '🇧🇷' },
  128: { name: 'Liga MX', country: 'México', flag: '🇲🇽' },
  253: { name: 'MLS', country: 'EUA', flag: '🇺🇸' },
  128: { name: 'Liga Argentina', country: 'Argentina', flag: '🇦🇷' },
  // Internacional
  1: { name: 'Copa do Mundo', country: 'Mundial', flag: '🌍' },
  4: { name: 'Euro', country: 'Europa', flag: '🇪🇺' },
  9: { name: 'Copa América', country: 'Américas', flag: '🌎' },
};

class FootballLiveMatches extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      liveMatches: [],
      todayMatches: [],
      recentMatches: [],
      upcomingMatches: [],
      selectedLeague: 'all',
      isLoading: false,
      lastUpdate: null,
      autoRefresh: true,
      generatingCard: null,
      generatedContent: null,
      showPublishModal: false,
      error: null
    };
    this.refreshInterval = null;
  }

  componentDidMount() {
    this.fetchMatches();
    if (this.state.autoRefresh) {
      this.refreshInterval = setInterval(this.fetchMatches, 60000); // 1 min
    }
  }

  componentWillUnmount() {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
    }
  }

  fetchMatches = async () => {
    if (!API_KEY) {
      this.setState({ 
        error: 'Configure a sua API Key em Configurações → Futebol PRO',
        isLoading: false 
      });
      return;
    }

    this.setState({ isLoading: true, error: null });

    try {
      const today = new Date().toISOString().split('T')[0];
      
      // Fetch jogos ao vivo
      const liveResponse = await fetch(`${API_FOOTBALL_BASE}/fixtures?live=all`, {
        headers: { 'x-apisports-key': API_KEY }
      });
      const liveData = await liveResponse.json();

      // Fetch jogos de hoje
      const todayResponse = await fetch(`${API_FOOTBALL_BASE}/fixtures?date=${today}`, {
        headers: { 'x-apisports-key': API_KEY }
      });
      const todayData = await todayResponse.json();

      // Filtrar por liga selecionada
      const filterByLeague = (matches) => {
        if (this.state.selectedLeague === 'all') return matches;
        return matches.filter(m => m.league.id === parseInt(this.state.selectedLeague));
      };

      this.setState({
        liveMatches: filterByLeague(liveData.response || []),
        todayMatches: filterByLeague(todayData.response || []),
        lastUpdate: new Date(),
        isLoading: false
      });
    } catch (error) {
      console.error('Erro ao buscar jogos:', error);
      this.setState({ 
        error: 'Erro ao carregar jogos. Verifique a sua API Key.',
        isLoading: false 
      });
    }
  };

  generateQuickCard = async (match) => {
    this.setState({ generatingCard: match.fixture.id });

    try {
      // Gerar caption
      const caption = this.generateCaption(match);
      const hashtags = this.generateHashtags(match);

      // Gerar card visual (SVG → PNG)
      const cardSvg = this.generateCardSvg(match);
      
      this.setState({
        generatedContent: {
          match,
          caption,
          hashtags,
          cardSvg,
          platforms: ['Facebook', 'Instagram']
        },
        showPublishModal: true,
        generatingCard: null
      });
    } catch (error) {
      console.error('Erro ao gerar card:', error);
      this.setState({ generatingCard: null });
    }
  };

  generateCaption = (match) => {
    const { home, away } = match.teams;
    const { home: homeScore, away: awayScore } = match.goals;
    const status = match.fixture.status.short;
    
    let caption = '';
    
    if (status === 'LIVE' || status === '1H' || status === '2H' || status === 'HT') {
      caption = `⚽ AO VIVO!\n\n${home.name} ${homeScore || 0} - ${awayScore || 0} ${away.name}\n\n🏆 ${match.league.name}\n⏱ ${match.fixture.status.elapsed}'\n\nSiga os melhores momentos aqui! 🔥`;
    } else if (status === 'FT') {
      caption = `🏆 FIM DE JOGO!\n\n${home.name} ${homeScore || 0} - ${awayScore || 0} ${away.name}\n\n🏆 ${match.league.name}\n\nQue jogo! O que acharam do resultado? 💬`;
    } else if (status === 'NS' || status === 'TBD') {
      const date = new Date(match.fixture.date).toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
      caption = `🔜 PRÓXIMO JOGO!\n\n${home.name} vs ${away.name}\n\n🏆 ${match.league.name}\n📅 ${date}\n🏟 ${match.fixture.venue?.name || 'A definir'}\n\nQuem vai vencer? 💪`;
    }

    return caption;
  };

  generateHashtags = (match) => {
    const home = match.teams.home.name.replace(/\s/g, '');
    const away = match.teams.away.name.replace(/\s/g, '');
    const league = match.league.name.replace(/\s/g, '');
    
    return `#${home} #${away} #${league} #Futebol #AoVivo #Desporto #JogoDeHoje #FutebolPortugal`;
  };

  generateCardSvg = (match) => {
    const { home, away } = match.teams;
    const { home: homeScore, away: awayScore } = match.goals;
    const status = match.fixture.status.short;
    const league = match.league.name;
    
    return `
<svg width="1080" height="1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#1e293b;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#0f172a;stop-opacity:1" />
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" style="stop-color:#8b5cf6;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#a78bfa;stop-opacity:1" />
    </linearGradient>
  </defs>
  
  <!-- Background -->
  <rect width="1080" height="1080" fill="url(#bg)"/>
  
  <!-- Header -->
  <rect x="0" y="0" width="1080" height="120" fill="url(#accent)" opacity="0.2"/>
  <text x="540" y="75" font-family="Arial, sans-serif" font-size="36" font-weight="bold" fill="#c4b5fd" text-anchor="middle">
    ${league}
  </text>
  
  <!-- Teams -->
  <g transform="translate(150, 400)">
    <circle cx="0" cy="0" r="120" fill="#8b5cf6" opacity="0.1" stroke="#8b5cf6" stroke-width="3"/>
    <image href="${home.logo}" x="-60" y="-60" width="120" height="120"/>
    <text x="0" y="180" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#f8fafc" text-anchor="middle">
      ${home.name}
    </text>
  </g>
  
  <g transform="translate(930, 400)">
    <circle cx="0" cy="0" r="120" fill="#8b5cf6" opacity="0.1" stroke="#8b5cf6" stroke-width="3"/>
    <image href="${away.logo}" x="-60" y="-60" width="120" height="120"/>
    <text x="0" y="180" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#f8fafc" text-anchor="middle">
      ${away.name}
    </text>
  </g>
  
  <!-- Score -->
  <text x="540" y="450" font-family="Arial, sans-serif" font-size="120" font-weight="bold" fill="#f8fafc" text-anchor="middle">
    ${homeScore || 0} - ${awayScore || 0}
  </text>
  
  <!-- Status -->
  <rect x="440" y="520" width="200" height="60" rx="10" fill="${status === 'LIVE' ? '#ef4444' : '#10b981'}"/>
  <text x="540" y="560" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#ffffff" text-anchor="middle">
    ${status === 'LIVE' ? `⚽ ${match.fixture.status.elapsed}'` : status}
  </text>
  
  <!-- Footer -->
  <rect x="0" y="960" width="1080" height="120" fill="#000000" opacity="0.3"/>
  <text x="540" y="1020" font-family="Arial, sans-serif" font-size="24" fill="#94a3b8" text-anchor="middle">
    @CentralDark • ${new Date().toLocaleDateString('pt-PT')}
  </text>
</svg>
    `;
  };

  downloadCard = () => {
    const { generatedContent } = this.state;
    if (!generatedContent) return;

    const svg = generatedContent.cardSvg;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      const link = document.createElement('a');
      link.download = `football-card-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  publishToSocial = async (platform) => {
    const { generatedContent } = this.state;
    if (!generatedContent) return;

    // Aqui integraria com a API do Facebook/Instagram
    // Por agora, copia para clipboard
    const fullContent = `${generatedContent.caption}\n\n${generatedContent.hashtags}`;
    navigator.clipboard.writeText(fullContent);
    
    alert(`Conteúdo copiado! Agora publique no ${platform} com a imagem gerada.`);
  };

  render() {
    const { liveMatches, todayMatches, selectedLeague, isLoading, lastUpdate, generatingCard, generatedContent, showPublishModal, error } = this.state;
    const hasApiKey = !!API_KEY;

    if (!hasApiKey) {
      return (
        <div className="fl-page">
          <div className="fl-setup">
            <div className="fl-setup-icon">🔑</div>
            <h2>Configure a sua API Key</h2>
            <p>Para aceder aos jogos ao vivo e resultados, precisa de uma API Key gratuita da API-Football.</p>
            
            <div className="fl-setup-steps">
              <div className="fl-setup-step">
                <span className="fl-step-number">1</span>
                <div className="fl-step-content">
                  <h3>Registar conta gratuita</h3>
                  <p>Aceda a <a href="https://www.api-football.com/" target="_blank" rel="noopener noreferrer">api-football.com</a> e crie uma conta gratuita (100 requests/dia).</p>
                </div>
              </div>
              <div className="fl-setup-step">
                <span className="fl-step-number">2</span>
                <div className="fl-step-content">
                  <h3>Copiar a API Key</h3>
                  <p>Após registar, copie a sua API Key do dashboard.</p>
                </div>
              </div>
              <div className="fl-setup-step">
                <span className="fl-step-number">3</span>
                <div className="fl-step-content">
                  <h3>Colar abaixo</h3>
                  <input
                    type="text"
                    placeholder="Cole a sua API Key aqui..."
                    className="fl-setup-input"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.target.value.trim()) {
                        localStorage.setItem('football-api-key', e.target.value.trim());
                        window.location.reload();
                      }
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="fl-setup-info">
              <AlertCircle size={16} />
              <span>A API gratuita permite 100 requests por dia. Suficiente para uso pessoal.</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="fl-page">
        <div className="fl-header">
          <div className="fl-header-left">
            <h1>
              <Trophy size={28} color="#ef4444" />
              Jogos ao Vivo
            </h1>
            <p className="fl-subtitle">
              Resultados em tempo real de 15+ ligas mundiais
            </p>
          </div>
          <div className="fl-header-actions">
            <button
              onClick={this.fetchMatches}
              disabled={isLoading}
              className="fl-refresh-btn"
            >
              {isLoading ? (
                <Loader2 size={18} className="fl-spin" />
              ) : (
                <RefreshCw size={18} />
              )}
              Atualizar
            </button>
            {lastUpdate && (
              <span className="fl-last-update">
                Última atualização: {lastUpdate.toLocaleTimeString('pt-PT')}
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="fl-error">
            <AlertCircle size={20} />
            <span>{error}</span>
            <button onClick={() => window.location.href = '/settings'}>
              Configurar API Key
            </button>
          </div>
        )}

        {/* Liga Filter */}
        <div className="fl-league-filter">
          <button
            className={`fl-league-btn ${selectedLeague === 'all' ? 'active' : ''}`}
            onClick={() => this.setState({ selectedLeague: 'all' }, this.fetchMatches)}
          >
            <Globe size={16} />
            Todas
          </button>
          {Object.entries(LEAGUES).slice(0, 10).map(([id, league]) => (
            <button
              key={id}
              className={`fl-league-btn ${selectedLeague === id ? 'active' : ''}`}
              onClick={() => this.setState({ selectedLeague: id }, this.fetchMatches)}
            >
              {league.flag} {league.name}
            </button>
          ))}
        </div>

        {/* Live Matches */}
        {liveMatches.length > 0 && (
          <div className="fl-section">
            <h2>
              <Wifi size={20} color="#ef4444" />
              AO VIVO ({liveMatches.length})
            </h2>
            <div className="fl-matches-grid">
              {liveMatches.map(match => (
                <motion.div
                  key={match.fixture.id}
                  className="fl-match-card live"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="fl-match-header">
                    <span className="fl-league-badge">
                      {LEAGUES[match.league.id]?.flag} {match.league.name}
                    </span>
                    <span className="fl-live-badge">
                      🔴 {match.fixture.status.elapsed}'
                    </span>
                  </div>
                  <div className="fl-match-body">
                    <div className="fl-team">
                      <img src={match.teams.home.logo} alt={match.teams.home.name} className="fl-team-logo" />
                      <span className="fl-team-name">{match.teams.home.name}</span>
                    </div>
                    <div className="fl-score">
                      <span className="fl-score-home">{match.goals.home || 0}</span>
                      <span className="fl-score-divider">-</span>
                      <span className="fl-score-away">{match.goals.away || 0}</span>
                    </div>
                    <div className="fl-team">
                      <img src={match.teams.away.logo} alt={match.teams.away.name} className="fl-team-logo" />
                      <span className="fl-team-name">{match.teams.away.name}</span>
                    </div>
                  </div>
                  <button
                    className="fl-generate-btn"
                    onClick={() => this.generateQuickCard(match)}
                    disabled={generatingCard === match.fixture.id}
                  >
                    {generatingCard === match.fixture.id ? (
                      <Loader2 size={16} className="fl-spin" />
                    ) : (
                      <Zap size={16} />
                    )}
                    Gerar Card + Publicar
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Today Matches */}
        <div className="fl-section">
          <h2>
            <Calendar size={20} color="#3b82f6" />
            Jogos de Hoje ({todayMatches.length})
          </h2>
          <div className="fl-matches-grid">
            {todayMatches.slice(0, 12).map(match => (
              <motion.div
                key={match.fixture.id}
                className={`fl-match-card ${match.fixture.status.short === 'NS' ? 'upcoming' : 'finished'}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="fl-match-header">
                  <span className="fl-league-badge">
                    {LEAGUES[match.league.id]?.flag} {match.league.name}
                  </span>
                  <span className={`fl-status-badge ${match.fixture.status.short}`}>
                    {match.fixture.status.short === 'NS' ? '⏰ ' + new Date(match.fixture.date).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : '✓ FT'}
                  </span>
                </div>
                <div className="fl-match-body">
                  <div className="fl-team">
                    <img src={match.teams.home.logo} alt={match.teams.home.name} className="fl-team-logo" />
                    <span className="fl-team-name">{match.teams.home.name}</span>
                  </div>
                  <div className="fl-score">
                    <span className="fl-score-home">{match.goals.home || '-'}</span>
                    <span className="fl-score-divider">-</span>
                    <span className="fl-score-away">{match.goals.away || '-'}</span>
                  </div>
                  <div className="fl-team">
                    <img src={match.teams.away.logo} alt={match.teams.away.name} className="fl-team-logo" />
                    <span className="fl-team-name">{match.teams.away.name}</span>
                  </div>
                </div>
                <button
                  className="fl-generate-btn"
                  onClick={() => this.generateQuickCard(match)}
                  disabled={generatingCard === match.fixture.id}
                >
                  {generatingCard === match.fixture.id ? (
                    <Loader2 size={16} className="fl-spin" />
                  ) : (
                    <Zap size={16} />
                  )}
                  Gerar Card + Publicar
                </button>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Publish Modal */}
        <AnimatePresence>
          {showPublishModal && generatedContent && (
            <motion.div
              className="fl-modal-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => this.setState({ showPublishModal: false })}
            >
              <motion.div
                className="fl-modal"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2>Conteúdo Gerado</h2>
                
                <div className="fl-modal-preview">
                  <div className="fl-modal-card-preview">
                    <div dangerouslySetInnerHTML={{ __html: generatedContent.cardSvg }} />
                  </div>
                </div>

                <div className="fl-modal-content">
                  <div className="fl-modal-caption">
                    <label>Legenda:</label>
                    <textarea
                      value={generatedContent.caption}
                      onChange={(e) => this.setState({
                        generatedContent: { ...generatedContent, caption: e.target.value }
                      })}
                      rows={6}
                    />
                  </div>

                  <div className="fl-modal-hashtags">
                    <label>Hashtags:</label>
                    <input
                      type="text"
                      value={generatedContent.hashtags}
                      onChange={(e) => this.setState({
                        generatedContent: { ...generatedContent, hashtags: e.target.value }
                      })}
                    />
                  </div>
                </div>

                <div className="fl-modal-actions">
                  <button onClick={this.downloadCard} className="fl-modal-btn primary">
                    <Download size={18} />
                    Download PNG
                  </button>
                  <button onClick={() => this.publishToSocial('Facebook')} className="fl-modal-btn">
                    <Facebook size={18} />
                    Copiar para Facebook
                  </button>
                  <button onClick={() => this.publishToSocial('Instagram')} className="fl-modal-btn">
                    <Instagram size={18} />
                    Copiar para Instagram
                  </button>
                  <button
                    onClick={() => this.setState({ showPublishModal: false })}
                    className="fl-modal-btn secondary"
                  >
                    Cancelar
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }
}

export default FootballLiveMatches;
