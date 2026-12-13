import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Send, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function ConversationPage() {
  const { conversationId } = useParams();
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`/messages/${conversationId}`);
      const one = res.data.message || res.data;
      setMsg(one);
      // histórico: todas as mensagens do mesmo remetente/página
      const list = await axios.get('/messages?limit=50');
      const all = list.data.messages || [];
      setHistory(all.filter(m => m.senderId === one.senderId || m.pageId === one.pageId));
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Conversa não encontrada');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, [conversationId]);

  const sendReply = async () => {
    if (!replyText.trim()) return toast.error('Escreve a resposta');
    setSending(true);
    try {
      await axios.post(`/messages/${conversationId}/reply`, { message: replyText.trim() });
      toast.success('Resposta enviada!');
      setReplyText('');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao responder');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>Abrindo conversa...</p>
      </div>
    );
  }

  if (error || !msg) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <Link to="/messages" className="btn btn-primary">Voltar às mensagens</Link>
      </div>
    );
  }

  return (
    <div className="page conversation-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Conversa — {msg.senderId || 'jogador'}</h1>
          <p>Página {msg.pageId || '—'} · {new Date(msg.createdAt).toLocaleString('pt-PT')}</p>
        </div>
        <div className="page-actions">
          <Link to="/messages" className="btn btn-secondary"><ArrowLeft size={16} /> Voltar</Link>
        </div>
      </div>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
          {(history.length ? history : [msg]).map((m) => (
            <div
              key={m._id}
              style={{
                padding: '12px 14px', borderRadius: 12, maxWidth: '80%',
                alignSelf: m._id === msg._id ? 'flex-start' : 'flex-end',
                background: m._id === msg._id ? 'rgba(24,119,242,0.15)' : 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.08)'
              }}
            >
              <p style={{ margin: 0 }}>{m.content}</p>
              <small style={{ opacity: 0.55 }}>{new Date(m.createdAt).toLocaleTimeString('pt-PT')}</small>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <input
            style={{ flex: 1, padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(0,0,0,0.25)', color: 'inherit' }}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Escreve uma resposta..."
            onKeyDown={(e) => e.key === 'Enter' && sendReply()}
          />
          <button className="btn btn-primary" onClick={sendReply} disabled={sending}>
            <Send size={15} /> {sending ? '...' : 'Responder'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default ConversationPage;
