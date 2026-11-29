// Print one page: both scenarios, story and full views, plus the agent's Your numbers page
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const p = await (await b.newContext({ viewport: { width: 1536, height: 864 } })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const pages = async (name) => { await p.emulateMedia({ media: 'print' }); const buf = await p.pdf({ path: `${require('./config.cjs').out('shots')}${name}.pdf`, format: 'Letter', landscape: true, printBackground: true }); await p.emulateMedia({ media: 'screen' }); return (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; };
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#openSim'); await p.waitForFunction(() => document.getElementById('results').getAttribute('aria-busy') === 'false', null, { timeout: 180000 }); await p.waitForTimeout(600);
  console.log('agent story print pages', await pages('a_story'));
  await p.click('#levelBtn'); await p.waitForTimeout(1200);
  console.log('agent full print pages', await pages('a_full'));
  await p.click('#openNumbers'); await p.waitForTimeout(500);
  console.log('agent Your numbers print pages', await pages('a_numbers'));
  await p.click('#numBack'); await p.waitForTimeout(500);
  await p.click('#openSetup'); await p.waitForTimeout(400);
  await p.click('#setup [data-scenario="seats"]'); await p.waitForTimeout(200);
  await p.click('#openSeats'); await p.waitForFunction(() => !document.getElementById('seatBody').hidden && document.getElementById('seatresults').getAttribute('aria-busy') === 'false', null, { timeout: 240000 }); await p.waitForTimeout(800);
  console.log('rollout story print pages', await pages('s_story'));
  await p.click('#seatStoryCard [data-slevel="full"]'); await p.waitForTimeout(1500);
  console.log('rollout full print pages', await pages('s_full'));
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
