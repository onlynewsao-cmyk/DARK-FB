import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Plus, Trash2, Play, RefreshCw, AlertTriangle, Gamepad2, CheckCircle2, XCircle, Power } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function AccountsPage() {
  const [accounts, setAccounts] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [running, setRunning] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', notes: '', state: '' });

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [acc, st] = await Promise.all([
        axios.get('/game/accounts'),
        axios.get('/game/status').catch(() => ({ data: { status: null } }))
      ]);
      setAccounts(acc.data.accounts || []);
      setStatus(st.data.status);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar contas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const addAccount = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Escreve o nome da conta');
    let state = null;
    if (form.state.trim()) {
      try { state = JSON.parse(form.state); }
      catch { return toast.error('JSON do state inválido (colá-lo completo)'); }
    }
    try {
      await axios.post('/game/accounts', { name: form.name, email: form.email, notes: form.notes, state });
      toast.success('Conta adicionada!');
      setForm({ name: '', email: '', notes: '', state: '' });
      setShowForm(false);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao criar conta');
    }
  };

  const toggle = async (acc) => {
    try {
      await axios.put(`/game/accounts/${acc._id}`, { enabled: !acc.enabled });
      fetchAll();
    } catch (err) {
      toast.error('Erro ao alterar estado');
    }
  };

  const remove = async (acc) => {
    if (!window.confirm(`Apagar a conta "${acc.name}"?`)) return;
    try {
      await axios.delete(`/game/accounts/${acc._id}`);
      toast.success('Apagada');
      fetchAll();
    } catch (err) {
      toast.error('Erro ao apagar');
    }
  };

  const runNow = async () => {
    setRunning(true);
    try {
      await axios.post('/game/run');
      toast.success('Ciclo iniciado! Atualiza o estado dentro de 1-2 min.');
      setTimeout(fetchAll, 60000);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao iniciar ciclo');
    } finally {
      setRunning(false);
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
        <button className="btn btn-primary" onClick={fetchAll}>Tentar novamente</button>
      </div>
    );
  }

  const withState = accounts.filter(a => a.state).length;
  const slots = status?.slots || [];

  return (
    <div className="page accounts-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Contas do jogo</h1>
          <p>Slots da estação — configura aqui dentro (nome + login/state, ativar, correr)</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={fetchAll}><RefreshCw size={16} /> Atualizar</button>
          <button className="btn btn-secondary" onClick={runNow} disabled={running}>
            <Play size={16} /> {running ? 'A correr...' : 'Correr agora'}
          </button>
          <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
            <Plus size={16} /> Nova conta
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, marginBottom: 16 }}>
        {[
          { label: 'Contas', value: accounts.length },
          { label: 'Com login', value: withState },
          { label: 'Ativas', value: accounts.filter(a => a.enabled).length },
          { label: 'Último ciclo', value: status?.quando ? new Date(status.quando).toLocaleTimeString('pt-PT') : '—' }
        ].map((c, i) => (
          <motion.div key={i} className="page-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            style={{ padding: 16 }}>
            <div style={{ fontSize: 24, fontWeight: 800 }}>{c.value}</div>
            <small style={{ opacity: 0.65 }}>{c.label}</small>
          </motion.div>
        ))}
      </div>

      {showForm && (
        <motion.form className="page-card" onSubmit={addAccount} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 16 }}>
          <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}><Gamepad2 size={18} /> Nova conta</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12 }}>
            <div className="form-group">
              <label>Nome *</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Conta-02" autoFocus />
            </div>
            <div className="form-group">
              <label>Email (opcional)</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email da conta" />
            </div>
          </div>
          <div className="form-group">
            <label>State de login (JSON do Playwright — colar completo)</label>
            <textarea
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              placeholder='{"cookies":[...],"origins":[...]}'
              rows={5}
              style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontFamily: 'monospace', fontSize: 13, resize: 'vertical' }}
            />
          </div>
          <div className="form-group">
            <label>Notas</label>
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="opcional" />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="btn btn-primary"><Plus size={15} /> Adicionar</button>
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancelar</button>
          </div>
        </motion.form>
      )}

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}><Users size={18} /> Slots ({accounts.length})</h3>
        {accounts.length === 0 ? (
          <div className="empty-state">
            <Users size={48} />
            <h3>Sem contas</h3>
            <p>Adiciona a primeira conta com o botão "Nova conta".</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {accounts.map((acc) => {
              const last = slots.find(s => s.slot === acc.name) || acc.lastRun;
              return (
                <div key={acc._id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12,
                    border: '1px solid var(--border-color)',
                    background: acc.enabled ? 'rgba(62,207,142,0.05)' : 'rgba(255,255,255,0.02)',
                    opacity: acc.enabled ? 1 : 0.6
                  }}>
                  <Gamepad2 size={18} color={acc.enabled ? '#3ecf8e' : '#71717a'} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{acc.name}</strong>
                    {acc.email && <small style={{ opacity: 0.6, marginLeft: 8 }}>{acc.email}</small>}
                    <div style={{ fontSize: 12, opacity: 0.65 }}>
                      {acc.state ? '✓ login' : '✗ sem login'}
                      {last?.recomendacao ? ` · ${last.recomendacao}` : ''}
                      {last?.execucao?.motivo ? ` → ${last.execucao.motivo}` : ''}
                    </div>
                  </div>
                  <span className={`status-badge ${acc.enabled ? 'connected' : 'disconnected'}`}>
                    {acc.enabled ? 'Ativa' : 'Pausa'}
                  </span>
                  <button className="btn btn-secondary" title="ativar/pausar" onClick={() => toggle(acc)}><Power size={14} /></button>
                  <button className="btn btn-danger" title="apagar" onClick={() => remove(acc)}><Trash2 size={14} /></button>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
        <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
          <RefreshCw size={18} /> Último ciclo da estação
          {status?.dry && <span style={{ fontSize: 12, background: 'rgba(229,72,77,0.15)', color: '#e5484d', padding: '3px 10px', borderRadius: 20 }}>DRY-RUN</span>}
        </h3>
        {!status ? (
          <p style={{ opacity: 0.6 }}>Ainda sem ciclos. Usa "Correr agora" ou espera do loop (1/h).</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <small style={{ opacity: 0.6 }}>{new Date(status.quando).toLocaleString('pt-PT')}</small>
            {(status.slots || []).map((s, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', background: 'var(--bg-hover)', borderRadius: 8 }}>
                {s.execucao?.ok === true ? <CheckCircle2 size={15} color="#3ecf8e" /> : s.erro ? <XCircle size={15} color="#e5484d" /> : <AlertTriangle size={15} color="#fbbf24" />}
                <strong>{s.slot}</strong>
                <span style={{ opacity: 0.8 }}>{s.recomendacao || '—'}</span>
                <span style={{ marginLeft: 'auto', opacity: 0.6, fontSize: 12 }}>{s.erro || s.execucao?.motivo || ''}</span>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default AccountsPage;
