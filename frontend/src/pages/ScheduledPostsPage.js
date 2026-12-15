import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, Send, X, Plus, AlertTriangle, Clock } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function ScheduledPostsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/scheduled?limit=50');
      setItems(res.data.scheduledPosts || res.data.posts || res.data || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar agendados');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const publishNow = async (id) => {
    try {
      await axios.post(`/scheduled/${id}/publish-now`);
      toast.success('Publicado agora!');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao publicar');
    }
  };

  const cancel = async (id) => {
    if (!window.confirm('Cancelar este agendamento?')) return;
    try {
      await axios.post(`/scheduled/${id}/cancel`);
      toast.success('Agendamento cancelado');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao cancelar');
    }
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>A carregar agendados...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={fetchAll}>Tentar novamente</button>
      </div>
    );
  }

  return (
    <div className="page scheduled-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Agendados</h1>
          <p>Publicações programadas para sair mais tarde</p>
        </div>
        <div className="page-actions">
          <Link to="/posts/create" className="btn btn-primary"><Plus size={16} /> Nova publicação</Link>
        </div>
      </div>

      <div className="page-card">
        {items.length === 0 ? (
          <div className="empty-state">
            <Calendar size={48} />
            <h3>Nada agendado</h3>
            <p>Cria uma publicação e marca "Agendar" para aparecer aqui.</p>
            <Link to="/posts/create" className="btn btn-primary">Criar publicação</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {items.map((item) => {
              const post = item.postId || item;
              const when = item.scheduleTime || item.scheduledAt;
              return (
                <motion.div
                  key={item._id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
                    background: 'rgba(255,255,255,0.04)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  <Clock size={20} color="#fbbf24" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {post?.content || '(sem conteúdo)'}
                    </p>
                    <small style={{ opacity: 0.6 }}>
                      {when ? new Date(when).toLocaleString('pt-PT') : 'sem data'} · {item.status || 'pending'}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary" onClick={() => publishNow(item._id)} title="Publicar agora"><Send size={15} /></button>
                    <button className="btn btn-danger" onClick={() => cancel(item._id)} title="Cancelar"><X size={15} /></button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default ScheduledPostsPage;
