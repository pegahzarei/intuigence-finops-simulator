// Checks the formulas against the figures printed in the IntuigenceAI hosted pricing proposal, December 2026. Run: node test.cjs
const A = require("assert"), C = require("./model.js"), near = (a, b, t = 1e-6) => A(Math.abs(a - b) <= t * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const six = Object.keys(C.PRODUCTS), T = (n, ks = Object.keys(C.TYPICAL)) => Object.fromEntries(ks.map((k) => [k, C.TYPICAL[k] * n])), P = (p, use = {}) => C.price(p, use);
// individual products: each product's price, its credits, and the work those credits are sized for
for (const [k, fee, pool, ks] of [["cortex", 2000, 200, ["drawings", "pages", "tags"]], ["maven", 9000, 900, ["standard"]], ["go", 900, 90, ["voice", "lookups"]], ["kc", 1000, 100, ["experts"]], ["twin", 600, 60, ["meetings"]], ["marshal", 5000, 500, ["workflows"]]]) {
  const r = P({ way: "products", products: [k] }, T(1, ks)); near(r.cost, fee); near(r.pool, pool); near(r.credits, pool); }
let r = P({ way: "products", products: six }, T(1)); near(r.cost, 18500); near(r.pool, 1850); near(C.credits({ advflows: 20 }), 500);
// named user: $15,000, 2,250 credits, 400 of them flexible (80 standard workflows, or about 2,666 standard questions)
r = P({ way: "named", users: 1 }, T(1)); near(r.cost, 15000); near(r.pool, 2250); A.equal(C.USER, 2250); near(r.flex, 400);
near(P({ way: "named", users: 1 }, { ...T(1), workflows: 180 }).cost, 15000); near(P({ way: "named", users: 1 }, { ...T(1), workflows: 181 }).cost, 15050); near(P({ way: "named", users: 1 }, { ...T(1), standard: 8666 }).cost, 15000);
near(P({ way: "products", products: six }, { ...T(1), workflows: 180 }).cost, 22500); // "$22,500 equivalent recurring list value"
// site-wide: price, credits, the split by product, and the same credits at list price
for (const [size, fee, pool, maven, flex] of [["S", 150000, 22500, 9000, 4000], ["M", 1e6, 150000, 60000, 26667], ["L", 2.5e6, 375000, 150000, 66667]]) {
  const n = pool / 2250, use = C.typical(n); r = P({ way: "site", size }, use); near(r.cost, fee); near(r.pool, pool); near(r.by.maven, maven); near(r.flex, flex, 1e-4);
  near(P({ way: "products", products: six }, { ...use, workflows: use.workflows + flex / 5 }).cost, pool * 10, 1e-4); }
A.deepEqual(C.typical(10), { drawings: 1000, pages: 25000, tags: 10000, standard: 60000, voice: 12000, lookups: 12000, experts: 20, meetings: 2400, workflows: 1000 });
A.deepEqual([C.SITE.S.staff, C.SITE.M.staff, C.SITE.L.staff], [[40, 50], [100, 150], [500, 1000]]);
// rate card
for (const [k, c] of [["drawings", .5], ["pages", 1 / 50], ["tags", 1 / 10], ["lookups", .025], ["standard", .15], ["advanced", .75], ["deep", 3], ["voice", 1 / 20], ["experts", 50], ["hours", 10], ["meetings", 1 / 4], ["workflows", 5], ["advflows", 25], ["complex", 50]]) near(C.credits({ [k]: 1 }), c);
near(C.credits({ workflows: 10 }), 50); near(C.credits({ workflows: 100 }), 500); // top-ups
// charged once: the Cortex example, the engineers' example, and the first-year example
near(C.setup({ drawings0: 500, pages0: 5000 }), 3500); near(2000 + C.setup({ drawings0: 500, pages0: 5000 }), 5500); near(10 * 1000 + 20 * 750, 25000); near(15000 + C.setup({ drawings0: 500, pages0: 5000, services: 25000 }), 43500);
// each product has its own credits
near(P({ way: "products", products: ["cortex", "maven"] }, { standard: 1100 / .15 }).cost, 13000);
r = P({ way: "site", size: "S" }, { standard: 90000, workflows: 1500 }); near(r.over, 7000); near(r.extra, 3000); near(r.cost, 180000);
near(P({ way: "products", products: ["maven"] }, { workflows: 1 }).cost, 9050); // work for a product that is not active is all above the plan
// what is sold together
A.equal(C.missing(["twin"]), "maven"); A.equal(C.missing(["go", "cortex"]), "maven"); A.equal(C.missing(["marshal"]), "cortex"); A.equal(C.missing(["kc", "maven"]), ""); A.equal(C.missing(six), "");
A.deepEqual(C.needs({ workflows: 1 }), ["cortex", "marshal"]); A.deepEqual(C.needs({ meetings: 1 }), ["maven", "twin"]); A.deepEqual(C.needs({ lookups: 1 }), ["maven", "go"]); A.deepEqual(C.needs({}), []);
// the plan that fits
let w = C.ways({ people: 45, size: "S", use: C.typical(10) }); near(w.site.cost, 150000); near(w.named.cost, 675000); near(w.products.cost, 185000); A.equal(C.best(w), "site");
w = C.ways({ people: 10, size: "S", use: C.typical(10) }); near(w.named.cost, 150000); A.equal(C.best(w), "site");
w = C.ways({ people: 5, size: "S", use: { standard: 30000, workflows: 500, meetings: 1200, experts: 10, voice: 6000, drawings: 1000 } }); near(w.named.cost, 75000); near(w.products.cost, 86000); A.equal(C.best(w), "named");
w = C.ways({ people: 12, size: "S", use: { standard: 10000, workflows: 150 } }); A.deepEqual(w.products.products, ["maven", "marshal"]); near(w.products.cost, 14000 + 10 * (600 + 250)); A.equal(C.best(w), "products");
A.equal(C.ways({ people: 0, size: "", use: { standard: 1 } }).named, null);
// payback: the figures printed on the first page and in the example
const m = (cost, people) => Math.round(C.payback(cost, 86, people, 48).week); near(60.12 / .7, 86, .002);
A.equal(Math.round(C.payback(1.5, 86).hours * 60), 1); A.equal(Math.round(C.payback(7.5, 86).hours * 60), 5); A.equal(Math.round(C.payback(30, 86).hours * 60), 21); A.equal(Math.round(C.payback(50, 86).hours * 60), 35);
A.equal(m(15000, 1), 218); A.equal(Math.round(C.payback(15000, 86).hours), 174); A.equal(m(150000, 45), 48); A.equal(m(1e6, 125), 116); A.equal(m(2.5e6, 750), 48); A.equal(Math.round(C.payback(150000, 86).hours), 1744); A.equal(C.payback(1, 86, 0, 48).week, null);
// random plants
const R = Math.random, ks = Object.keys(C.RATE);
for (let i = 0; i < 4000; i++) {
  const use = Object.fromEntries(ks.filter(() => R() < .5).map((k) => [k, Math.round(R() * 6000 / C.RATE[k][0])])), c = C.credits(use); if (!c) continue;
  const x = { people: 1 + (R() * 80 | 0), size: "SML"[R() * 3 | 0], use }, ws = C.ways(x), k = C.best(ws);
  for (const p of Object.values(ws)) { A(p.cost >= p.fee - 1e-6); A(p.cost <= p.fee + 10 * c + 1e-6); A(p.cost >= p.fee + 10 * Math.max(0, c - p.pool) - 1e-6); near(p.credits, c); A(ws[k].cost <= p.cost + 1e-6); }
  const w2 = C.ways({ ...x, use: { ...use, standard: (use.standard || 0) + 1000 } }); for (const q of ["named", "site"]) A(w2[q].cost >= ws[q].cost - 1e-6);
  const e = C.each(ws[k].cost, use, 86); near(ks.reduce((s, q) => s + (use[q] || 0) * e(q), 0) / 60, C.payback(ws[k].cost, 86).hours);
}
// everyday amounts: four for each person in a week, two for the whole plant in a year
const ex = { q: 28, tasks: 0.5, meet: 1, voice: 6, experts: 20, drawings: 1000, more: { pages: 25000, tags: 10000, lookups: 12000 } }, y = C.yearly(ex, 45, 48);
A.deepEqual(C.example("S", 45, 48), ex); A.equal(y.standard, 60480); A.equal(y.workflows, 1080); A.equal(y.meetings, 2160); A.equal(y.voice, 12960); A.equal(y.experts, 20); A.equal(y.pages, 25000);
r = C.ways({ people: 45, size: "S", use: y }); A.equal(C.best(r), "site"); near(r.site.cost, 150000); near(r.named.cost, 675000); near(r.named.pool, 101250);
A.equal(C.example("M", 125, 48).q, 67); A.equal(C.example("M", 125, 48).tasks, 1); A.equal(C.example("L", 750, 48).q, 28); A.equal(C.example("S", 500, 48).q, 3); A.equal(C.example("S", 500, 48).tasks, 0.04); A.equal(C.yearly({ tasks: 0.04 }, 500, 48).workflows, 960); A.equal(C.example("S", 45, 52).q, 26);
// control: a split of the included credits that matches the work
const mix = { standard: 90000, workflows: 1500 }; r = P({ way: "site", size: "S" }, mix); near(r.cost, 180000); near(C.fitted(r, mix), 150000);
r = P({ way: "products", products: ["maven", "marshal"] }, mix); near(C.fitted(r, mix), r.cost);
// optimize: a credit costs $6.67 inside a bundle at full use, and more when work is left unused
let u = C.unit(P({ way: "site", size: "S" }, T(5))); near(u.full, 150000 / 22500); near(u.now, 150000 / 9250); near(u.unused, 13250); near(u.full * .15, 1); near(150000 * .15 / 11250, 2);
u = C.unit(P({ way: "named", users: 3 }, T(3))); near(u.full, 15000 / 2250); near(u.unused, 1200);
console.log("all checks pass");
