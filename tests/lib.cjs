// Test harness for the FinOps for AI simulator engine (sim4.js).
// load(opts) returns a fresh engine copy with test hooks; the shipped file is never changed.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = require('./config.cjs').SIM;
const PATCHES = [
  // number of futures (default 2000)
  ['const WEEKS = 156, MONTHS = 36, RUNS = 2000, UNITS = 6;', 'const WEEKS = 156, MONTHS = 36, RUNS = (globalThis.__T && globalThis.__T.runs) || 2000, UNITS = 6;'],
  // re-seed every random stream (draw check)
  ['let a = seed >>> 0;', 'let a = (seed ^ ((globalThis.__T && globalThis.__T.salt) || 0)) >>> 0;'],
  // weekly noise in the rollout's time-saved reading (sigma 0.15)
  ['for (let i = 0; i < nw; i++) SD.meas[i] = Math.exp(0.15 * normal());', 'for (let i = 0; i < nw; i++) SD.meas[i] = Math.exp(((globalThis.__T && globalThis.__T.measSigma != null) ? globalThis.__T.measSigma : 0.15) * normal());'],
  // deterministic rollout: every triangular draw at its likely value
  ['const triS = (u, lo, mode, hi) => (hi - lo < 1e-9 ? mode : tri(u, lo, clamp(mode, lo, hi), hi));', 'const triS = (u, lo, mode, hi) => (globalThis.__T && globalThis.__T.det ? clamp(mode, Math.min(lo, hi), Math.max(lo, hi)) : (hi - lo < 1e-9 ? mode : tri(u, lo, clamp(mode, lo, hi), hi)));'],
  ['half: f((i, j) => sp.half[0] + span(sp.half) * d.uHalf[j]),', 'half: f((i, j) => sp.half[0] + span(sp.half) * (globalThis.__T && globalThis.__T.det ? 0.5 : d.uHalf[j])),'],
  // flip: seats can be added back mid-term when use outgrows the seats held
  ['const active = held[k] < want ? held[k] : want;', 'if (globalThis.__T && globalThis.__T.addSeats && want > held[k]) held[k] = Math.min(seatsK[k], Math.ceil(want));\n          const active = held[k] < want ? held[k] : want;'],
  // flip: groups not yet measured move with what group 1 showed
  ['      return p;\n    });\n    const lift =', '      else if (globalThis.__T && globalThis.__T.learn && k > 0 && h && h.meas.groups && h.meas.groups[0]) {\n        const g0 = h.meas.groups[0], ro0 = roles[0], fA = g0.A[0] / Math.max(ro0.active, 1e-9), fN = g0.N[0] / Math.max(ro0.tasks, 1e-9);\n        p.A = p.A.map((x) => clamp(x * fA, 0.02, 0.95)); p.N = p.N.map((x) => x * fN);\n      }\n      return p;\n    });\n    const lift ='],
  // expose internals for the tests
  ['  return { WEEKS, MONTHS, RUNS, UNITS,', '  const _int = { simulate, params, paramsFor, summarize, simulatePilot, pilotSummary, planShape, tailOf, unitCost, planUnitCost,\n    simulateSeats, seatParams, summarizeSeats, simulateSeatPilot, seatRoles, seatGateInp, seatQ, limitStats, phi, rampOf, noiseOf };\n  return { _int, WEEKS, MONTHS, RUNS, UNITS,'],
];
let n = 0;
function load(opts = {}, extra = []) {
  let src = fs.readFileSync(process.env.SIM_SRC || SRC, 'utf8');
  for (const [a, b] of [...PATCHES, ...extra]) { if (!src.includes(a)) throw new Error('patch anchor missing: ' + a.slice(0, 60)); src = src.replace(a, b); }
  const f = path.join(require('os').tmpdir(), `sim_test_${process.pid}_${n++}.cjs`);
  fs.writeFileSync(f, src);
  globalThis.__T = { ...opts };
  const S = require(f);
  return S;
}
// the agent plan as the screens start it (gate 1), and after the sample pilot (gate 2)
const VDEF = { wageHour: 54, minutesToday: 15, aiShare: 2 / 3, realizedShare: 1, newValue: 0 };
const agentG1 = (S, over = {}) => ({ ...structuredClone(S.DEFAULT_INPUTS), ...VDEF, valueLikely: 9, ...over });
function agentG2(S, over = {}) {
  // as the screens load the sample pilot: measured AI spend per outcome and evaluations, and value, the cost of a
  // wrong outcome and review minutes against the baseline (value through the realized share)
  const g1 = agentG1(S, over), A = S.PILOT.actual, b = S.pilotBridge(g1), x = S.pilotSample(g1).actual;
  const L = g1.wageHour * (g1.minutesToday / 60) * g1.aiShare, rm = x.reviewMinutes;
  return { inp: { ...g1, pilotActuals: true, steps: A.steps, tokensK: A.tokensK, price: A.price, evalN: A.evalN,
    measured: { steps: A.steps, tokensK: A.tokensK, price: A.price },
    realizedShare: L > 0 ? x.V / L : g1.realizedShare, valueLikely: x.V, missLikely: x.M, reviewMinutes: rm, reviewCost: S.reviewCostOf({ ...g1, reviewMinutes: rm }),
    pilotMeas: { vPart: 'realizedShare', V: x.V, M: x.M, reviewMinutes: rm } }, run: Math.max(0, b.parts[4][1]) };
}
// the rollout at gate 1, and with the sample pilot loaded (gate 2)
const SAMPLE_PILOT = { active: 0.62, tasks: 6.4 };
const seatG1 = (S, over = {}) => ({ ...structuredClone(S.SEAT_DEFAULTS), ...over });
function seatG2(S, over = {}, sp = null) {
  // as the screens load the sample pilot: every reading in the one list (seatSampleReadings), with active share and
  // tasks overridable
  const x = seatG1(S, over);
  return S.seatPilotLoad(x, { ...S.seatSampleReadings(x), ...(sp || {}) });
}
// the verdicts the story shows, with the same rules as the screens
function g1Verdict(pp, p) {
  const likely = p.net.p50;
  if (likely <= 0) return 'Rework the plan first';
  if (pp.passChance < 0.5) return 'A long shot';
  if (pp.first.net.p10 <= pp.straight.net.p10) return 'A strong case';
  return 'Worth testing';
}
const g2Verdict = (fcstMean, p50, runOk = true) => (!(fcstMean >= 0 && runOk) ? 'Stop, or change the plan' : p50 < 0 ? 'A close call' : 'Go');
const itPilot = (wrong) => (wrong <= 15 ? 'Long enough' : wrong <= 25 ? 'A noisy read' : 'Too short');
const finIdle = (s) => (s <= 0.25 ? 'Seats in use' : s <= 0.4 ? 'Watch the idle seats' : 'Too many idle seats');
const of100 = (x) => Math.round(x * 100);
const M = (x) => `$${(x / 1e6).toFixed(2)}M`;
// any NaN or infinite number anywhere in a result
function badNumbers(o, p = '', out = [], seen = new Set()) {
  if (o === null || o === undefined) return out;
  if (typeof o === 'number') { if (!Number.isFinite(o) && !(p.endsWith('.L') || /never|Infinity/.test(p))) out.push(p + '=' + o); return out; }
  if (typeof o !== 'object' || seen.has(o)) return out; seen.add(o);
  if (ArrayBuffer.isView(o)) { for (let i = 0; i < o.length; i++) if (!Number.isFinite(o[i])) { out.push(`${p}[${i}]=${o[i]}`); break; } return out; }
  for (const k of Object.keys(o)) { if (typeof o[k] === 'function') continue; badNumbers(o[k], p + '.' + k, out, seen); if (out.length > 20) break; }
  return out;
}
const hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x, (k, v) => (typeof v === 'number' ? Number(v.toPrecision(10)) : ArrayBuffer.isView(v) ? Array.from(v, (y) => Number(y.toPrecision(10))) : typeof v === 'function' ? undefined : v))).digest('hex');
module.exports = { load, agentG1, agentG2, seatG1, seatG2, SAMPLE_PILOT, g1Verdict, g2Verdict, itPilot, finIdle, of100, M, badNumbers, hash, VDEF };
