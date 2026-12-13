import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { KeyRound, Send, CheckCircle2, ArrowLeft } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return toast.error('Escreve o teu email');
    setSending(true);
    try {
      await axios.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao enviar');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page" style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <motion.form className="page-card" onSubmit={submit} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}
        style={{ maxWidth: 420, width: '100%', padding: 32 }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <KeyRound size={40} color="#1877f2" />
          <h2 style={{ margin: '10px 0 4px' }}>Recuperar password</h2>
          <p style={{ opacity: 0.7, fontSize: 14 }}>Enviaremos um link de redefinição para o teu email.</p>
        </div>

        {sent ? (
          <div style={{ textAlign: 'center' }}>
            <CheckCircle2 size={44} color="#22c55e" />
            <p style={{ margin: '12px 0 18px' }}>Se o email existir, o link já foi enviado. Verifica a caixa de entrada.</p>
            <Link to="/login" className="btn btn-primary">Voltar ao login</Link>
          </div>
        ) : (
          <>
            <div className="form-group">
              <label>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.com" autoFocus />
            </div>
            <button type="submit" className="btn btn-primary" disabled={sending} style={{ width: '100%' }}>
              <Send size={16} /> {sending ? 'A enviar...' : 'Enviar link'}
            </button>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <Link to="/login" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ArrowLeft size={14} /> Voltar ao login
              </Link>
            </div>
          </>
        )}
      </motion.form>
    </div>
  );
}

export default ForgotPasswordPage;
