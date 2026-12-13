import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, Send, Trash2, Eye, AlertTriangle, FileText } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const STATUS_STYLE = {
  posted: { bg: '#16a34a', label: 'Publicado' },
  scheduled: { bg: '#d97706', label: 'Agendado' },
  draft: { bg: '#64748b', label: 'Rascunho' },
  failed: { bg: '#dc2626', label: 'Falhou' }
};

function PostsPage() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchPosts = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/posts?limit=50');
      setPosts(res.data.posts || res.data || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar publicações');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPosts(); }, []);

  const publishNow = async (id) => {
    try {
      await axios.post(`/posts/${id}/publish`);
      toast.success('Publicação enviada ao Facebook');
      fetchPosts();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao publicar');
    }
  };

  const removePost = async (id) => {
    if (!window.confirm('Apagar esta publicação?')) return;
    try {
      await axios.delete(`/posts/${id}`);
      toast.success('Publicação apagada');
      fetchPosts();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao apagar');
    }
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>Carregando publicações...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={fetchPosts}>Tentar novamente</button>
      </div>
    );
  }

  return (
    <div className="page posts-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Publicações</h1>
          <p>Gerencia as tuas publicações no Facebook</p>
        </div>
        <div className="page-actions">
          <Link to="/posts/create" className="btn btn-primary">
            <Plus size={16} /> Nova publicação
          </Link>
        </div>
      </div>

      <div className="page-card">
        {posts.length === 0 ? (
          <div className="empty-state">
            <FileText size={48} />
            <h3>Sem publicações</h3>
            <p>Cria a tua primeira publicação para começar.</p>
            <Link to="/posts/create" className="btn btn-primary">Criar publicação</Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {posts.map((post) => {
              const st = STATUS_STYLE[post.status] || STATUS_STYLE.draft;
              return (
                <motion.div
                  key={post._id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
                    background: 'rgba(255,255,255,0.04)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  <span style={{ background: st.bg, color: '#fff', fontSize: 11, padding: '4px 10px', borderRadius: 20, fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {st.label}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{post.content}</p>
                    <small style={{ opacity: 0.6 }}>
                      {post.target?.name || post.target?.type} · {new Date(post.createdAt).toLocaleString('pt-PT')}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link to={`/posts/${post._id}`} className="btn btn-secondary" title="Ver"><Eye size={15} /></Link>
                    {post.status !== 'posted' && (
                      <button className="btn btn-primary" onClick={() => publishNow(post._id)} title="Publicar agora"><Send size={15} /></button>
                    )}
                    <button className="btn btn-danger" onClick={() => removePost(post._id)} title="Apagar"><Trash2 size={15} /></button>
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

export default PostsPage;
