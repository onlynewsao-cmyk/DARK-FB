const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const GameAccount = require('../models/GameAccount');
const authMiddleware = require('../middleware/authMiddleware');

const STATUS_FILE = path.join(__dirname, '..', '..', 'gamebot', 'status.json');

router.use(authMiddleware.protect);

// ── Contas do jogo (CRUD) ──
router.get('/accounts', async (req, res) => {
  try {
    const accounts = await GameAccount.find().sort({ createdAt: 1 });
    res.json({ accounts });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao listar contas' });
  }
});

router.post('/accounts', async (req, res) => {
  try {
    const { name, email, state, notes, enabled } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Nome obrigatório' });
    if (state && typeof state !== 'object') return res.status(400).json({ error: 'state tem de ser JSON (storageState)' });
    const acc = await GameAccount.create({
      name: String(name).trim(),
      email: email || '',
      state: state || null,
      notes: notes || '',
      enabled: enabled !== false
    });
    res.status(201).json({ account: acc });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao criar conta' });
  }
});

router.put('/accounts/:id', async (req, res) => {
  try {
    const upd = {};
    for (const k of ['name', 'email', 'state', 'notes', 'enabled']) {
      if (req.body[k] !== undefined) upd[k] = req.body[k];
    }
    const acc = await GameAccount.findByIdAndUpdate(req.params.id, upd, { new: true });
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    res.json({ account: acc });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao atualizar conta' });
  }
});

router.delete('/accounts/:id', async (req, res) => {
  try {
    const acc = await GameAccount.findByIdAndDelete(req.params.id);
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao apagar conta' });
  }
});

// ── Estado da estação ──
router.get('/status', (req, res) => {
  try {
    const raw = fs.existsSync(STATUS_FILE) ? fs.readFileSync(STATUS_FILE, 'utf8') : null;
    res.json({ status: raw ? JSON.parse(raw) : null });
  } catch (e) {
    res.json({ status: null });
  }
});

// ── Correr um ciclo agora ──
router.post('/run', async (req, res) => {
  try {
    const { runCycle } = require('../../gamebot/estacao');
    res.json({ ok: true, msg: 'Ciclo iniciado — vê /api/game/status' });
    runCycle().catch((e) => console.error('[estacao] ciclo falhou:', e));
  } catch (e) {
    res.status(500).json({ error: 'Erro ao iniciar ciclo: ' + e.message });
  }
});

module.exports = router;
