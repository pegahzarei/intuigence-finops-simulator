// AI cost calculator: reprices the customer's own seats and usage. No time saved, no value.
// Every cut is "same usage, before minus after", applied one after another so nothing is counted twice.
const Cost = (() => {
  const cl = (v, a, b) => Math.min(b, Math.max(a, v)), sum = (a) => a.reduce((p, q) => p + q, 0);
  // Year cost of one model's tokens. hit: share of input read from cache. Text not read from cache costs `write` extra once caching is on.
  const tokens = (m) => 12 * (m.inM * m.pIn * (m.hit * m.cached + (1 - m.hit) * (m.hit > 0 ? 1 + m.write : 1)) + m.outM * m.pOut);

  // One seat tool. first: people here who also use the first tool can drop this one.
  function tool(t, x, yes, first) {
    const keep = (a) => Math.min(t.seats, Math.ceil(a * (1 + x.spare) - 1e-9));
    const act = Math.min(t.active, t.seats), k = keep(act), one = first ? k : keep(act - Math.min(t.both || 0, act));
    // a new seat price applies once seats are dropped
    const cost = (n) => 12 * n * (n < t.seats && t.after != null ? t.after : t.price), base = 12 * t.seats * t.price;
    if (t.cancel && yes("cancel")) return { base, cancel: base, idle: 0, dup: 0, n: { cancel: t.seats, idle: 0, dup: 0 } };
    const n1 = yes("idle") ? k : t.seats, n2 = n1 - (yes("dup") ? k - one : 0);
    return { base, cancel: 0, idle: base - cost(n1), dup: cost(n1) - cost(n2), n: { cancel: 0, idle: t.seats - n1, dup: n1 - n2 } };
  }

  // IntuigenceAI price book v2, December 2026. Yearly list price and the Intui Credits it includes, for one plant.
  const BOOK = { credit: 10, named: [15000, 2250], site: { S: [150000, 22500], M: [1000000, 150000], L: [2500000, 375000] },
    products: { cortex: [2000, 200], maven: [9000, 900], go: [900, 90], kc: [1000, 100], twin: [600, 60], marshal: [5000, 500] } };
  // Yearly cost of the plan, and what giving back unused named users saves. Each user brings 2,250 credits, so giving one back
  // is a saving only while the remaining credits still cover the use. No saving is claimed when people or credits are unknown (0).
  function intui(i, spare) {
    const none = { base: 0, save: 0, drop: 0, need: 0, pool: 0, extra: 0 };
    if (!i || !i.plan) return none;
    const beyond = (pool) => Math.max(0, i.used - pool), at = (price, pool) => ({ ...none, base: price + BOOK.credit * beyond(pool), pool, extra: beyond(pool) });
    if (i.plan === "site") return at(...BOOK.site[i.size]);
    if (i.plan === "products") return at(sum(i.products.map((k) => BOOK.products[k][0])), sum(i.products.map((k) => BOOK.products[k][1])));
    const [price, each] = BOOK.named, now = at(i.users * price, i.users * each);
    if (!(i.active > 0 && i.used > 0)) return now;
    const need = Math.min(i.users, Math.ceil(Math.min(i.active, i.users) * (1 + spare) - 1e-9)), cost = (n) => n * price + BOOK.credit * beyond(n * each);
    const keep = [i.users, need, Math.floor(i.used / each), Math.ceil(i.used / each)].map((n) => cl(n, need, i.users)).reduce((a, b) => (cost(b) < cost(a) ? b : a));
    return { ...now, save: now.base - cost(keep), drop: i.users - keep, need };
  }

  // on: which cuts are switched on. Returns yearly savings per cut, the yearly bill afterwards and the next 12 months.
  function run(x, on = {}) {
    const yes = (k) => on[k] !== false, cut = {}, seats = {};
    const gone = x.tools[0] && x.tools[0].cancel && yes("cancel");
    const T = x.tools.map((t, i) => tool(t, x, yes, i === 0 || gone));
    for (const k of ["cancel", "idle", "dup"]) { cut[k] = sum(T.map((t) => t[k])); seats[k] = sum(T.map((t) => t.n[k])); }
    const own = intui(x.intui, x.spare); cut.iusers = yes("iusers") ? own.save : 0; seats.iusers = own.drop;
    // tok: usage priced from tokens, per model. other: usage known only in dollars, which only the Control cuts touch.
    let M = x.models.map((m) => ({ ...m })), tok = M.map(tokens), other = 12 * x.otherUse;
    const use0 = sum(tok) + other; let use = use0;
    const over = Math.min(x.over, use0), spikes = Math.min(x.spikes, use0 - over);
    const less = (k, amount) => { cut[k] = yes(k) ? Math.min(use, amount) : 0; use -= cut[k]; };
    less("runaway", spikes * x.capStops);
    less("limits", over * (1 - x.approved));
    less("tests", use0 > 0 ? Math.min(12 * x.tests, use0) * (use / use0) * x.skip : 0);
    const vol = use0 > 0 ? use / use0 : 0;
    M = M.map((m) => ({ ...m, inM: m.inM * vol, outM: m.outM * vol })); tok = tok.map((v) => v * vol); other *= vol;
    const start = sum(tok);
    // Optimize: the same work at a lower price, model by model. A change that would cost more is not made.
    const step = (k, change, price) => {
      const next = M.map(change || ((m) => m)), cost = next.map((m, i) => Math.min(tok[i], price ? price(m, tok[i]) : tokens(m)));
      cut[k] = yes(k) ? sum(tok) - sum(cost) : 0;
      if (yes(k)) { M = M.map((m, i) => (cost[i] < tok[i] ? next[i] : m)); tok = cost; }
    };
    step("trim", (m) => ({ ...m, inM: m.inM * (1 - x.trim) }));
    step("cache", (m) => ({ ...m, hit: Math.max(m.hit, x.hitGoal) }));
    step("model", null, (m, now) => now * (1 - x.easy) + x.easy * (tokens({ ...m, pIn: x.sIn, pOut: x.sOut }) + x.redo * now));
    step("batch", null, (m, now) => now * (1 - x.wait * x.batchOff));
    let end = sum(tok);
    cut.rebound = start > 0 ? -end * x.rebound * (1 - end / start) : 0; end -= cut.rebound;
    const beforeCommit = end + other;
    cut.commit = yes("commit") ? end * x.cover * x.discount : 0;
    use = beforeCommit - cut.commit;
    // GPUs: a rented one costs the same busy or idle, so only idle hours that can be switched off are saved.
    // Owned GPUs (gpuOwn) and storage are counted in the bill, with no saving claimed.
    const rent = 12 * (x.gpuRent || 0), fixed = (x.gpuOwn || 0) + (x.storage || 0);
    cut.gpu = yes("gpu") && rent > 0 ? rent * Math.max(0, 1 - x.gpuBusy * (1 + x.gpuSpare)) * x.gpuOff : 0;
    const base = sum(T.map((t) => t.base)) + own.base + use0 + rent + fixed, saved = sum(Object.values(cut)), after = base - saved;
    // Next 12 months: seats fall at renewal, usage changes start when ready, a running commitment is a floor.
    let year = 0;
    for (let m = 0; m < 12; m++) {
      year += sum(T.map((t, i) => t.base - (m >= x.tools[i].renew ? t.cancel + t.idle + t.dup : 0))) / 12;
      year += (own.base - (own.save > 0 && m >= x.intui.renew ? cut.iusers : 0)) / 12;
      const held = m < x.commitEnd, now = m < x.ready ? use0 : held ? beforeCommit : use;
      year += (Math.max(now, held ? x.committed : 0) + rent + fixed - (m < x.ready ? 0 : cut.gpu)) / 12;
    }
    const tech = use0 - use + cut.gpu; // yearly saving from changes the technical team makes
    if (tech > 0.5) year += x.oneTime;
    return { base, after, saved, cut, year, seats, use0, use, tech };
  }
  const RECORD = ["cancel", "idle", "dup", "iusers"], KEYS = [...RECORD, "commit", "runaway", "limits", "tests", "trim", "cache", "model", "batch", "gpu"];
  const recordOnly = (x, on = {}) => run(x, Object.fromEntries(KEYS.map((k) => [k, RECORD.includes(k) && on[k] !== false])));
  // The same plan with every estimate at its low end, then at its high end.
  const LOW = { capStops: .6, approved: 1.4, skip: .5, trim: 0, hitGoal: .67, easy: .33, redo: 2, wait: 0, rebound: 1.67, cover: .67, discount: .67, gpuOff: .5 };
  const HIGH = { capStops: 1.2, approved: .6, skip: 1.5, trim: 2, hitGoal: 1.4, easy: 1.5, redo: .5, wait: 2, rebound: .33, cover: 1.33, discount: 1.33, gpuOff: 1.5 };
  // An active count the person did not know (guess) also moves, by a fifth either way.
  const at = (x, f, u) => { const y = { ...x, tools: x.tools.map((t) => (t.guess ? { ...t, active: Math.min(t.seats, t.active * u) } : t)) }; for (const k in f) if (k in x) y[k] = cl(x[k] * f[k], 0, .95); return y; };
  const range = (x, on) => [run(at(x, HIGH, .8), on).after, run(at(x, LOW, 1.2), on).after];
  // Working backwards on first-tool seats alone: how many must go, and the most people who can be active.
  const seatsOnly = (x) => { const t = x.tools[0]; if (!t || !(t.price > 0)) return { n: Infinity, active: 0 };
    const n = Math.ceil((run(x).base - x.target) / (t.price * 12) - 1e-9); return { n, active: Math.floor((t.seats - n) / (1 + x.spare) + 1e-9) }; };

  // Daily spend pasted as text: one amount a line, or a date and an amount. Charges on the same date are added up.
  // Returns the days covered, the total and the part above the daily limit.
  function daily(text, limit) {
    const byDate = {}, plain = [];
    for (const line of text.split(/\n/)) {
      const d = line.match(/^\s*"?(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4})/), rest = d ? line.slice(d[0].length) : line;
      const a = rest.replace(/["$\s]+$/, "").match(/(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?$/), v = a && a[0] ? +a[0].replace(/,/g, "") : NaN;
      if (!(v >= 0)) continue;
      const t = d && (d[1].includes("/") ? Date.UTC(+d[1].split("/")[2], d[1].split("/")[0] - 1, +d[1].split("/")[1]) : Date.UTC(...d[1].split("-").map((n, i) => n - (i === 1))));
      if (d) byDate[t] = (byDate[t] || 0) + v; else plain.push(v);
    }
    const ts = Object.keys(byDate).map(Number), all = [...Object.values(byDate), ...plain];
    const days = plain.length + (ts.length ? Math.round((Math.max(...ts) - Math.min(...ts)) / 864e5) + 1 : 0);
    return { days, total: sum(all), above: sum(all.map((v) => Math.max(0, v - limit))), top: Math.max(0, ...all), n: all.filter((v) => v > limit).length };
  }
  return { BOOK, intui, run, recordOnly, range, seatsOnly, tokens, daily, RECORD };
})();
if (typeof module !== "undefined") module.exports = Cost;
