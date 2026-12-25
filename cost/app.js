{
const $ = (i) => document.getElementById(i), C = Cost;
const num = (v) => Math.round(v).toLocaleString("en-US"), usd = (v) => "$" + num(v);
const big = (v) => (v >= 995000 ? "$" + (v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "\u00a0million" : usd(v)); // for sentences
const show = (v) => (v == null || v === "" ? "" : (+v).toLocaleString("en-US", { maximumFractionDigits: 2 }));
const some = (n, one, many) => `${num(n)} ${Math.round(n) === 1 ? one : many}`;
const list = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
// a length of time in plain words, from minutes
const span = (m) => { const s = Math.round(m * 60); if (s < 60) return some(Math.max(1, s), "second", "seconds"); const q = Math.round(m); if (q < 60) return some(q, "minute", "minutes"); const h = Math.floor(q / 60), l = q % 60; return some(h, "hour", "hours") + (l && h < 10 ? " " + some(l, "minute", "minutes") : ""); };

/* ---------- what we sell: IntuigenceAI hosted pricing proposal, December 2026 ---------- */
const WAY = { products: "Individual products", named: "Named-user bundle", site: "Site-wide bundle" };
const PROD = { cortex: ["Cortex", "Builds the plant's knowledge from your drawings, documents and sensor data, and keeps it up to date"], maven: ["Maven", "A virtual engineer that answers technical questions"], go: ["Maven GO", "Voice and messaging for people in the field"], kc: ["KC", "Interviews your experts and captures what they know"], twin: ["Twin", "An AI engineer that takes part in meetings"], marshal: ["Marshal", "Carries out engineering tasks from start to finish. We call them workflows"] };
const SIZE = { S: "Small", M: "Medium", L: "Large" };
// label, list price, and 1 if it is asked first (the rest are under "Add more detail")
const USE = { drawings: ["Drawing pages updated", "$5 a page", 1], pages: ["Document pages updated", "$10 for 50 pages"], tags: ["Sensor tags connected from your plant historian", "$10 a year for 10 tags"], standard: ["Standard engineering questions", "$1.50 each", 1], advanced: ["Advanced questions", "$7.50 each"], deep: ["Deep-analysis questions", "$30 each"],
  voice: ["Minutes of voice", "$10 for 20 minutes", 1], lookups: ["Basic lookups", "$0.25 each"], experts: ["Experts interviewed", "$500 each, with 5 hours of interviews", 1], hours: ["Extra interview hours", "$100 an hour"], meetings: ["Hours of meetings", "$10 for 4 hours", 1], workflows: ["Standard workflows", "$50 each", 1], advflows: ["Advanced workflows", "$250 each"], complex: ["Complex workflows", "$500 or more each"] };
const SETUP = { drawings0: ["Drawing pages to read in", "$5 a page"], pages0: ["Document pages to read in", "$10 for 50 pages"], services: ["Setup work by our engineers", "They connect your systems, configure the products and train your people. We quote this for each project. The example in our price list is $25,000, for 30 days of work."] };
const link = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
const RATE86 = `${link("https://www.bls.gov/ooh/architecture-and-engineering/chemical-engineers.htm", "Median pay of a US chemical engineer")}, $60.12 an hour in May 2025, divided by 70%, because ${link("https://www.bls.gov/news.release/ecec.nr0.htm", "wages are 70% of what private employers spend on staff")}. The rest is benefits.`;

const BLANK = { size: "", people: 0, use: {}, setup: {}, typical: false, rate: 86, weeks: 48 };
const STUDY = `${link("https://doi.org/10.1002/asi.21290", "a study followed 78 design engineers for 20 working days")}. Information work, such as searching for information, receiving it and passing it on, took 55.75% of their working time (Robinson, 2010, Journal of the American Society for Information Science and Technology)`;
let S;
const n0 = (v) => Math.min(1e9, Math.max(0, +String(v ?? "").replace(/[^\d.]/g, "") || 0));
function clean(o) { // anything loaded is read as plain numbers and known names, never as markup
  const pick = (keys, from) => Object.fromEntries(Object.keys(keys).map((k) => [k, n0(from?.[k])]));
  return { size: SIZE[o.size] ? o.size : "", people: Math.round(n0(o.people)), use: pick(USE, o.use), setup: pick(SETUP, o.setup), typical: o.typical === true, rate: n0(o.rate) || 86, weeks: Math.min(52, n0(o.weeks)) || 48 };
}
const KEY = "intuigence-cost-v5";
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const old = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && SIZE[o.size] ? o : null; } catch { return null; } };
const ready = () => !!S.size && S.people > 0 && C.credits(S.use) > 0;
function work() {
  const w = C.ways({ people: S.people, size: S.size, use: S.use }), k = C.best(w), p = w[k], once = C.setup(S.setup);
  return { w, k, p, once, pb: C.payback(p.cost, S.rate, S.people, S.weeks), pb1: C.payback(p.cost + once, S.rate, S.people, S.weeks) };
}

/* ---------- small pieces ---------- */
const field = (id, l, u, v, o = {}) => `<label class="field" for="${id}"><span>${l}</span><span class="in${u ? " u" + (u === "$" ? "d" : "p") : ""}">${u ? `<i>${u}</i>` : ""}<input type="text" inputmode="decimal" autocomplete="off" id="${id}" value="${v === null ? "" : show(v)}"${o.ph ? ` placeholder="${o.ph}"` : ""}></span>${o.note ? `<small>${o.note}</small>` : ""}</label>`;
const more = (id, t, body, open) => `<details id="${id}"${open ? " open" : ""}><summary>${t}</summary><div>${body}</div></details>`;
const pick = (name, id, on, t, s) => `<label class="tick" for="${id}"><input type="radio" name="${name}" id="${id}"${on ? " checked" : ""}><span><b>${t}</b><small>${s}</small></span></label>`;
const planLine = (p) => p.way === "site" ? `Everyone at a ${SIZE[p.size].toLowerCase()} plant, all six products` : p.way === "named" ? `${some(p.users, "person", "people")}, all six products${p.users > 1 ? " each" : ""}` : `${p.products.length === 6 ? "All six products" : list(p.products.map((k) => PROD[k][0]))}, shared by everyone at the plant`;
// One 40-hour week, with the time that has to be saved marked on it.
const week = (m) => { const pc = show(+(m / 24).toFixed(1)); return `<div class="wk" role="img" aria-label="${span(m)} is ${pc}% of a 40-hour week"><div class="wkbar"><i style="width:${Math.min(100, m / 24)}%"></i></div><p>${pc}% of a 40-hour week</p></div>`; };
// rows of a small table. A row with ask shows "?" until the visitor has guessed.
const rows = (l) => `<div class="prices">${l.map(([t, s, v, ask]) => `<p><span>${t}${s ? `<small>${s}</small>` : ""}</span><b>${ask ? `<i>?</i><em>${v}</em>` : v}</b></p>`).join("")}</div>`;
function bill() {
  const h = `<h2>Your plan so far</h2>`, row = (t, s, v) => `<p><span>${t}${s ? `<small>${s}</small>` : ""}</span><b>${v}</b></p>`;
  if (!ready()) return h + `<p class="empty">It fills in as you answer.</p>`;
  const { p, once, pb } = work();
  return h + row(WAY[p.way], planLine(p), usd(p.fee)) + (p.extra > 0 ? row("Work above what the plan includes", "At list prices", usd(C.CREDIT * p.extra)) : "") + `<p class="total"><span>A year</span><b>${usd(p.cost)}</b></p>` + (once ? row("Setup, charged once", "", usd(once)) : "") +
   `<p class="empty"><small>This is the plan that covers your work for the smallest yearly price. It pays for itself when each person saves ${span(pb.week)} a week.</small></p>`;
}

/* ---------- the questions ---------- */
function useBody() {
  const f = (k, pre = "") => field("use-" + k, pre + USE[k][0], "", S.use[k] || null, { ph: "0", note: USE[k][1] }), rest = Object.keys(USE).filter((k) => !USE[k][2]);
  return `<div class="chips"><button type="button" id="typical" aria-pressed="${S.typical}">Use the example amounts for a ${(SIZE[S.size] || "small").toLowerCase()} plant</button></div>` +
   Object.keys(PROD).map((p) => `<fieldset><legend>${PROD[p][0]}</legend><p class="hint">${PROD[p][1]}.</p><div class="pair top">${Object.keys(USE).filter((k) => USE[k][2] && C.RATE[k][1] === p).map((k) => f(k)).join("")}</div></fieldset>`).join("") +
   more("use-more", "Add more detail", `<p>Harder questions and larger workflows cost more. We estimate the charge with you before a larger task starts.</p><div class="pair top">${rest.map((k) => f(k, PROD[C.RATE[k][1]][0] + ": ")).join("")}</div>`, rest.some((k) => S.use[k] > 0)) +
   more("why-typical", "Where do the example amounts come from?", `<p>Our price list sizes each bundle for a year of work. For a small plant that is 60,000 standard engineering questions, 1,000 standard workflows, 2,400 hours of meetings, 20 experts interviewed, 12,000 minutes of voice, 12,000 basic lookups, 10,000 sensor tags, 1,000 drawing pages and 25,000 document pages. Medium and large plants are sized in proportion. Change the amounts to fit your plant.</p>`);
}
const Q = {
 plant: { t: "How large is the plant, and how many people will use it?", s: "We use this to price our plans, and to work out how much time each person has to save.",
  body: () => Object.keys(SIZE).map((k) => { const s = C.SITE[k]; return pick("size", "size-" + k, S.size === k, SIZE[k], `About ${num(s.assets)} pieces of equipment and ${num(s.staff[0])} to ${num(s.staff[1])} employees`); }).join("") + `<div class="pair own">${field("people", "People who will use it", "", S.people || null, { note: "For example, your engineers and technicians." })}</div>`,
  need: () => (!S.size ? "Pick a plant size." : !S.people ? "Enter how many people will use it." : "") },
 use: { t: "What work will you give it in a year?", s: "Fill in what applies and leave the rest empty. Rough numbers are fine.", body: useBody, need: () => (C.credits(S.use) > 0 ? "" : "Enter at least one amount, or use the example amounts.") },
 time: { t: "What does an hour of their time cost you?", s: "Include pay and benefits. We divide the yearly price by this to get the time that has to be saved.", body: () => field("rate", "Cost of one hour", "$", S.rate, { note: RATE86 }) },
 setup: { t: "What has to be set up first?", s: "This is charged once, before the first year of use. Leave it empty if you do not know yet.",
  body: () => `<div class="chips"><button type="button" id="setupex">Use the example from our price list</button></div><div class="pair top">${["drawings0", "pages0"].map((k) => field("setup-" + k, SETUP[k][0], "", S.setup[k] || null, { ph: "0", note: SETUP[k][1] })).join("")}</div><div class="own">${field("setup-services", SETUP.services[0], "$", S.setup.services || null, { ph: "0", note: SETUP.services[1] })}</div>` +
   more("why-setup", "What is this for?", `<p>Before the first question can be answered, your drawings and documents are read in once. This builds the plant's knowledge that every product works from. The example in our price list is 500 drawing pages, 5,000 document pages and $25,000 of setup work: $28,500 in all.</p>`) }
};
const steps = Object.keys(Q);

/* ---------- the example: three guesses, each from the price list ---------- */
let G = {};
const unit = (k) => span(C.payback(C.RATE[k][0] * C.CREDIT, 86).hours * 60), ONE = C.payback(C.NAMED.fee, 86, 1, 48), mid = (k) => (C.SITE[k].staff[0] + C.SITE[k].staff[1]) / 2, site = (k) => C.payback(C.SITE[k].fee, 86, mid(k), 48);
const TALE = [
 { t: "An engineer asks AI a question", s: "At IntuigenceAI's list price, one standard engineering question costs a plant $1.50. Maven, our virtual engineer, answers it. An hour of an engineer's time costs a US employer about $86.",
   pic: () => rows([["A standard question", "$1.50", unit("standard"), 1], ["An advanced question", "$7.50", unit("advanced"), 1], ["A deep analysis", "$30", unit("deep"), 1], ["An engineering task carried out, called a standard workflow", "$50", unit("workflows"), 1]]),
   q: "Guess how much time the answer has to save to pay for itself", o: ["1 minute", "10 minutes", "30 minutes"],
   a: () => ["About one minute.", `<p class="lead">$86 an hour is $1.43 a minute, so a $1.50 answer pays for itself when it saves the engineer about one minute. Larger work has to save more: a standard workflow has to save 35 minutes. Count the time saved after the engineer has checked the result.</p><p class="lead">There is time to save. For comparison, ${STUDY}.</p><p class="hint">Where $86 comes from: ${RATE86}</p>`] },
 { t: "One engineer uses it for a year", s: "A named-user license gives one person all six of our products for a year, with work included.",
   pic: () => rows([["Price for one person", "", "$15,000 a year"], ["Work included, at list prices", "Sized for 6,000 engineering questions and 100 workflows, with more for meetings, field voice and expert interviews", "$22,500"], ["Time it has to save each week", "", span(ONE.week), 1]]),
   q: "Guess how much time it has to save that person each week", o: ["About 1 hour", "About 3½ hours", "About 8 hours"],
   a: () => [`${span(ONE.week)} a week.`, week(ONE.week) + `<p class="lead">$15,000 ÷ $86 an hour = ${num(ONE.hours)} hours a year. Over 48 working weeks, that is ${span(ONE.week)} a week.</p>`] },
 { t: "A whole plant shares it", s: "The site-wide bundle covers everyone at one plant. Its price depends on the size of the plant.",
   pic: () => rows(Object.keys(SIZE).map((k) => [`${SIZE[k]} plant`, `${big(C.SITE[k].fee)} a year, ${num(C.SITE[k].staff[0])} to ${num(C.SITE[k].staff[1])} employees`, span(site(k).week), 1])),
   q: "Guess how much time each employee at a small plant has to save each week", o: ["About 50 minutes", "About 2 hours", "About 4 hours"],
   a: () => ["About 50 minutes a week.", `<p class="lead">$150,000 ÷ $86 an hour = ${num(site("S").hours)} hours a year. Shared by ${mid("S")} employees over 48 working weeks, that is ${span(site("S").week)} each. We used the middle of each range of employees and counted every hour at $86. Your own numbers come next.</p>`] }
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
  const { w, k, p, once, pb, pb1 } = work(), much = pb.week > 2400, one = S.people === 1, who = one ? "that person" : "each person", fit = k === "products" ? "Individual products fit" : `The ${WAY[k].toLowerCase()} fits`;
  const math = `${usd(p.cost)} ÷ $${show(S.rate)} an hour = ${num(pb.hours)} hours a year. ${one ? "Over" : `Shared by ${num(S.people)} people over`} ${show(S.weeks)} working weeks, that is ${span(pb.week)} a week${one ? "" : " each"}`;
  $("top").innerHTML = (S.typical ? `<p class="hint">This uses the example amounts from our price list, not your own plan.</p>` : "") +
   `<h1>${much ? "Saved time alone cannot pay for this plan" : `It pays for itself when ${who} saves ${span(pb.week)} a week`}</h1>` + (much ? "" : `<div class="pic">${week(pb.week)}</div>`) +
   (much ? "" : `<p class="hint">For comparison, ${STUDY}.</p>`) + `<p class="lead">${fit} this work best, at ${usd(p.cost)} a year. ${math}${much ? ", which is more than a full working week" : ""}.</p>`;
  // the three plans
  const over = Object.keys(PROD).filter((q) => p.used[q] > (p.by[q] || 0) + 1e-6).map((q) => PROD[q][0]), added = k === "products" ? p.products.filter((q) => !p.used[q]).map((q) => PROD[q][0]) : [], open = p.flex - p.over, was = $("credits")?.open;
  let c = `<p>We measure work in Intui Credits. One credit is $10 of work at list prices. ${k === "products" ? `These products include ${num(p.pool)} credits a year, each product its own` : `The ${WAY[k].toLowerCase()} includes ${num(p.pool)} credits a year: a share for each product, and ${num(p.flex)} flexible credits that any product can use`}. Your work uses ${num(p.credits)}.`;
  if (p.extra > 0) c += ` It needs more ${list(over)} credits than the plan covers. The ${num(p.extra)} credits above that add ${usd(C.CREDIT * p.extra)}, at $10 each.`;
  else if (open >= 5) c += ` The ${num(open)} flexible credits still open are enough for ${num(Math.floor(open / 5))} more standard workflows, or ${num(Math.floor(open / .15))} more standard questions.`;
  c += "</p>" + (added.length ? `<p>${list(added)} ${added.length > 1 ? "are" : "is"} in the price because our price list sells the other products only together with ${added.length > 1 ? "them" : "it"}.</p>` : "");
  const top = Math.max(...Object.values(w).map((q) => q.cost));
  $("three").innerHTML = `<div class="ways on" role="list">${Object.keys(WAY).map((q) => `<div class="way${q === k ? " best" : ""}" role="listitem"><span><b>${WAY[q]}</b><small>${planLine(w[q])}</small></span><span class="track"><i style="--w:${(66 * w[q].cost / top).toFixed(2)}%"></i><em>${usd(w[q].cost)}</em></span></div>`).join("")}</div>` + c +
   more("credits", "Credits by product", `<table class="tbl"><thead><tr><th>Product</th><th>Included</th><th>Your work uses</th></tr></thead><tbody>${Object.keys(PROD).filter((q) => p.by[q] !== undefined).map((q) => `<tr><td>${PROD[q][0]}</td><td>${num(p.by[q])}</td><td>${num(p.used[q])}</td></tr>`).join("")}${p.flex ? `<tr><td>Flexible, for any product</td><td>${num(p.flex)}</td><td>${num(Math.min(p.flex, p.over))}</td></tr>` : ""}</tbody></table>`, was);
  // each task
  const each = C.each(p.cost, S.use, S.rate), done = Object.keys(USE).filter((q) => S.use[q] > 0);
  $("get").innerHTML = `<ul class="sumup">${done.map((q) => `<li><span>${USE[q][0]}<small>${num(S.use[q])} a year</small></span><b>${span(each(q))}</b></li>`).join("")}</ul>`;
  $("first").innerHTML = once ? `<p>Setup is charged once and comes to ${usd(once)}. With it, the first year costs ${usd(p.cost + once)}, and pays for itself when ${who} saves ${span(pb1.week)} a week. Every year after that costs ${usd(p.cost)}.</p>` : `<p>Reading in your drawings and documents, and setup work by our engineers, are charged once. They are not in these numbers yet. <button type="button" class="link" data-go="setup">Add them</button></p>`;
  summary = [much ? "Saved time alone cannot pay for this plan." : `It pays for itself when ${who} saves ${span(pb.week)} a week.`, math + ".", "", "The same work under each plan:", ...Object.keys(WAY).map((q) => `${WAY[q]} (${planLine(w[q])}): ${usd(w[q].cost)} a year${q === k ? ", the best fit" : ""}`), "", "Work in a year: " + done.map((q) => `${USE[q][0].toLowerCase()} ${num(S.use[q])}`).join(", "),
   ...(once ? ["", `Setup, charged once: ${usd(once)}. First year: ${usd(p.cost + once)}, which pays for itself at ${span(pb1.week)} a week for ${who}.`] : []), "", "Prices: IntuigenceAI list prices for one plant, December 2026.", `Cost of one hour: $${show(S.rate)}. Working weeks a year: ${show(S.weeks)}.`, "This is the time that has to be saved. It is not a measurement of time saved."].join("\n");
}
const basis = () => { $("all").innerHTML = `<div class="pair top">${field("rate", "Cost of one hour", "$", S.rate, { note: RATE86 })}${field("weeks", "Working weeks a year", "", S.weeks, { note: "52 weeks, less 4 weeks of leave and holidays. This is our assumption." })}</div>`; };

/* ---------- moving around ---------- */
const go = (v) => { if (location.hash.slice(1) === v) view(); else location.hash = v; };
let was = "";
function view() {
  let v = location.hash.slice(1); const n = +(v.match(/^story-([1-3])$/) || [])[1];
  if ((v !== "result" && !n && !steps.includes(v)) || (v === "result" && !ready())) v = "";
  document.body.dataset.view = v === "result" ? "result" : n ? "story" : v ? "ask" : "cover";
  if (!v) $("resume").hidden = !old(); else if (n) story(n); else if (v === "result") { $("q").innerHTML = ""; basis(); result(); } else ask(v);
  if (was !== v) { scrollTo(0, 0); const h = document.querySelector(v === "result" ? "#top h1" : n ? "#tale h1" : v ? "#q h1" : null); if (h && was !== "") { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  was = v;
}
function ask(v) {
  const i = steps.indexOf(v), q = Q[v]; $("all").innerHTML = "";
  $("q").innerHTML = `<p class="count">Question ${i + 1} of ${steps.length}</p><h1>${q.t}</h1><p class="lead">${q.s}</p><div class="body">${q.body()}</div><p id="need" class="need" role="alert"></p><div class="nav"><button type="button" class="main" id="next">${i === steps.length - 1 ? "Show my result" : "Next"}</button><button type="button" class="plain" id="back">Back</button></div>`;
  $("bill").innerHTML = bill();
}
const again = (id) => { ask(location.hash.slice(1)); $(id)?.focus(); };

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
  if (b.id === "typical") { S.use = clean({ use: C.typical(C.SITE[S.size].credits / C.USER) }).use; S.typical = true; keep(); return again("typical"); }
  if (b.id === "setupex") { S.setup = { drawings0: 500, pages0: 5000, services: 25000 }; keep(); return again("setupex"); }
  if (b.id === "copysum") { try { await navigator.clipboard.writeText(summary); $("copied").textContent = "Copied."; } catch { $("copied").textContent = "Your browser did not allow copying."; } }
});
document.addEventListener("input", (e) => {
  const el = e.target, id = el.id, [a, k] = id.split("-"), n = n0(el.value);
  if (a === "size") { S.size = k; S.typical = false; }
  else if (id === "people") S.people = Math.round(n);
  else if (a === "use") { S.use[k] = n; S.typical = false; $("typical")?.setAttribute("aria-pressed", false); }
  else if (a === "setup") S.setup[k] = n;
  else if (id === "rate") S.rate = n || 86;
  else if (id === "weeks") S.weeks = Math.min(52, n) || 48;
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
