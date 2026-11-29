// Run the engine in fixed states and print a canonical JSON of every number, for bit-for-bit comparison.
const path = require('path');
const crypto = require('crypto');
const [, , SIMFILE, MODE] = process.argv;
const S = require(require('path').resolve(SIMFILE));
const canon = (x, seen = new WeakSet()) => {
  if (x === null || typeof x !== 'object') return typeof x === 'number' && !Number.isFinite(x) ? String(x) : x;
  if (ArrayBuffer.isView(x)) return Array.from(x);
  if (Array.isArray(x)) return x.map((v) => canon(v, seen));
  const o = {};
  for (const k of Object.keys(x).sort()) { if (k === '_P' || k === 'ranking' || k === 'ranges') continue; o[k] = canon(x[k], seen); }
  return o;
};
const base = { ...S.DEFAULT_INPUTS, wageHour: 54, minutesToday: 15, aiShare: 2 / 3, realizedShare: 1, newValue: 0, valueLikely: 9 };
const pilot = { ...base, pilotActuals: true, steps: 5.8, tokensK: 78, price: 4, evalN: 500, measured: { steps: 5.8, tokensK: 78, price: 4 } };
const states = {
  g1: [base, [0, 1, 2]],
  g2: [pilot, [0, 1, 2]],
  tier1: [{ ...base, tier: 1 }, [0]],
  value: [{ ...pilot, ruleMode: 'value', measErr: 0.2, stopMonth: 12 }, [1]],
  trust: [{ ...base, trustShock: true, off: { rebound: true } }, [2]],
};
const res = {};
for (const [name, [inp, sels]] of Object.entries(states)) {
  for (const s of sels) {
    const r = S.runModel(inp, s);
    const c = S.runChecks(inp, s, r);
    res[`${name}_${s}`] = canon({ r, c });
  }
}
res.rule = canon(S.modelRule(base, 0, 1, 2));

const json = JSON.stringify(res);
if (MODE === 'hash') console.log(crypto.createHash('sha256').update(json).digest('hex'), json.length);
else process.stdout.write(json);
