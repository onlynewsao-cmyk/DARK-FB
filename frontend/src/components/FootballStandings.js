import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy, Download, Plus, Trash2, Eye, Loader2, Upload
} from 'lucide-react';

class FootballStandings extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      competition: '',
      season: '',
      teams: [],
      isGenerating: false,
      showPreview: false
    };
    this.tableRef = React.createRef();
  }

  addTeam = () => {
    this.setState({
      teams: [...this.state.teams, {
        position: this.state.teams.length + 1,
        name: '',
        logo: null,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0
      }]
    });
  };

  updateTeam = (index, field, value) => {
    const teams = [...this.state.teams];
    teams[index][field] = value;
    
    // Calcular pontos automaticamente
    if (['won', 'drawn', 'lost'].includes(field)) {
      teams[index].points = (teams[index].won * 3) + teams[index].drawn;
    }
    
    // Calcular diferença de gols
    if (['goalsFor', 'goalsAgainst'].includes(field)) {
      teams[index].goalDifference = teams[index].goalsFor - teams[index].goalsAgainst;
    }
    
    this.setState({ teams });
  };

  removeTeam = (index) => {
    const teams = this.state.teams.filter((_, i) => i !== index);
    // Reordenar posições
    teams.forEach((team, i) => {
      team.position = i + 1;
    });
    this.setState({ teams });
  };

  handleLogoUpload = (index, event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const teams = [...this.state.teams];
        teams[index].logo = e.target.result;
        this.setState({ teams });
      };
      reader.readAsDataURL(file);
    }
  };

  sortTeams = () => {
    const sorted = [...this.state.teams].sort((a, b) => {
      // Ordenar por pontos
      if (b.points !== a.points) return b.points - a.points;
      // Se empate, por diferença de gols
      if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
      // Se empate, por gols marcados
      return b.goalsFor - a.goalsFor;
    });
    
    // Atualizar posições
    sorted.forEach((team, i) => {
      team.position = i + 1;
    });
    
    this.setState({ teams: sorted });
  };

  generateTable = () => {
    this.sortTeams();
    this.setState({ showPreview: true, isGenerating: true });
    setTimeout(() => {
      this.setState({ isGenerating: false });
    }, 500);
  };

  downloadTable = async () => {
    if (!this.tableRef.current) return;

    try {
      const html2canvas = (await import('html2canvas')).default;
      
      const canvas = await html2canvas(this.tableRef.current, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        allowTaint: true
      });

      const link = document.createElement('a');
      link.download = `standings-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (error) {
      console.error('Erro ao gerar imagem:', error);
      alert('Para exportar como imagem, instale html2canvas: npm install html2canvas');
    }
  };

  render() {
    const { competition, season, teams, isGenerating, showPreview } = this.state;

    return (
      <div className="fv-generator">
        <div className="fv-form">
          <h3>📊 Criar Tabela de Classificação</h3>

          {/* Competição */}
          <div className="fv-field">
            <label>Competição</label>
            <input
              type="text"
              value={competition}
              onChange={(e) => this.setState({ competition: e.target.value })}
              placeholder="Ex: Liga Portuguesa 2026/27"
              className="fv-input"
            />
          </div>

          {/* Temporada */}
          <div className="fv-field">
            <label>Temporada</label>
            <input
              type="text"
              value={season}
              onChange={(e) => this.setState({ season: e.target.value })}
              placeholder="Ex: 2026/27"
              className="fv-input"
            />
          </div>

          {/* Times */}
          <div className="fv-field">
            <label>Times ({teams.length})</label>
            {teams.map((team, index) => (
              <div key={index} className="fv-standings-row">
                <div className="fv-standings-row-header">
                  <span className="fv-position">#{team.position}</span>
                  <button
                    onClick={() => this.removeTeam(index)}
                    className="fv-remove-btn"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="fv-standings-row-body">
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) => this.updateTeam(index, 'name', e.target.value)}
                    placeholder="Nome do time"
                    className="fv-input"
                  />

                  <label className="fv-upload-btn">
                    <Upload size={16} />
                    Logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => this.handleLogoUpload(index, e)}
                      style={{ display: 'none' }}
                    />
                  </label>

                  <div className="fv-stats-grid">
                    <input
                      type="number"
                      value={team.played}
                      onChange={(e) => this.updateTeam(index, 'played', parseInt(e.target.value) || 0)}
                      placeholder="J"
                      className="fv-input fv-stat-input"
                      min="0"
                    />
                    <input
                      type="number"
                      value={team.won}
                      onChange={(e) => this.updateTeam(index, 'won', parseInt(e.target.value) || 0)}
                      placeholder="V"
                      className="fv-input fv-stat-input"
                      min="0"
                    />
                    <input
                      type="number"
                      value={team.drawn}
                      onChange={(e) => this.updateTeam(index, 'drawn', parseInt(e.target.value) || 0)}
                      placeholder="E"
                      className="fv-input fv-stat-input"
                      min="0"
                    />
                    <input
                      type="number"
                      value={team.lost}
                      onChange={(e) => this.updateTeam(index, 'lost', parseInt(e.target.value) || 0)}
                      placeholder="D"
                      className="fv-input fv-stat-input"
                      min="0"
                    />
                    <input
                      type="number"
                      value={team.goalsFor}
                      onChange={(e) => this.updateTeam(index, 'goalsFor', parseInt(e.target.value) || 0)}
                      placeholder="GM"
                      className="fv-input fv-stat-input"
                      min="0"
                    />
                    <input
                      type="number"
                      value={team.goalsAgainst}
                      onChange={(e) => this.updateTeam(index, 'goalsAgainst', parseInt(e.target.value) || 0)}
                      placeholder="GS"
                      className="fv-input fv-stat-input"
                      min="0"
                    />
                  </div>

                  <div className="fv-points">
                    <span>Pts:</span>
                    <strong>{team.points}</strong>
                  </div>
                </div>
              </div>
            ))}

            <button onClick={this.addTeam} className="fv-add-scorer">
              <Plus size={16} />
              Adicionar Time
            </button>
          </div>

          {/* Botões */}
          <div className="fv-actions">
            <button
              onClick={this.generateTable}
              disabled={isGenerating || teams.length === 0}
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
                  Gerar Tabela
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
              <div className="fv-standings" ref={this.tableRef}>
                <div className="fv-standings-header">
                  <div className="fv-standings-title">
                    {competition || 'Competição'} {season && `• ${season}`}
                  </div>
                </div>
                <table className="fv-standings-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Time</th>
                      <th>J</th>
                      <th>V</th>
                      <th>E</th>
                      <th>D</th>
                      <th>GM</th>
                      <th>GS</th>
                      <th>SG</th>
                      <th>Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teams.map((team, index) => (
                      <tr key={index}>
                        <td className="fv-standings-pos">{team.position}</td>
                        <td>
                          <div className="fv-standings-team">
                            {team.logo && (
                              <img src={team.logo} alt={team.name} className="fv-standings-logo" />
                            )}
                            <span className="fv-standings-name">{team.name}</span>
                          </div>
                        </td>
                        <td>{team.played}</td>
                        <td>{team.won}</td>
                        <td>{team.drawn}</td>
                        <td>{team.lost}</td>
                        <td>{team.goalsFor}</td>
                        <td>{team.goalsAgainst}</td>
                        <td>{team.goalsFor - team.goalsAgainst}</td>
                        <td className="fv-standings-points">{team.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <button
              onClick={this.downloadTable}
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

export default FootballStandings;
