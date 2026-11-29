// After the build: panel length, story jumps, the file on Your numbers, dark mode and phone width
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
const SHOTS = require('./config.cjs').out('shots').replace(/\/$/, '');
const readyA = (p) => p.waitForFunction(() => !document.getElementById('resultsBody').hidden && document.getElementById('results').getAttribute('aria-busy') === 'false', null, { timeout: 180000 });
const readyS = (p) => p.waitForFunction(() => !document.getElementById('seatBody').hidden && document.getElementById('seatresults').getAttribute('aria-busy') === 'false', null, { timeout: 240000 });
const CSV = 'week,forecast_outcomes,outcomes,agent_steps,tokens_per_step,price_per_million,runaway_cost,eval_passed,eval_cases,value_per_correct,wrong_cost,review_minutes\n5,1150,1100,5.6,78000,4.2,0,410,500,7.6,22,1.5\n6,1150,1180,5.4,76000,4.2,0,430,500,7.7,21,1.4\n7,1150,1210,5.3,75000,4.1,0,436,500,7.5,20,1.4\n8,1150,1250,5.2,74000,4.1,0,440,500,7.6,20,1.3\n';
const BAD = /\bNaN\b|\bInfinity\b|\bundefined\b|\bnull\b|\$-|\[object/;
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const errs = [], bad = [];
  const scan = async (pg, sel, label) => { const t = await pg.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel); const m = t.match(BAD); if (m) bad.push(`${label}: ${t.slice(Math.max(0, m.index - 50), m.index + 30).replace(/\n/g, ' ')}`); };
  const ctx = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('A ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('A console ' + m.text()); });
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#openSim'); await readyA(p); await p.waitForTimeout(400);
  // story: Change dates opens the dates on the When each gate comes line
  const cd = await p.$('#storyTl [data-why="dates"], #storyCard [data-why="dates"]');
  if (cd) { await cd.click(); await p.waitForTimeout(900); console.log('agent story Change dates: tl2 open', await p.evaluate(() => document.getElementById('tl2det').open), '| focus', await p.evaluate(() => document.activeElement.id), '| bar:', await p.$eval('#whyBar', (e) => (e.hidden ? 'hidden' : e.innerText.replace(/\n/g, ' ')))); }
  else console.log('agent story: no Change dates button');
  const lvl = await p.$('#levelBtn'); if (lvl && (await lvl.getAttribute('data-level')) === 'full') { await p.click('#levelBtn'); await p.waitForTimeout(600); }
  const m = await p.evaluate(() => { const x = document.querySelector('aside.levers'); const o = x.scrollHeight; x.querySelectorAll('details.lever').forEach((d) => { d.open = false; }); const f = x.scrollHeight; return { panel: x.clientHeight, withOneOpen: o, folded: f }; });
  console.log('agent panel px', JSON.stringify(m), '| screens with one open', (m.withOneOpen / m.panel).toFixed(1), '| folded', (m.folded / m.panel).toFixed(1));
  await scan(p, '#app', 'agent app');
  // the file on Your numbers
  await p.click('#numCard [data-numopen=""]'); await p.waitForTimeout(300);
  await p.setInputFiles('#csvFile', { name: 'pilot.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await p.waitForTimeout(400); await readyA(p); await p.waitForTimeout(400);
  console.log('after file: still on numbers', await p.evaluate(() => !document.getElementById('numbers').hidden), '| bar:', await p.$eval('#numBar', (e) => e.innerText.replace(/\n/g, ' | ')), '| steps tag', await p.$eval('#in-steps-t', (e) => e.innerText), '| gate', await p.$eval('#planSub', (e) => e.textContent.slice(0, 40)));
  await p.setInputFiles('#csvFile', { name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') }); await p.waitForTimeout(400);
  console.log('bad file message:', await p.$eval('#numFileMsg', (e) => e.textContent));
  // a change waits, so the file button waits too
  await p.click('#numt-business'); await p.fill('#in-wageHour', '58'); await p.dispatchEvent('#in-wageHour', 'change'); await p.waitForTimeout(200);
  console.log('load button while a change waits: disabled', await p.$eval('#numbers [data-numfile="load"]', (e) => e.disabled));
  await p.click('#numBar [data-num="undo"]'); await p.waitForTimeout(200);
  for (const t of ['business', 'developers', 'it', 'users', 'finops', 'ranges']) { await p.click(`#numt-${t}`); await p.waitForTimeout(120); await scan(p, '#numbers', `agent numbers ${t}`); }
  // dark mode
  await p.click('[data-theme-set="dark"]'); await p.waitForTimeout(200);
  await p.click('#numt-business'); await p.waitForTimeout(150);
  await p.screenshot({ path: `${SHOTS}/nc_dark_num.png` });
  await p.click('#numBack'); await p.waitForTimeout(400); await readyA(p);
  await p.evaluate(() => { document.querySelector('aside.levers').scrollTop = 0; window.scrollTo(0, 560); }); await p.waitForTimeout(200);
  await p.screenshot({ path: `${SHOTS}/nc_dark_panel.png` });
  await p.click('[data-theme-set="light"]'); await p.waitForTimeout(200);
  // phone width
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
  const ov = async (pg, label) => console.log(label, 'sideways overflow px', await pg.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth));
  await ov(p, 'agent app 390');
  await p.click('#openNumbers'); await p.waitForTimeout(300); await ov(p, 'agent numbers 390');
  await p.screenshot({ path: `${SHOTS}/nc_390_num.png` });
  await p.click('#numt-ranges'); await p.waitForTimeout(200); await ov(p, 'agent ranges 390');
  await ctx.close();
  // rollout
  const ctx2 = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const q = await ctx2.newPage(); q.on('pageerror', (e) => errs.push('S ' + e.message)); q.on('console', (m2) => { if (m2.type() === 'error') errs.push('S console ' + m2.text()); });
  await q.goto(FILE); await q.waitForTimeout(800);
  await q.click('#setup [data-scenario="seats"]'); await q.waitForTimeout(200); await q.click('#openSeats'); await readyS(q); await q.waitForTimeout(500);
  const keys = await q.$$eval('#seatStoryCard button[data-swhy]', (bs) => [...new Set(bs.map((x) => x.dataset.swhy))]);
  console.log('rollout story links', keys.join(','));
  for (const k of keys) {
    await q.evaluate((kk) => { const el = [...document.querySelectorAll('#seatStoryCard button[data-swhy]')].find((x) => x.dataset.swhy === kk); if (el) el.click(); }, k);
    await q.waitForTimeout(700);
    const where = await q.evaluate(() => { const t = document.querySelector('#seatapp .whytarget'); if (!t) return 'no target'; const r = t.getBoundingClientRect(); return `${t.id || t.tagName} visible ${r.width > 0 && r.height > 0}`; });
    console.log(`  ${k}: ${where} | focus ${await q.evaluate(() => document.activeElement.id || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName)}`);
    await q.click('#seatWhyBack'); await q.waitForTimeout(250);
  }
  const fb = await q.$('#seatLevelBtn'); if (fb && (await fb.getAttribute('data-slevel')) === 'full') { await q.click('#seatLevelBtn'); await q.waitForTimeout(800); }
  const m2 = await q.evaluate(() => { const x = document.querySelector('aside.sin'); const o = x.scrollHeight; x.querySelectorAll('details.lever').forEach((d) => { d.open = false; }); return { panel: x.clientHeight, withOneOpen: o, folded: x.scrollHeight }; });
  console.log('rollout panel px', JSON.stringify(m2), '| screens with one open', (m2.withOneOpen / m2.panel).toFixed(1), '| folded', (m2.folded / m2.panel).toFixed(1));
  await scan(q, '#seatapp', 'rollout app');
  // walk to the last gate: levers and numbers lock
  await q.click('#seatPilot'); await readyS(q); await q.waitForTimeout(300);
  const jump = await q.$('#seatStoryCard [data-swalk="jump"], #seatDecision [data-swalk="jump"]');
  if (jump) { await jump.click(); await q.waitForTimeout(400); await readyS(q); }
  console.log('walk: lock line', await q.$eval('#seatLock', (e) => e.innerText.slice(0, 80) || '(none)'), '| lever boxes disabled', await q.$$eval('#seatNeeds .sinbody input', (els) => els.length ? els.every((e) => e.disabled) : 'none'), '| dates disabled', await q.$$eval('#seatTl2grid input', (els) => els.every((e) => e.disabled)));
  await q.click('#seatOpenNumbers'); await q.waitForTimeout(300);
  console.log('walk numbers: bar', await q.$eval('#seatNumBar', (e) => e.innerText.replace(/\n/g, ' ').slice(0, 90)), '| boxes disabled', await q.$$eval('#seatNumbers input', (els) => els.every((e) => e.disabled)));
  for (const t of ['business', 'it', 'users', 'finops', 'ranges']) { await q.click(`#snumt-${t}`); await q.waitForTimeout(120); await scan(q, '#seatNumbers', `rollout numbers ${t}`); }
  await q.click('#seatNumBack'); await q.waitForTimeout(300);
  const back = await q.$('#seatStoryCard [data-swalk="0"], #seatDecision [data-swalk="0"]');
  if (back) { await back.click(); await readyS(q); await q.waitForTimeout(300); }
  console.log('back at gate 1: lever boxes enabled', await q.$$eval('#seatNeeds .sinbody input', (els) => els.length ? els.some((e) => !e.disabled) : 'none'));
  await q.click('[data-theme-set="dark"]'); await q.waitForTimeout(200);
  await q.click('#seatOpenNumbers'); await q.waitForTimeout(300);
  await q.screenshot({ path: `${SHOTS}/nc_dark_snum.png` });
  await q.click('[data-theme-set="light"]'); await q.waitForTimeout(200);
  await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(500);
  await ov(q, 'rollout numbers 390');
  await q.screenshot({ path: `${SHOTS}/nc_390_snum.png` });
  await q.click('#seatNumBack'); await q.waitForTimeout(500);
  await ov(q, 'rollout app 390');
  await q.screenshot({ path: `${SHOTS}/nc_390_sapp.png`, fullPage: false });
  console.log('odd text:', bad.length ? bad.join(' || ') : 'none');
  console.log('errors:', errs.length ? JSON.stringify(errs) : 'none');
  await b.close();
})();
