// decide.js — SISTEMA DE DECISÃO (v2): lê o estado do jogo e recomenda a PRÓXIMA acção.
// Só LEITURA — não executa nada. Uso: node decide.js  (depois o Dark aprova a acção).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const out = fs.createWriteStream('decide.log', { flags: 'w' });
  const log = (s) => { console.log(s); out.write(s + '\n'); };
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-PT', storageState: 'state.json' });
  const page = await ctx.newPage();
  // PERFIL RÁPIDO (bench: ~20% menos tempo até o HUD)
  await page.route('**/*', (route) => {
    const t = route.request().resourceType();
    if (t === 'font' || t === 'media') return route.abort();
    route.continue();
  });
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(20000);
  let n = 0;
  const shot = async (t) => { try { await page.screenshot({ path: `shots/decide-${String(++n).padStart(2, '0')}-${t}.png` }); } catch {} };

  const jsClick = (t) => page.evaluate((t) => {
    const all = [...document.querySelectorAll('button, a, [role=button], [onclick], div, span, label, li')].filter(e => e.offsetParent !== null);
    let best = null;
    for (const e of all) if ((e.innerText || '').trim() === t) best = e;
    if (!best) for (const e of all) { const txt = (e.innerText || '').trim(); if (txt.startsWith(t) && txt.length <= t.length + 70) best = e; }
    if (best) { best.click(); return true; }
    return false;
  }, t);

  const S = {};
  try {
    await page.goto('https://vidanabanda.com/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 25000 });
    await sleep(2500);
    await shot('hud');

    // 1) dinheiro no HUD
    S.kb = await page.evaluate(() => {
      const m = document.body.innerText.match(/KUMBU\n([\d.]+) Kb/);
      if (m) return m[1];
      const m2 = document.body.innerText.match(/([\d]{1,3}(?:\.[\d]{3})+)\s*Kb/);
      return m2 ? m2[1] : '?';
    });

    // 2) Telemóvel → ecrã inicial do teu (Hoje, por recolher, tarefas)
    if (!(await page.evaluate(() => document.body.innerText.includes('Fechar o telemóvel')))) { await jsClick('Telemóvel'); await sleep(2500); }
    await shot('phone');
    const ph = await page.evaluate(() => document.body.innerText);
    const mp = ph.match(/(\d+)\s*por recolher/); S.premios = mp ? +mp[1] : 0;
    const mh = ph.match(/Hoje\s*·\s*(\d+)\s*\/\s*(\d+)/); S.hoje = mh ? `${mh[1]}/${mh[2]}` : '?';
    const iT = ph.indexOf('Hoje');
    S.tarefas = iT >= 0 ? ph.slice(iT, iT + 220).replace(/\n/g, ' | ') : '';
    S.passe = /Passe da Temporada/.test(ph);

    // 3) Perfil (via app do telemóvel)
    await jsClick('Perfil'); await sleep(2500);
    await shot('perfil');
    const pf = await page.evaluate(() => document.body.innerText);
    fs.writeFileSync('decide-perfil.txt', pf);
    const g = (re) => { const m = pf.match(re); return m ? (m[2] !== undefined ? `${m[1]}/${m[2]}` : m[1]) : '?'; };
    S.desempenho = g(/Desempenho\D{0,6}(\d+)\s*\/\s*(\d+)/);
    S.turnos = g(/Turnos:\s*(\d+)\s*\/\s*(\d+)/);
    const mf = pf.match(/Faltam\s+(\d+)\s*turno/); S.faltam = mf ? +mf[1] : null;
    S.promoPronta = /Chega para pedir/.test(pf);
    S.estudo = g(/Estudo\D{0,6}(\d+)\s*\/\s*(\d+)/);
    const me = pf.match(/Energia\D{0,18}(\d{1,3})\s*\/\s*100/); S.energia = me ? +me[1] : null;
    const mc = pf.match(/trabalhas em ([^.\n]+)/); S.cargo = mc ? mc[1].trim() : '?';
    const mr = pf.match(/Reputa[^\d]{0,20}(\d+)/); S.rep = mr ? +mr[1] : null;
    await jsClick('Fechar o telemóvel'); await sleep(800);
  } catch (e) {
    log('ERRO: ' + String(e).slice(0, 200));
  }

  // ── MOTOR DE DECISÃO (prioridade P0→P5, ver docs/estrategia.md) ──
  let acao = 'Sem dados suficientes — repetir decide.js';
  if (S.premios > 0) acao = `P0 · RECOLHER ${S.premios} prémio(s) — Objetivos → Conquistas → tocar no prémio (~+23k)`;
  else if (S.energia !== null && S.energia < 30) acao = `P0 · DORMIR — energia ${S.energia}/100`;
  else if (S.promoPronta && S.faltam === 0) acao = 'P1 · PEDIR PROMOÇÃO — Perfil → "Chega para pedir"';
  else if (S.tarefas && /Comer/.test(S.tarefas) && S.hoje !== '3/3') acao = 'P1 · COMER na paragem dos candongueiros (+energia +barriga)';
  else if (S.turnos !== '?' && +S.turnos.split('/')[0] < +S.turnos.split('/')[1] && (S.energia === null || S.energia >= 30)) acao = `P1 · TRABALHAR turno (${S.turnos} hoje; faltam ${S.faltam ?? '?'} p/ promoção)`;
  else if (S.hoje !== '?' && S.hoje !== '3/3' && S.tarefas) acao = `P2 · CUMPRIR tarefas do dia (${S.hoje}) — ${S.tarefas.slice(0, 140)}`;
  else if (S.hoje === '3/3') acao = 'P4 · PUBLICAR no Muxima + reforçar poupança (0,5%/dia)';
  else acao = 'P4 · Publicar no Muxima (actividade da conta)';

  const rel = { quando: new Date().toISOString(), estado: S, recomendacao: acao };
  fs.writeFileSync('decide-latest.json', JSON.stringify(rel, null, 1));
  log('══ ESTADO ══');
  log(JSON.stringify(S, null, 1));
  log('══ RECOMENDAÇÃO ══');
  log(acao);
  await shot('fim');
  await browser.close();
})();
