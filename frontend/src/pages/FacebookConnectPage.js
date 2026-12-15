import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Facebook, Link2, Unlink, AlertTriangle, Plus, RefreshCw } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function FacebookConnectPage() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [token, setToken] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [fbOAuth, setFbOAuth] = useState(false);

  const fetchAccounts = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/facebook-accounts');
      setAccounts(res.data.accounts || res.data || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar contas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
    // OAuth só existe se o backend tiver a app Facebook configurada
    axios.get('/health')
      .then((r) => setFbOAuth(!!r.data?.features?.facebookOAuth))
      .catch(() => setFbOAuth(false));
  }, []);

  const connectOAuth = () => {
    const base = (axios.defaults.baseURL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');
    window.location.href = `${base}/api/facebook/facebook`;
  };

  const connectToken = async (e) => {
    e.preventDefault();
    if (!token.trim()) return toast.error('Cola o access token do Facebook');
    setConnecting(true);
    try {
      await axios.post('/facebook-accounts/connect', { accessToken: token.trim() });
      toast.success('Conta conectada!');
      setToken('');
      fetchAccounts();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao conectar');
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = async (id) => {
    if (!window.confirm('Desconectar esta conta?')) return;
    try {
      await axios.delete(`/facebook-accounts/${id}`);
      toast.success('Conta desconectada');
      fetchAccounts();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao desconectar');
    }
  };

  const sync = async (id) => {
    try {
      await axios.post(`/facebook-accounts/${id}/sync`);
      toast.success('Sincronizada!');
      fetchAccounts();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao sincronizar');
    }
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>A carregar contas...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={fetchAccounts}>Tentar novamente</button>
      </div>
    );
  }

  return (
    <div className="page connect-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Conectar Facebook</h1>
          <p>Liga as tuas contas e páginas do Facebook ao bot</p>
        </div>
      </div>

      {fbOAuth && (
      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}><Facebook size={18} color="#1877f2" /> Conexão rápida (OAuth)</h3>
        <p style={{ opacity: 0.7, marginBottom: 14 }}>Vais ao Facebook autorizar e voltas automaticamente para o dashboard.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <motion.button className="btn btn-primary" onClick={connectOAuth} whileTap={{ scale: 0.97 }}>
            <Link2 size={16} /> Entrar com Facebook
          </motion.button>
          <button className="btn btn-secondary" onClick={fetchAccounts}><RefreshCw size={15} /> Atualizar lista</button>
        </div>
      </motion.div>
      )}
      {!fbOAuth && (
        <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <RefreshCw size={16} />
          <span style={{ opacity: 0.75, fontSize: 14 }}>Ligação OAuth indisponível — usa o access token abaixo.</span>
          <button className="btn btn-secondary" style={{ marginLeft: 'auto' }} onClick={fetchAccounts}><RefreshCw size={15} /> Atualizar lista</button>
        </motion.div>
      )}

      <motion.form className="page-card" onSubmit={connectToken} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}><Plus size={18} /> Conectar por access token</h3>
        <div className="form-group">
          <label>Access token do Facebook</label>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="EAAG..." />
        </div>
        <button type="submit" className="btn btn-primary" disabled={connecting}>
          {connecting ? 'A conectar...' : 'Conectar conta'}
        </button>
      </motion.form>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
        <h3 style={{ marginBottom: 14 }}>Contas conectadas ({accounts.length})</h3>
        {accounts.length === 0 ? (
          <div className="empty-state">
            <Facebook size={48} />
            <h3>Nenhuma conta</h3>
            <p>Conecta uma conta para começares a publicar e receber mensagens.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {accounts.map((acc) => (
              <div key={acc._id || acc.accountId}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'rgba(255,255,255,0.04)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.08)' }}>
                <Facebook size={20} color="#1877f2" />
                <div style={{ flex: 1 }}>
                  <strong>{acc.name || acc.accountId || 'Conta Facebook'}</strong>
                  <div style={{ fontSize: 12, opacity: 0.6 }}>
                    {acc.pages?.length || 0} páginas · {acc.groups?.length || 0} grupos
                  </div>
                </div>
                <span className={`status-badge ${acc.status === 'connected' || acc.isActive ? 'connected' : 'disconnected'}`}>
                  {acc.status === 'connected' || acc.isActive ? 'Ativa' : 'Inativa'}
                </span>
                <button className="btn btn-secondary" onClick={() => sync(acc._id || acc.accountId)}><RefreshCw size={14} /></button>
                <button className="btn btn-danger" onClick={() => disconnect(acc._id || acc.accountId)}><Unlink size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default FacebookConnectPage;
