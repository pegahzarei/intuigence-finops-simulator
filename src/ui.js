(() => {
  "use strict";
  const S = window.Sim;
  const { POLICIES, hasCtl, hasOpt, TIERS, REACTIONS, PILOT, runModel, runChecks, modelRule, pilotBridge, bridge, commitPlan, commitYear2, modelSpec, rangesOf, reviewCostOf } = S;

  // ---------- V, value of a correct outcome: labor value L = W x T x S x r, plus new value G ----------
  // The engine reads one number, valueLikely. It is always derived from the five parts.
  const VKEYS = ["wageHour", "minutesToday", "aiShare", "realizedShare", "newValue"];
  const VDEF = { wageHour: 54, minutesToday: 15, aiShare: 2 / 3, realizedShare: 1, newValue: 0 };
  const laborBase = (i) => i.wageHour * (i.minutesToday / 60) * i.aiShare;
  const vOf = (i) => Math.round((laborBase(i) * i.realizedShare + i.newValue) * 1e9) / 1e9;
  // An older scenario carries only valueLikely: keep wage, time and AI share at the defaults,
  // back-solve the realized share up to 100% and carry anything above that in new value.
  function withV(i) {
    const o = { ...i };
    if (!VKEYS.every((k) => Number.isFinite(o[k]))) {
      const V = Number.isFinite(o.valueLikely) ? Math.max(0, o.valueLikely) : vOf(VDEF);
      for (const k of ["wageHour", "minutesToday", "aiShare"]) if (!Number.isFinite(o[k])) o[k] = VDEF[k];
      const L = laborBase(o);
      o.realizedShare = L > 0 ? Math.min(1, V / L) : 0;
      o.newValue = Math.max(0, Math.round((V - L * o.realizedShare) * 1e6) / 1e6);
    }
    o.valueLikely = vOf(o);
    // H, review cost per outcome, follows the hourly labor cost: W x reviewer share x review minutes / 60.
    // A scenario saved before the link carries only the review cost: keep it by solving for the minutes.
    o.ranges = rangesOf(o);
    if (!Number.isFinite(o.reviewMinutes)) {
      const rate = o.wageHour * o.ranges.reviewer;
      o.reviewMinutes = rate > 0 && Number.isFinite(o.reviewCost) ? o.reviewCost * 60 / rate : S.DEFAULT_INPUTS.reviewMinutes;
    }
    o.reviewCost = reviewCostOf(o);
    // review that catches wrong outcomes: none, and a caught one redone in today's time, until someone sets them
    o.catchShare = Number.isFinite(o.catchShare) ? Math.min(1, Math.max(0, o.catchShare)) : 0;
    o.reworkShare = Number.isFinite(o.reworkShare) ? Math.min(3, Math.max(0, o.reworkShare)) : 1;
    // a scenario saved before gate 1 had a pilot carries no pilot inputs; one saved before the pilot was priced
    // by the week carries a total cost and an evaluation set, which Sim.pilotPlan reads per week
    for (const k of ["pilotWeeks", "pilotOutcomes"]) if (!Number.isFinite(o[k])) o[k] = S.DEFAULT_INPUTS[k];
    const pl = S.pilotPlan(o);
    if (!Number.isFinite(o.pilotWeekly)) o.pilotWeekly = Math.round(pl.weekly);
    if (!Number.isFinite(o.pilotChecks)) o.pilotChecks = Math.round(pl.checks);
    // dates: gate 4 in gate 3's month or later (the same month is one decision), a stop no sooner than the
    // gate 3 date, and a commitment no sooner than gate 4 can open, for a term of 12 or 24 months
    [o.g3Date, o.g4Date] = S.decisionDates(o);
    if (Number.isFinite(o.stopMonth) && o.stopMonth < 36 && o.stopMonth < o.g3Date) o.stopMonth = o.g3Date;
    if (o.releaseAt !== "proof") o.releaseAt = "date";
    const K = S.contractOf(o);
    o.commitMonth = K.commit; o.termMonths = String(K.term);
    return o;
  }
  const DEFAULT_INPUTS = withV({ ...S.DEFAULT_INPUTS, ...VDEF });

  // ---------- formatting ----------
  const MINUS = "\u2212", ARROW = "\u2192", DOT = " \u00B7 ";
  const money = (x, d = 1) => {
    const sign = x < 0 ? MINUS : "", a = Math.abs(x);
    if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(d)}M`;
    if (a >= 1e3) return `${sign}$${Math.round(a / 1e3)}k`;
    return `${sign}$${Math.round(a)}`;
  };
  const full = (x) => `${x < 0 ? MINUS : ""}$${Math.round(Math.abs(x)).toLocaleString("en-US")}`;
  // the ends of a range, to two significant figures: the ends move more between draws of the futures than the likely value does
  const ends = (x) => { const a = Math.abs(x), k = a >= 10 ? Math.pow(10, Math.floor(Math.log10(a)) - 1) : 1, v = Math.round(a / k) * k, s = x < 0 && v > 0 ? MINUS : "";
    return v >= 1e6 ? `${s}$${+(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M` : v >= 1e3 ? `${s}$${Math.round(v / 1e3)}k` : `${s}$${Math.round(v)}`; };
  const dollars = (x) => `${x < 0 ? MINUS : ""}$${Math.abs(x).toFixed(2)}`;
  const signed = (x, f) => (x >= 0 ? "+" : MINUS) + f(Math.abs(x));
  const pctText = (x) => `${Math.round(x * 100)}%`;
  // every chance on one base of 100, so chances on the same page compare at a glance
  const odds = (p) => {
    if (!(p > 0)) return "0 in 100";
    if (p < 0.005) return "under 1 in 100";
    if (p >= 1) return "100 in 100";
    if (p > 0.995) return "over 99 in 100";
    return `${Math.round(p * 100)} in 100`;
  };
  const oddsCap = (p) => { const t = odds(p); return t.charAt(0).toUpperCase() + t.slice(1); };
  // a need: 4 is Plan, on by default and kept in the inputs; 1 is Control, 2 is Optimize, and a policy set is their sum
  const planOn = (i = inputs) => i.plan !== false;
  function onBit(bit, pol = policy) { return bit === 4 ? planOn() : (pol & bit) === bit; }
  // a policy set's name with Plan as it is now, and the set with neither Control nor Optimize
  const mixName = (k) => S.mixName(k, planOn());
  const base0 = () => (planOn() ? "Plan only" : "alerts only");
  const leversOf = (k) => `${planOn() ? "forecast refresh, commitments, " : ""}${POLICIES[k].levers.toLowerCase()}`;
  const per100 = odds;
  const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
  const margin95 = (sd) => `\u00B1${(1.96 * sd * 100).toFixed(1)} points`;
  const monthTxt = (m) => (m > 36 ? "not by month 36" : `month ${Math.round(m)}`);
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const $ = (id) => document.getElementById(id);
  const tag = (source) => `<span class="tag tag-${slug(source)}">${source}</span>`;
  const sig3 = (x) => { const a = Math.abs(x); return a >= 1e9 ? `${(x / 1e9).toPrecision(3)}B` : a >= 1e6 ? `${(x / 1e6).toPrecision(3)}M` : a >= 1e3 ? `${(x / 1e3).toPrecision(3)}k` : String(Math.round(x)); };
  const m2 = (x) => `${x < 0 ? MINUS : ""}$${(Math.abs(x) / 1e6).toFixed(2)}M`;
  // round each part to $10k, then nudge the parts that rounded furthest so the shown parts add up to the shown total
  function roundParts(parts, unit = 1e4) {
    const total = parts.reduce((t, x) => t + x, 0), r = parts.map((x) => Math.round(x / unit) * unit);
    let diff = Math.round((Math.round(total / unit) * unit - r.reduce((t, x) => t + x, 0)) / unit);
    while (diff !== 0) {
      const dir = Math.sign(diff); let best = 0, bestGap = -Infinity;
      parts.forEach((x, i) => { const gap = (x - r[i]) * dir; if (gap > bestGap) { bestGap = gap; best = i; } });
      r[best] += dir * unit; diff -= dir;
    }
    return r;
  }
  const compact = (x) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : String(Math.round(x)));
  const pctV = (x) => `${+(x * 100).toFixed(1)}%`;
  const usd = (x) => (Math.abs(x - Math.round(x)) < 1e-9 ? `$${Math.round(x)}` : dollars(x));
  const hrs = (m) => `${+(m / 60).toFixed(3)} h`;
  const vLine = (i) => `V = ${usd(i.wageHour)} \u00D7 ${hrs(i.minutesToday)} \u00D7 ${pctV(i.aiShare)} \u00D7 ${pctV(i.realizedShare)} + ${usd(i.newValue)} = ${dollars(vOf(i))}`;
  const hLine = (i) => { const r = rangesOf(i).reviewer; return `H = ${usd(i.wageHour)}${Math.abs(r - 1) > 1e-9 ? ` \u00D7 ${pctV(r)}` : ""} \u00D7 ${+i.reviewMinutes.toFixed(2)} min \u00F7 60 = ${dollars(reviewCostOf(i))}`; };
  // realized share where V reaches a target, holding W, T, S and G
  const shareFor = (target, i) => { const L = laborBase(i); return L > 0 ? (target - i.newValue) / L : NaN; };
  // M is the cost of a wrong outcome that gets past review. With review catching some, the average wrong outcome
  // costs c x rework + (1 - c) x M, and lines about M say it is the one that gets past review.
  const mWrong = (i = inputs) => (S.catchOf(i) > 0 ? "A wrong outcome that gets past review" : "A wrong outcome");
  const mLine = (i) => {
    const c = S.catchOf(i);
    return c > 0 ? `M after review = ${pctV(c)} caught \u00D7 ${dollars(S.reworkOf(i))} rework + ${pctV(1 - c)} through \u00D7 ${usd(i.missLikely)} = ${dollars(S.missOf(i))} per wrong outcome`
      : `Review catches none, so each wrong outcome costs ${usd(i.missLikely)}`;
  };

  // ---------- the equation: terms, who leads them, where the data lives today ----------
  // "Where it lives today" comes from Microsoft Learn, GitHub Docs and Microsoft Tech Community, November 2026.
  const OWNERS = {
    business: { name: "Business", css: "var(--own-business)" },
    dev: { name: "Developers", css: "var(--own-dev)" },
    it: { name: "IT", css: "var(--own-it)" },
    users: { name: "End users", css: "var(--own-users)" },
    finops: { name: "FinOps for AI lead", css: "var(--own-finops)" },
    none: { name: "", css: "var(--slate)" },
  };
  const TERMS = {
    N: { sym: "N", name: "Outcomes", short: "Outcomes per week", bar: "Outcomes", own: "business", fields: ["demand", "adoptionHigh"],
      what: "How many outcomes the agent delivers.", today: "Foundry runs, Copilot Studio sessions and GitHub pull requests. Each product counts its own way." },
    a: { sym: "a", name: "Success rate", bar: "Success rate", own: "dev", fields: ["successLikely", "evalN", "successGain"],
      what: "The share of outcomes that are correct, measured on evaluation cases.", today: "Foundry evaluators, Copilot Studio success rate." },
    V: { sym: "V", name: "Value of a correct outcome", short: "Value of a correct one", bar: "Value of a correct one", own: "business", fields: VKEYS,
      what: "What one correct outcome is worth: labor value plus new value.", today: "Public wage statistics plus your time studies for labor value; before-and-after or A/B results for new value. Copilot Studio savings and Viva Insights reports hold point estimates that people enter." },
    M: { sym: "M", name: "Cost of a wrong outcome", short: "Cost of a wrong one", bar: "Cost of a wrong one", own: "business", fields: ["missLikely", "catchShare", "reworkShare"],
      what: "What a wrong outcome costs on average. Review catches some, and a caught one costs only its rework. One that gets past review costs rework, escalation or a lost customer.", today: "Products count failed runs and escalations.", gap: "No product puts a price on a wrong outcome yet." },
    H: { sym: "H", name: "Review cost per outcome", short: "Review cost", bar: "Review per outcome", own: "users", fields: ["reviewMinutes", "wageHour"],
      what: "People's time to check each outcome, priced at the hourly labor cost.", today: "Only indirect signals, such as review time.", gap: "No product prices review time yet." },
    Spend: { sym: "Spend", name: "AI spend", bar: "AI spend", own: "finops", fields: [],
      what: "All AI spend: fixed fees and usage, including runaway loops.", today: "The billing export (FOCUS), Microsoft Cost Management, Foundry Control Plane." },
    F: { sym: "F", name: "Fixed fees", bar: "Fixed fees", own: "it", led: "IT and Developers", fields: ["fixedMonthly", "buildCost", "controlMonthly", "optBuild", "planMonthly"],
      what: "Platform and support, the build, and the work to run guardrails and optimization.", today: "Provisioned throughput, GitHub Copilot seats and invoices." },
    p: { sym: "p", name: "Price per unit", short: "Price per unit", bar: "Price per 1M tokens", own: "finops", fields: ["price"],
      what: "The price of each unit above the included units. Units are tokens today, priced per million.", today: "Price sheets, cost exports in FOCUS." },
    u: { sym: "u", name: "Units per outcome", short: "Units per outcome (tokens today)", bar: "Tokens per outcome", own: "dev", fields: ["steps", "tokensK"],
      what: "Tokens per outcome: agent steps times tokens per step. Runaway loops burn tokens with no outcome, and they count here too.", today: "Token metrics in Foundry. Copilot Studio counts Copilot Credits instead." },
    U0: { sym: "U\u2080", name: "Included units", short: "Included units", bar: "Included tokens", own: "finops", fields: [],
      what: "Usage the fixed fees already cover, such as seat allowances or prepaid capacity. This plan includes none, so U\u2080 is 0.", today: "Prepaid capacity, PTU utilization." },
  };
  const TERM_KEYS = ["N", "a", "V", "M", "H", "u", "p", "F", "U0"];
  const measuredFor = (key) => (i) => (i.measured && Math.abs(i[key] - i.measured[key]) < 1e-9 ? "Your data" : "Your plan");
  const termSource = (k, i) => {
    if (k === "u") return measuredFor("steps")(i) === "Your data" && measuredFor("tokensK")(i) === "Your data" ? "Your data" : "Your plan";
    return { N: "Your plan", a: "Your data", V: "Estimate", M: "Estimate", H: "Estimate", p: "Your data", F: "Your plan", U0: "Your plan", Spend: "Result" }[k];
  };
  const tk = (k, text, hide) => `<span class="tk" style="--tc:${OWNERS[TERMS[k].own].css}"${hide ? ' aria-hidden="true"' : ""}>${text || TERMS[k].sym}</span>`;

  // ---------- inputs: each one sets a term or moves one over time ----------
  const GROUPS = [
    { id: "business", sec: "terms", own: "business", name: "Business", terms: ["N", "V", "M"], role: "Leads what the work is worth and how much of it there is." },
    { id: "developers", sec: "terms", own: "dev", name: "Developers", terms: ["a", "u", "F"], role: "Lead the success rate, AI spend per outcome and the build." },
    { id: "it", sec: "terms", own: "it", name: "IT", terms: ["F"], role: "Leads platform and support fees, and runs the guardrails under Control in Your levers." },
    { id: "users", sec: "terms", own: "users", name: "End users", terms: ["H", "M"], role: "Use and review: how people check the work, and the wrong outcomes they catch." },
    { id: "finops", sec: "terms", own: "finops", name: "FinOps for AI lead", terms: ["p", "U0"], role: "Keeps the forecast, the price and the commitment." },
    { id: "pilot", sec: "plan", own: "business", name: "Pilot, gate 1", sum: "measures a, u and V", role: "Led by Business. What gate 1 funds: a pilot on real work that measures the success rate, AI spend per outcome and the value of a correct outcome before production. Its length is with the gate dates, on the When each gate comes line. Used until pilot results are loaded." },
    { id: "dates", sec: "plan", own: "business", name: "Gate dates", sum: "moves N", role: "Led by Business with each gate's lead: IT confirms the gate 4 date and the FinOps for AI lead the contract dates. The pilot is a time box. Gates 3 and 4 open at their decision dates or a later monthly review, once the rule holds. Gates 5 and 6 follow your contract." },
    { id: "rule", sec: "plan", own: "business", name: "Funding rule", sum: "moves N", role: "Led by Business with finance. It sets when units go live, so it moves N." },
    { id: "planlead", sec: "plan", own: "finops", name: "Planning toolkit", sum: "moves p and F", role: "Led by the FinOps for AI lead. It runs when Plan is on: the monthly forecast refresh and the commitments at gates 5 and 6." },
    { id: "guard", sec: "control", own: "it", name: "Guardrails", sum: "moves u and N", role: "Led by IT. They run when Control is on. Caps cut runaway spikes in u. A spend limit can hold work, which moves N." },
    { id: "opt", sec: "optimize", own: "dev", name: "Optimization", sum: "moves u", role: "Led by Developers. It runs when Optimize is on. Caching and prompt trimming lower u." },
    { id: "rx", sec: "rx", own: "none", name: "Reactions", sum: "move N", role: "How people respond. These are workshop estimates. Test each one on the Reactions tab." },
  ];
  // weeks with real users in a pilot: the second half
  const liveWeeks = (i) => Math.max(1, Math.floor(i.pilotWeeks / 2));
  const wkN = (n) => `${n} ${n === 1 ? "week" : "weeks"}`;
  const liveText = (i) => (liveWeeks(i) === 1 ? "the one week" : `the ${liveWeeks(i)} weeks`);
  // gates 3 and 4 in the same month: one decision on the same proof releases units 3 to 6 together
  const togetherOf = (i = inputs) => S.together(i);
  // the first review at which the rule can release gate 3: once its weeks of proof have run since go-live
  const g3Soon = (i) => { let m = 1; while (m < 35 && S.reviewWeek(m) < i.ruleWeeks) m++; return m; };
  // the least months gate 4 waits after gate 3 under the rule: none when they share a month
  const g4Gap = (i) => { const [d3] = S.decisionDates(i); return S.g4Soonest({ ...i, releaseAt: "proof", off: { ...(i.off || {}), gateRule: false } }, d3) - d3; };
  const monthsN = (n) => `${n} ${n === 1 ? "month" : "months"}`;
  const FIELDS = [
    { key: "wageHour", group: "business", term: "V", part: "W", kind: "number", label: "Hourly labor cost", min: 0, max: 500, step: 1, source: () => "Estimate",
      show: (v) => `${usd(v)} an hour`, note: () => "Pay per hour, with benefits, for the people who do this work today" },
    { key: "minutesToday", group: "business", term: "V", part: "T", kind: "number", label: "Minutes per outcome today", min: 0, max: 480, step: 1, source: () => "Estimate",
      show: (v) => `${+v.toFixed(1)} min`, note: (v) => `${hrs(v)} for one person without AI, from time studies or process logs` },
    { key: "aiShare", group: "business", term: "V", part: "S", lead: "dev", label: "AI share of the task", min: 0, max: 1, step: 0.01, source: () => "Estimate",
      show: pctV, note: () => "The part the AI completes. A statistical estimate first, then your evaluations" },
    { key: "realizedShare", group: "business", term: "V", part: "r", label: "Realized share", min: 0, max: 1, step: 0.01, source: () => "Estimate",
      show: pctV, note: (v, i) => `Freed time that turns into savings or other useful work. Each 10 points is worth ${dollars(laborBase(i) / 10)} per correct outcome` },
    { key: "newValue", group: "business", term: "V", part: "G", kind: "number", pre: "$", dp: 2, label: "New value per correct outcome", min: 0, max: 10000, step: 0.25, source: () => "Estimate",
      show: (v) => (v >= 1000 ? full(v) : dollars(v)), note: () => "Extra margin, costs or losses avoided, against how the work runs today. Count margin: revenue overstates the gain" },
    { key: "missLikely", group: "business", term: "M", kind: "number", pre: "$", dp: 2, label: "Cost of a wrong outcome", min: 0, max: 100000, step: 1, source: () => "Estimate",
      show: (v) => full(v), note: (v, i) => (S.catchOf(i) > 0 ? `When one gets past review. Review catches ${pctV(S.catchOf(i))}, so a wrong outcome costs ${dollars(S.missOf({ ...i, missLikely: v }))} on average`
        : `Range $${(v * 0.5).toFixed(0)} to $${(v * 40 / 24).toFixed(0)}, rework and customer impact`) },
    { key: "demand", group: "business", term: "N", kind: "number", label: "Requests per unit a week", min: 100, max: 200000, step: 100, source: () => "Your plan",
      show: (v) => Math.round(v).toLocaleString("en-US"), note: (v, i) => `Up to ${compact(v * S.UNITS * i.adoptionHigh)} outcomes a week once all ${S.UNITS} units are live` },
    { key: "adoptionHigh", group: "business", term: "N", label: "Adoption ceiling, high end", min: 0.2, max: 1, step: 0.05, source: () => "Your plan",
      show: pctText, note: (v) => `Range ${Math.round(v * 50)}% to ${Math.round(v * 100)}% of requests` },
    { key: "successLikely", group: "developers", term: "a", kind: "number", scale: 100, unit: "%", dp: 2, label: "Success rate", min: 0.7, max: 0.999, step: 0.001, source: () => "Your data",
      show: pctV, note: (v, i) => `From evaluations, ${margin95(Math.sqrt(v * (1 - v) / i.evalN))} at 95% confidence` },
    { key: "evalN", group: "developers", term: "a", kind: "number", label: "Evaluation cases", min: 20, max: 100000, step: 10, source: () => "Your data",
      show: (v) => String(Math.round(v)), note: () => "More cases narrow the success range" },
    { key: "successGain", group: "developers", term: "a", label: "Success gain in year 1, up to", min: 0, max: 0.15, step: 0.01, source: () => "Default",
      show: (v) => `${Math.round(v * 100)} ${Math.round(v * 100) === 1 ? "point" : "points"}`, note: () => (result ? `Each point is worth about ${money(pointValue())} of net value. Count on it only once it shows.` : "Count on it only once it shows.") },
    { key: "steps", group: "developers", term: "u", kind: "number", label: "Agent steps per outcome", min: 2, max: 12, step: 0.1, source: measuredFor("steps"),
      show: (v) => v.toFixed(1), note: () => `Approved plan ${S.STEPS_PLAN}` },
    { key: "tokensK", group: "developers", term: "u", kind: "number", label: "Tokens per step, thousands", min: 10, max: 300, step: 1, source: measuredFor("tokensK"),
      show: (v) => `${Math.round(v)}k`, note: () => `Approved plan ${S.TOKENS_PLAN}k` },
    { key: "price", group: "finops", term: "p", kind: "number", label: "Price per 1M tokens, blended", min: 0.2, max: 30, step: 0.1, source: () => "Your data",
      show: dollars, note: () => "Today's price, from your price sheet or agreement. Prices fall 0% to 25% a year across the futures." },
    { key: "buildCost", group: "developers", term: "F", kind: "number", label: "One-time build", min: 0, max: 5000000, step: 10000, source: () => "Your plan",
      show: (v) => money(v), note: (v) => `${money(v)}, spread over the first 3 months` },
    { key: "fixedMonthly", group: "it", term: "F", kind: "number", label: "Platform and support, a month", min: 0, max: 500000, step: 1000, source: () => "Your plan",
      show: (v) => money(v), note: (v) => `${money(v)} a month: seats, reserved capacity and support` },
    { key: "reviewMinutes", group: "users", term: "H", kind: "number", unit: "min", dp: 2, label: "Review minutes per outcome", min: 0, max: 480, step: 0.05, source: () => "Estimate",
      show: (v) => `${+v.toFixed(2)} min`, note: (v, i) => `${hLine({ ...i, reviewMinutes: v })} per outcome. An average over every outcome, priced at the hourly labor cost` },
    { key: "catchShare", group: "users", term: "M", label: "Wrong outcomes review catches", min: 0, max: 1, step: 0.01, source: (i) => (S.catchOf(i) > 0 ? "Estimate" : "Default"),
      show: pctV, note: (v, i) => (v > 0 ? `A caught one is redone for ${dollars(S.reworkOf(i))}. The rest get through and cost M, so a wrong outcome costs ${dollars(S.missOf({ ...i, catchShare: v }))} on average`
        : "None: every wrong outcome gets through and costs M. Count it from review logs in the pilot") },
    { key: "reworkShare", group: "users", term: "M", label: "Rework for a caught one, share of today's time", min: 0, max: 3, step: 0.05,
      source: (i) => (Number.isFinite(i.reworkShare) && Math.abs(i.reworkShare - 1) > 1e-9 ? "Estimate" : "Default"),
      show: pctV, note: (v, i) => `${+(i.minutesToday * v).toFixed(1)} min of review time, ${dollars(S.reworkOf({ ...i, reworkShare: v }))} for each caught one. 100% means the task is done again by hand` },
    { key: "pilotOutcomes", group: "pilot", kind: "number", label: "Pilot outcomes a week", min: 50, max: 50000, step: 50, source: () => "Your plan",
      show: (v) => Math.round(v).toLocaleString("en-US"), note: (v, i) => `${Math.round(v * liveWeeks(i)).toLocaleString("en-US")} outcomes over ${liveText(i)} with real users, on the same work as production` },
    { key: "pilotChecks", group: "pilot", kind: "number", label: "Checked outcomes a week", min: 5, max: 5000, step: 5, source: () => "Your plan",
      show: (v) => Math.round(v).toLocaleString("en-US"), note: (v, i) => `${Math.round(v * liveWeeks(i)).toLocaleString("en-US")} over ${liveText(i)} with real users. Measures the success rate to ${margin95(Math.sqrt(i.successLikely * (1 - i.successLikely) / Math.max(v * liveWeeks(i), 1)))} at 95% confidence` },
    { key: "pilotWeekly", group: "pilot", kind: "number", label: "Pilot team, a week", min: 0, max: 500000, step: 1000, source: () => "Your plan",
      show: (v) => money(v), note: (v, i) => `${money(v * i.pilotWeeks)} over ${wkN(i.pilotWeeks)} for the team, setup and platform, before AI usage and runaways. Review time counts in H` },
    { key: "pilotWeeks", group: "dates", label: "Pilot length", min: 2, max: 26, step: 2, source: () => "Your plan",
      show: (v) => `${v} weeks`, note: (v, i) => `${wkN(v - liveWeeks({ pilotWeeks: v }))} to set up, then ${liveWeeks({ pilotWeeks: v })} with real users. Production starts after it, so each extra week adds ${money(i.pilotWeekly)} of team time and a week of waiting` },
    { key: "g3Date", group: "dates", term: "N", rel: "moves", label: "Gate 3 decision date", min: 1, max: 30, step: 1, source: () => "Your plan",
      show: (v) => `Month ${v}`, note: (v, i) => {
        const off = i.off && i.off.gateRule, soon = g3Soon(i), u = v >= i.g4Date ? "3 to 6" : "3 and 4";
        let t = off ? `Units ${u} go live at this review` : i.releaseAt === "proof" ? "When leaders plan to decide go, hold or stop. Any monthly review can open gate 3 sooner, once the rule holds"
          : `The first monthly review that can release units ${u}. If the rule has not held by then, they hold and each review checks again`;
        if (!off && v < soon) t += `. Your rule needs ${i.ruleWeeks} weeks of proof after go-live, so month ${soon} is the soonest`;
        if (v > i.g4Date) t += `. Gate 4 moves with it: one decision at month ${v}`;
        return t;
      } },
    { key: "g4Date", group: "dates", term: "N", rel: "moves", label: "Gate 4 decision date", min: 1, max: 34, step: 1, source: () => "Your plan",
      show: (v) => `Month ${v}`, note: (v, i) => {
        const d3 = i.g3Date, off = i.off && i.off.gateRule, join = `Choose month ${d3} to release units 3 to 6 together`;
        if (v <= d3) return `${v < d3 ? `Gate 4 cannot come before gate 3, so it moves to month ${d3}. ` : ""}Same month as gate 3: one decision releases units 3 to 6 together${off ? "" : ", on the same proof"}`;
        if (off) return `Units 5 and 6 go live at this review. ${join}`;
        const soon = S.g4Soonest({ ...i, g4Date: v }, d3);
        if (soon > v) return `Your rule needs ${i.ruleWeeks} weeks of proof after gate 3, so month ${soon} is the soonest. Or ${join.charAt(0).toLowerCase()}${join.slice(1)}`;
        return i.releaseAt === "proof" ? `When leaders plan to decide. Gate 4 can open sooner once the rule holds again. ${join}`
          : `The first review that can release units 5 and 6, once the rule holds again. ${join}`;
      } },
    { key: "releaseAt", group: "dates", term: "N", rel: "moves", kind: "choice", label: "Release units", source: () => "Your plan",
      options: [["date", "From the decision date"], ["proof", "As soon as the rule holds"]], show: (v) => (v === "proof" ? "as soon as the rule holds" : "from the decision date"),
      note: (v) => (v === "proof" ? "Any monthly review can release the next units once the rule holds. The dates show when leaders plan to decide" : "No release before a gate's decision date. The Gate rule tab shows what waiting for the dates costs") },
    { key: "stopMonth", group: "dates", term: "N", rel: "moves", label: "Stop if gate 3 is not open by", min: 1, max: 36, step: 1, source: () => "Your plan",
      show: (v) => (v >= 36 ? "No stop" : `Month ${v}`),
      note: (v) => (v >= 36 ? "With no stop, a plan short of gate 3 holds and is checked again each month. Slide left to stop it" : "A plan short of gate 3 holds from its decision date to this review, then stops. Usage, fees and value end there") },
    { key: "commitMonth", group: "dates", term: "U0", rel: "sizes", label: "Gate 5 commit month", min: 1, max: 34, step: 1, source: () => "Your plan",
      show: (v) => `Month ${v}`, note: (v, i) => { const c = S.contractOf({ ...i, commitMonth: v }).commit; return `Pay as you go until then. No sooner than gate 4 can open, so the commitment is sized from proven use${v < c ? `: it moves to month ${c}` : ""}`; } },
    { key: "termMonths", group: "dates", term: "U0", rel: "sizes", kind: "choice", label: "Commitment term", source: () => "Your plan",
      options: [["12", "12 months"], ["24", "24 months"]], show: (v) => `${v} months`,
      note: (v, i) => { const K = S.contractOf({ ...i, termMonths: v }); return K.t2 ? `Gate 6 renews it at month ${K.renew}` : K.renew === 36 ? "It runs to month 36, the end of this plan, so gate 6 falls outside it" : `It runs to month ${K.renew}, past this plan's 36 months, so gate 6 falls outside the plan`; } },
    { key: "ruleMode", group: "rule", term: "N", rel: "moves", kind: "choice", label: "What the rule tests", source: () => "Your plan",
      options: [["proof", "Cost and quality"], ["value", "The equation"]], show: (v) => (v === "value" ? "the equation" : "cost and quality"),
      note: (v) => (v === "value" ? "Each outcome must net $0 or more after its AI spend, with value as you measure it" : "Spend per outcome and a success target. Value is not tested") },
    { key: "ruleTolerance", group: "rule", term: "N", rel: "moves", label: "Spend per outcome within", min: 0.05, max: 0.3, step: 0.01, source: () => "Your plan",
      show: (v) => `${Math.round(v * 100)}%`, note: () => "of the forecast, judged per outcome so growth is not a surprise" },
    { key: "ruleSuccess", group: "rule", term: "N", rel: "moves", label: "Success rate at least", min: 0.7, max: 0.999, step: 0.001, source: () => "Your plan", show: pctV,
      note: (v, i) => (i.ruleMode === "value" ? "Used only when the rule tests cost and quality" : "") },
    { key: "ruleUse", group: "rule", term: "N", rel: "moves", label: "Outcomes a week at least", min: 0, max: 1, step: 0.05, source: () => "Your plan",
      show: (v) => (v > 0 ? `${Math.round(v * 100)}% of plan` : "Not tested"),
      note: () => "Of the outcomes your plan expects from the units live, on the plan's adoption ramp. Set 0% to drop the test" },
    { key: "measErr", group: "rule", term: "N", rel: "moves", label: "Value measured within", min: 0, max: 0.4, step: 0.05, source: () => "Estimate",
      show: (v) => (v > 0 ? `\u00B1${Math.round(v * 100)}%` : "Exactly"),
      note: (v, i) => (i.ruleMode === "value" ? "Typical error in the value of a correct outcome, as you measure it, at gate 2 and at gates 3 and 4. The pilot measures review cost within the same error and a wrong outcome's cost within twice it, over 4 weeks with real users" : "Typical error in the value of a correct outcome, as the pilot measures it for gate 2. The pilot measures review cost within the same error and a wrong outcome's cost within twice it. Gates 3 and 4 use it only when the rule tests the equation") },
    { key: "ruleWeeks", group: "rule", term: "N", rel: "moves", label: "Weeks in a row", min: 4, max: 12, step: 1, source: () => "Your plan",
      show: (v) => `${v} weeks`, note: () => "The rule must hold this long. A miss restarts the count. Reviewed monthly." },
    { key: "ruleRunaway", group: "rule", term: "N", rel: "moves", label: "Largest runaway allowed", min: 5000, max: 100000, step: 5000, source: () => "Your plan",
      show: (v) => money(v), note: () => "A bigger one restarts the count" },
    { key: "budgetY1", group: "rule", term: "Spend", rel: "checks", label: "Year-1 AI budget", min: 100000, max: 3000000, step: 100000, source: () => "Your plan", show: (v) => money(v) },
    { key: "stopHours", group: "guard", term: "u", rel: "moves", label: "Time to stop a runaway, caps and owners", min: 0.5, max: 4, step: 0.5, source: () => "Estimate",
      show: (v) => `${v.toFixed(1)} h`, note: () => `Alerts only: about ${S.ALERT_BASE_H} h, slower as agents multiply \u00B7 Used when Control is on` },
    { key: "runawayWeekly", group: "guard", term: "u", rel: "moves", label: "Chance of a runaway agent", min: 0, max: 0.05, step: 0.005, source: () => "Default",
      show: (v) => `${(v * 100).toFixed(1)}%`, note: () => `Per rollout unit per week \u00B7 burns about ${full(S.BURN)} an hour` },
    { key: "limitHeadroom", group: "guard", term: "N", rel: "moves", label: "Spend limit above plan", min: 0, max: 0.6, step: 0.05, source: () => "Your plan",
      show: pctText, note: () => "Work over the limit waits for a credit \u00B7 Used when Control is on" },
    { key: "creditDays", group: "guard", term: "N", rel: "moves", label: "Credit approval time", min: 1, max: 20, step: 1, source: () => "Your plan",
      show: (v) => `${v} ${v === 1 ? "day" : "days"}` },
    { key: "controlMonthly", group: "guard", term: "F", rel: "adds", kind: "number", label: "Admin time for caps, owners and limits, a month", min: 0, max: 50000, step: 500, source: () => "Estimate",
      show: (v) => money(v), note: (v) => `${money(v)} a month, paid when Control is on` },
    { key: "planMonthly", group: "planlead", term: "F", rel: "adds", kind: "number", label: "FinOps for AI lead time for forecasts and commitments, a month", min: 0, max: 50000, step: 500, source: () => "Estimate",
      show: (v) => money(v), note: (v) => `${money(v)} a month, paid when Plan is on` },
    { key: "optimizeMid", group: "opt", term: "u", rel: "moves", label: "Optimization savings", min: 0.1, max: 0.6, step: 0.025, source: () => "Estimate",
      show: pctText, note: (v) => `${Math.round((v - 0.075) * 100)}% to ${Math.round((v + 0.075) * 100)}% fewer tokens per outcome \u00B7 Used when Optimize is on` },
    { key: "optBuild", group: "opt", term: "F", rel: "adds", kind: "number", label: "Engineering for caching and prompt trimming", min: 0, max: 2000000, step: 5000, source: () => "Estimate",
      show: (v) => money(v), note: (v) => `${money(v)} in months 4 to 6, paid when Optimize is on` },
    { key: "rebound", group: "rx", term: "N", rel: "moves", label: "Extra use when outcomes get cheaper", min: 0, max: 1, step: 0.05, source: () => "Estimate",
      show: (v) => `${Math.round(v * 10)}% per 10% cheaper` },
    { key: "shadowShare", group: "rx", term: "N", rel: "moves", label: "Blocked users who move to other tools", min: 0, max: 0.8, step: 0.05, source: () => "Estimate", show: pctText },
    { key: "discount", group: "commit", term: "U0", label: "Commitment discount", min: 0, max: 0.4, step: 0.01, source: () => "Your data",
      show: pctText, note: () => "From your agreement" },
  ];
  const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
  // each view opens one lever in the panel, its own tab of Your numbers and one detail tab
  const VIEWS = {
    business: { lever: "pilot", num: "business", tab: "gates" },
    developer: { lever: "opt", num: "developers", tab: "model" },
    it: { lever: "guard", num: "it", tab: "commit" },
    finops: { lever: "planlead", num: "finops", tab: "commit" },
  };
  // new value, miss cost and budget can sit far outside the example's slider ranges: widen a slider to fit the plan
  const BASEMAX = { budgetY1: 3000000 }, BUDGET_MAX = 50000000;
  const niceUp = (x) => { const q = 10 ** Math.floor(Math.log10(Math.max(x, 1e-9))); for (const m of [1, 2, 2.5, 5, 10]) if (m * q >= x) return m * q; return 10 * q; };
  function fitAll(i) {
    for (const k of Object.keys(BASEMAX)) {
      const f = FIELD[k], want = Math.min(BUDGET_MAX, Math.max(BASEMAX[k], i[k] > BASEMAX[k] ? niceUp(i[k] * 1.5) : 0));
      if (want !== f.max) { f.max = want; const el = $(`in-${k}`); if (el) el.max = String(want); }
    }
  }
  const MEASURE = {
    valueLikely: ["Business", "Set a baseline: wage and minutes per request before the agent, and a plan for freed time"],
    successLikely: ["Developers", "Grow the evaluation set and track success weekly"],
    missLikely: ["Business", "Cost 20 real wrong outcomes with operations"],
    adoptionHigh: ["Business", "Track weekly use in units 1 and 2"],
    reviewCost: ["End users", "Log review minutes for two weeks"],
    price: ["FinOps for AI lead", "Confirm price changes in your agreement"],
    drift: ["Developers", "Watch steps per outcome weekly; set step limits"],
    half: ["Business", "Track the adoption ramp in units 1 and 2"],
    steps: ["Developers", "Log steps per outcome from agent telemetry"],
    optimizeMid: ["Developers", "Prototype caching on a sample of requests"],
    successGain: ["Developers", "Track success weekly on a fixed test set. Count on gains only once they show"],
  };

  // ---------- state ----------
  let inputs = structuredClone(DEFAULT_INPUTS);
  let draft = structuredClone(DEFAULT_INPUTS);
  let policy = 0, view = "business", tab = "gates", chartMode = "monthly";
  // Your numbers: the tab it opens on, and the changes that wait there to run
  let numTab = "business", pend = null;
  let result = null, prev = null, checks = null, version = 0, busy = false, lastBridge = null;
  const log = [];
  let refreshes = [];
  const STORE = "finops-for-ai-sim-scenarios-v2";
  let saved = [];
  try { saved = JSON.parse(window.localStorage.getItem(STORE) || "[]"); } catch (e) { saved = []; }
  try { refreshes = JSON.parse(window.localStorage.getItem(STORE + "-refresh") || "[]"); } catch (e) { refreshes = []; }
  // saved data from an older version, or edited by hand: keep only the entries this version can read
  const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x), finite = (x) => typeof x === "number" && Number.isFinite(x);
  const scenOk = (x) => { try { const q = x.p; return isObj(x) && typeof x.name === "string" && isObj(x.inputs) && isObj(q) &&
    [q.round.p50, q.g3.p50, q.g3never, q.net.p10, q.net.p50, q.net.p90, q.spend.p10, q.spend.p90, q.lossChance, q.cpo.p50, q.breachChance].every(finite); } catch (e) { return false; } };
  // inputs keep only real numbers where the plan has a number; the defaults fill the rest when a scenario loads
  const numsOnly = (i) => Object.fromEntries(Object.entries(i).filter(([k, v]) => typeof DEFAULT_INPUTS[k] !== "number" || finite(v)));
  saved = (Array.isArray(saved) ? saved.filter(scenOk) : []).slice(-4).map((x) => ({ ...x, inputs: numsOnly(x.inputs), desc: typeof x.desc === "string" ? x.desc : "", pv: 2,
    policy: x.pv === 2 ? ([0, 1, 2, 3].includes(x.policy) ? x.policy : 0) : ({ 0: 0, 1: 1, 2: 3 }[x.policy] || 0) }));
  refreshes = (Array.isArray(refreshes) ? refreshes.filter((x) => isObj(x) && typeof x.label === "string" && finite(x.forecast) && finite(x.actual)) : []).slice(0, 6);
  const persist = () => { try { window.localStorage.setItem(STORE, JSON.stringify(saved)); } catch (e) { /* storage blocked: keep in memory */ } };
  let baseline = structuredClone(DEFAULT_INPUTS), baselineBridge = null, eqSel = null, appOpened = false, eqOpen = false;
  const SETUP = "finops-for-ai-sim-setup-v1";
  let prefs = {};
  try { prefs = JSON.parse(window.localStorage.getItem(SETUP) || "{}") || {}; } catch (e) { prefs = {}; }
  // a saved pilot file needs its measured numbers, its label and its forecast-to-actual bridge; else it is ignored
  const fileOk = (f) => { const m = isObj(f) ? f.m : null, b = isObj(f) ? f.b : null;
    return isObj(m) && ["steps", "tokensK", "price"].every((k) => finite(m[k]) && m[k] > 0) && typeof f.label === "string" &&
      isObj(b) && ["forecast", "actual", "unitPlan", "unitActual"].every((k) => finite(b[k]) && b[k] > 0) && Array.isArray(b.parts) && b.parts.every((x) => Array.isArray(x) && typeof x[0] === "string" && finite(x[1])); };
  if (!isObj(prefs)) prefs = {};
  if (prefs.pilot && !(isObj(prefs.pilot) && (prefs.pilot.kind === "sample" || (prefs.pilot.kind === "file" && fileOk(prefs.pilot))))) prefs.pilot = null;
  if (prefs.pilot && prefs.pilot.kind === "file") { const m = prefs.pilot.m; if (!(finite(m.evalN) && m.evalN > 0)) delete m.evalN; if (!(finite(m.success) && m.success > 0 && m.success <= 1)) delete m.success;
    for (const k of ["V", "M", "reviewMinutes"]) if (!(finite(m[k]) && m[k] >= 0)) delete m[k]; }
  if (!isObj(prefs.plan)) delete prefs.plan;
  // the sample cost of a wrong outcome moved from $24 to $15 (extra harm only); a saved plan still at $24 moves with it
  if (prefs.plan && prefs.plan.missLikely === 24) prefs.plan.missLikely = DEFAULT_INPUTS.missLikely;
  if (typeof prefs.name !== "string") prefs.name = "";
  const savePrefs = () => { try { window.localStorage.setItem(SETUP, JSON.stringify(prefs)); } catch (e) { /* storage blocked: keep in memory */ } };
  // a visit after the simulator has opened before can skip the choices; a first visit goes through them
  const seenBefore = typeof prefs.role === "string";
  const sig = (i) => JSON.stringify([i.hist ? [i.hist.step, i.hist.commitY2 || 0] : 0, FIELDS.map((f) => i[f.key]), !!i.pilotActuals, i.tier || 0, !!i.trustShock, i.plan !== false, i.off || {}, i.measured || null, i.pilotMeas || null, i.models || null, rangesOf(i)]);

  // ---------- inputs panel ----------
  // what a typed box shows: the value at its scale, to the decimals the field keeps
  const boxVal = (f, v) => +(v * (f.scale || 1)).toFixed(Number.isFinite(f.dp) ? f.dp : 6);
  function fieldHTML(f) {
    const id = `in-${f.key}`;
    const sc = f.scale || 1, ev = (x) => +(x * sc).toFixed(6);
    const ctl = f.kind === "number"
      ? `<span class="fin">${f.pre ? `<span class="fu" aria-hidden="true">${f.pre}</span>` : ""}<input type="number" id="${id}" min="${ev(f.min)}" max="${ev(f.max)}" step="${ev(f.step)}" value="${boxVal(f, inputs[f.key])}">${f.unit ? `<span class="fu" aria-hidden="true">${f.unit}</span>` : ""}</span>`
      : `<input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${inputs[f.key]}">`;
    const t = TERMS[f.term];
    if (f.kind === "choice") {
      const rel = !t || !f.rel ? "" : `<span class="tk rel" style="--tc:${OWNERS[t.own].css}">${f.rel} ${t.sym}</span>`;
      const opts = f.options.map(([v, text]) => `<button type="button" data-val="${v}" aria-pressed="${inputs[f.key] === v}">${text}</button>`).join("");
      return `<div class="field"><div class="frow"><span id="${id}-l">${f.label}</span></div>` +
        `<div class="seg fseg" role="group" aria-labelledby="${id}-l" id="${id}">${opts}</div>` +
        `<div class="fbot"><span class="muted small" id="${id}-n"></span><span class="ftags">${rel}<span id="${id}-t"></span></span></div></div>`;
    }
    const rel = !t || !f.rel ? "" : `<span class="tk rel" style="--tc:${OWNERS[t.own].css}">${f.rel === "adds" ? "adds to" : f.rel} ${t.sym}</span>`;
    const chip = f.part ? `<span class="tk" style="--tc:${OWNERS[f.lead || t.own].css}" aria-hidden="true">${f.part}</span> ` : t && !f.rel ? tk(f.term, "", true) + " " : "";
    const unitSr = f.unit === "%" ? ", percent" : f.unit === "min" ? ", minutes" : f.pre === "$" ? ", dollars" : "";
    const lab = `<label for="${id}">${chip}${f.label}${unitSr ? `<span class="sr-only">${unitSr}</span>` : ""}</label>`;
    const lead = f.lead ? `<span class="who who-${f.lead}">Led by ${OWNERS[f.lead].name}</span>` : "";
    const bottom = `<div class="fbot"><span class="muted small" id="${id}-n"></span><span class="ftags">${rel}${lead}<span id="${id}-t"></span></span></div>`;
    return f.kind === "number"
      ? `<div class="field"><div class="frow">${lab}${ctl}</div>${bottom}</div>`
      : `<div class="field"><div class="frow">${lab}<span class="fval num" id="${id}-v"></span></div>${ctl}${bottom}</div>`;
  }
  function wireField(f) {
    const el = $(`in-${f.key}`);
    if (!el || el.dataset.wired) return;
    el.dataset.wired = "1";
    if (f.kind === "choice") {
      el.addEventListener("click", (e) => { const b = e.target.closest("button[data-val]"); if (!b || busy) return; draft[f.key] = b.dataset.val; commitField(f, b.dataset.val); });
      return;
    }
    if (f.kind === "number") {
      const sc = f.scale || 1;
      el.addEventListener("change", () => {
        let v = parseFloat(el.value) / sc;
        if (!Number.isFinite(v)) { el.value = String(+(inputs[f.key] * sc).toFixed(6)); return; }
        const c = Math.min(f.max, Math.max(f.min, v));
        capNote(f, v, c);
        if (c !== v) el.value = String(+(c * sc).toFixed(6));
        v = c;
        draft[f.key] = v; commitField(f, v);
      });
      if (f.part) el.addEventListener("input", () => { const v = parseFloat(el.value) / sc; if (Number.isFinite(v)) { draft[f.key] = Math.min(f.max, Math.max(f.min, v)); paintV(); paintField(FIELD.realizedShare); if (f.key === "wageHour") paintField(FIELD.reviewMinutes); paintMNotes(); } });
    } else {
      el.addEventListener("input", () => { draft[f.key] = parseFloat(el.value); paintField(f); });
      el.addEventListener("change", () => commitField(f, parseFloat(el.value)));
    }
  }
  const u0HTML = () => `<div class="field"><div class="frow"><span>${tk("U0", "", true)} Included units</span><span class="fval num">0</span></div>` +
    `<div class="fbot"><span class="muted small">No units are included in this plan</span><span class="ftags">${tag("Your plan")}</span></div></div>` +
    `<div class="field"><div class="frow"><span>Commitment you could make</span><span class="fval num" id="u0-v">\u2026</span></div>` +
    `<div class="fbot"><span class="muted small" id="u0-n">Sized by the simulator from the low end of usage</span><span class="ftags">${tag("Result")}</span></div>` +
    `<button type="button" class="btn small mt" data-eqtab="commit">Size it on the Commit and guardrails tab</button></div>`;
  // the five parts of V sit together in one box, with the computed V under them
  const vOpen = () => `<div class="vparts" role="group" aria-labelledby="vparts-h"><p class="vhead" id="vparts-h">${tk("V", "", true)} <span><b>Value of a correct outcome</b> = labor value + new value</span></p>`;
  const vClose = () => `<p class="vcalc num" id="vcalc" aria-live="polite"></p><p class="muted small" id="vcalc-n"></p>` +
    `<p class="small vrule">Count each dollar once. Freed time counts here through r. Value the outcome itself creates counts in G. Review counts only in H. Work nobody did before replaces no labor, so it carries only G.</p></div>`;
  function groupFields(gid) {
    let h = "", inV = false;
    for (const f of FIELDS.filter((x) => x.group === gid)) {
      if (f.part && !inV) { h += vOpen(); inV = true; }
      if (!f.part && inV) { h += vClose(); inV = false; }
      h += fieldHTML(f);
    }
    return h + (inV ? vClose() : "");
  }
  function paintV() {
    const el = $("vcalc");
    if (!el) return;
    const V = vOf(draft);
    el.textContent = vLine(draft);
    $("vcalc-n").textContent = `Labor value ${dollars(laborBase(draft) * draft.realizedShare)} plus new value ${dollars(draft.newValue)}. The simulator draws V from ${dollars(V * 6 / 9)} to ${dollars(V * 12.5 / 9)}.`;
  }

  // ---------- Plan, Control and Optimize: the three needs of FinOps for AI ----------
  // Plan (on by default, kept in the inputs), Control and Optimize each switch on and off: a policy set is the sum of the Control and Optimize flags
  // (1 Control, 2 Optimize). Each need shows its jobs, what it does to this plan from here, its own levers
  // and where Microsoft helps. Product notes come from Microsoft Learn, November 2026; preview features say so.
  const NEEDS = [
    { id: "plan", bit: 4, dflt: true, name: "Plan", need: "Deciding what to fund", jobs: ["Evaluate", "Forecast", "Transact"], groups: ["pilot", "dates", "rule", "planlead"],
      does: "Refreshes the forecast from actuals each month and commits the low end of usage at a discount at gates 5 and 6. The pilot, the gates and your funding rule frame the plan either way.",
      short: "Foundry evaluations, the Azure pricing calculator, AI Flex Plan and Provisioned Throughput reservations",
      ms: [["Evaluate", [["Foundry evaluations", "measure the success rate on your own cases before you fund production."]]],
        ["Forecast", [["Azure pricing calculator", "estimates what the plan costs before you build."], ["Microsoft Cost Management", "budgets alert when actual or forecast spend crosses a line. They do not stop usage."]]],
        ["Transact", [["AI Flex Plan", "is one commitment, for one or three years, that pays for Foundry use, Copilot Credits, GitHub AI and Security Copilot. You buy it through a Microsoft seller."],
          ["Foundry Provisioned Throughput Reservation", "commits a month or a year of provisioned throughput at a discount."]]]] },
    { id: "control", bit: 1, name: "Control", need: "Keeping spend under control", jobs: ["Observe", "Control", "Report"], groups: ["guard"],
      does: "Holds spend under a limit and stops a runaway within hours. Costs admin time each month.",
      short: "Foundry tracing and cost controls (preview), Azure AI Gateway limits, Microsoft Agent 365 and Microsoft Cost Management",
      a365: ["every published Foundry agent shows its owner and risk, and IT can block a risky one. Needs an Agent 365 license."],
      ms: [["Observe", [["Foundry tracing", "shows each agent's runs, tool calls and tokens."], ["Foundry cost views", "show spend by project, agent and model.", "Preview"]]],
        ["Control", [["Azure AI Gateway", "sets token and cost limits for every app and agent, and stops new requests at a budget."], ["Foundry cost controls", "set dollar or token budgets that alert or block new requests.", "Preview"],
          ["Microsoft Agent 365", "lists every published Foundry agent with its owner and risks, and can block a risky one. Needs an Agent 365 license.", "", "up"]]],
        ["Report", [["Microsoft Cost Management", "breaks down cost and exports it for finance."], ["FinOps toolkit", "gives free, open-source reports on cloud and AI spend."]]]] },
    { id: "optimize", bit: 2, name: "Optimize", need: "Getting more from what you spend", jobs: ["Model", "Code", "Process"], groups: ["opt"],
      does: "Cuts the tokens each outcome uses. Costs engineering work in months 4 to 6.",
      short: "model router, model choice including MAI models (preview), prompt caching and batch",
      ms: [["Model", [["Model router", "picks a model for each request. You choose quality, cost or a balance."], ["Foundry Models catalog", "offers more than 11,000 models, so each task can use a smaller, cheaper one."],
          ["MAI models", "are Microsoft AI's own models for reasoning, code, voice and images.", "Preview"]]],
        ["Code", [["Prompt caching", "bills the repeated start of a prompt at a discount."], ["Agent Optimizer", "tests cheaper setups, such as a smaller model, against your evaluations. Its cost optimization is in preview."]]],
        ["Process", [["Batch API", "runs bulk jobs within a 24-hour target at half the standard price."], ["Foundry Insights", "groups production traces into findings, including where cost builds up."]]]] },
  ];
  const LEVER_NAME = { pilot: "the pilot", dates: "gate dates", rule: "funding rule", guard: "guardrails", opt: "optimization" };
  // The story's Control and Optimize cards: the Microsoft products that do each job, and what each need does at every gate.
  // From Microsoft Learn, November 2026. Some features are in preview.
  const NEED_STORY = {
    plan: {
      products: [["Foundry evaluations", "measure the success rate on your own cases before you fund production."],
        ["Microsoft Cost Management", "forecasts spend from actuals and alerts when it crosses a budget."],
        ["AI Flex Plan", "is one commitment, for one or three years, that pays for Foundry use, Copilot Credits, GitHub AI and Security Copilot."],
        ["Foundry Provisioned Throughput Reservation", "commits a month or a year of provisioned throughput at a discount."]],
      gates: () => ["Evaluations set the pilot's bar. The pricing calculator sets the forecast the pilot is measured against.",
        "The pilot's numbers reset the forecast, and finance approves it.",
        "The forecast refreshes from actuals each month. A move beyond your band needs finance to re-approve it.",
        "The refreshed forecast lets gate 4 open once your rule holds at today's costs.",
        "Commit the low end of usage at a discount, so it gets used up in most futures.",
        "Renew from actuals: resize the commitment for the next term."],
      off: () => ["The pilot still runs. Without Plan's tools, the forecast is set once and never refreshed.",
        "The pilot's numbers set the forecast once. Finance does not re-approve it later.",
        "A lasting overrun keeps failing the band, so gate 3 can wait for months.",
        "The forecast never catches up with actuals, so gate 4 can wait too.",
        "No commitment. Every month stays at pay-as-you-go prices.",
        "No renewal commitment, so the next term gets no discount."],
    },
    control: {
      products: [["Foundry cost controls (preview)", "set token or spending budgets that alert or block requests."],
        ["Azure AI Gateway", "sets token and cost limits for every app and agent."],
        ["Microsoft Agent 365", "lists every published Foundry agent with its owner and risks, and can block a risky one. Needs an Agent 365 license."]],
      gates: (r) => ["Give the pilot a token budget, so a runaway agent stops before it uses up the test budget.",
        "Set the guardrails before go-live: a budget for each agent, token limits for each app and a named owner.",
        "Each unit that goes live adds load. Token limits hold usage creep unit by unit.",
        `Full volume is where a runaway costs most. Caps stop it within ${r.capHours} hours, and spend limits hold the worst week.`,
        "Budgets and alerts track spend against the commitment each month.",
        "The registry shows each agent's owner and use, so you can see what to keep, resize or stop."],
    },
    optimize: {
      products: [["Model router", "picks a model for each request, for quality, cost or a balance."],
        ["Model choice in Foundry", "covers more than 11,000 models, including Microsoft's MAI models (preview)."],
        ["Prompt caching and batch", "lower the cost of repeated prompts and of work that can wait."],
        ["Agent Optimizer", "tests cheaper setups against your evaluations. Cost optimization is in preview."]],
      gates: () => ["Try model router and prompt caching on pilot traffic, and measure tokens per outcome.",
        "The engineering work runs in months 4 to 6, so the savings build after that.",
        "Model router and caching cut tokens per outcome in every unit that goes live.",
        "At full volume, every token saved counts most. Batch suits work that can wait a day.",
        "Optimize before you commit, so the commitment fits the lower usage.",
        "Before you renew, test a cheaper model with Agent Optimizer."],
    },
  };
  const needCost = (bit, i = inputs) => (bit === 4 ? ((i.planMonthly || 0) > 0 ? `${money(i.planMonthly)} a month of FinOps for AI lead time` : "the FinOps for AI lead's time, set to $0 here") : bit === 1 ? `${money(i.controlMonthly)} a month in admin time` : `${money(i.optBuild)} of engineering in months 4 to 6`);
  const endTxt = (v) => (v < 0 ? `a loss of ${ends(-v)}` : ends(v));
  // the policy sets with one more need switched on
  const nextSets = (pol = policy) => [1, 2].filter((b) => !onBit(b, pol)).map((b) => pol | b);
  const addsText = (d) => (money(Math.abs(d)) === money(0) ? "leaves the likely value unchanged" : d >= 0 ? `adds likely <b>${money(d)}</b>` : `lowers the likely value by <b>${money(-d)}</b>`);
  // a measure with one need on, against Plan only; when the two read the same on screen, say so
  const vsPlan = (now, was) => (now === was ? `<b>${now}</b>, the same as with ${base0()}` : `<b>${now}</b>, against ${was} with ${base0()}`);
  const holdsWeek = (q, p0) => (money(q.worstWeekP95) === money(p0.worstWeekP95) ? `leaves the worst week at <b>${money(q.worstWeekP95)}</b>, the same as with ${base0()}`
    : `holds the worst week to <b>${money(q.worstWeekP95)}</b>, against ${money(p0.worstWeekP95)} with ${base0()}`);
  // what one need does from here: the set with it against the set without it, with the other need as it is now
  function needMove(bit, r = result, pol = policy) {
    if (bit === 4) { const cur = r.policies[pol], alt = r.planAlt, on = planOn(), w = on ? cur : alt, wo = on ? alt : cur; return { w, wo, d: w.net.p50 - wo.net.p50, on }; }
    const w = r.policies[pol | bit], wo = r.policies[pol & ~bit];
    return { w, wo, d: w.net.p50 - wo.net.p50, on: onBit(bit, pol) };
  }
  function moveText(m) {
    const v = m.on ? ["Adds", "Lowers", "goes", "stays"] : ["Would add", "Would lower", "would go", "would stay"];
    const head = m.d >= 0 ? `${v[0]} likely <b>${money(m.d)}</b>` : `${v[1]} the likely value by <b>${money(-m.d)}</b>`;
    const a = m.wo.lossChance, b = m.w.lossChance;
    const loss = Math.round(a * 100) === Math.round(b * 100) ? `the chance of a loss ${v[3]} at ${odds(b)}` : `the chance of a loss ${v[2]} from ${odds(a).replace(/ in 100$/, "")} to ${odds(b)}`;
    return `${head}, and ${loss}.`;
  }
  // Both work on AI spend. When each outcome loses money at today's numbers, even after Optimize's cut, neither can
  // make the plan pay: the loss is in what an outcome earns and what wrong ones cost. The cards say so and point there.
  function outcomeGap() {
    if (!result || !result.perOutcome) return null;
    const po = result.perOutcome, vNet = po.success * inputs.valueLikely - (1 - po.success) * S.missOf(inputs) - po.review;
    const save = po.cost * (Number.isFinite(inputs.optimizeMid) ? inputs.optimizeMid : 0);
    if (vNet - po.cost + save >= 0) return null;
    return { net: vNet - po.cost, vNet, save };
  }
  const gapHead = (g) => `<b>Can't make this plan pay.</b> Each outcome loses about ${dollars(-g.net)} at today's numbers.`;
  const gapNames = () => ["the success rate", "what a wrong outcome costs", ...(S.catchOf(inputs) < 1 ? ["how many wrong outcomes review catches"] : []), "the value of a correct outcome"];
  const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  function needLine(n) {
    if (!result) return "Running the simulation&hellip;";
    if (n.bit === 4) return `${moveText(needMove(4))} ${planNote()}`;
    if (!n.bit) {
      const q = pilotOf();
      if (gateNow() === 1 && q) return `Here: the low end is ${endTxt(q.first.net.p10)} with the pilot and ${endTxt(q.straight.net.p10)} without it.`;
      if (inputs.off && inputs.off.gateRule) return "Here: your funding rule is off, so units go live on the decision dates.";
      const gr = checks && checks.reactions.find((x) => x.key === "gateRule");
      return `Here: units go live only once your funding rule holds.${gr ? ` The chance of a loss is ${odds(gr.withIt.lossChance)} with it, ${odds(gr.without.lossChance)} without it.` : ""}`;
    }
    const gap = outcomeGap();
    if (gap) return `Can't make this plan pay: each outcome loses about ${dollars(-gap.net)} at today's numbers. Costs ${needCost(n.bit)}.`;
    return `${moveText(needMove(n.bit))} Costs ${needCost(n.bit)}.`;
  }
  const needsEl = $("needs");
  if (needsEl) needsEl.innerHTML = NEEDS.map((n) => `<section class="needbox" id="need-${n.id}" aria-labelledby="needh-${n.id}">` +
      `<div class="needtop"><h3 id="needh-${n.id}">${n.name}<span class="needwhat">${n.need}</span></h3>` +
      (n.bit ? `<button type="button" class="switch nsw" role="switch" aria-checked="false" data-need="${n.bit}" aria-label="${n.name}: ${n.need.toLowerCase()}"><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="nswt">Off</span></button>`
        : `<span class="chip none">On by default</span>`) + `</div>` +
      `<p class="needjobs">${n.jobs.join(DOT)}</p><p class="needadd" id="needadd-${n.id}"></p>` +
      `<div class="needlevers" id="needlev-${n.id}"></div>` +
      `<details class="mshelp"><summary>Where Microsoft helps</summary><dl>${Gates.msItems(n.ms)}</dl><p class="needsrc">From Microsoft Learn, November 2026. Some features are in preview.</p></details></section>`).join("");

  // ---------- where each input lives ----------
  // The levers sit inside their need, each folded to one line that shows its values, one open at a time.
  // The gate dates change on the When each gate comes line, where the dates show. The terms, by who leads
  // them, and how people respond live on Your numbers, where a change waits and runs once.
  const NUM_GROUPS = ["business", "developers", "it", "users", "finops"];
  const LEVER_GROUPS = ["pilot", "rule", "planlead", "guard", "opt"];
  const GROUP = Object.fromEntries(GROUPS.map((g) => [g.id, g]));
  const numField = (f) => NUM_GROUPS.includes(f.group) || f.group === "rx";
  const LED = { business: "Led by Business", dev: "Led by Developers", it: "Led by IT", users: "Led by end users", finops: "Led by the FinOps for AI lead" };
  function fieldsOf(list) {
    let h = "", inV = false;
    for (const f of list) {
      if (f.part && !inV) { h += vOpen(); inV = true; }
      if (!f.part && inV) { h += vClose(); inV = false; }
      h += fieldHTML(f);
    }
    return h + (inV ? vClose() : "");
  }
  const LEVER_SUM = {
    pilot: (d) => `${Math.round(d.pilotOutcomes).toLocaleString("en-US")} outcomes a week, ${Math.round(d.pilotChecks).toLocaleString("en-US")} checked${DOT}team ${money(d.pilotWeekly)} a week`,
    dates: (d) => `Pilot ${wkN(d.pilotWeeks)}${DOT}gate 3 month ${d.g3Date}${DOT}gate 4 month ${Math.max(d.g3Date, d.g4Date)}${DOT}commit month ${d.commitMonth}`,
    rule: (d) => `Tests ${d.ruleMode === "value" ? "the equation" : "cost and quality"} for ${wkN(d.ruleWeeks)} in a row${DOT}year-1 budget ${money(d.budgetY1)}`,
    guard: (d) => `Spend limit ${pctText(d.limitHeadroom)} above plan${DOT}caps stop a runaway in ${+d.stopHours.toFixed(1)} h${DOT}${money(d.controlMonthly)} a month`,
    opt: (d) => `${pctText(d.optimizeMid)} fewer tokens${DOT}${money(d.optBuild)} of engineering`,
    planlead: (d) => `${pctText(d.discount)} commitment discount${DOT}${money(d.planMonthly || 0)} a month of lead time`,
  };
  function paintLeverSum(gid) { const el = $(`gsum-${gid}`); if (el && LEVER_SUM[gid]) el.textContent = LEVER_SUM[gid](draft); }
  const leverHTML = (g) => `<details class="group lever" id="grp-${g.id}"><summary><span class="owner-mark" style="background:${OWNERS[g.own].css}" aria-hidden="true"></span>` +
    `<span class="gname"><h3>${g.name}</h3><span class="gsum" id="gsum-${g.id}"></span></span></summary><p class="muted small role">${g.role}</p>${groupFields(g.id)}</details>`;
  const datesLinkHTML = () => `<button type="button" class="levlink" data-opengrp="dates"><span class="owner-mark" style="background:${OWNERS.business.css}" aria-hidden="true"></span>` +
    `<span class="gname"><span class="levtop"><b>Gate dates</b><span class="levgo">Change dates</span></span><span class="gsum" id="gsum-dates"></span></span></button>`;
  for (const n of NEEDS) {
    const host = $(`needlev-${n.id}`);
    if (host) host.innerHTML = n.groups.map((gid) => (gid === "dates" ? datesLinkHTML() : leverHTML(GROUP[gid]))).join("");
  }
  document.querySelectorAll("#needs details.lever").forEach((d) => d.addEventListener("toggle", () => {
    if (d.open) document.querySelectorAll("#needs details.lever[open]").forEach((x) => { if (x !== d) x.open = false; });
  }));
  // Your numbers: one tab per role, each term in a card with where its data lives today
  const termCard = (gid, k, list, extra = "") => `<section class="termcard${list.length >= 4 ? " tall" : ""}" aria-labelledby="tc-${gid}-${k}"><div class="tchead">${tk(k, "", true)}<div><h3 id="tc-${gid}-${k}">${TERMS[k].name}</h3><p class="small muted">${TERMS[k].what}</p></div></div>` +
    fieldsOf(list) + extra + `<p class="tctoday small"><b>Where it lives today.</b> ${TERMS[k].today}${TERMS[k].gap ? ` ${TERMS[k].gap}` : ""}</p></section>`;
  for (const gid of NUM_GROUPS) {
    const g = GROUP[gid], host = $(`nump-${gid}`);
    if (!host) continue;
    const cards = g.terms.map((k) => termCard(gid, k, FIELDS.filter((f) => f.group === gid && f.term === k), gid === "finops" && k === "U0" ? u0HTML() : "")).join("");
    host.innerHTML = `<div class="numhead"><span class="owner-mark" style="background:${OWNERS[g.own].css}" aria-hidden="true"></span><div><h2>${LED[g.own]}</h2><p class="small muted">${g.role}</p></div></div><div class="termgrid">${cards}</div>`;
  }
  if ($("numRx")) $("numRx").innerHTML = groupFields("rx");
  // When each gate comes: the summary and map repaint; the dates below them are built once
  if ($("tl2")) {
    $("tl2").innerHTML = `<details id="tl2det"><summary><h2>When each gate comes</h2><span class="small muted" id="tl2sum"></span></summary><div id="tl2map"></div>` +
      `<div class="tldates" id="tl2dates" tabindex="-1"><div class="tldhead"><h3>Change the dates</h3><p class="muted small">${GROUP.dates.role}</p></div><div class="tlgrid">${groupFields("dates")}</div></div></details>`;
    $("tl2det").addEventListener("toggle", (e) => { tl2Open = e.target.open; });
  }
  FIELDS.filter((f) => GROUPS.some((g) => g.id === f.group)).forEach(wireField);
  function renderNeeds() {
    for (const n of NEEDS) {
      const box = $(`need-${n.id}`), add = $(`needadd-${n.id}`);
      if (!box || !add) continue;
      const on = !n.bit || onBit(n.bit);
      box.classList.toggle("on", on);
      const b = box.querySelector("button[data-need]");
      if (b) { b.setAttribute("aria-checked", String(on)); b.querySelector(".nswt").textContent = on ? "On" : "Off"; }
      add.innerHTML = needLine(n);
    }
  }
  // what Plan does in this plan: commitments inside net value, and its cost
  function planNote() {
    const m = needMove(4), save = m.w.commitSave || 0;
    const commit = save >= 0.5 ? `Commitments ${m.on ? "save" : "would save"} about ${money(save)} on average.` : m.on ? "No commitment is made in most futures." : "No commitment would be made in most futures.";
    return `${commit} Costs ${needCost(4)}.`;
  }
  // a need switch, in the inputs or in the story: Plan, Control or Optimize on or off
  let needFocus = null; // a switch in a story card keeps the focus once the run ends
  let navFocus = false; // a page picked from the page list: its story title takes the focus once the run ends
  function toggleNeed(bit) {
    if (busy || !result) return;
    if (bit === 4) { const on = !planOn(); apply({ ...inputs, plan: on }, policy, `Plan ${on ? "on" : "off"}: ${mixName(policy)} ${ARROW} ${S.mixName(policy, on)}`); return; }
    const next = policy ^ bit;
    apply(inputs, next, `${bit === 1 ? "Control" : "Optimize"} ${onBit(bit, next) ? "on" : "off"}: ${mixName(policy)} ${ARROW} ${mixName(next)}`);
  }
  $("app").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-need]");
    if (b) { if (b.closest("#storyNeeds")) needFocus = b.dataset.need; toggleNeed(Number(b.dataset.need)); return; }
    const g = e.target.closest("button[data-opengrp]");
    if (!g) return;
    if (g.dataset.opengrp === "dates") { showDates(); return; }
    const d = $(`grp-${g.dataset.opengrp}`);
    if (d) { d.open = true; d.scrollIntoView({ block: "nearest" }); const s0 = d.querySelector("summary"); if (s0) s0.focus({ preventScroll: true }); }
  });

  // in the sample walk, measured inputs carry Your data and say where the number came from
  const pilotKey = (key) => { const r = pilotRead(); return !!r && ((key === r.vPart && r.V !== null) || (key === "missLikely" && r.M !== null) || (key === "reviewMinutes" && r.review !== null)); };
  const measuredKey = (key) => pilotKey(key) || (inputs.hist && WALK_TAGGED.has(key) && !((key === "realizedShare" || key === "minutesToday") && inputs.hist.vPart && key !== inputs.hist.vPart));
  const fsrc = (f) => (measuredKey(f.key) ? "Your data" : f.source(inputs));
  function measNote(key) {
    const h = inputs.hist;
    if (!measuredKey(key) || key === "evalN") return "";
    if (pilotKey(key)) {
      const e = S.pilotErrOf(inputs), at = "in the pilot, gate 2";
      if (key === "missLikely") return `Measured from costed wrong outcomes, within ${pm(e.M)}, ${at}`;
      if (key === "reviewMinutes") return `Measured from review logs, within ${pm(e.H)}, ${at}`;
      return `${key === "realizedShare" ? "Measured in a time study" : "Set by a time study"}: value of a correct outcome ${dollars(inputs.valueLikely)} against the baseline, within ${pm(e.V)}, ${at}`;
    }
    const x = h.data.steps[h.step], e = x.err, at = `gate ${walkOf(h.step).gate}, month ${walkOf(h.step).month}`;
    if (key === "successLikely") return `Measured on ${x.meas.checks.toLocaleString("en-US")} checked outcomes in production, ${at}`;
    if (key === "missLikely") return `Measured from costed wrong outcomes, within ${pm(e.M)}, ${at}`;
    if (key === "reviewMinutes") return `Measured from review logs, within ${pm(e.Hc)}, ${at}`;
    return `${key === "realizedShare" ? "Measured in a time study" : "Set by a time study"}: value of a correct outcome ${dollars(x.meas.V)}, within ${pm(e.V)}, ${at}`;
  }
  // a pilot that has run, and the dates a sample walk was drawn for, stay as they were: say how to change them
  function lockNote(f) {
    if ((f.group === "pilot" || f.key === "pilotWeeks") && inputs.pilotActuals) return `The pilot ran ${inputs.pilotWeeks} weeks. Go back to gate 1 to change it`;
    if (f.group === "dates" && f.key !== "pilotWeeks" && inputs.hist) return "Set for this sample walk. Go back to gate 2 to change it";
    return "";
  }
  // a number outside its limits is held at the nearest limit: its note says so until it changes again, and a notice
  // says so at once
  const capped = {};
  function capNote(f, v, c) {
    if (Math.abs(c - v) < 1e-12) { delete capped[f.key]; return; }
    capped[f.key] = `${c < v ? "Capped at" : "Raised to"} ${f.show(c)}, the ${c < v ? "highest" : "lowest"} the simulator takes`;
    if (window.SimNotice) window.SimNotice(`${f.label}: ${capped[f.key].charAt(0).toLowerCase()}${capped[f.key].slice(1)}.`);
  }
  // the cost of a wrong outcome after review moves with M, the catch share, the rework time, the wage and today's time
  const MKEYS = new Set(["missLikely", "catchShare", "reworkShare", "wageHour", "minutesToday"]);
  function paintMNotes(skip) {
    for (const k of ["missLikely", "catchShare", "reworkShare"]) {
      const f = FIELD[k], n = $(`in-${k}-n`);
      if (k === skip || !n || lockNote(f) || capped[k] || measNote(k)) continue;
      n.textContent = f.note(draft[k], draft);
    }
  }
  function paintField(f) {
    const id = `in-${f.key}`, el = $(id);
    if (!el) return;
    const v = draft[f.key], lk = lockNote(f);
    if (f.kind === "choice") {
      el.querySelectorAll("button[data-val]").forEach((b) => { b.setAttribute("aria-pressed", String(b.dataset.val === v)); b.dataset.locked = lk ? "1" : ""; b.disabled = (busy && !numField(f)) || !!lk; });
      $(`${id}-n`).textContent = lk || (f.note ? f.note(v, draft) : "");
      $(`${id}-t`).innerHTML = tag(fsrc(f));
      if (LEVER_SUM[f.group]) paintLeverSum(f.group);
      return;
    }
    const ev = f.kind === "number" ? boxVal(f, v) : v;
    if (parseFloat(el.value) !== ev && document.activeElement !== el) el.value = String(ev);
    if (f.kind !== "number") { el.setAttribute("aria-valuetext", f.show(v)); $(`${id}-v`).textContent = f.show(v); }
    el.dataset.locked = lk ? "1" : "";
    el.disabled = (busy && !numField(f)) || !!lk;
    const nEl = $(`${id}-n`), cn = !lk && capped[f.key];
    nEl.textContent = lk || cn || measNote(f.key) || (f.note ? f.note(v, draft) : "");
    nEl.classList.toggle("capnote", !!cn);
    $(`${id}-t`).innerHTML = tag(fsrc(f));
    const fe = el.closest(".field");
    if (fe) fe.classList.toggle("wait", !!(pend && Object.prototype.hasOwnProperty.call(pend.f, f.key)));
    if (LEVER_SUM[f.group]) paintLeverSum(f.group);
    if (f.part) { paintV(); if (f.key !== "realizedShare") paintField(FIELD.realizedShare); if (f.key === "wageHour") paintField(FIELD.reviewMinutes); }
    if (MKEYS.has(f.key)) paintMNotes(f.key);
  }
  const paintFields = () => FIELDS.forEach(paintField);

  function setView(v) {
    view = v;
    document.querySelectorAll("#views button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    for (const gid of LEVER_GROUPS) { const d = $(`grp-${gid}`); if (d) d.open = gid === VIEWS[v].lever; }
    numTab = VIEWS[v].num;
    const aside = document.querySelector("aside.card");
    if (aside) aside.scrollTop = 0;
    setTab(VIEWS[v].tab);
    eqOpen = v !== "business"; if (result) renderEqBar();
    setLevel("story");
    if (result) renderTimeline();
  }
  $("views").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (!b) return;
    setView(b.dataset.view); S0.role = b.dataset.view; prefs.role = b.dataset.view; savePrefs();
  });

  // ---------- tabs ----------
  const TABS = ["gates", "reactions", "model", "commit", "math", "scen"];
  function setTab(t) {
    tab = t;
    for (const x of TABS) {
      const b = $(`t-${x}`), p = $(`tab-${x}`);
      b.setAttribute("aria-selected", String(x === t)); b.tabIndex = x === t ? 0 : -1; p.hidden = x !== t;
    }
  }
  document.querySelector(".tabs").addEventListener("click", (e) => { const b = e.target.closest("button[role=tab]"); if (b) setTab(b.id.slice(2)); });
  document.querySelector(".tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = TABS.indexOf(tab), n = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    setTab(n); $(`t-${n}`).focus(); e.preventDefault();
  });

  // ---------- running the model ----------
  function setBusy(on) {
    busy = on;
    $("results").classList.toggle("busy", on);
    $("results").setAttribute("aria-busy", on ? "true" : "false");
    for (const id of ["pilot", "trust", "save", "loadFile"]) $(id).disabled = on;
    $("reset").disabled = on || (sig(inputs) === sig(baseline) && policy === 0);
    // a locked input (a pilot that has run, dates a sample walk used) stays disabled
    document.querySelectorAll("#policies button, #needs button[data-need], #storyCard button[data-need], #storyNeeds button[data-need], #needs .field input, #needs .seg button, #tl2 .field input, #tl2 .seg button, .panel input, .panel button[data-act]").forEach((b) => { b.disabled = on || b.dataset.locked === "1"; });
    $("numbers").classList.toggle("busy", on);
    if (!$("numbers").hidden) paintNumbers();
    if (on) $("announce").textContent = "Updating the range";
  }

  const stateText = (r, pol) => { const a = r.policies[pol]; return `Likely net value ${money(a.net.p50)}${DOT}gate 3 ${monthTxt(a.g3.p50)}${DOT}chance of losing money ${odds(a.lossChance)}`; };
  function effectText(before, after, pFrom, pTo) {
    const b = before.policies[pFrom], a = after.policies[pTo];
    const g4 = b.g4.p50 !== a.g4.p50 ? `${DOT}gate 4 ${monthTxt(b.g4.p50)} ${ARROW} ${monthTxt(a.g4.p50)}` : "";
    const base = `Likely net value ${money(b.net.p50)} ${ARROW} ${money(a.net.p50)}${DOT}gate 3 ${monthTxt(b.g3.p50)} ${ARROW} ${monthTxt(a.g3.p50)}${g4}${DOT}chance of losing money ${odds(b.lossChance)} ${ARROW} ${odds(a.lossChance)}`;
    // at gate 1, a change to the pilot shows first what it does to the pilot
    const pb = pilotOf(before, pFrom), pa = pilotOf(after, pTo);
    if (!pb || !pa || (money(pb.spend.p50) === money(pa.spend.p50) && money(pb.first.net.p50) === money(pa.first.net.p50))) return base;
    return `Pilot likely ${money(pb.spend.p50)} ${ARROW} ${money(pa.spend.p50)}${DOT}pilot first, likely ${money(pb.first.net.p50)} ${ARROW} ${money(pa.first.net.p50)}${DOT}${base}`;
  }

  function apply(next, nextPolicy, what, detail, opts) {
    next = withV(next);
    fitAll(next);
    setBusy(true);
    const v = ++version;
    window.setTimeout(() => {
      const r = runModel(next, nextPolicy);
      if (opts && opts.fresh) { log.length = 0; log.unshift({ what, detail, effect: stateText(r, nextPolicy) }); prev = null; }
      else { if (result) { log.unshift({ what, detail, effect: effectText(result, r, policy, nextPolicy) }); if (log.length > 10) log.length = 10; } prev = result; }
      result = r; inputs = next; draft = structuredClone(next); policy = nextPolicy; checks = null;
      if (pend) Object.assign(draft, pend.f);
      logStep(stepNow(), r);
      busy = false;
      renderAll();
      setBusy(false);
      $("announce").textContent = `${what}. Likely net value now ${money(r.policies[nextPolicy].net.p50)}.`;
      window.setTimeout(() => {
        if (v !== version) return;
        const c = runChecks(inputs, policy, result);
        if (v !== version) return;
        checks = c; renderChecks();
      }, 20);
    }, 30);
  }

  function commitField(f, v) {
    if (numField(f)) { holdField(f, v); return; }
    const before = inputs[f.key];
    if (before === v || Math.abs(before - v) < 1e-9) { paintField(f); return; }
    if (f.key === "discount" && false) {
      // the discount moves net value now (commitments are inside it), so it reruns like any other input
      const sel = result.policies[policy], c0 = result.commits[policy];
      inputs = { ...inputs, discount: v }; draft = { ...draft, discount: v };
      result.commits = result.policies.map((p) => commitPlan(sel.usage, p.commit, v));
      for (const pp of result.policies) pp.y2 = commitYear2(pp.y2use, pp.y2pass, v);
      log.unshift({ what: `${f.label}: ${f.show(before)} ${ARROW} ${f.show(v)}`, effect: `Saving on a ${money(c0.commit)} commitment ${signed(c0.saving, money)} ${ARROW} ${signed(result.commits[policy].saving, money)}. The range does not change.` });
      if (log.length > 10) log.length = 10;
      $("commitRows").innerHTML = commitRows(); if ($("y2Rows")) $("y2Rows").innerHTML = y2Rows(); paintField(f); renderLog(); renderEqBar(); paintU0(); renderMath(); gateView.render(); $("reset").disabled = sig(inputs) === sig(baseline) && policy === 0;
      return;
    }
    const vMove = f.part ? ` (V ${dollars(vOf(inputs))} ${ARROW} ${dollars(vOf({ ...inputs, [f.key]: v }))})` : "";
    if (f.group === "dates" && f.kind !== "choice") {
      // a date that moves another with it says so: gate 4 with gate 3, the commitment with gate 4, the stop with gate 3
      const nx = withV({ ...inputs, [f.key]: v }), to = nx[f.key], bits = [];
      const el = $(`in-${f.key}`);
      if (el && to !== v) el.value = String(to);
      if (to === before) { draft[f.key] = before; paintField(f); return; }
      if (f.key !== "g4Date" && nx.g4Date !== inputs.g4Date) bits.push(nx.g4Date === nx.g3Date ? `gate 4 joins it: one decision at month ${nx.g4Date}` : `gate 4 moves to month ${nx.g4Date}`);
      else if (f.key === "g4Date" && nx.g4Date === nx.g3Date) bits.push("one decision with gate 3");
      if (f.key !== "commitMonth" && nx.commitMonth !== inputs.commitMonth) bits.push(`the commitment moves to month ${nx.commitMonth}`);
      if (f.key !== "stopMonth" && nx.stopMonth !== inputs.stopMonth) bits.push(`the stop moves to month ${nx.stopMonth}`);
      apply({ ...inputs, [f.key]: to }, policy, `${f.label}: ${f.show(before)} ${ARROW} ${f.show(to)}${bits.length ? ` (${bits.join("; ")})` : ""}`);
      return;
    }
    apply({ ...inputs, [f.key]: v }, policy, `${f.label}: ${f.show(before)} ${ARROW} ${f.show(v)}${vMove}`);
  }
  const setSwitch = (el, on) => el.setAttribute("aria-checked", on ? "true" : "false");

  $("pilot").addEventListener("click", () => {
    if (busy) return;
    const on = !inputs.pilotActuals, X = S.pilotSample(inputs), A = X.actual, wk = pilotWeeksText(X);
    if (on) loadActuals(sampleReadings(A), pilotBridge(inputs), `Pilot ${wk}`, `Gate 1 to gate 2: sample pilot results for ${wk} loaded`);
    else {
      lastBridge = null;
      const from = inputs.hist ? { ...inputs, ...inputs.hist.base, hist: null } : inputs;
      apply(planBack(from), policy, "Pilot results removed: back to gate 1 and the approved plan");
    }
  });
  function bridgeText(b) {
    const parts = b.parts.filter(([, x]) => Math.abs(x) >= 1).map(([n, x]) => `${n.toLowerCase()} ${signed(x, full)}`).join(", ");
    return `Spend ${full(b.actual)} against a ${full(b.forecast)} forecast (${signed(b.actual / b.forecast - 1, pctText)}): ${parts}. Spend per outcome ${signed(b.unitActual / b.unitPlan - 1, pct1)} against the approved forecast.`;
  }
  // ---------- gate 2: what the pilot measured replaces the plan's numbers ----------
  // One list with the engine (Sim.pilotErrOf): success on its checked outcomes, AI spend per outcome from telemetry,
  // and, when the results carry them, value, the cost of a wrong outcome and review minutes against the baseline.
  // The plan's own numbers are kept, so going back to gate 1 restores them.
  const PILOT_KEYS = ["successLikely", "evalN", "steps", "tokensK", "price", "minutesToday", "realizedShare", "missLikely", "reviewMinutes"];
  const sampleReadings = (A) => ({ steps: A.steps, tokensK: A.tokensK, price: A.price, evalN: A.evalN, V: A.V, M: A.M, reviewMinutes: A.reviewMinutes });
  // value through its parts, as in the results to date: the realized share when it can carry it, else minutes per outcome today
  function setValue(o, V) {
    const L = laborBase(o), G = o.newValue || 0;
    if (L > 0 && V - G <= L) { o.realizedShare = Math.max(0, (V - G) / L); return "realizedShare"; }
    o.realizedShare = 1; o.minutesToday = (V - G) / (o.wageHour / 60 * o.aiShare); return "minutesToday";
  }
  function pilotInputs(from0, m) {
    const from = withV(from0), base = isObj(from.pilotBase) ? from.pilotBase : Object.fromEntries(PILOT_KEYS.map((k) => [k, from[k]]));
    const o = { ...from, ...base, pilotActuals: true, steps: m.steps, tokensK: m.tokensK, price: m.price, measured: { steps: m.steps, tokensK: m.tokensK, price: m.price }, pilotBase: base, pilotMeas: null };
    if (m.evalN) o.evalN = m.evalN;
    if (m.success) o.successLikely = m.success;
    const pm = {};
    if (finite(m.V) && m.V >= 0) { pm.vPart = setValue(o, m.V); }
    if (finite(m.M) && m.M >= 0) { o.missLikely = Math.round(m.M * 100) / 100; pm.M = o.missLikely; }
    if (finite(m.reviewMinutes) && m.reviewMinutes >= 0) { o.reviewMinutes = m.reviewMinutes; pm.reviewMinutes = m.reviewMinutes; }
    const w = withV(o);
    if (pm.vPart) pm.V = w.valueLikely;
    w.pilotMeas = Object.keys(pm).length ? pm : null;
    return w;
  }
  // back to gate 1: the plan's own numbers before the pilot
  function planBack(from) {
    const b = isObj(from.pilotBase) ? from.pilotBase : { steps: S.STEPS_PLAN, tokensK: S.TOKENS_PLAN, price: DEFAULT_INPUTS.price, evalN: DEFAULT_INPUTS.evalN, successLikely: DEFAULT_INPUTS.successLikely };
    return { ...from, ...b, pilotActuals: false, measured: null, pilotMeas: null, pilotBase: null };
  }
  // what the pilot measured for value, misses and review, still in the inputs (a number changed by hand is the plan's again)
  const pilotRead = (i = inputs) => {
    const pm = i && !i.hist && i.pilotActuals && isObj(i.pilotMeas) ? i.pilotMeas : null;
    return pm ? { V: S.nearTo(i.valueLikely, pm.V) ? pm.V : null, M: S.nearTo(i.missLikely, pm.M) ? pm.M : null, review: S.nearTo(i.reviewMinutes, pm.reviewMinutes) ? pm.reviewMinutes : null, vPart: pm.vPart } : null;
  };
  // "Against the baseline: value of a correct outcome $8.55, a wrong outcome $13.50, review 1.66 min per outcome"
  function readingsText() {
    const r = pilotRead();
    if (!r) return "";
    const bits = [];
    if (r.V !== null) bits.push(`value of a correct outcome <b>${dollars(r.V)}</b>`);
    if (r.M !== null) bits.push(`a wrong outcome <b>${dollars(r.M)}</b>`);
    if (r.review !== null) bits.push(`review <b>${+r.review.toFixed(2)} min</b> per outcome`);
    return bits.length ? `Against the baseline: ${bits.join(", ")}` : "";
  }
  function loadActuals(m, b, label, what) {
    lastBridge = b;
    refreshes.unshift({ label, forecast: b.forecast, actual: b.actual });
    if (refreshes.length > 6) refreshes.length = 6;
    // actuals from a file replace any sample results to date: the plan goes back to gate 2 with them
    const from = inputs.hist ? { ...inputs, ...inputs.hist.base, hist: null } : inputs;
    const next = pilotInputs(from, m);
    let extra = "";
    if (m.success && Math.abs(m.success - inputs.successLikely) > 1e-9) extra += ` Value moves too: success rate ${pctV(inputs.successLikely)} ${ARROW} ${pctText(m.success)} from the evaluations in the file.`;
    if (m.evalN && m.evalN !== inputs.evalN) extra += ` Evaluation cases ${Math.round(inputs.evalN)} ${ARROW} ${Math.round(m.evalN)}, which narrows the success range.`;
    const rd = [];
    if (finite(m.V)) rd.push(`value of a correct outcome ${dollars(inputs.valueLikely)} ${ARROW} ${dollars(next.valueLikely)}`);
    if (finite(m.M)) rd.push(`a wrong outcome ${dollars(inputs.missLikely)} ${ARROW} ${dollars(next.missLikely)}`);
    if (finite(m.reviewMinutes)) rd.push(`review ${+inputs.reviewMinutes.toFixed(2)} ${ARROW} ${+next.reviewMinutes.toFixed(2)} min per outcome`);
    extra += rd.length ? ` Against the baseline: ${rd.join(", ")}. Each range narrows to the pilot's measurement error.` : " The results carry no value, misses or review readings, so those stay the plan's estimates.";
    try { window.localStorage.setItem(STORE + "-refresh", JSON.stringify(refreshes)); } catch (e) { /* storage blocked */ }
    apply(next, policy, what, bridgeText(b) + extra);
  }
  // actuals from a file: one row per week from the billing export and agent telemetry
  const SAMPLE = "week,forecast_outcomes,outcomes,agent_steps,tokens_per_step,price_per_million,runaway_cost,eval_passed,eval_cases,value_per_correct,wrong_cost,review_minutes\n5,1150,1100,5.6,78000,4.00,0,100,125,8.80,13.80,1.58\n6,1150,1180,5.8,78000,4.00,0,110,125,8.90,13.50,1.53\n7,1150,1240,5.9,78000,4.00,600,105,125,8.95,13.40,1.50\n8,1150,1280,5.9,78000,4.00,0,115,125,8.98,13.35,1.49\n";
  $("sample").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([SAMPLE], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "weekly-actuals-sample.csv"; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  $("loadFile").addEventListener("click", () => { if (!busy) $("csvFile").click(); });
  function parseActuals(text) {
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) throw new Error("The file needs a header row and at least one week.");
    const head = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const col = (n) => head.indexOf(n);
    for (const need of ["outcomes", "agent_steps", "tokens_per_step", "price_per_million"]) if (col(need) < 0) throw new Error(`Missing the column ${need}.`);
    let O = 0, OF = 0, OS = 0, OST = 0, OSTP = 0, run = 0, ep = 0, ec = 0; const weeks = [];
    // optional readings against the baseline, weighted by outcomes: value of a correct outcome, cost of a wrong one, review minutes
    const RD = [["value_per_correct", "V"], ["wrong_cost", "M"], ["review_minutes", "reviewMinutes"]], rs = { V: [0, 0], M: [0, 0], reviewMinutes: [0, 0] };
    for (const line of lines.slice(1)) {
      const c = line.split(",").map((x) => parseFloat(x));
      const g = (n) => (col(n) >= 0 && Number.isFinite(c[col(n)]) ? c[col(n)] : null);
      const o = g("outcomes"), st = g("agent_steps"), tk0 = g("tokens_per_step"), pr = g("price_per_million");
      if ([o, st, tk0, pr].some((x) => x === null || x < 0)) throw new Error(`A row has a missing or negative number: ${line}`);
      const tk = tk0 > 1000 ? tk0 / 1000 : tk0;
      O += o; OF += g("forecast_outcomes") ?? o; OS += o * st; OST += o * st * tk; OSTP += o * st * tk * pr;
      run += g("runaway_cost") || 0; ep += g("eval_passed") || 0; ec += g("eval_cases") || 0;
      if (g("week") !== null) weeks.push(g("week"));
      for (const [c0, k] of RD) { const v = g(c0); if (v !== null) { if (v < 0) throw new Error(`${c0} cannot be negative: ${line}`); rs[k][0] += o * v; rs[k][1] += o; } }
    }
    if (O <= 0) throw new Error("The file has no outcomes.");
    const m = { steps: Math.round(OS / O * 10) / 10, tokensK: Math.round(OST / OS), price: Math.round(OSTP / OST * 100) / 100 };
    if (![m.steps, m.tokensK, m.price].every((x) => Number.isFinite(x) && x > 0)) throw new Error("Agent steps, tokens per step and the price need to be above zero.");
    if (ep > ec) throw new Error("eval_passed is larger than eval_cases.");
    if (ec > 0) { m.evalN = ec; m.success = Math.round(ep / ec * 100) / 100; }
    for (const k of ["V", "M", "reviewMinutes"]) if (rs[k][1] > 0) m[k] = Math.round(rs[k][0] / rs[k][1] * 100) / 100;
    const p = { ...PILOT.plan, outcomes: OF }, q = { outcomes: O, steps: OS / O, tokensK: OST / OS, price: OSTP / OST, runaway: run };
    const label = weeks.length ? `Weeks ${Math.min(...weeks)} to ${Math.max(...weeks)}` : `${lines.length - 1} weeks`;
    return { m, b: bridge(p, q), label };
  }
  $("csvFile").addEventListener("change", async () => {
    const f = $("csvFile").files[0];
    $("csvFile").value = "";
    if (!f) return;
    try {
      const { m, b, label } = parseActuals(await f.text());
      $("fileMsg").textContent = ""; if ($("numFileMsg")) $("numFileMsg").textContent = "";
      loadActuals(m, b, label, `${inputs.pilotActuals ? "Actuals" : "Gate 1 to gate 2: pilot results"} loaded from ${f.name} (${label.toLowerCase()})`);
    } catch (err) {
      $("fileMsg").textContent = `Could not read ${f.name}. ${err.message}`;
      if ($("numFileMsg")) $("numFileMsg").textContent = $("fileMsg").textContent;
    }
  });

  $("trust").addEventListener("click", () => {
    if (busy) return;
    const on = !inputs.trustShock;
    apply({ ...inputs, trustShock: on }, policy, on ? "Stress test on: a visible error in month 14 cuts use 30%, recovering over 6 months" : "Stress test off: users' trust holds");
  });
  $("reset").addEventListener("click", () => {
    if (busy || (sig(inputs) === sig(baseline) && policy === 0)) return;
    lastBridge = baselineBridge;
    apply(structuredClone(baseline), 0, sig(baseline) === sig(DEFAULT_INPUTS) ? "Reset to the approved plan" : "Reset to your starting point from setup");
  });
  $("policies").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-policy]");
    if (!btn || busy) return;
    const id = Number(btn.dataset.policy);
    if (id !== policy) apply(inputs, id, `Control and Optimize: ${mixName(policy)} ${ARROW} ${mixName(id)}`);
  });
  $("print").addEventListener("click", () => { setTab("gates"); window.print(); });
  $("save").addEventListener("click", () => {
    if (busy || !result) return;
    const p = result.policies[policy];
    const bits = [mixName(policy)];
    bits.push(inputs.pilotActuals ? "gate 2, pilot results" : "gate 1, before the pilot");
    if (inputs.tier) bits.push(TIERS[inputs.tier].name.toLowerCase());
    if (inputs.trustShock) bits.push("trust drop");
    const offs = Object.keys(inputs.off || {}).filter((k) => inputs.off[k]);
    if (offs.length) bits.push(`${offs.length} reaction${offs.length > 1 ? "s" : ""} off`);
    const differs = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) > 1e-9 : a !== b);
    const changed = FIELDS.filter((f) => differs(inputs[f.key], DEFAULT_INPUTS[f.key]) && !(inputs.measured && f.key in inputs.measured && Math.abs(inputs[f.key] - inputs.measured[f.key]) < 1e-9) && !(inputs.pilotActuals && ["evalN", "successLikely"].includes(f.key)))
      .map((f) => `${f.label.toLowerCase()} ${f.show(inputs[f.key])}`);
    if (changed.length) bits.push(changed.slice(0, 2).join(", ") + (changed.length > 2 ? ` and ${changed.length - 2} more` : ""));
    const nA = assumeChanges().length;
    if (nA) bits.push(`${nA} ${nA === 1 ? "assumption" : "assumptions"} changed`);
    const lean = { round: p.round, g3: p.g3, g3never: p.g3never, net: p.net, spend: p.spend, lossChance: p.lossChance, cpo: p.cpo, breachChance: p.breachChance };
    const num = saved.length ? Math.max(...saved.map((x) => x.num || 0)) + 1 : 1;
    saved.push({ num, name: `Scenario ${num}`, desc: bits.join(", "), inputs: structuredClone(inputs), policy, pv: 2, p: lean });
    if (saved.length > 4) saved.shift();
    persist();
    renderScenarios(); setTab("scen");
    $("announce").textContent = `Saved as scenario ${saved.length}.`;
  });

  // ---------- decision box ----------
  function delta(now, before, kind, better) {
    if (before === undefined || before === null) return "";
    const diff = now - before;
    const tiny = kind === "money" ? Math.abs(diff) < 5000 : kind === "odds" ? Math.abs(diff) < 0.01 : Math.abs(diff) < 0.5;
    if (tiny) return `<span class="muted small">No change since the last move</span>`;
    const up = diff > 0, good = (up && better === "up") || (!up && better === "down");
    if (kind === "odds") {
      const pts = Math.round(Math.abs(diff) * 100), same = odds(now) === odds(before);
      return `<span class="delta ${good ? "good" : "bad"}"><span aria-hidden="true">${up ? "\u2191" : "\u2193"}</span> ${same ? `${up ? "Up" : "Down"} ${pts} ${pts === 1 ? "point" : "points"} since the last move` : `Was ${odds(before)} before the last move`}</span>`;
    }
    const text = kind === "money" ? money(Math.abs(diff)) : `${Math.round(Math.abs(diff))} ${Math.round(Math.abs(diff)) === 1 ? "month" : "months"}`;
    const word = kind === "month" ? (up ? "Later by" : "Sooner by") : up ? "Up" : "Down";
    return `<span class="delta ${good ? "good" : "bad"}"><span aria-hidden="true">${up ? "\u2191" : "\u2193"}</span> ${word} ${text} since the last move</span>`;
  }
  const capM = (m) => Math.min(m, 37);

  function gateLine(g, never, label) {
    if (g.p50 > 36) return { big: "Not by month 36", sub: `${per100(1 - never)} futures meet the rule in time` };
    const sub = g.p90 <= 36 ? `80 in 100 futures: month ${g.p10} to ${g.p90}` : `${per100(never)} futures never meet the rule`;
    return { big: `Month ${g.p50}`, sub: `${label}${sub}` };
  }

  // ---------- gate 1: the pilot ----------
  // Before any pilot results the plan sits at gate 1, and the engine runs the pilot in every future.
  // Pilot results move it to gate 2, where the run uses the measured numbers.
  // ---------- the sample walk past gate 2: results that move the plan to gates 3 to 6 ----------
  // Step 0 is gate 1 (no pilot data), step 1 gate 2 (pilot results). Steps 2 to 6 load results to date from
  // one sample future of the plan, run on ${walkMix()} (Sim.walkSample). The steps follow the plan's dates
  // (Sim.walkMonths): the gate 3 decision review, one month later, the gate 4 decision review, the commit
  // month with the commitment offer, and the renewal when it falls inside the 36 months (months 6, 7, 12,
  // 12 and 24 at the default dates). Each sets the measured inputs and the actual weeks the engine runs on from.
  function walkOf(step, i = inputs) {
    const m = S.walkMonths(i);
    if (step === 2) return { gate: 3, month: m[2], label: `months 1 to ${m[2]}`, load: `Load months 1 to ${m[2]}` };
    if (step === 3 && m[3]) return { gate: 3, month: m[3], label: `month ${m[3]}`, load: `Load month ${m[3]}` };
    if (step === 4) { const a = (m[3] || m[2]) + 1; return { gate: 4, month: m[4], label: `months ${a} to ${m[4]}`, load: `Load months ${a} to ${m[4]}` }; }
    if (step === 5) { const b4 = m[4] || m[3] || m[2]; return m[5] > b4 ? { gate: 5, month: m[5], label: `months ${b4 + 1} to ${m[5]}`, load: `Load months ${b4 + 1} to ${m[5]}` }
      : { gate: 5, month: m[5], label: "the commitment offer", load: "Load the commitment offer" }; }
    if (step === 6 && m[6]) return { gate: 6, month: m[6], label: `months ${m[5] + 1} to ${m[6]}`, load: `Load months ${m[5] + 1} to ${m[6]}` };
    return null;
  }
  // the steps this plan's dates give: no step 3 when gate 3 opens on its date, and the walk ends at gate 5
  // when the renewal falls outside the 36 months
  const walkSteps = (i = inputs) => [0, 1, ...Object.keys(S.walkMonths(i)).map(Number)];
  const lastStep = (i = inputs) => Math.max(...walkSteps(i));
  const nextStepOf = (step) => { const s = walkSteps(), k = s.indexOf(step); return k >= 0 && k < s.length - 1 ? s[k + 1] : null; };
  const prevStepOf = (step) => { const s = walkSteps(), k = s.indexOf(step); return k > 0 ? s[k - 1] : null; };
  const walkLabel = (step) => (step === 0 ? "Gate 1, before the pilot" : step === 1 ? "Gate 2, after the pilot" : `${walkOf(step).gate === 3 && togetherOf() ? "Gates 3 and 4" : `Gate ${walkOf(step).gate}`}, month ${walkOf(step).month}`);
  const backLabel = (step) => (step === 0 ? "Back to gate 1, before the pilot" : step === 1 ? "Back to gate 2" : step <= 3 ? `Back to month ${walkOf(step).month}` : `Back to gate ${walkOf(step).gate}`);
  // the contract calendar (Sim.contractOf), named for people: years at the default dates, months otherwise
  const contract = (i = inputs) => S.contractOf(i);
  function termName(t) {
    if (!t) return "";
    const y0 = (t.m0 - 1) / 12, y1 = t.m1 / 12;
    if (t.full && Number.isInteger(y0) && Number.isInteger(y1)) return y1 - y0 === 1 ? `year ${y1}` : `years ${y0 + 1} and ${y1}`;
    return `months ${t.m0} to ${t.m1}`;
  }
  const termMonths = (t) => `months ${t.m0} to ${t.m1}`;
  // "year 2, months 13 to 24", or just "months 16 to 27"
  const termFull = (t) => (!t.full ? `${termMonths(t)}, the part of the term to month ${t.end} inside this plan` : termName(t).startsWith("year") ? `${termName(t)}, ${termMonths(t)}` : termMonths(t));
  const paygText = (K) => (K.commit === 12 ? "Year 1 runs pay as you go" : `Months 1 to ${K.commit} run pay as you go`);
  const yearsOf = (m) => (m % 12 === 0 ? (m === 12 ? "a year" : `${["", "one", "two", "three"][m / 12]} years`) : `${m} months`);
  const WALK_KEYS = ["successLikely", "evalN", "steps", "tokensK", "price", "minutesToday", "realizedShare", "missLikely", "reviewMinutes", "discount", "measured"];
  const WALK_TAGGED = new Set(["successLikely", "evalN", "minutesToday", "realizedShare", "missLikely", "reviewMinutes"]);
  const stepNow = (i = inputs) => (i && i.hist ? i.hist.step : i && i.pilotActuals ? 1 : 0);
  const gateNow = () => (inputs.hist ? walkOf(inputs.hist.step).gate : inputs.pilotActuals ? 2 : 1);
  const weekMonth = (w) => Math.max(1, Math.round(w * 12 / 52));
  const pilotOf = (r = result, pol = policy) => (r && r.pilot ? r.pilot.policies[pol] : null);
  // gate 2: the pilot's measured numbers against the bar. The run already uses them, so its average
  // net value is the plan re-forecast at the pilot's numbers.
  // the gate 2 test, in words: the re-forecast's level shows under How we got this
  const retest = (pc) => `The plan, re-forecast at the pilot's numbers, ${pc.fcst >= 0 ? "stays at $0 or more" : "falls below $0"}`;
  function pilotCheck() {
    const p = result.policies[policy], run = lastBridge ? Math.max(0, lastBridge.parts[4][1]) : 0;
    const fcst = p.parts.net;
    return { fcst, run, ok: fcst >= 0 && run <= inputs.ruleRunaway, success: modelSpec(inputs, inputs.tier).success, evalN: modelSpec(inputs, inputs.tier).evalN, cost: result.unitCost, plan: result.planUnitCost };
  }
  function paintHead() {
    const pl = result && result.pilot ? result.pilot.plan : null;
    const step = stepNow(), W = step >= 2 ? walkOf(step) : null, gn = gateNow();
    $("planSub").innerHTML = step >= 2
      ? `Gate ${gn} of 6, ${Gates.LIST[gn - 1].name}: month ${W.month}${DOT}results to date from the sample${DOT}${S.UNITS} rollout units${DOT}36 months`
      : gn === 1
      ? `Gate 1 of 6, Pilot: fund ${aWeeks(pl ? pl.weeks : inputs.pilotWeeks)} pilot${DOT}then ${S.UNITS} rollout units over 36 months in production`
      : `Gate 2 of 6, Production: fund rollout units 1 and 2${DOT}${S.UNITS} rollout units${DOT}36 months`;
  }
  // "an 8-week pilot", "a 10-week pilot"
  const aWeeks = (w) => `${/^(8|11|18)$/.test(String(w)) ? "an" : "a"} ${w}-week`;
  // the pilot weeks with real users: "weeks 5 to 8", or "week 2" for a 2-week pilot
  const pilotWeeksText = (X) => (X.from === X.weeks ? `week ${X.weeks}` : `weeks ${X.from} to ${X.weeks}`);
  function shareDelta(now, before) {
    if (before === undefined || before === null) return "";
    if (Math.abs(now - before) < 0.01) return `<span class="muted small">No change since the last move</span>`;
    const up = now > before;
    return `<span class="delta ${up ? "good" : "bad"}"><span aria-hidden="true">${up ? "\u2191" : "\u2193"}</span> Was ${per100(before)} before the last move</span>`;
  }
  function pilotBarItems(pp) {
    const b = pp.bar, pl = result.pilot.plan, out = [], pc = (x) => `${(x * 100).toFixed(1)}%`;
    if (b.a !== null && b.a < S.A_MAX && b.a > 0) out.push(`<li><span>Success rate <b>${pc(b.a)}</b> or more on ${Math.round(pl.evalN).toLocaleString("en-US")} checked outcomes (plan ${pctV(b.planA)})</span><span class="who who-dev">Developers</span>${tag("Your data")}</li>`);
    else if (b.a !== null && b.a >= S.A_MAX) out.push(`<li><span>No success rate gets there with the other terms at the plan</span><span class="who who-dev">Developers</span>${tag("Your data")}</li>`);
    if (b.V !== null && b.V > 0) out.push(`<li><span>Value of a correct outcome <b>${dollars(b.V)}</b> or more, against the baseline recorded before the pilot (plan ${dollars(b.planV)})</span><span class="who who-business">Business</span>${tag("Estimate")}</li>`);
    if (b.c !== null && b.c > 0) out.push(`<li><span>AI spend per outcome <b>${dollars(b.c)}</b> or less (plan ${dollars(b.planC)})</span><span class="who who-dev">Developers</span>${tag("Your plan")}</li>`);
    if (b.M !== null && b.M > 0 && inputs.missLikely > 0) out.push(`<li><span>${mWrong()} costs <b>$${b.M.toFixed(0)}</b> or less (plan $${inputs.missLikely.toFixed(0)})</span><span class="who who-business">Business</span>${tag("Estimate")}</li>`);
    out.push(`<li><span>No runaway costs more than <b>${money(inputs.ruleRunaway)}</b>, your limit, with ${onBit(1) ? "caps and owners" : "alerts only"}</span><span class="who who-it">IT</span>${tag("Your plan")}</li>`);
    return out;
  }
  // what the pilot does to 100 futures, in whole futures that add up: L lose money straight to production,
  // the pilot stops SL of them and SW that would have made money, and PL of the P it lets through still lose
  function pilotCounts(pp) {
    const L = Math.round(pp.straight.lossChance * 100), P = Math.round(pp.passChance * 100), St = 100 - P;
    const SL = Math.max(0, Math.min(Math.round(pp.caught * pp.straight.lossChance * 100), St, L));
    return { L, P, St, SL, SW: St - SL, PL: L - SL };
  }
  const about = (n) => (n === 0 ? "none" : `about ${n}`);
  const verb = (n, one, many) => (n === 1 ? one : many);
  function pilotBuysText(pp) {
    const k = pilotCounts(pp);
    if (k.L === 0) return `Out of 100 futures, none lose money if you skip the pilot. The pilot stops ${about(k.SW)} that would have made money.`;
    return `Out of 100 futures, ${k.L} ${verb(k.L, "loses", "lose")} money if you skip the pilot. ` +
      (k.SL ? `The pilot stops ${about(k.SL)} of them, after about ${money(pp.spend.p50)} each. ` : "The pilot stops none of them. ") +
      `It ${k.SL ? "also " : ""}stops ${about(k.SW)} that would have made money. ` +
      `Of the ${k.P} it lets through, ${k.PL ? `${about(k.PL)} still ${verb(k.PL, "loses", "lose")}` : "none lose"} money${k.PL ? ", because adoption at scale and fixed fees show only in production" : ""}.`;
  }
  function renderPilotDecision() {
    const pp = pilotOf(), pl = result.pilot.plan, st = pp.straight, fi = pp.first, p = result.policies[policy];
    const pb = pilotOf(prev, prev ? prev.selected : 0), pbp = prev ? prev.policies[prev.selected] : null;
    $("decision").innerHTML =
      `<div class="dhead"><h2>The decision at gate 1, Pilot</h2><p class="small muted">With <b>${mixName(policy)}</b>${DOT}the pilot runs in each of ${S.RUNS.toLocaleString("en-US")} simulated futures, then production for 36 months<span class="noprint">${DOT}<button type="button" class="linkbtn" data-eqtab="math" data-to="pilotMath">How we got this</button></span></p></div>` + assumeMark() +
      `<div class="cells">` +
      `<div class="cell"><p class="muted">This round: the pilot</p><p class="big num">Up to ${ends(pp.spend.p90)}</p><p class="small">Likely ${money(pp.spend.p50)}${DOT}${pl.weeks} weeks${DOT}${Math.round(result.pilot.outcomes).toLocaleString("en-US")} outcomes with real users</p><div class="dl">${delta(pp.spend.p90, pb && pb.spend.p90, "money", "down")}</div></div>` +
      `<div class="cell"><p class="muted">Gate 2 goes ahead</p><p class="big num">${per100(pp.passChance)}</p><p class="small">futures, where the plan re-forecast at the pilot's numbers stays at $0 or more</p><div class="dl">${shareDelta(pp.passChance, pb && pb.passChance)}</div></div>` +
      `<div class="cell"><p class="muted">The plan over 36 months</p><p class="big num">Likely ${money(p.net.p50)}</p><p class="small">If it goes straight to production${DOT}<span style="white-space:nowrap">${ends(st.net.p10)} to ${ends(st.net.p90)}</span></p><div class="dl">${delta(p.net.p50, pbp && pbp.net.p50, "money", "up")}</div></div>` +
      `<div class="cell"><p class="muted">Low end, pilot first</p><p class="big num">${ends(fi.net.p10)}</p><p class="small">10 in 100 futures do worse over the same 36 months, the pilot included${DOT}straight to production: <span style="white-space:nowrap">${ends(st.net.p10)}</span></p><div class="dl">${delta(fi.net.p10, pb && pb.first.net.p10, "money", "up")}</div></div>` +
      `</div>` +
      `<div class="truths" id="truths" tabindex="-1"><h3>What the pilot has to show for gate 2</h3><ul>${pilotBarItems(pp).join("")}</ul></div>` +
      `<p class="small muted">One term at a time, the others at the plan. Together they make one test: the plan, re-forecast at the pilot's numbers, stays at $0 or more.</p>` +
      pilotValueHTML(pp) + pilotTestsHTML() +
      pilotLenHTML() +
      `<div class="pilotact noprint"><button type="button" class="btn primary" data-pact="sample">Run the pilot: load the sample results</button><button type="button" class="btn" data-pact="file">Load your pilot file</button><span class="small muted">Measured numbers move the plan to gate 2.</span></div>`;
  }

  // ---------- what the pilot buys: less risk of loss, and a sharper forecast ----------
  // Less risk of loss works like insurance: the pilot and going live later are paid in every future, and losses
  // avoided pay out only where the plan was wrong. A sharper forecast: the plan's guesses replaced by measured
  // numbers, so the ranges a decision rests on narrow (Sim: pilot.sharp, gate 2 as it would be if the pilot read
  // the plan's own numbers).
  function coverTable(pp) {
    const c = pp.cover, pl = result.pilot.plan;
    const row = (n, note, v, strong) => `<tr${strong ? ' style="background:var(--tint)"' : ""}><th scope="row" style="font-weight:${strong ? 600 : 500}">${n}${note ? `<br><span class="small muted" style="font-weight:400">${note}</span>` : ""}</th><td class="num${strong ? " strong" : ""}">${signed(c[v], money)}</td></tr>`;
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl wrap1"><thead><tr><th scope="col">On average, per future</th><th scope="col" class="num">Net value</th></tr></thead><tbody>` +
      row("The pilot", "Team, platform and AI use, less the value of its outcomes. Paid in every future", "pilot") +
      row(`Going live ${wkN(pl.weeks)} later`, "Production weeks pushed past month 36. Paid in every future that goes ahead", "wait") +
      row("Losses avoided", "Plans the pilot stops that would have lost money", "avoided") +
      row("Value given up", "Plans the pilot stops that would have made money", "givenUp") +
      row("Pilot first, against straight to production", "", "total", true) + `</tbody></table></div>`;
  }
  function coverNote(pp) {
    const fi = pp.first.net, st = pp.straight.net;
    return `The pilot and going live later are paid in every future, like a premium. Losses avoided pay out only where the plan was wrong. ` +
      (fi.p10 > st.p10 ? `So the likely value can fall while the low end rises: 10 in 100 futures ${lowTxt(fi.p10)} pilot first. Straight to production, they ${lowTxt(st.p10)}.` : "Here the low end does not rise, so the pilot buys little cover.");
  }
  const narText = (n) => (n >= 0.005 ? `${Math.round(n * 100)}% narrower` : n <= -0.005 ? `${Math.round(-n * 100)}% wider` : "About the same");
  const spanOf = (r) => r.p90 - r.p10, narrowOf = (b, a) => (spanOf(b) > 0 ? 1 - spanOf(a) / spanOf(b) : 0);
  function sharpRows() {
    const sh = result.pilot.sharp, b = sh.before, a = sh.after, mr = (r) => `${ends(r.p10)} to ${ends(r.p90)}`;
    return [
      { key: "per", name: "Each outcome nets", today: `${dollars(b.perOut.p10)} to ${dollars(b.perOut.p90)}`, wide: dollars(spanOf(a.perOut)), n: narrowOf(b.perOut, a.perOut) },
      { key: "m12", name: "Net value by month 12", today: mr(b.by12), wide: money(spanOf(a.by12)), n: narrowOf(b.by12, a.by12) },
      { key: "m24", name: "Net value by month 24", today: mr(b.by24), wide: money(spanOf(a.by24)), n: narrowOf(b.by24, a.by24) },
      { key: "net", name: "Net value over 36 months", today: mr(b.net), wide: money(spanOf(a.net)), n: narrowOf(b.net, a.net) },
      { key: "y1", name: "Year-1 spend", today: mr(b.y1), wide: money(spanOf(a.y1)), n: narrowOf(b.y1, a.y1) },
    ];
  }
  function sharpTable(rows = sharpRows()) {
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl wrap1"><thead><tr><th scope="col">What you forecast</th><th scope="col" class="num">Today, 80 in 100 futures</th><th scope="col" class="num">After the pilot</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><th scope="row" style="font-weight:500">${r.name}</th><td class="num">${r.today}</td><td class="num"><b>${narText(r.n)}</b><br><span class="small muted">${r.wide} wide</span></td></tr>`).join("") + `</tbody></table></div>`;
  }
  function sharpNote(rows = sharpRows()) {
    const per = rows.find((r) => r.key === "per"), most = rows.every((r) => r.n <= per.n + 1e-9);
    return `After the pilot: the range gate 2 would show if the pilot reads your plan's numbers. A reading above or below the plan moves each range, at about the same width.` +
      (most ? " Each outcome narrows most, because the pilot measures its terms directly. Totals and months also rest on adoption and its ramp, which only production shows." : "");
  }
  function pilotValueHTML(pp) {
    return `<h3 class="mt" id="pilotBuys" tabindex="-1">What the pilot buys</h3><div class="buys">` +
      `<div class="buy"><h4>Less risk of loss</h4><p class="small">${pilotBuysText(pp)}</p>${coverTable(pp)}<p class="small muted">${coverNote(pp)}</p></div>` +
      `<div class="buy"><h4>A sharper forecast</h4><p class="small">The pilot replaces the plan's guesses with measured numbers, so you commit to how much value comes, and when, from narrower ranges.</p>${sharpTable()}<p class="small muted">${sharpNote()}</p></div></div>`;
  }
  // ---------- what the pilot tests, and when you would find out without it ----------
  // One row per input: the plan's guess, the range after the pilot (read at the plan's numbers), how the pilot measures
  // it, and the first point that tests it if the plan goes straight to production. Until then the plan's number runs
  // in production as if it were true.
  function testRows() {
    const sh = result.pilot.sharp, b = sh.before.terms, a = sh.after.terms, p = result.policies[policy], d3 = p.dates[0];
    const off = !!(inputs.off && inputs.off.gateRule), val = isValueRule(), g3 = `Gate 3, month ${d3}`;
    const later = (t) => (off ? "No gate: units go live on the dates" : t), noGate = "No gate tests it under today's rule";
    const eq = later(`${g3}, in the equation`), usd = (r) => `${dollars(r.p10)} to ${dollars(r.p90)}`, pc = (r) => `${pct1(r.p10)} to ${pct1(r.p90)}`;
    const rows = [
      { name: "Value of a correct outcome", who: "Business", today: usd(b.V), after: usd(a.V), how: `A time study against the baseline, within ${pm(sh.err.V)}`, later: val ? eq : later(noGate) },
      { name: "Success rate", who: "Developers", today: pc(b.a), after: pc(a.a), how: `${sh.evalN.toLocaleString("en-US")} checked outcomes on real work (the plan rests on ${Math.round(sh.planEvalN).toLocaleString("en-US")} evaluation cases)`, later: val ? eq : later(`${g3}, the ${pctV(inputs.ruleSuccess)} target`) },
      { name: "AI spend per outcome", who: "Developers", today: usd(b.c), after: usd(a.c), how: "Agent steps and tokens from telemetry, priced from the bill", later: "Month 1, at the first monthly refresh" },
      { name: S.catchOf(inputs) > 0 ? "Cost of a wrong outcome that gets past review" : "Cost of a wrong outcome", who: "Business", today: usd(b.M), after: usd(a.M), how: `Wrong outcomes costed from rework, within ${pm(sh.err.M)}`, later: val ? eq : later(noGate) },
      { name: "Review cost per outcome", who: "End users", today: usd(b.H), after: usd(a.H), how: `Review logs, within ${pm(sh.err.H)}`, later: val ? eq : later(noGate) },
      { name: "Runaways", who: "IT", today: "Not seen yet", after: "Each one at pilot scale", how: "Every runaway and how fast it stops", later: later(`From month 1 in production. ${g3} needs none above ${money(inputs.ruleRunaway)}`) },
      { name: "Adoption ceiling", who: "Business", today: `${pctText(b.ceil.p10)} to ${pctText(b.ceil.p90)}`, after: "Unchanged", how: "Not tested: the pilot runs a set volume of work", later: later(useOn() ? `${g3}, the use test` : "No gate tests it") },
      { name: "Adoption ramp, usage creep, price moves", who: "FinOps for AI lead", today: "Plan ranges", after: "Unchanged", how: "Not tested: they show over months", later: "Production, at each monthly refresh" },
    ];
    return rows;
  }
  function pilotTestsHTML() {
    const rows = testRows();
    return `<h3 class="mt" id="pilotTests" tabindex="-1">What the pilot tests, and when you would find out without it</h3>` +
      `<p class="small muted lead">Without a pilot, each of the plan's numbers goes into production as if it were true, until the point in the last column tests it. ${isValueRule() ? "Your rule tests the equation at gate 3, so value, misses and review get tested there." : "Today's rule tests cost and quality, so no gate tests value, misses or review."}</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight rtbl wrap1"><thead><tr><th scope="col">The plan's number</th><th scope="col" class="num">Today, 80 in 100 futures</th><th scope="col" class="num">After the pilot</th><th scope="col">How the pilot measures it</th><th scope="col">Without the pilot, first tested</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><th scope="row" style="font-weight:500">${r.name}<br>${whoChip(r.who)}</th><td class="num">${r.today}</td><td class="num">${r.after}</td><td class="small">${r.how}</td><td class="small" style="white-space:normal">${r.later}</td></tr>`).join("") +
      `</tbody></table></div><p class="small muted">After the pilot: the range gate 2 would show if the pilot reads your plan's numbers.</p>`;
  }
  // the same plan with a shorter or longer pilot: what it costs, how well it calls the plan, what waiting costs
  function pilotLenHTML() {
    const L = result.pilot && result.pilot.lengths;
    if (!L) return "";
    const row = (x) => `<tr${x.now ? ' style="background:var(--tint)"' : ""}><th scope="row" style="font-weight:500">${x.weeks} weeks${x.now ? `<br><span class="small muted" style="font-weight:400">Your plan</span>` : ""}</th>` +
      `<td class="num">${money(x.cost)}</td><td class="num">${per100(x.pass)}</td><td class="num">${per100(x.stopWin + x.passLose)}</td><td class="num">${money(x.wait)}</td><td class="num strong">${money(x.first)}</td><td class="num">${money(x.low)}</td></tr>`;
    return `<h3 class="mt" id="pilotLen" tabindex="-1">A shorter or longer pilot</h3><p class="small muted lead">The same plan under ${mixName(policy)}. A longer pilot checks more outcomes and measures value more closely. It also costs more team weeks and starts production later.</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight rtbl"><thead><tr><th scope="col">Pilot</th><th scope="col" class="num">Pilot cost, likely</th><th scope="col" class="num">Says go</th><th scope="col" class="num">Wrong calls</th><th scope="col" class="num">Waiting costs, likely</th><th scope="col" class="num">Pilot first, likely</th><th scope="col" class="num">Low end</th></tr></thead><tbody>${L.map(row).join("")}</tbody></table></div>` +
      `<p class="small muted">Wrong calls: plans the pilot stops that would have made money, plus plans it lets through that still lose money. Waiting costs: the value of the production weeks the pilot pushes past month 36, in the futures that go ahead. Pilot first: net value over the same 36 months, the pilot included. <button type="button" class="linkbtn small noprint" data-why="dates">Change the pilot length</button></p>`;
  }
  // what has to stay true for the likely result to hold, one term at a time
  function truthItems() {
    const be = [];
    if (result.breakEvenValue !== null) {
      const v = result.breakEvenValue;
      const rb = shareFor(v, inputs);
      const rNote = !Number.isFinite(rb) ? "" : rb > 1 ? ". Realized share alone cannot get there with wage, time, AI share and new value held"
        : rb <= 0 ? ". New value alone covers it" : `. That needs a realized share of <b>${Math.round(rb * 100)}%</b> or more (now ${pctV(inputs.realizedShare)}), other parts of V held`;
      be.push(`<li><span>Value of a correct outcome ${v <= inputs.valueLikely ? "stays above" : "reaches"} <b>${dollars(v)}</b> (likely ${dollars(inputs.valueLikely)})${rNote}</span><span class="who who-business">Business</span>${tag(inputs.hist || (pilotRead() && pilotRead().V !== null) ? "Your data" : "Estimate")}</li>`);
    }
    if (result.breakEvenMiss !== null && inputs.missLikely > 0) {
      const m = result.breakEvenMiss;
      be.push(`<li><span>${mWrong()} costs ${m >= inputs.missLikely ? "less than" : "must fall below"} <b>$${m.toFixed(0)}</b> (likely $${inputs.missLikely.toFixed(0)})</span><span class="who who-business">Business</span>${tag(inputs.hist || (pilotRead() && pilotRead().M !== null) ? "Your data" : "Estimate")}</li>`);
    }
    const sNow = modelSpec(inputs, inputs.tier).success, margin = sNow - inputs.ruleSuccess;
    if (isValueRule()) {
      const po = result.perOutcome;
      be.push(`<li><span>Each outcome nets <b>$0 or more</b> after its AI spend for ${inputs.ruleWeeks} weeks before each gate, with value measured ${errText(inputs.measErr)}. At today's numbers it nets ${dollars(po.net)}. ${beSuccessText(po, sNow)}</span><span class="who who-business">Business</span>${tag("Estimate")}</li>`);
    } else be.push(`<li><span>Success rate holds at <b>${pctV(inputs.ruleSuccess)}</b> or more for ${inputs.ruleWeeks} weeks before each gate (evaluations show ${pctV(sNow)}, ${margin >= 0 ? `${Math.round(margin * 100)} ${Math.round(margin * 100) === 1 ? "point" : "points"} of room, ${margin95(result.successBand)} margin of error` : "below the target"})</span><span class="who who-dev">Developers</span>${tag("Your data")}</li>`);
    if (result.noGain) {
      const g = Math.round(inputs.successGain * 100);
      be.push(`<li><span>Success rate rises up to <b>${g} ${g === 1 ? "point" : "points"}</b> in year 1, as assumed. With no rise, likely net value is <b>${money(result.noGain.net)}</b> and the chance of losing money ${odds(result.noGain.lossChance)}</span><span class="who who-dev">Developers</span>${tag("Default")}</li>`);
    }
    return be;
  }
  function renderDecision() {
    paintHead();
    if (stepNow() >= 2) { renderWalkDecision(); return; }
    if (gateNow() === 1 && result.pilot) { renderPilotDecision(); return; }
    const p = result.policies[policy], pb = prev ? prev.policies[prev.selected] : null;
    const g = gateLine(p.g3, p.g3never, "");
    const be = truthItems();
    const today = readings().map((r) => `<span class="todayitem"><span class="chip ${r.cls}">${r.label}</span> ${r.name}</span>`).join("");
    const pc = pilotCheck();
    const pilotLine = `<div class="pilotres"><span class="small strong">Gate 1, the pilot</span><span class="chip ${pc.ok ? "pass" : "stop"}">${pc.ok ? "Passed" : "Did not pass"}</span>` +
      `<span class="small">${retest(pc)}${pc.run > inputs.ruleRunaway ? `, and runaways cost ${money(pc.run)}, above your ${money(inputs.ruleRunaway)} limit` : ""}. Measured: success ${pctText(pc.success)} on ${Math.round(pc.evalN)} cases, AI spend ${dollars(pc.cost)} per outcome (plan ${dollars(pc.plan)})${pc.run > 0 ? `, runaways ${money(pc.run)}` : ""}. ${readingsText() ? `${readingsText()}. Adoption at scale is still an estimate.` : "Value, misses and review are still estimates."}${pc.ok ? "" : " Stop here, or change the plan and run the pilot again."}</span>` +
      `<button type="button" class="linkbtn small noprint" data-pact="back">Back to gate 1</button></div>`;
    $("decision").innerHTML =
      `<div class="dhead"><h2>The decision at gate 2, Production</h2><p class="small muted">With <b>${mixName(policy)}</b>${DOT}ranges hold the middle 80 in 100 of ${S.RUNS.toLocaleString("en-US")} simulated futures<span class="noprint">${DOT}<button type="button" class="linkbtn" data-eqtab="math">How we got this</button></span></p></div>` + assumeMark() +
      `<div class="cells">` +
      `<div class="cell"><p class="muted">This round, to reach gate 3</p><p class="big num">Up to ${ends(p.round.p90)}</p><p class="small">Likely ${money(p.round.p50, 2)}${DOT}90 in 100 futures need less</p><div class="dl">${delta(p.round.p90, pb && pb.round.p90, "money", "down")}</div></div>` +
      `<div class="cell"><p class="muted">${togetherOf() ? "Gates 3 and 4 together: units 3 to 6" : "Gate 3, Expand: units 3 and 4"}</p><p class="big num">${g.big}</p><p class="small">${g.sub}${inputs.off && inputs.off.gateRule ? "" : `${DOT}decision date month ${p.dates[0]}: ready in ${of100(p.g3byDate)}`}</p><div class="dl">${delta(capM(p.g3.p50), pb ? capM(pb.g3.p50) : null, "month", "down")}</div></div>` +
      `<div class="cell"><p class="muted">Net value over 36 months</p><p class="big num">${ends(p.net.p10)} to ${ends(p.net.p90)}</p><p class="small">Likely ${money(p.net.p50)}${DOT}AI spend ${ends(p.spend.p10)} to ${ends(p.spend.p90)}</p><div class="dl">${delta(p.net.p50, pb && pb.net.p50, "money", "up")}</div></div>` +
      `<div class="cell" id="lossCell" tabindex="-1"><p class="muted">Chance of losing money</p><p class="big num">${oddsCap(p.lossChance)}</p><p class="small">Payback likely ${monthTxt(p.payback.p50)}${DOT}all-in AI spend per correct outcome likely ${dollars(p.cpo.p50)}</p><div class="dl">${delta(p.lossChance, pb && pb.lossChance, "odds", "down")}</div></div>` +
      `</div>` +
      pilotLine +
      `<div class="truths" id="truths" tabindex="-1"><h3>What has to be true</h3><ul>${be.join("")}</ul></div>` +
      `<div class="todayline"><span class="small strong">Today against your rule</span>${today}<span class="small muted">Details under Gate rule</span></div>` +
      `<p class="small muted mt">If you stop at gate 3: about ${money(p.round.p50, 2)} spent and ${money(p.roundValue, 2)} of value delivered by then.${hasStop() ? ` ${stopText(p, false)}` : ""}</p>` +
      `<div class="pilotact noprint">${walkButtons(1, false)}</div>` +
      `<p class="printonly small mt">${printEq()}</p>`;
  }
  function printEq() {
    const e = eqVals();
    return `How we got this, as 36-month averages: Net value = \u03A3 N [a\u00B7V ${MINUS} (1 ${MINUS} a)\u00B7M ${MINUS} H] ${MINUS} \u03A3 Spend = ${sig3(e.N)} outcomes \u00D7 [${pct1(e.a)} \u00D7 ${dollars(e.V)} ${MINUS} ${pct1(1 - e.a)} \u00D7 ${dollars(e.M)} ${MINUS} ${dollars(e.H)}] ${MINUS} ${m2(e.d.spend)} = ${m2(e.d.net)}. ` +
      `Spend = F + p \u00D7 max(0, \u03A3 N\u00B7u ${MINUS} U\u2080) = ${m2(e.d.F)} + ${dollars(e.pr)} per 1M tokens \u00D7 ${sig3(e.N)} \u00D7 ${sig3(e.u)} tokens, with no included units (U\u2080 = 0). \u03A3 adds up every week and every outcome type. ${avgNote(e)}`;
  }

  // ---------- chart ----------
  const fmtK = (v) => { const s = v < 0 ? MINUS : "", a = Math.abs(v); return a >= 1000 ? `${s}$${(a / 1000).toFixed(a % 1000 === 0 ? 0 : 1)}M` : `${s}$${Math.round(a)}k`; };
  function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9)))); for (const m of [1, 1.5, 2, 2.5, 3, 5, 7.5, 10]) if (m * p >= raw) return m * p; return 10 * p; }
  let chartGeom = null;
  function renderChart() {
    const host = $("chart");
    const W = Math.max(320, Math.floor(host.clientWidth || 700)), H = 280;
    const mg = { t: 24, r: 14, b: 34, l: 58 };
    const months = result.months, cum = chartMode === "cum", p = result.policies[policy];
    const vals = [];
    for (const r of months) cum ? vals.push(r.cum.p10, r.cum.p90) : vals.push(r.spend.p10, r.spend.p90, r.value.p10, r.value.p90);
    if (!cum) vals.push(inputs.budgetY1 / 12);
    let ymax = Math.max(...vals) / 1e3, ymin = Math.min(0, ...vals) / 1e3;
    const step = niceStep((ymax - ymin) / 4);
    ymax = Math.ceil(ymax / step) * step; ymin = Math.floor(ymin / step) * step;
    if (ymax <= ymin) ymax = ymin + step;
    const pw = W - mg.l - mg.r, ph = H - mg.t - mg.b;
    const x = (mo) => mg.l + ((mo - 1) / 35) * pw, y = (v) => mg.t + ((ymax - v) / (ymax - ymin)) * ph, f = (n) => n.toFixed(1);
    const band = (key) => months.map((r) => `${f(x(r.month))},${f(y(r[key].p90 / 1e3))}`).concat(months.slice().reverse().map((r) => `${f(x(r.month))},${f(y(r[key].p10 / 1e3))}`)).join(" ");
    const line = (key) => months.map((r) => `${f(x(r.month))},${f(y(r[key].p50 / 1e3))}`).join(" ");
    const m18 = months[17], m36 = months[35];
    const summary = cum
      ? `Likely cumulative net value turns positive in ${monthTxt(p.payback.p50)} and reaches ${money(m36.cum.p50)} by month 36 (80 in 100 futures: ${ends(m36.cum.p10)} to ${ends(m36.cum.p90)}).`
      : `By month 18 the likely month costs ${money(m18.spend.p50)} in AI spend and returns ${money(m18.value.p50)} in value. Spend is narrow; value is the wide band, so value is the bet.`;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${summary} The monthly figures table below lists every month.">`;
    for (let v = ymin, i = 0; v <= ymax + 1e-9 && i < 20; v += step, i++) {
      const vv = Math.round(v * 1000) / 1000;
      s += `<line class="${vv === 0 ? "zero" : "grid"}" x1="${mg.l}" x2="${W - mg.r}" y1="${f(y(vv))}" y2="${f(y(vv))}"/>`;
      s += `<text class="tick" x="${mg.l - 8}" y="${f(y(vv) + 4)}" text-anchor="end">${fmtK(vv)}</text>`;
    }
    for (const t of [1, 6, 12, 18, 24, 30, 36]) s += `<text class="tick" x="${f(x(t))}" y="${H - mg.b + 16}" text-anchor="middle">${t}</text>`;
    s += `<text class="tick" x="${W - mg.r}" y="${H - 3}" text-anchor="end">Month</text>`;
    const gates = [["Gate 3", p.g3], ["Gate 4", p.g4]];
    let lastX = -999;
    for (const [l, g] of gates) {
      if (g.p50 > 36) continue;
      if (g.p90 <= 36 && g.p90 > g.p10) s += `<rect class="gateband" x="${f(x(g.p10))}" y="${mg.t}" width="${f(x(g.p90) - x(g.p10))}" height="${ph}"/>`;
      const gx = x(g.p50), anchor = gx - lastX < 70 ? "start" : "middle";
      s += `<line class="gate" x1="${f(gx)}" x2="${f(gx)}" y1="${mg.t}" y2="${H - mg.b}"/>`;
      s += `<text class="tick" x="${f(anchor === "start" ? gx + 4 : gx)}" y="${mg.t - 8}" text-anchor="${anchor}">${l}</text>`;
      lastX = gx;
    }
    if (inputs.hist) { const tx = x(Math.min(36, Math.max(1, inputs.hist.H * 12 / 52))); s += `<line class="todayln" x1="${f(tx)}" x2="${f(tx)}" y1="${mg.t}" y2="${H - mg.b}"/><text class="tick" x="${f(tx + 4)}" y="${mg.t + 10}" text-anchor="start">Today</text>`; }
    if (!cum) s += `<text class="flabel" x="${f(x(2))}" y="${f(Math.max(mg.t + 12, y(months[1].spend.p90 / 1e3) - 8))}" text-anchor="middle">Build</text>`;
    if (cum) {
      s += `<polygon class="band-net" points="${band("cum")}"/><polyline class="med-net" points="${line("cum")}"/>`;
    } else {
      s += `<polygon class="band-value" points="${band("value")}"/><polygon class="band-spend" points="${band("spend")}"/>`;
      s += `<polyline class="med-value" points="${line("value")}"/><polyline class="med-spend" points="${line("spend")}"/>`;
      const by = f(y(inputs.budgetY1 / 12 / 1e3));
      s += `<line class="budget" x1="${f(x(1))}" x2="${f(x(12))}" y1="${by}" y2="${by}"/>`;
    }
    s += `<line id="guide" class="guide" x1="-20" x2="-20" y1="${mg.t}" y2="${H - mg.b}"/>`;
    s += `<rect id="hit" class="hit" x="${mg.l}" y="${mg.t}" width="${pw}" height="${ph}"/></svg><div class="tip" id="tip" hidden></div>`;
    host.innerHTML = s;
    chartGeom = { W, mg, pw, x };
    $("chartTitle").textContent = cum ? "Cumulative net value" : "Monthly AI spend and value";
    $("chartSummary").textContent = summary;
    $("legend").innerHTML = cum
      ? `<span><i class="ln"></i>Cumulative net value, likely, with the 80 in 100 range</span><span>Dashed: likely month of gate 3 (Expand) and gate 4 (Scale); shaded: 80 in 100 futures</span>`
      : `<span><i class="ls"></i>AI spend</span><span><i class="lv"></i>Value, net of wrong outcomes and review</span><span><i class="lb"></i>Year-1 budget, monthly average</span><span>Dashed: likely month of gate 3 (Expand) and gate 4 (Scale); shaded: 80 in 100 futures</span>`;
    const hit = $("hit");
    hit.addEventListener("pointermove", onHover);
    hit.addEventListener("pointerleave", () => { $("tip").hidden = true; $("guide").setAttribute("x1", "-20"); $("guide").setAttribute("x2", "-20"); });
  }
  function onHover(e) {
    if (!chartGeom || !result) return;
    const box = $("chart").querySelector("svg").getBoundingClientRect();
    const mo = Math.min(36, Math.max(1, Math.round(((e.clientX - box.left - chartGeom.mg.l) / chartGeom.pw) * 35) + 1));
    const row = result.months[mo - 1], gx = chartGeom.x(mo).toFixed(1);
    $("guide").setAttribute("x1", gx); $("guide").setAttribute("x2", gx);
    const tip = $("tip");
    tip.innerHTML = chartMode === "cum"
      ? `<p class="strong">Month ${row.month}</p><p>Cumulative net value ${money(row.cum.p50)} (80 in 100: ${ends(row.cum.p10)} to ${ends(row.cum.p90)})</p>`
      : `<p class="strong">Month ${row.month}</p><p>AI spend ${money(row.spend.p50)} (80 in 100: ${ends(row.spend.p10)} to ${ends(row.spend.p90)})</p><p>Value ${money(row.value.p50)} (80 in 100: ${ends(row.value.p10)} to ${ends(row.value.p90)})</p>`;
    tip.hidden = false;
    const left = chartGeom.x(mo) + 14, tw = tip.offsetWidth;
    tip.style.insetInlineStart = `${left + tw > chartGeom.W ? chartGeom.x(mo) - tw - 14 : left}px`;
    tip.style.insetBlockStart = `${chartGeom.mg.t + 6}px`;
  }
  $("chartMode").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (!b || !result) return;
    chartMode = b.dataset.mode;
    document.querySelectorAll("#chartMode button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderChart();
  });
  function renderTable() {
    $("monthRows").innerHTML = result.months.map((m) =>
      `<tr><td>${m.month}</td><td class="num">${money(m.spend.p50)}</td><td class="num">${ends(m.spend.p10)} to ${ends(m.spend.p90)}</td>` +
      `<td class="num">${money(m.value.p50)}</td><td class="num">${ends(m.value.p10)} to ${ends(m.value.p90)}</td><td class="num">${money(m.cum.p50)}</td></tr>`).join("");
  }

  // ---------- what Control and Optimize add: the four policy sets side by side ----------
  const policyCost = (i) => [`No extra cost`, `Costs ${needCost(1)}`, `Costs ${needCost(2)}`, `Costs ${needCost(1)} and ${needCost(2)}`][i];
  function renderPolicies() {
    const all = result.policies.flatMap((x) => [x.net.p10, x.net.p90]);
    const lo = Math.min(0, ...all), hi = Math.max(...all), pos = (v) => ((v - lo) / (hi - lo)) * 100;
    $("policies").innerHTML = result.policies.map((r, i) => {
      const pol = POLICIES[i], on = policy === pol.id;
      const label = `${pol.name}: ${pol.levers}. ${policyCost(i)}. Net value ${ends(r.net.p10)} to ${ends(r.net.p90)}, likely ${money(r.net.p50)}, ${odds(r.lossChance)} chance of losing money, gate 3 ${monthTxt(r.g3.p50)}`;
      return `<button type="button" class="pol${on ? " on" : ""}" data-policy="${pol.id}" aria-pressed="${on}" aria-label="${label}">` +
        `<span class="prow"><span class="strong">${pol.name}</span><span class="small num">${oddsCap(r.lossChance)} chance of a loss</span></span>` +
        `<span class="muted small block">${pol.levers}. ${policyCost(i)}.</span>` +
        `<span class="pbar" aria-hidden="true"><span class="pzero" style="inset-inline-start:${pos(0)}%"></span>` +
        `<span class="prange" style="inset-inline-start:${pos(r.net.p10)}%;width:${pos(r.net.p90) - pos(r.net.p10)}%"></span>` +
        `<span class="pmed" style="inset-inline-start:${pos(r.net.p50)}%"></span></span>` +
        `<span class="small num block">${ends(r.net.p10)} to ${ends(r.net.p90)}${DOT}likely ${money(r.net.p50)}${DOT}gate 3 ${monthTxt(r.g3.p50)}</span>` +
        (gateNow() === 1 && result.pilot ? (() => { const q = result.pilot.policies[i]; return `<span class="small num block">Pilot first: ${ends(q.first.net.p10)} to ${ends(q.first.net.p90)}${DOT}gate 2 goes ahead in ${per100(q.passChance)}</span>`; })() : "") + `</button>`;
    }).join("");
    const R = result.policies, d = (k) => R[k].net.p50 - R[0].net.p50;
    $("polsum").innerHTML = `On its own, Control ${addsText(d(1))} and Optimize ${addsText(d(2))}. Together they ${addsText(d(3)).replace(/^adds/, "add").replace(/^lowers/, "lower")}.`;
    $("polhelp").innerHTML = `<p class="small strong">Where Microsoft helps</p><ul class="small mshlist">${NEEDS.map((n) => `<li><b>${n.name}:</b> ${n.short}.</li>`).join("")}</ul>`;
  }

  // ---------- funding gates tab ----------
  // The rule for gates 3 and 4 tests cost and quality (the default) or the equation per outcome.
  const isValueRule = (i = inputs) => i.ruleMode === "value";
  const pm = (x) => `\u00B1${Math.round(x * 100)}%`;
  const errText = (x) => (x > 0 ? `within ${pm(x)}` : "exactly");
  const stopMonthOf = (i = inputs) => (Number.isFinite(i.stopMonth) ? i.stopMonth : 36);
  const hasStop = (i = inputs) => stopMonthOf(i) < 36;
  const ruleRowName = (x) => (x.mode === "dates" ? "Plan dates, no rule" : x.mode === "value" ? `The equation, value measured ${errText(x.err)}` : "Cost and quality (today's rule)");
  const ruleCell = (x) => (x.mode === "dates" ? "Plan dates, no rule" : x.mode === "value" ? `The equation, value ${x.err > 0 ? pm(x.err) : "exact"}` : "Today's rule: cost and quality");
  const ruleShort = (i) => `${i.off && i.off.gateRule ? "Plan dates" : isValueRule(i) ? `The equation, ${errText(Number.isFinite(i.measErr) ? i.measErr : 0.1)}` : "Cost and quality"}${hasStop(i) ? `; stop at month ${i.stopMonth}` : ""}`;
  // the use test in the gate rule: outcomes a week against the plan's, for the units live (0 = no test)
  const useOn = (i = inputs) => Number.isFinite(i.ruleUse) && i.ruleUse > 0;
  function ruleText() {
    const head = `For ${inputs.ruleWeeks} weeks in a row: spend per outcome within ${pctText(inputs.ruleTolerance)} of the forecast finance approved`, use = useOn() ? `, outcomes a week at ${pctText(inputs.ruleUse)} or more of plan` : "";
    return isValueRule()
      ? `${head}, each outcome nets $0 or more after its AI spend, with value measured ${errText(inputs.measErr)}${use}, and no runaway above ${money(inputs.ruleRunaway)}.`
      : `${head}, a success rate of ${pctV(inputs.ruleSuccess)} or more${use} and no runaway above ${money(inputs.ruleRunaway)}.`;
  }
  const beSuccessText = (po, sNow) => (po.breakEvenSuccess > S.A_MAX ? "No success rate breaks even at today's numbers."
    : `Break-even needs a success rate of ${pct1(po.breakEvenSuccess)} (evaluations show ${pctV(sNow)}).`);
  function stopText(p, card) {
    const m = stopMonthOf();
    if (!(p.stopChance > 0)) return `No future reaches your month ${m} stop: gate 3 opens before then in all of them.`;
    return card ? `Stops at month ${m} in ${of100(p.stopChance)} futures, after about ${money(p.stopSpend, 2)} spent.`
      : `Your stop rule ends the plan at month ${m} in ${of100(p.stopChance)} futures, after about ${money(p.stopSpend, 2)} spent.`;
  }
  let pendingFocus = null;
  // the brake: with forecast learning and the gate rule on, finance re-approves an overrun only while each outcome still pays
  function brakeOn() { return !(inputs.off && (inputs.off.forecastLearning || inputs.off.gateRule)); }
  function brakeText() { return "Finance re-approves only while each outcome still pays at the new forecast. Otherwise it holds the forecast, and the next gate waits."; }
  function readings() {
    const p = result.policies[policy], s = modelSpec(inputs, inputs.tier);
    const ratio = result.unitCost / result.planUnitCost - 1, tol = inputs.ruleTolerance;
    const learnOff = inputs.off && inputs.off.forecastLearning;
    const rows = [];
    if (!inputs.pilotActuals) rows.push({ cls: "none", label: "Not yet", name: "Spend per outcome", text: `Approved forecast ${dollars(result.planUnitCost)} per outcome. Run the pilot to compare.` });
    else {
      const two = `Against the approved forecast ${signed(ratio, pct1)}; against last month's forecast ${signed(ratio, pct1)}; drift since approval ${signed(ratio, pct1)}.`;
      if (ratio <= tol) rows.push({ cls: "pass", label: "Pass", name: "Spend per outcome", text: `${dollars(result.unitCost)} per outcome. ${two} Inside your ${pctText(tol)} band.` });
      else if (brakeOn() && result.perOutcome.net < 0) rows.push({ cls: "stop", label: "Stop", name: "Spend per outcome", text: `${dollars(result.unitCost)} per outcome. ${two} Above your ${pctText(tol)} band, and each outcome loses about ${dollars(-result.perOutcome.net)} at this spend. Finance holds the forecast, so the count cannot start until spend per outcome comes down.` });
      else if (!learnOff) rows.push({ cls: "watch", label: "Watch", name: "Spend per outcome", text: `${dollars(result.unitCost)} per outcome. ${two} Above your ${pctText(tol)} band, so finance re-approves the forecast at the next refresh and the count restarts.` });
      else rows.push({ cls: "stop", label: "Stop", name: "Spend per outcome", text: `${dollars(result.unitCost)} per outcome, ${signed(ratio, pct1)} against a forecast that is never re-approved. The rule cannot be met until steps or tokens come down.` });
    }
    const m = s.success - inputs.ruleSuccess, err = 1.96 * result.successBand;
    if (isValueRule()) {
      const po = result.perOutcome, e = inputs.measErr * po.success * inputs.valueLikely;
      const base = `${dollars(po.net)} per outcome at today's numbers: success ${pctV(po.success)}, AI spend ${dollars(po.cost)}, review ${dollars(po.review)}.`;
      const errNote = inputs.measErr > 0 ? ` A typical ${pm(inputs.measErr)} error on value moves it by about ${dollars(e)}.` : " Value is measured exactly in this setting.";
      if (po.net < 0) rows.push({ cls: "stop", label: "Stop", name: "Net per outcome", text: `${base} ${beSuccessText(po, po.success)}` });
      else if (po.net < e) rows.push({ cls: "watch", label: "Watch", name: "Net per outcome", text: `${base}${errNote} Some futures will read below $0.` });
      else rows.push({ cls: "pass", label: "Pass", name: "Net per outcome", text: `${base}${errNote}` });
    } else if (m < 0) rows.push({ cls: "stop", label: "Stop", name: "Success rate", text: `${pctText(s.success)} is below your ${pctV(inputs.ruleSuccess)} target.` });
    else if (m < err) rows.push({ cls: "watch", label: "Watch", name: "Success rate", text: `${pctText(s.success)} clears ${pctV(inputs.ruleSuccess)} by ${Math.round(m * 100)} ${Math.round(m * 100) === 1 ? "point" : "points"}, inside the ${margin95(result.successBand)} margin of error from ${Math.round(s.evalN)} evaluation cases.` });
    else rows.push({ cls: "pass", label: "Pass", name: "Success rate", text: `${pctText(s.success)} clears ${pctV(inputs.ruleSuccess)} by more than the margin of error.` });
    const typ = onBit(1) ? result.runaway.caps : result.runaway.alerts2;
    if (!onBit(1) && typ > inputs.ruleRunaway) rows.push({ cls: "watch", label: "Watch", name: "Runaways", text: `With alerts only, a typical runaway costs about ${money(typ)}, above your ${money(inputs.ruleRunaway)} limit, so each one restarts the count.` });
    else rows.push({ cls: "pass", label: "Pass", name: "Runaways", text: `${inputs.pilotActuals && lastBridge ? `Runaway cost in the actuals ${full(lastBridge.parts[4][1])}. ` : ""}A typical runaway costs about ${money(typ)} with ${policy === 0 ? "alerts only" : "caps and owners"}, inside your ${money(inputs.ruleRunaway)} limit.` });
    return rows;
  }
  function gateCard(n, name, units, g, by, byLabel, never, spentLabel, extra) {
    const line = g.p50 > 36 ? "Not by month 36" : `Month ${g.p50}`;
    const sub = g.p50 > 36 ? `${per100(1 - never)} futures meet the rule in time` : g.p90 <= 36 ? `80 in 100 futures: month ${g.p10} to ${g.p90}` : `80 in 100 futures: month ${g.p10} or later${DOT}${per100(never)} never meet the rule`;
    return `<div class="gatecard"><p class="muted">Gate ${n}, ${name}: release rollout units ${units}</p><p class="big num">${line}</p><p class="small">${sub}</p><p class="small mt">Released by ${byLabel} in ${of100(by)} futures.${spentLabel ? ` ${spentLabel}` : ""}</p>${extra ? `<p class="small">${extra}</p>` : ""}</div>`;
  }
  function renderGates() {
    const p = result.policies[policy];
    const ruleOff = inputs.off && inputs.off.gateRule;
    const rule = ruleOff
      ? `<p class="lead">Funding follows proof is switched off. Rollouts follow the decision dates, ${togetherOf() ? `month ${p.dates[0]} for gates 3 and 4 together` : `months ${p.dates[0]} and ${p.dates[1]}`}, whatever the readings say.</p>`
      : `<p class="lead">Your rule${isValueRule() ? " tests the equation" : ""}: release the next rollout at a monthly review${inputs.releaseAt === "proof" ? "" : `, from its decision date (${togetherOf() ? `month ${p.dates[0]}, gates 3 and 4 together` : `months ${p.dates[0]} and ${p.dates[1]}`}),`} once, for <b>${inputs.ruleWeeks} weeks in a row</b>, spend per outcome stays within <b>${pctText(inputs.ruleTolerance)}</b> of the forecast finance approved, ${isValueRule() ? `each outcome nets <b>$0 or more</b> after its AI spend, with value measured <b>${errText(inputs.measErr)}</b>,` : `success rate is <b>${pctV(inputs.ruleSuccess)}</b> or more,`}${useOn() ? ` outcomes a week reach <b>${pctText(inputs.ruleUse)}</b> or more of plan,` : ""} and no runaway costs more than <b>${money(inputs.ruleRunaway)}</b>. The monthly refresh can move the forecast, but a move beyond the band needs finance to re-approve it, and the count restarts. Likely re-approvals before gate 4: ${Math.round(p.reapprove.p50)} (80 in 100 futures: ${Math.round(p.reapprove.p10)} to ${Math.round(p.reapprove.p90)}).</p>`;
    const rd = readings().map((r) => `<li><span class="chip ${r.cls}">${r.label}</span><span class="small"><b>${r.name}.</b> ${r.text}</span></li>`).join("");
    const maxSwing = Math.max(...result.drivers.map((d) => Math.abs(d.swing)), 1);
    const meas = result.drivers.map((d) => {
      const [who, act] = MEASURE[d.key] || ["", ""];
      return `<li><div><div class="frow"><span>${d.name}</span>${tag(d.source)}</div></div>` +
        `<div><div class="dtrack" aria-hidden="true"><div class="dbar ${d.source === "Estimate" ? "est" : ""}" style="width:${(Math.abs(d.swing) / maxSwing) * 100}%"></div></div><span class="small num">${signed(d.swing, money)}</span></div>` +
        `<div class="small"><b>${who}</b>: ${act}</div></li>`;
    }).join("");
    $("tab-gates").innerHTML = rule +
      `<div class="gates" id="gateCards" tabindex="-1">${gateCard(3, "Expand", "3 and 4", p.g3, p.g3byDate, `the decision date, month ${p.dates[0]},`, p.g3never, `Spent by then: about ${money(p.round.p50, 2)}.`, hasStop() && !ruleOff ? stopText(p, true) : "")}${gateCard(4, "Scale", "5 and 6", p.g4, p.g4byDate, `the decision date, month ${p.dates[1]},`, p.g4never, "")}</div>` +
      `<h3>Today's reading against the rule</h3><ul class="checks">${rd}</ul>` +
      `<div class="noprint"><h3 id="rulesHead" tabindex="-1">Which rule should release units 3 to 6?</h3><p class="small muted lead">Each row runs your plan under ${mixName(policy)} with a different rule for gates 3 and 4. Today's rule tests cost and quality. Value never enters it, so it holds back the same futures whatever an outcome is worth. The equation rule tests value itself, so it is only as good as your value measurement: \u00B110% means the measured value is typically off by a tenth. Low end: 10 in 100 futures do worse.</p><div id="rulesBox">${rulesHTML()}</div>` +
      `<h3 id="relHead" tabindex="-1">Release from the decision date, or as soon as the rule holds?</h3><p class="small muted lead">Both run your plan under ${mixName(policy)} with the same rule. Holding units to the decision dates makes the plan predictable. Releasing them at the first review where the rule holds brings value in sooner.</p><div id="relBox">${releaseHTML()}</div>` +
      `<h3 id="stopHead" tabindex="-1">Go, hold or stop at gate 3</h3><p class="small muted lead">At the decision date, month ${p.dates[0]}, a plan still short of gate 3 can hold and be checked again each month, or stop at a later date. Stopping caps what a stalled plan spends. It also ends some futures that would have opened gate 3 later.</p><div id="stopBox">${stopHTML()}</div></div>` +
      `<div class="measurebox"><h3>Narrow the range before gate 3</h3><p class="small muted lead">How much net value moves between the low and high end of each input, who can measure it, due before the gate 3 decision date, month ${p.dates[0]}. Amber bars are workshop estimates.</p><ul class="measure">${meas}</ul><p class="small mt"><button type="button" class="linkbtn" data-assume="open">See every range, ranked, on Your numbers</button></p></div>`;
    // after a rule or stop button, keep keyboard focus on that section's heading
    if (pendingFocus && $(pendingFocus)) { $(pendingFocus).focus({ preventScroll: true }); pendingFocus = null; }
  }

  function rulesHTML() {
    if (!checks) return `<p class="muted">Testing each rule&hellip;</p>`;
    const rows = checks.rules.map((x) => {
      const r = x.res, act = x.inUse ? `<span class="small strong">In use</span>`
        : `<button type="button" class="btn small" data-act="rule" data-mode="${x.mode}"${x.err !== null ? ` data-err="${x.err}"` : ""} aria-label="Use it: ${ruleRowName(x)}">Use it</button>`;
      const fit = x.mode === "value" && Math.abs(x.err - 0.1) < 1e-9 ? `<span class="small muted block">Use once value is measured within \u00B110%</span>` : "";
      return `<tr${x.inUse ? ' style="background:var(--tint)"' : ""}><th scope="row" style="font-weight:500">${ruleCell(x)}${fit}</th><td class="num">${monthTxt(r.g3.p50)}</td>` +
        `<td class="num">${x.mode === "dates" ? "No rule" : per100(r.g3never)}</td><td class="num strong">${money(r.net.p50)}</td><td class="num">${ends(r.net.p10)}</td><td class="num">${per100(r.lossChance)}</td><td>${act}</td></tr>`;
    }).join("");
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl"><thead><tr><th scope="col">Rule for gates 3 and 4</th><th scope="col" class="num">Gate 3, likely</th><th scope="col" class="num">Never meet it</th>` +
      `<th scope="col" class="num">Net value, likely</th><th scope="col" class="num">Low end</th><th scope="col" class="num">Chance of a loss</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>${rows}</tbody></table></div>` + switchHTML();
  }
  // when to move from cost and quality to the equation: once value is measured within 10%
  function switchHTML() {
    const today = checks.rules.find((x) => x.mode === "proof"), at = (e) => checks.rules.find((x) => x.mode === "value" && Math.abs(x.err - e) < 1e-9);
    const e10 = at(0.1), e20 = at(0.2);
    if (!today || !e10 || !e20) return "";
    const d10 = e10.res.net.p50 - today.res.net.p50, d20 = e20.res.net.p50 - today.res.net.p50;
    const say = (d) => (d >= 0 ? `adds likely ${money(d)}` : `costs likely ${money(-d)}`);
    const po = result.perOutcome, strict = d10 > 0 && d20 > 0 && !isValueRule() && po && po.breakEvenSuccess < inputs.ruleSuccess - 0.03
      ? ` Here today's rule holds back futures that pay: its ${pctV(inputs.ruleSuccess)} success target sits well above the ${pct1(po.breakEvenSuccess)} at which an outcome breaks even. Check the target.` : "";
    return `<p class="small mt"><b>When to switch.</b> Keep cost and quality until a time study or an audit of real outcomes measures value within \u00B110%. Then move to the equation. In this plan, the equation measured within \u00B110% ${say(d10)} against today's rule. Within \u00B120%, it ${say(d20)}.${strict}</p>`;
  }
  function stopHTML() {
    if (!checks) return `<p class="muted">Testing the stop&hellip;</p>`;
    if (inputs.off && inputs.off.gateRule) return `<p class="small">With plan dates, gate 3 opens on its plan date, so a stop never applies.</p>`;
    const p = result.policies[policy], alt = checks.stopAlt, on = hasStop(), m = on ? stopMonthOf() : alt.month;
    const cols = [on ? alt.res : p, on ? p : alt.res];
    const stopped = (r) => (r.stopChance > 0 ? `${per100(r.stopChance)}<br><span class="small muted">about ${money(r.stopSpend, 2)} spent each</span>` : "None");
    const rows = [["Futures stopped", (r, k) => (k ? stopped(r) : "None")], ["Net value, likely", (r) => money(r.net.p50)], ["Low end", (r) => ends(r.net.p10)], ["Chance of a loss", (r) => per100(r.lossChance)]];
    const head = (k) => `<th scope="col" class="num"${(k === 1) === on ? ' style="background:var(--tint)"' : ""}>${k ? `Stop at month ${m}` : "No stop"}${(k === 1) === on ? `<br><span class="small muted" style="font-weight:400">In use</span>` : ""}</th>`;
    const body = rows.map(([label, f]) => `<tr><th scope="row" style="font-weight:500">${label}</th>${cols.map((r, k) => `<td class="num"${(k === 1) === on ? ' style="background:var(--tint)"' : ""}>${f(r, k)}</td>`).join("")}</tr>`).join("");
    const btn = on ? `<button type="button" class="btn small" data-act="stop" data-month="36">Remove the stop</button>` : `<button type="button" class="btn small" data-act="stop" data-month="${m}">Stop at month ${m}</button>`;
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl"><thead><tr><th scope="col">At gate 3</th>${head(0)}${head(1)}</tr></thead><tbody>${body}</tbody></table></div><p class="mt">${btn} <span class="small muted">Or set the month on the When each gate comes line.</span></p>`;
  }
  // the same plan with units released from the decision dates, and as soon as the rule holds
  function releaseHTML() {
    if (!checks) return `<p class="muted">Testing the release timing&hellip;</p>`;
    if (inputs.off && inputs.off.gateRule) return `<p class="small">With plan dates, units go live on the decision dates whatever the readings say.</p>`;
    const p = result.policies[policy], alt = checks.releaseAlt.res, early = inputs.releaseAt === "proof";
    const cols = early ? [alt, p] : [p, alt], now = early ? 1 : 0;
    const rows = [["Gate 3, likely", (r) => monthTxt(r.g3.p50)], ["Gate 4, likely", (r) => monthTxt(r.g4.p50)], ["Net value, likely", (r) => money(r.net.p50)], ["Low end", (r) => ends(r.net.p10)], ["Chance of a loss", (r) => per100(r.lossChance)]];
    const tint = (k) => (k === now ? ' style="background:var(--tint)"' : "");
    const head = (k) => `<th scope="col" class="num"${tint(k)}>${k ? "As soon as the rule holds" : "From the decision date"}${k === now ? `<br><span class="small muted" style="font-weight:400">In use</span>` : ""}</th>`;
    const body = rows.map(([label, f]) => `<tr><th scope="row" style="font-weight:500">${label}</th>${cols.map((r, k) => `<td class="num"${tint(k)}>${f(r)}</td>`).join("")}</tr>`).join("");
    const gain = cols[1].net.p50 - cols[0].net.p50;
    const read = Math.abs(gain) < 5000 ? "Here the dates cost almost nothing." : gain > 0 ? `Waiting for the dates gives up likely ${money(gain)}.` : `Here waiting for the dates comes out ahead by likely ${money(-gain)}.`;
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl"><thead><tr><th scope="col">Release units</th>${head(0)}${head(1)}</tr></thead><tbody>${body}</tbody></table></div>` +
      `<p class="mt"><button type="button" class="btn small" data-act="release" data-val="${early ? "date" : "proof"}">${early ? "Release from the decision date" : "Release as soon as the rule holds"}</button> <span class="small muted">${read}</span></p>`;
  }
  function renderRuleBoxes() {
    const a = $("rulesBox"), b = $("stopBox"), c = $("relBox");
    if (a) a.innerHTML = rulesHTML();
    if (b) b.innerHTML = stopHTML();
    if (c) c.innerHTML = releaseHTML();
    if (pendingFocus && $(pendingFocus)) { $(pendingFocus).focus({ preventScroll: true }); pendingFocus = null; }
  }
  $("tab-gates").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act=rule], button[data-act=stop], button[data-act=release]");
    if (!b || busy) return;
    if (b.dataset.act === "release") {
      const v = b.dataset.val === "proof" ? "proof" : "date";
      pendingFocus = "relHead";
      apply({ ...inputs, releaseAt: v }, policy, `Release units: ${FIELD.releaseAt.show(inputs.releaseAt)} ${ARROW} ${FIELD.releaseAt.show(v)}`);
      return;
    }
    if (b.dataset.act === "stop") {
      const mo = Number(b.dataset.month);
      pendingFocus = "stopHead";
      apply({ ...inputs, stopMonth: mo }, policy, mo >= 36 ? "Stop at gate 3 removed" : `Stop if gate 3 is not open by month ${mo}`);
      return;
    }
    const mode = b.dataset.mode, off = { ...(inputs.off || {}) };
    pendingFocus = "rulesHead";
    if (mode === "dates") { off.gateRule = true; apply({ ...inputs, off }, policy, "Rule for gates 3 and 4: plan dates, no rule"); return; }
    delete off.gateRule;
    const err = mode === "value" ? Number(b.dataset.err) : inputs.measErr;
    apply({ ...inputs, ruleMode: mode, measErr: err, off }, policy, `Rule for gates 3 and 4: ${ruleRowName({ mode, err })}`);
  });

  // ---------- the six gates: a bar across the top, one card per gate ----------
  // Names, questions and leads come from the shared Gates module. Every number comes from this run.
  const partChip = (sym) => Gates.chip(sym, OWNERS.business.css);
  const chipsOf = (ks) => ks.map((k) => (TERMS[k] ? tk(k, "", true) : partChip(k))).join("");
  const of100 = (p) => `${Math.round(p * 100)} of 100`;
  const AGENT_PROVES = [
    [["N", "T", "W"], "The value baseline", "outcomes a week, minutes per outcome today and the hourly cost of that time"],
    [["a", "u", "p", "H", "M"], "Measured in the pilot", "success rate, units per outcome, price, review cost and the cost of a wrong outcome"],
    [["N", "r"], "In real use", "outcomes a week and the share of freed time put to use"],
    [["N", "u"], "At full volume, plus the worst week", "outcomes and units per outcome once every unit is live"],
    [["p", "F", "U0"], "Set by the low end of usage", "the price, the prepayment and the included units"],
    [[], "Every term, from a full term of actuals", ""],
  ];
  const AGENT_DOES = [
    "Runs the pilot in every future: what it costs, how often gate 2 goes ahead, and what it buys against going straight to production.",
    "Re-runs the plan at the pilot's numbers. Caps this funding round and shows the 36-month range and the chance of losing money.",
    `Checks your rule every week in all ${S.RUNS.toLocaleString("en-US")} futures: cost and quality, or the equation itself. Shows when units 3 and 4 are likely released, how often by your decision date, or when a stalled plan stops.`,
    "Checks the same rule at full volume and shows the worst week and the chance of breaking the budget.",
    "Pay as you go until the commit month. Once gate 4 has opened, sizes the first term from the low end of usage.",
    "When the term ends: the case so far, the commitment against actual use, and the size of the renewal.",
  ];
  const agentTiles = () => AGENT_PROVES.map(([ks, short], i) => ({ proves: `${chipsOf(ks)} ${short}`, does: AGENT_DOES[i] }));
  const provesLine = (n) => { const [ks, short, long] = AGENT_PROVES[n - 1]; return `${chipsOf(ks)} ${short}${long ? `: ${long}` : ""}.`; };
  function gateStatus(n) {
    const p = result.policies[policy], off = inputs.off && inputs.off.gateRule, g1 = gateNow() === 1, pp = pilotOf();
    const step = stepNow();
    if (step >= 2) {
      const h = inputs.hist, s0 = h.state, gn = gateNow();
      if (n <= 2) return "Passed";
      if (n === 3) return s0.g3 !== null ? (gn === 3 ? `You are here: opens month ${weekMonth(s0.g3)}` : `Opened month ${weekMonth(s0.g3)}`) : `You are here: on hold`;
      if (n === 4) return s0.g4 !== null ? (gn === 4 ? `You are here: opens month ${weekMonth(s0.g4)}` : `Opened month ${weekMonth(s0.g4)}`) : gn === 4 ? "You are here: on hold" : p.g4.p50 > 36 ? "Not by month 36" : `Likely month ${p.g4.p50}`;
      if (n === 5 && !planOn() && gn >= 5) return gn === 5 ? "You are here: pay as you go" : h.commitY2 ? `Committed ${money(h.commitY2)}` : "Pay as you go";
      if (n === 5) return gn === 5 ? `You are here: ${money(result.commits[policy].commit)}` : gn > 5 ? (h.commitY2 ? `Committed ${money(h.commitY2)}` : "Pay as you go") : `Month ${contract().commit}`;
      return gn === 6 ? "You are here" : contract().t2 ? `Month ${contract().renew}` : contract().renew === 36 ? "Month 36, as the plan ends" : "After month 36";
    }
    if (n === 1) return g1 ? "You are here" : pilotCheck().ok ? "Passed" : "Did not pass";
    if (n === 2) return g1 ? (pp ? `${per100(pp.passChance)} go ahead` : "Next") : "You are here";
    if (n === 3 || n === 4) { const g = n === 3 ? p.g3 : p.g4; return g.p50 > 36 ? "Not by month 36" : off ? `Month ${g.p50}, plan date` : `Likely month ${g.p50}`; }
    if (n === 5) { const c = result.commits[policy]; return !planOn() ? "Pay as you go" : c.commit > 0 ? `Month ${contract().commit}: ${money(c.commit)}` : "Too small to commit"; }
    return contract().t2 ? `Month ${contract().renew}` : contract().renew === 36 ? "Month 36, as the plan ends" : "After month 36";
  }
  function gateInfo(n) {
    const p = result.policies[policy], off = inputs.off && inputs.off.gateRule, proves = provesLine(n);
    const rule = ruleText();
    const when = (g, never) => (off ? `<b>month ${g.p50}</b>, the plan date.`
      : g.p50 > 36 ? `<b>not by month 36</b>. ${of100(1 - never)} futures meet the rule in time.`
      : g.p10 === g.p90 ? `likely <b>month ${g.p50}</b>.`
      : `likely <b>month ${g.p50}</b>, ${g.p90 <= 36 ? `month ${g.p10} to ${g.p90}` : `month ${g.p10} or later`} in 80 of 100 futures.`);
    if (n === 1) {
      const pp = pilotOf();
      if (gateNow() === 1 && pp) {
        const pl = result.pilot.plan, b = pp.bar, bits = [];
        if (b.a !== null && b.a > 0 && b.a < S.A_MAX) bits.push(`success ${(b.a * 100).toFixed(1)}% or more (plan ${pctV(b.planA)})`);
        if (b.V !== null && b.V > 0) bits.push(`value of a correct outcome ${dollars(b.V)} or more (plan ${dollars(b.planV)})`);
        if (b.c !== null && b.c > 0) bits.push(`AI spend per outcome ${dollars(b.c)} or less (plan ${dollars(b.planC)})`);
        return { proves, takes: `Record the value baseline, then fund ${aWeeks(pl.weeks)} pilot on real work: likely ${money(pp.spend.p50)}. No product measures value, misses or review time for you yet, so the pilot records them.`,
          lead: `The simulator runs the pilot in every future:`,
          shows: [`Gate 2 goes ahead in <b>${per100(pp.passChance)}</b> futures, where the plan re-forecast at the pilot's numbers stays at $0 or more.`,
            `What the pilot has to show, one term at a time: ${bits.join("; ")}.`,
            `The plan is likely worth <b>${money(p.net.p50)}</b> over 36 months straight to production.`,
            `Low end, 10 in 100 futures do worse: <b>${ends(pp.first.net.p10)}</b> pilot first, against ${ends(pp.straight.net.p10)} straight to production.`,
            `<button type="button" class="linkbtn" data-pact="sample">Run the pilot: load the sample results</button>`],
          note: "The pilot measures success, AI spend per outcome, value, misses and review. It cannot see adoption at scale or fixed fees, so some plans that pass still lose money." };
      }
      const pc = pilotCheck(), rd = readingsText();
      return { proves, takes: "Done: the pilot ran and its results are loaded.", lead: "What the pilot measured:",
        shows: [`Success rate <b>${pctText(pc.success)}</b> on ${Math.round(pc.evalN)} evaluation cases.`,
          `AI spend per outcome <b>${dollars(pc.cost)}</b>, against ${dollars(pc.plan)} in the plan (${signed(pc.cost / pc.plan - 1, pct1)}).`,
          ...(rd ? [`${rd}.`] : []),
          pc.run > 0 ? `Runaways cost ${money(pc.run)}, against your ${money(inputs.ruleRunaway)} limit.` : "No runaways.",
          `${retest(pc)}: ${pc.ok ? "<b>passed</b>" : "<b>did not pass</b>"}.`,
          `<button type="button" class="linkbtn" data-pact="back">Back to gate 1, before the pilot</button>`],
        note: pilotRead() && pilotRead().V !== null ? "Adoption at scale, usage creep and price moves are still the plan's estimates. Production measures them." : "Value, misses and review are still estimates in these results. Record them in the next pilot or in the first months of production." };
    }
    if (n === 2) {
      if (gateNow() === 1) return { proves, takes: "Finance funds the first round once the pilot's numbers hold, and agrees the rule that releases the next round.",
        lead: "Before the pilot, on the plan's numbers:",
        shows: [`This round, to reach gate 3: up to <b>${ends(p.round.p90)}</b>, likely ${money(p.round.p50, 2)}.`,
          `Net value over 36 months: <b>${ends(p.net.p10)} to ${ends(p.net.p90)}</b>, likely ${money(p.net.p50)}.`,
          `Chance of losing money: <b>${odds(p.lossChance)}</b>.`,
          `<button type="button" class="linkbtn" data-pact="sample">Run the pilot to see gate 2 with measured numbers</button>`],
        note: "Months for gates 3 and 4 count from the start of production, after the pilot." };
      return { proves, takes: "Finance funds this round up to its cap and agrees the rule that releases the next round.",
        shows: [`The pilot ${pilotCheck().ok ? "passed" : "did not pass"}. ${retest(pilotCheck())}.`,
          `This round, to reach gate 3: up to <b>${ends(p.round.p90)}</b>, likely ${money(p.round.p50, 2)}.`,
          `Net value over 36 months: <b>${ends(p.net.p10)} to ${ends(p.net.p90)}</b>, likely ${money(p.net.p50)}.`,
          `Chance of losing money: <b>${odds(p.lossChance)}</b>.`],
        note: "The decision box below holds the full picture for this gate." };
    }
    const [d3, d4] = p.dates, tg = togetherOf(), u3 = tg ? "3 to 6" : "3 and 4";
    if (n === 3) return { proves,
      takes: off ? `Funding follows proof is switched off, so units ${u3} are released on the decision date, month ${d3}.` : inputs.releaseAt === "proof" ? `${rule} Checked at every monthly review. Decision date: month ${d3}.` : `${rule} Checked at each monthly review from the decision date, month ${d3}. No release before it.${tg ? " Gate 4 opens with it." : ""}`,
      shows: [`Units ${u3} released: ${when(p.g3, p.g3never)}`,
        ...(off ? [] : [`Ready by the decision date, month ${d3}, in ${of100(p.g3byDate)} futures. ${of100(p.g3never)} never meet the rule by month 36.`,
          hasStop() ? `If it is not ready by month ${d3}, the plan holds. ${stopText(p, true)}` : `If it is not ready by month ${d3}, the plan holds and is checked again each month. A stop date would end plans still short of gate 3.`]),
        `Spent by then: about ${money(p.round.p50, 2)}.`,
        ...(off ? [] : [`<button type="button" class="linkbtn" data-eqtab="gates" data-to="rulesHead">Compare the rules and the stop</button>`])],
      note: off ? "" : isValueRule() ? "The rule tests the equation for each outcome. It is only as good as your value measurement."
        : "The rule checks spend, success rate and runaways. Value never enters it. The equation rule tests value: compare both on the Gate rule tab." };
    if (n === 4) return { proves,
      takes: tg ? `One decision with gate 3 at month ${d4}: ${off ? "units 3 to 6 are released on the decision date" : "the review that opens gate 3 releases units 3 to 6 together, on the same proof"}. Nothing is tested at full volume before units 5 and 6 go live.`
        : off ? `Funding follows proof is switched off, so units 5 and 6 are released on the decision date, month ${d4}.` : `The same rule, held again at full volume, at least ${monthsN(g4Gap(inputs))} after gate 3. Decision date: month ${d4}.`,
      shows: [`Units 5 and 6 released${tg ? " with units 3 and 4" : ""}: ${when(p.g4, p.g4never)}`,
        ...(off ? [] : [`Ready by the decision date, month ${d4}, in ${of100(p.g4byDate)} futures. If not, ${tg ? "units 1 and 2" : "units 1 to 4"} keep running and each monthly review checks again.`]),
        `Worst week in year 1: <b>${money(p.worstWeekP95)}</b>, with a 5 in 100 chance of a week above it (${onBit(1) ? "caps and named owners" : "alerts only"}).`,
        `Chance of breaking the ${money(inputs.budgetY1)} year-1 budget: <b>${odds(p.breachChance)}</b>.`],
      note: tg ? "With one decision for both gates, IT judges the worst week and the budget before gate 3 opens." : off ? "" : "The rule checks the same three things as gate 3. The worst week and the budget show here for IT to judge." };
    const y = p.y2, a2 = y.atGate2, g4c = y.afterGate4, K = contract(), n1 = termName(K.t1), n2 = termName(K.t2), st = stepNow(), h = inputs.hist;
    if (n === 5 && !planOn()) {
      const a = result.planAlt;
      return { proves, takes: `Plan is off, so nothing is committed at month ${K.commit}. Usage stays at pay-as-you-go prices.`,
        shows: [a.commit > 0 ? `Switched on, Plan would commit <b>${money(a.commit)}</b> of usage for ${n1} at month ${K.commit}, where gate 4 has opened.` : `Switched on, too few futures open gate 4 by month ${K.commit} to size a commitment.`,
          moveText(needMove(4))],
        note: "Plan's commitments count in the 36-month net value." };
    }
    if (n === 5) {
      const c = result.commits[policy], shows = [];
      if (st >= 5) shows.push(`<b>Result:</b> ${st === 5 ? "this review" : "committed"} ${money(st === 5 ? c.commit : h.commitY2)} of usage for ${n1} at ${pctText(st === 5 ? inputs.discount : h.data.steps[5].offer)} off, at month ${K.commit}.`);
      if (st < 5) {
        shows.push(a2.commit > 0 ? `Sized now from the plan: <b>${money(a2.commit)}</b> of usage for ${termFull(K.t1)}. Used up in ${of100(a2.covered)} futures; on average it ${saveText(a2)} at a ${pctText(inputs.discount)} discount.`
          : `Sized now from the plan, the low end of usage in ${n1} is too small to commit.`);
        if (g4c && g4c.commit > 0) shows.push(`Sized at month ${K.commit} once gate 4 has opened: <b>${money(g4c.commit)}</b>, in ${of100(y.share)} futures.`);
      }
      shows.push(`<button type="button" class="linkbtn" data-eqtab="commit">Compare commitment sizes</button>`);
      return { proves, takes: `${paygText(K)}. At month ${K.commit}, once gate 4 has opened, size ${n1} from the low end of usage, so it gets used up in most futures. It follows the contract calendar.`, shows,
        note: "Futures that stall never reach gate 4, so usage among the rest starts higher. Sized from the plan, a commitment has to hold in every future." };
    }
    const m = result.months, cm = (k) => money(m[Math.min(k, m.length) - 1].cum.p50);
    const shows = [];
    const cum = `Cumulative net value, likely: <b>${cm(12)}</b> by month 12, <b>${cm(24)}</b> by month 24, <b>${cm(36)}</b> by month 36.`;
    if (!K.t2) return { proves, takes: `At month ${K.renew}, actuals replace the plan. Then keep, resize the commitment, switch models or stop.`,
      shows: [`The first term runs to month ${K.renew}, ${K.renew === 36 ? "the end of this plan, so the renewal sits outside it" : "past this plan's 36 months, so the renewal falls outside the plan"}.`, cum],
      note: "Choose a 12-month term or an earlier commit month to see the renewal inside the 36 months." };
    if (!planOn()) shows.push(`Plan is off, so there is no renewal commitment. ${cap(n2)} stays at pay-as-you-go prices.`);
    else if (st === 6) shows.push(`<b>Result:</b> ${n1} used ${money(Math.min(h.data.yearUse[0], h.commitY2))} of the ${money(h.commitY2)} commitment. ${cap(n2)} sized from the low end of usage: ${money(p.commitY3)}.`);
    else shows.push(`${cap(termFull(K.t2))}: sized at month ${K.renew} from the low end of usage, likely ${money(p.commitY3)} on today's numbers.`);
    shows.push(cum);
    shows.push(`Compare <button type="button" class="linkbtn" data-eqtab="model">models</button> and <button type="button" class="linkbtn" data-eqtab="commit" data-to="y2Head">commitment sizes</button> for the next term.`);
    return { proves, takes: `At month ${K.renew}, actuals replace the plan. Then keep, resize the commitment, switch models or stop.`, shows,
      note: `The sample walk shows the renewal with ${yearsOf(K.renew)} of results. The renewal commitment counts in the 36-month net value. The choice to keep or stop is read from the results and does not change it.` };
  }
  const gateView = Gates.view({ bar: $("gatebar"), panel: $("gatePanel"), prefix: "ag", status: gateStatus, info: gateInfo, current: gateNow });
  // gate 1 actions: run the pilot (the sample or a file), or go back to gate 1
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-pact]");
    if (!b || busy || !result) return;
    const k = b.dataset.pact;
    if (k === "sample" && !inputs.pilotActuals) $("pilot").click();
    else if (k === "file") $("loadFile").click();
    else if (k === "back" && inputs.pilotActuals) $("pilot").click();
  });

  // ---------- when each gate comes: one timeline, on the story and above the full simulator ----------
  // the story's timeline: six gates in order, grouped by what sets their timing. Gates 3 and 4 show
  // their decision date and the chance the proof is ready by then; a gate that has opened shows when.
  // Before the walk, Change dates opens the date inputs.
  function roadmapData(id, detail) {
    const p = result.policies[policy], off = !!(inputs.off && inputs.off.gateRule), step = stepNow(), gn = gateNow(), early = inputs.releaseAt === "proof";
    const weeks = result.pilot ? result.pilot.plan.weeks : inputs.pilotWeeks;
    const [d3, d4] = p.dates, K = contract(), h = inputs.hist, s0 = h ? h.state : null, tg = togetherOf();
    const stop = !off && hasStop() ? stopMonthOf() : null;
    const state = (n) => (n < gn ? "done" : n === gn ? "now" : "next");
    const meter = (x, text) => ({ n: Math.round(x * 100), text: `${text} in <b>${of100(x)}</b> futures` });
    // the full simulator adds the spread of months across futures
    const spread = (g, never) => (g.p10 > 36 ? `Not open by month 36 in ${of100(never)} futures`
      : g.p90 > 36 ? `Opens from month ${g.p10}. Not by month 36 in ${of100(never)} futures`
      : `80 in 100 futures: month ${g.p10} to ${g.p90}`);
    const proof = (n, g, date, openW, byDate, next, never) => {
      const st = state(n);
      if (openW !== null) {
        const m = weekMonth(openW), late = m - date;
        return { n, state: st, when: `Month ${m}`, note: `Opened ${late > 0 ? `${late} ${late === 1 ? "month" : "months"} after its decision date` : late < 0 ? `${-late} ${late === -1 ? "month" : "months"} before its decision date` : "on its decision date"}` };
      }
      if (off) return { n, state: st, when: `Month ${date}`, note: "Opens on its decision date" };
      const range = detail ? spread(g, never) : "";
      if (st === "now") return { n, state: st, hold: true, here: "You are here: on hold", when: `Month ${walkOf(step).month}`, note: `Its decision date was month ${date}`, meter: meter(next, `Ready by month ${p.nextReview}`), range };
      const likely = g.p50 > 36 ? "Likely not by month 36" : g.p50 !== date || detail ? `Likely month ${g.p50}` : "";
      return { n, state: st, when: `Month ${date}`, note: `Decision date${likely ? `. ${likely}` : ""}${n === 3 && stop ? `. Stops at month ${stop} if not open` : ""}`, meter: meter(byDate, "Ready by then"), range };
    };
    const y2 = step === 5 ? result.commits[policy].commit : step === 6 ? h.commitY2 : null, n1 = termName(K.t1), n2 = termName(K.t2);
    const gates = [
      { n: 1, state: state(1), when: "Start", note: step === 0 ? `Runs ${weeks} weeks` : `Ran ${weeks} weeks` },
      { n: 2, state: state(2), when: `Week ${weeks}`, note: step === 0 ? "When the pilot ends" : step === 1 ? "Decide on go-live" : "Went live: month 0" },
      proof(3, p.g3, d3, s0 ? s0.g3 : null, p.g3byDate, p.g3next, p.g3never),
      tg && !(s0 && s0.g4 !== null) ? { n: 4, state: state(4), when: `Month ${d4}`, note: "Opens with gate 3: one decision" }
        : proof(4, p.g4, d4, s0 ? s0.g4 : null, p.g4byDate, p.g4next, p.g4never),
      { n: 5, state: state(5), when: `Month ${K.commit}`, note: y2 ? `${step === 5 ? "Commit" : "Committed"} ${money(y2)} for ${n1}` : n1.startsWith("year") ? `Commit ${n1}: ${termMonths(K.t1)}` : `Commit ${termMonths(K.t1)}` },
      K.t2 ? { n: 6, state: state(6), when: `Month ${K.renew}`, note: step === 6 ? `Renew ${n2} at ${money(p.commitY3)}` : n2.startsWith("year") ? `Renew ${n2}: ${termMonths(K.t2)}` : `Renew ${termMonths(K.t2)}` }
        : { n: 6, state: state(6), out: true, when: `Month ${K.renew}`, note: K.renew === 36 ? "As this plan's 36 months end" : "After this plan's 36 months" },
    ];
    if (!planOn()) { gates[4].note = step >= 6 && h && h.commitY2 ? `Committed ${money(h.commitY2)} for ${n1}` : "Pay as you go: Plan is off"; if (K.t2) gates[5].note = "No commitment: Plan is off"; }
    const change = step <= 1 ? `<button type="button" class="linkbtn small" data-why="dates">Change dates</button>` : "";
    const R0 = ROLE[view];
    if (R0) for (const x of gates) x.part = R0.part[x.n] || "";
    return {
      id, sub: "Six decisions, in order. Months count from go-live.", partCss: R0 ? `var(--own-${R0.css})` : "",
      today: step >= 2 ? `Today: month ${walkOf(step).month}` : "",
      groups: [
        { name: "Time box", text: `The pilot ${step === 0 ? "runs" : "ran"} ${weeks} weeks.`, gates: gates.slice(0, 2) },
        { name: off ? "Plan dates" : "Proof", text: off ? (tg ? "Both open on their decision date." : "Each opens on its decision date.")
          : tg ? `One decision for both, once your rule holds ${inputs.ruleWeeks} weeks.` : early ? `Opens once your rule holds ${inputs.ruleWeeks} weeks.` : `From its decision date, once your rule holds ${inputs.ruleWeeks} weeks.`, gates: gates.slice(2, 4) },
        { name: "Contract", text: `Dates you set. ${paygText(K)}.`, gates: gates.slice(4) },
      ],
      foot: `<p class="rmfoot noprint">${change}${change ? `<span class="rmsep" aria-hidden="true">\u00B7</span>` : ""}<button type="button" class="linkbtn small" data-why="timeline">See the detailed timeline</button></p>`,
      footFull: change ? `<p class="rmfoot noprint">${change}</p>` : "",
    };
  }
  // above the full simulator the timeline folds into one line, so the decision stays near the top
  let tl2Open = false;
  function tlSummary() {
    const p = result.policies[policy], [d3, d4] = p.dates, weeks = result.pilot ? result.pilot.plan.weeks : inputs.pilotWeeks, K = contract();
    const g = (n, x, d) => `gate ${n} ${x.p50 > 36 ? "likely not by month 36" : `likely month ${x.p50}`}, decision date month ${d}`;
    const ct = `commit ${termName(K.t1)} at month ${K.commit}${DOT}${K.t2 ? `renew ${termName(K.t2)} at month ${K.renew}` : K.renew === 36 ? "renewal at month 36, as the plan ends" : "renewal after month 36"}`;
    const step = stepNow(), h = inputs.hist;
    const tg = togetherOf();
    if (step >= 2) {
      const g3t = h.state.g3 !== null ? `opened month ${weekMonth(h.state.g3)}` : `on hold, decision date month ${d3}`;
      return `Today: month ${walkOf(step).month}${DOT}${tg ? `gates 3 and 4 ${g3t}` : `gate 3 ${g3t}${DOT}gate 4 ${h.state.g4 !== null ? `opened month ${weekMonth(h.state.g4)}` : `likely month ${p.g4.p50}`}`}${DOT}${ct}`;
    }
    const g34 = tg ? `gates 3 and 4 together ${p.g3.p50 > 36 ? "likely not by month 36" : `likely month ${p.g3.p50}`}, decision date month ${d3}` : `${g(3, p.g3, d3)}${DOT}${g(4, p.g4, d4)}`;
    return `Pilot ${weeks} weeks${DOT}${g34}${DOT}${paygText(K).toLowerCase()}${DOT}${ct}`;
  }
  function renderTimeline() {
    const st = $("storyTl");
    if (st) st.innerHTML = Gates.roadmap(roadmapData("storyTl"));
    const det = $("tl2det");
    if (!det) return;
    const d = roadmapData("tl2", true);
    $("tl2sum").innerHTML = tlSummary();
    $("tl2map").innerHTML = Gates.roadmap({ ...d, compact: true, foot: d.footFull });
    if (det.open !== tl2Open) det.open = tl2Open;
  }

  // ---------- the story: one screen per gate for a business audience ----------
  // Level 1 answers the gate's question with one number per question: likely value, the low end
  // (10 in 100 futures do worse) and chances out of 100. See why opens the full simulator at the
  // section behind each answer. Cost and the downside always show here.
  let level = "story";
  const WHO_CSS = { Business: "business", Developers: "dev", IT: "it", "End users": "users", "FinOps for AI lead": "finops" };
  const whoChip = (who) => `<span class="who who-${WHO_CSS[who] || "business"}">${who}</span>`;
  const whyBtn = (k, label) => `<button type="button" class="linkbtn small noprint" data-why="${k}"${label ? ` aria-label="See why: ${label}"` : ""}>See why</button>`;
  const lowTxt = (lo) => (lo < 0 ? `lose more than <b>${ends(-lo)}</b>` : `make less than <b>${ends(lo)}</b>`);
  const mustList = (m) => `<ol class="stmust">${m.map((x) => `<li><span>${x.text}</span><span class="sr-only">, led by</span>${whoChip(x.who)}</li>`).join("")}</ol>`;
  // ---------- See why: the reason behind each answer, opened in place ----------
  // Each story row carries its why: the reason in a sentence or two, the numbers behind it and, where it
  // helps, one small picture. Its last line opens the full simulator at the part the answer comes from;
  // that part stays marked, and a bar offers the way back to the same row.
  const whyOpen = new Set();
  const WHY_DETAIL = { decision: "the decision", pilotBuys: "what the pilot buys", pilotTests: "what the pilot tests", pilotLen: "a shorter or longer pilot", truths: "what has to be true",
    policies: "what Control and Optimize add", came: "what came in", gates: "the gate rule", timeline: "when each gate comes", math: "your equation",
    commit: "commit and guardrails", model: "model choice", loss: "chance of losing money", chart: "the monthly spend chart", cpo: "cost per correct outcome" };
  const whyToggle = (id, key, open) => `<button type="button" class="linkbtn small noprint" data-whyopen="${id}" data-key="${key}" aria-expanded="${open}" aria-controls="${id}" aria-label="${open ? "Hide" : "See"} why: ${key}">${open ? "Hide why" : "See why"}</button>`;
  const whyMore = (k, from) => `<p class="whymore noprint"><button type="button" class="linkbtn small" data-why="${k}" data-from="${from}">Show me in the full simulator: ${WHY_DETAIL[k]}</button></p>`;
  // ranges on one scale: 80 in 100 futures inside each bar, the likely value marked, $0 dashed
  function whyRanges(rows, what = "Net value over 36 months", ref = { v: 0, label: "$0" }) {
    const lo = Math.min(ref.v, ...rows.map((r) => r.p10)), hi = Math.max(ref.v, ...rows.map((r) => r.p90)), span = hi - lo || 1;
    const x = (v) => (((v - lo) / span) * 100).toFixed(2);
    return `<ul class="whyrng">${rows.map((r) => `<li${r.now ? ' class="now"' : ""}><span>${r.label}</span>` +
      `<span class="rngtrack" aria-hidden="true"><span class="rngzero" style="inset-inline-start:${x(ref.v)}%"></span><span class="rngbar" style="inset-inline-start:${x(r.p10)}%;width:${(+x(r.p90) - +x(r.p10)).toFixed(2)}%"></span><span class="rngmed" style="inset-inline-start:${x(r.p50)}%"></span></span>` +
      `<span class="num">${ends(r.p10)} to ${ends(r.p90)}${DOT}likely ${money(r.p50, ref.v ? 2 : 1)}</span></li>`).join("")}</ul>` +
      `<p class="whynote">${what}. 80 in 100 futures land inside each bar. The mark is the likely value and the dashed line is ${ref.label}.</p>`;
  }
  // 100 futures in parts that add to 100
  function whyStack(parts) {
    return `<div class="whystack" aria-hidden="true">${parts.filter((q) => q.n > 0).map((q) => `<span class="${q.cls}" style="flex-grow:${q.n}"></span>`).join("")}</div>` +
      `<ul class="whyleg">${parts.map((q) => `<li><i class="${q.cls}" aria-hidden="true"></i>${q.label}: <b>${q.n} in 100</b></li>`).join("")}</ul>`;
  }
  const whyList = (items) => `<ul class="whylist">${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  // what moves 36-month net value most: the average where that input sits in its worst tenth of futures, and its best
  const DRV = { V: "the value of a correct outcome", M: "the cost of a wrong outcome", H: "review cost per outcome", a: "the success rate",
    gain: "the year-1 success gain", steps: "agent steps per outcome", drift: "usage creep per outcome", burn: "the runaway burn rate",
    pdecl: "the token price decline", adopt: "the adoption ceiling", half: "weeks to half adoption", opt: "optimization savings" };
  function driverText() {
    const it = result.ranking.items.find((q) => DRV[q.key]);
    if (!it) return "";
    const lowBad = it.low <= it.high, w = it.key === "half" ? ["most", "fewest"] : ["highest", "lowest"];
    const bad = lowBad ? w[1] : w[0], good = lowBad ? w[0] : w[1];
    return `What moves it most is ${DRV[it.key]}. In the tenth of futures where it is ${bad}, the plan averages <b>${money(lowBad ? it.low : it.high)}</b> over 36 months. Where it is ${good}, ${money(lowBad ? it.high : it.low)}.`;
  }
  const ruleCount = () => ["", "one", "two", "three", "four", "five"][ruleChecks().length] || String(ruleChecks().length);
  const ruleChecks = () => [`Spend per outcome stays within ${pctText(inputs.ruleTolerance)} of the forecast finance approved`,
    isValueRule() ? "Each outcome nets $0 or more after its AI spend, with value as measured" : `The success rate is ${pctV(inputs.ruleSuccess)} or more`,
    ...(useOn() ? [`Outcomes a week reach ${pctText(inputs.ruleUse)} or more of what the plan expects from the units live`] : []),
    `No runaway costs more than ${money(inputs.ruleRunaway)}`];
  // gate 1, before the pilot
  function whyGate1(pp, p, tone) {
    const likely = p.net.p50, fi = pp.first.net, st = pp.straight.net;
    const lead = tone === "stop" ? `As planned, the plan likely loses ${money(-likely)} over 36 months. A pilot would only confirm that. Change the plan first.`
      : tone === "watch" ? `The plan is likely worth ${money(likely)}, but the pilot says go in only ${of100(pp.passChance)} futures. Most pilots would end in a stop.`
      : `Two numbers decide it. The plan is likely worth ${money(likely)} over 36 months, and the pilot says go in ${of100(pp.passChance)} futures.`;
    const caps = fi.p10 > st.p10 ? `The pilot also caps the bad case. With it, 10 in 100 futures ${lowTxt(fi.p10)}. Without it, they ${lowTxt(st.p10)}.`
      : "Even without a pilot the bad case stays small, so the pilot mostly confirms the plan.";
    return `<p class="whylead">${lead}</p><p>${caps}</p>` + whyRanges([{ label: "Pilot first", ...fi, now: true }, { label: "Straight to production", ...st }]) +
      `<p class="whynote">How we call it: worth testing when the plan is likely worth more than $0 and the pilot says go in at least half the futures.</p>`;
  }
  function whyPilotOdds(pp) {
    const k = pilotCounts(pp);
    return `<p class="whylead">The pilot says go when the plan, re-forecast at what the pilot measures, still makes money over 36 months, and no runaway costs more than ${money(inputs.ruleRunaway)}.</p>` +
      `<p>Out of 100 futures:</p>` + whyStack([
        { n: k.P - k.PL, label: "Go, and the plan makes money", cls: "ok" }, { n: k.PL, label: "Go, but the plan still loses, a wrong call", cls: "miss" },
        { n: k.SL, label: "Stop, and the plan would have lost", cls: "ok2" }, { n: k.SW, label: "Stop, but the plan would have made money, a wrong call", cls: "miss2" }]) +
      `<p>Wrong calls: <b>${k.PL + k.SW} in 100</b>. A pilot cannot see adoption at scale or fixed fees, so some plans that pass still lose.</p>`;
  }
  function whyPilotBad(pp) {
    const nx = nextSets().map((k) => `With ${mixName(k)}, 10 in 100 futures ${lowTxt(result.pilot.policies[k].first.net.p10)} pilot first.`);
    return `<p class="whylead">With a pilot, a plan that fails stops after the pilot's cost. Without one, it runs the full 36 months.</p>` +
      `<p>${driverText()}</p>` + whyRanges([{ label: "Pilot first", ...pp.first.net, now: true }, { label: "Straight to production", ...pp.straight.net }]) +
      (nx.length ? `<p>${nx.join(" ")}</p>` : "");
  }
  // less risk of loss, as insurance: the premium in every future, the payout where the plan was wrong
  function whyCover(pp) {
    const k = pilotCounts(pp);
    return `<p class="whylead">A pilot works like insurance.</p>` +
      `<p>${k.L ? `In ${k.L} of 100 futures the plan loses money straight to production. The pilot stops ${about(k.SL)} of them after the pilot's cost.` : "No future loses money straight to production, so there is little to insure."}</p>` +
      coverTable(pp) + `<p>${coverNote(pp)}</p>` + whyRanges([{ label: "Pilot first", ...pp.first.net, now: true }, { label: "Straight to production", ...pp.straight.net }]);
  }
  // a sharper forecast: the ranges you commit to, before and after the pilot, and what it tests
  function sharpLine() {
    const r = sharpRows(), per = r.find((x) => x.key === "per"), net = r.find((x) => x.key === "net"), b = result.pilot.sharp.before.perOut;
    return `Each outcome nets <b>${dollars(b.p10)} to ${dollars(b.p90)}</b> today. After the pilot that range is <b>${narText(per.n).toLowerCase()}</b>, and 36-month value ${narText(net.n).toLowerCase()}.`;
  }
  function whySharp() {
    const rows = testRows().filter((r) => r.after !== "Unchanged" && r.name !== "Runaways");
    return `<p class="whylead">The pilot replaces the plan's guesses with measured numbers, so the ranges you commit to get narrower.</p>` + sharpTable() + `<p class="whynote">${sharpNote()}</p>` +
      `<p>What it tests, and when you would find out without it. Until then, the plan's number runs in production as if it were true.</p>` +
      `<table class="tight whytbl"><thead><tr><th scope="col">The plan's number</th><th scope="col" class="num">Today</th><th scope="col" class="num">After the pilot</th><th scope="col">Without the pilot</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><th scope="row">${r.name}</th><td class="num">${r.today}</td><td class="num">${r.after}</td><td>${r.later}</td></tr>`).join("") + `</tbody></table>` +
      `<p class="whynote">It cannot test the adoption ceiling or its ramp: those show only in production.</p>`;
  }
  const whyPilotMust = () => `<p class="whylead">Each line is a break-even point, tested one at a time with everything else at the plan.</p>` +
    `<p>If the pilot measures a number on the wrong side of its line, the plan re-forecast at the pilot's numbers falls below $0, and gate 2 says stop.</p>` +
    `<p>The lines come in the order they move the result most. Each is led by the team that measures it.</p>`;
  function whyPilotLen() {
    const L = result.pilot.lengths, i = L.findIndex((q) => q.now), rows = [L[i - 1], L[i], L[i + 1]].filter(Boolean);
    return `<p class="whylead">Production starts after the pilot. In the same 36 months, each pilot week pushes one week of production past month 36.</p>` +
      `<p>A shorter pilot costs less and goes live sooner. It also measures less, so it tends to make more wrong calls.</p>` +
      `<table class="tight whytbl"><thead><tr><th scope="col">Pilot</th><th scope="col" class="num">Cost, likely</th><th scope="col" class="num">Waiting costs</th><th scope="col" class="num">Wrong calls</th></tr></thead><tbody>` +
      rows.map((q) => `<tr${q.now ? ' class="now"' : ""}><th scope="row">${q.weeks} weeks${q.now ? ", yours" : ""}</th><td class="num">${money(q.cost)}</td><td class="num">${money(q.wait)}</td><td class="num">${per100(q.stopWin + q.passLose)}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  // gate 2 and the walk
  function whyGate2(p, pc) {
    if (!pc.ok) return `<p class="whylead">${retest(pc)}${pc.run > inputs.ruleRunaway ? `, and a runaway cost more than your ${money(inputs.ruleRunaway)} limit` : ""}.</p>` +
      `<p>Gate 2 says go only when the re-forecast stays at $0 or more and no runaway passes your limit. Change what fell short, then run the pilot again.</p>`;
    const lead = p.net.p50 < 0 ? `The pilot passed, but it cannot see adoption at scale or fixed fees. Over 36 months the plan likely loses ${money(-p.net.p50)}.`
      : `The pilot passed. ${retest(pc)}, and no runaway passed your ${money(inputs.ruleRunaway)} limit.`;
    return `<p class="whylead">${lead}</p><p>This round funds units 1 and 2 until gate 3: likely ${money(p.round.p50, 2)}, and 90 in 100 futures need less than ${ends(p.round.p90)}.</p>` +
      whyRanges([{ label: "This plan", ...p.net, now: true }]);
  }
  function whyOutcome() {
    const po = result.perOutcome, a = po.success, plan = result.planUnitCost, ratio = po.cost / plan - 1;
    const eq = `${pct1(a)} right × ${dollars(inputs.valueLikely)} ${MINUS} ${pct1(1 - a)} wrong × ${dollars(S.missOf(inputs))}${S.catchOf(inputs) > 0 ? " after review" : ""} ${MINUS} ${dollars(po.review)} review ${MINUS} ${dollars(po.cost)} AI spend = <b>${dollars(po.net)}</b>`;
    let mover = "";
    if (!inputs.tier) {
      const ms = [["agent steps per outcome", inputs.steps, S.STEPS_PLAN, (v) => v.toFixed(1)], ["thousand tokens per step", inputs.tokensK, S.TOKENS_PLAN, (v) => v.toFixed(0)], ["per 1M tokens", inputs.price, S.PRICE_PLAN, dollars]]
        .map(([n, v, pl, f]) => ({ n, v, pl, f, d: Math.abs(Math.log(v / pl)) })).sort((u, v) => v.d - u.d)[0];
      if (ms.d > 0.005) mover = ` Mostly ${ms.f(ms.v)} ${ms.n}, against ${ms.f(ms.pl)} in the plan.`;
    }
    return `<p class="whylead">One outcome, at today's numbers:</p><p class="whyeq num">${eq}</p>` +
      `<p>AI spend per outcome runs ${signed(ratio, pct1)} against the plan's ${dollars(plan)}.${mover}</p>` +
      `<p>Each outcome breaks even at a success rate of ${pct1(po.breakEvenSuccess)}.</p>`;
  }
  function whyLoss(p, walk) {
    return `<p class="whylead">We ran ${S.RUNS.toLocaleString("en-US")} futures of this plan. In ${of100(p.lossChance)}, net value over 36 months ends below $0.</p>` +
      `<p>${walk ? "Every future shares the results to date. The rest is drawn from ranges narrowed to what was measured, so futures far from it drop out." : "Each future draws its own value, misses, adoption, agent steps and the rest from their ranges."}</p>` +
      `<p>${driverText()}</p>` + whyRanges([{ label: "This plan", ...p.net, now: true }]);
  }
  const POLICY_ADDS = { 1: "caps, named owners, step limits and spend limits", 2: "caching and prompt trimming" };
  function whyBad(p) {
    const lift = nextSets().map((k) => { const b = k & ~policy, nm = b === 1 ? "Control" : "Optimize", nx = result.policies[k];
      return nx.net.p10 > p.net.p10 ? `${nm} adds ${POLICY_ADDS[b]}. That lifts the low end to ${ends(nx.net.p10)}.` : `${nm} does not lift the low end here.`; }).join(" ");
    return `<p class="whylead">The bad case is the low end: the futures where the uncertain inputs land on the wrong side together.</p>` +
      `<p>${driverText()}</p>` + whyRanges(result.policies.map((q, k) => ({ label: mixName(k), ...q.net, now: k === policy }))) + (lift ? `<p>${lift}</p>` : "");
  }
  function whyTruths(first) {
    const out = first ? [first] : [];
    if (result.breakEvenValue !== null) {
      const v = result.breakEvenValue, now = inputs.valueLikely;
      out.push(v <= now ? `Value of a correct outcome is ${dollars(now)} today. Below ${dollars(v)}, the likely result over 36 months falls to $0. That leaves ${dollars(now - v)} of room.`
        : `Value of a correct outcome is ${dollars(now)} today. It has to reach ${dollars(v)} for the likely result to reach $0.`);
    }
    if (result.breakEvenMiss !== null && inputs.missLikely > 0) {
      const m = result.breakEvenMiss, now = inputs.missLikely;
      out.push(m >= now ? `${mWrong()} costs $${now.toFixed(0)} today. Above $${m.toFixed(0)}, the likely result falls to $0.` : `${mWrong()} costs $${now.toFixed(0)} today. It has to fall below $${m.toFixed(0)} for the likely result to reach $0.`);
    }
    out.push(isValueRule() ? `Each outcome netting $0 or more for ${inputs.ruleWeeks} weeks is your gate rule. It releases each next round.` : `A success rate of ${pctV(inputs.ruleSuccess)} or more for ${inputs.ruleWeeks} weeks is part of your gate rule. It releases each next round.`);
    return `<p class="whylead">These are the lines the plan has to stay on the right side of. Each is tested on its own, with everything else as it is today.</p>` + whyList(out);
  }
  // when the next gate comes: the rule, how often it has held by then, what restarts the count
  function whyNextGate(p, at, share, tg) {
    if (inputs.off && inputs.off.gateRule) return `<p class="whylead">Funding follows proof is switched off, so units go live on the decision dates whatever the readings say.</p>`;
    return `<p class="whylead">Your rule releases the next units once all ${ruleCount()} of these hold for ${inputs.ruleWeeks} weeks in a row:</p>` + whyList(ruleChecks()) +
      `<p>By month ${at}, that has happened in <b>${of100(share)}</b> futures.${tg ? " Gates 3 and 4 open together, on the same proof." : ""}${hasStop() ? ` A plan still short of gate 3 at month ${stopMonthOf()} stops.` : ""}</p>` +
      `<p>When spend per outcome moves beyond the band, finance re-approves the forecast and the count starts again. Likely re-approvals before gate 4: ${Math.round(p.reapprove.p50)}.</p>` +
      (brakeOn() ? `<p>${brakeText()} Finance holds the forecast at least once in <b>${of100(p.heldChance)}</b> futures.</p>` : "");
  }
  const whyRetry = () => `<p class="whylead">The pilot did not pass, so the plan does not go live as it is.</p><p>Change what fell short, then run the pilot again. Or stop here, having spent only the pilot.</p>`;
  const whyCame = () => `<p class="whylead">These are results to date from one sample future of this plan, run on ${walkMix()}.</p>` +
    `<p>From here, every future shares these months and runs on from them. That is why the range narrows as results come in.</p>`;
  const whyMeasured = (x) => `<p class="whylead">Measured numbers replace the estimates you started with.</p>` +
    `<p>Each carries a measurement error that shrinks as results build up. Today: value of a correct outcome within ${pm(x.err.V)}, a wrong outcome within ${pm(x.err.M)}, review within ${pm(x.err.Hc)}.</p>` +
    `<p>Futures far from these numbers drop out, so the range narrows.</p>`;
  function whyCommitSize(c, n1, save) {
    return `<p class="whylead">The commitment is sized from the low end of usage: the amount at least 90 in 100 futures use in ${n1}, rounded down to the nearest $50k.</p>` +
      `<p>Usage reaches ${money(c.commit)} in ${of100(c.covered)} futures. At ${pctText(inputs.discount)} off, it likely saves ${money(save)}.</p>` +
      `<p>A bigger commitment saves more when usage runs high. It also leaves more unused, paid for nothing, when usage runs low.</p>`;
  }
  const whyContract = (K) => `<p class="whylead">Your contract calendar sets it.</p><p>${paygText(K)}. Then a ${K.term}-month term starts at month ${K.commit + 1}, and gate 6 renews it when the term ends${K.t2 ? `, at month ${K.renew}` : ""}.</p>`;
  const whyModel = () => `<p class="whylead">A model pays when the value it adds, the misses it avoids and the review it saves beat its extra AI spend, per outcome.</p>` +
    `<p>Each model carries its own measured success rate and AI spend from your evaluations. Test a switch on real work before the renewal.</p>`;
  function storyGate1() {
    const pp = pilotOf(), pl = result.pilot.plan, p = result.policies[policy], likely = p.net.p50;
    let tone = "go", verdict = "Worth testing.", line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks tests a plan likely worth ${money(likely)} over 36 months.`;
    if (likely <= 0) { tone = "stop"; verdict = "Rework the plan first."; line = `As planned, it likely loses ${money(-likely)} over 36 months. The pilot would stop it in ${of100(pp.stopChance)} futures.`; }
    else if (pp.passChance < 0.5) { tone = "watch"; verdict = "A long shot."; line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks tests a plan likely worth ${money(likely)}. The pilot says go in only ${of100(pp.passChance)} futures.`; }
    else if (pp.first.net.p10 <= pp.straight.net.p10) { verdict = "A strong case."; line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks confirms a plan likely worth ${money(likely)} over 36 months. Without a pilot, ${of100(p.lossChance)} futures lose money.`; }
    // what the pilot must show: the bar's terms, in the order they move the result most
    const b = pp.bar, rank = result.ranking.items.map((r) => r.key), pos = (k) => { const i = rank.indexOf(k); return i < 0 ? 99 : i; }, must = [];
    if (b.V !== null && b.V > 0) must.push({ key: "V", text: `Value of a correct outcome <b>${dollars(b.V)}</b> or more`, who: "Business" });
    if (b.a !== null && b.a > 0 && b.a < S.A_MAX) must.push({ key: "a", text: `Success rate <b>${(b.a * 100).toFixed(1)}%</b> or more`, who: "Developers" });
    if (b.M !== null && b.M > 0 && inputs.missLikely > 0) must.push({ key: "M", text: `${mWrong()} costs <b>$${b.M.toFixed(0)}</b> or less`, who: "Business" });
    if (b.c !== null && b.c > 0) must.push({ key: "steps", text: `AI spend per outcome <b>${dollars(b.c)}</b> or less`, who: "Developers" });
    must.sort((x, y) => pos(x.key) - pos(y.key));
    const fi = pp.first.net.p10, st = pp.straight.net.p10;
    const bad = `10 in 100 futures ${lowTxt(fi)} with the pilot. ${fi < 0 && st < 0 ? `Without it, more than ${ends(-st)}.` : `Without it, they ${lowTxt(st)}.`}`;
    return { tone, verdict, line, why: whyGate1(pp, p, tone), rows: [
      ["Odds", `The pilot says go in <b>${of100(pp.passChance)}</b> futures.`, "pilotBuys", whyPilotOdds(pp)],
      ["Less risk of loss", bad, "pilotBuys", whyCover(pp)],
      ["A sharper forecast", sharpLine(), "pilotTests", whySharp()],
      ["What it must show", mustList(must.slice(0, 3)), "truths", whyPilotMust()],
      ["Next decision", `Gate 2, Production, in ${pl.weeks} weeks, when the pilot ends.${pp.wait && pp.wait.p50 > 0 ? ` In the futures that go ahead, going live ${pl.weeks} weeks later gives up likely <b>${money(pp.wait.p50)}</b> of value.` : ""}`, "pilotLen", whyPilotLen()],
    ] };
  }
  function storyGate2() {
    const p = result.policies[policy], pc = pilotCheck(), po = result.perOutcome, off = !!(inputs.off && inputs.off.gateRule), [d3] = p.dates;
    let tone = "go", verdict = "Go.", line = `Fund rollout units 1 and 2: likely ${money(p.round.p50, 2)}, up to ${ends(p.round.p90)}, to reach gate 3. The plan is likely worth ${money(p.net.p50)} over 36 months.`;
    if (!pc.ok) { tone = "stop"; verdict = "Stop, or change the plan."; line = `${retest(pc)}${pc.run > inputs.ruleRunaway ? `, and runaways cost ${money(pc.run)}, above your ${money(inputs.ruleRunaway)} limit` : ""}. Change the plan and run the pilot again.`; }
    else if (p.net.p50 < 0) { tone = "watch"; verdict = "A close call."; line = `The pilot passed, but the plan likely loses ${money(-p.net.p50)} over 36 months.`; }
    const must = [];
    if (result.breakEvenValue !== null) { const v = result.breakEvenValue; must.push({ text: `Value of a correct outcome ${v <= inputs.valueLikely ? "stays above" : "reaches"} <b>${dollars(v)}</b>`, who: "Business" }); }
    if (result.breakEvenMiss !== null && inputs.missLikely > 0) { const m = result.breakEvenMiss; must.push({ text: `${mWrong()} costs ${m >= inputs.missLikely ? "less than" : "under"} <b>$${m.toFixed(0)}</b>`, who: "Business" }); }
    if (isValueRule()) must.push({ text: `Each outcome nets <b>$0 or more</b> for ${inputs.ruleWeeks} weeks before each gate`, who: "Business" });
    else must.push({ text: `Success rate holds at <b>${pctV(inputs.ruleSuccess)}</b> or more for ${inputs.ruleWeeks} weeks before each gate`, who: "Developers" });
    if (result.noGain) must.push({ text: `Success rate rises up to <b>${Math.round(inputs.successGain * 100)} points</b> in year 1`, who: "Developers" });
    const next = !pc.ok ? "Back to gate 1: change the plan and run the pilot again, or stop here."
      : off ? `${togetherOf() ? "Gates 3 and 4 together, Expand and scale, on their" : "Gate 3, Expand, on its"} decision date, month ${d3}.`
      : `${togetherOf() ? "Gates 3 and 4 together, Expand and scale," : "Gate 3, Expand,"} ${inputs.releaseAt === "proof" ? `by month ${d3}` : `at the month ${d3} review`}. ${togetherOf() ? "They are" : "It is"} ready by then in <b>${of100(p.g3byDate)}</b> futures. If not, hold and check again each month${hasStop() ? `, then stop at month ${stopMonthOf()}` : ""}.`;
    return { tone, verdict, line, why: whyGate2(p, pc), rows: [
      ["Each outcome", `Costs <b>${dollars(po.cost)}</b> of AI spend, against ${dollars(result.planUnitCost)} in the plan. It ${po.net >= 0 ? "nets" : "loses"} about <b>${dollars(Math.abs(po.net))}</b> after misses and review${pilotRead() && pilotRead().V !== null ? ", with value, misses and review as the pilot measured them" : ""}.`, "math", whyOutcome()],
      ["Odds", `The plan loses money in <b>${of100(p.lossChance)}</b> futures.`, "loss", whyLoss(p, false)],
      ["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)}.`, "policies", whyBad(p)],
      ["What has to stay true", mustList(must.slice(0, 3)), "truths", whyTruths()],
      ["Next decision", next, "gates", !pc.ok ? whyRetry() : whyNextGate(p, d3, p.g3byDate, togetherOf())],
    ] };
  }
  // ---------- the stories for the Developer and the FinOps for AI lead ----------
  // The same plan and the same futures as the business owner's story, read from each role's seat. Each walks the
  // same six gates. At a gate the role leads, the card shows that gate's decision. At a gate it feeds, it shows
  // what the gate needs from the role and whether the role is on track.
  const ROLE = {
    developer: { name: "Developer", css: "dev", part: { 1: "Your numbers", 2: "Your numbers", 3: "Your numbers", 4: "Your numbers", 6: "Model choice" } },
    it: { name: "IT", css: "it", part: { 1: "Guardrails", 2: "Guardrails", 3: "Guardrails", 4: "You lead" } },
    finops: { name: "FinOps for AI lead", css: "finops", part: { 2: "Your forecast", 3: "Your forecast", 4: "Your forecast", 5: "You lead", 6: "You lead" } },
  };
  // the band the gate rule tests: the approved forecast per outcome plus the tolerance
  const bandOf = () => { const appr = result.planUnitCost, tol = inputs.ruleTolerance; return { appr, tol, ceil: appr * (1 + tol) }; };
  const useLine = (st, tk, pr) => `${st.toFixed(1)} agent steps × ${Math.round(tk)}k tokens at ${dollars(pr)} per 1M`;
  const ptsN = (x) => { const n = Math.round(x * 1000) / 10; return `${n} ${n === 1 ? "point" : "points"}`; };
  // checked outcomes needed to tell a success rate from the target with 95% confidence
  const checksFor = (a, room) => (room > 0.0005 ? Math.ceil(1.96 * 1.96 * a * (1 - a) / (room * room) / 10) * 10 : null);
  // how sure the success rate is, and how far it sits from the rule's target
  function successText(a, n) {
    const t = inputs.ruleSuccess, room = a - t, sd = Math.sqrt(a * (1 - a) / Math.max(n, 1)), mg = 1.96 * sd;
    const where = room < 0 ? `${ptsN(-room)} below it` : room < mg ? `${ptsN(room)} of room, inside the ${margin95(sd)} margin of error` : `${ptsN(room)} of room, beyond the margin of error`;
    const need = checksFor(a, room);
    return { line: `${pct1(a)} on ${Math.round(n).toLocaleString("en-US")} checked outcomes. Your rule needs ${pctText(t)}: ${where}.`,
      why: `<p class="whylead">The number of checked outcomes sets how sure you can be.</p>` +
        `<p>${Math.round(n).toLocaleString("en-US")} checked outcomes measure the success rate to ${margin95(sd)}.${need && room < mg ? ` Telling ${pct1(a)} from ${pctText(t)} with 95% confidence takes about <b>${need.toLocaleString("en-US")}</b>.` : ""}</p>` +
        `<p>In futures where the true rate sits under ${pctText(t)}, the count that releases the next units cannot run until it rises. A thin margin holds gates.</p>` };
  }
  // spend ranges on one scale, with the year-1 budget marked
  const y1Ranges = () => whyRanges(result.policies.map((q, k) => ({ label: mixName(k), ...q.y1, now: k === policy })), "Spend in the first 12 months of production", { v: inputs.budgetY1, label: "your year-1 budget" });
  const worstText = (p) => `<b>${money(p.worstWeekP95)}</b> with ${onBit(1) ? "caps and named owners" : "alerts only"}. 5 in 100 futures see a week above it.${onBit(1) ? "" : ` With Control on, caps hold it to ${money(result.policies[policy | 1].worstWeekP95)}.`}`;
  const whyWorst = () => { const R = result.ranges; return `<p class="whylead">The worst week comes from runaways: an agent stuck in a loop burns about ${money(R.burn)} an hour until someone stops it.</p>` +
    `<p>With alerts only, a person stops it in about ${R.alertHours} hours with one unit live, and slower as more units go live: a typical runaway costs about ${money(result.runaway.alerts2)} with two units and ${money(result.runaway.alerts6)} with six. Caps stop it within ${R.capHours} hours, at about ${money(result.runaway.caps)}.</p>`; };
  const whyForecast = () => { const { appr, tol } = bandOf(), learnOff = inputs.off && inputs.off.forecastLearning;
    return `<p class="whylead">The forecast is what spend per outcome is measured against.</p><p>Finance approved ${dollars(appr)} per outcome, with your ${pctText(tol)} band. ` +
      (learnOff ? "Forecast learning is switched off, so the forecast never moves and a lasting overrun holds the gate.</p>"
        : `Each monthly refresh moves the forecast toward actuals. A move beyond the band needs finance to re-approve it, and the count that releases the next units starts again.</p>${brakeOn() ? `<p>${brakeText()}</p>` : ""}`); };
  // a hold at gates 3 and 4, in plain words: what broke the count, and how far it got
  function holdTextOf(step) {
    const y = inputs.hist.data.hold;
    if (!y || step !== 2) return `The rule has not held ${inputs.ruleWeeks} weeks in a row yet`;
    const over = Math.round(y.over * 100) <= Math.round(inputs.ruleTolerance * 100) ? (y.over * 100).toFixed(1) : String(Math.round(y.over * 100));
    if (y.kind === "band") return `AI spend per outcome ran ${over}% above the approved forecast in week ${y.week + 1}, outside your ${pctText(inputs.ruleTolerance)} band, so the ${inputs.ruleWeeks}-week count restarted`;
    if (y.kind === "runaway") return `A runaway agent cost ${money(y.cost)} in week ${y.week + 1}, above your ${money(inputs.ruleRunaway)} limit, so the ${inputs.ruleWeeks}-week count restarted`;
    if (y.kind === "reapprove") return `Finance re-approved the forecast at the week ${y.week} review, which restarts the ${inputs.ruleWeeks}-week count`;
    if (y.kind === "held") return `Finance held the forecast at the week ${y.heldAt} review, since each outcome would lose money at that spend. AI spend per outcome ran ${over}% above the approved forecast in week ${y.week + 1}, so the ${inputs.ruleWeeks}-week count restarted`;
    if (y.kind === "early") return `Production has run ${y.week} weeks, and your rule needs ${inputs.ruleWeeks} in a row`;
    if (y.kind === "use") return `Outcomes ran at ${pctText(y.share)} of plan in week ${y.week + 1}, under your ${pctText(inputs.ruleUse)}, so the ${inputs.ruleWeeks}-week count restarted`;
    return `Success fell to ${pct1(y.a)} in week ${y.week + 1}, under your ${pctV(inputs.ruleSuccess)} target, so the ${inputs.ruleWeeks}-week count restarted`;
  }
  function holdCountOf(step) {
    const h = inputs.hist, y = h.data.hold, x = h.data.steps[step], W = walkOf(step);
    if (!y || step !== 2) return `The count has not reached ${inputs.ruleWeeks} weeks by month ${W.month}.`;
    const n = y.kind === "early" ? y.week : y.kind === "reapprove" ? x.H - y.week : x.H - (y.week + 1);
    return `${y.kind === "early" ? "Production has only just started." : "The answer above names what restarted the count."} At month ${W.month} it stands at ${n} ${n === 1 ? "week" : "weeks"}, short of ${inputs.ruleWeeks}.`;
  }
  // the two levers a developer holds on the gate rule, tested in the background with the other checks
  function leverRow(at, now, pick, p) {
    const L = checks && checks.levers;
    if (!L) return [`<span class="muted">Testing the levers&hellip;</span>`, `<p class="whylead">Testing two levers: 10% fewer agent steps per outcome, and no usage creep.</p>`];
    const t = pick(L.trim), c = pick(L.noCreep), flat = Math.max(Math.abs(t - now), Math.abs(c - now)) < 0.02;
    const most = flat ? "Neither lever moves it much at this point." : `${c - now >= t - now ? "Stopping usage creep" : "Trimming agent steps"} moves it most.`;
    return [`Ready by month ${at} in <b>${of100(now)}</b> futures today. With 10% fewer agent steps per outcome, ${of100(t)}. With no usage creep, <b>${of100(c)}</b>.`,
      `<p class="whylead">${most}</p>` +
      `<p>Likely value over 36 months: ${money(p.net.p50)} today, ${money(L.trim.net.p50)} with 10% fewer steps, ${money(L.noCreep.net.p50)} with no usage creep.</p>` +
      `<p>The rule checks spend per outcome every week. Week-to-week swings and usage creep push it over the band, and each time the count starts again. Step limits hold creep down.${onBit(1) ? "" : ` Control adds them: ready by month ${at} in ${of100(pick(result.policies[policy | 1]))} futures.`}</p>`];
  }
  // model choice, per outcome at today's numbers
  function modelRows() {
    return [1, 2, 0].filter((t) => t !== inputs.tier).map((t) => {
      const r = modelRule(inputs, inputs.tier, t, policy), name = TIERS[t].name;
      const line = r.extraSpend >= 0 ? `Adds ${dollars(r.gain)} per outcome in value, misses avoided and review saved, for ${dollars(r.extraSpend)} more AI spend. ${r.worth ? "It pays." : "It does not pay."}`
        : `Cuts AI spend by ${dollars(-r.extraSpend)} per outcome and gives up ${dollars(-r.gain)} of value, misses avoided and review saved. ${r.worth ? "It pays." : "It does not pay."}`;
      const why = `<p class="whylead">A model pays when the value it adds, the misses it avoids and the review it saves beat its extra AI spend, per outcome.</p>` +
        whyList([`Success rate ${pct1(r.aTo)} against ${pct1(r.aFrom)} today`, `Value added ${signed(r.valueAdded, dollars)}`, `Misses avoided ${signed(r.missesPrevented, dollars)}`, `Review saved ${signed(r.reviewSaved, dollars)}`, `Extra AI spend ${signed(r.extraSpend, dollars)}`]) +
        `<p>Each model carries its own measured numbers from your evaluations. Test a switch on real work first.</p>`;
      return { t, r, name, line, why };
    });
  }
  // ----- the developer -----
  function devGate1() {
    const pp = pilotOf(), b = pp.bar, pl = result.pilot.plan, sh = result.pilot.sharp, { appr, tol, ceil } = bandOf(), spec = modelSpec(inputs, inputs.tier), R = result.ranges;
    const be = b.c !== null && b.c > 0 ? b.c : null;
    let tone = "go", verdict = "Room to spare.", line = `The plan expects ${dollars(appr)} of AI spend per outcome. It stops paying above ${dollars(be || 0)}, so the build has ${dollars((be || 0) - appr)} of room.`;
    if (be === null) { tone = "stop"; verdict = "No budget per outcome."; line = "At the plan's value and misses, no level of AI spend per outcome makes the plan pay."; }
    else if (appr > be) { tone = "stop"; verdict = "Over budget before the pilot."; line = `The plan expects ${dollars(appr)} of AI spend per outcome, above the ${dollars(be)} where it stops paying.`; }
    else if (appr > 0.8 * be) { tone = "watch"; verdict = "Tight."; }
    const aBar = b.a !== null && b.a > 0 && b.a < S.A_MAX ? b.a : null, sd = Math.sqrt(spec.success * (1 - spec.success) / pl.evalN), need = aBar !== null ? checksFor(spec.success, spec.success - aBar) : null;
    const why = `<p class="whylead">The build's budget is the gap between what the plan expects and where it stops paying.</p>` +
      whyList([`The plan expects ${useLine(spec.steps, spec.tokensK, spec.price)}: ${dollars(appr)} per outcome.`, be !== null ? `The plan stops paying above ${dollars(be)} per outcome, with everything else at the plan.` : "No AI spend per outcome makes the plan pay."]) +
      `<p class="whynote">How we call it: room to spare when the plan uses less than 80% of the break-even, tight above that.</p>`;
    return { tone, verdict, line, why, q: "What must the build show in the pilot?", rows: [
      ["Budget per outcome", `Keep AI spend per outcome under <b>${dollars(ceil)}</b>: the approved ${dollars(appr)} plus your ${pctText(tol)} band.${be !== null ? ` Above <b>${dollars(be)}</b>, the plan stops paying.` : ""}`, "gates",
        `<p class="whylead">Two lines bound the build.</p>` + whyList([`The band, ${dollars(ceil)}. The gate rule checks spend per outcome every week. A week above it restarts the ${inputs.ruleWeeks}-week count that releases the next units.`,
          be !== null ? `The break-even, ${dollars(be)}. If the pilot measures more, the plan re-forecast at the pilot's numbers falls below $0, and gate 2 says stop.` : "There is no break-even at today's value and misses."])],
      ["Success rate", aBar !== null ? `At least <b>${pct1(aBar)}</b> in the pilot for gate 2 to go ahead (plan ${pctV(spec.success)}). From go-live, your rule needs ${pctV(inputs.ruleSuccess)} or more.` : `From go-live, your rule needs ${pctV(inputs.ruleSuccess)} or more for ${inputs.ruleWeeks} weeks before each next round.`, "truths",
        `<p class="whylead">The pilot checks ${pl.evalN.toLocaleString("en-US")} outcomes, so it measures the success rate to ${margin95(sd)}.</p>` +
        (aBar !== null ? `<p>The plan's ${pctV(spec.success)} sits ${ptsN(spec.success - aBar)} above the line.${need ? ` Telling them apart with 95% confidence takes about ${need.toLocaleString("en-US")} checked outcomes.` : ""}</p>` : "") +
        `<p>More checked outcomes a week narrow it. You set ${Math.round(pl.checks).toLocaleString("en-US")} a week.</p>`],
      ["What the pilot measures", `Success on <b>${pl.evalN.toLocaleString("en-US")}</b> checked outcomes, agent steps and tokens per outcome from telemetry, and every runaway, over ${wkN(pl.live)} with real users. Today AI spend per outcome could land anywhere from ${dollars(sh.before.terms.c.p10)} to ${dollars(sh.before.terms.c.p90)}. The pilot narrows that range by <b>${pctText(narrowOf(sh.before.terms.c, sh.after.terms.c))}</b>.`, "pilotTests",
        `<p class="whylead">At gate 2, these replace the plan's numbers, and each range narrows to what the pilot measured.</p><p>The plan is re-forecast at the pilot's numbers, and that decides go or stop. Business records value and misses against the baseline, and end users log review minutes, in the same weeks.</p>` +
        `<table class="tight whytbl"><thead><tr><th scope="col">80 in 100 futures</th><th scope="col" class="num">Today</th><th scope="col" class="num">After the pilot</th></tr></thead><tbody>` +
        testRows().filter((r) => r.who === "Developers").map((r) => `<tr><th scope="row">${r.name}</th><td class="num">${r.today}</td><td class="num">${r.after}</td></tr>`).join("") + `</tbody></table>` +
        `<p class="whynote">After the pilot: the range gate 2 would show if the pilot reads your plan's numbers. Adoption at scale, usage creep and price moves stay estimates until production measures them.</p>`],
      ["Runaways", `A runaway likely costs about <b>${money(result.runaway.alerts2)}</b> with alerts only${result.runaway.alerts2 > inputs.ruleRunaway ? `, above your ${money(inputs.ruleRunaway)} limit` : ""}. Caps stop one within ${R.capHours} hours, at about ${money(result.runaway.caps)}.`, "policies", whyWorst()],
      ["Next decision", `Gate 2, Production, in ${wkN(pl.weeks)}. Your measured steps, tokens and success replace the plan's.`, "pilotBuys",
        `<p class="whylead">Gate 2 checks the plan again at what the pilot measured.</p><p>It goes ahead where that re-forecast stays at $0 or more and no runaway passed your ${money(inputs.ruleRunaway)} limit. Today that happens in ${of100(pp.passChance)} futures.</p>`],
    ] };
  }
  function devGate2() {
    const p = result.policies[policy], { appr, tol, ceil } = bandOf(), c = result.unitCost, be = result.breakEvenCost, spec = modelSpec(inputs, inputs.tier);
    const learnOff = inputs.off && inputs.off.forecastLearning, [d3] = p.dates, po = result.perOutcome, payCap = po.net + po.cost;
    let tone = "go", verdict, line;
    if (c > ceil && brakeOn() && po.net < 0) { tone = "stop"; verdict = "Over budget."; line = `Each outcome uses ${dollars(c)} of AI spend, above your band of ${dollars(ceil)}. At this spend each outcome loses about ${dollars(-po.net)}, so finance holds the forecast and gate 3 waits until spend comes down.`; }
    else if (be !== null && c > be) { tone = "stop"; verdict = "Over budget."; line = `Each outcome uses ${dollars(c)} of AI spend. Above ${dollars(be)}, the plan stops paying.`; }
    else if (c > ceil) { tone = "watch"; verdict = "Over the band."; line = `Each outcome uses ${dollars(c)} of AI spend, ${signed(c / appr - 1, pct1)} against the approved ${dollars(appr)}. Your rule allows up to ${dollars(ceil)}, so ${learnOff ? "the overrun holds gate 3 until spend comes down" : "finance re-approves the forecast at the first monthly refresh, since each outcome still pays, and the count starts again"}.`; }
    else { verdict = c <= appr ? "Inside the plan." : "Inside the band."; line = `Each outcome uses ${dollars(c)} of AI spend, inside your band of ${dollars(ceil)}.${be !== null ? ` The plan stops paying above ${dollars(be)}.` : ""}`; }
    const why = `<p class="whylead">The band is your operating budget. The break-even is the hard limit.</p>` +
      whyList([`The band, ${dollars(ceil)}: the approved ${dollars(appr)} plus ${pctText(tol)}. Above it, the count that releases the next units starts again.`, be !== null ? `The break-even, ${dollars(be)}: above it, the plan likely loses money over 36 months.` : "No AI spend per outcome makes the plan pay at today's value and misses.",
        ...(brakeOn() ? [payCap > 0 ? `The brake, ${dollars(payCap)}: above it, each outcome loses money at today's numbers, so finance holds the forecast and the next gate waits.` : "At today's numbers each outcome loses money before any AI spend, so finance holds any forecast above the band."] : [])]);
    const rowT = (n, a, b2, f) => `<tr><th scope="row">${n}</th><td class="num">${f(a)}</td><td class="num">${f(b2)}</td><td class="num">${signed(b2 / a - 1, pct1)}</td></tr>`;
    const tbl = `<table class="tight whytbl"><thead><tr><th scope="col">Per outcome</th><th scope="col" class="num">Plan</th><th scope="col" class="num">Measured</th><th scope="col" class="num">Change</th></tr></thead><tbody>` +
      rowT("Agent steps", spec.planSteps, spec.steps, (v) => v.toFixed(1)) + rowT("Thousand tokens per step", spec.planTokensK, spec.tokensK, (v) => String(Math.round(v))) +
      rowT("Price per 1M tokens", spec.planPrice, spec.price, dollars) + rowT("AI spend", appr, c, dollars) + `</tbody></table>`;
    const sx = successText(spec.success, spec.evalN), lev = inputs.tier ? null : leverRow(d3, p.g3byDate, (q) => q.g3byDate, p);
    const mods = modelRows(), pay = mods.filter((x) => x.r.worth);
    const opt = !onBit(2) ? `Caching and prompt trimming (Optimize) bring all-in AI spend per correct outcome to likely <b>${dollars(result.policies[policy | 2].cpo.p50)}</b>, against ${dollars(p.cpo.p50)} now.` : "You already run caching and prompt trimming.";
    const rows = [
      ["Each outcome uses", `<b>${dollars(c)}</b> of AI spend: ${useLine(spec.steps, spec.tokensK, spec.price)}.`, "math",
        `<p class="whylead">What the pilot measured, against the plan:</p>${tbl}`],
      ["Success rate", sx.line, "truths", sx.why],
    ];
    if (lev) rows.push(["What moves gate 3", lev[0], "gates", lev[1]]);
    rows.push(["Levers that pay", `${opt} ${pay.length ? `The ${pay[0].name.toLowerCase()} pays.` : "Neither other model pays at today's numbers."}`, "model",
      `<p class="whylead">A lever pays when it saves more than it costs.</p>` + whyList([`Optimize: ${money(inputs.optBuild)} of engineering in months 4 to 6. It cuts AI spend per outcome by about ${pctText(inputs.optimizeMid)}.`,
        ...mods.map((x) => `${x.name}: ${x.line}`)])]);
    rows.push(["Next decision", `Gate 3 at the month ${d3} review. From go-live, the rule tests your numbers every week.`, "gates",
      `<p class="whylead">The rule releases the next units once all ${ruleCount()} hold for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}`]);
    return { tone, verdict, line, why, q: "Does the build fit its budget per outcome?", rows };
  }
  function devWalk(step) {
    const p = result.policies[policy], h = inputs.hist, x = h.data.steps[step], W = walkOf(step), m = x.meas, cm = x.came, K = contract(), { appr, ceil } = bandOf();
    const g3open = x.state.g3 !== null, g4open = x.state.g4 !== null, open = step <= 3 ? g3open : g4open, tg = togetherOf();
    const units = step <= 3 ? (tg ? "3 to 6" : "3 and 4") : "5 and 6";
    let tone = "go", verdict, line;
    if (open) { verdict = "Your numbers held."; line = `For ${inputs.ruleWeeks} weeks in a row: spend per outcome inside the band, success at target, no runaway above ${money(inputs.ruleRunaway)}. Units ${units} go live.`; }
    else { tone = "watch"; verdict = "The count restarted."; line = `${holdTextOf(step)}.`; }
    const why = open ? `<p class="whylead">All ${ruleCount()} checks of your rule held for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}`
      : `<p class="whylead">Your rule needs all ${ruleCount()} checks to hold for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}<p>${holdCountOf(step)}</p>`;
    const sx = successText(m.success, m.checks), sp = readings().find((r) => r.name === "Spend per outcome");
    const rows = [
      ["Spend per outcome", `<b>${dollars(cm.perOutcome)}</b> over ${W.label}, against the approved ${dollars(appr)} and your band of ${dollars(ceil)}. Now ${useLine(m.steps, inputs.tokensK, m.price)}.`, "came",
        `<p class="whylead">Steps per outcome creep up as the agent takes on more.</p><p>Measured creep: about ${pctText(m.drift)} a year.${sp ? ` Today: ${sp.text}` : ""}</p>`],
      ["Success rate", sx.line, "came", sx.why],
      ["Runaways", runText(cm), "policies", whyWorst()],
    ];
    const nextOpen = !g3open ? { at: p.nextReview, now: p.g3next, pick: (q) => q.g3next } : !g4open ? { at: p.dates[1], now: p.g4byDate, pick: (q) => q.g4byDate } : null;
    if (nextOpen && !inputs.tier) { const lev = leverRow(nextOpen.at, nextOpen.now, nextOpen.pick, p); rows.push([`What moves ${!g3open && tg ? "gates 3 and 4" : `gate ${!g3open ? 3 : 4}`}`, lev[0], "gates", lev[1]]); }
    else if (!nextOpen && !inputs.tier) {
      const L = checks && checks.levers;
      rows.push(["Usage creep", L ? `Creep adds about ${pctText(m.drift)} a year to steps per outcome. With no creep, the plan is likely worth <b>${money(L.noCreep.net.p50)}</b>, against ${money(p.net.p50)} today.` : `<span class="muted">Testing the levers&hellip;</span>`, "gates",
        `<p class="whylead">With every unit live, creep is the biggest cost you control.</p><p>Step limits hold it down. The commitment at month ${K.commit} is sized from usage, so tell the FinOps for AI lead before you change it.</p>`]);
    }
    const next = !g3open ? `${tg ? "Gates 3 and 4" : "Gate 3"} again at month ${p.nextReview}.` : !g4open ? `Gate 4, Scale, at month ${p.dates[1]}: the same rule with four units live.` : K.t2 ? `Model choice at the month ${K.renew} renewal.` : "Model choice at the next renewal.";
    rows.push(["Next decision", next, !g3open || !g4open ? "gates" : "model", !g3open || !g4open ? `<p class="whylead">The rule keeps testing your numbers every week:</p>${whyList(ruleChecks())}` : whyModel()]);
    return { tone, verdict, line, why, q: step <= 3 ? "Are your numbers holding the rule?" : "Do your numbers hold at full volume?", rows };
  }
  function devCommit() {
    const p = result.policies[policy], h = inputs.hist, x = h.data.steps[5], m = x.meas, K = contract(), n1 = termName(K.t1), c = result.commits[policy];
    const cs = x.came.weeks ? x.came : h.data.steps[prevStepOf(5)].came, use = Array.from(p.usage), cov80 = use.filter((u) => u * 0.8 >= c.commit).length / Math.max(use.length, 1);
    return { tone: "go", verdict: "Keep usage per outcome steady.", line: `The FinOps for AI lead commits ${money(c.commit)} for ${n1}. It is sized from the usage your build drives.`,
      why: `<p class="whylead">A commitment is paid whether it is used or not.</p><p>It is sized from the low end of usage, so steady usage per outcome keeps it used up. Usage reaches it in ${of100(c.covered)} futures today.</p>`,
      q: "How does the build change the commitment?", rows: [
        ["Usage per outcome", `<b>${dollars(cs.perOutcome)}</b> of AI spend per outcome lately. Creep adds about ${pctText(m.drift)} a year.`, "came",
          `<p class="whylead">Usage is outcomes times AI spend per outcome.</p><p>Creep raises the bill. Caching and prompt trimming lower it.</p>`],
        ["Efficiency work", `If caching or prompt trimming cut usage by a fifth after the commit, usage would reach ${money(c.commit)} in ${of100(cov80)} futures, against ${of100(c.covered)} now.`, "commit",
          `<p class="whylead">Lower usage after the commit leaves part of it unused.</p><p>Share efficiency plans with the FinOps for AI lead before month ${K.commit}, so the size reflects them.</p>`],
        ["Next decision", K.t2 ? `Model choice at the month ${K.renew} renewal.` : "Model choice at the next renewal.", "model", whyModel()],
      ] };
  }
  function devRenew() {
    const K = contract(), mods = modelRows(), pay = mods.filter((x) => x.r.worth), after = K.renew + K.term;
    const rows = mods.map((x) => [x.name, x.line, "model", x.why]);
    rows.push(["What to bring", "Evaluations of each model on real work: success rate, agent steps and tokens per outcome.", "model",
      `<p class="whylead">Measured numbers beat assumed ones.</p><p>Each model's success rate and AI spend per outcome come from your evaluations. A switch is a new approved forecast, so it starts a fresh count.</p>`]);
    rows.push(["Next decision", after <= 36 ? `The month ${after} renewal, with ${yearsOf(after)} of results.` : "The next renewal, after this plan's 36 months.", "commit",
      `<p class="whylead">Each renewal is a fresh decision, with more results behind it.</p>`]);
    return { tone: pay.length ? "watch" : "go", verdict: pay.length ? `Test the ${pay[0].name.toLowerCase()}.` : "Keep the current model.",
      line: pay.length ? `${pay[0].line}` : "Neither other model pays at today's numbers.",
      why: `<p class="whylead">A model pays when the value it adds, the misses it avoids and the review it saves beat its extra AI spend, per outcome.</p>${whyList(mods.map((x) => `${x.name}: ${x.line}`))}`,
      q: "Should we switch models at the renewal?", rows };
  }
  // ----- the FinOps for AI lead -----
  function finVerdict(breach) { return breach <= 0.1 ? ["go", "Inside the budget."] : breach <= 0.3 ? ["watch", "Tight against the budget."] : ["stop", "Over the budget."]; }
  function finGate1() {
    const p = result.policies[policy], pp = pilotOf(), pl = result.pilot.plan, y1 = p.y1, bud = inputs.budgetY1, K = contract(), n1 = termName(K.t1), y = p.y2, a2 = y.atGate2, g4c = y.afterGate4, { appr, tol } = bandOf();
    const [tone, verdict] = finVerdict(p.breachChance);
    return { tone, verdict, line: `Year 1 of production likely costs ${money(y1.p50, 2)} against your ${money(bud)} budget. ${cap(of100(p.breachChance))} futures break it.`,
      why: `<p class="whylead">In ${of100(p.breachChance)} futures, year 1 spends more than your ${money(bud)} budget.</p>` + y1Ranges() + `<p class="whynote">How we call it: inside the budget when 10 in 100 futures or fewer break it, tight up to 30.</p>`,
      q: "What will year 1 cost if it goes ahead?", rows: [
        ["Year-1 spend", `Likely <b>${money(y1.p50, 2)}</b>. 90 in 100 futures stay under ${ends(y1.p90)}.`, "chart",
          `<p class="whylead">Year 1 adds up the build, platform fees, AI usage and runaways.</p><p>Usage grows as units go live and adoption ramps, so most of it comes late in the year.</p>` + y1Ranges()],
        ["Worst week", worstText(p), "policies", whyWorst()],
        ["The pilot", `About <b>${money(pp.spend.p50)}</b> before production starts, up to ${ends(pp.spend.p90)}.`, "decision",
          `<p class="whylead">The pilot's team and platform cost ${money(pl.weekly)} a week for ${wkN(pl.weeks)}.</p><p>AI usage and any runaways in the pilot come on top.</p>`],
        ["Commitment", `Not yet. ${paygText(K)}.${g4c && g4c.commit > 0 ? ` At month ${K.commit}, once gate 4 has opened, ${n1} is sized from proven use: likely <b>${money(g4c.commit)}</b>.` : ""}`, "commit",
          `<p class="whylead">Committing from proven use keeps the commitment used up.</p><p>${a2.commit > 0 ? `Sized today from the plan, it would be ${money(a2.commit)}, used up in ${of100(a2.covered)} futures.` : "Sized today from the plan, the low end of usage is too small to commit."}</p>`],
        ["Next decision", `Gate 2: approve the forecast per outcome and the band the gate rule tests. Today ${dollars(appr)} with a ${pctText(tol)} band.${result.pilot && result.pilot.sharp ? ` Today AI spend per outcome could land anywhere from ${dollars(result.pilot.sharp.before.terms.c.p10)} to ${dollars(result.pilot.sharp.before.terms.c.p90)}. The pilot narrows that range by <b>${pctText(narrowOf(result.pilot.sharp.before.terms.c, result.pilot.sharp.after.terms.c))}</b>, so the forecast you approve rests on measured spend.` : ""}`, "gates", whyForecast()],
      ] };
  }
  function finGate2() {
    const p = result.policies[policy], y1 = p.y1, bud = inputs.budgetY1, c = result.unitCost, { appr, tol, ceil } = bandOf(), learnOff = inputs.off && inputs.off.forecastLearning, [d3] = p.dates;
    let tone = "go", verdict = "Approve the forecast.", line = `The pilot measured ${dollars(c)} of AI spend per outcome, inside your ${pctText(tol)} band around the approved ${dollars(appr)}.`;
    const po = result.perOutcome;
    if (c > ceil && brakeOn() && po.net < 0) {
      tone = "stop"; verdict = "Hold the forecast.";
      line = `The pilot measured ${dollars(c)} of AI spend per outcome, ${signed(c / appr - 1, pct1)} against the approved ${dollars(appr)}. At that spend each outcome loses about ${dollars(-po.net)}, so finance holds the forecast and gate 3 waits until spend comes down.`;
    } else if (c > ceil) {
      tone = learnOff ? "stop" : "watch"; verdict = learnOff ? "The forecast will hold gate 3." : "Expect a re-approval.";
      line = `The pilot measured ${dollars(c)} of AI spend per outcome, ${signed(c / appr - 1, pct1)} against the approved ${dollars(appr)}. ${learnOff ? "With forecast learning off, the forecast never moves, so the overrun holds gate 3 until spend comes down." : `That is outside your ${pctText(tol)} band, so the first monthly refresh needs finance to re-approve the forecast. Each outcome still nets about ${dollars(po.net)} at that spend, so finance can.`}`;
    }
    const others = result.policies.map((q, k) => `${mixName(k)}: ${dollars(q.cpo.p50)}`);
    return { tone, verdict, line, why: `<p class="whylead">The band decides whether the count that releases the next units keeps running.</p>` + whyList([`Approved ${dollars(appr)}, band up to ${dollars(ceil)}`, `Measured ${dollars(c)} per outcome`]) +
      `<p>Gate 3 is ready by month ${d3} in ${of100(p.g3byDate)} futures, likely month ${p.g3.p50 > 36 ? "past 36" : p.g3.p50}.</p>`,
      q: "Which forecast and guardrails do you approve?", rows: [
        ["Forecast", `Approved <b>${dollars(appr)}</b> per outcome. The pilot measured ${dollars(c)}. Likely re-approvals before gate 4: ${Math.round(p.reapprove.p50)}.${brakeOn() ? ` Finance holds the forecast at least once in ${of100(p.heldChance)} futures.` : ""}`, "gates", whyForecast()],
        ["Year-1 budget", `Likely <b>${money(y1.p50, 2)}</b> against ${money(bud)}. ${cap(of100(p.breachChance))} futures break it.`, "chart", `<p class="whylead">Guardrails and optimization change what year 1 costs.</p>` + y1Ranges()],
        ["Worst week", worstText(p), "policies", whyWorst()],
        ["Cost per correct outcome", `All-in AI spend per correct outcome likely <b>${dollars(p.cpo.p50)}</b>.`, "cpo",
          `<p class="whylead">All AI spend, divided by the outcomes that came out right.</p><p>It counts the build, platform fees, usage and runaways. With each mix of Control and Optimize: ${others.join(", ")}.</p>`],
        ["Next decision", `Gate 3 at the month ${d3} review. Each monthly refresh compares spend per outcome with your forecast.`, "gates",
          `<p class="whylead">The rule releases the next units once all ${ruleCount()} hold for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}`],
      ] };
  }
  function finWalk(step) {
    const p = result.policies[policy], h = inputs.hist, x = h.data.steps[step], W = walkOf(step), K = contract(), n1 = termName(K.t1), bud = inputs.budgetY1, spent = p.pastSpend;
    const g3open = x.state.g3 !== null, g4open = x.state.g4 !== null, mo = W.month, tg = togetherOf(), pace = bud * Math.min(mo, 12) / 12;
    let tone = "go", verdict, line;
    if (mo < 12) {
      [tone, verdict] = p.breachChance <= 0.1 ? ["go", "On track for the budget."] : p.breachChance <= 0.3 ? ["watch", "Tight against the budget."] : ["stop", "Likely over the budget."];
      line = `${money(spent, 2)} spent by month ${mo}. Year 1 likely ends at ${money(p.y1.p50, 2)} against your ${money(bud)} budget, and ${of100(p.breachChance)} futures break it.`;
    } else { const y1 = x.came.y1; verdict = y1 <= bud ? "Year 1 came in on budget." : "Year 1 broke the budget."; tone = y1 <= bud ? "go" : "watch"; line = `Year 1 of production cost ${money(y1, 2)} against your ${money(bud)} budget.`; }
    const sp = readings().find((r) => r.name === "Spend per outcome");
    const rows = [
      ["Spend to date", `${money(spent, 2)} by month ${mo}${mo < 12 ? `, against ${money(pace, 2)} if the year-1 budget were spread evenly` : ""}. Value delivered likely ${money(p.pastValue.p50, 2)}.`, "came",
        `<p class="whylead">Results to date come from one sample future of this plan, run on ${walkMix()}.</p><p>Spend does not follow a straight line. The build is paid in the first three months, and usage grows as units go live.</p>`],
      ["Forecast", `Re-approvals so far: ${x.state.reap}.${x.state.held ? ` Held at ${x.state.held} monthly ${x.state.held === 1 ? "review" : "reviews"}.` : ""} Likely before gate 4: ${Math.round(p.reapprove.p50)}.${sp ? ` ${sp.label === "Pass" ? "Spend per outcome is inside the band today." : "Spend per outcome is above the band today."}` : ""}${!g3open && step === 2 && h.data.hold && h.data.hold.kind === "band" ? ` A spike in week ${h.data.hold.week + 1} broke the band and held gate 3.` : ""}${!g3open && step === 2 && h.data.hold && h.data.hold.kind === "held" ? ` Finance held the forecast at the week ${h.data.hold.heldAt} review, since each outcome would lose money at that spend.` : ""}`, "gates", whyForecast() + (sp ? `<p>Today: ${sp.text}</p>` : "")],
    ];
    if (mo < 12) rows.push(["Year-1 budget", `${cap(of100(p.breachChance))} futures break it. 90 in 100 stay under ${ends(p.y1.p90)}.`, "chart", `<p class="whylead">Guardrails and optimization change where year 1 ends.</p>` + y1Ranges()]);
    rows.push(["Worst week", mo < 12 ? worstText(p) : `Year 1's worst week cost <b>${money(x.came.worstWeek)}</b>${onBit(1) ? "" : ", with alerts only"}.`, "policies", whyWorst()]);
    const next = !g3open ? `${tg ? "Gates 3 and 4" : "Gate 3"} again at month ${p.nextReview}.` : !g4open ? `Gate 4, Scale, at month ${p.dates[1]}: IT judges the worst week and the budget.` : `Gate 5, Commit, at month ${K.commit}: you size ${n1} from the low end of usage.`;
    rows.push(["Next decision", next, !g3open || !g4open ? "gates" : "commit", !g3open || !g4open ? `<p class="whylead">The rule releases the next units once all ${ruleCount()} hold for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}`
      : `<p class="whylead">With every unit live, usage is proven.</p><p>${paygText(K)}. At month ${K.commit}, ${n1} is sized from the low end of usage, so it gets used up in most futures.</p>`]);
    return { tone, verdict, line, why: mo < 12 ? `<p class="whylead">Results to date narrow where year 1 ends.</p>${y1Ranges()}<p class="whynote">How we call it: on track when 10 in 100 futures or fewer break the budget, tight up to 30.</p>`
      : `<p class="whylead">Year 1 is over, so its spend is known.</p><p>The commitment at month ${K.commit} is sized from the usage still to come.</p>`,
      q: step <= 3 ? "Is spend tracking the forecast?" : "Does spend hold at full volume?", rows };
  }
  // ----- IT -----
  // IT runs the platform and its guardrails, and leads gate 4, Scale. The same plan and futures as every other view.
  const feesLine = () => `${money(inputs.fixedMonthly)} a month for platform and support${onBit(1) ? `, plus ${money(inputs.controlMonthly)} of admin time for caps, owners and limits` : ""}.`;
  const whyFees = () => `<p class="whylead">Fixed fees are paid whatever the volume.</p><p>Platform and support cost ${money(inputs.fixedMonthly)} a month. Control adds ${money(inputs.controlMonthly)} a month of admin time to run caps, named owners and spend limits.</p>`;
  const whyLimit = () => `<p class="whylead">A spend limit holds spend near the plan. It can hold work too.</p><p>Work more than ${pctText(inputs.limitHeadroom)} above plan waits for a credit, approved in about ${inputs.creditDays} ${inputs.creditDays === 1 ? "day" : "days"}. While work waits, some blocked users move to other tools for good: about ${pctText(inputs.shadowShare)} of them in this plan.</p>`;
  const whyRule = () => `<p class="whylead">The rule releases the next units once all ${ruleCount()} hold for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}`;
  function itGate1() {
    const pp = pilotOf(), pl = result.pilot.plan, R = result.ranges, rw = result.runaway, lim = inputs.ruleRunaway, p = result.policies[policy];
    let tone = "go", verdict, line;
    if (onBit(1)) {
      const over = rw.caps > lim;
      tone = over ? "watch" : "go"; verdict = over ? "Caps are not enough." : "Guardrails in place.";
      line = `Caps stop a runaway within ${R.capHours} hours, at about ${money(rw.caps)}, ${over ? "still above" : "under"} your ${money(lim)} limit.`;
    } else if (rw.alerts2 > lim) {
      tone = "watch"; verdict = "Set caps before go-live.";
      line = `With alerts only, a runaway likely costs about ${money(rw.alerts2)}, above your ${money(lim)} limit. Caps stop one within ${R.capHours} hours, at about ${money(rw.caps)}.`;
    } else {
      verdict = "Alerts are enough for the pilot.";
      line = `With alerts only, a runaway likely costs about ${money(rw.alerts2)}, under your ${money(lim)} limit. Caps matter more as units go live.`;
    }
    return { tone, verdict, line, why: whyWorst(), q: "What must the pilot measure, and which guardrails go in?", rows: [
      ["What the pilot measures", `Agent steps and tokens per outcome, success on <b>${pl.evalN.toLocaleString("en-US")}</b> checked outcomes and every runaway, over ${wkN(pl.live)} with real users. The steps, tokens and runaways come from platform telemetry.`, "pilotTests",
        `<p class="whylead">The pilot reads its numbers from the platform.</p><p>Tracing records each run's steps and tokens. Cost data records what each run spent. At gate 2 these replace the plan's numbers.</p>`],
      ["Worst week, year 1", worstText(p), "policies", whyWorst()],
      ["Fixed fees", feesLine(), "math", whyFees()],
      ["Next decision", `Gate 2, Production, in ${wkN(pl.weeks)}. It goes ahead only where no runaway in the pilot passes your ${money(lim)} limit.`, "pilotBuys",
        `<p class="whylead">Gate 2 checks the plan again at what the pilot measured.</p><p>It goes ahead where that re-forecast stays at $0 or more and no runaway passed your ${money(lim)} limit. Today that happens in ${of100(pp.passChance)} futures.</p>`],
    ] };
  }
  function itGate2() {
    const p = result.policies[policy], pc = result.policies[policy | 1], R = result.ranges, rw = result.runaway, lim = inputs.ruleRunaway, [d3] = p.dates;
    let tone = "go", verdict, line;
    if (onBit(1)) { verdict = "Caps, owners and limits are on."; line = `Caps stop a runaway within ${R.capHours} hours. The worst week of year 1 stays under ${money(p.worstWeekP95)} in 95 in 100 futures.`; }
    else if (rw.alerts6 > lim) {
      tone = "watch"; verdict = "Turn on Control before more units go live.";
      line = `With alerts only, a runaway with six units live likely costs about ${money(rw.alerts6)}, above your ${money(lim)} limit, and restarts the count. With Control, the worst week stays under ${money(pc.worstWeekP95)}, against ${money(p.worstWeekP95)}.`;
    } else { verdict = "Alerts hold for now."; line = `With alerts only, a runaway with six units live likely costs about ${money(rw.alerts6)}, under your ${money(lim)} limit.`; }
    return { tone, verdict, line, why: whyWorst(), q: "Which guardrails do we set for production?", rows: [
      ["Worst week, year 1", worstText(p), "policies", whyWorst()],
      ["Runaways", `About <b>${money(rw.alerts2)}</b> each with two units live and ${money(rw.alerts6)} with six, with alerts only. Caps stop one within ${R.capHours} hours, at about ${money(rw.caps)}.`, "policies", whyWorst()],
      ["Spend limit", onBit(1) ? `Work more than ${pctText(inputs.limitHeadroom)} above plan waits for a credit, approved in about ${inputs.creditDays} ${inputs.creditDays === 1 ? "day" : "days"}.`
        : `None while Control is off. With Control, work more than ${pctText(inputs.limitHeadroom)} above plan waits for a credit.`, "policies", whyLimit()],
      ["Fixed fees", feesLine(), "math", whyFees()],
      ["Next decision", `Gate 3 at the month ${d3} review. Any runaway above ${money(lim)} restarts the count that releases the next units.`, "gates", whyRule()],
    ] };
  }
  function itWalk(step) {
    const p = result.policies[policy], h = inputs.hist, x = h.data.steps[step], W = walkOf(step), cm = x.came, K = contract(), R = result.ranges, lim = inputs.ruleRunaway;
    const g3open = x.state.g3 !== null, g4open = x.state.g4 !== null, open = step <= 3 ? g3open : g4open, tg = togetherOf(), y = h.data.hold;
    const units = step <= 3 ? (tg ? "3 to 6" : "3 and 4") : "5 and 6";
    let tone = "go", verdict, line;
    if (open) { verdict = `Go. Units ${units} go live.`; line = `Your rule held for ${inputs.ruleWeeks} weeks in a row, with no runaway above ${money(lim)}.`; }
    else { tone = "watch"; verdict = y && y.kind === "runaway" && step === 2 ? "A runaway restarted the count." : "The count restarted."; line = `${holdTextOf(step)}.`; }
    const wk = Math.max(cm.weeks, 1), live = cm.unitsLive;
    const rows = [
      ["Runaways", `${runText(cm)} ${onBit(1) ? `Caps stop one within ${R.capHours} hours.` : `With alerts only, one with six units live likely costs about ${money(result.runaway.alerts6)}.`}`, "policies", whyWorst()],
      ["Worst week", W.month < 12 ? `So far <b>${money(cm.worstWeek)}</b>. For year 1: ${worstText(p)}` : `Year 1's worst week cost <b>${money(cm.worstWeek)}</b>${onBit(1) ? "" : ", with alerts only"}.`, "policies", whyWorst()],
      ["Load", `About <b>${Math.round(cm.outcomes / wk).toLocaleString("en-US")}</b> outcomes a week across ${live} live ${live === 1 ? "unit" : "units"}, using about ${money(cm.usage / wk)} of AI a week.`, "came",
        `<p class="whylead">Load grows with each unit that goes live.</p><p>At full volume all six units run. That is where gate 4 tests the guardrails and the budget.</p>`],
    ];
    const next = !g3open ? `${tg ? "Gates 3 and 4" : "Gate 3"} again at month ${p.nextReview}.` : !g4open ? `Gate 4, Scale, at month ${p.dates[1]}: you judge the worst week and the budget at full volume.` : `Gate 5, Commit, at month ${K.commit}. The FinOps for AI lead sizes the commitment from usage.`;
    rows.push(["Next decision", next, !g3open || !g4open ? "gates" : "commit", !g3open || !g4open ? whyRule()
      : `<p class="whylead">With every unit live, usage is proven.</p><p>${paygText(K)}. At month ${K.commit}, the commitment is sized from the low end of usage, so it gets used up in most futures.</p>`]);
    return { tone, verdict, line, why: open ? whyRule() : `${whyRule()}<p>${holdCountOf(step)}</p>`,
      q: step <= 3 ? "Are the guardrails holding as use grows?" : Gates.LIST[3].q, rows };
  }
  // the story for the view in use: the business owner's, or one role's

  // ---------- the story row at every gate: what Control and Optimize add, from each role's seat ----------
  const budgetMove = (a, b) => (Math.round(a * 100) === Math.round(b * 100) ? `leaves the chance of breaking the year-1 budget at ${odds(b)}` : `moves the chance of breaking the year-1 budget from ${odds(a).replace(/ in 100$/, "")} to <b>${odds(b)}</b>`);
  function needsRow() {
    const R = result.policies, p0 = R[0], c = R[1], o = R[2], b = R[3], gap = outcomeGap();
    if (gap) return ["Control and Optimize", `Neither can make this plan pay. Each outcome loses about <b>${dollars(-gap.net)}</b> at today's numbers, and both work on AI spend.<span class="printonly"> Fix ${andList(gapNames())} first.</span>`, "policies", whyNeeds()];
    let text;
    if (view === "developer") text = `All-in AI spend per correct outcome, likely: <b>${dollars(p0.cpo.p50)}</b> with ${base0()}, ${dollars(c.cpo.p50)} with Control, ${dollars(o.cpo.p50)} with Optimize and <b>${dollars(b.cpo.p50)}</b> with both.`;
    else if (view === "finops") text = (Math.round(p0.breachChance * 100) === Math.round(c.breachChance * 100) && money(c.worstWeekP95) === money(p0.worstWeekP95)
      ? `Control leaves the chance of breaking the year-1 budget at ${odds(c.breachChance)} and the worst week at <b>${money(c.worstWeekP95)}</b>, the same as with ${base0()}.`
      : `Control ${budgetMove(p0.breachChance, c.breachChance)}, and ${holdsWeek(c, p0)}.`) + ` Optimize ${addsText(o.net.p50 - p0.net.p50)}.`;
    else if (view === "it") text = `Control ${holdsWeek(c, p0)}, and caps a runaway at about ${money(result.runaway.caps)}. Optimize cuts tokens per outcome by about ${pctText(inputs.optimizeMid)} and ${addsText(o.net.p50 - p0.net.p50)}.`;
    else {
      // after the pilot's results, each need starts from here; once losses are rare, the low end tells more than their chance
      const tail = Math.max(p0.lossChance, b.lossChance) < 0.01 ? `With both, the low end is ${vsPlan(endTxt(b.net.p10), endTxt(p0.net.p10))}.`
        : `With both, the chance of a loss is ${vsPlan(odds(b.lossChance), odds(p0.lossChance))}.`;
      text = `${stepNow() >= 2 ? "From here, Control" : "Control"} alone ${addsText(c.net.p50 - p0.net.p50)}, and Optimize alone ${addsText(o.net.p50 - p0.net.p50)}. ${tail}`;
    }
    const both = view === "developer" ? `With both on, AI spend per correct outcome is likely ${vsPlan(dollars(b.cpo.p50), dollars(p0.cpo.p50))}.`
      : view === "it" ? (money(b.worstWeekP95) !== money(p0.worstWeekP95) ? `With both on, the worst week is held to <b>${money(b.worstWeekP95)}</b>, against ${money(p0.worstWeekP95)} with ${base0()}.`
        : `With both on, the plan likely nets ${vsPlan(money(b.net.p50), money(p0.net.p50))}.`)
      : view === "finops" ? (odds(b.breachChance) !== odds(p0.breachChance) ? `With both on, the chance of breaking the year-1 budget is <b>${odds(b.breachChance)}</b>, against ${odds(p0.breachChance)} with ${base0()}.`
        : money(b.worstWeekP95) !== money(p0.worstWeekP95) ? `With both on, the worst week is held to <b>${money(b.worstWeekP95)}</b>, against ${money(p0.worstWeekP95)} with ${base0()}.`
        : `With both on, the plan likely nets ${vsPlan(money(b.net.p50), money(p0.net.p50))}.`)
      : Math.max(p0.lossChance, b.lossChance) < 0.01 ? `With both on, the low end is ${vsPlan(endTxt(b.net.p10), endTxt(p0.net.p10))}.`
      : `With both on, the chance of a loss is ${vsPlan(odds(b.lossChance), odds(p0.lossChance))}.`;
    // on screen the row keeps the two together; each one on its own sits in its card beside the story. The print keeps both.
    return ["Control and Optimize", `<span class="printonly">${text}</span><span class="noprint">${both}</span>`, "policies", whyNeeds()];
  }
  // one need on its own, against Plan only, from this view's seat
  function needAlone(bit) {
    const R = result.policies, p0 = R[0], q = R[bit], b = R[3], gap = outcomeGap();
    if (gap) return bit === 1 ? `${gapHead(gap)} Control keeps AI spend under control. It can't change what an outcome earns or what a wrong one costs.`
      : `${gapHead(gap)} ${gap.vNet <= 0 ? `It loses ${dollars(-gap.vNet)} before any AI spend, so cheaper tokens can't fix it.` : `Optimize saves about ${dollars(gap.save)} of AI spend on each one, short of the gap.`}`;
    const pre = stepNow() >= 2 ? "From here, on its own it" : "On its own it";
    if (view === "developer") return `AI spend per correct outcome is likely ${vsPlan(dollars(q.cpo.p50), dollars(p0.cpo.p50))}.`;
    if (view === "it") {
      if (bit === 1 && money(q.worstWeekP95) !== money(p0.worstWeekP95)) return `${pre} holds the worst week to <b>${money(q.worstWeekP95)}</b>, against ${money(p0.worstWeekP95)} with ${base0()}. Caps stop a runaway within ${result.ranges.capHours} hours.`;
      return bit === 2 ? `${pre} cuts tokens per outcome by about ${pctText(inputs.optimizeMid)}, and ${addsText(q.net.p50 - p0.net.p50)}.` : `${pre} ${addsText(q.net.p50 - p0.net.p50)}.`;
    }
    if (view === "finops") {
      const bud = odds(q.breachChance) !== odds(p0.breachChance) ? budgetMove(p0.breachChance, q.breachChance) : "";
      const wk = bit === 1 && money(q.worstWeekP95) !== money(p0.worstWeekP95) ? `holds the worst week to <b>${money(q.worstWeekP95)}</b>, against ${money(p0.worstWeekP95)}` : "";
      const parts = bit === 1 ? [bud, wk].filter(Boolean) : [addsText(q.net.p50 - p0.net.p50), bud].filter(Boolean);
      return `${pre} ${(parts.length ? parts : [addsText(q.net.p50 - p0.net.p50)]).join(", and ")}.`;
    }
    return `${pre} ${addsText(q.net.p50 - p0.net.p50)}. ` + (Math.max(p0.lossChance, b.lossChance) < 0.01
      ? `The low end is ${vsPlan(endTxt(q.net.p10), endTxt(p0.net.p10))}.`
      : `The chance of a loss is ${vsPlan(odds(q.lossChance), odds(p0.lossChance))}.`);
  }
  function storyNeedCards() {
    const gn = gateNow(), gap = outcomeGap();
    return NEEDS.filter((n) => n.bit).map((n) => {
      const on = onBit(n.bit), S = NEED_STORY[n.id];
      if (n.bit === 4) return `<section class="card stneed${on ? " on" : ""}" aria-labelledby="stn-${n.id}">` +
        `<div class="stnhead"><div><h3 id="stn-${n.id}">${n.name}</h3><p class="small muted">${n.need}</p></div>` +
        `<button type="button" class="switch nsw" role="switch" aria-checked="${on}" data-need="4" aria-label="${n.name}: ${n.need.toLowerCase()}"${busy ? " disabled" : ""}><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="nswt">${on ? "On" : "Off"}</span></button></div>` +
        `<p class="stnadd">${moveText(needMove(4))}</p>` +
        `<p class="stngate"><span class="lbl">At gate ${gn}</span>${(on ? S.gates() : S.off())[gn - 1]}</p>` +
        `<p class="lbl">Where Microsoft helps</p><ul class="stnprod">${S.products.map(([name, x]) => `<li><b>${name}</b> ${x}</li>`).join("")}</ul>` +
        `<p class="small muted stncost">${planNote()}</p></section>`;
      return `<section class="card stneed${on ? " on" : ""}" aria-labelledby="stn-${n.id}">` +
        `<div class="stnhead"><div><h3 id="stn-${n.id}">${n.name}</h3><p class="small muted">${n.need}</p></div>` +
        `<button type="button" class="switch nsw" role="switch" aria-checked="${on}" data-need="${n.bit}" aria-label="${n.name}: ${n.need.toLowerCase()}"${busy ? " disabled" : ""}><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="nswt">${on ? "On" : "Off"}</span></button></div>` +
        `<p class="stnadd">${needAlone(n.bit)}</p>` +
        `<p class="stngate"><span class="lbl">At gate ${gn}</span>${!gap ? S.gates(result.ranges)[gn - 1] : n.bit === 1 ? `Fix the outcome first: ${andList(gapNames())}. Then set the guardrails.` : "Fix the outcome first. Optimize lowers AI spend per outcome, which helps once each outcome pays."}</p>` +
        (gap && n.bit === 1 ? `<p class="stnfix"><button type="button" class="btn small" data-numopen="">Change these numbers</button></p>` : "") +
        `<p class="lbl">Where Microsoft helps</p><ul class="stnprod">${S.products.map(([name, x]) => `<li><b>${name}</b> ${x}</li>`).join("")}</ul>` +
        `<p class="small muted stncost">Costs ${needCost(n.bit)}.</p></section>`;
    }).join("");
  }
  function whyNeeds() {
    const R = result.policies;
    const row = (k) => { const q = R[k]; return `<tr${k === policy ? ' class="now"' : ""}><th scope="row">${mixName(k)}</th><td class="num">${money(q.net.p50)}</td><td class="num">${ends(q.net.p10)}</td><td class="num">${odds(q.lossChance)}</td><td class="num">${dollars(q.cpo.p50)}</td><td class="num">${odds(q.breachChance)}</td></tr>`; };
    const gap = outcomeGap();
    return `<p class="whylead">Plan funds the right amount. Control cuts what goes wrong. Optimize cuts what each outcome costs.</p>` +
      (gap ? `<p><b>Here neither can make the plan pay.</b> Each outcome loses about ${dollars(-gap.net)} at today's numbers: ${pctV(result.perOutcome.success)} right at ${dollars(inputs.valueLikely)}, ${pctV(1 - result.perOutcome.success)} wrong at ${dollars(S.missOf(inputs))}${S.catchOf(inputs) > 0 ? " after review" : ""}, ${dollars(result.perOutcome.review)} of review and ${dollars(result.perOutcome.cost)} of AI spend. Both work on AI spend, so the table below moves little.</p>` : "") +
      `<p>Control: caps, named owners, step limits and spend limits, for ${needCost(1)}. Caps stop a runaway within ${result.ranges.capHours} hours, step limits hold usage creep, and spend limits hold spend near the plan.</p>` +
      `<p>Plan: the monthly forecast refresh and commitments at gates 5 and 6, for ${needCost(4)}. It is ${planOn() ? "on" : "off"}. ${moveText(needMove(4))}</p>` +
      `<p>Optimize: caching and prompt trimming, for ${needCost(2)}. They cut tokens per outcome by about ${pctText(inputs.optimizeMid)}, and cheaper outcomes bring more use.</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight whytbl"><thead><tr><th scope="col">With</th><th scope="col" class="num">Likely</th><th scope="col" class="num">Low end</th><th scope="col" class="num">Chance of a loss</th><th scope="col" class="num">AI spend per correct outcome</th><th scope="col" class="num">Year-1 budget broken</th></tr></thead><tbody>${[0, 1, 2, 3].map(row).join("")}</tbody></table></div>` +
      `<p class="whynote">Net value over 36 months. The same ${S.RUNS.toLocaleString("en-US")} futures in every row. Low end: 10 in 100 futures do worse.</p>`;
  }
  function roleStory(step, g1) {
    if (step >= 5 && !planOn()) return storyWalk(step);
    if (view === "developer") return step >= 6 ? devRenew() : step === 5 ? devCommit() : step >= 2 ? devWalk(step) : g1 ? devGate1() : devGate2();
    if (view === "it") return step >= 5 ? storyWalk(step) : step >= 2 ? itWalk(step) : g1 ? itGate1() : itGate2();
    if (view === "finops") return step >= 5 ? storyWalk(step) : step >= 2 ? finWalk(step) : g1 ? finGate1() : finGate2();
    return step >= 2 ? storyWalk(step) : g1 ? storyGate1() : storyGate2();
  }
  function renderStory() {
    const card = $("storyCard");
    if (!card || !result) return;
    const step = stepNow(), g1 = step === 0 && !!result.pilot, g = Gates.LIST[gateNow() - 1], lead = Gates.LEADS[g.lead];
    const st = roleStory(step, g1), R0 = ROLE[view], part = R0 ? R0.part[g.n] : "";
    // keep focus on a See why the user is on when the story redraws
    const fk = card.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const fTitle = !!document.activeElement && document.activeElement.id === "storyTitle"; // a redraw keeps the focus on the title
    card.className = `card stcard${R0 ? ` role-${R0.css}` : ""}`;
    // gates 3 and 4 in one month: one decision, led by both leads
    const pair = g.n === 3 && togetherOf(), g4 = Gates.LIST[3];
    const kick = pair ? `Gates 3 and 4 of 6, ${g.name} and ${g4.name.toLowerCase()}` : `Gate ${g.n} of 6, ${g.name}`;
    const leads = pair && g4.lead !== g.lead ? `${lead.name} and ${Gates.LEADS[g4.lead].name}` : lead.name;
    const sk = (k) => `${view}:${step}:${k}`, openA = whyOpen.has(sk("the answer"));
    const nb = $("storyNeeds"), fNeed = (card.contains(document.activeElement) || nb.contains(document.activeElement)) && document.activeElement.dataset ? document.activeElement.dataset.need : null;
    nb.innerHTML = storyNeedCards();
    const allRows = st.rows.slice();
    allRows.splice(Math.max(0, allRows.length - 1), 0, needsRow());
    const rows = allRows.map(([k, v, w, why], i) => {
      if (!why) return `<div><dt>${k}</dt><dd>${v}</dd><dd class="stwhy">${whyBtn(w, k)}</dd></div>`;
      const id = `why-r${i}`, open = whyOpen.has(sk(k));
      return `<div><dt>${k}</dt><dd>${v}</dd><dd class="stwhy">${whyToggle(id, k, open)}</dd><dd class="whybox" id="${id}"${open ? "" : " hidden"}>${why}${whyMore(w, k)}</dd></div>`;
    }).join("");
    card.innerHTML =
      `<p class="stkick"><span class="tlnum" style="--tc:${lead.css}" aria-hidden="true">${g.n}</span><span>${R0 ? `<b class="stview who-${R0.css}">${R0.name} view</b>${DOT}` : ""}${kick}${step >= 2 ? `, month ${walkOf(step).month}` : ""}${DOT}Led by ${leads}${part ? `${DOT}Your part: ${part.toLowerCase()}` : ""}</span></p>` +
      `<h2 class="stq" id="storyTitle" tabindex="-1">${st.q || (pair ? `${g.q.replace(/\?$/, "")}, and at full volume?` : g.q)}</h2>` +
      `<div class="stanswer ${st.tone}"><p class="stverdict">${st.verdict}</p><p class="stline">${st.line}</p><p class="stwhy">${st.why ? whyToggle("why-a", "the answer", openA) : whyBtn("decision", "the answer")}</p></div>` +
      (st.why ? `<div class="whybox whyans" id="why-a" role="region" aria-label="Why: the answer"${openA ? "" : " hidden"}>${st.why}${whyMore("decision", "the answer")}</div>` : "") +
      `<dl class="stlist">${rows}</dl>` + assumeMark() +
      `<div class="stactions noprint">${g1 ? `<button type="button" class="btn primary" data-pact="sample">Run the pilot: load the sample results</button><button type="button" class="btn" data-pact="file">Load your pilot file</button>`
        : step === 1 ? `${walkButtons(1, true)}<button type="button" class="btn" data-pact="back">Back to gate 1, before the pilot</button>` : walkButtons(step, true)}<button type="button" class="btn" data-print>Print one page</button><button type="button" class="btn" data-export>Export to Excel</button><span class="spacer"></span><button type="button" class="btn" data-level="full">See the full simulator</button></div>` +
      `<p class="small muted stfoot">${mixName(policy)}: ${leversOf(policy)}. Each answer comes from ${S.RUNS.toLocaleString("en-US")} simulated futures of this plan${R0 ? ", the same as every other view" : ""}.${step >= 2 ? ` Results to date come from one sample future of the plan, months 1 to ${walkOf(step).month}, run on ${walkMix()}.` : ""}</p>`;
    if (fk) { const t = [...card.querySelectorAll("button[data-whyopen]")].find((b) => b.dataset.key === fk); if (t) t.focus({ preventScroll: true }); }
    if (fTitle && $("storyTitle")) $("storyTitle").focus({ preventScroll: true });
    if (navFocus && !busy && level === "story" && !fNeed) { navFocus = false; window.requestAnimationFrame(() => { const t = $("storyTitle"); if (t) t.focus({ preventScroll: true }); }); }
    const wantN = fNeed || needFocus;
    if (wantN) { const t = nb.querySelector(`button[data-need="${wantN}"]`); if (t && !t.disabled) { t.focus({ preventScroll: true }); needFocus = null; } }
    renderRange();
  }
  // two levels: the story (Business owner view) and the full simulator
  function setLevel(l, focus) {
    level = l === "story" ? "story" : "full";
    const on = level === "story", lb = $("levelBtn");
    $("app").classList.toggle("lvl-story", on);
    $("story").hidden = !on;
    lb.hidden = false;
    lb.textContent = on ? "See the full simulator" : "Back to the story";
    lb.dataset.level = on ? "full" : "story";
    if (on) { whyDone(); renderStory(); }
    if (focus) { const t = on ? $("storyTitle") : $("planName"); if (t) t.focus(); }
  }
  // See why: open the full simulator at the section behind one answer
  const WHY_TO = { decision: "decision", pilotBuys: "pilotBuys", pilotTests: "pilotTests", pilotLen: "pilotLen", truths: "truths", policies: "polcard", came: "came", timeline: "tl2", loss: "lossCell", chart: "chartCard", cpo: "lossCell" };
  // Change dates: open the gate dates on the When each gate comes line, the ones that can still change
  const DATE_KEYS = ["pilotWeeks", "g3Date", "g4Date", "releaseAt", "stopMonth", "commitMonth", "termMonths"];
  function showDates() {
    tl2Open = true;
    if ($("tl2det")) $("tl2det").open = true;
    const keys = DATE_KEYS.filter((k) => FIELD[k] && !lockNote(FIELD[k]));
    showFields(keys.length ? keys : DATE_KEYS);
  }
  document.addEventListener("click", (e) => {
    const lv = e.target.closest("button[data-level]");
    if (lv) { setLevel(lv.dataset.level, true); return; }
    if (e.target.closest("button[data-print]")) { window.print(); return; }
    const b = e.target.closest("button[data-why]");
    if (!b || !result) return;
    const k = b.dataset.why, from = b.dataset.from || "", fromStory = level === "story";
    setLevel("full");
    const land = (el) => { if (fromStory) whyLand(el, from, k); };
    if (k === "math" || k === "commit" || k === "model") { goTab(k); land($(`tab-${k}`)); return; }
    if (k === "timeline") { tl2Open = true; renderTimeline(); }
    if (k === "dates") { showDates(); land($("tl2dates")); return; }
    const flash = (el) => { el.classList.remove("whyflash"); void el.offsetWidth; el.classList.add("whyflash"); };
    if (k === "gates") { goTab("gates"); if ($("gateCards")) { flash($("gateCards")); land($("gateCards")); } return; }
    const el = $(WHY_TO[k]) || $("decision");
    land(el);
    window.requestAnimationFrame(() => {
      el.scrollIntoView({ block: "start", behavior: "smooth" });
      el.focus({ preventScroll: true });
      flash(el);
    });
  });

  // See why opens and closes the reason in place, and remembers it while this step lasts
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button[data-whyopen]");
    if (!t) return;
    const box = $(t.dataset.whyopen), key = t.dataset.key, open = t.getAttribute("aria-expanded") !== "true";
    if (!box) return;
    box.hidden = !open;
    t.setAttribute("aria-expanded", String(open));
    t.setAttribute("aria-label", `${open ? "Hide" : "See"} why: ${key}`);
    t.textContent = open ? "Hide why" : "See why";
    const k = `${view}:${stepNow()}:${key}`;
    if (open) whyOpen.add(k); else whyOpen.delete(k);
  });
  // after a jump from the story: the part it lands on stays marked, and a bar leads back to the same answer
  let whyFrom = "";
  const WHY_BAR = { dates: "the gate dates", timeline: "when each gate comes" };
  function whyLand(el, from, k) {
    document.querySelectorAll(".whytarget").forEach((x) => x.classList.remove("whytarget"));
    if (el) el.classList.add("whytarget");
    whyFrom = from;
    const what = WHY_DETAIL[k] || WHY_BAR[k] || "the detail";
    $("whyBarT").innerHTML = from ? `The detail behind <b>${from}</b>: ${what}` : `Showing ${what}`;
    $("whyBar").hidden = false;
  }
  function whyDone() {
    $("whyBar").hidden = true;
    document.querySelectorAll(".whytarget").forEach((x) => x.classList.remove("whytarget"));
  }
  $("whyBack").addEventListener("click", () => {
    const from = whyFrom;
    setLevel("story");
    const t = from ? [...document.querySelectorAll("#storyCard button[data-whyopen]")].find((x) => x.dataset.key === from) : null;
    if (t) { t.scrollIntoView({ block: "center" }); t.focus({ preventScroll: true }); } else if ($("storyTitle")) $("storyTitle").focus();
  });
  $("whyClose").addEventListener("click", whyDone);

  // ---------- the sample walk: navigation, what came in, and the range at each step ----------
  // the plan as it stood at gate 2, with one step's measured inputs and results to date
  function walkStep(step, from) {
    const cur = from || inputs, h = cur.hist;
    const b = h ? { ...cur, ...h.base, hist: null } : { ...cur, hist: null };
    const data = h ? h.data : Object.assign(S.walkSample(withV(b)), { plan: planOn(b) });
    const base = Object.fromEntries(WALK_KEYS.map((k) => [k, b[k]]));
    const x = data.steps[step], m = x.meas, o = { ...b };
    o.successLikely = Math.round(m.success * 1e4) / 1e4; o.evalN = m.checks;
    o.steps = Math.round(m.steps * 100) / 100; o.price = Math.round(m.price * 100) / 100;
    o.measured = { steps: o.steps, tokensK: o.tokensK, price: o.price };
    // value through its parts: the realized share when it can carry it, else minutes per outcome today
    const L = laborBase(o), G = o.newValue || 0;
    const vPart = L > 0 && m.V - G <= L ? "realizedShare" : "minutesToday";
    if (vPart === "realizedShare") o.realizedShare = Math.max(0, (m.V - G) / L);
    else { o.realizedShare = 1; o.minutesToday = (m.V - G) / (o.wageHour / 60 * o.aiShare); }
    o.missLikely = Math.round(m.M * 100) / 100;
    o.reviewMinutes = m.H * 60 / (o.wageHour * rangesOf(o).reviewer);
    if (step >= 5) o.discount = data.steps[5].offer;
    o.hist = { step, H: x.H, path: data.path, state: x.state, meas: x.err, tier: o.tier || 0, data, base, vPart, commitY2: h && h.commitY2 !== null && h.commitY2 !== undefined ? h.commitY2 : null };
    return o;
  }
  // the policy set the sample future runs on: no Control or Optimize, with Plan as it was when the walk began
  const walkMix = () => S.mixName(0, !(inputs.hist && inputs.hist.data && inputs.hist.data.plan === false));
  const unitsText = (k) => (k >= 6 ? "all six units" : k <= 1 ? "unit 1" : k === 2 ? "units 1 and 2" : `units 1 to ${k}`);
  const runText = (c) => {
    if (!c.runaways.length) return "No runaways.";
    const big = Math.max(...c.runaways.map((x) => x.cost)), n = c.runaways.length;
    return `${n} ${n === 1 ? "runaway" : "runaways"}, the largest ${money(big)}${c.overLimit ? `; ${c.overLimit} above your ${money(inputs.ruleRunaway)} limit` : ""}.`;
  };
  function walkCame(step, short) {
    const h = inputs.hist, x = h.data.steps[step], c = x.came, m = x.meas;
    const offer = step === 5 ? `The commitment offer: ${pctText(x.offer)} off AI usage committed for ${termFull(contract().t1)}. Price now ${dollars(inputs.price)} per 1M tokens, from the bill.` : "";
    if (step === 5 && !c.weeks) return offer;
    const units = x.state.live.filter((w) => w !== null && w < x.H).length;
    const use = `${cap(walkOf(step).label)}: ${compact(c.outcomes)} outcomes from ${unitsText(units)}. Success ${pct1(m.success)} on ${m.checks.toLocaleString("en-US")} checked outcomes. AI spend ${dollars(c.perOutcome)} per outcome. ${runText(c)}`;
    const out = short ? use : `${use} Adoption ${pctText(m.ceil)} of requests in the live units.`;
    return offer ? `${out} ${offer}` : out;
  }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function walkMeasured(step) {
    const x = inputs.hist.data.steps[step], e = x.err, m = x.meas;
    return `Value of a correct outcome ${dollars(m.V)}, within ${pm(e.V)}, from a time study (realized share ${pctV(inputs.realizedShare)}). ${mWrong()} costs ${dollars(m.M)}, within ${pm(e.M)}, from costed cases. Review ${dollars(m.H)} per outcome, within ${pm(e.Hc)}, from review logs.`;
  }
  function walkDetail(o) {
    const x = o.hist.data.steps[o.hist.step], c = x.came, m = x.meas;
    return x.offer ? `Offer: ${pctText(x.offer)} off usage committed for ${termName(contract(o).t1)}.`
      : `${cap(walkOf(o.hist.step, o).label)}: ${compact(c.outcomes)} outcomes, success ${pct1(m.success)}, AI spend ${dollars(c.perOutcome)} per outcome. Measured value ${dollars(m.V)}, wrong outcome ${dollars(m.M)}, review ${dollars(m.H)}.`;
  }
  // the commitment made at gate 5, kept for gate 6
  function commitAt5() {
    if (stepNow() === 5) return result.policies[policy].commit;
    return runModel(withV(walkStep(5)), policy).policies[policy].commit;
  }
  function walkTo(step) {
    if (busy || !result) return;
    const cur = stepNow();
    if (step === cur) return;
    if (step === 0) { if (inputs.pilotActuals) $("pilot").click(); return; }
    if (step === 1) {
      if (cur === 0) { $("pilot").click(); return; }
      apply({ ...inputs, ...inputs.hist.base, hist: null }, policy, "Back to gate 2: results after the pilot", "Results to date removed. The plan runs again from go-live at the pilot's numbers.");
      return;
    }
    if (cur === 0) return;
    setBusy(true);
    $("announce").textContent = `Loading the sample results for ${walkOf(step).label}`;
    window.setTimeout(() => {
      const next = walkStep(step);
      if (step === 6) next.hist.commitY2 = commitAt5();
      busy = false;
      const W = walkOf(step);
      const gt = W.gate === 3 && togetherOf() ? "gates 3 and 4" : `gate ${W.gate}`;
      apply(next, policy, step < cur ? `Back to ${gt}, month ${W.month}` : `${cap(gt)}: sample results for ${W.label} loaded`, walkDetail(next));
    }, 30);
  }
  // for short demos: load every sample result through the last step, logging the range at each step on the way
  function walkJump() {
    const from = stepNow(), last = lastStep(), lastW = walkOf(last);
    if (busy || !result || from < 1 || from >= last) return;
    setBusy(true);
    $("announce").textContent = `Loading every sample result through month ${lastW.month}`;
    window.setTimeout(() => {
      let cur = inputs, commitY2 = null;
      for (const st of walkSteps().filter((x) => x > from && x < last)) {
        cur = withV(walkStep(st, cur));
        const r = runModel(cur, policy);
        logStep(st, r);
        if (st === 5) commitY2 = r.policies[policy].commit;
      }
      const next = walkStep(last, cur);
      if (last === 6) next.hist.commitY2 = commitY2;
      busy = false;
      apply(next, policy, `Jumped to gate ${lastW.gate}: every sample result through month ${lastW.month} loaded`, walkDetail(next));
    }, 30);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-walk]");
    if (!b) return;
    if (b.dataset.walk === "jump") walkJump(); else walkTo(+b.dataset.walk);
  });
  // the range at each step, as shown
  const walkLog = [];
  function logStep(step, r) {
    const p = r.policies[r.selected];
    walkLog.length = Math.min(walkLog.length, step);
    walkLog[step] = { step, label: walkLabel(step), p10: p.net.p10, p50: p.net.p50, p90: p.net.p90, loss: p.lossChance, pol: r.selected };
  }
  // step 5 loads months of its own only when the commit month comes after the gate 4 step; else it shares its results
  const ownMonths = (step) => step !== 5 || walkOf(5).label !== "the commitment offer";
  const prevLog = (step) => { for (let k = step - 1; k >= 0; k--) if (walkLog[k] && ownMonths(k)) return walkLog[k]; return null; };
  function renderRange() {
    const host = $("storyRange");
    if (!host) return;
    const rows = walkLog.filter((x) => x && ownMonths(x.step));
    if (rows.length < 2) { host.hidden = true; host.innerHTML = ""; return; }
    host.hidden = false;
    const lo = Math.min(0, ...rows.map((x) => x.p10)), hi = Math.max(0, ...rows.map((x) => x.p90)), span = hi - lo || 1;
    const x = (v) => (((v - lo) / span) * 100).toFixed(2);
    const now = stepNow();
    host.innerHTML = `<h2 id="rngH">How the range narrowed</h2><p class="small muted">Net value over 36 months at each step, 80 in 100 futures, with the likely value marked. The dashed line is $0.</p>` +
      `<ol class="rngrows" aria-labelledby="rngH">${rows.map((r) => `<li class="rngrow${r.step === now || (now === 5 && !ownMonths(5) && r.step === prevStepOf(5)) ? " now" : ""}">` +
        `<span>${r.label}${r.pol !== policy ? ` <span class="muted">(${mixName(r.pol)})</span>` : ""}</span>` +
        `<span class="rngtrack" aria-hidden="true"><span class="rngzero" style="inset-inline-start:${x(0)}%"></span><span class="rngbar" style="inset-inline-start:${x(r.p10)}%;width:${(+x(r.p90) - +x(r.p10)).toFixed(2)}%"></span><span class="rngmed" style="inset-inline-start:${x(r.p50)}%"></span></span>` +
        `<span class="num">${ends(r.p10)} to ${ends(r.p90)}${DOT}likely ${money(r.p50)}${DOT}loss ${odds(r.loss)}</span></li>`).join("")}</ol>`;
  }
  // the story at gates 3 to 6
  function storyWalk(step) {
    const p = result.policies[policy], h = inputs.hist, x = h.data.steps[step], W = walkOf(step), pv = prevLog(step), K = contract(), n1 = termName(K.t1), n2 = termName(K.t2);
    const g3open = x.state.g3 !== null, g4open = x.state.g4 !== null, rows = [];
    const was = (f) => (pv ? ` ${f(pv)}` : "");
    let tone = "go", verdict, line, why = "";
    // one decimal when whole percents would read as inside the band (holdTextOf)
    const holdText = () => holdTextOf(step);
    const so = `So far ${money(p.pastSpend)} spent and likely ${money(p.pastValue.p50)} of value delivered.`;
    // how far the count got by this review: the weeks since the last week that broke it
    const holdCount = () => holdCountOf(step);
    if (step <= 4) {
      const tg = togetherOf(), open = step <= 3 ? g3open : g4open, units = step <= 3 ? (tg ? "3 to 6" : "3 and 4") : "5 and 6";
      if (open) { verdict = `Go. Release units ${units}.`; line = step <= 3 ? `The rule held ${inputs.ruleWeeks} weeks in a row. ${so} The plan is likely worth ${money(p.net.p50)} over 36 months.` : `Four units held the rule ${inputs.ruleWeeks} weeks in a row. Year 1 cost ${money(x.came.y1)} against your ${money(inputs.budgetY1)} budget. The plan is likely worth ${money(p.net.p50)} over 36 months.`; }
      else { tone = "watch"; verdict = `Hold to month ${p.nextReview}.`; line = `${holdText()}. ${so}`; }
      why = open ? `<p class="whylead">All ${ruleCount()} checks of your rule held for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}<p>So this review releases units ${units}. The plan is likely worth ${money(p.net.p50)} over 36 months.</p>`
        : `<p class="whylead">Your rule needs all ${ruleCount()} checks to hold for ${inputs.ruleWeeks} weeks in a row:</p>${whyList(ruleChecks())}<p>${holdCount()}</p>` +
          `<p>The next review is month ${p.nextReview}. By then the rule has held in <b>${of100(step <= 3 ? p.g3next : p.g4next)}</b> futures.</p>`;
      rows.push(["What came in", walkCame(step, true), "came", whyCame()]);
      rows.push(["What was measured", walkMeasured(step), "came", whyMeasured(x)]);
      rows.push(["Odds", `The plan loses money in <b>${of100(p.lossChance)}</b> futures.${was((q) => `It was ${of100(q.loss)} at ${q.label.toLowerCase()}.`)}`, "loss", whyLoss(p, true)]);
      rows.push(["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)}.${was((q) => `The low end was ${ends(q.p10)} at ${q.label.toLowerCase()}.`)}`, "policies", whyBad(p)]);
      const must = mustOf(3);
      rows.push(["What has to stay true", mustList(must), "truths", whyTruths()]);
      const next = !g3open ? `${tg ? "Gates 3 and 4" : "Gate 3"} again at month ${p.nextReview}. ${tg ? "They are" : "It is"} ready by then in <b>${of100(p.g3next)}</b> futures.${hasStop() ? ` If not, it stops at month ${stopMonthOf()}.` : " If not, hold again."}`
        : !g4open ? `Gate 4, Scale, ${inputs.releaseAt === "proof" ? `by month ${p.dates[1]}` : `at the month ${p.dates[1]} review`}. It is ready by then in <b>${of100(p.g4byDate)}</b> futures.`
        : K.commit <= W.month ? `Gate 5, Commit, at this review: size ${n1} from the low end of usage.` : `Gate 5, Commit, at month ${K.commit}: size ${n1} from the low end of usage.`;
      rows.push(["Next decision", next, !g3open || !g4open ? "gates" : "commit", !g3open ? whyNextGate(p, p.nextReview, p.g3next, tg) : !g4open ? whyNextGate(p, p.dates[1], p.g4byDate, false)
        : `<p class="whylead">With every unit live, the next decision is the commitment.</p><p>${paygText(K)}. At month ${K.commit}, ${n1} is sized from the low end of usage, so it gets used up in most futures.</p>`]);
    } else if (!planOn()) {
      // Plan off: nothing is committed at gate 5 and nothing renewed at gate 6; the call to keep going or stop still stands
      const a = result.planAlt, mv = needMove(4);
      if (step === 5) {
        verdict = "Stay on pay as you go.";
        line = `Plan is off, so nothing is committed at month ${K.commit}. ${a.commit > 0 ? `Switched on, Plan would commit ${money(a.commit)} of usage for ${n1} at ${pctText(inputs.discount)} off.` : "Switched on, the low end of usage would still be too small to commit."}`;
        why = `<p class="whylead">A commitment trades a discount for the risk of unused dollars.</p><p>With Plan off, every month stays at pay-as-you-go prices. ${moveText(mv)}</p>`;
        rows.push(["What came in", walkCame(5), "came", whyCame()]);
      } else {
        const rest = K.t2 && K.t2.m1 === 36 ? `${cap(n2)} likely loses` : `Months ${K.renew + 1} to 36 likely lose`;
        if (p.fwdNet.p50 < 0) { tone = "stop"; verdict = `Stop at month ${K.renew}.`; line = `${rest} ${money(-p.fwdNet.p50)}. Plan is off, so there is no commitment to renew.`; }
        else { verdict = "Keep going, on pay as you go."; line = `The months still to run likely net ${money(p.fwdNet.p50)}. Plan is off, so there is no commitment to renew.`; }
        why = whyRanges([{ label: "Months still to run", ...p.fwdNet, now: true }], `Net value of the months after month ${W.month}`);
        rows.push(["What came in", walkCame(6, true), "came", whyCame()]);
        rows.push(["What was measured", walkMeasured(6), "came", whyMeasured(x)]);
      }
      rows.push(["Plan", `Plan is off. ${moveText(mv)}`, "policies", `<p class="whylead">Plan refreshes the forecast from actuals and commits the low end of usage at gates 5 and 6.</p><p>${planNote()}</p>`]);
      rows.push(["Next decision", step === 5 ? (K.t2 ? `Gate 6, Renew, at month ${K.renew}, with ${yearsOf(K.renew)} of results.` : "Gate 6 falls at or after the end of this plan.") : "The next review, with more results.", "timeline", whyContract(K)]);
    } else if (step === 5) {
      const c = result.commits[policy], use = p.usage, unused = Float64Array.from(use, (u) => Math.max(0, c.commit - u)).sort();
      const u90 = unused[Math.floor(0.9 * (unused.length - 1))], likelySave = inputs.discount * c.commit - unused[Math.floor(0.5 * (unused.length - 1))];
      verdict = `Commit ${money(c.commit)} for ${n1}.`;
      line = `${cap(termMonths(K.t1))}, at ${pctText(inputs.discount)} off. Usage reaches it in ${of100(c.covered)} futures. It likely saves ${money(likelySave)}.`;
      why = whyCommitSize(c, n1, likelySave);
      rows.push(["What came in", walkCame(5), "came", whyCame()]);
      rows.push(["Odds", `Usage in ${n1} reaches the commitment in <b>${of100(c.covered)}</b> futures.`, "commit",
        `<p class="whylead">Sized from the low end of usage, the commitment gets used up in most futures.</p><p>${1 - c.covered >= 0.005 ? `In the other ${of100(1 - c.covered)}, part of it goes unused. Those dollars are paid for usage that never came.` : "Almost no future leaves any of it unused."}</p>`]);
      rows.push(["Bad case", u90 > 0 ? `10 in 100 futures leave more than <b>${money(u90)}</b> of it unused.` : "Even the low end of usage uses all of it.", "commit",
        `<p class="whylead">The risk in a commitment is the unused part: dollars paid for usage that never came.</p><p>${u90 > 0 ? `In the weakest 10 in 100 futures, more than ${money(u90)} goes unused. A smaller commitment cuts that risk, and the saving with it.` : "Sized from the low end of usage, at least 90 in 100 futures use all of it."}</p>`]);
      rows.push(["What has to stay true", mustList([{ text: `AI usage in ${n1} reaches <b>${money(c.commit)}</b>`, who: "FinOps for AI lead" }, ...mustOf(2)]), "truths",
        whyTruths(`AI usage in ${n1} has to reach ${money(c.commit)}, or part of the commitment is paid for nothing.`)]);
      rows.push(["Next decision", K.t2 ? `Gate 6, Renew, at month ${K.renew}, with ${yearsOf(K.renew)} of results.` : K.renew === 36 ? "Gate 6, Renew, at month 36, as this plan ends." : `Gate 6 falls at month ${K.renew}, after this plan's 36 months.`, "timeline", whyContract(K)]);
    } else {
      const y2 = h.commitY2 || 0, useY2 = h.data.yearUse[0], used = Math.min(useY2, y2), saved = inputs.discount * y2 - Math.max(0, y2 - useY2), y3 = p.commitY3;
      // the months still to run: the renewal term when it runs to month 36, else the rest of the plan
      const rest = K.t2 && K.t2.m1 === 36 ? `${cap(n2)} likely loses` : `Months ${K.renew + 1} to 36 likely lose`;
      // no commitment at gate 5 (Plan was off then): the first term ran on pay as you go
      const firstTerm = y2 > 0 ? null : `${cap(n1)} ran on pay as you go, with no commitment.`;
      if (p.fwdNet.p50 < 0) { tone = "stop"; verdict = `Stop at month ${K.renew}.`; line = `${rest} ${money(-p.fwdNet.p50)}. ${firstTerm || `${cap(n1)} used ${money(used)} of the ${money(y2)} commitment.`}`; }
      else {
        const sameLen = K.t2.m1 - K.t2.m0 === K.t1.m1 - K.t1.m0;
        verdict = !(y3 > 0) ? "Keep going. The low end of usage is too small to commit." : !(y2 > 0) ? `Keep. Commit ${n2} at ${money(y3)}.` : y3 === y2 || !sameLen ? `Keep. Renew ${n2} at ${money(y3)}.` : `Keep. Renew ${n2} at ${money(y3)}, ${y3 > y2 ? "up" : "down"} from ${money(y2)}.`;
        const even = Math.abs(p.pastNet.p50) < 0.05 * p.pastSpend;
        line = `${firstTerm || `${cap(n1)} used ${used >= y2 ? "all of" : `${money(used)} of`} the ${money(y2)} commitment and saved ${money(saved)}.`} ${even ? `Value delivered so far about matches the ${money(p.pastSpend)} spent` : `So far the plan has netted likely ${money(p.pastNet.p50)}`}, and it is likely worth ${money(p.net.p50)} by month 36.`;
      }
      const fwd = whyRanges([{ label: "Months still to run", ...p.fwdNet, now: true }], `Net value of the months after month ${W.month}`);
      why = p.fwdNet.p50 < 0 ? `<p class="whylead">The months still to run likely lose ${money(-p.fwdNet.p50)}. Stopping at the renewal avoids that.</p>` + fwd
        : `<p class="whylead">The months still to run likely net ${money(p.fwdNet.p50)}, above $0, so keep going.</p><p>${cap(n2)} is sized the same way as ${n1}: from the low end of usage, now ${money(y3)}.</p>` + fwd;
      rows.push(["What came in", walkCame(6, true), "came", whyCame()]);
      rows.push(["What was measured", walkMeasured(6), "came", whyMeasured(x)]);
      rows.push(["Odds", `The plan loses money over 36 months in <b>${of100(p.lossChance)}</b> futures.${was((q) => `It was ${of100(q.loss)} at ${q.label.toLowerCase()}.`)}`, "loss", whyLoss(p, true)]);
      rows.push(["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)}.${was((q) => `The low end was ${ends(q.p10)} at ${q.label.toLowerCase()}.`)}`, "policies", whyBad(p)]);
      const alt = [1, 2].map((t) => ({ t, r: modelRule(inputs, inputs.tier, t, policy) })).filter((a) => a.t !== inputs.tier);
      const pays = alt.filter((a) => a.r.worth);
      rows.push(["Switch models?", pays.length ? `The ${TIERS[pays[0].t].name.toLowerCase()} pays: ${dollars(pays[0].r.gain)} more per outcome in value, misses avoided and review saved, against ${dollars(pays[0].r.extraSpend)} more AI spend. Test it before the renewal.`
        : `No. ${alt.map((a) => a.r.extraSpend >= 0 ? `The ${TIERS[a.t].name.toLowerCase()} adds ${dollars(a.r.gain)} of value, misses avoided and review saved per outcome, for ${dollars(a.r.extraSpend)} more AI spend.` : `The ${TIERS[a.t].name.toLowerCase()} cuts AI spend by ${dollars(-a.r.extraSpend)} per outcome and gives up ${dollars(-a.r.gain)} of value, misses avoided and review saved.`).join(" ")}`, "model", whyModel()]);
      const after = K.renew + K.term;
      rows.push(["Next decision", after <= 36 ? `The month ${after} renewal, with ${yearsOf(after)} of results.` : "The next renewal, after this plan's 36 months.", "commit",
        `<p class="whylead">Each renewal is a fresh decision, with more results behind it.</p><p>The term you set decides when the next one comes: ${K.term} months after this one.</p>`]);
    }
    return { tone, verdict, line, why, rows };
  }
  // the top terms that must hold, as short story items
  function mustOf(k) {
    const must = [];
    if (result.breakEvenValue !== null) { const v = result.breakEvenValue; must.push({ text: `Value of a correct outcome ${v <= inputs.valueLikely ? "stays above" : "reaches"} <b>${dollars(v)}</b>`, who: "Business" }); }
    if (result.breakEvenMiss !== null && inputs.missLikely > 0) { const m = result.breakEvenMiss; must.push({ text: `${mWrong()} costs ${m >= inputs.missLikely ? "less than" : "under"} <b>$${m.toFixed(0)}</b>`, who: "Business" }); }
    if (isValueRule()) must.push({ text: `Each outcome nets <b>$0 or more</b> for ${inputs.ruleWeeks} weeks before each gate`, who: "Business" });
    else must.push({ text: `Success rate holds at <b>${pctV(inputs.ruleSuccess)}</b> or more for ${inputs.ruleWeeks} weeks before each gate`, who: "Developers" });
    return must.slice(0, k);
  }
  // the full simulator's decision box at gates 3 to 6
  function renderWalkDecision() {
    const step = stepNow(), W = walkOf(step), g = Gates.LIST[W.gate - 1], h = inputs.hist, x = h.data.steps[step], p = result.policies[policy], K = contract();
    const pb = prev ? prev.policies[prev.selected] : null;
    const cell = (t, big, sub, dl, id) => `<div class="cell"${id ? ` id="${id}" tabindex="-1"` : ""}><p class="muted">${t}</p><p class="big num">${big}</p><p class="small">${sub}</p><div class="dl">${dl || ""}</div></div>`;
    const g3open = x.state.g3 !== null, g4open = x.state.g4 !== null, c = result.commits[policy];
    const pair = W.gate === 3 && togetherOf();
    const second = !g3open ? cell(`${pair ? "Gates 3 and 4" : "Gate 3"} at month ${p.nextReview}`, of100(p.g3next), "futures, where the rule has held by then")
      : !g4open ? cell("Gate 4, Scale: units 5 and 6", p.g4.p50 > 36 ? "Not by month 36" : `Month ${p.g4.p50}`, `Decision date month ${p.dates[1]}: ready in ${of100(p.g4byDate)}`)
      : !planOn() ? cell("Commitment", "None", "Plan is off, so every month is pay as you go")
      : step < 6 ? cell(`Commitment for ${termName(K.t1)}, at month ${K.commit}`, money(c.commit), `Used up in ${of100(c.covered)} futures${DOT}saves about ${money(c.saving)} on average at ${pctText(inputs.discount)} off`)
      : cell(`Commitment for ${termName(K.t2)}, at month ${K.renew}`, money(p.commitY3), (h.commitY2 > 0 ? `${cap(termName(K.t1))}: ${money(Math.min(h.data.yearUse[0], h.commitY2))} used of ${money(h.commitY2)}` : `${cap(termName(K.t1))} ran on pay as you go`));
    const tagMe = (t) => tag(t);
    const came = step === 5 ? [`<li><span>${walkCame(5)}</span><span class="who who-finops">FinOps for AI lead</span>${tagMe("Your data")}</li>`]
      : [`<li><span>${walkCame(step)}</span><span class="who who-dev">Developers</span>${tagMe("Your data")}</li>`,
        `<li><span>${walkMeasured(step)}</span><span class="who who-business">Business</span>${tagMe("Your data")}</li>`];
    const today = step <= 4 ? `<div class="todayline"><span class="small strong">Today against your rule</span>${readings().map((r) => `<span class="todayitem"><span class="chip ${r.cls}">${r.label}</span> ${r.name}</span>`).join("")}<span class="small muted">Details under Gate rule</span></div>` : "";
    $("decision").innerHTML =
      `<div class="dhead"><h2>The decision at ${pair ? `gates 3 and 4, ${g.name} and ${Gates.LIST[3].name.toLowerCase()}` : `gate ${g.n}, ${g.name}`}: month ${W.month}</h2><p class="small muted">With <b>${mixName(policy)}</b>${DOT}results to date from the sample${DOT}ranges hold the middle 80 in 100 of ${S.RUNS.toLocaleString("en-US")} futures from here<span class="noprint">${DOT}<button type="button" class="linkbtn" data-eqtab="math">How we got this</button></span></p></div>` + assumeMark() +
      `<div class="cells">` +
      cell(`So far, months 1 to ${W.month}`, `${money(p.pastSpend, 2)} spent`, `Value delivered likely ${money(p.pastValue.p50, 2)}${DOT}net likely ${money(p.pastNet.p50, 2)}`) + second +
      cell("Net value over 36 months", `${ends(p.net.p10)} to ${ends(p.net.p90)}`, `Likely ${money(p.net.p50)}${DOT}the months still to run, likely ${money(p.fwdNet.p50)}`, delta(p.net.p50, pb && pb.net.p50, "money", "up")) +
      cell("Chance of losing money", oddsCap(p.lossChance), `Over 36 months, results to date included`, delta(p.lossChance, pb && pb.lossChance, "odds", "down"), "lossCell") +
      `</div>` +
      `<div class="truths" id="came" tabindex="-1"><h3>What came in: ${W.label}</h3><ul>${came.join("")}</ul></div>` +
      `<div class="truths" id="truths" tabindex="-1"><h3>What has to be true</h3><ul>${truthItems().join("")}</ul></div>` + today +
      `<div class="pilotact noprint">${walkButtons(step, false)}</div>`;
  }
  // the walk's buttons, for the story and the full simulator
  function walkButtons(step, story) {
    const b = (k, text, cls) => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-walk="${k}">${text}</button>`;
    let out = "";
    const last = lastStep(), nx = nextStepOf(step), pv = prevStepOf(step);
    if (step >= 1 && nx !== null) out += b(nx, `${walkOf(nx).load}: sample results`, "primary");
    if (step >= 1 && nx !== null && nx < last) out += b("jump", `Jump to gate ${walkOf(last).gate}`);
    if (step >= 2 && pv !== null) out += b(pv, backLabel(pv));
    if (step === last) out += b(0, "Start over at gate 1");
    return out + (story ? "" : `<span class="small muted">Sample results for this plan, one future run on ${walkMix()}.</span>`);
  }

  // ---------- reactions tab ----------
  function matters(rx) {
    const a = rx.withIt, b = rx.without;
    const dn = Math.abs(a.net.p50 - b.net.p50), base = Math.max(Math.abs(a.net.p50), 1);
    const dg = Math.abs(capM(a.g3.p50) - capM(b.g3.p50)) + Math.abs(capM(a.g4.p50) - capM(b.g4.p50));
    const dl = Math.abs(a.lossChance - b.lossChance), ds = Math.abs(a.g3never - b.g3never);
    if (dn / base >= 0.05 || dn >= 250000 || dg >= 1 || dl >= 0.03 || ds >= 0.05) return ["Yes", "yes"];
    if (dn >= 50000 || dl >= 0.01) return ["A little", ""];
    return ["No", "muted"];
  }
  // the policy sets each reaction can act in: alert flood without caps, shadow AI with spend limits, rebound with optimization
  const ACTIVE = { alertFlood: [0, 2], shadowAI: [1, 3], rebound: [2, 3] };
  function renderReactions() {
    const host = $("tab-reactions");
    const head = `<p class="lead">The forecast changes once people react, including to your own controls. Each row reruns the model with one reaction switched off. A reaction stays in the model only if it changes a decision: the range, the money for this round or when a gate opens.</p>`;
    const fieldsHTML = `<p class="small mt noprint">The workshop estimates for these reactions sit on Your numbers, under Ranges and how people respond. <button type="button" class="btn small" data-act="showrx">Show them</button></p>`;
    let table;
    if (!checks) table = `<p class="muted">Testing each reaction&hellip;</p>`;
    else {
      table = `<div class="tablewrap" style="max-height:none"><table><thead><tr><th scope="col">Reaction</th><th scope="col">What happens</th><th scope="col" class="num">With it</th><th scope="col" class="num">Without it</th><th scope="col">Matters?</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>` +
        checks.reactions.map((rx) => {
          const act = ACTIVE[rx.key], inactive = act && !act.includes(policy), noPlan = rx.key === "forecastLearning" && !planOn();
          const [m, cls] = noPlan ? ["Part of Plan, which is off", "muted"] : inactive ? [`Not active in ${mixName(policy)}`, "muted"] : matters(rx);
          const cell = (r) => `${money(r.net.p50)} likely<br><span class="small muted">gate 3 ${monthTxt(r.g3.p50)}${r.g3never >= 0.01 ? `, ${per100(r.g3never)} never` : ""}<br>${odds(r.lossChance)} chance of a loss</span>`;
          return `<tr><td><span class="strong">${rx.name}</span><br><span class="small muted">Loop ${rx.code} (${rx.type})</span></td><td class="small">${rx.on}<br><span class="muted">Off: ${rx.off}</span></td>` +
            `<td class="num">${cell(rx.withIt)}</td><td class="num">${cell(rx.without)}</td><td class="${cls}">${m}${rx.isOff ? `<br><span class="small muted">Switched off now</span>` : ""}</td>` +
            `<td><button type="button" class="btn small" data-act="rx" data-key="${rx.key}">${rx.isOff ? "Switch on" : "Switch off"}</button></td></tr>`;
        }).join("") + `</tbody></table></div>` +
        `<p class="small muted mt">Not a loop in the model: users' trust after a visible error is a stress test (switch at the top). It changes likely net value by ${signed(checks.trustEffect, money)}.</p>`;
    }
    host.innerHTML = head + table + fieldsHTML;
  }
  $("tab-reactions").addEventListener("click", (e) => {
    if (e.target.closest("button[data-act=showrx]")) { showFields(["rebound", "shadowShare"]); return; }
    const b = e.target.closest("button[data-act=rx]");
    if (!b || busy) return;
    const key = b.dataset.key, rx = REACTIONS.find((r) => r.key === key);
    const nowOff = !(inputs.off && inputs.off[key]);
    apply({ ...inputs, off: { ...(inputs.off || {}), [key]: nowOff } }, policy, `Reaction switched ${nowOff ? "off" : "on"}: ${rx.name.toLowerCase()}`);
  });

  // ---------- model choice tab ----------
  const MFIELDS = [
    { k: "success", label: "Success rate", min: 0.3, max: 0.999, step: 0.001, show: pctV, toUI: (v) => +(v * 100).toFixed(1), fromUI: (v) => v / 100, uiStep: 0.1 },
    { k: "evalN", label: "Evaluation cases", min: 20, max: 100000, step: 10, show: (v) => String(Math.round(v)), toUI: (v) => v, fromUI: (v) => v, uiStep: 10 },
    { k: "steps", label: "Agent steps per outcome", min: 1, max: 15, step: 0.1, show: (v) => v.toFixed(1), toUI: (v) => v, fromUI: (v) => v, uiStep: 0.1 },
    { k: "tokensK", label: "Tokens per step, thousands", min: 5, max: 400, step: 1, show: (v) => `${Math.round(v)}k`, toUI: (v) => v, fromUI: (v) => v, uiStep: 1 },
    { k: "price", label: "Price per 1M tokens", min: 0.1, max: 60, step: 0.1, show: dollars, toUI: (v) => v, fromUI: (v) => v, uiStep: 0.1 },
    { k: "reviewX", label: "Review time against the current model", min: 0.2, max: 2, step: 0.05, show: pctText, toUI: (v) => Math.round(v * 100), fromUI: (v) => v / 100, uiStep: 5 },
  ];
  function renderModel() {
    const host = $("tab-model"), cur = inputs.tier;
    const ids = [0, 1, 2];
    const specs = ids.map((id) => modelSpec(inputs, id));
    const inputsTable = `<div class="tablewrap" style="max-height:none"><table class="tight"><thead><tr><th scope="col">Measured on the same evaluation cases</th>${ids.map((id) => `<th scope="col" class="num">${TIERS[id].name}${id === cur ? "<br><span class=\"small muted\" style=\"font-weight:400\">In use</span>" : ""}</th>`).join("")}</tr></thead><tbody>` +
      MFIELDS.map((f) => `<tr><th scope="row" style="font-weight:500">${f.label}</th>${ids.map((id) => id === 0
        ? `<td class="num">${f.show(specs[0][f.k])}<br><span class="small muted">from Developers inputs</span></td>`
        : `<td class="num"><input type="number" class="mfield" aria-label="${TIERS[id].name}: ${f.label}" data-id="${id}" data-k="${f.k}" min="${f.toUI(f.min)}" max="${f.toUI(f.max)}" step="${f.uiStep}" value="${+f.toUI(specs[id][f.k]).toFixed(2)}" style="width:84px"></td>`).join("")}</tr>`).join("") +
      `<tr><th scope="row" style="font-weight:500">Spend per outcome</th>${ids.map((id) => { const m = specs[id]; return `<td class="num strong">${dollars(m.steps * m.tokensK * 1000 * m.price / 1e6)}</td>`; }).join("")}</tr></tbody></table></div>`;
    const others = TIERS.filter((t) => t.id !== cur);
    const rules = others.map((t) => ({ t, r: modelRule(inputs, cur, t.id, policy) }));
    const rr = (label, f) => `<tr><th scope="row" style="font-weight:500">${label}</th>${rules.map(({ r }) => `<td class="num">${f(r)}</td>`).join("")}</tr>`;
    const ruleTable = `<div class="tablewrap" style="max-height:none"><table class="tight"><thead><tr><th scope="col">Per outcome, switching to</th>${rules.map(({ t }) => `<th scope="col" class="num">${t.name}</th>`).join("")}</tr></thead><tbody>` +
      rr("Success rate", (r) => `${pctText(r.aFrom)} ${ARROW} ${pctText(r.aTo)}`) + rr("Value added", (r) => signed(r.valueAdded, dollars)) + rr("Misses prevented", (r) => signed(r.missesPrevented, dollars)) +
      rr("Review saved", (r) => signed(r.reviewSaved, dollars)) + rr("<b>Gain</b>", (r) => `<b>${signed(r.gain, dollars)}</b>`) + rr("Extra spend", (r) => signed(r.extraSpend, dollars)) +
      rr("Verdict", (r) => `<span class="verdict ${r.worth ? "good" : "bad"}">${r.worth ? "Worth it" : "Not worth it"}</span>`) + `</tbody></table></div>`;
    let sim = `<p class="muted">Running each model through the full plan&hellip;</p>`;
    if (checks) {
      const T = checks.tiers;
      const sr = (label, f) => `<tr><th scope="row" style="font-weight:500">${label}</th>${T.map((t) => `<td class="num"${t.id === cur ? ' style="background:var(--tint)"' : ""}>${f(t.res)}</td>`).join("")}</tr>`;
      sim = `<div class="tablewrap" style="max-height:none"><table class="tight"><thead><tr><th scope="col">Across the whole plan</th>${T.map((t) => `<th scope="col" class="num"${t.id === cur ? ' style="background:var(--tint)"' : ""}>${t.name}${t.id === cur ? "<br><span class=\"small muted\" style=\"font-weight:400\">In use</span>" : `<br><button type="button" class="btn small" data-act="tier" data-tier="${t.id}">Use it</button>`}</th>`).join("")}</tr></thead><tbody>` +
        sr("Net value, likely", (r) => money(r.net.p50)) + sr("Per correct outcome", (r) => dollars(r.cpo.p50)) + sr("Gate 3", (r) => monthTxt(r.g3.p50)) +
        sr("Never meets the gate rule", (r) => per100(r.g3never)) + sr("Chance of a loss", (r) => odds(r.lossChance)) + `</tbody></table></div>`;
      const big = T.find((t) => t.id === 1), now = T.find((t) => t.id === cur);
      if (cur !== 1 && big) {
        const r = modelRule(inputs, cur, 1, policy);
        const diff = big.res.net.p50 - now.res.net.p50, stallGap = now.res.g3never - big.res.g3never;
        let msg = `Per outcome the larger model ${r.worth ? "pays for itself" : "does not pay for itself"}. Across the whole plan it ${diff >= 0 ? "adds" : "costs"} ${money(Math.abs(diff))} of likely net value.`;
        if (stallGap >= 0.03) msg += diff >= 0
          ? ` Part of the gain comes from the gates: its higher success rate clears your rule in futures where the current model never does (${per100(now.res.g3never)} today).`
          : ` Its higher success rate clears your gate rule more often (${per100(now.res.g3never)} never clear it today), but that does not cover the extra spend.`;
        sim += `<p class="small mt">${msg}</p>`;
      }
    }
    host.innerHTML =
      `<p class="lead">The rule: pay for a better model when the value it adds, the misses it prevents and the review it saves beat the extra spend. Each model carries its own numbers, measured on the same evaluation cases. The numbers here are illustrative; type your own.</p>` +
      inputsTable + `<h3>Per outcome${onBit(2) ? ", after optimization" : ""}</h3>${ruleTable}<h3>The same choice across the whole plan</h3>${sim}` +
      `<p class="small muted mt">In the product, input, output and cached tokens are priced separately from your price sheet.</p>`;
  }
  $("tab-model").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act=tier]");
    if (!b || busy) return;
    const t = Number(b.dataset.tier);
    apply({ ...inputs, tier: t }, policy, `Model: ${TIERS[inputs.tier].name} ${ARROW} ${TIERS[t].name}`);
  });
  $("tab-model").addEventListener("change", (e) => {
    const el = e.target.closest("input.mfield");
    if (!el || busy) return;
    const id = Number(el.dataset.id), f = MFIELDS.find((x) => x.k === el.dataset.k);
    let v = parseFloat(el.value);
    if (!Number.isFinite(v)) { renderModel(); return; }
    const asked = f.fromUI(v);
    v = Math.min(f.max, Math.max(f.min, asked));
    const capT = Math.abs(v - asked) > 1e-12 ? `, ${v < asked ? "capped at" : "raised to"} ${f.show(v)}, the ${v < asked ? "highest" : "lowest"} the simulator takes` : "";
    if (capT && window.SimNotice) window.SimNotice(`${TIERS[id].name}, ${f.label.toLowerCase()}${capT}.`);
    const before = inputs.models[id][f.k];
    if (Math.abs(before - v) < 1e-9) { renderModel(); return; }
    const models = structuredClone(inputs.models); models[id][f.k] = v;
    apply({ ...inputs, models }, policy, `${TIERS[id].name}, ${f.label.toLowerCase()}: ${f.show(before)} ${ARROW} ${f.show(v)}${capT}`);
  });

  // ---------- commitments and guardrails tab ----------
  const oddsRuns = (p) => `${odds(p)} futures`;
  function commitRows() {
    return result.commits.map((c, i) => `<tr${i === policy ? ' style="background:var(--tint)"' : ""}><td>${mixName(i)}${i === policy ? ' <span class="small muted">(selected)</span>' : ""}</td><td class="num strong">${money(c.commit)}</td><td class="num">${oddsRuns(c.covered)}</td><td class="num">${money(c.unused)}</td><td class="num">${signed(c.saving, money)}</td></tr>`).join("");
  }
  function y2Rows() {
    const y = result.policies[policy].y2, a2 = y.atGate2, g4c = y.afterGate4;
    const row = (label, c, who, all, used) => `<tr><td>${label}</td><td class="num strong">${money(c.commit)}</td><td class="num">${pctText(c.shareOfMedian)}</td><td class="num">${who}</td><td class="num">${used}</td><td class="num">${signed(all, money)}</td></tr>`;
    const none = (label, why) => `<tr><td>${label}</td><td class="num" colspan="5" style="text-align:start">${why}</td></tr>`;
    const K = contract(), n1 = termName(K.t1);
    const p = result.policies[policy], why = hasStop() && p.stopChance >= 0.1 ? `Too small to commit: ${of100(p.stopChance)} futures stop at month ${stopMonthOf()}, so the low end of usage in ${n1} is $0` : `Too small to commit: the low end of usage in ${n1} is near $0`;
    const at = `At month ${K.commit}, once gate 4 has opened`;
    return (a2.commit > 0 ? row("Now, from the plan", a2, "All", a2.saving, oddsRuns(a2.covered)) : none("Now, from the plan", why)) +
      (g4c && g4c.commit > 0 ? row(at, g4c, of100(y.share), g4c.saving * y.share, `${oddsRuns(g4c.covered)} that commit`)
        : none(at, `Gate 4 opens by month ${K.commit} in ${of100(y.share)} futures, too few to size it`));
  }
  function renderCommit() {
    const host = $("tab-commit"), p = result.policies[policy];
    const b = lastBridge || pilotBridge(inputs), K = contract(), n1 = termName(K.t1), n2 = termName(K.t2);
    const maxAbs = Math.max(b.actual, b.forecast);
    let run = b.forecast;
    const scale = (v) => (v / maxAbs) * 100;
    const brow = (label, from, to, cls, val) => {
      const lo = Math.min(from, to), hi = Math.max(from, to);
      return `<div class="brow"><span>${label}</span><span class="bbar" aria-hidden="true"><span class="${cls}" style="inset-inline-start:${scale(lo)}%;width:${Math.max(scale(hi) - scale(lo), 0.6)}%"></span></span><span class="num" style="text-align:end">${val}</span></div>`;
    };
    let bridgeRows = brow("Forecast for these weeks", 0, b.forecast, "total", full(b.forecast));
    for (const [n, v] of b.parts) { bridgeRows += brow(n, run, run + v, v > 0 ? "up" : v < 0 ? "down" : "", Math.abs(v) < 0.5 ? "$0" : signed(v, full)); run += v; }
    bridgeRows += brow("Actual spend", 0, b.actual, "total", full(b.actual));
    const hist = refreshes.length ? `<h3>Refresh history</h3><div class="tablewrap" style="max-height:none"><table><thead><tr><th scope="col">Actuals</th><th scope="col" class="num">Forecast</th><th scope="col" class="num">Actual</th><th scope="col" class="num">Variance</th></tr></thead><tbody>${refreshes.map((h) => `<tr><td>${h.label}</td><td class="num">${full(h.forecast)}</td><td class="num">${full(h.actual)}</td><td class="num">${signed(h.actual / h.forecast - 1, pctText)}</td></tr>`).join("")}</tbody></table></div>` : "";
    const ra = result.runaway, rb = checks ? signed(checks.trustEffect, money) : "&hellip;";
    const bridgeHTML = inputs.pilotActuals
      ? `<p class="small muted lead">${refreshes.length ? refreshes[0].label : `Pilot ${pilotWeeksText(S.pilotSample(inputs))}`} against the approved forecast. The parts add up to the total. In the product this reads your billing export and agent telemetry each month.</p><div class="bridge">${bridgeRows}</div>${hist}`
      : `<p class="small muted">Switch on the monthly refresh at the top, or load a weekly actuals file, to see the variance split by volume, steps, tokens, price and runaways.</p>`;
    host.innerHTML = (planOn() ?
      `<h3>Size a commitment from the low end</h3><p class="small muted lead">Usage in ${termFull(K.t1)}, under ${mixName(policy)}. ${paygText(K)}. A commitment sized from the low end of usage is used up in most runs. Each size is tested in the futures where gate 4 has opened by month ${K.commit}, the ones that commit. Saving is the discount on the commitment minus unused dollars, on average.</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight"><thead><tr><th scope="col">Sized on the low end of</th><th scope="col" class="num">Commit</th><th scope="col" class="num">Used up in</th><th scope="col" class="num">Unused, average</th><th scope="col" class="num">Saving, average</th></tr></thead><tbody id="commitRows">${commitRows()}</tbody></table></div>` +
      `<div class="two mt"><div id="commitFields" class="noprint">${fieldHTML(FIELD.discount)}</div><p class="small muted" style="padding-block-start:8px">If optimization lands, a commitment sized without it is used up less often. Size it with Control and Optimize set the way you will run them.</p></div>` +
      `<h3 class="mt" id="y2Head" tabindex="-1">${cap(n1)}: commit at month ${K.commit}, once gate 4 has opened</h3><p class="small muted lead">Usage in ${termFull(K.t1)}, under ${mixName(policy)}. Sized now, the commitment has to hold in every future. Sized at month ${K.commit} (gate 5), it is made only where gate 4 has opened, so it starts from proven use. ${K.t2 ? `${cap(n2)} is sized the same way at month ${K.renew} (gate 6).` : `The term runs to month ${K.renew}, so its renewal (gate 6) falls ${K.renew === 36 ? "at the end of" : "after"} this plan's 36 months.`} Saving is averaged across all futures, with $0 where no commitment is made. The size at month ${K.commit} is the one that counts in net value.</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight"><thead><tr><th scope="col">Sized</th><th scope="col" class="num">Commit</th><th scope="col" class="num">Share of likely usage</th><th scope="col" class="num">Futures that commit</th><th scope="col" class="num">Used up in</th><th scope="col" class="num">Saving, average</th></tr></thead><tbody id="y2Rows">${y2Rows()}</tbody></table></div>`
      : `<h3>No commitment: Plan is off</h3><p class="small muted lead">With Plan off, nothing is committed at month ${K.commit} or renewed after it, so every month is pay as you go. Switch Plan on to size a commitment from the low end of usage. ${moveText(needMove(4))}</p>`) +
      `<div class="two mt"><div><h3>Guardrails and their side effects</h3><dl class="kv">` +
      `<div><dt>Worst week in year 1<span class="sub">5 in 100 chance of a week above this</span></dt><dd class="num">${money(p.worstWeekP95)}</dd></div>` +
      `<div><dt>Breaking the ${money(inputs.budgetY1)} year-1 budget<span class="sub">Year-1 spend ${ends(p.y1.p10)} to ${ends(p.y1.p90)}</span></dt><dd>${odds(p.breachChance)}</dd></div>` +
      `<div><dt>Typical runaway, alerts only<span class="sub">2 units live; with 6 the alert flood makes it ${money(ra.alerts6)}</span></dt><dd class="num">${money(ra.alerts2)}</dd></div>` +
      `<div><dt>Typical runaway, caps and owners<span class="sub">Caps stop a loop within ${S.CAP_H} hours</span></dt><dd class="num">${money(ra.caps)}</dd></div>` +
      (onBit(1) ? `<div><dt>Requests held by the spend limit<span class="sub">Share of all requests over 36 months, each held ${inputs.creditDays} days for a credit; value lost ${money(p.lostValue)} on average</span></dt><dd class="num">${(p.blocked * 100).toFixed(2)}%</dd></div>` +
        `<div><dt>Demand lost to other tools by month 36<span class="sub">A short hold at a busy moment pushes some users to other tools, and they stay</span></dt><dd class="num">${(p.moved * 100).toFixed(1)}%</dd></div>` : `<div><dt>Spend limits<span class="sub">Not used in ${mixName(policy)}</span></dt><dd>None</dd></div>`) +
      `<div><dt>Users' trust drops in month 14<span class="sub">Stress test: change in likely net value</span></dt><dd class="num">${rb}</dd></div></dl></div>` +
      `<div><h3>Monthly refresh: where the variance came from</h3>${bridgeHTML}</div></div>`;
    if (planOn()) { wireField(FIELD.discount); paintField(FIELD.discount); }
  }

  // ---------- your equation tab ----------
  function renderMath() {
    const host = $("tab-math"), { p, spec, c, today } = eqVals(), a = today.a, H = today.H;
    const cU = result.unitCost, cOpt = onBit(2) ? cU * (1 - inputs.optimizeMid) : cU;
    const mE = S.missOf(inputs), v = a * inputs.valueLikely - (1 - a) * mE - H;
    const sp = p.split, P = p.parts;
    const valueNet = P.right - P.wrong - sp.review, spendAvg = sp.usage + sp.fixed + sp.build + sp.guard + sp.runaway;
    const plus = (x) => m2(x), minus = (x) => m2(-x);
    const row = (k, eq, name, val, cls, sub) => `<tr${cls ? ` class="${cls}"` : ""}><td>${k ? tk(k) : ""}</td><td class="eqcol">${eq}</td><td>${name}${sub ? `<span class="small muted block">${sub}</span>` : ""}</td><td class="num">${val}</td></tr>`;
    const e = eqVals(), uUse = (e.u - e.uRun), pUse = e.P.tokens > 0 ? sp.usage / e.P.tokens * 1e6 : 0, pRun = e.P.runTok > 0 ? sp.runaway / e.P.runTok * 1e6 : 0;
    const D = e.d;
    const table = `<div class="tablewrap" style="max-height:none"><table class="eqtable"><thead><tr><th scope="col"><span class="sr-only">Term</span></th><th scope="col">In the equation</th><th scope="col">In plain words</th><th scope="col" class="num">Average</th></tr></thead><tbody>` +
      row("N", "N", "Outcomes served", sig3(e.N)) +
      row("V", "N\u00B7a\u00B7V", "Value of correct outcomes", plus(D.right), "", `${sig3(e.N)} \u00D7 ${pct1(e.a)} \u00D7 ${dollars(e.V)}`) +
      row("M", `N\u00B7(1 ${MINUS} a)\u00B7M`, "Cost of wrong outcomes", minus(D.wrong), "", `${sig3(e.N)} \u00D7 ${pct1(1 - e.a)} \u00D7 ${dollars(e.M)}`) +
      row("H", "N\u00B7H", "Review", minus(D.review), "", `${sig3(e.N)} \u00D7 ${dollars(e.H)}`) +
      row("", "", "<b>Value, net of misses and review</b>", `<b>${plus(D.valueNet)}</b>`, "sub") +
      row("F", "F", "Fixed fees", minus(D.F), "", `Platform and support ${money(sp.fixed)}, build ${money(sp.build)}${sp.guard > 0 ? `, guardrail and optimization work ${money(sp.guard)}` : ""}`) +
      row("u", "p\u00B7N\u00B7u", "Usage", minus(D.usage), "", `${dollars(pUse)} per 1M \u00D7 ${sig3(e.N)} \u00D7 ${sig3(uUse)} tokens`) +
      row("u", "p\u00B7N\u00B7u", "Runaway loops", minus(D.run), "", `${sig3(e.uRun)} tokens per outcome, burned with no outcome, at ${dollars(pRun)} per 1M`) +
      row("U0", "U\u2080", "Included units", "$0", "", "None included in this plan") +
      row("Spend", "Spend", "<b>AI spend</b>", `<b>${minus(D.spend)}</b>`, "sub") +
      row("", "Net value", "Value minus AI spend", plus(D.net), "sum") + `</tbody></table></div>`;
    const R = rangesOf(inputs), chA = new Set(assumeChanges().map((x) => x.key)), srcA = (k) => aSrc(AKEY[k], inputs, chA.has(k));
    const A = [
      ["N", "Rollout", togetherOf() ? `${S.UNITS} units: two at go-live, then four at gates 3 and 4 together` : `${S.UNITS} units, released two at a time`, "Your plan", "Business", "Rollout plan"],
      ["N", "Weeks to half adoption in a unit", AKEY.half.text(R.half), srcA("half"), "Business", "Usage telemetry"],
      ["N", "Gate reviews", togetherOf() ? "Monthly. Gates 3 and 4 open at the same review" : `Monthly. Gate 4 at least ${monthsN(g4Gap(inputs))} after gate 3`, "Your plan", "Business", "Funding plan"],
      ["H", "Reviewer hour", `${p1(R.reviewer)} of the hourly labor cost`, srcA("reviewer"), "End users", "Who checks the work"],
      ["u", "Usage creep per outcome", AKEY.drift.text(R.drift), srcA("drift"), "Developers", "Agent telemetry"],
      ["u", "Step limits keep this share of usage creep", p1(R.stepLimit), srcA("stepLimit"), "Developers", "Agent telemetry"],
      ["u", "Runaway burn rate", `${full(R.burn)} an hour, about ${sig3(R.burn / (inputs.price / 1e6))} tokens an hour at ${dollars(inputs.price)} per 1M`, srcA("burn"), "IT", "Agent telemetry. Check it against your tokens-per-minute quota"],
      ["u", "Time to stop with alerts only", `${+R.alertHours.toFixed(2)} h, +${p1(R.alertFlood)} per extra unit`, chA.has("alertHours") || chA.has("alertFlood") ? "Estimate" : "Default", "IT", "Incident log"],
      ["u", "Caps stop a runaway within", `${+R.capHours.toFixed(2)} h`, srcA("capHours"), "IT", "Spend policy"],
      ["u", "Week-to-week noise in spend per outcome", `About ${p1(R.noise)}`, srcA("noise"), "FinOps for AI lead", "Billing export"],
      ["p", "Token price decline", AKEY.pdecl.text(R.pdecl), srcA("pdecl"), "FinOps for AI lead", "Price sheet"],
    ];
    host.innerHTML = pilotMath() +
      `<div class="two"><div><h3>Per outcome, at today's inputs</h3><div class="formula">` +
      `Value of a correct outcome: V = W \u00D7 T \u00D7 S \u00D7 r + G = ${vLine(inputs).slice(4).replace(/ = ([^=]+)$/, " = <b>$1</b>")}<br>` +
      `Review cost per outcome: ${hLine(inputs).replace(/ = ([^=]+)$/, "")}${spec.reviewX !== 1 ? ` \u00D7 ${spec.reviewX} for the model in use` : ""} = <b>${dollars(H)}</b><br>` +
      (S.catchOf(inputs) > 0 ? `Cost of a wrong outcome after review: M = c \u00D7 rework + (1 ${MINUS} c) \u00D7 M through = ${pctV(S.catchOf(inputs))} \u00D7 ${dollars(S.reworkOf(inputs))} + ${pctV(1 - S.catchOf(inputs))} \u00D7 ${usd(inputs.missLikely)} = <b>${dollars(mE)}</b><br>` : "") +
      `Value per outcome: a\u00B7V ${MINUS} (1 ${MINUS} a)\u00B7M ${MINUS} H = <b>${pctV(a)}</b> \u00D7 ${dollars(inputs.valueLikely)} ${MINUS} ${pctV(1 - a)} \u00D7 ${S.catchOf(inputs) > 0 ? dollars(mE) : `$${inputs.missLikely.toFixed(0)}`} ${MINUS} ${dollars(H)} = <b>${dollars(v)}</b>` +
      `<br>Usage per outcome: u \u00D7 p = <b>${spec.steps.toFixed(1)}</b> steps \u00D7 <b>${Math.round(spec.tokensK)}k</b> tokens \u00D7 <b>${dollars(spec.price)}</b> per 1M = <b>${dollars(cU)}</b>` +
      (onBit(2) ? `<br>After caching and prompt trimming: \u00D7 (1 ${MINUS} ${pctText(inputs.optimizeMid)}) = <b>${dollars(cOpt)}</b>` : "") +
      `<br>Each outcome nets ${dollars(v)} ${MINUS} ${dollars(cOpt)} = <b>${dollars(v - cOpt)}</b> before fixed fees (F).</div>` +
      (() => { const rb = shareFor(((1 - a) * mE + H + cOpt) / a, inputs);
        return Number.isFinite(rb) && rb > 0 && rb <= 1 ? `<p class="small mt">Before fixed fees, each outcome breaks even at a realized share of about ${Math.round(rb * 100)}%, holding W, T, S and G. Each 10 points of realized share is worth ${dollars(laborBase(inputs) / 10)} per correct outcome.</p>` : ""; })() +
      `<p class="small mt">These are today's values. The 36-month averages below differ, because success rises, prices fall and usage creeps.</p>` +
      `<p class="small muted mt">Approved forecast: ${dollars(result.planUnitCost)} per outcome. Ranges around each input come from the source: steps vary \u00B1${Math.round(result.stepsBand * 100)}% (narrower once measured), success ${margin95(result.successBand)} at 95% confidence from ${Math.round(spec.evalN)} evaluation cases.</p>` +
      `</div><div><h3>Why it's a range</h3><p class="small">The equation holds every week. The terms change. Each term starts as a range, so the simulator draws a value from every range, ${S.RUNS.toLocaleString("en-US")} times, and replays ${S.WEEKS} weeks. ` +
      `Along the way the funding rule sets when units go live (N). Adoption ramps up (N). Usage creeps and caching cuts it (u). Runaway loops add spikes (u). Prices fall (p). People react (N). That is why the answer is a range.</p></div></div>` +
      `<h3>Over 36 months, the average of ${S.RUNS.toLocaleString("en-US")} futures</h3>` +
      `<p class="small muted lead">Averages, so the parts add up. ${avgNote(e)} Each line is rounded to the nearest $10k.</p>` + table +
      `<p class="small mt">In the equation bar, u counts both usage lines, at an average price of ${dollars(e.pr)} per 1M tokens. ${tk("U0")} A commitment could ${commitText(c).line}. The prepayment would add ${money(commitText(c).prepay)} to F, and up to ${money(c.commit)} of usage would come off p × N·u, so ${spendEffect(c)}. It is not in the net value above.</p>` +
      `<h3>The rest of the assumptions</h3><div class="tablewrap" style="max-height:440px"><table><thead><tr><th scope="col">Term</th><th scope="col">Assumption</th><th scope="col">Value</th><th scope="col">Source</th><th scope="col">Led by</th><th scope="col">Where it comes from</th></tr></thead><tbody>` +
      A.map(([k, n, val, src, who, from]) => `<tr><td>${tk(k)}</td><td>${n}</td><td class="wrapcell">${val}</td><td>${tag(src)}</td><td>${who}</td><td>${from}</td></tr>`).join("") +
      `</tbody></table></div><p class="small muted mt">Your numbers hold the plan. The ranges and these settings sit on its last tab, ranked by how much each one moves the result. Every run reuses the same random draws, so a change to one input moves the results only through that input.</p>` +
      `<p class="mt"><button type="button" class="btn small" data-assume="open">Open the ranges</button></p>`;
  }

  // gate 1 on the equation tab: how the pilot is simulated and the re-forecast gate 2 uses
  function pilotMath() {
    const pp = gateNow() === 1 ? pilotOf() : null;
    if (!pp) return "";
    const pl = result.pilot.plan, sh = pp.shape, b = pp.bar;
    const parts = [b.planV * (b.planA * sh.S + sh.G), -b.planM * ((1 - b.planA) * sh.S - sh.G), -b.planH * sh.S, -b.planC * sh.K, -sh.F];
    const r = roundParts(parts), tot = r.reduce((t, x) => t + x, 0);
    return `<h3 id="pilotMath" tabindex="-1">Gate 1: how the pilot is simulated</h3><div class="formula">` +
      `In each future the pilot runs ${pl.weeks} weeks: setup, then ${wkN(pl.live)} with real users at ${Math.round(pl.perWeek).toLocaleString("en-US")} outcomes a week. ` +
      `It measures the success rate on ${Math.round(pl.evalN).toLocaleString("en-US")} checked outcomes (${Math.round(pl.checks).toLocaleString("en-US")} a week), AI spend per outcome from the bill, and the value of a correct outcome against the baseline, ${errText(inputs.measErr * Math.sqrt(S.PILOT_REF_LIVE / pl.live))}${pl.live !== S.PILOT_REF_LIVE ? ` (${errText(inputs.measErr)} over ${S.PILOT_REF_LIVE} weeks with real users; more weeks narrow it)` : ""}. It costs wrong outcomes ${errText(S.pilotErrOf(inputs).M)} and logs review time ${errText(S.pilotErrOf(inputs).H)}. Gate 2 narrows each of these to its error.<br>` +
      `Gate 2 re-forecasts the plan at the pilot's numbers: ${tk("V")} measured × (${tk("a")} measured × ${tk("N")} + gain) ${MINUS} ${tk("M")} × ((1 ${MINUS} ${tk("a")} measured) × ${tk("N")} ${MINUS} gain) ${MINUS} ${tk("H")} × ${tk("N")} ${MINUS} AI spend per outcome measured × K ${MINUS} ${tk("F")}<br>` +
      `From the plan under ${mixName(policy)}, as averages of the production run: N = ${sig3(sh.S)} outcomes over 36 months; gain = ${sig3(sh.G)} more correct outcomes from the planned success gain; K = ${sig3(sh.K)}, the outcomes weighted by how AI spend per outcome moves over time; F = ${m2(sh.F)} of fixed fees and runaways.<br>` +
      `At the plan's own numbers: ${m2(r[0])} ${MINUS} ${m2(-r[1])} ${MINUS} ${m2(-r[2])} ${MINUS} ${m2(-r[3])} ${MINUS} ${m2(-r[4])} = <b>${m2(tot)}</b>.<br>` +
      `Gate 2 goes ahead where the re-forecast is $0 or more and no runaway passed ${money(inputs.ruleRunaway)}: <b>${per100(pp.passChance)}</b> futures.</div>` +
      `<p class="small mt">A future that passes runs in production as it would without the pilot. One that fails stops after the pilot. What the pilot buys adds up per future: the pilot ${signed(pp.cover.pilot, money)}, going live later ${signed(pp.cover.wait, money)}, losses avoided ${signed(pp.cover.avoided, money)}, value given up ${signed(pp.cover.givenUp, money)}, together ${signed(pp.cover.total, money)} against straight to production. ` +
      `The sharper forecast is gate 2 as it would be if the pilot read the plan's own numbers: the same futures, with each measured term narrowed to its error.</p>` +
      `<p class="small mt">A future that passes runs in production as it would without the pilot, so the results for gates 2 to 6 do not move. One that fails stops after the pilot, which cost about ${money(pp.spend.p50)}: ${money(pl.cost)} for the team, setup and platform (${money(pl.weekly)} a week), ${money(pp.usage)} of AI usage and ${money(pp.runaway)} of runaways on average, plus ${money(pp.review)} of review time. ` +
      `The pilot cannot see adoption at scale, usage creep or fixed fees, so some plans that pass still lose money. Months for gates 3 and 4 count from the start of production. Production starts ${pl.weeks} weeks later, so over the same 36 months pilot first runs ${pl.weeks} fewer weeks in production: likely ${money(pp.wait.p50)} of value in the futures that go ahead.</p>` +
      `<p class="small mt">The decision shows likely values and the low end. As averages over all futures, so the parts add up: pilot first nets ${money(pp.first.mean, 2)}, straight to production ${money(pp.straight.mean, 2)}, so piloting first ${pp.first.mean >= pp.straight.mean ? "adds" : "costs"} ${money(Math.abs(pp.first.mean - pp.straight.mean))} on average, with ${money(pp.wait.mean)} of it from waiting. ` +
      `Every future the pilot stops loses what the pilot cost, so the chance of any loss is ${odds(pp.first.lossChance)} pilot first, against ${odds(pp.straight.lossChance)} straight to production. The chance of losing more than the pilot costs, ${money(pp.lossLine)}, is ${odds(pp.first.bigLoss)} against ${odds(pp.straight.bigLoss)}.</p>`;
  }

  // ---------- equation bar ----------
  const NET = { sym: "", name: "Net value", own: "none" };
  // 36-month averages across the futures. Built from the totals, so N x [a V - (1 - a) M - H] - Spend is exact.
  function eqVals() {
    const p = result.policies[policy], spec = modelSpec(inputs, inputs.tier), c = result.commits[policy];
    const P = p.parts, sp = p.split, N = Math.max(P.served, 1e-9), C = Math.max(P.correct, 1e-9);
    const a = C / N, V = P.right / C, M = N - C > 1e-9 ? P.wrong / (N - C) : 0, H = sp.review / N;
    const F = sp.fixed + sp.build + sp.guard, tok = Math.max(P.tokens + P.runTok, 1e-9), u = tok / N, uRun = P.runTok / N;
    const pr = (sp.usage + sp.runaway) / tok * 1e6, spend = F + sp.usage + sp.runaway, net = N * (a * V - (1 - a) * M - H) - spend;
    const today = { a: Math.min(spec.success, S.A_MAX), u: spec.steps * spec.tokensK * 1000, p: spec.price, H: inputs.reviewCost * spec.reviewX };
    const r6 = roundParts([P.right, -P.wrong, -sp.review, -F, -sp.usage, -sp.runaway]);
    const d = { right: r6[0], wrong: -r6[1], review: -r6[2], F: -r6[3], usage: -r6[4], run: -r6[5] };
    d.valueNet = d.right - d.wrong - d.review; d.spend = d.F + d.usage + d.run; d.net = d.valueNet - d.spend;
    return { p, spec, c, P, sp, N, a, V, M, H, F, u, uRun, pr, spend, net, today, d, valueNet: P.right - P.wrong - sp.review };
  }
  // net value of one more point of success rate: one outcome in a hundred turns from wrong to correct
  const pointValue = () => { const e = eqVals(); return e.N * 0.01 * (e.V + e.M); };
  const tokText = (x) => (x >= 1e12 ? `${(x / 1e12).toFixed(1)}T` : x >= 1e9 ? `${(x / 1e9).toFixed(0)}B` : compact(x));
  const commitText = (c) => {
    const prepay = c.commit * (1 - inputs.discount), tokens = c.commit / (modelSpec(inputs, inputs.tier).price / 1e6);
    return { prepay, tokens, line: `prepay ${money(prepay)} for ${money(c.commit)} of usage at list price in ${termMonths(contract().t1)}` };
  };
  function termBtn(k, val, opt = {}) {
    const t = k === "net" ? NET : TERMS[k], css = k === "net" ? "var(--primary)" : OWNERS[t.own].css;
    const name = `${t.name}${t.sym && t.sym !== "Spend" ? ` (${t.sym})` : ""}`;
    const attrs = `type="button" data-term="${k}" style="--tc:${css}" aria-pressed="${eqSel === k}"`;
    if (opt.mini) return `<button ${attrs} class="term mini" aria-label="${name}">${t.sym}</button>`;
    if (opt.total) return `<button ${attrs} class="term total" aria-label="${name}: ${val}"><span class="tname" aria-hidden="true">${k === "net" ? "Net value" : t.bar}</span><span class="tval num" aria-hidden="true">${val}</span></button>`;
    return `<button ${attrs} class="term" aria-label="${name}: ${val}"><span class="trow" aria-hidden="true"><span class="tsym">${t.sym}</span><span class="tval num">${val}</span></span><span class="tname" aria-hidden="true">${t.bar || t.name}</span></button>`;
  }
  function avgNote(e) {
    const p = e.p, gap = e.d.net - p.net.p50;
    const why = Math.abs(gap) < 50000 ? "" : gap > 0 ? " A few big wins pull the average up." : " A few big losses pull the average down.";
    return `The likely future nets ${money(p.net.p50)}.${why} 80 in 100 land between ${ends(p.net.p10)} and ${ends(p.net.p90)}.`;
  }
  function renderEqBar() {
    if (!result) return;
    const e = eqVals(), o = (x) => `<span class="op" aria-hidden="true">${x}</span>`, g = (x) => `<span class="eqg">${x}</span>`;
    $("eqplain").innerHTML = `<span class="small muted">Average over 36 months:</span> value of correct outcomes <b class="num">${m2(e.d.right)}</b> ${MINUS} wrong ones <b class="num">${m2(e.d.wrong)}</b> ${MINUS} review <b class="num">${m2(e.d.review)}</b> ${MINUS} AI spend <b class="num">${m2(e.d.spend)}</b> = <b class="num">${m2(e.d.net)}</b> net value.` +
      `<span class="small muted block">Averages add up. ${avgNote(e)}</span>`;
    $("eqtoggle").textContent = eqOpen ? "Hide the equation" : "Show the equation";
    $("eqtoggle").setAttribute("aria-expanded", String(eqOpen));
    $("eqbody").hidden = !eqOpen;
    const l1 = g(termBtn("net", m2(e.d.net), { total: true }) + o("=")) + g(o("\u03A3") + termBtn("N", sig3(e.N)) + o("[")) +
      g(termBtn("a", pct1(e.a)) + o("\u00B7") + termBtn("V", dollars(e.V))) + g(o(`${MINUS} (1 ${MINUS} a)\u00B7`) + termBtn("M", dollars(e.M))) +
      g(o(MINUS) + termBtn("H", dollars(e.H)) + o("]")) + g(o(MINUS) + o("\u03A3") + termBtn("Spend", "", { mini: true }));
    const l2 = g(termBtn("Spend", m2(e.d.spend), { total: true }) + o("=")) + g(termBtn("F", m2(e.d.F)) + o("+")) + g(termBtn("p", dollars(e.pr)) + o("\u00D7 max(0,")) +
      g(o("\u03A3") + termBtn("N", "", { mini: true }) + o("\u00B7") + termBtn("u", sig3(e.u))) + g(o(MINUS) + termBtn("U0", "0") + o(")"));
    $("eqlines").innerHTML = `<div class="eqline">${l1}</div><div class="eqline">${l2}</div>`;
    $("eqsub").textContent = `36-month averages across ${S.RUNS.toLocaleString("en-US")} futures with ${mixName(policy)}, so the terms multiply out. Tap a term to see its numbers, today's value and where the data lives today.`;
    paintEqDetail();
  }
  function paintEqDetail() {
    const html = eqDetail(), host = $("eqdetail");
    if (host.dataset.html !== html) { host.innerHTML = html; host.dataset.html = html; }
    host.style.setProperty("--tc", !eqSel ? "var(--border)" : eqSel === "net" ? "var(--primary)" : OWNERS[TERMS[eqSel].own].css);
    document.querySelectorAll("#eqlines button[data-term]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.term === eqSel)));
  }
  function eqDetail() {
    if (!eqSel) return `<p class="small">Tap any term to see what sets it, who leads it and where the data lives today. ${tk("M")} and ${tk("H")} are workshop estimates, because no product prices them yet.</p>`;
    const e = eqVals(), { p, spec, c, today } = e, k = eqSel, t = k === "net" ? NET : TERMS[k];
    let head = "", body = "", extra = "";
    if (k === "net") { head = `Net value: ${m2(e.d.net)} on average over 36 months`; body = `${avgNote(e)} It is the value of correct outcomes, minus the cost of wrong ones, review and AI spend.`; }
    if (k === "N") { head = `N, outcomes: ${sig3(e.N)} on average over 36 months`; body = `Likely ${compact(p.served.p50)}; 80 in 100 futures: ${compact(p.served.p10)} to ${compact(p.served.p90)}. Set by ${Math.round(inputs.demand).toLocaleString("en-US")} requests per unit a week and an adoption ceiling up to ${pctText(inputs.adoptionHigh)}. The funding rule sets when units go live${onBit(1) ? ", a spend limit can hold work" : ""}, and reactions move it too.`; }
    if (k === "a") { head = `a, success rate: ${pct1(e.a)} on average`; body = `Today ${pctText(today.a)} on ${Math.round(spec.evalN)} evaluation cases, ${margin95(result.successBand)} at 95% confidence. It can rise up to ${Math.round(inputs.successGain * 100)} points in year 1, a Default. Each point is worth about ${money(pointValue())} of net value.`; }
    if (k === "V") {
      const I = inputs, L = laborBase(I) * I.realizedShare, rb = result.breakEvenValue !== null ? shareFor(result.breakEvenValue, I) : NaN;
      head = `V, value of a correct outcome: ${dollars(e.V)} on average`;
      body = `Labor value L = W \u00D7 T \u00D7 S \u00D7 r = ${usd(I.wageHour)} an hour \u00D7 ${hrs(I.minutesToday)} \u00D7 ${pctV(I.aiShare)} \u00D7 ${pctV(I.realizedShare)} = ${dollars(L)}. New value G = ${dollars(I.newValue)}. ` +
        `So you set ${dollars(I.valueLikely)} as likely, in a range of ${dollars(I.valueLikely * 6 / 9)} to ${dollars(I.valueLikely * 12.5 / 9)}. The range reaches further up than down, so the average sits a little above likely.` +
        (result.breakEvenValue !== null ? ` Likely net value breaks even at ${dollars(result.breakEvenValue)}${Number.isFinite(rb) && rb > 0 && rb <= 1 ? `, a realized share of about ${Math.round(rb * 100)}% with W, T, S and G held` : ""}.` : "");
      extra = `<ul class="vlist">` + [["W", "Hourly labor cost", `${usd(I.wageHour)} an hour`, "business"], ["T", "Hours per outcome today", hrs(I.minutesToday), "business"], ["S", "AI share of the task", pctV(I.aiShare), "dev"],
        ["r", "Realized share", pctV(I.realizedShare), "business"], ["G", "New value", dollars(I.newValue), "business"]]
        .map(([s, n, val, o]) => `<li><span class="tk" style="--tc:${OWNERS[o].css}" aria-hidden="true">${s}</span> ${n} <b class="num">${val}</b>${o === "dev" ? ` <span class="who who-dev">Led by Developers</span>` : ""}</li>`).join("") +
        `</ul><p class="small muted">Count each dollar once: freed time counts through r, value the outcome creates counts in G, review counts only in H.</p>`;
    }
    if (k === "M") { head = `M, cost of a wrong outcome: ${dollars(e.M)} on average`; body = `${S.catchOf(inputs) > 0 ? `Review catches ${pctV(S.catchOf(inputs))} of wrong outcomes, and each caught one is redone for ${dollars(S.reworkOf(inputs))}. For one that gets past review, you set` : "You set"} $${inputs.missLikely.toFixed(0)} as likely, in a range of $${(inputs.missLikely * 0.5).toFixed(0)} to $${(inputs.missLikely * 40 / 24).toFixed(0)}. ${pct1(1 - e.a)} of outcomes are wrong on average, so misses cost ${dollars((1 - e.a) * e.M)} per outcome.`; }
    if (k === "H") {
      const rate = inputs.wageHour * rangesOf(inputs).reviewer;
      head = `H, review cost: ${dollars(e.H)} per outcome on average`;
      body = (rate > 0 ? `About ${(e.H / rate * 60).toFixed(1)} minutes at ${usd(rate)} an hour, ${Math.abs(rate - inputs.wageHour) < 1e-9 ? "the hourly labor cost" : `${p1(rangesOf(inputs).reviewer)} of the hourly labor cost`}. It follows the labor cost, so a higher wage raises it.` : "The hourly labor cost is $0, so review costs nothing.") +
        (inputs.tier ? " The model in use changes review time." : "");
    }
    if (k === "Spend") { head = `AI spend: ${m2(e.d.spend)} on average over 36 months`; body = `Likely ${money(p.spend.p50)}; 80 in 100 futures: ${ends(p.spend.p10)} to ${ends(p.spend.p90)}. Fixed fees plus usage at p, with runaway loops counted in u.`; }
    if (k === "F") { head = `F, fixed fees: ${m2(e.d.F)} over 36 months`; body = `Platform and support ${money(e.sp.fixed)}, build ${money(e.sp.build)}${e.sp.guard > 0 ? `, guardrail and optimization work ${money(e.sp.guard)}` : ""}. The same in every future. A commitment's prepayment would count here too.`; }
    if (k === "p") { head = `p, price: ${dollars(e.pr)} per 1M tokens on average`; body = `You pay ${dollars(today.p)} today. Prices fall 0% to 25% a year across the futures, so the 36-month average is lower. Weighted by the tokens used.`; }
    if (k === "u") { head = `u, tokens per outcome: ${sig3(e.u)} on average`; body = `Today ${compact(today.u)}: ${spec.steps.toFixed(1)} agent steps \u00D7 ${Math.round(spec.tokensK)}k tokens. Usage creeps up over time${onBit(1) ? `, and step limits keep ${pctText(S.STEP_LIMIT)} of the creep` : ""}.${onBit(2) ? ` Caching and prompt trimming cut it about ${pctText(inputs.optimizeMid)} from month 4.` : ""} Runaway loops add ${compact(e.uRun)} tokens per outcome on average: tokens burned with no outcome.`; }
    if (k === "U0") { const ct = commitText(c); head = "U\u2080, included units: 0 in this plan"; body = `No units are included, so all usage is paid at p. A commitment sized from the low end of usage would ${ct.line}. In the equation, the prepayment adds ${money(ct.prepay)} to F. U\u2080 grows by the tokens ${money(c.commit)} buys at those months' prices, so up to ${money(c.commit)} of usage comes off p \u00D7 N\u00B7u. Usage reaches it in ${oddsRuns(c.covered)}, and ${spendEffect(c)}. The range does not include it.`; }
    const go = t.fields && t.fields.length ? `<button type="button" class="btn small" data-eqgo="${k}">Show its numbers</button>`
      : k === "U0" ? `<button type="button" class="btn small" data-eqtab="commit">Open Commit and guardrails</button>` : "";
    const meta = k === "net" ? "" : `<p class="small eqmeta"><span class="strong">Led by ${t.led || OWNERS[t.own].name}</span>${tag(termSource(k, inputs))}<span class="muted">Where it lives today: ${t.today}</span></p>`;
    return `<p><b>${head}</b></p><p class="small">${t.what ? `${t.what} ` : ""}${body}</p>${extra}${meta}` +
      (t.gap ? `<p class="small"><span class="chip watch">${t.gap}</span></p>` : "") +
      `<div class="actions eqacts">${go}<button type="button" class="btn small" data-eqtab="math">See the full equation</button></div>`;
  }
  const spendEffect = (c) => (c.saving >= 0 ? `AI spend falls about ${money(c.saving)} on average` : `AI spend rises about ${money(-c.saving)} on average`);
  const saveText = (c) => (c.saving >= 0 ? `saves about ${money(c.saving)}` : `loses about ${money(-c.saving)}`);
  function paintU0() {
    if (!result) return;
    const c = result.commits[policy], ct = commitText(c), K = contract();
    if (!planOn()) { $("u0-v").textContent = "None"; $("u0-n").textContent = "Plan is off, so nothing is committed and U\u2080 stays 0."; return; }
    $("u0-v").textContent = `Option: ${money(c.commit)}`;
    $("u0-n").textContent = `Prepay ${money(ct.prepay)} for ${money(c.commit)} of usage in ${termFull(K.t1)}, at month ${K.commit}, where gate 4 has opened. Usage reaches it in ${oddsRuns(c.covered)} that commit. On average it ${saveText(c)}. It counts in the range.`;
  }
  function showFields(keys) {
    let els = keys.map((k) => $(`in-${k}`)).filter(Boolean);
    if (!els.length) return;
    // fields on one page: Your numbers, on the tab of the first one, or the simulator
    const nums = $("numbers"), onNums = nums.contains(els[0]);
    els = els.filter((el) => nums.contains(el) === onNums);
    if (onNums) { const pn = els[0].closest(".numpanel"); els = els.filter((el) => el.closest(".numpanel") === pn); showNumbers(pn ? pn.id.slice(5) : null, false); }
    else if ($("app").hidden) showApp(false);
    els.forEach((el) => { for (let d = el.closest("details"); d; d = d.parentElement ? d.parentElement.closest("details") : null) d.open = true; });
    if (els.some((el) => $("tl2").contains(el))) tl2Open = true;
    const fields = els.map((el) => el.closest(".field"));
    fields.forEach((f) => { f.classList.remove("flash"); void f.offsetWidth; f.classList.add("flash"); });
    fields[0].scrollIntoView({ block: "center", behavior: "smooth" });
    window.setTimeout(() => els[0].focus({ preventScroll: true }), 400);
  }
  function goTab(t) {
    setTab(t);
    $(`tab-${t}`).closest(".card").scrollIntoView({ block: "start", behavior: "smooth" });
    $(`t-${t}`).focus({ preventScroll: true });
  }
  $("eqtoggle").addEventListener("click", () => { eqOpen = !eqOpen; renderEqBar(); });
  $("eqbar").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-term]");
    if (b) { eqSel = eqSel === b.dataset.term ? null : b.dataset.term; paintEqDetail(); return; }
    const g = e.target.closest("button[data-eqgo]");
    if (g) { showFields(TERMS[g.dataset.eqgo].fields); return; }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-eqtab]");
    if (!b || !result) return;
    if ($("app").hidden) showApp(false);
    goTab(b.dataset.eqtab);
    // a link can also land on one section of the tab
    const to = b.dataset.to && $(b.dataset.to);
    if (to) { to.scrollIntoView({ block: "start", behavior: "smooth" }); to.focus({ preventScroll: true }); }
  });

  // ---------- scenarios tab ----------
  function renderScenarios() {
    const host = $("tab-scen");
    if (!saved.length) { host.innerHTML = `<p class="muted">Save a scenario with the button at the top to compare up to four side by side. Saved scenarios stay in this browser.</p>`; return; }
    const rows = [
      ["This round, likely", (s) => money(s.p.round.p50, 2)],
      ["Gate 3", (s) => monthTxt(s.p.g3.p50)],
      ["Never meets the rule", (s) => per100(s.p.g3never)],
      ["Rule for gates 3 and 4", (s) => ruleShort(s.inputs)],
      ["Net value, 80 in 100", (s) => `${ends(s.p.net.p10)} to ${ends(s.p.net.p90)}`],
      ["Net value, likely", (s) => money(s.p.net.p50)],
      ["AI spend, 80 in 100", (s) => `${ends(s.p.spend.p10)} to ${ends(s.p.spend.p90)}`],
      ["Chance of losing money", (s) => odds(s.p.lossChance)],
      ["Per correct outcome", (s) => dollars(s.p.cpo.p50)],
      ["Breaking the year-1 budget", (s) => odds(s.p.breachChance)],
      ["Assumptions changed", (s) => { const n = assumeChanges(withV(s.inputs)).length; return n ? String(n) : "None"; }],
    ];
    host.innerHTML = `<div class="tablewrap" style="max-height:none"><table><thead><tr><th scope="col"></th>${saved.map((s, i) => `<th scope="col">${s.name}<br><span class="small" style="font-weight:400">${s.desc}</span><br><button type="button" class="btn small mt" data-act="load" data-i="${i}">Load</button> <button type="button" class="btn small mt" data-act="del" data-i="${i}">Remove</button></th>`).join("")}</tr></thead><tbody>` +
      rows.map(([n, f]) => `<tr><th scope="row" style="font-weight:500">${n}</th>${saved.map((s) => `<td class="num" style="text-align:start">${f(s)}</td>`).join("")}</tr>`).join("") + `</tbody></table></div>`;
  }
  $("tab-scen").addEventListener("click", (e) => {
    const del = e.target.closest("button[data-act=del]");
    if (del) { saved.splice(Number(del.dataset.i), 1); persist(); renderScenarios(); return; }
    const b = e.target.closest("button[data-act=load]");
    if (!b || busy) return;
    const s = saved[Number(b.dataset.i)];
    lastBridge = s.inputs.pilotActuals ? lastBridge || pilotBridge(s.inputs) : null;
    // older scenarios carry only V: withV splits it into its parts before the defaults fill the rest
    apply({ ...structuredClone(DEFAULT_INPUTS), ...withV(structuredClone(s.inputs)) }, s.policy, `Loaded ${s.name}: ${s.desc}`);
  });

  // ---------- log ----------
  function renderLog() {
    $("log").innerHTML = log.length === 0
      ? `<p class="muted">${sig(baseline) === sig(DEFAULT_INPUTS) ? "No changes since the approved plan." : "No changes since your starting point from setup."}</p>`
      : `<ol class="log">${log.map((e, i) => `<li class="${i === 0 ? "latest" : ""}"><p class="strong">${e.what}</p>${e.detail ? `<p class="small">${e.detail}</p>` : ""}<p class="muted small">${e.effect}</p></li>`).join("")}</ol>`;
  }

  function renderChecks() { renderReactions(); renderModel(); renderCommit(); renderRuleBoxes(); renderNeeds(); if (level === "story" && view === "developer") renderStory(); }
  // ---------- the Assumptions page ----------
  // Every range a future draws from, and the settings built into the model, in one place. Led by the
  // FinOps for AI lead. A range set by measured data is locked here. Every change shows on the
  // decision, on the printed page and in the changes log, and Reset clears it.
  const AD = S.RANGE_DEFAULTS, AL = S.RANGE_LIMITS, Z90 = 1.2816;
  const p1 = (x) => `${x < 0 ? MINUS : ""}${+(Math.abs(x) * 100).toFixed(1)}%`;
  const sdBand = (x) => `${p1(Math.exp(-Z90 * x) - 1)} to +${p1(Math.exp(Z90 * x) - 1)}`;
  const relText = (p) => `${p1(p[0])} to ${p1(p[1])} of likely`;
  const ASSUME = [
    { key: "V", sec: "range", term: "V", lead: "business", name: "Value of a correct outcome", kind: "rel", scale: 100, step: 0.1, unit: "% of likely",
      text: relText, abs: (p, i) => `${dollars(i.valueLikely * p[0])} to ${dollars(i.valueLikely * p[1])}, most likely ${dollars(i.valueLikely)}`,
      basis: "A placeholder spread around your likely value. The spread in your baseline time study replaces it." },
    { key: "M", sec: "range", term: "M", lead: "business", name: "Cost of a wrong outcome", kind: "rel", scale: 100, step: 0.1, unit: "% of likely",
      text: relText, abs: (p, i) => `$${(i.missLikely * p[0]).toFixed(0)} to $${(i.missLikely * p[1]).toFixed(0)}, most likely $${i.missLikely.toFixed(0)}`,
      basis: "A placeholder spread. The cost of 20 real wrong outcomes replaces it." },
    { key: "H", sec: "range", term: "H", lead: "users", name: "Review cost per outcome", kind: "rel", scale: 100, step: 0.1, unit: "% of likely",
      text: relText, abs: (p, i) => `${dollars(i.reviewCost * p[0])} to ${dollars(i.reviewCost * p[1])}, most likely ${dollars(i.reviewCost)}`,
      basis: "A placeholder spread around review minutes at the labor cost. Two weeks of logged review minutes replace it." },
    { key: "a", sec: "range", term: "a", lead: "dev", name: "Success rate", kind: "locked", src: () => "Your data",
      text: () => `${margin95(result.successBand)} at 95% confidence`,
      abs: (p, i) => `Most likely ${pctText(modelSpec(i, i.tier).success)}, from ${Math.round(modelSpec(i, i.tier).evalN)} evaluation cases`,
      lock: () => "Set by your evaluation cases", basis: "The sampling error of your evaluation cases. More cases, on the Developers tab, narrow it." },
    { key: "gain", sec: "range", term: "a", lead: "dev", name: "Success gain in year 1", kind: "locked", src: () => "Default",
      text: (p, i) => (i.successGain > 0 ? `0 to ${Math.round(i.successGain * 100)} points` : "None assumed"), abs: (p, i) => (i.successGain > 0 ? "Spread evenly across the futures" : "Success stays at what your evaluations show"),
      lock: () => "Its top is set on the Developers tab", basis: "Count on it only once it shows. Set its top on the Developers tab." },
    { key: "adopt", sec: "range", term: "N", lead: "business", name: "Adoption ceiling", kind: "lo", scale: 100, step: 1, unit: "% to 100% of the high end",
      text: (x) => `${p1(x)} to 100% of the high end`, abs: (x, i) => `${pctText(i.adoptionHigh * x)} to ${pctText(i.adoptionHigh)} of requests`,
      basis: "A placeholder for the low end. Weekly use in units 1 and 2 replaces it." },
    { key: "half", sec: "range", term: "N", lead: "business", name: "Weeks to half adoption", kind: "pair", scale: 1, step: 0.5, unit: "weeks",
      text: (p) => `${+p[0].toFixed(2)} to ${+p[1].toFixed(2)} weeks`, abs: () => "In each unit, from the week it goes live",
      basis: "A placeholder. The adoption ramp in units 1 and 2 replaces it." },
    { key: "steps", sec: "range", term: "u", lead: "dev", name: "Agent steps per outcome", kind: "sd", scale: 100, step: 0.5, unit: "%",
      text: (x) => `\u00B1${p1(x)}`, abs: (x, i) => `80 in 100 futures: ${sdBand(x)} around ${modelSpec(i, i.tier).steps.toFixed(1)} steps`,
      lock: (i) => (i.tier ? "Set by that model's evaluations" : i.pilotActuals ? "Set by your pilot telemetry" : ""), src: () => "Your data",
      shown: (i) => (i.tier ? 0.08 : i.pilotActuals ? 0.05 : null),
      basis: "A placeholder spread before measured data. Pilot telemetry replaces it with \u00B15%." },
    { key: "drift", sec: "range", term: "u", lead: "dev", name: "Usage creep per outcome", kind: "pair", scale: 100, step: 1, unit: "% a year",
      text: (p) => `${p1(p[0])} to ${p1(p[1])} a year`, abs: () => "More tokens per outcome as the months go by",
      basis: "A placeholder. Weekly steps per outcome replace it." },
    { key: "opt", sec: "range", term: "u", lead: "dev", name: "Optimization savings", kind: "pm", scale: 100, step: 0.5, unit: "points",
      text: (x) => `\u00B1${+(x * 100).toFixed(1)} points`, abs: (x, i) => `${pctText(Math.max(0, i.optimizeMid - x))} to ${pctText(Math.min(0.9, i.optimizeMid + x))} fewer tokens, used when Optimize is on`,
      basis: "A placeholder spread around the saving set under Optimize. A caching prototype on sample requests replaces it." },
    { key: "burn", sec: "range", term: "u", lead: "it", name: "Runaway burn rate", kind: "one", scale: 1, step: 50, unit: "$ an hour",
      text: (x) => `${full(x)} an hour`, abs: (x) => `Typical. 80 in 100 runaways burn ${full(x * Math.exp(-Z90 * 0.5))} to ${full(x * Math.exp(Z90 * 0.5))} an hour`,
      basis: "A placeholder. Your tokens-per-minute quota and incident log replace it." },
    { key: "noise", sec: "range", term: "u", lead: "finops", name: "Week-to-week noise in spend per outcome", kind: "sd", scale: 100, step: 0.5, unit: "%",
      text: (x) => `\u00B1${p1(x)}`, abs: (x) => `80 in 100 weeks: ${sdBand(x)} around the trend`,
      basis: "A placeholder. Your billing export replaces it." },
    { key: "pdecl", sec: "range", term: "p", lead: "finops", name: "Token price decline", kind: "pair", scale: 100, step: 1, unit: "% a year",
      text: (p) => `${p1(p[0])} to ${p1(p[1])} a year`, abs: () => "Below 0% means prices rise",
      basis: "A placeholder. Price changes in your agreement replace it." },
    { key: "reviewer", sec: "set", term: "H", lead: "users", name: "Reviewer hour, as a share of the hourly labor cost", kind: "one", scale: 100, step: 5, unit: "%",
      text: (x) => p1(x), abs: (x, i) => `${usd(i.wageHour * x)} an hour, so review costs ${dollars(i.reviewCost)} per outcome`,
      basis: "Assumes the people who do the work today check it. Raise it if a more senior role reviews." },
    { key: "alertHours", sec: "set", term: "u", lead: "it", name: "Time to stop a runaway with alerts only", kind: "one", scale: 1, step: 0.25, unit: "hours",
      text: (x) => `${+x.toFixed(2)} h`, abs: () => "With one unit live, alerts only",
      basis: "A placeholder. Your incident log replaces it." },
    { key: "alertFlood", sec: "set", term: "u", lead: "it", name: "Slower per extra live unit, alerts only", kind: "one", scale: 100, step: 5, unit: "%",
      text: (x) => `+${p1(x)}`, abs: () => "Each extra unit adds alerts. Switch it off on the Reactions tab",
      basis: "A placeholder. Your incident log replaces it." },
    { key: "capHours", sec: "set", term: "u", lead: "it", name: "Caps stop a runaway within", kind: "one", scale: 1, step: 0.25, unit: "hours", src0: "Your plan",
      text: (x) => `${+x.toFixed(2)} h`, abs: () => "When Control is on",
      basis: "Set by your spend policy, with IT." },
    { key: "stepLimit", sec: "set", term: "u", lead: "dev", name: "Step limits keep this share of usage creep", kind: "one", scale: 100, step: 5, unit: "%",
      text: (x) => p1(x), abs: () => "When Control is on",
      basis: "A placeholder. Weekly steps per outcome under step limits replace it." },
  ];
  const AKEY = Object.fromEntries(ASSUME.map((a) => [a.key, a]));
  // the ranking names each input as the inputs panel tags it
  const RK = {
    V: ["Value of a correct outcome", "V", () => "Estimate"], M: ["Cost of a wrong outcome", "M", () => "Estimate"],
    H: ["Review cost per outcome", "H", () => "Estimate"], a: ["Success rate", "a", () => "Your data"],
    gain: ["Success gain in year 1", "a", () => "Default"], steps: ["Agent steps per outcome", "u", (i) => (i.pilotActuals || i.tier ? "Your data" : "Your plan")],
    drift: ["Usage creep per outcome", "u", () => "Default"], burn: ["Runaway burn rate", "u", () => "Default"],
    pdecl: ["Token price decline", "p", () => "Default"], adopt: ["Adoption ceiling", "N", () => "Your plan"],
    half: ["Weeks to half adoption", "N", () => "Default"], opt: ["Optimization savings", "u", () => "Estimate"],
  };
  const sameA = (x, y) => (Array.isArray(x) ? x.every((v, k) => Math.abs(v - y[k]) < 1e-9) : Math.abs(x - y) < 1e-9);
  const aLocked = (a, i) => a.kind === "locked" || !!(a.lock && a.lock(i));
  // assumptions in effect that differ from the default: a locked range is not in effect
  const assumeChanges = (i = inputs) => { const R = rangesOf(i); return ASSUME.filter((a) => !aLocked(a, i) && !sameA(R[a.key], AD[a.key])); };
  const aSrc = (a, i, changed) => (aLocked(a, i) ? a.src(i) : changed ? "Estimate" : a.src0 || "Default");
  const aShow = (v, a) => String(+(v * a.scale).toFixed(a.scale === 100 ? 1 : 2));
  function aEditor(a, R, i) {
    const lk = aLocked(a, i);
    if (lk) {
      const v = a.shown && a.shown(i) !== null ? a.shown(i) : R[a.key];
      return `<span class="alocked"><b class="num">${a.text(v, i)}</b><span class="chip none">${a.lock(i)}</span></span>`;
    }
    const v = R[a.key], L = AL[a.key], dis = "";
    const box = (idx, val, lo, hi, what) => `<input type="number" id="as-${a.key}-${idx}" data-ak="${a.key}" data-ai="${idx}" min="${+(lo * a.scale).toFixed(4)}" max="${+(hi * a.scale).toFixed(4)}" step="${a.step}" value="${aShow(val, a)}" data-shown="${aShow(val, a)}" aria-label="${a.name}, ${what}, ${a.unit}"${sameA(val, Array.isArray(AD[a.key]) ? AD[a.key][idx] : AD[a.key]) ? "" : ' class="chg"'}${dis}>`;
    if (Array.isArray(v)) {
      const l0 = Array.isArray(L[0]) ? L[0] : L, l1 = Array.isArray(L[0]) ? L[1] : L;
      return `<div class="aed">${box(0, v[0], l0[0], l0[1], "low end")}<span class="muted">to</span>${box(1, v[1], l1[0], l1[1], "high end")}<span class="small muted">${a.unit}</span></div>`;
    }
    return `<div class="aed">${a.kind === "pm" || a.kind === "sd" ? `<span class="muted">\u00B1</span>` : ""}${box(0, v, L[0], L[1], "value")}<span class="small muted">${a.unit}</span></div>`;
  }
  function aRow(a, R, chk, I = inputs, wait = new Set()) {
    const changed = chk.has(a.key), src = aSrc(a, I, changed), lk = aLocked(a, I);
    const v = lk && a.shown && a.shown(I) !== null ? a.shown(I) : R[a.key];
    const from = `<span class="afrom">${tag(src)}${changed ? `<span class="chip watch">Changed</span>` : ""}${wait.has(a.key) ? `<span class="chip watch">Waits to run</span>` : ""}</span>${changed ? `<span class="small muted block">Default ${a.text(AD[a.key], I)}</span>` : ""}`;
    const basis = `${a.basis}${src === "Default" ? `<span class="muted block">Sources: none cited yet</span>` : ""}`;
    return `<tr${changed ? ' class="chg"' : ""}><td><span class="aname">${tk(a.term, "", true)}<span>${a.name}</span></span><span class="who who-${a.lead} block">Led by ${OWNERS[a.lead].name}</span></td>` +
      `<td>${aEditor(a, R, I)}<span class="small muted block">${a.abs(v, I)}</span></td><td>${from}</td><td class="small">${basis}</td></tr>`;
  }
  function rankHTML() {
    const rk = result.ranking, items = rk.items.filter((x) => RK[x.key]), chk = new Set(assumeChanges().map((a) => a.key));
    const vals = items.flatMap((x) => [x.low, x.high]).concat([rk.mean, 0]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.03 || 1; lo -= pad; hi += pad;
    const X = (v) => ((v - lo) / (hi - lo)) * 100, at = (v) => `inset-inline-start:${X(v).toFixed(2)}%`;
    const seg = (a, b, cls) => `<span class="torseg ${cls}" style="inset-inline-start:${Math.min(X(a), X(b)).toFixed(2)}%;width:${Math.abs(X(b) - X(a)).toFixed(2)}%"></span>`;
    const zero = `<span class="torzero" style="${at(0)}"></span>`, mean = `<span class="tormean" style="${at(rk.mean)}"></span>`;
    const rows = items.map((x, n) => {
      const [name, term, src] = RK[x.key];
      return `<li class="torrow${n < 3 ? " rk1" : ""}"><div class="torname">${tk(term, "", true)}<span class="tn">${name}</span>${tag(src(inputs))}${chk.has(x.key) ? `<span class="chip watch">Range changed</span>` : ""}</div>` +
        `<div class="tortrack" aria-hidden="true">${zero}${seg(rk.mean, x.low, "lo")}${seg(rk.mean, x.high, "hi")}${mean}</div>` +
        `<div class="torval small num"><span>Lowest tenth <b>${money(x.low)}</b></span><span>Highest tenth <b>${money(x.high)}</b></span></div></li>`;
    }).join("");
    const near = (v) => Math.abs(X(v) - X(0)) < 9;
    const axis = `<li class="toraxis" aria-hidden="true"><span></span><div class="torticks">${near(lo + pad) ? "" : `<span class="tick" style="${at(lo + pad)}">${money(lo + pad)}</span>`}<span class="tick" style="${at(0)}">$0</span>${near(hi - pad) ? "" : `<span class="tick" style="${at(hi - pad)}">${money(hi - pad)}</span>`}</div><span></span></li>`;
    const head = `<li class="toraxis" aria-hidden="true"><span></span><div class="torticks"><span class="tick strong" style="${at(rk.mean)}">Average ${money(rk.mean, 2)}</span></div><span></span></li>`;
    const top = items[0], soft = items.slice(0, 3).filter((x) => ["Estimate", "Default"].includes(RK[x.key][2](inputs))).length;
    const word = ["", "One", "Two", "All three"][soft];
    const read = `<b>${RK[top.key][0]}</b> moves the 36-month net value most: ${money(top.low)} on average in the futures where it is lowest, ${money(top.high)} where it is highest.` +
      (soft ? ` ${word} of the top three ${soft === 1 ? "is an estimate or a placeholder. Measure it before you narrow its range here." : "are estimates or placeholders. Measure them before you narrow their ranges here."}` : " The top three come from your data or your plan.");
    return `<p class="aread">${read}</p><ul class="tor">${head}${rows}${axis}</ul>` +
      `<p class="torleg small"><span><i class="lo"></i>The input in its lowest tenth of futures</span><span><i class="hi"></i>In its highest tenth</span><span><i class="mean"></i>Average of all futures</span><span><i class="zero"></i>$0</span></p>`;
  }
  const aStep = (n, id, title, sub, body) => `<section class="sstep" aria-labelledby="${id}"><div class="sshead"><span class="snum" aria-hidden="true">${n}</span><div><h2 id="${id}">${title}</h2><p class="muted small">${sub}</p></div></div>${body}</section>`;
  const aTable = (rows, h) => `<div class="tablewrap" style="max-height:none"><table class="atbl"><thead><tr><th scope="col">${h[0]}</th><th scope="col">${h[1]}</th><th scope="col">${h[2]}</th><th scope="col">Basis</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  function paintNumBtn(n = assumeChanges().length) {
    const b = $("openNumbers");
    if (!b) return;
    b.textContent = n ? `Your numbers \u00B7 ${n} changed` : "Your numbers";
    b.classList.toggle("achg", n > 0);
  }
  function renderAssume() {
    paintNumBtn();
    const host = $("assumeBody");
    if (!host) return;
    if (!result) { host.innerHTML = `<p class="muted">Running the simulation&hellip;</p>`; return; }
    // a rerun disables the boxes, which drops focus: give it back to the box the user was in
    const act = document.activeElement, keep = !$("numbers").hidden && (act === document.body || $("numbers").contains(act)) ? aFocus : null;
    const I = pendInputs(), R = rangesOf(I), ch = assumeChanges(I), chk = new Set(ch.map((a) => a.key)), wait = new Set(pend ? Object.keys(pend.r) : []);
    const where = `${gateNow() === 1 ? "Gate 1, before the pilot" : "Gate 2, with pilot results"}${DOT}${mixName(policy)}`;
    $("assumeStatus").innerHTML = ch.length
      ? `<span class="chip watch">${ch.length} changed from default</span><span class="small">${ch.map((a) => a.name).join(", ")}</span><button type="button" class="btn small" data-aact="reset">Reset to defaults</button><span class="small muted">${where}</span>`
      : `<span class="chip pass">All at default</span><span class="small muted">${where}. A change here waits with your other numbers, and runs when you go back to the simulator.</span>`;
    const rows = (sec) => ASSUME.filter((a) => a.sec === sec).map((a) => aRow(a, R, chk, I, wait)).join("");
    const stale = pendN() ? `<p class="small"><span class="chip watch">From the last run</span> The changes that wait show here once they run.</p>` : "";
    host.innerHTML =
      aStep(1, "ash1", "What moves the decision most", `Average net value over 36 months under ${mixName(policy)}, in the futures where each input sits in its lowest tenth and in its highest tenth. The longer the bar, the more that range matters.`, stale + rankHTML()) +
      aStep(2, "ash2", "The ranges each future draws from", "Each future draws one value from every range. A range your data sets is locked: change the data on its role's tab instead.", aTable(rows("range"), ["Input", "Range", "Range from"])) +
      aStep(3, "ash3", "Settings built into the model", "Single values the model uses in every future.", aTable(rows("set"), ["Setting", "Value", "From"])) +
      aStep(4, "ash4", "Fixed for every run", "These stay fixed so a change moves the result only through what you changed, and two runs compare like for like.",
        `<ul class="afixed"><li><b>${S.RUNS.toLocaleString("en-US")} futures</b> for every run and every mix of Control and Optimize.</li><li><b>The same random draws</b> every time. Each future keeps its own draws, so the ranking and every comparison stay fair.</li><li><b>36 months, week by week</b>, with monthly reviews and ${S.UNITS} rollout units: two at go-live, then ${togetherOf() ? "four at gates 3 and 4 together" : "two at gate 3 and two at gate 4"}.</li></ul>` +
        `<p class="small muted mt">These ranges cover the custom agent. The company-wide rollout keeps its own ranges and weekly noise, on its own Your numbers page.</p>`);
    if (keep && $(keep) && !$(keep).disabled) $(keep).focus({ preventScroll: true });
  }
  // what the decision and the printed page say when an assumption is not at its default
  function assumeMark() {
    const ch = assumeChanges();
    if (!ch.length) return "";
    const R = rangesOf(inputs);
    const list = ch.map((a) => `${a.name} ${a.text(R[a.key], inputs)} (default ${a.text(AD[a.key], inputs)})`).join("; ");
    return `<p class="amark"><span class="chip watch">${ch.length} ${ch.length === 1 ? "assumption" : "assumptions"} changed from default</span><span class="small">${list}.</span><button type="button" class="linkbtn small noprint" data-assume="open">Review them</button></p>`;
  }
  function readAssume(a, idx, cur, def) {
    const el = $(`as-${a.key}-${idx}`);
    if (!el || el.value === el.dataset.shown) return cur;
    const x = parseFloat(el.value);
    if (!Number.isFinite(x)) return cur;
    const v = x / a.scale, tol = (a.scale === 100 ? 0.05 : 0.005) / a.scale + 1e-12;
    if (Math.abs(v - def) <= tol) return def;
    if (Math.abs(v - cur) <= tol) return cur;
    return v;
  }
  function commitAssume(key) {
    const a = AKEY[key];
    if (!a || !result) return;
    const I = pendInputs();
    if (aLocked(a, I)) return;
    const R = rangesOf(I), before = R[key], d = AD[key];
    const val = Array.isArray(before) ? [readAssume(a, 0, before[0], d[0]), readAssume(a, 1, before[1], d[1])] : readAssume(a, 0, before, d);
    const after = rangesOf({ ...I, ranges: { ...R, [key]: val } })[key];
    if (sameA(before, after)) { renderAssume(); return; }
    holdRange(key, after);
  }

  // ---------- Your numbers: one tab per role, then the ranges and how people respond ----------
  // A change here waits. Every change that waits runs once, when you go back to the simulator or choose Run now.
  const NUM_TABS = ["business", "developers", "it", "users", "finops", "ranges"];
  const pendN = () => (pend ? Object.keys(pend.f).length + Object.keys(pend.r).length : 0);
  function pendInputs() {
    if (!pend) return inputs;
    const hasR = Object.keys(pend.r).length > 0;
    return withV({ ...inputs, ...pend.f, ...(hasR ? { ranges: { ...rangesOf(inputs), ...pend.r } } : {}) });
  }
  const sameV = (x, y) => x === y || (typeof x === "number" && typeof y === "number" && Math.abs(x - y) < 1e-9);
  function holdField(f, v) {
    pend = pend || { f: {}, r: {} };
    if (sameV(inputs[f.key], v)) delete pend.f[f.key]; else pend.f[f.key] = v;
    draft[f.key] = v;
    paintField(f); paintNumbers();
  }
  function holdRange(key, val) {
    pend = pend || { f: {}, r: {} };
    if (sameA(rangesOf(inputs)[key], val)) delete pend.r[key]; else pend.r[key] = val;
    renderAssume(); paintNumbers();
  }
  function pendItems() {
    if (!pendN()) return [];
    const I = pendInputs(), R0 = rangesOf(inputs), R1 = rangesOf(I);
    const vm = ` (V ${dollars(vOf(inputs))} ${ARROW} ${dollars(vOf(I))})`;
    let vDone = false;
    const out = Object.entries(pend.f).map(([k, v]) => {
      const f = FIELD[k], addV = f.part && !vDone && Math.abs(vOf(I) - vOf(inputs)) > 1e-9;
      if (addV) vDone = true;
      return { name: f.label, text: `${f.label}: ${f.show(inputs[k])} ${ARROW} ${f.show(v)}${addV ? vm : ""}` };
    });
    for (const k of Object.keys(pend.r)) out.push({ name: AKEY[k].name, text: `Assumption: ${AKEY[k].name} ${AKEY[k].text(R0[k], inputs)} ${ARROW} ${AKEY[k].text(R1[k], I)}` });
    return out;
  }
  function runPending() {
    if (!pendN()) { pend = null; return; }
    if (busy || !result) { window.setTimeout(runPending, 120); return; }
    const items = pendItems(), next = pendInputs();
    pend = null;
    apply(next, policy, items.length === 1 ? items[0].text : `Your numbers: ${items.length} changes`, items.length === 1 ? undefined : `${items.map((x) => x.text).join("; ")}.`);
  }
  function undoPending() { pend = null; draft = structuredClone(inputs); paintFields(); renderAssume(); paintNumbers(); }
  function numCounts() {
    const c = { all: 0, data: 0, plan: 0, est: 0 };
    for (const f of FIELDS) {
      if (!NUM_GROUPS.includes(f.group)) continue;
      const src = fsrc(f);
      c.all += 1;
      if (src === "Your data") c.data += 1; else if (src === "Your plan") c.plan += 1; else c.est += 1;
    }
    return c;
  }
  const countLine = (c) => `${c.all} numbers set the terms: <b>${c.data}</b> from your data, <b>${c.plan}</b> from your plan and <b>${c.est}</b> estimates or defaults`;
  function paintNumbers() {
    const c = numCounts(), items = pendItems(), ch = assumeChanges().length, bar = $("numBar");
    if (bar) bar.innerHTML = items.length
      ? `<span class="chip watch">${items.length} ${items.length === 1 ? "change waits" : "changes wait"}</span><span class="small">${items.map((x) => x.name).join(", ")}. ${busy ? "The simulator is running." : "They run when you go back to the simulator."}</span>` +
        `<span class="numbtns"><button type="button" class="btn small primary" data-num="run"${busy ? " disabled" : ""}>Run now</button><button type="button" class="btn small" data-num="undo">Undo ${items.length === 1 ? "it" : "them"}</button></span>`
      : `<span class="chip none">${busy ? "Running" : "No changes waiting"}</span><span class="small muted">${countLine(c)}.</span>`;
    for (const t of NUM_TABS) {
      const el = $(`numc-${t}`);
      if (!el) continue;
      const mine = (k) => (t === "ranges" ? FIELD[k].group === "rx" : FIELD[k].group === t);
      const n = t === "ranges" ? FIELDS.filter((f) => f.group === "rx").length + ASSUME.length : FIELDS.filter((f) => f.group === t).length;
      const w = !pend ? 0 : Object.keys(pend.f).filter(mine).length + (t === "ranges" ? Object.keys(pend.r).length : 0);
      el.textContent = w ? `${w} waiting` : String(n);
      el.classList.toggle("wait", w > 0);
    }
    const card = $("numCard"), w = pendN();
    if (card) card.innerHTML = `<div class="numtop"><h3>Your numbers</h3><button type="button" class="btn small" data-numopen="">Open</button></div>` +
      `<p>${countLine(c)}.</p><p class="numroles">${NUM_GROUPS.map((gid) => `<button type="button" class="who who-${GROUP[gid].own}" data-numopen="${gid}">${GROUP[gid].name}</button>`).join("")}</p>` +
      `<p class="muted">${ch ? `${ch} ${ch === 1 ? "assumption" : "assumptions"} changed from default.` : "Every range at its default."}${w ? ` ${w} ${w === 1 ? "change waits" : "changes wait"} to run.` : ""}</p>`;
    paintNumBtn(ch);
    // a file of measured numbers loads once the changes that wait have run or been undone
    document.querySelectorAll("#numbers button[data-numfile]").forEach((b) => { const hold = b.dataset.numfile === "load" && (pendN() > 0 || busy); b.disabled = hold; b.title = hold && pendN() ? "Run or undo the changes that wait first" : ""; });
  }
  function setNumTab(t) {
    numTab = NUM_TABS.includes(t) ? t : "business";
    for (const x of NUM_TABS) {
      const b = $(`numt-${x}`), pn = $(`nump-${x}`);
      b.setAttribute("aria-selected", String(x === numTab)); b.tabIndex = x === numTab ? 0 : -1; pn.hidden = x !== numTab;
    }
  }
  function showNumbers(t, focus) {
    if (!appOpened) return;
    $("setup").hidden = true; $("app").hidden = true; $("seatapp").hidden = true; $("numbers").hidden = false;
    $("openSetup").hidden = false; $("openNumbers").hidden = true;
    for (const id of ["seatNumbers", "seatOpenNumbers"]) { const el = document.getElementById(id); if (el) el.hidden = true; }
    setNumTab(t || numTab);
    paintFields(); renderAssume(); paintNumbers();
    try { history.replaceState(null, "", "#numbers"); } catch (e) { /* sandboxed viewer */ }
    window.scrollTo(0, 0);
    if (focus) $("numTitle").focus();
  }
  const showAssume = (focus) => showNumbers("ranges", focus);
  let aFocus = null;
  const numTabsEl = $("numbers").querySelector(".numtabs");
  numTabsEl.addEventListener("click", (e) => { const b = e.target.closest("button[role=tab]"); if (b) setNumTab(b.id.slice(5)); });
  numTabsEl.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = NUM_TABS.indexOf(numTab), n = NUM_TABS[(i + (e.key === "ArrowRight" ? 1 : NUM_TABS.length - 1)) % NUM_TABS.length];
    setNumTab(n); $(`numt-${n}`).focus(); e.preventDefault();
  });
  $("numbers").addEventListener("focusin", (e) => { if (e.target.id) aFocus = e.target.id; });
  $("numbers").addEventListener("change", (e) => { const el = e.target.closest("input[data-ak]"); if (el) commitAssume(el.dataset.ak); });
  $("numbers").addEventListener("click", (e) => {
    const nf = e.target.closest("button[data-numfile]");
    if (nf) { if (!pendN() && !busy) $(nf.dataset.numfile === "load" ? "loadFile" : "sample").click(); return; }
    const n = e.target.closest("button[data-num]");
    if (n) { if (n.dataset.num === "run") runPending(); else undoPending(); return; }
    const b = e.target.closest("button[data-aact]");
    if (!b || !result) return;
    if (b.dataset.aact === "reset") {
      pend = pend || { f: {}, r: {} };
      const R0 = rangesOf(inputs);
      for (const a of ASSUME) { if (aLocked(a, inputs)) continue; if (sameA(R0[a.key], AD[a.key])) delete pend.r[a.key]; else pend.r[a.key] = AD[a.key]; }
      renderAssume(); paintNumbers();
    }
  });
  $("numBack").addEventListener("click", () => showApp(true));
  document.addEventListener("click", (e) => {
    const o = e.target.closest("[data-numopen]");
    if (o && !$("app").hidden) { showNumbers(o.dataset.numopen || null, true); return; }
    const b = e.target.closest("[data-assume]");
    if (b) showAssume(true);
  });
  $("openNumbers").addEventListener("click", () => showNumbers(null, true));

  function renderAll() {
    setSwitch($("pilot"), inputs.pilotActuals);
    const psw = $("pilot").lastChild;
    if (psw && psw.nodeType === 3) psw.textContent = `Sample pilot results, ${pilotWeeksText(S.pilotSample(inputs))}`;
    setSwitch($("trust"), inputs.trustShock);
    paintFields();
    gateView.render(); renderTimeline(); renderDecision(); renderStory(); renderEqBar(); paintU0(); renderChart(); renderTable(); renderPolicies(); renderNeeds();
    renderGates(); renderReactions(); renderModel(); renderCommit(); renderMath(); renderScenarios(); renderLog(); renderAssume(); paintNumbers();
  }

  let lastW = 0, rz = 0;
  new ResizeObserver(() => {
    const w = Math.floor($("chart").clientWidth);
    if (!result || Math.abs(w - lastW) < 2) return;
    lastW = w; window.clearTimeout(rz); rz = window.setTimeout(renderChart, 80);
  }).observe($("chart"));

  $("about").textContent = `Each mix of Control and Optimize runs ${S.RUNS.toLocaleString("en-US")} simulated futures, week by week over 36 months. Before any pilot results, each future first runs the pilot (gate 1), and gate 2 goes ahead only where the plan, re-forecast at the pilot's numbers, stays at $0 or more. Reviews are monthly. Gates 3 and 4 each have a decision date, the first review that can release them, and open there or at a later review once your funding rule holds, so gate timing is a result; the timeline shows how often each is ready by its date. Gates 5 and 6 follow the contract calendar you set: pay as you go until gate 5 commits a term, and gate 6 renews it when the term ends. A longer pilot costs more team weeks and starts production later, so over the same 36 months it gives up the plan's last weeks of value. After gate 2, sample results to date can move the plan through gates 3 to 6: every future shares the months already past, each measured term narrows to its measurement error, and only the months still to run are simulated. Reactions feed back each week and can be switched off one at a time. Every run reuses the same random draws, so a change to one input moves the results only through that input. The last tab of Your numbers lists every range and built-in setting, ranks them by how much each moves the result, and shows any change on the decision.`;
  // ---------- setup page: what it answers, who brings what, pick a start ----------
  const DEF_NAME = "AI agent for routine requests";
  const ROLES = [
    { id: "business", name: "Business owner", own: "business", q: "Is it worth funding?", terms: ["N", "V", "M"], pick: "I'm the business owner",
      bring: ["The rollout plan and requests per unit a week (N)", "Value of a correct outcome (V): labor value (wage, time, AI share, realized share) plus new value", "Cost of a wrong outcome (M)", "The funding rule and year-one budget, with finance", "Review time, from end users (H)"],
      today: ["N: Foundry runs, Copilot Studio sessions", "V: public wage statistics plus your time studies; Copilot Studio savings, Viva Insights reports", "M and H: no product prices them yet"] },
    { id: "developer", name: "Developer", own: "dev", q: "What does each outcome use?", terms: ["a", "u", "F"], pick: "I'm the developer",
      bring: ["Evaluation results: success rate and test cases (a)", "The AI share of the task, a part of V (S)", "Weekly agent steps and tokens per step from the pilot (u)", "The same numbers for each model you might use", "The one-time build cost (F)"],
      today: ["a: Foundry evaluators, Copilot Studio success rate", "S: a statistical estimate first, then your evaluations", "u: Foundry token metrics. Copilot Studio counts Copilot Credits instead.", "F: your project plan"] },
    { id: "it", name: "IT", own: "it", q: "Which guardrails and limits do we set?", terms: ["F"], pick: "I'm in IT",
      bring: ["Platform and support fees a month (F), with the FinOps for AI lead", "Guardrail settings: time to stop a runaway with caps and owners, the spend limit above plan and credit approval time", "The chance of a runaway agent, from platform telemetry", "Admin time to run caps, owners and limits (F)", "The gate 4 date, when the guardrails meet full volume"],
      today: ["F: provisioned throughput, invoices", "Steps, tokens and runaways: Foundry tracing", "Limits: AI Gateway token limits, Foundry cost controls (preview)", "Owners and risky agents: Microsoft Agent 365"] },
    { id: "finops", name: "FinOps for AI lead", own: "finops", q: "What will it cost, and how sure are we?", terms: ["p", "U0"], pick: "I'm the FinOps for AI lead",
      bring: ["Weekly actuals from the billing export", "Negotiated price per 1M tokens (p)", "Commitment discount and term, which set included units (U\u2080)"],
      today: ["Spend: the billing export (FOCUS), Microsoft Cost Management, Foundry cost views (preview)", "p: price sheets, cost exports in FOCUS", "U\u2080: seat allowances, prepaid capacity, PTU utilization"],
      own2: "You keep the result: AI spend over time, as a range." },
  ];
  const REQUEST = [
    "FinOps for AI planning simulator: data request for a custom agent",
    "Gate 2 workshop on [date]. Bring each number as low, likely and high, with its source. A best guess with a range is fine.",
    "",
    "Business owner",
    "- The rollout plan: business units, release dates and requests per unit a week (N). Today: Foundry runs, Copilot Studio sessions.",
    "- Value of a correct outcome (V): labor value (wage, time, AI share, realized share) plus new value. Bring the hourly labor cost with benefits (W), minutes per outcome today (T), the plan for freed time (r) and any before-and-after or A/B results (G). Today: public wage statistics plus your time studies.",
    "- Cost of a wrong outcome (M): rework, escalation, lost customers. No product prices this yet.",
    "- The funding rule and the year-one budget, with finance.",
    "",
    "Developer",
    "- Evaluation results: success rate and number of test cases (a). Today: Foundry evaluators, Copilot Studio success rate.",
    "- The AI share of the task, a part of V (S): a statistical estimate first, then your evaluations.",
    "- Weekly agent steps per outcome and tokens per step from the pilot (u). Today: Foundry token metrics. Copilot Studio counts Copilot Credits instead.",
    "- For each model you might use: success rate, test cases, steps, tokens per step, price and review minutes.",
    "- The one-time build cost (F).",
    "",
    "IT",
    "- Platform and support fees a month (F), with the FinOps for AI lead. Today: provisioned throughput, GitHub Copilot seats.",
    "- Guardrail settings, with the FinOps for AI lead: time to stop a runaway, spend limits, credit approval time. IT leads gate 4, where they are tested at full volume.",
    "",
    "End users",
    "- Review minutes per outcome, averaged over every outcome (H). The simulator prices them at the hourly labor cost; say so if a more senior role reviews. No product measures review cost yet.",
    "- The share of wrong outcomes review catches, and the time to redo a caught one, from review logs. A caught one costs only its rework.",
    "",
    "FinOps for AI lead",
    "- Weekly actuals from the billing export as a CSV file: week, outcomes, agent steps, tokens per step, price per million, runaway cost, evaluations passed and run.",
    "- Negotiated price per 1M tokens (p). Today: price sheets, cost exports in FOCUS.",
    "- Commitment discount and term, which set included units (U0). Today: seat allowances, prepaid capacity, PTU utilization.",
  ].join("\n");
  const S0 = {
    role: VIEWS[prefs.role] ? prefs.role : "business",
    start: prefs.start === "mine" ? "mine" : "example",
    pilot: !!prefs.pilot,
    pilotKind: prefs.pilot && prefs.pilot.kind === "file" ? "file" : "sample",
    file: prefs.pilot && prefs.pilot.kind === "file" && prefs.pilot.m ? prefs.pilot : null,
  };
  function bigEq() {
    const b = (k) => { const t = TERMS[k]; return `<span class="bt${t.sym.length > 2 ? " word" : ""}" style="--tc:${OWNERS[t.own].css}"><span class="bsym">${t.sym}</span><span class="bname">${t.short || t.name}</span></span>`; };
    const lab = (sym, name, k) => `<span class="bt opl"${k ? ` style="--tc:${OWNERS[TERMS[k].own].css}"` : ""}><span class="bsym">${sym}</span><span class="bname">${name}</span></span>`;
    const o = (x) => `<span class="bop">${x}</span>`;
    const sum = (k, name) => `<span class="bt" style="--tc:${OWNERS[TERMS[k].own].css}"><span class="bsym">\u03A3${TERMS[k].sym}</span><span class="bname">${name}</span></span>`;
    const total = `<span class="bt total"><span class="bsym">Net value</span><span class="bname">&nbsp;</span></span>`;
    const l0 = total + o("=") + sum("V", "Value of each correct outcome") + o(MINUS) + sum("M", "Cost of each wrong outcome") + o(MINUS) + sum("H", "Review cost of each outcome") + o(MINUS) +
      `<span class="bt word" style="--tc:${OWNERS.finops.css}"><span class="bsym">AI spend</span><span class="bname">The whole AI bill</span></span>`;
    const l1 = total + o("=") + lab("\u03A3", "weeks, types") + b("N") + o("[") + b("a") + o("\u00B7") + b("V") +
      o(MINUS) + lab(`(1 ${MINUS} a)\u00B7`, "share wrong") + b("M") + o(MINUS) + b("H") + o("]") + o(MINUS) + lab("\u03A3", "weeks") + b("Spend");
    const l2 = b("Spend") + o("=") + b("F") + o("+") + b("p") + lab("\u00D7 max(0,", "only usage above") + lab("\u03A3", "&nbsp;") + b("N") + o("\u00B7") + b("u") + o(MINUS) + b("U0") + o(")");
    const legend = ["business", "dev", "it", "users", "finops"].map((k) => `<span><i style="--tc:${OWNERS[k].css}"></i>${OWNERS[k].name}</span>`).join("");
    return { idea: `<p class="eqstep"><b>The idea.</b> Correct outcomes earn value. Wrong ones cost money. Review takes people's time and can catch wrong ones. The AI has a bill. Net value is what is left.</p>` +
      `<div class="bline" role="img" aria-label="The idea: net value equals the value of every correct outcome, minus the cost of every wrong outcome, minus the review cost of every outcome, minus the whole AI bill.">${l0}</div>` +
      `<p class="ownlegend"><span class="muted">Led by</span>${legend}</p>`, full:
      `<p class="eqstep"><b>The complete form the simulator runs.</b> It works with averages per outcome, adds up every week and every outcome type, and builds AI spend from the bill.</p>` +
      `<div class="bline" role="img" aria-label="Net value equals, added up over every week and outcome type: outcomes times the success rate times the value of a correct outcome, minus the share wrong times the cost of a wrong outcome, minus review cost per outcome. Then minus AI spend, added up over every week.">${l1}</div>` +
      `<div class="bline" role="img" aria-label="AI spend each week equals fixed fees, plus the price per unit times usage above the included units: outcomes of every type times units per outcome, minus the included units.">${l2}</div>` +
      `<p class="muted small">\u03A3 adds up every week and every outcome type. Spend sits outside the bracket because fixed fees and included units belong to the whole workload. M is the average cost of a wrong outcome: review can catch some, and a caught one costs only its rework.</p>` };
  }
  // What each role gets in "Who are you?": the question its story asks at each gate. Keep in step with the stories.
  const ROLE_QS = {
    business: ["Is it worth testing, and what must the pilot prove?", "What will each outcome cost at scale, and what will it return?", "Is the proof holding in real use?",
      "Does it hold at full volume, with spend under control?", "How much spend can we commit for a term?", "Keep, resize, switch or stop?"],
    developer: ["What must the build show in the pilot?", "Does the build fit its budget per outcome?", "Are your numbers holding the rule?",
      "Do your numbers hold at full volume?", "How does the build change the commitment?", "Should we switch models at the renewal?"],
    it: ["What must the pilot measure, and which guardrails go in?", "Which guardrails do we set for production?", "Are the guardrails holding as use grows?",
      "Does it hold at full volume, with spend under control?", "How much spend can we commit for a term?", "Keep, resize, switch or stop?"],
    finops: ["What will year 1 cost if it goes ahead?", "Which forecast and guardrails do you approve?", "Is spend tracking the forecast?",
      "Does spend hold at full volume?", "How much spend can we commit for a term?", "Keep, resize, switch or stop?"],
  };
  function paintRoleGets() {
    const r = ROLES.find((x) => x.id === S0.role) || ROLES[0], host = $("roleGets");
    if (!host) return;
    host.style.setProperty("--tc", OWNERS[r.own].css);
    if (host.dataset.role !== r.id) { host.innerHTML = Gates.roleGets(r.name, r.own, ROLE_QS[r.id]); host.dataset.role = r.id; }
  }
  const roleCard = (r) => `<div class="rolecard" data-role="${r.id}" style="--tc:${OWNERS[r.own].css}">` +
    `<div><h3>${r.name}</h3><p class="q">${r.q}</p></div><p class="rterms">${r.terms.map((k) => tk(k)).join("")}</p>` +
    `<details class="rdet"><summary>What you bring</summary><div><p class="lbl">You bring</p><ul>${r.bring.map((x) => `<li>${x}</li>`).join("")}</ul></div>` +
    `<div><p class="lbl">Where it lives today</p><ul>${r.today.map((x) => `<li>${x}</li>`).join("")}</ul></div></details>` + (r.own2 ? `<p class="small strong">${r.own2}</p>` : "") +
    `<button type="button" class="btn pick" aria-pressed="false">${r.pick}</button></div>`;
  // My plan on the setup page: [input id, key, scale shown]. The five parts of V; success, review and wrong outcomes;
  // volume and budget. Limits come from the same fields Your numbers uses, so a number means the same everywhere.
  const SPV = [["sp-W", "wageHour", 1], ["sp-T", "minutesToday", 1], ["sp-S", "aiShare", 100], ["sp-r", "realizedShare", 100], ["sp-G", "newValue", 1]];
  const SPM = [["sp-a", "successLikely", 100], ["sp-H", "reviewMinutes", 1], ["sp-c", "catchShare", 100], ["sp-rw", "reworkShare", 100], ["sp-M", "missLikely", 1]];
  const SPX = [["sp-N", "demand", 1], ["sp-B", "budgetY1", 1]], SPALL = [...SPV, ...SPM, ...SPX];
  const SPROUND = { missLikely: 1, demand: 100, budgetY1: 100000 };
  const limOf = (k) => (k === "budgetY1" ? [FIELD.budgetY1.min, BUDGET_MAX] : [FIELD[k].min, FIELD[k].max]);
  const inLim = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  // a shown value the user has not edited keeps its exact stored value (2/3 shows as 66.7)
  const spShown = {};
  const setSp = (id, v, scale) => { const t = String(+(v * scale).toFixed(scale === 100 ? 1 : 2)); $(id).value = t; spShown[id] = { t, v }; };
  const readSp = (id, d, scale) => { const el = $(id); if (spShown[id] && el.value === spShown[id].t) return spShown[id].v; const v = parseFloat(el.value); return Number.isFinite(v) ? v / scale : d; };
  const spRaw = (id, k, sc) => { const v = readSp(id, DEFAULT_INPUTS[k], sc), st = SPROUND[k]; return st ? Math.round(v / st) * st : v; };
  function readPlan() {
    const o = { name: ($("sp-name").value || "").trim().slice(0, 80) || DEF_NAME };
    for (const [id, k, sc] of SPALL) o[k] = inLim(spRaw(id, k, sc), limOf(k));
    o.valueLikely = vOf(o);
    return o;
  }
  // a number My plan held inside its limits: said under the plan until that box changes again, and in a notice at once
  const spCap = {};
  function spCapCheck(id, k, sc) {
    const raw = spRaw(id, k, sc), v = inLim(raw, limOf(k)), f = FIELD[k];
    if (Math.abs(v - raw) < 1e-9) { delete spCap[id]; return; }
    spCap[id] = `${f.label} ${v < raw ? "capped at" : "raised to"} ${f.show(v)}, the ${v < raw ? "highest" : "lowest"} the simulator takes`;
    if (window.SimNotice) window.SimNotice(`${spCap[id]}.`);
  }
  const hPlan = () => `Review cost follows W: ${hLine({ ...DEFAULT_INPUTS, ...readPlan() })} per outcome.`;
  const mPlan = () => mLine({ ...DEFAULT_INPUTS, ...readPlan() });
  const currentChoice = () => ({
    start: S0.start, plan: readPlan(),
    pilot: !S0.pilot ? null : S0.pilotKind === "file" ? (S0.file ? { ...S0.file, kind: "file" } : null) : { kind: "sample" },
  });
  function startFrom(pr) {
    const next = structuredClone(DEFAULT_INPUTS), bits = [];
    let bridgeOut = null, label = "";
    if (pr && pr.start === "mine" && pr.plan) {
      // a saved plan is kept inside the same limits as every input
      for (const [, k] of [...SPM, ...SPX]) if (Number.isFinite(pr.plan[k])) next[k] = inLim(pr.plan[k], limOf(k));
      const vp = {};
      for (const [, k] of SPV) if (Number.isFinite(pr.plan[k])) vp[k] = inLim(pr.plan[k], limOf(k));
      // a plan saved before V had parts carries only valueLikely
      const pv = withV(VKEYS.every((k) => Number.isFinite(vp[k])) ? vp : { valueLikely: Number.isFinite(pr.plan.valueLikely) ? inLim(pr.plan.valueLikely, [0, 4500]) : undefined });
      for (const k of [...VKEYS, "valueLikely"]) next[k] = pv[k];
      bits.push(`value of a correct outcome ${dollars(next.valueLikely)} (${vLine(next).slice(4).replace(/ = [^=]+$/, "")})`, `success rate ${pctV(next.successLikely)}`,
        S.catchOf(next) > 0 ? `a wrong outcome ${dollars(S.missOf(next))} on average (review catches ${pctV(next.catchShare)}, ${full(next.missLikely)} when one gets through)` : `cost of a wrong outcome $${next.missLikely.toFixed(0)}`,
        `review ${+next.reviewMinutes.toFixed(2)} min per outcome`, `${Math.round(next.demand).toLocaleString("en-US")} requests per unit a week`, `year-1 budget ${money(next.budgetY1)}`);
    }
    if (pr && pr.pilot) {
      const pd = pr.pilot.kind === "file" && pr.pilot.m ? pr.pilot : { m: sampleReadings(S.pilotSample(withV(next)).actual), b: pilotBridge(), label: "Pilot weeks 5 to 8" };
      bridgeOut = pd.b; label = pd.label;
      return { next: pilotInputs(next, pd.m), bits, bridge: bridgeOut, label };
    }
    return { next: withV(next), bits, bridge: bridgeOut, label };
  }
  function renderReady() {
    const st = startFrom(currentChoice()), ch = currentChoice(), pilot = !!st.next.pilotActuals;
    const kinds = { measured: ["a", "p"], plan: ["N", "F"], est: ["V", "M", "H"], sized: ["U0"] };
    if (pilot) kinds.measured.splice(1, 0, "u"); else kinds.plan.push("u");
    // value, misses and review the pilot measured against the baseline move from estimates to measured data
    const pmx = pilot && isObj(st.next.pilotMeas) ? st.next.pilotMeas : null;
    if (pmx) for (const [t, k] of [["V", "V"], ["M", "M"], ["H", "reviewMinutes"]]) if (finite(pmx[k])) { kinds.est = kinds.est.filter((x) => x !== t); kinds.measured.push(t); }
    const grp = (label, ks, note) => `<span class="rgrp"><span class="small strong">${label}</span>${ks.map((k) => tk(k)).join("")}${note ? `<span class="small muted">${note}</span>` : ""}</span>`;
    const fileOwn = ch.pilot && ch.pilot.kind === "file";
    const who = S0.start === "example"
      ? "Example plan: every number is illustrative. The groups show where each number would come from."
      : "Your plan sets N, V, a, M and H. The other terms start from the example until you change them in the simulator.";
    const pil = !pilot ? " The simulator opens at gate 1 and runs the pilot in every future. Add pilot data to start at gate 2." : fileOwn ? ` Your pilot file measures u and p, a if it has evaluations${pmx ? ", and V, M or H from its value columns" : ""}. The simulator opens at gate 2.` : " The sample pilot measures u, p and a, and V, M and H against the baseline. It is illustrative too. The simulator opens at gate 2.";
    const html = `<p class="small"><b>Your starting point:</b> ${who}${pil} It starts with Plan on, and Control and Optimize off.</p>` +
      `<p class="rrow">${grp("Measured data", kinds.measured)}${grp("Plan", kinds.plan)}${kinds.est.length ? grp("Estimates", kinds.est, kinds.est.includes("M") || kinds.est.includes("H") ? "no product prices M or H yet" : "") : ""}${grp("Included units", kinds.sized, "0 until you commit")}</p>`;
    if ($("ready").dataset.html !== html) { $("ready").innerHTML = html; $("ready").dataset.html = html; }
  }
  // the three needs on the setup page, from the same list as the need boxes: Plan on, Control and Optimize off, as the simulator first opens
  const needCardsHTML = () => NEEDS.map((n) => `<div class="needcard${n.dflt ? " on" : ""}">` +
    `<div class="needtop"><h3>${n.name}<span class="needwhat">${n.need}</span></h3><span class="chip none">${n.dflt ? "On by default" : "Switch on or off"}</span></div>` +
    `<p class="needjobs">${n.jobs.join(DOT)}</p><p class="ncdo">${n.does}</p>` +
    `<p class="ncms"><b>Where Microsoft helps:</b> ${cap(n.short)}.</p></div>`).join("");
  function buildSetup() {
    const eq = bigEq();
    $("bigeq").innerHTML = eq.idea; $("bigeqFull").innerHTML = eq.full;
    $("gatesSetup").innerHTML = Gates.tiles(agentTiles());
    $("howNeedsAgent").innerHTML = Gates.howNeeds(NEEDS, "a");
    $("roles").innerHTML = ROLES.map(roleCard).join("");
    const P0 = prefs.plan || {};
    const P = { name: typeof P0.name === "string" && P0.name ? P0.name : DEF_NAME };
    for (const [, k] of [...SPM, ...SPX]) P[k] = Number.isFinite(P0[k]) ? inLim(P0[k], limOf(k)) : DEFAULT_INPUTS[k];
    const pv = withV(VKEYS.every((k) => Number.isFinite(P0[k])) ? P0 : { valueLikely: P0.valueLikely });
    $("sp-name").value = P.name;
    for (const [id, k, sc] of [...SPM, ...SPX]) setSp(id, P[k], sc);
    for (const [id, k, sc] of SPV) setSp(id, pv[k], sc);
    $("skipNext").checked = !!prefs.skip;
  }
  function paintSetup() {
    document.querySelectorAll("#roles .rolecard").forEach((c) => { const on = c.dataset.role === S0.role; c.classList.toggle("on", on); c.querySelector(".pick").setAttribute("aria-pressed", String(on)); });
    paintRoleGets();
    document.querySelectorAll("#setup [data-start]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.start === S0.start)));
    $("myplan").hidden = S0.start !== "mine";
    $("sp-pilot").setAttribute("aria-pressed", String(S0.pilot));
    $("pilotopts").hidden = !S0.pilot;
    document.querySelectorAll("#setup [data-pilotkind]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pilotkind === S0.pilotKind)));
    const A = PILOT.actual;
    $("sp-fileinfo").textContent = S0.pilotKind !== "file"
      ? `Agent steps ${A.steps}, tokens per step ${A.tokensK}k, price ${dollars(A.price)} per 1M, ${A.evalN} evaluation cases. Against the baseline: value ${Math.round(PILOT.read.V * 100)}% of plan, wrong outcomes ${Math.round(PILOT.read.M * 100)}%, review time ${Math.round(PILOT.read.reviewMinutes * 100)}%.`
      : S0.file ? `Loaded ${S0.file.name || "your file"}: ${S0.file.label.toLowerCase()}.` : "No file loaded yet.";
    $("openSim").textContent = appOpened ? "Start over from this setup" : "Open the simulator";
    $("skipSetup").hidden = !appOpened && !seenBefore && !window.SeatOpened;
    $("skipSetup").textContent = appOpened ? "Back to the simulator" : "Skip to the simulator";
    $("backSim").hidden = !appOpened;
    $("bmoney").textContent = `(${money(readPlan().budgetY1)})`;
    $("sp-vcalc").textContent = vLine(readPlan());
    $("sp-hcalc").textContent = hPlan();
    $("sp-mcalc").textContent = mPlan();
    $("sp-capmsg").textContent = Object.keys(spCap).length ? `${Object.values(spCap).join(". ")}.` : "";
    renderReady();
    if (window.SetupKick) window.SetupKick();
  }
  function copyRequest() {
    const done = (ok) => {
      $("copyMsg").textContent = ok ? "Copied. Paste it into an email or a chat." : "Copying was blocked, so here is the list.";
      if (!ok) { $("reqText").textContent = REQUEST; $("reqText").hidden = false; }
    };
    const fallback = () => {
      try {
        const ta = document.createElement("textarea"); ta.value = REQUEST; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); done(ok);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(REQUEST).then(() => done(true), fallback); else fallback();
  }
  const setPlanName = (name) => {
    $("planName").textContent = name || DEF_NAME;
    document.querySelector(".top .sample").textContent = name ? "Your plan. The rest uses illustrative numbers." : "Sample workload with illustrative numbers";
  };
  function showSetup(focus) {
    $("setup").hidden = false; $("app").hidden = true; $("openSetup").hidden = true; $("numbers").hidden = true; $("openNumbers").hidden = true;
    paintSetup();
    try { history.replaceState(null, "", "#setup"); } catch (e) { /* sandboxed viewer */ }
    window.scrollTo(0, 0);
    if (focus) $("setupTitle").focus();
  }
  function ensureChecks() {
    if (!result || checks || busy) return;
    const v = version;
    window.setTimeout(() => { if (v !== version || checks || busy) return; checks = runChecks(inputs, policy, result); renderChecks(); }, 40);
  }
  function showApp(focus) {
    $("setup").hidden = true; $("app").hidden = false; $("openSetup").hidden = false; $("numbers").hidden = true; $("openNumbers").hidden = false; paintNumBtn();
    ensureChecks();
    try { history.replaceState(null, "", "#sim"); } catch (e) { /* sandboxed viewer */ }
    window.scrollTo(0, 0);
    if (focus) $("planName").focus();
    if (pendN()) runPending();
  }
  function backToSim() { prefs.role = S0.role; savePrefs(); showApp(true); setView(S0.role); }
  function openFromSetup() {
    if (S0.pilot && S0.pilotKind === "file" && !S0.file) { $("sp-filemsg").textContent = "Load a weekly actuals file first, or use the sample pilot."; return; }
    const ch = currentChoice(), first = !appOpened;
    prefs = { skip: $("skipNext").checked, role: S0.role, start: ch.start, plan: ch.plan, pilot: ch.pilot, name: ch.start === "mine" ? ch.plan.name : "" };
    savePrefs();
    const st = startFrom(prefs);
    appOpened = true;
    pend = null;
    setPlanName(prefs.name);
    showApp(true); setView(S0.role);
    baseline = structuredClone(st.next); baselineBridge = st.bridge;
    // starting over always returns to Plan only, as the setup page says
    if (sig(st.next) === sig(inputs) && policy === 0) return;
    lastBridge = st.bridge;
    const top = refreshes[0];
    if (st.bridge && !(top && top.label === st.label && Math.abs(top.forecast - st.bridge.forecast) < 0.5 && Math.abs(top.actual - st.bridge.actual) < 0.5)) {
      refreshes.unshift({ label: st.label, forecast: st.bridge.forecast, actual: st.bridge.actual });
      if (refreshes.length > 6) refreshes.length = 6;
      try { window.localStorage.setItem(STORE + "-refresh", JSON.stringify(refreshes)); } catch (e) { /* storage blocked */ }
    }
    const what = `${first ? "Started" : "Restarted"} from setup: ${st.bits.length ? "your plan" : "the example plan"}${st.bridge ? `, with pilot data (${st.label.toLowerCase()})` : ""}`;
    const detail = (st.bits.length ? `Your plan: ${st.bits.join(", ")}. ` : "") + (st.bridge ? bridgeText(st.bridge) : "");
    apply(st.next, 0, what, detail, { fresh: first });
  }
  $("roles").addEventListener("click", (e) => { const c = e.target.closest(".rolecard"); if (c) { S0.role = c.dataset.role; paintSetup(); } });
  document.querySelectorAll("#setup [data-start]").forEach((b) => b.addEventListener("click", () => { S0.start = b.dataset.start; paintSetup(); if (S0.start === "mine") $("sp-name").focus(); }));
  $("sp-pilot").addEventListener("click", () => { S0.pilot = !S0.pilot; paintSetup(); });
  document.querySelectorAll("#setup [data-pilotkind]").forEach((b) => b.addEventListener("click", () => {
    S0.pilotKind = b.dataset.pilotkind; $("sp-filemsg").textContent = ""; paintSetup();
    if (S0.pilotKind === "file" && !S0.file) $("sp-file").click();
  }));
  $("sp-file").addEventListener("change", async () => {
    const f = $("sp-file").files[0];
    $("sp-file").value = "";
    if (!f) return;
    try { const r = parseActuals(await f.text()); S0.file = { kind: "file", m: r.m, b: r.b, label: r.label, name: f.name }; $("sp-filemsg").textContent = ""; }
    catch (err) { $("sp-filemsg").textContent = `Could not read ${f.name}. ${err.message}`; }
    paintSetup();
  });
  $("sp-format").addEventListener("click", () => $("sample").click());
  for (const id of ["sp-name", ...SPALL.map((x) => x[0])]) {
    $(id).addEventListener("change", () => {
      const own = SPALL.find((x) => x[0] === id);
      if (own) spCapCheck(...own);
      const P = readPlan();
      for (const [sid, k, sc] of SPALL) setSp(sid, P[k], sc);
      paintSetup();
    });
    $(id).addEventListener("input", () => { const P = readPlan(); $("bmoney").textContent = `(${money(P.budgetY1)})`; $("sp-vcalc").textContent = vLine(P); $("sp-hcalc").textContent = hPlan(); $("sp-mcalc").textContent = mPlan(); });
  }
  $("skipNext").addEventListener("change", () => { prefs.skip = $("skipNext").checked; savePrefs(); });
  $("copyReq").addEventListener("click", copyRequest);
  $("openSim").addEventListener("click", openFromSetup);
  $("skipSetup").addEventListener("click", () => (appOpened ? backToSim() : openFromSetup()));
  $("backSim").addEventListener("click", backToSim);
  $("openSetup").addEventListener("click", () => showSetup(true));
  window.addEventListener("hashchange", () => {
    const h = location.hash.slice(1);
    if (h === "setup" && $("setup").hidden) showSetup(true);
    else if ((h === "numbers" || h === "assume") && $("numbers").hidden) { if (appOpened) showNumbers(h === "assume" ? "ranges" : null, true); }
    else if (h === "sim" && $("app").hidden) { if (appOpened) backToSim(); else openFromSetup(); }
  });

  // ---------- the page list: open any page of the custom agent ----------
  const NAV_PART = { decision: "decision", levers: "leversH", gatebar: "gatebar", chart: "chartCard", policies: "polcard", log: "logcard" };
  function navLand(el) {
    if (!el) return;
    if (!el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
    window.requestAnimationFrame(() => {
      el.scrollIntoView({ block: "start" });
      el.focus({ preventScroll: true });
      el.classList.remove("whyflash"); void el.offsetWidth; el.classList.add("whyflash");
    });
  }
  // ---------- export: the plan and its results, as rows a spreadsheet opens ----------
  const plainText = (h) => { const d = document.createElement("div"); d.innerHTML = String(h); return d.textContent.replace(/\s+/g, " ").trim(); };
  function exportRows() {
    if (!result) return null;
    const R = result.policies, step = stepNow(), g = Gates.LIST[gateNow() - 1], card = $("storyCard"), po = result.perOutcome;
    const q = (sel) => { const e = card && card.querySelector(sel); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
    const r0 = (x) => Math.round(x), pc = (x) => +(x * 100).toFixed(1), c2 = (x) => +x.toFixed(2);
    const name = $("planName").textContent;
    const rows = [
      ["FinOps for AI Planning Simulator: export"],
      ["Plan", name], ["Scenario", "A custom agent for one use case"], ["Exported", new Date().toLocaleString("en-US")],
      ["Where the plan is", `Gate ${g.n} of 6, ${g.name}${step >= 2 ? `, month ${walkOf(step).month}` : ""}`],
      ["Plan", planOn() ? "On" : "Off"], ["Control and Optimize", mixName(policy)], ["Futures simulated", S.RUNS],
      ["How to read it", "US dollars over 36 months unless a row says otherwise. Likely is the middle future. Low end: 10 in 100 futures do worse. High end: 10 in 100 do better."],
      [], ["The answer at this gate"], ["Question", q("#storyTitle")], ["Answer", q(".stverdict")], ["Why", q(".stline")],
      [], ["Results by mix"],
      ["Mix", "Likely net value", "Low end", "High end", "Chance of a loss, %", "Year-1 AI spend, likely", "Chance of breaking the year-1 budget, %", "AI spend per correct outcome, likely"],
      ...R.map((p, k) => [mixName(k), r0(p.net.p50), r0(p.net.p10), r0(p.net.p90), pc(p.lossChance), r0(p.y1.p50), pc(p.breachChance), c2(p.cpo.p50)]),
      [], ["Each outcome at today's numbers"], ["Term", "Value", "Unit"],
      ["Success rate", pc(po.success), "%"], ["Value of a correct outcome", c2(inputs.valueLikely), "$"],
      ["Wrong outcomes review catches", pc(S.catchOf(inputs)), "%"], ["Cost of a wrong outcome after review", c2(S.missOf(inputs)), "$"],
      ["Review cost", c2(po.review), "$"], ["AI spend", c2(po.cost), "$"], ["Net per outcome", c2(po.net), "$"],
      [], ["Your numbers and levers"], ["Group", "Led by", "Number", "Value", "As shown", "Source"],
    ];
    for (const f of FIELDS) {
      const gp = GROUP[f.group], v = inputs[f.key];
      if (!gp || v === undefined) continue;
      rows.push([gp.name, (OWNERS[f.lead || gp.own] || {}).name || "", f.label, typeof v === "number" ? +v.toFixed(6) : String(v), f.show ? plainText(f.show(v)) : String(v), fsrc(f)]);
    }
    const RR = rangesOf(inputs), chA = new Set(assumeChanges().map((x) => x.key));
    rows.push([], ["Ranges and settings"], ["Name", "Range or setting", "Source"]);
    for (const a of ASSUME) {
      let t = "";
      try { t = plainText(a.abs ? a.abs(RR[a.key], inputs) : a.text ? a.text(RR[a.key], inputs) : ""); } catch (e) { t = ""; }
      rows.push([a.name, t, aSrc(a, inputs, chA.has(a.key))]);
    }
    rows.push([], [`Month by month, ${mixName(policy)}`],
      ["Month", "AI spend low", "AI spend likely", "AI spend high", "Value low", "Value likely", "Value high", "Net to date low", "Net to date likely", "Net to date high"]);
    for (const m of result.months) rows.push([m.month, r0(m.spend.p10), r0(m.spend.p50), r0(m.spend.p90), r0(m.value.p10), r0(m.value.p50), r0(m.value.p90), r0(m.cum.p10), r0(m.cum.p50), r0(m.cum.p90)]);
    return { name, rows };
  }
  window.AgentNav = {
    exportRows,
    // setup can open only with a pilot file when the reader picked one
    canOpen() { return !(S0.pilot && S0.pilotKind === "file" && !S0.file); },
    setup() { showSetup(true); },
    // a view's story or the full simulator; part lands on one section of the full simulator
    open(v, lvl, part) {
      const want = v || view;
      if (!appOpened) { S0.role = want; openFromSetup(); if (!appOpened) return; } else showApp(false);
      if (want !== view) { setView(want); S0.role = want; prefs.role = want; savePrefs(); }
      // a story that is still running redraws its title when the run ends, so the title takes the focus then
      navFocus = !part && lvl !== "full" && !$("storyTitle");
      setLevel(lvl === "full" ? "full" : "story", !part);
      if (!part) return;
      if (part.startsWith("tab:")) { const k = part.slice(4); setTab(k); navLand($(`t-${k}`).closest(".card")); return; }
      if (part === "timeline") { tl2Open = true; if (result) renderTimeline(); navLand($("tl2")); return; }
      if (part === "about") { const d = document.querySelector("#app footer details"); d.open = true; navLand(d.querySelector("summary")); return; }
      navLand($(NAV_PART[part]));
    },
    numbers(t) { if (!appOpened) { openFromSetup(); if (!appOpened) return; } showNumbers(t, true); },
    // the guided tour: it starts over on the example plan with Plan only, and leaves the setup choices as they were
    tour: {
      ready: () => !!result && !busy,
      step: () => stepNow(),
      view: () => view,
      mix: () => ({ policy, plan: planOn() }),
      dirty: () => appOpened && (sig(inputs) !== sig(DEFAULT_INPUTS) || policy !== 0),
      reset() {
        const st = startFrom({ start: "example" });
        appOpened = true; pend = null; setPlanName("");
        showApp(false); setView("business");
        baseline = structuredClone(st.next); baselineBridge = st.bridge; lastBridge = st.bridge;
        apply(st.next, 0, "Tour: started over on the example plan", "The guided tour runs on the example plan.", { fresh: true });
      },
      setView(v) { if (VIEWS[v] && v !== view) setView(v); else setLevel("story", false); },
      pilot() { if (!inputs.pilotActuals) $("pilot").click(); },
      walk(n) { walkTo(n); },
      jump() { walkJump(); },
      plain() { if (policy !== 0 || !planOn()) apply({ ...inputs, plan: true }, 0, "Tour: back to Plan only", "Control and Optimize off, Plan on."); },
      level(l) { setLevel(l === "full" ? "full" : "story", false); },
    },
  };

  // ---------- start: the setup page, or straight to the simulator ----------
  buildSetup();
  const h0 = (location.hash || "").slice(1);
  if (h0 === "sim" || h0 === "assume" || h0 === "numbers" || (h0 !== "setup" && prefs.skip)) {
    const st = startFrom(prefs);
    inputs = st.next; draft = structuredClone(inputs); baseline = structuredClone(inputs); baselineBridge = st.bridge; lastBridge = st.bridge;
    appOpened = true; setPlanName(prefs.start === "mine" ? prefs.name : "");
    showApp(false);
    if (h0 === "assume" || h0 === "numbers") showNumbers(h0 === "assume" ? "ranges" : null, false);
  } else showSetup(false);
  // The browser jumps to the #setup or #numbers section when the page finishes loading, which hides the top bar. Start at the very top instead.
  window.addEventListener("load", () => {
    const id = (location.hash || "").slice(1), el = id ? document.getElementById(id) : null;
    if (!el || window.scrollY === 0) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    if (top < 120 && Math.abs(window.scrollY - top) < 2) window.scrollTo(0, 0);
  }, { once: true });
  fitAll(inputs);
  setView(S0.role);
  paintFields();
  setBusy(true);
  window.setTimeout(() => {
    result = runModel(inputs, policy);
    logStep(stepNow(), result);
    $("loading").hidden = true; $("resultsBody").hidden = false;
    busy = false;
    renderAll();
    lastW = Math.floor($("chart").clientWidth);
    setBusy(false);
    $("announce").textContent = `Range ready. Likely net value ${money(result.policies[policy].net.p50)}.`;
    if (!$("app").hidden) ensureChecks();
  }, 50);
})();
