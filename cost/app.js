{
const $ = (i) => document.getElementById(i), sum = (a) => a.reduce((p, q) => p + q, 0), B = Cost.BOOK;
const num = (v) => Math.round(v).toLocaleString("en-US"), usd = (v) => (v < 0 ? "−$" : "$") + num(Math.abs(v) >= 1e4 ? Math.round(Math.abs(v) / 10) * 10 : Math.abs(v));
const big = (v) => (v >= 995000 ? "$" + (v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "\u00a0million" : usd(v)); // for sentences
const show = (v) => (v == null || v === "" ? "" : (+v).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const some = (n, one, many) => `${num(n)} ${Math.round(n) === 1 ? one : many}`;
const list = (l) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1];

/* ---------- what we sell: Intui Credits Pricing Model v2 ---------- */
const WAY = { products: "Individual products", named: "Named-user bundle", site: "Site-wide bundle" };
const PROD = { cortex: ["Cortex", "Builds and maintains the plant's knowledge"], maven: ["Maven", "A virtual engineer that answers technical questions"], go: ["Maven GO", "Voice and messaging in the field"], kc: ["KC", "Captures what your experts know"], twin: ["Twin", "An AI engineer that takes part in meetings"], marshal: ["Marshal", "Carries out engineering tasks"] };
const SITE = { S: ["Small", "About 50 pieces of equipment"], M: ["Medium", "About 500 pieces of equipment"], L: ["Large", "About 5,000 pieces of equipment"] };
// label, and whether it is asked first or kept under "Add more detail"
const USE = { drawings: ["Drawing pages updated", 1], pages: ["Document pages updated"], tags: ["Connected historian tags"], standard: ["Standard questions", 1], advanced: ["Advanced questions", 1], deep: ["Deep-analysis questions"], lookups: ["Basic lookups"], voice: ["Minutes of voice in the field", 1], experts: ["Experts interviewed, 5 hours each", 1], hours: ["Extra interview hours"], meetings: ["Meeting hours", 1], workflows: ["Standard workflows", 1], advflows: ["Advanced workflows", 1], complex: ["Complex workflows"] };
const SETUP = { drawings0: ["Drawing pages to read in", "$5 a page"], pages0: ["Document pages to read in", "$10 for 50 pages"], us: ["Days of a US-based engineer", "$1,000 a day"], india: ["Days of an India-based engineer", "$750 a day"] };
const EST = { spare: ["Spare named users to keep", "Our estimate. Replace it if you know yours."], refuse: ["Large tasks you would not approve", "Our estimate. It covers deep analyses and advanced or complex workflows."], simple: ["Advanced questions a standard one could answer", "Our estimate. An advanced question costs five times as much as a standard one."] };

const BLANK = { way: "", products: {}, people: 0, active: 0, size: "", use: {}, setup: {}, typical: false, goal: 20, target: 0, on: {}, spare: 10, refuse: 10, simple: 30 };
const EX = { ...BLANK, example: true, way: "products", products: { maven: true, marshal: true }, people: 45, size: "S", use: { standard: 90000, workflows: 1500 }, goal: null, target: 0 };
let S;
const n0 = (v) => Math.min(1e9, Math.max(0, +String(v ?? "").replace(/[^\d.]/g, "") || 0)), p0 = (v) => Math.min(100, n0(v));
function clean(o) { // anything loaded is read as plain numbers and known names, never as markup
  const pick = (keys, from, f) => Object.fromEntries(Object.keys(keys).map((k) => [k, f(from?.[k])])), s = { way: WAY[o.way] ? o.way : "", size: SITE[o.size] ? o.size : "", typical: o.typical === true, example: o.example === true };
  s.products = pick(PROD, o.products, (v) => v === true); s.use = pick(USE, o.use, n0); s.setup = pick(SETUP, o.setup, n0); s.on = Object.fromEntries(Cost.STEPS.map((k) => [k, o.on?.[k] !== false]));
  for (const k of ["people", "active"]) s[k] = Math.round(n0(o[k])); s.target = n0(o.target); for (const k in EST) s[k] = p0(o[k] ?? BLANK[k]);
  s.goal = o.goal == null ? null : p0(o.goal); return s;
}
const KEY = "intuigence-cost-v4";
const keep = () => { try { S.example ? 0 : localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const old = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && WAY[o.way] ? o : null; } catch { return null; } };
const owned = () => Object.keys(PROD).filter((k) => S.products[k]), licensed = () => (S.way === "products" ? owned() : Object.keys(PROD));
const inputs = () => ({ way: S.way, products: owned(), people: S.people, active: S.active, size: S.size, spare: S.spare / 100, refuse: S.refuse / 100, simple: S.simple / 100,
  use: Object.fromEntries(Object.entries(S.use).filter(([k]) => licensed().includes(Cost.RATE[k][1]))) });
const ready = () => Object.keys(Q).every((k) => (Q[k].if && !Q[k].if()) || !Q[k].need?.());
function work() {
  const x = inputs(), r = Cost.run(x, S.on);
  if (S.goal !== null) S.target = Math.round(r.base * (1 - S.goal / 100));
  return { x, r, sure: Cost.recordOnly(x, S.on), best: Cost.run(x), ways: Cost.ways(x) };
}

/* ---------- small pieces ---------- */
const field = (id, l, u, v, o = {}) => `<label class="field" for="${id}"><span>${l}</span><span class="in${u ? " u" + (u === "$" ? "d" : "p") : ""}">${u ? `<i>${u}</i>` : ""}<input type="text" inputmode="decimal" autocomplete="off" id="${id}" value="${v === null ? "" : show(v)}"${o.ph ? ` placeholder="${o.ph}"` : ""}></span>${o.note ? `<small>${o.note}</small>` : ""}</label>`;
const more = (id, t, body, open) => `<details id="${id}"${open ? " open" : ""}><summary>${t}</summary><div>${body}</div></details>`;
const tick = (id, on, t, s = "") => `<label class="tick" for="${id}"><input type="checkbox" id="${id}"${on ? " checked" : ""}><span><b>${t}</b>${s ? `<small>${s}</small>` : ""}</span></label>`;
const pick = (name, id, on, t, s) => tick(id, on, t, s).replace('type="checkbox"', `type="radio" name="${name}"`);
const plan = (p) => p.way === "site" ? `${SITE[p.size][0]} plant, everyone, all six products` : p.way === "named" ? `${some(p.users, "person", "people")}, all six products` : p.products.length === 6 ? "All six, shared by everyone at the plant" : `${list(p.products.map((k) => PROD[k][0]))}, shared by everyone at the plant`;
function bill() {
  let h = `<h2>What you would pay</h2>`; const x = inputs(), row = (t, s, v) => `<p><span>${t}${s ? `<small>${s}</small>` : ""}</span><b>${v}</b></p>`;
  if (!S.way || (S.way === "products" ? !owned().length : S.way === "named" ? !S.people : !S.size)) return h + `<p class="empty">It fills in as you answer.</p>`;
  const c = Cost.credits(x.use), p = { way: S.way, products: x.products, users: S.people, size: S.size }, b = Cost.price(p, c), once = Cost.setup(S.setup);
  h += row(WAY[S.way], plan(p), usd(b.fee)) + (b.extra > 0 ? row("Extra credits", `${num(b.extra)} at $${B.credit} each`, usd(B.credit * b.extra)) : "");
  return h + `<p class="total"><span>A year</span><b>${usd(b.cost)}</b></p>` + (once ? row("Setup, charged once", "", usd(once)) : "") + `<p class="empty"><small>${c > 0 ? `You use ${num(c)} credits. The plan includes ${num(b.pool)}.` : `The plan includes ${num(b.pool)} credits.`}</small></p>`;
}
// The same use, bought three ways. mark: which one to colour.
function chart(w, mark, o = {}) {
  const l = Object.keys(WAY).filter((k) => w[k]), top = Math.max(...l.map((k) => w[k].cost));
  return `<div class="ways${o.quiz ? "" : " on"}" role="list">` + Object.keys(WAY).map((k) => w[k] ? `<div class="way${k === mark ? " best" : ""}" role="listitem"><span><b>${WAY[k]}</b><small>${plan(w[k])}</small></span><span class="track"><i style="--w:${(66 * w[k].cost / top).toFixed(2)}%"></i><em>${usd(w[k].cost)}</em>${o.quiz ? `<strong aria-hidden="true">?</strong>` : ""}</span></div>` :
    `<div class="way" role="listitem"><span><b>${WAY[k]}</b></span><small>${k === "named" ? "Enter how many people will use it to see this price." : "Pick a plant size to see this price."}</small></div>`).join("") + "</div>";
}
const cheapest = (w) => Object.keys(w).filter((k) => w[k]).sort((p, q) => w[p].cost - w[q].cost)[0];

/* ---------- the questions ---------- */
const CREDIT = () => more("why-credit", "What is an Intui Credit?", `<p>It is how we measure use. One credit costs $${B.credit}. A standard engineering question uses 0.15 credits, which is $1.50. A standard workflow uses 5 credits, which is $50.</p><p>Every plan includes credits for the year. If you use more, each extra one costs $${B.credit}.</p>`);
const buyBody = () => pick("way", "way-products", S.way === "products", WAY.products, "From $2,000 a year. Pick the products you need. Everyone at the plant shares the credits.") + pick("way", "way-named", S.way === "named", WAY.named, `${usd(B.named[0])} a year for each person. All six products, with ${num(B.named[1])} credits each.`) + pick("way", "way-site", S.way === "site", WAY.site, "$150,000 to $2.5 million a year. All six products for everyone at one plant.");
const prodBody = () => Object.keys(PROD).map((k) => tick("prod-" + k, S.products[k], PROD[k][0], `${PROD[k][1]}. ${usd(B.products[k][0])} a year with ${num(B.products[k][1])} credits.`)).join("");
const sizeBody = () => Object.keys(SITE).map((k) => pick("size", "size-" + k, S.size === k, SITE[k][0], `${SITE[k][1]}. Site-wide costs ${big(B.site[k][0])} a year with ${num(B.site[k][1])} credits.`)).join("");
const peopleBody = () => `<div class="pair own">${field("people", S.way === "named" ? "People who need their own license" : "People who will use it", "", S.people || null, { ph: S.way === "named" ? "" : "Not sure" })}${S.way === "named" ? field("active", "If you already have it: people who used it in the last 28 days", "", S.active || null, { ph: "Leave empty if new" }) : ""}</div>`;
const each = (k) => { const c = Cost.RATE[k][0]; return k === "pages" ? "1 credit for 50 pages" : k === "tags" ? "1 credit for 10 tags" : k === "voice" ? "1 credit for 20 minutes" : k === "meetings" ? "1 credit for 4 hours" : `${c}${k === "complex" ? " or more" : ""} credits, $${(c * B.credit).toFixed(c * B.credit % 1 ? 2 : 0)}${k === "complex" ? " or more" : ""} each`; };
function useBody() {
  const on = licensed(), rest = Object.keys(USE).filter((k) => !USE[k][1] && on.includes(Cost.RATE[k][1])), f = (k) => field("use-" + k, USE[k][0], "", S.use[k] || null, { ph: "0", note: each(k) });
  return `<div class="chips"><button type="button" id="typical" aria-pressed="${S.typical}">Fill in typical amounts</button></div>` + on.map((p) => `<fieldset><legend>${PROD[p][0]}</legend><div class="pair top">${Object.keys(USE).filter((k) => USE[k][1] && Cost.RATE[k][1] === p).map(f).join("")}</div></fieldset>`).join("") +
   (rest.length ? more("use-more", "Add more detail", `<div class="pair top">${rest.map(f).join("")}</div>`, rest.some((k) => S.use[k] > 0)) : "") +
   more("why-typical", "Where do the typical amounts come from?", `<p>They are the example use in our price list. For each named user that is 6,000 standard questions, 100 standard workflows and 240 meeting hours a year, with smaller amounts for the other products. A plant is a multiple of that. Many teams start with less, so change them to fit yours.</p>`);
}
function typical() {
  const on = licensed(), by = S.way === "named" ? S.people : S.way === "site" ? B.site[S.size][1] / B.named[1] : 1;
  for (const k in USE) S.use[k] = on.includes(k === "lookups" ? "go" : Cost.RATE[k][1]) ? Math.round((Cost.TYPICAL[k] || 0) * by) : 0;
  S.typical = true;
}
const Q = {
 buy: { t: "How do you want to buy IntuigenceAI?", s: "Pick one. If you are not sure, pick any. The result compares all three.", body: () => buyBody() + CREDIT(), need: () => (S.way ? "" : "Pick one to go on.") },
 products: { if: () => S.way === "products", t: "Which products do you need?", s: "The credits of the products you pick go into one pool that the plant shares.", body: prodBody,
  need: () => { const m = Cost.missing(owned()); return !owned().length ? "Pick at least one product." : m === "maven" ? "Maven GO and Twin are sold with Maven. Tick Maven too." : m ? "KC and Marshal are sold with Cortex or Maven. Tick one of them too." : ""; } },
 plant: { t: () => (S.way === "site" ? "How large is the plant?" : S.way === "named" ? "How many people need it?" : "Who will use it, and how large is the plant?"), s: () => (S.way === "site" ? "The site-wide price depends on how much equipment you have." : S.way === "named" ? "Each person gets their own license." : "This lets us compare your price with the other two ways to buy. You can skip it."),
  body: () => (S.way === "site" ? sizeBody() + `<h2 class="sub2">How many people will use it?</h2><p class="hint">This lets us compare with the named-user bundle. You can leave it empty.</p>` + peopleBody() : peopleBody() + `<h2 class="sub2">How large is the plant?</h2>${S.way === "named" ? `<p class="hint">This lets us compare with the site-wide bundle. You can leave it empty.</p>` : ""}` + sizeBody()),
  need: () => (S.way === "site" && !S.size ? "Pick a size." : S.way === "named" && !S.people ? "Enter how many people need it." : "") },
 use: { t: "What will you use it for in a year?", s: "Rough numbers are fine. Fill in what applies and leave the rest empty.", body: useBody, need: () => (Cost.credits(inputs().use) > 0 ? "" : "Enter at least one amount, or press “Fill in typical amounts”.") },
 setup: { t: "What has to be set up first?", s: "This is charged once, in the first year. Leave it empty if it is done, or if you do not know yet.", body: () => `<div class="pair top">${Object.keys(SETUP).map((k) => field("setup-" + k, SETUP[k][0], "", S.setup[k] || null, { ph: "0", note: SETUP[k][1] })).join("")}</div>` + more("why-setup", "What is this for?", `<p>Before the first question can be answered, your drawings and documents have to be read in once. Our engineers also connect your systems and train your people.</p><p>An example from our price list: 500 drawing pages, 5,000 document pages and 30 engineer days cost $28,500.</p>`) },
 target: { t: "What would you like to pay a year?", s: () => `Your answers so far come to <b>${usd(work().r.base)}</b> a year.`, body: () => `<div class="chips">${[10, 20, 30, 40].map((g) => `<button type="button" data-goal="${g}" aria-pressed="${S.goal === g}">${g}% less</button>`).join("")}</div>` + field("target", "Or enter an amount for a year", "$", Math.round(work() && S.target) || null) }
};
const steps = () => Object.keys(Q).filter((k) => !Q[k].if || Q[k].if());
const say = (v) => (typeof v === "function" ? v() : v);

/* ---------- pictures ---------- */
function bar(from, to, T) {
  const t = 100 * T / from;
  return `<div class="bill" role="img" aria-label="${usd(from)} a year now, ${usd(to)} after the steps, ${usd(from - to)} saved"><div class="lab"><span>Still to pay<b>${big(to)}</b></span><span>Saved each year<b class="or">${big(from - to)}</b></span></div>
   <div class="strip"><i style="width:${100 * to / from}%"></i><em></em></div>${T > 0 && T < from ? `<div class="aim${t > 50 ? " l" : ""}" style="left:${t}%"><span>${S.example ? "Its" : "Your"} target ${big(T)}</span></div>` : ""}</div>`;
}

/* ---------- the example, told as a story ---------- */
let G = {};
const YEAR1 = Cost.ways({ way: "", people: 10, size: "S", use: { standard: 20000, workflows: 200 } }), YEAR2 = Cost.ways({ way: "", people: 45, size: "S", use: EX.use });
const PRICES = [["A basic lookup", "$0.25"], ["A standard question", "$1.50"], ["An advanced question", "$7.50"], ["A deep analysis", "$30"]];
const TALE = [
 { t: "A plant wants an AI engineer that its people can ask", s: "We made this plant up to show you how our prices work. Its engineers will ask Maven technical questions. Each answer uses Intui Credits, and one credit costs $10.",
   pic: () => `<div class="prices">${PRICES.map(([n, v]) => `<p><span>${n}</span><b><i>?</i><em>${v}</em></b></p>`).join("")}</div>`, q: "Guess what one standard question costs", o: ["$1.50", "$15", "$50"], a: ["It costs $1.50.", "A harder question uses more credits. The hardest kind, a deep analysis, costs $30."] },
 { t: "In the first year, 10 engineers use it", s: "They ask 20,000 questions. They also have Marshal carry out 200 engineering tasks, called workflows. Together that uses 4,000 credits. The plant can buy them in three ways.",
   pic: () => chart(YEAR1, "products", { quiz: true }), q: "Guess which way costs the least", o: Object.values(WAY), a: ["Individual products cost the least, at $40,000.", "The plant needs only two of the six products. It pays for those two, and $10 for each credit above the 1,400 they include."] },
 { t: "A year later, the whole plant uses it", s: "Now 45 people ask 90,000 questions and run 1,500 workflows. That uses 21,000 credits.",
   pic: () => chart(YEAR2, "site", { quiz: true }), q: "Guess which way costs the least now", o: Object.values(WAY), a: ["The site-wide bundle costs the least now, at $150,000.", "It covers everyone and includes 22,500 credits. Staying with individual products would cost $210,000 a year."] }
];
function story(n) {
  if (!S.example) S = clean(EX);
  const c = TALE[n - 1], last = TALE.length + 1, el = $("tale"); let h = `<p class="count">${n} of ${last}</p>`;
  if (c) h += `<h1>${c.t}</h1><p class="lead">${c.s}</p><div class="pic">${c.pic()}</div><div id="turn" aria-live="polite">${turn(n)}</div>`;
  else {
    const row = (t, d, v) => `<li><span>${t}<small>${d}</small></span><b>${usd(v)}</b></li>`;
    h += `<h1>The best way to buy depends on how much you use it</h1><p class="lead">For a plant this size, individual products cost less up to 15,000 credits a year. Above that, the site-wide bundle does.</p><ul class="sumup">${row("First year, individual products", "10 engineers, 4,000 credits", YEAR1.products.cost)}${row("Second year, site-wide bundle", "45 people, 21,000 credits", YEAR2.site.cost)}</ul>
     <p class="lead">A few questions will show you which one fits your plant.</p><div class="nav"><button type="button" class="main" data-go="new">Try it with my own numbers</button><button type="button" data-go="result">See the full result for this plant</button><button type="button" class="plain" data-go="story-${n - 1}">Back</button></div>`;
  }
  el.className = G[n] === undefined ? "" : "shown"; el.innerHTML = h;
}
function turn(n) {
  const c = TALE[n - 1], back = `<button type="button" class="plain" data-go="${n > 1 ? "story-" + (n - 1) : "home"}">Back</button>`;
  if (G[n] === undefined) return `<h2>${c.q}</h2><div class="chips">${c.o.map((o, i) => `<button type="button" data-guess="${i}">${o}</button>`).join("")}</div>${n > 1 ? back : ""}`;
  return `<h2>${c.a[0]}</h2><p class="lead">${c.a[1]}</p><p class="hint">You guessed: ${c.o[G[n]]}.</p><div class="nav"><button type="button" class="main" data-go="story-${n + 1}">Next</button>${back}</div>`;
}

/* ---------- the result ---------- */
const WHO = { plan: "Plan, led by the business", control: "Control, led by IT", optimize: "Optimize, led by engineering" }, SIGN = "When you sign or renew";
const calc = (p, c) => { const b = Cost.price(p, c); return b.extra > 0 ? `${usd(b.fee)} a year with ${num(b.pool)} credits, plus ${num(b.extra)} extra credits × $${B.credit} = ${usd(b.cost)}` : `${usd(b.fee)} a year with ${num(b.pool)} credits, so there is nothing extra to pay`; };
const CUT = {
 change: { g: "plan", when: SIGN, t: (r) => ({ products: `Buy ${r.plan.products?.length === 6 ? "the six products" : list((r.plan.products || []).map((k) => PROD[k][0]))} one by one instead`, named: "Buy named-user licenses instead", site: "Buy the site-wide bundle instead" })[r.plan.way],
  w: (r) => ({ products: "You use fewer credits than the bundle includes, so you pay for credits you do not need. How many people can use it at the same time is agreed in the contract.", named: "Named-user licenses include more credits for the money. Only the people you name can use it.", site: "The site-wide bundle includes more credits for the money, and everyone at the plant can use it." })[r.plan.way],
  c: (x, r) => `${S.example ? "The plant uses" : "You use"} ${num(r.credits)} credits a year. ${WAY[x.way]}: ${calc({ way: x.way, products: x.products, users: x.people, size: x.size }, r.credits)}. ${WAY[r.plan.way]}: ${calc(r.plan, r.credits)}.` },
 users: { g: "plan", when: "At your next renewal", t: (r) => `Give back ${some(S.people - r.users, "named-user license", "named-user licenses")}`, w: () => "More people have a license than use it. Keep a few spare.", c: (x, r) => `${num(x.active)} people used it. With ${S.spare}% spare, and enough credits for your use, you need ${num(r.users)}. ${num(x.people)} − ${num(r.users)} = ${num(x.people - r.users)} licenses. Now: ${calc({ way: "named", users: x.people }, r.credits)}. After: ${calc({ way: "named", users: r.users }, r.credits)}.` },
 drop: { g: "plan", when: SIGN, t: (r) => `Leave out ${list(r.drop.map((k) => PROD[k][0]))}`, w: () => "You did not list any use for this, and the other products include enough credits.", c: (x, r) => `Now: ${calc({ way: "products", products: x.products }, r.credits)}. After: ${calc(r.plan, r.credits)}.` },
 approve: { g: "control", when: "Can start at once", t: () => "Have someone approve large tasks before they run", w: () => "Deep analyses and advanced workflows use the most credits. A quick check stops the ones nobody needs.", c: (x, r, v) => `${S.refuse}% of the credits for deep analyses, advanced workflows and complex workflows = ${num(v / B.credit)} fewer extra credits × $${B.credit}.` },
 mix: { g: "optimize", when: "Can start at once", t: () => "Ask a standard question when an advanced one is not needed", w: () => "An advanced question costs $7.50 and a standard one $1.50.", c: (x, r, v) => `${num(x.use.advanced || 0)} advanced questions × ${S.simple}% × 0.6 credits less each = ${num((x.use.advanced || 0) * S.simple / 100 * .6)} credits. Of these, ${num(v / B.credit)} are extra credits × $${B.credit}.` }
};
let summary = "";
function result() {
  const { x, r, sure, best, ways } = work(), T = S.target, saved = r.base - r.after, ex = S.example, w1 = { ...ways }, once = Cost.setup(S.setup), guess = sure.after - r.after;
  // show what the visitor picked, exactly as they picked it, beside the two others
  w1[S.way] = { ...{ way: S.way, products: x.products, users: S.people, size: S.size }, ...r.bill };
  const low = cheapest(w1), all = Object.values(w1).every(Boolean), other = Object.keys(WAY).some((k) => k !== S.way && w1[k]);
  $("edit").textContent = ex ? "Use my own numbers" : "Edit my answers"; $("edit").dataset.go = ex ? "new" : "buy";
  $("top").innerHTML = (ex ? `<p class="hint">This is the made-up plant from the example, in its second year.</p>` : S.typical ? `<p class="hint">This uses the typical amounts from our price list, not your own use.</p>` : "") +
   (saved > 1 ? `<h1>${ex ? "It" : "You"} could pay ${big(r.after)} a year instead of ${big(r.base)}</h1>${bar(r.base, r.after, T)}<p class="lead">${sure.after >= r.base - 1 ? "The saving is an estimate." : guess > 1 ? `${usd(r.base - sure.after)} of the saving comes from our price list and ${ex ? "its" : "your"} own numbers. The rest is an estimate.` : `This comes from our price list and ${ex ? "its" : "your"} own numbers, with no estimates in it.`}` :
    `<h1>You would pay ${big(r.base)} a year</h1><p class="lead">${all && low === S.way ? "For this use, you picked the cheapest of the three ways to buy." : "We found nothing that lowers it with the numbers you gave us."}`) +
   (T > 0 && T < r.base ? ` ${r.after <= T ? "It reaches the target." : `That is still ${usd(r.after - T)} above the target. Using fewer credits would have to cover the rest.`} <button type="button" class="link" data-go="target">Change the target</button>` : "") + "</p>";
  const even = S.size ? B.site[S.size][0] / B.credit : 0;
  $("three").innerHTML = chart(w1, other ? low : "") + (even ? `<p class="small">For a ${SITE[S.size][0].toLowerCase()} plant, individual products cost less than the site-wide bundle up to ${num(even)} credits a year. ${ex ? "This plant uses" : "You use"} ${num(r.credits)}.</p>` : "");
  const l = Cost.STEPS.filter((k) => best.cut[k] > 1 || r.cut[k] > 1), open = new Set([...document.querySelectorAll("#list details[open]")].map((d) => d.id)), focus = document.activeElement?.id;
  const inside = r.bill.extra <= 0;
  $("list").innerHTML = (l.length ? `<ol>${l.map((k) => { const q = r.cut[k] > 1 ? r : best, v = q.cut[k]; return `<li class="${S.on[k] ? "" : "off"}"><div class="act"><h3>${CUT[k].t(q)}</h3><b>${S.on[k] ? usd(r.cut[k]) : "Left out"}</b></div><p>${CUT[k].w(q)}</p><p class="meta">${WHO[CUT[k].g]}. ${CUT[k].when}. <span class="${Cost.SURE.includes(k) ? "yes" : ""}">${Cost.SURE.includes(k) ? "From the price list" : "Estimate"}</span></p>${more("how-" + k, "Show the math", `<p>${CUT[k].c(x, q, v)}</p>${tick("on-" + k, S.on[k], "Count this step")}`)}</li>`; }).join("")}</ol>` : `<p>There is no step to take for these numbers.</p>`) +
   (inside ? `<p class="small">Your use fits in the credits ${S.way === "products" ? "the products include" : "the bundle includes"}, so using fewer credits does not lower the bill.</p>` : "");
  for (const id of open) if ($(id)) $(id).open = true; if (focus?.startsWith("on-")) $(focus)?.focus();
  $("first").innerHTML = once ? `<p>The first year also has ${usd(once)} for setup, charged once. ${saved > 1 ? `With the steps above, the first year comes to ${big(r.after + once)}` : `The first year comes to ${big(r.base + once)}`}, and each year after that to ${big(r.after)}.</p>` : `<p>Reading in your drawings and documents, and our engineers' setup days, are charged once and are not in these numbers. ${ex ? "" : `<button type="button" class="link" data-go="setup">Add them</button>`}</p>`;
  $("first").innerHTML += `<p>These are list prices for one plant from December 2026. Your contract may differ.</p>`;
  const done = l.filter((k) => S.on[k] && r.cut[k] > 1);
  summary = [`IntuigenceAI, ${WAY[S.way].toLowerCase()}: ${usd(r.base)} a year`, `Credits used: ${num(r.credits)} a year`, "", "The same use, bought three ways:", ...Object.keys(WAY).filter((k) => w1[k]).map((k) => `${WAY[k]} (${plan(w1[k])}): ${usd(w1[k].cost)} a year`), ...(done.length ? ["", ...done.map((k, i) => `${i + 1}. ${CUT[k].t(r)}: saves ${usd(r.cut[k])} a year${Cost.SURE.includes(k) ? "" : " (estimate)"}`), `After these steps: ${usd(r.after)} a year`] : []), ...(once ? ["", `Setup, charged once: ${usd(once)}`] : []), "", "List prices for one plant, December 2026."].join("\n");
}
function numbers() {
  const open = new Set([...document.querySelectorAll("#all details[open]")].map((d) => d.id));
  $("all").innerHTML = more("all-plan", "How you buy it", buyBody() + (S.way === "products" ? `<h3>Products</h3>` + prodBody() : "") + `<h3>People</h3>${peopleBody()}<h3>Plant size</h3>${sizeBody()}`) + more("all-use", "What you use in a year", useBody().replace(/<details id="why-typical".*$/s, "")) + more("all-setup", "Setup, charged once", Q.setup.body().replace(/<details.*$/s, "")) +
   more("all-est", "Estimates", Object.keys(EST).filter((k) => k !== "spare" || S.way === "named").map((k) => field(k, EST[k][0], "%", S[k], { note: EST[k][1] })).join("")) +
   more("all-method", "How the calculation works", `<p>We turn your use into credits with our rate card. Then we price those credits in each of the three ways to buy: the yearly price of the plan, plus $${B.credit} for each credit above the ones it includes.</p><p>For individual products we count only the products your use needs. Each step starts from the bill the step before it left, so no dollar is counted twice.</p><p>We do not count time saved or other benefits. This page is only about what you pay.</p>`) +
   more("all-save", "Save or load your numbers", `<p>Your answers stay in this browser. To move them to another computer, copy them into a file and load it there.</p><p><button type="button" id="copynum">Copy my numbers</button> <span id="saved" role="status"></span></p><p><label for="load">Load a file with saved numbers</label><input type="file" id="load" accept=".json,.txt,application/json"></p><label for="paste">Or paste saved numbers</label><textarea id="paste"></textarea>`);
  for (const id of open) if ($(id)) $(id).open = true;
}

/* ---------- moving around ---------- */
const go = (v) => { if (location.hash.slice(1) === v) view(); else location.hash = v; };
let was = "";
function view() {
  let v = location.hash.slice(1); const n = +(v.match(/^story-([1-4])$/) || [])[1];
  if ((v !== "result" && !n && !steps().includes(v)) || (v === "result" && !ready())) v = "";
  document.body.dataset.view = v === "result" ? "result" : n ? "story" : v ? "ask" : "cover";
  if (!v) $("resume").hidden = !old(); else if (n) story(n); else if (v === "result") { $("q").innerHTML = ""; numbers(); result(); } else ask(v);
  if (was !== v) { scrollTo(0, 0); const h = document.querySelector(v === "result" ? "#top h1" : n ? "#tale h1" : v ? "#q h1" : null); if (h && was !== "") { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  was = v;
}
function ask(v) {
  const st = steps(), i = st.indexOf(v), q = Q[v]; $("all").innerHTML = "";
  $("q").innerHTML = `<p class="count">Question ${i + 1}${v === "buy" ? "" : ` of ${st.length}`}</p><h1>${say(q.t)}</h1><p class="lead">${say(q.s)}</p><div class="body">${q.body()}</div><p id="need" class="need" role="alert"></p><div class="nav"><button type="button" class="main" id="next">${i === st.length - 1 ? "Show my result" : "Next"}</button><button type="button" class="plain" id="back">Back</button></div>`;
  $("bill").innerHTML = bill();
}
function start(o, v) { S = clean(o); go(v); view(); }
const loadIn = (t) => { let o; try { o = JSON.parse(t); } catch {} const before = S; if (o && WAY[o.way]) { S = clean({ ...o, example: false }); if (ready()) { keep(); numbers(); result(); scrollTo(0, 0); return; } S = before; } $("saved").textContent = "These are not saved numbers from this version of the page."; };
const inResult = () => document.body.dataset.view === "result";
const again = (id) => { if (inResult()) { numbers(); if (ready()) result(); } else ask(location.hash.slice(1)); $(id)?.focus(); };

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset, v = location.hash.slice(1);
  if (d.go === "new") return start(BLANK, "buy");
  if (d.go === "example") { G = {}; return start(EX, "story-1"); }
  if (d.guess !== undefined) { const n = +v.slice(6); G[n] = +d.guess; $("tale").className = "shown"; $("turn").innerHTML = turn(n); const h = $("turn").firstElementChild; h.tabIndex = -1; h.focus({ preventScroll: true }); $("turn").scrollIntoView({ block: "nearest" }); return; }
  if (d.go === "resume") { const o = old(); if (o) { S = clean(o); go(ready() ? "result" : "buy"); } return; }
  if (d.go === "home") { location.hash = ""; return; }
  if (d.go) return go(d.go);
  if (b.id === "next") { const w = Q[v].need?.(); if (w) { $("need").textContent = w; return; } const st = steps(); return go(st[st.indexOf(v) + 1] || "result"); }
  if (b.id === "back") { const st = steps(), i = st.indexOf(v); return i ? go(st[i - 1]) : (location.hash = ""); }
  if (b.id === "typical") { typical(); keep(); return again("typical"); }
  if (d.goal) { S.goal = +d.goal; ask("target"); keep(); document.querySelector(`[data-goal="${d.goal}"]`).focus(); return; }
  const copy = async (t, id) => { try { await navigator.clipboard.writeText(t); $(id).textContent = "Copied."; } catch { $(id).textContent = "Your browser did not allow copying."; } };
  if (b.id === "copysum") copy(summary, "copied");
  if (b.id === "copynum") copy(JSON.stringify(S, null, 1), "saved");
});
document.addEventListener("input", (e) => {
  const el = e.target, id = el.id, [a, k] = id.split("-"), n = n0(el.value);
  if (id === "paste") return el.value.trim() ? loadIn(el.value) : 0;
  if (a === "way" || a === "size") { S[a] = k; if (a === "way") S.typical = false; keep(); if (inResult() && a === "way") { again(id); if (!ready()) wait(); return; } }
  else if (a === "prod") { S.products[k] = el.checked; if (inResult()) { again(id); if (!ready()) wait(); keep(); return; } }
  else if (a === "use") { S.use[k] = n; S.typical = false; $("typical")?.setAttribute("aria-pressed", false); }
  else if (a === "setup") S.setup[k] = n;
  else if (a === "on") S.on[k] = el.checked;
  else if (id === "people" || id === "active") S[id] = Math.round(n);
  else if (id === "target") { S.goal = null; S.target = n; document.querySelectorAll("[data-goal]").forEach((b) => b.setAttribute("aria-pressed", false)); }
  else if (EST[id]) S[id] = p0(el.value); else return;
  if ($("need")) $("need").textContent = "";
  keep();
  if (!inResult()) $("bill").innerHTML = bill(); else if (ready()) result(); else wait();
});
// A change under "Change any number" can leave something unanswered. Say what is missing instead of showing an old result.
const wait = () => { const q = steps().map((k) => Q[k].need?.()).find(Boolean); $("top").innerHTML = `<h1>One answer is missing</h1><p class="lead">${q}</p>`; for (const i of ["three", "list", "first"]) $(i).innerHTML = ""; summary = ""; };
// show thousands separators once a number has been typed
document.addEventListener("focusout", (e) => { const el = e.target; if (el.inputMode === "decimal" && el.value.trim()) el.value = show(EST[el.id] ? p0(el.value) : n0(el.value)); });
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && $("next") && document.body.dataset.view === "ask") { e.preventDefault(); e.target.blur(); $("next").click(); } });
document.addEventListener("change", async (e) => { const f = e.target.files?.[0]; if (f && e.target.id === "load") loadIn(await f.text()); });
addEventListener("hashchange", view);
S = clean(old() || BLANK);
view();
}
