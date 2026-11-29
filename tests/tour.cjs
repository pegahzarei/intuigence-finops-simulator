// Tour check: runs the short tour and every chapter on the built file, and fails on a stop that does not load,
// a caption that could not read its numbers, a ring that is missing, a product name the screen does not carry,
// a click the tour should block, or a switch it should put back.
const { chromium } = require('playwright');
const fs = require('fs');
const FILE = require('./config.cjs').FILE;
const EXE = require('./config.cjs').CHROME;
const OUT = require('./config.cjs').out('tour');
const SHOTS = process.argv.includes('shots');
(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const problems = [], rec = { short: [], full: [], ms: {} };
  await p.goto(FILE); await p.waitForTimeout(1500);
  const setup = await p.evaluate(() => ({ call: !!document.getElementById('tourCall') && document.getElementById('tourCall').checkVisibility(), meta: document.getElementById('tourCallMeta').textContent, kick: document.getElementById('setupKick').textContent, btn: document.getElementById('tourBtn').checkVisibility() }));
  rec.setup = setup;
  if (!setup.call || !setup.btn) problems.push('setup: the tour invitation or the top-bar button is not showing');
  const wait = async (i) => { await p.waitForFunction((i) => { const s = window.Tour.state(); return s && s.i === i && !s.busy; }, i, { timeout: 200000 }); await p.waitForTimeout(250); };
  const look = async (kind, i, n) => {
    const r = await p.evaluate(() => {
      const s = window.Tour.state(), st = window.Tour.STOP[s.key], log = window.__tourLog[window.__tourLog.length - 1];
      const ring = document.getElementById('tourRing'), rr = ring.getBoundingClientRect(), card = document.getElementById('tourCard');
      const at = typeof st.at === 'function' ? st.at() : st.at;
      const els = (Array.isArray(at) ? at : [at]).flatMap((x) => (typeof x === 'string' ? [...document.querySelectorAll(x)] : x ? [x] : [])).filter((e) => e.checkVisibility());
      const text = els.map((e) => e.innerText).join(' ').replace(/\s+/g, ' ');
      const missing = (st.shows || []).filter((w) => !text.includes(w));
      return { key: s.key, title: document.getElementById('tourH').textContent, kick: document.getElementById('tourKick').textContent, caption: document.getElementById('tourP').textContent, miss: log ? log.miss : ['no log'], next: document.getElementById('tourNext').textContent,
        ring: !ring.hidden && rr.width > 20 && rr.height > 10, ringBox: [Math.round(rr.top), Math.round(rr.left), Math.round(rr.width), Math.round(rr.height)], ringOnScreen: rr.top < innerHeight - 40 && rr.bottom > 0, card: !card.hidden, side: card.classList.contains('left') ? 'left' : 'right', missing, words: document.getElementById('tourP').textContent.split(/\s+/).length };
    });
    if (r.miss.length) problems.push(`${kind} ${i + 1} ${r.key}: could not read ${r.miss.join('; ')}`);
    if (!r.ring) problems.push(`${kind} ${i + 1} ${r.key}: no ring`);
    if (!r.ringOnScreen) problems.push(`${kind} ${i + 1} ${r.key}: ring off screen ${r.ringBox}`);
    if (r.missing.length) problems.push(`${kind} ${i + 1} ${r.key}: screen lacks ${r.missing.join(' | ')}`);
    if (/[\u2014\u2013]/.test(r.caption)) problems.push(`${kind} ${i + 1} ${r.key}: dash in caption`);
    if (/FinOps(?! for AI)/.test(r.caption)) problems.push(`${kind} ${i + 1} ${r.key}: bare FinOps`);
    if (/did not load/.test(r.caption)) problems.push(`${kind} ${i + 1} ${r.key}: did not load`);
    if (SHOTS) await p.screenshot({ path: `${OUT}${kind}_${String(i + 1).padStart(2, '0')}_${r.key}.png` });
    return r;
  };
  const runAll = async (kind, ch) => {
    await p.evaluate(([k, c]) => window.Tour.begin(k, c), [kind, ch]);
    const n = await p.evaluate(() => window.Tour.state().n);
    for (let i = 0; i < n; i++) {
      const t0 = Date.now(); await wait(i); rec.ms[`${kind}:${i + 1}`] = Date.now() - t0;
      const r = await look(kind, i, n); rec[kind].push(r);
      if (kind === 'short' && r.key === 'g1answer') {
        // a click outside a stop you can try does nothing
        await p.click('#storyCard [data-pact="sample"]', { force: true }).catch(() => {});
        await p.waitForTimeout(600);
        const step = await p.evaluate(() => window.AgentNav.tour.step());
        if (step !== 0) problems.push('a click on the page went through during the tour');
      }
      if (kind === 'short' && r.key === 'g1needs') {
        // inside a stop you can try, the switch works; the next stop puts it back
        await p.click('#storyNeeds [data-need="1"]');
        await p.waitForFunction(() => window.AgentNav.tour.ready(), null, { timeout: 60000 }); await p.waitForTimeout(400);
        const mix = await p.evaluate(() => window.AgentNav.tour.mix());
        rec.tried = mix;
        if (mix.policy !== 1) problems.push('the Control switch did not work inside the stop you can try');
      }
      if (kind === 'short' && r.key === 'g2answer') {
        const mix = await p.evaluate(() => window.AgentNav.tour.mix());
        if (mix.policy !== 0 || !mix.plan) problems.push('the tour did not put the switches back to Plan only');
      }
      if (i < n - 1) await p.click('#tourNext');
    }
    const last = await p.evaluate(() => document.getElementById('tourNext').textContent);
    if (last !== 'Finish') problems.push(`${kind}: the last stop says ${last}`);
  };
  await runAll('short');
  await p.click('#tourNext'); await p.waitForTimeout(300);
  if (await p.evaluate(() => !!window.Tour.state())) problems.push('Finish did not end the short tour');
  // the menu: after the tour the plan has moved, so the menu says the tour starts over
  await p.click('#tourBtn'); await p.waitForTimeout(300);
  const dirty = await p.evaluate(() => !document.getElementById('tourDirty').hidden);
  if (!dirty) problems.push('the menu did not warn that the tour starts over');
  rec.menu = await p.evaluate(() => [document.getElementById('tourShortMeta').textContent, [...document.querySelectorAll('#tourChList li')].map((l) => l.innerText.replace(/\s+/g, ' '))]);
  if (SHOTS) await p.screenshot({ path: `${OUT}menu.png` });
  await p.click('#tourMenuClose');
  await runAll('full', 0);
  // Back across a chapter: from chapter 3's first stop to chapter 2's last
  const CH = await p.evaluate(() => window.Tour.CHAPTERS.map((c) => c.stops));
  await p.evaluate(() => window.Tour.end());
  await p.click('#tourBtn'); await p.waitForTimeout(300);
  await p.click('[data-tourch="2"]');
  await p.waitForFunction((k) => { const s = window.Tour.state(); return s && !s.busy && s.key === k; }, CH[2][0], { timeout: 200000 });
  await p.click('#tourBack');
  await p.waitForFunction((k) => { const s = window.Tour.state(); return s && !s.busy && s.key === k; }, CH[1][CH[1].length - 1], { timeout: 200000 });
  // a chapter on its own, from the menu, on a fresh start
  await p.click('#tourExit'); await p.waitForTimeout(200);
  if (await p.evaluate(() => !document.getElementById('tourCard').hidden)) problems.push('Exit tour left the card showing');
  await p.click('#tourBtn'); await p.waitForTimeout(300);
  await p.click('[data-tourch="6"]');
  await p.waitForFunction((k) => { const s = window.Tour.state(); return s && !s.busy && s.key === k; }, CH[6][0], { timeout: 200000 }); await p.waitForTimeout(250);
  rec.alone = await look('alone', 0, 2);
  rec.errs = errs; rec.problems = problems;
  fs.writeFileSync(`${OUT}tourcheck.json`, JSON.stringify(rec, null, 1));
  console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : 'tour check: clean', '| page errors:', errs.length);
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
