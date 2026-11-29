// Preload for checks that are not about the terms of use: mark the current terms as acknowledged in every new browser
// context, so the checks open the simulator as they did before that page existed.
// Run them with NODE_OPTIONS="--require tests/ackterms.cjs" (skiphow.cjs loads it too).
if (!global.__ackTerms) {
  global.__ackTerms = true;
  const fs = require('fs');
  const m = fs.readFileSync(require('./config.cjs').PAGE, 'utf8').match(/id="terms"[^>]*data-version="([^"]+)"/);
  const VER = m ? m[1] : '';
  const pw = require('playwright');
  const launch = pw.chromium.launch.bind(pw.chromium);
  pw.chromium.launch = async (...a) => {
    const b = await launch(...a);
    const nc = b.newContext.bind(b);
    b.newContext = async (...c) => { const ctx = await nc(...c); await ctx.addInitScript((v) => { try { window.localStorage.setItem('finopsai-sim-terms', v); } catch (e) { /* storage blocked */ } }, VER); return ctx; };
    return b;
  };
}
