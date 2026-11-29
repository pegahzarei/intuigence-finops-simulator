// Each view: print pages at gate 1, the month 6 hold and gate 6; roadmap marks; setup page role pick; full simulator and back.
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const ready = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.getElementById('resultsBody').hidden && document.getElementById('results').getAttribute('aria-busy') === 'false', null, { timeout: 180000 }); await p.waitForTimeout(400); await p.waitForFunction(() => !/Testing the levers/.test(document.getElementById('storyCard').innerText), null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(200); };
  const pages = async () => { await p.emulateMedia({ media: 'print' }); const buf = await p.pdf({ format: 'Letter' }); await p.emulateMedia({ media: 'screen' }); return (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; };
  // setup page: pick the developer role
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#setup .scen button.opt >> nth=0'); await p.waitForTimeout(200);
  await p.click('#roles .rolecard[data-role="developer"]').catch((e) => errs.push('role pick ' + e.message)); await p.waitForTimeout(200);
  await p.click('#openSim'); await ready();
  console.log('setup pick developer -> level', await p.evaluate(() => document.getElementById('app').className), '| kick:', await p.$eval('#storyCard .stkick', (e) => e.innerText.replace(/\n/g, ' ')), '| levelBtn hidden:', await p.$eval('#levelBtn', (e) => e.hidden));
  await p.click('#levelBtn'); await p.waitForTimeout(400);
  console.log('  full: open groups', await p.$$eval('aside details.group[open]', (els) => els.map((e) => e.id).join(',')), '| tab', await p.$eval('.tabs [aria-selected="true"], [role="tab"][aria-selected="true"]', (e) => e.id).catch(() => '?'), '| levelBtn text', await p.$eval('#levelBtn', (e) => e.innerText));
  await p.click('#levelBtn'); await p.waitForTimeout(400);
  for (const v of ['business', 'developer', 'it', 'finops']) {
    await p.click(`#views [data-view="${v}"]`); await ready();
    if (await p.$('#storyCard [data-walk="0"]')) { await p.click('#storyCard [data-walk="0"]'); await ready(); }
    if (await p.$('#storyCard [data-pact="back"]')) { await p.click('#storyCard [data-pact="back"]'); await ready(); }
    const g1 = await pages();
    await p.screenshot({ path: `print_${v}_g1.png`, fullPage: true });
    console.log(`\n${v}: gate 1 print pages ${g1} | roadmap marks:`, await p.$$eval('#storyTl .rmpart', (els) => els.map((e) => e.innerText.replace('Your part: ', '')).join(', ')));
    await p.click('#storyCard [data-pact="sample"]'); await ready();
    await p.click('#storyCard .stactions button.primary[data-walk]'); await ready();
    const g3 = await pages();
    await p.click('#storyCard .stactions button[data-walk="jump"]'); await ready(); await p.waitForTimeout(1500); await ready();
    const g6 = await pages();
    console.log(`${v}: hold print pages ${g3} | gate 6 print pages ${g6} | gate 6 kick: ${await p.$eval('#storyCard .stkick', (e) => e.innerText.replace(/\n/g, ' '))}`);
    await p.screenshot({ path: `print_${v}_g6.png`, fullPage: true });
    await p.click('#storyCard [data-walk="0"]'); await ready();
  }
  // a narrow phone width, developer at gate 2
  await p.click('#views [data-view="developer"]'); await ready();
  await p.click('#storyCard [data-pact="sample"]'); await ready();
  await p.setViewportSize({ width: 390, height: 900 }); await p.waitForTimeout(500);
  await (await p.$('#storyCard')).screenshot({ path: 'dev_g2_390.png' });
  console.log('\nerrors', JSON.stringify(errs));
  await b.close();
})();
