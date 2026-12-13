import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Settings, Save, Lock, AlertTriangle, Shield } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

function SettingsPage() {
  const { user, logout } = useAuth();
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get('/auth/settings');
        setSettings(res.data.settings || res.data || {});
      } catch (err) {
        toast.error('Erro ao carregar definições');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    try {
      await axios.put('/auth/settings', settings);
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

  const setField = (key, value) => setSettings(s => ({ ...s, [key]: value }));

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>Carregando definições...</p>
      </div>
    );
  }

  const input = { width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(0,0,0,0.25)', color: 'inherit', fontSize: 14 };

  return (
    <div className="page settings-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Configurações</h1>
          <p>Conta, password e preferências do bot</p>
        </div>
      </div>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Shield size={18} /> Conta</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 6 }}>
          <div className="form-group"><label>Nome</label><input value={user?.name || ''} readOnly /></div>
          <div className="form-group"><label>Email</label><input value={user?.email || ''} readOnly /></div>
        </div>
      </motion.div>

      <motion.div className="page-card" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} style={{ marginBottom: 16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Settings size={18} /> Preferências do bot</h3>
        {Object.keys(settings).length === 0 ? (
          <p style={{ opacity: 0.6 }}>Sem preferências para editar.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {Object.entries(settings).map(([key, value]) => (
              <div className="form-group" key={key}>
                <label>{key}</label>
                {typeof value === 'boolean' ? (
                  <select value={String(value)} onChange={(e) => setField(key, e.target.value === 'true')}>
                    <option value="true">Ativado</option>
                    <option value="false">Desativado</option>
                  </select>
                ) : typeof value === 'number' ? (
                  <input type="number" value={value} onChange={(e) => setField(key, Number(e.target.value))} />
                ) : (
                  <input value={value ?? ''} onChange={(e) => setField(key, e.target.value)} />
                )}
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 14 }}>
          <motion.button className="btn btn-primary" onClick={saveSettings} disabled={saving} whileTap={{ scale: 0.97 }}>
            <Save size={16} /> {saving ? 'A guardar...' : 'Guardar preferências'}
          </motion.button>
        </div>
      </motion.div>

      <motion.form className="page-card" onSubmit={changePassword} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}><Lock size={18} /> Alterar password</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <div className="form-group">
            <label>Password atual</label>
            <input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Nova password</label>
            <input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Confirmar</label>
            <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button type="submit" className="btn btn-primary"><Lock size={15} /> Alterar password</button>
          <button type="button" className="btn btn-danger" onClick={logout}>Terminar sessão</button>
        </div>
      </motion.form>
    </div>
  );
}

export default SettingsPage;
