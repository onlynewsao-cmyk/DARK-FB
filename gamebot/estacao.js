// estacao.js — DARK-FB · Estação do bot do Vida na Banda (v2)
//
// POSTURA (ACTIVO4): NÃO é farm cego.
//   • O loop só corre no servidor quando GAMEBOT_ENABLED=1 (opt-in explícito).
//   • Executa AUTOMATICAMENTE só a acção testada: TURNO (Perfil → Trabalhar →
//     Sim → ~120s → Recolher). Prémios/comer/dormir/promoção = "MANUAL".
//   • 1 acção por conta por ciclo, contas em sequência, ciclo ≥ 1h (INTERVAL_MS).
//   • Contas vêm do DASHBOARD (Mongo, GameAccount) — fallback slots.json.
//
// Uso CLI: node estacao.js (um ciclo) · LOOP=1 node estacao.js (loop)
// Servidor: require do backend liga startLoop() quando GAMEBOT_ENABLED=1.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { sleep, jsClick } = require('./lib-fast');

const INTERVAL_MS = parseInt(process.env.INTERVAL_MS || String(60 * 60 * 1000), 10);
const STATUS_FILE = path.join(__dirname, 'status.json');
const DRY = process.env.GAMEBOT_DRY === '1';
let running = false;

const launchOpts = { headless: true };
if (process.env.CHROMIUM_PATH) launchOpts.executablePath = process.env.CHROMIUM_PATH;

// ── Fonte das contas: Mongo (dashboard) → fallback slots.json ──
async function getAccounts() {
  try {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) {
      const GameAccount = require('../backend/models/GameAccount');
      const docs = await GameAccount.find({ enabled: true }).sort({ createdAt: 1 });
      if (docs.length) return docs.map((d) => ({
        id: String(d._id), name: d.name, state: d.state,
        proxy: d.proxy || '',      // IP próprio da conta (N-m6) — ctxOpts.proxy
        email: d.email || '',
        plano: d.plano || null     // plano activo do dashboard {modo, duracaoMin, fim, ...}
      }));
    }
  } catch (e) { /* sem mongo → fallback */ }
  const slotsPath = path.join(__dirname, 'slots.json');
  if (fs.existsSync(slotsPath)) {
    const cfg = JSON.parse(fs.readFileSync(slotsPath, 'utf8'));
    const slots = Array.isArray(cfg) ? cfg : (cfg.slots || []);
    return slots.map((s) => {
      const p = path.join(__dirname, s.state);
      let state = null;
      if (fs.existsSync(p)) { try { state = JSON.parse(fs.readFileSync(p, 'utf8')); } catch {} }
      return { id: s.name, name: s.name, state };
    });
  }
  return [];
}

function writeStatus(all) {
  try { fs.writeFileSync(STATUS_FILE, JSON.stringify({ quando: new Date().toISOString(), dry: DRY, slots: all }, null, 1)); } catch {}
}

async function saveLastRun(id, entry) {
  try {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1 && id && id.length === 24) {
      const GameAccount = require('../backend/models/GameAccount');
      await GameAccount.findByIdAndUpdate(id, { lastRun: entry });
    }
  } catch {}
}

// ── Leitura de estado (base decide.js) ──
async function readState(page) {
  const S = {};
  S.kb = await page.evaluate(() => {
    const m = document.body.innerText.match(/KUMBU\n([\d.]+) Kb/);
    if (m) return m[1];
    const m2 = document.body.innerText.match(/([\d]{1,3}(?:\.[\d]{3})+)\s*Kb/);
    return m2 ? m2[1] : '?';
  });
  S.fome = await page.evaluate(() => /Com fome/.test(document.body.innerText));

  if (!(await page.evaluate(() => document.body.innerText.includes('Fechar o telemóvel')))) {
    await jsClick(page)('Telemóvel'); await sleep(2500);
  }
  const ph = await page.evaluate(() => document.body.innerText);
  const mp = ph.match(/(\d+)\s*por recolher/); S.premios = mp ? +mp[1] : 0;
  const mh = ph.match(/Hoje\s*·\s*(\d+)\s*\/\s*(\d+)/); S.hoje = mh ? `${mh[1]}/${mh[2]}` : '?';

  await jsClick(page)('Perfil'); await sleep(2500);
  const pf = await page.evaluate(() => document.body.innerText);
  const g = (re) => { const m = pf.match(re); return m ? (m[2] !== undefined ? `${m[1]}/${m[2]}` : m[1]) : '?'; };
  S.desempenho = g(/Desempenho\D{0,6}(\d+)\s*\/\s*(\d+)/);
  S.turnos = g(/Turnos:\s*(\d+)\s*\/\s*(\d+)/);
  const mf = pf.match(/Faltam\s+(\d+)\s*turno/); S.faltam = mf ? +mf[1] : null;
  S.promoPronta = /Chega para pedir/.test(pf);
  const me = pf.match(/Energia\D{0,18}(\d{1,3})\s*\/\s*100/); S.energia = me ? +me[1] : null;
  return S;
}

// ── Motor de decisão P0→P5 ──
function decide(S) {
  if (S.fome) return { acao: 'MANUAL · COMER — overlay de fome; caminhos testados falharam', exec: false };
  if (S.premios > 0) return { acao: `MANUAL · RECOLHER ${S.premios} prémio(s) — só toque manual`, exec: false };
  if (S.energia !== null && S.energia < 30) return { acao: `MANUAL · DORMIR — energia ${S.energia}/100`, exec: false };
  if (S.promoPronta && S.faltam === 0) return { acao: 'MANUAL · PEDIR PROMOÇÃO', exec: false };
  const [t, tm] = String(S.turnos).split('/').map(Number);
  if (!Number.isNaN(t) && !Number.isNaN(tm) && t < tm) {
    return { acao: `TURNO · trabalhar (${S.turnos} hoje)`, exec: true };
  }
  if (S.hoje !== '?' && S.hoje !== '3/3') return { acao: `MANUAL · tarefas do dia (${S.hoje})`, exec: false };
  return { acao: 'NADA · dia completo / sem turno disponível', exec: false };
}

// ── ÚNICA acção automática testada: TURNO ──
async function execTurno(page, log) {
  const say = log || ((s) => console.log('[turno] ' + s));
  const ok = await page.evaluate(() => {
    const all = [...document.querySelectorAll('button, a, [role=button], div, span')].filter((e) => e.offsetParent !== null);
    const b = all.find((e) => ((e.innerText || '').trim()).startsWith('Trabalhar'));
    if (b) { b.click(); return true; }
    return false;
  });
  if (!ok) return { ok: false, motivo: 'botão Trabalhar não encontrado' };
  await sleep(2000);

  // o diálogo pode demorar a aparecer — espera 'Sim' (ou fim directo) até12s
  let sim = false;
  const simDeadline = Date.now() + 12000;
  while (Date.now() < simDeadline) {
    const r = await page.evaluate(() => {
      const t = document.body.innerText;
      if (/Recolher|Receber turno/.test(t)) return 'fim';
      const all = [...document.querySelectorAll('button, a, [role=button]')].filter((e) => e.offsetParent !== null);
      const sims = all.filter((e) => ((e.innerText || '').trim()) === 'Sim');
      if (sims.length) { sims[sims.length - 1].click(); return 'sim'; }
      return null;
    });
    if (r === 'sim') { sim = true; break; }
    if (r === 'fim') break; // já directo ao fim (sem Sim)
    await sleep(1500);
  }
  if (sim) say('turno: confirmado (Sim) — espera o jogo terminar…');
  else say('turno: sem Sim — segue para leitura do fim (Recolher/Receber)');

  // O fim pode mostrar 'Recolher' (caixa do dia) e/ou 'Receber turno' (emprego) → Sim. N-m6: aceita ambos.
  const deadline = Date.now() + 240000; // até4 min (turno do dono ~125s + margem)
  while (Date.now() < deadline) {
    await sleep(5000);
    const done = await page.evaluate(() => {
      const t = document.body.innerText;
      if (/Recolher/.test(t)) return 'recolher';
      if (/Receber turno/.test(t)) return 'receber';
      return null;
    });
    if (done === 'recolher') {
      await jsClick(page)('Recolher');
      await sleep(3000);
      const caiu = await page.evaluate(() => (typeof J !== 'undefined' && J && J.carteira != null) ? Math.round(J.carteira) : null);
      return { ok: true, motivo: 'turno concluído e recolhido', caiu };
    }
    if (done === 'receber') {
      if (!await jsClick(page)('Sim')) await jsClick(page)('Receber turno');
      await sleep(3000);
      if (await page.evaluate(() => /Recolher/.test(document.body.innerText))) await jsClick(page)('Recolher');
      await sleep(2500);
      const caiu = await page.evaluate(() => (typeof J !== 'undefined' && J && J.carteira != null) ? Math.round(J.carteira) : null);
      return { ok: true, motivo: 'turno recebido (Receber turno→Sim)', caiu };
    }
  }
  return { ok: false, motivo: 'timeout 240s sem Recolher/Receber turno' };
}

// ── Ciclo principal ──
async function runCycle() {
  if (running) return { skipped: 'ciclo já em curso' };
  running = true;
  const relatorio = [];
  try {
    const accounts = await getAccounts();
    console.log(`[estacao] ciclo: ${accounts.length} conta(s)${DRY ? ' (DRY)' : ''}`);
    for (const acc of accounts) {
      const entry = { slot: acc.name, quando: new Date().toISOString() };
      if (!acc.state) {
        entry.execucao = { ok: null, motivo: 'sem login — saltado (state em falta)' };
        console.log(`[${acc.name}] sem login — saltado`);
        relatorio.push(entry); writeStatus(relatorio);
        continue;
      }
      let browser;
      try {
        browser = await chromium.launch(launchOpts);
        const ctxOpts = { ...devices['Pixel 7'], locale: 'pt-PT', storageState: acc.state };
        if (acc.proxy) ctxOpts.proxy = { server: acc.proxy }; // IP dedicado por conta
        const ctx = await browser.newContext(ctxOpts);
        const page = await ctx.newPage();
        await page.route('**/*', (route) => {
          const t = route.request().resourceType();
          if (t === 'font' || t === 'media') return route.abort();
          route.continue();
        });
        page.setDefaultTimeout(9000);
        page.setDefaultNavigationTimeout(20000);

        await page.goto('https://vidanabanda.com/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 25000 });
        await sleep(2500);

        const S = await readState(page);
        entry.estado = S;

        // ── N-m6: se a conta tem PLANO activo do dashboard → rotina dedicada (em vez de1 turno) ──
        const planoActivo = acc.plano && acc.plano.modo && acc.plano.fim && new Date(acc.plano.fim).getTime() > Date.now();
        if (planoActivo && !DRY) {
          entry.recomendacao = `PLANO · ${acc.plano.modo} até ${new Date(acc.plano.fim).toTimeString().slice(0, 5)}`;
          const { executarPlano } = require('./planos');
          const writeProgress = (prog) => {
            entry.plano = prog;
            try { writeStatus([...relatorio, entry]); } catch {}
            saveLastRun(acc.id, entry);
            try {
              const mongoose = require('mongoose');
              if (mongoose.connection.readyState === 1 && acc.id && acc.id.length === 24) {
                require('../backend/models/GameAccount')
                  .findByIdAndUpdate(acc.id, { 'plano.progresso': prog }).exec().catch(() => {});
              }
            } catch {}
          };
          entry.execucao = await executarPlano(page, acc.plano, {
            log: (m) => console.log(`[${acc.name}] ${m}`),
            writeProgress,
            execTurno: (p, l) => execTurno(p, l)
          });
          console.log(`[${acc.name}] PLANO ${acc.plano.modo} → ${entry.execucao.ultimo || 'ok'}`);
        } else {
          const d = decide(S);
          entry.recomendacao = d.acao;
          entry.execucao = (d.exec && !DRY)
            ? await execTurno(page)
            : { ok: null, motivo: DRY ? 'dry-run' : 'acção não executável' };
          console.log(`[${acc.name}] ${d.acao} → ${entry.execucao.motivo}`);
        }
      } catch (e) {
        entry.erro = String(e).slice(0, 300);
        console.error(`[${acc.name}] ERRO: ${entry.erro}`);
      } finally {
        if (browser) await browser.close().catch(() => {});
      }
      relatorio.push(entry);
      writeStatus(relatorio);
      await saveLastRun(acc.id, entry);
      await sleep(4000);
    }
    writeStatus(relatorio);
    return { ok: true, relatorio };
  } finally {
    running = false;
  }
}

function startLoop() {
  console.log(`[estacao] loop a cada ${INTERVAL_MS / 60000} min${DRY ? ' (dry)' : ''}`);
  runCycle().catch((e) => console.error('[estacao] ciclo erro:', e));
  setInterval(() => runCycle().catch(() => {}), INTERVAL_MS);
}

module.exports = { runCycle, startLoop, getAccounts };

if (require.main === module) {
  if (process.env.LOOP === '1') startLoop();
  else runCycle().then((r) => { console.log('OK:', JSON.stringify(r).slice(0, 500)); process.exit(0); });
}
