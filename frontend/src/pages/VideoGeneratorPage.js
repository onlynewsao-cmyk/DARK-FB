import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Video, Play, Download, Settings2, Cloud, CheckCircle2, AlertTriangle } from 'lucide-react';

const DEFAULT_SCRIPT = `Você acha que precisa de muito dinheiro para começar? Não precisa. O primeiro passo é escolher um problema que as pessoas já têm e oferecer uma solução simples.

Em vez de comprar estoque, você pode vender um serviço: edição de vídeo, locução, design ou ajuda nas redes sociais.

Escolha uma habilidade, assista a tutoriais gratuitos e pratique todos os dias. Crie três exemplos para mostrar o que você sabe fazer.

Divulgue seu trabalho no WhatsApp, Instagram e TikTok. Fale com possíveis clientes e escute o que eles precisam.

No início, não precisa de um escritório ou de uma equipe. Comece com o celular e organize seus horários.

Depois do primeiro lucro, reinvista uma parte nos estudos e em equipamentos. Não gaste tudo de uma vez.

Lembre-se: resultados não são garantidos. Teste, aprenda e melhore a cada semana.

Seu próximo passo pode ser pequeno, mas constante. Escolha uma habilidade hoje e pratique por trinta minutos.

Siga a Central Dark para mais conteúdos em português sobre dinheiro e trabalho.`;

const apiUrl = process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api');

function absoluteUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  try {
    const origin = new URL(apiUrl, window.location.origin).origin;
    return new URL(url, origin).toString();
  } catch (error) {
    return url;
  }
}

function VideoGeneratorPage() {
  const [mode, setMode] = useState('local');
  const [title, setTitle] = useState('Como começar do zero com pouco dinheiro');
  const [script, setScript] = useState(DEFAULT_SCRIPT);
  const [voice, setVoice] = useState('antonio');
  const [aspect, setAspect] = useState('vertical');
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [srtUrl, setSrtUrl] = useState('');
  const [externalStatus, setExternalStatus] = useState(null);
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalResponse, setExternalResponse] = useState(null);

  useEffect(() => {
    if (mode === 'external') {
      axios.get('/video/external/status')
        .then((response) => setExternalStatus(response.data))
        .catch(() => setExternalStatus({ configured: false }));
    }
  }, [mode]);

  const poll = async (jobId) => {
    for (let attempt = 0; attempt < 140; attempt += 1) {
      const response = await axios.get(`/video/status/${jobId}`);
      const job = response.data;
      setStatus(job.status);
      setProgress(job.progress);
      if (job.progress === 100 && job.video_url) {
        setVideoUrl(absoluteUrl(job.video_url));
        if (job.srt_url) setSrtUrl(absoluteUrl(job.srt_url));
        return;
      }
      if (job.progress < 0) throw new Error(job.error || 'Falha na geração.');
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error('A geração demorou mais que o esperado. Tente novamente.');
  };

  const generateLocal = async (event) => {
    event.preventDefault();
    setGenerating(true);
    setError('');
    setVideoUrl('');
    setSrtUrl('');
    setProgress(0);
    setStatus('Enviando roteiro...');
    try {
      const response = await axios.post('/video/generate', { title, script, voice, aspect });
      await poll(response.data.job_id);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Falha ao gerar o vídeo.');
    } finally {
      setGenerating(false);
    }
  };

  const generateExternal = async () => {
    setExternalLoading(true);
    setError('');
    setExternalResponse(null);
    try {
      const response = await axios.post('/video/external/generate', { title, script, voice, aspect });
      setExternalResponse(response.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Falha na API externa.');
    } finally {
      setExternalLoading(false);
    }
  };

  return (
    <div className="page video-generator-page">
      <div className="page-header">
        <div className="page-title">
          <h1><Video size={28} /> Gerador de vídeos</h1>
          <p>Crie narração, cenas seguidas e baixe o vídeo em MP4.</p>
        </div>
      </div>

      <div className="vg-tabs">
        <button className={mode === 'local' ? 'active' : ''} onClick={() => setMode('local')}>
          <Settings2 size={18} /> Local gratuito
        </button>
        <button className={mode === 'external' ? 'active' : ''} onClick={() => setMode('external')}>
          <Cloud size={18} /> API externa
        </button>
      </div>

      <div className="vg-card">
        <label htmlFor="vg-title">Título do vídeo</label>
        <input id="vg-title" className="central-input" value={title} onChange={(e) => setTitle(e.target.value)} />

        <label htmlFor="vg-script">Roteiro</label>
        <textarea id="vg-script" className="central-textarea" value={script} onChange={(e) => setScript(e.target.value)} />
        <p className="vg-hint">Separe os blocos com uma linha em branco para criar cenas independentes.</p>

        <div className="vg-row">
          <div>
            <label htmlFor="vg-voice">Voz</label>
            <select id="vg-voice" className="central-select" value={voice} onChange={(e) => setVoice(e.target.value)}>
              <option value="antonio">Antonio — masculina (BR)</option>
              <option value="francisca">Francisca — feminina (BR)</option>
              <option value="duarte">Duarte — masculina (PT)</option>
            </select>
          </div>
          <div>
            <label htmlFor="vg-aspect">Formato</label>
            <select id="vg-aspect" className="central-select" value={aspect} onChange={(e) => setAspect(e.target.value)}>
              <option value="vertical">Vertical 9:16</option>
              <option value="horizontal">Horizontal 16:9</option>
            </select>
          </div>
        </div>

        {mode === 'local' ? (
          <button className="central-button primary vg-generate" onClick={generateLocal} disabled={generating}>
            <Play size={18} /> {generating ? 'Gerando...' : 'Gerar vídeo local'}
          </button>
        ) : (
          <div className="vg-external">
            <div className="vg-external-status">
              {externalStatus?.configured ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
              <span>
                {externalStatus?.configured
                  ? 'API externa configurada no servidor.'
                  : 'Configure VIDEO_API_URL e VIDEO_API_KEY no backend.'}
              </span>
            </div>
            <button className="central-button secondary vg-generate" onClick={generateExternal} disabled={externalLoading || !externalStatus?.configured}>
              <Cloud size={18} /> {externalLoading ? 'Consultando API...' : 'Gerar via API externa'}
            </button>
            <p className="vg-hint">A chave da API externa fica somente no backend e nunca é exposta no navegador.</p>
          </div>
        )}
      </div>

      {error && <div className="vg-error"><AlertTriangle size={18} /> {error}</div>}

      {(status || progress > 0) && (
        <div className="vg-status">
          <div className="vg-status-header"><span>{status}</span><strong>{progress}%</strong></div>
          <div className="vg-track"><div style={{ width: `${Math.max(0, progress)}%` }} /></div>
        </div>
      )}

      {videoUrl && (
        <div className="vg-result">
          <h2>Vídeo pronto</h2>
          <video src={videoUrl} controls playsInline />
          <a href={videoUrl} download className="central-button primary"><Download size={18} /> Baixar MP4</a>
          {srtUrl && (
            <a href={srtUrl} download className="central-button secondary" style={{ marginLeft: 10 }}>
              <Download size={18} /> Baixar legendas SRT
            </a>
          )}
        </div>
      )}

      {externalResponse && (
        <div className="vg-result">
          <h2>Resposta da API externa</h2>
          <pre>{JSON.stringify(externalResponse, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}

export default VideoGeneratorPage;
