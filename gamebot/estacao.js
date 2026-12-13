// estacao.js — ZONE.Api.br · Estação do bot do Vida na Banda (v1)
//
// CORREÇÃO DE POSTURA (ACTIVO4): NÃO é farm nem auto-execução cega.
//   • Por omissão corre em DRY-RUN (só decide, não clica) — decide.js style.
//   • Só executa AUTOMATICAMENTE a acção que o decide.js aprovou e que está
//     testada: TURNO de trabalho (Perfil → Trabalhar → Sim → ~120s → Recolher).
//   • Prémios, comer e dormir ficam em "manual" (bloqueio/overlay conhecidos).
//   • 1 acção por slot por ciclo, slots em sequência, ciclo ≥ 1h (env INTERVAL_MS).
//   • GAMEBOT_ENABLED=1 é obrigatório para sair do dry-run.
//
// Uso:
//   node estacao.js              → dry-run (só relatório)
//   GAMEBOT_ENABLED=1 node estacao.js   → executa turnos aprovados
//
// Slots: copia slots.example.json → slots.json e define os teus state files.
const fs = require('fs');
const path = require('path');
const { sleep, openGame, jsClick } = require('./lib-fast');

const ENABLED = process.env.GAMEBOT_ENABLED === '1';
const DRY = !ENABLED;
const INTERVAL_MS = parseInt(process.env.INTERVAL_MS || String(60 * 60 * 1000), 10); // 1h
const STATUS_FILE = path.join(__dirname, 'status.json');

const slotsPath = path.join(__dirname, 'slots.json');
if (!fs.existsSync(slotsPath)) {
  console.error('Falta slots.json — copia slots.example.json e edita.');
  process.exit(1);
}
const cfg = JSON.parse(fs.readFileSync(slotsPath, 'utf8'));
const slots = Array.isArray(cfg) ? cfg : (cfg.slots || []);

function writeStatus(all) {
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ quando: new Date().toISOString(), dry: DRY, slots: all }, null, 1));
}

// ── Leitura de estado (mesma base do decide.js) ──
async function readState(page) {
  const S = {};
  S.kb = await page.evaluate(() => {
    const m = document.body.innerText.match(/KUMBU\n([\d.]+) Kb/);
    if (m) return m[1];
    const m2 = document.body.innerText.match(/([\d]{1,3}(?:\.[\d]{3})+)\s*Kb/);
    return m2 ? m2[1] : '?';
  });
  S.fome = await page.evaluate(() => /Com fome/.test(document.body.innerText));

  // telemóvel → Hoje / prémios
  if (!(await page.evaluate(() => document.body.innerText.includes('Fechar o telemóvel')))) {
    await jsClick(page)('Telemóvel'); await sleep(2500);
  }
  const ph = await page.evaluate(() => document.body.innerText);
  const mp = ph.match(/(\d+)\s*por recolher/); S.premios = mp ? +mp[1] : 0;
  const mh = ph.match(/Hoje\s*·\s*(\d+)\s*\/\s*(\d+)/); S.hoje = mh ? `${mh[1]}/${mh[2]}` : '?';

  // perfil → turnos/desempenho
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

// ── Motor de decisão (P0→P5, mesma prioridade do decide.js) ──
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

// ── Execução da ÚNICA acção testada: TURNO ──
async function execTurno(page) {
  // Perfil já está aberto (readState deixou-o aberto)
  const ok = await page.evaluate(() => {
    const all = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null);
    const b = all.find(e => ((e.innerText || '').trim()).startsWith('Trabalhar'));
    if (b) { b.click(); return true; }
    return false;
  });
  if (!ok) return { ok: false, motivo: 'botão Trabalhar não encontrado' };
  await sleep(2000);

  // diálogo "Começar um turno de 2 minutos?" → último "Sim"
  const sim = await page.evaluate(() => {
    const all = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null);
    const sims = all.filter(e => ((e.innerText || '').trim()) === 'Sim');
    if (sims.length) { sims[sims.length - 1].click(); return true; }
    return false;
  });
  if (!sim) return { ok: false, motivo: 'diálogo de turno não confirmado' };

  // espera ~120s até aparecer "Recolher"
  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    await sleep(5000);
    const done = await page.evaluate(() => /Recolher/.test(document.body.innerText));
    if (done) {
      await jsClick(page)('Recolher');
      await sleep(3000);
      return { ok: true, motivo: 'turno concluído e recolhido' };
    }
  }
  return { ok: false, motivo: 'timeout 150s sem Recolher' };
}

// ── Loop principal ──
(async () => {
  console.log(`ZONE.Api.br estação · ${DRY ? 'DRY-RUN (só decide)' : 'EXECUÇÃO ligada'} · ${slots.length} slot(s)`);
  const relatorio = [];

  for (const slot of slots) {
    const entry = { slot: slot.name, quando: new Date().toISOString() };
    // Slot sem login ainda (state em falta) → salta sem erro
    const statePath = path.join(__dirname, slot.state);
    if (!fs.existsSync(statePath)) {
      entry.execucao = { ok: null, motivo: 'sem login — saltado (state em falta)' };
      console.log(`[${slot.name}] sem login — saltado`);
      relatorio.push(entry);
      writeStatus(relatorio);
      continue;
    }
    let browser;
    try {
      browser = await require('playwright').chromium.launch({ headless: true });
      const ctx = await browser.newContext({ ...(require('playwright').devices['Pixel 7']), locale: 'pt-PT', storageState: path.join(__dirname, slot.state) });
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
      const d = decide(S);
      entry.estado = S;
      entry.recomendacao = d.acao;

      if (d.exec && !DRY) {
        entry.execucao = await execTurno(page);
      } else {
        entry.execucao = { ok: null, motivo: DRY ? 'dry-run' : 'acção não executável' };
      }
      console.log(`[${slot.name}] ${d.acao} → ${entry.execucao.motivo}`);
    } catch (e) {
      entry.erro = String(e).slice(0, 300);
      console.error(`[${slot.name}] ERRO: ${entry.erro}`);
    } finally {
      if (browser) await browser.close().catch(() => {});
    }
    relatorio.push(entry);
    writeStatus(relatorio);
    await sleep(4000); // pausa entre slots
  }

  writeStatus(relatorio);
  console.log('Estado guardado em status.json');
  if (DRY) console.log('Dry-run: nada foi executado. GAMEBOT_ENABLED=1 para executar turnos aprovados.');

  if (process.env.LOOP === '1') {
    console.log(`Próximo ciclo em ${INTERVAL_MS / 60000} min...`);
    setTimeout(() => process.exit(0), 3000); // o orquestrador (Northflank/Docker CMD) relança
  }
})();
