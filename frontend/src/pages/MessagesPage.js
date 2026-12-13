import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MessageSquare, Send, AlertTriangle, Mail, MailOpen } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function MessagesPage() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [replyId, setReplyId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const fetchMessages = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/messages?limit=50');
      setMessages(res.data.messages || res.data || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar mensagens');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMessages(); }, []);

  const sendReply = async (id) => {
    if (!replyText.trim()) return toast.error('Escreve a resposta');
    setSending(true);
    try {
      await axios.post(`/messages/${id}/reply`, { message: replyText.trim() });
      toast.success('Resposta enviada!');
      setReplyId(null);
      setReplyText('');
      fetchMessages();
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
        <p>Carregando mensagens...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={fetchMessages}>Tentar novamente</button>
      </div>
    );
  }

  return (
    <div className="page messages-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Mensagens</h1>
          <p>Mensagens recebidas nas tuas páginas do Facebook</p>
        </div>
      </div>

      <div className="page-card">
        {messages.length === 0 ? (
          <div className="empty-state">
            <MessageSquare size={48} />
            <h3>Sem mensagens</h3>
            <p>Quando alguém enviar mensagem às tuas páginas, aparece aqui.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {messages.map((msg) => (
              <motion.div
                key={msg._id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  padding: '14px 16px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.08)',
                  background: msg.isRead ? 'rgba(255,255,255,0.03)' : 'rgba(24,119,242,0.10)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  {msg.isRead ? <MailOpen size={15} opacity={0.6} /> : <Mail size={15} color="#1877f2" />}
                  <strong>{msg.senderId || 'Desconhecido'}</strong>
                  <small style={{ opacity: 0.55 }}>{new Date(msg.createdAt).toLocaleString('pt-PT')}</small>
                  {msg.priority && msg.priority !== 'normal' && (
                    <span style={{ fontSize: 11, background: '#d97706', padding: '2px 8px', borderRadius: 10 }}>{msg.priority}</span>
                  )}
                  <Link to={`/messages/${msg._id}`} style={{ marginLeft: 'auto', fontSize: 13 }}>Ver conversa →</Link>
                </div>
                <p style={{ margin: '0 0 8px', opacity: 0.9 }}>{msg.content}</p>
                {replyId === msg._id ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(0,0,0,0.25)', color: 'inherit' }}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Escreve a resposta..."
                      autoFocus
                    />
                    <button className="btn btn-primary" onClick={() => sendReply(msg._id)} disabled={sending}>
                      <Send size={14} /> {sending ? '...' : 'Enviar'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => setReplyId(null)}>Cancelar</button>
                  </div>
                ) : (
                  <button className="btn btn-secondary" onClick={() => { setReplyId(msg._id); setReplyText(''); }}>
                    <Send size={14} /> Responder
                  </button>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default MessagesPage;
