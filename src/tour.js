// The guided tour: the demo script, for people who open the simulator on their own.
// A short tour (8 stops) and the full story in 9 chapters. Each stop takes the simulator to a screen, rings one part
// of it and says what it shows. Numbers in the captions are read off the screen at that stop, so they match what the
// reader sees. A stop whose number cannot be read says the same thing without it.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const AT = () => window.AgentNav && window.AgentNav.tour;
  const ST = () => window.SeatNav && window.SeatNav.tour;
  if (!$("tourMenu") || !AT() || !ST()) return;

  // ---------- reading the screen ----------
  const vis = (e) => !!e && (e.checkVisibility ? e.checkVisibility() : e.offsetParent !== null);
  const clean = (t) => (t || "").replace(/\s+/g, " ").replace(/\s*See why\s*$/i, "").replace(/\s+,/g, ",").trim();
  const sentences = (t) => clean(t).split(/(?<=[.!?])\s+(?=[A-Z0-9\u2212$])/);
  const lower1 = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const noStop = (t) => (t || "").replace(/[.\s]+$/, "");
  function reader() {
    const h = { miss: [] };
    const one = (sel) => [...document.querySelectorAll(sel)].find(vis) || null;
    h.t = (sel) => { const e = one(sel), t = e ? clean(e.innerText) : ""; if (!t) h.miss.push(sel); return t; };
    // a row of a story card's list: the text beside its label
    h.dd = (card, label) => {
      const dt = [...document.querySelectorAll(`${card} dl.stlist dt`)].find((x) => vis(x) && clean(x.innerText).startsWith(label));
      const dd = dt ? dt.nextElementSibling : null, t = dd ? clean(dd.innerText) : "";
      if (!t) h.miss.push(`${card} ${label}`);
      return t;
    };
    h.li = (sel, i) => { const l = [...document.querySelectorAll(`${sel} > li`)].filter(vis), e = l[i < 0 ? l.length + i : i]; const t = e ? clean(e.innerText) : ""; if (!t) h.miss.push(`${sel} li ${i}`); return t; };
    h.m = (text, re, label) => { const x = (text || "").match(re); if (!x) h.miss.push(label || String(re)); return x ? x[1] : ""; };
    h.first = (text, n) => sentences(text).slice(0, n || 1).join(" ");
    // a row of How the range narrowed, as words: "-$780k to $6.3M (likely $1.7M, loss 23 in 100)"
    h.rng = (i) => {
      const t = h.li("#storyRange ol.rngrows", i), x = t.match(/([\u2212-]?\$[\d.]+[kM]? to [\u2212-]?\$[\d.]+[kM]?) \u00B7 (likely \$[\d.]+[kM]?) \u00B7 (loss .+)$/);
      if (!x) { h.miss.push(`range row ${i}`); return ""; }
      return `${x[1]} (${x[2]}, ${x[3]})`;
    };
    // a table row as its cells, found by the start of its first cell, or by text in any cell
    const tableOf = (T) => (typeof T === "string" ? [...document.querySelectorAll(T)].find(vis) : T) || null;
    const cells = (r) => [...r.cells].map((c) => clean(c.innerText));
    h.row = (T, label) => { const t = tableOf(T), r = t ? [...t.rows].find((x) => x.cells.length && clean(x.cells[0].innerText).startsWith(label)) : null; if (!r) { h.miss.push(`row ${label}`); return []; } return cells(r); };
    h.rowHas = (T, text) => { const t = tableOf(T), r = t ? [...t.rows].find((x) => clean(x.innerText).includes(text)) : null; if (!r) { h.miss.push(`row with ${text}`); return []; } return cells(r); };
    h.need = (label) => { h.miss.push(label); return ""; };
    return h;
  }
  // finding parts of the deeper screens
  const findEl = (sel, text) => [...document.querySelectorAll(sel)].find((e) => vis(e) && e.innerText.includes(text)) || null;
  const txt = (el, h, label) => { const t = el ? clean(el.innerText) : ""; if (!t) h.miss.push(label); return t; };
  const tbl = (sel, i) => [...document.querySelectorAll(sel)].filter(vis)[i] || null;
  const tblIn = (els) => els.map((e) => (e.matches("table") ? e : e.querySelector("table"))).find(Boolean) || null;
  // a heading and what follows it, up to the next heading
  function sec(id) { const h = $(id), out = h ? [h] : []; for (let e = h && h.nextElementSibling; e && !/^H[23]$/.test(e.tagName); e = e.nextElementSibling) out.push(e); return out; }
  function h3With(root, text, n) { const h = [...document.querySelectorAll(`${root} h3`)].find((x) => vis(x) && clean(x.innerText).startsWith(text)); const out = h ? [h] : []; for (let e = h && h.nextElementSibling; e && out.length <= n; e = e.nextElementSibling) out.push(e); return out; }
  const eqBtn = (k) => document.querySelector(`#eqlines button[data-term="${k}"]`);
  const dots = (t) => (t || "").replace(/ \u00B7 /g, ", ");
  const jobs = (h, id) => { const l = h.t(`#need-${id} .needjobs`).split(" \u00B7 ").map(lower1); return l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0]; };
  const needSel = (pre, id) => `section.stneed:has(#${pre}-${id})`;
  const futures = (h) => h.m(h.t("#storyCard .stfoot"), /([\d,]+) simulated futures/, "futures");
  // the first item a gate must show, with the role that leads it: "The first, led by Business: ..."
  const must = (h, lead) => {
    const t = noStop(h.li(`${CARD} ol.stmust`, 0)), x = t.match(/^(.+), led by (.+)$/);
    if (!x) return `${lead}: ${t}.`;
    return `${lead}, led by ${x[2] === "Business" ? "Business" : `the ${x[2]}`}: ${x[1]}.`;
  };
  const answer = (h, card) => `${h.t(`${card} .stverdict`)} ${h.t(`${card} .stline`)}`;

  // ---------- the stops ----------
  // page: where the stop is. state: the gate (step 0 to 6), view and level it needs. at: what it rings.
  // say: the caption, from the screen. alt: the same caption without the numbers. shows: words the screen must carry.
  // try: the ringed part works while the stop is open; the next stop puts the switches back to Plan only.
  const CARD = "#storyCard", SCARD = "#seatStoryCard";
  const STOP = {
    question: { page: "setup", at: "#setupTitle", title: "The question",
      say: () => "This simulator answers one question before you fund an AI project: what will it cost and return over 36 months? The tour uses the example plan, a custom agent. Every number is a sample.",
      shows: ["What will this AI project cost and return over 36 months?"] },
    equation: { page: "how", at: "#bigeq", title: "One equation",
      say: () => "Every answer comes from one equation. Correct outcomes earn value. Wrong ones cost money. Review takes people's time. The AI has a bill. What is left is net value. Each color shows the role that leads that part.",
      shows: ["Net value"] },
    observe: { page: "how", at: "#how .obsband", title: "Observability with Agent 365",
      say: () => "You can't fund, control or improve AI you can't see. Microsoft Agent 365 is the observability platform for AI. Its business value view is where FinOps for AI runs. The simulator answers that question before launch. After launch, Agent 365 shows the real numbers.",
      shows: ["Microsoft Agent 365 is the observability platform for AI.", "FinOps for AI runs here."] },
    g1answer: { page: "agent", state: { step: 0 }, at: `${CARD} .stanswer`, title: "Gate 1: is the pilot worth it?",
      say: (h) => `Gate 1 asks if the pilot is worth running, before anyone has data. The simulator played this plan out in ${futures(h)} possible futures. The answer: ${answer(h, CARD)}`,
      alt: "Gate 1 asks if the pilot is worth running, before anyone has data. The simulator played this plan out in thousands of possible futures. The answer is at the top of the card." },
    g1needs: { page: "agent", state: { step: 0 }, at: "#storyNeeds", title: "Where Microsoft helps", try: true,
      say: (h) => `Plan, Control and Optimize are where Microsoft helps. Plan is on: forecasts and commitments, like AI Flex Plan. On its own, Control adds likely ${h.m(h.t(`${needSel("stn", "control")} .stnadd`), /adds likely (\$[\d.,]+[kM]?)/i, "control")}. Optimize adds likely ${h.m(h.t(`${needSel("stn", "optimize")} .stnadd`), /adds likely (\$[\d.,]+[kM]?)/i, "optimize")}. Try a switch. The tour switches them back at the next stop.`,
      alt: "Plan, Control and Optimize are where Microsoft helps. Plan is on: forecasts and commitments, like AI Flex Plan. Each card says what its switch adds. Try a switch. The tour switches them back at the next stop.",
      shows: ["AI Flex Plan"], nextShort: "Run the pilot" },
    g2answer: { page: "agent", state: { step: 1 }, at: `${CARD} .stanswer`, title: "Gate 2: after the pilot",
      say: (h) => `The pilot's sample results are in, and measured numbers replace estimates. The answer at gate 2: ${answer(h, CARD)}`,
      alt: "The pilot's sample results are in, and measured numbers replace estimates. The answer at gate 2 is at the top of the card.", nextShort: "Jump to gate 6" },
    g6range: { page: "agent", state: { step: 6, view: null }, at: "#storyRange", title: "How the range narrowed",
      say: (h) => `Now jump two years ahead. At each gate, measured numbers replace estimates and the range narrows. Before the pilot, net value over 36 months was ${h.rng(0)}. At renewal in month 24, it is ${h.rng(-1)}.`,
      alt: "Now jump two years ahead. At each gate, measured numbers replace estimates and the range narrows. Each row is one gate. The last row is the renewal in month 24." },
    g6range2: { page: "agent", state: { step: 6, view: null }, at: "#storyRange", title: "How the range narrowed",
      say: (h) => `At each gate, measured numbers replaced estimates and the range narrowed. Before the pilot, net value over 36 months was ${h.rng(0)}. At renewal in month 24, it is ${h.rng(-1)}.`,
      alt: "At each gate, measured numbers replaced estimates and the range narrowed. Each row is one gate. The last row is the renewal in month 24." },
    close: { page: "agent", state: { step: 6, view: null }, at: "#openSetup", title: "Your turn",
      say: () => "That is the confidence to commit to a new AI project, one gate at a time. To try your own numbers, open Setup and pick My plan. To go deeper, pick a chapter of the tour." },

    // the chapters: one topic each, opened up past what the short tour shows
    // 1. the equation, term by term
    eqIdea: { page: "how", at: "#bigeq", title: "The idea in plain words",
      say: () => "Start with the idea. Correct outcomes earn value. Wrong ones cost money. Review takes people's time and can catch wrong ones. The AI has a bill. What is left is net value. Each term has the color of the role that leads it.",
      shows: ["Net value"] },
    eqFull: { page: "how", prep: (P) => P.open("#howAgent details.howmore"), at: "#bigeqFull", title: "The complete form",
      say: () => "This is the form the simulator runs. N outcomes a week, each correct at success rate a and worth V. The wrong ones cost M, and each outcome takes review H. The sum runs over every week and every outcome type. AI spend sits outside the bracket, because fixed fees and included units belong to the whole workload.",
      shows: ["The complete form the simulator runs."] },
    eqSrc: { page: "how", prep: (P) => P.open("#howAgent details.howmore"), at: "#howAgent ul.eqsrc", title: "Where each term comes from",
      say: () => "Each term has a source before launch and after it. Value starts from time studies and wage statistics, then the pilot. After launch, Foundry runs and evaluators count correct outcomes. AI spend starts from price sheets, then the billing export and Microsoft Cost Management. No product prices a wrong outcome or review time yet, so M and H start as workshop estimates.",
      shows: ["No product prices a wrong outcome yet.", "No product prices review time yet."] },
    eqLive: { page: "agent", state: { step: 0, level: "full" }, prep: (P) => P.eq(null), at: "#eqbar", title: "Your equation, with numbers",
      say: (h) => { const t = h.t("#eqplain"), i = t.indexOf("Averages add up"); if (i < 0) h.miss.push("averages");
        return `Here is the same equation with this plan's numbers, averaged over 2,000 futures. Over 36 months: ${h.m(t, /Average over 36 months:\s*(.+? net value)\./, "eq line")}. ${h.first(t.slice(Math.max(0, i)), 3)}`; },
      alt: "Here is the same equation with this plan's numbers, averaged over 2,000 futures. The averages add up, so the terms multiply out. The likely future sits below the average, because a few big wins pull the average up." },
    eqV: { page: "agent", state: { step: 0, level: "full" }, prep: (P) => P.eq("V"), at: () => [eqBtn("V"), $("eqdetail")], title: "V, the value of a correct outcome",
      say: (h) => { const t = h.t("#eqdetail");
        return `Tap a term to open it. V is what one correct outcome is worth. Labor value is the hourly cost, times the hours the task takes, times the AI's share of it, times the share of freed time people put to use. Here L = ${h.m(t, /Labor value L = (.+?)\. New value/, "labor")}. The plan breaks even if V falls to ${h.m(t, /Likely net value breaks even at (\$\d+(?:,\d{3})*(?:\.\d+)?)/, "break-even")}.`; },
      alt: "Tap a term to open it. V is what one correct outcome is worth. Labor value is the hourly cost, times the hours the task takes, times the AI's share of it, times the share of freed time people put to use. The panel shows where the plan breaks even." },
    eqA: { page: "agent", state: { step: 0, level: "full" }, prep: (P) => P.eq("a"), at: () => [eqBtn("a"), $("eqdetail")], title: "a, the success rate",
      say: (h) => { const t = h.t("#eqdetail");
        return `a is the success rate, measured on evaluation cases. ${h.m(t, /(Today [\d.]+% on [\d,]+ evaluation cases, ±[\d.]+ points at 95% confidence)/, "today")}. Each point of success rate is worth about ${h.m(t, /Each point is worth about (\$[\d.,]+[kM]?)/, "point")} of net value. That is why the developers' evaluation set matters.`; },
      alt: "a is the success rate, measured on evaluation cases, with a margin of error. Each point of success rate is worth real money in net value. That is why the developers' evaluation set matters." },
    eqMH: { page: "agent", state: { step: 0, level: "full" }, prep: (P) => P.eq("M"), at: () => [eqBtn("M"), eqBtn("H"), $("eqdetail")], title: "M and H, the costs people leave out",
      say: (h) => { const t = h.t("#eqdetail"), l = h.t("#eqlines");
        return `M and H are the costs a business case often leaves out. A wrong outcome likely costs ${h.m(t, /You set (\$\d+(?:\.\d+)?) as likely/, "M likely")}, in a range of ${h.m(t, /in a range of (\$\d+(?:\.\d+)? to \$\d+(?:\.\d+)?)/, "M range")}. ${h.m(t, /([\d.]+%) of outcomes are wrong/, "wrong share")} of outcomes are wrong on average, so misses cost ${h.m(t, /misses cost (\$\d+(?:\.\d+)?) per outcome/, "miss cost")} per outcome. Review H adds ${h.m(l, /H\s*(\$\d+(?:\.\d+)?)\s*Review/, "H")} of people's time per outcome. No product prices either one yet, so both start as workshop estimates.`; },
      alt: "M and H are the costs a business case often leaves out. M is what a wrong outcome costs, after review catches some. H is people's time to check each outcome. No product prices either one yet, so both start as workshop estimates." },
    eqSpend: { page: "agent", state: { step: 0, level: "full" }, prep: (P) => P.eq("Spend"), at: () => [document.querySelector("#eqlines .eqline:nth-child(2)"), $("eqdetail")], title: "AI spend, built from the bill",
      say: (h) => { const t = h.t("#eqdetail");
        return `The second line builds AI spend from the bill: fixed fees F, plus the price p times the tokens used above the included units U\u2080. AI spend is likely ${h.m(t, /Likely (\$[\d.]+[kM]?);/, "spend likely")}, and 80 in 100 futures land from ${h.m(t, /80 in 100 futures: (\$[\d.]+[kM]? to \$[\d.]+[kM]?)/, "spend range")}. Tokens per outcome creep up over time, and runaway loops burn tokens with no outcome. A commitment shows up here too: its prepayment in F and its usage in U\u2080.`; },
      alt: "The second line builds AI spend from the bill: fixed fees F, plus the price p times the tokens used above the included units U\u2080. Tokens per outcome creep up over time, and runaway loops burn tokens with no outcome. A commitment shows up here too: its prepayment in F and its usage in U\u2080." },
    eqTable: { page: "agent", state: { step: 0, level: "full", tab: "math" }, at: "#tab-math table.eqtable", title: "Every term, multiplied out",
      say: (h) => { const T = "#tab-math table.eqtable", v = h.row(T, "V"), r = h.rowHas(T, "Runaway"), n = h.rowHas(T, "Value minus AI spend");
        return `The Your equation tab multiplies every term out. Value of correct outcomes is ${h.m(v[2] || "", /(\d[\d.,]*[kM]? × .+)$/, "V product")}, or ${v[3] || h.need("V average")}. Runaway loops alone cost ${(r[3] || h.need("runaway")).replace(/^[\u2212-]/, "")}: tokens burned with no outcome. These are averages, so the lines add up to net value: ${n[3] || h.need("net")}.`; },
      alt: "The Your equation tab multiplies every term out, line by line, including the tokens runaway loops burn with no outcome. These are averages, so the lines add up to net value." },

    // 2. why the answer is a range
    rngWhy: { page: "agent", state: { step: 0, level: "full", tab: "math" }, at: () => h3With("#tab-math", "Why it's a range", 1), title: "Why the answer is a range",
      say: (h) => { const t = txt(h3With("#tab-math", "Why it's a range", 1)[1], h, "why range");
        return `The equation holds every week, but its terms change. The simulator draws a value from every range ${h.m(t, /from every range, ([\d,]+) times/, "runs")} times and replays ${h.m(t, /replays (\d+) weeks/, "weeks")} weeks. Along the way, units go live, adoption ramps up, usage creeps, prices fall and people react. So the answer is a range finance can plan around.`; },
      alt: "The equation holds every week, but its terms change. The simulator draws a value from every range thousands of times and replays every week of the 36 months. Along the way, units go live, adoption ramps up, usage creeps, prices fall and people react. So the answer is a range finance can plan around." },
    rngChart: { page: "agent", state: { step: 0, level: "full" }, at: "#chartCard", title: "Spend is narrow, value is wide",
      say: (h) => `Each month is a band, and 80 in 100 futures land inside it. ${h.t("#chartSummary")}`,
      alt: "Each month is a band, and 80 in 100 futures land inside it. AI spend is the narrow band. Value is the wide one, so value is the bet." },
    rngTags: { page: "numbers", state: { tab: "ranges" }, at: "#numBar", title: "Where each number comes from",
      say: (h) => `Every number carries a tag for where it comes from. ${h.m(h.t("#numBar"), /(\d+ numbers set the terms: .+?)\./, "tags")}. Measured numbers from the pilot and from real use replace the estimates, and the range narrows.`,
      alt: "Every number carries a tag for where it comes from: your data, your plan, or an estimate or default. Measured numbers from the pilot and from real use replace the estimates, and the range narrows." },
    rngTor: { page: "numbers", state: { tab: "ranges" }, at: ["#nump-ranges p.aread", "#nump-ranges ul.tor"], title: "What moves the decision most",
      say: (h) => `The ranges are ranked by how much each one moves the decision. ${h.first(h.t("#nump-ranges p.aread"), 3)}`,
      alt: "The ranges are ranked by how much each one moves the decision. The longer the bar, the more that range matters. Measure the top ones before you narrow them." },
    rngMeasure: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: () => h3With("#tab-gates", "Narrow the range before gate 3", 2), title: "Who narrows each range",
      say: (h) => { const t = h.li("#tab-gates ul.measure", 0), x = t.match(/^(.+?) (?:Estimate|Your data|Your plan|Default) [+\u2212-](\$[\d.]+[kM]?) ([^:]+): (.+)$/);
        if (!x) h.miss.push("measure row");
        return x ? `So the next job is to narrow the widest ranges before gate 3. Each line names who can measure it. First: ${lower1(x[1])}, which moves net value by ${x[2]} across its range. ${x[3]} leads it, with this task. ${x[4]}.` : ""; },
      alt: "So the next job is to narrow the widest ranges before gate 3. Each line names the range, how much it moves net value and who can measure it before the gate." },
    rngRx: { page: "agent", state: { step: 0, level: "full", tab: "reactions" }, at: ["#tab-reactions p.lead", "#tab-reactions table"], title: "How people react",
      say: (h) => { const r = h.row("#tab-reactions table", "Forecast learning"), mo = (s, l) => h.m(s || "", /(\$[\d.]+[kM]?)/, l);
        return `The forecast also changes once people react, including to your own controls. Each row switches one reaction off and reruns the model. A reaction stays only if it changes a decision. Take forecast learning: ${lower1(h.first(r[1] || h.need("rx what"), 1))} With it, the plan is likely worth ${mo(r[2], "rx with")}. Without it, ${mo(r[3], "rx without")}.`; },
      alt: "The forecast also changes once people react, including to your own controls. Each row switches one reaction off and reruns the model. A reaction stays only if it changes a decision: the range, the money for this round or when a gate opens." },
    rngTrust: { page: "agent", state: { step: 0, level: "full", tab: "reactions" }, at: () => findEl("#tab-reactions p", "stress test"), title: "A stress test",
      say: (h) => `Some risks stay out of the model on purpose. Users' trust after a visible error is a stress test you switch on at the top. Here it changes likely net value by ${h.m(txt(findEl("#tab-reactions p", "stress test"), h, "trust"), /net value by ([\u2212-]?\$[\d.]+[kM]?)/, "trust")}.`,
      alt: "Some risks stay out of the model on purpose. Users' trust after a visible error is a stress test you switch on at the top, and this note says how much it moves likely net value." },
    rngWork: { page: "numbers", state: { tab: "ranges" }, at: "#nump-ranges section.numrx", title: "Workshop estimates",
      say: (h) => { const t = h.t("#nump-ranges section.numrx");
        return `The reactions run on workshop estimates, kept with the ranges. Extra use when outcomes get cheaper: ${h.m(t, /Extra use when outcomes get cheaper ([\d.]+% per 10% cheaper)/, "rebound")}. Blocked users who move to other tools: ${h.m(t, /Blocked users who move to other tools ([\d.]+%)/, "shadow")}. Replace them as you measure your own.`; },
      alt: "The reactions run on workshop estimates, kept with the ranges: how much extra use cheaper outcomes bring, and how many blocked users move to other tools. Replace them as you measure your own." },

    // 3. gates 1 and 2: the pilot
    pCall: { page: "agent", state: { step: 0 }, why: "why-a", at: [`${CARD} .stanswer`, "#why-a"], title: "How gate 1 is called",
      say: (h) => `Open the answer to see why. ${h.t("#why-a p.whylead")} ${txt(findEl("#why-a p.whynote", "How we call it"), h, "call rule")}`,
      alt: "Open the answer to see why. Two numbers decide it: what the plan is likely worth, and how often the pilot says go. The rule for the call is written under the bars." },
    pOdds: { page: "agent", state: { step: 0 }, why: "why-r0", at: () => [...rowEls(CARD, ["Odds"]), $("why-r0")], title: "The odds, opened",
      say: (h) => { const n = (i) => h.m(h.li("#why-r0 ul.whyleg", i), /(\d+) in 100$/, `odds ${i}`);
        return `The pilot says go when the plan, re-forecast at what the pilot measures, still makes money. It can be wrong both ways. It says go when the plan still loses in ${n(1)} of 100 futures. It says stop when the plan would have made money in ${n(3)} of 100. ${h.first(txt(findEl("#why-r0 p", "Wrong calls"), h, "wrong calls"), 2)}`; },
      alt: "The pilot says go when the plan, re-forecast at what the pilot measures, still makes money. It can be wrong both ways: go when the plan still loses, or stop when it would have made money. A pilot cannot see adoption at scale or fixed fees, so some plans that pass still lose." },
    pInsure: { page: "agent", state: { step: 0 }, why: "why-r1", at: () => [...rowEls(CARD, ["Less risk of loss"]), $("why-r1")], title: "A pilot works like insurance",
      say: (h) => { const T = "#why-r1 table", last = (r, l) => (r[r.length - 1] || h.need(l)).replace(/^[+\u2212-]/, "");
        return `A pilot works like insurance. ${txt(findEl("#why-r1 p", "futures the plan loses money"), h, "insure lead")} The premium is paid in every future: the pilot costs ${last(h.row(T, "The pilot"), "premium")}, and going live later ${last(h.row(T, "Going live"), "later")}. The payout comes only where the plan was wrong: losses avoided, ${last(h.row(T, "Losses avoided"), "payout")}.`; },
      alt: "A pilot works like insurance. The premium, the pilot and going live later, is paid in every future. The payout, losses avoided, comes only where the plan was wrong. So the likely value can fall while the low end rises." },
    pSharp: { page: "agent", state: { step: 0 }, why: "why-r2", at: () => [...rowEls(CARD, ["A sharper forecast"]), $("why-r2")], title: "A sharper forecast",
      say: (h) => { const r = h.row("#why-r2 table", "Each outcome");
        return `${h.t("#why-r2 p.whylead")} Each outcome nets ${r[1] || h.need("today")} in 80 in 100 futures today. After the pilot, that range is ${h.m(r[2] || "", /(\d+% narrower)/, "narrower")}. Each outcome narrows most, because the pilot measures its terms directly.`; },
      alt: "The pilot replaces the plan's guesses with measured numbers, so the ranges you commit to get narrower. Each outcome narrows most, because the pilot measures its terms directly." },
    pMust: { page: "agent", state: { step: 0 }, why: "why-r3", at: () => [...rowEls(CARD, ["What it must show"]), $("why-r3")], title: "Exit criteria are break-even points",
      say: (h) => `The pilot's exit criteria are break-even points. Each one is tested alone, with everything else at the plan. If the pilot measures a number on the wrong side of its line, gate 2 says stop. ${must(h, "The first")}`,
      alt: "The pilot's exit criteria are break-even points. Each one is tested alone, with everything else at the plan. If the pilot measures a number on the wrong side of its line, gate 2 says stop." },
    pLen: { page: "agent", state: { step: 0, level: "full" }, at: () => sec("pilotLen"), title: "How long should the pilot run?",
      say: (h) => { const T = tblIn(sec("pilotLen")), w = (k) => h.row(T, k), a = w("4 weeks"), b = w("8 weeks"), c = w("12 weeks");
        return `How long should the pilot run? A longer pilot measures more. It also costs more and starts production later. Four weeks costs ${a[1] || h.need("4w")} and makes wrong calls in ${a[3] || h.need("4w calls")} futures. Your 8 weeks costs ${b[1] || h.need("8w")}, with ${b[3] || h.need("8w calls")}. Twelve weeks costs ${c[1] || h.need("12w")}, with ${c[3] || h.need("12w calls")}.`; },
      alt: "How long should the pilot run? A longer pilot measures more. It also costs more and starts production later. The table runs the same plan with shorter and longer pilots, with what each costs and how often it makes a wrong call." },
    pSim: { page: "agent", state: { step: 0, level: "full", tab: "math" }, at: () => sec("pilotMath").slice(0, 2), title: "How the pilot is simulated",
      say: (h) => `Under the hood, the pilot runs inside every future. ${h.first(txt(($("pilotMath") || {}).nextElementSibling, h, "pilot math"), 2)} A future that passes runs in production. One that fails stops after the pilot.`,
      alt: "Under the hood, the pilot runs inside every future, with real users and checked outcomes. A future that passes runs in production. One that fails stops after the pilot." },
    g2answer: { page: "agent", state: { step: 1 }, at: `${CARD} .stanswer`, title: "Gate 2: after the pilot",
      say: (h) => `The pilot's sample results are in, and measured numbers replace estimates. The answer at gate 2: ${answer(h, CARD)}`,
      alt: "The pilot's sample results are in, and measured numbers replace estimates. The answer at gate 2 is at the top of the card.", nextShort: "Jump to gate 6" },
    g2each: { page: "agent", state: { step: 1 }, at: () => rowEls(CARD, ["Each outcome"]), title: "What each outcome costs",
      say: (h) => `The pilot measured what each outcome really costs. Each outcome ${lower1(h.first(h.dd(CARD, "Each outcome"), 2))}`,
      alt: "The pilot measured what each outcome really costs, against the plan." },
    g2dev: { page: "agent", state: { step: 1, view: "developer" }, at: `${CARD} .stanswer`, title: "The developer's view",
      say: (h) => `Each role gets its own view of the same gate. This is the developer's. The answer: ${h.t(`${CARD} .stverdict`)} ${h.first(h.t(`${CARD} .stline`), 1)}`,
      alt: "Each role gets its own view of the same gate. This is the developer's: does the build fit its budget per outcome?" },

    // 4. Plan, Control and Optimize
    pcoJobs: { page: "agent", state: { step: 0, level: "full" }, at: "#needs", title: "Three needs, three jobs each",
      say: (h) => `In the full simulator, each need has three jobs. Plan: ${jobs(h, "plan")}. Control: ${jobs(h, "control")}. Optimize: ${jobs(h, "optimize")}. Each need has its own levers and its own cost.`,
      alt: "In the full simulator, each need has three jobs. Plan evaluates, forecasts and transacts. Control observes, controls and reports. Optimize works on the model, the code and the process. Each need has its own levers and its own cost." },
    pcoPlan: { page: "agent", state: { step: 0, level: "full" }, at: "#need-plan", title: "Plan", try: true,
      say: (h) => `Plan is on by default. It ${lower1(h.first(h.t("#needadd-plan"), 2))} It refreshes the forecast from actuals each month, and commits the low end of usage at gates 5 and 6. Switch it off to see what changes.`,
      alt: "Plan is on by default. Its card says what it adds. It refreshes the forecast from actuals each month, and commits the low end of usage at gates 5 and 6. Switch it off to see what changes." },
    pcoCtl: { page: "agent", state: { step: 0, level: "full" }, at: "#need-control", title: "Control", try: true,
      say: (h) => `Control is guardrails: ${lower1(dots(h.m(h.t("#needlev-control"), /Guardrails (.+)$/, "guardrails")))}. It ${lower1(h.first(h.t("#needadd-control"), 1))} Switch it on to see the answer change.`,
      alt: "Control is guardrails: a spend limit, caps that stop a runaway, and named owners, for some admin time each month. Its card says what it would add. Switch it on to see the answer change." },
    pcoOpt: { page: "agent", state: { step: 0, level: "full" }, at: "#need-optimize", title: "Optimize", try: true,
      say: (h) => `Optimize cuts what each outcome costs: ${dots(h.m(h.t("#needlev-optimize"), /Optimization (.+)$/, "optimization"))}. It ${lower1(h.first(h.t("#needadd-optimize"), 1))} Cheaper outcomes also bring more use.`,
      alt: "Optimize cuts the tokens each outcome uses, for some engineering work. Its card says what it would add. Cheaper outcomes also bring more use." },
    pcoMix: { page: "agent", state: { step: 0 }, why: "why-r4", at: () => [...rowEls(CARD, ["Control and Optimize"]), $("why-r4")], title: "Every mix, side by side",
      say: (h) => { const T = "#why-r4 table", a = h.row(T, "Plan only"), b = h.row(T, "Plan + Control + Optimize");
        return `${h.t("#why-r4 p.whylead")} The table runs the same 2,000 futures under each mix. Plan only is likely worth ${a[1] || h.need("p0")}, with a chance of a loss of ${a[3] || h.need("p0 loss")}. With all three, it is likely worth ${b[1] || h.need("p3")}, with ${b[3] || h.need("p3 loss")}.`; },
      alt: "Plan funds the right amount. Control cuts what goes wrong. Optimize cuts what each outcome costs. The table runs the same 2,000 futures under each mix, with the likely value, the low end and the chance of a loss." },
    pco: { page: "how", at: "#howNeedsAgent", title: "Where Microsoft helps",
      say: () => "Each job maps to Microsoft products. Plan uses Foundry evaluations, forecasts and offers like AI Flex Plan. Control uses Azure AI Gateway and Foundry cost controls. Optimize uses model router, prompt caching and MAI models. Each card marks what is still in preview.",
      shows: ["AI Flex Plan", "Azure AI Gateway", "Foundry cost controls", "Model router", "Prompt caching", "MAI models"] },

    // 5. gates 3 and 4: the release rule
    rlRule: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: "#tab-gates p.lead", title: "Your release rule",
      say: (h) => { const t = h.t("#tab-gates p.lead");
        return `After production starts, your rule releases each next rollout at a monthly review. For ${h.m(t, /for (\d+) weeks in a row/, "weeks")} weeks in a row, spend per outcome must stay within ${h.m(t, /within (\d+%) of the forecast/, "band")} of the approved forecast. Success must be ${h.m(t, /success rate is (\d+%) or more/, "success")} or more, and use must reach ${h.m(t, /reach (\d+%) or more of plan/, "use")} of plan. No runaway may cost more than ${h.m(t, /costs more than (\$[\d.,]+[kM]?)/, "runaway")}.`; },
      alt: "After production starts, your rule releases each next rollout at a monthly review. For several weeks in a row, spend per outcome must stay near the approved forecast, success and use must clear their targets, and no runaway may cost more than your limit." },
    rlCards: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: "#gateCards", title: "When the rule is met",
      say: (h) => { const t = h.t("#gateCards");
        return `The simulator checks that rule every week, in all 2,000 futures. Gate 3 likely opens in month ${h.m(t, /Gate 3, Expand: .+? Month (\d+)/, "g3")}. ${h.m(t, /(\d+ in 100) never meet the rule/, "never")} futures never meet it. Units 3 and 4 are released by the decision date in ${h.m(t, /Released by the decision date, month \d+, in (\d+ of 100) futures/, "by date")} futures.`; },
      alt: "The simulator checks that rule every week, in all 2,000 futures. Each card says when the gate likely opens, how often by its decision date, and how many futures never meet the rule." },
    rlRead: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: "#tab-gates ul.checks", title: "Today's reading",
      say: (h) => { const f = (t) => t.replace(/^(?:Not yet|\S+)\s+/, "").replace(/\. (\S)/, (m, c) => `: ${c.toLowerCase()}`);
        return `Before the pilot, here is today's reading against the rule. ${f(h.li("#tab-gates ul.checks", 1))} ${f(h.li("#tab-gates ul.checks", 2))}`; },
      alt: "Before the pilot, this is today's reading against the rule, term by term. A reading inside its margin of error is marked Watch." },
    rlWhich: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: () => sec("rulesHead"), title: "Which rule should release the units?",
      say: (h) => { const T = "#rulesBox table", a = h.row(T, "Today's rule"), b = h.row(T, "The equation, value ±10%");
        return `Which rule should release the next units? Today's rule tests cost and quality, so value never enters it. The equation rule tests value itself. Measured within ±10%, it opens gate 3 in ${b[1] || h.need("eq g3")} and is likely worth ${b[3] || h.need("eq net")}, against ${a[3] || h.need("today net")} with today's rule. It is only as good as your value measurement.`; },
      alt: "Which rule should release the next units? Today's rule tests cost and quality, so value never enters it. The equation rule tests value itself, so it is only as good as your value measurement. Each row runs the same plan with a different rule." },
    rlTarget: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: () => findEl("#rulesBox p", "When to switch"), title: "When to switch, and the target",
      say: (h) => { const t = txt(findEl("#rulesBox p", "When to switch"), h, "switch");
        return `${h.first(t, 3)} ${h.m(t, /(Here today's rule holds back .+? breaks even\.)/, "target")} So check the target as well.`; },
      alt: "When to switch: keep cost and quality until value is measured within ±10%, then move to the equation. The note also checks your success target against the rate at which an outcome breaks even." },
    rlRel: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: () => sec("relHead"), title: "Dates, or as soon as the rule holds?",
      say: (h) => { const r = h.row("#relBox table", "Gate 3");
        return `Release on the decision dates, or as soon as the rule holds? Dates make the plan predictable. Releasing at the first review where the rule holds brings value in sooner: gate 3 in ${r[2] || h.need("rel soon")} instead of ${r[1] || h.need("rel date")}. ${h.m(h.t("#relBox"), /(Waiting for the dates gives up likely \$[\d.,]+[kM]?)/, "gives up")}.`; },
      alt: "Release on the decision dates, or as soon as the rule holds? Dates make the plan predictable. Releasing at the first review where the rule holds brings value in sooner. The table shows what waiting for the dates gives up." },
    rlStop: { page: "agent", state: { step: 0, level: "full", tab: "gates" }, at: () => sec("stopHead"), title: "Go, hold or stop",
      say: (h) => { const T = "#stopBox table", s = h.row(T, "Futures stopped"), n = h.row(T, "Net value"), c = h.row(T, "Chance of a loss"), hd = h.row(T, "At gate 3");
        return `A plan still short of gate 3 at its decision date can hold, or stop later. Stopping at month ${h.m(hd[2] || "", /month (\d+)/, "stop month")} ends ${h.m(s[2] || "", /^(\d+ in 100)/, "stopped")} futures, after about ${h.m(s[2] || "", /about (\$[\d.]+[kM]?) spent/, "spent")} each. Likely net value falls from ${n[1] || h.need("n1")} to ${n[2] || h.need("n2")}, and the chance of a loss rises from ${c[1] || h.need("c1")} to ${c[2] || h.need("c2")}. Stopping caps a stalled plan. It also ends some plans that would have paid later.`; },
      alt: "A plan still short of gate 3 at its decision date can hold, or stop later. Stopping caps what a stalled plan spends. It also ends some plans that would have paid later. The table shows both sides." },
    g4it: { page: "agent", state: { step: 4, view: "it" }, at: `${CARD} .stanswer`, title: "Gate 4: the IT view",
      say: (h) => `Now see the rule at work. Gate 4 is led by IT, so this is the IT view. ${answer(h, CARD)}`,
      alt: "Now see the rule at work. Gate 4 is led by IT, so this is the IT view. The answer is at the top of the card." },

    // 6. model choice
    mRule: { page: "agent", state: { step: 0, level: "full", tab: "model" }, at: ["#tab-model p.lead", "#tab-model table"], title: "Should you pay for a better model?",
      say: (h) => `Should you pay for a better model? ${h.first(h.t("#tab-model p.lead"), 1)} Each model is measured on the same evaluation cases. The numbers here are illustrative, and developers type their own.`,
      alt: "Should you pay for a better model? Pay for it when the value it adds, the misses it prevents and the review it saves beat the extra spend. Each model is measured on the same evaluation cases." },
    mMeas: { page: "agent", state: { step: 0, level: "full", tab: "model" }, at: () => tbl("#tab-model table", 0), title: "Spend per outcome, by model",
      say: (h) => { const r = h.row(tbl("#tab-model table", 0), "Spend per outcome");
        return `Spend per outcome comes from agent steps, tokens per step and the price. It is ${r[1] || h.need("cur")} for the current model, ${r[2] || h.need("larger")} for a larger one and ${r[3] || h.need("smaller")} for a smaller one.`; },
      alt: "Spend per outcome comes from agent steps, tokens per step and the price, for the current model, a larger one and a smaller one." },
    mPer: { page: "agent", state: { step: 0, level: "full", tab: "model" }, at: () => tbl("#tab-model table", 1), title: "Per outcome",
      say: (h) => { const T = tbl("#tab-model table", 1), c = (k) => (h.row(T, k)[1] || h.need(k)).replace(/^[+\u2212]/, "");
        return `Per outcome, the larger model lifts success from ${c("Success rate").replace(" \u2192 ", " to ")}. That adds ${c("Value added")} of value, prevents ${c("Misses prevented")} of misses and saves ${c("Review saved")} of review: a gain of ${c("Gain")}. It costs ${c("Extra spend")} more. Verdict: ${lower1(c("Verdict"))}.`; },
      alt: "Per outcome, the larger model lifts success. The table adds up the value it adds, the misses it prevents and the review it saves, and weighs the gain against the extra spend." },
    mPlan: { page: "agent", state: { step: 0, level: "full", tab: "model" }, at: () => [tbl("#tab-model table", 2), findEl("#tab-model p", "Per outcome the")], title: "Across the whole plan",
      say: (h) => { const T = tbl("#tab-model table", 2), n = h.row(T, "Net value"), g = h.row(T, "Gate 3"), v = h.row(T, "Never meets");
        return `Across the whole plan, the larger model opens gate 3 in ${g[2] || h.need("g3")} instead of ${g[1] || h.need("g3 now")}. Fewer futures miss the rule: ${v[2] || h.need("never")} against ${v[1] || h.need("never now")}. But likely net value falls to ${n[2] || h.need("net")} from ${n[1] || h.need("net now")}. A model choice trades the gates against the money.`; },
      alt: "Across the whole plan, a larger model can clear the gate rule sooner and more often. The table shows what that does to likely net value. A model choice trades the gates against the money." },
    mMs: { page: "how", at: () => { const h = $("pco-a-optimize"); return h ? h.closest("section") : null; }, title: "Where Microsoft helps with models",
      say: () => "Microsoft helps with this choice. Model router picks a model for each request. The Foundry Models catalog lets each task use a smaller, cheaper model. Agent Optimizer tests cheaper setups against your evaluations.",
      shows: ["Model router picks a model for each request.", "Agent Optimizer tests cheaper setups"] },

    // 7. gates 5 and 6: commit and renew
    cLow: { page: "agent", state: { step: 0, level: "full", tab: "commit" }, at: () => [...h3With("#tab-commit", "Size a commitment from the low end", 1), tbl("#tab-commit table", 0)], title: "Commit from the low end",
      say: (h) => { const r = h.row(tbl("#tab-commit table", 0), "Plan only");
        return `Gate 5 sizes a commitment from the low end of usage, so it gets used up. Under Plan only, the simulator commits ${r[1] || h.need("commit")}. It is used up in ${r[2] || h.need("used")}, and saves ${(r[4] || h.need("saving")).replace(/^\+/, "")} on average.`; },
      alt: "Gate 5 sizes a commitment from the low end of usage, so it gets used up. The table shows the size, how often it is used up and the average saving, for each mix." },
    cOpt: { page: "agent", state: { step: 0, level: "full", tab: "commit" }, at: () => [tbl("#tab-commit table", 0), findEl("#tab-commit p", "If optimization lands")], title: "Optimization changes the size",
      say: (h) => { const r = h.row(tbl("#tab-commit table", 0), "Plan + Control + Optimize");
        return `Optimization changes the size. With Control and Optimize on, usage is lower, so the right commitment is ${r[1] || h.need("c+o")}. A commitment sized without optimization is used up less often once it lands. So size it with the switches set the way you will run them.`; },
      alt: "Optimization changes the size. With Control and Optimize on, usage is lower, so the right commitment is smaller. So size it with the switches set the way you will run them." },
    cDisc: { page: "agent", state: { step: 0, level: "full", tab: "commit" }, at: "#commitFields", title: "The discount",
      say: (h) => `The discount comes from your agreement: ${h.t("#in-discount-v")} in this example. Change it to match your own terms, and every saving updates.`,
      alt: "The discount comes from your agreement. Change it to match your own terms, and every saving updates." },
    cWhen: { page: "agent", state: { step: 0, level: "full", tab: "commit" }, at: () => sec("y2Head"), title: "When to commit",
      say: (h) => { const T = "#y2Rows", a = h.row(T, "Now"), b = h.row(T, "At month 12");
        return `When to commit? Sized now from the plan, a commitment has to hold in every future, so it stays small: ${a[1] || h.need("now")}, or ${a[2] || h.need("now share")} of likely usage. Sized at month 12, once gate 4 has opened, it starts from proven use: ${b[1] || h.need("m12")}, or ${b[2] || h.need("m12 share")}.`; },
      alt: "When to commit? Sized now from the plan, a commitment has to hold in every future, so it stays small. Sized at month 12, once gate 4 has opened, it starts from proven use and can be larger." },
    cGuard: { page: "agent", state: { step: 0, level: "full", tab: "commit" }, at: () => { const d = document.querySelector("#tab-commit dl.kv"); return [d && d.previousElementSibling, d]; }, title: "Guardrails and their side effects",
      say: (h) => { const t = h.t("#tab-commit dl.kv");
        return `Guardrails have side effects too. In year 1, ${h.m(t, /Worst week in year 1 (\d+ in 100) chance/, "ww odds")} futures have a week above ${h.m(t, /above this (\$[\d.,]+[kM]?)/, "worst week")}. With alerts only, a typical runaway costs ${h.m(t, /(\$[\d.,]+[kM]?) Typical runaway, caps/, "alerts")}. With caps and named owners, it costs ${h.m(t, /Caps stop a loop within \d+ hours (\$[\d.,]+[kM]?)/, "caps")}, because caps stop a loop within hours.`; },
      alt: "Guardrails have side effects too. The list shows the worst week in year 1, the chance of breaking the year-1 budget, and what a typical runaway costs with alerts only and with caps and owners." },
    g5ans: { page: "agent", state: { step: 5, view: "finops" }, at: `${CARD} .stanswer`, title: "Gate 5 in the story",
      say: (h) => `Now the story at gate 5, led by the FinOps for AI lead. With a year of measured use, the simulator sizes the commitment. ${answer(h, CARD)}`,
      alt: "Now the story at gate 5, led by the FinOps for AI lead. With a year of measured use, the simulator sizes the commitment. The answer is at the top of the card." },
    g6ans: { page: "agent", state: { step: 6, view: "finops" }, at: `${CARD} .stanswer`, title: "Gate 6: renew",
      say: (h) => `Two years of sample results are in. ${answer(h, CARD)}`,
      alt: "Two years of sample results are in. The answer at renewal is at the top of the card." },
    g6range2: { page: "agent", state: { step: 6, view: null }, at: "#storyRange", title: "How the range narrowed",
      say: (h) => `At each gate, measured numbers replaced estimates and the range narrowed. Before the pilot, net value over 36 months was ${h.rng(0)}. At renewal in month 24, it is ${h.rng(-1)}.`,
      alt: "At each gate, measured numbers replaced estimates and the range narrowed. Each row is one gate. The last row is the renewal in month 24." },

    // 8. a Copilot rollout, in depth
    s1ans: { page: "seats", state: { step: 0 }, at: `${SCARD} .stanswer`, title: "A Copilot rollout",
      say: (h) => `The same engine runs a company-wide Copilot rollout: seats for whole groups, plus Cowork billed in credits. The answer at gate 1: ${answer(h, SCARD)}`,
      alt: "The same engine runs a company-wide Copilot rollout: seats for whole groups, plus Cowork billed in credits. The answer at gate 1 is at the top of the card." },
    sEq: { page: "seats", state: { step: 0, level: "full" }, at: "#seatEqCard", title: "The same equation, for seats",
      say: (h) => { const t = h.t("#seatEqItems"), un = (x) => x.replace(/^[\u2212-]/, "");
        return `The rollout runs on the same equation. N is seats, times the weekly active share, times tasks per active user. Spend is the seat price increase plus credits above what is included. Over 36 months, correct tasks are worth ${h.m(t, /Value of correct tasks, a · V (\$[\d.]+[kM])/, "seat V")} on average. Seats cost ${un(h.m(t, /Seats, the increase over today ([\u2212-]?\$[\d.]+[kM])/, "seats"))} more than today, and credits ${un(h.m(t, /Cowork credits above included ([\u2212-]?\$[\d.]+[kM])/, "credits"))}, for a net value of ${h.m(t, /Net value (\$[\d.]+[kM])/, "seat net")}.`; },
      alt: "The rollout runs on the same equation. N is seats, times the weekly active share, times tasks per active user. Spend is the seat price increase plus credits above what is included. The card adds up each term over 36 months." },
    sGroups: { page: "seats", state: { step: 0, level: "full" }, at: "#seatRolesCard", title: "Results by group",
      say: (h) => { const r = h.row("#seatRolesCard table", "1.");
        return `Results by group. Finance and HR buys ${r[1] || h.need("seats")} seats, with ${r[3] || h.need("active")} weekly active. A typical user spends ${h.m(r[6] || "", /^([\d,]+)/, "typical")} credits a month, and a heavy one ${h.m(r[6] || "", /· ([\d,]+)/, "heavy")}. Each group carries its own seats, credits and value, so the groups can tell different stories.`; },
      alt: "Results by group: seats bought, weekly active use, credits for a typical and a heavy user, and net value per seat. Each group carries its own numbers, so the groups can tell different stories." },
    sRule: { page: "seats", state: { step: 0, level: "full" }, at: "#sgrp-rule", title: "The release rule for groups",
      say: (h) => `Groups 2 and 3 go live under a release rule: ${h.m(h.t("#sgrp-rule summary"), /Release rule for the next group (.+?)(?: \u2022|$)/, "seat rule")}. Each next group goes live only once the live groups show this.`,
      alt: "Groups 2 and 3 go live under a release rule on weekly active use and time saved, held for several weeks in a row." },
    sNext: { page: "seats", state: { step: 0, level: "full" }, at: "#seatNextCard", title: "When the next groups go live",
      say: (h) => { const t = h.t("#seatNext");
        return `The simulator runs that rule in every future. Group 2, ${h.m(t, /Group 2: ([^,]+), [\d,]+ seats/, "group 2")} with ${h.m(t, /Group 2: [^,]+, ([\d,]+) seats/, "g2 seats")} seats, likely goes live in month ${h.m(t, /seats Likely month (\d+)/, "g2 month")}. It is ready by its decision date in ${h.m(t, /ready by then in (\d+ of 100) futures/, "ready")} futures. In ${h.m(t, /(\d+ of 100) never by month 36/, "never")}, it never gets there by month 36.`; },
      alt: "The simulator runs that rule in every future. The card says when each next group likely goes live, how often it is ready by its decision date, and how often it never gets there." },
    sCtl: { page: "seats", state: { step: 0, level: "full" }, at: "#sneed-control", title: "Control for Copilot", try: true,
      say: (h) => `Control for Copilot: ${lower1(dots(h.m(h.t("#sgrp-control summary"), /reassignment (.+)$/, "seat control")))}. It ${lower1(h.first(h.t("#sneedadd-control"), 1))} Switch it on to see.`,
      alt: "Control for Copilot is a credit limit per user and reassigning spare seats, for some admin time each month. Its card says what it would add. Switch it on to see." },
    sOpt: { page: "seats", state: { step: 0, level: "full" }, at: "#sneed-optimize", title: "Optimize for Copilot", try: true,
      say: (h) => `Optimize for Copilot is an adoption program: ${dots(h.m(h.t("#sgrp-optimize summary"), /Adoption program (.+)$/, "adoption"))}. It ${lower1(h.first(h.t("#sneedadd-optimize"), 1))}`,
      alt: "Optimize for Copilot is an adoption program that lifts weekly active use, for a one-time cost a seat. Its card says what it would add." },
    sSrc: { page: "seats", state: { step: 0, level: "full" }, prep: (P) => { const d = findEl("#seatapp details", "Where the numbers come from"); if (d) d.open = true; }, at: () => findEl("#seatapp details", "Where the numbers come from"), title: "Where the prices come from",
      say: (h) => { const l = sentences(txt(findEl("#seatapp details li", "Seat prices"), h, "seat prices"));
        return `Every price names its source. ${l.slice(1, 3).join(" ")}`; },
      alt: "Every price names its source: the seat prices, the credit prices and what each seat includes, with the date of each source." },
    s2ans: { page: "seats", state: { step: 1 }, at: `${SCARD} .stanswer`, title: "The rollout after its pilot",
      say: (h) => `The pilot's sample results are in. ${answer(h, SCARD)}`,
      alt: "The pilot's sample results are in. The answer at gate 2 is at the top of the card." },
    sclose: { page: "seats", state: { step: 1 }, at: "#openSetup", title: "Your turn",
      say: () => "That is the confidence to commit to a new AI project, one gate at a time. To try your own numbers, open Setup and pick My plan. The tour is in the top bar whenever you want it." },
  };
  const SHORT = { name: "The short tour", stops: ["question", "equation", "observe", "g1answer", "g1needs", "g2answer", "g6range", "close"] };
  const CHAPTERS = [
    { name: "The equation, term by term", blurb: "Open the equation and go through each term: value, misses, review and the AI bill.", stops: ["eqIdea", "eqFull", "eqSrc", "eqLive", "eqV", "eqA", "eqMH", "eqSpend", "eqTable"] },
    { name: "Why the answer is a range", blurb: "2,000 futures, what moves the decision most, and how people react.", stops: ["rngWhy", "rngChart", "rngTags", "rngTor", "rngMeasure", "rngRx", "rngTrust", "rngWork"] },
    { name: "Gates 1 and 2: the pilot", blurb: "How the call is made, what a pilot buys, how long it should run and what it found.", stops: ["pCall", "pOdds", "pInsure", "pSharp", "pMust", "pLen", "pSim", "g2answer", "g2each", "g2dev"] },
    { name: "Plan, Control and Optimize", blurb: "Each need's jobs and levers, what each adds, and where Microsoft helps.", stops: ["pcoJobs", "pcoPlan", "pcoCtl", "pcoOpt", "pcoMix", "pco", "observe"] },
    { name: "Gates 3 and 4: the release rule", blurb: "Which rule releases the next units, when, and when to stop.", stops: ["rlRule", "rlCards", "rlRead", "rlWhich", "rlTarget", "rlRel", "rlStop", "g4it"] },
    { name: "Model choice", blurb: "When a bigger or smaller model pays for itself.", stops: ["mRule", "mMeas", "mPer", "mPlan", "mMs"] },
    { name: "Gates 5 and 6: commit and renew", blurb: "Sizing a commitment, when to make it, and what renewal shows.", stops: ["cLow", "cOpt", "cDisc", "cWhen", "cGuard", "g5ans", "g6ans", "g6range2"] },
    { name: "A Copilot rollout, in depth", blurb: "Seats and credits in the same equation, group by group.", stops: ["s1ans", "sEq", "sGroups", "sRule", "sNext", "sCtl", "sOpt", "sSrc", "s2ans", "sclose"] },
  ];

  // ---------- what a stop rings ----------
  function rowEls(card, labels) {
    const out = [];
    for (const dt of document.querySelectorAll(`${card} dl.stlist dt`)) {
      if (!vis(dt) || !labels.some((l) => clean(dt.innerText).startsWith(l))) continue;
      out.push(dt); if (dt.nextElementSibling) out.push(dt.nextElementSibling);
    }
    return out;
  }
  const needEl = (pre, id) => { const h = $(`${pre}-${id}`); return h ? h.closest("section") : null; };
  function targets(st) {
    const a = typeof st.at === "function" ? st.at() : st.at;
    const l = (Array.isArray(a) ? a : [a]).flatMap((x) => (typeof x === "string" ? [...document.querySelectorAll(x)] : x ? [x] : []));
    return l.filter(vis);
  }
  function box(els) {
    if (!els.length) return null;
    const r = els.map((e) => e.getBoundingClientRect());
    const top = Math.min(...r.map((x) => x.top)), left = Math.min(...r.map((x) => x.left));
    return { top, left, bottom: Math.max(...r.map((x) => x.bottom)), right: Math.max(...r.map((x) => x.right)) };
  }

  // ---------- moving the simulator ----------
  const sleep = (ms) => new Promise((r) => window.setTimeout(r, ms));
  async function idle(T) {
    await sleep(60);
    const t0 = Date.now();
    for (let ok = 0; ok < 2;) {
      if (Date.now() - t0 > 180000) throw new Error("timeout");
      await sleep(100);
      ok = T.ready() ? ok + 1 : 0;
    }
  }
  // what a stop opens once it is in place: the equation and one of its terms, a See why box, a folded part
  const P = {
    async eq(k) {
      const t = $("eqtoggle");
      if (t && t.getAttribute("aria-expanded") !== "true") { t.click(); await sleep(80); }
      const on = document.querySelector('#eqlines button[data-term][aria-pressed="true"]');
      if (on && on.dataset.term !== k) { on.click(); await sleep(60); }
      const b = k && eqBtn(k);
      if (b && b.getAttribute("aria-pressed") !== "true") { b.click(); await sleep(60); }
    },
    async why(card, id) {
      for (let n = 0; n < 12; n++) {
        const b = [...document.querySelectorAll(`${card} button[data-whyopen]`)].find((x) => (x.getAttribute("aria-expanded") === "true") !== (x.dataset.whyopen === id));
        if (!b) return;
        b.click(); await sleep(80);
      }
    },
    open(sel) { document.querySelectorAll(sel).forEach((d) => { d.open = true; }); },
  };
  const GATE = { 0: 1, 1: 2, 2: 3, 3: 3, 4: 4, 5: 5, 6: 6 };
  let agentReady = false, seatReady = false;
  async function agentTo(s) {
    const T = AT();
    if (window.SeatNav.leave) window.SeatNav.leave();
    if (!agentReady) { loading("Starting the example plan\u2026"); T.reset(); await idle(T); agentReady = true; }
    else if ($("app").hidden) { window.AgentNav.open(null, "story"); await idle(T); }
    if (T.mix().policy !== 0 || !T.mix().plan) { loading("Switching back to Plan only\u2026"); T.plain(); await idle(T); }
    const want = s.step || 0;
    if (want === 0 && T.step() !== 0) { loading("Going back to gate 1\u2026"); T.walk(0); await idle(T); }
    if (want >= 1 && T.step() === 0) { loading("Running the pilot with sample results\u2026"); T.pilot(); await idle(T); }
    if (want === 6 && T.step() >= 1 && T.step() <= 4) { loading("Loading every sample result through month 24\u2026"); T.jump(); await idle(T); }
    else if (want >= 1 && T.step() !== want) { loading(`Loading the sample results for gate ${GATE[want]}\u2026`); T.walk(want); await idle(T); }
    const v = s.view === undefined ? "business" : s.view;
    if (v && T.view() !== v) { T.setView(v); await idle(T); }
    T.level(s.level || "story");
    if (s.tab) { window.AgentNav.open(null, "full", `tab:${s.tab}`); await idle(T); }
    await sleep(120);
  }
  async function seatTo(s) {
    const T = ST();
    if (!seatReady) { loading("Starting the sample rollout\u2026"); T.reset(); await idle(T); seatReady = true; }
    else if ($("seatapp").hidden) { window.SeatNav.open(null, "story"); await idle(T); }
    T.plain(); await idle(T);
    const want = s.step || 0;
    if (want >= 1 && T.step() === 0) { loading("Running the pilot with sample results\u2026"); T.pilot(); await idle(T); }
    if (want === 0 && T.step() !== 0) { loading("Going back to gate 1\u2026"); T.back(); await idle(T); }
    const lvl = s.level === "full" ? "full" : "story", now = $("seatStory") && !$("seatStory").hidden ? "story" : "full";
    if (lvl !== now) { window.SeatNav.open(null, lvl); await idle(T); }
    await sleep(120);
  }
  async function place(st) {
    if (st.page === "setup") { if (window.SeatNav.leave) window.SeatNav.leave(); if ($("setup").hidden) window.AgentNav.setup(); }
    else if (st.page === "how") { if ($("how").hidden) window.HowPage.open("agent"); }
    else if (st.page === "agent") await agentTo(st.state || {});
    else if (st.page === "seats") await seatTo(st.state || {});
    else if (st.page === "numbers") { await agentTo({ step: 0 }); window.AgentNav.numbers(st.state.tab); await sleep(400); }
    if (st.page === "agent" && !(st.state || {}).level && !(st.state || {}).tab) await P.why(CARD, st.why || null);
    if (st.prep) await st.prep(P);
    await sleep(60);
  }

  // ---------- the tour card and the ring ----------
  const card = $("tourCard"), ring = $("tourRing"), kick = $("tourKick"), head = $("tourH"), body = $("tourP");
  const tryNote = $("tourTry"), bar = $("tourProg"), back = $("tourBack"), next = $("tourNext");
  let run = null, token = 0, lastEls = [];
  // run: { list: [{ key, ch }], i, kind }
  function list(kind, ch) {
    if (kind === "short") return SHORT.stops.map((key) => ({ key, ch: -1 }));
    return CHAPTERS.flatMap((c, k) => c.stops.map((key) => ({ key, ch: k })));
  }
  function caption(st) {
    const h = reader();
    let t = "";
    try { t = st.say(h); } catch (e) { h.miss.push(String(e && e.message)); }
    const used = !h.miss.length || !st.alt ? t : st.alt;
    window.__tourLog = window.__tourLog || [];
    window.__tourLog.push({ stop: st.key, miss: h.miss.slice(), text: used });
    return used;
  }
  function paintRing() {
    const b = box(lastEls);
    if (!b) { ring.hidden = true; return; }
    const pad = 6;
    ring.hidden = false;
    Object.assign(ring.style, { top: `${b.top - pad}px`, left: `${b.left - pad}px`, width: `${b.right - b.left + pad * 2}px`, height: `${b.bottom - b.top + pad * 2}px` });
  }
  let raf = 0;
  const repaint = () => { if (!run || raf) return; raf = window.requestAnimationFrame(() => { raf = 0; paintRing(); }); };
  window.addEventListener("scroll", repaint, { passive: true });
  window.addEventListener("resize", repaint);
  function scrollTo(els) {
    // a part inside its own scrolling panel, such as the levers beside the results, comes into that panel's view first
    if (els[0]) els[0].scrollIntoView({ block: "nearest" });
    const b = box(els);
    if (!b) return;
    const room = window.innerHeight - card.offsetHeight - 40;
    const tall = b.bottom - b.top;
    const want = tall <= room ? Math.max(16, (room - tall) / 3) : 16;
    window.scrollTo(0, Math.max(0, window.scrollY + b.top - want));
  }
  function side(els) {
    const b = box(els);
    const left = !!b && (b.left + b.right) / 2 > window.innerWidth / 2;
    card.classList.toggle("left", left);
  }
  function loading(text) {
    card.setAttribute("aria-busy", "true");
    body.textContent = text; tryNote.hidden = true;
    back.disabled = true; next.disabled = true;
  }
  function label(i) {
    const e = run.list[i];
    if (run.kind === "short") return `The short tour \u00B7 stop ${i + 1} of ${run.list.length}`;
    const c = CHAPTERS[e.ch], inCh = c.stops.indexOf(e.key) + 1;
    return `Chapter ${e.ch + 1} of ${CHAPTERS.length}, ${c.name} \u00B7 stop ${inCh} of ${c.stops.length}`;
  }
  function nextText(i) {
    const e = run.list[i], st = STOP[e.key], nx = run.list[i + 1];
    if (!nx) return "Finish";
    if (run.kind !== "short" && nx.ch !== e.ch) return `Next: ${CHAPTERS[nx.ch].name}`;
    return (run.kind === "short" ? st.nextShort || st.next : st.next) || "Next";
  }
  async function go(i) {
    if (!run) return;
    const t = ++token, e = run.list[i], st = { key: e.key, ...STOP[e.key] };
    run.i = i;
    kick.textContent = label(i);
    head.textContent = st.title;
    bar.style.width = `${Math.round(((i + 1) / run.list.length) * 100)}%`;
    lastEls = []; ring.hidden = true;
    loading("Getting this stop ready\u2026");
    try { await place(st); } catch (err) {
      if (t !== token) return;
      card.removeAttribute("aria-busy");
      body.textContent = "This stop did not load. Exit the tour and try again.";
      back.disabled = i === 0; next.disabled = true;
      return;
    }
    if (t !== token || !run) return;
    await sleep(60);
    lastEls = targets(st);
    body.textContent = caption(st);
    tryNote.hidden = !st.try;
    card.removeAttribute("aria-busy");
    back.disabled = i === 0;
    next.disabled = false;
    next.textContent = nextText(i);
    side(lastEls);
    scrollTo(lastEls);
    paintRing();
    card.focus({ preventScroll: true });
  }
  function begin(kind, ch) {
    agentReady = false; seatReady = false;
    run = { kind, list: list(kind), i: 0 };
    // a chapter starts at its first stop, and Back still reaches the chapters before it
    const at = kind === "short" ? 0 : Math.max(0, run.list.findIndex((x) => x.ch === (ch || 0)));
    window.__tourLog = [];
    document.body.classList.add("touring");
    card.hidden = false;
    go(at);
  }
  function end() {
    token++;
    run = null; lastEls = [];
    card.hidden = true; ring.hidden = true;
    document.body.classList.remove("touring");
    $("tourBtn").focus({ preventScroll: true });
  }
  back.addEventListener("click", () => { if (run && run.i > 0) go(run.i - 1); });
  next.addEventListener("click", () => { if (!run) return; if (run.i + 1 >= run.list.length) end(); else go(run.i + 1); });
  $("tourExit").addEventListener("click", end);
  $("tourChapters").addEventListener("click", () => openMenu());
  // while the tour runs, the page under it is for looking: a click there does nothing, except inside a stop you can try
  document.addEventListener("click", (e) => {
    if (!run || !e.isTrusted) return;
    if (e.target.closest("#tourCard, #tourMenu")) return;
    const st = STOP[run.list[run.i].key];
    if (st.try && card.getAttribute("aria-busy") !== "true" && lastEls.some((x) => x.contains(e.target))) return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // after a switch inside a stop you can try, the ring follows the card as it redraws
  const mo = new MutationObserver(() => { if (run && STOP[run.list[run.i].key].try) { lastEls = targets({ ...STOP[run.list[run.i].key] }); repaint(); } });
  for (const id of ["storyNeeds", "seatStoryNeeds", "needs", "seatNeeds"]) { const el = $(id); if (el) mo.observe(el, { childList: true, subtree: true }); }
  document.addEventListener("keydown", (e) => {
    if (!run) return;
    if (e.key === "Escape" && !$("tourMenu").open) { e.preventDefault(); end(); return; }
    if (!card.contains(document.activeElement)) return;
    if (e.key === "ArrowRight" && !next.disabled) { e.preventDefault(); next.click(); }
    if (e.key === "ArrowLeft" && !back.disabled) { e.preventDefault(); back.click(); }
  });

  // ---------- the menu: the short tour or a chapter ----------
  const menu = $("tourMenu");
  function openMenu() {
    const dirty = (!run && (AT().dirty() || ST().dirty()));
    $("tourDirty").hidden = !dirty;
    $("tourShortMeta").textContent = `${SHORT.stops.length} stops, about ${minutes(SHORT.stops)} minutes.`;
    $("tourChList").innerHTML = CHAPTERS.map((c, k) =>
      `<li><button type="button" class="tourch" data-tourch="${k}"><span class="tourchn">${k + 1}</span><span><b>${c.name}</b><span class="small muted">${c.blurb} ${c.stops.length} stops, about ${minutes(c.stops)} minutes.</span></span></button></li>`).join("");
    if (!menu.open) menu.showModal();
  }
  // reading time: the captions at 200 words a minute, plus a few seconds a stop to look and to load
  function minutes(keys) {
    const words = keys.reduce((t, k) => t + ((STOP[k].alt || STOP[k].say(reader())).match(/\S+/g) || []).length, 0);
    return Math.max(1, Math.round(words / 200 + keys.length * 12 / 60));
  }
  menu.addEventListener("click", (e) => {
    if (e.target === menu) { menu.close(); return; }
    const c = e.target.closest("[data-tourch]");
    if (c) { menu.close(); if (run) end(); begin("full", +c.dataset.tourch); return; }
    if (e.target.closest("#tourShort")) { menu.close(); if (run) end(); begin("short"); return; }
    if (e.target.closest("#tourMenuClose")) menu.close();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tour]");
    if (!b) return;
    if (b.dataset.tour === "short") { if (AT().dirty() || ST().dirty()) openMenu(); else begin("short"); } else openMenu();
  });
  $("tourBtn").addEventListener("click", openMenu);
  const meta = $("tourCallMeta");
  if (meta) meta.textContent = `The short tour has ${SHORT.stops.length} stops and takes about ${minutes(SHORT.stops)} minutes.`;
  // for the checks: every stop and chapter, and a way to run a stop list from code
  window.Tour = { STOP, SHORT, CHAPTERS, begin, end, state: () => (run ? { kind: run.kind, i: run.i, key: run.list[run.i].key, busy: card.getAttribute("aria-busy") === "true", n: run.list.length } : null) };
})();
