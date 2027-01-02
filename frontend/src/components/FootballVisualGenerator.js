import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy, Download, Upload, Image as ImageIcon, RefreshCw,
  Plus, Trash2, Save, Edit3, Eye, Share2, CheckCircle2,
  AlertCircle, Loader2, Globe, Search
} from 'lucide-react';

// Estilos
import '../styles/FootballVisual.css';

// API de logos (football-data.org - gratuita)
const FOOTBALL_API_BASE = 'https://api.football-data.org/v4';
const FOOTBALL_API_TOKEN = process.env.REACT_APP_FOOTBALL_DATA_TOKEN || '';

// Alternativa: usar logos do Wikipedia/CDN público
const LOGO_FALLBACK_BASE = 'https://upload.wikimedia.org/wikipedia';

class FootballVisualGenerator extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      homeTeam: '',
      awayTeam: '',
      homeScore: 0,
      awayScore: 0,
      competition: '',
      date: '',
      status: 'FT', // FT = Full Time, HT = Half Time, Live
      homeLogo: null,
      awayLogo: null,
      scorers: [],
      cardType: 'simple', // simple, detailed, stats
      isGenerating: false,
      showPreview: false,
      teamSearch: '',
      searchResults: []
    };
    this.cardRef = React.createRef();
  }

  // Buscar logo do time via API
  searchTeam = async (query) => {
    if (!query || query.length < 3) {
      this.setState({ searchResults: [] });
      return;
    }

    try {
      // Tentar com API oficial (requer token)
      if (FOOTBALL_API_TOKEN) {
        const response = await fetch(
          `${FOOTBALL_API_BASE}/teams?name=${encodeURIComponent(query)}`,
          {
            headers: {
              'X-Auth-Token': FOOTBALL_API_TOKEN
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          if (data.teams && data.teams.length > 0) {
            return data.teams.map(team => ({
              id: team.id,
              name: team.name,
              logo: team.crest,
              shortName: team.shortName
            }));
          }
        }
      }

      // Fallback: buscar em CDN público (sem API key)
      // Usar API do Wikipedia para buscar logos
      const wikiResponse = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(query)}&prop=pageimages&format=json&pithumbsize=200&origin=*`
      );
      
      if (wikiResponse.ok) {
        const wikiData = await wikiResponse.json();
        const pages = wikiData.query?.pages || {};
        const firstPage = Object.values(pages)[0];
        
        if (firstPage?.thumbnail?.source) {
          return [{
            id: Date.now(),
            name: query,
            logo: firstPage.thumbnail.source,
            shortName: query.substring(0, 3).toUpperCase()
          }];
        }
      }

      return [];
    } catch (error) {
      console.error('Erro ao buscar time:', error);
      return [];
    }
  };

  handleTeamSearch = async (field, query) => {
    this.setState({ teamSearch: query });
    const results = await this.searchTeam(query);
    this.setState({ searchResults: results });
  };

  selectTeam = (field, team) => {
    this.setState({
      [field === 'home' ? 'homeTeam' : 'awayTeam']: team.name,
      [field === 'home' ? 'homeLogo' : 'awayLogo']: team.logo,
      searchResults: [],
      teamSearch: ''
    });
  };

  handleLogoUpload = (field, event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        this.setState({
          [field === 'home' ? 'homeLogo' : 'awayLogo']: e.target.result
        });
      };
      reader.readAsDataURL(file);
    }
  };

  addScorer = () => {
    this.setState({
      scorers: [...this.state.scorers, { player: '', minute: '', team: 'home' }]
    });
  };

  updateScorer = (index, field, value) => {
    const scorers = [...this.state.scorers];
    scorers[index][field] = value;
    this.setState({ scorers });
  };

  removeScorer = (index) => {
    this.setState({
      scorers: this.state.scorers.filter((_, i) => i !== index)
    });
  };

  generateCard = () => {
    this.setState({ showPreview: true, isGenerating: true });
    setTimeout(() => {
      this.setState({ isGenerating: false });
    }, 500);
  };

  downloadCard = async () => {
    if (!this.cardRef.current) return;

    try {
      // Usar html2canvas se disponível, senão SVG
      const html2canvas = (await import('html2canvas')).default;
      
      const canvas = await html2canvas(this.cardRef.current, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        allowTaint: true
      });

      const link = document.createElement('a');
      link.download = `football-card-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (error) {
      console.error('Erro ao gerar imagem:', error);
      alert('Para exportar como imagem, instale html2canvas: npm install html2canvas');
    }
  };

  renderSimpleCard = () => {
    const { homeTeam, awayTeam, homeScore, awayScore, homeLogo, awayLogo, competition, date, status } = this.state;

    return (
      <div className="fv-card fv-card-simple" ref={this.cardRef}>
        <div className="fv-card-header">
          <span className="fv-competition">{competition || 'Amigável'}</span>
          <span className="fv-date">{date || new Date().toLocaleDateString('pt-PT')}</span>
        </div>

        <div className="fv-card-body">
          <div className="fv-team fv-team-home">
            {homeLogo ? (
              <img src={homeLogo} alt={homeTeam} className="fv-logo" crossOrigin="anonymous" />
            ) : (
              <div className="fv-logo-placeholder">🏠</div>
            )}
            <span className="fv-team-name">{homeTeam || 'Casa'}</span>
          </div>

          <div className="fv-score">
            <span className="fv-score-home">{homeScore}</span>
            <span className="fv-score-divider">-</span>
            <span className="fv-score-away">{awayScore}</span>
            {status && <span className="fv-status">{status}</span>}
          </div>

          <div className="fv-team fv-team-away">
            {awayLogo ? (
              <img src={awayLogo} alt={awayTeam} className="fv-logo" crossOrigin="anonymous" />
            ) : (
              <div className="fv-logo-placeholder">✈️</div>
            )}
            <span className="fv-team-name">{awayTeam || 'Visitante'}</span>
          </div>
        </div>
      </div>
    );
  };

  renderDetailedCard = () => {
    const { homeTeam, awayTeam, homeScore, awayScore, homeLogo, awayLogo, competition, date, scorers, status } = this.state;

    return (
      <div className="fv-card fv-card-detailed" ref={this.cardRef}>
        <div className="fv-card-header">
          <span className="fv-competition">{competition || 'Amigável'}</span>
          <span className="fv-date">{date || new Date().toLocaleDateString('pt-PT')}</span>
          {status && <span className="fv-status-badge">{status}</span>}
        </div>

        <div className="fv-card-body">
          <div className="fv-team fv-team-home">
            {homeLogo ? (
              <img src={homeLogo} alt={homeTeam} className="fv-logo-large" crossOrigin="anonymous" />
            ) : (
              <div className="fv-logo-placeholder-large">🏠</div>
            )}
            <span className="fv-team-name-large">{homeTeam || 'Casa'}</span>
          </div>

          <div className="fv-score-large">
            <div className="fv-score-row">
              <span className="fv-score-home">{homeScore}</span>
              <span className="fv-score-divider">-</span>
              <span className="fv-score-away">{awayScore}</span>
            </div>
            {status && <span className="fv-status-text">
              {status === 'FT' ? 'Fim do Jogo' : status === 'HT' ? 'Intervalo' : status}
            </span>}
          </div>

          <div className="fv-team fv-team-away">
            {awayLogo ? (
              <img src={awayLogo} alt={awayTeam} className="fv-logo-large" crossOrigin="anonymous" />
            ) : (
              <div className="fv-logo-placeholder-large">✈️</div>
            )}
            <span className="fv-team-name-large">{awayTeam || 'Visitante'}</span>
          </div>
        </div>

        {scorers.length > 0 && (
          <div className="fv-card-footer">
            <div className="fv-scorers">
              {scorers.filter(s => s.team === 'home').map((scorer, i) => (
                <div key={`home-${i}`} className="fv-scorer">
                  ⚽ {scorer.player} {scorer.minute}'
                </div>
              ))}
              {scorers.filter(s => s.team === 'away').map((scorer, i) => (
                <div key={`away-${i}`} className="fv-scorer away">
                  {scorer.player} {scorer.minute}' ⚽
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  render() {
    const { cardType, homeTeam, awayTeam, homeScore, awayScore, competition, date, status, scorers, isGenerating, showPreview, searchResults } = this.state;

    return (
      <div className="fv-generator">
        <div className="fv-form">
          <h3>📊 Criar Card Visual</h3>

          {/* Tipo de Card */}
          <div className="fv-field">
            <label>Tipo de Card</label>
            <div className="fv-card-types">
              <button
                className={`fv-type-btn ${cardType === 'simple' ? 'active' : ''}`}
                onClick={() => this.setState({ cardType: 'simple' })}
              >
                Simples
              </button>
              <button
                className={`fv-type-btn ${cardType === 'detailed' ? 'active' : ''}`}
                onClick={() => this.setState({ cardType: 'detailed' })}
              >
                Detalhado
              </button>
            </div>
          </div>

          {/* Competição */}
          <div className="fv-field">
            <label>Competição</label>
            <input
              type="text"
              value={competition}
              onChange={(e) => this.setState({ competition: e.target.value })}
              placeholder="Ex: Liga Portuguesa"
              className="fv-input"
            />
          </div>

          {/* Data */}
          <div className="fv-field">
            <label>Data</label>
            <input
              type="date"
              value={date}
              onChange={(e) => this.setState({ date: e.target.value })}
              className="fv-input"
            />
          </div>

          {/* Status */}
          <div className="fv-field">
            <label>Status</label>
            <select
              value={status}
              onChange={(e) => this.setState({ status: e.target.value })}
              className="fv-input"
            >
              <option value="FT">Fim do Jogo</option>
              <option value="HT">Intervalo</option>
              <option value="Live">Ao Vivo</option>
              <option value="NS">Não Iniciado</option>
            </select>
          </div>

          {/* Time da Casa */}
          <div className="fv-field">
            <label>Time da Casa</label>
            <div className="fv-team-input">
              <input
                type="text"
                value={homeTeam}
                onChange={(e) => {
                  this.setState({ homeTeam: e.target.value });
                  this.handleTeamSearch('home', e.target.value);
                }}
                placeholder="Ex: FC Porto"
                className="fv-input"
              />
              <input
                type="number"
                value={homeScore}
                onChange={(e) => this.setState({ homeScore: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className="fv-input fv-score-input"
                min="0"
              />
            </div>
            {searchResults.length > 0 && (
              <div className="fv-search-results">
                {searchResults.map(team => (
                  <div key={team.id} className="fv-search-item" onClick={() => this.selectTeam('home', team)}>
                    {team.logo && <img src={team.logo} alt={team.name} className="fv-search-logo" />}
                    <span>{team.name}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="fv-logo-upload">
              <label className="fv-upload-btn">
                <Upload size={16} />
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => this.handleLogoUpload('home', e)}
                  style={{ display: 'none' }}
                />
              </label>
              {this.state.homeLogo && (
                <span className="fv-logo-preview">✓ Logo carregado</span>
              )}
            </div>
          </div>

          {/* Time Visitante */}
          <div className="fv-field">
            <label>Time Visitante</label>
            <div className="fv-team-input">
              <input
                type="text"
                value={awayTeam}
                onChange={(e) => {
                  this.setState({ awayTeam: e.target.value });
                  this.handleTeamSearch('away', e.target.value);
                }}
                placeholder="Ex: SL Benfica"
                className="fv-input"
              />
              <input
                type="number"
                value={awayScore}
                onChange={(e) => this.setState({ awayScore: parseInt(e.target.value) || 0 })}
                placeholder="0"
                className="fv-input fv-score-input"
                min="0"
              />
            </div>
            <div className="fv-logo-upload">
              <label className="fv-upload-btn">
                <Upload size={16} />
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => this.handleLogoUpload('away', e)}
                  style={{ display: 'none' }}
                />
              </label>
              {this.state.awayLogo && (
                <span className="fv-logo-preview">✓ Logo carregado</span>
              )}
            </div>
          </div>

          {/* Goleadores (apenas para detalhado) */}
          {cardType === 'detailed' && (
            <div className="fv-field">
              <label>Goleadores</label>
              {scorers.map((scorer, index) => (
                <div key={index} className="fv-scorer-row">
                  <input
                    type="text"
                    value={scorer.player}
                    onChange={(e) => this.updateScorer(index, 'player', e.target.value)}
                    placeholder="Jogador"
                    className="fv-input"
                  />
                  <input
                    type="text"
                    value={scorer.minute}
                    onChange={(e) => this.updateScorer(index, 'minute', e.target.value)}
                    placeholder="Min"
                    className="fv-input fv-minute-input"
                  />
                  <select
                    value={scorer.team}
                    onChange={(e) => this.updateScorer(index, 'team', e.target.value)}
                    className="fv-input"
                  >
                    <option value="home">Casa</option>
                    <option value="away">Visitante</option>
                  </select>
                  <button
                    onClick={() => this.removeScorer(index)}
                    className="fv-remove-btn"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <button onClick={this.addScorer} className="fv-add-scorer">
                <Plus size={16} />
                Adicionar Goleador
              </button>
            </div>
          )}

          {/* Botões */}
          <div className="fv-actions">
            <button
              onClick={this.generateCard}
              disabled={isGenerating}
              className="fv-btn fv-btn-primary"
            >
              {isGenerating ? (
                <>
                  <Loader2 size={18} className="fv-spin" />
                  Gerando...
                </>
              ) : (
                <>
                  <Eye size={18} />
                  Gerar Card
                </>
              )}
            </button>
          </div>
        </div>

        {/* Preview */}
        {showPreview && (
          <div className="fv-preview">
            <h3>Preview</h3>
            <div className="fv-preview-card">
              {cardType === 'simple' ? this.renderSimpleCard() : this.renderDetailedCard()}
            </div>
            <button
              onClick={this.downloadCard}
              className="fv-btn fv-btn-download"
            >
              <Download size={18} />
              Download PNG
            </button>
          </div>
        )}
      </div>
    );
  }
}

export default FootballVisualGenerator;
