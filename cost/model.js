// IntuigenceAI cost calculator: formulas. Every price is from the Intui Credits Pricing Model v2, December 2026, for one plant.
const Cost = (() => {
  const sum = (a) => a.reduce((p, q) => p + q, 0), up = (v) => Math.max(0, v);
  // Yearly price and the credits it includes. Above those, every plan pays $10 a credit.
  const BOOK = { credit: 10, named: [15000, 2250], site: { S: [150000, 22500], M: [1000000, 150000], L: [2500000, 375000] },
    products: { cortex: [2000, 200], maven: [9000, 900], go: [900, 90], kc: [1000, 100], twin: [600, 60], marshal: [5000, 500] } };
  // Rate card: credits for one unit of use, and the product it belongs to.
  const RATE = { drawings: [.5, "cortex"], pages: [.02, "cortex"], tags: [.1, "cortex"], standard: [.15, "maven"], advanced: [.75, "maven"], deep: [3, "maven"], lookups: [.025, "maven"],
    voice: [.05, "go"], experts: [50, "kc"], hours: [10, "kc"], meetings: [.25, "twin"], workflows: [5, "marshal"], advflows: [25, "marshal"], complex: [50, "marshal"] };
  // The use one named user's credits are meant to cover, from the same slides. A site is a multiple of it.
  const TYPICAL = { drawings: 100, pages: 2500, tags: 1000, standard: 6000, lookups: 1200, voice: 1200, experts: 2, meetings: 240, workflows: 100 };
  const SETUP = { drawings0: 5, pages0: .2, us: 1000, india: 750 };
  const credits = (use) => sum(Object.keys(RATE).map((k) => (use[k] || 0) * RATE[k][0]));
  const setup = (s) => sum(Object.keys(SETUP).map((k) => (s[k] || 0) * SETUP[k]));
  // A plan is { way, products, users, size }. Returns what it costs with c credits used.
  function price(p, c) {
    const [fee, pool] = p.way === "site" ? BOOK.site[p.size] : p.way === "named" ? BOOK.named.map((v) => v * p.users) : [0, 1].map((i) => sum(p.products.map((k) => BOOK.products[k][i])));
    return { fee, pool, extra: up(c - pool), cost: fee + BOOK.credit * up(c - pool) };
  }
  // What the prerequisites ask for: Maven GO and Twin need Maven, KC and Marshal need Cortex or Maven.
  function missing(list) {
    const has = (k) => list.includes(k);
    if ((has("go") || has("twin")) && !has("maven")) return "maven";
    return (has("kc") || has("marshal")) && !has("cortex") && !has("maven") ? "cortex" : "";
  }
  // The products a given use needs. When either base would do, keep the one already owned.
  function needs(use, owned = []) {
    const l = [...new Set(Object.keys(RATE).filter((k) => use[k] > 0).map((k) => RATE[k][1]))];
    for (let m; (m = missing(l));) l.push(m === "cortex" && owned.includes("maven") && !owned.includes("cortex") ? "maven" : m);
    return Object.keys(BOOK.products).filter((k) => l.includes(k));
  }
  // The same use bought each way. A way we cannot price yet is null.
  function ways(x, c = credits(x.use)) {
    const own = x.way === "products" ? x.products : [], list = needs(x.use, own), at = (p) => ({ ...p, ...price(p, c) });
    return { products: list.length ? at({ way: "products", products: list }) : null, named: x.people > 0 ? at({ way: "named", users: x.people }) : null, site: x.size ? at({ way: "site", size: x.size }) : null };
  }
  const mine = (x) => ({ way: x.way, products: x.products, users: x.people, size: x.size });
  // Named users to keep: enough for the people who use it, plus spares, and more if their credits cost less than extra credits.
  function keep(x, c) {
    const need = Math.min(x.people, Math.ceil(Math.min(x.active, x.people) * (1 + x.spare) - 1e-9)), cost = (n) => price({ way: "named", users: n }, c).cost;
    return [x.people, need, Math.floor(c / BOOK.named[1]), Math.ceil(c / BOOK.named[1])].map((n) => Math.min(x.people, Math.max(need, n))).reduce((a, b) => (cost(b) < cost(a) ? b : a));
  }
  const STEPS = ["change", "users", "drop", "approve", "mix"], SURE = ["change", "users", "drop"];
  // Each step is priced on the bill the step before it left, so no dollar is counted twice.
  function run(x, on = {}) {
    const yes = (k) => on[k] !== false, c0 = credits(x.use), start = mine(x), base = price(start, c0).cost, cut = Object.fromEntries(STEPS.map((k) => [k, 0]));
    let plan = start, now = base, users = x.people, drop = [];
    if (c0 > 0) {
      let trim = start;
      if (x.way === "named" && x.active > 0 && yes("users")) { users = keep(x, c0); trim = { ...start, users }; }
      if (x.way === "products" && yes("drop")) { const l = needs(x.use, x.products).filter((k) => x.products.includes(k)); if (!missing(l)) trim = { ...start, products: l }; }
      const trimmed = price(trim, c0).cost, w = ways(x, c0);
      const best = Object.values(w).filter((p) => p && p.way !== x.way).sort((p, q) => p.cost - q.cost)[0];
      if (yes("change") && best && best.cost < Math.min(base, trimmed)) { cut.change = base - best.cost; plan = best; now = best.cost; }
      else if (trimmed < base) { cut[x.way === "named" ? "users" : "drop"] = base - trimmed; plan = trim; now = trimmed; if (x.way === "products") drop = x.products.filter((k) => !trim.products.includes(k)); }
    }
    let c = c0;
    const less = (k, by) => { if (!yes(k)) return; const v = price(plan, c - by).cost; cut[k] = now - v; now = v; c -= by; };
    const big = (k) => (x.use[k] || 0) * RATE[k][0];
    less("approve", (big("deep") + big("advflows") + big("complex")) * x.refuse);
    less("mix", (x.use.advanced || 0) * x.simple * (RATE.advanced[0] - RATE.standard[0]));
    return { base, after: now, cut, plan, credits: c0, left: c, users, drop, bill: price(start, c0) };
  }
  // The time that has to be saved for the cost to be recovered, in hours a year and in minutes a week for each person.
  function payback(cost, rate, people, weeks) { const hours = cost / rate; return { hours, week: people > 0 ? hours * 60 / people / weeks : null }; }
  const recordOnly = (x, on = {}) => run(x, { ...on, approve: false, mix: false });
  return { BOOK, RATE, TYPICAL, SETUP, STEPS, SURE, credits, setup, price, missing, needs, ways, run, payback, recordOnly };
})();
if (typeof module !== "undefined") module.exports = Cost;
