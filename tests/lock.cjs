// Test 5a: locked numbers. The agent plan through the existing full-engine hash; the rollout through a new one.
// Usage: node lock.cjs [save]   (save writes the golden files; otherwise compares)
const fs = require('fs'), cp = require('child_process'), L = require('./lib.cjs');
const save = process.argv[2] === 'save';
const agentHash = cp.execSync(`node "${require('path').join(__dirname, 'engine_noseat.cjs')}" "${require('./config.cjs').SIM}" hash`).toString().trim();
const S = require(require('./config.cjs').SIM);
const canon = (x) => { if (x === null || typeof x !== 'object') return typeof x === 'number' ? (Number.isFinite(x) ? Number(x.toPrecision(12)) : String(x)) : typeof x === 'function' ? undefined : x;
  if (ArrayBuffer.isView(x)) return Array.from(x, (v) => (Number.isFinite(v) ? Number(v.toPrecision(12)) : String(v)));
  if (Array.isArray(x)) return x.map(canon); const o = {}; for (const k of Object.keys(x).sort()) { if (typeof x[k] === 'function') continue; o[k] = canon(x[k]); } return o; };
const seatStates = {
  g1: {}, g2: L.seatG2(S), ruleOff: { ruleOn: false }, together: { roles: S.SEAT_DEFAULTS.roles.map((r, k) => (k === 2 ? { ...r, month: 6 } : r)) },
  fast: { pilotWeeks: 2, roles: S.SEAT_DEFAULTS.roles.map((r, k) => (k === 1 ? { ...r, month: 2 } : k === 2 ? { ...r, month: 2 } : r)) },
  keep: { renewRule: 'keep', commitMonth: 15, termMonths: 24 }, monthly: { term: 'monthly' },
};
const res = {}, key = {};
for (const [name, inp] of Object.entries(seatStates)) {
  const r = S.runSeats(structuredClone(inp)); res[name] = canon(r);
  key[name] = r.policies.map((p) => ({ likely: Math.round(p.net.p50), p10: Math.round(p.net.p10), p90: Math.round(p.net.p90), loss: +p.lossChance.toFixed(4), g2never: p.role[1] ? +p.role[1].live.never.toFixed(4) : null, y1: Math.round(p.y1.p50) }));
  if (r.pilot) key[name + '_pilot'] = r.pilot.policies.map((q) => ({ go: +q.passChance.toFixed(4), spend: Math.round(q.spend.p50) }));
}
const w = S.seatWalkSample(L.seatG2(S)); res.walk = canon({ r: w.r, months: w.months, hold: w.hold, g: w.g, renewals: w.renewals, steps: w.steps });
key.walk = { r: w.r, months: w.months, hold: w.hold && w.hold.kind, renewals: w.renewals };
const seatHash = require('crypto').createHash('sha256').update(JSON.stringify(res)).digest('hex');
const now = { agentHash, seatHash, key, when: new Date().toISOString() };
if (save) { fs.writeFileSync(require('path').join(__dirname, 'golden.json'), JSON.stringify(now, null, 1)); console.log('saved golden numbers', agentHash.slice(0, 12), seatHash.slice(0, 12)); process.exit(0); }
const gold = JSON.parse(fs.readFileSync(require('path').join(__dirname, 'golden.json'), 'utf8'));
const ok1 = gold.agentHash === agentHash, ok2 = gold.seatHash === seatHash;
console.log(`${ok1 ? 'PASS' : 'FAIL'} | agent plan numbers match the locked set (${agentHash.slice(0, 12)})`);
console.log(`${ok2 ? 'PASS' : 'FAIL'} | rollout numbers match the locked set (${seatHash.slice(0, 12)})`);
if (!ok2) { for (const k of Object.keys(key)) if (JSON.stringify(key[k]) !== JSON.stringify(gold.key[k])) console.log('   changed:', k, JSON.stringify(gold.key[k]), '->', JSON.stringify(key[k])); }
