// IntuigenceAI calculator: formulas. Every price is from the IntuigenceAI hosted pricing proposal, December 2026, for one plant.
const Cost = (() => {
  const sum = (a) => a.reduce((p, q) => p + q, 0), up = (v) => (v > 1e-6 ? v : 0);
  const CREDIT = 10; // dollars for one Intui Credit of work, at list price
  // One product for a year: price, and the credits of work it includes.
  const PRODUCTS = { cortex: [2000, 200], maven: [9000, 900], go: [900, 90], kc: [1000, 100], twin: [600, 60], marshal: [5000, 500] };
  // One named user for a year: all six products, plus flexible credits that any product can use.
  const NAMED = { fee: 15000, flex: 400 }, USER = sum(Object.values(PRODUCTS).map((p) => p[1])) + NAMED.flex;
  // Everyone at one plant for a year. The credits are split like a named user's. Equipment and employee counts are indicative.
  const SITE = { S: { fee: 150000, credits: 22500, assets: 50, staff: [40, 50] }, M: { fee: 1000000, credits: 150000, assets: 500, staff: [100, 150] }, L: { fee: 2500000, credits: 375000, assets: 5000, staff: [500, 1000] } };
  // Rate card: credits for one unit of work, and the product that does it.
  const RATE = { drawings: [.5, "cortex"], pages: [.02, "cortex"], tags: [.1, "cortex"], standard: [.15, "maven"], advanced: [.75, "maven"], deep: [3, "maven"], voice: [.05, "go"], lookups: [.025, "go"],
    experts: [50, "kc"], hours: [10, "kc"], meetings: [.25, "twin"], workflows: [5, "marshal"], advflows: [25, "marshal"], complex: [50, "marshal"] };
  // The year of work one named user's credits are sized for. A small, medium or large plant is sized for 10, 66.7 or 166.7 times that.
  const TYPICAL = { drawings: 100, pages: 2500, tags: 1000, standard: 6000, voice: 1200, lookups: 1200, experts: 2, meetings: 240, workflows: 100 };
  const typical = (n) => Object.fromEntries(Object.keys(TYPICAL).map((k) => [k, Math.round(TYPICAL[k] * n)]));
  const credits = (use) => sum(Object.keys(RATE).map((k) => (use[k] || 0) * RATE[k][0]));
  const byProduct = (use) => Object.fromEntries(Object.keys(PRODUCTS).map((p) => [p, sum(Object.keys(RATE).filter((k) => RATE[k][1] === p).map((k) => (use[k] || 0) * RATE[k][0]))]));
  // Charged once: drawing pages at $5, document pages at $10 for 50, and setup work by our engineers, in dollars.
  const setup = (s) => (s.drawings0 || 0) * 5 + (s.pages0 || 0) * .2 + (s.services || 0);
  // A plan is { way, products, users, size }. Each product has its own credits. Work above them draws on the flexible credits, and then costs $10 a credit.
  function price(p, use) {
    const n = p.way === "site" ? SITE[p.size].credits / USER : p.way === "named" ? p.users : 1, on = p.way === "products" ? p.products : Object.keys(PRODUCTS);
    const fee = p.way === "site" ? SITE[p.size].fee : p.way === "named" ? NAMED.fee * p.users : sum(on.map((k) => PRODUCTS[k][0]));
    const by = Object.fromEntries(on.map((k) => [k, PRODUCTS[k][1] * n])), flex = p.way === "products" ? 0 : NAMED.flex * n, used = byProduct(use);
    const over = sum(Object.keys(used).map((k) => up(used[k] - (by[k] || 0)))), extra = up(over - flex);
    return { fee, by, flex, used, over, extra, pool: sum(Object.values(by)) + flex, credits: sum(Object.values(used)), cost: fee + CREDIT * extra };
  }
  // What the price list sells together: Maven GO and Twin need Maven, KC and Marshal need Cortex or Maven.
  function missing(l) { const has = (k) => l.includes(k); return (has("go") || has("twin")) && !has("maven") ? "maven" : (has("kc") || has("marshal")) && !has("cortex") && !has("maven") ? "cortex" : ""; }
  // The products a year of work needs.
  function needs(use) { const u = byProduct(use), l = Object.keys(PRODUCTS).filter((k) => u[k] > 0); for (let m; (m = missing(l));) l.push(m); return Object.keys(PRODUCTS).filter((k) => l.includes(k)); }
  // The same work under each of the three plans. A plan that cannot be priced yet is null.
  function ways(x) {
    const at = (p) => ({ ...p, ...price(p, x.use) }), l = needs(x.use);
    return { products: l.length ? at({ way: "products", products: l }) : null, named: x.people > 0 ? at({ way: "named", users: x.people }) : null, site: x.size ? at({ way: "site", size: x.size }) : null };
  }
  // The plan that covers the work for the smallest yearly price. On a tie, the one that covers more people.
  const best = (w) => ["site", "named", "products"].filter((k) => w[k]).sort((a, b) => w[a].cost - w[b].cost)[0];
  // The time that has to be saved for a cost to be recovered: hours in all, and minutes a week for each person.
  function payback(cost, rate, people, weeks) { const hours = cost / rate; return { hours, week: people > 0 ? hours * 60 / people / weeks : null }; }
  // Minutes one task has to save, when the yearly price is divided over the work in proportion to list prices.
  const each = (cost, use, rate) => (k) => cost * RATE[k][0] / credits(use) / rate * 60;
  // A year of work, from amounts a person can answer: questions for each person on a working day, and tasks, meeting hours and voice minutes for the plant in a week.
  const yearly = (a, people, weeks) => { const m = (v) => Math.round((v || 0) * people * weeks); return { ...(a.more || {}), drawings: a.drawings || 0, experts: a.experts || 0, standard: m(a.q), workflows: m(a.tasks), meetings: m(a.meet), voice: m(a.voice) }; };
  // The same amounts, taken from the example in the price list for a plant of that size.
  function example(size, people, weeks) {
    const t = typical(SITE[size].credits / USER), m = (v) => { const x = v / people / weeks; return x >= 1 ? Math.round(x) : x >= 0.1 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100; };
    return { q: m(t.standard), tasks: m(t.workflows), meet: m(t.meetings), voice: m(t.voice), experts: t.experts, drawings: t.drawings, more: { pages: t.pages, tags: t.tags, lookups: t.lookups } };
  }
  // Control: what a bundle costs when its credits are split across the products to match the work. The price list lets the split be adjusted at contracting.
  const fitted = (p, use) => (p.way === "products" ? p.cost : p.fee + CREDIT * up(credits(use) - p.pool));
  // Optimize: dollars for one credit of work now and when everything the plan includes is used, and the included credits not used yet.
  const unit = (p) => ({ now: p.credits > 0 ? p.cost / p.credits : null, full: p.fee / p.pool, unused: up(p.pool - (p.credits - p.extra)) });
  return { yearly, example, fitted, unit, CREDIT, PRODUCTS, NAMED, USER, SITE, RATE, TYPICAL, typical, credits, byProduct, setup, price, missing, needs, ways, best, payback, each };
})();
if (typeof module !== "undefined") module.exports = Cost;
