import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Send, Calendar, ArrowLeft } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function CreatePostPage() {
  const navigate = useNavigate();
  const [content, setContent] = useState('');
  const [targetType, setTargetType] = useState('page');
  const [targetId, setTargetId] = useState('');
  const [targetName, setTargetName] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState('image');
  const [schedule, setSchedule] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return toast.error('Escreve o conteúdo da publicação');
    if (!targetId.trim()) return toast.error('Indica o ID da página/grupo');
    setSaving(true);
    try {
      const body = {
        content,
        targetType,
        targetId: targetId.trim(),
        mediaUrls: mediaUrl.trim() ? [mediaUrl.trim()] : []
      };
      const res = await axios.post('/posts', body);
      const post = res.data.post || res.data;

      if (schedule && scheduledAt) {
        await axios.post(`/posts/${post._id}/schedule`, { scheduleTime: new Date(scheduledAt).toISOString() });
        toast.success('Publicação agendada!');
      } else {
        toast.success('Publicação criada como rascunho');
      }
      navigate('/posts');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao criar publicação');
    } finally {
      setSaving(false);
    }
  };

  const input = {
    width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-color)',
    background: 'var(--bg-tertiary)', color: 'inherit', fontSize: 14, fontFamily: 'inherit'
  };
  const label = { display: 'block', marginBottom: 6, fontSize: 13, opacity: 0.8, fontWeight: 600 };

  return (
    <div className="page create-post-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Nova publicação</h1>
          <p>Escreve e publica (ou agenda) no Facebook</p>
        </div>
        <div className="page-actions">
          <Link to="/posts" className="btn btn-secondary"><ArrowLeft size={16} /> Voltar</Link>
        </div>
      </div>

      <motion.form className="page-card" onSubmit={submit} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <div style={{ marginBottom: 16 }}>
          <label style={label}>Conteúdo *</label>
          <textarea
            style={{ ...input, minHeight: 140, resize: 'vertical' }}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="O que queres publicar?"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 14, marginBottom: 16 }}>
          <div>
            <label style={label}>Tipo de destino</label>
            <select style={input} value={targetType} onChange={(e) => setTargetType(e.target.value)}>
              <option value="page">Página</option>
              <option value="group">Grupo</option>
              <option value="channel">Canal</option>
            </select>
          </div>
          <div>
            <label style={label}>ID do destino *</label>
            <input style={input} value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="ID da página ou grupo" />
          </div>
          <div>
            <label style={label}>Nome (opcional)</label>
            <input style={input} value={targetName} onChange={(e) => setTargetName(e.target.value)} placeholder="Nome da página/grupo" />
          </div>
          <div>
            <label style={label}>Mídia — URL (opcional)</label>
            <input style={input} value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="https://.../imagem.jpg" />
          </div>
          <div>
            <label style={label}>Tipo de média</label>
            <select style={input} value={mediaType} onChange={(e) => setMediaType(e.target.value)}>
              <option value="image">Imagem</option>
              <option value="video">Vídeo</option>
              <option value="audio">Áudio</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
            <input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />
            <Calendar size={16} /> Agendar publicação
          </label>
          {schedule && (
            <input type="datetime-local" style={{ ...input, flex: 1 }} value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          )}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <motion.button type="submit" className="btn btn-primary" disabled={saving} whileTap={{ scale: 0.97 }}>
            <Send size={16} /> {saving ? 'A guardar...' : schedule ? 'Agendar' : 'Criar rascunho'}
          </motion.button>
          <Link to="/posts" className="btn btn-secondary">Cancelar</Link>
        </div>
      </motion.form>
    </div>
  );
}

export default CreatePostPage;
