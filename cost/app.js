{
const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const P = "%", sum = (a) => a.reduce((p, q) => p + q, 0);
let unit = 1000; // amounts are rounded to $1,000, or to $10 on small bills
const usd = (v) => { const r = Math.round(v / unit) * unit; return (r < 0 ? "−$" : "$") + Math.abs(r).toLocaleString("en-US"); };
const num = (v) => Math.round(v).toLocaleString("en-US"), pct = (v) => Math.round(v) + "%";
const big = (v) => (v >= 995000 ? "$" + (v / 1e6).toLocaleString("en-US", { maximumFractionDigits: v < 1e7 ? 2 : 1 }) + "\u00a0million" : usd(v)); // for sentences
const show = (v) => (v == null || v === "" ? "" : (+v).toLocaleString("en-US", { maximumFractionDigits: 4 }));
const a = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- what the page knows ---------- */
const LIST = [["Microsoft 365 Copilot", 30], ["ChatGPT", 25], ["Claude", 25]];
const TOOL = [["seats", "Seats", ""], ["price", "Price per seat a month", "$"], ["active", "People who used it in the last 28 days", ""], ["both", "Of those, people who also use the first tool", ""], ["renew", "Months until renewal", ""], ["after", "Price per seat if you drop seats", "$"]];
const MODEL = [["inM", "Input tokens a month, millions", ""], ["outM", "Output tokens a month, millions", ""], ["pIn", "Input price per million", "$"], ["pOut", "Output price per million", "$"], ["hit", "Input read from cache today", P], ["cached", "Cached text price, share of normal", P], ["write", "Extra price to store text in the cache", P]];
const OURS = "Our estimate. Replace it if you know yours.", PLAN = "From the FinOps for AI planning simulator.";
const EST = [
 ["Seats", [["spare", "Spare seats to keep", P, PLAN]]],
 ["Control", [["capStops", "Surprise spending a daily cap would stop", P, OURS], ["tests", "Tests and scheduled jobs, a month", "$", "Work that runs by itself and could run less often. Part of the usage bill."], ["skip", "Share of those runs you could skip", P, OURS], ["over", "Spending above your limit per person, a year", "$", "Leave at 0 if you have no limit in mind."], ["approved", "Over-limit use you would approve anyway", P, PLAN]]],
 ["Optimize", [["trim", "Text sent to the AI could be shorter by", P, `The ${a("https://www.finops.org/wg/optimizing-genai-usage/", "FinOps Foundation")} says 20% to 40%. We use half of the low end.`],
  ["hitGoal", "Text that repeats and could be reused", P, `One company went from ${a("https://projectdiscovery.io/blog/how-we-cut-llm-cost-with-prompt-caching", "7% to 84%")} and cut its cost by 59%. A ${a("https://arxiv.org/abs/2601.06007", "2026 study")} measured cuts of 41% to 80%. We start lower.`],
  ["easy", "Work a cheaper model can do", P, `In the ${a("https://lmsys.org/blog/2024-07-01-routellm/", "RouteLLM tests")}, 46% to 74% of questions could move and keep 95% of the quality. We start lower.`],
  ["redo", "Of that, work done again on the large model", P, OURS], ["sIn", "Cheaper model, input price per million tokens", "$", `${a("https://platform.claude.com/docs/en/about-claude/pricing", "Anthropic's price list")}, a mid-size model.`], ["sOut", "Cheaper model, output price per million tokens", "$", "Same price list."],
  ["wait", "Work that can wait up to a day", P, OURS], ["batchOff", "Discount for work that can wait", P, `${a("https://platform.claude.com/docs/en/about-claude/pricing", "Anthropic's price list")}.`], ["rebound", "Extra use when AI gets cheaper", P, "30% means a 40% cheaper price brings 12% more use. " + PLAN]]],
 ["GPUs and storage", [["gpuRent", "Rented GPUs, a month", "$", ""], ["gpuBusy", "Share of the time they are busy", P, "At 100% we claim no saving."], ["gpuSpare", "Extra kept for busy moments", P, "20% means GPUs busy 40% of the time need 48%. " + OURS], ["gpuOff", "Idle time you could stop paying for", P, "It depends on your rental contract and on the gaps between jobs. " + OURS], ["gpuOwn", "GPUs you own, a year", "$", "Counted in the bill, with no saving."], ["storage", "Storage for AI, a year", "$", "Counted in the bill, with no saving."]]],
 ["Commitment and timing", [["cover", "Usage you could commit to for a year", P, OURS], ["discount", "Discount for committing", P, PLAN], ["committed", "Spend you have already committed to, a year", "$", "The bill cannot fall below this until the commitment ends."], ["commitEnd", "Months until that commitment ends", "", ""], ["ready", "Months until the usage changes are live", "", OURS], ["oneTime", "One-time cost of making the changes", "$", "Your team's time or a supplier's fee."]]],
 ["Other usage charges", [["otherUse", "Charges with no token counts, a month", "$", "Search, hosted servers, or a provider that shows only dollars. Only the Control steps lower these."]]]];
const FLAT = EST.flatMap((g) => g[1]), PC = new Set([...FLAT, ...MODEL].filter((f) => f[2] === P).map((f) => f[0]));
const NUMS = { spare: 10, capStops: 80, tests: 0, skip: 30, over: 0, approved: 50, trim: 10, hitGoal: 60, easy: 30, redo: 10, sIn: 2, sOut: 10, wait: 10, batchOff: 50, rebound: 30, cover: 60, discount: 15, committed: 0, commitEnd: 0, ready: 3, oneTime: 0, otherUse: 0, spikes: 0, limit: 500, paid: 0, target: 0, gpuRent: 0, gpuBusy: 100, gpuSpare: 20, gpuOff: 50, gpuOwn: 0, storage: 0, iUsers: 0, iActive: 0, iUsed: 0, iRenew: 6 };
const BLANK = { ...NUMS, tools: [], models: [], daily: "", on: {}, done: {}, has: {}, goal: 20, iPlan: "", iSize: "S", iProd: {} };
const EX = { ...BLANK, example: true, has: { seats: true, use: true }, tests: 10000, spikes: 13400, capStops: 96, oneTime: 90000, goal: 25,
 tools: [{ name: "Microsoft 365 Copilot", seats: 5000, price: 30, active: 3500, both: 0, renew: 4, after: 30 }],
 models: [{ name: "AI paid by use", inM: 13000, outM: 1150, pIn: 4, pOut: 20, hit: 0, cached: 10, write: 25 }] };
const KEYS = ["cancel", "idle", "dup", "commit", "runaway", "limits", "tests", "trim", "cache", "model", "batch", "gpu", "iusers"];
const PLANS = ["products", "named", "site"], PROD = { cortex: "Cortex", maven: "Maven", go: "Maven GO", kc: "KC", twin: "Twin", marshal: "Marshal" };
let S;
const n0 = (v, k) => { const n = Math.min(1e12, Math.max(0, +String(v ?? "").replace(/[^\d.]/g, "") || 0)); return PC.has(k) ? Math.min(100, n) : n; };
// Anything loaded is read as plain numbers and short text, never as markup. Files from version 1 load too.
function clean(o) {
  const list = (x, spec, like) => (Array.isArray(x) ? x : []).slice(0, 60).map((r) => ({ name: String(r?.name ?? "").slice(0, 80), ...Object.fromEntries(spec.map(([k]) => [k, n0(r?.[k] ?? (k === "after" ? r?.price : like[k]), k)])), ...(spec === TOOL ? { cancel: r?.cancel === true, guess: r?.guess === true } : {}) }));
  const s = { tools: list(o.tools, TOOL, {}), models: list(o.models, MODEL, { cached: 10, write: 25 }), daily: String(o.daily ?? "").slice(0, 2e5), on: {}, done: {}, example: o.example === true };
  for (const k in NUMS) s[k] = n0(o[k] ?? NUMS[k], k);
  for (const k of KEYS) { s.on[k] = o.on?.[k] !== false; s.done[k] = o.done?.[k] === true; }
  s.has = { seats: o.has ? o.has.seats === true : s.tools.length > 0, use: o.has ? o.has.use === true : s.models.length > 0 || s.otherUse > 0, gpu: o.has ? o.has.gpu === true : s.gpuRent + s.gpuOwn + s.storage > 0 };
  s.has.intui = o.has?.intui === true; s.iPlan = PLANS.includes(o.iPlan) ? o.iPlan : ""; s.iSize = ["S", "M", "L"].includes(o.iSize) ? o.iSize : "S";
  s.iProd = Object.fromEntries(Object.keys(PROD).map((k) => [k, o.iProd?.[k] === true]));
  s.goal = o.goal === undefined ? null : o.goal === null ? null : n0(o.goal);
  return s;
}
const keep = () => { try { S.example ? 0 : localStorage.setItem("ai-cost-v2", JSON.stringify(S)); } catch {} };
const old = () => { try { const o = JSON.parse(localStorage.getItem("ai-cost-v2")); return o && Array.isArray(o.tools) && (o.tools.length || o.models?.length || o.has?.gpu || o.has?.intui) ? o : null; } catch { return null; } };

const share = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, PC.has(k) ? v / 100 : v]));
// The model's inputs. A part of the bill the person said they do not pay is left out.
function inputs() {
  const u = S.has.use, x = { ...share(S), tools: S.has.seats ? S.tools : [], models: u ? S.models.map(share) : [] };
  if (!u) Object.assign(x, { otherUse: 0, tests: 0, spikes: 0, over: 0, committed: 0 });
  if (!S.has.gpu) Object.assign(x, { gpuRent: 0, gpuOwn: 0, storage: 0 });
  if (!u && !S.has.gpu) x.oneTime = 0;
  x.intui = S.has.intui ? { plan: S.iPlan, size: S.iSize, products: Object.keys(PROD).filter((k) => S.iProd[k]), users: S.iUsers, active: S.iActive, used: S.iUsed, renew: S.iRenew } : null;
  return x;
}
const useMonth = () => sum(S.models.map((m) => Cost.tokens(share(m)))) / 12 + S.otherUse;
// A usage bill given in dollars: 70% of it is text sent, 30% is text written, at a large model's price.
function setUse(v) {
  const now = useMonth();
  if (now > 0 && v > 0) { for (const m of S.models) { m.inM *= v / now; m.outM *= v / now; } S.otherUse *= v / now; }
  else { S.otherUse = 0; S.models = v > 0 ? [{ name: "AI paid by use", inM: v * .7 / 4, outM: v * .3 / 20, pIn: 4, pOut: 20, hit: 0, cached: 10, write: 25 }] : []; }
}
function work() {
  const x = inputs(), on = {}, all = {}; for (const k of KEYS) { on[k] = S.on[k] && !S.done[k]; all[k] = !S.done[k]; }
  const r = Cost.run(x, on); unit = r.base < 100000 ? 10 : 1000;
  if (S.goal !== null) S.target = Math.round(r.base * (1 - S.goal / 100));
  x.target = S.target;
  const known = { ...x, tools: x.tools.map((t) => (t.guess ? { ...t, active: t.seats, both: 0 } : t)) };
  return { x, r, on, best: Cost.run(x, all), sure: Cost.recordOnly(known, on), range: Cost.range(x, on) };
}

/* ---------- small pieces ---------- */
const field = (id, l, u, v, o = {}) => `<label class="field" for="${id}"><span>${l}</span><span class="in${u ? " u" + (u === "$" ? "d" : "p") : ""}">${u ? `<i>${u}</i>` : ""}<input type="text" inputmode="decimal" autocomplete="off" id="${id}" value="${v === null ? "" : show(v)}"${o.ph ? ` placeholder="${o.ph}"` : ""}></span>${o.note ? `<small>${o.note}</small>` : ""}</label>`;
const more = (id, t, body) => `<details id="${id}"><summary>${t}</summary><div>${body}</div></details>`;
const tick = (id, on, t, s) => `<label class="tick" for="${id}"><input type="checkbox" id="${id}"${on ? " checked" : ""}><span><b>${t}</b>${s ? `<small>${s}</small>` : ""}</span></label>`;

function bill() {
  const x = inputs(), rows = x.tools.filter((t) => t.seats > 0).map((t) => [esc(t.name || "Tool"), `${num(t.seats)} seats at $${show(t.price)} a month`, t.seats * t.price * 12]);
  const use = S.has.use ? useMonth() * 12 : 0; if (use > 0) rows.push(["AI paid by use", `${usd(use / 12)} a month`, use]);
  const own = Cost.intui(x.intui, 0);
  if (own.base > 0) rows.push(["IntuigenceAI", { named: `${num(S.iUsers)} named users at $15,000 a year`, site: `Site-wide, ${SITE[S.iSize][0].toLowerCase()} plant`, products: x.intui.products.map((k) => PROD[k]).join(", ") }[S.iPlan], own.base - 10 * own.extra]);
  if (own.extra > 0) rows.push(["Extra Intui Credits", `${num(own.extra)} at $10 each`, 10 * own.extra]);
  if (S.has.gpu) for (const [n, d, v] of [["Rented GPUs", `$${num(S.gpuRent)} a month`, S.gpuRent * 12], ["GPUs you own", "Cost for a year", S.gpuOwn], ["Storage for AI", "Cost for a year", S.storage]]) if (v > 0) rows.push([n, d, v]);
  const total = sum(rows.map((r) => r[2])); unit = total < 100000 ? 10 : 1000;
  return `<h2>Your AI bill</h2>` + (rows.length ? rows.map(([n, d, v]) => `<p><span>${n}<small>${d}</small></span><b>${usd(v)}</b></p>`).join("") + `<p class="total"><span>A year</span><b>${usd(total)}</b></p>` : `<p class="empty">It fills in as you answer.</p>`);
}

/* ---------- IntuigenceAI, price book v2 ---------- */
const SITE = { S: ["Small", "About 50 pieces of equipment"], M: ["Medium", "About 500 pieces of equipment"], L: ["Large", "About 5,000 pieces of equipment"] };
const pick = (name, id, on, t, s) => tick(id, on, t, s).replace('type="checkbox"', `type="radio" name="${name}"`);
function ownBody() {
  const B = Cost.BOOK, p = S.iPlan, own = Cost.intui({ ...inputs().intui, plan: p }, 0), d = (v) => "$" + v.toLocaleString("en-US");
  return pick("iPlan", "plan-products", p === "products", "Individual products", "Pay for the products you choose, shared by everyone at the plant") +
   pick("iPlan", "plan-named", p === "named", "Named users", `All six products for ${d(B.named[0])} a year for each person, with ${num(B.named[1])} credits`) +
   pick("iPlan", "plan-site", p === "site", "Site-wide", "All six products for everyone at one plant, for $150,000 to $2.5 million a year") +
   (p === "products" ? `<h2 class="sub2">Which products?</h2>` + Object.keys(PROD).map((k) => tick("prod-" + k, S.iProd[k], PROD[k], `${d(B.products[k][0])} a year with ${num(B.products[k][1])} credits`)).join("") : "") +
   (p === "site" ? `<h2 class="sub2">How large is the plant?</h2>` + Object.keys(SITE).map((k) => pick("iSize", "size-" + k, S.iSize === k, SITE[k][0], `${SITE[k][1]}, ${d(B.site[k][0])} a year with ${num(B.site[k][1])} credits`)).join("") : "") +
   (p ? `<div class="pair own">${p === "named" ? field("iUsers", "Named users you pay for", "", S.iUsers || null) + field("iActive", "People who used it in the last 28 days", "", S.iActive || null, { ph: "Not sure" }) : ""}${field("iUsed", "Intui Credits used in a year", "", S.iUsed || null, { ph: "Not sure" })}</div><p class="hint">If you leave the credits empty, we assume you stay within the ones your plan includes. Each extra credit costs ${d(B.credit)}.</p>` : "");
}
const ownNeed = () => { const q = S.iProd; return !S.iPlan ? "Pick how you buy it, or go back and untick IntuigenceAI." : S.iPlan === "named" && !(S.iUsers > 0) ? "Enter how many named users you pay for." : S.iPlan !== "products" ? "" :
  !Object.values(q).some(Boolean) ? "Pick at least one product." : (q.go || q.twin) && !q.maven ? "Maven GO and Twin are sold with Maven. Tick Maven too." : (q.kc || q.marshal) && !q.cortex && !q.maven ? "KC and Marshal are sold with Cortex or Maven. Tick one of them too." : ""; };

/* ---------- the questions ---------- */
const Q = {
 pay: { t: "What does your company pay for?", s: "Pick all that apply.", body: () => tick("has-seats", S.has.seats, "AI assistants, paid per person", "Microsoft 365 Copilot, ChatGPT, Claude and similar") + tick("has-use", S.has.use, "AI paid by use", "Your own AI apps and agents, billed for each request by Azure, OpenAI, Anthropic, Amazon, Google and similar") + tick("has-intui", S.has.intui, "IntuigenceAI", "Individual products, named users or site-wide, with Intui Credits") + tick("has-gpu", S.has.gpu, "GPUs we rent or own", "Only if you run AI models yourselves. GPUs are the computers that run them"),
  need: () => (S.has.seats || S.has.use || S.has.gpu || S.has.intui ? "" : "Pick at least one to go on.") },
 tools: { if: "seats", t: "Which assistants, and how many seats?", s: "A seat is one person's paid licence.", body: () => `<div class="chips">${LIST.map(([n], i) => `<button type="button" data-tool="${i}" aria-pressed="${S.tools.some((t) => t.name === n)}">${n}</button>`).join("")}<button type="button" data-tool="other">Another tool</button></div>` +
   S.tools.map((t, i) => `<fieldset><legend>${LIST.some(([n]) => n === t.name) ? esc(t.name) : `<input type="text" id="tool-${i}-name" aria-label="Name of the tool" placeholder="Name of the tool" value="${esc(t.name)}">`}<button type="button" class="plain" data-drop="${i}" aria-label="Remove ${esc(t.name || "tool")}">Remove</button></legend><div class="pair">${field(`tool-${i}-seats`, "Seats", "", t.seats || null)}${field(`tool-${i}-price`, "Price per seat a month", "$", t.price || null)}</div></fieldset>`).join("") +
   (S.tools.length ? `<p class="hint">We filled in list prices. Change them if you pay something else.</p>` : ""),
  need: () => (S.tools.some((t) => t.seats > 0) ? "" : "Pick a tool and enter how many seats you pay for.") },
 active: { if: "seats", t: "How many people used it in the last 28 days?", s: "This finds the seats you pay for and nobody uses. Leave it empty if you do not know, and we will use 70% as a guess.", body: () => S.tools.map((t, i) => `<fieldset><legend>${esc(t.name || "Tool")}</legend><div class="pair">${field(`tool-${i}-active`, `People, out of ${num(t.seats)} seats`, "", t.guess ? null : t.active, { ph: "Not sure" })}${i ? field(`tool-${i}-both`, `Of those, people who also use ${esc(S.tools[0].name || "the first tool")}`, "", t.both || null, { ph: "0" }) : ""}</div></fieldset>`).join("") +
   more("find-active", "Where do I find this?", `<p>For Microsoft 365 Copilot, ask your Microsoft 365 administrator for the Copilot usage report. It is in the admin center under Reports, then Usage. You can load the exported file here.</p><p><label for="report">Copilot usage report (.csv)</label><input type="file" id="report" accept=".csv,text/csv"></p><p id="read" role="status"></p><p>For ChatGPT and Claude, the workspace owner can see activity for each member in the admin settings.</p><p>28 days is how ${a("https://learn.microsoft.com/en-us/viva/insights/org-team-insights/copilot-dashboard", "Microsoft counts an active Copilot user")}.</p>`) },
 usage: { if: "use", t: "How much do you spend on AI by use, in a normal month?", s: "Add up the invoices from every AI provider. Leave out any GPUs you rent. A rough figure is fine.", body: () => field("use", "Dollars a month", "$", useMonth() ? Math.round(useMonth()) : null) +
   more("find-use", "Where do I find this?", `<p>Look at last month's invoice, or ask whoever manages your cloud account. Azure shows it under Cost Management. OpenAI and Anthropic show it on the usage page of their developer console.</p>`) + more("why-use", "What does “by use” mean?", `<p>AI models charge for every piece of text they read and write. The pieces are called tokens. A token is about three quarters of a word. More questions, longer documents and AI agents that take many steps all make this bill grow.</p>`),
  need: () => (useMonth() > 0 ? "" : "Enter a rough monthly figure, or go back and untick “AI paid by use”.") },
 surprise: { if: "use", t: "Did any AI spending take you by surprise in the last year?", s: "For example, an AI agent that got stuck over a weekend and kept spending. Leave it empty if not.", body: () => field("spikes", "Surprise spending in the last year", "$", S.spikes || null, { ph: "0" }) +
   more("find-spikes", "Work it out from daily charges", `<p>Paste one line per charge, with a date and an amount. Everything above your daily limit counts as a surprise.</p><div class="pair">${field("limit", "Daily limit", "$", S.limit)}</div><label for="daily">Daily charges</label><textarea id="daily" placeholder="2026-10-01, 105.94">${esc(S.daily)}</textarea><p id="found" role="status">${found()}</p>`) },
 place: { if: "use", t: "Which of these do you already do?", s: "We will not count a saving you already have. Leave everything unticked if you are not sure.", body: () => [["runaway", "A daily cap stops AI spending automatically"], ["cache", "Repeated text is reused at a lower price", "Called prompt caching"], ["model", "Simple work goes to a cheaper model", "Called model routing"], ["batch", "Work that can wait runs overnight at a lower price", "Called batch processing"], ["commit", "We get a discount for committing to a yearly amount"]].map(([k, t, s]) => tick("done-" + k, S.done[k], t, s)).join("") },
 intui: { if: "intui", t: "How do you buy IntuigenceAI?", s: "These are list prices for one plant. Your contract may differ.", body: () => ownBody() +
   more("why-credit", "What is an Intui Credit?", `<p>It is how we measure use. One credit costs $10. A standard engineering question uses 0.15 credits, a deep analysis uses 3 and a standard workflow uses 5.</p>`) +
   more("why-own", "What is not counted here?", `<p>Reading in your drawings and documents for the first time, and the days our engineers spend on setup, are charged once. They are not part of the yearly bill.</p><p>The only saving we look for is named users nobody uses. We need both the number of people and the credits to work it out, because each user you give back takes 2,250 credits with them.</p>`),
  need: ownNeed },
 gpu: { if: "gpu", t: "What do your GPUs and storage cost?", s: "Fill in what applies and leave the rest empty. Rough figures are fine.", body: () => `<fieldset><legend>GPUs you rent</legend><div class="pair">${field("gpuRent", "Dollars a month", "$", S.gpuRent || null, { ph: "0" })}${field("gpuBusy", "Share of the time they are busy", P, S.gpuBusy === 100 ? null : S.gpuBusy, { ph: "Not sure" })}</div></fieldset><fieldset><legend>GPUs you own, and storage</legend><div class="pair">${field("gpuOwn", "GPUs, dollars a year", "$", S.gpuOwn || null, { ph: "0" })}${field("storage", "Storage for AI, dollars a year", "$", S.storage || null, { ph: "0" })}</div></fieldset>` +
   more("find-gpu", "Where do I find this?", `<p>Rented GPUs are on your cloud invoice, usually listed as virtual machines. Whoever runs them can tell you how busy they are.</p><p>For GPUs you own, divide what you paid by the number of years you expect to use them, and add the electricity for a year.</p><p>Storage means the documents and search data your AI reads. Rented storage counts here too.</p>`) + more("why-gpu", "Which of these can be lowered?", `<p>Rented GPUs, because you may be paying for hours when they do nothing. If you leave the busy share empty, we claim no saving.</p><p>For GPUs you own, the money is already spent. Switching one off saves little more than electricity. We count them, and storage, so that your total is right.</p>`),
  need: () => (S.gpuRent + S.gpuOwn + S.storage > 0 ? "" : "Enter at least one cost, or go back and untick “GPUs we rent or own”.") },
 target: { t: "What do you want to pay?", s: () => `Today you pay about <b>${usd(work().r.base)}</b> a year.`, body: () => `<div class="chips">${[10, 20, 30, 40].map((g) => `<button type="button" data-goal="${g}" aria-pressed="${S.goal === g}">${g}% less</button>`).join("")}</div>` + field("target", "Or enter an amount for a year", "$", Math.round(work().x.target)) }
};
const steps = () => Object.keys(Q).filter((k) => !Q[k].if || S.has[Q[k].if]);
const found = () => { const d = Cost.daily(S.daily, S.limit); return d.days ? `${num(d.n)} of ${num(d.days)} days went over $${num(S.limit)}. The highest day was $${num(d.top)}. Spending above the limit was $${num(d.above)} of $${num(d.total)}, or $${num(d.above * 365 / d.days)} over a year.` : ""; };

/* ---------- pictures ---------- */
const PERSON = `<svg viewBox="0 0 20 26" aria-hidden="true"><circle cx="10" cy="6" r="5"/><path d="M1 26v-5a9 8 0 0 1 18 0v5z"/></svg>`;
const people = (used, all) => { const n = Math.round(100 * Math.min(1, used / all)); return `<div class="people" role="img" aria-label="${n} of every 100 people used it">${Array.from({ length: 100 }, (_, i) => `<i class="${i < n ? "" : "idle"}">${PERSON}</i>`).join("")}</div>`; };
const PAGE = `<svg viewBox="0 0 48 62" aria-hidden="true"><path class="sheet" d="M2 2h32l12 12v46H2z"/><path class="ln" d="M11 22h26M11 31h26M11 40h26M11 49h16"/></svg>`;
function bar(r, T) {
  const k = 100 * r.after / r.base, t = 100 * T / r.base;
  return `<div class="bill" role="img" aria-label="Today ${usd(r.base)} a year. After the steps ${usd(r.after)}. Saving ${usd(r.base - r.after)}.">
   <div class="lab"><span>Still to pay<b>${big(r.after)}</b></span><span>Saved each year<b class="or">${big(r.base - r.after)}</b></span></div>
   <div class="strip"><i style="width:${k}%"></i><em></em></div>${T > 0 && T < r.base ? `<div class="aim${t > 50 ? " l" : ""}" style="left:${t}%"><span>${S.example ? "Its" : "Your"} target ${big(T)}</span></div>` : ""}</div>`;
}

/* ---------- the example, told as a story ---------- */
let G = {};
const TALE = [
 { t: "A company bought an AI assistant for all 5,000 of its people", s: "We made this company up to show you how the calculator works. Each licence costs $30 a month, which includes the computers that run the assistant. The company pays $1.8 million a year.",
   pic: () => people(3500, 5000) + `<p class="cap">Each figure is 50 people.</p>`, q: "Guess how many of them used it last month", o: ["Nearly all of them", "About 7 in 10", "About half"],
   a: () => ["3,500 people did. The other 1,500 never opened it.", `The company can keep 350 spare licences and give back 1,150 when its contract renews. That saves ${usd(work().r.cut.idle)} a year.`] },
 { t: "One Friday evening, its AI agent got stuck", s: "An AI agent is a program that does tasks by itself. This one could not reach a database, so it tried again every ten seconds. Each try cost 60 cents, and nobody looked until Monday morning.",
   pic: () => `<div class="week" role="img" aria-label="Spending climbs in a straight line from Friday evening to Monday morning"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0 100L100 4V100z"/><path class="up" d="M0 100L100 4"/></svg><b class="huh">?</b><b class="end">$13,400</b><span class="stop">A $500 cap stops it here</span></div><div class="days"><span>Friday 6 pm</span><span>Saturday</span><span>Sunday</span><span>Monday 8 am</span></div>`,
   q: "Guess what that weekend cost", o: ["About $140", "About $1,400", "About $13,400"],
   a: () => ["It cost $13,400. The agent tried 22,320 times.", "A spending cap of $500 would have switched it off by 8:20 on Friday evening."] },
 { t: "Its AI app reads the same pages again and again", s: "When someone asks the app a question, it sends the AI model that question together with instructions and manuals. The company pays for every page the model reads.",
   pic: () => `<div class="pages" role="img" aria-label="Ten pages, six of them the same as last time">${Array.from({ length: 10 }, (_, i) => `<i class="${i < 6 ? "same" : ""}">${PAGE}</i>`).join("")}</div>`,
   q: "Guess how many of every 10 pages are the same as last time", o: ["2 pages", "4 pages", "6 pages"],
   a: () => ["6 pages are the same, and the company pays full price for them every time.", `AI providers charge about a tenth of the price for pages the model has just read. Using that saves about ${usd(work().r.cut.cache)} a year.`] }
];
function story(n) {
  if (!S.example) S = clean(EX);
  const c = TALE[n - 1], last = TALE.length + 1, el = $("tale"), r = work().r; let h = `<p class="count">${n} of ${last}</p>`;
  if (c) h += `<h1>${c.t}</h1><p class="lead">${c.s}</p><div class="pic">${c.pic()}</div><div id="turn" aria-live="polite">${turn(n)}</div>`;
  else {
    const row = (t, v, d) => `<li><span>${t}<small>${d}</small></span><b>${usd(v)}</b></li>`, three = r.cut.idle + r.cut.runaway + r.cut.cache;
    h += `<h1>Its AI bill could go from ${big(r.base)} to ${big(r.after)} a year</h1>${bar(r, 0)}<ul class="sumup">${row("Licences nobody uses", r.cut.idle, "Known from its own records")}${row("Pages the model reads again", r.cut.cache, "Estimate")}${row("The weekend the agent got stuck", r.cut.runaway, "Estimate")}${row("Smaller steps", r.base - r.after - three, "Estimates, such as using a cheaper model for simple work")}</ul>
     <p class="lead">Your company may have the same three problems. A few questions will tell you roughly what they cost.</p><div class="nav"><button type="button" class="main" data-go="new">Try it with my own numbers</button><button type="button" data-go="result">See every step for this company</button><button type="button" class="plain" data-go="story-${n - 1}">Back</button></div>`;
  }
  el.className = G[n] === undefined ? "" : "shown"; el.innerHTML = h;
}
function turn(n) {
  const c = TALE[n - 1], back = `<button type="button" class="plain" data-go="${n > 1 ? "story-" + (n - 1) : "home"}">Back</button>`;
  if (G[n] === undefined) return `<h2>${c.q}</h2><div class="chips">${c.o.map((o, i) => `<button type="button" data-guess="${i}">${o}</button>`).join("")}</div>${n > 1 ? back : ""}`;
  const [t, p] = c.a(); return `<h2 class="or">${t}</h2><p class="lead">${p}</p><div class="nav"><button type="button" class="main" data-go="story-${n + 1}">${n < TALE.length ? "Next" : "See the new bill"}</button>${back}</div>`;
}

/* ---------- the result ---------- */
const WHO = { plan: "Plan, led by the business", control: "Control, led by IT", optimize: "Optimize, led by engineering" };
const CUT = {
 iusers: { g: "plan", t: (r) => `Give back ${num(r.seats.iusers)} IntuigenceAI named ${r.seats.iusers === 1 ? "user" : "users"}`, w: "You pay for more named users than people use. Give the rest back at renewal, as long as the credits that stay still cover your use.", c: ({ x, best }) => { const i = x.intui, n = best.seats.iusers, k = i.users - n; return `${num(i.active)} people + ${pct(x.spare * 100)} spare = ${num(Cost.intui(i, x.spare).need)} needed. You use ${num(i.used)} credits, and ${num(k)} users bring ${num(k * 2250)}. ${num(i.users)} − ${num(k)} = ${num(n)} users × $15,000 a year.`; } },
 cancel: { g: "plan", t: () => "Cancel tools you do not need", w: "You marked these tools as not needed.", c: ({ x }) => x.tools.filter((t) => t.cancel).map((t) => `${esc(t.name)}: ${num(t.seats)} × $${show(t.price)} × 12 months`).join("<br>") },
 idle: { g: "plan", t: (r) => `Give back ${num(r.seats.idle)} seats nobody uses`, w: "You pay for more seats than people use. Keep a few spare and give up the rest when the contract renews.",
  c: ({ x }) => x.tools.filter((t) => !t.cancel).map((t) => { const k = Math.min(t.seats, Math.ceil(Math.min(t.active, t.seats) * (1 + x.spare) - 1e-9)); return `${esc(t.name || "Tool")}: ${num(t.active)} people + ${pct(x.spare * 100)} spare = ${num(k)} seats needed. ${num(t.seats)} − ${num(k)} = ${num(t.seats - k)} seats to drop × $${show(t.price)} × 12 months.${t.guess ? " The number of people is our guess." : ""}`; }).join("<br>") + `<br>Microsoft lets you lower the number of seats ${a("https://learn.microsoft.com/en-us/partner-center/developer/change-the-quantity-of-a-subscription", "only within 7 days of renewal")}.` },
 dup: { g: "plan", t: (r) => `Give people one assistant instead of two`, w: "Some people have two assistants that do much the same work.", c: ({ x, best }) => `${num(sum(x.tools.slice(1).map((t) => t.both)))} people use both. With the spare seats, that is ${num(best.seats.dup)} seats of the second tool.` },
 commit: { g: "plan", t: () => "Commit to a yearly amount for a discount", w: "Providers lower the price when you promise to spend a set amount. Do this last, once the bill has settled.", c: ({ x }, v) => `${usd(v / (x.cover * x.discount || 1))} left after the other steps × ${pct(x.cover * 100)} committed × ${pct(x.discount * 100)} discount.` },
 runaway: { g: "control", t: () => "Put a daily cap on AI spending", w: "A stuck AI agent can spend all weekend before anyone notices. A cap stops it the same day.", c: ({ x }) => `$${num(x.spikes)} of surprise spending × ${pct(x.capStops * 100)} that a cap would stop.` },
 limits: { g: "control", t: () => "Set a spending limit per person", w: "A few heavy users often make up much of the bill.", c: ({ x }) => `$${num(x.over)} above the limit × ${pct(100 - x.approved * 100)} you would not approve.` },
 tests: { g: "control", t: () => "Run tests and scheduled jobs less often", w: "Automatic jobs keep spending whether or not anyone reads the result.", c: ({ x }) => `$${num(x.tests)} a month × 12 × ${pct(x.skip * 100)} skipped, after the cap above.` },
 trim: { g: "optimize", t: () => "Send shorter text to the AI", w: "AI charges for every word it reads. Long instructions and whole documents are paid for on every request.", c: ({ x }, v) => `${usd(v / (x.trim || 1))} paid for text sent × ${pct(x.trim * 100)} shorter.` },
 cache: { g: "optimize", t: () => "Stop paying full price for repeated text", w: "Most requests repeat the same instructions. Providers charge about a tenth of the price for text the model has just read.", c: ({ x }) => { const m = x.models[0]; return x.models.length === 1 && m.hit === 0 ? `Of every $100 of text sent, $${num(x.hitGoal * 100)} repeats and costs $${show(+(x.hitGoal * 100 * m.cached).toFixed(1))}. The other $${num(100 - x.hitGoal * 100)} costs $${show(+((1 - x.hitGoal) * 100 * (1 + m.write)).toFixed(1))}, because storing it costs ${pct(m.write * 100)} more. So $100 becomes $${show(+(100 * (x.hitGoal * m.cached + (1 - x.hitGoal) * (1 + m.write))).toFixed(1))}.` : "Worked out for each model from how much it already reuses."; } },
 model: { g: "optimize", t: () => "Use a cheaper model for simple work", w: "Large models cost more than mid-size ones, and many tasks do not need them.", c: ({ x }) => `${pct(x.easy * 100)} of the work moves to a model at $${show(x.sIn)} and $${show(x.sOut)} per million tokens. ${pct(x.redo * 100)} of that is done again on the large model.` },
 gpu: { g: "optimize", t: () => "Stop renting GPUs while they are idle", w: "A rented GPU costs the same whether it is working or idle. Switch it off between jobs, or rent fewer.", c: ({ x }) => { const need = x.gpuBusy * (1 + x.gpuSpare); return `Busy ${pct(x.gpuBusy * 100)} of the time, plus ${pct(x.gpuSpare * 100)} extra = ${pct(need * 100)} needed. The other ${pct(100 - need * 100)} is idle × ${pct(x.gpuOff * 100)} you could stop paying for × $${num(x.gpuRent)} × 12 months. This works only if your contract lets you stop paying between jobs.`; } },
 batch: { g: "optimize", t: () => "Run work that can wait at a lower price", w: "Providers sell slower answers for less. Reports and bulk document reading can run overnight.", c: ({ x }, v) => `${usd(v / (x.wait * x.batchOff || 1))} × ${pct(x.wait * 100)} that can wait × ${pct(x.batchOff * 100)} discount.` }
};

function result() {
  const W = work(), { r, best, sure, range, on, x } = W, T = x.target, saved = r.base - r.after, G2 = { plan: 0, control: 0, optimize: 0 };
  for (const k in CUT) if (k !== "commit") G2[CUT[k].g] += r.cut[k];
  G2.optimize += r.cut.rebound;
  G2.plan += r.cut.commit;
  const certain = r.base - sure.after, guess = x.tools.some((t) => t.guess);
  const known = (k) => Cost.RECORD.includes(k) && !(k !== "cancel" && k !== "iusers" && guess);
  const ex = S.example, src = ex ? "the company's own records" : "your own numbers";
  $("edit").textContent = ex ? "Use my own numbers" : "Edit my answers"; $("edit").dataset.go = ex ? "new" : "pay";
  $("top").innerHTML = (ex ? `<p class="hint">This is the made-up company from the example.</p>` : "") +
   `<h1>${saved > unit / 2 ? `${ex ? "Its" : "Your"} AI bill could go from ${big(r.base)} to ${big(r.after)} a year` : `${ex ? "It pays" : "You pay"} ${big(r.base)} a year, and these steps do not lower it`}</h1>` +
   (saved > unit / 2 ? bar(r, T) + `<div class="three"${S.has.use || ((S.has.seats || S.has.intui) && S.has.gpu) ? "" : " hidden"}>${[["plan", "Plan", "Buy only what people use"], ["control", "Control", "Stop spending nobody approved"], ["optimize", "Optimize", "Pay less for the same work"]].filter(([g]) => S.has.use || (g === "plan" ? S.has.seats || S.has.intui : g === "optimize" && S.has.gpu)).map(([g, t, d]) => `<div><h3>${t}</h3><p>${d}</p><b>${Math.abs(G2[g]) > unit / 2 ? usd(G2[g]) : "No saving found"}</b></div>`).join("")}</div>` +
    `<p class="lead">${certain > unit / 2 ? `${usd(certain)} of the saving comes from ${src}.${saved - certain > unit / 2 ? " The rest is an estimate." : ""}` : "All of the saving is an estimate, so treat it as a starting point."}` : `<p class="lead">`) +
   (T > 0 && T < r.base ? ` ${sure.after <= T ? "That alone reaches the target." : r.after <= T ? "The target is reached only if some of the estimates hold." : `The result is still ${usd(r.after - T)} above the target. ${S.has.seats ? "Cancelling a tool or using AI less" : S.has.use || S.has.gpu ? "Using AI less" : "A smaller plan or fewer extra credits"} would have to cover the rest.`} <button type="button" class="link" data-go="target">Change the target</button>` : "") + "</p>";
  const list = KEYS.filter((k) => CUT[k] && !S.done[k] && best.cut[k] > unit / 2).sort((p, q) => known(q) - known(p) || (p === "commit") - (q === "commit") || best.cut[q] - best.cut[p]);
  const none = KEYS.filter((k) => !S.done[k] && !list.includes(k) && (["cancel", "idle", "dup"].includes(k) ? S.has.seats && k === "idle" : k === "iusers" ? false : k === "gpu" ? S.has.gpu && S.gpuRent > 0 && S.gpuBusy < 100 : S.has.use && !["limits", "tests"].includes(k)));
  const when = (k) => { if (k === "iusers") return S.iRenew ? `At renewal, in ${num(S.iRenew)} months` : "Can start now"; if (["cancel", "idle", "dup"].includes(k)) { const m = x.tools.filter((t, i) => (k === "cancel" ? t.cancel : k === "dup" ? i && t.both > 0 : !t.cancel && t.seats > t.active)).map((t) => t.renew), lo = Math.min(...m), hi = Math.max(...m); return !m.length || hi === 0 ? "Can start now" : lo === hi ? `At renewal, in ${hi} months` : `At renewal, in ${lo} to ${hi} months`; } return S.ready ? `Live in about ${num(S.ready)} months` : "Can start now"; };
  const open = new Set([...document.querySelectorAll("#list details[open]")].map((d) => d.id)), focus = document.activeElement?.id;
  $("list").innerHTML = (list.length ? "" : `<p>We found no saving in the numbers you gave us. If you left something as “Not sure”, filling it in may change that.</p>`) + `<ol>${(every ? list : list.slice(0, 5)).map((k) => `<li class="${on[k] ? "" : "off"}"><div class="act"><h3>${CUT[k].t(best)}</h3><b>${on[k] ? usd(r.cut[k]) : "Left out"}</b></div><p>${CUT[k].w}</p>${k === "idle" ? idlePic(x) : ""}<p class="meta">${WHO[CUT[k].g]}. ${when(k)}. <span class="${known(k) ? "yes" : ""}">${known(k) ? (ex ? "From its records" : "From your numbers") : "Estimate"}</span></p>${more("how-" + k, "Show the math", `<p>${CUT[k].c(W, best.cut[k])}</p>${tick("on-" + k, S.on[k], "Count this step")}`)}</li>`).join("")}</ol>` +
   (list.length > 5 ? `<button type="button" id="rest" aria-expanded="${every}">${every ? "Show only the first five" : `Show ${list.length - 5} smaller ${list.length === 6 ? "step" : "steps"}, worth ${usd(sum(list.slice(5).filter((k) => on[k]).map((k) => r.cut[k])))}${list.length === 6 ? "" : " together"}`}</button>` : "") +
   (r.cut.rebound < -unit / 2 ? `<p class="small">We took off ${usd(-r.cut.rebound)}, because people use AI more when it gets cheaper.</p>` : "") +
   (none.length ? `<p class="small">Checked, with no saving for you: ${none.map((k) => CUT[k].t(best).replace(/^Give back 0 seats/, "Give back seats").toLowerCase().replace(/\bai\b/g, "AI")).join("; ")}.</p>` : "");
  for (const id of open) if ($(id)) $(id).open = true; if (focus?.startsWith("on-")) $(focus)?.focus();
  const year = r.year, pay = S.oneTime > 0 && r.tech > 0 ? S.oneTime / (r.tech / 12) : 0;
  $("sure").innerHTML = (range[1] - range[0] > unit ? `<p>If every estimate comes in low, you would pay ${usd(range[1])}. If every one comes in high, ${usd(range[0])}.</p>` : `<p>This result uses only your own numbers, with no estimates in it.</p>`) +
   (saved > unit / 2 && year > r.after + unit ? `<p>In the next 12 months you would pay ${usd(year)}, because some steps wait for a renewal or take time to build.</p>` : "") +
   (r.tech > unit ? (pay ? `<p>Making the technical changes costs ${usd(S.oneTime)} once, which they earn back in about ${num(Math.max(1, Math.ceil(pay)))} months.</p>` : `<p>This does not include your team's time to make the changes. You can add a cost for it under “Change any number”.</p>`) : "");
  const gap = S.paid - r.base;
  if ($("check")) $("check").textContent = S.paid > 0 ? `This page adds up to ${usd(r.base)}. ` + (Math.abs(gap) <= S.paid * .05 ? "That is within 5% of your invoices." : `That is ${usd(Math.abs(gap))} ${gap > 0 ? "less" : "more"} than your invoices, so ${gap > 0 ? "a charge is missing" : "a price or an amount is too high"}.`) : "";
  summary = [`AI bill today: ${usd(r.base)} a year`, `After the steps below: ${usd(r.after)} a year`, `Target: ${usd(T)} a year`, "", ...list.filter((k) => on[k]).map((k, i) => `${i + 1}. ${CUT[k].t(best)}: ${usd(r.cut[k])} a year (${known(k) ? "from our numbers" : "estimate"}). ${WHO[CUT[k].g]}. ${when(k)}.`), ...(r.cut.rebound < -unit / 2 ? [`Less ${usd(-r.cut.rebound)}, because people use AI more when it gets cheaper.`] : []), "", `Range: ${usd(range[0])} to ${usd(range[1])} a year`].join("\n");
}
const idlePic = (x) => { const t = x.tools.filter((q) => !q.cancel), n = sum(t.map((q) => q.seats)), u = sum(t.map((q) => Math.min(q.active, q.seats))); return n ? people(u, n) + `<p class="cap">Each figure is ${n >= 100 ? `about ${num(n / 100)} ${Math.round(n / 100) === 1 ? "seat" : "seats"}` : "1% of the seats"}. Orange means nobody used it.</p>` : ""; };
let summary = "", every = false;
function numbers() {
  const open = new Set([...document.querySelectorAll("#all details[open]")].map((d) => d.id));
  const row = (p, spec) => (r, i) => `<fieldset><legend><input type="text" id="${p}-${i}-name" aria-label="Name" placeholder="Name" value="${esc(r.name)}"><button type="button" class="plain" data-del="${p}-${i}" aria-label="Remove ${esc(r.name || p)}">Remove</button></legend><div class="grid">${spec.filter(([k]) => k !== "both" || i).map(([k, l, u]) => field(`${p}-${i}-${k}`, l, u, r[k])).join("")}</div>${p === "tool" ? tick(`tool-${i}-cancel`, r.cancel, "Cancel this tool") : ""}</fieldset>`;
  $("all").innerHTML = (S.has.seats ? more("all-tools", "Assistants and seats", S.tools.map(row("tool", TOOL)).join("") + `<button type="button" data-add="tool">Add a tool</button>`) : "") +
   (S.has.intui ? more("all-intui", "IntuigenceAI", `<p>Prices are from the IntuigenceAI price book, version 2, December 2026.</p>` + ownBody() + (S.iPlan === "named" ? field("iRenew", "Months until renewal", "", S.iRenew) : "")) : "") +
   (S.has.use ? more("all-models", "AI models paid by use", `<p>We split your monthly figure into 70% text sent and 30% text written, at a large model's price. For an exact result, copy the tokens for each model from your provider's usage page.</p>` + S.models.map(row("model", MODEL)).join("") + `<button type="button" data-add="model">Add a model</button>`) : "") +
   more("all-est", "Estimates and where they come from", EST.filter(([h]) => (h === "Seats" ? S.has.seats || (S.has.intui && S.iPlan === "named") : h === "GPUs and storage" ? S.has.gpu : S.has.use || (S.has.gpu && h === "Commitment and timing"))).map(([h, fs]) => `<h3>${h}</h3>` + fs.map(([id, l, u, n]) => field(id, l, u, S[id], { note: n })).join("")).join("")) +
   more("all-check", "Compare with your invoices", field("paid", "What your invoices say you paid for AI in a year", "$", S.paid || null) + `<p id="check" role="status"></p>`) +
   more("all-method", "How the calculation works", `<p>We take the seats, usage and GPUs you pay for today and price them again after each step. The saving is the difference. This is the ${a("https://learn.microsoft.com/en-us/cloud-computing/finops/toolkit/hubs/savings-calculations", "method cost teams use for cloud bills")}.</p><p>Each step starts from the bill the step before it left, so no dollar is counted twice. A step is counted for a model only if it makes that model cheaper.</p><p>We do not count time saved or other benefits. This page is only about what you pay.</p>`) +
   more("all-save", "Save or load your numbers", `<p>Your answers stay in this browser. To move them to another computer, copy them into a file and load it there.</p><p><button type="button" id="copynum">Copy my numbers</button> <span id="saved" role="status"></span></p><p><label for="load">Load a file with saved numbers</label><input type="file" id="load" accept=".json,.txt,application/json"></p><label for="paste">Or paste saved numbers</label><textarea id="paste"></textarea>`);
  for (const id of open) if ($(id)) $(id).open = true;
}

/* ---------- moving around ---------- */
const go = (v) => { if (location.hash.slice(1) === v) view(); else location.hash = v; };
let was = "";
function view() {
  let v = location.hash.slice(1); const st = steps(), n = +(v.match(/^story-([1-4])$/) || [])[1];
  if (v !== "result" && !n && !st.includes(v)) v = "";
  if (v === "result" && !S.tools.length && !S.models.length && !S.otherUse && !S.has.gpu && !(S.has.intui && S.iPlan)) v = "";
  document.body.dataset.view = v === "result" ? "result" : n ? "story" : v ? "ask" : "cover";
  if (!v) { $("resume").hidden = !old(); }
  else if (n) story(n);
  else if (v === "result") { $("q").innerHTML = ""; numbers(); result(); }
  else ask(v);
  if (was !== v) { scrollTo(0, 0); const h = document.querySelector(v === "result" ? "#top h1" : n ? "#tale h1" : v ? "#q h1" : null); if (h && was !== "") { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
  was = v;
}
function ask(v) {
  const st = steps(), i = st.indexOf(v), q = Q[v];
  if (v === "active") for (const t of S.tools) if (t.guess) t.active = Math.round(t.seats * .7);
  $("q").innerHTML = `<p class="count">Question ${i + 1}${v === "pay" ? "" : ` of ${st.length}`}</p><h1>${q.t}</h1><p class="lead">${typeof q.s === "function" ? q.s() : q.s}</p><div class="body">${q.body()}</div><p id="need" class="need" role="alert"></p><div class="nav"><button type="button" class="main" id="next">${i === st.length - 1 ? "Show my result" : "Next"}</button><button type="button" class="plain" id="back">Back</button></div>`;
  $("bill").innerHTML = bill();
}
function start(o, v) { S = clean(o); every = false; go(v); view(); }
const text = (t) => { try { const o = JSON.parse(t); if (o && Array.isArray(o.tools) && Array.isArray(o.models)) return o; } catch {} return null; };
const loadIn = (t) => { const o = text(t); if (o) { S = clean({ ...o, example: false }); keep(); numbers(); result(); scrollTo(0, 0); } else $("saved").textContent = "These are not saved numbers from this page."; };

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset, v = location.hash.slice(1);
  if (d.go === "new") return start(BLANK, "pay");
  if (d.go === "example") { G = {}; return start(EX, "story-1"); }
  if (d.guess !== undefined) { const n = +v.slice(6); G[n] = +d.guess; $("tale").className = "shown"; $("turn").innerHTML = turn(n); const h = $("turn").firstElementChild; h.tabIndex = -1; h.focus({ preventScroll: true }); $("turn").scrollIntoView({ block: "nearest" }); return; }
  if (d.go === "resume") { const o = old(); if (o) { S = clean(o); go(S.tools.some((t) => t.seats) || S.models.length || S.gpuRent + S.gpuOwn + S.storage > 0 || (S.has.intui && !ownNeed()) ? "result" : "pay"); } return; }
  if (d.go === "home") { location.hash = ""; return; }
  if (d.go) return go(d.go);
  if (b.id === "next") { const w = Q[v].need?.(); if (w) { $("need").textContent = w; return; } const st = steps(), i = st.indexOf(v); return go(st[i + 1] || "result"); }
  if (b.id === "back") { const st = steps(), i = st.indexOf(v); return i ? go(st[i - 1]) : (location.hash = ""); }
  if (d.tool !== undefined) { const p = LIST[d.tool], at = p ? S.tools.findIndex((t) => t.name === p[0]) : -1; if (at >= 0) S.tools.splice(at, 1); else S.tools.push({ name: p ? p[0] : "", seats: 0, price: p ? p[1] : 0, active: 0, both: 0, renew: 6, after: p ? p[1] : 0, cancel: false, guess: true }); ask("tools"); keep(); const n = S.tools.length - 1; (at >= 0 ? document.querySelector(`[data-tool="${d.tool}"]`) : $(p ? `tool-${n}-seats` : `tool-${n}-name`))?.focus(); return; }
  if (d.drop !== undefined) { S.tools.splice(+d.drop, 1); ask("tools"); keep(); return; }
  if (d.goal) { S.goal = +d.goal; ask("target"); keep(); document.querySelector(`[data-goal="${d.goal}"]`).focus(); return; }
  if (d.del) { const [k, i] = d.del.split("-"); S[k + "s"].splice(+i, 1); numbers(); result(); keep(); return; }
  if (d.add) { S[d.add + "s"].push(d.add === "tool" ? { name: "", seats: 0, price: 0, active: 0, both: 0, renew: 6, after: 0, cancel: false } : { name: "", inM: 0, outM: 0, pIn: 0, pOut: 0, hit: 0, cached: 10, write: 25 }); numbers(); $(`${d.add}-${S[d.add + "s"].length - 1}-name`).focus(); return; }
  const copy = async (t, id) => { try { await navigator.clipboard.writeText(t); $(id).textContent = "Copied."; } catch { $(id).textContent = "Your browser did not allow copying."; } };
  if (b.id === "rest") { every = !every; result(); $("rest")?.focus(); return; }
  if (b.id === "copysum") copy(summary, "copied");
  if (b.id === "copynum") copy(JSON.stringify(S, null, 1), "saved");
});
document.addEventListener("input", (e) => {
  const el = e.target, id = el.id, m = id.match(/^(tool|model)-(\d+)-(\w+)$/), box = el.type === "checkbox";
  if (m) { const r = S[m[1] + "s"][m[2]], k = m[3]; if (!r) return;
    if (box) r[k] = el.checked; else if (k === "name") r.name = el.value.slice(0, 80);
    else { if (k === "price" && r.after === r.price) { r.after = n0(el.value); const f = $(`tool-${m[2]}-after`); if (f) f.value = show(r.after); } r[k] = n0(el.value, k); if (k === "active") { r.guess = el.value.trim() === ""; if (r.guess) r.active = Math.round(r.seats * .7); } if (k === "seats" && r.guess) { r.active = Math.round(r.seats * .7); const f = $(`tool-${m[2]}-active`); if (f) f.value = show(r.active); } } }
  else if (id.startsWith("plan-") || id.startsWith("size-")) {
    S[id.startsWith("plan-") ? "iPlan" : "iSize"] = id.slice(5);
    if (document.body.dataset.view === "result") numbers(); else ask("intui");
    $(id).focus();
  }
  else if (id.startsWith("prod-")) S.iProd[id.slice(5)] = el.checked;
  else if (id.startsWith("has-")) S.has[id.slice(4)] = el.checked;
  else if (id.startsWith("done-")) S.done[id.slice(5)] = el.checked;
  else if (id.startsWith("on-")) S.on[id.slice(3)] = el.checked;
  else if (id === "use") setUse(n0(el.value));
  else if (id === "target") { S.goal = null; S.target = n0(el.value); document.querySelectorAll("[data-goal]").forEach((b) => b.setAttribute("aria-pressed", false)); }
  else if (id === "daily" || id === "limit") { S[id] = id === "daily" ? el.value : n0(el.value); const d = Cost.daily(S.daily, S.limit); if (d.days) { S.spikes = Math.round(d.above * 365 / d.days); $("spikes").value = show(S.spikes); } $("found").textContent = found(); }
  else if (id === "paste") return el.value.trim() ? loadIn(el.value) : 0;
  else if (id === "gpuBusy") S.gpuBusy = el.value.trim() ? n0(el.value, id) : 100; // unknown: no saving claimed
  else if (id in NUMS) S[id] = n0(el.value, id); else return;
  if ($("need")) $("need").textContent = "";
  keep();
  if (document.body.dataset.view === "result") result(); else $("bill").innerHTML = bill();
});
// show thousands separators once a number has been typed
document.addEventListener("focusout", (e) => { const el = e.target; if (el.inputMode === "decimal" && el.value.trim()) el.value = show(n0(el.value, el.id.split("-").pop())); });
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && $("next") && document.body.dataset.view === "ask") { e.preventDefault(); e.target.blur(); $("next").click(); } });
function csv(t) { const out = [[""]]; let q = false; for (let i = 0; i < t.length; i++) { const c = t[i], r = out[out.length - 1]; if (q) { if (c === '"') { if (t[i + 1] === '"') { r[r.length - 1] += c; i++; } else q = false; } else r[r.length - 1] += c; } else if (c === '"') q = true; else if (c === ",") r.push(""); else if (c === "\n") out.push([""]); else if (c !== "\r") r[r.length - 1] += c; } return out; }
document.addEventListener("change", async (e) => {
  const f = e.target.files?.[0]; if (!f) return; const t = await f.text();
  if (e.target.id === "load") return loadIn(t);
  if (e.target.id !== "report") return;
  const rs = csv(t.replace(/^\uFEFF/, "")).filter((r) => r.length > 1), head = rs.shift() || [], day = (s) => Date.parse((s || "").trim());
  const c = head.findIndex((h) => /^\s*last activity date\s*(\(utc\))?\s*$/i.test(h)), d = head.findIndex((h) => /report refresh date/i.test(h));
  const known = c < 0 ? [] : rs.map((r) => day(r[c])).filter((v) => v > 0);
  if (!known.length) { $("read").textContent = "This file has no activity dates. Export the user table from the Copilot usage report."; return; }
  const end = Math.max(...(d < 0 ? known : rs.map((r) => day(r[d])).filter((v) => v > 0)), 0), n = known.filter((v) => v > end - 28 * 864e5).length;
  const i = Math.max(0, S.tools.findIndex((x) => /copilot/i.test(x.name))); S.tools[i].active = n; S.tools[i].guess = false; $(`tool-${i}-active`).value = show(n); keep();
  $("read").textContent = `${num(n)} of ${num(rs.length)} people in the report used Copilot in the 28 days before ${new Date(end).toISOString().slice(0, 10)}.`;
});
addEventListener("hashchange", view);
const hot = window.claude?.hot, boot = (d) => { S = clean(d?.tools ? d : old() ?? BLANK); view(); };
hot?.snapshot?.(() => S);
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
