// The rollout's full simulator, See why landings, date changes and the one-page print.
const { chromium } = require('playwright');
const FILE = require('./config.cjs').FILE;
(async () => {
  const b = await chromium.launch({ executablePath: require('./config.cjs').CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1536, height: 864 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const ready = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !document.getElementById('seatBody').hidden && document.getElementById('seatresults').getAttribute('aria-busy') === 'false', null, { timeout: 180000 }); await p.waitForTimeout(300); };
  await p.goto(FILE); await p.waitForTimeout(800);
  await p.click('#setup [data-scenario="seats"]'); await p.waitForTimeout(200);
  await p.click('#openSeats'); await ready();
  // print in story mode: one page
  await p.emulateMedia({ media: 'print' });
  const pdf = await p.pdf({ format: 'Letter', landscape: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  console.log('PRINT pages (story, gate 1):', pages);
  await p.emulateMedia({ media: 'screen' });
  // See why: open the bad case, jump to the full simulator, come back
  const key = 'Less risk of loss';
  await p.evaluate((k) => [...document.querySelectorAll('#seatStoryCard dl button[data-swhyopen]')].find((x) => x.dataset.key === k).click(), key);
  await p.evaluate((k) => { const t = [...document.querySelectorAll('#seatStoryCard dl button[data-swhyopen]')].find((x) => x.dataset.key === k); document.getElementById(t.getAttribute('aria-controls')).querySelector('button[data-swhy]').click(); }, key);
  await p.waitForTimeout(700);
  console.log('LANDING bar:', await p.$eval('#seatWhyBar', (e) => (e.hidden ? 'hidden' : e.innerText.replace(/\n/g, ' | '))), '| target:', await p.evaluate(() => [...document.querySelectorAll('#seatapp .whytarget')].map((e) => e.id).join(',')), '| story hidden:', await p.$eval('#seatStory', (e) => e.hidden));
  await p.screenshot({ path: 'landing.png' });
  await p.click('#seatWhyBack'); await p.waitForTimeout(300);
  console.log('BACK: story hidden:', await p.$eval('#seatStory', (e) => e.hidden), '| focus:', await p.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : ''), '| why open:', await p.evaluate((k) => { const t = [...document.querySelectorAll('#seatStoryCard dl button[data-swhyopen]')].find((x) => x.dataset.key === k); return t.getAttribute('aria-expanded'); }, key));
  // every Show me link lands on something
  const links = await p.$$eval('#seatStoryCard button[data-swhy]', (bs) => [...new Set(bs.map((x) => x.dataset.swhy))]);
  for (const k of links) {
    await p.evaluate((kk) => { const el = [...document.querySelectorAll('#seatStoryCard button[data-swhy]')].find((x) => x.dataset.swhy === kk); el.click(); }, k);
    await p.waitForTimeout(400);
    console.log(`  link ${k} ->`, await p.evaluate(() => [...document.querySelectorAll('#seatapp .whytarget')].map((e) => e.id || e.tagName).join(',')), '| visible:', await p.evaluate(() => { const t = document.querySelector('#seatapp .whytarget'); if (!t) return false; const r = t.getBoundingClientRect(); return r.height > 0; }));
    await p.click('#seatWhyBack'); await p.waitForTimeout(250);
  }
  // the full simulator
  await p.click('#seatLevelBtn'); await p.waitForTimeout(400);
  console.log('FULL decision:', (await p.$eval('#seatDecision', (e) => e.innerText)).replace(/\n+/g, ' / ').slice(0, 700));
  console.log('FULL tl2:', await p.$eval('#seatTl2 summary', (e) => e.innerText.replace(/\n+/g, ' / ')));
  console.log('GATEBAR:', await p.$$eval('#seatGatebar .gstep', (els) => els.map((e) => e.innerText.replace(/\n+/g, ' ')).join(' | ')));
  console.log('DATES:', (await p.$eval('#seatTl2grid', (e) => e.textContent.replace(/\s+/g, ' '))).slice(0, 600));
  await p.screenshot({ path: 'full_g1.png', fullPage: true });
  // date changes: together at month 6
  const setNum = async (sel, v) => { await p.evaluate(([s, val]) => { const el = document.querySelector(s); el.value = String(val); el.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]); await ready(); };
  await setNum('#seatTl2 input[data-role="2"][data-k="month"]', 6);
  console.log('TOGETHER tl2:', await p.$eval('#seatTl2 summary', (e) => e.innerText.replace(/\n+/g, ' / ')), '| next:', await p.$eval('#seatNext', (e) => e.innerText.replace(/\n+/g, ' / ')));
  await p.click('#seatLevelBtn'); await p.waitForTimeout(300);
  console.log('TOGETHER story next:', await p.evaluate(() => [...document.querySelectorAll('#seatStoryCard dl > div')].map((d) => d.querySelector('dt').innerText + ': ' + d.querySelector('dd').innerText).filter((t) => t.startsWith('Next')).join('')));
  await p.click('#seatStoryCard [data-spact="sample"]'); await ready();
  for (let s = 0; s < 6; s++) { const btn = await p.$('#seatStoryCard .stactions button.primary[data-swalk]'); if (!btn) break; await btn.click(); await p.waitForTimeout(400); await ready(); console.log(`  TOGETHER walk ${s + 1}:`, await p.$eval('#seatStoryCard .stkick', (e) => e.innerText.replace(/\n/g, ' ')), '=>', await p.$eval('#seatStoryCard .stverdict', (e) => e.innerText)); }
  // back to gate 1, rule off, pilot 2 weeks, keep every seat, anniversary 15, term 24
  await p.click('#seatStoryCard [data-swalk="0"]').catch(() => {}); await ready();
  await p.click('#seatLevelBtn'); await p.waitForTimeout(300);
  await setNum('#seatTl2 input[data-role="2"][data-k="month"]', 12);
  await p.evaluate(() => document.querySelector('#seatTl2 [data-sopt="release"][data-v="dates"]').click()); await ready();
  await setNum('#si-pilotWeeks', 2);
  await p.evaluate(() => document.querySelector('#seatTl2 [data-sopt="renew"][data-v="keep"]').click()); await ready();
  await setNum('#si-commitMonth', 15);
  await p.evaluate(() => document.querySelector('#seatTl2 [data-sopt="termMonths"][data-v="24"]').click()); await ready();
  console.log('VARIANT tl2:', await p.$eval('#seatTl2 summary', (e) => e.innerText.replace(/\n+/g, ' / ')));
  await p.click('#seatLevelBtn'); await p.waitForTimeout(300);
  console.log('VARIANT g1:', await p.$eval('#seatStoryCard .stanswer', (e) => e.innerText.replace(/\s*(See|Hide) why\s*/g, ' ').replace(/\s+/g, ' ')));
  await p.click('#seatStoryCard [data-spact="sample"]'); await ready();
  for (let s = 0; s < 6; s++) { const btn = await p.$('#seatStoryCard .stactions button.primary[data-swalk]'); if (!btn) break; await btn.click(); await p.waitForTimeout(400); await ready(); console.log(`  VARIANT walk ${s + 1}:`, await p.$eval('#seatStoryCard .stkick', (e) => e.innerText.replace(/\n/g, ' ')), '=>', await p.$eval('#seatStoryCard .stanswer', (e) => e.innerText.replace(/\s*(See|Hide) why\s*/g, ' ').replace(/\s+/g, ' ').slice(0, 220))); }
  console.log('VARIANT buttons:', await p.$$eval('#seatStoryCard .stactions button', (bs) => bs.map((x) => x.innerText).join(' | ')));
  console.log('ERRORS:', errs.length ? errs.join(' || ') : 'none');
  await b.close();
})();
