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
    // N-m9: lê o NOME DO JOGADOR automaticamente do state (user_metadata do Supabase) — sem pedir nada
    const out = accounts.map(a => {
      const o = a.toObject ? a.toObject() : { ...a };
      try {
        for (const org of ((o.state && o.state.origins) || [])) {
          for (const it of (org.items || org.localStorage || [])) {
            if (it.name && it.name.startsWith('sb-') && it.name.includes('auth-token')) {
              const ses = JSON.parse(it.value);
              const md = (ses.user && ses.user.user_metadata) || {};
              o.playerName = md.nome || md.name || (ses.user && ses.user.name) || null;
            }
          }
        }
      } catch (e) {}
      return o;
    });
    res.json({ accounts: out });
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
    for (const k of ['name', 'email', 'state', 'notes', 'enabled', 'proxy', 'vida', 'jogarEmpresa', 'jogarNome']) {
      if (req.body[k] !== undefined) upd[k] = req.body[k];
    }
    const acc = await GameAccount.findByIdAndUpdate(req.params.id, upd, { new: true });
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    res.json({ account: acc });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao atualizar conta' });
  }
});

// ═══ N-m12 — CENTRO DE DEFINIÇÕES da conta: ordem + tempo das acções + limites ═══
// PUT /accounts/:id/config { acoes:[{id,on,intervaloMin}…], limites:{…} }
router.put('/accounts/:id/config', async (req, res) => {
  try {
    const { acoes, limites, focoTycoon } = req.body || {};
    const cfg = {};
    // N-m14h: foco do tycoon (o negócio que o decide joga primeiro até ao limite)
    if (typeof focoTycoon === 'string' && focoTycoon.trim()) cfg.focoTycoon = focoTycoon.trim().slice(0, 120);
    if (Array.isArray(acoes)) {
      // sanea: só ids conhecidos, on booleano, intervaloMin >=0 — e PRESERVA a ordem recebida
      cfg.acoes = acoes
        .filter((a) => a && typeof a.id === 'string' && a.id.length <= 24)
        .map((a) => ({
          id: a.id,
          nome: typeof a.nome === 'string' ? a.nome.slice(0, 40) : undefined,
          e: typeof a.e === 'string' ? a.e.slice(0, 4) : undefined,
          on: a.on !== false,
          intervaloMin: Math.max(0, Math.min(10080, parseInt(a.intervaloMin, 10) || 0)),
        }));
    }
    if (limites && typeof limites === 'object') {
      const L = {};
      for (const k of ['stressRecuperar', 'stressMax', 'sujidade', 'fome', 'energia']) {
        if (limites[k] !== undefined) L[k] = Math.max(0, Math.min(100, Number(limites[k]) || 0));
      }
      cfg.limites = L;
    }
    const acc = await GameAccount.findByIdAndUpdate(req.params.id, { config: cfg }, { new: true });
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    res.json({ ok: true, config: acc.config });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao guardar configuração: ' + e.message });
  }
});

// ═══ N-m12 — SCREEN SOB PEDIDO — sessão mini do bot → screenshot do ecrã do jogo ═══
// Responde já; o frontend passa a ler /game/shot?slot=… (a imagem fica pronta em ~30-50s)
router.post('/accounts/:id/screenshot', async (req, res) => {
  try {
    const acc = await GameAccount.findById(req.params.id);
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    if (!acc.state) return res.status(400).json({ error: 'Conta sem sessão do jogo' });
    res.json({ ok: true, msg: 'A capturar o ecrã (30-50s) — actualiza a imagem daqui a pouco' });
    const { capturarShot } = require('../../gamebot/estacao');
    capturarShot({ name: acc.name, state: acc.state, proxy: acc.proxy, id: String(acc._id) })
      .then((r) => console.log(`[shot] ${acc.name}:`, r.motivo))
      .catch((e) => console.error('[shot] erro:', e));
  } catch (e) {
    res.status(500).json({ error: 'Erro ao capturar: ' + e.message });
  }
});

// ═══ N-m6 — PLANOS de actividade (trabalhar|minijogos|evoluir|bilionario) ═══
// PUT /accounts/:id/plano { modo, duracaoMin } · modo:'' = parar
router.put('/accounts/:id/plano', async (req, res) => {
  try {
    const { modo, duracaoMin } = req.body;
    const permitidos = ['', 'trabalhar', 'minijogos', 'evoluir', 'bilionario'];
    if (modo !== undefined && !permitidos.includes(modo)) {
      return res.status(400).json({ error: 'Modo inválido — usa: ' + permitidos.filter(Boolean).join('|') });
    }
    const upd = {};
    if (modo) {
      const dur = Math.max(5, Math.min(720, parseInt(duracaoMin, 10) || 60));
      upd['plano.modo'] = modo;
      upd['plano.duracaoMin'] = dur;
      upd['plano.inicio'] = new Date();
      upd['plano.fim'] = new Date(Date.now() + dur * 60000);
      upd['plano.estado'] = 'activo';
      upd['plano.progresso'] = null;
    } else {
      upd['plano.estado'] = 'parado';
      upd['plano.fim'] = new Date(0); // fim no passado → inactivo no estacao.js
    }
    const acc = await GameAccount.findByIdAndUpdate(req.params.id, upd, { new: true });
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    res.json({ account: acc });
  } catch (e) {
    res.status(500).json({ error: 'Erro ao definir plano: ' + e.message });
  }
});

// ═══ N-m6 — ADICIONAR CONTA A PARTIR DO DASHBOARD (OTP oficial por email) ═══
const pendingLogins = new Map(); // email → { browser, quando }
const { chromium, devices } = require('playwright');

function jsClickOn(page) {
  return (t) => page.evaluate((t) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const all = [...document.querySelectorAll('button, a, [role=button], div, span')].filter((e) => e.offsetParent !== null);
    let best = null;
    for (const e of all) if (norm(e.innerText) === t) best = e;
    if (!best) for (const e of all) { const x = norm(e.innerText); if (x.startsWith(t) && x.length <= t.length + 70) best = e; }
    if (best) { best.click(); return true; } return false;
  }, t);
}

async function limparPendentes() {
  const agora = Date.now();
  for (const [k, v] of pendingLogins.entries()) {
    if (agora - v.quando > 15 * 60 * 1000) {
      try { await v.browser.close(); } catch {}
      pendingLogins.delete(k);
    }
  }
}

// 1) pedir código — abre o ecrã de OTP e mantém o browser à espera
router.post('/accounts/request-code', async (req, res) => {
  const { email } = req.body || {};
  if (!email || !/^\S+@\S+\.\S+$/.test(String(email).trim())) {
    return res.status(400).json({ error: 'Email inválido' });
  }
  const mail = String(email).trim().toLowerCase();
  try {
    await limparPendentes();
    if (pendingLogins.has(mail)) {
      try { await pendingLogins.get(mail).browser.close(); } catch {}
      pendingLogins.delete(mail);
    }
    // N-m9 fix: no Render não há chromium em ~/.cache — usa CHROMIUM_PATH (igual ao gamebot)
    const otpLaunch = { headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] };
    if (process.env.CHROMIUM_PATH) otpLaunch.executablePath = process.env.CHROMIUM_PATH;
    const browser = await chromium.launch(otpLaunch);
    const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-PT', hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    // N-m14: sem filtro de rotas (fontes/modelos carregam a full-speed)
    page.setDefaultTimeout(15000);
    const jsClick = jsClickOn(page);

    await page.goto('https://vidanabanda.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5000);
    await jsClick('Entrar / Criar conta'); await page.waitForTimeout(2500);
    await jsClick('Entrar com código por email'); await page.waitForTimeout(2000);
    await page.locator('input[type="email"]:visible').first().fill(mail);
    await jsClick('Enviar código por email'); await page.waitForTimeout(4000);
    const temInput = await page.evaluate(() => !!document.querySelector('input[autocomplete="one-time-code"], input[inputmode="numeric"]'));
    if (!temInput) {
      await browser.close().catch(() => {});
      return res.status(502).json({ error: 'Ecrã de código não apareceu — tenta outra vez' });
    }
    pendingLogins.set(mail, { browser, quando: Date.now() });
    res.json({ ok: true, msg: `Código enviado para ${mail} — escreve-o abaixo (15 min para confirmar)` });
  } catch (e) {
    res.status(500).json({ error: 'Falha ao pedir código: ' + String(e).slice(0, 200) });
  }
});

// 2) confirmar código → cria a conta com storageState
router.post('/accounts/confirm-code', async (req, res) => {
  const { email, code, name, proxy, notes } = req.body || {};
  const mail = String(email || '').trim().toLowerCase();
  const cod = String(code || '').replace(/\D/g, '');
  if (!mail || cod.length < 4) return res.status(400).json({ error: 'Email + código (4+ dígitos) obrigatórios' });
  const pend = pendingLogins.get(mail);
  if (!pend) return res.status(400).json({ error: 'Pedido expirado — volta a pedir o código' });
  const { browser } = pend;
  try {
    const pages = browser.contexts()[0]?.pages() || [];
    const page = pages[0];
    if (!page) throw new Error('browser sem página');

    let filled = false;
    for (const sel of ['input[autocomplete="one-time-code"]', 'input[inputmode="numeric"]', 'input[type="number"]']) {
      try {
        const i = page.locator(sel + ':visible').first();
        if (await i.isVisible({ timeout: 2000 })) { await i.fill(cod); filled = true; break; }
      } catch {}
    }
    if (!filled) {
      const inputs = page.locator('input:visible');
      const n = await inputs.count();
      for (let i = 0; i < n; i++) {
        const t = await inputs.nth(i).getAttribute('type');
        if (t !== 'email' && t !== 'checkbox' && t !== 'password') { await inputs.nth(i).fill(cod); filled = true; break; }
      }
    }
    if (!filled) throw new Error('input do código não encontrado');
    await page.waitForTimeout(800);
    const conf = page.locator('button:text-is("Confirmar")').first();
    await conf.tap({ timeout: 8000 });

    // espera o mundo carregar (Kb) até3×30s
    let mundo = false;
    for (let i = 0; i < 3 && !mundo; i++) {
      try {
        await page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 30000 });
        mundo = true;
      } catch {}
    }
    if (!mundo) throw new Error('mundo não carregou em90s (código errado/expirado?)');
    await page.waitForTimeout(4000);

    const state = await browser.contexts()[0].storageState();
    const nome = String(name || '').trim() || (mail.split('@')[0] || 'Conta');
    // N-m9 re-login: se a conta já existe (mesmo email), ACTUALIZA só o state — nunca duplica
    let acc = await GameAccount.findOne({ email: mail });
    let msg;
    if (acc) {
      acc.state = state;
      if (String(acc.name || '').trim() === '' || acc.name === mail.split('@')[0]) acc.name = nome.slice(0, 60);
      acc.enabled = true;
      await acc.save();
      msg = `Login actualizado para "${acc.name}" ✓ (state: ${state.cookies.length} cookies)`;
    } else {
      acc = await GameAccount.create({
        name: nome.slice(0, 60),
        email: mail,
        state,
        proxy: String(proxy || '').trim(),
        notes: String(notes || ''),
        enabled: true
      });
      msg = `Conta "${acc.name}" criada com login ✓ (state: ${state.cookies.length} cookies)`;
    }
    await browser.close().catch(() => {});
    pendingLogins.delete(mail);
    res.status(201).json({ account: acc, msg });
  } catch (e) {
    try { await browser.close().catch(() => {}); } catch {}
    pendingLogins.delete(mail);
    res.status(500).json({ error: 'Falha ao confirmar: ' + String(e).slice(0, 200) });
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

// ── N-m7: screenshot do ecrã do jogo ao vivo (visualizar o que se passa) ──
router.get('/shot', (req, res) => {
  try {
    const slot = String(req.query.slot || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (!slot) return res.status(400).json({ error: 'slot?' });
    // N-m12: &p=casa|piso → fotos dos passos do banho (ao-vivo-<slot>-casa.jpg)
    const p = String(req.query.p || '').replace(/[^a-z]/g, '');
    const sufixo = (p === 'casa' || p === 'piso') ? `-${p}` : '';
    const f = path.join(__dirname, '..', '..', 'gamebot', `ao-vivo-${slot}${sufixo}.jpg`);
    if (!fs.existsSync(f)) return res.status(404).json({ error: 'sem imagem ainda' });
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'no-store');
    res.send(fs.readFileSync(f));
  } catch (e) {
    res.status(500).json({ error: 'erro ao ler imagem' });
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

// ── N-m10: TAREFA IMEDIATA por conta — prémio (um a um) · lucro de UM negócio · abrir app ──
router.post('/accounts/:id/tarefa', async (req, res) => {
  try {
    const tipos = ['recolher-premio', 'recolher-premios', 'recolher-negocio', 'abrir-app', 'comer', 'turno', 'promocao', 'ligar', 'tarefas-dia', 'dormir', 'rezar', 'mimos', 'pedir-dinheiro', 'lazer', 'banho', 'recuperar', 'empresa-jogar'];
    const { tipo, alvo, minutos } = req.body || {};
    if (!tipos.includes(tipo)) return res.status(400).json({ error: 'tipo de tarefa inválido' });
    const acc = await GameAccount.findById(req.params.id);
    if (!acc) return res.status(404).json({ error: 'conta não encontrada' });
    const mins = Number(minutos);
    acc.tarefa = { tipo, alvo: String(alvo || '').slice(0, 120), minutos: (Number.isFinite(mins) && mins > 0) ? Math.min(180, Math.floor(mins)) : 0, quando: new Date() };
    await acc.save();
    let disparado = false; let espera = false;
    try {
      const { runCycle, cicloActivo } = require('../../gamebot/estacao');
      if (!cicloActivo()) {
        runCycle().catch((e) => console.error('[estacao] ciclo da tarefa falhou:', e));
        disparado = true;
      } else {
        // há um ciclo activo (a tarefa dele já passou o ponto) → espera-o terminar e corre outro já
        espera = true;
        let n = 0;
        const tentar = setInterval(() => {
          n++;
          try {
            const est = require('../../gamebot/estacao');
            if (!est.cicloActivo()) { clearInterval(tentar); est.runCycle().catch((e) => console.error('[estacao] ciclo pós-tarefa falhou:', e)); }
            else if (n > 25) clearInterval(tentar); // ~25min → fica para o ciclo horário
          } catch { clearInterval(tentar); }
        }, 60000);
      }
    } catch {}
    res.json({ ok: true, disparado, espera, msg: disparado ? 'Tarefa a executar já — vê o feed em instantes' : espera ? 'Tarefa enfileirada — corre a seguir ao ciclo activo' : 'Tarefa guardada' });
  } catch (e) {
    res.status(500).json({ error: 'Erro na tarefa: ' + String(e.message || e).slice(0, 200) });
  }
});

module.exports = router;
