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
const { executarPlano, lerJ, jogarNegocio, fecharTudo } = require('./planos'); // N-m7: snapshot + rotinas; N-m9: jogar negócio

const INTERVAL_MS = parseInt(process.env.INTERVAL_MS || String(60 * 60 * 1000), 10);
const STATUS_FILE = path.join(__dirname, 'status.json');
const DRY = process.env.GAMEBOT_DRY === '1';
let running = false;

// ── N-m7: FEED de eventos ao vivo + SCREENSHOT do ecrã do jogo (visualizar o que se passa) ──
const feedArr = [];
function pushFeed(s) {
  try {
    const txt = String(s).slice(0, 160);
    if (feedArr[0] && feedArr[0].s === txt) return; // dedupe consecutivo
    feedArr.unshift({ t: new Date().toTimeString().slice(0, 8), s: txt });
    if (feedArr.length > 60) feedArr.pop();
  } catch {}
}
const lastShotAt = {};
async function shotAoVivo(page, slot) {
  try {
    const agora = Date.now();
    if (agora - (lastShotAt[slot] || 0) < 25000) return; // throttle25s
    lastShotAt[slot] = agora;
    const san = String(slot).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'conta';
    await page.screenshot({ path: path.join(__dirname, `ao-vivo-${san}.jpg`), type: 'jpeg', quality: 40 });
  } catch {}
}

// ── N-m12: SCREEN SOB PEDIDO — sessão mini (login → assenta → screenshot) ──
// O dashboard chama POST /accounts/:id/screenshot e depois lê /game/shot?slot=…
async function capturarShot(acc) {
  let browser; let ctx;
  try {
    if (!acc || !acc.state) return { ok: false, motivo: 'sem sessão guardada' };
    browser = await chromium.launch(launchOpts);
    const ctxOpts = { ...devices['Pixel 7'], locale: 'pt-PT', storageState: acc.state, deviceScaleFactor: 1 }; // N-m13: dpr1 =7x menos píxeis p/ o SwiftShader (a cena3D do tycoon nunca compilava a2.625)
    if (acc.proxy) ctxOpts.proxy = { server: acc.proxy };
    ctx = await browser.newContext(ctxOpts);
    const page = await ctx.newPage();
    // N-m14: SEM filtro de rotas — a interceptação atrasava/abortava os .glb.gz do
    // tycoon (os modelos 3D) e as fontes; tudo carrega a full-speed agora
    page.setDefaultTimeout(9000);
    page.setDefaultNavigationTimeout(25000);
    await page.goto('https://vidanabanda.com/', { waitUntil: 'domcontentloaded' });
    await Promise.race([
      page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 45000 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('mundo não abriu (45s)')), 47000)),
    ]);
    // assenta (o render 3D satura o main thread) — até ~14s
    for (let i = 0; i < 7; i++) {
      const p0 = Date.now();
      await Promise.race([page.evaluate(() => 1), new Promise((r) => setTimeout(r, 4000))]);
      if (Date.now() - p0 < 1500) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    await sleep(3000);
    lastShotAt[acc.name] = 0; // força shot novo (sem throttle)
    await shotAoVivo(page, acc.name);
    return { ok: true, motivo: 'screenshot capturado ✓' };
  } catch (e) {
    return { ok: false, motivo: 'screenshot: ' + String(e && e.message || e).slice(0, 140) };
  } finally {
    try { if (ctx) await Promise.race([ctx.close(), new Promise((r) => setTimeout(r, 8000))]); } catch {}
    try { if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 8000))]); } catch {}
  }
}

const launchOpts = { headless: true, args: ['--disable-dev-shm-usage', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] };
if (process.env.CHROMIUM_PATH) launchOpts.executablePath = process.env.CHROMIUM_PATH;

// ── SESSÃO SUPABASE: pré-voo de refresh (o token de acesso vive1h; sem isto o jogo
//    mostra o ecrã de login e o waitForFunction('Kb') morre em45s) ──
const SB_URL = 'https://indxyzbaiqxmawbdushb.supabase.co'; // VNB_ENV_CONFIG.supabase (página do jogo)
const SB_KEY = 'sb_publishable_xsynrkFJhPn2HOalahpClg_iKuIRiWX';

function lerExpiryFromState(st) {
  try {
    const obj = typeof st === 'string' ? JSON.parse(st) : st;
    for (const o of Object.values((obj && obj.origins) || {}))
      for (const it of (o.localStorage || []))
        if (it.name && it.name.endsWith('-auth-token')) {
          const j = JSON.parse(it.value);
          return { key: it.name, exp: (j.expires_at || 0) * 1000, val: j, obj };
        }
  } catch {}
  return null;
}

async function renovarSessao(acc) {
  // devolve { estado: 'válida'|'renovada'|'EXPIRADA', msg }
  try {
    const info = lerExpiryFromState(acc.state);
    if (!info) return { estado: 'EXPIRADA', msg: 'state sem auth-token' };
    const MARGEM = 15 * 60 * 1000; // a ciclo completo pode durar ~15min
    if (info.exp - Date.now() > MARGEM) return { estado: 'válida', msg: `expira ${new Date(info.exp).toISOString().slice(11, 19)}Z` };
    const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SB_KEY },
      body: JSON.stringify({ refresh_token: info.val.refresh_token }),
      signal: AbortSignal.timeout(12000), // NUNCA pendurar o ciclo à espera do Supabase
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const aindaValida = info.exp > Date.now();
      if (aindaValida) return { estado: 'válida', msg: `refresh falhou (${res.status}) mas access ainda válido` };
      return { estado: 'EXPIRADA', msg: `refresh falhou ${res.status} ${txt.slice(0, 90)}` };
    }
    const j = await res.json();
    info.val.access_token = j.access_token;
    info.val.refresh_token = j.refresh_token;
    info.val.expires_at = j.expires_at;
    for (const o of Object.values(info.obj.origins || {}))
      for (const it of (o.localStorage || []))
        if (it.name === info.key) it.value = JSON.stringify(info.val);
    acc.state = info.obj; // o browser já recebe o state novo
    try {
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState === 1 && acc.id && String(acc.id).length === 24) {
        require('../backend/models/GameAccount').findByIdAndUpdate(acc.id, { state: info.obj }).exec().catch(() => {});
      }
    } catch {}
    return { estado: 'renovada', msg: `até ${new Date(j.expires_at * 1000).toISOString().slice(11, 19)}Z` };
  } catch (e) {
    return { estado: 'válida', msg: 'refresh erro ' + String(e).slice(0, 80) }; // segue mesmo — o access pode ainda servir
  }
}

// ── Fonte das contas: Mongo (dashboard) → fallback slots.json ──
let diagGet = ''; // diagnóstico visível no status (não temos consola do servidor)
async function getAccounts() {
  try {
    const mongoose = require('mongoose');
    // pode haver instância de mongoose duplicada (gamebot vs backend) — liga se preciso
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI; // o Render usa MONGODB_URI
    if (mongoose.connection.readyState === 0 && uri) {
      try { await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 }); }
      catch (e) { diagGet = 'connect FAIL=' + String(e && e.message || e).slice(0, 90); }
    }
    diagGet = (diagGet ? diagGet + ' ' : '') + 'readyState=' + mongoose.connection.readyState;
    if (mongoose.connection.readyState === 1) {
      const GameAccount = require('../backend/models/GameAccount');
      const docs = await Promise.race([
        GameAccount.find({ enabled: true }).sort({ createdAt: 1 }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('find timeout12s')), 12000)),
      ]);
      diagGet += ' docs=' + docs.length;
      if (docs.length) return docs.map((d) => ({
        id: String(d._id), name: d.name, state: d.state,
        proxy: d.proxy || '',      // IP próprio da conta (N-m6) — ctxOpts.proxy
        email: d.email || '',
        plano: d.plano || null,    // plano activo do dashboard {modo, duracaoMin, fim, ...}
        jogarEmpresa: !!d.jogarEmpresa, // N-m9: pedido "jogar negócio" vindo do dashboard
        jogarNome: d.jogarNome || '',   // N-m9: negócio alvo (ex.: "Fresquinha")
        tarefa: d.tarefa || null,       // N-m10: tarefa imediata do dashboard (prémio/negócio/app)
        config: d.config || null        // N-m12: centro de definições (ordem/tempo/limites)
      }));
    }
  } catch (e) { diagGet += ' ERRO=' + String(e && e.message || e).slice(0, 140); }
  const slotsPath = path.join(__dirname, 'slots.json');
  if (fs.existsSync(slotsPath)) {
    try { pushFeed(`[estacao] MONGO indisponível → fallback slots.json · ${diagGet}`); } catch (e) {}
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
  try { fs.writeFileSync(STATUS_FILE, JSON.stringify({ quando: new Date().toISOString(), dry: DRY, feed: feedArr, slots: all }, null, 1)); } catch {}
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
  return await Promise.race([
    (async () => {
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
    })(),
    new Promise((r) => setTimeout(() => r({ kb: '?' }), 20000)),
  ]) || { kb: '?' };
}

// ── Motor de decisão P0→P5 ──
// J = snapshot lerJ (energia/fome/stress/kumbu reais) — a Perfil actual já não
// mostra "Turnos: X/Y" (só "Turnos feitos"), por isso decide-se pelo estado real.
function decide(S, J, emp, th, cfg) {
  const on = (id) => {
    if (!cfg || !Array.isArray(cfg.acoes) || !cfg.acoes.length) return true;
    const a = cfg.acoes.find((x) => x.id === id);
    return !a || a.on !== false;
  };
  const lim = (cfg && cfg.limites) || LIMITES_PADRAO;
  if (S.fome) return { acao: `COMER · overlay de fome no ecrã (fome ${J && J.fome != null ? J.fome : '?'}) — comer já`, exec: 'comer' };
  const premiosNota = S.premios > 0 ? ` · +${S.premios} prémio(s) p/ recolher` : '';
  const erg = (S.energia !== null && S.energia !== undefined) ? S.energia : (J && typeof J.energia === 'number' ? J.energia : null);
  const fome = J && typeof J.fome === 'number' ? J.fome : null;
  const stress = J && typeof J.stress === 'number' ? J.stress : null;
  const suj = J && typeof J.sujidade === 'number' ? J.sujidade : null;
  // P0 — o jogo bloqueia a caminhada com fome/energia <25 (provado)
  if (fome !== null && fome < lim.fome) return { acao: `COMER · automático — fome ${fome} < ${lim.fome}${premiosNota}`, exec: 'comer' };
  if (erg !== null && erg < lim.energia) return { acao: `DORMIR · automático — energia ${erg}/100${premiosNota}`, exec: 'dormir' };
  if (S.energia !== null && S.energia < 30) return { acao: `DORMIR · automático — energia ${S.energia}/100${premiosNota}`, exec: 'dormir' };
  // P1 — ESTABILIZAR: stress≥80 (rende menos; 95=burnout) ou sujidade≥70 → recuperação
  if ((stress !== null && stress >= lim.stressRecuperar) || (suj !== null && suj >= lim.sujidade)) {
    return { acao: `RECUPERAÇÃO · stress ${stress ?? '?'} (≥${lim.stressRecuperar}) · sujidade ${suj ?? '?'} (≥${lim.sujidade}) — pela ordem do dashboard${premiosNota}`, exec: 'recuperar' };
  }
  // P2 — promoção quando o painel diz "Chega para pedir"
  if (S.promoPronta && S.faltam === 0) return { acao: `PROMOÇÃO · pedir ao chefe${premiosNota}`, exec: 'promocao' };
  // tarefas do dia: "Fazer 2 turnos" pendente? → turno primeiro (rápido, dá o bónus +5.000 Kb +1 rep)
  const turnoTarefaPend = !!(th && Array.isArray(th.lista) && th.lista.some((x) => /turno/i.test(String(x.t || '')) && !x.ok));
  const pode = erg !== null && erg >= lim.energia && (fome === null || fome >= lim.fome) && (stress === null || stress < lim.stressMax);
  const [t, tm] = String(S.turnos).split('/').map(Number);
  const temXY = !Number.isNaN(t) && !Number.isNaN(tm);
  if (turnoTarefaPend && pode) return { acao: `TURNO · tarefa do dia "2 turnos" por fazer${premiosNota}`, exec: true };
  // P3 — EMPRESAS JOGÁVEIS antes do resto: meta diária do tycoon (+25%) por bater
  if (on('empresa') && emp && Array.isArray(emp.negocios)) {
    // N-m14: (a) nunca-jogado conta (tycoonHoje/tycoonMax = null → JOGAR DO ZERO ✓);
    // (b) prioridade a quem nunca jogou ("aprender do zero"), depois quem falta bater o limite
    // N-m14h: FOCO do utilizador — enquanto o foco tiver por jogar (do-zero ou
    // abaixo do limite), é ele que joga; quando bater o limite, segue a ordem normal
    const focoNome = String((cfg && cfg.focoTycoon) || '').trim();
    const candidatos0 = emp.negocios.filter((n) => {
      if (!n.jogavel || !n.gerir) return false;
      const th = n.gerir.tycoonHoje, tm = n.gerir.tycoonMax;
      if (th == null && tm == null) return true;                       // do zero
      if (th != null && tm != null) return Number(th) < Number(tm);    // falta bater o limite
      return false;
    });
    let candidatos = candidatos0;
    if (focoNome) {
      const noFoco = candidatos0.find((n) => n.nome === focoNome || String(n.nome).includes(focoNome));
      if (noFoco) candidatos = [noFoco, ...candidatos0.filter((n) => n !== noFoco)];
    }
    candidatos.sort((a, b) => {
      const az = (a.gerir.tycoonHoje == null) ? 0 : 1, bz = (b.gerir.tycoonHoje == null) ? 0 : 1;
      return az - bz;                                                  // do-zero primeiro
    });
    const pend = candidatos[0];
    if (pend) {
      const th = pend.gerir.tycoonHoje, tm = pend.gerir.tycoonMax;
      const rot = (th == null) ? 'do zero (nunca jogou)' : `tycoon hoje ${th}% / ${tm}%`;
      return { acao: `EMPRESA · jogar "${pend.nome}" — ${rot}${premiosNota}`, exec: 'empresa-jogar', alvo: pend.nome, minutos: Number(pend.minutos) || 0 };
    }
  }
  // P4 — turnos (erg≥25 · fome≥25 · stress<95)
  if (on('turno') && temXY && t < tm && pode) return { acao: `TURNO · trabalhar (${S.turnos} hoje)${premiosNota}`, exec: true };
  if (!temXY) {
    if (pode) return { acao: `TURNO · trabalhar (energia ${erg} · fome ${fome} · stress ${stress})${premiosNota}`, exec: true };
    if (stress !== null && stress >= lim.stressMax) return { acao: `RECUPERAÇÃO · burnout stress ${stress}${premiosNota}`, exec: 'recuperar' };
    return { acao: `NADA · sem condições para turno${premiosNota}`, exec: false };
  }
  // P5 — tarefas do dia (ligar + pedir + turno) quando não há turno disponível
  if (S.hoje !== '?' && S.hoje !== '3/3') return { acao: `TAREFAS DO DIA (${S.hoje}) — ligar, pedir e turno${premiosNota}`, exec: 'tarefas-dia' };
  return { acao: `NADA · dia completo / sem turno disponível${premiosNota}`, exec: false };
}

// ── N-m9: lê OS TEUS NEGÓCIOS (Telemóvel → Empresas) — caixa/fecho de cada negócio ──
async function lerEmpresas(page) {
  const click = jsClick(page);
  const t0 = async () => {
    try {
      const t = await Promise.race([
        page.evaluate(() => document.body.innerText),
        new Promise((r) => setTimeout(() => r(''), 15000)),
      ]);
      return String(t || '').replace(/\n{2,}/g, '\n').trim();
    } catch { return ''; }
  };
  const fechar = async () => { await fecharTudo(page); }; // até ver 'Mapa' = mundo
  await fecharTudo(page); // o readState deixa Perfil/telefone abertos → volta ao mundo primeiro
  if (!await click('Telemóvel')) return { erro: 'sem-telemovel', t: (await t0()).slice(0, 140) };
  await sleep(2000);
  if (!await click('Empresas')) { await click('Fechar o telemóvel'); return { erro: 'sem-empresas' }; }
  // ecrã pesado (3+ negócios + lista grande) → espera activa pela secção
  let t = '';
  for (let i = 0; i < 9; i++) {
    await sleep(1200);
    t = await t0();
    if (t.includes('OS TEUS NEGÓCIOS')) break;
  }
  if (/noutro aparelho/.test(t)) { await fecharTudo(page); return { bloqueado: true, negocios: [] }; }
  const sec = t.split('OS TEUS NEGÓCIOS')[1];
  if (!sec) { await fechar(); return { negocios: [], diag: { seccao: false, tam: t.length } }; }
  const bloco = sec.split(/Abrir um negócio|NEGÓCIOS DE LUANDA/)[0];
  const negocios = [];
  // cartão: Título\nNome do negócio\n(Último fecho: X Kb\n)?Caixa X Kb · Gerir ›
  const re = /([^\n]+)\n([^\n]+)\n(?:Último fecho: ([^\n]+)\n)?Caixa ([^\n·]+?)(?:\s*·\s*Gerir|$)/gm;
  let m;
  while ((m = re.exec(bloco))) {
    negocios.push({ titulo: m[1].trim(), nome: m[2].trim(), ultimoFecho: (m[3] || '').trim(), caixa: m[4].trim() });
  }

  // ── N-m9: tipo REAL do negócio — FONTES AUTORITATIVAS ──
  //1) Supabase REST (a tabela empresas do jogo) — tipo/tamanho/bairro exactos;
  //2) fallback: flag «Jogar» do cartão (só cantina/discoteca/salão/loja têm minijogo)
  let restInfo = null;
  try {
    const rows = await Promise.race([page.evaluate(async () => {
      try {
        const k = Object.keys(localStorage).find(x => x.startsWith('sb-') && x.includes('auth-token'));
        const ses = k ? JSON.parse(localStorage.getItem(k)) : null;
        const uid = ses && ses.user && ses.user.id;
        if (!uid) return null;
        //1) melhor: o próprio cliente sb do jogo (já tem anon key + auth)
        if (typeof sb !== 'undefined' && sb) {
          const { data, error } = await sb.from('empresas').select('id,nome,tipo,bairro,caixa,tamanho,matriz').eq('dono', uid).eq('falida', false);
          return error ? null : data;
        }
        //2) fallback: REST direto com a publishable key do VNB_ENV_CONFIG
        const cfg = (window.VNB_ENV_CONFIG || {}).supabase;
        if (!cfg || !ses.access_token) return null;
        const r = await fetch(`${cfg.url}/rest/v1/empresas?select=id,nome,tipo,bairro,caixa,tamanho,matriz&dono=eq.${uid}&falida=eq.false`, {
          headers: { apikey: cfg.key, Authorization: 'Bearer ' + ses.access_token },
        });
        if (!r.ok) return null;
        return await r.json();
      } catch (e) { return null; }
    }), new Promise((r) => setTimeout(() => r(null), 15000))]);
    const TY = ['cantina', 'discoteca', 'salao', 'loja'];
    restInfo = Array.isArray(rows) ? `${rows.length} linha(s)` : 'falhou';
    if (Array.isArray(rows) && rows.length) {
      for (const neg of negocios) {
        const row = rows.find(x => x.nome && neg.nome && x.nome.localeCompare(neg.nome, 'pt', { sensitivity: 'base' }) === 0);
        if (row) {
          neg.tipo = row.tipo || null;
          neg.tamanho = row.tamanho || null;
          neg.bairro = row.bairro || null;
          neg.matriz = !!row.matriz;
          neg.jogavel = TY.includes(row.tipo);
        }
      }
    }
    // fallback final: presença do botão «Jogar» no cartão
    try {
      const flags = await page.evaluate(() => {
        const nrm = (s) => (s || '').replace(/\s+/g, ' ').trim();
        return [...document.querySelectorAll('[data-e]')].filter(e => e.offsetParent !== null).map(r => ({
          nome: nrm((r.querySelector('.lbl > span') || {}).innerText || '').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, ''),
          jogavel: /\bJogar\b/.test(nrm(r.innerText)),
        }));
      });
      for (const neg of negocios) {
        if (neg.jogavel === undefined) {
          const f = flags.find(x => x.nome && neg.nome && x.nome.localeCompare(neg.nome, 'pt', { sensitivity: 'base' }) === 0);
          if (f) neg.jogavel = f.jogavel;
        }
      }
    } catch (e) {}
  } catch (e) { /* sem tipo — o dashboard mostra o tamanho */ }

  // ── GERIR de CADA negócio (lucro/dia, máximo, fama, filiais, tycoon…) ──
  const lerGerir = async () => {
    const g = String(await page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\n{2,}/g, '\n');
    const g1 = (re) => { const x = g.match(re); return x ? x[1].trim() : null; };
    return {
      proximoFecho: g1(/Próximo fecho: ([^\n]+)/),
      ultimoFechoData: g1(/Último fecho \([^)]*\) · ([^:\n]+):/),
      ultimoFechoValor: g1(/Último fecho \([^)]*\) · [^:\n]+: ([\d.,]+) Kb/),
      maxVendasDia: g1(/Máximo de vendas por dia \(todas as tuas empresas\): ([\d.,]+) Kb/),
      contasSábado: g1(/estimativa\n([\d.,]+) Kb/),
      fama: g1(/Fama (\d+)\/\d+/),
      famaMax: g1(/Fama \d+\/(\d+)/),
      tycoonHoje: g1(/Tycoon hoje: \+(\d+)%/),
      tycoonMax: g1(/Tycoon hoje: \+\d+% de (\d+)%/),
      filiais: g1(/FILIAIS (\d+)\/\d+/),
      filiaisMax: g1(/FILIAIS \d+\/(\d+)/),
      vaga: g1(/Vaga: ([\d.,]+) Kb\/turno/),
      precoFilial: g1(/para abrir uma filial\n([\d.,]+) Kb/),
      precoLoja: g1(/Crescer para loja · ([\d.,]+) Kb/),
      temGerador: !g.includes('Comprar gerador'),
      temGerente: !g.includes('Contratar gerente'),
      temSeguranca: !g.includes('Contratar segurança'),
    };
  };
  const voltarLista = async () => {
    const voltou = await page.evaluate(() => {
      const n = (s2) => (s2 || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && n(e.innerText) === '\u2039 Empresas' && n(e.innerText).length < 20)[0];
      if (el) { (el.closest('button') || el).click(); return true; } return false;
    });
    await sleep(1600);
    if (!(await t0()).includes('OS TEUS NEGÓCIOS')) {
      await fecharTudo(page);
      if (await click('Telemóvel')) { await sleep(1800); await click('Empresas'); await sleep(2400); }
    }
  };
  for (let i = 0; i < negocios.length; i++) {
    // espera activa: o «Gerir ›» do cartão i (POR CARTÃO [data-e], não por elemento solto)
    let abriu = false;
    for (let att = 0; att < 3 && !abriu; att++) {
      abriu = await page.evaluate((idx) => {
        const n = (s2) => (s2 || '').replace(/\s+/g, ' ').trim();
        const cards = [...document.querySelectorAll('[data-e]')].filter(e => e.offsetParent !== null);
        const card = cards[idx];
        if (card) {
          const g = [...card.querySelectorAll('button, a, [role=button], div, span')]
            .find(e => e.offsetParent !== null && /Gerir\s*›/.test(n(e.innerText)) && n(e.innerText).length < 60);
          if (g) { (g.closest('button') || g).click(); return true; }
        }
        // fallback: elemento solto ordenado por posição vertical
        const els = [...document.querySelectorAll('button, a, [role=button], div, span')]
          .filter(e => e.offsetParent !== null && /Gerir\s*›/.test(n(e.innerText)) && n(e.innerText).length < 60);
        els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        const el = els[idx];
        if (el) { (el.closest('button') || el).click(); return true; } return false;
      }, i);
      if (!abriu) await sleep(1300);
    }
    await sleep(2700);
    if (abriu) {
      negocios[i].gerir = await lerGerir();
      await voltarLista();
    }
  }

  // ── ABRIR UM NEGÓCIO: os10 tipos criáveis + preços (não mostram lucro) ──
  const tipos = [];
  const diagTipos = {};
  // garante a lista visível (o ecrã pode ter ficado em branco a sair do Gerir)
  const temLista = async () => (await t0()).includes('OS TEUS NEGÓCIOS');
  if (!(await temLista())) {
    await Promise.race([fecharTudo(page).catch(() => {}), new Promise((r) => setTimeout(r, 20000))]);
    if (await click('Telemóvel')) { await sleep(1800); await click('Empresas'); }
    for (let i = 0; i < 14 && !(await temLista()); i++) {
      // erro transitório do jogo → "Tentar novamente" e segue à espera
      const tt = await t0();
      if (tt.includes('Não foi possível') && tt.includes('Tentar novamente')) {
        await page.evaluate(() => {
          const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
          const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Tentar novamente')[0];
          if (el) { el.click(); return true; } return false;
        }).catch(() => {});
      }
      await sleep(1500);
    }
  }
  const txtAgora = await t0(); // leitura FRESCA (o diag antigo usava o texto do início)
  diagTipos.naListaAntes = txtAgora.includes('Abrir um negócio');
  diagTipos.seccao = txtAgora.includes('OS TEUS NEGÓCIOS');
  diagTipos.tam = txtAgora.length;
  // espera activa: a lista pesada demora a pôr o botão «Abrir um negócio»
  let abriuAbrir = false;
  for (let i = 0; i < 5 && !abriuAbrir; i++) {
    abriuAbrir = await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      // o botão é por vezes só «＋» (sem o rótulo "Abrir um negócio")
      const cands = [...document.querySelectorAll('button, a, [role=button], div, span')]
        .filter(e => e.offsetParent !== null && n(e.innerText).length < 90 &&
          (n(e.innerText).includes('Abrir um negócio') || n(e.innerText) === '＋' || n(e.innerText) === '+'));
      cands.sort((a, b) => {
        const la = n(a.innerText).includes('Abrir um negócio') ? 0 : 1;
        const lb = n(b.innerText).includes('Abrir um negócio') ? 0 : 1;
        return la - lb || n(a.innerText).length - n(b.innerText).length;
      });
      const el = cands[0];
      if (el) { (el.closest('button') || el).click(); return true; } return false;
    });
    if (!abriuAbrir) await sleep(1400);
  }
  await sleep(2500);
  if (abriuAbrir) {
    const at = String(await page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\n{2,}/g, '\n');
    const secA = at.split('Tipo')[1];
    if (secA) {
      const blocoA = secA.split(/\nNome\n/)[0];
      const reT = /([^\n]+?) · ([\d.,]+) Kb(?: · precisa de ([^\n]+))?/g;
      let mt;
      while ((mt = reT.exec(blocoA))) {
        tipos.push({ nome: mt[1].trim(), preco: mt[2].trim(), prereq: (mt[3] || '').trim() || null });
      }
    }
    await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
    await sleep(900);
  }
  diagTipos.abriu = abriuAbrir;

  await fechar();
  diagTipos.rest = restInfo;
  return { negocios, tipos, diag: diagTipos, quando: new Date().toISOString() };
}

// ── ÚNICA acção automática testada: TURNO ──
async function execTurno(page, log) {
  return await Promise.race([
    (async () => {
  const say = log || ((s) => console.log('[turno] ' + s));
  const tem = async (t) => page.evaluate((t) => document.body.innerText.includes(t), t);
  const jsClick = (t) => page.evaluate((t) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const all = [...document.querySelectorAll('button, a, [role=button], div, span')].filter((e) => e.offsetParent !== null);
    let best = null;
    for (const e of all) if (norm(e.innerText) === t) best = e;
    if (!best) for (const e of all) { const x = norm(e.innerText); if (x.startsWith(t) && x.length <= t.length + 70) best = e; }
    if (best) { best.click(); return true; } return false;
  }, t);
  const voltar = async () => { await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); await sleep(1000); };
  const lerTurno = () => page.evaluate(() => (typeof J !== 'undefined' && J && J.turno_em_curso) ? J.turno_em_curso.fim : null);
  const lerKumbu = () => page.evaluate(() => (typeof J !== 'undefined' && J) ? J.kumbu : null);

  const kumbuA = await lerKumbu();

  // ── ENTRADA1: Perfil (o readState deixa o Perfil aberto) → 'Trabalhar' directo — sem grelha ──
  await sleep(400);
  let iniciou = false;
  if (await tem('Desempenho') && await tem('Trabalhar')) {
    // N-k: promoção pronta? (Perfil mostra "Chega para pedir") → pedir ANTES do turno
    if (await tem('Chega para pedir')) {
      const pediu = await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const alvos = [...document.querySelectorAll('button, a, [role=button]')]
          .filter(e => e.offsetParent !== null && /Pedir (promoção|novo cargo|cargo|Júnior)/i.test(n(e.innerText)) && n(e.innerText).length < 60);
        if (alvos.length) { alvos[0].click(); return n(alvos[0].innerText).slice(0, 40); }
        return null;
      });
      if (pediu) {
        say('promoção: botão "' + pediu + '" clicado');
        await sleep(3000);
        for (const x of ['Sim', 'Confirmar']) { if (await tem(x)) { await jsClick(x); await sleep(2500); break; } }
        say('promoção: pedida — confirmar no Perfil no próximo ciclo');
      } else {
        say('promoção: "Chega para pedir" visível mas botão não encontrado');
      }
    }
    iniciou = await jsClick('Trabalhar');
    if (iniciou) say('turno: Trabalhar (Perfil) clicado — a caminhar…');
  }

  // ── ENTRADA2 (fallback): Telemóvel → Vagas → Trabalhar (fluxo vida-auto) ──
  if (!iniciou) {
    await voltar(); // sai de folhas antigas
    if (await tem('Fechar o telemóvel')) { await jsClick('Fechar o telemóvel'); await sleep(1500); }
    if (await tem('demasiada fome para trabalhar')) return { ok: false, motivo: 'fome — come primeiro' };
    if (!await tem('Vagas')) {
      await jsClick('Telemóvel');
      // a grelha pode demorar — espera 'Vagas' até10s; se não, o telemóvel reabriu na última app → fecha e reabre
      let grelha = false;
      for (let i = 0; i < 10; i++) { if (await tem('Vagas')) { grelha = true; break; } await sleep(1000); }
      if (!grelha) {
        if (await tem('Fechar o telemóvel')) { await jsClick('Fechar o telemóvel'); await sleep(1200); }
        await jsClick('Telemóvel');
        for (let i = 0; i < 8; i++) { if (await tem('Vagas')) { grelha = true; break; } await sleep(1000); }
      }
      if (!grelha) return { ok: false, motivo: 'grelha do telemóvel sem Vagas (2 tentativas)' };
    }
    if (!await jsClick('Vagas')) return { ok: false, motivo: 'app Vagas não encontrada' };
    await sleep(3000);
    if (!await tem('Trabalhas aqui')) return { ok: false, motivo: 'Vagas não abriu (sem Trabalhas aqui)' };
    if (!await jsClick('Trabalhar')) return { ok: false, motivo: 'botão Trabalhar não encontrado em Vagas' };
    say('turno: Trabalhar (Vagas) clicado — a caminhar até ao emprego…');
  }

  // a caminhada demora → espera 'Começar um turno?' (Sim) e/ou j.turno activo até240s
  let fimTurno = null;
  const iniDeadline = Date.now() + 240000;
  while (Date.now() < iniDeadline && !fimTurno) {
    if (await tem('demasiada fome para trabalhar')) { await voltar(); return { ok: false, motivo: 'fome — bloqueou a caminhada' }; }
    if (await tem('Começar um turno')) { await jsClick('Sim'); await sleep(1500); }
    fimTurno = await lerTurno();
    if (!fimTurno) await sleep(2500);
  }
  if (!fimTurno) { await voltar(); return { ok: false, motivo: 'turno não iniciou em240s (caminhada/dialogo)' }; }
  say('turno: INICIADO (fim ' + fimTurno + ')');

  // espera o turno terminar
  const espera = Math.max(0, Date.parse(fimTurno) - Date.now()) + 10000;
  await sleep(Math.min(espera, 155000));

  // receber: 'Receber turno'/'Receber'/'Concluir' ou já sem turno — clique com verificação
  // (o card real mostra "Turno concluído / Receber turno" → exact-match não serve; usa includes)
  const clicarBtn = (x) => page.evaluate((x) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const cands = [...document.querySelectorAll('button, a, [role=button], div, span')]
      .filter(e => e.offsetParent !== null && norm(e.innerText).includes(x) && norm(e.innerText).length <= x.length + 60);
    cands.sort((a, b) => norm(a.innerText).length - norm(b.innerText).length);
    if (cands.length) { cands[0].click(); return true; }
    return false;
  }, x);
  let rec = null;
  const recDeadline = Date.now() + 60000;
  while (Date.now() < recDeadline && !rec) {
    for (const x of ['Receber turno', 'Receber', 'Concluir']) {
      if (await tem(x) && await clicarBtn(x)) { rec = x; break; }
    }
    if (!rec) {
      const ainda = await lerTurno();
      if (!ainda) { rec = 'ja-recebido'; break; }
      await sleep(2000);
    }
  }
  if (!rec) { await voltar(); return { ok: false, motivo: 'sem Receber turno em60s' }; }
  await sleep(3500);
  for (const x of ['Sim', 'Confirmar']) { if (await tem(x)) { await clicarBtn(x); await sleep(2500); break; } }
  await sleep(2000);
  // se o card "Turno concluído / Receber turno" ainda lá está → o clique falhou; repete até3×
  for (let i = 0; i < 3; i++) {
    const kumbuNow = await lerKumbu();
    if (kumbuNow != null && kumbuA != null && kumbuNow > kumbuA) break;
    if (!await tem('Receber turno') && !await tem('Turno concluído')) break;
    say('turno: card ainda visível — repete receber (' + (i + 1) + ')');
    await clicarBtn('Receber turno');
    await sleep(3000);
    for (const x of ['Sim', 'Confirmar']) { if (await tem(x)) { await clicarBtn(x); await sleep(2500); break; } }
    await sleep(1500);
  }
  const kumbuF = await lerKumbu();
  await voltar();
  const delta = (kumbuF != null && kumbuA != null) ? Math.round(kumbuF - kumbuA) : null;
  const okDinheiro = delta != null && delta > 0;
  say(`turno: RECEBEU (${rec}) kumbu ${kumbuA}→${kumbuF}${delta != null ? ' (Δ' + delta + ')' : ''}`);
  if (!okDinheiro && delta === 0) return { ok: false, motivo: 'recebido mas Δ0 (card não confirmou) — retry' };
  return { ok: true, motivo: 'turno recebido (' + rec + ')', caiu: kumbuF, delta };
    })(),
    new Promise((r) => setTimeout(() => r({ ok: false, motivo: 'timeout: turno >8min (renderer?)' }), 480000)),
  ]);
}

// ── Ciclo principal ──
// ═════════ N-m10 — TAREFAS DO DASHBOARD: prémios · negócio · app ═════════
// prémios: CAMADA DE DADOS (globals do jogo) — sem UI, funciona com ui2 ou clássico
async function lerPremios(page) {
  const r = await Promise.race([
    page.evaluate(async () => {
      const out = [];
      try { if ((typeof obj === 'undefined' || !obj) && typeof carregarObjetivos === 'function') await carregarObjetivos(); } catch {}
      try { if ((typeof dia === 'undefined' || !dia) && typeof carregarDiario === 'function') await carregarDiario(); } catch {}
      try {
        if (typeof dia !== 'undefined' && dia) {
          if (dia.bau) out.push({ id: 'bau', aba: 'diario', nome: 'Baú do dia', desc: `+${(dia.premio && dia.premio.kz) || 0} Kb${dia.premio && dia.premio.ouro ? ` · 🏆 +${dia.premio.ouro} Ouro` : ''}` });
          if (dia.roda) out.push({ id: 'roda', aba: 'diario', nome: 'Roda grátis', desc: '🎡 Rodar — prémio do dia' });
        }
      } catch {}
      try {
        if (typeof obj !== 'undefined' && obj) {
          const h = obj.hoje, rec = (h && h.recolhidas) || [];
          ((h && h.lista) || []).forEach((t, i) => { if (t.feito >= t.n && !rec.includes(i)) out.push({ id: `tarefa:${i}`, aba: 'hoje', nome: t.t, desc: '🎁 Prémio da tarefa do dia' }); });
          if (h && !h.bonus && rec.length === h.lista.length) out.push({ id: 'bonus', aba: 'hoje', nome: 'Bónus do dia', desc: '5.000 Kb + 1 reputação' });
          (obj.marcos || []).forEach(m => { if (m.feito && !m.recolhido) out.push({ id: `marco:${m.i}`, aba: 'ambicao', nome: m.texto || `Marco ${m.i}`, desc: `Prémio: ${m.premio}` }); });
          (obj.conquistas || []).forEach(c => { if (c.tem && !c.recolhida) out.push({ id: `conquista:${c.id}`, aba: 'conquistas', nome: c.nome || 'Conquista', desc: `🏆 ${c.descricao || ''}`.trim() }); });
        }
      } catch {}
      let hoje = null;
      try {
        if (typeof obj !== 'undefined' && obj && obj.hoje) {
          const h = obj.hoje, rec = h.recolhidas || [];
          hoje = {
            feitas: (h.lista || []).filter(t => t.feito >= t.n).length,
            total: (h.lista || []).length,
            bonus: !!h.bonus,
            lista: (h.lista || []).map((t, i) => ({ t: t.t, e: t.e || '', feito: t.feito || 0, n: t.n || 1, ok: t.feito >= t.n, rec: rec.includes(i) })),
          };
        }
      } catch {}
      return { premios: out, hoje };
    }),
    new Promise((res) => setTimeout(() => res({ premios: [], hoje: null }), 25000)),
  ]);
  return r && Array.isArray(r.premios) ? r : { premios: [], hoje: null };
}

// um prémio — o jogo aceita pela camada de dados: acao('diario_bau'|'diario_roda'|'recolher')
async function recolherUmPremio(page, id) {
  const r = await Promise.race([
    page.evaluate(async (id) => {
      try {
        if (typeof acao !== 'function') return { ok: false, msg: 'acao() indisponível' };
        const k = id.indexOf(':');
        const tipo = k === -1 ? id : id.slice(0, k);
        const arg = k === -1 ? null : id.slice(k + 1);
        let r = false;
        if (tipo === 'bau') r = await acao('diario_bau');
        else if (tipo === 'roda') r = await acao('diario_roda', {}, { silencio: true });
        else if (tipo === 'bonus') r = await acao('recolher', { p_tipo: 'bonus', p_i: null, p_id: null });
        else if (tipo === 'tarefa') r = await acao('recolher', { p_tipo: 'tarefa', p_i: +arg, p_id: null });
        else if (tipo === 'marco') r = await acao('recolher', { p_tipo: 'marco', p_i: +arg, p_id: null });
        else if (tipo === 'conquista') r = await acao('recolher', { p_tipo: 'conquista', p_i: null, p_id: arg });
        else return { ok: false, msg: `prémio desconhecido "${id}"` };
        try { if (typeof carregarObjetivos === 'function') await carregarObjetivos(); } catch {}
        try { if (typeof carregarDiario === 'function') await carregarDiario(); } catch {}
        try { if (typeof atualizarPontoTel === 'function') atualizarPontoTel(); } catch {}
        return { ok: !!r, msg: r ? `🎁 recolhido: ${id}` : `servidor recusou: ${id}` };
      } catch (e) { return { ok: false, msg: `erro ${id}: ${String(e).slice(0, 120)}` }; }
    }, id),
    new Promise((res) => setTimeout(() => res({ ok: false, msg: `timeout ao recolher ${id}` }), 30000)),
  ]);
  return r && typeof r.ok === 'boolean' ? r : { ok: false, msg: 'sem resposta do jogo' };
}

// telemóvel: apps + badges + avisos/mensagens (tudo globals — sem abrir UI)
async function lerTelemovel(page) {
  const r = await Promise.race([
    page.evaluate(async () => {
      const apps = [];
      try {
        for (const a of ((typeof APPS !== 'undefined' && APPS) || [])) {
          try {
            if (a.admin && !(typeof J !== 'undefined' && J && (J.admin || J.moderador))) continue;
            if (a.soAdmin && !(typeof J !== 'undefined' && J && J.admin)) continue;
            if (a.campanha) continue;
            if (a.teste && !window.VEL_TESTE) continue;
            if (a.revenda && !(typeof D !== 'undefined' && D && D.revenda && D.revenda.revendedor)) continue;
            let badge = 0;
            badge = a.id === 'passe-temporada' ? (typeof passePorRecolher === 'function' ? passePorRecolher() : 0)
              : a.id === 'social' ? (typeof pedidosPendentes !== 'undefined' ? (pedidosPendentes || []).length : 0)
              : a.id === 'noticias' ? (typeof naoLidas === 'function' ? naoLidas() : 0)
              : a.id === 'canal' ? (typeof canalNaoLidos === 'function' ? canalNaoLidos() : 0)
              : a.id === 'mensagens' ? (typeof smsNovas !== 'undefined' ? smsNovas : 0)
              : a.id === 'justica' ? (typeof J !== 'undefined' && J && J.detencao ? 1 : 0)
              : a.id === 'objetivos' ? (typeof premiosPorRecolher === 'function' ? premiosPorRecolher() : 0)
              : 0;
            apps.push({ id: a.id, nome: a.n, e: a.e || '', badge });
          } catch {}
        }
      } catch {}
      const avisos = { sms: 0, noticias: 0, canal: 0, social: 0, dm: 0, premios: 0, detencao: false, smsLista: [], eventos: [] };
      try { if (typeof smsLista !== 'undefined' && !smsLista.length && typeof carregarSms === 'function') await carregarSms(); } catch {}
      try { avisos.sms = typeof smsNovas !== 'undefined' ? smsNovas : 0; } catch {}
      try { avisos.noticias = typeof naoLidas === 'function' ? naoLidas() : 0; } catch {}
      try { avisos.canal = typeof canalNaoLidos === 'function' ? canalNaoLidos() : 0; } catch {}
      try { avisos.social = typeof pedidosPendentes !== 'undefined' ? (pedidosPendentes || []).length : 0; } catch {}
      try { avisos.dm = typeof dmNaoLidas !== 'undefined' ? dmNaoLidas : 0; } catch {}
      try { avisos.premios = typeof premiosPorRecolher === 'function' ? premiosPorRecolher() : 0; } catch {}
      try { avisos.detencao = !!(typeof J !== 'undefined' && J && J.detencao); } catch {}
      try {
        if (typeof smsLista !== 'undefined' && Array.isArray(smsLista)) {
          avisos.smsLista = smsLista.slice(0, 40).slice(-6).reverse().map(s => ({ de: s.remetente || '?', txt: String(s.texto || '').slice(0, 160), novo: s.estado === 'novo', valor: s.valor || null }));
        }
      } catch {}
      try {
        if (typeof eventos !== 'undefined' && Array.isArray(eventos)) {
          avisos.eventos = eventos.slice(0, 8).map(e => ({ txt: String(e.texto || '').slice(0, 180), tipo: e.tipo || '', q: e.criado_em || '' }));
        }
      } catch {}
      return { apps, avisos };
    }),
    new Promise((res) => setTimeout(() => res({ apps: [], avisos: {} }), 18000)),
  ]);
  return r && Array.isArray(r.apps) ? r : { apps: [], avisos: {} };
}

// recolher o LUCRO de UM negócio — CAMADA DE DADOS (como os prémios): REST → id → rpc máximo → acao('gerir_empresa')
// (o botão do jogo faz exactamente isto: gerir('levantar', v) → acao('gerir_empresa', {p_id, p_acao:'levantar', p_valor}))
async function recolherNegocio(page, nomeAlvo, log) {
  const r = await Promise.race([
    page.evaluate(async (nome) => {
      try {
        if (typeof acao !== 'function') return { ok: false, msg: 'acao() indisponível' };
        if (typeof sb === 'undefined' || !sb) return { ok: false, msg: 'sb indisponível' };
        const k = Object.keys(localStorage).find(x => x.startsWith('sb-') && x.includes('auth-token'));
        const ses = k ? JSON.parse(localStorage.getItem(k)) : null;
        const uid = ses && ses.user && ses.user.id;
        if (!uid) return { ok: false, msg: 'sem sessão' };
        const q = await sb.from('empresas').select('id,nome,caixa').eq('dono', uid).eq('falida', false);
        if (q.error || !q.data) return { ok: false, msg: 'REST das empresas falhou' };
        const norm = (s) => String(s || '').trim().toLowerCase();
        const alvo = norm(nome);
        const row = q.data.find(x => norm(x.nome) === alvo) || q.data.find(x => norm(x.nome).includes(alvo) || alvo.includes(norm(x.nome)));
        if (!row) return { ok: false, msg: `"${nome}" fora do REST (${q.data.length} negócio(s))` };
        // máximo levantável (o jogo reserva o dinheiro dos salários)
        let max = null;
        try {
          const rr = await sb.rpc('empresa_levantamento_maximo', { p_firm: row.id });
          if (!rr.error && rr.data != null) {
            if (typeof rr.data === 'number') max = rr.data;
            else if (typeof VNBEconomyUI !== 'undefined' && VNBEconomyUI && typeof VNBEconomyUI.maximum === 'function') max = VNBEconomyUI.maximum(rr.data);
            else if (typeof rr.data.max === 'number') max = rr.data.max;
          }
        } catch {}
        let valor = (typeof max === 'number' && max > 0) ? Math.floor(max)
          : Math.floor(Number(String(row.caixa || '').replace(/\./g, '').replace(',', '.')) || 0);
        if (!(valor >= 100)) return { ok: false, msg: `sem valor p/ levantar (caixa ${row.caixa} · max ${max})` };
        const ok = await acao('gerir_empresa', { p_id: row.id, p_acao: 'levantar', p_valor: valor });
        return { ok: !!ok, msg: ok ? `💵 levantados  ${valor} Kb de “${row.nome}” (servidor aplica IRT)` : `servidor recusou o levantamento de ${valor} Kb` };
      } catch (e) { return { ok: false, msg: 'erro: ' + String(e).slice(0, 160) }; }
    }, nomeAlvo),
    new Promise((res) => setTimeout(() => res({ ok: false, msg: `timeout ao levantar “${nomeAlvo}”` }), 45000)),
  ]);
  return r && typeof r.ok === 'boolean' ? r : { ok: false, msg: 'sem resposta do jogo' };
}

// espera a página responder rápido (o render 3D do headless satura o main thread)
async function assentar(page, tentativas) {
  try {
    for (let i = 0; i < (tentativas || 10); i++) {
      const p0 = Date.now();
      await Promise.race([page.evaluate(() => 1), new Promise((r) => setTimeout(r, 4000))]);
      if (Date.now() - p0 < 1200) return true;
      await new Promise((r) => setTimeout(r, 1500));
    }
  } catch {}
  return false;
}

// diagnóstico rápido da página (leituras locais, sempre rápidido)
async function diagPagina(page) {
  try {
    return await Promise.race([
    page.evaluate(() => ({
      visitor: !!(window.VNBPlayFirst && VNBPlayFirst.visitor && VNBPlayFirst.visitor()),
      pfEnabled: !!(window.VNBPlayFirst && VNBPlayFirst.enabled),
      ocupado: typeof ocupado !== 'undefined' ? ocupado : null,
      phase: (typeof state !== 'undefined' && state && state.phase) || null,
      temAcao: typeof acao === 'function',
      temSb: typeof sb !== 'undefined' && !!sb,
      temJ: typeof J !== 'undefined' && !!J,
    })),
    new Promise((r) => setTimeout(() => r({ ping: 'timeout15s' }), 15000)),
    ]);
  } catch (e) { return { erro: String(e).slice(0, 80) }; }
}

// probe de rede DO BROWSER: supabase vs o próprio jogo (8s cada)
async function diagRede(page) {
  try {
    return await Promise.race([
    page.evaluate(async () => {
      const ping = async (url, hdrs) => {
        const t0 = Date.now();
        try {
          const ctrl = new AbortController();
          const to = setTimeout(() => ctrl.abort(), 8000);
          const r = await fetch(url, { headers: hdrs || {}, signal: ctrl.signal });
          clearTimeout(to);
          return { ms: Date.now() - t0, status: r.status };
        } catch (e) { return { ms: Date.now() - t0, erro: String(e && e.message || e).slice(0, 60) }; }
      };
      const api = (typeof sb !== 'undefined' && sb && sb.supabaseUrl) ? sb.supabaseUrl : 'https://indxyzbaiqxmawbdushb.supabase.co';
      const key = (typeof sb !== 'undefined' && sb && sb.supabaseKey) ? sb.supabaseKey : '';
      const sbPing = await ping(api + '/rest/v1/', { apikey: key });
      const jogoPing = await ping('https://vidanabanda.com/', {});
      return { supabase: sbPing, jogo: jogoPing };
    }),
    new Promise((r) => setTimeout(() => r({ ping: 'timeout30s' }), 30000)),
    ]);
  } catch (e) { return { erro: String(e).slice(0, 80) }; }
}

// acção genérica em camada de dados (promoção, ligar família…) — devolve a msg exacta do servidor
async function executarAcao(page, fn, args, okMsg) {
  await assentar(page);
  const r = await Promise.race([
    page.evaluate(async ({ fn, args, okMsg }) => {
      try {
        if (typeof acao !== 'function') return { ok: false, motivo: 'acao() indisponível' };
        const res = await acao(fn, args || {});
        if (res) return { ok: true, motivo: okMsg };
        let msg = 'recusado';
        try {
          const rr = await sb.rpc(fn, args || {});
          if (rr.error) msg = String(rr.error.message || rr.error.details || '').slice(0, 180);
          else msg = 'ok no servidor';
        } catch {}
        return { ok: false, motivo: `${okMsg} — ${msg}` };
      } catch (e) { return { ok: false, motivo: 'erro: ' + String(e).slice(0, 150) }; }
    }, { fn, args: args || {}, okMsg }),
    new Promise((res) => setTimeout(() => res({ ok: false, motivo: `timeout: ${okMsg} (>60s)` }), 60000)),
  ]);
  if (r && typeof r.ok === 'boolean' && !r.ok && /timeout|sem resposta/.test(String(r.motivo))) {
    const d = await diagPagina(page);
    const red = await diagRede(page);
    r.motivo += ' · diag ' + JSON.stringify(d) + ' · rede ' + JSON.stringify(red);
  }
  return r && typeof r.ok === 'boolean' ? r : { ok: false, motivo: 'sem resposta' };
}

// ═══ COMER automático — acao('comer') = sb.rpc('comer') em camada de dados ═══
// come a comida mais barata (sem álcool) e repete até barriga ≥60 (máx3) — lê a msg do servidor se recusar
async function executarComer(page) {
  const r = await Promise.race([
    page.evaluate(async () => {
      try {
        if (typeof acao !== 'function') return { ok: false, motivo: 'acao() indisponível' };
        const foods = (typeof D !== 'undefined' && D && Array.isArray(D.comidas)) ? D.comidas : [];
        const bons = foods.filter(f => f && !f.alcool && f.fome > 0).sort((a, b) => (a.preco || 0) - (b.preco || 0));
        if (!bons.length) return { ok: false, motivo: 'sem comidas nos dados do jogo' };
        const alvo = bons[0];
        const bj = () => (typeof J !== 'undefined' && J && typeof J.fome === 'number') ? J.fome : null;
        let n = 0; let ultimo = null;
        for (let i = 0; i < 8; i++) {
          if ((bj() ?? 0) >= 90) break;
          const ok = await acao('comer', { p_comida: alvo.id });
          if (ok) { n++; ultimo = ok; await new Promise(r => setTimeout(r, 700)); }
          else break;
        }
        if (n > 0) return { ok: true, motivo: `🍽 comeu ${n}x “${alvo.nome}” (${alvo.preco} Kb cada) · barriga → ${bj() ?? '?'}` };
        // recusado → lê a mensagem EXACTA do servidor (acao engole-a)
        let msg = 'recusado sem mensagem';
        try {
          const rr = await sb.rpc('comer', { p_comida: alvo.id });
          if (rr.error) msg = String(rr.error.message || rr.error.details || '').slice(0, 180);
          else msg = 'ok no servidor';
        } catch {}
        return { ok: false, motivo: `comer recusado: ${msg}` };
      } catch (e) { return { ok: false, motivo: 'erro ao comer: ' + String(e).slice(0, 150) }; }
    }),
    new Promise((res) => setTimeout(() => res({ ok: false, motivo: 'timeout ao comer (>75s)' }), 75000)),
  ]);
  return r && typeof r.ok === 'boolean' ? r : { ok: false, motivo: 'sem resposta do jogo' };
}

// abrir um app do telemóvel — a imagem ao vivo do dashboard mostra-o
async function abrirApp(page, appId) {
  const r = await page.evaluate(async (id) => {
    try {
      if (typeof abrirTelemovel !== 'function') return false;
      await abrirTelemovel(id);
      return true;
    } catch { return false; }
  }, appId).catch(() => false);
  await sleep(3200);
  return { ok: !!r, msg: r ? `📱 app aberto: ${appId}` : `não abriu o app ${appId}` };
}

// ── N-m11: limpa o SERVICE WORKER do jogo (registado no boot) — ele intercepta
//    os fetch/rpc e pendura quando a sua fila de sync está enrrascada ──
async function limparSW(page) {
  try {
    const r = await Promise.race([
      page.evaluate(async () => {
        const out = { sw: 0, caches: 0 };
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          out.sw = regs.length;
          for (const reg of regs) { try { await reg.unregister(); } catch {} }
        } catch (e) { out.swErr = String(e).slice(0, 60); }
        try {
          const ks = await caches.keys();
          out.caches = ks.length;
          for (const k of ks) { try { await caches.delete(k); } catch {} }
        } catch (e) { out.cacheErr = String(e).slice(0, 60); }
        return out;
      }),
      new Promise((res) => setTimeout(() => res({ timeout: true }), 15000)),
    ]);
    return r || {};
  } catch (e) { return { erro: String(e).slice(0, 60) }; }
}

// ── N-m11: IR E ENTRAR EM CASA (o banho só funciona dentro, no andar do móvel) ──
async function entrarEmCasa(page) {
  await assentar(page);
  // o readState deixa o Perfil/telemóvel ABERTO por cima → o clique em #bCasa nunca chega!
  try { await Promise.race([fecharTudo(page), new Promise((r) => setTimeout(r, 25000))]); } catch {}
  const r = await Promise.race([
    page.evaluate(async () => {
      try {
        const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
        const dentro = () => typeof cena !== 'undefined' && cena && cena.tipo === 'casa'; // ESTRICTO: só a minha casa
        const meuBairro = () => {
          try {
            if (typeof casaDe === 'function' && typeof meuLar === 'function' && meuLar()) {
              const c = casaDe(meuLar().casa);
              if (c && c.bairro) return c.bairro;
            }
          } catch (e) {}
          return null;
        };
        const ultimoToast = () => {
          const t = [...document.querySelectorAll('.toast, [class*=toast], [class*=aviso]')].map((x) => (x.innerText || '').trim()).filter(Boolean);
          return t.length ? t[t.length - 1].slice(0, 140) : '';
        };
        if (dentro()) return { ok: true, motivo: 'já em casa' };
        let ultimaFolha = '', fechouFolha = false, viajarAte = 0;
        const hist = []; let ultFase = '';
        const fase = (s) => { if (s !== ultFase) { ultFase = s; hist.push(s); if (hist.length > 10) hist.shift(); } };
        const bCasa = () => document.querySelector('#bCasa');
        const casaBairro = meuBairro();
        let directoTentou = false;
        for (let i = 0; i < 55; i++) { // ~4min
          if (dentro()) return { ok: true, motivo: 'entrou em casa' };
          const emAgora = typeof cena !== 'undefined' && cena && (cena.tipo || '?');
          const veilA = document.querySelector('.veil');
          fase(i + ':' + emAgora + (veilA ? '+folha' : '') + (Date.now() < viajarAte ? '+viagem' : ''));
          if (Date.now() < viajarAte) { await dorme(3000); continue; } // não interromper a viagem
          const veil = document.querySelector('.veil');
          if (veil) {
            // ★ A ABA: "Entrar na casa" (data-home)
            const home = veil.querySelector('[data-home]');
            if (home && home.offsetParent !== null) { home.click(); await dorme(4500); continue; }
            const btns = [...veil.querySelectorAll('button')].filter((x) => x.offsetParent !== null && !x.disabled);
            const alvo = btns.find((x) => /carro|mota|motorista|candongueiro|taxi|kupapata|autocarro|boleia|privado/i.test(x.innerText || ''));
            if (alvo) { alvo.click(); viajarAte = Date.now() + 45000; await dorme(3000); continue; }
            // folha não reconhecida → regista o texto (diagnóstico) e FECHA para não bloquear
            ultimaFolha = (veil.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 170);
            if (!fechouFolha) {
              fechouFolha = true;
              const fc = veil.querySelector('[data-fechar]') || btns.find((b) => /fechar|continuar|ok|feito|✕|×/i.test((b.innerText || '').slice(0, 20)));
              if (fc) { fc.click(); await dorme(2500); continue; }
              try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) {}
              await dorme(2000);
            }
          }
          const emInterior = typeof cena !== 'undefined' && cena && cena.tipo === 'interior';
          const meuB = (typeof J !== 'undefined' && J && J.bairro) || null;
          const naCasaBairro = !casaBairro || !meuB || meuB === casaBairro;
          //1) dentro do prédio/outro interior → sai
          if (emInterior) { if (bCasa()) bCasa().click(); await dorme(3500); continue; }
          //2) já no bairro da casa (ou sem info) → tenta ENTRAR DIRECTO (rpc casa_entrar)
          if (naCasaBairro && !directoTentou && typeof irParaCasa === 'function' && typeof meuLar === 'function' && meuLar()) {
            directoTentou = true;
            try { await Promise.race([irParaCasa(meuLar()), dorme(20000)]); } catch (e) {}
            for (let k = 0; k < 5; k++) { await dorme(2000); if (dentro()) return { ok: true, motivo: 'entrou (directo)' }; }
            continue;
          }
          //3) noutro bairro ou directo falhou → botão Casa (abre folha de viagem OU caminha até à porta)
          if (bCasa() && !document.querySelector('.veil')) bCasa().click();
          await dorme(3500);
        }
        const t = ultimaFolha || ultimoToast();
        return { ok: dentro(), motivo: dentro() ? 'entrou em casa' : 'não entrou (cena: ' + (typeof cena !== 'undefined' && cena && cena.tipo ? cena.tipo : '?') + ') · fases: ' + hist.join(' > ') + (t ? ' · jogo: ' + t : '') };
      } catch (e) { return { ok: false, motivo: 'erro: ' + String(e).slice(0, 120) }; }
    }),
    new Promise((res) => setTimeout(() => res({ ok: false, motivo: 'timeout: entrar em casa >250s' }), 260000)),
  ]);
  return r && typeof r.ok === 'boolean' ? r : { ok: false, motivo: 'sem resposta' };
}

// ── N-m11: BANHO — usar_movel(chuveiro) pela camada de dados (descobre o id na casa) ──
async function executarBanho(page, acc) {
  const san = (acc && acc.name ? String(acc.name) : 'conta').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const foto = async (sufixo) => {
    try { await Promise.race([page.screenshot({ path: path.join(__dirname, `ao-vivo-${san}-${sufixo}.jpg`), type: 'jpeg', quality: 45 }), new Promise((r) => setTimeout(r, 12000))]); } catch {}
  };
  const casa = await entrarEmCasa(page);
  await foto('casa'); // foto do passo1: como ficou ao entrar
  if (!casa.ok) return { ok: false, motivo: '🚿 ' + casa.motivo };
  await assentar(page);
  const r = await Promise.race([
    page.evaluate(async () => {
      try {
        if (typeof acao !== 'function') return { ok: false, motivo: 'acao() indisponível' };
        let id = null;
        try {
          //1) móveis DA CASA (minhaMobilia) — id numérico (o rpc quer bigint)
          const cat = (typeof D !== 'undefined' && D && Array.isArray(D.moveis)) ? D.moveis : [];
          const lista = (typeof minhaMobilia !== 'undefined' && Array.isArray(minhaMobilia)) ? minhaMobilia : [];
          const m = lista.find((x) => {
            const def = cat.find((d) => d && d.id === x.movel);
            const t = def && def.tipo;
            return t === 'chuveiro' || t === 'banheira';
          });
          if (m) {
            id = m.id;
            // PISO: o servidor exige estar no andar do móvel ("vai ao andar do móvel")
            try {
              const alvoAndar = m.andar || 0;
              if (typeof cena !== 'undefined' && cena && (cena.andar || 0) !== alvoAndar && typeof mudarAndar === 'function') {
                await mudarAndar(alvoAndar);
                await new Promise((r) => setTimeout(r, 2500));
              }
            } catch {}
          }
          //2) fallback: objeto na cena (se estiver dentro de casa)
          if (id == null) {
            const objs = (typeof cena !== 'undefined' && cena && cena.objetos) || [];
            const o = objs.find((x) => (x.mv && (x.mv.tipo === 'chuveiro' || x.mv.tipo === 'banheira')) || (x.mb && (x.mb.tipo === 'chuveiro' || x.mb.tipo === 'banheira')));
            id = (o && ((o.mb && o.mb.id) || (o.mv && o.mv.id))) || null;
          }
        } catch {}
        if (id == null) return { ok: false, motivo: '🚿 sem chuveiro/banheira na casa (móveis: ' + ((typeof minhaMobilia !== 'undefined' && minhaMobilia && minhaMobilia.length) || 0) + ')' };
        const args = { p_id: id };
        const res = await acao('usar_movel', args);
        if (res) return { ok: true, motivo: '🚿 banho tomado' };
        let msg = 'recusado';
        try {
          const rr = await sb.rpc('usar_movel', args);
          if (rr.error) msg = String(rr.error.message || rr.error.details || '').slice(0, 180);
          else msg = 'ok';
        } catch {}
        return { ok: false, motivo: `🚿 banho — ${msg}` };
      } catch (e) { return { ok: false, motivo: 'erro: ' + String(e).slice(0, 140) }; }
    }),
    new Promise((res) => setTimeout(() => res({ ok: false, motivo: 'timeout: banho >60s' }), 60000)),
  ]);
  await foto('piso'); // foto do passo2: dentro da casa / depois do attempt
  if (r && typeof r.ok === 'boolean' && !r.ok && /timeout|sem resposta/.test(String(r.motivo))) {
    const d = await diagPagina(page);
    const red = await diagRede(page);
    r.motivo += ' · diag ' + JSON.stringify(d) + ' · rede ' + JSON.stringify(red);
  }
  return r && typeof r.ok === 'boolean' ? r : { ok: false, motivo: 'sem resposta' };
}

// ── N-m11: RECUPERAÇÃO/ESTABILIZAÇÃO — banho → rezar → lazer → mimos (um por um, com msg do servidor) ──
// ── N-m12: CENTRO DE DEFINIÇÕES — ordem, tempo e limites das acções automatizadas ──
// O dashboard grava `config` na conta (PUT /accounts/:id/config); o bot lê aqui.
const ACOES_PADRAO = [
  { id: 'comer',    nome: 'Comer',              e: '🍽', on: true, intervaloMin: 0 },
  { id: 'dormir',   nome: 'Dormir',             e: '😴', on: true, intervaloMin: 0 },
  { id: 'banho',    nome: 'Banho',              e: '🚿', on: true, intervaloMin: 0 },
  { id: 'rezar',    nome: 'Rezar',              e: '🙏', on: true, intervaloMin: 0 },   // o jogo tem cooldown6h
  { id: 'mimos',    nome: 'Mimos (pet)',        e: '🐾', on: true, intervaloMin: 120 },
  { id: 'lazer',    nome: 'Lazer',              e: '🏖', on: true, intervaloMin: 0 },
  { id: 'pedir',    nome: 'Pedir dinheiro',     e: '💸', on: true, intervaloMin: 1440 }, //1×/dia
  { id: 'ligar',    nome: 'Ligar família',      e: '📞', on: true, intervaloMin: 1440 }, //1×/dia
  { id: 'turno',    nome: 'Turno (trabalhar)',  e: '💼', on: true, intervaloMin: 0 },
  { id: 'empresa',  nome: 'Empresa (tycoon)',   e: '🎮', on: true, intervaloMin: 0 },
  { id: 'premios',  nome: 'Recolher prémios',   e: '🎁', on: true, intervaloMin: 0 },
  { id: 'tarefas',  nome: 'Tarefas do dia',     e: '📋', on: true, intervaloMin: 0 },
];
const LIMITES_PADRAO = { stressRecuperar: 80, stressMax: 95, sujidade: 70, fome: 60, energia: 25 };

function lerConfig(acc) {
  const c = (acc && acc.config) || {};
  const acoes = (Array.isArray(c.acoes) && c.acoes.length ? c.acoes : ACOES_PADRAO).map((a) => {
    const base = ACOES_PADRAO.find((x) => x.id === a.id) || { id: a.id, nome: a.nome || a.id, e: '•' };
    return { ...base, ...a, on: a.on !== false, intervaloMin: Math.max(0, Number(a.intervaloMin) || 0) };
  });
  return { acoes, limites: { ...LIMITES_PADRAO, ...(c.limites || {}) } };
}
// gate de intervalo por acção (última execução em memória — sobrevive aos ciclos do processo)
const ultimaExec = {};
function podeExecutar(acc, id, intervaloMin) {
  if (!intervaloMin) return true;
  const chave = `${(acc && (acc.id || acc._id)) || 'x'}:${id}`;
  const ult = ultimaExec[chave] || 0;
  return Date.now() - ult >= intervaloMin * 60000;
}
function marcouExec(acc, id) {
  ultimaExec[`${(acc && (acc.id || acc._id)) || 'x'}:${id}`] = Date.now();
}
// ordem configurada das acções de recuperação/estabilizar
const RECUP_IDS = ['banho', 'rezar', 'lazer', 'mimos', 'pedir', 'ligar'];

async function executarRecuperacao(page, acc) {
  const cfg = lerConfig(acc);
  const ordem = cfg.acoes.filter((a) => RECUP_IDS.includes(a.id)); // pela ORDEM do dashboard
  pushFeed(`(diag) recuperação ordem: ${ordem.map((a) => a.id + (a.on ? '' : '✗')).join(' → ') || 'VAZIA'} · fonte=${acc && acc.config && acc.config.acoes ? 'config' : 'padrao'}`);
  const passos = [];
  let okAlgum = false;
  const fimRec = Date.now() + 9 * 60000; //9min — o pior caso6×~160s passaria o watchdog
  for (const a of ordem) {
    if (Date.now() > fimRec) { passos.push(`⏰ ${a.id}+ (sem tempo —9min)`); continue; }
    if (!a.on) { passos.push(`${a.e} ${a.nome} (desligada)`); continue; }
    if (!podeExecutar(acc, a.id, a.intervaloMin)) { passos.push(`${a.e} ${a.nome} (aguarda intervalo)`); continue; }
    let r = null;
    if (a.id === 'banho') r = await executarBanho(page, acc);
    else if (a.id === 'rezar') r = await executarAcao(page, 'rezar', {}, '🙏 rezou (−stress)');
    else if (a.id === 'lazer') r = await executarAcao(page, 'divertir', { p_lazer: 'praia' }, '🏖️ lazer na praia');
    else if (a.id === 'mimos') r = await executarAcao(page, 'animal', { p_acao: 'mimar' }, '🐾 mimos ao pet');
    else if (a.id === 'pedir') r = await executarAcao(page, 'pedir_dinheiro_pais', {}, '💸 pediu dinheiro aos pais');
    else if (a.id === 'ligar') r = await executarAcao(page, 'ligar_familia', {}, '📞 ligou à família');
    if (r && r.ok) { okAlgum = true; marcouExec(acc, a.id); }
    passos.push(r ? r.motivo : `${a.e} ${a.nome} (sem resultado)`);
    await sleep(1200);
  }
  return { ok: okAlgum, motivo: 'recuperação: ' + passos.join(' · ') };
}

// dispatcher — UMA tarefa por execução (prémios recolhem-se um por um, nunca em bloco)
async function executarTarefa(page, acc, log) {
  const tf = acc.tarefa || {};
  const tipo = tf.tipo, alvo = String(tf.alvo || '');
  try {
    if (tipo === 'recolher-premio') {
      const r = await recolherUmPremio(page, alvo);
      if (log) log(r.msg);
      return r;
    }
    if (tipo === 'recolher-premios') {
      const lista = await lerPremios(page);
      if (!lista.length) return { ok: true, motivo: 'sem prémios por recolher ✓' };
      let n = 0; const falhas = [];
      for (const p of lista) { // UMA POR UMA
        const r = await recolherUmPremio(page, p.id);
        if (log) log(r.msg);
        if (r.ok) n++; else falhas.push(p.nome);
        await sleep(1300);
      }
      return { ok: n > 0, motivo: `${n}/${lista.length} recolhido(s)${falhas.length ? ` · falharam: ${falhas.join(', ')}` : ''}` };
    }
    if (tipo === 'recolher-negocio') {
      const r = await recolherNegocio(page, alvo, log);
      return r;
    }
    if (tipo === 'comer') {
      return await executarComer(page);
    }
    if (tipo === 'turno') {
      return await execTurno(page);
    }
    if (tipo === 'promocao') {
      return await executarAcao(page, 'pedir_promocao', {}, '📈 promoção pedida');
    }
    if (tipo === 'ligar') {
      return await executarAcao(page, 'ligar_familia', {}, '📞 ligou à família');
    }
    if (tipo === 'tarefas-dia') {
      const a = await executarAcao(page, 'ligar_familia', {}, '📞 ligou à família');
      const pd = await executarAcao(page, 'pedir_dinheiro_pais', {}, '💸 pediu dinheiro aos pais');
      const b = await execTurno(page);
      const bok = b && (b.ok === true || /recebido/i.test(String(b.motivo || b.ultimo || '')));
      return { ok: !!(a.ok || pd.ok || bok), motivo: `tarefas: ${a.motivo} · ${pd.motivo} · turno: ${b ? (b.motivo || b.ultimo || 'feito') : 'falhou'}` };
    }
    if (tipo === 'dormir') {
      return await executarAcao(page, 'dormir', {}, '🛏️ dormiu');
    }
    if (tipo === 'rezar') {
      return await executarAcao(page, 'rezar', {}, '🙏 rezou (−stress)');
    }
    if (tipo === 'mimos') {
      return await executarAcao(page, 'animal', { p_acao: 'mimar' }, '🐾 mimos ao pet');
    }
    if (tipo === 'pedir-dinheiro') {
      return await executarAcao(page, 'pedir_dinheiro_pais', {}, '💸 pediu dinheiro aos pais');
    }
    if (tipo === 'lazer') {
      const al = alvo || 'praia';
      return await executarAcao(page, 'divertir', { p_lazer: al }, `🏖️ lazer: ${al}`);
    }
    if (tipo === 'banho') {
      return await executarBanho(page, acc);
    }
    if (tipo === 'recuperar') {
      return await executarRecuperacao(page, acc);
    }
    if (tipo === 'empresa-jogar') {
      const onTick = (m) => { if (log) log(m); };
      return await jogarNegocio(page, onTick, Number(tf.minutos) || 10, alvo || null);
    }
    if (tipo === 'abrir-app') {
      const r = await abrirApp(page, alvo);
      if (log) log(r.msg);
      return r;
    }
    return { ok: null, motivo: `tarefa desconhecida: ${tipo}` };
  } catch (e) {
    return { ok: false, motivo: `tarefa falhou: ${String(e).slice(0, 180)}` };
  }
}

async function runCycle() {
  if (running) return { skipped: 'ciclo já em curso' };
  running = true;
  // watchdog: um evaluate pendurado (renderer degradado) nunca mais trava a estação para sempre
  const watchdog = setTimeout(() => {
    if (running) {
      running = false;
      pushFeed('[estacao] ⚠️ ciclo travado há 15min — destravado pelo watchdog (o próximo ciclo começa já)');
    }
  }, 15 * 60 * 1000);
  const relatorio = [];
  // ── N-m12: VARREDURA anti-OOM — o close() com race abandona o processo quando o
  //    renderer está wedge e o chromium fica vivo a consumir RAM até matar o serviço
  try {
    const { execFile } = require('child_process');
    execFile('pkill', ['-9', '-f', 'headless[_]shell'], () => {}); // assíncrono: NUNCA bloqueia o event loop
  } catch {}
  try {
    const accounts = await getAccounts();
    console.log(`[estacao] ciclo: ${accounts.length} conta(s)${DRY ? ' (DRY)' : ''}`);
    if (!accounts.length) { pushFeed(`[estacao]0 contas no ciclo · ${diagGet}`); writeStatus(relatorio); }
    for (const acc of accounts) {
      const entry = { slot: acc.name, quando: new Date().toISOString() };
      if (!acc.state) {
        entry.execucao = { ok: null, motivo: 'sem login — saltado (state em falta)' };
        console.log(`[${acc.name}] sem login — saltado`);
        relatorio.push(entry); writeStatus(relatorio);
        continue;
      }
      // ── PRÉ-VOO DE SESSÃO: renova o token Supabase ANTES de abrir o browser ──
      const renov = await renovarSessao(acc);
      if (renov.estado === 'EXPIRADA') {
        entry.erro = 'sessão expirada: ' + renov.msg;
        pushFeed(`${acc.name} · ⚠️ sessão do jogo expirada (${renov.msg}) — dashboard → "Pedir código" para renovar`);
        relatorio.push(entry); writeStatus(relatorio);
        continue;
      }
      if (renov.estado === 'renovada') pushFeed(`${acc.name} · sessão renovada ✓ ${renov.msg}`);
      let browser; let ctx;
      let entrouNoMundo = false; // só persiste state se entrou no mundo (nunca gravar a landing!)
      try {
        browser = await chromium.launch(launchOpts);
        const ctxOpts = { ...devices['Pixel 7'], locale: 'pt-PT', storageState: acc.state, deviceScaleFactor: 1 }; // N-m13: dpr1 =7x menos píxeis p/ o SwiftShader (a cena3D do tycoon nunca compilava a2.625)
        if (acc.proxy) ctxOpts.proxy = { server: acc.proxy }; // IP dedicado por conta
        ctx = await browser.newContext(ctxOpts);
        const page = await ctx.newPage();
        // N-m14: sem filtro de rotas (ver acima)
        page.setDefaultTimeout(9000);
        page.setDefaultNavigationTimeout(20000);
        try { page.on('crash', () => pushFeed(`${acc.name} · ⚠️ página do jogo crashou (renderer)`)); } catch {} // diagnóstico anti-travamento

        // entra no mundo — timeout generoso +1 retry (datacenter pode ser lento)
        let entrou = false;
        for (let t = 0; t < 2 && !entrou; t++) {
          await page.goto('https://vidanabanda.com/', { waitUntil: 'domcontentloaded' });
          try {
            await page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 45000 });
            entrou = true;
          } catch (e) { if (t === 1) throw e; console.log(`[${acc.name}] Kb não apareceu — retry de goto`); }
        }
        entrouNoMundo = true; // só agora é seguro persistir o state
        // N-m11: o render 3D do headless satura o main thread logo após o mundo carregar —
        // os evaluate/rpc enfileiram e dão timeout à toa. Espera assentar (ping <1.5s).
        try {
          const tw0 = Date.now(); let ping = 99999;
          for (let i = 0; i < 30; i++) {
            const p0 = Date.now();
            await Promise.race([page.evaluate(() => 1), new Promise((r) => setTimeout(r, 5000))]);
            ping = Date.now() - p0;
            if (ping < 1500) break;
            await new Promise((r) => setTimeout(r, 2000));
          }
          pushFeed(`${acc.name} · página assentou em ${Math.round((Date.now() - tw0) / 1000)}s (ping ${ping}ms)`);
        } catch {}
        // N-m14: NÃO limpar SW/caches — é a cache que guarda os .glb.gz do tycoon; sem ela cada tentativa re-descarrega os modelos e aborta. As URLs do jogo são versionadas (?v=hash) → cache é seguro.
        // N-m14b: CONTROLOS DO JOGO — o startupTimeout (120s!) aborta os .glb no servidor
        // lento (ERR_ABORTED). Sobe para15min + modo leve persistido (640x360, menos gente).
        try {
          await page.evaluate(() => {
            const V = window.VNBPerformance;
            if (!V) return 'sem-VNBPerformance';
            try { if (V.setPreference) V.setPreference('minimo'); } catch (e) {}
            try { if (V.useLight) V.useLight(); } catch (e) {}
            try { Object.defineProperty(V, 'startupTimeout', { get: () => 900000, configurable: true }); } catch (e) {}
            return 'ok:' + (V.settings && V.settings.name);
          }).then((r) => pushFeed(`${acc.name} · tycoon knobs: ${r}`)).catch(() => {});
        } catch {}
        await sleep(2500);

        const S = await readState(page);
        entry.estado = S;
        // N-m7: snapshot COMPLETO do J (todas as barras/parâmetros) + screenshot do ecrã
        try { entry.jogo = await lerJ(page); } catch {}
        await shotAoVivo(page, acc.name);

        // ── N-m10: TAREFA PENDENTE DO DASHBOARD (prémio / negócio / app) — executa já ──
        //  guarda `tipo`: o mongoose hidrata o default vazio {tipo:''} e o ramo disparava à toa
        if (acc.tarefa && acc.tarefa.tipo && !DRY) {
          const tf = acc.tarefa;
          pushFeed(`${acc.name} · 📌 tarefa: ${tf.tipo}${tf.alvo ? ` · ${tf.alvo}` : ''}`);
          try { writeStatus([...relatorio, entry]); } catch {}
          entry.tarefa = await executarTarefa(page, acc, (m) => { pushFeed(`${acc.name} · ${m}`); try { writeStatus([...relatorio, entry]); } catch {} });
          pushFeed(`${acc.name} · tarefa ${entry.tarefa && entry.tarefa.ok ? '✓' : '✗'}: ${entry.tarefa ? (entry.tarefa.motivo || entry.tarefa.msg || '?') : 'sem resultado'}`);
          try { lastShotAt[acc.name] = 0; await shotAoVivo(page, acc.name); } catch {} // mostra o resultado na imagem
          // limpa SÓ se ainda é ESTA tarefa (uma nova que tenha chegado entretanto não se perde)
          try {
            const mongoose = require('mongoose');
            if (mongoose.connection.readyState === 1 && acc.id && String(acc.id).length === 24) {
              const filtro = tf.quando ? { _id: acc.id, 'tarefa.quando': tf.quando } : { _id: acc.id };
              require('../backend/models/GameAccount').findOneAndUpdate(filtro, { $unset: { tarefa: '' } }).exec().catch(() => {});
            }
          } catch {}
          delete acc.tarefa;
          try { writeStatus([...relatorio, entry]); } catch {}
        }
        // ── N-m10: LEITURAS NOVAS — prémios + apps/avisos do telemóvel (só evaluates) ──
        if (!DRY) {
          try { const pr = await lerPremios(page); entry.premios = pr.premios; entry.tarefasHoje = pr.hoje; } catch {}
          try { entry.telemovel = await lerTelemovel(page); } catch {}
          if (entry.premios && entry.premios.length) {
            pushFeed(`${acc.name} · 🎁 ${entry.premios.length} prémio(s) por recolher: ` + entry.premios.map(p => p.nome).slice(0, 5).join(' · '));
          }
          try { writeStatus([...relatorio, entry]); } catch {}
        }

        // ── N-m6: se a conta tem PLANO activo do dashboard → rotina dedicada (em vez de1 turno) ──
        const planoActivo = acc.plano && acc.plano.modo && acc.plano.fim && new Date(acc.plano.fim).getTime() > Date.now();
        // ── N-m9: JOGAR PRIMEIRO — a página acabou de carregar (renderer frio).
        //    O scrape pesado das empresas degradava o renderer e o minigame não
        //    abria (avaliações penduradas / snippet vazio). Ordem: jogar → empresas → plano/turno.
        const vaiJogar = !!acc.jogarEmpresa && !planoActivo && !DRY;
        if (vaiJogar) {
          // N-m9: pedido do dashboard → joga no próprio negócio (minigame tycoon)10 min
          entry.recomendacao = 'JOGAR · negócio (minigame10 min)';
          entry.execucao = { ok: true, ultimo: 'a entrar no tycoon…' };
          pushFeed(`${acc.name} · jogar negócio: a entrar…`);
          try { writeStatus([...relatorio, entry]); } catch {}
          const onTick = (m) => {
            pushFeed(`${acc.name} · ${m}`);
            entry.execucao = { ok: true, ultimo: m };
            try { writeStatus([...relatorio, entry]); } catch {}
          };
          entry.execucao = await jogarNegocio(page, onTick, 10, acc.jogarNome || null);
          if (entry.execucao && entry.execucao.tycoon) {
            entry.tycoon = entry.execucao.tycoon;
            const tc = entry.execucao.tycoon;
            pushFeed(`${acc.name} · medidor: nível ${tc.nivel || '?'} · rank ${tc.rank || '?'} · faltam ${tc.faltam || '?'} clientes · recolher ${tc.recolher || 0} · hoje ${tc.hoje || '?'}`);
          }
          pushFeed(`${acc.name} · jogar: ${entry.execucao && entry.execucao.motivo ? entry.execucao.motivo : 'ok · ' + (entry.execucao ? entry.execucao.recolheus : 0) + 'x recolher'}`);
          try {
            const mongoose = require('mongoose');
            if (mongoose.connection.readyState === 1 && acc.id && acc.id.length === 24) {
              require('../backend/models/GameAccount').findByIdAndUpdate(acc.id, { $unset: { jogarEmpresa: '', jogarNome: '' } }).exec().catch(() => {});
            }
          } catch {}
        }
        // N-m9: lê os negócios SEMPRE (mesmo com plano ou pedido de jogo) — dashboard organizado
        let empLido = null;
        if (!DRY) {
          try {
            const emp = await lerEmpresas(page);
            empLido = emp;
            if (emp && !emp.bloqueado && !emp.erro) {
              entry.empresas = emp;
          if (emp.negocios.length) {
            const TN = { cantina: 'Cantina', salao: 'Salão', loja: 'Loja de bairro', candongueiros: 'Frota', discoteca: 'Discoteca', construtora: 'Construtora', importadora: 'Importadora', petrolifera: 'Petrolíferos', porto: 'Porto', telecom: 'Telecom' };
            pushFeed(`${acc.name} · ${emp.negocios.length} negócio(s): ` + emp.negocios.map((x) => `${x.tipo ? (TN[x.tipo] || x.tipo) : x.titulo}“${x.nome}”=${x.caixa}${x.jogavel ? ' 🎮' : ''}`).join(' · ') + ` · tipos ${emp.tipos ? emp.tipos.length : 0}`);
              } else {
                pushFeed(`${acc.name} · empresas: vazio · diag ${JSON.stringify(emp.diag || {})}`);
              }
              try { writeStatus([...relatorio, entry]); } catch {}
            } else if (emp && emp.bloqueado) pushFeed(`${acc.name} · Empresas: noutro aparelho`);
            else pushFeed(`${acc.name} · empresas: ${emp ? (emp.erro || 'null?') : 'null'}`);
          } catch (e) { console.log(`[${acc.name}] empresas: ${String(e).slice(0, 80)}`); }
        }
        if (planoActivo && !DRY) {
          entry.recomendacao = `PLANO · ${acc.plano.modo} até ${new Date(acc.plano.fim).toTimeString().slice(0, 5)}`;
          const writeProgress = (prog) => {
            entry.plano = prog;
            shotAoVivo(page, acc.name); // ecrã actualizado a cada passo (throttle25s)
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
            log: (m) => { console.log(`[${acc.name}] ${m}`); pushFeed(`${acc.name} · ${m}`); },
            writeProgress,
            execTurno: (p, l) => execTurno(p, l)
          });
          pushFeed(`${acc.name} · ${entry.execucao.ultimo || 'plano terminado'}`);
          console.log(`[${acc.name}] PLANO ${acc.plano.modo} → ${entry.execucao.ultimo || 'ok'}`);
        } else if (!vaiJogar) {
          const d = decide(S, entry.jogo || null, empLido, entry.tarefasHoje || null, lerConfig(acc));
          entry.recomendacao = d.acao;
          pushFeed(`${acc.name} · ${d.acao}`);
          entry.execucao = DRY ? { ok: null, motivo: 'dry-run' }
            : d.exec === 'comer' ? await executarComer(page)
            : d.exec === 'promocao' ? await executarAcao(page, 'pedir_promocao', {}, '📈 promoção pedida')
            : d.exec === 'ligar' ? await executarAcao(page, 'ligar_familia', {}, '📞 ligou à família')
            : d.exec === 'dormir' ? await executarAcao(page, 'dormir', {}, '🛏️ dormiu')
            : d.exec === 'recuperar' ? await executarRecuperacao(page, acc)
            : d.exec === 'empresa-jogar' ? await jogarNegocio(page, (m) => { pushFeed(`${acc.name} · ${m}`); entry.execucao = { ok: true, ultimo: m }; try { writeStatus([...relatorio, entry]); } catch {} }, Number(d.minutos) || 10, d.alvo || null)
            : d.exec ? await execTurno(page)
            : { ok: null, motivo: 'acção não executável' };
          if (entry.execucao && entry.execucao.motivo) pushFeed(`${acc.name} · ${entry.execucao.motivo}`);
          console.log(`[${acc.name}] ${d.acao} → ${entry.execucao.motivo}`);
        }
      } catch (e) {
        entry.erro = String(e).slice(0, 300);
        console.error(`[${acc.name}] ERRO: ${entry.erro}`);
      } finally {
        // N-m6: persiste a sessão actualizada — se entrou no mundo, OU se o browser
        // tem uma sessão MAIS NOVA que a guardada (o refresh rodou e não pode perder-se)
        try {
          if (ctx && acc.id && String(acc.id).length === 24) {
            const st = await Promise.race([ctx.storageState(), new Promise((r) => setTimeout(() => r(null), 15000))]);
            if (!st) throw new Error('storageState timeout15s');
            let grava = entrouNoMundo;
            if (!grava) {
              try {
                const novo = lerExpiryFromState(st);
                const velho = lerExpiryFromState(acc.state);
                grava = !!(novo && novo.exp && (!velho || !velho.exp || novo.exp > velho.exp));
              } catch {}
            }
            if (grava) {
              const mongoose = require('mongoose');
              if (mongoose.connection.readyState === 1) {
                require('../backend/models/GameAccount').findByIdAndUpdate(acc.id, { state: st }).exec().catch(() => {});
              }
            }
          }
        } catch {}
        if (browser) await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 15000))]);
        // N-m12: sweep adiado — se o close acima desistiu (renderer wedge), mata o chromium órfão
        setTimeout(() => {
          try { require('child_process').execFile('pkill', ['-9', '-f', 'headless[_]shell'], () => {}); } catch {}
        }, 20000);
      }
      relatorio.push(entry);
      writeStatus(relatorio);
      await saveLastRun(acc.id, entry);
      await sleep(4000);
    }
    writeStatus(relatorio);
    return { ok: true, relatorio };
  } finally {
    clearTimeout(watchdog);
    running = false;
  }
}

function startLoop() {
  console.log(`[estacao] loop a cada ${INTERVAL_MS / 60000} min${DRY ? ' (dry)' : ''}`);
  runCycle().catch((e) => console.error('[estacao] ciclo erro:', e));
  setInterval(() => runCycle().catch(() => {}), INTERVAL_MS);
}

module.exports = { runCycle, startLoop, getAccounts, execTurno, cicloActivo: () => running, capturarShot, ACOES_PADRAO, LIMITES_PADRAO };

if (require.main === module) {
  if (process.env.LOOP === '1') startLoop();
  else runCycle().then((r) => { console.log('OK:', JSON.stringify(r).slice(0, 500)); process.exit(0); });
}
