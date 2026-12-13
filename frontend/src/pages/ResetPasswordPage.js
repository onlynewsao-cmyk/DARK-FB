import React, { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Save, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!token) return toast.error('Link inválido — pede um novo');
    if (password.length < 6) return toast.error('Password mínima: 6 caracteres');
    if (password !== confirm) return toast.error('As passwords não coincidem');
    setSaving(true);
    try {
      await axios.post('/auth/reset-password', { token, newPassword: password });
      toast.success('Password redefinida! Já podes entrar.');
      navigate('/login');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao redefinir');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page" style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <motion.form className="page-card" onSubmit={submit} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}
        style={{ maxWidth: 420, width: '100%', padding: 32 }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <Lock size={40} color="#1877f2" />
          <h2 style={{ margin: '10px 0 4px' }}>Nova password</h2>
        </div>

        {!token && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(239,68,68,0.12)', padding: 10, borderRadius: 10, marginBottom: 14, fontSize: 13 }}>
            <AlertTriangle size={16} color="#ef4444" />
            Token em falta no link. Pede um novo em "Esqueci-me da password".
          </div>
        )}

        <div className="form-group">
          <label>Nova password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" />
        </div>
        <div className="form-group">
          <label>Confirmar password</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repete a password" />
        </div>
        <button type="submit" className="btn btn-primary" disabled={saving || !token} style={{ width: '100%' }}>
          <Save size={16} /> {saving ? 'A guardar...' : 'Guardar nova password'}
        </button>
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <Link to="/login" style={{ fontSize: 13 }}>Voltar ao login</Link>
        </div>
      </motion.form>
    </div>
  );
}

export default ResetPasswordPage;
