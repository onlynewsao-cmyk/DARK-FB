import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Users, Plus, Trash2, Play, RefreshCw, AlertTriangle, Gamepad2, CheckCircle2, XCircle, Power,
  KeyRound, Mail, Globe, Rocket, Square, Send, Loader2, Clock, Activity, ChevronDown, ChevronUp, Store, Dumbbell,
  X, ChevronRight, FileJson
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const MODOS = [
  { id: 'trabalhar', label: 'Trabalhar', icon: '💼', desc: 'turno→recuperar→turno, sem parar' },
  { id: 'minijogos', label: 'Minijogos', icon: '🎮', desc: 'passadeira e jogos (gasta energia)' },
  { id: 'evoluir', label: 'Evoluir', icon: '🎓', desc: 'estudar módulos na universidade' },
  { id: 'bilionario', label: 'Bilionário', icon: '💰', desc: 'turnos + investir o excedente' }
];
// N-m12: acções do CENTRO DE DEFINIÇÕES (a mesma lista que o bot usa — ACOES_PADRAO)
const ACOES_UI = [
  { id: 'comer',    nome: 'Comer',             e: '🍽' },
  { id: 'dormir',   nome: 'Dormir',            e: '😴' },
  { id: 'banho',    nome: 'Banho',             e: '🚿' },
  { id: 'rezar',    nome: 'Rezar',             e: '🙏' },
  { id: 'mimos',    nome: 'Mimos (pet)',       e: '🐾' },
  { id: 'lazer',    nome: 'Lazer',             e: '🏖' },
  { id: 'pedir',    nome: 'Pedir dinheiro',    e: '💸' },
  { id: 'ligar',    nome: 'Ligar família',     e: '📞' },
  { id: 'turno',    nome: 'Turno (trabalhar)', e: '💼' },
  { id: 'empresa',  nome: 'Empresa (tycoon)',  e: '🎮' },
  { id: 'premios',  nome: 'Recolher prémios',  e: '🎁' },
  { id: 'tarefas',  nome: 'Tarefas do dia',    e: '📋' },
];
const LIMITES_UI = [
  ['stressRecuperar', 'stress ≥ recupera'],
  ['stressMax', 'stress máx (turno)'],
  ['sujidade', 'sujidade ≥ recupera'],
  ['fome', 'fome mínima'],
  ['energia', 'energia mínima'],
];
// foto de um passo do banho (esconde se não existir)
function StepShot({ slot, p, rotulo }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!slot) return undefined;
    let vivo = true;
    axios.get(`/game/shot?slot=${encodeURIComponent(slot)}&p=${p}`, { responseType: 'blob' })
      .then((r) => { if (vivo) setUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(r.data); }); })
      .catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot]);
  if (!url) return null;
  return (
    <div style={{ flex: '1 1 150px', minWidth: 140 }}>
      <img src={url} alt={rotulo} style={{ width: '100%', display: 'block', borderRadius: 10, border: '1px solid var(--border-color)', background: '#000' }} />
      <small style={{ opacity: 0.6, fontSize: 11 }}>{rotulo}</small>
    </div>
  );
}
const DURACOES = [
  { min: 30, label: '30 min' }, { min: 60, label: '1 hora' },
  { min: 120, label: '2 horas' }, { min: 240, label: '4 horas' }
];

// N-m9: tipos reais das empresas (TIPOS_EMP do jogo) — o bot envia `tipo` (id) + `tamanho`
const TIPO_EMP = {
  cantina: { nome: 'Cantina', e: '🍲' },
  salao: { nome: 'Salão de beleza', e: '💇' },
  loja: { nome: 'Loja de bairro', e: '🛒' },
  candongueiros: { nome: 'Frota de candongueiros', e: '🚐' },
  discoteca: { nome: 'Discoteca', e: '💃' },
  construtora: { nome: 'Construtora', e: '🏗️' },
  importadora: { nome: 'Importadora', e: '📦' },
  petrolifera: { nome: 'Serviços petrolíferos', e: '🛢️' },
  porto: { nome: 'Porto privado e logística', e: '⚓' },
  telecom: { nome: 'Operadora de telecomunicações', e: '📡' },
};
const TAM_EMP = { quiosque: '🏪', loja: '🏬', plaza: '🏢' };
// parser de caixa: '734.752 Kb' →734752 · '3,5M kumbu' →3500000
const kbDe = (s) => {
  const t = String(s || '');
  const mm = t.match(/([\d.,]+)\s*M\b/i);
  if (mm) return Math.round(parseFloat(mm[1].replace(/\./g, '').replace(',', '.')) * 1e6);
  const m2 = t.match(/([\d.,]+)/);
  if (!m2) return null;
  return Math.round(parseFloat(m2[1].replace(/\./g, '').replace(',', '.')));
};

function AccountsPage() {
  const [accounts, setAccounts] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [running, setRunning] = useState(false);

  // ── wizard OTP ──
  const [otp, setOtp] = useState({ step: 1, email: '', code: '', name: '', proxy: '', notes: '', sending: false, confirming: false });
  const [showManual, setShowManual] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', notes: '', state: '', proxy: '' });

  // ── planos (controlo por conta) ──
  const [planoSel, setPlanoSel] = useState({}); // accId → {modo, duracaoMin}
  const [monId, setMonId] = useState(''); // N-m9: conta mostrada no "Ao vivo" (selector)
  const [guardando, setGuardando] = useState({}); // accId → true

  // ── N-m7: monitor ao vivo (imagem do jogo + cronómetros) ──
  const [agora, setAgora] = useState(() => Date.now());
  const [shot, setShot] = useState(null); // blob URL do screenshot do jogo

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [acc, st] = await Promise.all([
        axios.get('/game/accounts'),
        axios.get('/game/status').catch(() => ({ data: { status: null } }))
      ]);
      setAccounts(acc.data.accounts || []);
      setStatus(st.data.status);
      setError(null);
    } catch (err) {
      if (!silent) setError(err.response?.data?.error || 'Erro ao carregar contas');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // status live: actualiza silenciosamente a cada 10s
  useEffect(() => {
    const t = setInterval(() => fetchAll(true), 10000);
    return () => clearInterval(t);
  }, [fetchAll]);

  // relógio1s (contagens decrescentes: turno + plano)
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // ── alvo do monitor: conta escolhida no selector (ou a primeira com login) ──
  const mon = (monId && accounts.find(a => a._id === monId && a.state))
    || accounts.find(a => a.state && a.enabled) || accounts.find(a => a.state) || accounts[0] || null;
  const monSlot = mon ? (status?.slots || []).find(s => s.slot === mon.name) || mon.lastRun : null;
  // lista filtrada pela busca
  const q = busca.trim().toLowerCase();
  const contasVisiveis = q
    ? accounts.filter((a) => (String(a.name || '') + ' ' + String(a.email || '') + ' ' + String(a.playerName || '')).toLowerCase().includes(q))
    : accounts;

  // screenshot do ecrã do jogo — busca a cada10s (auth via interceptor axios)
  useEffect(() => {
    if (!mon) return;
    let vivo = true;
    const ir = async () => {
      try {
        const r = await axios.get(`/game/shot?slot=${encodeURIComponent(mon.name)}`, { responseType: 'blob' });
        if (!vivo) return;
        const url = URL.createObjectURL(r.data);
        setShot((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
      } catch {}
    };
    ir();
    const t = setInterval(ir, 10000);
    return () => { vivo = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mon?._id]);

  // ── OTP: pedir código ──
  const pedirCodigo = async (e) => {
    e?.preventDefault();
    const email = otp.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error('Email inválido');
    setOtp(o => ({ ...o, sending: true }));
    try {
      const r = await axios.post('/game/accounts/request-code', { email }, { timeout: 60000 });
      toast.success(r.data.msg || 'Código enviado!');
      setOtp(o => ({ ...o, step: 2, sending: false }));
    } catch (err) {
      setOtp(o => ({ ...o, sending: false }));
      toast.error(err.response?.data?.error || 'Falha ao pedir código');
    }
  };

  // ── OTP: confirmar código → cria conta ──
  const confirmarCodigo = async (e) => {
    e?.preventDefault();
    if (otp.code.replace(/\D/g, '').length < 4) return toast.error('Código inválido (4+ dígitos)');
    setOtp(o => ({ ...o, confirming: true }));
    try {
      const r = await axios.post('/game/accounts/confirm-code', {
        email: otp.email.trim().toLowerCase(),
        code: otp.code,
        name: otp.name,
        proxy: otp.proxy,
        notes: otp.notes
      }, { timeout: 180000 });
      toast.success(r.data.msg || 'Conta criada com login ✓');
      setOtp({ step: 1, email: '', code: '', name: '', proxy: '', notes: '', sending: false, confirming: false });
      setShowForm(false);
      fetchAll();
    } catch (err) {
      setOtp(o => ({ ...o, confirming: false }));
      toast.error(err.response?.data?.error || 'Falha ao confirmar código');
    }
  };

  // ── conta manual (state JSON) — modo avançado ──
  const addAccount = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Escreve o nome da conta');
    let state = null;
    if (form.state.trim()) {
      try { state = JSON.parse(form.state); }
      catch { return toast.error('JSON do state inválido (colá-lo completo)'); }
    }
    try {
      await axios.post('/game/accounts', { name: form.name, email: form.email, notes: form.notes, proxy: form.proxy, state });
      toast.success('Conta adicionada!');
      setForm({ name: '', email: '', notes: '', state: '', proxy: '' });
      setShowForm(false);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao criar conta');
    }
  };

  const toggle = async (acc) => {
    try { await axios.put(`/game/accounts/${acc._id}`, { enabled: !acc.enabled }); fetchAll(true); }
    catch { toast.error('Erro ao alterar estado'); }
  };

  const remove = async (acc) => {
    if (!window.confirm(`Apagar a conta "${acc.name}"?`)) return;
    try { await axios.delete(`/game/accounts/${acc._id}`); toast.success('Apagada'); fetchAll(); }
    catch { toast.error('Erro ao apagar'); }
  };

  // ── IP próprio por conta (guarda ao sair do campo) ──
  const salvarProxy = async (acc, valor) => {
    if ((acc.proxy || '') === valor.trim()) return;
    setGuardando(g => ({ ...g, [acc._id]: true }));
    try {
      await axios.put(`/game/accounts/${acc._id}`, { proxy: valor.trim() });
      toast.success(valor.trim() ? `IP guardado para ${acc.name}` : `IP removido de ${acc.name}`);
      fetchAll(true);
    } catch { toast.error('Erro ao guardar IP'); }
    finally { setGuardando(g => ({ ...g, [acc._id]: false })); }
  };

  // ── plano: iniciar / parar ──
  const iniciarPlano = async (acc) => {
    const sel = planoSel[acc._id] || { modo: 'trabalhar', duracaoMin: 60 };
    if (!sel.modo) return toast.error('Escolhe uma actividade');
    setGuardando(g => ({ ...g, [acc._id]: true }));
    try {
      const r = await axios.put(`/game/accounts/${acc._id}/plano`, { modo: sel.modo, duracaoMin: sel.duracaoMin });
      const m = MODOS.find(x => x.id === sel.modo);
      toast.success(`Plano "${m.label}" ${sel.duracaoMin}min iniciado para ${acc.name} ✓`);
      fetchAll(true);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao iniciar plano'); }
    finally { setGuardando(g => ({ ...g, [acc._id]: false })); }
  };

  const pararPlano = async (acc) => {
    setGuardando(g => ({ ...g, [acc._id]: true }));
    try {
      await axios.put(`/game/accounts/${acc._id}/plano`, { modo: '' });
      toast.success(`Plano de ${acc.name} parado`);
      fetchAll(true);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao parar plano'); }
    finally { setGuardando(g => ({ ...g, [acc._id]: false })); }
  };

  const runNow = async () => {
    setRunning(true);
    try {
      await axios.post('/game/run');
      toast.success('Ciclo iniciado! O status actualiza sozinho.');
      setTimeout(() => fetchAll(true), 8000);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao iniciar ciclo'); }
    finally { setRunning(false); }
  };

  // N-m9: pôr o bot a JOGAR no próprio negócio (minigame tycoon) — flag → próximo ciclo
  // alvoNome = negócio específico (ex.: "Fresquinha" = discoteca); vazio = primeiro com minijogo
  const [jogando, setJogando] = useState(false);
  const jogarAgora = async (alvoNome, conta) => {
    const alvo = conta || mon;
    if (!alvo) return;
    setJogando(true);
    try {
      await axios.put(`/game/accounts/${alvo._id}`, { jogarEmpresa: true, jogarNome: alvoNome || '' });
      toast.success(alvoNome ? `🎲 Jogar “${alvoNome}” — o bot entra no negócio no próximo ciclo` : '🎲 Jogar enviado — o bot entra no negócio no próximo ciclo');
      setTimeout(() => fetchAll(true), 6000);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao enviar pedido de jogo'); }
    finally { setJogando(false); }
  };

  // ═══ FICHA COMPLETA DA CONTA — clica no quadrado abre tudo ═══
  const [detalheId, setDetalheId] = useState('');
  const [detShot, setDetShot] = useState(null);
  const [detFeedTudo, setDetFeedTudo] = useState(false);
  const [detJson, setDetJson] = useState(false);
  const [detJogar, setDetJogar] = useState('');
  const [detTab, setDetTab] = useState('geral'); // abas da ficha
  const [busca, setBusca] = useState(''); // filtro da lista de contas
  // ── N-m12: CENTRO DE DEFINIÇÕES ──
  const [cfgLocal, setCfgLocal] = useState(null);
  const [guardandoCfg, setGuardandoCfg] = useState(false);
  const [screenA, setScreenA] = useState(false);
  const detalhe = accounts.find(a => a._id === detalheId) || null;
  const detSlot = detalhe ? ((status?.slots || []).find(s => s.slot === detalhe.name) || detalhe.lastRun || null) : null;

  // N-m10: mandar TAREFA imediata (prémio/negócio/app) → estação executa e escreve no feed
  const [tarefaA, setTarefaA] = useState(false);
  const mandarTarefa = async (tipo, alvo) => {
    if (!detalhe) return;
    setTarefaA(true);
    try {
      const r = await axios.post(`/game/accounts/${detalhe._id}/tarefa`, { tipo, alvo: alvo || '' }, { timeout: 30000 });
      toast.success(r.data?.msg || 'Tarefa enfileirada ✓');
      setTimeout(() => fetchAll(true), 5000);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao enviar tarefa'); }
    finally { setTarefaA(false); }
  };

  // ecrã ao vivo DA FICHA (busca própria,10s)
  useEffect(() => {
    if (!detalhe) return undefined;
    let vivo = true;
    const ir = async () => {
      try {
        const r = await axios.get(`/game/shot?slot=${encodeURIComponent(detalhe.name)}`, { responseType: 'blob' });
        if (!vivo) return;
        const url = URL.createObjectURL(r.data);
        setDetShot(prev => { if (prev) URL.revokeObjectURL(prev); return url; });
      } catch { /* sem shot ainda */ }
    };
    ir();
    const t = setInterval(ir, 10000);
    return () => { vivo = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detalhe?._id]);

  // ── N-m12: carrega o config da conta para o centro de definições ──
  useEffect(() => {
    if (!detalhe) { setCfgLocal(null); return; }
    const c = detalhe.config || {};
    const acoes = (Array.isArray(c.acoes) && c.acoes.length ? c.acoes : ACOES_UI).map((a) => {
      const base = ACOES_UI.find((x) => x.id === a.id) || { id: a.id, nome: a.nome || a.id, e: '•' };
      return { ...base, ...a, on: a.on !== false, intervaloMin: Math.max(0, Number(a.intervaloMin) || 0) };
    });
    setCfgLocal({ acoes, limites: { stressRecuperar: 80, stressMax: 95, sujidade: 70, fome: 25, energia: 25, ...(c.limites || {}) } });
    setDetTab('geral');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detalheId]);

  const editarCfg = (nova) => setCfgLocal((c) => (c ? { ...c, acoes: c.acoes.map((x) => (x.id === nova.id ? nova : x)) } : c));
  const moverCfg = (i, d) => setCfgLocal((c) => {
    if (!c) return c;
    const arr = [...c.acoes];
    const j = i + d;
    if (j < 0 || j >= arr.length) return c;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    return { ...c, acoes: arr };
  });
  const guardarCfg = async () => {
    if (!detalhe || !cfgLocal) return;
    setGuardandoCfg(true);
    try {
      await axios.put(`/game/accounts/${detalhe._id}/config`, { acoes: cfgLocal.acoes, limites: cfgLocal.limites }, { timeout: 30000 });
      toast.success('Definições guardadas ✓ — o bot aplica no próximo ciclo');
      fetchAll(true);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao guardar definições'); }
    finally { setGuardandoCfg(false); }
  };
  const pedirScreen = async () => {
    if (!detalhe) return;
    setScreenA(true);
    try {
      const r = await axios.post(`/game/accounts/${detalhe._id}/screenshot`, {}, { timeout: 30000 });
      toast.success(r.data?.msg || 'A capturar o ecrã (30-50s)…');
      setTimeout(() => setScreenA(false), 50000);
    } catch (err) { toast.error(err.response?.data?.error || 'Erro ao pedir screen'); setScreenA(false); }
  };

  // fechar com Esc
  useEffect(() => {
    if (!detalhe) return undefined;
    const h = (e) => { if (e.key === 'Escape') setDetalheId(''); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [!!detalhe]);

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
        <button className="btn btn-primary" onClick={() => fetchAll()}>Tentar novamente</button>
      </div>
    );
  }

  const withState = accounts.filter(a => a.state).length;
  const slots = status?.slots || [];
  const planosActivos = accounts.filter(a => a.plano?.estado === 'activo' && a.plano?.fim && new Date(a.plano.fim) > new Date()).length;

  const planoRestante = (acc) => {
    if (!acc.plano?.fim) return null;
    const ms = new Date(acc.plano.fim) - new Date();
    if (ms <= 0) return 'concluído';
    const min = Math.round(ms / 60000);
    return min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${min}min`;
  };

  return (
    <div className="page accounts-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Contas do jogo</h1>
          <p>Adicionar com código por email · IP próprio por conta · planos automáticos · status ao vivo</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={() => fetchAll()}><RefreshCw size={16} /> Atualizar</button>
          <button className="btn btn-secondary" onClick={runNow} disabled={running}>
            <Play size={16} /> {running ? 'A correr...' : 'Correr agora'}
          </button>
          <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
            <Plus size={16} /> Nova conta
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%,160px), 1fr))', gap: 14, marginBottom: 16 }}>
        {[
          { label: 'Contas', value: accounts.length },
          { label: 'Com login', value: withState },
          { label: 'Planos activos', value: planosActivos, destaque: planosActivos > 0 },
          { label: 'Status ao vivo', value: status?.quando ? new Date(status.quando).toLocaleTimeString('pt-PT') : '—' }
        ].map((c, i) => (
          <motion.div key={i} className="page-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            style={{ padding: 16, ...(c.destaque ? { borderColor: 'rgba(62,207,142,0.5)' } : {}) }}>
            <div style={{ fontSize: 24, fontWeight: 800, ...(c.destaque ? { color: '#3ecf8e' } : {}) }}>{c.value}</div>
            <small style={{ opacity: 0.65 }}>{c.label}</small>
          </motion.div>
        ))}
      </div>

      {/* ═══ N-m7 — MONITOR AO VIVO (visualizar o que se passa) ═══ */}
      {mon && (
        <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} style={{ marginBottom: 16 }}>
          <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <Activity size={18} /> Ao vivo — {mon.name}
            <span style={{ fontSize: 12, opacity: 0.5, fontWeight: 400 }}>ecrã do jogo + todas as barras · actualiza 10s</span>
            <select value={mon?._id || ''} onChange={(e) => setMonId(e.target.value)}
              style={{ marginLeft: 'auto', background: 'var(--bg-hover)', color: 'inherit', border: '1px solid var(--border-color)', borderRadius: 8, padding: '4px 8px', fontSize: 12.5, cursor: 'pointer' }}>
              {accounts.filter(a => a.state).map(a => (
                <option key={a._id} value={a._id}>{a.name}</option>
              ))}
            </select>
            <span className="status-badge connected">
              {mon.plano?.estado === 'activo' && mon.plano?.fim && new Date(mon.plano.fim) > agora ? '⚙ plano' : '▶ estação'}
            </span>
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
            {/* imagem real do ecrã do jogo */}
            <div style={{ position: 'relative' }}>
              {shot ? (
                <img src={shot} alt="ecrã do jogo ao vivo"
                  style={{ width: '100%', display: 'block', borderRadius: 12, border: '1px solid var(--border-color)', background: '#000' }} />
              ) : (
                <div style={{ minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-hover)', borderRadius: 12, border: '1px dashed var(--border-color)', opacity: 0.7, fontSize: 13, textAlign: 'center', padding: 16 }}>
                  sem imagem ainda — "Correr agora" gera a primeira
                </div>
              )}
              {shot && (
                <span style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,0.65)', color: '#3ecf8e', fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20, display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 7, background: '#3ecf8e' }} /> AO VIVO
                </span>
              )}
            </div>

            {/* TODOS os parâmetros do jogo */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(() => {
                const j = monSlot?.jogo;
                const BARRAS = [
                  ['fome', 'Fome', '🍽', true], ['humor', 'Humor', '😄', true], ['energia', 'Energia', '⚡', true],
                  ['saude', 'Saúde', '❤️', true], ['forma', 'Forma', '🏃', true],
                  ['solidao', 'Solidão', '🧍', false], ['stress', 'Stress', '😰', false], ['sujidade', 'Sujidade', '🧼', false]
                ];
                if (!j) return <small style={{ opacity: 0.6 }}>sem snapshot do jogo — espera do próximo ciclo (ou "Correr agora").</small>;
                return BARRAS.map(([k, label, ic, positiva]) => {
                  const v = typeof j[k] === 'number' ? j[k] : null;
                  if (v == null) return null;
                  const bom = positiva ? v >= 60 : v <= 35;
                  const mau = positiva ? v < 35 : v > 60;
                  const cor = bom ? '#3ecf8e' : mau ? '#e5484d' : '#fbbf24';
                  return (
                    <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                      <span style={{ width: 96, opacity: 0.85, flexShrink: 0 }}>{ic} {label}</span>
                      <div style={{ flex: 1, height: 9, background: 'var(--bg-hover)', borderRadius: 9, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(0, Math.min(100, v))}%`, height: '100%', background: cor, borderRadius: 9, transition: 'width .6s' }} />
                      </div>
                      <span style={{ width: 38, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: cor, fontWeight: 700 }}>{Math.round(v)}</span>
                    </div>
                  );
                });
              })()}

              {(() => {
                const j = monSlot?.jogo; const e = monSlot?.estado;
                if (!j) return null;
                const chips = [];
                if (j.kumbu != null) chips.push(`🪙 ${j.kumbu} Kb`);
                if (j.bairro) chips.push(`🏘 ${j.bairro}`);
                if (j.cena) chips.push(`🎬 ${j.cena}`);
                if (j.emprego) chips.push(`💼 ${typeof j.emprego === 'string' ? j.emprego : (j.emprego.nome || j.emprego.cargo || 'emprego')}`);
                if (e?.turnos) chips.push(`🔁 turnos ${e.turnos}`);
                if (e?.hoje) chips.push(`📋 ${e.hoje}`);
                if (e?.premios) chips.push(`🎁 ${e.premios} prémios`);
                if (e?.desempenho && e.desempenho !== '?') chips.push(`⭐ desempenho ${e.desempenho}`);
                if (e?.promoPronta) chips.push('📈 promoção pronta!');
                return (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    {chips.map((c, i) => (
                      <span key={i} style={{ fontSize: 12, background: 'var(--bg-hover)', border: '1px solid var(--border-color)', padding: '4px 9px', borderRadius: 20 }}>{c}</span>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* cronómetros: turno a decorrer + tempo do plano (o tempo CONTAGEM) */}
          {(() => {
            const j = monSlot?.jogo;
            const pl = mon.plano;
            const plActivo = pl?.estado === 'activo' && pl?.fim && new Date(pl.fim) > agora;
            const turnoFim = j?.turno?.fim ? new Date(j.turno.fim).getTime() : null;
            const turnoMs = turnoFim ? turnoFim - agora : null;
            if (!plActivo && turnoMs == null) return null;
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
                {turnoMs != null && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.35)', padding: '8px 12px', borderRadius: 10, flexWrap: 'wrap' }}>
                    <Clock size={15} color="#fbbf24" />
                    <strong>Turno a decorrer</strong> — termina em{' '}
                    <strong style={{ color: '#fbbf24', fontVariantNumeric: 'tabular-nums' }}>
                      {turnoMs > 0
                        ? `${String(Math.floor(turnoMs / 60000)).padStart(2, '0')}:${String(Math.floor((turnoMs % 60000) / 1000)).padStart(2, '0')}`
                        : 'qualquer momento'}
                    </strong>
                  </div>
                )}
                {plActivo && (() => {
                  const inicio = new Date(pl.inicio).getTime();
                  const fim = new Date(pl.fim).getTime();
                  const total = Math.max(1, fim - inicio);
                  const decorrido = Math.max(0, agora - inicio);
                  const pct = Math.min(100, (decorrido / total) * 100);
                  const falta = Math.max(0, fim - agora);
                  const fmt = (ms) => ms >= 3600000
                    ? `${Math.floor(ms / 3600000)}h${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}`
                    : `${Math.floor(ms / 60000)}min`;
                  const m = MODOS.find(x => x.id === pl.modo);
                  return (
                    <div style={{ fontSize: 13, background: 'rgba(62,207,142,0.07)', border: '1px solid rgba(62,207,142,0.35)', padding: '8px 12px', borderRadius: 10 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                        <Rocket size={15} color="#3ecf8e" />
                        <strong>Plano {m?.icon} {m?.label}</strong>
                        <span style={{ opacity: 0.75 }}>— {fmt(decorrido)} de {fmt(total)} · <strong style={{ color: '#3ecf8e' }}>faltam {fmt(falta)}</strong></span>
                        <span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums', fontWeight: 800 }}>{pct.toFixed(0)}%</span>
                      </div>
                      <div style={{ height: 8, background: 'var(--bg-hover)', borderRadius: 8, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#3ecf8e,#2eb67d)', transition: 'width 1s linear' }} />
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* ═══ N-m9 — OS TEUS NEGÓCIOS: caixa + MEDIDOR tycoon + lucros + tipos ═══ */}
          {(monSlot?.empresas?.negocios || []).length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
              {(() => {
                const negs = monSlot.empresas.negocios || [];
                const total = negs.reduce((s, x) => s + (kbDe(x.caixa) || 0), 0);
                const nJog = negs.filter(x => x.jogavel).length;
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, fontWeight: 700, opacity: 0.85, textTransform: 'uppercase', letterSpacing: 1 }}>
                    <span>🏢 Os teus negócios</span>
                    <span style={{ background: 'var(--bg-hover)', padding: '2px 10px', borderRadius: 12, border: '1px solid var(--border-color)', fontSize: 11.5, textTransform: 'none', letterSpacing: 0 }}>💰 por recolher: <strong>{total.toLocaleString('pt-PT')}</strong> Kb</span>
                    <span style={{ background: 'var(--bg-hover)', padding: '2px 10px', borderRadius: 12, border: '1px solid var(--border-color)', fontSize: 11.5, textTransform: 'none', letterSpacing: 0 }}>🎮 {nJog}/{negs.length} com minijogo</span>
                  </div>
                );
              })()}
              {monSlot.empresas.negocios.map((n, i) => {
                const kb = (s) => { const v = Number(String(s || '').replace(/\./g, '').replace(',', '.')); return isNaN(v) ? null : v; };
                const fmt = (v) => v == null ? '?' : v.toLocaleString('pt-PT');
                const lucroDia = kb(n.gerir?.ultimoFechoValor);
                const maxDia = kb(n.gerir?.maxVendasDia);
                const tyH = Number(n.gerir?.tycoonHoje || 0);
                const tyM = Number(n.gerir?.tycoonMax || 25);
                const tc = monSlot?.tycoon;
                return (
                  <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, background: 'rgba(62,207,142,0.06)', border: '1px solid rgba(62,207,142,0.3)', padding: '10px 12px', borderRadius: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Store size={16} color="#3ecf8e" />
                      {/* tipo REAL (Cantina, Loja de bairro…) — fallback para o tamanho nos dados antigos */}
                      <strong>{n.tipo && TIPO_EMP[n.tipo] ? `${TIPO_EMP[n.tipo].e} ${TIPO_EMP[n.tipo].nome}` : n.titulo}</strong>
                      {n.tamanho && (
                        <span style={{ background: 'var(--bg-hover)', padding: '1px 8px', borderRadius: 12, border: '1px solid var(--border-color)', fontSize: 11.5, opacity: 0.85 }}>
                          {TAM_EMP[n.tamanho] || '📏'} {n.tamanho}
                        </span>
                      )}
                      <span style={{ opacity: 0.75 }}>“{n.nome}”</span>
                      {n.bairro && <span style={{ fontSize: 11.5, opacity: 0.65 }}>📍 {n.bairro}</span>}
                      {n.jogavel === true && (
                        <span style={{ background: 'rgba(62,207,142,0.15)', padding: '1px 8px', borderRadius: 12, border: '1px solid rgba(62,207,142,0.5)', fontSize: 11.5, fontWeight: 700 }}>🎮 Minijogo</span>
                      )}
                      {n.jogavel === false && (
                        <span style={{ background: 'var(--bg-hover)', padding: '1px 8px', borderRadius: 12, border: '1px solid var(--border-color)', fontSize: 11.5, opacity: 0.6 }}>sem minijogo · turnos</span>
                      )}
                      <span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>🏦 <strong>{n.caixa}</strong> no caixa</span>
                      {n.jogavel !== false && (
                        <button className="btn btn-secondary" onClick={() => jogarAgora(n.nome)} disabled={jogando}
                          style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '5px 12px', fontSize: 12.5 }}>
                          {jogando ? <Loader2 size={14} className="spin" /> : <Gamepad2 size={14} />} Jogar10min
                        </button>
                      )}
                    </div>

                    {/* MEDIDOR do minijogo (o "X/Y" que enche ao servir clientes) */}
                    {n.gerir && (
                      <div style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '7px 10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                          <span>🎲 Tycoon hoje <strong style={{ color: '#3ecf8e' }}>+{tyH}%</strong> de {tyM}%</span>
                          <span style={{ opacity: 0.7 }}>{tc ? `Nível ${tc.nivel || '?'} · faltam ${tc.faltam || '?'} clientes` : 'joga para encher'}</span>
                        </div>
                        <div style={{ height: 10, background: 'var(--bg)', borderRadius: 10, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, (tyH / Math.max(1, tyM)) * 100)}%`, height: '100%', background: 'linear-gradient(90deg,#3ecf8e,#2eb67d)', transition: 'width .8s' }} />
                        </div>
                        {tc && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, fontSize: 11.5 }}>
                            <span style={{ background: 'var(--bg)', padding: '2px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>💵 notas p/ recolher: {tc.recolher ??0}</span>
                            {tc.caixaG && <span style={{ background: 'var(--bg)', padding: '2px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>caixa tycoon: {tc.caixaG}</span>}
                          </div>
                        )}
                      </div>
                    )}

                    {/* lucros: dia / semana / mês — normal (último fecho) e máximo (vendas/dia) */}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                      {lucroDia != null && (
                        <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>
                          📗 lucro normal: <strong>{fmt(lucroDia)}</strong>/dia · {fmt(lucroDia * 7)}/sem · {fmt(lucroDia * 30)}/mês Kb
                        </span>
                      )}
                      {maxDia != null && (
                        <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>
                          📕 máximo: <strong>{fmt(maxDia)}</strong>/dia · {fmt(maxDia * 7)}/sem · {fmt(maxDia * 30)}/mês Kb
                        </span>
                      )}
                      {n.gerir?.fama && <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>⭐ fama {n.gerir.fama}/{n.gerir.famaMax}</span>}
                      {n.gerir?.filiais != null && <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>🏪 filiais {n.gerir.filiais}/{n.gerir.filiaisMax}</span>}
                      {n.gerir?.proximoFecho && <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>⏰ {n.gerir.proximoFecho}</span>}
                      {n.gerir?.contasSábado && <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>🧾 contas sáb: {n.gerir.contasSábado} Kb</span>}
                      {n.gerir?.vaga && <span style={{ background: 'var(--bg-hover)', padding: '3px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>👷 vaga {n.gerir.vaga} Kb/turno</span>}
                    </div>
                  </div>
                );
              })}
              {/* tipos de negócio criáveis (10) + preços */}
              {(monSlot?.empresas?.tipos || []).length > 0 && (
                <div style={{ fontSize: 11.5, opacity: 0.75, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700 }}>📈 Criáveis:</span>
                  {monSlot.empresas.tipos.map((t, i) => (
                    <span key={i} style={{ background: 'var(--bg-hover)', padding: '2px 8px', borderRadius: 12, border: '1px solid var(--border-color)' }}>
                      {t.nome} · {t.preco} Kb{t.prereq ? ` ⛓${t.prereq}` : ''}
                    </span>
                  ))}
                </div>
              )}
              <small style={{ opacity: 0.55, fontSize: 11.5 }}>O bot entra no minigame no próximo ciclo · vê o feed em baixo</small>
            </div>
          )}

          {/* feed: o que está a acontecer, minuto a minuto */}
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.7, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>O que está a acontecer</div>
            {(status?.feed || []).length === 0 ? (
              <small style={{ opacity: 0.55 }}>Sem eventos ainda — os próximos ciclos aparecem aqui.</small>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 200, overflowY: 'auto' }}>
                {status.feed.slice(0, 16).map((f, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, fontSize: 12.5, opacity: i === 0 ? 1 : Math.max(0.4, 1 - i * 0.05), padding: '3px 6px', borderRadius: 6, background: i === 0 ? 'rgba(62,207,142,0.08)' : 'transparent' }}>
                    <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.6, flexShrink: 0 }}>{f.t}</span>
                    <span>{f.s}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {showForm && (
        <motion.form className="page-card" onSubmit={otp.step === 1 ? pedirCodigo : confirmarCodigo} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 16 }}>
          <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
            <KeyRound size={18} /> {otp.step === 1 ? 'Nova conta — pedir código' : `Código enviado para ${otp.email}`}
          </h3>
          <p style={{ fontSize: 13, opacity: 0.65, marginBottom: 12 }}>
            {otp.step === 1
              ? 'Escreve o email da conta do jogo — enviamos o código oficial por email e criamos a conta aqui.'
              : 'Vai ao email, copia o código e confirma. A conta fica com login guardado automaticamente.'}
          </p>

          {otp.step === 1 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 12 }}>
              <div className="form-group">
                <label><Mail size={13} style={{ marginRight: 5 }} />Email da conta *</label>
                <input type="email" value={otp.email} onChange={(e) => setOtp({ ...otp, email: e.target.value })}
                  placeholder="exemplo@gmail.com" autoFocus disabled={otp.sending} />
              </div>
              <div className="form-group">
                <label><Globe size={13} style={{ marginRight: 5 }} />IP próprio (opcional)</label>
                <input value={otp.proxy} onChange={(e) => setOtp({ ...otp, proxy: e.target.value })}
                  placeholder="http://user:pass@host:port" disabled={otp.sending} />
              </div>
              <div className="form-group">
                <label>Nome (opcional)</label>
                <input value={otp.name} onChange={(e) => setOtp({ ...otp, name: e.target.value })}
                  placeholder="Conta-02" disabled={otp.sending} />
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 12 }}>
              <div className="form-group">
                <label><KeyRound size={13} style={{ marginRight: 5 }} />Código do email *</label>
                <input value={otp.code} onChange={(e) => setOtp({ ...otp, code: e.target.value })}
                  placeholder="123456" inputMode="numeric" maxLength={8} autoFocus
                  style={{ letterSpacing: 6, fontSize: 20, fontWeight: 700, textAlign: 'center' }} disabled={otp.confirming} />
              </div>
              <div className="form-group">
                <label>Nome</label>
                <input value={otp.name} onChange={(e) => setOtp({ ...otp, name: e.target.value })}
                  placeholder="Conta-02" disabled={otp.confirming} />
              </div>
              <div className="form-group">
                <label>IP próprio (opcional)</label>
                <input value={otp.proxy} onChange={(e) => setOtp({ ...otp, proxy: e.target.value })}
                  placeholder="http://user:pass@host:port" disabled={otp.confirming} />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="submit" className="btn btn-primary" disabled={otp.sending || otp.confirming}>
              {(otp.sending || otp.confirming)
                ? <><Loader2 size={15} className="spin" /> {otp.sending ? 'A enviar pedido…' : 'A confirmar (até 90s)…'}</>
                : <>{otp.step === 1 ? <><Send size={15} /> Pedir código</> : <><CheckCircle2 size={15} /> Confirmar e criar</>}</>}
            </button>
            {otp.step === 2 && (
              <button type="button" className="btn btn-secondary" onClick={() => setOtp({ ...otp, step: 1, code: '' })} disabled={otp.confirming}>
                ← Voltar
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)} disabled={otp.sending || otp.confirming}>
              Cancelar
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setShowManual(!showManual)} style={{ marginLeft: 'auto' }}>
              <ChevronDown size={14} /> Modo avançado (colar state)
            </button>
          </div>

          {showManual && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border-color)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12 }}>
                <div className="form-group">
                  <label>Nome *</label>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Conta-02" />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email da conta" />
                </div>
                <div className="form-group">
                  <label>IP próprio</label>
                  <input value={form.proxy} onChange={(e) => setForm({ ...form, proxy: e.target.value })} placeholder="http://user:pass@host:port" />
                </div>
              </div>
              <div className="form-group">
                <label>State de login (JSON do Playwright)</label>
                <textarea value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder='{"cookies":[...],"origins":[...]}' rows={4}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontFamily: 'monospace', fontSize: 13, resize: 'vertical' }} />
              </div>
              <button type="button" className="btn btn-primary" onClick={addAccount}><Plus size={15} /> Adicionar manualmente</button>
            </div>
          )}
        </motion.form>
      )}

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
          <Users size={18} /> Contas ({contasVisiveis.length}{contasVisiveis.length !== accounts.length ? ` de ${accounts.length}` : ''})
          <span style={{ marginLeft: 'auto', fontSize: 12, opacity: 0.5, fontWeight: 400 }}>actualiza a cada 10s</span>
        </h3>
        {/* ── busca + resumo ── */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="🔍 procurar por nome, email ou jogador…"
            style={{ flex: '1 1 220px', minWidth: 180, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontSize: 13 }} />
          <span style={{ fontSize: 12, padding: '5px 11px', borderRadius: 20, background: 'rgba(62,207,142,0.12)', border: '1px solid rgba(62,207,142,0.4)', color: '#3ecf8e', fontWeight: 700 }}>
            ✓ {accounts.filter((a) => a.enabled).length} activas
          </span>
          <span style={{ fontSize: 12, padding: '5px 11px', borderRadius: 20, background: 'var(--bg-hover)', border: '1px solid var(--border-color)', opacity: 0.75 }}>
            ⏸ {accounts.filter((a) => !a.enabled).length} pausadas
          </span>
          {(() => { const kb = (slots || []).reduce((s, x) => s + (x.estado?.kb ?? x.jogo?.kumbu ?? 0), 0);
            return kb > 0 ? <span style={{ fontSize: 12, padding: '5px 11px', borderRadius: 20, background: 'rgba(251,191,36,0.12)', border: '1px solid rgba(251,191,36,0.4)', color: '#fbbf24', fontWeight: 700 }}>🪙 {kb.toLocaleString('pt-PT')} Kb</span> : null; })()}
        </div>
        {contasVisiveis.length === 0 ? (
          <div className="empty-state">
            <Users size={48} />
            <h3>Sem contas</h3>
            <p>Clica em "Nova conta" e usa o código por email.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {contasVisiveis.map((acc) => {
              const last = slots.find(s => s.slot === acc.name) || acc.lastRun;
              const planoActivo = acc.plano?.estado === 'activo' && acc.plano?.fim && new Date(acc.plano.fim) > new Date();
              const prog = acc.plano?.progresso;
              const sel = planoSel[acc._id] || { modo: 'trabalhar', duracaoMin: 60 };
              const estado = last?.estado;
              return (
                <div key={acc._id}
                  onClick={() => setDetalheId(acc._id)}
                  title="Clica para abrir a ficha completa da conta"
                  style={{
                    padding: '14px 16px', borderRadius: 14,
                    border: `1px solid ${planoActivo ? 'rgba(62,207,142,0.55)' : 'var(--border-color)'}`,
                    background: planoActivo ? 'rgba(62,207,142,0.06)' : (acc.enabled ? 'rgba(255,255,255,0.015)' : 'rgba(255,255,255,0.02)'),
                    opacity: acc.enabled ? 1 : 0.65,
                    display: 'flex', flexDirection: 'column', gap: 10,
                    cursor: 'pointer'
                  }}>
                  {/* linha 1 — identidade + acções */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <Gamepad2 size={18} color={acc.enabled ? '#3ecf8e' : '#71717a'} />
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <strong>{acc.name}</strong>
                      {acc.playerName && (
                        <span style={{ background: 'rgba(62,207,142,0.15)', border: '1px solid rgba(62,207,142,0.4)', padding: '1px 8px', borderRadius: 12, fontSize: 11.5, fontWeight: 700 }}>🎮 {acc.playerName}</span>
                      )}
                      {acc.email && <small style={{ opacity: 0.6, marginLeft: 8 }}>{acc.email}</small>}
                    </div>
                    <span className={`status-badge ${acc.enabled ? 'connected' : 'disconnected'}`}>
                      {acc.enabled ? 'Ativa' : 'Pausa'}
                    </span>
                    <ChevronRight size={17} style={{ opacity: 0.45, flexShrink: 0 }} />
                    <button className="btn btn-secondary" title="ativar/pausar" onClick={(e) => { e.stopPropagation(); toggle(acc); }}><Power size={14} /></button>
                    <button className="btn btn-danger" title="apagar" onClick={(e) => { e.stopPropagation(); remove(acc); }}><Trash2 size={14} /></button>
                  </div>

                  {/* linha 2 — IP próprio */}
                  <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <Globe size={14} style={{ opacity: 0.6, flexShrink: 0 }} />
                    <input
                      defaultValue={acc.proxy || ''}
                      placeholder="IP próprio: http://user:pass@host:port (vazio = IP do servidor)"
                      onBlur={(e) => salvarProxy(acc, e.target.value)}
                      disabled={guardando[acc._id]}
                      style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontSize: 12.5, fontFamily: 'monospace' }}
                    />
                    {guardando[acc._id] && <Loader2 size={14} className="spin" />}
                  </div>

                  {/* linha 3 — plano (actividade automática) */}
                  <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Rocket size={14} style={{ color: planoActivo ? '#3ecf8e' : 'rgba(120,120,130,0.9)', flexShrink: 0 }} />
                    {planoActivo ? (
                      <>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#3ecf8e' }}>
                          {MODOS.find(m => m.id === acc.plano.modo)?.icon} {MODOS.find(m => m.id === acc.plano.modo)?.label || acc.plano.modo}
                        </span>
                        <span style={{ fontSize: 12, opacity: 0.75 }}>· termina em {planoRestante(acc)}</span>
                        <button className="btn btn-danger" style={{ padding: '5px 12px', fontSize: 12 }}
                          onClick={() => pararPlano(acc)} disabled={guardando[acc._id]}>
                          <Square size={12} /> Parar
                        </button>
                      </>
                    ) : (
                      <>
                        <select value={sel.modo} onChange={(e) => setPlanoSel({ ...planoSel, [acc._id]: { ...sel, modo: e.target.value } })}
                          style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontSize: 13 }}>
                          <option value="">— actividade —</option>
                          {MODOS.map(m => <option key={m.id} value={m.id}>{m.icon} {m.label}</option>)}
                        </select>
                        <select value={sel.duracaoMin} onChange={(e) => setPlanoSel({ ...planoSel, [acc._id]: { ...sel, duracaoMin: +e.target.value } })}
                          style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontSize: 13 }}>
                          {DURACOES.map(d => <option key={d.min} value={d.min}>{d.label}</option>)}
                        </select>
                        <button className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 13 }}
                          onClick={() => iniciarPlano(acc)} disabled={guardando[acc._id] || !sel.modo}>
                          {guardando[acc._id] ? <Loader2 size={13} className="spin" /> : <Rocket size={13} />} Iniciar
                        </button>
                        {sel.modo && <small style={{ opacity: 0.6, fontSize: 12 }}>{MODOS.find(m => m.id === sel.modo)?.desc}</small>}
                      </>
                    )}
                  </div>

                  {/* linha 4 — progresso vivo do plano + último resultado */}
                  {(planoActivo || prog) && (
                    <div style={{ fontSize: 12.5, opacity: 0.8, background: 'var(--bg-hover)', borderRadius: 8, padding: '7px 10px', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                      <span><Activity size={12} style={{ verticalAlign: -2, marginRight: 4 }} />{prog?.ultimo || 'à espera do primeiro ciclo…'}</span>
                      {prog?.turnos > 0 && <span>💼 {prog.turnos} turnos</span>}
                      {prog?.passos > 0 && <span>🎯 {prog.passos} passos</span>}
                    </div>
                  )}
                  {!planoActivo && !prog && last?.recomendacao && (
                    <div style={{ fontSize: 12, opacity: 0.6 }}>
                      último ciclo: {last.recomendacao}{last?.execucao?.motivo ? ` → ${last.execucao.motivo}` : ''}
                    </div>
                  )}

                  {/* linha 5 — estado live (barras do jogo) */}
                  {estado && (estado.kb || estado.energia != null) && (
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, flexWrap: 'wrap', opacity: 0.85 }}>
                      <span>🪙 {estado.kb || '?'}</span>
                      {estado.energia != null && <span>⚡ {estado.energia}/100</span>}
                      {estado.turnos && <span>🔁 {estado.turnos}</span>}
                      {estado.hoje && <span>📋 {estado.hoje}</span>}
                      {estado.fome && <span style={{ color: '#fbbf24' }}>🍽 com fome</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
        <h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
          <RefreshCw size={18} /> Status ao vivo da estação
          {status?.dry && <span style={{ fontSize: 12, background: 'rgba(229,72,77,0.15)', color: '#e5484d', padding: '3px 10px', borderRadius: 20 }}>DRY-RUN</span>}
          <span style={{ marginLeft: 'auto', fontSize: 12, opacity: 0.5, fontWeight: 400, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: 8, background: '#3ecf8e', display: 'inline-block' }} /> auto 10s
          </span>
        </h3>
        {!status ? (
          <p style={{ opacity: 0.6 }}>Ainda sem ciclos. Usa "Correr agora" ou espera do loop (1/h).</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
            <small style={{ opacity: 0.6 }}>{new Date(status.quando).toLocaleString('pt-PT')}</small>
            {(status.slots || []).map((s, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', background: 'var(--bg-hover)', borderRadius: 8, flexWrap: 'wrap' }}>
                {s.execucao?.ok === true ? <CheckCircle2 size={15} color="#3ecf8e" /> : s.erro ? <XCircle size={15} color="#e5484d" /> : <AlertTriangle size={15} color="#fbbf24" />}
                <strong>{s.slot}</strong>
                <span style={{ opacity: 0.8 }}>{s.recomendacao || '—'}</span>
                {s.plano && (
                  <span style={{ fontSize: 12, color: '#3ecf8e' }}>
                    {s.plano.turnos > 0 ? `💼${s.plano.turnos}` : ''}{s.plano.passos > 0 ? ` 🎯${s.plano.passos}` : ''} {s.plano.ultimo}
                  </span>
                )}
                <span style={{ marginLeft: 'auto', opacity: 0.6, fontSize: 12 }}>{s.erro || s.execucao?.motivo || ''}</span>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* ═══════════ FICHA COMPLETA DA CONTA — clica no quadrado ═══════════ */}
      {detalhe && (() => {
        const j = detSlot?.jogo || null;
        const e = detSlot?.estado || null;
        const negs = detSlot?.empresas?.negocios || [];
        const tipos = detSlot?.empresas?.tipos || [];
        const tc = detSlot?.tycoon || null;
        const planoActivo = detalhe.plano?.estado === 'activo' && detalhe.plano?.fim && new Date(detalhe.plano.fim) > agora;
        const prog = detalhe.plano?.progresso;

        // ── carrossel de métricas ──
        const metricas = [];
        const push = (ic, l, v) => {
          if (v === undefined || v === null || v === '' || v === '?') return;
          metricas.push({ e: ic, l, v: typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : String(v) });
        };
        push('🪙', 'Kumbu', e?.kb ?? j?.kumbu);
        push('📋', 'Hoje', e?.hoje);
        push('🔁', 'Turnos', e?.turnos);
        push('⚡', 'Energia', j?.energia != null ? `${j.energia}/100` : null);
        push('🍽', 'Fome', j?.fome);
        push('😄', 'Humor', j?.humor);
        push('❤️', 'Saúde', j?.saude);
        push('😰', 'Stress', j?.stress);
        push('🧼', 'Sujidade', j?.sujidade);
        push('🧍', 'Solidão', j?.solidao);
        push('🏃', 'Forma', j?.forma);
        push('⭐', 'Desempenho', e?.desempenho && e.desempenho !== '?' ? e.desempenho : null);
        push('🎁', 'Prémios', e?.premios);
        push('💼', 'Emprego', typeof j?.emprego === 'string' ? j.emprego : (j?.emprego?.nome || j?.emprego?.cargo));
        push('🏘', 'Bairro', j?.bairro);
        push('🎬', 'Cena', j?.cena);
        push('📈', 'Promoção', e?.promoPronta ? 'pronta!' : (e?.faltam != null ? `faltam ${e.faltam}` : null));

        // ── feed SÓ desta conta ──
        const feedDet = (status?.feed || []).filter(f =>
          (f.s || '').includes(detalhe.name) || (detalhe.playerName && (f.s || '').includes(detalhe.playerName)));
        const feedMostrar = detFeedTudo ? feedDet : feedDet.slice(0, 12);

        const sec = { fontSize: 12, fontWeight: 700, opacity: 0.7, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 };
        const chip = { background: 'var(--bg-hover)', border: '1px solid var(--border-color)', padding: '3px 9px', borderRadius: 20, fontSize: 12 };
        const selSt = { padding: '7px 9px', borderRadius: 9, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontSize: 13 };

        return (
          <div onClick={() => setDetalheId('')}
            style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.74)', backdropFilter: 'blur(4px)', overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: 'max(10px, env(safe-area-inset-top)) 10px 48px' }}>
            <motion.div onClick={(ev) => ev.stopPropagation()}
              initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}
              style={{ maxWidth: 1020, margin: '0 auto', background: 'var(--bg)', border: '1px solid var(--border-color)', borderRadius: 18, overflow: 'hidden', boxShadow: '0 30px 90px rgba(0,0,0,0.65)' }}>

              {/* ── cabeçalho fixo ── */}
              <div style={{ position: 'sticky', top: 0, zIndex: 6, display: 'flex', alignItems: 'center', gap: 9, padding: '13px 15px', background: 'var(--bg)', borderBottom: '1px solid var(--border-color)', flexWrap: 'wrap' }}>
                <button className="btn btn-secondary" onClick={() => setDetalheId('')} style={{ padding: '6px 12px' }}>← Voltar</button>
                <Gamepad2 size={19} color={detalhe.enabled ? '#3ecf8e' : '#71717a'} />
                <strong style={{ fontSize: 16.5 }}>{detalhe.name}</strong>
                {detalhe.playerName && <span style={{ ...chip, color: '#3ecf8e', fontWeight: 700 }}>🎮 {detalhe.playerName}</span>}
                <span className={`status-badge ${detalhe.enabled ? 'connected' : 'disconnected'}`}>{detalhe.enabled ? 'Ativa' : 'Pausa'}</span>
                {detSlot?.quando && <small style={{ opacity: 0.5, fontSize: 11.5 }}>ciclo {new Date(detSlot.quando).toLocaleString('pt-PT')}</small>}
                <button className="btn btn-secondary" onClick={() => setDetalheId('')} title="fechar (Esc)" style={{ marginLeft: 'auto', padding: '6px 10px' }}><X size={15} /></button>
              </div>

              {/* ── ABAS da ficha ── */}
              <div style={{ position: 'sticky', top: 47, zIndex: 5, display: 'flex', gap: 4, padding: '7px 12px', background: 'var(--bg)', borderBottom: '1px solid var(--border-color)', overflowX: 'auto' }}>
                {[['geral', '🎮 Geral'], ['acoes', '⚡ Acções'], ['defs', '⚙️ Definições'], ['ecra', '📷 Ecrã'], ['feed', '📜 Feed']].map(([id, rot]) => (
                  <button key={id} onClick={() => setDetTab(id)}
                    style={{ padding: '6px 13px', borderRadius: 9, fontSize: 13, fontWeight: detTab === id ? 800 : 600, whiteSpace: 'nowrap',
                      border: `1px solid ${detTab === id ? 'rgba(62,207,142,0.55)' : 'var(--border-color)'}`,
                      background: detTab === id ? 'rgba(62,207,142,0.14)' : 'transparent', color: detTab === id ? '#3ecf8e' : 'inherit', cursor: 'pointer' }}>
                    {rot}
                  </button>
                ))}
              </div>

              <div style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 18 }}>

                {detTab === 'geral' && (<>{/* ── VISÃO GERAL DO JOGO — ver TUDO ── */}
                <div>
                  <div style={sec}>🎮 Visão geral</div>
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 7 }}>
                    <span style={{ ...chip, fontWeight: 800, color: '#3ecf8e', borderColor: 'rgba(62,207,142,0.45)' }}>🪙 {(detSlot?.estado?.kb) || (j?.kumbu != null ? j.kumbu.toLocaleString('pt-PT') : '?')} Kb</span>
                    <span style={{ ...chip, fontWeight: 700, color: '#fbbf24' }}>🟡 {j?.ouro ?? 0} Ouro</span>
                    {j?.turnosTotal != null && <span style={chip}>🔁 {j.turnosTotal} turnos</span>}
                    {detSlot?.estado?.hoje && <span style={chip}>📋 hoje {detSlot.estado.hoje}</span>}
                    {detSlot?.estado?.desempenho && detSlot.estado.desempenho !== '?' && <span style={chip}>⭐ desempenho {detSlot.estado.desempenho}</span>}
                    {detSlot?.estado?.premios > 0 && <span style={{ ...chip, color: '#fbbf24' }}>🎁 {detSlot.estado.premios} prémios</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                    {j?.emprego && <span style={chip}>💼 {typeof j.emprego === 'string' ? j.emprego : (j.emprego.nome || j.emprego.cargo || '?')}</span>}
                    {j?.reputacao != null && <span style={chip}>🛡 reputação {j.reputacao}</span>}
                    {j?.estudo != null && <span style={chip}>🎓 estudo {j.estudo}</span>}
                    {j?.salario != null && <span style={chip}>💰 salário {Number(j.salario).toLocaleString('pt-PT')} Kb</span>}
                    {j?.bairro && <span style={chip}>🏘 {j.bairro}</span>}
                    {j?.cena && <span style={chip}>🎬 {j.cena}</span>}
                    {j?.turno && <span style={{ ...chip, color: '#fbbf24' }}>⏳ turno a decorrer</span>}
                  </div>
                </div>

                
</>)}

{detTab === 'geral' && (<>{/* ── TAREFAS DO DIA (Objetivos) ── */}
                {detSlot?.tarefasHoje && (
                  <div>
                    <div style={{ ...sec, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>📋 Tarefas do dia · {detSlot.tarefasHoje.feitas}/{detSlot.tarefasHoje.total}</span>
                      {detSlot.tarefasHoje.bonus && <span style={{ ...chip, color: '#3ecf8e', fontWeight: 700 }}>🌟 bónus feito!</span>}
                      {!detSlot.tarefasHoje.bonus && (
                        <button className="btn btn-primary" style={{ padding: '4px 12px', fontSize: 12.5, marginLeft: 'auto' }}
                          disabled={tarefaA} onClick={() => mandarTarefa('tarefas-dia')}>
                          ▶ Fazer pendentes (ligar + turno)
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {detSlot.tarefasHoje.lista.map((t, i) => (
                        <div key={i} style={{ display: 'flex', gap: 9, alignItems: 'center', fontSize: 13, background: t.ok ? 'rgba(62,207,142,0.07)' : 'var(--bg-hover)', border: `1px solid ${t.ok ? 'rgba(62,207,142,0.35)' : 'var(--border-color)'}`, borderRadius: 9, padding: '6px 10px' }}>
                          <span>{t.ok ? '✅' : (t.e || '•')}</span>
                          <span style={{ flex: 1 }}>{t.t}</span>
                          {t.n > 1 && <span style={{ opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>{Math.min(t.feito, t.n)}/{t.n}</span>}
                          <span style={{ fontSize: 11.5, opacity: 0.65 }}>{t.rec ? 'prémio recolhido' : t.ok ? 'prémio por recolher' : 'por fazer'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                
</>)}

{detTab === 'acoes' && (<>{/* ── ACÇÕES TODAS ── */}
                <div>
                  <div style={sec}>⚡ Acções — fazer tudo</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" onClick={runNow} disabled={running}>
                      {running ? <Loader2 size={15} className="spin" /> : <Play size={15} />} {running ? 'A correr…' : 'Correr agora'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('turno')} disabled={tarefaA} title="Trabalhar um turno agora">
                      💼 {tarefaA ? '…' : 'Trabalhar'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('promocao')} disabled={tarefaA} title="Pedir promoção ao chefe (quando pronta)">
                      📈 {tarefaA ? '…' : 'Promoção'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('ligar')} disabled={tarefaA} title="Ligar à família (1x/dia — menos solidão, mais humor)">
                      📞 {tarefaA ? '…' : 'Ligar'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => fetchAll(true)}><RefreshCw size={15} /> Actualizar</button>
                    <button className="btn btn-secondary" onClick={() => { toggle(detalhe); }}><Power size={15} /> {detalhe.enabled ? 'Pausar' : 'Activar'}</button>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('banho')} disabled={tarefaA} title="Tomar banho (sujidade → 0)">🚿 {tarefaA ? '…' : 'Banho'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('dormir')} disabled={tarefaA} title="Dormir — recupera energia">🛏 {tarefaA ? '…' : 'Dormir'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('rezar')} disabled={tarefaA} title="Rezar na igreja — menos stress e solidão (1x/6h)">🙏 {tarefaA ? '…' : 'Rezar'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('lazer', 'praia')} disabled={tarefaA} title="Lazer na praia — menos stress, mais humor">🏖 {tarefaA ? '…' : 'Praia'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('lazer', 'kizomba')} disabled={tarefaA} title="Discoteca Kizomba — lazer, menos stress">💃 {tarefaA ? '…' : 'Kizomba'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('mimos')} disabled={tarefaA} title="Dar mimos ao pet — humor +8, menos solidão (3 em 3 horas)">🐾 {tarefaA ? '…' : 'Mimos'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('pedir-dinheiro')} disabled={tarefaA} title="Pedir dinheiro aos pais (1x/dia)">💸 {tarefaA ? '…' : 'Pedir'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('recuperar')} disabled={tarefaA} title="Sequência: banho → rezar → lazer → mimos">🧘 {tarefaA ? '…' : 'Recuperar'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('empresa-jogar')} disabled={tarefaA} title="Jogar o negócio (minigame tycoon ~6 min, recolhe e conta para a meta diária)">🎮 {tarefaA ? '…' : 'Jogar negócio'}</button>
                    <button className="btn btn-secondary" onClick={() => mandarTarefa('comer')} disabled={tarefaA} title="Comer automático — a comida mais barata até a barriga encher">
                      🍽 {tarefaA ? '…' : 'Comer'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => { setOtp(o => ({ ...o, email: detalhe.email || '', step: 1 })); setShowForm(true); setDetalheId(''); }}>
                      <KeyRound size={15} /> Pedir código
                    </button>
                    <button className="btn btn-danger" onClick={() => remove(detalhe)}><Trash2 size={15} /> Apagar</button>
                  </div>

                  {/* jogar no negócio + plano */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
                    {negs.filter(n => n.jogavel !== false).length > 0 && (
                      <>
                        <select value={detJogar} onChange={(ev) => setDetJogar(ev.target.value)} style={selSt}>
                          <option value="">🎲 escolher negócio…</option>
                          {negs.filter(n => n.jogavel !== false).map((n, i) => <option key={i} value={n.nome}>{n.nome}{n.tipo && TIPO_EMP[n.tipo] ? ` · ${TIPO_EMP[n.tipo].nome}` : ''}</option>)}
                        </select>
                        <button className="btn btn-secondary" onClick={() => jogarAgora(detJogar, detalhe)} disabled={jogando || !detJogar}>
                          {jogando ? <Loader2 size={15} className="spin" /> : <Gamepad2 size={15} />} Jogar10min
                        </button>
                      </>
                    )}
                    {planoActivo ? (
                      <>
                        <span style={{ ...chip, color: '#3ecf8e', fontWeight: 700 }}>
                          ⚙ {MODOS.find(m => m.id === detalhe.plano.modo)?.icon} {MODOS.find(m => m.id === detalhe.plano.modo)?.label || detalhe.plano.modo} · termina em {planoRestante(detalhe)}
                        </span>
                        <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => pararPlano(detalhe)} disabled={guardando[detalhe._id]}>
                          <Square size={12} /> Parar plano
                        </button>
                      </>
                    ) : (
                      <>
                        <select value={(planoSel[detalhe._id] || {}).modo || ''} onChange={(ev) => setPlanoSel({ ...planoSel, [detalhe._id]: { modo: ev.target.value, duracaoMin: (planoSel[detalhe._id] || {}).duracaoMin || 60 } })} style={selSt}>
                          <option value="">— actividade —</option>
                          {MODOS.map(m => <option key={m.id} value={m.id}>{m.icon} {m.label}</option>)}
                        </select>
                        <select value={(planoSel[detalhe._id] || {}).duracaoMin || 60} onChange={(ev) => setPlanoSel({ ...planoSel, [detalhe._id]: { ...(planoSel[detalhe._id] || { modo: '' }), duracaoMin: +ev.target.value } })} style={selSt}>
                          {DURACOES.map(d => <option key={d.min} value={d.min}>{d.label}</option>)}
                        </select>
                        <button className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={() => iniciarPlano(detalhe)} disabled={guardando[detalhe._id] || !(planoSel[detalhe._id]?.modo)}>
                          {guardando[detalhe._id] ? <Loader2 size={13} className="spin" /> : <Rocket size={13} />} Iniciar plano
                        </button>
                      </>
                    )}
                    {prog && <small style={{ opacity: 0.65, fontSize: 12 }}>{prog.ultimo}{prog.turnos ? ` · 💼${prog.turnos}` : ''}{prog.passos ? ` · 🎯${prog.passos}` : ''}</small>}
                  </div>
                </div>

                
</>)}

{detTab === 'defs' && (<>{/* ── ⚙️ CENTRO DE DEFINIÇÕES — ORDEM, TEMPO E LIMITES DAS ACÇÕES ── */}
                <div>
                  <div style={{ ...sec, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span>⚙️ Centro de definições — acções automatizadas</span>
                    <button className="btn btn-secondary" style={{ padding: '4px 11px', fontSize: 12.5, marginLeft: 'auto' }}
                      onClick={pedirScreen} disabled={screenA || !detalhe?.state}
                      title="capturar o ecrã do jogo agora (30-50s)">
                      {screenA ? <Loader2 size={13} className="spin" /> : '📷'} {screenA ? 'A capturar…' : 'Screen'}
                    </button>
                    <button className="btn btn-primary" style={{ padding: '4px 13px', fontSize: 12.5 }}
                      onClick={guardarCfg} disabled={guardandoCfg || !cfgLocal}>
                      {guardandoCfg ? <Loader2 size={13} className="spin" /> : '💾'} Guardar
                    </button>
                    <button className="btn btn-secondary" style={{ padding: '4px 11px', fontSize: 12.5 }}
                      onClick={() => { setCfgLocal({ acoes: ACOES_UI.map((a) => ({ ...a, on: true, intervaloMin: a.id === 'mimos' ? 120 : a.id === 'pedir' || a.id === 'ligar' ? 1440 : 0 })), limites: { stressRecuperar: 80, stressMax: 95, sujidade: 70, fome: 25, energia: 25 } }); toast('Definições restauradas — guarda para aplicar'); }}
                      title="volta à configuração padrão">↺ Padrão</button>
                    <button className="btn btn-secondary" style={{ padding: '4px 11px', fontSize: 12.5 }}
                      onClick={() => { try { navigator.clipboard.writeText(JSON.stringify(cfgLocal || {}, null, 2)); toast.success('Config copiada ✓'); } catch { toast.error('não deu para copiar'); } }}
                      title="exportar configuração (JSON)">📋 Copiar</button>
                    <button className="btn btn-secondary" style={{ padding: '4px 11px', fontSize: 12.5 }}
                      onClick={() => { const t = window.prompt('Cola a configuração (JSON):'); if (!t) return; try { const c = JSON.parse(t); if (!Array.isArray(c.acoes)) throw new Error('sem acoes'); setCfgLocal({ acoes: c.acoes.map((a) => { const base = ACOES_UI.find((x) => x.id === a.id) || a; return { ...base, ...a, on: a.on !== false, intervaloMin: Number(a.intervaloMin) || 0 }; }), limites: { stressRecuperar: 80, stressMax: 95, sujidade: 70, fome: 25, energia: 25, ...(c.limites || {}) } }); toast.success('Config importada — guarda para aplicar'); } catch (e) { toast.error('JSON inválido: ' + e.message); } }}
                      title="importar configuração (JSON)">📥 Colar</button>
                  </div>

                  {/* imagem do jogo (ecrã) */}
                  {detShot && (
                    <div style={{ marginBottom: 10 }}>
                      <img src={detShot} alt="ecrã do jogo"
                        style={{ width: '100%', maxWidth: 440, display: 'block', borderRadius: 12, border: '1px solid var(--border-color)', background: '#000' }} />
                      <small style={{ opacity: 0.55, fontSize: 11.5 }}>🖼 ecrã do jogo · actualiza a cada 10s · 📷 Screen força uma captura nova</small>
                    </div>
                  )}

                  {/* fotos dos passos do banho (entrada na casa + piso) */}
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                    {[['casa', '🏠 passo1: casa'], ['piso', '🚿 passo2: piso/banho']].map(([sp, rot]) => (
                      <StepShot key={sp} slot={detalhe?.name} p={sp} rotulo={rot} />
                    ))}
                  </div>

                  {/* ORDEM + LIGAR/DESLIGAR + INTERVALO */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(cfgLocal?.acoes || []).map((a, i, arr) => (
                      <div key={a.id} style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 10, padding: '7px 10px', opacity: a.on ? 1 : 0.5 }}>
                        <span style={{ width: 18, fontSize: 12, opacity: 0.6, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <button className="btn btn-secondary" style={{ padding: '0 6px', fontSize: 10.5, lineHeight: '14px' }} disabled={i === 0} onClick={() => moverCfg(i, -1)} title="subir">▲</button>
                          <button className="btn btn-secondary" style={{ padding: '0 6px', fontSize: 10.5, lineHeight: '14px' }} disabled={i === arr.length - 1} onClick={() => moverCfg(i, 1)} title="descer">▼</button>
                        </div>
                        <button className="btn btn-secondary" style={{ padding: '3px 9px', fontSize: 12, borderColor: a.on ? 'rgba(62,207,142,0.5)' : undefined, color: a.on ? '#3ecf8e' : undefined }}
                          onClick={() => editarCfg({ ...a, on: !a.on })} title="ligar/desligar">{a.on ? '✓' : '✗'}</button>
                        <span style={{ fontSize: 15 }}>{a.e}</span>
                        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, minWidth: 90 }}>{a.nome}</span>
                        <span style={{ fontSize: 11.5, opacity: 0.6 }}>a cada</span>
                        <input type="number" min={0} max={10080} value={a.intervaloMin}
                          onChange={(e) => editarCfg({ ...a, intervaloMin: Math.max(0, Math.min(10080, +e.target.value || 0)) })}
                          style={{ width: 66, padding: '5px 7px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg)', color: 'inherit', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} />
                        <span style={{ fontSize: 11.5, opacity: 0.6 }}>min</span>
                      </div>
                    ))}
                    <small style={{ opacity: 0.55, fontSize: 11.5 }}>↑↓ = ordem de execução · ✓/✗ = ligada/desligada · intervalo mínimo entre execuções (0 = sempre que precisar)</small>
                  </div>

                  {/* LIMITES DO DECIDE */}
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.7, marginBottom: 6 }}>🎯 Limites do decide</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {LIMITES_UI.map(([k, l]) => (
                        <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, opacity: 0.85 }}>
                          {l}
                          <input type="number" min={0} max={100} value={cfgLocal?.limites?.[k] ?? ''}
                            onChange={(e) => setCfgLocal((c) => (c ? { ...c, limites: { ...(c.limites || {}), [k]: Math.max(0, Math.min(100, +e.target.value || 0)) } } : c))}
                            style={{ width: 78, padding: '5px 7px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg)', color: 'inherit', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                
</>)}

{detTab === 'geral' && (<>{/* ── CARROSSEL DE MÉTRICAS ── */}
                {metricas.length > 0 && (
                  <div>
                    <div style={sec}>📊 Dados do jogo · desliza →</div>
                    <div style={{ display: 'flex', gap: 9, overflowX: 'auto', paddingBottom: 7, scrollSnapType: 'x mandatory' }}>
                      {metricas.map((m, i) => (
                        <div key={i} style={{ minWidth: 124, flexShrink: 0, scrollSnapAlign: 'start', background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 12, padding: '10px 12px' }}>
                          <div style={{ fontSize: 19 }}>{m.e}</div>
                          <div style={{ fontSize: 16, fontWeight: 800, fontVariantNumeric: 'tabular-nums', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.v}</div>
                          <div style={{ fontSize: 11.5, opacity: 0.65 }}>{m.l}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                
</>)}

{detTab === 'acoes' && (<>{/* ── PRÉMIOS — UM BOTÃO POR CADA (recolhe um por um) ── */}
                <div>
                  <div style={{ ...sec, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span>🎁 Prémios por recolher ({(detSlot?.premios || []).length})</span>
                    {(detSlot?.premios || []).length > 1 && (
                      <button className="btn btn-primary" style={{ padding: '4px 12px', fontSize: 12.5, marginLeft: 'auto' }}
                        disabled={tarefaA} onClick={() => mandarTarefa('recolher-premios')}>
                        {tarefaA ? <Loader2 size={13} className="spin" /> : null} Recolher todos (um por um)
                      </button>
                    )}
                  </div>
                  {(detSlot?.premios || []).length === 0 ? (
                    <small style={{ opacity: 0.55 }}>Nada por recolher — tudo recolhido ✓</small>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 225px), 1fr))', gap: 9 }}>
                      {detSlot.premios.map((p, i) => (
                        <div key={i} style={{ background: 'rgba(251,191,36,0.07)', border: '1px solid rgba(251,191,36,0.32)', borderRadius: 11, padding: '9px 11px', display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <strong style={{ fontSize: 13.5 }}>{p.nome}</strong>
                          <small style={{ opacity: 0.7, fontSize: 11.5 }}>{p.desc}</small>
                          <button className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12.5, marginTop: 3 }}
                            disabled={tarefaA} onClick={() => mandarTarefa('recolher-premio', p.id)}>
                            {tarefaA ? <Loader2 size={13} className="spin" /> : '🎁'} Recolher
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                
</>)}

{detTab === 'ecra' && (<>{/* ── ECRÃ AO VIVO + BARRAS ── */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 15 }}>
                  <div style={{ position: 'relative' }}>
                    {detShot ? (
                      <img src={detShot} alt="ecrã do jogo ao vivo" style={{ width: '100%', display: 'block', borderRadius: 12, border: '1px solid var(--border-color)', background: '#000' }} />
                    ) : (
                      <div style={{ minHeight: 210, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-hover)', borderRadius: 12, border: '1px dashed var(--border-color)', opacity: 0.7, fontSize: 13, textAlign: 'center', padding: 16 }}>
                        sem imagem ainda — “Correr agora” gera a primeira
                      </div>
                    )}
                    {detShot && (
                      <span style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,0.65)', color: '#3ecf8e', fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20, display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 7, background: '#3ecf8e' }} /> AO VIVO
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {!j ? (
                      <small style={{ opacity: 0.6 }}>sem snapshot do jogo — espera do próximo ciclo (ou “Correr agora”).</small>
                    ) : [
                      ['fome', 'Fome', '🍽', true], ['humor', 'Humor', '😄', true], ['energia', 'Energia', '⚡', true],
                      ['saude', 'Saúde', '❤️', true], ['forma', 'Forma', '🏃', true],
                      ['solidao', 'Solidão', '🧍', false], ['stress', 'Stress', '😰', false], ['sujidade', 'Sujidade', '🧼', false]
                    ].map(([k, label, ic, positiva]) => {
                      const v = typeof j[k] === 'number' ? j[k] : null;
                      if (v == null) return null;
                      const bom = positiva ? v >= 60 : v <= 35;
                      const mau = positiva ? v < 35 : v > 60;
                      const cor = bom ? '#3ecf8e' : mau ? '#e5484d' : '#fbbf24';
                      return (
                        <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                          <span style={{ width: 96, opacity: 0.85, flexShrink: 0 }}>{ic} {label}</span>
                          <div style={{ flex: 1, height: 9, background: 'var(--bg-hover)', borderRadius: 9, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.max(0, Math.min(100, v))}%`, height: '100%', background: cor, borderRadius: 9, transition: 'width .6s' }} />
                          </div>
                          <span style={{ width: 38, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: cor, fontWeight: 700 }}>{Math.round(v)}</span>
                        </div>
                      );
                    })}
                    {/* cronómetros */}
                    {(() => {
                      const turnoFim = j?.turno?.fim ? new Date(j.turno.fim).getTime() : null;
                      const turnoMs = turnoFim ? turnoFim - agora : null;
                      if (turnoMs == null && !planoActivo) return null;
                      const fmt = (ms) => ms >= 3600000
                        ? `${Math.floor(ms / 3600000)}h${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}`
                        : `${Math.floor(ms / 60000)}min`;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4 }}>
                          {turnoMs != null && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.35)', padding: '7px 11px', borderRadius: 10, flexWrap: 'wrap' }}>
                              <Clock size={14} color="#fbbf24" /><strong>Turno a decorrer</strong> — termina em{' '}
                              <strong style={{ color: '#fbbf24', fontVariantNumeric: 'tabular-nums' }}>
                                {turnoMs > 0 ? `${String(Math.floor(turnoMs / 60000)).padStart(2, '0')}:${String(Math.floor((turnoMs % 60000) / 1000)).padStart(2, '0')}` : 'qualquer momento'}
                              </strong>
                            </div>
                          )}
                          {planoActivo && (() => {
                            const inicio = new Date(detalhe.plano.inicio).getTime();
                            const fim = new Date(detalhe.plano.fim).getTime();
                            const total = Math.max(1, fim - inicio);
                            const pct = Math.min(100, ((agora - inicio) / total) * 100);
                            return (
                              <div style={{ fontSize: 13, background: 'rgba(62,207,142,0.07)', border: '1px solid rgba(62,207,142,0.35)', padding: '7px 11px', borderRadius: 10 }}>
                                <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
                                  <Rocket size={14} color="#3ecf8e" /><strong>Plano activo</strong>
                                  <span style={{ opacity: 0.75 }}>faltam {fmt(Math.max(0, fim - agora))}</span>
                                  <span style={{ marginLeft: 'auto', fontWeight: 800 }}>{pct.toFixed(0)}%</span>
                                </div>
                                <div style={{ height: 7, background: 'var(--bg-hover)', borderRadius: 7, overflow: 'hidden', marginTop: 5 }}>
                                  <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#3ecf8e,#2eb67d)' }} />
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                
</>)}

{detTab === 'acoes' && (<>{/* ── CARROSSEL DE NEGÓCIOS ── */}
                {negs.length > 0 && (
                  <div>
                    <div style={{ ...sec, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span>🏢 Negócios ({negs.length})</span>
                      <span style={{ ...chip, textTransform: 'none', letterSpacing: 0 }}>💰 por recolher: <strong>{negs.reduce((s, x) => s + (kbDe(x.caixa) || 0), 0).toLocaleString('pt-PT')}</strong> Kb</span>
                      <span style={{ ...chip, textTransform: 'none', letterSpacing: 0 }}>🎮 {negs.filter(n => n.jogavel).length}/{negs.length} com minijogo</span>
                    </div>
                    <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 7, scrollSnapType: 'x mandatory' }}>
                      {negs.map((n, i) => {
                        const fmt = (v) => v == null ? '?' : Number(v).toLocaleString('pt-PT');
                        const kbNum = (s) => { const v = Number(String(s || '').replace(/\./g, '').replace(',', '.')); return isNaN(v) ? null : v; };
                        const lucroDia = kbNum(n.gerir?.ultimoFechoValor);
                        const maxDia = kbNum(n.gerir?.maxVendasDia);
                        const tyH = Number(n.gerir?.tycoonHoje || 0);
                        const tyM = Number(n.gerir?.tycoonMax || 25);
                        return (
                          <div key={i} style={{ minWidth: 280, maxWidth: 320, flexShrink: 0, scrollSnapAlign: 'start', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, background: 'rgba(62,207,142,0.06)', border: '1px solid rgba(62,207,142,0.3)', borderRadius: 12, padding: '11px 12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                              <Store size={15} color="#3ecf8e" />
                              <strong>{n.tipo && TIPO_EMP[n.tipo] ? `${TIPO_EMP[n.tipo].e} ${TIPO_EMP[n.tipo].nome}` : n.titulo}</strong>
                              {n.tamanho && <span style={{ ...chip, fontSize: 11 }}>{TAM_EMP[n.tamanho] || '📏'} {n.tamanho}</span>}
                              <span style={{ opacity: 0.75 }}>“{n.nome}”</span>
                              {n.bairro && <span style={{ fontSize: 11.5, opacity: 0.65 }}>📍 {n.bairro}</span>}
                              {n.jogavel === true && <span style={{ ...chip, color: '#3ecf8e', fontWeight: 700, fontSize: 11 }}>🎮 Minijogo</span>}
                              {n.jogavel === false && <span style={{ ...chip, fontSize: 11, opacity: 0.6 }}>sem minijogo</span>}
                              <span style={{ marginLeft: 'auto', fontWeight: 700 }}>🏦 {n.caixa}</span>
                            </div>
                            {n.gerir && (
                              <div style={{ background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '6px 9px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                                  <span>🎲 tycoon <strong style={{ color: '#3ecf8e' }}>+{tyH}%</strong>/{tyM}%</span>
                                  <span style={{ opacity: 0.7 }}>{tc ? `Nv ${tc.nivel || '?'}` : '—'}</span>
                                </div>
                                <div style={{ height: 8, background: 'var(--bg)', borderRadius: 8, overflow: 'hidden' }}>
                                  <div style={{ width: `${Math.min(100, (tyH / Math.max(1, tyM)) * 100)}%`, height: '100%', background: 'linear-gradient(90deg,#3ecf8e,#2eb67d)' }} />
                                </div>
                              </div>
                            )}
                            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', fontSize: 11 }}>
                              {lucroDia != null && <span style={chip}>📗 {fmt(lucroDia)}/dia · {fmt(lucroDia * 7)}/sem · {fmt(lucroDia * 30)}/mês</span>}
                              {maxDia != null && <span style={chip}>📕 máx {fmt(maxDia)}/dia</span>}
                              {n.gerir?.fama && <span style={chip}>⭐ fama {n.gerir.fama}/{n.gerir.famaMax}</span>}
                              {n.gerir?.filiais != null && <span style={chip}>🏪 {n.gerir.filiais}/{n.gerir.filiaisMax} filiais</span>}
                              {n.gerir?.proximoFecho && <span style={chip}>⏰ {n.gerir.proximoFecho}</span>}
                              {n.gerir?.vaga && <span style={chip}>👷 {n.gerir.vaga} Kb/turno</span>}
                            </div>
                            {/* gestão UM POR UM: cada negócio tem as SUAS acções (nada em bloco) */}
                            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 2 }}>
                              <button className="btn btn-secondary" onClick={() => mandarTarefa('recolher-negocio', n.nome)} disabled={tarefaA}
                                title="Levantar o lucro SÓ deste negócio (Gerir → Levantar)"
                                style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '6px 12px', fontSize: 12.5 }}>
                                {tarefaA ? <Loader2 size={14} className="spin" /> : '💵'} Recolher lucro
                              </button>
                              {n.jogavel !== false && (
                                <button className="btn btn-secondary" onClick={() => jogarAgora(n.nome, detalhe)} disabled={jogando}
                                  style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '6px 12px', fontSize: 12.5 }}>
                                  {jogando ? <Loader2 size={14} className="spin" /> : <Gamepad2 size={14} />} Jogar10min
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {tipos.length > 0 && (
                      <div style={{ fontSize: 11.5, opacity: 0.75, display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                        <span style={{ fontWeight: 700 }}>📈 Criáveis:</span>
                        {tipos.map((t, i) => (
                          <span key={i} style={chip}>{t.nome} · {t.preco} Kb{t.prereq ? ` ⛓${t.prereq}` : ''}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                
</>)}

{detTab === 'geral' && (<>{/* ── AVISOS & MENSAGENS DO JOGO ── */}
                {detSlot?.telemovel && (
                  <div>
                    <div style={sec}>🔔 Avisos & Mensagens</div>
                    <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 8 }}>
                      {[
                        ['💬', 'SMS', detSlot.telemovel.avisos?.sms],
                        ['🔔', 'Notícias', detSlot.telemovel.avisos?.noticias],
                        ['📢', 'Canal', detSlot.telemovel.avisos?.canal],
                        ['💞', 'Social', detSlot.telemovel.avisos?.social],
                        ['📩', 'DM', detSlot.telemovel.avisos?.dm],
                        ['🎁', 'Prémios', detSlot.telemovel.avisos?.premios],
                      ].map(([e_, l, v], i) => (
                        <span key={i} style={{ ...chip, fontWeight: v ? 700 : 400, ...(v ? { color: '#fbbf24', borderColor: 'rgba(251,191,36,0.4)' } : {}) }}>
                          {e_} {l}{v ? ` · ${v}` : ' · 0'}
                        </span>
                      ))}
                      {detSlot.telemovel.avisos?.detencao && (
                        <span style={{ ...chip, color: '#e5484d', fontWeight: 700, borderColor: 'rgba(229,72,77,0.5)' }}>⚖️ Detenção</span>
                      )}
                    </div>
                    {(detSlot.telemovel.avisos?.eventos || []).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 160, overflowY: 'auto', marginBottom: 7 }}>
                        {detSlot.telemovel.avisos.eventos.map((ev, i) => (
                          <div key={i} style={{ display: 'flex', gap: 9, fontSize: 12.5, opacity: Math.max(0.45, 1 - i * 0.06), padding: '2px 4px' }}>
                            <span style={{ opacity: 0.55, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                              {ev.q ? new Date(ev.q).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : '·'}
                            </span>
                            <span>{ev.txt}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {(detSlot.telemovel.avisos?.smsLista || []).filter(s => s.novo).map((s, i) => (
                      <div key={i} style={{ fontSize: 12.5, background: 'rgba(123,224,138,0.07)', border: '1px solid rgba(123,224,138,0.3)', borderRadius: 9, padding: '7px 10px', marginBottom: 5 }}>
                        <strong>{s.de}</strong>{s.valor ? ` · ${Number(s.valor).toLocaleString('pt-PT')} Kb` : ''} — <span style={{ opacity: 0.85 }}>{s.txt}</span>
                        <span style={{ marginLeft: 8, fontSize: 11, color: '#7be08a', fontWeight: 700 }}>NOVA</span>
                      </div>
                    ))}
                    {(detSlot.telemovel.avisos?.smsLista || []).length === 0 && (detSlot.telemovel.avisos?.eventos || []).length === 0 && (
                      <small style={{ opacity: 0.55 }}>Sem mensagens nem avisos novos.</small>
                    )}
                  </div>
                )}

                
</>)}

{detTab === 'acoes' && (<>{/* ── APPS DO TELEMÓVEL — cada conta é individual ── */}
                {(detSlot?.telemovel?.apps || []).length > 0 && (
                  <div>
                    <div style={{ ...sec, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>📱 Apps do telemóvel</span>
                      <small style={{ textTransform: 'none', letterSpacing: 0, opacity: 0.6 }}>clica → o bot abre o app e vês na imagem ao vivo</small>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(102px, 1fr))', gap: 8 }}>
                      {detSlot.telemovel.apps.map(a => (
                        <button key={a.id} onClick={() => mandarTarefa('abrir-app', a.id)} disabled={tarefaA}
                          title={`Abrir ${a.nome} na conta ${detalhe.name}`}
                          style={{ position: 'relative', background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 12, padding: '10px 5px 8px', cursor: 'pointer', color: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: 21, lineHeight: 1 }}>{a.e || '📲'}</span>
                          <span style={{ fontSize: 10.5, opacity: 0.85, textAlign: 'center', lineHeight: 1.15 }}>{a.nome}</span>
                          {a.badge > 0 && (
                            <span style={{ position: 'absolute', top: 4, right: 6, background: '#e5484d', color: '#fff', fontSize: 10, fontWeight: 800, borderRadius: 10, padding: '1px 6px', minWidth: 16, textAlign: 'center' }}>
                              {a.badge > 9 ? '9+' : a.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                
</>)}

{detTab === 'feed' && (<>{/* ── FEED SÓ DESTA CONTA ── */}
                <div>
                  <div style={{ ...sec, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span>🕒 O que está a acontecer · {detalhe.name}</span>
                    <span style={{ ...chip, textTransform: 'none', letterSpacing: 0 }}>{feedDet.length} evento(s)</span>
                    {feedDet.length > 12 && (
                      <button className="btn btn-secondary" style={{ padding: '3px 10px', fontSize: 11.5, marginLeft: 'auto' }} onClick={() => setDetFeedTudo(v => !v)}>
                        {detFeedTudo ? 'ver menos' : `ver tudo (${feedDet.length})`}
                      </button>
                    )}
                  </div>
                  {feedMostrar.length === 0 ? (
                    <small style={{ opacity: 0.55 }}>Sem eventos desta conta ainda — os próximos ciclos aparecem aqui.</small>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 240, overflowY: 'auto' }}>
                      {feedMostrar.map((f, i) => (
                        <div key={i} style={{ display: 'flex', gap: 10, fontSize: 12.5, opacity: i === 0 ? 1 : Math.max(0.4, 1 - i * 0.045), padding: '3px 6px', borderRadius: 6, background: i === 0 ? 'rgba(62,207,142,0.08)' : 'transparent' }}>
                          <span style={{ fontVariantNumeric: 'tabular-nums', opacity: 0.6, flexShrink: 0 }}>{f.t}</span>
                          <span>{f.s}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                
</>)}

{detTab === 'geral' && (<>{/* ── ÚLTIMO CICLO ── */}
                {detSlot && (
                  <div>
                    <div style={sec}>🧭 Último ciclo</div>
                    <div style={{ fontSize: 13, background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 10, padding: '9px 12px', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      {detSlot.erro ? <span style={{ color: '#e5484d' }}>❌ {detSlot.erro}</span>
                        : detSlot.execucao?.ok ? <span style={{ color: '#3ecf8e' }}>✅ {detSlot.execucao.motivo || 'executado'}</span>
                        : <span>⏳ {detSlot.recomendacao || '—'}{detSlot.execucao?.motivo ? ` → ${detSlot.execucao.motivo}` : ''}</span>}
                      {detSlot.quando && <span style={{ opacity: 0.6, marginLeft: 'auto' }}>{new Date(detSlot.quando).toLocaleString('pt-PT')}</span>}
                    </div>
                  </div>
                )}

                
</>)}

{detTab === 'defs' && (<>{/* ── IP + NOTAS + ESTADO BRUTO ── */}
                <div>
                  <div style={sec}>🧾 Dados técnicos</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 10 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label><Globe size={13} style={{ marginRight: 5 }} />IP próprio</label>
                      <input defaultValue={detalhe.proxy || ''} key={detalhe._id + (detalhe.proxy || '')}
                        placeholder="http://user:pass@host:port"
                        onBlur={(ev) => salvarProxy(detalhe, ev.target.value)}
                        disabled={guardando[detalhe._id]}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-hover)', color: 'inherit', fontSize: 12.5, fontFamily: 'monospace' }} />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label>Email</label>
                      <div style={{ fontSize: 13, padding: '7px 0', opacity: 0.85, wordBreak: 'break-all' }}>{detalhe.email || '—'}</div>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label>Notas</label>
                      <div style={{ fontSize: 13, padding: '7px 0', opacity: 0.85 }}>{detalhe.notes || '—'}</div>
                    </div>
                  </div>
                  <button className="btn btn-secondary" style={{ marginTop: 8, padding: '6px 12px', fontSize: 12.5 }} onClick={() => setDetJson(v => !v)}>
                    <FileJson size={14} /> {detJson ? 'esconder' : 'ver'} state + ciclo (JSON completo)
                  </button>
                  {detJson && (
                    <pre style={{ marginTop: 8, maxHeight: 320, overflow: 'auto', background: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 10, padding: 12, fontSize: 11.5, lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {JSON.stringify({ conta: { _id: detalhe._id, name: detalhe.name, email: detalhe.email, playerName: detalhe.playerName, enabled: detalhe.enabled, proxy: detalhe.proxy, notes: detalhe.notes, plano: detalhe.plano, lastRun: detalhe.lastRun, state: detalhe.state }, ciclo: detSlot }, null, 2)}
                    </pre>
                  )}
                </div>

              
</>)}

</div>
            </motion.div>
          </div>
        );
      })()}
    </div>
  );
}

export default AccountsPage;
