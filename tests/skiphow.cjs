// Preload for the screen checks: mark How it works as skipped, so the checks open the simulator straight from setup
// as they did before that page existed. Run them with NODE_OPTIONS="--require tests/skiphow.cjs".
require('./ackterms.cjs');
const pw = require('playwright');
const mark = () => { try { window.localStorage.setItem('finopsai-sim-skiphow', '1'); } catch (e) { /* storage blocked */ } };
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await launch(...a);
  const nc = b.newContext.bind(b);
  b.newContext = async (...c) => { const ctx = await nc(...c); await ctx.addInitScript(mark); return ctx; };
  return b;
};
