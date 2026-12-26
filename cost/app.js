{
const $ = (i) => document.getElementById(i), C = Cost;
const num = (v) => Math.round(v).toLocaleString("en-US"), usd = (v) => "$" + num(v), cents = (v) => "$" + v.toFixed(2);
const big = (v) => (v >= 995000 ? "$" + (v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "\u00a0million" : usd(v)); // for sentences
const show = (v) => (v == null || v === "" ? "" : (+v).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const some = (n, one, many) => `${num(n)} ${Math.round(n) === 1 ? one : many}`;
const list = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// a length of time in plain words, from minutes
const span = (m) => { const s = Math.round(m * 60); if (s < 60) return some(Math.max(1, s), "second", "seconds"); const q = Math.round(m); if (q < 60) return some(q, "minute", "minutes"); const h = Math.floor(q / 60), l = q % 60; return some(h, "hour", "hours") + (l && h < 10 ? " " + some(l, "minute", "minutes") : ""); };

/* ---------- what we sell: IntuigenceAI hosted pricing proposal, December 2026 ---------- */
const WAY = { products: "Individual products", named: "Named-user bundle", site: "Site-wide bundle" };
const the = (k) => (k === "products" ? "individual products" : `the ${WAY[k].toLowerCase()}`);
const PROD = { cortex: ["Cortex", "Builds the plant's knowledge from your drawings, documents and sensor data, and keeps it up to date"], maven: ["Maven", "A virtual engineer that answers technical questions"], go: ["Maven GO", "Voice and messaging for people in the field"], kc: ["KC", "Interviews your experts and captures what they know"], twin: ["Twin", "An AI engineer that takes part in meetings"], marshal: ["Marshal", "Carries out engineering tasks from start to finish"] };
const SIZE = { S: "Small", M: "Medium", L: "Large" };
// The amounts we ask for: product, question, list price, what the product does, unit.
const ASK = { q: ["maven", "Questions to Maven", "$1.50 a question", "Maven is a virtual engineer that answers technical questions", "questions"], tasks: ["marshal", "Engineering tasks for Marshal", "$50 a standard task", "Marshal carries out engineering tasks from start to finish", "tasks"],
  meet: ["twin", "Hours of meetings with Twin", "$10 for 4 hours", "Twin is an AI engineer that takes part in meetings", "hours"], voice: ["go", "Minutes of voice with Maven GO", "$10 for 20 minutes", "Maven GO is voice and messaging for people in the field", "minutes"],
  experts: ["kc", "Experts interviewed by KC", "$500 an expert, with 5 hours of interviews", "KC interviews your experts and captures what they know"], drawings: ["cortex", "Drawing pages that change, for Cortex", "$5 a page", "Cortex builds the plant's knowledge from your drawings, documents and sensor data, and keeps it up to date"] };
// Two groups, each with one basis.
const GROUP = [["Each person, in a week", ["q", "tasks", "meet", "voice"]], ["The whole plant, in a year", ["experts", "drawings"]]];
// Under "Add more detail": amounts for the whole plant in a year.
const MORE = { pages: ["Cortex: document pages that change", "$10 for 50 pages"], tags: ["Cortex: sensor tags connected from your plant historian", "$10 a year for 10 tags"], lookups: ["Maven GO: basic lookups", "$0.25 each"], advanced: ["Maven: advanced questions", "$7.50 each"], deep: ["Maven: deep-analysis questions", "$30 each"],
  hours: ["KC: extra interview hours", "$100 an hour"], advflows: ["Marshal: advanced engineering tasks", "$250 each"], complex: ["Marshal: complex engineering tasks", "$500 or more each"] };
// What a product's unused credits buy: rate-card item, and its name in a sentence.
const BUYS = { cortex: ["drawings", "drawing pages"], maven: ["standard", "questions"], go: ["voice", "minutes of voice"], kc: ["experts", "expert interviews"], twin: ["meetings", "hours of meetings"], marshal: ["workflows", "engineering tasks"] };
const SETUP = { drawings0: ["Drawing pages to read in", "$5 a page"], pages0: ["Document pages to read in", "$10 for 50 pages"], services: ["Setup work by our engineers", "They connect your systems, configure the products and train your people. We quote this for each project. The example in our price list is $25,000, for 30 days of work."] };
const link = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
const RATE86 = `${link("https://www.bls.gov/ooh/architecture-and-engineering/chemical-engineers.htm", "Median pay of a US chemical engineer")}, $60.12 an hour in May 2025, divided by 70%, because ${link("https://www.bls.gov/news.release/ecec.nr0.htm", "wages are 70% of what private employers spend on staff")}. The rest is benefits.`;
const STUDY = `${link("https://doi.org/10.1002/asi.21290", "a study followed 78 design engineers for 20 working days")}. Information work, such as searching for information, receiving it and passing it on, took 55.75% of their working time (Robinson, 2010, Journal of the American Society for Information Science and Technology)`;

const BLANK = { size: "", people: 0, auto: true, own: false, ask: {}, setup: {}, rate: 86, weeks: 48 };
let S;
const n0 = (v) => Math.min(1e9, Math.max(0, +String(v ?? "").replace(/[^\d.]/g, "") || 0));
function clean(o) { // anything loaded is read as plain numbers and known names, never as markup
  const pick = (keys, from) => Object.fromEntries(Object.keys(keys).map((k) => [k, n0(from?.[k])]));
  return { size: SIZE[o.size] ? o.size : "", people: Math.round(n0(o.people)), auto: o.auto !== false, own: o.own === true, ask: { ...pick(ASK, o.ask), more: pick(MORE, o.ask?.more) }, setup: pick(SETUP, o.setup), rate: n0(o.rate) || 86, weeks: Math.min(52, n0(o.weeks)) || 48 };
}
const KEY = "intuigence-cost-v8";
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const old = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && SIZE[o.size] ? o : null; } catch { return null; } };
const mid = (k) => (C.SITE[k].staff[0] + C.SITE[k].staff[1]) / 2;
const use = () => C.yearly(S.ask, S.people, S.weeks);
const ready = () => !!S.size && S.people > 0 && C.credits(use()) > 0;
// Until the visitor changes an amount, the work is the example in the price list for their plant size.
const refill = () => { if (!S.own && S.size && S.people > 0) S.ask = clean({ ask: C.example(S.size, S.people, S.weeks) }).ask; };
function work() {
  const u = use(), w = C.ways({ people: S.people, size: S.size, use: u }), k = C.best(w), p = w[k], once = C.setup(S.setup);
  return { u, w, k, p, once, pb: C.payback(p.cost, S.rate, S.people, S.weeks), pb1: C.payback(p.cost + once, S.rate, S.people, S.weeks) };
}

/* ---------- small pieces ---------- */
const field = (id, l, u, v, o = {}) => `<label class="field" for="${id}"><span>${l}</span><span class="in${u ? " u" + (u === "$" ? "d" : "p") : ""}">${u ? `<i>${u}</i>` : ""}<input type="text" inputmode="decimal" autocomplete="off" id="${id}" value="${v === null ? "" : show(v)}"${o.ph ? ` placeholder="${o.ph}"` : ""}></span>${o.note ? `<small>${o.note}</small>` : ""}</label>`;
const more = (id, t, body, open) => `<details id="${id}"${open ? " open" : ""}><summary>${t}</summary><div>${body}</div></details>`;
const pick = (name, id, on, t, s) => `<label class="tick" for="${id}"><input type="radio" name="${name}" id="${id}"${on ? " checked" : ""}><span><b>${t}</b><small>${s}</small></span></label>`;
const planLine = (p) => p.way === "site" ? `Everyone at a ${SIZE[p.size].toLowerCase()} plant, all six products` : p.way === "named" ? `${p.users === 1 ? "A license for one person" : `A license for each of ${num(p.users)} people`}, all six products` : `${p.products.length === 6 ? "All six products" : list(p.products.map((k) => PROD[k][0]))}, shared by everyone at the plant`;
// One 40-hour week, with the time that has to be saved marked on it.
const week = (m) => { const pc = show(+(m / 24).toFixed(1)); return `<div class="wk" role="img" aria-label="${span(m)} is ${pc}% of a 40-hour week"><div class="wkbar"><i style="width:${Math.min(100, m / 24)}%"></i></div><p>${pc}% of a 40-hour week</p></div>`; };
// rows of a small table. A row with ask shows "?" until the visitor has guessed.
const rows = (l, c = "") => `<div class="prices${c}">${l.map(([t, s, v, ask]) => `<p><span>${t}${s ? `<small>${s}</small>` : ""}</span><b>${ask ? `<i>?</i><em>${v}</em>` : v}</b></p>`).join("")}</div>`;
function bill() {
  const h = `<h2>Your plan so far</h2>`, row = (t, s, v) => `<p><span>${t}${s ? `<small>${s}</small>` : ""}</span><b>${v}</b></p>`;
  if (!ready()) return h + `<p class="empty">It fills in as you answer.</p>`;
  const { p } = work();
  return h + row(WAY[p.way], planLine(p), usd(p.fee)) + (p.extra > 0 ? row("Work above what the plan includes", "At list prices", usd(C.CREDIT * p.extra)) : "") + `<p class="total"><span>A year</span><b>${usd(p.cost)}</b></p>` +
   `<p class="empty"><small>This is the plan that costs the least for this work. Next come three ways to lower what the work costs.</small></p>`;
}

/* ---------- the two questions ---------- */

// what an everyday amount adds up to in a year
const yr = (k) => (ASK[k][4] ? `For ${some(S.people, "person", "people")} that is ${num(Math.round((S.ask[k] || 0) * S.people * S.weeks))} ${ASK[k][4]} a year.` : "");
const pnote = () => (S.size ? `Our price list expects ${num(C.SITE[S.size].staff[0])} to ${num(C.SITE[S.size].staff[1])} employees at a ${SIZE[S.size].toLowerCase()} plant. Change this to your own number.` : "Count everyone who will ask it questions or hand it work.");
function useBody() {
  const size = SIZE[S.size].toLowerCase(), f = (k) => field("ask-" + k, ASK[k][1], "", S.ask[k], { ph: "0", note: `${ASK[k][3]}. ${ASK[k][2]}. <span id="yr-${k}">${yr(k)}</span>` });
  return `<div class="chips"><button type="button" id="typical"${S.own ? "" : " hidden"}>Put back the example for a ${size} plant</button></div>` +
   GROUP.map(([t, ks]) => `<fieldset><legend>${t}</legend><div class="pair top">${ks.map(f).join("")}</div></fieldset>`).join("") +
   more("use-more", "Add more detail", `<p>These are amounts for the whole plant in a year. Harder questions and larger tasks cost more, and we estimate the charge with you before a larger task starts.</p><div class="pair top">${Object.keys(MORE).map((k) => field("more-" + k, MORE[k][0], "", S.ask.more[k] || null, { ph: "0", note: MORE[k][1] })).join("")}</div>`, ["advanced", "deep", "hours", "advflows", "complex"].some((k) => S.ask.more[k] > 0)) +
   more("why-typical", "Where does the example come from?", `<p>Our price list sizes each site-wide bundle for a year of work. For a small plant that is 60,000 standard engineering questions, 1,000 standard engineering tasks, 2,400 hours of meetings, 20 experts interviewed, 12,000 minutes of voice, 12,000 basic lookups, 10,000 sensor tags, 1,000 drawing pages and 25,000 document pages. Medium and large plants are sized in proportion. We divided the questions, tasks, meeting hours and voice minutes by your number of people and by ${show(S.weeks)} working weeks, and rounded them.</p>`);
}
const Q = {
 plant: { t: "How large is the plant, and how many people will use it?", s: "Our plans are priced by plant size and by the number of people.",
  body: () => Object.keys(SIZE).map((k) => { const s = C.SITE[k]; return pick("size", "size-" + k, S.size === k, SIZE[k], `About ${num(s.assets)} pieces of equipment and ${num(s.staff[0])} to ${num(s.staff[1])} employees`); }).join("") + `<div class="own">${field("people", "Number of people who will use it", "", S.people || null, { ph: "For example, 45", note: `<span id="pnote">${pnote()}</span>` })}</div>`,
  need: () => (!S.size ? "Pick a plant size." : !S.people ? "Enter the number of people who will use it, for example 45." : "") },
 use: { t: "What do you want AI to do at the plant?", s: () => `We filled in the example from our price list for a ${SIZE[S.size].toLowerCase()} plant. Change what you know, and enter 0 for anything you do not want.`, body: useBody, need: () => (C.credits(use()) > 0 ? "" : "Enter at least one amount, or put back the example.") }
};
const steps = Object.keys(Q);

/* ---------- the example: three guesses, one for each way to lower the cost ---------- */
let G = {};
const EX = (() => { const people = mid("S"), u = C.typical(C.SITE.S.credits / C.USER), w = C.ways({ people, size: "S", use: u }), s = w.site; return { people, u, w, credits: s.credits, full: s.fee / s.pool * C.RATE.standard[0], half: s.fee / (s.pool / 2) * C.RATE.standard[0] }; })();
const list$ = (k) => C.RATE[k][0] * C.CREDIT;
const TALE = [
 { t: "Plan: buy the plan that fits the work", s: `A small plant has ${EX.people} people. The example in our price list gives it a year of AI work: ${num(EX.u.standard)} engineering questions, ${num(EX.u.workflows)} engineering tasks, ${num(EX.u.meetings)} hours of meetings and more. One way to buy that is a license for each person.`,
   pic: () => rows([[`A license for each of ${EX.people} people`, "Named-user bundle, $15,000 a person", usd(EX.w.named.cost)], ["One bundle shared by the whole plant", "Site-wide bundle for a small plant", usd(EX.w.site.cost), 1]]),
   q: "Guess what the same work costs when the whole plant shares one bundle", o: ["$150,000", "$400,000", "$600,000"],
   a: () => [`${usd(EX.w.site.cost)} a year.`, `<p class="lead">That is ${usd(EX.w.named.cost - EX.w.site.cost)} less for the same work. A license for each person pays for ${num(EX.w.named.pool)} credits of work, and this plant uses ${num(EX.credits)}. Plan the work first, then pick the plan that fits it.</p>`] },
 { t: "Control: approve larger work before it starts", s: "Work is priced by its size. Work above what a plan includes is charged at list price, so one large task that nobody planned raises the cost quickly.",
   pic: () => rows([["A standard engineering question", "", cents(list$("standard"))], ["A standard engineering task", "", usd(list$("workflows"))], ["An advanced engineering task", "", usd(list$("advflows"))], ["A complex engineering task", "", usd(list$("complex")) + " or more"], ["Standard questions for the price of one complex task", "", num(Math.floor(list$("complex") / list$("standard"))), 1]]),
   q: "Guess how many standard questions cost as much as one complex task", o: ["33", "100", "333"],
   a: () => [`${num(Math.floor(list$("complex") / list$("standard")))} questions.`, `<p class="lead">Our price list says the charge is estimated before a larger task starts. Decide who at the plant approves those estimates, so larger work is a choice.</p>`] },
 { t: "Optimize: use what you paid for", s: `The small plant's bundle costs ${usd(EX.w.site.fee)} a year whether the plant uses it or not. It includes ${usd(EX.w.site.pool * C.CREDIT)} of work at list prices.`,
   pic: () => rows([["List price of a standard question", "", cents(list$("standard"))], ["What it costs the plant when half of the included work is used", "", cents(EX.half)], ["What it costs the plant when all of it is used", "", cents(EX.full), 1]]),
   q: "Guess what one question costs the plant when it uses everything the bundle includes", o: ["$1.00", "$1.25", "$1.50"],
   a: () => [`${cents(EX.full)} a question.`, `<p class="lead">At half use, the same question costs ${cents(EX.half)}. The more of the included work the plant uses, the less each piece of work costs. Work that is included and not used is paid for and not done.</p>`] }
];
function story(n) {
  const c = TALE[n - 1], el = $("tale");
  el.className = G[n] === undefined ? "" : "shown";
  el.innerHTML = `<p class="count">${n} of ${TALE.length}</p><h1>${c.t}</h1><p class="lead">${c.s}</p><div class="pic">${c.pic()}</div><div id="turn" aria-live="polite">${turn(n)}</div>`;
}
function turn(n) {
  const c = TALE[n - 1], back = `<button type="button" class="plain" data-go="${n > 1 ? "story-" + (n - 1) : "home"}">Back</button>`;
  if (G[n] === undefined) return `<h2>${c.q}</h2><div class="chips">${c.o.map((o, i) => `<button type="button" data-guess="${i}">${o}</button>`).join("")}</div>${n > 1 ? back : ""}`;
  const [h, body] = c.a();
  return `<h2>${h}</h2>${body}<p class="hint">You guessed: ${c.o[G[n]].toLowerCase()}.</p><div class="nav">${n < TALE.length ? `<button type="button" class="main" data-go="story-${n + 1}">Next</button>` : `<button type="button" class="main" data-go="new">Plan it for my plant</button>`}${back}</div>`;
}

/* ---------- the result ---------- */
let summary = "";
function result() {
  const { u, w, k, p, once, pb, pb1 } = work(), one = S.people === 1, who = one ? "that person" : "each person", much = pb.week > 2400;
  const others = Object.keys(WAY).filter((q) => w[q] && q !== k).sort((a, b) => w[a].cost - w[b].cost), worst = others[others.length - 1], planSave = worst ? w[worst].cost - p.cost : 0;
  const fit = C.fitted(p, u), avoid = p.cost - fit, un = C.unit(p), bundle = k !== "products";
  const over = Object.keys(PROD).filter((q) => p.used[q] > (p.by[q] || 0) + 1e-6).map((q) => PROD[q][0]);
  // what is included and not used yet, in the work it buys
  const left = Object.keys(p.by).map((q) => [q, p.by[q] - p.used[q]]).filter(([q, v]) => v >= C.RATE[BUYS[q][0]][0]).sort((a, b) => b[1] - a[1]), flexLeft = Math.max(0, p.flex - p.over);
  $("top").innerHTML = (S.own ? "" : `<p class="hint">This uses the example from our price list for a ${SIZE[S.size].toLowerCase()} plant, with ${some(S.people, "person", "people")}. Edit your answers to use your own amounts.</p>`) +
   `<h1>This work costs ${usd(p.cost)} a year under the plan that fits it</h1><p class="lead">Three steps lower what AI work costs: plan, control and optimize. This is what each one does for this plant.</p>` +
   rows([["Plan", `${cap(the(k))} instead of our other two plans`, planSave > 0 ? `Up to ${usd(planSave)} less` : "$0"],
    ["Control", avoid > 0 ? "Split the included work to match what you use" : p.extra > 0 ? "Work above the plan, charged at list price" : "Nothing is charged above the plan", avoid > 0 ? `${usd(avoid)} less` : p.extra > 0 ? usd(C.CREDIT * p.extra) : "$0 on top"],
    ["Optimize", un.unused >= 1 ? "Work the plan includes that is not used yet" : "All the included work is used", un.unused >= 1 ? `${usd(un.unused * C.CREDIT)} of work` : "Fully used"]], " wide");
  // plan
  const added = k === "products" ? p.products.filter((q) => !p.used[q]).map((q) => PROD[q][0]) : [], was = $("credits")?.open, top = Math.max(...Object.values(w).map((q) => q.cost));
  const why = k === "site" ? "A site-wide bundle is priced for the plant and not for each person, so it fits when many people share the work." : k === "named" ? "A named-user bundle is priced for each person, so it fits when a few people do most of the work." : "Individual products fit when the plant wants only some of the six products, or a small amount of work.";
  $("three").innerHTML = `<div class="ways on" role="list">${Object.keys(WAY).map((q) => `<div class="way${q === k ? " best" : ""}" role="listitem"><span><b>${WAY[q]}</b><small>${planLine(w[q])}</small></span><span class="track"><i style="--w:${(66 * w[q].cost / top).toFixed(2)}%"></i><em>${usd(w[q].cost)}</em></span></div>`).join("")}</div>` +
   `<p>${cap(the(k))} ${k === "products" ? "cost" : "costs"} the least for this work. ${cap(list(others.map((q) => `${the(q)} ${q === "products" ? "cost" : "costs"} ${usd(w[q].cost - p.cost)} more`)))}. ${why}</p>` +
   `<p>We measure work in Intui Credits. One credit is $10 of work at list prices. ${bundle ? `${cap(the(k))} includes ${num(p.pool)} credits a year: a share for each product, and ${num(p.flex)} flexible credits that any product can use` : `These products include ${num(p.pool)} credits a year, each product its own`}. Your work uses ${num(p.credits)}.</p>` +
   (added.length ? `<p>${list(added)} ${added.length > 1 ? "are" : "is"} in the price because our price list sells the other products only together with ${added.length > 1 ? "them" : "it"}.</p>` : "") +
   more("credits", "Credits by product", `<table class="tbl"><thead><tr><th>Product</th><th>Included</th><th>Your work uses</th></tr></thead><tbody>${Object.keys(PROD).filter((q) => p.by[q] !== undefined).map((q) => `<tr><td>${PROD[q][0]}</td><td>${num(p.by[q])}</td><td>${num(p.used[q])}</td></tr>`).join("")}${p.flex ? `<tr><td>Flexible, for any product</td><td>${num(p.flex)}</td><td>${num(Math.min(p.flex, p.over))}</td></tr>` : ""}</tbody></table>`, was);
  // control
  const large = ["advanced", "deep", "advflows", "complex"].reduce((s, q) => s + (u[q] || 0) * list$(q), 0), under = left.map(([q]) => PROD[q][0]);
  $("control").innerHTML = `<p>${bundle ? `Inside ${the(k)}, $10 of work at list prices costs you ${cents(un.full)}. Work above what the plan includes is charged at the full $10.` : "With individual products, work costs the list price inside the plan and above it: $10 for one credit."}</p>` +
   (p.extra > 0 ? `<p>Your work goes ${num(p.extra)} credits above the plan, which adds ${usd(C.CREDIT * p.extra)} a year. ${list(over)} ${over.length > 1 ? "need more than their share" : "needs more than its share"}.</p>` : `<p>Your work stays inside the plan, so nothing is charged on top.</p>`) +
   (avoid > 0 ? `<p>At the same time, ${list(under)} ${under.length > 1 ? "leave" : "leaves"} credits unused. Our price list says the split between products can be adjusted when the contract is written. A split that matches your work lowers the yearly cost by ${usd(avoid)}, to ${usd(fit)}.</p>` : "") +
   `<p>Larger work costs more: an advanced engineering task is ${usd(list$("advflows"))} and a complex one is ${usd(list$("complex"))} or more. Our price list says the charge is estimated before a larger task starts. Decide who at the plant approves those estimates.${large > 0 ? ` Your plan has ${usd(large)} of larger work a year at list prices.` : ""}</p>`;
  // optimize
  const ladder = rows([["A basic lookup", "", cents(list$("lookups"))], ["A standard question", "", cents(list$("standard"))], ["An advanced question", "", cents(list$("advanced"))], ["A deep analysis", "", usd(list$("deep"))]]);
  $("optimize").innerHTML = (un.unused >= 1 ? `<p>The plan includes ${usd(p.pool * C.CREDIT)} of work at list prices, and your work uses ${usd((p.credits - p.extra) * C.CREDIT)} of it. The rest is paid for and not used yet:</p>` +
    rows([...left.slice(0, 4).map(([q, v]) => [cap(BUYS[q][1]), PROD[q][0], num(Math.floor(v / C.RATE[BUYS[q][0]][0] + 1e-6))]), ...(flexLeft >= 1 ? [["Flexible credits, for any product", `Enough for ${num(Math.floor(flexLeft / C.RATE.workflows[0]))} more engineering tasks or ${num(Math.floor(flexLeft / C.RATE.standard[0]))} more questions`, num(flexLeft)]] : [])]) +
    (p.extra > 0 ? "" : `<p>A standard question costs you ${cents(un.now * C.RATE.standard[0])} at this level of use, and ${cents(un.full * C.RATE.standard[0])} when you use everything the plan includes. Its list price is ${cents(list$("standard"))}. The more of the included work the plant uses, the less each piece of work costs.</p>`)
    + (avoid > 0 ? `<p>This is the same unused work that a new split under Control would move to ${list(over)}. Count one of the two, not both.</p>` : "")
    : `<p>Your work uses everything the plan includes.</p>`) +
   `<p>Use the level the work needs. Each level up costs four to six times more.</p>${ladder}` + ((u.advanced || 0) + (u.deep || 0) > 0 ? `<p>Every advanced question that a standard answer would settle frees ${usd(list$("advanced") - list$("standard"))} of work.</p>` : "");
  // worth
  const math = `${usd(p.cost)} ÷ $${show(S.rate)} an hour = ${num(pb.hours)} hours a year. ${one ? "Over" : `Shared by ${num(S.people)} people over`} ${show(S.weeks)} working weeks, that is ${span(pb.week)} a week${one ? "" : " each"}`;
  $("worth").innerHTML = much ? `<p>${math}, which is more than a full working week. Saved time alone cannot pay for this plan.</p>` : `<p>${usd(p.cost)} a year pays for itself when ${who} saves ${span(pb.week)} a week.</p>${week(pb.week)}<p>${math}.</p><p class="hint">For comparison, ${STUDY}.</p>`;
  $("first").innerHTML = once ? `<p>Setup is charged once and comes to ${usd(once)}. With it, the first year costs ${usd(p.cost + once)}, and pays for itself when ${who} saves ${span(pb1.week)} a week. Every year after that costs ${usd(p.cost)}.</p>` : `<p>Reading in your drawings and documents, and setup work by our engineers, are charged once. They are not in these numbers yet.</p>`;
  summary = [`This work costs ${usd(p.cost)} a year under the plan that fits it.`, "", "The same work under each plan:", ...Object.keys(WAY).map((q) => `${WAY[q]} (${planLine(w[q])}): ${usd(w[q].cost)} a year${q === k ? ", the best fit" : ""}`), "",
   `Plan: ${the(k)} instead of our other two plans lowers the cost by up to ${usd(planSave)}.`,
   `Control: ${avoid > 0 ? `a split of the included work that matches what you use lowers the cost by ${usd(avoid)}` : p.extra > 0 ? `${usd(C.CREDIT * p.extra)} is charged above the plan at list price` : "nothing is charged above the plan"}.`,
   `Optimize: ${un.unused >= 1 ? `${usd(un.unused * C.CREDIT)} of included work is not used yet` : "all the included work is used"}.`, "",
   much ? "Saved time alone cannot pay for this plan." : `It pays for itself when ${who} saves ${span(pb.week)} a week. ${math}.`,
   ...(once ? ["", `Setup, charged once: ${usd(once)}. First year: ${usd(p.cost + once)}.`] : []), "", "Prices: IntuigenceAI list prices for one plant, December 2026.", `Cost of one hour: $${show(S.rate)}. Working weeks a year: ${show(S.weeks)}.`].join("\n");
}
const basis = () => { $("all").innerHTML = `<div class="pair top">${field("rate", "Cost of one hour of their time", "$", S.rate, { note: RATE86 })}${field("weeks", "Working weeks a year", "", S.weeks, { note: "52 weeks, less 4 weeks of leave and holidays. This is our assumption. It also turns the weekly amounts into a year of work." })}</div>`; };
const setupf = (open) => { $("setupf").innerHTML = more("add-setup", "Add setup costs", `<div class="chips"><button type="button" id="setupex">Use the example from our price list</button></div><div class="pair top">${["drawings0", "pages0"].map((k) => field("setup-" + k, SETUP[k][0], "", S.setup[k] || null, { ph: "0", note: SETUP[k][1] })).join("")}</div><div class="own">${field("setup-services", SETUP.services[0], "$", S.setup.services || null, { ph: "0", note: SETUP.services[1] })}</div>`, open || C.setup(S.setup) > 0); };

/* ---------- moving around ---------- */
const go = (v) => { if (location.hash.slice(1) === v) view(); else location.hash = v; };
let was = "";
function view() {
  let v = location.hash.slice(1); const n = +(v.match(/^story-([1-3])$/) || [])[1];
  if ((v !== "result" && !n && !steps.includes(v)) || (v === "result" && !ready()) || (v === "use" && !(S.size && S.people > 0))) v = v === "use" ? "plant" : "";
  document.body.dataset.view = v === "result" ? "result" : n ? "story" : v ? "ask" : "cover";
  if (!v) $("resume").hidden = !old(); else if (n) story(n); else if (v === "result") { $("q").innerHTML = ""; basis(); setupf(); result(); } else ask(v);
  if (was !== v) { scrollTo(0, 0); const h = document.querySelector(v === "result" ? "#top h1" : n ? "#tale h1" : v ? "#q h1" : null); if (h && was !== "") { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  was = v;
}
function ask(v) {
  const i = steps.indexOf(v), q = Q[v]; $("all").innerHTML = $("setupf").innerHTML = "";
  if (v === "use") { refill(); keep(); }
  $("q").innerHTML = `<p class="count">Question ${i + 1} of ${steps.length}</p><h1>${q.t}</h1><p class="lead">${typeof q.s === "function" ? q.s() : q.s}</p><div class="body">${q.body()}</div><p id="need" class="need" role="alert"></p><div class="nav"><button type="button" class="main" id="next">${i === steps.length - 1 ? "Show my result" : "Next"}</button><button type="button" class="plain" id="back">Back</button></div>`;
  $("bill").innerHTML = bill();
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset, v = location.hash.slice(1);
  if (d.go === "new") { S = clean(BLANK); go("plant"); return view(); }
  if (d.go === "example") { G = {}; return go("story-1"); }
  if (d.guess !== undefined) { const n = +v.slice(6); G[n] = +d.guess; $("tale").className = "shown"; $("turn").innerHTML = turn(n); const h = $("turn").firstElementChild; h.tabIndex = -1; h.focus({ preventScroll: true }); $("turn").scrollIntoView({ block: "nearest" }); return; }
  if (d.go === "resume") { const o = old(); if (o) { S = clean(o); go(ready() ? "result" : "plant"); } return; }
  if (d.go === "home") { location.hash = ""; return; }
  if (d.go) return go(d.go);
  if (b.id === "next") { const w = Q[v].need?.(); if (w) { $("need").textContent = w; return; } return go(steps[steps.indexOf(v) + 1] || "result"); }
  if (b.id === "back") { const i = steps.indexOf(v); return i ? go(steps[i - 1]) : (location.hash = ""); }
  if (b.id === "typical") { S.own = false; ask("use"); $("q").querySelector("h1").focus(); return; }
  if (b.id === "setupex") { S.setup = { drawings0: 500, pages0: 5000, services: 25000 }; keep(); setupf(true); result(); $("setupex")?.focus(); return; }
  if (b.id === "copysum") { try { await navigator.clipboard.writeText(summary); $("copied").textContent = "Copied."; } catch { $("copied").textContent = "Your browser did not allow copying."; } }
});
document.addEventListener("input", (e) => {
  const el = e.target, id = el.id, [a, k] = id.split("-"), n = n0(el.value);
  if (a === "size") { S.size = k; if (S.auto) { S.people = mid(k); $("people").value = show(S.people); } $("pnote").textContent = pnote(); }
  else if (id === "people") { S.people = Math.round(n); S.auto = false; }
  else if (a === "ask" || a === "more") { if (a === "ask") S.ask[k] = n; else S.ask.more[k] = n; S.own = true; if ($("typical")) $("typical").hidden = false; const y = $("yr-" + k); if (y) y.textContent = yr(k); }
  else if (a === "setup") S.setup[k] = n;
  else if (id === "rate") S.rate = n || 86;
  else if (id === "weeks") { S.weeks = Math.min(52, n) || 48; refill(); }
  else return;
  if ($("need")) $("need").textContent = "";
  keep();
  if (document.body.dataset.view === "result") result(); else $("bill").innerHTML = bill();
});
// show thousands separators once a number has been typed
document.addEventListener("focusout", (e) => { const el = e.target; if (el.inputMode === "decimal" && el.value.trim()) el.value = show(el.id === "weeks" ? S.weeks : el.id === "rate" ? S.rate : n0(el.value)); });
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && $("next") && document.body.dataset.view === "ask") { e.preventDefault(); e.target.blur(); $("next").click(); } });
addEventListener("hashchange", view);
S = clean(old() || BLANK);
view();
}
