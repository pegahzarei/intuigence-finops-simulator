// FinOps for AI planning simulator, demo model v2.
// Weekly Monte Carlo of one AI workload over 36 months.
// Spend = fixed + build + guardrail and optimization work + outcomes x steps x tokens x price + runaway losses.
// Net value = sum over outcomes of [a V - (1 - a) M - H] - Spend.
// Funding loop closed: later rollouts are released at a monthly review once a
// customer-set rule has held for N weeks, so the gate month is an output.
// The rule tests cost and quality (the default) or the equation per outcome, with value
// measured with an error. A stop month ends a plan still short of gate 3.
// Three clocks set the gates, and the customer sets each date: the pilot is a time box of 2 to 26 weeks whose
// length is priced (team weeks, evaluation cases and production starting later); gates 3 and 4 each have a
// decision date, the first monthly review that can release them, and open there or at a later review once the
// rule has held (or, as an option, at any review once it holds). Gate 4 can share gate 3's month: then one
// decision on the same proof releases units 3 to 6 together. Gates 5 and 6 follow the contract calendar:
// pay as you go until gate 5 commits a term, and gate 6 renews it when the term ends.
// Reviews are monthly, at the end of each month, so a gate decided at month m opens at month m.
// Results to date: after gate 2 the sample walk loads one future's actual weeks, so every future shares the
// past and runs on from there, with each measured term narrowed to its measurement error.
// Gate 1: a pilot runs before production in every future. It measures what gate 2 needs and
// stops the futures whose outcomes do not pay at the measured numbers.
// Reactions feed back each week and can be switched off one at a time.
// H, review cost per outcome, follows the hourly labor cost: H = W x reviewer share x review
// minutes / 60, the same way the rollout prices check time.
// Assumptions: every range a future draws from, and the built-in settings, sit in one set
// (RANGE_DEFAULTS) that the Assumptions page can change. A change shows wherever results show.
// Random draws are made once and reused: a change to one input moves the
// result only through that input.
var Sim = (() => {
  "use strict";
  const WEEKS = 156, MONTHS = 36, RUNS = 2000, UNITS = 6;
  const DEMAND = 4000;          // requests per rollout unit per week
  const STEPS_PLAN = 4.9;       // agent steps per outcome, approved plan
  const TOKENS_PLAN = 80;       // thousand tokens per step, approved plan
  const PRICE_PLAN = 4;         // $ per 1M tokens, blended, approved plan
  const FIXED_M = 25000;        // platform and support per month
  const BUILD = 360000;         // one-time build, first 13 weeks
  const CONTROL_M = 3000;       // admin time for caps, owners and limits, per month
  const OPT_BUILD = 90000;      // engineering for caching and prompt trimming, weeks 13 to 26
  const REVIEW_RATE_HOUR = 54;  // loaded cost of a reviewer hour
  const BURN = 2500;            // $ per hour while an agent loops, median
  const GATE_GAP = 17;          // most weeks gate 4 waits after gate 3: the planned gap between the two dates, up to 17
  // monthly reviews: one at the end of each month m, months 1 to 35, in week ceil(m x 52 / 12)
  const reviewWeek = (m) => Math.ceil(m * 52 / 12 - 1e-9);
  const IS_REVIEW = new Uint8Array(WEEKS);
  for (let m = 1; m < MONTHS; m++) IS_REVIEW[reviewWeek(m)] = 1;
  const FIRST_G3 = 1;           // gate 3 can open from the first monthly review, once the rule holds
  const TAIL = 26;              // the plan's last weeks, kept per future to price a pilot that delays go-live
  const ALERT_BASE_H = 10;      // hours to stop with alerts only, one live unit
  const ALERT_FLOOD = 0.3;      // extra response time per extra live unit, alerts only
  const CAP_H = 4;              // most hours a cap lets a runaway burn
  const STEP_LIMIT = 0.4;       // step limits keep this share of usage creep
  const PILOT = {               // pilot weeks 5 to 8, plan and measured
    plan: { outcomes: 4600, steps: STEPS_PLAN, tokensK: TOKENS_PLAN, price: PRICE_PLAN, runaway: 0 },
    actual: { outcomes: 4800, steps: 5.8, tokensK: 78, price: PRICE_PLAN, runaway: 600, evalN: 500 },
    // the sample's readings against the baseline, as shares of the plan's: value close to plan,
    // wrong outcomes cheaper than feared, review a little longer
    read: { V: 0.99, M: 0.9, reviewMinutes: 1.05 },
  };

  // Plan, Control and Optimize each switch on and off. Plan is on by default and lives in the inputs (inp.plan):
  // Microsoft's planning toolkit, the monthly forecast refresh and the commitments at gates 5 and 6 (and, for a rollout,
  // seat right-sizing at each anniversary). The pilot, the gates and the funding rule frame the plan either way, and
  // budget alerts stay on. A policy set is the sum of two flags: 1 for Control, 2 for Optimize.
  const POLICIES = [
    { id: 0, name: "Plan only", levers: "Spend alerts" },
    { id: 1, name: "Plan + Control", levers: "Spend alerts, caps, named owners, step limits and spend limits" },
    { id: 2, name: "Plan + Optimize", levers: "Spend alerts, caching and prompt trimming" },
    { id: 3, name: "Plan + Control + Optimize", levers: "Caps, named owners, step limits, spend limits, caching and prompt trimming" },
  ];
  const hasCtl = (s) => (s & 1) === 1, hasOpt = (s) => (s & 2) === 2;
  const planOf = (inp) => !(inp && inp.plan === false);
  // a policy set's name, with Plan on or off
  const NO_PLAN = ["Alerts only", "Control", "Optimize", "Control + Optimize"];
  const mixName = (id, plan = true) => (plan ? POLICIES[id].name : NO_PLAN[id]);
  const TIERS = [{ id: 0, name: "Current model" }, { id: 1, name: "Larger model" }, { id: 2, name: "Smaller model" }];
  // Each alternative model carries its own measured numbers from your evaluations.
  const MODELS_DEFAULT = {
    1: { success: 0.92, evalN: 500, steps: 4.4, tokensK: 80, price: 12, reviewX: 0.75 },
    2: { success: 0.79, evalN: 500, steps: 5.4, tokensK: 80, price: 1.2, reviewX: 1.15 },
  };
  const REACTIONS = [
    { key: "gateRule", code: "1b 1c", type: "R B", name: "Funding follows proof",
      on: "Each rollout is released at a monthly review once your rule has held.", off: "Rollouts follow the decision dates for gates 3 and 4." },
    { key: "forecastLearning", code: "1d", type: "B", name: "Forecast learning",
      on: "The monthly refresh moves the forecast to actuals. A move beyond your band needs finance to re-approve it, which restarts the count. Finance re-approves only while each outcome still pays. Otherwise the forecast holds, and so does the next gate.", off: "The approved forecast never changes, so a lasting overrun blocks the gate." },
    { key: "alertFlood", code: "2d", type: "R", name: "Alert flood",
      on: "With alerts only, each extra live unit adds alerts and slows the response by 30%.", off: "The response stays as fast as with one unit." },
    { key: "shadowAI", code: "6c", type: "R", name: "Work moves to other tools",
      on: "When a spend limit blocks work, some users move to unmanaged tools and stay.", off: "Blocked work waits for the credit and comes back." },
    { key: "rebound", code: "4b", type: "R", name: "Efficiency rebound",
      on: "Cheaper outcomes bring more use.", off: "Use does not respond to cost." },
  ];

  const DEFAULT_INPUTS = {
    valueLikely: 9, missLikely: 15, adoptionHigh: 0.9, budgetY1: 1400000,
    demand: DEMAND, fixedMonthly: FIXED_M, buildCost: BUILD, controlMonthly: CONTROL_M, optBuild: OPT_BUILD,
    ruleTolerance: 0.15, ruleSuccess: 0.85, ruleWeeks: 8, ruleRunaway: 25000, ruleUse: 0.5,
    ruleMode: "proof", measErr: 0.1, stopMonth: 36, g3Date: 6, g4Date: 12, releaseAt: "date", commitMonth: 12, termMonths: 12,
    steps: STEPS_PLAN, tokensK: TOKENS_PLAN, price: PRICE_PLAN, successLikely: 0.86, evalN: 200, optimizeMid: 0.375,
    stopHours: 1.5, runawayWeekly: 0.01, limitHeadroom: 0.2, creditDays: 5,
    reviewCost: 1.3, reviewMinutes: 1.3 * 60 / REVIEW_RATE_HOUR, successGain: 0,
    rebound: 0.3, shadowShare: 0.3, discount: 0.15, plan: true, planMonthly: 0,
    tier: 0, models: MODELS_DEFAULT, trustShock: false, pilotActuals: false,
    pilotWeeks: 8, pilotOutcomes: 1150, pilotChecks: 125, pilotWeekly: 15000,
    off: {},
  };

  // The assumptions behind every future. V, M and H ranges are multiples of the likely value,
  // with the likely value inside; the rest are absolute. Each is a placeholder until it is sourced.
  const RANGE_DEFAULTS = {
    V: [6 / 9, 12.5 / 9],      // value of a correct outcome: low and high, most likely at the plan
    M: [0.5, 40 / 24],         // cost of a wrong outcome
    H: [0.7692, 1.2307],       // review cost per outcome
    adopt: 0.5,                // adoption ceiling: the low end, as a share of the high end in the inputs
    half: [6, 16],             // weeks to half adoption in a unit
    drift: [0, 0.5],           // usage creep per outcome over a year
    pdecl: [0, 0.25],          // token price decline a year
    opt: 0.075,                // optimization savings: plus or minus around the plan
    steps: 0.12,               // agent steps per outcome before measured data (sd of the log)
    burn: BURN,                // runaway burn rate, $ an hour, median
    noise: 0.06,               // week-to-week noise in AI spend per outcome (sd of the log)
    reviewer: 1,               // a reviewer hour, as a share of the hourly labor cost
    alertHours: ALERT_BASE_H,  // hours to stop a runaway with alerts only, one live unit
    alertFlood: ALERT_FLOOD,   // slower response per extra live unit, alerts only
    capHours: CAP_H,           // caps stop a runaway within
    stepLimit: STEP_LIMIT,     // step limits keep this share of usage creep
  };
  // what each assumption may be set to: [low end limits, high end limits] for a range, else [min, max]
  const RANGE_LIMITS = {
    V: [[0, 1], [1, 5]], M: [[0, 1], [1, 5]], H: [[0, 1], [1, 5]], adopt: [0.05, 1], half: [1, 52], drift: [0, 2],
    pdecl: [-0.25, 0.9], opt: [0, 0.3], steps: [0, 0.5], burn: [50, 100000], noise: [0, 0.3], reviewer: [0.25, 5],
    alertHours: [0.25, 168], alertFlood: [0, 2], capHours: [0.25, 48], stepLimit: [0, 1],
  };
  const RANGE_PAIRS = ["V", "M", "H", "half", "drift", "pdecl"];
  // a full, valid set of assumptions from whatever the inputs carry
  function rangesOf(inp) {
    const g = (inp && inp.ranges) || {}, out = {};
    for (const k of Object.keys(RANGE_DEFAULTS)) {
      const d = RANGE_DEFAULTS[k], L = RANGE_LIMITS[k], x = g[k];
      if (RANGE_PAIRS.includes(k)) {
        if (!Array.isArray(x) || x.length !== 2 || !x.every(Number.isFinite)) { out[k] = d.slice(); continue; }
        const lo = Math.min(x[0], x[1]), hi = Math.max(x[0], x[1]);
        out[k] = Array.isArray(L[0]) ? [clamp(lo, L[0][0], L[0][1]), clamp(hi, L[1][0], L[1][1])] : [clamp(lo, L[0], L[1]), clamp(hi, L[0], L[1])];
      } else out[k] = Number.isFinite(x) ? clamp(x, L[0], L[1]) : d;
    }
    return out;
  }
  // H follows the hourly labor cost: W x reviewer share x review minutes / 60
  const reviewCostOf = (inp) => {
    const w = Number.isFinite(inp.wageHour) ? inp.wageHour : REVIEW_RATE_HOUR, m = Number.isFinite(inp.reviewMinutes) ? inp.reviewMinutes : 0;
    return Math.round(w * rangesOf(inp).reviewer * m / 60 * 1e9) / 1e9;
  };
  const span = (p) => Math.round((p[1] - p[0]) * 1e10) / 1e10;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Even spread: each future keeps its place in the order of every draw made once per future, and the values are
  // set to evenly spaced points of the range (the middle of each of n equal slices). The futures then cover each
  // range evenly, so a fixed set of draws neither sits high nor low. Week-to-week draws stay as drawn.
  function invNorm(p) {
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const e = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const lo = 0.02425;
    if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((e[0] * q + e[1]) * q + e[2]) * q + e[3]) * q + 1); }
    if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((e[0] * q + e[1]) * q + e[2]) * q + e[3]) * q + 1); }
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  // spread one set of per-future draws evenly; normal: as standard normal values; stride: arrays that hold one draw
  // per future for each of several groups, spread within each group
  function even(arr, normal, stride = 1) {
    const out = new Float64Array(arr.length);
    for (let k = 0; k < stride; k++) {
      const idx = []; for (let j = k; j < arr.length; j += stride) idx.push(j);
      idx.sort((x, y) => arr[x] - arr[y] || x - y);
      const m = idx.length;
      idx.forEach((j, r) => { const u = (r + 0.5) / m; out[j] = normal ? invNorm(u) : u; });
    }
    return out;
  }
  let D = null;
  function draws() {
    if (D) return D;
    const rnd = mulberry32(20261111);
    const normal = () => { const u = Math.max(rnd(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
    const n = RUNS, nw = RUNS * WEEKS;
    const uni = () => Float64Array.from({ length: n }, rnd);
    const nor = () => Float64Array.from({ length: n }, normal);
    D = { uV: uni(), uM: uni(), uCeil: uni(), uHalf: uni(), zSteps: nor(), zA0: nor(), uDa: uni(), uDrift: uni(),
      uPdecl: uni(), uOpt: uni(), uH: uni(), zBurn: nor(),
      uEvent: new Float32Array(nw), zStop: new Float32Array(nw), zNoise: new Float64Array(nw), noise: new Float32Array(nw), ramp: new Float32Array(nw) };
    for (const k of ["uV", "uM", "uCeil", "uHalf", "uDa", "uDrift", "uPdecl", "uOpt", "uH"]) D[k] = even(D[k], false);
    for (const k of ["zSteps", "zA0", "zBurn"]) D[k] = even(D[k], true);
    for (let i = 0; i < nw; i++) { D.uEvent[i] = rnd(); D.zStop[i] = normal(); D.zNoise[i] = normal(); D.noise[i] = Math.exp(RANGE_DEFAULTS.noise * D.zNoise[i]); }
    for (let r = 0; r < n; r++) {
      const half = 6 + 10 * D.uHalf[r];
      for (let k = 0; k < WEEKS; k++) D.ramp[r * WEEKS + k] = 1 / (1 + Math.exp(-(k - half) / 3));
    }
    // error in the measured value of a correct outcome, one draw per future from its own stream,
    // so the draws above and every result that uses them do not move
    D.zMeas = even(Float64Array.from({ length: n }, (_, r) => { const mr = mulberry32(9001 + r), u = Math.max(mr(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * mr()); }), true);
    return D;
  }
  // the same draws under a changed spread: week-to-week noise, and the adoption ramp
  const NC = { key: null, arr: null }, RC = { key: null, arr: null }, PNC = { key: null, arr: null };
  function noiseOf(sigma) {
    const d = draws();
    if (sigma === RANGE_DEFAULTS.noise) return d.noise;
    if (NC.key !== sigma) { NC.arr = Float32Array.from(d.zNoise, (z) => Math.exp(sigma * z)); NC.key = sigma; }
    return NC.arr;
  }
  function rampOf(h) {
    const d = draws();
    if (h[0] === RANGE_DEFAULTS.half[0] && h[1] === RANGE_DEFAULTS.half[1]) return d.ramp;
    const key = h.join(",");
    if (RC.key !== key) {
      const arr = new Float32Array(RUNS * WEEKS), w = span(h);
      for (let r = 0; r < RUNS; r++) { const half = h[0] + w * d.uHalf[r]; for (let k = 0; k < WEEKS; k++) arr[r * WEEKS + k] = 1 / (1 + Math.exp(-(k - half) / 3)); }
      RC.arr = arr; RC.key = key;
    }
    return RC.arr;
  }

  // Gate 1 pilot: its own random stream per future, so every draw above, and every result that
  // uses them, stays where it was. Per future: the error in the measured success rate, then for
  // each measured week the spend noise, the runaway event and the time to stop it.
  const PILOT_MIN_WEEKS = 2, PILOT_MAX_WEEKS = 26, PW = PILOT_MAX_WEEKS / 2, PILOT_REF_LIVE = 4;
  let PD = null;
  function pilotDraws() {
    if (PD) return PD;
    const n = RUNS;
    PD = { zA: new Float64Array(n), zNoise: new Float64Array(n * PW), noise: new Float32Array(n * PW), uEvent: new Float32Array(n * PW), zStop: new Float32Array(n * PW) };
    for (let r = 0; r < n; r++) {
      const rnd = mulberry32(7300 + r);
      const normal = () => { const u = Math.max(rnd(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
      PD.zA[r] = normal();
      for (let k = 0; k < PW; k++) { const j = r * PW + k; PD.zNoise[j] = normal(); PD.noise[j] = Math.exp(RANGE_DEFAULTS.noise * PD.zNoise[j]); PD.uEvent[j] = rnd(); PD.zStop[j] = normal(); }
    }
    PD.zA = even(PD.zA, true);
    // the pilot's error on the cost of a wrong outcome and on review cost: own streams, so the other draws stay
    const own = (seed) => even(Float64Array.from({ length: n }, (_, r) => { const g = mulberry32(seed * 100003 + r); const u = Math.max(g(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * g()); }), true);
    PD.zM = own(21); PD.zH = own(22);
    return PD;
  }
  function pilotNoiseOf(sigma) {
    const pd = pilotDraws();
    if (sigma === RANGE_DEFAULTS.noise) return pd.noise;
    if (PNC.key !== sigma) { PNC.arr = Float32Array.from(pd.zNoise, (z) => Math.exp(sigma * z)); PNC.key = sigma; }
    return PNC.arr;
  }

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  // decision dates for gates 3 and 4, months from go-live: gate 3 from the first monthly review, gate 4 in the
  // same month or later. Each date is the first review that can release the gate. The same month for both
  // means one decision: the review that opens gate 3 opens gate 4 with it, on the same proof.
  const decisionDates = (inp) => {
    const d3 = clamp(Math.round(Number.isFinite(inp.g3Date) ? inp.g3Date : 6), 1, 30);
    return [d3, clamp(Math.round(Number.isFinite(inp.g4Date) ? inp.g4Date : 12), d3, 34)];
  };
  const num = (x, d) => (Number.isFinite(x) ? x : d);
  // the highest success rate a plan or a future can have
  const A_MAX = 0.999;
  // Review can catch a wrong outcome before it costs more than its rework. A caught one is redone by hand, at the
  // reviewer's hourly cost for a share of today's time (1 = the whole task again). M is the cost of a wrong outcome
  // that gets past review, so the average wrong outcome costs c x rework + (1 - c) x M. With c = 0, the default, it is M.
  const catchOf = (inp) => clamp(num(inp.catchShare, 0), 0, 1);
  const reworkOf = (inp) => {
    const w = Number.isFinite(inp.wageHour) ? inp.wageHour : REVIEW_RATE_HOUR, t = Number.isFinite(inp.minutesToday) ? inp.minutesToday : 0;
    return w * rangesOf(inp).reviewer * t / 60 * Math.max(0, num(inp.reworkShare, 1));
  };
  const missCut = (inp) => { const c = catchOf(inp); return { c, rw: c > 0 ? reworkOf(inp) : 0 }; };
  const effM = (k, M) => (k.c > 0 ? k.c * k.rw + (1 - k.c) * M : M);
  const missOf = (inp, M = inp.missLikely) => effM(missCut(inp), M);
  const together = (inp) => { const [d3, d4] = decisionDates(inp); return d3 === d4; };
  // the least time gate 4 waits after gate 3: none when they share a month, else the planned gap between the
  // dates, up to GATE_GAP weeks, so a late gate 3 moves gate 4 back with it
  const gateGap = (inp) => { const [d3, d4] = decisionDates(inp); return d3 === d4 ? 0 : Math.min(GATE_GAP, reviewWeek(d4) - reviewWeek(d3)); };
  // the first review month gate 4 can open at when gate 3 opens at month m3: with gate 3 when they share a
  // month; else once the gap has passed and, under the rule, the count has held the rule's weeks again since
  // gate 3. Released from the dates, never before the gate 4 date; with the rule off, on that date.
  const g4Soonest = (inp, m3) => {
    const [d3, d4] = decisionDates(inp), off = !!(inp.off && inp.off.gateRule);
    if (off) return d4;
    if (d3 === d4) return m3;
    const need = Math.max(gateGap(inp), Math.round(num(inp.ruleWeeks, 8)));
    let m = inp.releaseAt === "proof" ? m3 + 1 : Math.max(d4, m3 + 1);
    while (m < MONTHS && reviewWeek(m) < reviewWeek(m3) + need) m++;
    return m;
  };
  // Contract calendar: pay as you go until gate 5 commits a term of 12 or 24 months, no sooner than the
  // gate 4 date or the first month gate 4 can open; gate 6 renews it when the term ends, if that falls inside
  // the 36 months. A term that runs past month 36 counts its months inside the plan. Weeks are [from, to).
  const contractOf = (inp) => {
    const [d3, d4] = decisionDates(inp), T = Number(inp.termMonths) === 24 ? 24 : 12;
    const floor = Math.min(34, Math.max(d4, g4Soonest(inp, d3)));
    const c = clamp(Math.round(num(inp.commitMonth, 12)), floor, 34), r = c + T, wk = (m) => reviewWeek(Math.min(m, MONTHS));
    const term = (a, b) => ({ m0: a + 1, m1: Math.min(b, MONTHS), end: b, from: wk(a), to: wk(b), full: b <= MONTHS });
    return { commit: c, term: T, renew: r, t1: term(c, r), t2: r < MONTHS ? term(r, r + T) : null };
  };
  // the month of the first review after week H
  const nextReviewMonth = (H) => { let m = 1; while (m < MONTHS && reviewWeek(m) <= H) m++; return m; };
  const tri = (u, lo, mode, hi) => { const fc = (mode - lo) / (hi - lo); return u < fc ? lo + Math.sqrt(u * (hi - lo) * (mode - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode)); };
  const triP = (u, lo, mode, hi) => (hi - lo < 1e-12 ? mode : tri(u, lo, mode, hi));
  const weekToMonth = (w) => Math.floor((w * 12) / 52);
  const WIM = new Float64Array(MONTHS);
  for (let w = 0; w < WEEKS; w++) WIM[weekToMonth(w)]++;

  function modelSpec(inp, id) {
    // plan values are the forecast finance approved; switching model means a new approved forecast
    if (!id) return { success: inp.successLikely, evalN: inp.evalN, steps: inp.steps, tokensK: inp.tokensK, price: inp.price, reviewX: 1, planSteps: STEPS_PLAN, planTokensK: TOKENS_PLAN, planPrice: PRICE_PLAN };
    const m = (inp.models || MODELS_DEFAULT)[id];
    return { ...m, planSteps: m.steps, planTokensK: m.tokensK, planPrice: m.price };
  }
  const successBand = (inp, id = inp.tier) => { const m = modelSpec(inp, id), p = clamp(m.success, 0.05, 0.99); return Math.sqrt(p * (1 - p) / Math.max(m.evalN, 10)); };
  // measured data sets the spread: a model's own evaluations, or the pilot's telemetry
  const stepsBand = (inp) => (inp.tier ? 0.08 : inp.pilotActuals ? 0.05 : rangesOf(inp).steps);
  const unitCost = (inp, id = inp.tier) => { const m = modelSpec(inp, id); return m.steps * m.tokensK * 1000 * m.price / 1e6; };
  const planUnitCost = (inp, id = inp.tier) => { const m = modelSpec(inp, id); return m.planSteps * m.planTokensK * 1000 * m.planPrice / 1e6; };

  function params(inp) {
    const d = draws(), n = RUNS, spec = modelSpec(inp, inp.tier), R = rangesOf(inp);
    const map = (f) => Float64Array.from({ length: n }, (_, i) => f(i));
    const v = inp.valueLikely, m = inp.missLikely, h = inp.reviewCost * spec.reviewX;
    const sl = clamp(spec.success, 0.3, A_MAX), sb = successBand(inp), stb = stepsBand(inp);
    const wH = span(R.H), wHalf = span(R.half), wDrift = span(R.drift), wDecl = span(R.pdecl);
    return {
      V: map((i) => triP(d.uV[i], v * R.V[0], v, v * R.V[1])),
      M: map((i) => m <= 0 ? 0 : triP(d.uM[i], m * R.M[0], m, m * R.M[1])),
      ceil: map((i) => inp.adoptionHigh * (R.adopt + (1 - R.adopt) * d.uCeil[i])),
      half: map((i) => R.half[0] + wHalf * d.uHalf[i]),
      a0: map((i) => clamp(sl + sb * clamp(d.zA0[i], -3, 3), 0.3, A_MAX)),
      steps: map((i) => Math.exp(stb * d.zSteps[i])),
      H: map((i) => h * (R.H[0] + wH * d.uH[i])),
      drift: map((i) => R.drift[0] + wDrift * d.uDrift[i]),
      pdecl: map((i) => R.pdecl[0] + wDecl * d.uPdecl[i]),
      opt: map((i) => clamp(inp.optimizeMid - R.opt + 2 * R.opt * d.uOpt[i], 0, 0.9)),
      gain: map((i) => num(inp.successGain, 0) * d.uDa[i]),
      burn: map((i) => Math.exp(Math.log(R.burn) + 0.5 * d.zBurn[i])),
    };
  }

  // One policy set, all runs. full = keep monthly series for the chart.
  // Results to date (inp.hist, after gate 2): every future shares the sample's actual weeks before hist.H,
  // valued at its own V, M and H, since value, misses and review are measured with an error. From week H it
  // runs on from the state the actuals left (units live, gates opened, forecast, proof count), with AI spend
  // per outcome and price rebased to today's measured level, and Optimize work starting when it is switched on.
  // tr = { rs: Map(future -> record), snap: [weeks] } records futures week by week for the sample walk.
  function simulate(inp, P, scen, full, tr) {
    const planOn = planOf(inp), off = planOn ? inp.off || {} : { ...(inp.off || {}), forecastLearning: true };
    const d = draws(), n = RUNS, R = rangesOf(inp), noise = noiseOf(R.noise), ramp = rampOf(R.half), cut = missCut(inp), cRw = cut.c * cut.rw;
    const hist = inp.hist && inp.hist.path && inp.hist.H > 0 ? inp.hist : null, H0 = hist ? hist.H : 0, hp = hist ? hist.path : null;
    // fixed fees F and volume N come from the inputs; older saved scenarios fall back to the defaults
    const FM = num(inp.fixedMonthly, FIXED_M), CM = num(inp.controlMonthly, CONTROL_M), BLD = num(inp.buildCost, BUILD);
    const OB = num(inp.optBuild, OPT_BUILD), DEM = num(inp.demand, DEMAND);
    // Plan's own cost: the FinOps for AI lead's time each month (none by default)
    const PM = planOn ? Math.max(0, num(inp.planMonthly, 0)) : 0;
    const fixedW = (FM + PM + (hasCtl(scen) ? CM : 0)) * 12 / 52;
    const F0 = planUnitCost(inp), cBase = unitCost(inp), perTok = modelSpec(inp, inp.tier).price / 1e6;
    const tokOf = (x, pr) => (perTok * pr > 0 ? x / (perTok * pr) : 0);   // tokens from spend; none at a $0 price
    const ceilPlan = inp.adoptionHigh * 0.75;
    // use test: outcomes a week at least this share of the plan's, for the live units on the plan's ramp (0 = no test)
    const useMin = clamp(num(inp.ruleUse, 0), 0, 1), halfPlan = (R.half[0] + R.half[1]) / 2;
    const planRamp = Float64Array.from({ length: WEEKS }, (_, s) => 1 / (1 + Math.exp(-(s - halfPlan) / 3)));
    // gate rule: "proof" tests cost and quality; "value" tests the equation per outcome with measured value
    const valueRule = inp.ruleMode === "value", mErr = Math.max(0, num(inp.measErr, 0));
    // decision dates: each is the first review that can release its gate, unless units are released as soon as
    // the rule holds; with the rule switched off, units go live on the dates. Gates that share a month open
    // together; else gate 4 also waits the planned gap after gate 3 (up to GATE_GAP weeks).
    const dates = decisionDates(inp), dW = dates.map(reviewWeek), early = inp.releaseAt === "proof";
    const g3From = early ? reviewWeek(FIRST_G3) : Math.max(reviewWeek(FIRST_G3), dW[0]), both = dates[0] === dates[1], gapW = gateGap(inp);
    const stopM = Math.max(num(inp.stopMonth, MONTHS), dates[0]), stopW = stopM < MONTHS ? reviewWeek(stopM) : Infinity;
    const K = contractOf(inp), T1 = K.t1, T2 = K.t2;
    const optS = hist ? Math.max(13, H0) : 13;   // optimization work starts when Optimize is switched on
    const o = {
      net: new Float64Array(n), spend: new Float64Array(n), correct: new Float64Array(n), y1: new Float64Array(n),
      worstWeek: new Float64Array(n), payback: new Float64Array(n), useT1: new Float64Array(n),
      round: new Float64Array(n), roundValue: new Float64Array(n), g3: new Float64Array(n), g4: new Float64Array(n),
      blocked: new Float64Array(n), lost: new Float64Array(n), moved: new Float64Array(n), runaway: new Float64Array(n),
      vCorrect: new Float64Array(n), mCost: new Float64Array(n), rework: new Float64Array(n), reapprove: new Float64Array(n), held: new Float64Array(n), served: new Float64Array(n),
      tokens: new Float64Array(n), runTok: new Float64Array(n), useT2: new Float64Array(n), stopped: new Float64Array(n),
      gainS: new Float64Array(n), usageS: new Float64Array(n), pastValue: new Float64Array(n), fwdNet: new Float64Array(n),
      split: { usage: 0, fixed: 0, build: 0, guard: 0, runaway: 0, review: 0 }, pastSpend: 0,
      spendM: full ? new Float64Array(n * MONTHS) : null, valueM: full ? new Float64Array(n * MONTHS) : null,
      netM: full ? new Float64Array(n * MONTHS) : null, tailW: new Float32Array(n * TAIL), mNet: new Float64Array(n * MONTHS),
    };
    if (hist) for (let w = 0; w < H0; w++) o.pastSpend += hp.spend[w];
    const live = new Float64Array(UNITS), cumM = new Float64Array(MONTHS);
    let spU = 0, spF = 0, spB = 0, spG = 0, spR = 0, spH = 0;
    for (let r = 0; r < n; r++) {
      const base = r * WEEKS;
      const a0 = P.a0[r], da = P.da ? P.da[r] : num(inp.successGain, 0) * d.uDa[r], stepsSig = P.steps[r];
      const dr = P.drift[r] * (hasCtl(scen) ? R.stepLimit : 1), opt = P.opt[r];
      const burn = Math.exp(Math.log(R.burn) + 0.5 * d.zBurn[r]);
      const V = P.V[r], M0 = P.M[r], M = effM(cut, M0), Mx = cut.c > 0 ? (1 - cut.c) * M0 : M0, H = P.H[r], ceil0 = P.ceil[r], hf = P.rampHalf ? P.rampHalf[r] : 0;
      const Vm = V * Math.exp(mErr * d.zMeas[r]);
      const priceStep = Math.pow(1 - P.pdecl[r], 1 / 52);
      let price = 1, ceil = ceil0, fcScale = 1, appr = 1, reap = 0, held = 0, raise = 1, pendEnd = -1;
      live.fill(Infinity); live[0] = 0; live[1] = 4;
      let g3 = Infinity, g4 = Infinity, clock = 0, trailA = 0, trailF = 0, trailN = 0;
      let stopped = 0, useT2 = 0, pastV = 0, fwd = 0, nextGate = 3, roundStop = 52;
      let tkU = 0, tkR = 0, srv = 0, sSum = 0, vSum = 0, cSum = 0, y1 = 0, worst = 0, use = 0, round = 0, roundV = 0, dem = 0, blk = 0, lostV = 0, runL = 0, vc = 0, mc = 0, rk = 0, gS = 0, uS = 0;
      cumM.fill(0);
      const T = tr ? tr.rs.get(r) : null;
      // the brake: finance re-approves a forecast above the band only while each outcome still pays at it, with success
      // as of the review, value as measured, misses and review as they are, and AI spend per outcome at the new forecast
      const paysAt = (w) => { const aW = Math.min(a0 + da * Math.min(w / 52, 1), A_MAX), oF = hasOpt(scen) ? 1 - inp.optimizeMid * clamp((w - optS) / 13, 0, 1) : 1;
        return aW * Vm - (1 - aW) * M - H - F0 * fcScale * oF >= 0; };
      const inBand = () => fcScale <= appr * (1 + inp.ruleTolerance);
      for (let w = 0; w < WEEKS; w++) {
        const k = base + w;
        if (hist && w < H0) {
          // a week of actuals: the same in every future, valued at this future's V, M and H
          const sv = hp.served[w], aa = hp.a[w], sp = hp.spend[w], us = hp.usage[w];
          const review = sv * H, value = sv * (aa * V - (1 - aa) * M) - review;
          spU += us; spF += hp.fee[w]; srv += sv; tkU += hp.tok[w]; tkR += hp.runTok[w]; spB += hp.build[w]; spG += hp.guard[w]; spR += hp.run[w]; spH += review;
          vc += sv * aa * V; mc += sv * (1 - aa) * Mx; rk += sv * (1 - aa) * cRw; uS += us; runL += hp.run[w]; dem += hp.N[w]; blk += hp.blk[w]; lostV += hp.blkC[w] * V;
          sSum += sp; vSum += value; cSum += sv * aa; pastV += value;
          if (w < 52) { y1 += sp; if (sp > worst) worst = sp; }
          if (w >= T1.from && w < T1.to) use += us;
          if (T2 && w >= T2.from && w < T2.to) useT2 += us;
          const m = weekToMonth(w);
          cumM[m] += value - sp;
          if (full) { o.spendM[r * MONTHS + m] += sp / WIM[m] * 52 / 12; o.valueM[r * MONTHS + m] += value / WIM[m] * 52 / 12; o.netM[r * MONTHS + m] += value - sp; }
          continue;
        }
        if (hist && w === H0) {
          // the state the actuals left, after this week's review
          const st = hist.state;
          for (let u = 0; u < UNITS; u++) live[u] = st.live[u] === null ? Infinity : st.live[u];
          g3 = st.g3 === null ? Infinity : st.g3; g4 = st.g4 === null ? Infinity : st.g4;
          clock = st.clock; trailA = st.trailA; trailF = st.trailF; trailN = st.trailN; fcScale = st.fcScale; appr = st.appr; reap = st.reap; held = st.held || 0;
          raise = st.raise; pendEnd = st.pendEnd; ceil = ceil0 * st.ceilF; stopped = st.stopped;
          // this round runs to the next gate still to open, or through the next contract term
          nextGate = g3 === Infinity ? 3 : g4 === Infinity ? 4 : 0;
          roundStop = nextGate ? H0 + 52 : H0 < T1.to ? T1.to : T2 ? T2.to : WEEKS;
        } else {
          if (off.gateRule) {
            // switched off: rollouts follow the decision dates
            if (w === dW[0]) { g3 = w; live[2] = w; live[3] = w + 4; }
            if (w === dW[1]) { g4 = w; live[4] = w; live[5] = w + 4; }
          }
          if (IS_REVIEW[w]) {
            // monthly review: from its decision date, release the next rollout once the rule has held
            if (off.gateRule) { /* decision dates above */ }
            else if (clock >= inp.ruleWeeks) {
              // a gate approves the next round at the current forecast (above the band, only while each outcome pays)
              if (g3 === Infinity && w >= g3From) { g3 = w; clock = 0; if (inBand() || paysAt(w)) appr = fcScale; if (both) g4 = w; }
              else if (g3 !== Infinity && g4 === Infinity && w >= g3 + gapW && (early || w >= dW[1])) { g4 = w; clock = 0; if (inBand() || paysAt(w)) appr = fcScale; }
            }
            if (!off.gateRule && g3 === w) { live[2] = w; live[3] = w + 4; }
            if (!off.gateRule && g4 === w) { live[4] = w; live[5] = w + 4; }
            // monthly forecast refresh from the weeks since the last review; a move beyond the band
            // above the approved forecast needs finance to re-approve it, which restarts the count.
            // While a gate is still to open, finance holds a forecast at which each outcome loses money:
            // the approved forecast stays, so the band keeps failing and the next gate waits.
            if (!off.forecastLearning && trailN > 0) {
              fcScale *= trailA / trailF;
              if (!inBand()) {
                if (!off.gateRule && g4 === Infinity && !paysAt(w)) { held++; if (T) T.held[w] = 1; }
                else { appr = fcScale; clock = 0; if (g4 === Infinity) reap++; if (T) T.reap[w] = 1; }
              }
            }
            trailA = 0; trailF = 0; trailN = 0;
            // stop: at the first review from the stop month, a plan still short of gate 3 ends
            if (!stopped && g3 === Infinity && w >= stopW) stopped = Math.max(1, Math.round(w * 12 / 52));
          }
        }
        if (T && T.snap.has(w)) T.snap.set(w, { live: Array.from(live, (x) => (x === Infinity ? null : x)), g3: g3 === Infinity ? null : g3, g4: g4 === Infinity ? null : g4,
          clock, trailA, trailF, trailN, fcScale, appr, reap, held, raise, pendEnd, ceilF: ceil / ceil0, stopped });
        if (stopped) { price *= priceStep; continue; }
        let shareA = 0, nLive = 0, planShare = 0;
        for (let u = 0; u < UNITS; u++) if (w >= live[u]) { shareA += hf ? 1 / (1 + Math.exp(-(w - live[u] - hf) / 3)) : ramp[base + w - live[u]]; planShare += planRamp[w - live[u]]; nLive++; }
        let N = DEM * ceil * shareA;
        if (inp.trustShock && w >= 60 && w < 86) N *= 1 - 0.3 * (1 - (w - 60) / 26);
        const a = Math.min(a0 + da * Math.min(w / 52, 1), A_MAX);
        let c = cBase * stepsSig * (1 + dr * (w - H0) / 52) * noise[k] * price;
        let fc = F0 * fcScale, fa = F0 * appr;
        if (hasOpt(scen)) {
          const ph = clamp((w - optS) / 13, 0, 1);
          c *= 1 - opt * ph; fc *= 1 - inp.optimizeMid * ph; fa *= 1 - inp.optimizeMid * ph;
          if (!off.rebound) N *= 1 + inp.rebound * opt * ph;
        }
        dem += N;
        // spend limit at the planned run rate plus headroom; credit requests raise it
        let bShare = 0;
        if (hasCtl(scen)) {
          const limit = DEM * ceilPlan * nLive * fc * (1 + inp.limitHeadroom) * raise, want = N * c;
          if (want > limit) {
            if (pendEnd < 0) pendEnd = w + inp.creditDays / 7;
            bShare = (1 - limit / want) * clamp(pendEnd - w, 0, 1);
            if (w + 1 >= pendEnd) { raise *= want / limit; pendEnd = -1; }
          } else pendEnd = -1;
          if (bShare > 0) { blk += N * bShare; if (!off.shadowAI) ceil *= 1 - inp.shadowShare * bShare; }
        }
        const served = N * (1 - bShare);
        lostV += N * bShare * a * V;
        const usage = served * c;
        // runaway agents: chance grows with live units
        let run = 0;
        if (d.uEvent[k] < inp.runawayWeekly * nLive) {
          let Tm;
          if (hasCtl(scen)) Tm = Math.min(Math.exp(Math.log(inp.stopHours) + 0.4 * d.zStop[k]), R.capHours);
          else Tm = Math.exp(Math.log(R.alertHours * (off.alertFlood ? 1 : 1 + R.alertFlood * (nLive - 1))) + 0.6 * d.zStop[k]);
          run = burn * Tm; runL += run;
        }
        // proof clock for the next gate: unit cost within the band of the APPROVED forecast,
        // no large runaway, and either success at target (default) or, under the equation rule,
        // each outcome nets $0 or more after its AI spend, with value as measured
        const band = c <= fa * (1 + inp.ruleTolerance), runOk = run <= inp.ruleRunaway, planN = DEM * ceilPlan * planShare;
        const useOk = useMin <= 0 || N >= useMin * planN;
        const good = (valueRule ? band && a * Vm - (1 - a) * M - H - c >= 0 && runOk : band && a >= inp.ruleSuccess && runOk) && useOk;
        clock = good ? clock + 1 : 0;
        trailA += c; trailF += fc; trailN++;
        const optW = hasOpt(scen) && w >= optS && w < optS + 13 ? OB / 13 : 0;
        const guard = (hasCtl(scen) ? CM * 12 / 52 : 0) + optW;
        const build = w < 13 ? BLD / 13 : 0;
        const spend = usage + fixedW + build + run + optW;
        const review = served * H;
        const value = served * (a * V - (1 - a) * M) - review;
        spU += usage; spF += (FM + PM) * 12 / 52; srv += served;
        tkU += tokOf(usage, price); tkR += tokOf(run, price); spB += build; spG += guard; spR += run; spH += review;
        vc += served * a * V; mc += served * (1 - a) * Mx; rk += served * (1 - a) * cRw; gS += served * (a - a0); uS += usage;
        sSum += spend; vSum += value; cSum += served * a; fwd += value - spend;
        if (w < 52) { y1 += spend; if (spend > worst) worst = spend; }
        if (w >= T1.from && w < T1.to) use += usage;
        if (T2 && w >= T2.from && w < T2.to) useT2 += usage;
        if (w >= WEEKS - TAIL) o.tailW[r * TAIL + w - (WEEKS - TAIL)] = value - spend;
        if (hist ? w < roundStop && (nextGate === 3 ? w < g3 : nextGate === 4 ? w < g4 : true) : w < Math.min(g3, 52)) { round += spend; roundV += value; }
        const m = weekToMonth(w);
        const sm = spend / WIM[m] * 52 / 12, vm = value / WIM[m] * 52 / 12;
        cumM[m] += value - spend;
        if (full) { o.spendM[r * MONTHS + m] += sm; o.valueM[r * MONTHS + m] += vm; o.netM[r * MONTHS + m] += value - spend; }
        if (T) {
          T.N[w] = N; T.served[w] = served; T.a[w] = a; T.c[w] = c; T.usage[w] = usage; T.spend[w] = spend; T.run[w] = run;
          T.fee[w] = (FM + PM) * 12 / 52; T.build[w] = build; T.guard[w] = guard; T.tok[w] = tokOf(usage, price); T.runTok[w] = tokOf(run, price);
          T.blk[w] = N * bShare; T.blkC[w] = N * bShare * a; T.good[w] = good ? 1 : 0; T.band[w] = band ? 1 : 0; T.runOk[w] = runOk ? 1 : 0;
          T.aOk[w] = a >= inp.ruleSuccess ? 1 : 0; T.uOk[w] = useOk ? 1 : 0; T.useR[w] = planN > 0 ? N / planN : 0; T.fa[w] = fa; T.nLive[w] = nLive; T.price[w] = price;
        }
        price *= priceStep;
      }
      let cum = 0, pb = 99;
      for (let m = 0; m < MONTHS; m++) { cum += cumM[m]; o.mNet[r * MONTHS + m] = cumM[m]; if (cum >= 0 && pb === 99) pb = m + 1; }
      o.net[r] = vSum - sSum; o.spend[r] = sSum; o.correct[r] = cSum; o.y1[r] = y1; o.worstWeek[r] = worst;
      o.payback[r] = pb; o.useT1[r] = use; o.useT2[r] = useT2; o.stopped[r] = stopped; o.round[r] = round; o.roundValue[r] = roundV;
      o.g3[r] = g3 === Infinity ? 99 : Math.max(1, Math.round(g3 * 12 / 52));
      o.g4[r] = g4 === Infinity ? 99 : Math.max(1, Math.round(g4 * 12 / 52));
      o.blocked[r] = dem > 0 ? blk / dem : 0; o.lost[r] = lostV; o.moved[r] = 1 - ceil / ceil0; o.runaway[r] = runL;
      o.vCorrect[r] = vc; o.mCost[r] = mc; o.rework[r] = rk; o.reapprove[r] = reap; o.held[r] = held; o.served[r] = srv; o.tokens[r] = tkU; o.runTok[r] = tkR; o.gainS[r] = gS; o.usageS[r] = uS;
      o.pastValue[r] = pastV; o.fwdNet[r] = fwd;
      if (T) { T.g3 = g3; T.g4 = g4; T.stopped = stopped; T.net = vSum - sSum; }
    }
    o.split = { usage: spU / n, fixed: spF / n, build: spB / n, guard: spG / n, runaway: spR / n, review: spH / n };
    commitNet(o, inp, planOn);
    return o;
  }

  // Plan's commitments, inside net value. At gate 5 (the commit month) the futures where gate 4 has opened commit the
  // first term, sized from the low end of their own usage in it (the amount 90 in 100 of them reach, rounded down to
  // $50k); at gate 6 the futures where gate 4 has opened by then commit the renewal term the same way. Too few
  // futures (under 5 in 100) make no commitment. After gate 5 in the walk, the term already committed is the one made.
  // A commitment lowers what the usage costs: the discount on it, less any part left unused. The saving is spread
  // evenly over the term's weeks inside the 36 months. With Plan off every month is pay as you go.
  function commitNet(o, inp, planOn) {
    const n = RUNS, K = contractOf(inp), d = num(inp.discount, 0), floor50 = (x) => Math.floor(x / 50000) * 50000;
    const hist = inp.hist && inp.hist.path && inp.hist.H > 0 ? inp.hist : null, H0 = hist ? hist.H : 0;
    o.commitT = [];
    const terms = [[K.t1, o.useT1, K.commit], ...(K.t2 ? [[K.t2, o.useT2, K.renew]] : [])];
    terms.forEach(([T, use, month], j) => {
      const inT = new Uint8Array(n);
      let k = 0;
      for (let r = 0; r < n; r++) if (!o.stopped[r] && o.g4[r] <= month) { inT[r] = 1; k++; }
      const fixed = j === 0 && hist && hist.commitY2 !== null && hist.commitY2 !== undefined ? Math.max(0, hist.commitY2) : null;
      let c = 0;
      if (fixed !== null) c = fixed;
      else if (k / n >= 0.05) { const u = new Float64Array(k); let i = 0; for (let r = 0; r < n; r++) if (inT[r]) u[i++] = use[r]; c = floor50(pct(u, 10)); }
      // a commitment already made stays when Plan is switched off later; Plan off makes no new one
      const info = { commit: c, month, share: k / n, save: 0, committed: inT, applied: c > 0 && (planOn || fixed !== null) };
      o.commitT.push(info);
      if (!info.applied) return;
      const weeks = T.to - T.from, past = Math.max(0, Math.min(H0, T.to) - T.from);
      let tot = 0, pastTot = 0;
      for (let r = 0; r < n; r++) {
        if (!inT[r]) continue;
        const s = d * c - Math.max(0, c - use[r]), sw = s / weeks;
        o.net[r] += s; o.spend[r] -= s; o.usageS[r] -= s; o.fwdNet[r] += sw * (weeks - past);
        for (let w = T.from; w < T.to; w++) {
          const m = weekToMonth(w);
          o.mNet[r * MONTHS + m] += sw;
          if (w < 52) o.y1[r] -= sw;
          if (w >= WEEKS - TAIL) o.tailW[r * TAIL + w - (WEEKS - TAIL)] += sw;
          if (o.netM) { o.spendM[r * MONTHS + m] -= sw / WIM[m] * 52 / 12; o.netM[r * MONTHS + m] += sw; }
        }
        tot += s; pastTot += sw * past;
      }
      info.save = tot / n;
      o.split.usage -= tot / n;
      // the weeks already past are the same in every future
      o.pastSpend -= pastTot / n;
    });
    if (o.commitT.some((x) => x.applied)) for (let r = 0; r < n; r++) {
      let cum = 0, pb = 99;
      for (let m = 0; m < MONTHS; m++) { cum += o.mNet[r * MONTHS + m]; if (cum >= 0 && pb === 99) { pb = m + 1; break; } }
      o.payback[r] = pb;
    }
  }

  // Gate 1: the pilot, one policy set, all futures. The pilot runs on a slice of real work before
  // production: setup in the first half, real users in the second half. It measures the success
  // rate on its evaluation cases, AI spend per outcome and runaways, and the value of a correct
  // outcome, the cost of a wrong outcome and review cost, each within its error (pilotErrOf). Gate 2
  // re-forecasts the plan at the measured numbers:
  // value, misses, review and AI spend per outcome as measured; outcomes, the planned success gain,
  // usage changes over time and fixed fees as planned (averages over the futures of the production
  // run). The plan goes ahead where that re-forecast is $0 or more and no runaway passed the limit.
  // The production equation is linear in V, M, H and the starting cost per outcome, so the
  // re-forecast is exact for a future whose volume and later changes match the plan.
  function planShape(o, inp, P) {
    const cBase = unitCost(inp), n = o.net.length;
    let S = 0, G = 0, K = 0, F = 0;
    for (let r = 0; r < n; r++) { S += o.served[r]; G += o.gainS[r]; K += o.usageS[r] / (cBase * P.steps[r]); F += o.spend[r] - o.usageS[r]; }
    return { S: S / n, G: G / n, K: K / n, F: F / n };
  }
  // The pilot's cost and what it measures grow with its length: the team is paid by the week, and reviewers
  // check a set number of real outcomes each week with real users. A scenario saved before carries a total
  // cost and a fixed evaluation set: read them per week.
  const pilotPlan = (inp) => {
    const weeks = clamp(Math.round(num(inp.pilotWeeks, 8)), PILOT_MIN_WEEKS, PILOT_MAX_WEEKS), live = Math.max(1, Math.floor(weeks / 2));
    const weekly = Math.max(0, Number.isFinite(inp.pilotWeekly) ? inp.pilotWeekly : Number.isFinite(inp.pilotCost) ? inp.pilotCost / weeks : 15000);
    const checks = Math.max(1, Number.isFinite(inp.pilotChecks) ? inp.pilotChecks : Number.isFinite(inp.pilotEvalN) ? inp.pilotEvalN / live : 125);
    return { weeks, live, perWeek: Math.max(0, num(inp.pilotOutcomes, 1150)), weekly, checks,
      evalN: Math.max(10, Math.round(checks * live)), cost: weekly * weeks };
  };
  // What the pilot measures: one list for gate 1 (the preview in every future) and gate 2 (the results).
  // The success rate on its checked outcomes; AI spend per outcome and runaways from telemetry; value, the cost
  // of a wrong outcome and review cost against the baseline recorded before the pilot. Value and review are
  // measured within the error you set over 4 weeks with real users, a wrong outcome's cost within twice it, as in
  // the results to date at gate 3; more weeks narrow them. At gate 2 each measured term takes what was measured
  // and narrows to its error. Adoption and its ramp, usage creep, price moves, the success gain and runaways at
  // more units keep the plan's ranges until production measures them.
  const pilotErrOf = (inp) => { const e = Math.max(0, num(inp.measErr, 0)) * Math.sqrt(PILOT_REF_LIVE / pilotPlan(inp).live); return { V: e, M: 2 * e, H: e }; };
  // the plan as gate 2 would see it if the pilot read the plan's own numbers
  const pilotAfter = (inp) => ({ ...inp, pilotActuals: true, measured: { steps: inp.steps, tokensK: inp.tokensK, price: inp.price },
    evalN: pilotPlan(inp).evalN, pilotMeas: { V: inp.valueLikely, M: inp.missLikely, reviewMinutes: inp.reviewMinutes } });
  // a measured reading still in the inputs: a number changed by hand after the pilot is the plan's again
  const nearTo = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  // Production starts after the pilot, so over the same 36 months from today a plan that pilots first runs
  // that many fewer weeks in production: it gives up the net value of the plan's last weeks.
  const tailOf = (o, k) => {
    const n = o.net.length, t = new Float64Array(n), kk = clamp(k, 0, TAIL);
    for (let r = 0; r < n; r++) { let s = 0; for (let j = TAIL - kk; j < TAIL; j++) s += o.tailW[r * TAIL + j]; t[r] = s; }
    return t;
  };
  function simulatePilot(inp, P, scen, shape) {
    const d = draws(), pd = pilotDraws(), n = RUNS, pl = pilotPlan(inp), R = rangesOf(inp), pNoise = pilotNoiseOf(R.noise);
    const cBase = unitCost(inp), lim = num(inp.ruleRunaway, 25000), pe = pilotErrOf(inp), cut = missCut(inp);
    // value, misses and review are measured within their errors (pilotErrOf); more weeks narrow them
    const vErr = pe.V;
    const mk = () => new Float64Array(n);
    const o = { spend: mk(), value: mk(), net: mk(), usage: mk(), review: mk(), runaway: mk(), pass: new Uint8Array(n),
      aHat: mk(), cHat: mk(), perOut: mk(), runMax: mk(), fcst: mk(), vHat: mk(), mHat: mk(), hHat: mk() };
    const outcomes = pl.perWeek * pl.live;
    for (let r = 0; r < n; r++) {
      const a0 = P.a0[r], V = P.V[r], M0 = P.M[r], M = effM(cut, M0), H = P.H[r], c0 = cBase * P.steps[r];
      const burn = Math.exp(Math.log(R.burn) + 0.5 * d.zBurn[r]);
      let usage = 0, run = 0, runMax = 0, cSum = 0;
      for (let k = 0; k < pl.live; k++) {
        const j = r * PW + k, c = c0 * pNoise[j];
        usage += pl.perWeek * c; cSum += c;
        if (pd.uEvent[j] < inp.runawayWeekly) {
          const T = hasCtl(scen) ? Math.min(Math.exp(Math.log(inp.stopHours) + 0.4 * pd.zStop[j]), R.capHours) : Math.exp(Math.log(R.alertHours) + 0.6 * pd.zStop[j]);
          const x = burn * T; run += x; if (x > runMax) runMax = x;
        }
      }
      const review = outcomes * H, value = outcomes * (a0 * V - (1 - a0) * M) - review, spend = pl.cost + usage + run;
      const aHat = clamp(a0 + Math.sqrt(a0 * (1 - a0) / pl.evalN) * pd.zA[r], 0, 1), cHat = cSum / pl.live;
      const vHat = V * Math.exp(vErr * d.zMeas[r]), mHat = M0 * Math.exp(pe.M * clamp(pd.zM[r], -3, 3)), mHe = effM(cut, mHat), hHat = H * Math.exp(pe.H * clamp(pd.zH[r], -3, 3));
      const perOut = aHat * vHat - (1 - aHat) * mHe - hHat - cHat;
      const sh = shape, fcst = vHat * (aHat * sh.S + sh.G) - mHe * ((1 - aHat) * sh.S - sh.G) - hHat * sh.S - cHat * sh.K - sh.F;
      o.spend[r] = spend; o.value[r] = value; o.net[r] = value - spend; o.usage[r] = usage; o.review[r] = review; o.runaway[r] = run;
      o.aHat[r] = aHat; o.cHat[r] = cHat; o.perOut[r] = perOut; o.runMax[r] = runMax; o.fcst[r] = fcst; o.vHat[r] = vHat; o.mHat[r] = mHat; o.hHat[r] = hHat;
      o.pass[r] = fcst >= 0 && runMax <= lim ? 1 : 0;
    }
    return o;
  }
  // What the pilot has to show for gate 2: the value of each measured term where the re-forecast
  // reaches $0, one term at a time, the others at the plan's likely values.
  function pilotBar(inp, sh) {
    const spec = modelSpec(inp, inp.tier), a = spec.success, V = inp.valueLikely, k = missCut(inp), M = effM(k, inp.missLikely), H = inp.reviewCost * spec.reviewX, c = unitCost(inp);
    const fc = (aa, vv, mm, cc) => vv * (aa * sh.S + sh.G) - mm * ((1 - aa) * sh.S - sh.G) - H * sh.S - cc * sh.K - sh.F;
    const fcst = fc(a, V, M, c);
    const den = sh.S * (V + M), aStar = den > 0 ? (M * sh.S + H * sh.S + c * sh.K + sh.F - sh.G * (V + M)) / den : null;
    const vDen = a * sh.S + sh.G, vStar = vDen > 0 ? (M * ((1 - a) * sh.S - sh.G) + H * sh.S + c * sh.K + sh.F) / vDen : null;
    const cStar = sh.K > 0 ? (V * (a * sh.S + sh.G) - M * ((1 - a) * sh.S - sh.G) - H * sh.S - sh.F) / sh.K : null;
    const mDen = (1 - a) * sh.S - sh.G, mStar = mDen > 0 ? (V * (a * sh.S + sh.G) - H * sh.S - c * sh.K - sh.F) / mDen : null;
    const mBar = k.c > 0 ? (mStar === null || k.c >= 1 ? null : (mStar - k.c * k.rw) / (1 - k.c)) : mStar;
    return { fcst, a: aStar, V: vStar, c: cStar, M: mBar, planA: a, planV: V, planC: c, planM: M, planH: H };
  }
  // Pilot first against straight to production, from the same futures. A future that passes
  // runs in production exactly as it would without the pilot, starting after it; one that fails stops after it.
  // lost (optional): per future, the net value of the production weeks the pilot pushes past month 36.
  function pilotSummary(po, prodNet, lost) {
    const n = prodNet.length, first = new Float64Array(n), thr = pct(po.spend, 50), waits = [];
    let pass = 0, lose = 0, stop = 0, stopLose = 0, win = 0, stopWin = 0, passLose = 0, stopNet = 0, waitSum = 0, avoided = 0, givenUp = 0;
    for (let i = 0; i < n; i++) {
      const ok = po.pass[i] === 1, l = prodNet[i] < 0, wait = lost ? lost[i] : 0;
      first[i] = po.net[i] + (ok ? prodNet[i] - wait : 0);
      if (ok) { pass++; waits.push(wait); waitSum += wait; if (l) passLose++; } else { stop++; stopNet += prodNet[i]; if (l) { stopLose++; avoided -= prodNet[i]; } else { stopWin++; givenUp += prodNet[i]; } }
      if (l) lose++; else win++;
    }
    return {
      spend: range(po.spend), spendMean: mean(po.spend), net: range(po.net), netMean: mean(po.net),
      usage: mean(po.usage), review: mean(po.review), runaway: mean(po.runaway), value: mean(po.value),
      passChance: pass / n, stopChance: stop / n,
      caught: lose ? stopLose / lose : 0, wrongStop: win ? stopWin / win : 0, passLoss: pass ? passLose / pass : 0,
      stopNet: stop ? stopNet / stop : 0, stopLoseShare: stop ? stopLose / stop : 0,
      first: { net: range(first), mean: mean(first), lossChance: share(first, (v) => v < 0), bigLoss: share(first, (v) => v < -thr) },
      straight: { net: range(prodNet), mean: mean(prodNet), lossChance: share(prodNet, (v) => v < 0), bigLoss: share(prodNet, (v) => v < -thr) },
      lossLine: thr,
      aHat: range(po.aHat), cHat: range(po.cHat), perOut: range(po.perOut), fcst: range(po.fcst),
      // waiting: what going live later costs in the futures that go ahead, and on average over all futures
      wait: lost ? { p50: waits.length ? pct(Float64Array.from(waits), 50) : 0, mean: waitSum / n } : null,
      // less risk of loss, as insurance, on average per future: the premium paid in every future (the pilot and
      // going live later), the payout where the plan would lose money (losses avoided), and plans stopped that would
      // have paid. The four add up to the change in average net value against going straight to production.
      cover: { pilot: mean(po.net), wait: -waitSum / n, avoided: avoided / n, givenUp: -givenUp / n, total: mean(first) - mean(prodNet) },
    };
  }

  // How sharp a forecast is: the ranges a decision rests on (80 in 100 futures) and the terms behind them.
  // Each outcome nets success x value - misses - review - AI spend, at the start of production.
  // When value comes: net value to date at months 12 and 24 (o needs its monthly series).
  function sharpOf(p, P, inp, o) {
    const n = P.V.length, c = unitCost(inp), per = new Float64Array(n), cost = Float64Array.from(P.steps, (x) => c * x), cut = missCut(inp);
    for (let r = 0; r < n; r++) per[r] = P.a0[r] * P.V[r] - (1 - P.a0[r]) * effM(cut, P.M[r]) - P.H[r] - cost[r];
    const toDate = (m) => { const x = new Float64Array(n); for (let r = 0; r < n; r++) { let t = 0; for (let j = 0; j < m; j++) t += o.netM[r * MONTHS + j]; x[r] = t; } return range(x); };
    return { net: p.net, payback: p.payback, y1: p.y1, g3: p.g3, lossChance: p.lossChance, perOut: range(per), by12: toDate(12), by24: toDate(24),
      terms: { V: range(P.V), a: range(P.a0), c: range(cost), M: range(P.M), H: range(P.H), ceil: range(P.ceil), half: range(P.half), drift: range(P.drift), pdecl: range(P.pdecl) } };
  }
  const sorted = (x) => Float64Array.from(x).sort();
  const pctS = (s, q) => { if (!s.length) return 0; const p = (s.length - 1) * q / 100, lo = Math.floor(p), hi = Math.ceil(p); return s[lo] + (s[hi] - s[lo]) * (p - lo); };
  const pct = (x, q) => pctS(sorted(x), q);
  const range = (x) => { const s = sorted(x); return { p10: pctS(s, 10), p50: pctS(s, 50), p90: pctS(s, 90) }; };
  const share = (x, f) => { let c = 0; for (let i = 0; i < x.length; i++) if (f(x[i])) c++; return c / x.length; };
  const mean = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]; return s / x.length; };

  // Scale k on one value term where the likely (median) net value crosses zero.
  // sign +1: the term adds value (value of correct outcomes); -1: it subtracts (cost of misses).
  function breakEven(net, term, sign) {
    const tmp = new Float64Array(net.length);
    const g = (k) => { for (let i = 0; i < net.length; i++) tmp[i] = net[i] + sign * (k - 1) * term[i]; return pct(tmp, 50); };
    let lo = 0, hi = 64, glo = g(lo), ghi = g(hi);
    if ((glo >= 0) === (ghi >= 0)) return null;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, gm = g(mid); if ((gm >= 0) === (glo >= 0)) { lo = mid; glo = gm; } else hi = mid; }
    return (lo + hi) / 2;
  }

  // futures stopped at gate 3: how many, and what they spent and netted on average
  function stopStats(o) {
    let k = 0, sp = 0, nt = 0, mo = 0;
    for (let i = 0; i < o.stopped.length; i++) if (o.stopped[i] > 0) { k++; sp += o.spend[i]; nt += o.net[i]; mo = Math.max(mo, o.stopped[i]); }
    return { stopChance: k / o.stopped.length, stopSpend: k ? sp / k : 0, stopNet: k ? nt / k : 0, stopAt: mo };
  }

  function summarize(o, inp) {
    const cpo = Float64Array.from(o.spend, (s, i) => s / Math.max(o.correct[i], 1));
    // the first term is committed at gate 5 from the low end of its usage; the renewal term at gate 6
    // (y2 and y3 name the first and second terms: years 2 and 3 at the default dates)
    const K = contractOf(inp), dates = decisionDates(inp);
    const planOn = planOf(inp), ct = o.commitT || [];
    const commit = ct[0] && ct[0].applied ? ct[0].commit : 0, commitY3 = K.t2 && ct[1] && ct[1].applied ? ct[1].commit : 0;
    const h = inp.hist && inp.hist.path && inp.hist.H > 0 ? inp.hist : null;
    // the next review after the results to date, for a gate still to open
    const nextReview = h ? nextReviewMonth(h.H) : null;
    return {
      net: range(o.net), spend: range(o.spend), cpo: range(cpo), payback: range(o.payback),
      lossChance: share(o.net, (v) => v < 0), y1: range(o.y1), breachChance: share(o.y1, (v) => v > inp.budgetY1),
      worstWeekP95: pct(o.worstWeek, 95), round: range(o.round), roundValue: pct(o.roundValue, 50),
      commit, usage: o.useT1, commitY3, y3use: o.useT2, plan: planOn,
      commitShare: ct[0] ? ct[0].share : 0, commitShareY3: ct[1] ? ct[1].share : 0, commitIn: ct[0] ? ct[0].committed : null,
      commitSave: ct.reduce((t, x) => t + x.save, 0), commitSaves: ct.map((x) => x.save),
      g3: range(o.g3), g4: range(o.g4), g3by6: share(o.g3, (v) => v <= 6), g3by12: share(o.g3, (v) => v <= 12),
      g3never: share(o.g3, (v) => v > 36), g4by18: share(o.g4, (v) => v <= 18), g4never: share(o.g4, (v) => v > 36),
      ...stopStats(o),
      y2use: o.useT1, y2pass: Uint8Array.from(o.g4, (v) => (v <= K.commit ? 1 : 0)),
      dates, contract: K, g3byDate: share(o.g3, (v) => v <= dates[0]), g4byDate: share(o.g4, (v) => v <= dates[1]),
      g4byRenew: share(o.g4, (v) => v <= K.commit),
      // results to date: what is already spent, the value delivered so far, and the months still to run
      pastSpend: o.pastSpend, pastValue: range(o.pastValue), pastNet: range(Float64Array.from(o.pastValue, (v) => v - o.pastSpend)), fwdNet: range(o.fwdNet),
      fwdLoss: share(o.fwdNet, (v) => v < 0), nextReview, g3next: nextReview ? share(o.g3, (v) => v <= nextReview) : null, g4next: nextReview ? share(o.g4, (v) => v <= nextReview) : null,
      blocked: mean(o.blocked), lostValue: mean(o.lost), moved: mean(o.moved), runawayMean: mean(o.runaway), reapprove: range(o.reapprove),
      // the brake: futures where finance held an overrun at least once before gate 4, and how many of them never reach gate 3
      held: range(o.held), heldChance: share(o.held, (v) => v > 0), heldNever: share(o.held.map((v, r) => (v > 0 && o.g3[r] > 36 ? 1 : 0)), (v) => v > 0),
      split: o.split,
      // averages across futures, so the parts of the equation add up
      served: range(o.served),
      parts: { served: mean(o.served), correct: mean(o.correct), right: mean(o.vCorrect), wrong: mean(o.mCost) + (o.rework ? mean(o.rework) : 0), net: mean(o.net), spend: mean(o.spend),
        tokens: mean(o.tokens), runTok: mean(o.runTok) },
    };
  }

  function commitPlan(usage, commit, discount) {
    let unused = 0, covered = 0;
    for (let i = 0; i < usage.length; i++) { const u = Math.max(0, commit - usage[i]); unused += u; if (u === 0) covered++; }
    unused /= usage.length;
    return { commit, covered: covered / usage.length, unused, saving: discount * commit - unused, shareOfMedian: commit / Math.max(pct(usage, 50), 1) };
  }

  // The first commitment term (year 2 at the default dates), sized two ways from the low end of usage: now
  // from the plan, where it must hold in every future, or at the commit month (gate 5) once gate 4 has opened,
  // from the futures that got there. Futures short of gate 4 make no commitment.
  function commitYear2(use, pass, discount) {
    const floor50 = (x) => Math.floor(x / 50000) * 50000;
    const passed = use.filter((_, i) => pass[i] === 1);
    const atGate2 = commitPlan(use, floor50(pct(use, 10)), discount);
    const afterGate4 = passed.length / use.length >= 0.05 ? commitPlan(passed, floor50(pct(passed, 10)), discount) : null;
    return { atGate2, afterGate4, share: passed.length / use.length };
  }

  function swing(x, net) {
    const s = sorted(x), lo = pctS(s, 10), hi = pctS(s, 90);
    let sh = 0, nh = 0, sl = 0, nl = 0;
    for (let i = 0; i < net.length; i++) { if (x[i] >= hi) { sh += net[i]; nh++; } if (x[i] <= lo) { sl += net[i]; nl++; } }
    return sh / Math.max(nh, 1) - sl / Math.max(nl, 1);
  }

  // average net value of the futures where one input sits in its lowest tenth, and in its highest
  function tenths(x, net) {
    const s = sorted(x), lo = pctS(s, 10), hi = pctS(s, 90);
    let sh = 0, nh = 0, sl = 0, nl = 0;
    for (let i = 0; i < net.length; i++) { if (x[i] >= hi) { sh += net[i]; nh++; } if (x[i] <= lo) { sl += net[i]; nl++; } }
    return { low: sl / Math.max(nl, 1), high: sh / Math.max(nh, 1), x10: lo, x90: hi };
  }

  // Results to date narrow each measured term to its measurement error, around the value now in the
  // inputs (V, M, H, success, steps) or measured by the walk (adoption, ramp, usage creep, price moves).
  // Own random streams, so every other draw stays where it was. Success and AI spend per outcome belong to
  // the model in use: another model keeps its own evaluation ranges. With a year of results the year-1
  // success gain is in the measured success; before that, the rest of it is still to come.
  let CZ = null;
  function condDraws() {
    if (CZ) return CZ;
    const mk = (seed) => even(Float64Array.from({ length: RUNS }, (_, r) => { const g = mulberry32(seed * 100003 + r); const u = Math.max(g(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * g()); }), true);
    CZ = { V: mk(11), M: mk(12), H: mk(13), S: mk(14), C: mk(15), Hf: mk(16), D: mk(17), P: mk(18) };
    return CZ;
  }
  // Gate 2: the pilot's results narrow each term it measured to its error, around what it measured (now in the
  // inputs). Success and AI spend per outcome narrow through its checked outcomes and telemetry (successBand,
  // stepsBand); value, misses and review here, when the results carry them. Own streams, as for results to date.
  function pilotCondition(inp, P) {
    const pm = inp.pilotActuals && !inp.hist && inp.pilotMeas ? inp.pilotMeas : null;
    if (!pm) return P;
    const onV = nearTo(inp.valueLikely, pm.V), onM = nearTo(inp.missLikely, pm.M), onH = nearTo(inp.reviewMinutes, pm.reviewMinutes);
    if (!(onV || onM || onH)) return P;
    const z = condDraws(), e = pilotErrOf(inp), spec = modelSpec(inp, inp.tier), out = { ...P };
    const map = (f) => Float64Array.from({ length: RUNS }, (_, i) => f(i));
    if (onV) out.V = map((i) => inp.valueLikely * Math.exp(e.V * clamp(z.V[i], -3, 3)));
    if (onM) out.M = map((i) => (inp.missLikely <= 0 ? 0 : inp.missLikely * Math.exp(e.M * clamp(z.M[i], -3, 3))));
    if (onH) out.H = map((i) => inp.reviewCost * spec.reviewX * Math.exp(e.H * clamp(z.H[i], -3, 3)));
    return out;
  }
  function condition(inp, P) {
    const h = inp.hist, m = h && h.meas;
    if (!m || !h.path || !(h.H > 0)) return pilotCondition(inp, P);
    const z = condDraws(), d = draws(), n = RUNS, spec = modelSpec(inp, inp.tier), same = (h.tier || 0) === (inp.tier || 0), yr = Math.min(h.H / 52, 1);
    const map = (f) => Float64Array.from({ length: n }, (_, i) => f(i));
    const out = { ...P };
    out.V = map((i) => inp.valueLikely * Math.exp(m.V * clamp(z.V[i], -3, 3)));
    out.M = map((i) => (inp.missLikely <= 0 ? 0 : inp.missLikely * Math.exp(m.M * clamp(z.M[i], -3, 3))));
    out.H = map((i) => inp.reviewCost * spec.reviewX * Math.exp(m.Hc * clamp(z.H[i], -3, 3)));
    out.ceil = map((i) => clamp(m.ceil[0] * Math.exp(m.ceil[1] * clamp(z.C[i], -3, 3)), 0.01, 1));
    out.rampHalf = map((i) => Math.max(1, m.half[0] + m.half[1] * clamp(z.Hf[i], -3, 3)));
    out.half = out.rampHalf;
    out.drift = map((i) => Math.max(0, m.drift[0] + m.drift[1] * clamp(z.D[i], -3, 3)));
    out.pdecl = map((i) => clamp(m.pdecl[0] + m.pdecl[1] * clamp(z.P[i], -3, 3), -0.25, 0.9));
    out.da = map((i) => (yr >= 1 ? 0 : num(inp.successGain, 0) * d.uDa[i]));
    out.gain = out.da;
    // P.a0 is drawn around the measured success now: take back the part of the gain still to come
    out.a0 = map((i) => clamp(P.a0[i] - out.da[i] * yr, 0.3, A_MAX));
    if (same) out.steps = map((i) => Math.exp(m.S * clamp(z.S[i], -3, 3)));
    return out;
  }
  const paramsFor = (inp) => condition(inp, params(inp));

  function runModel(inp, selected) {
    const P = paramsFor(inp), R = rangesOf(inp);
    const outs = POLICIES.map((q) => simulate(inp, P, q.id, q.id === selected));
    const sel = outs[selected];
    const months = [], cum = [];
    const sp = new Float64Array(RUNS), va = new Float64Array(RUNS), cu = new Float64Array(RUNS);
    for (let m = 0; m < MONTHS; m++) {
      for (let r = 0; r < RUNS; r++) { sp[r] = sel.spendM[r * MONTHS + m]; va[r] = sel.valueM[r * MONTHS + m]; cu[r] += sel.netM[r * MONTHS + m]; }
      months.push({ month: m + 1, spend: range(sp), value: range(va), cum: range(cu) });
    }
    const src = inp.pilotActuals ? "Your data" : "Your plan";
    const raw = [
      ["Value of a correct outcome", P.V, "Estimate", "valueLikely"], ["Success rate", P.a0, "Your data", "successLikely"],
      ["Cost of a wrong outcome", P.M, "Estimate", "missLikely"], ["Adoption ceiling", P.ceil, "Your plan", "adoptionHigh"],
      ["Review cost per outcome", P.H, "Estimate", "reviewCost"], ["Price decline", P.pdecl, "Default", "price"],
      ["Usage creep per outcome", P.drift, "Default", "drift"], ["Weeks to half adoption", P.half, "Estimate", "half"],
      ["Agent steps per outcome", P.steps, src, "steps"],
      ["Success gain in year 1", P.gain, "Default", "successGain"],
    ];
    if (hasOpt(selected)) raw.push(["Optimization savings", P.opt, "Estimate", "optimizeMid"]);
    const drivers = raw.map(([name, x, source, key]) => ({ name, key, swing: swing(x, sel.net), source }))
      .sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing)).slice(0, 6);
    const pols = outs.map((o) => summarize(o, inp));
    // gate 1: before any pilot data, simulate the pilot in every future for each policy set
    let pilot = null;
    if (!inp.pilotActuals) {
      const pl = pilotPlan(inp), shapes = outs.map((o) => planShape(o, inp, P));
      pilot = { plan: pl, outcomes: pl.perWeek * pl.live, policies: outs.map((o, s) => ({ ...pilotSummary(simulatePilot(inp, P, s, shapes[s]), o.net, tailOf(o, pl.weeks)), shape: shapes[s], bar: pilotBar(inp, shapes[s]) })) };
      // a sharper forecast, under the selected policy set: the plan today, and as gate 2 would see it if the pilot
      // read the plan's own numbers, each measured term narrowed to its error
      const ai = pilotAfter(inp), Pa = paramsFor(ai), oa = simulate(ai, Pa, selected, true);
      pilot.sharp = { before: sharpOf(pols[selected], P, inp, sel), after: sharpOf(summarize(oa, ai), Pa, ai, oa), err: pilotErrOf(inp), evalN: pl.evalN, planEvalN: inp.evalN };
      // the same plan with a shorter or longer pilot, under the selected policy set
      const lens = [...new Set([2, 4, 8, 12, 16, pl.weeks])].sort((x, y) => x - y);
      pilot.lengths = lens.map((w) => {
        const pw = pilotPlan({ ...inp, pilotWeeks: w }), q = pilotSummary(simulatePilot({ ...inp, pilotWeeks: w }, P, selected, shapes[selected]), sel.net, tailOf(sel, w));
        return { weeks: w, cost: q.spend.p50, team: pw.cost, evalN: pw.evalN, pass: q.passChance, stopWin: q.stopChance - q.caught * q.straight.lossChance,
          passLose: q.passChance * q.passLoss, wait: q.wait.p50, first: q.first.net.p50, low: q.first.net.p10, firstMean: q.first.mean, now: w === pl.weeks };
      });
    }
    for (const p of pols) p.y2 = commitYear2(p.y2use, p.y2pass, inp.discount);
    // each set's commitment against the selected set's usage, in the futures that commit
    const selIn = pols[selected].commitIn, useIn = selIn && selIn.some((x) => x) ? sel.useT1.filter((_, i) => selIn[i]) : sel.useT1;
    const commits = pols.map((p) => commitPlan(useIn, p.commit, inp.discount));
    // the Plan card: the selected set with Plan switched the other way, everything else as it is
    const flip = { ...inp, plan: !planOf(inp) }, alt = summarize(simulate(flip, P, selected, false), flip);
    const planAlt = { plan: !planOf(inp), net: alt.net, lossChance: alt.lossChance, commit: alt.commit, commitSave: alt.commitSave, g3: alt.g3, g4: alt.g4,
      heldChance: alt.heldChance, reapprove: alt.reapprove, worstWeekP95: alt.worstWeekP95, payback: alt.payback, fwdNet: alt.fwdNet, fwdLoss: alt.fwdLoss };
    const beV = breakEven(sel.net, sel.vCorrect, 1), beM = inp.missLikely > 0 ? breakEven(sel.net, sel.mCost, -1) : null;
    // the AI spend per outcome where the likely result falls to $0, everything else as it is (before results to date:
    // after them, part of the usage is already spent)
    const beC = inp.hist ? null : breakEven(sel.net, sel.usageS, -1);
    // what the likely result rests on: the year-1 success gain is a Default, so show the plan without it
    let noGain = null;
    if (num(inp.successGain, 0) > 0 && !inp.hist) { const g = summarize(simulate({ ...inp, successGain: 0 }, P, selected, false), inp); noGain = { net: g.net.p50, lossChance: g.lossChance }; }
    const runawayTypical = (scen, units) => R.burn * (hasCtl(scen) ? Math.min(inp.stopHours, R.capHours) : R.alertHours * (1 + R.alertFlood * (units - 1)));
    // what moves the decision most: every range a future draws from, ranked by how far average
    // net value moves between the futures where it is lowest and where it is highest
    const rk = [["V", P.V], ["M", P.M], ["H", P.H], ["a", P.a0], ["gain", P.gain], ["steps", P.steps], ["drift", P.drift],
      ["burn", P.burn], ["pdecl", P.pdecl], ["adopt", P.ceil], ["half", P.half]];
    if (hasOpt(selected)) rk.push(["opt", P.opt]);
    const ranking = { mean: mean(sel.net), items: rk.map(([key, x]) => { const t = tenths(x, sel.net); return { key, ...t, swing: t.high - t.low }; })
      .sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing)) };
    // the equation for one outcome at today's numbers, before optimization and the year-1 success gain
    const spec = modelSpec(inp, inp.tier), cNow = unitCost(inp), hNow = inp.reviewCost * spec.reviewX, mNow = missOf(inp);
    const perOutcome = { success: spec.success, cost: cNow, review: hNow,
      net: spec.success * inp.valueLikely - (1 - spec.success) * mNow - hNow - cNow,
      breakEvenSuccess: (hNow + mNow + cNow) / Math.max(inp.valueLikely + mNow, 1e-9) };
    return {
      policies: pols, months, drivers, selected, commits, noGain, perOutcome, pilot, planAlt, plan: planOf(inp),
      breakEvenValue: beV === null ? null : beV * inp.valueLikely,
      breakEvenMiss: beM === null ? null : beM * inp.missLikely,
      breakEvenCost: beC === null ? null : beC * unitCost(inp),
      runaway: { alerts2: runawayTypical(0, 2), alerts6: runawayTypical(0, 6), caps: runawayTypical(1, 2) },
      unitCost: unitCost(inp), planUnitCost: planUnitCost(inp), stepsBand: stepsBand(inp), successBand: successBand(inp),
      ranking, ranges: R,
      _P: P,
    };
  }

  // ---------- the sample walk past gate 2 ----------
  // One future of this plan, run on Plan only, gives the results each later gate loads. The story wanted:
  // gate 3 misses its decision review and opens a month later; gate 4 opens on its decision date. Among those futures:
  // first those where AI spend per outcome left the band and restarted the count, then a runaway; adoption
  // in the middle half of its range; then net value nearest the middle of all futures. Failing that, the
  // future nearest that path. Each measurement carries a small fixed error that shrinks as results build up.
  // Steps follow the plan's dates: 2 = the gate 3 decision review, 3 = one month later, 4 = the gate 4 decision
  // review, 5 = the commit month with the commitment offer, 6 = the renewal, when it falls inside the 36 months.
  // Gate 3 holds a month only where the rule decides and every later step can still keep its date: gate 4
  // opens on its own date after it, or with it when the two share a month; otherwise gate 3 opens on its
  // decision date and there is no step 3. Gates 3 and 4 in one month share a step, so there is no step 4.
  // A gate 4 date sooner than the rule allows after gate 3 moves step 4 to the first review that can open it.
  // Each step's errors are set for its month at the default dates (WALK_AT); a step at another month scales
  // them with how long production has run: checks in proportion, errors with the square root.
  const WALK_ERR = {
    2: { checks: 2000, V: 0.10, M: 0.20, Hc: 0.10, S: 0.02, ceil: 0.08, half: 2, drift: 0.2, pdecl: 0.1 },
    3: { checks: 2400, V: 0.09, M: 0.18, Hc: 0.09, S: 0.02, ceil: 0.07, half: 2, drift: 0.18, pdecl: 0.09 },
    4: { checks: 6000, V: 0.05, M: 0.10, Hc: 0.05, S: 0.015, ceil: 0.04, half: 1.5, drift: 0.1, pdecl: 0.05 },
    5: { checks: 6000, V: 0.05, M: 0.10, Hc: 0.05, S: 0.015, ceil: 0.04, half: 1.5, drift: 0.1, pdecl: 0.05, offer: 0.18 },
    6: { checks: 15000, V: 0.03, M: 0.05, Hc: 0.03, S: 0.01, ceil: 0.02, half: 1, drift: 0.05, pdecl: 0.03 },
  };
  const WALK_AT = { 2: 6, 3: 7, 4: 12, 5: 12, 6: 24 };
  const walkMonths = (inp) => {
    const [d3, d4] = decisionDates(inp), K = contractOf(inp), off = !!(inp.off && inp.off.gateRule), both = d3 === d4;
    const hold = !off && d3 + 1 < MONTHS && (both ? K.commit > d3 : g4Soonest(inp, d3 + 1) <= d4);
    const m3 = hold ? d3 + 1 : d3, m = { 2: d3 };
    if (hold) m[3] = m3;
    if (!both) m[4] = Math.max(d4, g4Soonest(inp, m3));
    m[5] = K.commit;
    if (K.t2) m[6] = K.renew;
    return m;
  };
  const walkPlan = (inp) => Object.fromEntries(Object.entries(walkMonths(inp)).map(([s, mo]) => {
    const k = mo / WALK_AT[s], x = { month: mo, H: reviewWeek(mo) };
    for (const [key, v] of Object.entries(WALK_ERR[s])) x[key] = key === "offer" ? v : key === "checks" ? Math.round(v * k / 10) * 10 : v / Math.sqrt(k);
    return [s, x];
  }));
  const TRACE_KEYS = ["N", "served", "a", "c", "usage", "spend", "run", "fee", "build", "guard", "tok", "runTok", "blk", "blkC", "good", "band", "runOk", "aOk", "uOk", "useR", "fa", "nLive", "price", "reap", "held"];
  function walkSample(inp, opt) {
    const base = { ...inp, hist: null }, P = params(base), o = simulate(base, P, 0, false), n = RUNS;
    const WS = walkPlan(base), m3 = (WS[3] || WS[2]).month, m4 = (WS[4] || WS[3] || WS[2]).month;
    let cand = [];
    for (let r = 0; r < n; r++) if (o.g3[r] === m3 && o.g4[r] === m4 && !o.stopped[r]) cand.push(r);
    if (!cand.length) {
      // nearest that path: both gates open, closest to those months
      let best = Infinity;
      for (let r = 0; r < n; r++) { if (o.stopped[r] || o.g3[r] > 36 || o.g4[r] > 36) continue; const sc = Math.abs(o.g3[r] - m3) + Math.abs(o.g4[r] - m4); if (sc < best) { best = sc; cand = [r]; } else if (sc === best) cand.push(r); }
      if (!cand.length) cand = Array.from({ length: n }, (_, r) => r);
    }
    const snapW = Object.values(WS).map((x) => x.H);
    const rs = new Map(cand.map((r) => [r, Object.assign(Object.fromEntries(TRACE_KEYS.map((k) => [k, new Float64Array(WEEKS)])), { snap: new Map(snapW.map((w) => [w, null])) })]));
    simulate(base, P, 0, false, { rs });
    // why the count was not at the rule's weeks at the gate 3 decision review: the last week that broke it
    const why = (T) => {
      // a decision date before the rule's weeks have run: the count cannot have held yet
      if (WS[2].H < num(base.ruleWeeks, 8)) return { kind: "early", week: WS[2].H };
      // a band break while finance holds the forecast: the review that held it
      const heldAt = (w) => { for (let v = w; v >= 0; v--) { if (T.reap[v]) return null; if (T.held[v]) return v; } return null; };
      for (let w = WS[2].H - 1; w >= 0; w--) {
        if (T.reap[w]) return { kind: "reapprove", week: w };
        if (T.served[w] > 0 && !T.good[w]) {
          if (!T.runOk[w]) return { kind: "runaway", week: w, cost: T.run[w] };
          if (!T.band[w]) { const h = heldAt(w); return h === null ? { kind: "band", week: w, over: T.c[w] / T.fa[w] - 1 } : { kind: "held", week: w, over: T.c[w] / T.fa[w] - 1, heldAt: h }; }
          if (!T.uOk[w]) return { kind: "use", week: w, share: T.useR[w] };
          return { kind: "success", week: w, a: T.a[w] };
        }
      }
      return null;
    };
    const medAll = pct(o.net, 50), R0 = rangesOf(base), ceilAt = (q) => base.adoptionHigh * (R0.adopt + (1 - R0.adopt) * q);
    const rank = (x) => { const y = why(rs.get(x)); return y && y.kind === "band" ? 0 : y && y.kind === "runaway" ? 1 : 2; };
    const midA = cand.filter((x) => P.ceil[x] >= ceilAt(0.25) && P.ceil[x] <= ceilAt(0.75)), pool0 = midA.length ? midA : cand;
    const top = Math.min(...pool0.map(rank)), pool = pool0.filter((x) => rank(x) === top);
    const pick = pool.reduce((b, x) => (Math.abs(o.net[x] - medAll) < Math.abs(o.net[b] - medAll) ? x : b), pool[0]);
    const r = opt && rs.has(opt.r) ? opt.r : pick, T = rs.get(r), K = contractOf(base);
    const truth = { V: P.V[r], M: P.M[r], H: P.H[r], a0: P.a0[r], da: num(inp.successGain, 0) * draws().uDa[r], steps: P.steps[r], drift: P.drift[r],
      ceil: P.ceil[r], half: P.half[r], pdecl: P.pdecl[r] };
    // a small fixed measurement error per term, in typical errors; it shrinks with the error as results build up
    const e = { V: 0.2, M: -0.2, H: 0.1, a: 0.1, S: -0.1, ceil: 0.2, half: -0.2, drift: 0.1, pdecl: -0.1 };
    if (opt && opt.e) Object.assign(e, opt.e);
    const r3 = (x) => Math.round(x * 1000) / 1000, r6 = (x) => Math.round(x * 1e6) / 1e6;
    const path = Object.fromEntries(["N", "served", "a", "usage", "spend", "run", "fee", "build", "guard", "tok", "runTok", "blk", "blkC"].map((k) => [k, Array.from(T[k], k === "a" ? r6 : r3)]));
    const steps = {};
    let from = 0;
    for (const [st, m] of Object.entries(WS)) {
      const H = m.H, yr = Math.min(H / 52, 1), aNow = Math.min(truth.a0 + truth.da * yr, A_MAX);
      const meas = {
        V: truth.V * Math.exp(m.V * e.V), M: truth.M * Math.exp(m.M * e.M), H: truth.H * Math.exp(m.Hc * e.H),
        success: clamp(aNow + Math.sqrt(aNow * (1 - aNow) / m.checks) * e.a, 0.3, A_MAX), checks: m.checks,
        steps: inp.steps * truth.steps * (1 + truth.drift * H / 52) * Math.exp(m.S * e.S), price: inp.price * Math.pow(1 - truth.pdecl, H / 52),
        ceil: truth.ceil * Math.exp(m.ceil * e.ceil), half: Math.max(1, truth.half + m.half * e.half),
        drift: Math.max(0, truth.drift + m.drift * e.drift), pdecl: truth.pdecl + m.pdecl * e.pdecl,
      };
      // what came in since the last results: use, spend, runaways, re-approvals
      const f = from;
      let out = 0, sp = 0, us = 0, runs2 = [], reap = 0, holds = 0, worst = 0, y1 = 0;
      for (let w = f; w < H; w++) { out += T.served[w]; sp += T.spend[w]; us += T.usage[w]; if (T.run[w] > 0) runs2.push({ week: w, cost: T.run[w] }); if (T.reap[w]) reap++; if (T.held[w]) holds++; }
      for (let w = 0; w < Math.min(H, 52); w++) { y1 += T.spend[w]; if (T.spend[w] > worst) worst = T.spend[w]; }
      const snap = T.snap.get(H);
      steps[st] = { H, from: f, meas, err: { V: m.V, M: m.M, Hc: m.Hc, S: m.S, ceil: [meas.ceil, m.ceil], half: [meas.half, m.half], drift: [meas.drift, m.drift], pdecl: [meas.pdecl, m.pdecl] },
        offer: m.offer || null, state: snap,
        came: { weeks: H - f, outcomes: out, spend: sp, usage: us, perOutcome: out > 0 ? us / out : 0, runaways: runs2, overLimit: runs2.filter((x) => x.cost > inp.ruleRunaway).length,
          reapprovals: reap, holds, unitsLive: snap ? snap.live.filter((x) => x !== null && x <= H).length : 0, worstWeek: worst, y1 } };
      from = H;
    }
    return { r, truth, path, steps, hold: why(T), g3w: T.g3 === Infinity ? null : T.g3, g4w: T.g4 === Infinity ? null : T.g4,
      yearUse: [K.t1, K.t2].map((t) => { let u = 0; if (t) for (let w = t.from; w < Math.min(t.to, WEEKS); w++) u += T.usage[w]; return u; }), candidates: cand.length,
      months: walkMonths(base), plan: WS };
  }

  // Second pass: trust scenario, switch-off test for each reaction, model choice.
  function runChecks(inp, selected, base) {
    const P = base._P, b = base.policies[selected];
    const pick = (s) => ({ net: s.net, g3: s.g3, g4: s.g4, round: s.round, lossChance: s.lossChance, spend: s.spend, cpo: s.cpo, g3by12: s.g3by12, g3never: s.g3never,
      g4never: s.g4never, stopChance: s.stopChance, stopSpend: s.stopSpend, stopNet: s.stopNet });
    const tr = summarize(simulate({ ...inp, trustShock: !inp.trustShock }, P, selected, false), inp);
    const trustEffect = inp.trustShock ? b.net.p50 - tr.net.p50 : tr.net.p50 - b.net.p50;
    const reactions = REACTIONS.map((rx) => {
      const isOff = !!(inp.off && inp.off[rx.key]);
      const s = summarize(simulate({ ...inp, off: { ...(inp.off || {}), [rx.key]: !isOff } }, P, selected, false), inp);
      return { ...rx, isOff, withIt: isOff ? pick(s) : pick(b), without: isOff ? pick(b) : pick(s) };
    });
    const tiers = TIERS.map((t) => {
      if (t.id === inp.tier) return { ...t, res: pick(b) };
      const ti = { ...inp, tier: t.id };
      return { ...t, res: pick(summarize(simulate(ti, paramsFor(ti), selected, false), inp)) };
    });
    // which rule releases the next units: today's rule, the equation at four levels of value
    // measurement, and plan dates. A row that matches the run in use reuses it.
    const ruleOff = !!(inp.off && inp.off.gateRule), errNow = Math.max(0, num(inp.measErr, 0));
    const errs = [0, 0.1, 0.2, 0.3];
    if (inp.ruleMode === "value" && !errs.some((e) => Math.abs(e - errNow) < 1e-9)) errs.push(errNow);
    errs.sort((x, y) => x - y);
    const ruleRun = (mode, err) => {
      const now = !ruleOff && (mode === "value" ? inp.ruleMode === "value" && Math.abs(err - errNow) < 1e-9 : inp.ruleMode !== "value");
      if (now) return { res: pick(b), inUse: true };
      const ri = { ...inp, ruleMode: mode, measErr: mode === "value" ? err : inp.measErr, off: { ...(inp.off || {}), gateRule: false } };
      return { res: pick(summarize(simulate(ri, P, selected, false), inp)), inUse: false };
    };
    const gr = reactions.find((x) => x.key === "gateRule");
    const rules = [{ mode: "proof", err: null, ...ruleRun("proof") },
      ...errs.map((e) => ({ mode: "value", err: e, ...ruleRun("value", e) })),
      { mode: "dates", err: null, res: gr.without, inUse: ruleOff }];
    // the stop trade: the plan with and without a stop at gate 3
    const stopOn = num(inp.stopMonth, MONTHS) < MONTHS, altMonth = stopOn ? MONTHS : Math.max(12, decisionDates(inp)[0] + 6);
    const stopAlt = { month: altMonth, res: pick(summarize(simulate({ ...inp, stopMonth: altMonth }, P, selected, false), inp)) };
    // release timing: the same plan with units released from the decision dates, or as soon as the rule holds
    const relAt = inp.releaseAt === "proof" ? "date" : "proof";
    const releaseAlt = { at: relAt, res: pick(summarize(simulate({ ...inp, releaseAt: relAt }, P, selected, false), inp)) };
    // the developer's levers on the gate rule, for the current model: 10% fewer agent steps per outcome, and no usage creep
    const lv = (s) => ({ net: s.net, g3: s.g3, g4: s.g4, g3byDate: s.g3byDate, g4byDate: s.g4byDate, g3next: s.g3next, g4next: s.g4next, lossChance: s.lossChance, cpo: s.cpo });
    const levers = inp.tier ? null : {
      trim: lv(summarize(simulate({ ...inp, steps: inp.steps * 0.9 }, P, selected, false), inp)),
      noCreep: lv(summarize(simulate(inp, { ...P, drift: new Float64Array(P.drift.length) }, selected, false), inp)),
    };
    return { trustEffect, reactions, tiers, rules, stopAlt, releaseAlt, levers };
  }

  // Decision rule for a model change, per outcome at the likely inputs:
  // pay for it when value added + misses prevented + review saved beat the extra spend.
  function modelRule(inp, fromTier, toTier, selected) {
    const f = modelSpec(inp, fromTier), t = modelSpec(inp, toTier);
    const optX = hasOpt(selected) ? 1 - inp.optimizeMid : 1;
    const dA = t.success - f.success;
    const valueAdded = dA * inp.valueLikely, missesPrevented = dA * missOf(inp);
    const reviewSaved = inp.reviewCost * (f.reviewX - t.reviewX);
    const extraSpend = (unitCost(inp, toTier) - unitCost(inp, fromTier)) * optX;
    const gain = valueAdded + missesPrevented + reviewSaved;
    return { dA, aFrom: f.success, aTo: t.success, valueAdded, missesPrevented, reviewSaved, extraSpend, gain, worth: gain > extraSpend };
  }

  // Variance bridge: forecast to actual, split by volume, steps, tokens, price and runaways. Parts add to the total.
  function bridge(p, q) {
    const c = (o, st, tk, pr) => o * st * tk * 1000 * pr / 1e6;
    const forecast = c(p.outcomes, p.steps, p.tokensK, p.price) + p.runaway;
    const volume = c(q.outcomes, p.steps, p.tokensK, p.price) - c(p.outcomes, p.steps, p.tokensK, p.price);
    const steps = c(q.outcomes, q.steps, p.tokensK, p.price) - c(q.outcomes, p.steps, p.tokensK, p.price);
    const tokens = c(q.outcomes, q.steps, q.tokensK, p.price) - c(q.outcomes, q.steps, p.tokensK, p.price);
    const price = c(q.outcomes, q.steps, q.tokensK, q.price) - c(q.outcomes, q.steps, q.tokensK, p.price);
    const runaway = q.runaway - p.runaway;
    const actual = c(q.outcomes, q.steps, q.tokensK, q.price) + q.runaway;
    return { forecast, actual, parts: [["More outcomes", volume], ["Agent steps per outcome", steps], ["Tokens per step", tokens], ["Price per token", price], ["Runaway loops", runaway]],
      unitPlan: c(1, p.steps, p.tokensK, p.price), unitActual: c(1, q.steps, q.tokensK, q.price) };
  }
  // The sample pilot results, scaled to the pilot planned: its weeks with real users, outcomes and checked outcomes.
  // At the default 8-week pilot these are weeks 5 to 8.
  const pilotSample = (inp) => {
    const pl = pilotPlan(inp || {}), out = pl.perWeek * pl.live;
    const x = inp || {}, rd = PILOT.read, r2 = (v) => Math.round(v * 100) / 100;
    const read = Number.isFinite(x.valueLikely) && Number.isFinite(x.missLikely) && Number.isFinite(x.reviewMinutes)
      ? { V: r2(x.valueLikely * rd.V), M: r2(x.missLikely * rd.M), reviewMinutes: r2(x.reviewMinutes * rd.reviewMinutes) } : {};
    return { weeks: pl.weeks, from: pl.weeks - pl.live + 1, evalN: pl.evalN, plan: { ...PILOT.plan, outcomes: out },
      actual: { ...PILOT.actual, outcomes: Math.round(out * PILOT.actual.outcomes / PILOT.plan.outcomes), evalN: pl.evalN, ...read } };
  };
  const pilotBridge = (inp) => { const x = pilotSample(inp); return bridge(x.plan, x.actual); };


  // ---------- Seat rollout (SC1): seats plus metered credits ----------
  // Each group of users is an outcome type: N = seats x weekly active share x tasks per active user.
  // V = W x T x S x r + G per correct task. H is the user's check time. A miss costs the extra minutes to
  // recover beyond doing the task the usual way; the usual way is not a cost, since V counts only correct tasks.
  // Spend = seats x (seat price - what each seat pays today) + credit price x max(0, credits - included credits).
  // The rollout walks the same six gates on the same three clocks as the custom agent. The pilot is a time box
  // before any seats are bought, and group 1 goes live at gate 2, when it ends. Groups 2 and 3 are gates 3 and 4:
  // their plan months are the decision dates, and the review at the end of each month releases the next group
  // once the release rule has held its weeks in a row (on the dates with the rule off, or as soon as it holds).
  // Seats are held to the seat anniversary (gate 5, the commit month) and to each renewal after it (gate 6), where
  // they are right-sized to recent use plus headroom (or all kept). A monthly term right-sizes each month.
  // Own random draws, so the custom agent results do not move.
  const MAX_ROLES = 3, SIGMA_USER = 1.0, SEAT_REF_LIVE = 6;
  // As for the custom agent: Plan (inp.plan, on by default), Control (1) and Optimize (2) each switch on and off.
  const SEAT_POLICIES = [
    { id: 0, name: "Plan only", levers: "A spending policy with alerts and no per-user limit, set high enough that it never stops work, and idle licenses kept to the anniversary" },
    { id: 1, name: "Plan + Control", levers: "A per-user credit limit, with blocked work approved on request, and idle licenses reassigned each month" },
    { id: 2, name: "Plan + Optimize", levers: "An adoption program that lifts weekly active use" },
    { id: 3, name: "Plan + Control + Optimize", levers: "A per-user credit limit, idle licenses reassigned each month and an adoption program" },
  ];
  // IntuigenceAI pricing, v2 (December 2026): one Intui Credit is $10 list under every plan. Three ways to buy, each a
  // preset for the bill: a license price per named user, credits included per license, a fixed pool of credits and a
  // fixed annual fee. Monthly amounts here; the price book is annual.
  const SEAT_PRICING = {
    named: { name: "Named-user bundle", note: "$15,000 a named user a year, all six products, 2,250 credits a user",
      seatPrice: 1250, includedPerSeat: 187.5, includedCredits: 0, otherMonthly: 0 },
    siteS: { name: "Site-wide, small", note: "$150,000 a year for every authorized user at one plant of about 50 assets, 22,500 credits",
      seatPrice: 0, includedPerSeat: 0, includedCredits: 1875, otherMonthly: 12500 },
    siteM: { name: "Site-wide, medium", note: "$1,000,000 a year for a plant of about 500 assets, 150,000 credits",
      seatPrice: 0, includedPerSeat: 0, includedCredits: 12500, otherMonthly: 250000 / 3 },
    siteL: { name: "Site-wide, large", note: "$2,500,000 a year for a plant of about 5,000 assets, 375,000 credits",
      seatPrice: 0, includedPerSeat: 0, includedCredits: 31250, otherMonthly: 625000 / 3 },
    products: { name: "Individual products", note: "All six starter pools, $18,500 a year with 1,850 credits shared at the site",
      seatPrice: 0, includedPerSeat: 0, includedCredits: 1850 / 12, otherMonthly: 18500 / 12 },
  };
  const SEAT_DEFAULTS = {
    pricing: "siteS", seatPrice: 0, seatToday: 0, term: "annual", monthlyPrice: 0,
    creditPrice: 10, includedCredits: 1875, includedPerSeat: 0, userLimit: 250, approvedShare: 0.5, otherMonthly: 12500,
    // the v2 example: first ingestion of 500 drawing pages and 5,000 document pages ($3,500) and 30 deployment-engineer days ($25,000)
    setupCost: 28500,
    ruleOn: true, ruleActive: 0.5, ruleTime: 0.8, ruleWeeks: 8, releaseAt: "date", commitMonth: 12, termMonths: 12, renewRule: "right", plan: true, planMonthly: 0,
    adoptCost: 300, adoptLift: 0.1, headroom: 0.1, learnGroups: true, reassign: 0.5, controlMonthly: 500,
    pilotSeats: 10, pilotWeeks: 8, pilotWeekly: 1500, measErr: 0.1, pilotResults: null, pilotMeas: null, hist: null,
    // Credits per task follow the v2 rate card: a standard engineering question 0.15, an advanced one 0.75, a deep analysis 3,
    // a standard workflow 5, 20 minutes of voice 1, a basic lookup 0.025. Each group's figure is its own mix.
    roles: [
      { name: "Process engineers", seats: 10, month: 0, W: 95, T: 90, S: 0.8, r: 0.65, G: 0, a: 0.88, check: 8, missMin: 45,
        activeLo: 0.5, active: 0.7, activeHi: 0.85, tasksLo: 6, tasks: 12, tasksHi: 20, cowork: 1, creditsTask: 1 },
      { name: "Maintenance engineers", seats: 15, month: 6, W: 85, T: 60, S: 0.75, r: 0.6, G: 0, a: 0.86, check: 6, missMin: 40,
        activeLo: 0.45, active: 0.65, activeHi: 0.8, tasksLo: 5, tasks: 10, tasksHi: 18, cowork: 1, creditsTask: 0.6 },
      { name: "Field technicians", seats: 20, month: 12, W: 55, T: 20, S: 0.6, r: 0.6, G: 0, a: 0.9, check: 2, missMin: 15,
        activeLo: 0.4, active: 0.6, activeHi: 0.8, tasksLo: 8, tasks: 15, tasksHi: 30, cowork: 1, creditsTask: 0.3 },
    ],
  };
  // The rollout's built-in ranges, as the Assumptions page shows them: points below and above the plan for realized
  // share and success; low and high as multiples of the plan for misses, check time, credits per Cowork task and the
  // adoption program's lift; weeks to half adoption; and week-to-week noise in the time-saved reading (sd of the log).
  const SEAT_SPREADS = { r: [0.2, 0.15], a: [0.06, 0.04], M: [0.5, 1.5], H: [0.75, 1.3], cw: [0.25, 1.75], half: [4, 10], lift: [0.5, 1.5], noise: 0.15 };
  const SEAT_SPREAD_LIMITS = { r: [0, 0.6], a: [0, 0.3], M: [0, 5], H: [0, 5], cw: [0, 5], half: [1, 52], lift: [0, 5], noise: [0, 0.5] };
  const SEAT_SPREAD_PAIRS = ["r", "a", "M", "H", "cw", "half", "lift"];
  function seatSpreadsOf(inp) {
    const g = (inp && inp.spreads) || {}, out = {};
    for (const k of Object.keys(SEAT_SPREADS)) {
      const d = SEAT_SPREADS[k], L = SEAT_SPREAD_LIMITS[k], x = g[k];
      if (SEAT_SPREAD_PAIRS.includes(k)) {
        if (!Array.isArray(x) || x.length !== 2 || !x.every(Number.isFinite)) { out[k] = d.slice(); continue; }
        const a = clamp(x[0], L[0], L[1]), b = clamp(x[1], L[0], L[1]);
        // r and a are distances below and above the plan; the rest are a low and a high end
        out[k] = k === "r" || k === "a" ? [a, b] : [Math.min(a, b), Math.max(a, b)];
      } else out[k] = Number.isFinite(x) ? clamp(x, L[0], L[1]) : d;
    }
    return out;
  }
  const phi = (z) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z)), dz = 0.3989422804 * Math.exp(-z * z / 2);
    const p = dz * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  };
  const triS = (u, lo, mode, hi) => (hi - lo < 1e-9 ? mode : tri(u, lo, clamp(mode, lo, hi), hi));
  let SD = null;
  function seatDraws() {
    if (SD) return SD;
    const rnd = mulberry32(20261114);
    const normal = () => { const u = Math.max(rnd(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
    const n = RUNS, nr = RUNS * MAX_ROLES, nw = RUNS * WEEKS;
    const nor = (len) => Float64Array.from({ length: len }, () => normal());
    const uni = (len) => Float64Array.from({ length: len }, () => rnd());
    SD = { zC: nor(n), zCN: nor(n), uLift: uni(n), zA: nor(nr), zN: nor(nr), uHalf: uni(nr), uR: uni(nr), uA0: uni(nr),
      uM: uni(nr), uH: uni(nr), uCw: uni(nr), meas: new Float32Array(nw), zMeas: new Float32Array(nw) };
    for (const k of ["zC", "zCN"]) SD[k] = even(SD[k], true);
    SD.uLift = even(SD.uLift, false);
    for (const k of ["zA", "zN"]) SD[k] = even(SD[k], true, MAX_ROLES);
    for (const k of ["uHalf", "uR", "uA0", "uM", "uH", "uCw"]) SD[k] = even(SD[k], false, MAX_ROLES);
    for (let i = 0; i < nw; i++) SD.meas[i] = Math.exp(0.15 * normal());
    for (let i = 0; i < nw; i++) SD.zMeas[i] = Math.log(SD.meas[i]) / 0.15;
    return SD;
  }
  // the same weekly draws under a changed noise in the time-saved reading
  const SMC = { key: null, arr: null };
  function seatMeasOf(sigma) {
    const d = seatDraws();
    if (sigma === SEAT_SPREADS.noise) return d.meas;
    if (SMC.key !== sigma) { SMC.arr = Float32Array.from(d.zMeas, (z) => Math.exp(sigma * z)); SMC.key = sigma; }
    return SMC.arr;
  }
  // results to date narrow each measured term on its own random stream, so the plan's draws stay as they are
  let SCZ = null;
  function seatCondDraws() {
    if (SCZ) return SCZ;
    const nr = RUNS * MAX_ROLES, mk = (seed) => even(Float64Array.from({ length: nr }, (_, j) => { const g = mulberry32(seed * 100003 + j); const u = Math.max(g(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * g()); }), true, MAX_ROLES);
    SCZ = { A: mk(31), N: mk(32), half: mk(33), cw: mk(34), r: mk(35), a: mk(36), M: mk(37), H: mk(38) };
    return SCZ;
  }
  // Credits per user a month vary widely between users (lognormal, sigma 1). With a per-user limit L,
  // this gives the share of users at the limit and the share of credits, and Cowork work, blocked.
  function limitStats(meanX, L) {
    if (!(meanX > 0) || !(L > 0) || !Number.isFinite(L)) return { atLimit: 0, blocked: 0 };
    const s = SIGMA_USER, mu = Math.log(meanX) - s * s / 2, zl = (Math.log(L) - mu) / s;
    const atLimit = 1 - phi(zl), used = phi(zl - s) + (L / meanX) * atLimit;
    return { atLimit, blocked: clamp(1 - used, 0, 1) };
  }
  const userCredits = (meanX) => ({ p50: meanX * Math.exp(-SIGMA_USER * SIGMA_USER / 2), p90: meanX * Math.exp(-SIGMA_USER * SIGMA_USER / 2 + 1.2816 * SIGMA_USER) });
  const seatQ = (inp) => (inp.term === "monthly" ? inp.monthlyPrice : inp.seatPrice) - inp.seatToday;
  const seatRoles = (inp) => (inp.roles || SEAT_DEFAULTS.roles).slice(0, MAX_ROLES).filter((ro) => ro && ro.seats > 0);
  // the rollout's gate settings in the custom agent's terms, so both run on one calendar: group 2's plan month is
  // the gate 3 decision date, group 3's the gate 4 date
  const seatGateInp = (inp) => {
    const ro = seatRoles(inp), d3 = ro[1] ? num(ro[1].month, 3) : 1, d4 = ro[2] ? num(ro[2].month, 6) : d3;
    return { g3Date: d3, g4Date: d4, ruleWeeks: clamp(Math.round(num(inp.ruleWeeks, 8)), 1, 26), releaseAt: inp.releaseAt === "proof" ? "proof" : "date",
      off: { gateRule: inp.ruleOn === false }, commitMonth: num(inp.commitMonth, 12), termMonths: inp.termMonths };
  };
  const seatCalendar = (inp) => { const gi = seatGateInp(inp), R = seatRoles(inp).length, [d3, d4] = decisionDates(gi);
    return { dates: [d3, d4], together: R >= 3 && d3 === d4, contract: contractOf(gi), ruleOn: !gi.off.gateRule, early: gi.releaseAt === "proof", ruleWeeks: gi.ruleWeeks, groups: R }; };
  const reviewMonthOf = (w) => Math.floor(w * 12 / 52 + 1e-9);

  function seatParams(inp) {
    const d = seatDraws(), n = RUNS, roles = seatRoles(inp), h = inp.hist && inp.hist.meas ? inp.hist : null, cz = h ? seatCondDraws() : null, sp = seatSpreadsOf(inp);
    const pr = roles.map((ro, k) => {
      const f = (fn) => Float64Array.from({ length: n }, (_, i) => fn(i, i * MAX_ROLES + k));
      const L = ro.W * ro.T / 60 * ro.S;
      const rLo = Math.max(0, ro.r - sp.r[0]), rHi = Math.min(1, ro.r + sp.r[1]);
      const p = {
        A: f((i, j) => triS(phi(0.8 * d.zC[i] + 0.6 * d.zA[j]), ro.activeLo, ro.active, ro.activeHi)),
        N: f((i, j) => triS(phi(0.6 * (0.6 * d.zC[i] + 0.8 * d.zCN[i]) + 0.8 * d.zN[j]), ro.tasksLo, ro.tasks, ro.tasksHi)),
        half: f((i, j) => sp.half[0] + span(sp.half) * d.uHalf[j]),
        r: f((i, j) => triS(d.uR[j], rLo, ro.r, rHi)),
        a: f((i, j) => clamp(triS(d.uA0[j], ro.a - sp.a[0], ro.a, Math.min(0.99, ro.a + sp.a[1])), 0.3, 0.99)),
        M: f((i, j) => num(ro.missMin, 3) / 60 * ro.W * triS(d.uM[j], sp.M[0], 1, sp.M[1])),
        H: f((i, j) => ro.check / 60 * ro.W * triS(d.uH[j], sp.H[0], 1, sp.H[1])),
        cw: f((i, j) => ro.creditsTask * triS(d.uCw[j], sp.cw[0], 1, sp.cw[1])),
        L,
      };
      // a group with results to date: each term narrows around what was measured, within its error
      const g = h && h.meas.groups ? h.meas.groups[k] : null;
      if (g) {
        const z = (key, j) => clamp(cz[key][j], -3, 3);
        p.A = f((i, j) => clamp(g.A[0] * Math.exp(g.A[1] * z("A", j)), 0.02, 0.95));
        p.N = f((i, j) => Math.max(0.1, g.N[0] * Math.exp(g.N[1] * z("N", j))));
        p.half = f((i, j) => Math.max(1, g.half[0] + g.half[1] * z("half", j)));
        p.cw = f((i, j) => Math.max(0, g.cw[0] * Math.exp(g.cw[1] * z("cw", j))));
        p.r = f((i, j) => clamp(g.r[0] * Math.exp(g.r[1] * z("r", j)), 0, 1));
        p.a = f((i, j) => clamp(g.a[0] + g.a[1] * z("a", j), 0.3, 0.99));
        p.M = f((i, j) => Math.max(0, g.M[0] * Math.exp(g.M[1] * z("M", j))));
        p.H = f((i, j) => Math.max(0, g.H[0] * Math.exp(g.H[1] * z("H", j))));
      }
      // gate 2: the pilot's results narrow each term it measured in group 1 to its error, around the reading (now in
      // the inputs). A number changed by hand after the pilot is the plan's again. Active share and tasks narrow
      // through the ranges loaded with the results.
      const pm = k === 0 && !h && inp.pilotResults && inp.pilotMeas ? inp.pilotMeas : null;
      if (pm) {
        const e = seatPilotErrOf(inp), pz = seatCondDraws(), z = (key, j) => clamp(pz[key][j], -3, 3), mm = num(ro.missMin, 3);
        if (nearTo(ro.r, pm.r)) p.r = f((i, j) => clamp(ro.r * Math.exp(e.V * z("r", j)), 0, 1));
        if (nearTo(ro.a, pm.a)) { const sd = Math.sqrt(ro.a * (1 - ro.a) / e.checks); p.a = f((i, j) => clamp(ro.a + sd * z("a", j), 0.3, 0.99)); }
        if (nearTo(mm, pm.missMin)) p.M = f((i, j) => mm / 60 * ro.W * Math.exp(e.M * z("M", j)));
        if (nearTo(ro.check, pm.check)) p.H = f((i, j) => ro.check / 60 * ro.W * Math.exp(e.H * z("H", j)));
        if (nearTo(ro.creditsTask, pm.creditsTask)) p.cw = f((i, j) => ro.creditsTask * Math.exp(e.cw * z("cw", j)));
        if (Number.isFinite(pm.half) && pm.half > 0) { const eh = seatHalfErr(e, pm.half); p.half = f((i, j) => Math.max(1, pm.half + eh * z("half", j))); }
      }
      return p;
    });
    const lift = Float64Array.from({ length: n }, (_, i) => num(inp.adoptLift, 0.1) * triS(d.uLift[i], sp.lift[0], 1, sp.lift[1]));
    return { roles, pr, lift, meas: seatMeasOf(sp.noise) };
  }

  // One policy set, all futures. opt.rs (walk only): a map of future -> trace, filled week by week.
  function simulateSeats(inp, pol, prm, opt) {
    const d = seatDraws(), n = RUNS, { roles, pr, lift } = prm, R = roles.length;
    const control = hasCtl(pol), optimize = hasOpt(pol), annual = inp.term !== "monthly";
    const q = seatQ(inp), qW = q * 12 / 52, U0w = Math.max(0, num(inp.includedCredits, 0)) * 12 / 52;
    // credits included with each license held (a named-user bundle's pool), and the one-time setup paid at go-live:
    // the first ingestion and the deployment engineers' days
    const perW = Math.max(0, num(inp.includedPerSeat, 0)) * 12 / 52, setup = Math.max(0, num(inp.setupCost, 0));
    const otherW = Math.max(0, num(inp.otherMonthly, 0)) * 12 / 52, price = num(inp.creditPrice, 0.01);
    const L = control ? num(inp.userLimit, 2000) : Infinity, approved = clamp(num(inp.approvedShare, 0.5), 0, 1), head = num(inp.headroom, 0.1);
    const planOn = planOf(inp), adopt = num(inp.adoptCost, 0), rA = inp.ruleActive, rT = inp.ruleTime, rightOn = planOn && inp.renewRule !== "keep";
    const planW = planOn ? Math.max(0, num(inp.planMonthly, 0)) * 12 / 52 : 0;
    // Control: idle seats reassigned each month, and the admin time it takes along with the per-user limit
    const reassign = control ? clamp(num(inp.reassign, SEAT_DEFAULTS.reassign), 0, 1) : 0, ctlW = control ? Math.max(0, num(inp.controlMonthly, SEAT_DEFAULTS.controlMonthly)) * 12 / 52 : 0;
    const gi = seatGateInp(inp), [d3, d4] = decisionDates(gi), ruleOn = !gi.off.gateRule, early = gi.releaseAt === "proof";
    const both = R >= 3 && d3 === d4, gapW = gateGap(gi), K = contractOf(gi), ruleW = gi.ruleWeeks;
    const dateW = [0, reviewWeek(d3), reviewWeek(d4)];
    // seat anniversaries: gate 5 at the commit month, then one each term; j counts them
    const renewAt = new Int8Array(WEEKS).fill(-1), termEnd = [];
    { let j = 0; for (let m = K.commit; m < MONTHS; m += K.term, j++) { renewAt[reviewWeek(m)] = j; termEnd.push(reviewWeek(Math.min(m + K.term, MONTHS))); } }
    const monthStart = new Uint8Array(WEEKS);
    for (let t = 1; t < WEEKS; t++) monthStart[t] = weekToMonth(t) !== weekToMonth(t - 1) ? 1 : 0;
    const hist = inp.hist && inp.hist.path && inp.hist.H > 0 ? inp.hist : null, H0 = hist ? hist.H : 0, hp = hist ? hist.path : null;
    const rs = opt && opt.rs ? opt.rs : null;
    const mk = () => new Float64Array(n), mk2 = () => [mk(), mk()];
    const o = { net: mk(), spend: mk(), value: mk(), miss: mk(), review: mk(), seat: mk(), credit: mk(), other: mk(), labor: mk(), usage: mk(),
      unused: mk(), live: roles.map(() => new Float64Array(n).fill(Infinity)), g3: mk(), g4: mk(), y1: mk(), y1idle: mk(), y1credit: mk(), y1seat: mk(),
      cum: new Float64Array(n * MONTHS), seatsM: new Float64Array(n * MONTHS), activeM: new Float64Array(n * MONTHS), tailW: new Float64Array(n * TAIL),
      pastValue: mk(), pastSpend: 0, fwdNet: mk(), atLimit: mk(), reused: mk(),
      rn: { held: mk2(), rz: mk2(), peak: mk2(), short: mk2(), gHeld: [roles.map(mk), roles.map(mk)], gRz: [roles.map(mk), roles.map(mk)] },
      role: roles.map(() => ({ seatWeeks: mk(), activeWeeks: mk(), unused: mk(), seat: mk(), credit: mk(), net: mk(), atLimitW: mk(), creditsUser: mk(), bought: mk(), eff: mk(), val: mk() })) };
    if (hist) for (let w = 0; w < H0; w++) o.pastSpend += hp.spend[w];
    const held = new Float64Array(R), g = new Float64Array(R), recent = roles.map(() => new Float64Array(8)), inRz = new Uint8Array(R), bought = new Float64Array(R);
    // the pool: spare seats a group has given up under Control. The group pays for them until another group takes them
    // or right-sizing drops them, so seats held = seats assigned + seats in its pool
    const pool = new Float64Array(R);
    // per future, per group: the terms, then running sums written once at the end of the future
    const cA = new Float64Array(R), cV = new Float64Array(R), cEff = new Float64Array(R), cCr = new Float64Array(R), cLim = new Float64Array(R), cMx = new Float64Array(R), cLost = new Float64Array(R);
    const pa = new Float64Array(R), pM = new Float64Array(R), pH = new Float64Array(R), pN = new Float64Array(R), pHalf = new Float64Array(R), pG = new Float64Array(R);
    const sSW = new Float64Array(R), sAW = new Float64Array(R), sUn = new Float64Array(R), sSe = new Float64Array(R), sCr = new Float64Array(R), sNet = new Float64Array(R),
      sLim = new Float64Array(R), sCu = new Float64Array(R), sEff = new Float64Array(R), sVal = new Float64Array(R);
    const seatsK = Float64Array.from(roles, (ro) => ro.seats), tasksK = Float64Array.from(roles, (ro) => Math.max(ro.tasks, 1e-9));
    for (let i = 0; i < n; i++) {
      held.fill(0); for (const rb of recent) rb.fill(0); g.fill(Infinity); inRz.fill(0); bought.fill(0); pool.fill(0);
      sSW.fill(0); sAW.fill(0); sUn.fill(0); sSe.fill(0); sCr.fill(0); sNet.fill(0); sLim.fill(0); sCu.fill(0); sEff.fill(0); sVal.fill(0);
      if (R) g[0] = 0;
      if (!ruleOn) for (let k = 1; k < R; k++) g[k] = dateW[k];
      let count = 0, cum = 0, next = ruleOn ? 1 : R, pastV = 0, fwd = 0, rzJ = -1, rzN = 0, rzEnd = 0, limW = 0, actW = 0, reusedN = 0;
      // credits are sold as yearly pools (price book v2): use and allowance add up over each contract year, and only use
      // beyond the year's pool is billed. Licenses are held to the anniversary, so the per-license credits for the rest
      // of the year are already in the pool.
      let yUse = 0, yAcc = 0, yBill = 0;
      let vValue = 0, vMiss = 0, vReview = 0, vSeat = 0, vCredit = 0, vOther = 0, vLabor = 0, vUnused = 0, y1 = 0, y1idle = 0, y1credit = 0, y1seat = 0;
      for (let k = 0; k < R; k++) {
        const ro = roles[k], p = pr[k], meanX = p.N[i] * 52 / 12 * ro.cowork * p.cw[i], ls = limitStats(meanX, L), lost = ls.blocked * (1 - approved);
        cMx[k] = meanX; cLim[k] = ls.atLimit; cLost[k] = lost; cEff[k] = 1 - ro.cowork * lost;
        cCr[k] = ro.cowork * p.cw[i] * (1 - lost); cV[k] = p.L * p.r[i] + ro.G; cA[k] = Math.min(0.95, p.A[i] + (optimize ? lift[i] : 0));
        pa[k] = p.a[i]; pM[k] = p.M[i]; pH[k] = p.H[i]; pN[k] = p.N[i]; pHalf[k] = p.half[i]; pG[k] = ro.G;
      }
      const tr = rs ? rs.get(i) : null;
      for (let t = 0; t < WEEKS; t++) {
        const m = weekToMonth(t);
        if (hist && t < H0) {
          // results to date: the sample's actual week in every future, valued at this future's own terms
          let wv = 0;
          for (let k = 0; k < R; k++) {
            const hk = hp.held[k][t];
            if (!(hk > 0)) continue;
            const e = hp.eff[k][t], ac = hp.active[k][t], crk = hp.cr[k][t];
            const val = e * pa[k] * cV[k], mis = e * (1 - pa[k]) * pM[k], rev = e * pH[k];
            vValue += val; vMiss += mis; vReview += rev; vLabor += e * pa[k] * (cV[k] - pG[k]);
            sSW[k] += hk; sAW[k] += ac; sUn[k] += (hk - ac) * qW; sSe[k] += hk * qW; sCr[k] += crk * price;
            sNet[k] += val - mis - rev - hk * qW - crk * price; sEff[k] += e; sVal[k] += val - mis - rev;
            wv += val - mis - rev;
          }
          vSeat += hp.seat[t]; vCredit += hp.credit[t]; vOther += hp.other[t]; vUnused += hp.idle[t];
          pastV += wv; cum += wv - hp.spend[t];
          if (t < 52) { y1 += hp.spend[t]; y1idle += hp.idle[t]; y1credit += hp.credit[t]; y1seat += hp.seat[t]; }
          o.seatsM[i * MONTHS + m] += hp.heldT[t] / WIM[m]; o.activeM[i * MONTHS + m] += hp.actT[t] / WIM[m]; o.cum[i * MONTHS + m] = cum;
          continue;
        }
        if (hist && t === H0) {
          // the state after the review that closes the results to date
          const s0 = hist.state;
          for (let k = 0; k < R; k++) {
            held[k] = s0.held[k]; g[k] = s0.g[k] === null ? Infinity : s0.g[k]; recent[k].set(s0.recent[k]); bought[k] = s0.bought[k];
            if (Number.isFinite(g[k])) o.live[k][i] = g[k];
            // an adoption program chosen now reaches the groups already live
            if (optimize && Number.isFinite(g[k]) && g[k] < H0) { const x = adopt * seatsK[k]; vOther += x; cum -= x; fwd -= x; }
          }
          next = s0.next; count = s0.count;
        } else if (next < R && IS_REVIEW[t]) {
          // the monthly review releases the next group once the rule has held its weeks in a row: from its decision
          // date, or as soon as the rule holds; group 3 also waits the planned gap after group 2 unless they share a month
          if (count >= ruleW && (early || t >= dateW[next]) && (next < 2 || both || t >= g[1] + gapW)) {
            g[next] = t;
            if (both && next === 1) g[2] = t;
            next = both && next === 1 ? R : next + 1; count = 0;
          }
        }
        // Control: at each monthly review, a share of the spare seats in each group live 13 weeks or more (seats above
        // recent use plus headroom, the count right-sizing would keep) goes to the pool
        if (reassign > 0 && IS_REVIEW[t]) for (let k = 0; k < R; k++) {
          if (!(t - g[k] >= 13)) continue;
          const rb = recent[k]; let mx = 0; for (let b = 0; b < 8; b++) if (rb[b] > mx) mx = rb[b];
          const spare = held[k] - Math.min(seatsK[k], Math.ceil(mx * (1 + head) - 1e-9));
          if (spare > 0) { const mv = Math.floor(reassign * spare + 1e-9); held[k] -= mv; pool[k] += mv; }
        }
        if (tr && tr.snap.has(t)) tr.snap.set(t, { held: Array.from(held), g: Array.from(g, (x) => (Number.isFinite(x) ? x : null)), bought: Array.from(bought), recent: recent.map((x) => Array.from(x)), next, count });
        let actSum = 0, seatSum = 0, popSum = 0, dem = 0, ratio = 0, credits = 0, wNet = 0, wOnce = 0, wSeat = 0, wEff = 0, rzNow = 0, pkNow = 0, preNow = 0;
        const meas = prm.meas[i * WEEKS + t], j = annual ? renewAt[t] : -1, mStart = monthStart[t];
        for (let k = 0; k < R; k++) {
          if (t < g[k]) continue;
          const s = t - g[k], rb = recent[k];
          if (s === 0) {
            // a group going live takes seats from the pool first, so fewer new seats are bought
            let need = seatsK[k];
            if (reassign > 0) for (let jj = 0; jj < R && need > 0; jj++) { const y = Math.min(need, pool[jj]); if (y > 0) { pool[jj] -= y; need -= y; } }
            held[k] = seatsK[k]; bought[k] = need; reusedN += seatsK[k] - need; o.live[k][i] = t;
            if (optimize) wOnce += adopt * seatsK[k];
          }
          if (j >= 0 || (s >= 13 && !annual && mStart)) {
            let mx = 0; for (let b = 0; b < 8; b++) if (rb[b] > mx) mx = rb[b];
            let right = held[k] + pool[k];
            const preK = held[k] + pool[k];
            if (j >= 0) preNow += preK;
            if (s >= 13) {
              // a renewal: seats for the next term, right-sized to recent use plus headroom; the pool is not renewed
              right = Math.min(seatsK[k], Math.ceil(mx * (1 + head) - 1e-9));
              if (rightOn) { held[k] = right; pool[k] = 0; }
            }
            if (j >= 0) { rzNow += right; pkNow += s > 0 ? mx : 0; inRz[k] = 1; if (j < 2) { o.rn.gHeld[j][k][i] = s === 0 ? seatsK[k] : preK; o.rn.gRz[j][k][i] = right; } }
          }
          // the adoption ramp: a logistic curve, flat to 1 part in 100 million once 46 weeks past its half
          const x = s - pHalf[k], want = x > 46 ? seatsK[k] * cA[k] : seatsK[k] * cA[k] / (1 + Math.exp(-x / 2.5));
          // Control: a group whose use outgrows its seats takes seats back from the pool, its own first
          if (reassign > 0 && want > held[k] && held[k] < seatsK[k]) {
            let need = Math.min(seatsK[k] - held[k], Math.ceil(want - held[k] - 1e-9));
            for (let q2 = -1; q2 < R && need > 0; q2++) { const jj = q2 < 0 ? k : q2; if (q2 === k) continue; const y = Math.min(need, pool[jj]); if (y > 0) { pool[jj] -= y; held[k] += y; need -= y; } }
          }
          const active = held[k] < want ? held[k] : want;
          rb[t % 8] = active;
          const tasks = active * pN[k], eff = tasks * cEff[k], cr = tasks * cCr[k];
          const val = eff * pa[k] * cV[k], mis = eff * (1 - pa[k]) * pM[k], rev = eff * pH[k];
          const paidK = held[k] + pool[k], seatCost = paidK * qW, idleK = (paidK - active) * qW;
          vValue += val; vMiss += mis; vReview += rev; vSeat += seatCost; vLabor += eff * pa[k] * (cV[k] - pG[k]); vUnused += idleK;
          sSW[k] += paidK; sAW[k] += active; sUn[k] += idleK; sSe[k] += seatCost; sCr[k] += cr * price;
          sNet[k] += val - mis - rev - seatCost - cr * price; sEff[k] += eff; sVal[k] += val - mis - rev; sLim[k] += active * cLim[k]; sCu[k] += active * cMx[k] * (1 - cLost[k]);
          wNet += val - mis - rev - seatCost; wSeat += seatCost; wEff += eff; limW += active * cLim[k]; actW += active;
          credits += cr; actSum += active; seatSum += paidK; popSum += seatsK[k]; ratio += active * (pN[k] / tasksK[k]) * meas;
          if (inRz[k]) dem += want;
          if (tr) { tr.held[k][t] = paidK; tr.active[k][t] = active; tr.eff[k][t] = eff; tr.cr[k][t] = cr; }
        }
        if (j >= 0 && j < 2) { o.rn.held[j][i] = preNow; o.rn.rz[j][i] = rzNow; o.rn.peak[j][i] = pkNow; rzJ = j; rzN = rzNow; rzEnd = termEnd[j]; }
        if (rzJ >= 0 && t < rzEnd && dem - rzN > o.rn.short[rzJ][i]) o.rn.short[rzJ][i] = dem - rzN;
        if (t % 52 === 0) { yUse = 0; yAcc = 0; yBill = 0; }
        yUse += credits; yAcc += perW * seatSum;
        const yPool = U0w * 52 + yAcc + perW * seatSum * (51 - (t % 52)), yOver = Math.max(0, yUse - yPool) - yBill;
        const creditCost = price * Math.max(0, yOver); yBill += Math.max(0, yOver);
        const wOther = otherW + wOnce + ctlW + planW + (t === 0 ? setup : 0), wSpend = wSeat + creditCost + wOther;
        vCredit += creditCost; vOther += wOther; wNet -= creditCost + wOther;
        cum += wNet;
        if (hist) fwd += wNet;
        if (t < 52) { y1 += wSpend; y1idle += (seatSum - actSum) * qW; y1credit += creditCost; y1seat += wSeat; }
        if (t >= WEEKS - TAIL) o.tailW[i * TAIL + t - (WEEKS - TAIL)] = wNet;
        o.seatsM[i * MONTHS + m] += seatSum / WIM[m]; o.activeM[i * MONTHS + m] += actSum / WIM[m]; o.cum[i * MONTHS + m] = cum;
        // the release rule: weekly active users as a share of the live groups' planned seats (so right-sizing does not
        // lift it), and time saved per active user against the plan
        const shareNow = popSum > 0 ? actSum / popSum : 0, timeNow = ratio / Math.max(actSum, 1e-9);
        if (next < R) count = shareNow >= rA && timeNow >= rT ? count + 1 : 0;
        if (tr) {
          tr.popT[t] = popSum;
          tr.seat[t] = wSeat; tr.credit[t] = creditCost; tr.other[t] = wOther; tr.idle[t] = (seatSum - actSum) * qW; tr.spend[t] = wSpend;
          tr.heldT[t] = seatSum; tr.actT[t] = actSum; tr.share[t] = shareNow; tr.time[t] = timeNow; tr.count[t] = count; tr.credits[t] = credits; tr.tasks[t] = wEff;
        }
      }
      o.value[i] = vValue; o.miss[i] = vMiss; o.review[i] = vReview; o.seat[i] = vSeat; o.credit[i] = vCredit; o.other[i] = vOther; o.labor[i] = vLabor; o.unused[i] = vUnused;
      o.y1[i] = y1; o.y1idle[i] = y1idle; o.y1credit[i] = y1credit; o.y1seat[i] = y1seat;
      for (let k = 0; k < R; k++) {
        const st = o.role[k];
        st.seatWeeks[i] = sSW[k]; st.activeWeeks[i] = sAW[k]; st.unused[i] = sUn[k]; st.seat[i] = sSe[k]; st.credit[i] = sCr[k]; st.net[i] = sNet[k];
        st.atLimitW[i] = sLim[k]; st.creditsUser[i] = sCu[k]; st.eff[i] = sEff[k]; st.val[i] = sVal[k]; st.bought[i] = bought[k];
      }
      o.net[i] = cum;
      o.spend[i] = vSeat + vCredit + vOther;
      o.usage[i] = vValue - vMiss - vReview - vCredit;
      o.pastValue[i] = pastV; o.fwdNet[i] = fwd; o.atLimit[i] = actW > 0 ? limW / actW : 0; o.reused[i] = reusedN;
      o.g3[i] = R > 1 && Number.isFinite(g[1]) ? reviewMonthOf(g[1]) : 37;
      o.g4[i] = R > 2 && Number.isFinite(g[2]) ? reviewMonthOf(g[2]) : 37;
      if (tr) tr.g = Array.from(g, (x) => (Number.isFinite(x) ? x : null));
    }
    return o;
  }

  // Gate 1 for a rollout: a pilot group of seats from group 1 runs before any seats are committed.
  // It measures group 1's terms within their errors (seatPilotErrOf, below). Gate 2
  // re-forecasts the rollout at those numbers: group 1 at the measured numbers with the plan's exposure at the measured ramp;
  // groups 2 and 3 as planned, with use scaled by what the pilot read against the plan (active share times
  // tasks); seat costs and other fees as planned (averages of the production run). Own random stream.
  let SPD = null;
  function seatPilotDraws() {
    if (SPD) return SPD;
    SPD = { zA: new Float64Array(RUNS), zV: new Float64Array(RUNS) };
    for (let r = 0; r < RUNS; r++) {
      const rnd = mulberry32(8300 + r);
      const normal = () => { const u = Math.max(rnd(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
      SPD.zA[r] = normal(); SPD.zV[r] = normal();
    }
    SPD.zA = even(SPD.zA, true); SPD.zV = even(SPD.zV, true);
    // the other terms the pilot measures, each on its own stream, so the two above stay as they were
    ["zN", "zHf", "zS", "zM", "zH", "zCw"].forEach((k, j) => {
      SPD[k] = even(Float64Array.from({ length: RUNS }, (_, r) => { const g = mulberry32((8400 + 100 * j) * 1009 + r); const u = Math.max(g(), 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * g()); }), true);
    });
    return SPD;
  }
  // the pilot: support and measurement by the week, the second half of it read as live use
  const seatPilotPlan = (inp) => {
    const weeks = clamp(Math.round(num(inp.pilotWeeks, 12)), PILOT_MIN_WEEKS, PILOT_MAX_WEEKS);
    const weekly = Math.max(0, Number.isFinite(inp.pilotWeekly) ? inp.pilotWeekly : Number.isFinite(inp.pilotCost) ? inp.pilotCost / weeks : 2000);
    const live = Math.max(1, Math.floor(weeks / 2)), err = Math.max(0, num(inp.measErr, 0.1));
    return { weeks, live, seats: Math.max(2, Math.round(num(inp.pilotSeats, 300))), weekly, cost: weekly * weeks, err, vErr: err * Math.sqrt(SEAT_REF_LIVE / live) };
  };
  // What the pilot measures in group 1: one list for gate 1 (the preview in every future) and gate 2 (the results),
  // on the same rules as results to date at gates 3 to 6, over the pilot's weeks. Weeks to half adoption from the
  // weekly curve: within half a week once use has levelled off 4 weeks past half, 2 weeks before. Weekly active share
  // from the usage reports: the share of the pilot's people active in its second half, divided by how far the ramp
  // has come by then at the half read from the curve, so a pilot that ends mid-ramp reads it badly; plus 3% for
  // week-to-week noise. Tasks per active user from the same reports, with the active people as the sample (tasks
  // vary between people as widely as credits do). Credits per Cowork task from billing, and the success rate from
  // users' checks. The value of a correct task (through the share of saved time put to use) and check time from a
  // time study, within the error you set over 6 live weeks; a wrong output's cost within twice it.
  // A term is on the list only when the pilot reads it more closely than the plan's own range (80 in 100 futures);
  // a pilot too short or too small to do that leaves the plan's range, and its number, as they are.
  // At gate 2 each term narrows to its error around what was measured. h: weeks to half adoption (the reading at
  // gate 2, the middle of its range before).
  const seatRamp = (s, h) => 1 / (1 + Math.exp(-(s - h) / 2.5));
  const seatRampAvg = (pl, h) => { let t = 0; for (let s = pl.weeks - pl.live; s < pl.weeks; s++) t += seatRamp(s, h); return t / pl.live; };
  const seatHalfErr = (e, h) => (e.weeks >= h + 4 ? e.half[0] : e.half[1]);
  function seatPilotErrOf(inp, h) {
    const pl = seatPilotPlan(inp), w = pl.weeks, pr = inp.pilotResults, pm = pr ? inp.pilotMeas : null, ro = seatRoles(inp)[0] || SEAT_DEFAULTS.roles[0], sp = seatSpreadsOf(inp);
    const hh = Number.isFinite(h) ? h : pm && Number.isFinite(pm.half) ? pm.half : (sp.half[0] + sp.half[1]) / 2;
    const A = clamp(pr && pr.planActive > 0 ? pr.planActive : num(ro.active, 0.6), 0.02, 0.95), cv = Math.sqrt(Math.exp(SIGMA_USER * SIGMA_USER) - 1);
    const checks = Math.max(100, Math.round(2000 * (pl.live * 12 / 52) / 6 / 10) * 10), e = { half: [0.5, 2], weeks: w, live: pl.live, seats: pl.seats, checks };
    const eh = seatHalfErr(e, hh), ra = seatRampAvg(pl, hh), Ar = clamp(A * ra, 1e-3, 0.999), users = Math.max(1, pl.seats * Ar);
    // the ramp read at the half a week or two off: how much the plateau it implies moves
    const fit = Math.abs(Math.log(seatRampAvg(pl, Math.max(1, hh - eh))) - Math.log(seatRampAvg(pl, hh + eh))) / 2;
    const out = { ...e, A: Math.hypot(0.03, Math.sqrt((1 - Ar) / (Ar * pl.seats)), fit), N: Math.hypot(0.03 + 0.1 * Math.exp(-w / 8), cv / Math.sqrt(users)),
      cw: 0.05 + 0.1 * Math.exp(-w / 8), V: pl.vErr, M: 2 * pl.vErr, H: pl.vErr, users, h: hh, ramp: ra };
    // the plan's own ranges, as wide as 80 in 100 futures: as a share of the likely number for the terms measured as a
    // share, in points and weeks for success and weeks to half adoption
    const P0 = pr && pr.saved ? { ...ro, ...pr.saved } : ro, Z = 2 * 1.2816, q = 1.2816;
    const lw = (lo, m, hi) => (hi - lo < 1e-9 || !(m > 0) ? 0 : (tri(0.9, lo, clamp(m, lo, hi), hi) - tri(0.1, lo, clamp(m, lo, hi), hi)) / m), sw = (x) => 2 * Math.sinh(q * x);
    const aw = (lo, m, hi) => (hi - lo < 1e-9 ? 0 : tri(0.9, lo, clamp(m, lo, hi), hi) - tri(0.1, lo, clamp(m, lo, hi), hi)), a0 = clamp(num(P0.a, 0.85), 0.3, 0.99);
    const plan = { A: lw(P0.activeLo, P0.active, P0.activeHi), N: lw(P0.tasksLo, P0.tasks, P0.tasksHi), half: 0.8 * span(sp.half),
      r: lw(Math.max(0, P0.r - sp.r[0]), P0.r, Math.min(1, P0.r + sp.r[1])), a: aw(a0 - sp.a[0], a0, Math.min(0.99, a0 + sp.a[1])),
      M: lw(sp.M[0], 1, sp.M[1]), H: lw(sp.H[0], 1, sp.H[1]), cw: lw(sp.cw[0], 1, sp.cw[1]) };
    const err = { A: sw(out.A), N: sw(out.N), half: Z * eh, r: sw(out.V), a: Z * Math.sqrt(a0 * (1 - a0) / checks), M: sw(out.M), H: sw(out.H), cw: sw(out.cw) };
    out.meas = Object.fromEntries(Object.keys(plan).map((k) => [k, err[k] < plan[k]]));
    out.widths = { plan, pilot: err };
    return out;
  }
  // sample results (illustrative): each reading as a share of the plan's likely number; weeks to half adoption as a
  // share of the middle of its range
  const SEAT_PILOT = { read: { active: 1.03, tasks: 1.07, r: 0.97, a: 0.99, missMin: 0.9, check: 1.1, creditsTask: 1.1, half: 0.86 } };
  const SEAT_PILOT_KEYS = ["activeLo", "active", "activeHi", "tasksLo", "tasks", "tasksHi", "r", "a", "missMin", "check", "creditsTask"];
  const SEAT_MEAS_KEYS = ["active", "tasks", "r", "a", "missMin", "check", "creditsTask", "half"];
  const r2 = (x) => Math.round(x * 100) / 100;
  function seatReadings(inp, f) {
    const x = { ...SEAT_DEFAULTS, ...inp }, ro = seatRoles(x)[0] || SEAT_DEFAULTS.roles[0], sp = seatSpreadsOf(x), mid = (sp.half[0] + sp.half[1]) / 2;
    return { active: r2(Math.min(0.95, ro.active * f.active)), tasks: Math.round(ro.tasks * f.tasks * 10) / 10, r: r2(clamp(ro.r * f.r, 0, 1)),
      a: Math.round(clamp(ro.a * f.a, 0.3, 0.99) * 1000) / 1000, missMin: r2(num(ro.missMin, 3) * f.missMin), check: r2(ro.check * f.check),
      creditsTask: Math.round(ro.creditsTask * f.creditsTask), half: Math.round(mid * f.half * 10) / 10 };
  }
  const seatSampleReadings = (inp) => seatReadings(inp, SEAT_PILOT.read);
  // Gate 2: the readings go into group 1's plan. Active share and tasks take the range the pilot's error gives (a
  // triangle with the same 80 in 100 spread); the rest narrow in the engine while the inputs still hold the reading.
  function seatPilotLoad(inp, rd) {
    const x = { ...SEAT_DEFAULTS, ...inp, pilotResults: null, pilotMeas: null }, roles = (x.roles || SEAT_DEFAULTS.roles).map((ro) => ({ ...ro })), r0 = roles[0];
    const saved = Object.fromEntries(SEAT_PILOT_KEYS.map((k) => [k, r0[k]])), e = seatPilotErrOf({ ...x, roles }, rd.half);
    const band = (v, s, dp) => { const k = 2.32 * s, q = 10 ** dp; return [Math.round(v * Math.exp(-k) * q) / q, Math.round(v * Math.exp(k) * q) / q]; };
    const on = { active: e.meas.A, tasks: e.meas.N, half: e.meas.half, r: e.meas.r, a: e.meas.a, missMin: e.meas.M, check: e.meas.H, creditsTask: e.meas.cw };
    const act = on.active && Number.isFinite(rd.active) ? rd.active : saved.active, tsk = on.tasks && Number.isFinite(rd.tasks) ? rd.tasks : saved.tasks;
    if (act !== saved.active || on.active) { const [aLo, aHi] = band(act, e.A, 2); Object.assign(r0, { activeLo: Math.min(aLo, act), active: act, activeHi: clamp(aHi, act, 0.95) }); }
    if (tsk !== saved.tasks || on.tasks) { const [nLo, nHi] = band(tsk, e.N, 1); Object.assign(r0, { tasksLo: Math.min(nLo, tsk), tasks: tsk, tasksHi: Math.max(nHi, tsk) }); }
    const meas = {};
    for (const k of SEAT_MEAS_KEYS) if (on[k] && Number.isFinite(rd[k])) { meas[k] = rd[k]; if (k !== "half" && k !== "active" && k !== "tasks") r0[k] = rd[k]; }
    return { ...inp, roles, pilotResults: { active: act, tasks: tsk, saved, planActive: saved.active, planTasks: saved.tasks }, pilotMeas: meas };
  }
  // the plan as gate 2 would see it if the pilot read the plan's own numbers
  const seatPilotAfter = (inp) => seatPilotLoad(inp, seatReadings(inp, { active: 1, tasks: 1, r: 1, a: 1, missMin: 1, check: 1, creditsTask: 1, half: 1 }));
  function simulateSeatPilot(inp, P, o, prm) {
    const n = RUNS, { roles, pr, lift } = prm, ro = roles[0], p = pr[0], pl = seatPilotPlan(inp), pd = seatPilotDraws(), learn = !!inp.learnGroups, e = seatPilotErrOf(inp);
    const q = seatQ(inp), price = num(inp.creditPrice, 0.01), optimize = hasOpt(P), mk = () => new Float64Array(n), zc = (z) => clamp(z, -3, 3);
    const ramp = seatRamp, cv = Math.sqrt(Math.exp(SIGMA_USER * SIGMA_USER) - 1);
    // the plan's shape from the production run: exposure of group 1 (its tasks per unit of active share x tasks, and
    // how that moves with weeks to half adoption), the rest of the rollout
    const Xi = mk();
    let X = 0, others = 0, fixed = 0, use = 0, hm = 0;
    for (let i = 0; i < n; i++) {
      const A = Math.min(0.95, p.A[i] + (optimize ? lift[i] : 0)), st = o.role[0];
      Xi[i] = st.eff[i] / Math.max(A * p.N[i], 1e-9); X += Xi[i]; use += A * p.N[i]; hm += p.half[i];
      for (let k = 1; k < roles.length; k++) others += o.role[k].val[i] - o.role[k].credit[i];
      fixed += o.seat[i] + o.other[i];
    }
    X /= n; others /= n; fixed /= n; use /= n; hm /= n;
    let cxy = 0, cxx = 0;
    for (let i = 0; i < n; i++) { cxy += (p.half[i] - hm) * (Xi[i] - X); cxx += (p.half[i] - hm) ** 2; }
    const beta = cxx > 0 ? cxy / cxx : 0;
    const out = { spend: mk(), value: mk(), net: mk(), usage: mk(), review: mk(), runaway: mk(), pass: new Uint8Array(n), aHat: mk(), cHat: mk(), perOut: mk(), fcst: mk(),
      nHat: mk(), halfHat: mk(), sHat: mk(), vHat: mk(), mHat: mk(), hHat: mk(), cwHat: mk() };
    const Aplan = Math.min(0.95, ro.active + (optimize ? num(inp.adoptLift, 0.1) : 0)), Vplan = ro.W * ro.T / 60 * ro.S * ro.r + ro.G;
    const Mplan = num(ro.missMin, 3) / 60 * ro.W, Hplan = ro.check / 60 * ro.W, crPlan = ro.cowork * ro.creditsTask * price;
    for (let i = 0; i < n; i++) {
      const A = Math.min(0.95, p.A[i] + (optimize ? lift[i] : 0)), N = p.N[i], a = p.a[i], V = p.L * p.r[i] + ro.G, M = p.M[i], H = p.H[i];
      const crTask = ro.cowork * p.cw[i] * price;
      let val = 0, cr = 0, act = 0;
      for (let s = 0; s < pl.weeks; s++) {
        const users = pl.seats * A * ramp(s, p.half[i]), tasks = users * N;
        val += tasks * (a * V - (1 - a) * M - H); cr += tasks * crTask;
        if (s >= pl.weeks - pl.live) act += users;
      }
      // what the pilot reads, each within its error: the half from the curve, then the active share it implies
      const halfHat = Math.max(1, p.half[i] + seatHalfErr(e, p.half[i]) * zc(pd.zHf[i]));
      const read = act / pl.live / pl.seats, rd = Math.hypot(0.03, Math.sqrt(Math.max(1 - read, 1e-6) / (Math.max(read, 1e-3) * pl.seats)));
      const aHat = clamp(read * Math.exp(rd * zc(pd.zA[i])) / seatRampAvg(pl, halfHat), 0, 1);
      const nHat = N * Math.exp(Math.hypot(0.03 + 0.1 * Math.exp(-pl.weeks / 8), cv / Math.sqrt(Math.max(1, read * pl.seats))) * zc(pd.zN[i]));
      const sHat = clamp(a + Math.sqrt(a * (1 - a) / e.checks) * zc(pd.zS[i]), 0, 1), vHat = V * Math.exp(e.V * zc(pd.zV[i]));
      const mHat = M * Math.exp(e.M * zc(pd.zM[i])), hHat = H * Math.exp(e.H * zc(pd.zH[i])), cwHat = p.cw[i] * Math.exp(e.cw * zc(pd.zCw[i]));
      const m = e.meas, aU = m.A ? aHat : Aplan, nU = m.N ? nHat : ro.tasks, hU = m.half ? halfHat : hm, sU = m.a ? sHat : ro.a, vU = m.r ? vHat : Vplan;
      const mU = m.M ? mHat : Mplan, hhU = m.H ? hHat : Hplan, cwU = m.cw ? cwHat : ro.creditsTask;
      const perTask = sU * vU - (1 - sU) * mU - hhU - ro.cowork * cwU * price;
      const fcst = Math.max(0, X + beta * (hU - hm)) * aU * nU * perTask + others * (learn && use > 0 ? aU * nU / use : 1) - fixed;
      const spend = pl.cost + pl.seats * q * 12 / 52 * pl.weeks + Math.max(0, cr - Math.max(0, num(inp.includedPerSeat, 0)) * 12 / 52 * pl.seats * pl.weeks * price);
      out.spend[i] = spend; out.value[i] = val; out.net[i] = val - spend; out.usage[i] = cr;
      out.aHat[i] = aHat; out.perOut[i] = perTask; out.fcst[i] = fcst; out.pass[i] = fcst >= 0 ? 1 : 0;
      out.aHat[i] = aU; out.nHat[i] = nU; out.halfHat[i] = hU; out.sHat[i] = sU; out.vHat[i] = vU; out.mHat[i] = mU; out.hHat[i] = hhU; out.cwHat[i] = cwU;
    }
    // what the pilot has to show, one term at a time, the others at the plan's likely values
    const wPlan = ro.a * Vplan - (1 - ro.a) * Mplan - Hplan - crPlan, expo = X * ro.tasks;
    // re-forecast at the plan: X A N w + others (A N / use) - fixed; solve for A, then for V and the success rate with A at plan
    const scaleP = learn && use > 0 ? Aplan * ro.tasks / use : 1;
    const perA = expo * wPlan + (learn && use > 0 ? others * ro.tasks / use : 0), wStar = expo * Aplan > 0 ? (fixed - others * scaleP) / (expo * Aplan) : null;
    // the active share that brings the re-forecast to $0: with learning, groups 2 and 3 move with it; without, they stay at the plan
    const aBar = learn ? (perA > 0 ? fixed / perA : null) : expo * wPlan > 0 ? Math.max(0, (fixed - others) / (expo * wPlan)) : null;
    const aStar = wStar === null || !(Vplan + Mplan > 0) ? null : (wStar + Mplan + Hplan + crPlan) / (Vplan + Mplan);
    const bar = { fcst: expo * Aplan * wPlan + others * scaleP - fixed, A: aBar, learn,
      V: wStar === null || !(ro.a > 0) ? null : (wStar + (1 - ro.a) * Mplan + Hplan + crPlan) / ro.a, a: aStar,
      planA: Aplan, planV: Vplan, planSuccess: ro.a, group: ro.name };
    return { po: out, bar, plan: pl, err: e };
  }

  // what moves 36-month net value most: each drawn term, averaged over groups by seats, in its worst and best tenth
  const SEAT_DRIVERS = [["A", "the weekly active share"], ["N", "tasks per active user"], ["r", "the share of saved time put to use"], ["a", "the success rate"],
    ["H", "check time per task"], ["M", "the cost of a wrong output"], ["half", "weeks to half adoption"], ["cw", "credits per task"]];
  function seatRanking(o, prm, pol) {
    const { roles, pr, lift } = prm, n = RUNS, wsum = roles.reduce((s, ro) => s + ro.seats, 0) || 1;
    const avg = (key) => Float64Array.from({ length: n }, (_, i) => roles.reduce((s, ro, k) => s + ro.seats * pr[k][key][i], 0) / wsum);
    const rows = SEAT_DRIVERS.map(([key, name]) => ({ key, name, ...tenths(avg(key), o.net) }));
    if (hasOpt(pol)) rows.push({ key: "lift", name: "the adoption program's lift", ...tenths(lift, o.net) });
    return rows.sort((x, y) => Math.abs(y.high - y.low) - Math.abs(x.high - x.low));
  }

  function summarizeSeats(o, inp, P, prm) {
    const roles = seatRoles(inp), q = seatQ(inp), n = RUNS, cal = seatCalendar(inp), K = cal.contract, [d3, d4] = cal.dates;
    const m = (x) => mean(x);
    const months = [];
    for (let mo = 0; mo < MONTHS; mo++) {
      const col = (arr) => Float64Array.from({ length: n }, (_, i) => arr[i * MONTHS + mo]);
      const c = range(col(o.cum)), se = pct(col(o.seatsM), 50), ac = pct(col(o.activeM), 50);
      months.push({ cum: c, seats: se, active: ac });
    }
    const role = roles.map((ro, k) => {
      const st = o.role[k], live = o.live[k];
      const liveM = Float64Array.from(live, (w) => (Number.isFinite(w) ? weekToMonth(w) : 37));
      const sw = m(st.seatWeeks), aw = m(st.activeWeeks);
      const seatMonths = sw * 12 / 52, activeMonths = aw * 12 / 52;
      const creditSeat = seatMonths > 0 ? m(st.credit) / seatMonths : 0;
      const plannedMin = ro.active * ro.tasks * 52 / 12 * ro.T * ro.S * ro.r;
      const meanX = aw > 0 ? m(st.creditsUser) / aw : 0;
      return {
        name: ro.name, seats: ro.seats, bought: m(st.bought),
        live: { ...range(liveM), never: share(liveM, (x) => x > 35) },
        activeShare: sw > 0 ? aw / sw : 0,
        unused: m(st.unused), seatSpend: m(st.seat), creditSpend: m(st.credit),
        costPerActive: activeMonths > 0 ? (m(st.seat) + m(st.credit)) / activeMonths : 0,
        credits: userCredits(meanX), atLimit: aw > 0 ? m(st.atLimitW) / aw : 0,
        payMinutes: ro.W > 0 ? 60 * (q + creditSeat) / ro.W : 0, plannedMinutes: plannedMin,
        netPerSeat: seatMonths > 0 ? m(st.net) / seatMonths : 0,
      };
    });
    const kR = breakEven(o.net, o.labor, 1), kU = breakEven(o.net, o.usage, 1);
    const seatsTotal = roles.reduce((s, ro) => s + ro.seats, 0) || 1;
    const rBar = roles.reduce((s, ro) => s + ro.seats * ro.r, 0) / seatsTotal;
    const aBar = roles.reduce((s, ro) => s + ro.seats * ro.active, 0) / seatsTotal;
    const h = inp.hist && inp.hist.path && inp.hist.H > 0 ? inp.hist : null, nextReview = h ? nextReviewMonth(h.H) : null;
    // each seat anniversary: seats held, the count right-sized to recent use plus headroom, and the seats short
    // of that count before the next one; savings for the months of the term inside the plan
    const renew = [0, 1].map((j) => {
      const t = j === 0 ? K.t1 : K.t2;
      if (!t || !cal.contract || (j === 0 ? K.commit : K.renew) >= MONTHS) return null;
      const mo = t.m1 - t.m0 + 1, held = o.rn.held[j], rz = o.rn.rz[j], short = o.rn.short[j];
      const save = Float64Array.from(held, (x, i) => Math.max(0, x - rz[i]) * q * mo);
      return { month: j === 0 ? K.commit : K.renew, months: mo, held: pct(held, 50), rz: pct(rz, 50), peak: pct(o.rn.peak[j], 50), save: range(save),
        groups: roles.map((ro, k) => ({ name: ro.name, held: pct(o.rn.gHeld[j][k], 50), rz: pct(o.rn.gRz[j][k], 50) })),
        shortChance: share(short, (x) => x >= 1), short: pct(Float64Array.from(short).filter((x) => x >= 1), 50) || 0 };
    });
    const seatAll = m(o.seat);
    return {
      id: P, net: range(o.net), netMean: m(o.net), lossChance: share(o.net, (x) => x < 0), spend: range(o.spend),
      parts: { value: m(o.value), miss: m(o.miss), review: m(o.review), seat: seatAll, credit: m(o.credit), other: m(o.other), net: m(o.net) },
      unused: range(o.unused), idleShare: seatAll > 0 ? m(o.unused) / seatAll : 0, credit: range(o.credit), months, role,
      breakEvenR: kR === null ? null : rBar * kR, breakEvenActive: kU === null ? null : aBar * kU, rBar, aBar,
      // the gates: when groups 2 and 3 go live, and how often by their decision dates
      dates: cal.dates, together: cal.together, contract: K,
      g3: range(o.g3), g4: range(o.g4), g3byDate: share(o.g3, (v) => v <= d3), g4byDate: share(o.g4, (v) => v <= d4),
      g3never: share(o.g3, (v) => v > 36), g4never: share(o.g4, (v) => v > 36), g4byCommit: share(o.g4, (v) => v <= K.commit),
      g3by: (mo) => share(o.g3, (v) => v <= mo), g4by: (mo) => share(o.g4, (v) => v <= mo),
      // year 1 from go-live: spend, the part paid for idle seats, and credits
      y1: range(o.y1), y1Mean: m(o.y1), y1idle: range(o.y1idle), y1idleMean: m(o.y1idle), y1credit: range(o.y1credit), y1creditMean: m(o.y1credit), y1seat: m(o.y1seat),
      atLimit: m(o.atLimit), renew,
      // Control: seats new groups took from the pool instead of buying them
      reused: range(o.reused), reusedMean: m(o.reused),
      // results to date: what is already spent, the value delivered so far, and the months still to run
      pastSpend: o.pastSpend, pastValue: range(o.pastValue), pastNet: range(Float64Array.from(o.pastValue, (v) => v - o.pastSpend)), fwdNet: range(o.fwdNet),
      fwdLoss: share(o.fwdNet, (v) => v < 0), nextReview, g3next: nextReview ? share(o.g3, (v) => v <= nextReview) : null, g4next: nextReview ? share(o.g4, (v) => v <= nextReview) : null,
      ranking: seatRanking(o, prm, P),
    };
  }

  // How sharp a rollout forecast is: the ranges a decision rests on (80 in 100 futures) and group 1's terms behind
  // them. Each task in group 1 nets success x value - misses - check time - Cowork credits, once use has ramped up.
  function seatSharpOf(s, prm, inp, P) {
    const { roles, pr, lift } = prm, ro = roles[0], p = pr[0], n = RUNS, price = num(inp.creditPrice, 0.01), opt = hasOpt(P);
    const per = new Float64Array(n), V = new Float64Array(n), A = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      V[i] = p.L * p.r[i] + ro.G; A[i] = Math.min(0.95, p.A[i] + (opt ? lift[i] : 0));
      per[i] = p.a[i] * V[i] - (1 - p.a[i]) * p.M[i] - p.H[i] - ro.cowork * p.cw[i] * price;
    }
    return { ...s, perOut: range(per), terms: { A: range(A), N: range(p.N), half: range(p.half), V: range(V), a: range(p.a), M: range(p.M), H: range(p.H), cw: range(p.cw) } };
  }
  // the ranges it needs from one run, without the full summary
  function seatSharpRun(o) {
    const col = (mo) => range(Float64Array.from({ length: RUNS }, (_, i) => o.cum[i * MONTHS + mo]));
    return { net: range(o.net), lossChance: share(o.net, (x) => x < 0), y1: range(o.y1), g3: range(o.g3), g3never: share(o.g3, (v) => v > 36), by12: col(11), by24: col(23) };
  }
  // groups 2 and 3 learn from the pilot (switch on, pilot results loaded): their weekly active share and tasks per
  // active user move by the ratio of what the pilot measured to the plan for group 1
  function seatLearned(inp) {
    const pr = inp.pilotResults, roles = seatRoles(inp);
    if (!inp.learnGroups || !pr || !(pr.planActive > 0) || !(pr.planTasks > 0) || !(pr.active >= 0) || !(pr.tasks >= 0)) return roles;
    const fA = pr.active / pr.planActive, fN = pr.tasks / pr.planTasks;
    return roles.map((ro, k) => (k === 0 ? ro : { ...ro, activeLo: Math.min(0.95, ro.activeLo * fA), active: Math.min(0.95, ro.active * fA), activeHi: Math.min(0.95, ro.activeHi * fA),
      tasksLo: ro.tasksLo * fN, tasks: ro.tasks * fN, tasksHi: ro.tasksHi * fN }));
  }
  // the Plan card for a rollout: the selected set with Plan switched the other way (seat right-sizing on or off)
  function seatPlanAltOf(x, prm, selected) {
    const flip = { ...x, plan: !planOf(x) }, a = summarizeSeats(simulateSeats(flip, selected, prm), flip, selected, prm);
    return { sel: selected, plan: flip.plan, net: a.net, lossChance: a.lossChance, y1: a.y1, renew: a.renew, fwdNet: a.fwdNet, idleShare: a.idleShare };
  }
  function seatPlanAlt(inp, selected) {
    const x = { ...SEAT_DEFAULTS, ...inp, roles: seatLearned({ ...SEAT_DEFAULTS, ...inp }) };
    return seatPlanAltOf(x, seatParams(x), selected);
  }
  function runSeats(inp, selected) {
    const x = { ...SEAT_DEFAULTS, ...inp, roles: seatLearned({ ...SEAT_DEFAULTS, ...inp }) };
    const prm = seatParams(x);
    let pilot = null;
    // a sharper forecast: the rollout as gate 2 would see it if the pilot read the plan's own numbers
    const pre = !x.pilotResults && !x.hist && x.roles.length;
    const xa = pre ? (() => { const y = seatPilotAfter(x); return { ...y, roles: seatLearned(y) }; })() : null, prmA = pre ? seatParams(xa) : null;
    const policies = SEAT_POLICIES.map((P) => {
      const o = simulateSeats(x, P.id, prm), sum = summarizeSeats(o, x, P.id, prm);
      if (!x.pilotResults && !x.hist && x.roles.length) {
        const sp = simulateSeatPilot(x, P.id, o, prm), pl = sp.plan;
        if (!pilot) pilot = { plan: pl, policies: [] };
        // the same plan with a shorter or longer pilot
        const lens = [...new Set([2, 4, 8, 12, 16, pl.weeks])].sort((a, b) => a - b);
        const lengths = lens.map((w) => {
          const xi = { ...x, pilotWeeks: w }, qq = pilotSummary(simulateSeatPilot(xi, P.id, o, prm).po, o.net, tailOf(o, w));
          return { weeks: w, cost: qq.spend.p50, pass: qq.passChance, stopWin: qq.stopChance - qq.caught * qq.straight.lossChance,
            passLose: qq.passChance * qq.passLoss, wait: qq.wait.p50, first: qq.first.net.p50, low: qq.first.net.p10, now: w === pl.weeks, adopt: seatPilotErrOf(xi).meas.A };
        });
        const sharp = { before: seatSharpOf(seatSharpRun(o), prm, x, P.id), after: seatSharpOf(seatSharpRun(simulateSeats(xa, P.id, prmA)), prmA, xa, P.id), err: sp.err };
        pilot.policies.push({ ...pilotSummary(sp.po, o.net, tailOf(o, pl.weeks)), bar: sp.bar, lengths, sharp });
      }
      return sum;
    });
    const cal = seatCalendar(x);
    const planAlt = Number.isInteger(selected) && selected >= 0 && selected < SEAT_POLICIES.length ? seatPlanAltOf(x, prm, selected) : null;
    return { q: seatQ(x), roles: x.roles, policies, pilot, dates: cal.dates, together: cal.together, contract: cal.contract, ruleOn: cal.ruleOn, early: cal.early, planAlt, plan: planOf(x) };
  }

  // The walk for a rollout: after gate 2, one sample future of the plan (Plan only) supplies results to date at
  // each gate. The sample is a typical path among the futures that release every group by the commit month: the
  // middle month for group 2, then for group 3, the middle of the adoption range, and a 36-month result closest to
  // the middle of all futures. Steps: 2 at the gate 3 decision date (a hold when group 2 opened later), 3 when
  // group 2 opened, 4 when group 3 opened (none when the two share a month), 5 at the commit month, 6 at the renewal.
  // A group live 4 weeks or more is measured: adoption and use from usage reports and billing, value, misses and
  // check time from studies whose errors shrink with the months it has run.
  const SEAT_E = { A: 0.2, N: -0.1, half: -0.2, cw: 0.1, r: 0.2, a: 0.1, M: -0.2, H: 0.1 };
  const SEAT_TRACE_W = ["seat", "credit", "other", "idle", "spend", "heldT", "actT", "popT", "share", "time", "count", "credits", "tasks"];
  function seatWalkSample(inp, opt) {
    const base = { ...SEAT_DEFAULTS, ...inp, roles: seatLearned({ ...SEAT_DEFAULTS, ...inp }), hist: null }, prm = seatParams(base), R = base.roles.length, n = RUNS;
    const o = simulateSeats(base, 0, prm), cal = seatCalendar(base), [d3, d4] = cal.dates, K = cal.contract, both = cal.together;
    // the path the walk shows, as for the custom agent: where the rule decides and gate 4 can still keep its date, a
    // hold at the gate 3 decision date and a go the month after; gate 4 on its date, or with gate 3 when they share a month
    const gi = seatGateInp(base), holdPath = cal.ruleOn && R > 1 && d3 + 1 < MONTHS && (both ? K.commit > d3 : R < 3 || g4Soonest(gi, d3 + 1) <= d4);
    const m3 = R > 1 ? (holdPath ? d3 + 1 : d3) : null, m4 = R > 2 ? (both ? m3 : Math.max(d4, g4Soonest(gi, m3))) : null;
    const all = Array.from({ length: n }, (_, r) => r);
    let cand = all.filter((r) => (R < 2 || o.g3[r] === m3) && (R < 3 || o.g4[r] === m4));
    if (!cand.length) {
      // nearest that path: every group live by month 36, closest to those months
      let best = Infinity;
      for (const r of all) {
        if ((R > 1 && o.g3[r] > 36) || (R > 2 && o.g4[r] > 36)) continue;
        const sc = (R > 1 ? Math.abs(o.g3[r] - m3) : 0) + (R > 2 ? Math.abs(o.g4[r] - m4) : 0);
        if (sc < best) { best = sc; cand = [r]; } else if (sc === best) cand.push(r);
      }
      if (!cand.length) cand = all;
    }
    // the middle of the adoption range, then the 36-month result closest to the middle of all futures
    const Aw = (r) => base.roles.reduce((s, ro, k) => s + ro.seats * prm.pr[k].A[r], 0);
    const As = cand.map(Aw).sort((a, b) => a - b), lo = As[Math.floor(0.25 * (As.length - 1))], hi = As[Math.ceil(0.75 * (As.length - 1))];
    const midA = cand.filter((r) => Aw(r) >= lo && Aw(r) <= hi), pool = midA.length ? midA : cand, medNet = pct(o.net, 50);
    const r = opt && Number.isInteger(opt.r) ? opt.r : pool.reduce((b, x) => (Math.abs(o.net[x] - medNet) < Math.abs(o.net[b] - medNet) ? x : b), pool[0]);
    // the steps, in months from go-live
    const wm = {};
    // released as soon as the rule holds: step 2 comes when the sample's group 2 opened, if before its date
    if (R > 1) { wm[2] = cal.early ? Math.min(d3, o.g3[r]) : d3; if (o.g3[r] > wm[2] && o.g3[r] <= 36) wm[3] = o.g3[r]; }
    if (R > 2 && !both && o.g4[r] <= 36 && o.g4[r] > (wm[3] || d3)) wm[4] = o.g4[r];
    const lastM = Math.max(0, ...Object.values(wm));
    wm[5] = Math.min(MONTHS - 1, Math.max(K.commit, lastM));
    if (K.t2 && K.renew > wm[5]) wm[6] = K.renew;
    const T = { held: base.roles.map(() => new Float64Array(WEEKS)), active: base.roles.map(() => new Float64Array(WEEKS)), eff: base.roles.map(() => new Float64Array(WEEKS)), cr: base.roles.map(() => new Float64Array(WEEKS)),
      snap: new Map(Object.values(wm).map((mo) => [reviewWeek(mo), null])) };
    for (const k of SEAT_TRACE_W) T[k] = new Float64Array(WEEKS);
    simulateSeats(base, 0, prm, { rs: new Map([[r, T]]) });
    const truth = base.roles.map((ro, k) => { const p = prm.pr[k]; return { A: p.A[r], N: p.N[r], half: p.half[r], cw: p.cw[r], r: p.r[r], a: p.a[r], M: p.M[r], H: p.H[r], V: p.L * p.r[r] + ro.G }; });
    const e = { ...SEAT_E, ...(opt && opt.e) };
    const r4 = (x) => Math.round(x * 1e4) / 1e4;
    const path = { held: T.held.map((a) => Array.from(a, r4)), active: T.active.map((a) => Array.from(a, r4)), eff: T.eff.map((a) => Array.from(a, r4)), cr: T.cr.map((a) => Array.from(a, r4)) };
    for (const k of ["seat", "credit", "other", "idle", "spend", "heldT", "actT"]) path[k] = Array.from(T[k], r4);
    const steps = {};
    let from = 0;
    for (const [st, mo] of Object.entries(wm)) {
      const H = reviewWeek(mo), snap = T.snap.get(H);
      const groups = base.roles.map((ro, k) => {
        const g0 = T.g[k], w = g0 === null ? -1 : H - g0;
        if (!(w >= 4)) return null;
        const tr = truth[k], months = w * 12 / 52, k6 = Math.sqrt(6 / Math.max(1, months));
        const eA = 0.03 + 0.2 * Math.exp(-w / 8), eN = 0.03 + 0.1 * Math.exp(-w / 8), eHf = w >= tr.half + 4 ? 0.5 : 2, eCw = 0.05 + 0.1 * Math.exp(-w / 8);
        const eV = Math.min(0.25, 0.1 * k6), eM = Math.min(0.4, 0.2 * k6), eH = Math.min(0.25, 0.1 * k6);
        const checks = Math.max(100, Math.round(2000 * months / 6 / 10) * 10), sdA = Math.sqrt(tr.a * (1 - tr.a) / checks);
        const rM = clamp(tr.r * Math.exp(eV * e.r), 0, 1);
        return { weeks: w, checks, A: [clamp(tr.A * Math.exp(eA * e.A), 0.02, 0.95), eA], N: [tr.N * Math.exp(eN * e.N), eN], half: [Math.max(1, tr.half + eHf * e.half), eHf],
          cw: [tr.cw * Math.exp(eCw * e.cw), eCw], r: [rM, eV], a: [clamp(tr.a + sdA * e.a, 0.3, 0.99), sdA], M: [tr.M * Math.exp(eM * e.M), eM], H: [tr.H * Math.exp(eH * e.H), eH],
          V: prm.pr[k].L * rM + ro.G };
      });
      // what came in since the last results
      let sp = 0, seat = 0, credit = 0, idle = 0, held = 0, act = 0, pop = 0, tasks = 0, credits = 0, y1 = 0, y1idle = 0;
      for (let w = from; w < H; w++) { sp += T.spend[w]; seat += T.seat[w]; credit += T.credit[w]; idle += T.idle[w]; held += T.heldT[w]; act += T.actT[w]; pop += T.popT[w]; tasks += T.tasks[w]; credits += T.credits[w]; }
      for (let w = 0; w < Math.min(H, 52); w++) { y1 += T.spend[w]; y1idle += T.idle[w]; }
      const live = snap ? snap.g.filter((x) => x !== null && x < H).length : 0;
      steps[st] = { H, month: mo, from, state: snap, meas: { groups },
        came: { weeks: H - from, spend: sp, seat, credit, idle, share: held > 0 ? act / held : 0, sharePop: pop > 0 ? act / pop : 0, tasks, credits, groupsLive: live, y1, y1idle,
          shareNow: H > 0 ? T.share[H - 1] : 0, timeNow: H > 0 ? T.time[H - 1] : 0, count: snap ? snap.count : 0, heldNow: H > 0 ? T.heldT[H - 1] : 0, activeNow: H > 0 ? T.actT[H - 1] : 0 } };
      from = H;
    }
    // why group 2 was not ready at its decision date: too soon for the rule's weeks, or the last week that broke the count
    let hold = null;
    if (wm[3] !== undefined) {
      const H2 = reviewWeek(wm[2]), need = clamp(Math.round(num(base.ruleWeeks, 8)), 1, 26);
      if (H2 < need) hold = { kind: "early", week: H2, count: T.count[H2 - 1] || 0 };
      else for (let w = H2 - 1; w >= 0; w--) {
        if (T.count[w] === 0) { hold = T.share[w] < base.ruleActive ? { kind: "active", week: w, share: T.share[w] } : { kind: "time", week: w, time: T.time[w] }; break; }
      }
      if (hold) hold.count = steps[2].state ? steps[2].state.count : 0;
    }
    const renewals = [K.commit, K.t2 ? K.renew : null].filter((mo) => mo !== null && mo < MONTHS).map((mo) => {
      const W = reviewWeek(mo), newly = base.roles.reduce((a, ro, k) => a + (T.g[k] === W ? ro.seats : 0), 0);
      return { month: mo, before: (W > 0 ? T.heldT[W - 1] : 0) + newly, after: T.heldT[W] };
    });
    return { r, truth, path, steps, hold, months: wm, g: T.g, renewals, candidates: cand.length };
  }

  return { WEEKS, MONTHS, RUNS, UNITS, DEMAND, STEPS_PLAN, TOKENS_PLAN, PRICE_PLAN, FIXED_M, BUILD, CONTROL_M, OPT_BUILD,
    REVIEW_RATE_HOUR, BURN, GATE_GAP, FIRST_G3, decisionDates, together, gateGap, g4Soonest, contractOf, reviewWeek, nextReviewMonth, walkSample, walkMonths, walkPlan, CAP_H, ALERT_BASE_H, ALERT_FLOOD, STEP_LIMIT,
    PILOT, PILOT_MIN_WEEKS, PILOT_MAX_WEEKS, PILOT_REF_LIVE, pilotPlan, pilotSample, pilotErrOf, pilotAfter, nearTo,
    POLICIES, hasCtl, hasOpt, planOf, mixName, NO_PLAN, TIERS, REACTIONS, DEFAULT_INPUTS, MODELS_DEFAULT, runModel, runChecks, modelRule, pilotBridge, bridge, commitPlan, commitYear2, modelSpec,
    RANGE_DEFAULTS, RANGE_LIMITS, RANGE_PAIRS, rangesOf, reviewCostOf, A_MAX, catchOf, reworkOf, missOf,
    SEAT_POLICIES, SEAT_DEFAULTS, SEAT_PRICING, seatPlanAlt, SEAT_SPREADS, SEAT_SPREAD_LIMITS, seatSpreadsOf, runSeats, limitStats, seatWalkSample, seatCalendar, seatPilotPlan, reviewMonthOf,
    SEAT_PILOT, SEAT_PILOT_KEYS, SEAT_MEAS_KEYS, seatPilotErrOf, seatHalfErr, seatSampleReadings, seatReadings, seatPilotLoad, seatPilotAfter };
})();
if (typeof module !== "undefined") module.exports = Sim;
