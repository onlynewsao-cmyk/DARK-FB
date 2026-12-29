import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {Clapperboard, Image as ImageIcon, Cloud, Sparkles, Volume2, Download, Zap, FileText,
  Wand2, Trash2, Upload, Music, Layers, Subtitles, X, CheckCircle2, AlertTriangle,
  Smartphone, Monitor, Square, Lightbulb, History, ChevronRight, Gauge, Mic2, Palette,
  RectangleHorizontal, ImagePlus, Info, Type, Camera } from 'lucide-react';

const DEFAULT_SCRIPT = `Você acha que precisa de muito dinheiro para começar? Não precisa. O primeiro passo é escolher um problema que as pessoas já têm e oferecer uma solução simples.

Em vez de comprar estoque, você pode vender um serviço: edição de vídeo, locução, design ou ajuda nas redes sociais.

Escolha uma habilidade, assista a tutoriais gratuitos e pratique todos os dias. Crie três exemplos para mostrar o que você sabe fazer.

Divulgue seu trabalho no WhatsApp, Instagram e TikTok. Fale com possíveis clientes e escute o que eles precisam.

No início, não precisa de um escritório ou de uma equipe. Comece com o celular e organize seus horários.

Depois do primeiro lucro, reinvista uma parte nos estudos e em equipamentos. Não gaste tudo de uma vez.

Lembre-se: resultados não são garantidos. Teste, aprenda e melhore a cada semana.

Seu próximo passo pode ser pequeno, mas constante. Escolha uma habilidade hoje e pratique por trinta minutos.

Siga o Central Dark para mais conteúdos em português sobre dinheiro e trabalho.`;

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

const VOICE_OPTIONS = [
  { value: 'antonio', label: 'Antonio', detail: 'Masculina · BR' },
  { value: 'francisca', label: 'Francisca', detail: 'Feminina · BR' },
  { value: 'thalita', label: 'Thalita', detail: 'Feminina · BR' },
  { value: 'duarte', label: 'Duarte', detail: 'Masculina · PT' },
  { value: 'raquel', label: 'Raquel', detail: 'Feminina · PT' },
  { value: 'ava', label: 'Ava', detail: 'Feminina · Multilingue' },
  { value: 'andrew', label: 'Andrew', detail: 'Masculino · Multilingue' },
  { value: 'jenny', label: 'Jenny', detail: 'Feminina · EN' },
  { value: 'aria', label: 'Aria', detail: 'Feminina · EN' },
  { value: 'elvira', label: 'Elvira', detail: 'Feminina · ES' },
  { value: 'alvaro', label: 'Álvaro', detail: 'Masculino · ES' },
];

const CAPTION_COLORS = [
  { value: 'yellow', label: 'Amarelo', hex: '#fde047' },
  { value: 'cyan', label: 'Ciano', hex: '#22d3ee' },
  { value: 'white', label: 'Branco', hex: '#f8fafc' },
  { value: 'green', label: 'Verde', hex: '#4ade80' },
  { value: 'pink', label: 'Rosa', hex: '#f472b6' },
];

const QUOTE_PALETTES = [
  { value: 0, label: 'Violeta nórdica', css: 'linear-gradient(135deg,#071025,#3b2070)' },
  { value: 1, label: 'Magenta profundo', css: 'linear-gradient(135deg,#0d1b3e,#5c1a47)' },
  { value: 2, label: 'Esmeralda', css: 'linear-gradient(135deg,#062a28,#0d5460)' },
  { value: 3, label: 'Vermelho vinho', css: 'linear-gradient(135deg,#220812,#5c1820)' },
  { value: 4, label: 'Azul royal', css: 'linear-gradient(135deg,#0c183a,#1e3a8a)' },
  { value: 5, label: 'Púrpura real', css: 'linear-gradient(135deg,#1e1038,#4c1d95)' },
];

const CAPTION_STYLES = [
  { value: 'destaque', label: 'Destaque' },
  { value: 'pop', label: 'Pop' },
  { value: 'caixa', label: 'Caixa' },
  { value: 'neon', label: 'Neon' },
  { value: 'minimo', label: 'Mínimo' },
  { value: 'chave', label: 'Palavra-chave' },
];

const MOTION_OPTIONS = [
  { value: 'cinematic', label: 'Cinematográfico' },
  { value: 'dynamic', label: 'Dinâmico' },
  { value: 'none', label: 'Estático' },
];

const TRANSITION_OPTIONS = [
  { value: 'fade', label: 'Dissolvência' },
  { value: 'fadeblack', label: 'Fade negro' },
  { value: 'slideleft', label: 'Slide' },
  { value: 'circleopen', label: 'Círculo' },
  { value: 'wipeleft', label: 'Wipe' },
  { value: 'none', label: 'Corte seco' },
];

const AI_STYLES = [
  { value: 'cinematic', label: 'Cinematic' },
  { value: 'anime', label: 'Anime' },
  { value: 'cartoon', label: 'Cartoon' },
  { value: '3d', label: '3D' },
  { value: 'painting', label: 'Pintura' },
  { value: 'neon', label: 'Neon' },
];

const ASPECT_OPTIONS = [
  { value: 'vertical', label: '9:16', hint: 'Shorts · Reels · TikTok', icon: Smartphone },
  { value: 'horizontal', label: '16:9', hint: 'YouTube · Facebook', icon: Monitor },
  { value: 'square', label: '1:1', hint: 'Feed · Instagram', icon: Square },
];

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem('central-dark-history') || '[]');
  } catch (error) {
    return [];
  }
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <button type="button" className={`vg-toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)} aria-pressed={checked}>
      <span className="vg-toggle-copy">
        <strong>{label}</strong>
        {hint && <em>{hint}</em>}
      </span>
      <span className="vg-switch"><span className="vg-knob" /></span>
    </button>
  );
}

function Seg({ value, onChange, options, size }) {
  return (
    <div className={`vg-seg ${size === 'sm' ? 'sm' : ''}`}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={value === opt.value ? 'active' : ''}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon && <opt.icon size={15} />}
          <span>{opt.label}</span>
          {opt.hint && <small>{opt.hint}</small>}
        </button>
      ))}
    </div>
  );
}

function VideoGeneratorPage() {
  const [mode, setMode] = useState('video');
  const [advanced, setAdvanced] = useState(true);

  // Fluxo automático (tema → MP4)
  const [autoTopic, setAutoTopic] = useState('poupar dinheiro');
  const [autoStructure, setAutoStructure] = useState('surpreenda');
  const [autoMode, setAutoMode] = useState('ia-pt');
  const [autoProvider, setAutoProvider] = useState('');
  const [autoRunning, setAutoRunning] = useState(false);

  // Conteúdo
  const [title, setTitle] = useState('Como começar do zero com pouco dinheiro');
  const [script, setScript] = useState(DEFAULT_SCRIPT);

  // Voz
  const [voice, setVoice] = useState('antonio');
  const [voiceRate, setVoiceRate] = useState(6);
  const [voicePitch, setVoicePitch] = useState(0);
  const [voiceVolume, setVoiceVolume] = useState(0);
  const [previewing, setPreviewing] = useState(false);

  // Legendas
  const [captions, setCaptions] = useState(true);
  const [captionColor, setCaptionColor] = useState('yellow');
  const [captionSize, setCaptionSize] = useState('M');
  const [captionPosition, setCaptionPosition] = useState('bottom');
  const [captionStyle, setCaptionStyle] = useState('destaque');

  // Movimento & transição
  const [motion, setMotion] = useState('cinematic');
  const [transition, setTransition] = useState('fade');

  // Imagens web (Wikimedia Commons — CC/DP, grátis)
  const [imageQuery, setImageQuery] = useState('money finance');
  const [imageResults, setImageResults] = useState([]);
  const [imageSearching, setImageSearching] = useState(false);
  const [imageAttribution, setImageAttribution] = useState(null);
  const [downloadingImage, setDownloadingImage] = useState('');

  // Imagem por IA (Cloudflare Workers AI se configurado; senão pollinations.ai grátis, ~1 imagem/45s)
  const [aiPrompt, setAiPrompt] = useState('um guerreiro encapuzado diante de um templo grego sob a tempestade, relâmpago ao fundo');
  const [aiStyle, setAiStyle] = useState('cinematic');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiReferences, setAiReferences] = useState([]);
  const [aiReferencePreviews, setAiReferencePreviews] = useState([]);

  // B-roll grátis (Pexels — vídeos reais com crédito do autor)
  const [brollQuery, setBrollQuery] = useState('business');
  const [brollResults, setBrollResults] = useState([]);
  const [brollSearching, setBrollSearching] = useState(false);
  const [brollAttribution, setBrollAttribution] = useState(null);
  const [brollError, setBrollError] = useState('');
  const [downloadingBroll, setDownloadingBroll] = useState('');

  // Formato e fundo
  const [aspect, setAspect] = useState('vertical');
  const [background, setBackground] = useState('gradient');
  const [referenceImage, setReferenceImage] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [watermark, setWatermark] = useState(true);

  // Música
  const [music, setMusic] = useState('ambient');
  const [musicFile, setMusicFile] = useState(null);
  const [uploadingMusic, setUploadingMusic] = useState(false);

  // Quote card
  const [quoteText, setQuoteText] = useState('Disciplina é escolher entre o que você quer agora e o que você quer mais.');
  const [quoteFormat, setQuoteFormat] = useState('square');
  const [quotePalette, setQuotePalette] = useState(-1);
  const [quoteKicker, setQuoteKicker] = useState('Mentalidade de crescimento');

  // Estado de execução
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [srtUrl, setSrtUrl] = useState('');
  const [quoteUrl, setQuoteUrl] = useState('');
  const [externalStatus, setExternalStatus] = useState(null);
  const [externalLoading, setExternalLoading] = useState(false);
  const [externalResponse, setExternalResponse] = useState(null);
  const [history, setHistory] = useState(loadHistory);
  const audioRef = useRef(null);

  const sceneCount = useMemo(
    () => script.split(/\n\s*\n|-{3,}/).map((s) => s.trim()).filter(Boolean).length,
    [script]
  );

  useEffect(() => {
    if (mode === 'external') {
      axios.get('/video/external/status')
        .then((response) => setExternalStatus(response.data))
        .catch(() => setExternalStatus({ configured: false }));
    }
  }, [mode]);

  useEffect(() => {
    try {
      localStorage.setItem('central-dark-history', JSON.stringify(history.slice(0, 8)));
    } catch (error) { /* storage cheio — ignorar */ }
  }, [history]);

  const pushHistory = (entry) => {
    setHistory((prev) => [{ ...entry, id: `${Date.now()}`, date: new Date().toISOString() }, ...prev].slice(0, 8));
  };

  const removeHistory = (id) => setHistory((prev) => prev.filter((item) => item.id !== id));

  const poll = async (jobId, historyTitle) => {
    for (let attempt = 0; attempt < 150; attempt += 1) {
      const response = await axios.get(`/video/status/${jobId}`);
      const job = response.data;
      setStatus(job.status);
      setProgress(job.progress);
      if (job.error) throw new Error(job.error);
      if (job.progress === 100 && job.video_url) {
        const resolvedVideo = absoluteUrl(job.video_url);
        const resolvedSrt = job.srt_url ? absoluteUrl(job.srt_url) : '';
        setVideoUrl(resolvedVideo);
        setSrtUrl(resolvedSrt);
        pushHistory({ type: 'video', title: historyTitle || title || 'Vídeo sem título', url: resolvedVideo, srtUrl: resolvedSrt });
        return;
      }
      if (job.progress < 0) throw new Error(job.error || 'Falha na geração.');
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error('A geração demorou mais do que o esperado. Tente novamente.');
  };

  const buildPayload = (overrides = {}) => ({
    title,
    script,
    voice,
    aspect,
    voice_rate: voiceRate,
    voice_pitch: voicePitch,
    voice_volume: voiceVolume,
    captions,
    caption_color: captionColor,
    caption_size: captionSize,
    caption_position: captionPosition,
    caption_style: captionStyle,
    motion,
    transition,
    background,
    reference_image: background === 'image' ? referenceImage?.file || null : null,
    watermark,
    music,
    music_file: music === 'file' ? musicFile?.file || null : null,
    ...overrides,
  });

  const generateLocal = async (event) => {
    event.preventDefault();
    setGenerating(true);
    setError('');
    setVideoUrl('');
    setSrtUrl('');
    setProgress(0);
    setStatus('A enviar roteiro…');
    try {
      const response = await axios.post('/video/generate', buildPayload());
      await poll(response.data.job_id);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Falha ao gerar o vídeo.');
    } finally {
      setGenerating(false);
    }
  };

  const generateAuto = async () => {
    const topic = autoTopic.trim();
    if (topic.length < 3) {
      setError('Escreva um tema com pelo menos 3 letras.');
      return;
    }
    setAutoRunning(true);
    setGenerating(true);
    setError('');
    setVideoUrl('');
    setSrtUrl('');
    setProgress(0);
    setStatus('A montar o roteiro a partir do tema…');
    try {
      const isAi = autoMode !== 'templates';
      const lang = autoMode === 'ia-en' ? 'en' : (autoMode === 'ia-es' ? 'es' : 'pt');
      const voiceForLang = lang === 'en' ? 'jenny' : (lang === 'es' ? 'elvira' : voice);
      const auto = isAi
        ? await axios.post('/video/auto-script', { topic, mode: 'ai', lang })
        : await axios.post('/video/auto-script', { topic, structure: autoStructure });
      setTitle(auto.data.title);
      setScript(auto.data.script);
      setAutoProvider(auto.data.fallback
        ? 'IA indisponível — modelos PT-BR (fallback)'
        : (auto.data.provider === 'pollinations-text' ? 'Roteiro pela IA (pollinations.ai — grátis; revê antes de publicar)' : 'Roteiro por modelos PT-BR'));
      setStatus('Roteiro pronto — a narrar e renderizar o vídeo…');
      const response = await axios.post('/video/generate', buildPayload({ title: auto.data.title, script: auto.data.script, voice: voiceForLang }));
      await poll(response.data.job_id, auto.data.title);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Falha no fluxo automático.');
    } finally {
      setAutoRunning(false);
      setGenerating(false);
    }
  };

  const generateExternal = async () => {
    setExternalLoading(true);
    setError('');
    setExternalResponse(null);
    try {
      const response = await axios.post('/video/external/generate', buildPayload());
      setExternalResponse(response.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Falha na API externa.');
    } finally {
      setExternalLoading(false);
    }
  };

  const generateQuote = async (event) => {
    event.preventDefault();
    setGenerating(true);
    setError('');
    setQuoteUrl('');
    try {
      const response = await axios.post('/video/quote', {
        text: quoteText,
        kicker: quoteKicker,
        format: quoteFormat,
        palette: quotePalette,
      });
      const resolved = absoluteUrl(response.data.image_url);
      setQuoteUrl(resolved);
      pushHistory({ type: 'quote', title: quoteKicker || 'Cartão quote', url: resolved });
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Falha ao gerar o cartão.');
    } finally {
      setGenerating(false);
    }
  };

  const uploadFile = async (file, kind) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await axios.post('/video/upload', formData);
    return response.data;
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const uploaded = await uploadFile(file, 'image');
      setReferenceImage({ ...uploaded, preview: URL.createObjectURL(file), name: file.name });
    } catch (err) {
      setError(err.response?.data?.error || 'Falha no upload da imagem.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleMusicUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingMusic(true);
    setError('');
    try {
      const uploaded = await uploadFile(file, 'audio');
      setMusicFile({ ...uploaded, name: file.name });
      setMusic('file');
    } catch (err) {
      setError(err.response?.data?.error || 'Falha no upload do áudio.');
    } finally {
      setUploadingMusic(false);
      event.target.value = '';
    }
  };

  const previewVoice = async () => {
    setPreviewing(true);
    setError('');
    try {
      const response = await axios.post('/video/voice-preview', {
        voice,
        voice_rate: voiceRate,
        voice_pitch: voicePitch,
        voice_volume: voiceVolume,
      });
      const url = absoluteUrl(response.data.preview_url);
      if (audioRef.current) {
        audioRef.current.src = url;
        await audioRef.current.play();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível tocar a prévia.');
    } finally {
      setPreviewing(false);
    }
  };

  const searchImages = async () => {
    const q = imageQuery.trim();
    if (q.length < 2) {
      setError('Escreva pelo menos 2 letras para pesquisar.');
      return;
    }
    setImageSearching(true);
    setError('');
    try {
      const response = await axios.get('/video/images/search', { params: { q } });
      const results = response.data.results || [];
      setImageResults(results);
      if (results.length === 0) {
        setError('Sem resultados — tente outras palavras (ex.: money, business, finance, chart).');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Pesquisa indisponível agora — tente novamente.');
    } finally {
      setImageSearching(false);
    }
  };

  const useImageAsBackground = async (img) => {
    setDownloadingImage(img.url);
    setError('');
    try {
      const response = await axios.post('/video/images/download', {
        url: img.url,
        author: img.author,
        license: img.license,
        title: img.title,
        descriptionurl: img.descriptionurl,
      });
      setReferenceImage({ file: response.data.file, kind: 'image', name: img.title, preview: img.thumb });
      setImageAttribution(response.data.attribution);
      setBackground('image');
    } catch (err) {
      setError(err.response?.data?.error || 'Falha ao baixar a imagem.');
    } finally {
      setDownloadingImage('');
    }
  };

  const handleReferenceChange = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    setAiReferences(files);
    setAiReferencePreviews(files.map((f) => URL.createObjectURL(f)));
  };
  const removeReference = (idx) => {
    setAiReferencePreviews((prev) => prev.filter((_, i) => i !== idx));
    setAiReferences((prev) => prev.filter((_, i) => i !== idx));
  };

  const generateAiImage = async () => {
    const prompt = aiPrompt.trim();
    if (prompt.length < 4) {
      setError('Descreva a imagem com pelo menos 4 letras.');
      return;
    }
    setAiGenerating(true);
    setError('');
    try {
      const response = aiReferences.length > 0
        ? await axios.post('/video/images/reference', (() => {
            const fd = new FormData();
            fd.append('prompt', prompt);
            fd.append('aspect', aspect);
            aiReferences.forEach((file, i) => fd.append(`reference_${i}`, file));
            return fd;
          })())
        : await axios.post('/video/images/generate', {
            prompt,
            style: aiStyle,
            aspect,   // respeita o formato escolhido (9:16, 16:9, 1:1)
          });
      setAiResult(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível gerar agora — limite do plano gratuito atingido. Tente novamente em instantes.');
    } finally {
      setAiGenerating(false);
    }
  };

  const searchBroll = async () => {
    const q = brollQuery.trim();
    if (q.length < 2) {
      setBrollError('Escreva pelo menos 2 letras para pesquisar.');
      return;
    }
    setBrollSearching(true);
    setBrollError('');
    try {
      const response = await axios.get('/video/broll/search', { params: { q, aspect } });
      const results = response.data.results || [];
      setBrollResults(results);
      if (results.length === 0) {
        setBrollError('Sem resultados — tente outras palavras (ex.: business, city, market, money).');
      }
    } catch (err) {
      setBrollError(err.response?.data?.error || 'Pesquisa indisponível agora — tente novamente.');
    } finally {
      setBrollSearching(false);
    }
  };

  const useBroll = async (item) => {
    setDownloadingBroll(item.url);
    setBrollError('');
    try {
      const response = await axios.post('/video/broll/download', {
        url: item.url,
        author: item.author,
        author_url: item.author_url,
        page_url: item.page_url,
      });
      setReferenceImage({ file: response.data.file, kind: 'video', name: `B-roll · ${item.author}`, preview: item.thumbnail });
      setBrollAttribution({ author: item.author, page_url: item.page_url || item.author_url });
      setBackground('image');
    } catch (err) {
      setBrollError(err.response?.data?.error || 'Falha ao baixar o vídeo.');
    } finally {
      setDownloadingBroll('');
    }
  };

  const useAiImageAsBackground = () => {
    if (!aiResult) return;
    setReferenceImage({
      file: aiResult.file,
      kind: 'image',
      name: `IA · ${aiPrompt.trim().slice(0, 30)}`,
      preview: aiResult.preview,
    });
    setImageAttribution(aiResult.provider === 'cloudflare-workers-ai'
      ? {
          author: 'Imagem gerada por IA · Cloudflare Workers AI (FLUX.1 schnell)',
          license: 'Apache-2.0 · plano gratuito (10.000 neurónios/dia)',
          title: aiPrompt.trim().slice(0, 80),
          descriptionurl: 'https://developers.cloudflare.com/workers-ai/',
        }
      : aiResult.provider === 'northflank-gpu'
        ? {
            author: 'Imagem gerada por IA · GPU próprio (Northflank)',
            license: 'uso privado/comercial (Apache-2.0 do FLUX schnell)',
            title: aiPrompt.trim().slice(0, 80),
            descriptionurl: 'https://northflank.com',
          }
        : {
            author: 'Imagem gerada por IA · pollinations.ai',
            license: 'plano gratuito (não exclusivo)',
            title: aiPrompt.trim().slice(0, 80),
            descriptionurl: 'https://pollinations.ai',
          });
    setBackground('image');
  };

  const modeTabs = [
    { value: 'video', label: 'Vídeo narrado', icon: Clapperboard },
    { value: 'quote', label: 'Cartão quote', icon: ImageIcon },
    { value: 'external', label: 'API externa', icon: Cloud },
  ];

  const quoteSummary = [
    { label: 'Frase', value: quoteText.trim() ? `“${quoteText.trim().slice(0, 46)}${quoteText.trim().length > 46 ? '…' : ''}”` : '—' },
    { label: 'Etiqueta', value: quoteKicker || '—' },
    { label: 'Formato', value: ({ square: '1:1 Feed', portrait: '4:5 Retrato', story: '9:16 Story' })[quoteFormat] },
    { label: 'Paleta', value: quotePalette === -1 ? 'Aleatória' : QUOTE_PALETTES.find((p) => p.value === quotePalette)?.label },
    { label: 'Custo', value: '0,00 € — 100% local' },
  ];

  const summary = mode === 'quote' ? quoteSummary : [
    { label: 'Formato', value: ASPECT_OPTIONS.find((a) => a.value === aspect)?.label || '—' },
    { label: 'Voz', value: `${VOICE_OPTIONS.find((v) => v.value === voice)?.label} · ritmo ${voiceRate >= 0 ? '+' : ''}${voiceRate}%` },
    { label: 'Legendas', value: captions ? `Sim · ${CAPTION_COLORS.find((c) => c.value === captionColor)?.label} · ${captionSize} · ${captionPosition === 'bottom' ? 'em baixo' : captionPosition === 'center' ? 'ao centro' : 'em cima'}` : 'Não' },
    ...(captions ? [{ label: 'Estilo', value: CAPTION_STYLES.find((c) => c.value === captionStyle)?.label }] : []),
    { label: 'Fundo', value: background === 'image' ? (referenceImage ? `Imagem · ${referenceImage.name.slice(0, 18)}` : 'Imagem (falta)') : 'Cinematográfico' },
    ...(background === 'image' && imageAttribution ? [{ label: 'Créditos', value: `${(imageAttribution.author || '').slice(0, 26)} · ${imageAttribution.license}` }] : []),
    { label: 'Movimento', value: MOTION_OPTIONS.find((m) => m.value === motion)?.label },
    { label: 'Transição', value: TRANSITION_OPTIONS.find((t) => t.value === transition)?.label },
    { label: 'Música', value: music === 'ambient' ? 'Pad sintetizado' : music === 'file' ? (musicFile?.name?.slice(0, 22) || 'Ficheiro') : 'Sem música' },
    { label: 'Custo', value: '0,00 € — 100% local' },
  ];

  return (
    <div className="page video-generator-page vg-studio-page">
      <audio ref={audioRef} preload="auto" hidden />

      {/* Cabeçalho do estúdio */}
      <header className="vg-studio-head">
        <div>
          <span className="central-eyebrow"><Sparkles size={14} /> ESTÚDIO CENTRAL DARK</span>
          <h1>Estúdio de Vídeo <span className="vg-gradient-text">& Conteúdo</span></h1>
          <p>Vídeos narrados com legenda palavra a palavra, cartões para redes sociais e render local gratuito — ou API externa, se preferir.</p>
        </div>
        <div className="vg-mode-pill">
          {modeTabs.map((tab) => (
            <button key={tab.value} type="button" className={mode === tab.value ? 'active' : ''} onClick={() => setMode(tab.value)}>
              <tab.icon size={16} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </header>

      {mode !== 'quote' && (
        <div className="vg-simple-row">
          <span className="vg-simple-hint"><Info size={14} /> {advanced ? 'Modo avançado — todos os controlos ativos' : 'Modo simples — geração com um clique'}</span>
          <button type="button" className={`vg-advanced-toggle ${advanced ? 'on' : ''}`} onClick={() => setAdvanced((v) => !v)}>
            <Gauge size={15} />
            {advanced ? 'Avançado' : 'Simples'}
            <span className="vg-advanced-dot" />
          </button>
        </div>
      )}

      {error && <div className="vg-error"><AlertTriangle size={18} /> {error}</div>}

      <div className="vg-studio">
        {/* ====== COLUNA PRINCIPAL ====== */}
        <div className="vg-main">
          {mode === 'quote' ? (
            <form className="vg-section" onSubmit={generateQuote}>
              <div className="vg-section-head">
                <div className="vg-section-icon"><ImageIcon size={20} /></div>
                <div>
                  <h2>Cartão quote para redes sociais</h2>
                  <p>Frases de impacto renderizadas em PNG de alta qualidade — prontas para Instagram, TikTok e Facebook.</p>
                </div>
                <span className="vg-badge free">GRÁTIS</span>
              </div>

              <label htmlFor="quote-text">Frase do cartão</label>
              <textarea id="quote-text" className="central-textarea vg-quote-area" maxLength={420} value={quoteText} onChange={(e) => setQuoteText(e.target.value)} placeholder="Escreva uma frase poderosa…" />
              <div className="vg-field-foot">
                <span>{quoteText.length}/420 caracteres</span>
                <button type="button" className="vg-mini-btn" onClick={() => setQuoteText('O sucesso é a soma de pequenos esforços repetidos todos os dias.')}><Wand2 size={13} /> Inspiração</button>
              </div>

              <label htmlFor="quote-kicker">Etiqueta (kicker)</label>
              <input id="quote-kicker" className="central-input" maxLength={44} value={quoteKicker} onChange={(e) => setQuoteKicker(e.target.value)} placeholder="ex.: Mentalidade de crescimento" />

              <label>Formato</label>
              <Seg value={quoteFormat} onChange={setQuoteFormat} options={[
                { value: 'square', label: '1:1 Feed' },
                { value: 'portrait', label: '4:5 Retrato' },
                { value: 'story', label: '9:16 Story' },
              ]} />

              <label>Paleta cinematográfica</label>
              <div className="vg-palette-row">
                {QUOTE_PALETTES.map((p) => (
                  <button key={p.value} type="button" title={p.label} aria-label={p.label}
                    className={`vg-palette ${quotePalette === p.value ? 'active' : ''}`}
                    style={{ background: p.css }}
                    onClick={() => setQuotePalette(quotePalette === p.value ? -1 : p.value)} />
                ))}
                <button type="button" className={`vg-palette random ${quotePalette === -1 ? 'active' : ''}`} onClick={() => setQuotePalette(-1)}
                  title="Aleatório (diferente a cada vez)"><span>?</span></button>
              </div>
              <p className="vg-hint">Escolha uma paleta ou deixe o aleatório sortear a cada geração.</p>

              <button type="submit" className="vg-cta" disabled={generating || !quoteText.trim()}>
                {generating ? <><span className="vg-spinner" /> A renderizar o cartão…</> : <><Zap size={19} /> Gerar cartão PNG</>}
              </button>

              {quoteUrl && (
                <div className="vg-result">
                  <h3><CheckCircle2 size={18} /> Cartão pronto</h3>
                  <img src={quoteUrl} alt="Cartão quote gerado" className="vg-quote-preview" />
                  <div className="vg-result-actions">
                    <a href={quoteUrl} download="central-dark-quote.png" className="central-button primary"><Download size={18} /> Baixar PNG</a>
                    <button type="button" className="central-button secondary" onClick={() => setQuoteUrl('')}>Gerar outro</button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form className="vg-section-stack" onSubmit={generateLocal}>
              {/* ===== Fluxo automático — tema → MP4 com 1 clique ===== */}
              <section className="vg-section vg-auto">
                <div className="vg-section-head">
                  <div className="vg-section-icon vg-auto-icon"><Sparkles size={20} /></div>
                  <div>
                    <h2>Fluxo automático</h2>
                    <p>Escreva só o tema — o estúdio monta o roteiro (IA grátis ou modelos PT-BR) e gera o MP4 completo. Editável depois, se quiser.</p>
                  </div>
                  <span className="vg-badge free">1 CLIQUE</span>
                </div>
                <label htmlFor="vg-auto-topic">Tema do vídeo</label>
                <input id="vg-auto-topic" className="central-input" maxLength={70} value={autoTopic} onChange={(e) => setAutoTopic(e.target.value)} placeholder="ex.: como poupar com o primeiro salário" />
                <label htmlFor="vg-auto-mode">Roteiro</label>
                <select id="vg-auto-mode" className="central-select" value={autoMode} onChange={(e) => setAutoMode(e.target.value)}>
                  <option value="ia-pt">IA grátis · Português</option>
                  <option value="ia-en">IA grátis · English</option>
                  <option value="ia-es">IA grátis · Español</option>
                  <option value="templates">Modelos PT-BR (determinísticos)</option>
                </select>
                <label htmlFor="vg-auto-structure">Estrutura</label>
                <select id="vg-auto-structure" className="central-select" value={autoStructure} onChange={(e) => setAutoStructure(e.target.value)} disabled={autoMode !== 'templates'}>
                  <option value="surpreenda">Surpreenda-me (sorteia)</option>
                  <option value="pergunta">Pergunta direta</option>
                  <option value="gancho">Gancho + passo a passo</option>
                  <option value="historia">Micro-história</option>
                  <option value="lista">3 pilares</option>
                  <option value="erro">Erro comum</option>
                </select>
                <button type="button" className="vg-cta vg-auto-cta" onClick={generateAuto} disabled={autoRunning || autoTopic.trim().length < 3}>
                  {autoRunning ? <><span className="vg-spinner" /> A gerar tudo… roteiro → voz → vídeo</> : <><Sparkles size={19} /> Gerar tudo automaticamente</>}
                </button>
                {autoProvider && <p className="vg-microcopy">{autoProvider}</p>}
                <p className="vg-microcopy">{autoMode === 'templates' ? 'Modelos locais — nada é inventado' : 'IA escreve a partir do teu tema — revê sempre antes de publicar'} · narração, legendas e MP4 incluídos</p>
              </section>

              {/* ===== Conteúdo (sempre visível) ===== */}
              <section className="vg-section">
                <div className="vg-section-head">
                  <div className="vg-section-icon"><FileText size={20} /></div>
                  <div>
                    <h2>Conteúdo do vídeo</h2>
                    <p>Título (kicker no vídeo) e roteiro — separe blocos com linha em branco para criar as cenas.</p>
                  </div>
                </div>

                <label htmlFor="vg-title">Título</label>
                <input id="vg-title" className="central-input" maxLength={90} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ex.: Como começar do zero" />

                <label htmlFor="vg-script">Roteiro narrado</label>
                <textarea id="vg-script" className="central-textarea vg-script-area" value={script} onChange={(e) => setScript(e.target.value)} placeholder="Escreva ou cole o roteiro… Separe as cenas com uma linha em branco." />
                <div className="vg-field-foot">
                  <span>{script.length} caracteres · ~{sceneCount} {sceneCount === 1 ? 'cena' : 'cenas'}</span>
                  <span className="vg-foot-actions">
                    <button type="button" className="vg-mini-btn" onClick={() => setScript(DEFAULT_SCRIPT)}><Wand2 size={13} /> Exemplo</button>
                    <button type="button" className="vg-mini-btn" onClick={() => setScript('')}><Trash2 size={13} /> Limpar</button>
                  </span>
                </div>
              </section>

              {/* ===== Voz (avançado) ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><Mic2 size={20} /></div>
                    <div>
                      <h2>Voz da narração</h2>
                      <p>Escolha a voz, ajuste velocidade, altura e volume — e oiça antes de gerar.</p>
                    </div>
                  </div>
                  <label htmlFor="vg-voice">Voz</label>
                  <select id="vg-voice" className="central-select" value={voice} onChange={(e) => setVoice(e.target.value)}>
                    {VOICE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label} — {opt.detail}</option>
                    ))}
                  </select>

                  <div className="vg-slider-row">
                    <div className="vg-slider-head"><span>Velocidade</span><output>{voiceRate >= 0 ? '+' : ''}{voiceRate}%</output></div>
                    <input type="range" min="-30" max="30" step="2" value={voiceRate} onChange={(e) => setVoiceRate(Number(e.target.value))} aria-label="Velocidade da voz" />
                  </div>
                  <div className="vg-slider-row">
                    <div className="vg-slider-head"><span>Altura do tom</span><output>{voicePitch >= 0 ? '+' : ''}{voicePitch} Hz</output></div>
                    <input type="range" min="-40" max="40" step="2" value={voicePitch} onChange={(e) => setVoicePitch(Number(e.target.value))} aria-label="Altura do tom" />
                  </div>
                  <div className="vg-slider-row">
                    <div className="vg-slider-head"><span>Volume</span><output>{voiceVolume >= 0 ? '+' : ''}{voiceVolume}%</output></div>
                    <input type="range" min="-40" max="20" step="2" value={voiceVolume} onChange={(e) => setVoiceVolume(Number(e.target.value))} aria-label="Volume da voz" />
                  </div>

                  <button type="button" className="vg-preview-btn" onClick={previewVoice} disabled={previewing}>
                    {previewing ? <span className="vg-spinner dark" /> : <Volume2 size={17} />}
                    {previewing ? 'A sintetizar…' : 'Ouvir prévia da voz'}
                  </button>
                </section>
              )}

              {/* ===== Legendas (avançado) ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><Subtitles size={20} /></div>
                    <div>
                      <h2>Legendas</h2>
                      <p>Legenda palavra a palavra queimada no vídeo — e um ficheiro SRT para upload nas plataformas.</p>
                    </div>
                  </div>
                  <Toggle checked={captions} onChange={setCaptions} label="Legendas palavra a palavra" hint="Karaoke com a palavra ativa destacada" />

                  <div className={`vg-caption-opts ${captions ? '' : 'disabled'}`}>
                    <label>Cor de destaque</label>
                    <div className="vg-dot-row">
                      {CAPTION_COLORS.map((c) => (
                        <button key={c.value} type="button" title={c.label} aria-label={`Legenda ${c.label}`}
                          className={`vg-dot ${captionColor === c.value ? 'active' : ''}`}
                          style={{ '--dot': c.hex }}
                          onClick={() => setCaptionColor(c.value)} />
                      ))}
                    </div>
                    <label>Tamanho</label>
                    <Seg size="sm" value={captionSize} onChange={setCaptionSize} options={[{ value: 'P', label: 'Pequeno' }, { value: 'M', label: 'Médio' }, { value: 'G', label: 'Grande' }]} />
                    <label>Posição</label>
                    <Seg size="sm" value={captionPosition} onChange={setCaptionPosition} options={[{ value: 'top', label: 'Topo' }, { value: 'center', label: 'Meio' }, { value: 'bottom', label: 'Baixo' }]} />
                    <label>Estilo da legenda</label>
                    <Seg size="sm" value={captionStyle} onChange={setCaptionStyle} options={CAPTION_STYLES} />
                  </div>
                </section>
              )}

              {/* ===== Formato & Fundo (avançado) ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><Layers size={20} /></div>
                    <div>
                      <h2>Formato & fundo</h2>
                      <p>Rede social certa, fundo cinematográfico ou a sua própria imagem.</p>
                    </div>
                  </div>

                  <label>Formato do vídeo</label>
                  <Seg value={aspect} onChange={setAspect} options={ASPECT_OPTIONS.map((a) => ({ ...a, label: `${a.label} ${a.hint}` }))} />

                  <label>Fundo</label>
                  <Seg size="sm" value={background} onChange={setBackground} options={[{ value: 'gradient', label: 'Cinematográfico' }, { value: 'image', label: 'Imagem de fundo' }]} />

                  {background === 'image' && (
                    <div className="vg-dropzone-wrap">
                      {referenceImage ? (
                        <div className="vg-upload-preview">
                          <img src={referenceImage.preview} alt="Imagem de fundo enviada" />
                          <div>
                            <strong>{referenceImage.name}</strong>
                            <span>Será escurecida para o texto ficar legível.</span>
                            <button type="button" className="vg-mini-btn danger" onClick={() => { setReferenceImage(null); setImageAttribution(null); }}><X size={13} /> Remover</button>
                          </div>
                        </div>
                      ) : (
                        <label className={`vg-dropzone ${uploading ? 'busy' : ''}`}>
                          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} hidden disabled={uploading} />
                          {uploading ? <span className="vg-spinner dark" /> : <ImagePlus size={26} />}
                          <strong>{uploading ? 'A enviar…' : 'Enviar imagem de fundo'}</strong>
                          <span>PNG, JPG ou WebP · até 32 MB</span>
                        </label>
                      )}
                    </div>
                  )}

                  <Toggle checked={watermark} onChange={setWatermark} label="Marca Central Dark" hint="Barra de progresso, rodapé e @centraldark no vídeo" />
                </section>
              )}

              {/* ===== Imagens de fundo (web) ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><ImagePlus size={20} /></div>
                    <div>
                      <h2>Imagens de fundo (web)</h2>
                      <p>Pesquise no Wikimedia Commons — imagens com licença CC ou domínio público, grátis e com crédito visível no estúdio.</p>
                    </div>
                  </div>
                  <div className="vg-image-search-row">
                    <input className="central-input" value={imageQuery} onChange={(e) => setImageQuery(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchImages(); } }}
                      placeholder="ex.: money, business, finance, chart…" aria-label="Pesquisar imagem" />
                    <button type="button" className="central-button secondary" onClick={searchImages} disabled={imageSearching}>
                      {imageSearching ? <span className="vg-spinner dark" /> : <Wand2 size={15} />} Buscar
                    </button>
                  </div>
                  {imageResults.length > 0 && (
                    <div className="vg-image-grid">
                      {imageResults.map((img) => (
                        <figure key={img.url} className="vg-image-card">
                          <img src={img.thumb} alt={img.title} loading="lazy" />
                          <figcaption>
                            <strong>{img.license}</strong>
                            <span>{img.author}</span>
                          </figcaption>
                          <button type="button" className="vg-image-use" onClick={() => useImageAsBackground(img)} disabled={downloadingImage === img.url}>
                            {downloadingImage === img.url ? 'A baixar…' : 'Usar como fundo'}
                          </button>
                        </figure>
                      ))}
                    </div>
                  )}
                  {imageAttribution && (
                    <div className="vg-image-credit">
                      <Info size={14} /> Crédito: {imageAttribution.author} · {imageAttribution.license} ·{' '}
                      <a href={imageAttribution.descriptionurl || 'https://commons.wikimedia.org'} target="_blank" rel="noreferrer">Wikimedia Commons</a>.
                      Verifique a licença de cada imagem antes de publicar.
                    </div>
                  )}
                </section>
              )}

              {/* ===== B-roll grátis (Pexels) ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><Clapperboard size={20} /></div>
                    <div>
                      <h2>B-roll grátis (Pexels)</h2>
                      <p>Vídeo real em movimento como fundo — o salto de slideshow para minidocumentário. Key grátis em pexels.com/api (200 pedidos/h).</p>
                    </div>
                    <span className="vg-badge free">GRÁTIS</span>
                  </div>
                  <div className="vg-image-search-row">
                    <input className="central-input" value={brollQuery} onChange={(e) => setBrollQuery(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchBroll(); } }}
                      placeholder="ex.: business, city, market, money…" aria-label="Pesquisar vídeo b-roll" />
                    <button type="button" className="central-button secondary" onClick={searchBroll} disabled={brollSearching}>
                      {brollSearching ? <span className="vg-spinner dark" /> : <Wand2 size={15} />} Buscar
                    </button>
                  </div>
                  {brollError && <p className="vg-microcopy">{brollError}</p>}
                  {brollResults.length > 0 && (
                    <div className="vg-image-grid">
                      {brollResults.map((item) => (
                        <figure key={item.id} className="vg-image-card">
                          <img src={item.thumbnail} alt={item.author || 'B-roll Pexels'} loading="lazy" />
                          <figcaption>
                            <strong>{item.duration}s · {item.width}px</strong>
                            <span>{item.author}</span>
                          </figcaption>
                          <button type="button" className="vg-image-use" onClick={() => useBroll(item)} disabled={downloadingBroll === item.url}>
                            {downloadingBroll === item.url ? 'A baixar…' : 'Usar como fundo'}
                          </button>
                        </figure>
                      ))}
                    </div>
                  )}
                  {brollAttribution && (
                    <div className="vg-image-credit">
                      <Info size={14} /> Crédito: {brollAttribution.author} ·{' '}
                      <a href={brollAttribution.page_url} target="_blank" rel="noreferrer">Pexels</a>.
                      Verifique o uso permitido de cada vídeo antes de publicar.
                    </div>
                  )}
                </section>
              )}

              {/* ===== Gerar imagem por IA ===== */}
              {advanced && (
                <section className="vg-section vg-ai">
                  <div className="vg-section-head">
                    <div className="vg-section-icon vg-auto-icon"><Sparkles size={20} /></div>
                    <div>
                      <h2>Gerar imagem por IA</h2>
                      <p>Descreva a cena e escolha o estilo — a imagem fica pronta para ser o fundo do vídeo. Caminho grátis: Cloudflare Workers AI (FLUX.1 schnell, ~57 imagens/dia, sem marca d'água); fallback pollinations.ai; com foto de referência: FLUX.2 klein 4B (grátis, até 4 fotos &lt;512×512).</p>
                    </div>
                    <span className="vg-badge free">GRÁTIS</span>
                  </div>
                  <label htmlFor="vg-ai-prompt">Descrição da cena</label>
                  <textarea id="vg-ai-prompt" className="central-textarea vg-ai-area" maxLength={480}
                    value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="ex.: guerreiro encapuzado diante de um templo grego, tempestade, relâmpago, épico" />
                  <div className="vg-field-foot"><span>{aiPrompt.length}/480 caracteres</span><span className="vg-hint">Descreva personagem + cenário + luz + estilo</span></div>
                  <label>Estilo</label>
                  <Seg size="sm" value={aiStyle} onChange={setAiStyle} options={AI_STYLES} />
                  <label className="vg-ref-label"><span>Foto(s) de referência (opcional)</span><span className="vg-ref-hint">até 4 · personagem/style</span></label>
                  <label className="vg-ref-drop">
                    <input type="file" accept="image/*" multiple onChange={handleReferenceChange} />
                    {aiReferencePreviews.length > 0 ? (
                      <span className="vg-ref-grid">
                        {aiReferencePreviews.map((preview, i) => (
                          <span key={i} className="vg-ref-item">
                            <img src={preview} alt={`referência ${i + 1}`} />
                            <button type="button" className="vg-ref-remove" onClick={(ev) => { ev.stopPropagation(); ev.preventDefault(); removeReference(i); }} aria-label={`Remover referência ${i + 1}`}><X size={14} /></button>
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="vg-ref-placeholder"><Camera size={18} /> Escolher fotos (ex.: Spider-Man, cenário, estilo)</span>
                    )}
                  </label>
                  <p className="vg-microcopy">Com referência, usa <strong>FLUX.2 klein 4B</strong> (grátis, até 4 fotos, cada uma &lt;512×512). No prompt diz o que fazer — ex.: «pega no subject da imagem 1 e estilo pela imagem 0». Sem foto, usa schnell grátis.</p>
                  <button type="button" className="vg-cta vg-auto-cta" onClick={generateAiImage} disabled={aiGenerating || aiPrompt.trim().length < 4}>
                    {aiGenerating ? <><span className="vg-spinner" /> A gerar a imagem… pode demorar até 1 min</> : <><Sparkles size={19} /> Gerar imagem</>}
                  </button>
                  <p className="vg-microcopy">Personagens originais, sem problema. Personagens com direitos autorais (ex.: Naruto/Kurama) não podem ser publicados comercialmente — prefira criações próprias.</p>

                  {aiResult && (
                    <div className="vg-ai-result">
                      <img src={aiResult.preview} alt={aiResult.prompt} />
                      <div className="vg-ai-meta">
                        <strong>Imagem pronta</strong>
                        <span>{aiResult.width}×{aiResult.height} · {aiResult.seed != null ? `seed ${aiResult.seed} · ` : ''} {aiResult.provider === 'cloudflare-flux2-klein-4b' ? 'Cloudflare FLUX.2 klein 4B (foto de referência)' : aiResult.provider === 'cloudflare-workers-ai' ? 'Cloudflare (grátis, sem marca d’água)' : aiResult.provider === 'northflank-gpu' ? 'GPU próprio' : 'pollinations.ai (marca d’água)'}</span>
                        <button type="button" className="central-button primary" onClick={useAiImageAsBackground}>
                          <ImagePlus size={17} /> Usar como fundo
                        </button>
                        <button type="button" className="central-button secondary" onClick={() => setAiResult(null)}>Descartar</button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* ===== Movimento & transição ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><Clapperboard size={20} /></div>
                    <div>
                      <h2>Movimento & transição</h2>
                      <p>Ken Burns sincronizado cena a cena (arranca e termina em z = 1.0) — e transições animadas entre cortes.</p>
                    </div>
                  </div>
                  <label>Movimento de câmara</label>
                  <Seg value={motion} onChange={setMotion} options={MOTION_OPTIONS} />
                  <label>Transição entre cenas</label>
                  <Seg size="sm" value={transition} onChange={setTransition} options={TRANSITION_OPTIONS} />
                </section>
              )}

              {/* ===== Música (avançado) ===== */}
              {advanced && (
                <section className="vg-section">
                  <div className="vg-section-head">
                    <div className="vg-section-icon"><Music size={20} /></div>
                    <div>
                      <h2>Música de fundo</h2>
                      <p>Pad sintetizado subtil ou o seu MP3 por baixo da narração (mix −16 LUFS).</p>
                    </div>
                  </div>
                  <Seg size="sm" value={music} onChange={setMusic} options={[
                    { value: 'ambient', label: 'Pad sintetizado' },
                    { value: 'none', label: 'Sem música' },
                    { value: 'file', label: 'O meu MP3' },
                  ]} />
                  {music === 'file' && (
                    <div className="vg-dropzone-wrap">
                      {musicFile ? (
                        <div className="vg-file-chip">
                          <Music size={16} />
                          <span>{musicFile.name}</span>
                          <button type="button" onClick={() => setMusicFile(null)} aria-label="Remover música"><X size={15} /></button>
                        </div>
                      ) : (
                        <label className={`vg-dropzone small ${uploadingMusic ? 'busy' : ''}`}>
                          <input type="file" accept="audio/mpeg,audio/wav,audio/mp4,audio/x-m4a" onChange={handleMusicUpload} hidden disabled={uploadingMusic} />
                          {uploadingMusic ? <span className="vg-spinner dark" /> : <Upload size={22} />}
                          <strong>{uploadingMusic ? 'A enviar…' : 'Enviar MP3/WAV'}</strong>
                        </label>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* ===== CTA + resultado ===== */}
              {mode === 'external' ? (
                <section className="vg-section external">
                  <div className="vg-section-head">
                    <div className="vg-section-icon cloud"><Cloud size={20} /></div>
                    <div>
                      <h2>API externa de vídeo</h2>
                      <p>A chave fica <strong>somente no servidor</strong> (VIDEO_API_URL / VIDEO_API_KEY). O navegador nunca a vê.</p>
                    </div>
                  </div>
                  <div className="vg-external-status">
                    {externalStatus?.configured ? <CheckCircle2 size={18} className="ok" /> : <AlertTriangle size={18} className="warn" />}
                    <span>{externalStatus?.configured ? 'API externa configurada no servidor e pronta a usar.' : 'Ainda não configurada — defina VIDEO_API_URL e VIDEO_API_KEY no Northflank.'}</span>
                  </div>
                  <button type="button" className="vg-cta external" onClick={generateExternal} disabled={externalLoading || !externalStatus?.configured}>
                    {externalLoading ? <><span className="vg-spinner" /> A falar com a API…</> : <><Cloud size={19} /> Gerar via API externa</>}
                  </button>
                  {externalResponse && (
                    <div className="vg-result">
                      <h3>Resposta da API externa</h3>
                      <pre>{JSON.stringify(externalResponse, null, 2)}</pre>
                    </div>
                  )}
                </section>
              ) : (
                <>
                  <button type="submit" className="vg-cta" disabled={generating || !script.trim()}>
                    {generating ? <><span className="vg-spinner" /> A gerar… pode demorar um minuto</> : <><Zap size={19} /> Gerar vídeo — grátis e local</>}
                  </button>
                  <p className="vg-microcopy">MP4 H.264 1080p · narração PT · legenda palavra a palavra · SRT incluído · sem marca d'água de terceiros</p>

                  {(status || progress > 0) && (
                    <div className="vg-status">
                      <div className="vg-status-header"><span>{status}</span><strong>{Math.max(0, progress)}%</strong></div>
                      <div className="vg-track"><div style={{ width: `${Math.max(0, progress)}%` }} /></div>
                    </div>
                  )}

                  {videoUrl && (
                    <div className="vg-result">
                      <h3><CheckCircle2 size={18} /> Vídeo pronto — boa publicação</h3>
                      <video src={videoUrl} controls playsInline className="vg-video-preview" />
                      <div className="vg-result-actions">
                        <a href={videoUrl} download className="central-button primary"><Download size={18} /> Baixar MP4</a>
                        {srtUrl && <a href={srtUrl} download className="central-button secondary"><FileText size={18} /> Baixar SRT</a>}
                        <button type="button" className="central-button secondary" onClick={() => { setVideoUrl(''); setSrtUrl(''); setProgress(0); setStatus(''); }}>Novo vídeo</button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </form>
          )}
        </div>

        {/* ====== ASIDE — Resumo + Dicas + Histórico ====== */}
        <aside className="vg-aside">
          <div className="vg-aside-card vg-summary-card">
            <div className="vg-aside-title"><RectangleHorizontal size={16} /> Resumo do projeto</div>
            <ul className="vg-summary-list">
              {summary.map((row) => (
                <li key={row.label}><span>{row.label}</span><strong>{row.value}</strong></li>
              ))}
            </ul>
          </div>

          <div className="vg-aside-card">
            <div className="vg-aside-title"><Lightbulb size={16} /> Fórmulas que funcionam</div>
            <ul className="vg-tips">
              <li><ChevronRight size={13} /> Gancho nos primeiros 3 segundos — uma pergunta ou um número forte.</li>
              <li><ChevronRight size={13} /> Uma ideia por cena; frases curtas, verbos no imperativo.</li>
              <li><ChevronRight size={13} /> Termine sempre com um CTA claro (seguir, comentar, baixar).</li>
            </ul>
          </div>

          <div className="vg-aside-card">
            <div className="vg-aside-title"><History size={16} /> Últimas criações</div>
            {history.length === 0 ? (
              <p className="vg-history-empty">Ainda não há criações — o seu primeiro MP4 aparece aqui.</p>
            ) : (
              <ul className="vg-history">
                {history.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <span className={`vg-history-icon ${item.type}`}>{item.type === 'quote' ? <ImageIcon size={15} /> : <Clapperboard size={15} />}</span>
                    <div className="vg-history-meta">
                      <a href={item.url} target="_blank" rel="noreferrer">{item.title.slice(0, 34)}{item.title.length > 34 ? '…' : ''}</a>
                      <small>{new Date(item.date).toLocaleString('pt-PT')}</small>
                    </div>
                    <button type="button" className="vg-history-remove" onClick={() => removeHistory(item.id)} aria-label="Remover do histórico"><X size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default VideoGeneratorPage;
