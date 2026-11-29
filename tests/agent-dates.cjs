// The full simulator at gate 1: the timeline opened, the Gate rule tab and the inputs, with screenshots.
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const ready = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.getElementById('resultsBody').hidden && document.getElementById('results').getAttribute('aria-busy') === 'false', null, { timeout: 180000 }); await p.waitForTimeout(500); };
  const txt = (sel) => p.$eval(sel, (e) => e.innerText.split('\n').filter(Boolean).join(' | ')).catch(() => '(none)');
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#setup .scen button.opt >> nth=0'); await p.waitForTimeout(200);
  await p.screenshot({ path: 'setup.png', fullPage: true });
  await p.click('#openSim'); await ready();
  await (await p.$('#storyTl')).screenshot({ path: 'rm_story_g1.png' });
  await p.click('#storyTl [data-why="timeline"]'); await p.waitForTimeout(900);
  await (await p.$('#tl2')).screenshot({ path: 'rm_full_g1.png' });
  console.log('TL2:', await txt('#tl2'));
  await p.click('#tl2 [data-why="dates"]'); await p.waitForTimeout(900);
  console.log('focus after full-view Change dates:', await p.evaluate(() => document.activeElement.id));
  await (await p.$('#tl2dates')).screenshot({ path: 'grp_dates.png' });
  await p.click('#t-gates'); await p.waitForTimeout(2500);
  await (await p.$('#relBox')).scrollIntoViewIfNeeded();
  const tab = await p.$('#tab-gates'); await tab.screenshot({ path: 'tab_gates.png' });
  console.log('GATE CARDS:', await txt('#gateCards'));
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
