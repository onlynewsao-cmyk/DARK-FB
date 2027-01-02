import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clapperboard, Download, Zap, Subtitles, TrendingUp,
  Loader2, AlertTriangle, Eye, Palette, Scissors,
  Smartphone, Monitor, Square, Clock, Hash, Target,
  Type, Volume2, Scissors as ScissorsIcon, Maximize2, Sliders
} from 'lucide-react';

// Styles
import '../styles/ClipMaster.css';

// API URL - usar proxy do backend
// O proxy mapeia /api/clipmaster/X → localhost:8000/X
// O Python tem endpoints em /api/process, /api/status, etc.
// E static files em /static/videos, /static/thumbnails
const CM_API = process.env.REACT_APP_CLIPMASTER_URL ||
  (process.env.NODE_ENV === 'production' ? '/api/clipmaster' : 'http://localhost:8000');

const STYLE_OPTIONS = [
  { value: 'tiktok', label: 'TikTok', hint: 'Vibrante', emoji: '🎵' },
  { value: 'reels', label: 'Reels', hint: 'Cinemático', emoji: '🎬' },
  { value: 'cinematic', label: 'Cinema', hint: 'Dramático', emoji: '🎥' },
  { value: 'clean', label: 'Clean', hint: 'Minimalista', emoji: '✨' },
];

const FORMAT_OPTIONS = [
  { value: '9:16', label: '9:16', hint: 'Shorts · Reels · TikTok', icon: Smartphone },
  { value: '1:1', label: '1:1', hint: 'Feed · Instagram', icon: Square },
  { value: '4:5', label: '4:5', hint: 'Feed · Facebook', icon: Square },
  { value: '16:9', label: '16:9', hint: 'YouTube · Desktop', icon: Monitor },
];

const RESOLUTION_OPTIONS = [
  { value: '1080p', label: '1080p', hint: 'Full HD' },
  { value: '720p', label: '720p', hint: 'HD' },
];

const SUBTITLE_OPTIONS = [
  { value: 'premium', label: 'Premium', hint: 'Word-by-word animado' },
  { value: 'styled', label: 'Estilizadas', hint: 'Com fundo e bordas' },
  { value: 'basic', label: 'Básicas', hint: 'Texto simples' },
  { value: 'none', label: 'Sem legendas', hint: 'Apenas vídeo' },
];

function ClipMasterPage() {
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState('9:16');
  const [resolution, setResolution] = useState('1080p');
  const [style, setStyle] = useState('tiktok');
  const [subtitles, setSubtitles] = useState('premium');
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [clips, setClips] = useState([]);
  const [error, setError] = useState('');
  const [videoId, setVideoId] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Carregar dados existentes
  useEffect(() => {
    const saved = localStorage.getItem('clipmaster-last-video');
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setVideoId(data.videoId);
        setClips(data.clips || []);
      } catch (e) { /* ignorar */ }
    }
  }, []);

  const handleProcess = async (e) => {
    e.preventDefault();
    if (!url.trim()) {
      setError('Por favor, insira um link do YouTube');
      return;
    }

    setError('');
    setProcessing(true);
    setStatus('Iniciando processamento...');
    setProgress(0);

    try {
      // O proxy Node mapeia /api/clipmaster/api/X → localhost:8000/api/X
      const res = await fetch(
        `${CM_API}/api/process?url=${encodeURIComponent(url)}&format=${format}&resolution=${resolution}&style=${style}&subtitles=${subtitles}`,
        { method: 'POST' }
      );
      const data = await res.json();

      if (!res.ok) throw new Error(data.detail || 'Erro ao processar vídeo');

      setVideoId(data.video_id);

      if (data.status === 'completed') {
        setStatus('Concluído!');
        setProgress(100);
        setClips(data.segments || []);
        localStorage.setItem('clipmaster-last-video', JSON.stringify({
          videoId: data.video_id,
          clips: data.segments
        }));
      } else {
        pollStatus(data.video_id);
      }
    } catch (err) {
      setError(err.message);
      setStatus('');
      setProcessing(false);
    }
  };

  const pollStatus = async (vidId) => {
    let attempts = 0;
    const maxAttempts = 120;

    while (attempts < maxAttempts) {
      try {
        const res = await fetch(`${CM_API}/api/status/${vidId}`);
        const data = await res.json();

        if (data.status === 'completed') {
          setStatus('Concluído!');
          setProgress(100);
          setClips(data.segments || []);
          setProcessing(false);
          localStorage.setItem('clipmaster-last-video', JSON.stringify({
            videoId: vidId,
            clips: data.segments
          }));
          return;
        }

        setStatus(data.message || 'Processando...');
        setProgress(Math.min(95, (attempts / maxAttempts) * 100));
      } catch (e) { /* continuar polling */ }

      attempts++;
      await new Promise(resolve => setTimeout(resolve, 5000));
    }

    setError('Timeout: o processamento demorou demais');
    setProcessing(false);
  };

  const downloadClip = (clip) => {
    window.open(`${CM_API}/api/download/${videoId}/${clip.id}`, '_blank');
  };

  const downloadSrt = (clip) => {
    window.open(`${CM_API}/api/download-srt/${videoId}/${clip.id}`, '_blank');
  };

  const downloadAll = () => {
    window.open(`${CM_API}/api/download-all/${videoId}`, '_blank');
  };

  const stats = {
    totalClips: clips.length,
    avgScore: clips.length > 0
      ? clips.reduce((sum, c) => sum + (c.viral_score || c.score || 0), 0) / clips.length
      : 0,
    totalDuration: clips.reduce((sum, c) => sum + (c.duration || 0), 0),
  };

  return (
    <div className="cm-page">
      <div className="cm-header">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1>
            <Clapperboard size={28} color="#a78bfa" />
            ClipMaster AI
          </h1>
          <p className="cm-subtitle">
            Transforme vídeos do YouTube em shorts virais com IA
          </p>
        </motion.div>

        <div className="cm-badges">
          <span className="cm-badge">🎬 Legendas Premium</span>
          <span className="cm-badge">👤 Face Tracking</span>
          <span className="cm-badge">🧠 IA Viralidade</span>
        </div>
      </div>

      {/* Input Section */}
      <motion.section
        className="cm-input-section"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <h2>🎬 Cole o Link do YouTube</h2>
        <p className="cm-input-subtitle">
          IA avançada detecta os melhores momentos e gera shorts premium
        </p>

        <form onSubmit={handleProcess} className="cm-url-form">
          <input
            type="text"
            className="cm-url-input"
            placeholder="https://www.youtube.com/watch?v=..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={processing}
          />
          <button
            type="submit"
            className="cm-btn-primary"
            disabled={processing}
          >
            {processing ? (
              <>
                <Loader2 size={18} className="cm-spin" />
                Processando
              </>
            ) : (
              <>
                <Zap size={18} />
                Gerar Shorts
              </>
            )}
          </button>
        </form>

        {/* Config Panel - Básico */}
        <div className="cm-config-panel">
          <div className="cm-config-group">
            <label>📱 Formato</label>
            <select value={format} onChange={(e) => setFormat(e.target.value)} disabled={processing}>
              {FORMAT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label} - {opt.hint}</option>
              ))}
            </select>
          </div>

          <div className="cm-config-group">
            <label>🎯 Resolução</label>
            <select value={resolution} onChange={(e) => setResolution(e.target.value)} disabled={processing}>
              {RESOLUTION_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label} - {opt.hint}</option>
              ))}
            </select>
          </div>

          <div className="cm-config-group">
            <label>🎨 Estilo</label>
            <select value={style} onChange={(e) => setStyle(e.target.value)} disabled={processing}>
              {STYLE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.emoji} {opt.label} - {opt.hint}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Advanced Toggle */}
        <button
          type="button"
          className="cm-advanced-toggle"
          onClick={() => setShowAdvanced(!showAdvanced)}
          disabled={processing}
        >
          <Sliders size={16} />
          {showAdvanced ? 'Ocultar opções avançadas' : 'Mostrar opções avançadas'}
        </button>

        {/* Advanced Config */}
        <AnimatePresence>
          {showAdvanced && (
            <motion.div
              className="cm-advanced-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="cm-config-group">
                <label><Subtitles size={14} /> Legendas</label>
                <select value={subtitles} onChange={(e) => setSubtitles(e.target.value)} disabled={processing}>
                  {SUBTITLE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label} — {opt.hint}</option>
                  ))}
                </select>
              </div>

              <div className="cm-style-preview">
                <h4>Preview do estilo selecionado:</h4>
                <div className="cm-style-info">
                  {style === 'tiktok' && (
                    <div className="cm-style-detail">
                      <span className="cm-detail-tag">🎵 TikTok</span>
                      <span>Legendas premium word-by-word</span>
                      <span>Color grading vibrante</span>
                      <span>Zoom Ken Burns automático</span>
                      <span>Fonte 56px · Destaque amarelo</span>
                    </div>
                  )}
                  {style === 'reels' && (
                    <div className="cm-style-detail">
                      <span className="cm-detail-tag">🎬 Reels</span>
                      <span>Legendas premium animadas</span>
                      <span>Color grading cinematográfico</span>
                      <span>Sem zoom (estável)</span>
                      <span>Fonte 48px · Destaque vermelho</span>
                    </div>
                  )}
                  {style === 'cinematic' && (
                    <div className="cm-style-detail">
                      <span className="cm-detail-tag">🎥 Cinema</span>
                      <span>Legendas estilizadas</span>
                      <span>Color grading cinemático</span>
                      <span>Zoom Ken Burns dramático</span>
                      <span>Fonte 42px · Destaque dourado</span>
                    </div>
                  )}
                  {style === 'clean' && (
                    <div className="cm-style-detail">
                      <span className="cm-detail-tag">✨ Clean</span>
                      <span>Legendas básicas</span>
                      <span>Sem color grading</span>
                      <span>Sem zoom</span>
                      <span>Fonte 36px · Destaque amarelo</span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Features */}
        <div className="cm-features-list">
          <div className="cm-feature-item"><Subtitles size={16} /> Legendas Premium</div>
          <div className="cm-feature-item"><Eye size={16} /> Face Tracking</div>
          <div className="cm-feature-item"><TrendingUp size={16} /> IA Viralidade</div>
          <div className="cm-feature-item"><Palette size={16} /> Color Grading</div>
          <div className="cm-feature-item"><Scissors size={16} /> Jump Cuts</div>
          <div className="cm-feature-item"><Download size={16} /> Download ZIP</div>
        </div>

        {error && (
          <div className="cm-error-message">
            <AlertTriangle size={18} />
            {error}
          </div>
        )}
      </motion.section>

      {/* Status */}
      <AnimatePresence>
        {processing && (
          <motion.section
            className="cm-status-section"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <div className="cm-progress-bar">
              <div className="cm-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="cm-status-text">{status}</p>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Results */}
      {clips.length > 0 && (
        <motion.section
          className="cm-results-section"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="cm-results-header">
            <h2>✨ Shorts Gerados</h2>
            <div className="cm-results-actions">
              <span className="cm-results-count">{clips.length} clips</span>
              <button className="cm-btn-download-all" onClick={downloadAll}>
                <Download size={16} />
                Baixar ZIP
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="cm-stats-grid">
            <div className="cm-stat-card">
              <div className="cm-stat-number">{stats.totalClips}</div>
              <div className="cm-stat-label">Shorts Premium</div>
            </div>
            <div className="cm-stat-card">
              <div className="cm-stat-number">{stats.avgScore.toFixed(0)}</div>
              <div className="cm-stat-label">Score Médio</div>
            </div>
            <div className="cm-stat-card">
              <div className="cm-stat-number">
                {Math.floor(stats.totalDuration / 60)}:{String(Math.floor(stats.totalDuration % 60)).padStart(2, '0')}
              </div>
              <div className="cm-stat-label">Duração Total</div>
            </div>
            <div className="cm-stat-card">
              <div className="cm-stat-number">{resolution}</div>
              <div className="cm-stat-label">Full HD</div>
            </div>
          </div>

          {/* Clips Grid */}
          <div className="cm-clips-grid">
            {clips.map((clip, i) => {
              const viralScore = clip.viral_score || clip.score || 0;
              const viralClass = viralScore >= 70 ? 'cm-viral-high' : viralScore >= 40 ? 'cm-viral-medium' : 'cm-viral-low';
              const viralLabel = viralScore >= 70 ? '🔥 VIRAL' : viralScore >= 40 ? '⚡ QUENTE' : '💎 BOM';
              const durationMin = Math.floor(clip.duration / 60);
              const durationSec = Math.round(clip.duration % 60);
              const durationStr = durationMin > 0 ? `${durationMin}:${String(durationSec).padStart(2, '0')}` : `${durationSec}s`;

              return (
                <motion.div
                  key={clip.id}
                  className="cm-clip-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                >
                  <div className="cm-clip-video-container">
                    <video
                      src={`${CM_API}/static/videos/${videoId}_${clip.id}.mp4`}
                      poster={`${CM_API}/static/thumbnails/${videoId}_${clip.id}.jpg`}
                      controls
                    />
                    <div className="cm-clip-badge">▶ {Math.floor(clip.start_time / 60)}:{String(Math.floor(clip.start_time % 60)).padStart(2, '0')}</div>
                    <div className={`cm-viral-badge ${viralClass}`}>{viralLabel} {viralScore.toFixed(0)}</div>
                    <div className="cm-quality-badge">{resolution} · {format}</div>
                  </div>

                  <div className="cm-clip-info">
                    <h3 className="cm-clip-title">{clip.title || `Destaque ${i + 1}`}</h3>
                    <div className="cm-clip-meta">
                      <span className="cm-meta-tag">⏱ {durationStr}</span>
                      <span className="cm-meta-tag">📱 {clip.format || format}</span>
                    </div>
                    <p className="cm-clip-transcript">{clip.transcript}</p>
                    <div className="cm-clip-actions">
                      <button className="cm-btn-download" onClick={() => downloadClip(clip)}>
                        <Download size={16} />
                        Baixar
                      </button>
                      <button className="cm-btn-srt" onClick={() => downloadSrt(clip)}>
                        <Subtitles size={16} />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.section>
      )}
    </div>
  );
}

export default ClipMasterPage;
