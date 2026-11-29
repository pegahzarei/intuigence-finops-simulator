// The rollout's three stories, gate by gate: each view through gate 1, gate 2 and the walk, every why opened.
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
const VIEW = process.argv[2] || 'business', SHOTS = process.argv[3] === 'shots';
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const ready = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.getElementById('seatBody').hidden && document.getElementById('seatresults').getAttribute('aria-busy') === 'false', null, { timeout: 180000 }); await p.waitForTimeout(300); };
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#setup [data-scenario="seats"]'); await p.waitForTimeout(200);
  await p.click('#openSeats'); await ready();
  await p.click(`#seatViews [data-sview="${VIEW}"]`); await p.waitForTimeout(300);
  const read = async (tag) => {
    console.log(`\n===== ${tag}`);
    console.log('KICK:', await p.$eval('#seatStoryCard .stkick', (e) => e.innerText));
    console.log('Q:', await p.$eval('#seatStoryCard .stq', (e) => e.innerText));
    console.log('ANSWER:', await p.$eval('#seatStoryCard .stanswer', (e) => e.innerText.replace(/\s*(See|Hide) why\s*/g, ' ').replace(/\s+/g, ' ').trim()));
    const ans = await p.$('#seatStoryCard button[data-swhyopen="swhy-a"]');
    if (ans) { await ans.click(); await p.waitForTimeout(60); console.log('   WHY ANSWER:', await p.$eval('#swhy-a', (e) => e.innerText.split('\n').filter(Boolean).join(' / '))); }
    const keys = await p.$$eval('#seatStoryCard dl button[data-swhyopen]', (bs) => bs.map((x) => x.dataset.key));
    for (const k of keys) {
      await p.evaluate((key) => { const t = [...document.querySelectorAll('#seatStoryCard dl button[data-swhyopen]')].find((x) => x.dataset.key === key); if (t.getAttribute('aria-expanded') !== 'true') t.click(); }, k);
      await p.waitForTimeout(60);
      const row = await p.evaluate((key) => { const t = [...document.querySelectorAll('#seatStoryCard dl button[data-swhyopen]')].find((x) => x.dataset.key === key); const dd = t.closest('div'); const v = dd && dd.querySelector('dd:not(.stwhy):not(.whybox)'); const box = document.getElementById(t.getAttribute('aria-controls')); return `${v ? v.innerText.replace(/\s+/g, ' ') : ''}\n      WHY: ${box.innerText.split('\n').filter(Boolean).join(' / ')}`; }, k);
      console.log(`-- ${k}: ${row}`);
    }
    console.log('ROADMAP:', await p.$$eval('#seatStoryTl .rmgate', (els) => els.map((e) => `${e.querySelector('.rmwhen').innerText} ${e.querySelector('.rmname').innerText.replace(/^Gate \d+[^:]*: /, '')}${e.querySelector('.rmpart') ? ' [' + e.querySelector('.rmpart').innerText.replace('Your part: ', '') + ']' : ''}: ${e.querySelector('.rmnote') ? e.querySelector('.rmnote').innerText : ''}${e.querySelector('.rmmeter') ? ' / ' + e.querySelector('.rmmeter').innerText : ''}`).join(' | ')));
    console.log('BUTTONS:', await p.$$eval('#seatStoryCard .stactions button', (bs) => bs.map((x) => x.innerText).join(' | ')));
  };
  await read('GATE 1');
  if (SHOTS) await p.screenshot({ path: `${VIEW}_g1.png`, fullPage: true });
  await p.click('#seatStoryCard [data-spact="sample"]'); await ready();
  await read('GATE 2');
  if (SHOTS) await p.screenshot({ path: `${VIEW}_g2.png`, fullPage: true });
  for (let s = 0; s < 6; s++) {
    const btn = await p.$('#seatStoryCard .stactions button.primary[data-swalk]');
    if (!btn) break;
    await btn.click(); await p.waitForTimeout(500); await ready();
    await read(`WALK ${s + 1}`);
    if (SHOTS) await p.screenshot({ path: `${VIEW}_w${s + 1}.png`, fullPage: true });
  }
  console.log('\nRANGE:', await p.$eval('#seatStoryRange', (e) => e.hidden ? '(hidden)' : e.innerText.replace(/\n+/g, ' / ')));
  console.log('ERRORS:', errs.length ? errs.join(' || ') : 'none');
  await b.close();
})();
