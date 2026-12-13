import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Send, Trash2, Calendar, AlertTriangle, Heart, MessageCircle, Share2, Eye } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const STATUS_STYLE = {
  posted: { bg: '#16a34a', label: 'Publicado' },
  scheduled: { bg: '#d97706', label: 'Agendado' },
  draft: { bg: '#64748b', label: 'Rascunho' },
  failed: { bg: '#dc2626', label: 'Falhou' }
};

function PostDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [scheduleTime, setScheduleTime] = useState('');

  const fetchPost = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`/posts/${id}`);
      setPost(res.data.post || res.data);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Publicação não encontrada');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPost(); }, [id]);

  const publishNow = async () => {
    try {
      await axios.post(`/posts/${id}/publish`);
      toast.success('Publicada no Facebook!');
      fetchPost();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao publicar');
    }
  };

  const schedule = async () => {
    if (!scheduleTime) return toast.error('Escolhe a data e hora');
    try {
      await axios.post(`/posts/${id}/schedule`, { scheduleTime: new Date(scheduleTime).toISOString() });
      toast.success('Agendada!');
      fetchPost();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao agendar');
    }
  };

  const remove = async () => {
    if (!window.confirm('Apagar esta publicação?')) return;
    try {
      await axios.delete(`/posts/${id}`);
      toast.success('Apagada');
      navigate('/posts');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao apagar');
    }
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>Carregando publicação...</p>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <Link to="/posts" className="btn btn-primary">Voltar às publicações</Link>
      </div>
    );
  }

  const st = STATUS_STYLE[post.status] || STATUS_STYLE.draft;

  return (
    <div className="page post-detail-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Publicação</h1>
          <p>Detalhes, estatísticas e ações</p>
        </div>
        <div className="page-actions">
          <Link to="/posts" className="btn btn-secondary"><ArrowLeft size={16} /> Voltar</Link>
        </div>
      </div>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <span style={{ background: st.bg, color: '#fff', fontSize: 12, padding: '5px 12px', borderRadius: 20, fontWeight: 600 }}>{st.label}</span>
          <small style={{ opacity: 0.6 }}>{new Date(post.createdAt).toLocaleString('pt-PT')}</small>
        </div>

        <p style={{ fontSize: 16, lineHeight: 1.6, whiteSpace: 'pre-wrap', marginBottom: 16 }}>{post.content}</p>

        {post.media?.length > 0 && (
          <div style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {post.media.map((m, i) => (
              <a key={i} href={m.url} target="_blank" rel="noreferrer" className="btn btn-secondary">{m.type || 'mídia'} #{i + 1}</a>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 22, marginBottom: 18, opacity: 0.85, flexWrap: 'wrap' }}>
          <span><Heart size={15} /> {post.stats?.likes || 0}</span>
          <span><MessageCircle size={15} /> {post.stats?.comments || 0}</span>
          <span><Share2 size={15} /> {post.stats?.shares || 0}</span>
          <span><Eye size={15} /> {post.stats?.reach || 0}</span>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          {post.status !== 'posted' && (
            <button className="btn btn-primary" onClick={publishNow}><Send size={15} /> Publicar agora</button>
          )}
          <button className="btn btn-danger" onClick={remove}><Trash2 size={15} /> Apagar</button>
        </div>

        {post.status !== 'posted' && (
          <div className="form-group" style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label>Agendar</label>
              <input type="datetime-local" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} />
            </div>
            <button className="btn btn-secondary" onClick={schedule}><Calendar size={15} /> Agendar</button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default PostDetailPage;
