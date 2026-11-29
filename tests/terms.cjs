// The terms of use page: first in a fresh browser, everything else locked until acknowledged, saved, reopened from All pages.
const { chromium } = require('playwright');
const EXE = require('./config.cjs').CHROME;
const FILE = require('./config.cjs').FILE;
const SH = require('./config.cjs').out('terms');
const bad = []; const ok = (c, m) => { if (!c) bad.push(m); };
(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1366, height: 860 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(FILE); await p.waitForTimeout(1500);
  await p.waitForLoadState('load'); await p.waitForTimeout(300);
  const s1 = await p.evaluate(() => {
    const t = document.getElementById('terms'), r = t.getBoundingClientRect();
    const others = [...document.body.children].filter((e) => e !== t && !/^(SCRIPT|NOSCRIPT|TEMPLATE)$/.test(e.tagName));
    const txt = t.innerText;
    return { vis: !t.hidden && getComputedStyle(t).display !== 'none', cover: r.top <= 0 && r.left <= 0 && r.width >= innerWidth - 1 && r.height >= innerHeight - 1,
      notInert: others.filter((e) => !e.inert).map((e) => e.id || e.tagName), focus: document.activeElement && document.activeElement.id,
      kick: document.getElementById('termsKick').textContent, dash: /[\u2013\u2014]/.test(txt), words: (t.querySelector('.termswrap').innerText.match(/\S+/g) || []).length,
      setupUnder: !document.getElementById('setup').hidden, hash: location.hash, bodyLock: getComputedStyle(document.body).overflow };
  });
  console.log('FIRST', JSON.stringify(s1));
  ok(s1.vis && s1.cover, 'terms not covering the page'); ok(s1.notInert.length === 0, 'not inert: ' + s1.notInert); ok(s1.focus === 'termsTitle', 'focus ' + s1.focus);
  ok(!s1.dash, 'dash in terms'); ok(/about 1 minute to read/.test(s1.kick), 'kick ' + s1.kick); ok(s1.bodyLock === 'hidden', 'body scroll not locked');
  // keyboard stays inside the terms
  const tabs = [];
  for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); tabs.push(await p.evaluate(() => { const a = document.activeElement; return a ? (a.closest('#terms') ? 'in:' + (a.id || a.tagName) : 'OUT:' + (a.id || a.tagName)) : 'none'; })); }
  console.log('TABS', tabs.join(' '));
  ok(tabs.every((t) => !t.startsWith('OUT') || t === 'OUT:BODY'), 'tab reached the locked page');
  // a click on the page behind does nothing
  await p.mouse.click(30, 20); ok(await p.evaluate(() => !document.getElementById('navPane').open), 'menu opened behind terms');
  await p.evaluate(() => document.getElementById('terms').scrollTo(0, 0));
  await p.screenshot({ path: SH + '1_light_top.png' });
  await p.evaluate(() => { const t = document.getElementById('terms'); t.scrollTo(0, t.scrollHeight); });
  await p.screenshot({ path: SH + '2_light_bottom.png' });
  // full page image of the terms
  const full = await p.evaluate(() => document.getElementById('terms').scrollHeight);
  await p.setViewportSize({ width: 1366, height: Math.min(full, 3000) }); await p.waitForTimeout(200);
  await p.screenshot({ path: SH + '3_light_full.png' });
  await p.setViewportSize({ width: 1366, height: 860 });
  // acknowledge
  await p.click('#termsOk'); await p.waitForTimeout(300);
  const s2 = await p.evaluate(() => ({ hidden: document.getElementById('terms').hidden, inert: [...document.body.children].filter((e) => e.inert).map((e) => e.id || e.tagName),
    store: localStorage.getItem('finopsai-sim-terms'), ver: document.getElementById('terms').dataset.version, focus: document.activeElement && document.activeElement.id,
    setup: !document.getElementById('setup').hidden, kick: document.getElementById('setupKick').textContent, lock: getComputedStyle(document.body).overflow }));
  console.log('ACK', JSON.stringify(s2));
  ok(s2.hidden && s2.inert.length === 0 && s2.store === s2.ver && s2.focus === 'setupTitle' && s2.setup, 'after acknowledge');
  ok(/about 3 minutes to read/.test(s2.kick), 'setup kick ' + s2.kick); ok(s2.lock !== 'hidden', 'scroll still locked');
  await p.screenshot({ path: SH + '4_setup_after.png' });
  // reload: no terms
  await p.reload(); await p.waitForTimeout(1200);
  const s3 = await p.evaluate(() => ({ hidden: document.getElementById('terms').hidden, disp: getComputedStyle(document.getElementById('terms')).display, attr: document.documentElement.getAttribute('data-terms'), inert: [...document.body.children].filter((e) => e.inert).length }));
  console.log('RELOAD', JSON.stringify(s3)); ok(s3.hidden && s3.disp === 'none' && s3.inert === 0, 'terms came back after reload');
  // the head script hides the terms before the body script runs: read them the moment they are parsed
  const pe = await ctx.newPage();
  await pe.addInitScript(() => { new MutationObserver((ms, o) => { const t = document.getElementById('terms'); if (t) { window.__early = getComputedStyle(t).display; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
  await pe.goto(FILE); await pe.waitForTimeout(800);
  const early = await pe.evaluate(() => window.__early); console.log('EARLY', early); ok(early === 'none', 'terms flash for a returning reader: ' + early);
  await pe.close();
  // open again from All pages
  await p.click('#menuBtn'); await p.waitForTimeout(200);
  ok(await p.isVisible('#navTerms'), 'no terms link in All pages');
  await p.screenshot({ path: SH + '5_allpages.png' });
  await p.click('#navTerms'); await p.waitForTimeout(300);
  const s4 = await p.evaluate(() => ({ vis: !document.getElementById('terms').hidden, pane: document.getElementById('navPane').open, focus: document.activeElement && document.activeElement.id }));
  console.log('REOPEN', JSON.stringify(s4)); ok(s4.vis && !s4.pane && s4.focus === 'termsTitle', 'reopen from All pages');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const s5 = await p.evaluate(() => ({ hidden: document.getElementById('terms').hidden, focus: document.activeElement && document.activeElement.id, inert: [...document.body.children].filter((e) => e.inert).length }));
  console.log('ESC', JSON.stringify(s5)); ok(s5.hidden && s5.focus === 'menuBtn' && s5.inert === 0, 'escape after reopen');
  // print hides the terms
  await p.evaluate(() => window.Terms.open()); await p.emulateMedia({ media: 'print' });
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('terms')).display === 'none'), 'terms print'); await p.emulateMedia({ media: 'screen' });
  await p.click('#termsOk'); await p.waitForTimeout(200);
  // old version stored: the terms come back
  await p.evaluate(() => localStorage.setItem('finopsai-sim-terms', '2026-01-01')); await p.reload(); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => !document.getElementById('terms').hidden), 'terms did not come back on a new version');
  // Escape does not dismiss before acknowledging
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !document.getElementById('terms').hidden), 'escape dismissed unacknowledged terms');
  await ctx.close();
  // deep link to the simulator in a fresh browser
  const c2 = await b.newContext({ viewport: { width: 1366, height: 860 } }); const p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message));
  await p2.goto(FILE + '#sim'); await p2.waitForTimeout(1500);
  ok(await p2.evaluate(() => !document.getElementById('terms').hidden), 'deep link skipped terms');
  await p2.click('#termsOk'); await p2.waitForTimeout(300);
  const d = await p2.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, app: !document.getElementById('app').hidden, setup: !document.getElementById('setup').hidden }));
  console.log('DEEP', JSON.stringify(d));
  await c2.close();
  // dark and phone
  const c3 = await b.newContext({ viewport: { width: 1366, height: 860 }, colorScheme: 'dark' }); const p3 = await c3.newPage();
  await p3.goto(FILE); await p3.waitForTimeout(1200); await p3.screenshot({ path: SH + '6_dark.png' });
  await p3.evaluate(() => { const t = document.getElementById('terms'); t.scrollTo(0, t.scrollHeight); }); await p3.screenshot({ path: SH + '7_dark_bottom.png' });
  await c3.close();
  const c4 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p4 = await c4.newPage();
  await p4.goto(FILE); await p4.waitForTimeout(1200);
  const ph = await p4.evaluate(() => { const t = document.getElementById('terms'); return { sw: t.scrollWidth, cw: t.clientWidth, btn: document.getElementById('termsOk').getBoundingClientRect().width }; });
  console.log('PHONE', JSON.stringify(ph)); ok(ph.sw <= ph.cw, 'phone overflow');
  await p4.screenshot({ path: SH + '8_phone_top.png' });
  await p4.evaluate(() => { const t = document.getElementById('terms'); t.scrollTo(0, t.scrollHeight); }); await p4.screenshot({ path: SH + '9_phone_bottom.png' });
  await p4.tap('#termsOk'); await p4.waitForTimeout(300); ok(await p4.evaluate(() => document.getElementById('terms').hidden), 'phone tap');
  await c4.close();
  await b.close();
  ok(errs.length === 0, 'errors: ' + errs.join(' | '));
  console.log(bad.length ? 'PROBLEMS\n' + bad.join('\n') : 'TERMS CHECK CLEAN');
})();
