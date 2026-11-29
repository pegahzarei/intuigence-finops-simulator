// Where the checks find the simulator and the browser, and where they write their output.
// CHROME_PATH: optional path to a Chromium or Chrome binary; Playwright's own browser is used when it is not set.
const path = require('path'), fs = require('fs'), url = require('url');
const ROOT = path.resolve(__dirname, '..');
const BUILT = path.join(ROOT, 'dist', 'FinOps for AI Planning Simulator - demo.html');
const OUT = process.env.CHECK_OUT || path.join(ROOT, 'test-output');
module.exports = {
  ROOT, BUILT, OUT,
  FILE: url.pathToFileURL(BUILT).href,
  SIM: path.join(ROOT, 'src', 'sim.js'),
  PAGE: path.join(ROOT, 'src', 'page.html'),
  CHROME: process.env.CHROME_PATH || undefined,
  out(name) { const d = path.join(OUT, name); fs.mkdirSync(d, { recursive: true }); return d + path.sep; },
};
