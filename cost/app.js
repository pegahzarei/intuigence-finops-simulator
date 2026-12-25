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
const DONE = { drawings: "Drawing pages kept up to date", pages: "Document pages kept up to date", tags: "Historian tags connected", standard: "Standard questions answered", advanced: "Advanced questions answered", deep: "Deep analyses completed", lookups: "Basic lookups answered", voice: "Minutes of voice support in the field", experts: "Experts interviewed, 5 hours each", hours: "Extra interview hours", meetings: "Meeting hours attended", workflows: "Standard workflows carried out", advflows: "Advanced workflows carried out", complex: "Complex workflows carried out" };
const room = (p, c) => { const has = (k) => p.way !== "products" || p.products.includes(k), n = (k) => Math.floor(c / Cost.RATE[k][0] + 1e-9), a = []; if (has("marshal") && n("workflows")) a.push(some(n("workflows"), "more standard workflow", "more standard workflows")); if (has("maven") && n("standard")) a.push(some(n("standard"), "more standard question", "more standard questions")); if (!a.length && n("pages")) a.push(some(n("pages"), "more document page", "more document pages")); return a.join(" or "); };
const SETUP = { drawings0: ["Drawing pages to read in", "$5 a page"], pages0: ["Document pages to read in", "$10 for 50 pages"], us: ["Days of a US-based engineer", "$1,000 a day"], india: ["Days of an India-based engineer", "$750 a day"] };
const link = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
const RATE86 = `${link("https://www.bls.gov/ooh/architecture-and-engineering/chemical-engineers.htm", "Median pay of a US chemical engineer")}, $60.12 an hour, divided by 70%, because ${link("https://www.bls.gov/news.release/ecec.htm", "wages are 70% of what private employers spend on staff")}. The rest is benefits.`;
const span = (m) => { const q = Math.round(m); if (q < 1) return "under a minute"; if (q < 60) return some(q, "minute", "minutes"); const h = Math.floor(q / 60), l = q % 60; return some(h, "hour", "hours") + (l && h < 10 ? " " + some(l, "minute", "minutes") : ""); };
const EST = { spare: ["Spare named users to keep", "Our estimate. Replace it if you know yours."], refuse: ["Large tasks you would not approve", "Our estimate, not counted unless you ask for it. It covers deep analyses and advanced or complex workflows."], simple: ["Advanced questions a standard one could answer", "Our estimate, not counted unless you ask for it. An advanced question costs five times as much as a standard one."] };

const BLANK = { way: "", products: {}, people: 0, active: 0, size: "", use: {}, setup: {}, typical: false, target: 0, on: {}, spare: 10, refuse: 10, simple: 30, rate: 86, weeks: 48 };
const EX = { ...BLANK, example: true, way: "products", products: { maven: true, marshal: true }, people: 45, size: "S", use: { standard: 90000, workflows: 1500 }, target: 0 };
let S;
const n0 = (v) => Math.min(1e9, Math.max(0, +String(v ?? "").replace(/[^\d.]/g, "") || 0)), p0 = (v) => Math.min(100, n0(v));
function clean(o) { // anything loaded is read as plain numbers and known names, never as markup
  const pick = (keys, from, f) => Object.fromEntries(Object.keys(keys).map((k) => [k, f(from?.[k])])), s = { way: WAY[o.way] ? o.way : "", size: SITE[o.size] ? o.size : "", typical: o.typical === true, example: o.example === true };
  s.products = pick(PROD, o.products, (v) => v === true); s.use = pick(USE, o.use, n0); s.setup = pick(SETUP, o.setup, n0); s.on = Object.fromEntries(Cost.STEPS.map((k) => [k, Cost.SURE.includes(k) ? o.on?.[k] !== false : o.on?.[k] === true]));
  for (const k of ["people", "active"]) s[k] = Math.round(n0(o[k])); s.target = n0(o.target); for (const k in EST) s[k] = p0(o[k] ?? BLANK[k]);
  s.rate = n0(o.rate) || BLANK.rate; s.weeks = Math.min(52, n0(o.weeks) || BLANK.weeks); return s;
}
const KEY = "intuigence-cost-v42";
const keep = () => { try { S.example ? 0 : localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const old = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && WAY[o.way] ? o : null; } catch { return null; } };
const owned = () => Object.keys(PROD).filter((k) => S.products[k]), licensed = () => (S.way === "products" ? owned() : Object.keys(PROD));
const inputs = () => ({ way: S.way, products: owned(), people: S.people, active: S.active, size: S.size, spare: S.spare / 100, refuse: S.refuse / 100, simple: S.simple / 100,
  use: Object.fromEntries(Object.entries(S.use).filter(([k]) => licensed().includes(Cost.RATE[k][1]))) });
const ready = () => Object.keys(Q).every((k) => (Q[k].if && !Q[k].if()) || !Q[k].need?.());
function work() {
  const x = inputs(), r = Cost.run(x, S.on);
  return { x, r, sure: Cost.recordOnly(x, S.on), best: Cost.run(x), ways: Cost.ways(x) };
}

/* ---------- small pieces ---------- */
const field = (id, l, u, v, o = {}) => `<label class="field" for="${id}"><span>${l}</span><span class="in${u ? " u" + (u === "$" ? "d" : "p") : ""}">${u ? `<i>${u}</i>` : ""}<input type="text" inputmode="decimal" autocomplete="off" id="${id}" value="${v === null ? "" : show(v)}"${o.ph ? ` placeholder="${o.ph}"` : ""}></span>${o.note ? `<small>${o.note}</small>` : ""}</label>`;
const more = (id, t, body, open) => `<details id="${id}"${open ? " open" : ""}><summary>${t}</summary><div>${body}</div></details>`;
const tick = (id, on, t, s = "") => `<label class="tick" for="${id}"><input type="checkbox" id="${id}"${on ? " checked" : ""}><span><b>${t}</b>${s ? `<small>${s}</small>` : ""}</span></label>`;
const pick = (name, id, on, t, s) => tick(id, on, t, s).replace('type="checkbox"', `type="radio" name="${name}"`);
const plan = (p) => p.way === "site" ? `${SITE[p.size][0]} plant, everyone, all six products` : p.way === "named" ? `${some(p.users, "person", "people")}, all six products` : p.products.length === 6 ? "All six, shared by everyone at the plant" : `${list(p.products.map((k) => PROD[k][0]))}, shared by everyone at the plant`;
function bill() {
  let h = `<h2>Your plan</h2>`; const x = inputs(), row = (t, s, v) => `<p><span>${t}${s ? `<small>${s}</small>` : ""}</span><b>${v}</b></p>`;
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
const bestFit = (w) => Object.keys(w).filter((k) => w[k]).sort((p, q) => w[p].cost - w[q].cost)[0];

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
 buy: { t: "Which plan do you want to start from?", s: "Pick one. The result shows the same work under all three.", body: () => buyBody() + CREDIT(), need: () => (S.way ? "" : "Pick one to go on.") },
 products: { if: () => S.way === "products", t: "Which products do you need?", s: "The credits of the products you pick go into one pool that the plant shares.", body: prodBody,
  need: () => { const m = Cost.missing(owned()); return !owned().length ? "Pick at least one product." : m === "maven" ? "Maven GO and Twin are sold with Maven. Tick Maven too." : m ? "KC and Marshal are sold with Cortex or Maven. Tick one of them too." : ""; } },
 plant: { t: () => (S.way === "site" ? "How large is the plant?" : S.way === "named" ? "How many people need it?" : "Who will use it, and how large is the plant?"), s: () => (S.way === "site" ? "The site-wide price depends on how much equipment you have." : S.way === "named" ? "Each person gets their own license." : "This lets us work out the payback for each person and compare the three plans. You can skip it."),
  body: () => (S.way === "site" ? sizeBody() + `<h2 class="sub2">How many people will use it?</h2><p class="hint">This lets us work out the payback for each person. You can leave it empty.</p>` + peopleBody() : peopleBody() + `<h2 class="sub2">How large is the plant?</h2>${S.way === "named" ? `<p class="hint">This lets us compare with the site-wide bundle. You can leave it empty.</p>` : ""}` + sizeBody()),
  need: () => (S.way === "site" && !S.size ? "Pick a size." : S.way === "named" && !S.people ? "Enter how many people need it." : "") },
 use: { t: "What work will you give it in a year?", s: "Rough numbers are fine. Fill in what applies and leave the rest empty.", body: useBody, need: () => (Cost.credits(inputs().use) > 0 ? "" : "Enter at least one amount, or press “Fill in typical amounts”.") },
 setup: { t: "What has to be set up first?", s: "This is charged once, in the first year. Leave it empty if it is done, or if you do not know yet.", body: () => `<div class="pair top">${Object.keys(SETUP).map((k) => field("setup-" + k, SETUP[k][0], "", S.setup[k] || null, { ph: "0", note: SETUP[k][1] })).join("")}</div>` + more("why-setup", "What is this for?", `<p>Before the first question can be answered, your drawings and documents have to be read in once. Our engineers also connect your systems and train your people.</p><p>An example from our price list: 500 drawing pages, 5,000 document pages and 30 engineer days cost $28,500.</p>`) },
 time: { t: "What does an hour of their time cost you?", s: "Include pay and benefits. We use it to work out how much time has to be saved for the investment to pay for itself.", body: () => field("rate", "Cost of one hour", "$", S.rate, { note: RATE86 }) }
};
const steps = () => Object.keys(Q).filter((k) => !Q[k].if || Q[k].if());
const say = (v) => (typeof v === "function" ? v() : v);

/* ---------- pictures ---------- */
// One 40-hour week, with the time that has to be saved marked on it.
const week = (m) => `<div class="wk" role="img" aria-label="${span(m)} is ${show(+(m / 24).toFixed(1))}% of a 40-hour week"><div class="wkbar"><i style="width:${Math.min(100, m / 24)}%"></i></div><p><span>${show(+(m / 24).toFixed(1))}% of a 40-hour week</span></p></div>`;

/* ---------- the example, told as a story ---------- */
let G = {};
const YEAR1 = Cost.ways({ way: "", people: 10, size: "S", use: { standard: 20000, workflows: 200 } }), YEAR2 = Cost.ways({ way: "", people: 45, size: "S", use: EX.use });
const PAY1 = Cost.payback(YEAR1.products.cost, 86, 10, 48).week, PAY2 = Cost.payback(YEAR2.site.cost, 86, 45, 48).week, unit = (k, rate) => span(Cost.payback(Cost.RATE[k][0] * B.credit, rate).hours * 60);
const GETS = [["standard", "A standard question"], ["advanced", "An advanced question"], ["deep", "A deep analysis"], ["workflows", "A standard workflow"]].map(([k, n]) => [n, Cost.RATE[k][0] * B.credit, unit(k, 86)]);
const TALE = [
 { t: "An engineer asks AI a question", s: "Maven, our AI engineer, charges $1.50 to answer a standard question. An hour of an engineer's time costs a US employer about $86.",
   pic: () => `<div class="prices">${GETS.map(([n, c, v]) => `<p><span>${n}<small>$${c.toFixed(c % 1 ? 2 : 0)}</small></span><b><i>?</i><em>${v}</em></b></p>`).join("")}</div>`, q: "Guess how much time the answer has to save to pay for itself", o: ["1 minute", "10 minutes", "30 minutes"], a: ["About one minute.", "This is time saved after the engineer has checked the answer. Larger work has to save more. A standard workflow, which is an engineering task carried out step by step, has to save 35 minutes."], src: true },
 { t: "In the first year, 10 engineers use it", s: "We made this plant up. Its engineers ask 20,000 questions and run 200 workflows. That uses 4,000 Intui Credits, at $10 each. We offer three plans.",
   pic: () => chart(YEAR1, "products", { quiz: true }), q: "Guess which plan fits this work best", o: Object.values(WAY), a: ["Individual products fit best, at $40,000 a year.", `The plant takes only the two products it has work for. That pays for itself if each engineer saves ${span(PAY1)} a week.`] },
 { t: "A year later, 45 engineers use it", s: "They ask 90,000 questions and run 1,500 workflows. That uses 21,000 credits.",
   pic: () => chart(YEAR2, "site", { quiz: true }), q: "Guess which plan fits best now", o: Object.values(WAY), a: ["The site-wide bundle fits best now, at $150,000 a year.", "It covers everyone at the plant, and leaves 1,500 credits open for more work."] }
];
function story(n) {
  if (!S.example) S = clean(EX);
  const c = TALE[n - 1], last = TALE.length + 1, el = $("tale"); let h = `<p class="count">${n} of ${last}</p>`;
  if (c) h += `<h1>${c.t}</h1><p class="lead">${c.s}</p><div class="pic">${c.pic()}</div><div id="turn" aria-live="polite">${turn(n)}</div>`;
  else {
    const row = (t, d, v) => `<li><span>${t}<small>${d}</small></span><b>${span(v)} a week</b></li>`;
    h += `<h1>It pays for itself when each engineer saves ${span(PAY2)} a week</h1><div class="pic">${week(PAY2)}</div><p class="lead">$150,000 a year ÷ $86 an hour = ${num(150000 / 86)} hours. Divided over 45 engineers and 48 working weeks, that is ${span(PAY2)} a week.</p><ul class="sumup">${row("First year", "10 engineers, $40,000", PAY1)}${row("Second year", "45 engineers, $150,000", PAY2)}</ul>
     <p class="lead">One-time setup is extra. A plant can measure the time saved in a pilot and compare it with this number.</p><div class="nav"><button type="button" class="main" data-go="new">Plan it for my plant</button><button type="button" data-go="result">See the full result for this plant</button><button type="button" class="plain" data-go="story-${n - 1}">Back</button></div>`;
  }
  el.className = G[n] === undefined ? "" : "shown"; el.innerHTML = h;
}
function turn(n) {
  const c = TALE[n - 1], back = `<button type="button" class="plain" data-go="${n > 1 ? "story-" + (n - 1) : "home"}">Back</button>`;
  if (G[n] === undefined) return `<h2>${c.q}</h2><div class="chips">${c.o.map((o, i) => `<button type="button" data-guess="${i}">${o}</button>`).join("")}</div>${n > 1 ? back : ""}`;
  return `<h2>${c.a[0]}</h2><p class="lead">${c.a[1]}</p><p class="hint">You guessed: ${c.o[G[n]]}.</p>${c.src ? `<p class="hint">Where $86 comes from: ${RATE86}</p>` : ""}<div class="nav"><button type="button" class="main" data-go="story-${n + 1}">Next</button>${back}</div>`;
}

/* ---------- the result ---------- */
const WHO = { plan: "Plan, led by the business", control: "Control, led by IT", optimize: "Optimize, led by engineering" }, SIGN = "When you sign or renew";
const calc = (p, c) => { const b = Cost.price(p, c); return b.extra > 0 ? `${usd(b.fee)} a year with ${num(b.pool)} credits, plus ${num(b.extra)} extra credits × $${B.credit} = ${usd(b.cost)}` : `${usd(b.fee)} a year with ${num(b.pool)} credits, so there is nothing extra to pay`; };
const CUT = {
 change: { g: "plan", when: SIGN, t: (r) => ({ products: `Start with ${r.plan.products?.length === 6 ? "the six products" : list((r.plan.products || []).map((k) => PROD[k][0]))} as individual products`, named: "Move to named-user licenses", site: "Move to the site-wide bundle" })[r.plan.way],
  w: (r) => ({ products: "This matches the plan to the work you have today. You can move to a bundle as the work grows. How many people can use it at the same time is agreed in the contract.", named: "Each dollar covers more work, and each person has all six products. Only the people you name can use it.", site: "Each dollar covers more work, and everyone at the plant can use all six products." })[r.plan.way],
  c: (x, r) => `${S.example ? "The plant uses" : "You use"} ${num(r.credits)} credits a year. ${WAY[x.way]}: ${calc({ way: x.way, products: x.products, users: x.people, size: x.size }, r.credits)}. ${WAY[r.plan.way]}: ${calc(r.plan, r.credits)}.` },
 users: { g: "plan", when: "At your next renewal", t: (r) => `Put ${some(S.people - r.users, "unused license", "unused licenses")} to work, or return ${S.people - r.users === 1 ? "it" : "them"}`, w: () => "More people have a license than use it. Give the unused ones to people with work for them. The amount shown is what you free up if you return them.", c: (x, r) => `${num(x.active)} people used it. With ${S.spare}% spare, and enough credits for your use, you need ${num(r.users)}. ${num(x.people)} − ${num(r.users)} = ${num(x.people - r.users)} licenses. Now: ${calc({ way: "named", users: x.people }, r.credits)}. After: ${calc({ way: "named", users: r.users }, r.credits)}.` },
 drop: { g: "plan", when: SIGN, t: (r) => `Add ${list(r.drop.map((k) => PROD[k][0]))} later, when you have work for it`, w: () => "You did not list any work for it yet, and the other products include enough credits.", c: (x, r) => `Now: ${calc({ way: "products", products: x.products }, r.credits)}. After: ${calc(r.plan, r.credits)}.` },
 approve: { g: "control", when: "Can start at once", t: () => "Review the largest tasks before they run", w: () => "Deep analyses and advanced workflows use the most credits. A quick review keeps those credits for the work that matters most.", c: (x, r, v) => `${S.refuse}% of the credits for deep analyses, advanced workflows and complex workflows = ${num(v / B.credit)} fewer extra credits × $${B.credit}.` },
 mix: { g: "optimize", when: "Can start at once", t: () => "Match each question to the depth it needs", w: () => "An advanced question uses as many credits as five standard ones. Where a standard question is enough, the same credits do five times the work.", c: (x, r, v) => `${num(x.use.advanced || 0)} advanced questions × ${S.simple}% × 0.6 credits less each = ${num((x.use.advanced || 0) * S.simple / 100 * .6)} credits. Of these, ${num(v / B.credit)} are extra credits × $${B.credit}.` }
};
let summary = "";
function result() {
  const { x, r, sure, best, ways } = work(), T = S.target, saved = r.base - r.after, ex = S.example, w1 = { ...ways }, once = Cost.setup(S.setup), guess = sure.after - r.after;
  // show what the visitor picked, exactly as they picked it, beside the two others
  w1[S.way] = { ...{ way: S.way, products: x.products, users: S.people, size: S.size }, ...r.bill };
  const low = bestFit(w1), all = Object.values(w1).every(Boolean), other = Object.keys(WAY).some((k) => k !== S.way && w1[k]), after = Cost.price(r.plan, r.left), spare = Math.max(0, after.pool - r.left);
  $("edit").textContent = ex ? "Plan it for my plant" : "Edit my answers"; $("edit").dataset.go = ex ? "new" : "buy";
  const moved = r.cut.change > 1, left = T - r.after, extra = room(r.plan, left / B.credit), heads = S.way === "named" && S.active ? Math.min(S.active, S.people) : S.people, pb = Cost.payback(r.after, S.rate, heads, S.weeks), who = ex ? "engineer" : "person", much = pb.week > 2400;
  $("top").innerHTML = (ex ? `<p class="hint">This is the made-up plant from the example, in its second year.</p>` : S.typical ? `<p class="hint">This uses the typical amounts from our price list, not your own plans.</p>` : "") +
   `<h1>${much ? "Saved time alone cannot pay for this plan" : pb.week === null ? `It pays for itself when it saves ${num(pb.hours)} hours a year` : `It pays for itself when each ${who} saves ${span(pb.week)} a week`}</h1>` + (pb.week === null || much ? "" : `<div class="pic">${week(pb.week)}</div>`) +
   `<p class="lead">${usd(r.after)} a year ÷ $${show(S.rate)} an hour = ${num(pb.hours)} hours. ${pb.week === null ? `<button type="button" class="link" data-go="plant">Add the number of people</button> to see it for each person.` : `Divided over ${some(heads, who, ex ? "engineers" : "people")} and ${num(S.weeks)} working weeks, that is ${span(pb.week)} a week${much ? ", which is more than a 40-hour week" : ""}.`} Count time saved after people have checked the work.</p><p class="lead">` +
   (moved ? `This is with ${r.plan.way === "products" ? "individual products" : "the " + WAY[r.plan.way].toLowerCase()}. With ${S.way === "products" ? "individual products" : "the " + WAY[S.way].toLowerCase()}, the same work takes ${usd(r.base)}.` : saved > 1 ? `This is with the steps below. Without them, the same work takes ${usd(r.base)}.` : all && low === S.way ? "The plan you picked fits this work best of the three." : "") + (guess > 1 ? (saved - guess > 1 ? ` ${usd(guess)} of the difference is an estimate.` : " The difference is an estimate.") : "") +
   (T > 0 ? ` ${left >= 0 ? (extra ? `Your budget has ${usd(left)} left, enough for ${extra}.` : "It matches your budget.") : `That is ${usd(-left)} above your budget.`}` : "") + "</p>";
  $("get").innerHTML = `<ul class="sumup">${Object.keys(DONE).filter((k) => x.use[k] > 0).map((k) => { const c = Cost.RATE[k][0] * B.credit; return `<li><span>${USE[k][0]}<small>${num(x.use[k])} a year, $${c.toFixed(c % 1 ? 2 : 0)} each</small></span><b>${unit(k, S.rate)}</b></li>`; }).join("")}</ul>` + (spare >= 1 && room(r.plan, spare) ? `<p class="lead">The plan also leaves ${some(spare, "credit", "credits")} open. That is enough for ${room(r.plan, spare)}.</p>` : "");
  const even = S.size ? B.site[S.size][0] / B.credit : 0;
  $("three").innerHTML = chart(w1, other ? low : "") + (even ? `<p class="small">For a ${SITE[S.size][0].toLowerCase()} plant, the site-wide bundle becomes a better fit than individual products above ${num(even)} credits a year. ${ex ? "This plant uses" : "You use"} ${num(r.credits)}.</p>` : "");
  const l = Cost.STEPS.filter((k) => best.cut[k] > 1 || r.cut[k] > 1), open = new Set([...document.querySelectorAll("#list details[open]")].map((d) => d.id)), focus = document.activeElement?.id;
  $("list").innerHTML = (l.length ? `<ol>${l.map((k) => { const q = r.cut[k] > 1 ? r : best, v = q.cut[k]; return `<li class="${S.on[k] ? "" : "off"}"><div class="act"><h3>${CUT[k].t(q)}</h3><b>${S.on[k] ? "Frees " + usd(r.cut[k]) : "Not counted"}</b></div><p>${CUT[k].w(q)}</p><p class="meta">${WHO[CUT[k].g]}. ${CUT[k].when}. <span class="${Cost.SURE.includes(k) ? "yes" : ""}">${Cost.SURE.includes(k) ? "From the price list" : "Estimate"}</span></p>${more("how-" + k, "Show the math", `<p>${CUT[k].c(x, q, v)}</p>${tick("on-" + k, S.on[k], "Count this step")}`)}</li>`; }).join("")}</ol>` : `<p>This plan already fits the work you described.${spare >= 1 ? " The credits it leaves open are the place to get more from it." : ""}</p>`);
  for (const id of open) if ($(id)) $(id).open = true; if (focus?.startsWith("on-")) $(focus)?.focus();
  $("first").innerHTML = once ? `<p>The first year also has ${usd(once)} for setup, charged once. ${S.people ? `With it, the first year pays for itself when each ${who} saves ${span(Cost.payback(r.after + once, S.rate, heads, S.weeks).week)} a week. ` : ""}${saved > 1 ? `With the steps above, the first year comes to ${big(r.after + once)}` : `The first year comes to ${big(r.base + once)}`}, and each year after that to ${big(r.after)}.</p>` : `<p>Reading in your drawings and documents, and our engineers' setup days, are charged once and are not in these numbers. ${ex ? "" : `<button type="button" class="link" data-go="setup">Add them</button>`}</p>`;
  $("first").innerHTML += `<p>These are list prices for one plant from December 2026. Your contract may differ.</p>`;
  const done = l.filter((k) => S.on[k] && r.cut[k] > 1);
  summary = [much ? "Saved time alone cannot pay for this plan." : pb.week === null ? `It pays for itself when it saves ${num(pb.hours)} hours a year, at $${show(S.rate)} an hour.` : `It pays for itself when each ${who} saves ${span(pb.week)} a week, at $${show(S.rate)} an hour.`, "", `IntuigenceAI, ${WAY[S.way].toLowerCase()}: ${usd(r.base)} a year`, `Work planned: ${Object.keys(DONE).filter((k) => x.use[k] > 0).map((k) => `${DONE[k].toLowerCase()} ${num(x.use[k])}`).join(", ")} (${num(r.credits)} credits a year)`, "", "The same work under each plan:", ...Object.keys(WAY).filter((k) => w1[k]).map((k) => `${WAY[k]} (${plan(w1[k])}): ${usd(w1[k].cost)} a year`), ...(done.length ? ["", ...done.map((k, i) => `${i + 1}. ${CUT[k].t(r)}: frees ${usd(r.cut[k])} a year${Cost.SURE.includes(k) ? "" : " (estimate)"}`), `After these steps: ${usd(r.after)} a year`] : []), ...(once ? ["", `Setup, charged once: ${usd(once)}`] : []), "", "List prices for one plant, December 2026."].join("\n");
}
function numbers() {
  const open = new Set([...document.querySelectorAll("#all details[open]")].map((d) => d.id));
  $("all").innerHTML = more("all-plan", "Plan", buyBody() + (S.way === "products" ? `<h3>Products</h3>` + prodBody() : "") + `<h3>People</h3>${peopleBody()}<h3>Plant size</h3>${sizeBody()}`) + more("all-use", "Work in a year", useBody().replace(/<details id="why-typical".*$/s, "")) + more("all-setup", "Setup, charged once", Q.setup.body().replace(/<details.*$/s, "")) +
   more("all-est", "Assumptions", field("rate", "Cost of one hour of their time", "$", S.rate, { note: RATE86 }) + field("weeks", "Working weeks a year", "", S.weeks, { note: "52 weeks less four weeks off. This is our assumption." }) + field("target", "Budget for a year, if you have one", "$", S.target || null, { ph: "Not sure" }) + Object.keys(EST).filter((k) => k !== "spare" || S.way === "named").map((k) => field(k, EST[k][0], "%", S[k], { note: EST[k][1] })).join("")) +
   more("all-method", "How the calculation works", `<p>We turn the work you plan into credits with our rate card. Then we price those credits under each of the three plans: the yearly price of the plan, plus $${B.credit} for each credit above the ones it includes.</p><p>The plan that fits best is the one that covers the work for the smallest investment. For individual products we count only the products your work needs. Each step starts from the bill the step before it left, so no dollar is counted twice.</p><p>To find when it pays for itself, we divide the yearly price by the cost of an hour of your people's time. We do not claim how much time you will save. Measure that in a pilot and compare. We leave out other gains, such as avoided downtime.</p>`) +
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
  else if (id === "target") S.target = n;
  else if (id === "rate") S.rate = n || BLANK.rate;
  else if (id === "weeks") S.weeks = Math.min(52, n || BLANK.weeks);
  else if (EST[id]) S[id] = p0(el.value); else return;
  if ($("need")) $("need").textContent = "";
  keep();
  if (!inResult()) $("bill").innerHTML = bill(); else if (ready()) result(); else wait();
});
// A change under "Change any number" can leave something unanswered. Say what is missing instead of showing an old result.
const wait = () => { const q = steps().map((k) => Q[k].need?.()).find(Boolean); $("top").innerHTML = `<h1>One answer is missing</h1><p class="lead">${q}</p>`; for (const i of ["get", "three", "list", "first"]) $(i).innerHTML = ""; summary = ""; };
// show thousands separators once a number has been typed
document.addEventListener("focusout", (e) => { const el = e.target; if (el.inputMode === "decimal" && el.value.trim()) el.value = show(EST[el.id] ? p0(el.value) : n0(el.value)); });
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && $("next") && document.body.dataset.view === "ask") { e.preventDefault(); e.target.blur(); $("next").click(); } });
document.addEventListener("change", async (e) => { const f = e.target.files?.[0]; if (f && e.target.id === "load") loadIn(await f.text()); });
addEventListener("hashchange", view);
S = clean(old() || BLANK);
view();
}
