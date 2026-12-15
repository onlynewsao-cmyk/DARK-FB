import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Save, Lock, Shield, Sun, Moon, Monitor, Bell, Gauge, User, Globe } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', padding: '10px 0' }}>
      <span
        onClick={() => onChange(!checked)}
        style={{
          width: 42, height: 24, borderRadius: 12, position: 'relative', flexShrink: 0,
          background: checked ? 'var(--primary-color)' : 'rgba(255,255,255,0.12)',
          transition: 'background .2s', cursor: 'pointer'
        }}
      >
        <span
          style={{
            position: 'absolute', top: 3, left: checked ? 21 : 3, width: 18, height: 18,
            borderRadius: '50%', background: '#fff', transition: 'left .2s'
          }}
        />
      </span>
      <span onClick={() => onChange(!checked)} style={{ cursor: 'pointer' }}>
        <strong style={{ fontSize: 14 }}>{label}</strong>
        {hint && <div style={{ fontSize: 12, opacity: 0.6 }}>{hint}</div>}
      </span>
    </label>
  );
}

function Field({ label, children }) {
  return (
    <div className="form-group">
      <label>{label}</label>
      {children}
    </div>
  );
}

const inputStyle = {
  width: '100%', padding: '10px 14px', borderRadius: 10,
  border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)',
  color: 'inherit', fontSize: 14
};

function SettingsPage() {
  const { user, updateTheme } = useAuth();
  const { theme, setTheme } = useTheme();
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });

  // Valores iniciais do utilizador (auth/me já carregou settings + antiBan)
  const [settings, setSettings] = useState(() => ({
    notifications: { email: true, push: true, facebook: true },
    language: 'pt',
    timezone: 'Africa/Luanda',
    defaultDashboardView: 'overview',
    ...(user?.settings || {})
  }));
  const [antiBan, setAntiBan] = useState(() => ({
    enabled: true,
    userAgentRotation: true,
    maxPostsPerHour: 50,
    maxMessagesPerMinute: 20,
    randomDelay: { enabled: true, min: 1000, max: 5000 },
    ...(user?.antiBan || {})
  }));

  const setSetting = (key, value) => setSettings((s) => ({ ...s, [key]: value }));
  const setNotif = (key, value) => setSettings((s) => ({ ...s, notifications: { ...s.notifications, [key]: value } }));
  const setAB = (key, value) => setAntiBan((s) => ({ ...s, [key]: value }));
  const setDelay = (key, value) => setAntiBan((s) => ({ ...s, randomDelay: { ...s.randomDelay, [key]: value } }));

  const pickTheme = (t) => {
    setTheme(t);           // aplica já no documento (ThemeContext)
    updateTheme(t);        // persiste nas definições do utilizador
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      await axios.put('/auth/settings', { settings, antiBan });
      toast.success('Definições guardadas!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao guardar');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('As passwords não coincidem');
    if (pw.newPassword.length < 6) return toast.error('Password mínima: 6 caracteres');
    try {
      await axios.post('/auth/change-password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      toast.success('Password alterada!');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao alterar password');
    }
  };

  const themeOptions = [
    { id: 'light', label: 'Claro', icon: Sun },
    { id: 'dark', label: 'Escuro', icon: Moon },
    { id: 'system', label: 'Sistema', icon: Monitor }
  ];

  return (
    <div className="page settings-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Configurações</h1>
          <p>Conta, aparência, notificações e segurança do bot</p>
        </div>
        <div className="page-actions">
          <motion.button className="btn btn-primary" onClick={saveSettings} disabled={saving} whileTap={{ scale: 0.97 }}>
            <Save size={16} /> {saving ? 'A guardar...' : 'Guardar tudo'}
          </motion.button>
        </div>
      </div>

      {/* Conta */}
      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><User size={18} /> Conta</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <Field label="Nome"><input value={user?.name || ''} readOnly style={inputStyle} /></Field>
          <Field label="Email"><input value={user?.email || ''} readOnly style={inputStyle} /></Field>
        </div>
      </motion.div>

      {/* Aparência */}
      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Sun size={18} /> Aparência</h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {themeOptions.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => pickTheme(t.id)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
                  padding: '16px 26px', borderRadius: 12, cursor: 'pointer', fontSize: 13, fontWeight: 600,
                  border: active ? '2px solid var(--primary-color)' : '1px solid var(--border-color)',
                  background: active ? 'var(--primary-light)' : 'rgba(255,255,255,0.03)',
                  color: 'inherit'
                }}
              >
                <t.icon size={22} color={active ? 'var(--primary-color)' : 'currentColor'} />
                {t.label}
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Notificações */}
      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}><Bell size={18} /> Notificações</h3>
        <Toggle checked={!!settings.notifications?.email} onChange={(v) => setNotif('email', v)} label="Por email" hint="Avisos importantes por email" />
        <Toggle checked={!!settings.notifications?.push} onChange={(v) => setNotif('push', v)} label="Push no navegador" hint="Notificações em tempo real" />
        <Toggle checked={!!settings.notifications?.facebook} onChange={(v) => setNotif('facebook', v)} label="Eventos do Facebook" hint="Mensagens e comentários nas páginas" />
      </motion.div>

      {/* Anti-ban */}
      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}><Gauge size={18} /> Segurança anti-ban</h3>
        <Toggle checked={!!antiBan.enabled} onChange={(v) => setAB('enabled', v)} label="Activar protecção anti-ban" hint="Limita a velocidade das acções do bot" />
        <Toggle checked={!!antiBan.userAgentRotation} onChange={(v) => setAB('userAgentRotation', v)} label="Rotação de user-agent" hint="Muda o navegador de origem nas pedidos" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 10 }}>
          <Field label="Máx. publicações/hora">
            <input type="number" min="1" value={antiBan.maxPostsPerHour ?? 50}
              onChange={(e) => setAB('maxPostsPerHour', Number(e.target.value))} style={inputStyle} />
          </Field>
          <Field label="Máx. mensagens/minuto">
            <input type="number" min="1" value={antiBan.maxMessagesPerMinute ?? 20}
              onChange={(e) => setAB('maxMessagesPerMinute', Number(e.target.value))} style={inputStyle} />
          </Field>
          <Field label="Delay mínimo (ms)">
            <input type="number" min="0" value={antiBan.randomDelay?.min ?? 1000}
              onChange={(e) => setDelay('min', Number(e.target.value))} style={inputStyle} />
          </Field>
          <Field label="Delay máximo (ms)">
            <input type="number" min="0" value={antiBan.randomDelay?.max ?? 5000}
              onChange={(e) => setDelay('max', Number(e.target.value))} style={inputStyle} />
          </Field>
        </div>
      </motion.div>

      {/* Geral */}
      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Globe size={18} /> Geral</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <Field label="Idioma">
            <select value={settings.language || 'pt'} onChange={(e) => setSetting('language', e.target.value)} style={inputStyle}>
              <option value="pt">Português</option>
            </select>
          </Field>
          <Field label="Fuso horário">
            <input value={settings.timezone || 'Africa/Luanda'} readOnly style={inputStyle} />
          </Field>
          <Field label="Vista inicial do dashboard">
            <select value={settings.defaultDashboardView || 'overview'} onChange={(e) => setSetting('defaultDashboardView', e.target.value)} style={inputStyle}>
              <option value="overview">Visão geral</option>
              <option value="activity">Actividade recente</option>
            </select>
          </Field>
        </div>
      </motion.div>

      {/* Password */}
      <motion.form className="page-card" onSubmit={changePassword} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Lock size={18} /> Alterar password</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <Field label="Password atual">
            <input type="password" value={pw.currentPassword} autoComplete="current-password"
              onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} style={inputStyle} />
          </Field>
          <Field label="Nova password">
            <input type="password" value={pw.newPassword} autoComplete="new-password"
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} style={inputStyle} />
          </Field>
          <Field label="Confirmar">
            <input type="password" value={pw.confirm} autoComplete="new-password"
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })} style={inputStyle} />
          </Field>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          <button type="submit" className="btn btn-primary"><Lock size={15} /> Alterar password</button>
        </div>
      </motion.form>
    </div>
  );
}

export default SettingsPage;
