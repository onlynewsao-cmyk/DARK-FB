import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MailCheck, Loader2, XCircle, CheckCircle2 } from 'lucide-react';
import axios from 'axios';

function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState('verifying'); // verifying | ok | error
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const token = searchParams.get('token');
    if (!token) {
      setState('error');
      setMsg('Token de verificação em falta no link.');
      return;
    }
    (async () => {
      try {
        const res = await axios.post('/auth/verify-email', { token });
        setState('ok');
        setMsg(res.data.message || 'Email verificado com sucesso!');
      } catch (err) {
        setState('error');
        setMsg(err.response?.data?.error || 'Não foi possível verificar o email.');
      }
    })();
  }, [searchParams]);

  return (
    <div className="page" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <motion.div className="page-card" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        style={{ maxWidth: 420, width: '100%', textAlign: 'center', padding: 32 }}>
        {state === 'verifying' && (
          <>
            <Loader2 size={48} className="spin" color="#1877f2" />
            <h2 style={{ marginTop: 14 }}>A verificar email...</h2>
          </>
        )}
        {state === 'ok' && (
          <>
            <CheckCircle2 size={48} color="#22c55e" />
            <h2 style={{ marginTop: 14 }}>Verificado!</h2>
            <p style={{ opacity: 0.75, margin: '8px 0 18px' }}>{msg}</p>
            <Link to="/login" className="btn btn-primary">Entrar</Link>
          </>
        )}
        {state === 'error' && (
          <>
            <XCircle size={48} color="#ef4444" />
            <h2 style={{ marginTop: 14 }}>Falhou</h2>
            <p style={{ opacity: 0.75, margin: '8px 0 18px' }}>{msg}</p>
            <Link to="/login" className="btn btn-secondary">Voltar ao login</Link>
          </>
        )}
        {state !== 'verifying' && (
          <div style={{ marginTop: 12, fontSize: 13, opacity: 0.6 }}>
            <MailCheck size={14} /> Central Dark
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default VerifyEmailPage;
