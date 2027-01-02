import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clapperboard, Download, Zap, Film, Subtitles, Music, Sparkles,
  Youtube, Loader2, CheckCircle2, AlertTriangle, Play, Pause,
  Square, Smartphone, Monitor, Palette, Scissors, Clock, TrendingUp,
  Eye, Hash, Target, Calendar, BarChart3, Video, Plus, Trash2, Edit3
} from 'lucide-react';

// API URL - usar proxy do backend
const CLIPMASTER_API = process.env.REACT_APP_CLIPMASTER_URL ||
  (process.env.NODE_ENV === 'production' ? '/api/clipmaster' : 'http://localhost:8000');

const STYLE_OPTIONS = [
  { value: 'tiktok', label: 'TikTok', hint: 'Vibrante' },
  { value: 'reels', label: 'Reels', hint: 'Cinemático' },
  { value: 'cinematic', label: 'Cinema', hint: 'Dramático' },
  { value: 'clean', label: 'Clean', hint: 'Minimalista' },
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

function ClipMasterPage() {
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState('9:16');
  const [resolution, setResolution] = useState('1080p');
  const [style, setStyle] = useState('tiktok');
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [clips, setClips] = useState([]);
  const [error, setError] = useState('');
  const [videoId, setVideoId] = useState('');

  // Carregar dados existentes
  useEffect(() => {
    // Verificar se há um vídeo já processado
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
      const res = await fetch(
        `${CLIPMASTER_API}/process?url=${encodeURIComponent(url)}&format=${format}&resolution=${resolution}&style=${style}`,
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
        // Polling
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
    const maxAttempts = 120; // 10 minutos

    while (attempts < maxAttempts) {
      try {
        const res = await fetch(`${CLIPMASTER_API}/status/${vidId}`);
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
    window.open(`${CLIPMASTER_API}/download/${videoId}/${clip.id}`, '_blank');
  };

  const downloadSrt = (clip) => {
    window.open(`${CLIPMASTER_API}/download-srt/${videoId}/${clip.id}`, '_blank');
  };

  const downloadAll = () => {
    window.open(`${CLIPMASTER_API}/download-all/${videoId}`, '_blank');
  };

  const stats = {
    totalClips: clips.length,
    avgScore: clips.length > 0
      ? clips.reduce((sum, c) => sum + (c.viral_score || c.score || 0), 0) / clips.length
      : 0,
    totalDuration: clips.reduce((sum, c) => sum + (c.duration || 0), 0),
  };

  return (
    <div className="clipmaster-page">
      <div className="clipmaster-header">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1>
            <Clapperboard size={28} color="#a78bfa" />
            ClipMaster AI
          </h1>
          <p className="subtitle">
            Transforme vídeos do YouTube em shorts virais com IA
          </p>
        </motion.div>

        <div className="clipmaster-badges">
          <span className="badge">🎬 Legendas Premium</span>
          <span className="badge">👤 Face Tracking</span>
          <span className="badge">🧠 IA Viralidade</span>
        </div>
      </div>

      {/* Input Section */}
      <motion.section
        className="clipmaster-input"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <h2>🎬 Cole o Link do YouTube</h2>
        <p className="input-subtitle">
          IA avançada detecta os melhores momentos e gera shorts premium
        </p>

        <form onSubmit={handleProcess} className="url-form">
          <input
            type="text"
            className="url-input"
            placeholder="https://www.youtube.com/watch?v=..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={processing}
          />
          <button
            type="submit"
            className="btn-primary"
            disabled={processing}
          >
            {processing ? (
              <>
                <Loader2 size={18} className="spin" />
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

        {/* Config Panel */}
        <div className="config-panel">
          <div className="config-group">
            <label>📱 Formato</label>
            <select value={format} onChange={(e) => setFormat(e.target.value)} disabled={processing}>
              {FORMAT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label} - {opt.hint}</option>
              ))}
            </select>
          </div>

          <div className="config-group">
            <label>🎯 Resolução</label>
            <select value={resolution} onChange={(e) => setResolution(e.target.value)} disabled={processing}>
              {RESOLUTION_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label} - {opt.hint}</option>
              ))}
            </select>
          </div>

          <div className="config-group">
            <label>🎨 Estilo</label>
            <select value={style} onChange={(e) => setStyle(e.target.value)} disabled={processing}>
              {STYLE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label} - {opt.hint}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Features */}
        <div className="features-list">
          <div className="feature-item"><Subtitles size={16} /> Legendas Premium</div>
          <div className="feature-item"><Eye size={16} /> Face Tracking</div>
          <div className="feature-item"><TrendingUp size={16} /> IA Viralidade</div>
          <div className="feature-item"><Palette size={16} /> Color Grading</div>
          <div className="feature-item"><Scissors size={16} /> Jump Cuts</div>
          <div className="feature-item"><Download size={16} /> Download ZIP</div>
        </div>

        {error && (
          <div className="error-message">
            <AlertTriangle size={18} />
            {error}
          </div>
        )}
      </motion.section>

      {/* Status */}
      <AnimatePresence>
        {processing && (
          <motion.section
            className="status-section"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="status-text">{status}</p>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Results */}
      {clips.length > 0 && (
        <motion.section
          className="results-section"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="results-header">
            <h2>✨ Shorts Gerados</h2>
            <div className="results-actions">
              <span className="results-count">{clips.length} clips</span>
              <button className="btn-download-all" onClick={downloadAll}>
                <Download size={16} />
                Baixar ZIP
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-number">{stats.totalClips}</div>
              <div className="stat-label">Shorts Premium</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{stats.avgScore.toFixed(0)}</div>
              <div className="stat-label">Score Médio</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">
                {Math.floor(stats.totalDuration / 60)}:{String(Math.floor(stats.totalDuration % 60)).padStart(2, '0')}
              </div>
              <div className="stat-label">Duração Total</div>
            </div>
            <div className="stat-card">
              <div className="stat-number">{resolution}</div>
              <div className="stat-label">Full HD</div>
            </div>
          </div>

          {/* Clips Grid */}
          <div className="clips-grid">
            {clips.map((clip, i) => {
              const viralScore = clip.viral_score || clip.score || 0;
              const viralClass = viralScore >= 70 ? 'viral-high' : viralScore >= 40 ? 'viral-medium' : 'viral-low';
              const viralLabel = viralScore >= 70 ? '🔥 VIRAL' : viralScore >= 40 ? '⚡ QUENTE' : '💎 BOM';
              const durationMin = Math.floor(clip.duration / 60);
              const durationSec = Math.round(clip.duration % 60);
              const durationStr = durationMin > 0 ? `${durationMin}:${String(durationSec).padStart(2, '0')}` : `${durationSec}s`;

              return (
                <motion.div
                  key={clip.id}
                  className="clip-card"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                >
                  <div className="clip-video-container">
                    <video
                      src={`${CLIPMASTER_API}${clip.video_path}`}
                      poster={`${CLIPMASTER_API}${clip.thumbnail_path}`}
                      controls
                    />
                    <div className="clip-badge">▶ {Math.floor(clip.start_time / 60)}:{String(Math.floor(clip.start_time % 60)).padStart(2, '0')}</div>
                    <div className={`viral-badge ${viralClass}`}>{viralLabel} {viralScore.toFixed(0)}</div>
                    <div className="quality-badge">1080p · 9:16</div>
                  </div>

                  <div className="clip-info">
                    <h3 className="clip-title">{clip.title || `Destaque ${i + 1}`}</h3>
                    <div className="clip-meta">
                      <span className="meta-tag">⏱ {durationStr}</span>
                      <span className="meta-tag">📱 {clip.format || '9:16'}</span>
                    </div>
                    <p className="clip-transcript">{clip.transcript}</p>
                    <div className="clip-actions">
                      <button className="btn-download" onClick={() => downloadClip(clip)}>
                        <Download size={16} />
                        Baixar
                      </button>
                      <button className="btn-srt" onClick={() => downloadSrt(clip)}>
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

      <style jsx>{`
        .clipmaster-page {
          max-width: 1440px;
          margin: 0 auto;
          padding: 24px;
          color: var(--text-primary, #1f2937);
        }

        .clipmaster-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 32px;
          flex-wrap: wrap;
          gap: 16px;
        }

        .clipmaster-header h1 {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 28px;
          font-weight: 800;
          color: var(--text-primary);
          margin-bottom: 8px;
        }

        .subtitle {
          color: var(--text-secondary, #6b7280);
          font-size: 14px;
        }

        .clipmaster-badges {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .badge {
          padding: 6px 14px;
          background: rgba(167, 139, 250, 0.1);
          border: 1px solid rgba(167, 139, 250, 0.3);
          border-radius: 20px;
          font-size: 12px;
          font-weight: 600;
          color: #a78bfa;
        }

        .clipmaster-input {
          background: white;
          border-radius: 16px;
          padding: 32px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          margin-bottom: 24px;
          border: 1px solid var(--border-color);
        }

        .clipmaster-input h2 {
          font-size: 24px;
          font-weight: 700;
          margin-bottom: 8px;
        }

        .input-subtitle {
          color: var(--text-secondary);
          margin-bottom: 24px;
          font-size: 14px;
        }

        .url-form {
          display: flex;
          gap: 12px;
          margin-bottom: 20px;
        }

        .url-input {
          flex: 1;
          padding: 14px 18px;
          border: 2px solid var(--border-color);
          border-radius: 12px;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s;
        }

        .url-input:focus {
          border-color: #a78bfa;
        }

        .btn-primary {
          padding: 14px 28px;
          background: linear-gradient(135deg, #a78bfa, #c084fc);
          color: white;
          border: none;
          border-radius: 12px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: transform 0.2s, box-shadow 0.2s;
        }

        .btn-primary:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(167, 139, 250, 0.3);
        }

        .btn-primary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .spin {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        .config-panel {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
          padding: 16px;
          background: #f8fafc;
          border-radius: 12px;
          margin-bottom: 20px;
        }

        .config-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .config-group label {
          font-size: 11px;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .config-group select {
          padding: 10px 14px;
          border: 1px solid var(--border-color);
          border-radius: 8px;
          font-size: 13px;
          outline: none;
          background: white;
        }

        .features-list {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 8px;
          margin-top: 20px;
        }

        .feature-item {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 12px;
          background: #f8fafc;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 500;
          border: 1px solid var(--border-color);
        }

        .error-message {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          background: rgba(248, 113, 113, 0.1);
          border: 1px solid rgba(248, 113, 113, 0.3);
          border-radius: 10px;
          color: #f87171;
          margin-top: 16px;
          font-size: 14px;
        }

        .status-section {
          background: white;
          border-radius: 12px;
          padding: 24px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          margin-bottom: 24px;
        }

        .progress-bar {
          width: 100%;
          height: 8px;
          background: #f1f5f9;
          border-radius: 4px;
          overflow: hidden;
          margin-bottom: 12px;
        }

        .progress-fill {
          height: 100%;
          background: linear-gradient(90deg, #a78bfa, #c084fc);
          border-radius: 4px;
          transition: width 0.3s;
        }

        .status-text {
          text-align: center;
          color: var(--text-secondary);
          font-size: 14px;
        }

        .results-section {
          margin-top: 32px;
        }

        .results-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          flex-wrap: wrap;
          gap: 16px;
        }

        .results-header h2 {
          font-size: 22px;
          font-weight: 700;
        }

        .results-actions {
          display: flex;
          gap: 12px;
          align-items: center;
        }

        .results-count {
          padding: 6px 16px;
          background: linear-gradient(135deg, #a78bfa, #c084fc);
          color: white;
          border-radius: 18px;
          font-size: 13px;
          font-weight: 700;
        }

        .btn-download-all {
          padding: 10px 18px;
          background: white;
          border: 1px solid var(--border-color);
          border-radius: 10px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s;
        }

        .btn-download-all:hover {
          background: #f8fafc;
          border-color: #a78bfa;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 14px;
          margin-bottom: 24px;
        }

        .stat-card {
          background: white;
          padding: 18px;
          border-radius: 12px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          border: 1px solid var(--border-color);
          position: relative;
          overflow: hidden;
        }

        .stat-card::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          background: linear-gradient(90deg, #a78bfa, #c084fc);
        }

        .stat-number {
          font-size: 28px;
          font-weight: 800;
          background: linear-gradient(135deg, #a78bfa, #c084fc);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          margin-bottom: 4px;
        }

        .stat-label {
          font-size: 12px;
          color: var(--text-secondary);
          font-weight: 500;
        }

        .clips-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
        }

        .clip-card {
          background: white;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          border: 1px solid var(--border-color);
          transition: transform 0.2s, box-shadow 0.2s;
        }

        .clip-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 8px 20px rgba(0,0,0,0.15);
        }

        .clip-video-container {
          position: relative;
          aspect-ratio: 9/16;
          background: #000;
          max-height: 380px;
        }

        .clip-video-container video {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .clip-badge {
          position: absolute;
          bottom: 10px;
          left: 10px;
          background: rgba(0,0,0,0.8);
          padding: 4px 10px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 600;
          color: white;
        }

        .viral-badge {
          position: absolute;
          top: 10px;
          right: 10px;
          padding: 4px 10px;
          border-radius: 8px;
          font-size: 11px;
          font-weight: 700;
        }

        .viral-high {
          background: rgba(74, 222, 128, 0.95);
          color: #000;
        }

        .viral-medium {
          background: rgba(251, 191, 36, 0.95);
          color: #000;
        }

        .viral-low {
          background: rgba(167, 139, 250, 0.95);
          color: white;
        }

        .quality-badge {
          position: absolute;
          top: 10px;
          left: 10px;
          background: rgba(34, 211, 238, 0.95);
          padding: 4px 8px;
          border-radius: 6px;
          font-size: 10px;
          font-weight: 700;
          color: #000;
        }

        .clip-info {
          padding: 16px;
        }

        .clip-title {
          font-size: 14px;
          font-weight: 600;
          margin-bottom: 10px;
          line-height: 1.4;
        }

        .clip-meta {
          display: flex;
          gap: 6px;
          margin-bottom: 10px;
          flex-wrap: wrap;
        }

        .meta-tag {
          padding: 3px 8px;
          background: rgba(167, 139, 250, 0.1);
          color: #a78bfa;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 600;
        }

        .clip-transcript {
          font-size: 12px;
          color: var(--text-secondary);
          line-height: 1.5;
          margin-bottom: 12px;
          max-height: 50px;
          overflow: hidden;
        }

        .clip-actions {
          display: flex;
          gap: 8px;
        }

        .btn-download {
          flex: 1;
          padding: 10px;
          background: linear-gradient(135deg, #a78bfa, #c084fc);
          color: white;
          border: none;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transition: all 0.2s;
        }

        .btn-download:hover {
          box-shadow: 0 4px 12px rgba(167, 139, 250, 0.3);
        }

        .btn-srt {
          padding: 10px 14px;
          background: white;
          border: 1px solid var(--border-color);
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.2s;
          display: flex;
          align-items: center;
        }

        .btn-srt:hover {
          border-color: #a78bfa;
          background: #f8fafc;
        }

        @media (max-width: 768px) {
          .url-form {
            flex-direction: column;
          }

          .config-panel {
            grid-template-columns: 1fr;
          }

          .features-list {
            grid-template-columns: repeat(2, 1fr);
          }

          .stats-grid {
            grid-template-columns: repeat(2, 1fr);
          }

          .clips-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

export default ClipMasterPage;
