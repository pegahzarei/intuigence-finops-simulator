// Every link in the page list, both scenarios, mixed so each move crosses between pages and scenarios
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
const BAD = /\bNaN\b|\bInfinity\b|\bundefined\b|\bnull\b|\$-|\[object/;
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const p = await (await b.newContext({ viewport: { width: 1536, height: 864 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.goto(FILE); await p.waitForTimeout(900);
  const settle = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => { const r = document.getElementById('results'), s = document.getElementById('seatresults'); return (!r || r.getAttribute('aria-busy') !== 'true') && (!s || s.getAttribute('aria-busy') !== 'true'); }, null, { timeout: 180000 }).catch(() => {}); await p.waitForTimeout(250); };
  // first open: from the setup page, before any simulator has run
  await p.click('#menuBtn'); await p.waitForTimeout(150);
  const first = await p.evaluate(() => ({ open: document.getElementById('navPane').open, exp: document.getElementById('menuBtn').getAttribute('aria-expanded'), cur: (document.querySelector('#navList [aria-current="page"]') || {}).dataset?.nav, focus: document.activeElement.dataset.nav, n: document.querySelectorAll('#navList button[data-nav]').length }));
  console.log('menu on setup:', JSON.stringify(first));
  const ids = await p.$$eval('#navList button[data-nav]', (bs) => bs.map((x) => x.dataset.nav));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  console.log('Escape closes:', !(await p.evaluate(() => document.getElementById('navPane').open)), '| focus back on menu button:', await p.evaluate(() => document.activeElement.id));
  const A = ids.filter((x) => x[0] === 'a'), S = ids.filter((x) => x[0] === 's'), order = [];
  for (let i = 0; i < Math.max(A.length, S.length); i++) { if (S[i]) order.push(S[i]); if (A[i]) order.push(A[i]); }
  const fails = [];
  for (const id of order) {
    await p.click('#menuBtn'); await p.waitForTimeout(80);
    await p.click(`#navList button[data-nav="${id}"]`);
    await settle();
    const r = await p.evaluate((id) => {
      const shown = (x) => { const e = document.getElementById(x); return !!e && !e.hidden; };
      const page = ['setup', 'how', 'numbers', 'seatNumbers', 'app', 'seatapp'].filter(shown);
      const pressed = (q, k) => { const e = document.querySelector(q); return e ? e.dataset[k] : ''; };
      const ae = document.activeElement, rect = ae ? ae.getBoundingClientRect() : null;
      return { page: page.join(','), scen: pressed('#setup [data-scenario][aria-pressed="true"]', 'scenario'), story: shown('story'), sstory: shown('seatStory'),
        view: pressed('#views [data-view][aria-pressed="true"]', 'view'), sview: pressed('#seatViews [data-sview][aria-pressed="true"]', 'sview'),
        ntab: (document.querySelector('#numbers [role="tab"][aria-selected="true"]') || {}).id, stab: (document.querySelector('#seatNumbers [role="tab"][aria-selected="true"]') || {}).id,
        dtab: (document.querySelector('.tabs [role="tab"][aria-selected="true"]') || {}).id,
        focus: ae ? (ae.id || ae.className || ae.tagName) : '', inView: rect ? rect.top >= -2 && rect.top < innerHeight : false, head: document.querySelector('.top .sample').textContent,
        about: (document.querySelector('#app footer details') || {}).open, src: (document.querySelector('.seatsrc details') || {}).open, open: document.getElementById('navPane').open,
        text: document.body.innerText, hash: location.hash };
    }, id);
    // what each link must show
    const want = [];
    const ag = id[0] === 'a';
    if (/-setup$/.test(id)) { want.push(['page', 'setup'], ['scen', ag ? 'agent' : 'seats']); }
    else if (/-how$/.test(id)) { want.push(['page', 'how'], ['scen', ag ? 'agent' : 'seats']); }
    else if (/-num/.test(id)) { want.push(['page', ag ? 'numbers' : 'seatNumbers']); const t = id.split('-')[2]; if (t) want.push([ag ? 'ntab' : 'stab', (ag ? 'numt-' : 'snumt-') + t]); }
    else { want.push(['page', ag ? 'app' : 'seatapp']); const story = /-story/.test(id); want.push([ag ? 'story' : 'sstory', story]); const v = story && id.split('-')[2]; if (v) want.push([ag ? 'view' : 'sview', v]); }
    if (/^a-tab-/.test(id)) want.push(['dtab', 't-' + id.slice(6)]);
    if (id === 'a-about') want.push(['about', true]);
    if (id === 's-full-sources') want.push(['src', true]);
    if (!/-(setup|how)$/.test(id)) want.push(['head', ag ? (r.head.startsWith('Sample rollout') ? 'agent text' : r.head) : 'Sample rollout with illustrative numbers']); want.push(['open', false]);
    const bad = want.filter(([k, v]) => r[k] !== v).map(([k, v]) => `${k}=${r[k]} (want ${v})`);
    const odd = r.text.match(BAD);
    if (odd) bad.push('odd text near ' + r.text.slice(Math.max(0, odd.index - 40), odd.index + 20));
    if (/-(full|tab)-|about|-decision/.test(id) && !r.inView) bad.push('landing not in view');
    // the menu marks where you are
    await p.click('#menuBtn'); await p.waitForTimeout(60);
    const cur = await p.evaluate(() => (document.querySelector('#navList [aria-current="page"]') || {}).dataset?.nav || '');
    await p.keyboard.press('Escape');
    const page = /-(full|tab)-|about/.test(id) ? id.slice(0, 1) + '-full' : /-num$/.test(id) ? null : /-story$/.test(id) ? null : id;
    if (page && cur !== page) bad.push(`menu marks ${cur} (want ${page})`);
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${id.padEnd(18)} -> ${r.page}${r.hash ? ' ' + r.hash : ''} | focus ${String(r.focus).slice(0, 28)} | marked ${cur}${bad.length ? ' | ' + bad.join('; ') : ''}`);
    if (bad.length) fails.push(id);
  }
  // a click on the shade behind the pane closes it
  await p.click('#menuBtn'); await p.mouse.click(1400, 400); await p.waitForTimeout(100);
  console.log('click outside closes:', !(await p.evaluate(() => document.getElementById('navPane').open)));
  console.log(`\n${order.length} links, ${fails.length} failed${fails.length ? ': ' + fails.join(', ') : ''}`);
  console.log('ERRORS', errs.length ? errs.join(' || ') : 'none');
  await b.close();
})();
