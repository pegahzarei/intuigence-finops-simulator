// The three stories, gate by gate: each view through gate 1, gate 2 and the walk, every why opened.
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
const VIEW = process.argv[2] || 'developer', FAST = process.argv[3] === 'fast';
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const ready = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.getElementById('resultsBody').hidden && document.getElementById('results').getAttribute('aria-busy') === 'false', null, { timeout: 180000 }); await p.waitForTimeout(400); await p.waitForFunction(() => !/Testing the levers/.test(document.getElementById('storyCard').innerText), null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(200); };
  const setField = async (key, v) => { await p.evaluate(([k, val]) => { const el = document.getElementById('in-' + k); el.value = String(val); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [key, v]); await ready(); };
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#setup .scen button.opt >> nth=0'); await p.waitForTimeout(200);
  await p.click('#openSim'); await ready();
  if (FAST) { await p.click('#levelBtn'); await p.waitForTimeout(300); await setField('pilotWeeks', 2); await setField('g3Date', 2); await setField('g4Date', 2); }
  await p.click(`#views [data-view="${VIEW}"]`); await ready();
  console.log('level after view switch:', await p.evaluate(() => document.getElementById('app').className), '| card class:', await p.$eval('#storyCard', (e) => e.className));
  const read = async (tag) => {
    console.log(`\n===== ${tag}`);
    console.log('KICK:', await p.$eval('#storyCard .stkick', (e) => e.innerText));
    console.log('Q:', await p.$eval('#storyCard .stq', (e) => e.innerText));
    console.log('ANSWER:', await p.$eval('#storyCard .stanswer', (e) => e.innerText.replace(/\s*(See|Hide) why\s*/g, ' ').replace(/\s+/g, ' ').trim()));
    const keys = await p.$$eval('#storyCard button[data-whyopen]', (bs) => bs.map((x) => x.dataset.key));
    for (const k of keys) {
      await p.evaluate((key) => { const t = [...document.querySelectorAll('#storyCard button[data-whyopen]')].find((x) => x.dataset.key === key); if (t.getAttribute('aria-expanded') !== 'true') t.click(); }, k);
      await p.waitForTimeout(80);
      const row = await p.evaluate((key) => { const t = [...document.querySelectorAll('#storyCard button[data-whyopen]')].find((x) => x.dataset.key === key); const dd = t.closest('div'); const v = dd && dd.querySelector('dd:not(.stwhy):not(.whybox)'); const box = document.getElementById(t.getAttribute('aria-controls')); return `${v ? v.innerText.replace(/\s+/g, ' ') : ''}\n      WHY: ${box.innerText.split('\n').filter(Boolean).join(' / ')}`; }, k);
      console.log(`-- ${k}: ${row}`);
    }
    console.log('ROADMAP parts:', await p.$$eval('#storyTl .rmgate', (els) => els.map((e) => `${e.querySelector('.rmname').innerText.replace(/^Gate \d+[^:]*: /, '')}${e.querySelector('.rmpart') ? ' [' + e.querySelector('.rmpart').innerText.replace('Your part: ', '') + ']' : ''}`).join(' | ')));
  };
  await read('GATE 1');
  await p.screenshot({ path: `${VIEW}${FAST ? '_fast' : ''}_g1.png`, fullPage: true });
  await p.click('#storyCard [data-pact="sample"]'); await ready();
  await read('GATE 2');
  await p.screenshot({ path: `${VIEW}${FAST ? '_fast' : ''}_g2.png`, fullPage: true });
  for (let s = 0; s < 6; s++) {
    const btn = await p.$('#storyCard .stactions button.primary[data-walk]');
    if (!btn) break;
    await btn.click(); await ready();
    await read(`WALK ${s + 1}`);
    if (s === 0) await p.screenshot({ path: `${VIEW}${FAST ? '_fast' : ''}_walk1.png`, fullPage: true });
  }
  console.log('\nerrors', JSON.stringify(errs));
  await b.close();
})();
