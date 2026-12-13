// lib-fast.js — helpers partilhados de todos os scripts do 3Dnavegador.
// Perfil RÁPIDO medido com bench.js: bloqueia font/mídia + domcontentloaded
// → ~20% menos tempo até o HUD estar pronto (ex.: 4988ms → 4182ms).
const { chromium, devices } = require('playwright');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openGame(storageState = 'state.json', opts = {}) {
  const launchOpts = { headless: true };
  if (process.env.CHROMIUM_PATH) launchOpts.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(launchOpts);
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'pt-PT',
    storageState: opts.fullState ? storageState : storageState,
  });
  const page = await ctx.newPage();
  // perfil rápido: não descarregar fontes nem mídia (o jogo não precisa delas para jogar)
  await page.route('**/*', (route) => {
    const t = route.request().resourceType();
    if (t === 'font' || t === 'media') return route.abort();
    route.continue();
  });
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(20000);
  await page.goto('https://vidanabanda.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 25000 });
  await sleep(1500);
  return { browser, page };
}

// Clique por texto exato, com fallback startsWith (padrão vencedor dos act1–act13)
const jsClick = (page) => (t) => page.evaluate((t) => {
  const all = [...document.querySelectorAll('button, a, [role=button], [onclick], div, span, label, li')].filter(e => e.offsetParent !== null);
  let best = null;
  for (const e of all) if ((e.innerText || '').trim() === t) best = e;
  if (!best) for (const e of all) { const txt = (e.innerText || '').trim(); if (txt.startsWith(t) && txt.length <= t.length + 70) best = e; }
  if (best) { best.click(); return true; }
  return false;
}, t);

module.exports = { sleep, openGame, jsClick };
