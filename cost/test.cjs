// Checks the formulas against the figures printed in the Intui Credits Pricing Model v2. Run: node test.cjs
const A = require("assert"), C = require("./model.js"), near = (a, b) => A(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const six = Object.keys(C.BOOK.products), X = (o) => ({ way: "products", products: [], people: 0, active: 0, size: "", use: {}, spare: .1, refuse: .1, simple: .3, ...o });
const T = (f, ks = Object.keys(C.TYPICAL)) => Object.fromEntries(ks.map((k) => [k, C.TYPICAL[k] * f])), P = (p, c = 0) => C.price(p, c);
// plans, slides 4, 5 and 12
near(P({ way: "products", products: six }).cost, 18500); near(P({ way: "products", products: six }).pool, 1850);
near(P({ way: "named", users: 1 }).cost, 15000); near(P({ way: "named", users: 1 }).pool, 2250);
for (const [size, fee, pool, full] of [["S", 150000, 22500, 225000], ["M", 1e6, 150000, 1.5e6], ["L", 2.5e6, 375000, 3.75e6]]) { const p = { way: "site", size }; near(P(p, pool).cost, fee); near(P(p, pool + 100).cost, fee + 1000); near(P({ way: "products", products: six }, pool).cost, full); }
// rate card, slides 5, 9 and 10: each product's representative use equals its credits
for (const [ks, c] of [[["drawings", "pages", "tags"], 200], [["standard"], 900], [["voice", "lookups"], 90], [["experts"], 100], [["meetings"], 60], [["workflows"], 500]]) near(C.credits(T(1, ks)), c);
near(C.credits(T(1)), 1850); near(C.credits({ advflows: 20 }), 500); near(C.credits({ deep: 1 }), 3); near(C.credits({ advanced: 1 }), .75); near(C.credits({ hours: 1 }), 10); near(C.credits({ complex: 1 }), 50);
// first-year example, slides 6, 7 and 8
near(C.setup({ drawings0: 500, pages0: 5000 }), 3500); near(C.setup({ us: 10, india: 20 }), 25000); near(15000 + C.setup({ drawings0: 500, pages0: 5000, us: 10, india: 20 }), 43500);
// prerequisites, slide 3
A.equal(C.missing(["twin"]), "maven"); A.equal(C.missing(["go", "cortex"]), "maven"); A.equal(C.missing(["marshal"]), "cortex"); A.equal(C.missing(["kc", "maven"]), ""); A.equal(C.missing(six), "");
A.deepEqual(C.needs({ workflows: 1 }, ["maven", "marshal"]), ["maven", "marshal"]); A.deepEqual(C.needs({ meetings: 1 }), ["maven", "twin"]);
// the example plant
const y1 = C.ways(X({ people: 10, size: "S", use: { standard: 20000, workflows: 200 } })); near(y1.products.cost, 40000); near(y1.named.cost, 150000); near(y1.site.cost, 150000);
const y2 = X({ products: ["maven", "marshal"], people: 45, size: "S", use: { standard: 90000, workflows: 1500 } }), w2 = C.ways(y2); near(w2.products.cost, 210000); near(w2.named.cost, 675000); near(w2.site.cost, 150000);
let r = C.run(y2); near(r.base, 210000); near(r.after, 150000); near(r.cut.change, 60000); A.equal(r.plan.way, "site"); near(C.run(y2, { change: false }).after, 210000);
// named users nobody uses
const n = X({ way: "named", people: 20, active: 10, use: { workflows: 3400 } }); r = C.run(n); near(r.base, 300000); A.equal(r.users, 11); near(r.cut.users, 135000); near(r.cut.change, 0); // 11 users cost $165,000, individual products $170,000
r = C.run({ ...n, use: { workflows: 2000 } }); near(r.cut.change, 200000); near(r.cut.users, 0); A.equal(r.plan.way, "products");
r = C.run(n, { change: false }); near(r.cut.users, 135000); near(C.run({ ...n, active: 0 }, { change: false }).after, 300000);
r = C.run({ ...n, use: { workflows: 8000 } }, { change: false }); A.equal(r.users, 18); near(r.cut.users, 30000);
// a product nobody uses, and steps that only help above the included credits
r = C.run(X({ products: ["maven", "twin"], use: { standard: 100 } })); near(r.cut.drop, 600); A.deepEqual(r.drop, ["twin"]); near(C.run(X({ products: six, use: { standard: 40000 } })).cut.drop, 0);
r = C.run(X({ way: "site", size: "S", use: { advanced: 1000, deep: 1000 } }), { change: false }); near(r.cut.mix + r.cut.approve, 0);
r = C.run(X({ products: ["maven"], use: { advanced: 4000, deep: 1000 } })); near(r.base, 60000); near(r.cut.approve, 3000); near(r.cut.mix, 7200);
// random plants: savings never go negative, never exceed the bill, add up, and the result never costs more than any way to buy
const R = Math.random, ks = Object.keys(C.RATE);
for (let i = 0; i < 6000; i++) {
  const way = ["products", "named", "site"][i % 3], use = Object.fromEntries(ks.filter(() => R() < .5).map((k) => [k, Math.round(R() * 6000 / C.RATE[k][0])])), people = way === "named" ? 1 + (R() * 80 | 0) : R() * 80 | 0;
  const x = X({ way, use, people, active: R() * 90 | 0, size: way === "site" ? "SML"[R() * 3 | 0] : ["", "S", "M", "L"][R() * 4 | 0], products: way === "products" ? [...new Set([...C.needs(use), ...six.filter(() => R() < .3), "maven"])] : [] });
  const q = C.run(x), w = C.ways(x); for (const k of C.STEPS) A(q.cut[k] >= -1e-6, k); near(q.base - C.STEPS.reduce((s, k) => s + q.cut[k], 0), q.after); A(q.after >= 0);
  for (const p of Object.values(w)) if (p) A(C.recordOnly(x).after <= p.cost + 1e-6); near(C.recordOnly(x).after - q.cut.approve - q.cut.mix, q.after);
}
// payback: 150,000 / 86 = 1,744 hours; / 45 people / 48 weeks = 48 minutes a week
let b = C.payback(150000, 86, 45, 48); near(b.hours, 1744.186046511628); A.equal(Math.round(b.week), 48); near(b.week * 45 * 48 / 60 * 86, 150000); A.equal(Math.round(C.payback(40000, 86, 10, 48).week), 58); A.equal(Math.round(C.payback(1.5, 86).hours * 60), 1); A.equal(C.payback(1, 86, 0, 48).week, null);
console.log("all checks pass");
