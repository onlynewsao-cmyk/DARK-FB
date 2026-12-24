// planos.js — rotinas de actividade por PLANO do dashboard (N-m6)
// modos: trabalhar | minijogos | evoluir | bilionario
// Cada rotina corre DENTRO de um ciclo da estação (browser aberto) até plano.fim.
// Fail-soft: cada passo reporta 'ultimo' em vez de rebentar o ciclo.
const { sleep } = require('./lib-fast');

// ── leitura do estado do jogo (J global) ──
async function lerJ(page) {
  return await Promise.race([
    page.evaluate(() => {
    if (typeof J === 'undefined' || !J) return null;
    const k = (x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x);
    return {
      fome: k(J.fome), humor: k(J.felicidade), energia: k(J.energia), saude: k(J.saude),
      solidao: k(J.solidao), forma: k(J.forma), stress: k(J.stress), sujidade: k(J.sujidade),
      bairro: J.bairro, kumbu: k(J.kumbu), turnos: J.turnos,
      ouro: k(J.ouro || 0), reputacao: k(J.reputacao ?? null), estudo: k(J.estudo ?? null),
      turnosTotal: J.turnos_total ?? null, salario: k(J.salario ?? J.salario_atual ?? null),
      casa: J.casa || J.endereco || null,
      turno: J.turno_em_curso ? { fim: J.turno_em_curso.fim } : null,
      emprego: J.emprego || null, cena: (typeof cena !== 'undefined' && cena) ? cena.tipo : null
    };
  }),
    new Promise((r) => setTimeout(() => r(null), 15000)),
  ]);
}

const txt = async (page) => (await page.evaluate(() => document.body.innerText)).replace(/\n{2,}/g, '\n').trim();
const tem = async (page, t) => (await txt(page)).includes(t);

// sai de um interior (Banco etc.): Mapa → item 'Saída' → Ir a pé → espera a rua
async function sairDoInterior(page, log) {
  const tipo = await page.evaluate(() => (typeof cena !== 'undefined' && cena) ? cena.tipo : null);
  if (tipo !== 'interior') return true;
  log('a sair do interior (Mapa → Saída → Ir a pé)…');
  const okMapa = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Mapa' && n(e.innerText).length < 20)[0];
    if (el) { el.click(); return true; }
    return false;
  });
  if (!okMapa) { log('sair: sem botão Mapa'); return false; }
  await sleep(3000);
  const sel = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const cands = [...document.querySelectorAll('button, a, [role=button], li, div, span')].filter((e) => {
      if (e.offsetParent === null) return false;
      const x = n(e.innerText);
      return /Saída$/.test(x) && x.length <= 14 && !/Entrada/.test(x);
    });
    cands.sort((a, b) => n(a.innerText).length - n(b.innerText).length);
    if (cands.length) { cands[0].click(); return n(cands[0].innerText); }
    return null;
  });
  if (!sel) { log('sair: item Saída não encontrado'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return false; }
  await sleep(1500);
  await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Ir a pé')[0];
    if (el) el.click();
  });
  for (let i = 0; i < 30; i++) {
    await sleep(2500);
    const t = await page.evaluate(() => (typeof cena !== 'undefined' && cena) ? cena.tipo : null);
    if (t && t !== 'interior') { log('na rua ✓ (' + t + ')'); return true; }
  }
  log('sair: não saiu em75s');
  return false;
}

// fecha telefone/folhas/banner até o HUD do mundo ('Mapa') estar acessível
async function fecharTudo(page) {
  for (let i = 0; i < 5; i++) {
    // banner de cookies — aceita (não bloqueia nada, mas limpa)
    if (await tem(page, 'Usamos cookies')) {
      await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Aceitar')[0];
        if (el) el.click();
      });
      await sleep(600);
    }
    // erro transitório do jogo ("Não foi possível ler o progresso guardado…")
    // — modal com "Tentar novamente" que bloqueia o ecrã; ele próprio reconhece
    const temErroJogo = await page.evaluate(() => {
      const t = document.body.innerText || '';
      return t.includes('Não foi possível'); // qualquer variante: progresso / negócio / negócios
    }).catch(() => false);
    if (temErroJogo) {
      const tentou = await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && ['Tentar novamente', 'Tentar de novo'].includes(n(e.innerText)))[0];
        if (el) { el.click(); return true; } return false;
      }).catch(() => false);
      await sleep(2500);
      if (tentou) continue;
      const rec = await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Recarregar o jogo')[0];
        if (el) { el.click(); return true; } return false;
      }).catch(() => false);
      if (rec) {
        try { await page.waitForFunction(() => /Kb/.test(document.body.innerText), null, { timeout: 30000 }); } catch {}
        await sleep(2000);
      }
      continue;
    }
    // já no mundo com botão Mapa?
    const mapaOk = await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      return [...document.querySelectorAll('button, a, [role=button], div, span')].some(e => e.offsetParent !== null && n(e.innerText) === 'Mapa' && n(e.innerText).length < 20);
    });
    if (mapaOk) return true;
    //1) fechaSheet (folhas)
    const fechouSheet = await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) { b.click(); return true; } return false; });
    if (fechouSheet) { await sleep(1200); continue; }
    //2) 'Fechar o telemóvel'
    const fechouTel = await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Fechar o telemóvel')[0];
      if (el) { el.click(); return true; }
      return false;
    });
    if (fechouTel) { await sleep(1200); continue; }
    //3) seta '‹' / voltar — primeiro por texto, depois zona do canto (SÓ elementos com .click())
    const back = await page.evaluate(() => {
      try {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const porTexto = [...document.querySelectorAll('button, a, [role=button]')]
          .filter(e => e.offsetParent !== null && ['‹', '←', 'Voltar', '<'].includes(n(e.innerText)))[0];
        if (porTexto && typeof porTexto.click === 'function') { porTexto.click(); return true; }
        const cands = [...document.querySelectorAll('button, a, [role=button], svg, span, div')].filter(e => {
          if (typeof e.click !== 'function') return false;           // SVG root não tem .click
          if (e.offsetParent === null) return false;
          const r = e.getBoundingClientRect();
          return r.width > 18 && r.width < 100 && r.height > 18 && r.height < 100 && r.left < 140 && r.top > 50 && r.top < 280;
        });
        if (cands.length) { cands[cands.length - 1].click(); return true; }
      } catch (e) {}
      return false;
    });
    if (back) { await sleep(1200); continue; }
    return false; // nada para fechar
  }
  return false;
}
const poll = async (fn, ms, passo = 1500) => {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(passo); }
  return null;
};

// ── comida (port de vida-auto passoComer + comida-auto escolher) ──
const ENERGIA_MEDIDA = { 'Café angolano': 6, 'Café': 6, 'Café com leite': 5 };
function energiaEst(nome, humor) {
  if (ENERGIA_MEDIDA[nome] != null) return ENERGIA_MEDIDA[nome];
  if (humor >= 5) return 3;
  if (humor >= 4) return 2;
  return 1;
}
function parseMenu(texto) {
  const itens = [];
  const t = (texto || '').replace(/\r/g, '');
  const re = /([^\n]+)\n\s*Barriga \+(\d+)\s*·\s*Humor \+(\d+)\s*\n\s*([\d.,]+)\s*Kb/g;
  let m;
  while ((m = re.exec(t))) {
    const nome = m[1].trim();
    if (/Barriga|Humor|Kb|opções|queres/.test(nome)) continue;
    itens.push({ nome, barriga: +m[2], humor: +m[3], preco: +m[4].replace(/\./g, '') });
  }
  return itens;
}
function escolher(menu, estado) {
  const { fome, humor, energia } = estado;
  const limiar = 10;
  if (fome < limiar) {
    const falta = limiar - fome;
    const cand = menu.filter(p => p.barriga >= falta);
    if (cand.length) {
      cand.sort((a, b) => a.preco - b.preco);
      return { ...cand[0], motivo: `gate: fome ${fome} +${cand[0].barriga} ≥10, o mais barato` };
    }
    const best = [...menu].sort((a, b) => (b.barriga / b.preco) - (a.barriga / a.preco))[0];
    return { ...best, motivo: 'gate: máximo barriga/Kb' };
  }
  if (energia != null && energia < 45) {
    const cafe = menu.find(p => /caf[ée]/i.test(p.nome));
    if (cafe) return { ...cafe, motivo: `energia ${energia} <45: café +${energiaEst(cafe.nome, cafe.humor)}` };
  }
  const scored = menu.map(p => {
    const e = energiaEst(p.nome, p.humor);
    const util = p.humor * 2 + e * 2 + p.barriga * 1;
    const utilReal = humor >= 100 ? (e * 2 + p.barriga * 1) : util;
    return { ...p, energiaEst: e, util, ratio: utilReal / p.preco };
  }).sort((a, b) => b.ratio - a.ratio);
  return { ...scored[0], motivo: 'máx utilidade/Kb' };
}

async function comer(page, log) {
  const J = await lerJ(page);
  if (!J || J.fome >= 35) return null;

  // sai de telefone/folhas PRIMEIRO — HUD/Mapa só existem no mundo (estava preso no Perfil!)
  if (!((await txt(page)).includes('O que queres fazer?') || (await txt(page)).includes('Barriga +'))) {
    await fecharTudo(page); // sairDoInterior só se a cena não tiver comida (poupa42s quando já se está na rua)
  }

  // ── diálogo directo do jogo ("Vai comer!" com Comer/Aqui perto) — aparece quando fome bloqueia ──
  const temFomeDialog = (await txt(page)).includes('demasiada fome') || (await txt(page)).includes('Vai comer');
  if (temFomeDialog) {
    log('comer: overlay de fome — usa o atalho do jogo');
    await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && ['Comer', 'Aqui perto'].includes(n(e.innerText)))[0];
      if (el) el.click();
    });
    await sleep(3000);
    // pode abrir escolha de lugar perto → escolhe o primeiro de comida
    const t2 = await txt(page);
    if (!t2.includes('O que queres fazer?')) {
      await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const cands = [...document.querySelectorAll('button, a, [role=button], div, span')]
          .filter(e => e.offsetParent !== null && /Paragem|candongueiro|Café|Cantina|Quiosque|Padaria|Restaurante/i.test(n(e.innerText)) && n(e.innerText).length < 60);
        const el = cands.find(c => /Paragem|candongueiro/i.test(n(c.innerText))) || cands[0]; // paragem primeiro
        if (el) el.click();
      });
      await sleep(3000);
    }
    // a partir daqui o fluxo comum (O que queres fazer? → Comer e beber → menu → escolher → pagar)
  }

  // já na folha de comida (veio do overlay do jogo)? → senão abre o café da cena → senão Mapa
  let naFolha = (await txt(page)).includes('O que queres fazer?') || (await txt(page)).includes('Barriga +');
  if (!naFolha) {
    const abrirComida = () => page.evaluate(async () => {
      if (typeof cena === 'undefined' || typeof abrirLugar !== 'function') return 'sem-fn';
      const o = cena.objetos.find(x => x.spec && x.spec.nome === 'Paragem de candongueiros') // PONTO DE COMIDA (o utilizador)
             || cena.objetos.find(x => x.spec && x.spec.nome === 'Café da Baixa')
             || cena.objetos.find(x => x.spec && x.spec.acao && x.spec.acao.some(a => a.t === 'comida' || a.t === 'comer'));
      if (!o) return 'sem-cafe-cena';
      try { await abrirLugar(o); return 'ok'; } catch (e) { return 'erro'; }
    });
    let ab = await abrirComida();
    if (ab === 'sem-cafe-cena' || ab === 'sem-fn') {
      await sairDoInterior(page, log); // interior (Banco…) não tem paragem/caf — sai para a rua
      ab = await abrirComida();
    }
    if (ab === 'ok') {
      await poll(async () => (await tem(page, 'O que queres fazer?')), 8000, 1200);
      naFolha = true;
    } else {
      // ── fallback: Mapa → lugar de comida → Ir a pé → espera chegar (funciona em qualquer bairro) ──
      log('comer: sem café na cena (' + ab + ') — vai pelo Mapa');
      await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
      await sleep(800);
      const temMapa = await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Mapa' && n(e.innerText).length < 20)[0];
        if (el) { el.click(); return true; }
        return false;
      });
      if (!temMapa) { log('comer: botão Mapa não encontrado'); return null; }
      await sleep(3000);
      // a lista inicial é só "à volta" (ex.: só saídas do Banco) → USA A BUSCA "Procurar um lugar"
      let lugar = null;
      const busca = page.locator('input[type="search"]:visible').first(); // rótulo "Procurar um lugar" (label.mg-busca)
      const temBusca = await busca.isVisible({ timeout: 3000 }).catch(() => false);
      if (temBusca) {
        for (const termo of ['Paragem', 'candongueiro', 'Café', 'Cantina', 'Quiosque', 'Padaria', 'Restaurante', 'Mercado']) {
          await busca.fill(termo);
          await sleep(2200);
          const r = await page.evaluate((termo) => {
            const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
            const cands = [...document.querySelectorAll('button, a, [role=button], li, div, span')]
              .filter(e => e.offsetParent !== null && new RegExp(termo, 'i').test(n(e.innerText))
                && n(e.innerText).length < 60 && !/Procurar|Toca no mapa/.test(n(e.innerText)));
            cands.sort((a, b) => n(a.innerText).length - n(b.innerText).length);
            if (cands.length) { cands[0].click(); return n(cands[0].innerText).slice(0, 40); }
            return null;
          }, termo);
          if (r) { lugar = r; break; }
        }
      }
      if (!lugar) {
        // fallback: clica directamente na lista actual se tiver comida
        lugar = await page.evaluate(() => {
          const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
          const cands = [...document.querySelectorAll('button, a, [role=button], div, span')]
            .filter(e => e.offsetParent !== null && /Paragem|candongueiro|Café|Cantina|Quiosque|Padaria|Restaurante|Mercado|Tenda/i.test(n(e.innerText)) && n(e.innerText).length < 70);
          const pref = cands.find(c => /Paragem|candongueiro/i.test(n(c.innerText)));
          if (pref) { pref.click(); return n(pref.innerText).slice(0, 40); } // paragem primeiro
          cands.sort((a, b) => n(a.innerText).length - n(b.innerText).length);
          if (cands.length) { cands[0].click(); return n(cands[0].innerText).slice(0, 40); }
          return null;
        });
      }
      if (!lugar) { log('comer: sem lugar de comida no Mapa (busca+lista falharam)'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
      log('comer: mapa → ' + lugar + ' — a ir a pé…');
      await sleep(2500);
      if (await tem(page, 'Ir a pé')) {
        await page.evaluate(() => {
          const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
          const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Ir a pé')[0];
          if (el) el.click();
        });
      }
      // caminhada até ao destino — abre a folha do lugar automaticamente
      const chegou = await poll(async () => (await tem(page, 'O que queres fazer?')), 150000, 3000);
      if (!chegou) { log('comer: não chegou ao lugar em150s'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
      naFolha = true;
    }
  }
  if (!(await tem(page, 'Barriga +'))) {
    await page.evaluate(() => {
      const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && /Comer e beber/i.test(norm(e.innerText)) && norm(e.innerText).length < 60)[0];
      if (el) el.click();
    });
    await sleep(3000);
  }
  const menu = parseMenu(await txt(page));
  if (!menu.length) { log('comer: menu vazio'); return null; }
  const escolha = escolher(menu, { fome: J.fome, humor: J.humor, energia: J.energia });
  log(`COMER: ${escolha.nome} (${escolha.preco} Kb) — ${escolha.motivo}`);
  const ok = await page.evaluate((nome) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const rows = [...document.querySelectorAll('.row, li, div')].filter(e => e.offsetParent !== null && (e.innerText || '').includes(nome) && /\d[\d.]*\s*Kb/.test(e.innerText || '') && norm(e.innerText).length < 220);
    rows.sort((a, b) => norm(a.innerText).length - norm(b.innerText).length);
    const row = rows[0]; if (!row) return false;
    const btn = [...row.querySelectorAll('button, a, [role=button]')].find(b => /\d[\d.]*\s*Kb/.test(b.innerText || ''));
    if (!btn) return false; btn.click(); return true;
  }, escolha.nome);
  if (!ok) { log('comer: clique falhou'); return null; }
  await sleep(4000);
  for (const x of ['Comer', 'Confirmar', 'Sim', 'Pagar', 'Pedir']) {
    if (await tem(page, x)) { await page.evaluate((t) => { const n = (s) => (s || '').replace(/\s+/g, ' ').trim(); const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === t)[0]; if (el) el.click(); }, x); await sleep(3000); break; }
  }
  const j2 = await poll(async () => { const j = await lerJ(page); return j && j.kumbu < J.kumbu ? j : null; }, 20000, 1500);
  log('comer: ' + (j2 ? `ok fome→${j2.fome}` : 'sem confirmação'));
  await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
  await sleep(1000);
  return escolha;
}

async function dormir(page, log) {
  const J = await lerJ(page);
  if (!J || J.energia >= 35) return null;
  await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Casa' && n(e.innerText).length < 30)[0];
    if (el) el.click();
  });
  await sleep(2500);
  const temDormir = await poll(async () => await tem(page, 'Dormir'), 8000, 1200);
  if (temDormir) {
    await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      for (const t of ['Dormir em casa da família', 'Dormir na pensão', 'Dormir']) {
        const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && n(e.innerText) === t)[0];
        if (el) { el.click(); return; }
      }
    });
    await sleep(3000);
    for (const x of ['Sim', 'Confirmar']) {
      if (await tem(page, x)) { await page.evaluate((t) => { const n = (s) => (s || '').replace(/\s+/g, ' ').trim(); const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === t)[0]; if (el) el.click(); }, x); await sleep(3000); break; }
    }
    const j2 = await poll(async () => { const j = await lerJ(page); return j && j.energia > J.energia + 10 ? j : null; }, 60000, 2500);
    log('DORMIR: ' + (j2 ? `energia ${J.energia}→${j2.energia}` : 'sem efeito'));
    await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
    await sleep(800);
    return j2;
  }
  log('dormir: folha não abriu');
  await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
  return null;
}

// ── passadeira (minijogo provado — correr em Fortaleza) ──
async function passadeira(page, log) {
  const J = await lerJ(page);
  if (!J) return null;
  // sai de telefone/folhas/interiores PRIMEIRO — Fortaleza só existe na cena de rua
  await fecharTudo(page);
  await sairDoInterior(page, log);
  await page.evaluate(() => { window.__tilesAuto = true; });
  let r = await page.evaluate(async () => {
    if (typeof cena === 'undefined' || typeof abrirLugar !== 'function') return 'sem-fn';
    const o = cena.objetos.find(x => x.spec && x.spec.nome === 'Fortaleza de São Miguel');
    if (!o) return 'sem-fortaleza';
    try { await abrirLugar(o); return 'ok'; } catch (e) { return 'erro'; }
  });
  if (r !== 'ok') {
    // fallback: Mapa → Fortaleza → Ir a pé → chega à cena → tenta de novo
    log('passadeira: ' + r + ' — vai de Mapa à Fortaleza');
    const noMapa = await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Mapa' && n(e.innerText).length < 20)[0];
      if (el) { el.click(); return true; }
      return false;
    });
    if (!noMapa) { log('passadeira: sem botão Mapa'); return null; }
    await sleep(3000);
    const okLugar = await page.evaluate(() => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const el = [...document.querySelectorAll('button, a, [role=button], div, span')]
        .filter(e => e.offsetParent !== null && /Fortaleza/i.test(n(e.innerText)) && n(e.innerText).length < 70)[0];
      if (el) { el.click(); return true; }
      return false;
    });
    if (!okLugar) { log('passadeira: Fortaleza não está no Mapa'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
    await sleep(2500);
    if (await tem(page, 'Ir a pé')) {
      await page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Ir a pé')[0];
        if (el) el.click();
      });
      log('passadeira: a caminhar até à Fortaleza…');
      // espera a Fortaleza aparecer na cena (caminhada até90s)
      await poll(async () => page.evaluate(() =>
        typeof cena !== 'undefined' && cena && cena.objetos &&
        cena.objetos.some(x => x.spec && x.spec.nome === 'Fortaleza de São Miguel')
      ), 90000, 3000);
    }
    r = await page.evaluate(async () => {
      if (typeof cena === 'undefined' || typeof abrirLugar !== 'function') return 'sem-fn';
      const o = cena.objetos.find(x => x.spec && x.spec.nome === 'Fortaleza de São Miguel');
      if (!o) return 'sem-fortaleza-ainda';
      try { await abrirLugar(o); return 'ok'; } catch (e) { return 'erro'; }
    });
    if (r !== 'ok') { log('passadeira: ' + r + ' (caminhada pode estar a decorrer — retry no próximo passo)'); return null; }
  }
  const folha = await poll(async () => (await txt(page)).includes('Correr'), 12000, 1200);
  if (!folha) { log('passadeira: sem folha'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
  await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Correr' && n(e.innerText).length < 30)[0];
    if (el) el.click();
  });
  await sleep(2500);
  const btn = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent !== null && ['Grátis', '1.500 Kb'].includes((x.innerText || '').trim()));
    if (b.length) { b[0].click(); return (b[0].innerText || '').trim(); }
    return null;
  });
  if (!btn) { log('passadeira: sem botão jogar'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
  const temCome = await poll(async () => await tem(page, 'Toca para começar'), 12000, 1200);
  if (temCome) {
    await page.evaluate(() => { const c = document.querySelector('.mj-come'); if (c) c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await sleep(1500);
    const j2 = await poll(async () => { const j = await lerJ(page); return j && (j.forma > J.forma || j.humor > J.humor) ? j : null; }, 150000, 3000) || await lerJ(page);
    log(`PASSADEIRA: forma ${J.forma}→${j2.forma} humor ${J.humor}→${j2.humor}`);
    await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
    return { antes: J, depois: j2 };
  }
  log('passadeira: modal não abriu');
  await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
  return null;
}

// ── universidade (evoluir: módulo com propina) ──
async function estudar(page, log) {
  const J = await lerJ(page);
  if (!J) return null;
  if (J.energia < 35) { log('evoluir: energia <35 (espera)'); return null; }
  // Telemóvel → Universidade
  const abriu = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    // abrir Telemóvel (menu do mundo) se preciso
    const tel = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && ['Telemóvel', 'Celular'].includes(n(e.innerText)))[0];
    if (tel) { tel.click(); return 'abriu-menu'; }
    return 'menu-ja-aberto?';
  });
  await sleep(2000);
  const uni = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && /Universidade/i.test(n(e.innerText)) && n(e.innerText).length < 60)[0];
    if (el) { el.click(); return true; }
    return false;
  });
  if (!uni) { log('evoluir: app Universidade não encontrada'); return null; }
  await sleep(3500);
  // procurar acção de estudo
  const acao = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const cands = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && /Frequentar|Estudar|módulo|Aulas|Cursar/i.test(n(e.innerText)) && n(e.innerText).length < 80);
    if (cands.length) { cands[0].click(); return n(cands[0].innerText).slice(0, 60); }
    return null;
  });
  if (!acao) { log('evoluir: acção de estudo não encontrada (folha: ' + (await txt(page)).slice(0, 120).replace(/\n/g, ' | ') + ')'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
  await sleep(3000);
  for (const x of ['Sim', 'Confirmar', 'Pagar']) {
    if (await tem(page, x)) { await page.evaluate((t) => { const n = (s) => (s || '').replace(/\s+/g, ' ').trim(); const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === t)[0]; if (el) el.click(); }, x); await sleep(4000); break; }
  }
  const j2 = await poll(async () => { const j = await lerJ(page); return j && j.kumbu < J.kumbu ? j : null; }, 25000, 1500) || await lerJ(page);
  log(`EVOLUIR: ${acao} — kumbu ${J.kumbu}→${j2.kumbu} energia ${J.energia}→${j2.energia}`);
  await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
  await sleep(800);
  return { acao, antes: J, depois: j2 };
}

// ── empresas: investir o excedente (bilionario) ──
async function investir(page, log) {
  const J = await lerJ(page);
  if (!J || J.kumbu < 50000) return null; // reserva mínima — só excedente
  await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const tel = [...document.querySelectorAll('button, a, [role=button], div')].filter(e => e.offsetParent !== null && ['Telemóvel', 'Celular'].includes(n(e.innerText)))[0];
    if (tel) tel.click();
  });
  await sleep(2000);
  const ok = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div, span')].filter(e => e.offsetParent !== null && /^Empresas$/i.test(n(e.innerText)))[0];
    if (el) { el.click(); return true; }
    return false;
  });
  if (!ok) { log('investir: app Empresas não achada'); return null; }
  await sleep(3000);
  // procurar lista de empresas com investimento disponível
  const r = await page.evaluate(() => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const btns = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && /Investir/i.test(n(e.innerText)) && n(e.innerText).length < 60);
    if (btns.length) { btns[0].click(); return n(btns[0].innerText).slice(0, 50); }
    return null;
  });
  if (!r) { log('investir: sem botão Investir visível'); await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); }); return null; }
  await sleep(2500);
  for (const x of ['Confirmar', 'Sim', 'Investir']) {
    if (await tem(page, x)) { await page.evaluate((t) => { const n = (s) => (s || '').replace(/\s+/g, ' ').trim(); const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === t)[0]; if (el) el.click(); }, x); await sleep(3500); break; }
  }
  const j2 = await lerJ(page);
  log(`INVESTIR: ${r} — kumbu ${J.kumbu}→${j2 ? j2.kumbu : '?'}`);
  await page.evaluate(() => { const b = document.querySelector('.fechaSheet'); if (b) b.click(); });
  return { r, antes: J, depois: j2 };
}

// eventos de vida (malária etc.) — escolhe a opção segura e espera o modal sair
async function resolverEventos(page, log) {
  const t = await txt(page);
  if (!t.includes('Não te sentes bem')) return false;
  const J = await lerJ(page);
  const podePagar = J && J.kumbu >= 5000;
  const alvo = podePagar ? 'Ir já à farmácia' : 'Aguentar e seguir o dia';
  const ok = await page.evaluate((alvo) => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const el = [...document.querySelectorAll('button, a, [role=button], div')]
      .filter(e => e.offsetParent !== null && n(e.innerText).startsWith(alvo) && n(e.innerText).length < 160)[0];
    if (el) {
      const filho = [...el.querySelectorAll('button, a, [role=button], span, div')]
        .find(x => (x.innerText || '').trim() === '›');
      if (filho && typeof filho.click === 'function') filho.click(); else el.click();
      return true;
    }
    return false;
  }, alvo);
  if (ok) {
    log('evento: malária → ' + alvo + ' (a confirmar…)');
    for (let i = 0; i < 20; i++) { // o UI reage devagar — testado: modal sai em ~10-60s
      await sleep(3000);
      if (!(await txt(page)).includes('Não te sentes bem')) { log('evento: resolvido ✓'); return true; }
    }
    log('evento: modal ainda visível — repete no próximo passo');
    return false;
  }
  log('evento: malária visível mas opção não encontrada');
  return false;
}

// ═══ PRINCIPAL ═══
// H = { log, writeProgress, execTurno } — injetados pela estação
async function executarPlano(page, plano, H) {
  const { log, writeProgress, execTurno } = H;
  const fim = new Date(plano.fim).getTime();
  const prog = {
    modo: plano.modo, comecou: new Date().toISOString(), fim: plano.fim,
    turnos: 0, passos: 0, ultimo: 'iniciar…', historico: []
  };
  const anota = (s) => {
    prog.ultimo = `${new Date().toTimeString().slice(0, 8)} · ${s}`;
    prog.historico.push(prog.ultimo);
    if (prog.historico.length > 40) prog.historico.shift();
    log(`[plano:${plano.modo}] ${s}`);
    writeProgress(prog);
  };
  anota('plano iniciado (duração ' + plano.duracaoMin + ' min)');
  let espera = 0;
  let tycoonNaoSuporta = null; // N-m9: true = nenhum negócio com minijogo nesta sessão (não repete)

  while (Date.now() < fim) {
    try {
      const J = await lerJ(page);
      if (!J) { anota('J não lido (sessão?) — espera 30s'); await sleep(30000); continue; }

      // eventos de vida primeiro (malária etc. bloqueiam tudo)
      await resolverEventos(page, log);

      // fim antecipado: sem energia e sem conseguir dormir
      if (plano.modo === 'trabalhar' || plano.modo === 'bilionario') {
        // ── turno em curso → espera terminar ──
        if (J.turno) {
          anota(`turno em curso — espera (${J.turno.fim})`);
          await poll(async () => { const j = await lerJ(page); return j && !j.turno; }, 180000, 5000);
          continue;
        }
        // ── gate fome <15 → come (turno bloqueia perto de10 — margem) ──
        if (J.fome < 15) {
          const c = await comer(page, log);
          anota(c ? `comeu: ${c.nome}` : 'fome bloqueia — tenta de novo em 45s');
          if (!c) { await sleep(45000); continue; }
          continue;
        }
        // ── energia <30 → dorme ──
        if (J.energia < 30) {
          const d = await dormir(page, log);
          anota(d ? `dormiu: energia→${d.energia}` : 'energia baixa — espera regeneração (60s)');
          if (!d) { await sleep(60000); espera++; if (espera >= 20) { anota('energia não recupera — plano suspenso'); break; } continue; }
          continue;
        }
        espera = 0;

        // ── executa turno (trabalhar) ──
        if (plano.modo === 'trabalhar') {
          const rt = await execTurno(page, log);
          if (rt && rt.ok) { prog.turnos++; anota(`turno ok (${prog.turnos} no plano) — caixa ${rt.caiu}`); }
          else anota('turno: ' + (rt && rt.motivo ? rt.motivo : 'falhou') + ' — retry em 90s');
          if (!rt || !rt.ok) await sleep(90000);
          continue;
        }

        // ── bilionario: turno + investir excedente ──
        if (plano.modo === 'bilionario') {
          const rt = await execTurno(page, log);
          if (rt && rt.ok) { prog.turnos++; anota(`turno ok (${prog.turnos}) — caixa ${rt.caiu}`); }
          else anota('turno: ' + (rt && rt.motivo ? rt.motivo : 'falhou'));
          if (Math.random() < 0.5) {
            const inv = await investir(page, log);
            if (inv) anota(`investiu: ${inv.r} — kumbu ${inv.antes.kumbu}→${inv.depois ? inv.depois.kumbu : '?'}`);
          }
          await sleep(60000);
          continue;
        }
      }

      if (plano.modo === 'minijogos') {
        // cuidados básicos em TODOS os modos: fome primeiro (bloqueia o jogo todo)
        if (J.fome < 15) {
          const c = await comer(page, log);
          anota(c ? `comeu: ${c.nome}` : 'fome bloqueia — tenta de novo em 45s');
          if (!c) await sleep(45000);
          continue;
        }
        if (J.energia < 40) {
          anota('energia <40 para jogar — espera (60s)');
          await sleep(60000); espera++;
          if (espera >= 20) { anota('energia esgotada — plano suspenso'); break; }
          continue;
        }
        espera = 0;
        // N-m9:1º o minijogo do PRÓPRIO negócio (só tipos com botão Jogar); se não suportar → passadeira
        if (tycoonNaoSuporta !== true) {
          const jt = await jogarNegocio(page, log, 10);
          if (jt && jt.ok) {
            prog.passos++;
            anota(`tycoon ok (${prog.passos}) — nível ${jt.tycoon && jt.tycoon.nivel != null ? jt.tycoon.nivel : '?'} · recolheus ${jt.recolheus || 0}`);
            await sleep(30000);
            continue;
          }
          if (jt && jt.motivo === 'sem-jogar') {
            tycoonNaoSuporta = true;
            anota('nenhum negócio com minijogo — sigo com passadeira');
          } else {
            anota('tycoon: ' + (jt && jt.motivo ? jt.motivo : 'falhou') + ' — tento passadeira');
          }
        }
        const r = await passadeira(page, log);
        prog.passos++;
        anota(r ? `passadeira ok (${prog.passos}) — forma ${r.antes.forma}→${r.depois.forma}` : 'passadeira indisponível — retry 60s');
        await sleep(30000);
        continue;
      }

      if (plano.modo === 'evoluir') {
        if (J.fome < 15) { // cuidado básico: come primeiro em qualquer modo
          const c = await comer(page, log);
          anota(c ? `comeu: ${c.nome}` : 'fome bloqueia — tenta de novo em 45s');
          if (!c) await sleep(45000);
          continue;
        }
        if (J.energia < 35) {
          anota('energia <35 para estudar — espera (60s)');
          await sleep(60000); espera++;
          if (espera >= 30) { anota('energia esgotada — plano suspenso'); break; }
          continue;
        }
        espera = 0;
        const r = await estudar(page, log);
        prog.passos++;
        anota(r ? `estudou: ${r.acao} (${prog.passos})` : 'estudo indisponível — retry 90s');
        await sleep(90000);
        continue;
      }

      anota('modo desconhecido: ' + plano.modo);
      break;
    } catch (e) {
      anota('erro de passo: ' + (e && e.message ? e.message.slice(0, 120) : e));
      await sleep(30000);
    }
  }

  prog.ultimo = 'plano concluído: ' + prog.modo + ' · turnos=' + prog.turnos + ' · passos=' + prog.passos;
  log(prog.ultimo); // N-m7: vai para o feed do dashboard
  writeProgress(prog);
  return prog;
}

// ── N-m9: JOGAR no próprio negócio — Telemóvel → Empresas → Jogar → minigame tycoon (servir) ──
// Port de vida-auto.servirMinigame: recolher notas + varrimento da sala (acções automáticas
// ao passar perto). Corre DENTRO do ciclo; flag `jogarEmpresa` da conta é limpa pela estação.
async function jogarNegocio(page, log, minutos, alvoNome) {
  minutos = minutos || 10;
  const say = log || ((s) => console.log('[jogar] ' + s));
  const click = async (t) => page.evaluate((t) => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const all = [...document.querySelectorAll('button, a, [role=button], [onclick], div, span, label, li')].filter(e => e.offsetParent !== null);
    const pick = (arr) => arr.sort((a, b) => n(a.innerText).length - n(b.innerText).length)[0];
    let el = pick(all.filter(e => n(e.innerText) === t));
    if (!el) el = pick(all.filter(e => n(e.innerText).startsWith(t) && n(e.innerText).length <= t.length + 70));
    if (el) { (el.closest('button') || el).click(); return true; } return false;
  }, t);
  // abre Empresas com confirmação da secção (o ecrã pode ficar em branco após o Gerir)
  const abrirEmpresas = async (alvo) => {
    await Promise.race([fecharTudo(page).catch(() => {}), new Promise((r) => setTimeout(r, 20000))]);
    // N-m13: DIRECTO por JS — o jogo expõe a global abrirTelemovel(appId) e a app
    // 'empresas' está registada na grelha (telemovel.js). Muito mais fiável do que
    // clicar (emoji no botão, grelha que não abria, etc.). Fallback = cliques.
    const rD = await Promise.race([page.evaluate(() => {
      if (typeof abrirTelemovel === 'function') { try { abrirTelemovel('empresas'); return 'directo'; } catch (e) { return 'erro:' + String(e).slice(0, 60); } }
      return false;
    }), new Promise((x) => setTimeout(() => x(false), 8000))]);
    if (rD !== 'directo') {
      const rT = await Promise.race([page.evaluate(() => {
        const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
        const all = [...document.querySelectorAll('button, a, [role=button], [onclick], div, span, label, li')].filter(e => e.offsetParent !== null);
        const tem = (e) => { const t = n(e.innerText); return t === 'Telemóvel' || t === '📱' || t.includes('Telemóvel') || t.includes('telemóvel'); };
        const cand = all.filter(tem).sort((a, b) => n(a.innerText).length - n(b.innerText).length)[0];
        if (cand) { (cand.closest('button') || cand).click(); return true; }
        window.__telDiag = all.map(e => n(e.innerText)).filter(t => /empres|📱|telem|phone/i.test(t)).slice(0, 8);
        return false;
      }), new Promise((x) => setTimeout(() => x(false), 8000))]);
      if (rT !== true) {
        const diag = await safeEv(() => window.__telDiag || [], 3000).catch(() => []);
        return 'sem-telemovel' + (Array.isArray(diag) && diag.length ? ' · ecrã tem: ' + diag.join(' | ').slice(0, 200) : '');
      }
      await sleep(2000);
      const rE = await Promise.race([click('Empresas'), new Promise((x) => setTimeout(() => x(false), 8000))]);
      if (rE !== true) return 'sem-empresas';
    } else {
      say('jogar: empresas aberto por JS (abrirTelemovel) ✓');
      await sleep(2500);
    }
    for (let i = 0; i < 14; i++) {
      await sleep(1500);
      const t = await Promise.race([
        page.evaluate(() => document.body.innerText).catch(() => ''),
        new Promise((r) => setTimeout(() => r(''), 6000)),
      ]) || '';
      if (t.includes('OS TEUS NEGÓCIOS')) {
        // N-m14d: o header aparece ANTES dos cartões — o render depende do fetch
        // resolver e, no servidor, o main thread saturado atrasa-o → espera-os (até90s)
        for (let c = 0; c < 30; c++) {
          const rC = await Promise.race([
            page.evaluate(() => {
              const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
              return [...document.querySelectorAll('[data-emp], [data-neg], li, .card, article, [class*=emp], [class*=neg]')]
                .filter(e => e.offsetParent !== null && n(e.innerText).length > 3 && n(e.innerText).length < 220).length;
            }).catch(() => 0),
            new Promise((r2) => setTimeout(() => r2(0), 4000)),
          ]);
          if (rC > 0) {
            say(`jogar: ${rC} cartão(ões) prontos ✓`);
            // N-m15: dump dos rótulos dos cartões (achar o Casting)
            try {
              const nomes = await Promise.race([
                page.evaluate(() => {
                  // N-m15b: o MESMO selector do clique dos cartões (os nomes das empresas)
                  const n2 = (s) => (s || '').replace(/\s+/g, ' ').trim();
                  const alvos = [...document.querySelectorAll('[data-emp], [data-neg], li, .card, article, [class*=emp], [class*=neg]')]
                    .filter((e) => e.offsetParent !== null && n2(e.innerText).length > 3 && n2(e.innerText).length < 220);
                  const vistos = [];
                  for (const a of alvos) { const t = n2(a.innerText).slice(0, 90); if (t && !vistos.includes(t)) vistos.push(t); if (vistos.length >= 8) break; }
                  return vistos;
                }).catch(() => []),
                new Promise((r3) => setTimeout(() => r3([]), 4000)),
              ]);
              if (Array.isArray(nomes) && nomes.length) say('jogar CARTÕES: ' + nomes.join(' || ').slice(0, 700));
            } catch (e) {}
            // N-m14g: a lista do telemóvel fecha-se sozinha em ~30-60s — clica o
            // cartão do alvo NO INSTANTE em que os cartões aparecem
            if (alvo) {
              const rT = await page.evaluate((alvo) => {
                const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
                const todos = [...document.querySelectorAll('[data-emp], [data-neg], li, .card, article, [class*=emp], [class*=neg]')]
                  .filter(e => e.offsetParent !== null && n(e.innerText).length > 3 && n(e.innerText).length < 220);
                const partes = String(alvo || '').split(/\s+/).filter(Boolean);
                const ultima = partes[partes.length - 1] || '';
                const primeiro = partes[0] || '';
                const el = todos.find(e => n(e.innerText).includes(alvo))
                  || (ultima && ultima !== alvo ? todos.find(e => n(e.innerText).includes(ultima)) : null)
                  || (primeiro && primeiro !== alvo ? todos.find(e => n(e.innerText).includes(primeiro)) : null);
                if (el) { el.click(); return 'ok:' + n(el.innerText).replace(/\n/g, ' / ').slice(0, 70); }
                return 'sem:' + JSON.stringify(todos.map(e => n(e.innerText).replace(/\n/g, ' ').slice(0, 44)).slice(0, 6));
              }, alvo).catch((e) => 'erro:' + String(e && e.message || e).slice(0, 50));
              say('jogar: cartão clicado já → ' + rT);
              if (String(rT).startsWith('ok')) return 'ok-cartao';
            }
            return 'ok';
          }
          await sleep(3000);
        }
        say('jogar: header ok mas SEM cartões em90s');
        return 'ok';
      }
      // erro transitório do jogo no carregamento ("Não foi possível carregar os
      // negócios") — clica "Tentar novamente" e continua à espera
      if (t.includes('Não foi possível') && t.includes('Tentar novamente')) {
        await page.evaluate(() => {
          const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
          const el = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText) === 'Tentar novamente')[0];
          if (el) { el.click(); return true; } return false;
        }).catch(() => {});
        continue;
      }
      if (i === 13) {
        const snip = String(t).replace(/\s+/g, ' ').slice(0, 140);
        return 'sem-lista[' + snip + ']';
      }
    }
    return 'sem-lista';
  };
  // alvoNome = negócio pedido no dashboard (ex.: "Fresquinha") — clica SÓ nesse cartão
  // tri-state: 'ok' | 'sem-botoes' (lista sem Jogar nenhum) | 'sem-alvo' (Há Jogar mas não no alvo)
  const clickJogar = (alvo) => page.evaluate((alvo) => {
    const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
    // o rótulo é o SPAN curto («Jogar»/«🎮 Jogar») DENTRO do cartão — escolhe o MAIS CURTO
    // (o cartão inteiro também casa "Jogar" e abriria o painel de detalhe em vez do tycoon)
    const btns = [...document.querySelectorAll('button, a, [role=button]')]
      .filter(e => {
        if (e.offsetParent === null) return false;
        const t = n(e.innerText);
        return t === 'Jogar' || (t.length <= 14 && t.endsWith('Jogar')) || (t.length <= 60 && t.startsWith('Jogar'));
      })
      .sort((a, b) => n(a.innerText).length - n(b.innerText).length);
    if (!btns.length) return 'sem-botoes';
    if (alvo) {
      for (const b of btns) {
        let el = b;
        for (let i = 0; i < 7 && el; i++, el = el.parentElement) {
          if (n(el.innerText).includes(alvo)) { b.click(); return 'ok'; }
        }
      }
      return 'sem-alvo';
    }
    btns[0].click(); return 'ok';
  }, alvo || null);

  // N-m14b: reafirmar os knobs do tycoon antes de abrir (o objeto pode ser recriado)
  try {
    const kn = await safeEv(() => {
      const V = window.VNBPerformance;
      if (!V) return 'sem-VNB';
      try { if (V.setPreference) V.setPreference('minimo'); } catch (e) {}
      try { if (V.useLight) V.useLight(); } catch (e) {}
      try { Object.defineProperty(V, 'startupTimeout', { get: () => 900000, configurable: true }); } catch (e) {}
      return 'ok';
    }, 5000);
    if (kn) say('jogar: knobs tycoon: ' + kn);
  } catch {}
  let onde = await abrirEmpresas(alvoNome);
  if (onde !== 'ok' && onde !== 'ok-cartao') { say('jogar: ' + onde); await fecharTudo(page); return { ok: null, motivo: onde }; }
  // N-m14g: 'ok-cartao' = o cartão do alvo JÁ foi clicado (a lista fecha-se sozinha)
  // → salta a fase clickJogar (que dava 'sem-botoes' e morria em 'sem-jogar')
  let estado = onde === 'ok-cartao' ? 'ok' : 'sem-botoes';
  if (estado !== 'ok') {
    await sleep(1200);
    const rJ = await Promise.race([
      clickJogar(alvoNome),
      new Promise((x) => setTimeout(() => x('timeout'), 5000)),
    ]);
    estado = rJ === 'timeout' ? 'ok' : rJ;
  }
  if (estado !== 'ok') {
    const msg = estado === 'sem-alvo'
      ? `jogar: "${alvoNome}" não tem minijogo (só turnos)`
      : (alvoNome ? `jogar: "${alvoNome}" — lista sem botões Jogar` : 'jogar: sem botão Jogar (nenhum negócio com minijogo)');
    say(msg);
    await Promise.race([fecharTudo(page).catch(() => {}), new Promise((r) => setTimeout(r, 15000))]);
    return { ok: null, motivo: estado === 'sem-alvo' ? 'alvo-sem-jogar' : 'sem-jogar' };
  }
  await sleep(2500);
  // ── ANTI-PENDURA: o renderer (WebGL software-GL no servidor) pode bloquear o
  //    event-loop e o page.evaluate fica SEM timeout para sempre → TUDO com corrida ──
  const safeEv = (fn, ms) => Promise.race([
    page.evaluate(fn).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), ms || 6000)),
  ]);
  const safeClick = async (t, ms) => {
    const r = await Promise.race([
      click(t).catch(() => false),
      new Promise((x) => setTimeout(() => x(false), ms || 7000)),
    ]);
    return r === true;
  };
  const safeFechar = () => Promise.race([
    fecharTudo(page).catch(() => {}),
    new Promise((r) => setTimeout(r, 9000)),
  ]);
  const preDeadline = Date.now() + 600000; // N-m13:10min — o GL do servidor (SwiftShader) é MUITO lento a abrir a sala
  // o jogo pode ter aberto o modal "Não foi possível ler o progresso guardado…"
  // no próprio clique Jogar ("tenta novamente antes de jogar") — limpa e segue
  const errAqui = await safeEv(() => {
    const t = document.body.innerText || '';
    return t.includes('Não foi possível ler o progresso') || t.includes('Não foi possível abrir o negócio');
  }, 5000);
  if (errAqui === true) {
    say('jogar: erro do jogo ao abrir o negócio — tenta novamente');
    await safeClick('Tentar novamente', 6000);
    await sleep(3000);
  }
  // N-m14f: REMOVIDO o ciclo de rótulos "Entrar…" aqui — correva ANTES de o detalhe
  // abrir (5x7s =35s perdidos na lista) e a rota do cartão já tem o seu próprio
  // Entrar (data-g="tycoon" + rótulos) mais abaixo.
  // ── ENTRAR:1) directo (span «Jogar» → abrirTycoon);2) fallback PROVADO à mão:
  //    cartão → detalhe → «Entrar na discoteca»;3) espera total até4min ──
  let dentro = false;
  // N-m13: erros do console + sonda do canvas/GL a cada60s — diagnóstico de "não abre"
  if (!page._tcLog) {
    page._tcLog = true;
    const vistos = [];
    const anota = (tipo, t) => {
      t = String(t || '').slice(0, 130);
      if (!t || vistos.includes(t)) return;
      vistos.push(t);
      if (vistos.length <= 8) say('jogar ' + tipo + ': ' + t);
    };
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') anota('console:' + m.type(), m.text()); });
    page.on('pageerror', (e) => anota('pageerror', e && e.message || e));
    page.on('requestfailed', (r) => anota('reqfalhou', (r.url() || '').slice(-90) + ' ' + ((r.failure() || {}).errorText || '')));
    page.on('crash', () => { try { say('💥 PÁGINA CRASHOU (renderer morreu)'); } catch (e) {} });
    page.on('close', () => { try { say('🔒 página fechada'); } catch (e) {} });
  }
  let sondaA = 0;
  const esperarTycoon = async (msTotal) => {
    const fim = Date.now() + msTotal;
    while (Date.now() < fim && !dentro) {
      dentro = await safeEv(() => !!document.querySelector('#tycoon'), 5000) === true;
      if (Date.now() - sondaA > 45000) {
        sondaA = Date.now();
        const s = await Promise.race([
          page.evaluate(() => {
            let vivo;
            try { vivo = document.readyState; } catch (e) { return { vivo: 'MORTA' }; }
            const t = document.querySelector('#tycoon');
            const car = document.querySelector('#tyCarregar');
            let webgl = 'sem-funcao';
            try { webgl = (typeof temWebGL === 'function') ? 'funcao-existe' : 'sem-funcao'; } catch (e) { webgl = 'erro'; } // NÃO chamar temWebGL() aqui: cria contexto WebGL e trava a página
            const aberto = (typeof tycoonAberto !== 'undefined') ? !!tycoonAberto : 'sem-var';
            return { vivo, temTycoon: !!t, carregar: car ? (car.innerText || '').replace(/\s+/g, ' ').slice(0, 90) : '-', webgl, aberto };
          }),
          new Promise((r) => setTimeout(() => r({ vivo: 'TIMEOUT-sonde' }), 4500)),
        ]);
        say('tycoon sonda2: ' + JSON.stringify(s));
      }
      if (!dentro) await sleep(2000);
    }
    return dentro;
  };
  await esperarTycoon(3000); // N-m14e: curta — a lista do telemóvel fecha-se; vai direto ao cartão
  if (!dentro && alvoNome) {
    say('jogar: directo não abriu — tenta cartão → detalhe → Entrar');
    const rCard = await page.evaluate((alvo) => {
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      // candidatos: qualquer elemento clicável que pareça um cartão de negócio
      const todos = [...document.querySelectorAll('[data-emp], [data-neg], li, .card, article, [class*=emp], [class*=neg]')]
        .filter(e => e.offsetParent !== null && n(e.innerText).length > 3 && n(e.innerText).length < 220);
      const visiveis = [...new Set(todos)].slice(0, 14).map(e => n(e.innerText).replace(/\n/g, ' / ').slice(0, 64));
      const achar = (pred) => todos.find(pred);
      //1) nome completo2) última palavra (ex.: "Malanje" — a lista pode cortar "· Malanje")
      const partes = String(alvo || '').split(/\s+/).filter(Boolean);
      const ultima = partes[partes.length - 1] || '';
      const primeiro = partes[0] || '';
      let alvoEl = achar(e => n(e.innerText).includes(alvo))
        || (ultima && ultima !== alvo ? achar(e => n(e.innerText).includes(ultima)) : null)
        || (primeiro && primeiro !== alvo ? achar(e => n(e.innerText).includes(primeiro)) : null);
      if (alvoEl) { alvoEl.click(); return 'ok:' + n(alvoEl.innerText).replace(/\n/g, ' / ').slice(0, 70) + ' || ecrã: ' + JSON.stringify(visiveis).slice(0, 340); }
      return 'sem-cartao || ecrã: ' + JSON.stringify(visiveis).slice(0, 400);
    }, alvoNome).catch((e) => 'erro-eval:' + String(e && e.message || e).slice(0, 60));
    say('jogar: cartão → ' + rCard);
    await sleep(3000);
    // N-m14c: DIRECTO por data-g="tycoon" (o botão real — empresas.js l402) + diagnóstico
    const rEntrar = await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-g="tycoon"]')].find(e => e.offsetParent !== null);
      if (b) { b.click(); return 'ok-data-g'; }
      const n = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const cands = [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText).startsWith('Entrar'));
      window.__entrarDiag = cands.map(e => n(e.innerText).replace(/\n/g, ' ').slice(0, 44)).slice(0, 6);
      return 'sem-bt';
    }).catch(() => 'erro-eval');
    say('jogar: entrar → ' + rEntrar);
    if (rEntrar !== 'ok-data-g') {
      const diag = await safeEv(() => window.__entrarDiag || [], 3000).catch(() => []);
      say('jogar: botões Entrar visíveis: ' + JSON.stringify(diag));
      for (const lbl of ['Entrar na discoteca', 'Entrar na cantina', 'Entrar no salão', 'Entrar na loja', 'Entrar e gerir']) {
        if (await safeClick(lbl, 7000)) { say('jogar: entrou por rótulo "' + lbl + '"'); break; }
        await sleep(700);
      }
    }
    await safeClick('Sim', 5000); await sleep(1500);
    await esperarTycoon(Math.max(30000, preDeadline - Date.now()));
  }
  if (!dentro) await esperarTycoon(Math.max(0, preDeadline - Date.now()));
  if (!dentro) { say('jogar: tycoon não abriu em10min (renderer do servidor) — ver sonda/console acima'); await safeFechar(); return { ok: null, motivo: 'nao-entrou' }; }
  say(`jogar: dentro do tycoon — ${minutos} min a servir`);
  // N-m14o: linha de base do estado (o jogo já vem com pagos de sessões anteriores!)
  let pagoBase = 0, servBase = 0;
  try {
    const bl = await Promise.race([
      page.evaluate(() => {
        const j = (typeof tycoonAberto !== 'undefined' && tycoonAberto && tycoonAberto.jogo);
        if (!j) return null;
        const st = (typeof j.estado === 'function') ? j.estado() : j.estado;
        return st ? [Number((st.pago && st.pago.gasosa) || 0), Number(st.servidos || 0)] : null;
      }).catch(() => null),
      new Promise((r) => setTimeout(() => r(null), 6000)),
    ]);
    if (Array.isArray(bl)) { pagoBase = bl[0]; servBase = bl[1]; say(`tycoon base: pago.gasosa=${pagoBase} servidos=${servBase}`); }
    else say('tycoon base: não leu (usa0/0)');
  } catch (e) {}
  await sleep(2500);
  for (const b of ['Continuar', 'OK', 'Avançar', 'Fechar']) await safeClick(b, 5000); // modais de tutorial
  await sleep(800);

  // N-m9: lê o MEDIDOR do tycoon (nível + clientes faltam + notas + globals caixa/coroas)
  const lerTycoon = () => page.evaluate(() => {
    const t = (document.querySelector('#tycoon') || document.body).innerText || '';
    const g = (re) => { const x = t.match(re); return x ? x[1] : null; };
    const out = {
      nivel: g(/Nível (\d+)/),
      faltam: g(/faltam (\d+) clientes/),
      recolher: g(/Recolher tudo\s*\n?\s*(\d+)/),
    };
    try { if (typeof window.caixa !== 'undefined') out.caixaG = JSON.stringify(window.caixa).slice(0, 200); } catch (e) {}
    try { if (window.tycoonCoroas && Object.keys(window.tycoonCoroas).length) out.coroas = JSON.stringify(window.tycoonCoroas).slice(0, 200); } catch (e) {}
    try { if (window.filaCaixaTycoon && Object.keys(window.filaCaixaTycoon).length) out.fila = JSON.stringify(window.filaCaixaTycoon).slice(0, 200); } catch (e) {}
    // N-m9: rank da empresa no minijogo (chip 🏆 do tycoon: "3.º · semana")
    try { out.rank = ((document.querySelector('#tyRankT') || {}).innerText || '').trim() || null; } catch (e) {}
    // N-m9: DINHEIRO DO DIA — "Para a empresa hoje:29.858 Kb /1.148.400 Kb"
    try { const mH = t.match(/Para a empresa hoje:\s*([\d.,]+)\s*\/\s*([\d.,]+)/); if (mH) out.hoje = mH[1] + ' de ' + mH[2]; } catch (e) {}
    return out;
  });
  let tycoonIni = null, tycoonFim = null;
  try {
    tycoonIni = await Promise.race([lerTycoon(), new Promise((r) => setTimeout(() => r(null), 8000))]);
    if (tycoonIni) say(`tycoon: nível ${tycoonIni.nivel} · faltam ${tycoonIni.faltam} clientes · recolher ${tycoonIni.recolher}`);
  } catch (e) {}

  // DRAG com MOUSE (CDP touch pendura no servidor; mouse provado local ✓)
  const drag = async (x1, y1, x2, y2, ms) => {
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    const steps = Math.max(12, Math.round(ms / 110)), per = Math.max(40, Math.round(ms / steps));
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps);
      await sleep(per);
    }
    await page.mouse.up();
    await sleep(350);
  };
  const W = await safeEv(() => window.innerWidth, 5000) || 1080;
  const H = await safeEv(() => window.innerHeight, 5000) || 2200;
  const cx = Math.round(W / 2), cy = Math.round(H / 2);
  // N-m13: passadas LONGAS (4-5s de arrasto = o personagem anda a sério até ao
  // balcão/fogão/mesas) num padrão de varredura + uma paragem no centro (balcão)
  const rotas = [
    { dx: -W * 0.24, dy: -H * 0.10, ms: 4500 }, { dx: W * 0.24, dy: -H * 0.10, ms: 4500 },
    { dx: W * 0.24, dy: H * 0.10, ms: 4500 }, { dx: -W * 0.24, dy: H * 0.10, ms: 4500 },
    { dx: 0, dy: -H * 0.14, ms: 4000 }, { dx: 0, dy: H * 0.14, ms: 4000 },
    { dx: -W * 0.20, dy: 0, ms: 4000 }, { dx: W * 0.20, dy: 0, ms: 4000 },
    { dx: 0, dy: 0, ms: 3000 }, // parado no centro — a servir ao pé do balcão
  ];
  const fim = Date.now() + minutos * 60000;
  // ── BLINDAGEM: o renderer do tycoon pode bloquear no servidor (software-GL) —
  // TUDO aqui tem timeout: evaluate com race, drag com race, e corrida global ──
  const ev = (fn, ms) => Promise.race([
    page.evaluate(fn).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), ms || 6000)),
  ]);
  let crashed = false;
  try { page.on('crash', () => { crashed = true; }); } catch (e) {}

  const servir = async () => {
    let tick = 0, recolheus = 0;
    let dicaAntes = '', tentDir = 0, dirIdx = 0, sigAntes = '', fase = 'balcao'; // N-m14m/n: servo + fases
    // N-m14r: DEAD-RECKONING — a posição estimada do personagem (mundo), integrada a
    // cada arrasto via a ISO inversa (calibrada: s≈12.7px por unidade de mundo)
    let posM = [0, 5]; // o centro da sala (estimativa inicial)
    const ISO_S = 12.7;
    while (Date.now() < fim && !crashed) {
      const aberto = await ev(() => !!document.querySelector('#tycoon'));
      if (aberto === false) break; // resposta clara: o minigame terminou
      tick++; // null = sem resposta (ocupado) → segue até ao fim do tempo
      try {
        const rNotas = await ev(() => {
          const b = [...document.querySelectorAll('button')].find(e => e.offsetParent !== null && /^Recolher tudo\s*\n?\s*[1-9]/.test((e.innerText || '').trim()));
          if (b) { b.click(); return true; } return false;
        }, 5000);
        if (rNotas) { recolheus++; say('recolheu notas ✓'); await sleep(700); }
        // N-m14m: SERVO DE DIRECÇÃO guiado pela DICA (não há API de movimento nem
        // câmara exposta — o motor é interno). A DICA diz o objectivo actual:
        //  · "comprar/quadrado" → o personagem JÁ LÁ ESTÁ: PARA e compra
        //  · "balcão/buscar"    → a estação/balcão (3, 9.9) — a geleira fica no balcão
        //  · "levar/mesa"       → a mesa3 (-1.3, 3.6)
        // A direcção no ecrã: palpite ISO2:1 + busca; TRAVA a que faz a DICA mudar.
        const dicaAgora = await ev(() => { const el = document.querySelector('#tyDica'); return el ? (el.innerText || '') : ''; }, 3000) || '';
        if (dicaAgora && dicaAgora !== dicaAntes) { dicaAntes = dicaAgora; tentDir = 0; /* mudou = a direcção estava a servir */ }
        // N-m14n: o SINAL REAL é o dinheiro/servidos mudarem (a DICA é pegajosa)
        try {
          const e5 = await ev(() => { const j2 = (typeof tycoonAberto !== 'undefined' && tycoonAberto && tycoonAberto.jogo); if (!j2) return null; const st2 = (typeof j2.estado === 'function') ? j2.estado() : j2.estado; return st2 ? [st2.caixa, st2.servidos, (st2.pago && st2.pago.gasosa) || 0] : null; }, 3000);
          if (Array.isArray(e5)) {
            const sig = e5.join('/');
            // N-m14o/p: a fase com baselines que ACTUALIZAM após cada serve
            //  · servidos subiu → serviu! → baselines actualizam → volta ao BALCÃO
            //  · pago subiu (vs. o actual) → a busca feita → ENTREGA na mesa2
            let novaFase = fase;
            if (e5[1] > servBase) { novaFase = 'balcao'; servBase = e5[1]; pagoBase = e5[2]; say(`tycoon SERVIU! (servidos=${e5[1]}) — baselines → ${pagoBase}/${servBase}`); }
            else if (e5[2] > pagoBase) novaFase = 'entrega';
            else if (fase === 'entrega' && e5[2] === pagoBase) novaFase = 'balcao'; // a entrega não contou — volta a servir
            if (novaFase !== fase) { say(`tycoon FASE: ${fase} → ${novaFase}` + (novaFase === 'entrega' ? ' (a busca feita — levar à mesa2)' : ' (balcão — sentar/fetch)')); fase = novaFase; tentDir = 0; }
            if (sig !== sigAntes) { if (sigAntes) say('tycoon SINAL: ' + sigAntes + ' → ' + sig); sigAntes = sig; }
          }
        } catch (e) {}
        if (/comprar|quadrado/i.test(dicaAgora)) {
          if (tick % 4 === 0) say('dica=PARAR (comprar) — a ficar no quadrado');
        } else {
          // N-m14n: MÁQUINA DE FASES — a única mesa COMPRADA é a mesa2 (-4.6,7);
          // a mesa3 é quadrado de compra ($40), não serve. A fase muda pelo SINAL:
          // o pagamento (pago.gasosa) = a busca feita → ENTREGA na mesa2;
          // servidos a mudar → volta a BALCÃO (o próximo cliente).
          const alvo = (fase === 'entrega' || /levar|leva|mesa/i.test(dicaAgora)) ? [-4.6, 7] : [3, 9.9];
          // a direcção DESDE a posição estimada (não da origem!)
          const ix = alvo[0] - posM[0], iy = alvo[1] - posM[1];

          // ISO2:1 com o y INVERTIDO — calibrado pela foto do utilizador: o balcão
          // (gasosa@3,9.9) aparece em CIMA-ESQUERDA → screenY ∝ -(x+y)/2
          const cands = [
            [ix - iy, -(ix + iy) / 2],          // palpite ISO (a câmara vê do outro lado)
            [-(ix - iy), (ix + iy) / 2],        // oposto
            [-iy, ix], [iy, -ix],               // as rotações90/270
            [1, 0], [-1, 0], [0, 1], [0, -1],   // os eixos
          ];
          tentDir++;
          if (tentDir > 6) { dirIdx = (dirIdx + 1) % cands.length; tentDir = 0; } // N-m14t: persistência — as mesas distantes precisam de mais arrastos
          const [ux, uy] = cands[dirIdx];
          const lenD = Math.hypot(ux, uy) || 1;
          const arr = 280;
          const dxT2 = Math.round(ux / lenD * arr), dyT2 = Math.round(uy / lenD * arr);
          await Promise.race([
            drag(cx, cy, cx + dxT2, cy + dyT2, 3500),
            new Promise((r2) => setTimeout(() => r2('drag-timeout'), 14000)),
          ]);
          // N-m14r: integrar a posição — a ISO inversa: Sx=s(X-Y), Sy=-s(X+Y)/2
          // → X = (Sx - 2*(-Sy... )) hmm: X-Y = Sx/s ; X+Y = -2*Sy/s
          const dX = (dxT2 / ISO_S - 2 * (-dyT2 / ISO_S)) / 2 * -1; // resolvido abaixo em comentário
          // directo: X = (Sx/s + 2*Sy/s)/2 com Sy o dyT2 (down+) e a convenção Sy=-s(X+Y)/2
          // → X+Y = -2*dyT2/s ; X-Y = dxT2/s → X = (dxT2/s - 2*dyT2/s)/2 ... ver comentário
          const sx = dxT2 / ISO_S, sy = dyT2 / ISO_S;
          // X - Y = sx ; X + Y = -2*sy → X = (sx - 2*sy)/2 ; Y = (-sx - 2*sy)/2
          // N-m14s: amortecido (o arrasto real é menor que o comandado) + CLAMP à sala
          posM[0] = Math.max(-15, Math.min(14, posM[0] + (sx - 2 * sy) / 2 * 0.5));
          posM[1] = Math.max(-3, Math.min(13, posM[1] + (-sx - 2 * sy) / 2 * 0.5));
          if (tick % 6 === 0) say(`servo[${fase}]: pos≈(${posM[0].toFixed(1)},${posM[1].toFixed(1)}) alvo=(${alvo[0]},${alvo[1]}) dir=${dirIdx}`);

        }
        if (tick % 4 === 0) { await ev(() => { const n = (s) => (s || '').replace(/\s+/g, ' ').trim(); for (const t2 of ['Comprar', 'Confirmar', 'Sim', 'Continuar', 'OK', 'Avançar']) { const el = [...document.querySelectorAll('button, [role=button], div, span')].filter(e => e.offsetParent !== null && n(e.innerText) === t2)[0] || [...document.querySelectorAll('button, [role=button]')].filter(e => e.offsetParent !== null && n(e.innerText).startsWith(t2) && n(e.innerText).length <= 40)[0]; if (el) { el.click(); return true; } } return true; }, 4000); }
        if (tick % 5 === 0) {
          try {
            const tc2 = await Promise.race([lerTycoon(), new Promise((r3) => setTimeout(() => r3(null), 6000))]);
            if (tc2) say(`a servir: nível ${tc2.nivel || '?'} · faltam ${tc2.faltam || '?'} clientes · recolher ${tc2.recolher || 0}`);
          } catch (e) {}
          // N-m13: DIAGNÓSTICO do motor — o que tem o tycoonAberto.jogo (movimento/servir)?
          try {
            const est = await ev(() => {
              const out = {};
              try { out.tycoonAberto = typeof tycoonAberto === 'undefined' ? 'nao-existe' : (tycoonAberto ? ('obj jogo=' + (tycoonAberto.jogo ? 'sim' : 'nao')) : String(tycoonAberto)); } catch (e) { out.tycoonAberto = 'erro'; }
              try { out.TYCOON = typeof window.TYCOON === 'undefined' ? 'nao' : Object.keys(window.TYCOON).slice(0, 12); } catch (e) {}
              // N-m14i: API do JOGO — a função corre NA PÁGINA (sem `say`!): devolve strings
              try {
                const j = (typeof tycoonAberto !== 'undefined' && tycoonAberto && tycoonAberto.jogo) ? tycoonAberto.jogo : null;
                if (j) {
                  const jk = Object.keys(j);
                  out.jogoKeys = jk.slice(0, 13).join(',') + ' …RESTA(' + Math.max(0, jk.length - 13) + '):' + jk.slice(13).join(',');
                  // procura CHAVES de movimento/câmara/personagem
                  out.movKeys = jk.filter((k) => /andar|mover|cena|camera|player|jogador|pos|servir|fogao|balcao|touch|pointer|input|update|tick/i.test(k)).join(',') || 'nenhuma';
                  // N-m14k: MAPA — TYCOON.QUADRADOS (o chão) e PRATOS (as comidas) para
                  // achar o BALCÃO (a dica manda: "fica ao pé do balcão para sentar")
                  try {
                    const Q = window.TYCOON && window.TYCOON.QUADRADOS;
                    if (Q) {
                      // N-m14q: TODOS os ids (45) — procurar o PERSONAGEM (eu/jogador/player)
                      const todos = Object.keys(Q);
                      out.idsA = todos.slice(0, 24).join(',');
                      out.idsB = todos.slice(24).join(',');
                      const achar = todos.filter((k) => /eu|jog|play|pos|avatar|person|mov/i.test(k));
                      if (achar.length) out.playerTile = achar.map((k) => { const t = Q[k] || {}; return k + '@' + t.x + ',' + t.y; }).join(' | ');
                      // LAYOUT COMPLETO: id|nome|x|y de cada tile (45) — para achar balcão/fogão/mesas
                      const rel = Object.keys(Q).map((k) => ({ k, t: Q[k] || {} }))
                        .filter(({ t }) => t.preco != null || t.estacao || t.balcao || t.fogao || /balc|fog|caixa|compra|quadrado/i.test(String(t.nome || '') + String(t.id || '')))
                        .map(({ t }) => (t.id || '?') + ':' + (t.nome || '?') + '@' + (t.x != null ? t.x : '?') + ',' + (t.y != null ? t.y : '?') + (t.preco != null ? '$' + t.preco : '') + (t.estacao ? '[' + t.estacao + ']' : ''));
                      out.quadA = 'relevantes(' + rel.length + '): ' + rel.slice(0, 10).join(' | ');
                      out.quadB = rel.slice(10, 20).join(' | ');
                    } else out.quad = 'sem-QUADRADOS';
                    // chaves do estado (para achar a posição do personagem)
                    try { const e3 = (typeof j.estado === 'function') ? j.estado() : j.estado; out.estadoKeys = e3 && typeof e3 === 'object' ? Object.keys(e3).join(',') : typeof e3; } catch (e) {}
                  // N-m14n: a FILA de pedidos (seq) e os objectivos — a mesa do cliente!
                  try { const e4 = (typeof j.estado === 'function') ? j.estado() : j.estado; out.seq = e4 && e4.seq != null ? JSON.stringify(e4.seq).slice(0, 500) : String(e4 && e4.seq); } catch (e) { out.seq = 'erro'; }
                    const P = window.TYCOON && window.TYCOON.PRATOS;
                    if (P) out.pratos = 'keys:' + Object.keys(P).slice(0, 8).join(',') + ' || ' + JSON.stringify(P).slice(0, 200);
                  } catch (e) { out.quad = 'erro:' + String(e && e.message || e).slice(0, 60); }
                  try { const e2 = (typeof j.estado === 'function') ? j.estado() : j.estado; out.jogoEstado = JSON.stringify(e2).slice(0, 900); } catch (e) { out.jogoEstado = 'erro:' + String(e && e.message || e).slice(0, 80); }
                  // N-m14j: TUTORIAL — o texto do passo actual + a dica (é isso que manda no 'do zero')
                  try {
                    const g = (s) => { const el = document.querySelector(s); return el ? (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '-'; };
                    out.passo = g('#tyPassoN') + ' | ' + g('#tyPassoT');
                    out.dica = g('#tyDica');
                    out.bolso = g('#tyBolso');
                  } catch (e) {}
                } else { out.jogoKeys = 'sem-jogo'; }
              } catch (e) { out.jogoKeys = 'dump-erro:' + String(e && e.message || e).slice(0, 60); }
              try {
                const el = document.querySelector('#tycoon');
                out.el = el ? (el.tagName + '.' + String(el.className || '').slice(0, 40) + ' :: ' + (el.innerText || '').replace(/\s+/g, ' ').slice(0, 200)) : 'sem-#tycoon';
              } catch (e) {}
              try { out.globals = Object.keys(window).filter((k) => /tycoon/i.test(k)).slice(0, 15); } catch (e) {}
              try {
                const scripts = [...document.querySelectorAll('script[src]')].map((s) => s.src).filter((s) => /tycoon|minijogo/i.test(s));
                out.scripts = scripts.slice(0, 5);
              } catch (e) {}
              return out;
            }, 6000);
            if (est) {
              say('tycoon motor: ' + JSON.stringify(est).slice(0, 620));
              if (est.jogoKeys) say('tycoon JOGO keys: ' + String(est.jogoKeys).slice(0, 700));
              if (est.jogoEstado) say('tycoon JOGO estado: ' + String(est.jogoEstado).slice(0, 900));
              if (est.passo && est.passo !== ' | -') say('tycoon TUTORIAL: ' + est.passo);
              if (est.dica && est.dica !== '-') say('tycoon DICA: ' + est.dica.slice(0, 200));
              if (est.idsA) say('tycoon IDS A: ' + String(est.idsA).slice(0, 400));
              if (est.idsB) say('tycoon IDS B: ' + String(est.idsB).slice(0, 400));
              if (est.playerTile) say('tycoon PLAYER TILE: ' + String(est.playerTile).slice(0, 200));
              if (est.quadA) say('tycoon LAYOUT A: ' + String(est.quadA).slice(0, 950));
              if (est.quadB) say('tycoon LAYOUT B: ' + String(est.quadB).slice(0, 950));
              if (est.estadoKeys) say('tycoon estado keys: ' + String(est.estadoKeys).slice(0, 300));
              if (est.seq != null) say('tycoon SEQ: ' + String(est.seq).slice(0, 520));
              if (est.movKeys) say('tycoon MOV keys: ' + String(est.movKeys).slice(0, 300));
              if (est.pratos) say('tycoon PRATOS: ' + String(est.pratos).slice(0, 300));
            }
          } catch (e) {}
        }
      } catch (e) { say('jogar: tick erro ' + String(e && e.message || e).slice(0, 60)); }
    }
    return { tick, recolheus, crashed };
  };

  const res = await Promise.race([
    servir(),
    new Promise((r) => setTimeout(() => r({ timeout: true, tick: 0, recolheus: 0 }), minutos * 60000 + 120000)),
  ]);
  const recolheus = res.recolheus || 0;
  if (res.timeout) say('jogar: timeout do servir (renderer ocupado) — a sair');
  if (res.crashed) say('jogar: página do minigame crashou — a sair');

  // leitura final do medidor ANTES de sair (com race)
  try {
    tycoonFim = await Promise.race([lerTycoon(), new Promise((r) => setTimeout(() => r(null), 6000))]);
  } catch (e) {}

  // sair do tycoon: 'Sair' → Sim; senão ✕/Escape — tudo com race global9s
  try {
    await Promise.race([
      (async () => {
        await page.evaluate(() => { const bb = [...document.querySelectorAll('button')].find(e => (e.innerText || '').trim() === 'Sair' && e.offsetParent !== null); if (bb) bb.click(); }).catch(() => {});
        await sleep(1400);
        await click('Sim'); await sleep(1800);
        const aberto = await ev(() => !!document.querySelector('#tycoon'));
        if (aberto) {
          await page.evaluate(() => {
            const n = (s2) => (s2 || '').replace(/\s+/g, ' ').trim();
            const x = [...document.querySelectorAll('button, [role=button], div, span')].filter(e => e.offsetParent !== null && ['\u2715', '\u00d7', 'X', 'Fechar', 'Sair'].includes(n(e.innerText)) && n(e.innerText).length < 6)[0];
            if (x) (x.closest('button') || x).click();
          }).catch(() => {});
          await sleep(1500);
          const ainda = await ev(() => !!document.querySelector('#tycoon'));
          if (ainda) { await page.keyboard.press('Escape').catch(() => {}); await sleep(1500); }
        }
      })(),
      new Promise((r) => setTimeout(r, 12000)),
    ]);
  } catch (e) {}
  const aindaAberto = (await ev(() => !!document.querySelector('#tycoon'), 4000)) !== false;
  say(`jogar: fim (${recolheus}x recolher · nível ${tycoonFim && tycoonFim.nivel} · faltam ${tycoonFim && tycoonFim.faltam}${aindaAberto ? ' · ainda aberto → fechar' : ''})`);
  await Promise.race([fecharTudo(page), new Promise((r) => setTimeout(r, 15000))]);
  return { ok: true, minutos, recolheus, aindaAberto, tycoon: tycoonFim || tycoonIni };
}

module.exports = { executarPlano, lerJ, jogarNegocio, fecharTudo };
