
  // ---------- the story: one screen per gate, for the business owner, IT and the FinOps for AI lead ----------
  // Each answers its gate's question with one verdict and a few rows: the likely value, the low end (10 in 100
  // futures do worse) and chances out of 100. Each row's See why opens the reason in place, then links to the
  // part of the full simulator it comes from. Every view reads the same 2,000 futures.
  const WHO_CSS = { Business: "business", Developers: "dev", IT: "it", "End users": "users", "FinOps for AI lead": "finops" };
  const whoChip = (who) => `<span class="who who-${WHO_CSS[who] || "business"}">${who}</span>`;
  const lowTxt = (lo) => (lo < 0 ? `lose more than <b>${ends(-lo)}</b>` : `make less than <b>${ends(lo)}</b>`);
  const mustList = (m) => `<ol class="stmust">${m.map((x) => `<li><span>${x.text}</span><span class="sr-only">, led by</span>${whoChip(x.who)}</li>`).join("")}</ol>`;
  const whyOpen = new Set();
  const WHY_DETAIL = { decision: "the decision", pilotBuys: "what the pilot buys", pilotTests: "what the pilot tests", pilotLen: "the pilot inputs", truths: "what has to be true", policies: "what Control and Optimize add",
    came: "what came in", timeline: "when each gate comes", dates: "the gate dates", math: "your equation", loss: "chance of losing money", roles: "license results by group", chart: "the 36-month chart", next: "gates 3 and 4: next groups" };
  const WHY_TO = { decision: "seatDecision", pilotBuys: "seatPilotBuys", pilotTests: "seatPilotTests", pilotLen: "si-pilotWeeks", truths: "seatTruths", policies: "seatPolCard", came: "seatCame", timeline: "seatTl2",
    dates: "seatDates", math: "seatEqCard", loss: "seatLossCell", roles: "seatRolesCard", chart: "seatChartCard", next: "seatNextCard" };
  const whyToggle = (id, key, open) => `<button type="button" class="linkbtn small noprint" data-swhyopen="${id}" data-key="${key}" aria-expanded="${open}" aria-controls="${id}" aria-label="${open ? "Hide" : "See"} why: ${key}">${open ? "Hide why" : "See why"}</button>`;
  const whyMore = (k, from) => `<p class="whymore noprint"><button type="button" class="linkbtn small" data-swhy="${k}" data-from="${from}">Show me in the full simulator: ${WHY_DETAIL[k]}</button></p>`;
  // ranges on one scale: 80 in 100 futures inside each bar, the likely value marked, a reference line dashed
  function whyRanges(rows, what = "Net value over 36 months", ref = { v: 0, label: "$0" }) {
    const lo = Math.min(ref ? ref.v : Infinity, ...rows.map((r) => r.p10)), hi = Math.max(ref ? ref.v : -Infinity, ...rows.map((r) => r.p90)), span = hi - lo || 1;
    const x = (v) => (((v - lo) / span) * 100).toFixed(2);
    return `<ul class="whyrng">${rows.map((r) => `<li${r.now ? ' class="now"' : ""}><span>${r.label}</span>` +
      `<span class="rngtrack" aria-hidden="true">${ref ? `<span class="rngzero" style="inset-inline-start:${x(ref.v)}%"></span>` : ""}<span class="rngbar" style="inset-inline-start:${x(r.p10)}%;width:${(+x(r.p90) - +x(r.p10)).toFixed(2)}%"></span><span class="rngmed" style="inset-inline-start:${x(r.p50)}%"></span></span>` +
      `<span class="num">${ends(r.p10)} to ${ends(r.p90)}${DOT}likely ${money(r.p50)}</span></li>`).join("")}</ul>` +
      `<p class="whynote">${what}. 80 in 100 futures land inside each bar. The mark is the likely value${ref ? ` and the dashed line is ${ref.label}` : ""}.</p>`;
  }
  function whyStack(parts) {
    return `<div class="whystack" aria-hidden="true">${parts.filter((q) => q.n > 0).map((q) => `<span class="${q.cls}" style="flex-grow:${q.n}"></span>`).join("")}</div>` +
      `<ul class="whyleg">${parts.map((q) => `<li><i class="${q.cls}" aria-hidden="true"></i>${q.label}: <b>${q.n} in 100</b></li>`).join("")}</ul>`;
  }
  const whyList = (items) => `<ul class="whylist">${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  const of100s = (x) => (x > 0 && x < 0.005 ? "under 1 of 100" : of100(x));
  // whole futures that add up to 100
  function counts100(parts) {
    const raw = parts.map((x) => Math.max(0, x * 100)), fl = raw.map(Math.floor), left = 100 - fl.reduce((a, b) => a + b, 0);
    raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, left)).forEach(([, i]) => fl[i]++);
    return fl;
  }
  function driverText(p) {
    const it = p.ranking && p.ranking[0];
    if (!it) return "";
    const lowBad = it.low <= it.high, bad = lowBad ? "lowest" : "highest", good = lowBad ? "highest" : "lowest";
    return `What moves it most is ${it.name}. In the tenth of futures where it is ${bad}, the rollout averages <b>${money(lowBad ? it.low : it.high)}</b> over 36 months. Where it is ${good}, ${money(lowBad ? it.high : it.low)}.`;
  }
  const termAt = (j) => { const K = res.contract, a = j === 0 ? K.commit : K.renew, b = Math.min(a + K.term, 36); return a === 12 && b === 24 ? "year 2" : a === 24 && b === 36 ? "year 3" : `months ${a + 1} to ${b}`; };
  // one license in a group for a month, at the plan's numbers once use has ramped up
  function seatEcon(j) {
    const ro = res.roles[j], price = num(inp.creditPrice, 0.01), A = Math.min(0.95, ro.active + (onBit(2) ? num(inp.adoptLift, 0.1) : 0));
    const V = ro.W * ro.T / 60 * ro.S * ro.r + ro.G, M = num(ro.missMin, 3) / 60 * ro.W, H = ro.check / 60 * ro.W, c = ro.cowork * ro.creditsTask * price;
    const tasks = A * ro.tasks * 52 / 12, per = ro.a * V - (1 - ro.a) * M - H - c;
    return { A, N: ro.tasks, tasks, a: ro.a, V, M, H, c, per, value: tasks * per, net: tasks * per - res.q };
  }
  const num = (x, d) => (Number.isFinite(x) ? x : d);
  const cameText = (step) => {
    const x = inp.hist.data.steps[step], c = x.came, W = walkOf(step), m0 = S.reviewMonthOf(x.from) + 1;
    if (step === 5 && !ownMonths(5)) return `No new months: the anniversary falls at the same review as gate 4. Year 1 cost ${money(c.y1)}, of which ${money(c.y1idle)} paid for idle licenses.`;
    return `${m0 >= W.month ? `Month ${W.month}` : `Months ${m0} to ${W.month}`}: weekly active use averaged ${pctText(c.sharePop)} of the live groups' licenses, ${pctText(c.shareNow)} in the last week. ${compact(c.tasks)} tasks done with IntuigenceAI and ${compact(c.credits)} Intui Credits. Spend ${money(c.spend)}, of which ${money(c.idle)} paid for idle licenses.`;
  };
  const measuredText = (step) => {
    const x = inp.hist.data.steps[step], gs = x.meas.groups.map((g, k) => (g ? { g, ro: res.roles[k] } : null)).filter(Boolean);
    if (!gs.length) return "No group has run 4 weeks yet, so value is still an estimate.";
    return gs.map(({ g, ro }) => `${esc(ro.name)}: value of a correct task ${dollars(g.V)}, within ${pm(g.r[1])}; success ${pct1(g.a[0])} on ${whole(g.checks)} checked outputs`).join(". ") + ". Value comes from time studies, success from users' checks.";
  };
  // the top terms that must hold, as short story items
  function mustOf(k) {
    const p = res.policies[sel], must = [];
    if (p.breakEvenActive !== null) must.push({ text: `Weekly active use stays above <b>${pctText(p.breakEvenActive)}</b> of licenses on average`, who: "Business" });
    if (p.breakEvenR !== null) must.push({ text: `People put <b>${pctText(p.breakEvenR)}</b> or more of saved time to use`, who: "Business" });
    if (res.ruleOn && res.roles.length > 1 && stepNow() < 4) must.push({ text: `Weekly active use of <b>${pctText(inp.ruleActive)}</b> and time saved of ${pctText(inp.ruleTime)} of plan hold ${inp.ruleWeeks} weeks before each next group`, who: "Business" });
    return must.slice(0, k);
  }
  // ----- why panels shared by the views -----
  function whyPilotOdds(pp) {
    const sl = pp.caught * pp.straight.lossChance, [ok, pl, s1, s2] = counts100([pp.passChance - pp.passChance * pp.passLoss, pp.passChance * pp.passLoss, sl, pp.stopChance - sl]);
    return `<p class="whylead">The pilot says go when the rollout, re-forecast at what the pilot measures, still makes money over 36 months.</p><p>Out of 100 futures:</p>` + whyStack([
      { n: ok, label: "Go, and the rollout makes money", cls: "ok" }, { n: pl, label: "Go, but the rollout still loses, a wrong call", cls: "miss" },
      { n: s1, label: "Stop, and the rollout would have lost", cls: "ok2" }, { n: s2, label: "Stop, but the rollout would have made money, a wrong call", cls: "miss2" }]) +
      `<p>Wrong calls: <b>${pl + s2} in 100</b>. A pilot group cannot show how the other groups will take to it, so some rollouts that pass still lose.</p>`;
  }
  function whyCover(pp) {
    const L = Math.round(pp.straight.lossChance * 100), SL = Math.round(pp.caught * pp.straight.lossChance * 100);
    return `<p class="whylead">A pilot works like insurance.</p>` +
      `<p>${L ? `In ${L} of 100 futures the rollout loses money with licenses bought straight away. The pilot stops about ${SL} of them after the pilot's cost.` : "No future loses money with licenses bought straight away, so there is little to insure."}</p>` +
      seatCoverTable(pp) + `<p>${seatCoverNote(pp)}</p>` + whyRanges([{ label: "Pilot first", ...pp.first.net, now: true }, { label: "Straight to buying licenses", ...pp.straight.net }]);
  }
  // a sharper forecast: the ranges you commit to, before and after the pilot, and what it tests
  function sharpLine() {
    const r = seatSharpRows(), m12 = r.find((x) => x.key === "m12"), net = r.find((x) => x.key === "net"), b = pilotOf().sharp.before.by12;
    return `Net value by month 12 could land anywhere from <b>${ends(b.p10)} to ${ends(b.p90)}</b> today. After the pilot that range is <b>${narText(m12.n).toLowerCase()}</b>, and 36-month value ${narText(net.n).toLowerCase()}.`;
  }
  function whySharp() {
    const rows = seatTestRows().filter((r) => r.today !== "Plan ranges" && r.after !== "Unchanged"), un = unread();
    return `<p class="whylead">The pilot replaces the plan's guesses with measured numbers, so the ranges you commit to get narrower.</p>` + seatSharpTable() + `<p class="whynote">${seatSharpNote()}</p>` +
      `<p>What it tests, and when you would find out without it. Until then, the plan's number runs as if it were true.</p>` +
      `<table class="tight whytbl"><thead><tr><th scope="col">The plan's number</th><th scope="col" class="num">Today</th><th scope="col" class="num">After the pilot</th><th scope="col">Without the pilot</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><th scope="row">${r.name}</th><td class="num">${r.today}</td><td class="num">${r.after}</td><td>${r.later}</td></tr>`).join("") + `</tbody></table>` +
      `<p class="whynote">${un.length ? `This pilot is too short to read ${listText(un)}, so ${un.length > 1 ? "they keep" : "it keeps"} the plan's range. ` : ""}It cannot show how the other groups take to it: that shows at gates 3 and 4.</p>`;
  }
  const whyPilotMust = () => `<p class="whylead">Each line is a break-even point, tested one at a time with everything else at the plan.</p>` +
    `<p>If the pilot measures a number on the wrong side of its line, the rollout re-forecast at the pilot's numbers falls below $0, and gate 2 says stop.</p>` +
    `<p>The lines come in the order they move the result most. Each is led by the team that measures it.</p>`;
  function whyPilotLen(pp) {
    const L = pp.lengths, i = L.findIndex((q) => q.now), rows = [L[i - 1], L[i], L[i + 1]].filter(Boolean);
    return `<p class="whylead">Licenses go live after the pilot. In the same 36 months, each pilot week pushes one week of the rollout past month 36.</p>` +
      `<p>A shorter pilot costs less and goes live sooner. Adoption takes weeks to build. A pilot that ends before use levels off cannot read it, so it passes rollouts on the plan's guess, and its few wrong calls mean little.</p>` +
      `<table class="tight whytbl"><thead><tr><th scope="col">Pilot</th><th scope="col" class="num">Cost, likely</th><th scope="col" class="num">Waiting costs</th><th scope="col">Reads adoption</th><th scope="col" class="num">Wrong calls</th></tr></thead><tbody>` +
      rows.map((q) => `<tr${q.now ? ' class="now"' : ""}><th scope="row">${q.weeks} weeks${q.now ? ", yours" : ""}</th><td class="num">${money(q.cost)}</td><td class="num">${money(q.wait)}</td><td>${q.adopt ? "Yes" : "No"}</td><td class="num">${per100(q.stopWin + q.passLose)}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  function whyLoss(p, walk) {
    return `<p class="whylead">We ran ${S.RUNS.toLocaleString("en-US")} futures of this rollout. In ${of100s(p.lossChance)}, net value over 36 months ends below $0.</p>` +
      `<p>${walk ? "Every future shares the results to date. The rest is drawn from ranges narrowed to what was measured, so futures far from it drop out." : "Each future draws its own adoption, tasks, value, misses and the rest from their ranges."}</p>` +
      `<p>${driverText(p)}</p>` + whyRanges([{ label: "This rollout", ...p.net, now: true }]);
  }
  function whyBad(p) {
    const adds = { 1: "a per-user credit limit and license reassignment", 2: "an adoption program" };
    const lift = nextSets().map((k) => { const b = k & ~sel, nm = b === 1 ? "Control" : "Optimize", nx = res.policies[k];
      return nx.net.p10 > p.net.p10 + Math.max(25000, 0.03 * Math.abs(p.net.p10)) ? `${nm} adds ${adds[b]}. That lifts the low end to ${ends(nx.net.p10)}.` : `${nm} does not lift the low end much here.`; }).join(" ");
    return `<p class="whylead">The bad case is the low end: the futures where adoption, use and value land on the wrong side together.</p>` +
      `<p>${driverText(p)}</p>` + whyRanges(res.policies.map((q, k) => ({ label: mixName(k), ...q.net, now: k === sel }))) + (lift ? `<p>${lift}</p>` : "");
  }
  function whyTruths() {
    const p = res.policies[sel], out = [];
    if (p.breakEvenActive !== null) out.push(`Weekly active use averages ${pctText(p.aBar)} of licenses in the plan. Below ${pctText(p.breakEvenActive)}, the likely result over 36 months falls to $0.`);
    if (p.breakEvenR !== null) out.push(`People put ${pctText(p.rBar)} of saved time to use in the plan. Below ${pctText(p.breakEvenR)}, the likely result falls to $0.`);
    if (res.ruleOn && res.roles.length > 1 && stepNow() < 4) out.push(`Your rule asks for ${pctText(inp.ruleActive)} weekly active use before each next group. ${ruleVsBreakEven(p)}`);
    return `<p class="whylead">These are the lines the rollout has to stay on the right side of. Each is tested on its own, with everything else as it is today.</p>` + whyList(out);
  }
  function whyNextGate(p, at, share, tg, j = 1) {
    if (!res.ruleOn) return `<p class="whylead">The release rule is off, so each group goes live on its decision date whatever use looks like.</p>`;
    const never = j === 1 ? p.g3never : p.g4never;
    return `<p class="whylead">Your rule releases the next group once all of these hold at a monthly review:</p>` + whyList(ruleItems()) +
      `<p>By month ${at}, that has happened in <b>${of100(share)}</b> futures.${tg ? " Gates 3 and 4 open together, on the same proof." : ""} In ${of100(never)}, it never holds by month 36.</p>` +
      `<p>A group that has just gone live pulls the share down while its people start, so the count needs time to build again.${p.breakEvenActive !== null && inp.ruleActive > p.breakEvenActive + 0.05 ? ` The rollout breaks even near ${pctText(p.breakEvenActive)} weekly active use, below your ${pctText(inp.ruleActive)}.` : ""}</p>`;
  }
  function whySeat(j) {
    const e = seatEcon(j), ro = res.roles[j];
    const eq = `${pctText(e.A)} active × ${e.N.toFixed(1)} tasks a week × 4.33 weeks = <b>${e.tasks.toFixed(1)}</b> tasks a month. Each nets ${pct1(e.a)} right × ${dollars(e.V)} ${MINUS} ${pct1(1 - e.a)} wrong × ${dollars(e.M)} ${MINUS} ${dollars(e.H)} check ${MINUS} ${dollars(e.c)} credits = <b>${dollars(e.per)}</b>.`;
    return `<p class="whylead">One license in ${esc(ro.name)} for a month, at the plan's numbers once use has ramped up:</p><p class="whyeq num">${eq}</p>` +
      `<p>${e.tasks.toFixed(1)} × ${dollars(e.per)} ${MINUS} ${dollars(res.q)} license = <b>${dollars(e.net)}</b> a month.</p>` +
      `<p>A license nobody uses that week still costs ${dollars(res.q * 12 / 52)}. That is why weekly active use moves the result most.</p>`;
  }
  // ----- the business owner -----
  function bizGate1() {
    const pp = pilotOf(), pl = res.pilot.plan, p = res.policies[sel], likely = p.net.p50;
    let tone = "go", verdict = "Worth testing.", line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks tests a rollout likely worth ${money(likely)} over 36 months.`;
    if (likely <= 0) { tone = "stop"; verdict = "Rework the plan first."; line = `As planned, it likely loses ${money(-likely)} over 36 months. The pilot would stop it in ${of100(pp.stopChance)} futures.`; }
    else if (pp.passChance < 0.5) { tone = "watch"; verdict = "A long shot."; line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks tests a rollout likely worth ${money(likely)}. The pilot says go in only ${of100(pp.passChance)} futures.`; }
    else if (pp.first.net.p10 <= pp.straight.net.p10) { verdict = "A strong case."; line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks confirms a rollout likely worth ${money(likely)} over 36 months. Without a pilot, ${of100(p.lossChance)} futures lose money.`; }
    // a pilot too short to read use or value confirms little, whatever its odds
    const mz = measOf() || {}, thin = likely > 0 && !mz.A && !mz.r;
    if (thin) { const rd = UNREAD.filter(([k]) => mz[k]).map(([, t]) => t), need = Math.max(weeksToRead("A") || 0, weeksToRead("r") || 0);
      tone = "watch"; verdict = "Too short to test much."; line = `About ${money(pp.spend.p50)} and ${pl.weeks} weeks reads ${rd.length ? listText(rd) : "nothing"} more closely than your plan. It cannot read weekly active use or the value of a task, so it confirms little.${need ? ` About ${need} weeks would read both.` : ""}`; }
    const b = pp.bar, rank = p.ranking.map((r) => r.key), pos = (k) => { const i = rank.indexOf(k); return i < 0 ? 99 : i; }, must = [];
    if (mz.A && b.A !== null && b.A > 0 && b.A < 0.95) must.push({ key: "A", text: `Weekly active use <b>${pct1(b.A)}</b> or more in ${esc(res.roles[0].name)}`, who: "Business" });
    if (mz.r && b.V !== null && b.V > 0) must.push({ key: "r", text: `Value of a correct task <b>${dollars(b.V)}</b> or more`, who: "Business" });
    if (mz.a && b.a !== null && b.a > 0 && b.a < 0.99) must.push({ key: "a", text: `Success rate <b>${pct1(b.a)}</b> or more`, who: "End users" });
    must.sort((x, y) => pos(x.key) - pos(y.key));
    const fi = pp.first.net.p10, st = pp.straight.net.p10;
    const bad = `10 in 100 futures ${lowTxt(fi)} with the pilot. ${fi < 0 && st < 0 ? `Without it, more than ${money(-st)}.` : `Without it, they ${lowTxt(st)}.`}`;
    const lead = thin ? `The rollout is likely worth ${money(likely)} over 36 months. ${cap(aWeeks(pl.weeks))} pilot ends before use levels off and before a time study can read value, so it passes the rollout on the plan's guesses.`
      : tone === "stop" ? `As planned, the rollout likely loses ${money(-likely)} over 36 months. A pilot would only confirm that. Change the plan first.`
      : tone === "watch" ? `The rollout is likely worth ${money(likely)}, but the pilot says go in only ${of100(pp.passChance)} futures. Most pilots would end in a stop.`
      : `Two numbers decide it. The rollout is likely worth ${money(likely)} over 36 months, and the pilot says go in ${of100(pp.passChance)} futures.`;
    const why = `<p class="whylead">${lead}</p><p>${fi > st ? `The pilot also caps the bad case. With it, 10 in 100 futures ${lowTxt(fi)}. Without it, they ${lowTxt(st)}.` : "Even without a pilot the bad case stays small, so the pilot mostly confirms the plan."}</p>` +
      whyRanges([{ label: "Pilot first", ...pp.first.net, now: true }, { label: "Straight to buying licenses", ...pp.straight.net }]) +
      `<p class="whynote">How we call it: worth testing when the rollout is likely worth more than $0 and the pilot says go in at least half the futures.</p>`;
    return { tone, verdict, line, why, rows: [
      ["Odds", `The pilot says go in <b>${of100(pp.passChance)}</b> futures.`, "pilotBuys", whyPilotOdds(pp)],
      ["Less risk of loss", bad, "pilotBuys", whyCover(pp)],
      ["A sharper forecast", sharpLine(), "pilotTests", whySharp()],
      ["What it must show", mustList(must.length ? must.slice(0, 3) : [{ text: `Little it can show: it is too short to read ${listText(unread())}`, who: "Business" }]), "truths", whyPilotMust()],
      ["Next decision", `Gate 2, Production, in ${pl.weeks} weeks, when the pilot ends.${pp.wait && pp.wait.p50 > 0 ? ` In the futures that go ahead, going live ${pl.weeks} weeks later gives up likely <b>${money(pp.wait.p50)}</b> of value.` : ""}`, "pilotLen", whyPilotLen(pp)],
    ] };
  }
  function nextGateRow(p) {
    const R = res.roles, tg = res.together, d3 = res.dates[0];
    if (R.length < 2) return ["Next decision", `Gate 5, Commit, at month ${res.contract.commit}: the license anniversary.`, "timeline", `<p class="whylead">With one group, there is no next group to release. The next decision is the license anniversary.</p>`];
    const who = tg ? `groups 2 and 3, ${whole(R[1].seats + (R[2] ? R[2].seats : 0))} licenses` : `${esc(R[1].name)}, ${whole(R[1].seats)} licenses`;
    const gt = tg ? "Gates 3 and 4 together" : "Gate 3, Expand";
    const text = !res.ruleOn ? `${gt}, at month ${d3}: ${who} go live on the decision date.`
      : `${gt}, ${res.early ? `by month ${d3}` : `at the month ${d3} review`}: release ${who}. Ready by then in <b>${of100(p.g3byDate)}</b> futures. If not, hold and check again each month.`;
    return ["Next decision", text, "next", whyNextGate(p, d3, p.g3byDate, tg)];
  }
  function bizGate2() {
    const p = res.policies[sel], pc = seatPilotCheck(), r0 = res.roles[0], e = seatEcon(0);
    let tone = "go", verdict = "Go.", line = `Buy ${whole(r0.seats)} licenses for ${esc(r0.name)}: ${money(r0.seats * res.q * 12)} a year over today's licenses. The rollout is likely worth ${money(p.net.p50)} over 36 months.`;
    if (!pc.ok) { tone = "stop"; verdict = "Stop, or change the plan."; line = `At the pilot's numbers the rollout nets ${money(pc.fcst)} on average over 36 months. Change the plan and run the pilot again.`; }
    else if (p.net.p50 < 0) { tone = "watch"; verdict = "A close call."; line = `The pilot passed, but the rollout likely loses ${money(-p.net.p50)} over 36 months.`; }
    const meas = `Measured in ${esc(r0.name)}: ${readsText(pc)}.`;
    const why = !pc.ok ? `<p class="whylead">The rollout, re-forecast at the pilot's numbers, falls below $0.</p><p>${meas}</p><p>${learnLine()}</p>`
      : `<p class="whylead">The pilot passed.</p><p>${meas} Each range narrows to the pilot's error around what it read. ${notRead(pc)}</p><p>Re-forecast at those numbers, the rollout still makes money. ${learnLine()}</p>` + whyRanges([{ label: "This rollout", ...p.net, now: true }]);
    return { tone, verdict, line, why, q: "What will each license cost at scale, and what will it return?", rows: [
      ["Each license", `Costs <b>${dollars(res.q)}</b> a month over today's licenses. Once people use it, a license in ${esc(r0.name)} returns about <b>${dollars(e.value)}</b> a month at the plan's numbers.`, "roles", whySeat(0)],
      ["Odds", `The rollout loses money in <b>${of100s(p.lossChance)}</b> futures.`, "loss", whyLoss(p, false)],
      ["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)}.`, "policies", whyBad(p)],
      ["What has to stay true", mustList(mustOf(3)), "truths", whyTruths()],
      nextGateRow(p),
    ] };
  }
  const holdTextOf = () => {
    const y = inp.hist.data.hold;
    if (!y) return `The rule has not held ${inp.ruleWeeks} weeks in a row yet`;
    if (y.kind === "early") return `Group 1 has been live ${y.week} weeks, and your rule needs ${inp.ruleWeeks} in a row`;
    if (y.kind === "active") return `Weekly active use was ${pct1(y.share)} of the live licenses in week ${y.week + 1}, under your ${pctText(inp.ruleActive)}, so the ${inp.ruleWeeks}-week count restarted`;
    return `Time saved per active user fell to ${pctText(y.time)} of plan in week ${y.week + 1}, under your ${pctText(inp.ruleTime)}, so the ${inp.ruleWeeks}-week count restarted`;
  };
  const holdCountOf = (step) => { const n = inp.hist.data.steps[step].came.count; return `At month ${walkOf(step).month} the count stands at ${wkN(n)}, short of ${inp.ruleWeeks}.`; };
  const relOf = (step) => { const R = res.roles, two = res.together && step <= 3; return two ? { who: "groups 2 and 3", seats: R[1].seats + R[2].seats } : step <= 3 ? { who: esc(R[1].name), seats: R[1].seats } : { who: esc(R[2].name), seats: R[2].seats }; };
  // gates 3 and 4: is the proof holding, with results to date
  function walkProof(step) {
    const p = res.policies[sel], x = inp.hist.data.steps[step], s0 = x.state, j = step <= 3 ? 1 : 2, open = s0.g[j] !== null && s0.g[j] !== undefined;
    const so = `So far ${money(p.pastSpend)} spent and likely ${money(p.pastValue.p50)} of value delivered.`;
    let tone = "go", verdict, line;
    const rel = relOf(step), om = open ? S.reviewMonthOf(s0.g[j]) : null, W = walkOf(step), plural = /^groups/.test(rel.who);
    if (open && !res.ruleOn) {
      return { tone, verdict: `Go. Release ${rel.who}.`, line: `The release rule is off, so ${rel.who} ${plural ? "go" : "goes"} live on the decision date. ${so} The rollout is likely worth ${money(p.net.p50)} over 36 months.`,
        why: `<p class="whylead">The release rule is off, so each group goes live on its decision date whatever use looks like.</p><p>Turn the rule on under Gate dates to release each group on proof.</p>`, open, j };
    }
    if (open && om < W.month) {
      return { tone, verdict: `Already live since month ${om}.`, line: `${cap(rel.who)} went live at month ${om}, when your rule first held. ${so}`,
        why: `<p class="whylead">You release each group as soon as the rule holds, so ${rel.who} did not wait for the decision date.</p>${whyList(ruleItems())}`, open, j };
    }
    if (open) { verdict = `Go. Release ${rel.who}.`; line = `${j === 1 ? "Group 1 held" : "Groups 1 and 2 held"} the rule ${inp.ruleWeeks} weeks in a row. ${so} The rollout is likely worth ${money(p.net.p50)} over 36 months.`; }
    else { tone = "watch"; verdict = `Hold to month ${p.nextReview}.`; line = `${holdTextOf()}. ${so}`; }
    const why = open ? `<p class="whylead">Your rule held at this review:</p>${whyList(ruleItems())}<p>So this review releases ${rel.who}, ${whole(rel.seats)} licenses. The rollout is likely worth ${money(p.net.p50)} over 36 months.</p>`
      : `<p class="whylead">Your rule needs all of these at a monthly review:</p>${whyList(ruleItems())}<p>${holdCountOf(step)}</p><p>The next review is month ${p.nextReview}. By then the rule has held in <b>${of100(j === 1 ? p.g3next : p.g4next)}</b> futures.</p>`;
    return { tone, verdict, line, why, open, j };
  }
  function nextAfter(step, p) {
    const x = inp.hist.data.steps[step], s0 = x.state, R = res.roles.length, K = res.contract, W = walkOf(step);
    const g3open = s0.g[1] !== null && s0.g[1] !== undefined, g4open = R < 3 || (s0.g[2] !== null && s0.g[2] !== undefined);
    if (R > 1 && !g3open) return ["Next decision", `${res.together ? "Gates 3 and 4" : "Gate 3"} again at month ${p.nextReview}. Ready by then in <b>${of100(p.g3next)}</b> futures. If not, hold again.`, "next", whyNextGate(p, p.nextReview, p.g3next, res.together)];
    if (!g4open) return ["Next decision", `Gate 4, Scale, ${res.early ? `by month ${res.dates[1]}` : `at the month ${res.dates[1]} review`}: release ${esc(res.roles[2].name)}, ${whole(res.roles[2].seats)} licenses. Ready by then in <b>${of100(p.g4byDate)}</b> futures.`, "next", whyNextGate(p, res.dates[1], p.g4byDate, false, 2)];
    return ["Next decision", K.commit <= W.month ? "Gate 5, Commit, at this review: the license anniversary." : `Gate 5, Commit, at month ${K.commit}: the license anniversary.`, "timeline",
      `<p class="whylead">With every group live, the next decision is the license anniversary.</p><p>Licenses bought before it are held to it. Then ${keepSeats() ? "every license is kept" : "they are right-sized to recent use plus headroom"} for ${termAt(0)}.</p>`];
  }
  const measRow = (step) => ["What was measured", measuredText(step), "came", `<p class="whylead">Measured numbers replace the estimates you started with.</p><p>Each carries a measurement error that shrinks as results build up. Futures far from these numbers drop out, so the range narrows.</p>`];
  const cameRow = (step) => ["What came in", cameText(step), "came", `<p class="whylead">These are results to date from one sample future of this rollout, run on ${walkMix()}.</p><p>From here, every future shares these months and runs on from them. That is why the range narrows as results come in.</p>`];
  const was = (step, f) => { const pv = prevLog(step); return pv ? ` ${f(pv)}` : ""; };
  function bizWalk(step) {
    const p = res.policies[sel], rows = [];
    if (step <= 4) {
      const w = walkProof(step);
      rows.push(cameRow(step), measRow(step));
      rows.push(["Odds", `The rollout loses money in <b>${of100s(p.lossChance)}</b> futures.${was(step, (q) => `It was ${of100s(q.loss)} at ${q.label.toLowerCase()}.`)}`, "loss", whyLoss(p, true)]);
      rows.push(["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)}.${was(step, (q) => `The low end was ${ends(q.p10)} at ${q.label.toLowerCase()}.`)}`, "policies", whyBad(p)]);
      rows.push(["What has to stay true", mustList(mustOf(3)), "truths", whyTruths()]);
      rows.push(nextAfter(step, p));
      return { tone: w.tone, verdict: w.verdict, line: w.line, why: w.why, rows };
    }
    return step === 5 ? commitStory() : renewStory();
  }
  const renewWhy = (rn) => `<p class="whylead">Licenses are held to the anniversary. There, the count for the next term is set from recent use.</p>` +
    whyList([`Recent peak: about ${whole(rn.peak)} people active in a week, across the groups live long enough to measure.`, `Right-sized count: that peak plus ${pctText(inp.headroom)} headroom, ${whole(rn.rz)} licenses. Groups live under 13 weeks keep their licenses.`,
      `Saving: ${whole(Math.max(0, rn.held - rn.rz))} licenses × ${dollars(res.q)} × ${rn.months} months, likely ${money(rn.save.p50)}.`]) +
    `<p>${rn.shortChance >= 0.005 ? `In ${of100(rn.shortChance)} futures, use grows past the right-sized count before the next renewal.` : "Almost no future outgrows the right-sized count before the next renewal."}</p>`;
  // gate 5: the license anniversary
  function commitStory() {
    const p = res.policies[sel], rn = p.renew[0], K = res.contract, right = !keepSeats(), n1 = termAt(0);
    if (!rn) return { tone: "go", verdict: "No anniversary in this plan.", line: "The anniversary falls after month 36.", why: "", rows: [] };
    const idle = rn.held - rn.peak;
    const verdict = right ? `Hold ${whole(rn.rz)} licenses for ${n1}.` : `Keep all ${whole(rn.held)} licenses for ${n1}.`;
    const down = rn.groups.filter((x) => x.rz < x.held - 0.5), same = rn.groups.filter((x) => x.rz >= x.held - 0.5 && x.held > 0);
    const downTxt = down.map((x, i) => `${esc(x.name)} ${i === 0 ? "drops to" : "to"} ${whole(x.rz)} licenses`).join(" and ");
    const line = right ? `${downTxt ? `${downTxt}: recent use plus ${pctText(inp.headroom)} headroom. ` : ""}${same.length ? `${same.map((x) => esc(x.name)).join(" and ")} ${same.length === 1 ? `keeps its ${whole(same[0].held)}` : "keep their licenses"}. ` : ""}That saves likely ${money(rn.save.p50)} over ${n1}.`
      : `About ${whole(rn.peak)} were in use at the recent peak in the groups live long enough to measure. Right-sizing to ${whole(rn.rz)} would save likely ${money(rn.save.p50)}.`;
    const why = renewWhy(rn);
    const rows = [cameRow(5)];
    rows.push(["Odds", `${rn.shortChance >= 0.005 ? `Use outgrows ${whole(rn.rz)} licenses before the next renewal in <b>${of100(rn.shortChance)}</b> futures.` : `Almost no future outgrows ${whole(rn.rz)} licenses before the next renewal.`} The rollout loses money in ${of100(p.lossChance)}.`, "loss", whyLoss(p, true)]);
    rows.push(["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)} over 36 months.`, "policies", whyBad(p)]);
    rows.push(["What has to stay true", mustList([{ text: `Active people stay under <b>${whole(rn.rz)}</b> a week until the next renewal`, who: "FinOps for AI lead" }, ...mustOf(2)]), "truths", whyTruths()]);
    rows.push(["Next decision", K.t2 ? `Gate 6, Renew, at month ${K.renew}, with a full term of use.` : K.renew === 36 ? "Gate 6, Renew, at month 36, as this plan ends." : `Gate 6 falls at month ${K.renew}, after this plan's 36 months.`, "timeline",
      `<p class="whylead">Your license anniversaries set it.</p><p>The first is month ${K.commit}. Each term after it runs ${K.term} months, so the next renewal is month ${K.renew}.</p>`]);
    return { tone: right || idle / Math.max(rn.held, 1) < 0.25 ? "go" : "watch", verdict, line, why, rows, q: "How many licenses do we hold for the next term?" };
  }
  // gate 6: keep, resize or stop at the renewal
  function renewStory() {
    const p = res.policies[sel], rn = p.renew[1], K = res.contract, W = walkOf(6), right = !keepSeats(), n2 = termAt(1), c = inp.hist.data.steps[6].came;
    let tone = "go", verdict, line;
    if (p.fwdNet.p50 < 0) { tone = "stop"; verdict = `Stop at month ${W.month}.`; line = `The months still to run likely lose ${money(-p.fwdNet.p50)}. Weekly active use averaged ${pctText(c.sharePop)} of the live groups' licenses over the last term.`; }
    else {
      verdict = rn ? `Keep. Renew ${whole(right ? rn.rz : rn.held)} licenses for ${n2}.` : "Keep.";
      line = `Over the last term, weekly active use averaged ${pctText(c.sharePop)} of the live groups' licenses. So far the rollout has netted likely ${money(p.pastNet.p50)}, and it is likely worth ${money(p.net.p50)} by month 36.`;
    }
    const fwd = whyRanges([{ label: "Months still to run", ...p.fwdNet, now: true }], `Net value of the months after month ${W.month}`);
    const why = p.fwdNet.p50 < 0 ? `<p class="whylead">The months still to run likely lose ${money(-p.fwdNet.p50)}. Not renewing avoids that.</p>` + fwd
      : `<p class="whylead">The months still to run likely net ${money(p.fwdNet.p50)}, above $0, so keep going.</p>${rn ? `<p>${right ? `Licenses are right-sized again to recent use plus ${pctText(inp.headroom)}: ${whole(rn.rz)} of ${whole(rn.held)}.` : `Every license is kept: ${whole(rn.held)}.`}</p>` : ""}` + fwd;
    const rows = [cameRow(6), measRow(6)];
    rows.push(["Odds", `The rollout loses money over 36 months in <b>${of100s(p.lossChance)}</b> futures.${was(6, (q) => `It was ${of100s(q.loss)} at ${q.label.toLowerCase()}.`)}`, "loss", whyLoss(p, true)]);
    rows.push(["Bad case", `10 in 100 futures ${lowTxt(p.net.p10)}.${was(6, (q) => `The low end was ${ends(q.p10)} at ${q.label.toLowerCase()}.`)}`, "policies", whyBad(p)]);
    if (rn) rows.push(["Resize?", right ? `Right-sizing to ${whole(rn.rz)} licenses saves likely <b>${money(rn.save.p50)}</b> over ${n2}.` : `Right-sizing to ${whole(rn.rz)} licenses would save likely ${money(rn.save.p50)} over ${n2}.`, "roles",
      `<p class="whylead">The renewal is a fresh look at every license, with a full term of use behind it.</p><p>Groups with low use give back the most licenses. The license results by group show use and idle licenses for each.</p>`]);
    const after = K.renew + K.term;
    rows.push(["Next decision", after <= 36 ? `The month ${after} renewal, with ${after / 12} years of results.` : "The next renewal, after this plan's 36 months.", "timeline",
      `<p class="whylead">Each renewal is a fresh decision, with more results behind it.</p><p>The term you set decides when the next one comes: ${K.term} months after this one.</p>`]);
    return { tone, verdict, line, why, rows };
  }
  // ----- IT -----
  const ctl = () => res.policies[sel | 1];
  const creditsLine = (q) => { const r0 = q.role[0]; return `A typical active user in ${esc(res.roles[0].name)} uses about <b>${whole(r0.credits.p50)}</b> Intui Credits a month, a heavy user ${whole(r0.credits.p90)}.`; };
  const whyCredits = () => { const c = ctl(), pl = res.policies[0];
    return `<p class="whylead">Credit use varies widely between people: a few heavy users drive most of it.</p>` +
      `<p>${onBit(1) ? `At your ${whole(inp.userLimit)}-credit limit` : `With Control on, at a ${whole(inp.userLimit)}-credit limit`}, about ${of100(c.atLimit)} active users reach it in a month. ${pctText(inp.approvedShare)} of the work it blocks is approved on request.</p>` +
      `<p>Intui Credits over 36 months: ${money(c.credit.p50) === money(pl.credit.p50) ? `likely ${money(c.credit.p50)} with or without the limit` : `likely ${money(c.credit.p50)} with the limit, against ${money(pl.credit.p50)} with no limit`}.</p>`; };
  function itGate1() {
    const pp = pilotOf(), pl = res.pilot.plan, L = pp.lengths.find((q) => q.now), wrong = L ? L.stopWin + L.passLose : 0, r0 = res.roles[0];
    const reads = !!(measOf() || {}).A, need = reads ? null : weeksToRead("A");
    let tone = "go", verdict = "Long enough to read adoption.";
    if (!reads || wrong > 0.25) { tone = "stop"; verdict = "Too short to read adoption."; } else if (wrong > 0.15) { tone = "watch"; verdict = "A noisy read."; }
    const line = reads ? `${cap(aWeeks(pl.weeks))} pilot reads weeks ${pl.weeks - pl.live + 1} to ${pl.weeks}, after people have had time to start. It makes a wrong call in ${of100(wrong)} futures.`
      : `${cap(aWeeks(pl.weeks))} pilot ends before use levels off, so it cannot read weekly active use more closely than your plan. ${need ? `That takes about ${need} weeks with ${whole(pl.seats)} licenses.` : `More licenses would help: ${whole(pl.seats)} is too few.`}`;
    const sh = pp.sharp, e = sh.err, A0 = res.roles[0].active, ptsA = Math.max(1, Math.round(196 * e.A * A0)), wkH = Math.max(0.5, Math.round(1.96 * S.seatHalfErr(e, e.h) * 2) / 2);
    const nar = (k) => pctText(narrowOf(sh.before.terms[k], sh.after.terms[k]));
    const why = `<p class="whylead">People take weeks to build a habit, so early weeks say little about lasting use.</p><p>Half of a group's eventual use comes in ${S.seatSpreadsOf(inp).half.join(" to ")} weeks. The pilot reads its second half, ${wkN(pl.live)}, against the ramp it reads from the weekly curve. A pilot that ends before use levels off reads both badly.</p>` +
      `<p class="whynote">How we call it: long enough when the pilot makes a wrong call in 15 of 100 futures or fewer, a noisy read up to 25.</p>`;
    return { tone, verdict, line, why, q: "What must the pilot measure, and can it read adoption?", rows: [
      ["What it measures", `Weekly active users, tasks per user and how fast people start, from the usage reports. Intui Credits per task from billing. Success from ${whole(e.checks)} users' checks. ${whole(pl.seats)} licenses in ${esc(r0.name)}.${unread().length ? ` Too short to read ${listText(unread())}.` : ""} Today credits per task could land anywhere from ${whole(sh.before.terms.cw.p10)} to ${whole(sh.before.terms.cw.p90)}. The pilot narrows that range by <b>${nar("cw")}</b>.`, "pilotTests",
        `<p class="whylead">At gate 2, these replace the plan's numbers, and each range narrows to what the pilot measured.</p><p>The rollout is re-forecast at the pilot's numbers, and that decides go or stop. Business records value against the baseline, and end users log check time and wrong outputs, in the same weeks.</p>` +
        `<table class="tight whytbl"><thead><tr><th scope="col">80 in 100 futures</th><th scope="col" class="num">Today</th><th scope="col" class="num">After the pilot</th></tr></thead><tbody>` +
        seatTestRows().filter((r) => r.who === "IT" || r.who === "End users").map((r) => `<tr><th scope="row">${r.name}</th><td class="num">${r.today}</td><td class="num">${r.after}</td></tr>`).join("") + `</tbody></table>` +
        `<p class="whynote">After the pilot: the range gate 2 would show if the pilot reads your plan's numbers. How the other groups take to it stays an estimate until they go live.</p>`],
      ["Can it read adoption?", reads ? `Over ${wkN(pl.live)} of use, ${whole(pl.seats)} people read weekly active use to about ±${ptsA} points, and weeks to half adoption to about ±${wkH} ${wkH === 1 ? "week" : "weeks"}. Weekly active use narrows <b>${nar("A")}</b>, weeks to half adoption <b>${nar("half")}</b>.`
        : `Not in ${wkN(pl.weeks)}. Its read would be wider than your plan's range, so the plan's range stays.${need ? ` About ${need} weeks would read it.` : ""}`, "pilotLen", whyPilotLen(pp)],
      ["Credits per user", `${creditsLine(ctl())} At your ${whole(inp.userLimit)}-credit limit, about <b>${of100(ctl().atLimit)}</b> would reach it.`, "roles", whyCredits()],
      ["Next decision", `Gate 2, in ${pl.weeks} weeks: assign ${whole(r0.seats)} licenses to ${esc(r0.name)} and set the credit limit.`, "timeline", `<p class="whylead">The pilot is a time box.</p><p>Gate 2 comes when it ends, in week ${pl.weeks}. Months count from that go-live.</p>`],
    ] };
  }
  function itGate2() {
    const c = ctl(), r0 = res.roles[0], R = res.roles, at = c.atLimit;
    let tone = "go", verdict = `Set the limit at ${whole(inp.userLimit)} credits.`;
    if (at > 0.2) { tone = "watch"; verdict = "Raise the credit limit."; }
    const line = `${onBit(1) ? "About" : "With Control on, about"} ${of100(at)} active users would reach it in a month. ${pctText(inp.approvedShare)} of the work it blocks is approved on request.`;
    return { tone, verdict, line, why: whyCredits(), q: "Which credit limit do we set, and are licenses ready to assign?", rows: [
      ["Credits per user", creditsLine(c), "roles", whyCredits()],
      ["Licenses to assign", `<b>${whole(r0.seats)}</b> licenses for ${esc(r0.name)} at go-live.${R.length > 1 ? ` ${R.slice(1).map((ro) => `${esc(ro.name)}, ${whole(ro.seats)} licenses`).join(", and ")}, wait for the rule.` : ""}`, "roles",
        `<p class="whylead">Licenses go to one group at a time.</p><p>Each next group waits for your rule: weekly active use and time saved holding ${inp.ruleWeeks} weeks in a row.</p>`],
      ["Idle licenses", `Likely ${money(res.policies[sel].unused.p50)} of license spend goes to licenses nobody used that week, over 36 months.`, "roles",
        `<p class="whylead">A license is idle in a week when its person does not use IntuigenceAI that week.</p><p>Licenses bought at go-live sit idle while use ramps up. The anniversary ${keepSeats() ? "keeps every license" : "right-sizes them to recent use"}.</p>`],
      nextGateRow(res.policies[sel]),
    ] };
  }
  function itWalk(step) {
    const p = res.policies[sel], x = inp.hist.data.steps[step], c = x.came, w = walkProof(step);
    const q = step <= 3 ? `Is ${res.together ? "the rest of the company" : esc(res.roles[1].name)} ready to go live?` : "Does it hold at full volume, with credits under control?";
    const rel = relOf(step), verdict = w.open ? `Go. Assign ${whole(rel.seats)} licenses to ${rel.who}.` : w.verdict;
    const rows = [
      [res.ruleOn ? "Today against your rule" : "Use today", res.ruleOn ? `Weekly active use <b>${pctText(c.shareNow)}</b> of the live groups' licenses (rule ${pctText(inp.ruleActive)}). Time saved <b>${pctText(c.timeNow)}</b> of plan (rule ${pctText(inp.ruleTime)}).${w.open ? "" : ` Held ${wkN(c.count)} of ${inp.ruleWeeks}.`}`
        : `Weekly active use <b>${pctText(c.shareNow)}</b> of the live groups' licenses. Time saved <b>${pctText(c.timeNow)}</b> of plan. The release rule is off.`, "next", w.why],
      ["Licenses", `${whole(c.heldNow)} licenses held, ${whole(c.activeNow)} people active in the last week.`, "roles", `<p class="whylead">The rule compares weekly active people with the live groups' full size.</p><p>So right-sizing licenses at the anniversary does not change it. Only more people using IntuigenceAI does.</p>`],
      ["Credits", `${compact(c.credits)} Intui Credits since the last results. ${onBit(1) ? `About ${of100(p.atLimit)} active users reach the limit in a month.` : "No per-user limit while Control is off."}`, "roles", whyCredits()],
      nextAfter(step, p),
    ];
    return { tone: w.tone, verdict, line: w.line, why: w.why, rows, q };
  }
  function itSeats(step) {
    const p = res.policies[sel], j = step === 5 ? 0 : 1, rn = p.renew[j], right = !keepSeats();
    if (!rn) return { tone: "go", verdict: "No renewal in this plan.", line: "It falls after month 36.", why: "", rows: [], q: "Which licenses can we reclaim?" };
    const back = Math.max(0, rn.held - rn.rz);
    const verdict = right ? (back > 0 ? `Reclaim ${whole(back)} licenses.` : "Keep every license.") : "Keep every license.";
    const line = `${whole(rn.held)} held, about ${whole(rn.peak)} in use at the recent peak. ${right ? `Right-sized to recent use plus ${pctText(inp.headroom)}, ${whole(rn.rz)} stay.` : `Right-sizing would keep ${whole(rn.rz)}.`}`;
    const rows = [cameRow(step),
      ["Idle licenses", `Licenses with no use in a week cost likely ${money(p.unused.p50)} over 36 months.`, "roles", `<p class="whylead">Reclaimed licenses go back at the anniversary. Licenses can be added at any time, so headroom covers growth until then.</p>`],
      ["Risk", rn.shortChance >= 0.005 ? `Use outgrows ${whole(rn.rz)} licenses before the next renewal in <b>${of100(rn.shortChance)}</b> futures.` : `Almost no future outgrows ${whole(rn.rz)} licenses before the next renewal.`, "roles",
        `<p class="whylead">Headroom covers a rise in use until the next renewal.</p><p>You set ${pctText(inp.headroom)}. More headroom costs more idle licenses. Less risks people waiting for a license.</p>`],
      step === 5 ? ["Next decision", res.contract.t2 ? `Gate 6 at month ${res.contract.renew}.` : "The next renewal, after this plan's 36 months.", "timeline", `<p class="whylead">Your license anniversaries set it.</p>`]
        : ["Next decision", res.contract.renew + res.contract.term <= 36 ? `The month ${res.contract.renew + res.contract.term} renewal.` : "The next renewal, after this plan's 36 months.", "timeline", `<p class="whylead">Each renewal is a fresh decision, with more results behind it.</p>`]];
    return { tone: "go", verdict, line, why: renewWhy(rn), rows, q: step === 5 ? "Which licenses can we reclaim at the anniversary?" : "Which licenses can we reclaim at the renewal?" };
  }
  // ----- the FinOps for AI lead -----
  const idleOf = (q) => (q.y1seat > 0 ? q.y1idleMean / q.y1seat : 0);
  const y1Ranges = () => whyRanges(res.policies.map((q, k) => ({ label: mixName(k), ...q.y1, now: k === sel })), "Spend in the first 12 months from go-live", null);
  function finGate1() {
    const p = res.policies[sel], sh = idleOf(p), opt = res.policies[sel | 2];
    let tone = "go", verdict = "Licenses in use.";
    if (sh > 0.4) { tone = "watch"; verdict = "Too many idle licenses."; } else if (sh > 0.25) { tone = "watch"; verdict = "Watch the idle licenses."; }
    const line = `Year 1 likely costs ${money(p.y1.p50)}. About ${pctText(sh)} of year-1 license spend pays for licenses nobody uses that week.`;
    const why = `<p class="whylead">Licenses are bought for a whole group at go-live. Use builds over weeks, and some people never start.</p>` +
      `<p>In year 1, idle licenses likely cost ${money(p.y1idle.p50)}. ${keepSeats() ? "Every license is kept at the anniversary." : `The anniversary at month ${res.contract.commit} right-sizes licenses to recent use plus ${pctText(inp.headroom)}.`}</p>` +
      (onBit(2) ? "" : `<p>With Optimize on, an adoption program brings idle licenses to about ${pctText(idleOf(opt))} of year-1 license spend.</p>`);
    return { tone, verdict, line, why, q: "What will year 1 cost, and how much pays for idle licenses?", rows: [
      ["Year 1 spend", `<b>${ends(p.y1.p10)} to ${ends(p.y1.p90)}</b>, likely ${money(p.y1.p50)}: licenses, Intui Credits and other fees.`, "policies", `<p class="whylead">Year 1 depends most on when groups 2 and 3 go live: each waits for your rule.</p>` + y1Ranges()],
      ["Idle licenses", `Likely <b>${money(p.y1idle.p50)}</b> in year 1.`, "roles", why],
      ["Credits", `Likely ${money(p.y1credit.p50)} in year 1. ${creditsLine(p)}`, "roles", whyCredits()],
      ["Next decision", `Gate 2, in ${res.pilot.plan.weeks} weeks: approve the license forecast and the credit limit.${pilotOf() && pilotOf().sharp ? ` Today year-1 spend could land anywhere from ${ends(pilotOf().sharp.before.y1.p10)} to ${ends(pilotOf().sharp.before.y1.p90)}. The pilot narrows that range by <b>${pctText(narrowOf(pilotOf().sharp.before.y1, pilotOf().sharp.after.y1))}</b>, and credits per task by ${pctText(narrowOf(pilotOf().sharp.before.terms.cw, pilotOf().sharp.after.terms.cw))}.` : ""}`, "timeline",
        `<p class="whylead">The pilot is a time box.</p><p>Gate 2 comes when it ends. Your forecast is set then, from what the pilot measured.</p><p>Year-1 spend rests mostly on licenses, which the plan sets, and on when groups 2 and 3 go live. The pilot sharpens credits per task and how fast people start.</p>`],
    ] };
  }
  function finGate2() {
    const p = res.policies[sel], rn = p.renew[0], c = ctl();
    const verdict = `Approve ${money(p.y1.p50)} for year 1.`;
    const line = `90 in 100 futures stay under ${ends(p.y1.p90)}. Intui Credits are about ${pctText(p.y1creditMean / Math.max(p.y1Mean, 1))} of it.`;
    const why = `<p class="whylead">The forecast is year 1's likely spend, with its high end for headroom.</p>` + y1Ranges();
    return { tone: "go", verdict, line, why, q: "Which forecast and guardrails do you approve?", rows: [
      ["Year 1 spend", `<b>${ends(p.y1.p10)} to ${ends(p.y1.p90)}</b>, likely ${money(p.y1.p50)}.`, "policies", why],
      ["Credit limit", `${whole(inp.userLimit)} credits a month per user${onBit(1) ? "" : ", once Control is on"}. About ${of100(c.atLimit)} active users reach it.`, "roles", whyCredits()],
      ["License anniversary", rn ? `Month ${rn.month}: ${keepSeats() ? `keep every license. Right-sizing would save likely ${money(rn.save.p50)}.` : `right-size to recent use plus ${pctText(inp.headroom)}, saving likely ${money(rn.save.p50)} over ${termAt(0)}.`}` : "After month 36.", "dates",
        `<p class="whylead">Licenses are held to the anniversary, then set for the next term.</p><p>You set the month and the rule under Gate dates.</p>`],
      nextGateRow(p),
    ] };
  }
  function finWalk(step) {
    const p = res.policies[sel], appr = walkLog[1] ? walkLog[1].y1 : null, hi = walkLog[1] ? walkLog[1].y1hi : null, x = inp.hist.data.steps[step], c = x.came;
    const done = walkOf(step).month >= 12;
    let tone = "go", verdict = done ? "On the forecast." : "On track.";
    if (appr !== null) {
      if (p.y1.p50 > hi) { tone = "stop"; verdict = done ? "Over the forecast." : "Likely over the forecast."; }
      else if (p.y1.p50 > appr * 1.05) { tone = "watch"; verdict = done ? "A little over the forecast." : "Tight against the forecast."; }
      else if (done && p.y1.p50 < appr * 0.95) verdict = "Under the forecast.";
    }
    const line = done ? `Year 1 came in at ${money(p.y1.p50)}${appr !== null ? `, against the ${money(appr)} forecast at gate 2` : ""}.`
      : `Spent ${money(p.pastSpend)} so far. Year 1 likely ends at ${money(p.y1.p50)}${appr !== null ? `, against the ${money(appr)} forecast at gate 2` : ""}.`;
    const why = `<p class="whylead">Year 1 so far is actual spend. The rest comes from the futures that share these results.</p>` + y1Ranges();
    return { tone, verdict, line, why, q: step <= 3 ? "Is spend tracking the forecast?" : "Does spend hold at full volume?", rows: [
      cameRow(step),
      ["Idle licenses", `${money(c.idle)} of spend since the last results paid for idle licenses.`, "roles", `<p class="whylead">Idle licenses are the largest lever on license spend.</p><p>Licenses are held to the anniversary at month ${res.contract.commit}. ${keepSeats() ? "Every license is kept there." : "There they are right-sized to recent use."}</p>`],
      ["Credits", `${compact(c.credits)} Intui Credits since the last results. ${creditsLine(p)}`, "roles", whyCredits()],
      nextAfter(step, p),
    ] };
  }

  // ---------- the story row at every gate: what Control and Optimize add, from each role's license ----------
  function needsRow() {
    const R = res.policies, p0 = R[0], c = R[1], o = R[2], b = R[3], gap = taskGap();
    if (gap) return ["Control and Optimize", `Neither can make this rollout pay. Each task loses about <b>${dollars(-gap.net)}</b> before the license price, so more use only adds to the loss.<span class="printonly"> Fix the time saved, the success rate, check time and fix time first.</span>`, "policies", whyNeeds()];
    let text;
    if (view === "it") text = `Control caps Intui Credits at ${whole(inp.userLimit)} a person a month${seatsMoved(c)}. Optimize's adoption program ${addsText(o.net.p50 - p0.net.p50)}.`;
    else if (view === "finops") text = `Over 36 months, idle licenses take <b>${pctText(p0.idleShare)}</b> of the license bill with ${base0()}, ${pctText(c.idleShare)} with Control, ${pctText(o.idleShare)} with Optimize and <b>${pctText(b.idleShare)}</b> with both. ${money(c.credit.p50) === money(p0.credit.p50) ? `Control leaves Intui Credits at likely ${money(c.credit.p50)} over 36 months.` : `Control brings Intui Credits to likely ${money(c.credit.p50)} over 36 months, from ${money(p0.credit.p50)}.`}`;
    else {
      const tail = Math.max(p0.lossChance, b.lossChance) < 0.01 ? `With both, the low end is ${vsPlan(endTxt(b.net.p10), endTxt(p0.net.p10))}.`
        : `With both, the chance of a loss is ${vsPlan(odds(b.lossChance), odds(p0.lossChance))}.`;
      text = `${stepNow() >= 2 ? "From here, Control" : "Control"} alone ${addsText(c.net.p50 - p0.net.p50)}, and Optimize alone ${addsText(o.net.p50 - p0.net.p50)}. ${tail}`;
    }
    const both = view === "it" ? `With both on, the rollout likely nets ${vsPlan(money(b.net.p50), money(p0.net.p50))}.`
      : view === "finops" ? idleLine("With both on, idle licenses", b, p0)
      : Math.max(p0.lossChance, b.lossChance) < 0.01 ? `With both on, the low end is ${vsPlan(endTxt(b.net.p10), endTxt(p0.net.p10))}.`
      : `With both on, the chance of a loss is ${vsPlan(odds(b.lossChance), odds(p0.lossChance))}.`;
    // on screen the row keeps the two together; each one on its own sits in its card beside the story. The print keeps both.
    return ["Control and Optimize", `<span class="printonly">${text}</span><span class="noprint">${both}</span>`, "policies", whyNeeds()];
  }
  const seatsMoved = (q) => (Math.round(q.reusedMean) >= 1 ? ` and moves about <b>${whole(q.reusedMean)}</b> spare licenses to new groups instead of buying them` : `. From here, no spare licenses move to new groups`);
  const idleLine = (lead, q, p0) => (pctText(q.idleShare) === pctText(p0.idleShare) ? `${lead} stay at <b>${pctText(q.idleShare)}</b> of the license bill over 36 months, the same as with ${base0()}.`
    : `${lead} take <b>${pctText(q.idleShare)}</b> of the license bill over 36 months, against ${pctText(p0.idleShare)} with ${base0()}.`);
  // one need on its own, against Plan only, from this view's license
  function needAlone(bit) {
    const R = res.policies, p0 = R[0], q = R[bit], b = R[3], gap = taskGap();
    if (gap) return bit === 1 ? `<b>Can't make this rollout pay.</b> Each task loses about ${dollars(-gap.net)} before the license price. Control trims idle licenses and credits. It can't change what a task earns.`
      : `<b>Can't make this rollout pay.</b> Each task loses about ${dollars(-gap.net)} before the license price, so more use means a bigger loss.`;
    const pre = stepNow() >= 2 ? "From here, on its own it" : "On its own it";
    if (view === "it") return bit === 1 ? `It caps Intui Credits at ${whole(inp.userLimit)} a person a month${seatsMoved(q)}.`
      : `The adoption program ${addsText(q.net.p50 - p0.net.p50)}.`;
    if (view === "finops") return idleLine("Idle licenses", q, p0) +
      (bit !== 1 ? "" : money(q.credit.p50) === money(p0.credit.p50) ? ` Intui Credits stay at likely ${money(q.credit.p50)} over 36 months, the same as with ${base0()}.` : ` Intui Credits come to likely ${money(q.credit.p50)} over 36 months, from ${money(p0.credit.p50)}.`);
    return `${pre} ${addsText(q.net.p50 - p0.net.p50)}. ` + (Math.max(p0.lossChance, b.lossChance) < 0.01
      ? `The low end is ${vsPlan(endTxt(q.net.p10), endTxt(p0.net.p10))}.`
      : `The chance of a loss is ${vsPlan(odds(q.lossChance), odds(p0.lossChance))}.`);
  }
  function storyNeedCards() {
    const gn = gateNow(), gap = taskGap();
    return NEEDS.filter((n) => n.bit).map((n) => {
      const on = onBit(n.bit), N = NEED_STORY[n.id];
      if (n.bit === 4) return `<section class="card stneed${on ? " on" : ""}" aria-labelledby="sstn-${n.id}">` +
        `<div class="stnhead"><div><h3 id="sstn-${n.id}">${n.name}</h3><p class="small muted">${n.need}</p></div>` +
        `<button type="button" class="switch nsw" role="switch" aria-checked="${on}" data-sneed="4" aria-label="${n.name}: ${n.need.toLowerCase()}"><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="nswt">${on ? "On" : "Off"}</span></button></div>` +
        `<p class="stnadd">${moveText(4)}</p>` +
        `<p class="stngate"><span class="lbl">At gate ${gn}</span>${(on ? N.gates : N.off)[gn - 1]}</p>` +
        `<p class="lbl">Where IntuigenceAI helps</p><ul class="stnprod">${N.products.map(([name, x]) => `<li><b>${name}</b> ${x}</li>`).join("")}</ul>` +
        `<p class="small muted stncost">Costs ${needCost(4)}.</p></section>`;
      return `<section class="card stneed${on ? " on" : ""}" aria-labelledby="sstn-${n.id}">` +
        `<div class="stnhead"><div><h3 id="sstn-${n.id}">${n.name}</h3><p class="small muted">${n.need}</p></div>` +
        `<button type="button" class="switch nsw" role="switch" aria-checked="${on}" data-sneed="${n.bit}" aria-label="${n.name}: ${n.need.toLowerCase()}"><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="nswt">${on ? "On" : "Off"}</span></button></div>` +
        `<p class="stnadd">${needAlone(n.bit)}</p>` +
        `<p class="stngate"><span class="lbl">At gate ${gn}</span>${!gap ? N.gates[gn - 1] : n.bit === 1 ? "Fix the task first: the time it saves, the success rate, check time and fix time. Then set the limits." : "Fix the task first. More use pays only once each task does."}</p>` +
        `<p class="lbl">Where IntuigenceAI helps</p><ul class="stnprod">${N.products.map(([name, x]) => `<li><b>${name}</b> ${x}</li>`).join("")}</ul>` +
        (N.note ? `<p class="small muted mt">${N.note}</p>` : "") +
        `<p class="small muted stncost">Costs ${needCost(n.bit)}.</p></section>`;
    }).join("");
  }
  function whyNeeds() {
    const R = res.policies;
    const row = (k) => { const q = R[k]; return `<tr${k === sel ? ' class="now"' : ""}><th scope="row">${mixName(k)}</th><td class="num">${money(q.net.p50)}</td><td class="num">${ends(q.net.p10)}</td><td class="num">${odds(q.lossChance)}</td><td class="num">${pctText(q.idleShare)}</td><td class="num">${whole(q.reusedMean)}</td></tr>`; };
    return `<p class="whylead">Control keeps idle licenses and heavy credit use in check. Optimize gets more people using the licenses you buy.</p>` +
      `<p>Control: a limit of ${whole(inp.userLimit)} Intui Credits a person a month, with ${pctText(inp.approvedShare)} of blocked work approved on request, and ${pctText(num(inp.reassign, 0))} of spare licenses reassigned at each monthly review, for ${needCost(1)}. Licenses bought on an annual term cannot be returned before the anniversary, so reassignment saves money only when a new group can take them.</p>` +
      `<p>Optimize: an adoption program at ${money(num(inp.adoptCost, 0))} a license, paid once, which lifts weekly active use by about ${Math.round(num(inp.adoptLift, 0) * 100)} points.</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight whytbl"><thead><tr><th scope="col">With</th><th scope="col" class="num">Likely</th><th scope="col" class="num">Low end</th><th scope="col" class="num">Chance of a loss</th><th scope="col" class="num">Idle share of the license bill</th><th scope="col" class="num">Licenses reused</th></tr></thead><tbody>${[0, 1, 2, 3].map(row).join("")}</tbody></table></div>` +
      `<p class="whynote">Net value and idle share over 36 months. The same ${S.RUNS.toLocaleString("en-US")} futures in every row. Low end: 10 in 100 futures do worse. Licenses reused: spare licenses new groups take instead of buying them, on average.</p>`;
  }
  function roleStory(step, g1) {
    if (view === "it") return step >= 5 ? itSeats(step) : step >= 2 ? itWalk(step) : g1 ? itGate1() : itGate2();
    if (view === "finops") return step >= 5 ? bizWalk(step) : step >= 2 ? finWalk(step) : g1 ? finGate1() : finGate2();
    return step >= 2 ? bizWalk(step) : g1 ? bizGate1() : bizGate2();
  }
  function renderStory() {
    const card = $("seatStoryCard");
    if (!card || !res) return;
    const step = stepNow(), g1 = step === 0 && !!res.pilot, gn = gateNow(), g = G.LIST[gn - 1], lead = G.LEADS[g.lead];
    const st = roleStory(step, g1), R0 = ROLE[view], part = R0 ? R0.part[g.n] : "";
    const fk = card.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const fTitle = !!document.activeElement && document.activeElement.id === "seatStoryTitle"; // a redraw keeps the focus on the title
    card.className = `card stcard${R0 ? ` role-${R0.css}` : ""}`;
    const pair = g.n === 3 && res.together, g4 = G.LIST[3];
    const kick = pair ? `Gates 3 and 4 of 6, ${g.name} and ${g4.name.toLowerCase()}` : `Gate ${g.n} of 6, ${g.name}`;
    const leads = pair && g4.lead !== g.lead ? `${lead.name} and ${G.LEADS[g4.lead].name}` : lead.name;
    const sk = (k) => `${view}:${step}:${k}`, openA = whyOpen.has(sk("the answer"));
    const nb = $("seatStoryNeeds"), fNeed = (card.contains(document.activeElement) || nb.contains(document.activeElement)) && document.activeElement.dataset ? document.activeElement.dataset.sneed : null;
    nb.innerHTML = storyNeedCards();
    const allRows = st.rows.slice();
    allRows.splice(Math.max(0, allRows.length - 1), 0, needsRow());
    const rows = allRows.map(([k, v, w, why], i) => {
      const id = `swhy-r${i}`, open = whyOpen.has(sk(k));
      return `<div><dt>${k}</dt><dd>${v}</dd><dd class="stwhy">${whyToggle(id, k, open)}</dd><dd class="whybox" id="${id}"${open ? "" : " hidden"}>${why}${whyMore(w, k)}</dd></div>`;
    }).join("");
    const q = st.q || (g.n === 2 ? "What will each license cost at scale, and what will it return?" : g.n === 5 ? "How many licenses do we hold for the next term?" : pair ? `${g.q.replace(/\?$/, "")}, and at full volume?` : g.q);
    card.innerHTML =
      `<p class="stkick"><span class="tlnum" style="--tc:${lead.css}" aria-hidden="true">${g.n}</span><span>${R0 ? `<b class="stview who-${R0.css}">${R0.name} view</b>${DOT}` : ""}${kick}${step >= 2 ? `, month ${walkOf(step).month}` : ""}${DOT}Led by ${leads}${part ? `${DOT}Your part: ${part.toLowerCase()}` : ""}</span></p>` +
      `<h2 class="stq" id="seatStoryTitle" tabindex="-1">${q}</h2>` +
      `<div class="stanswer ${st.tone}"><p class="stverdict">${st.verdict}</p><p class="stline">${st.line}</p><p class="stwhy">${st.why ? whyToggle("swhy-a", "the answer", openA) : ""}</p></div>` +
      (st.why ? `<div class="whybox whyans" id="swhy-a" role="region" aria-label="Why: the answer"${openA ? "" : " hidden"}>${st.why}${whyMore("decision", "the answer")}</div>` : "") +
      `<dl class="stlist">${rows}</dl>` +
      `<div class="stactions noprint">${g1 ? `<button type="button" class="btn primary" data-spact="sample">Run the pilot: load the sample results</button>`
        : step === 1 ? `${walkButtons(1, true)}<button type="button" class="btn" data-spact="back">Back to gate 1, before the pilot</button>` : walkButtons(step, true)}<button type="button" class="btn" data-sprint>Print one page</button><button type="button" class="btn" data-export>Export to Excel</button><span class="spacer"></span><button type="button" class="btn" data-slevel="full">See the full simulator</button></div>` +
      `<p class="small muted stfoot">${mixName(sel)}: ${planOn() ? "licenses right-sized at each anniversary, " : ""}${S.SEAT_POLICIES[sel].levers.toLowerCase()}. Each answer comes from ${S.RUNS.toLocaleString("en-US")} simulated futures of this rollout${R0 ? ", the same as every other view" : ""}.${step >= 2 ? ` Results to date come from one sample future of the rollout, months 1 to ${walkOf(step).month}, run on ${walkMix()}.` : ""}</p>`;
    if (fk) { const t = [...card.querySelectorAll("button[data-swhyopen]")].find((b) => b.dataset.key === fk); if (t) t.focus({ preventScroll: true }); }
    if (fTitle && $("seatStoryTitle")) $("seatStoryTitle").focus({ preventScroll: true });
    if (fNeed) { const t = nb.querySelector(`button[data-sneed="${fNeed}"]`); if (t) t.focus({ preventScroll: true }); }
  }
  function renderAll() { const be = $("seatBE"); if (be) be.innerHTML = breakEvenText(); gateView.render(); renderDecision(); renderEq(); renderPolicies(); renderNeeds(); renderRoles(); renderNext(); renderTimeline(); if (level === "story") renderStory(); else renderChart(); renderRange(); }
  // two levels: the story and the full simulator
  function setLevel(l, focus) {
    level = l === "story" ? "story" : "full";
    const on = level === "story", lb = $("seatLevelBtn");
    $("seatapp").classList.toggle("lvl-story", on);
    $("seatStory").hidden = !on;
    lb.textContent = on ? "See the full simulator" : "Back to the story";
    lb.dataset.slevel = on ? "full" : "story";
    if (on) { whyDone(); if (res) { renderStory(); renderRange(); } } else if (res) renderChart();
    if (focus) { const t = on ? $("seatStoryTitle") : $("seatTitle"); if (t) t.focus(); }
  }
  let leverView = "";
  function setView(v) {
    view = ["business", "it", "finops"].includes(v) ? v : "business"; keep(VIEWK, view);
    document.querySelectorAll("#seatViews [data-sview]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sview === view)));
    ensureNeeds();
    if (leverView !== view) {
      leverView = view; seatNumTab = view;
      const want = { business: "pilot", it: "control", finops: "rule" }[view];
      document.querySelectorAll("#seatNeeds details.lever").forEach((d) => { d.open = d.id === `sgrp-${want}`; });
    }
    if (res) { renderTimeline(); if (level === "story") renderStory(); }
  }
  // after a jump from the story: the part it lands on stays marked, and a bar leads back to the same answer
  let whyFrom = "";
  function whyLand(el, from, k) {
    document.querySelectorAll("#seatapp .whytarget").forEach((x) => x.classList.remove("whytarget"));
    if (el) el.classList.add("whytarget");
    whyFrom = from;
    $("seatWhyBarT").innerHTML = from ? `The detail behind <b>${esc(from)}</b>: ${WHY_DETAIL[k] || "the detail"}` : `Showing ${WHY_DETAIL[k] || "the detail"}`;
    $("seatWhyBar").hidden = false;
  }
  function whyDone() {
    $("seatWhyBar").hidden = true;
    document.querySelectorAll("#seatapp .whytarget").forEach((x) => x.classList.remove("whytarget"));
  }
  document.addEventListener("click", (e) => {
    if ($("seatapp").hidden) return;
    const lv = e.target.closest("button[data-slevel]");
    if (lv) { setLevel(lv.dataset.slevel, true); return; }
    if (e.target.closest("button[data-sprint]")) { window.print(); return; }
    const vb = e.target.closest("button[data-sview]");
    if (vb) { setView(vb.dataset.sview); return; }
    const t = e.target.closest("button[data-swhyopen]");
    if (t) {
      const box = $(t.dataset.swhyopen), key = t.dataset.key, open = t.getAttribute("aria-expanded") !== "true";
      if (!box) return;
      box.hidden = !open; t.setAttribute("aria-expanded", String(open)); t.setAttribute("aria-label", `${open ? "Hide" : "See"} why: ${key}`); t.textContent = open ? "Hide why" : "See why";
      const k = `${view}:${stepNow()}:${key}`;
      if (open) whyOpen.add(k); else whyOpen.delete(k);
      return;
    }
    const w = e.target.closest("button[data-swalk]");
    if (w) { if (w.dataset.swalk === "jump") walkJump(); else walkTo(+w.dataset.swalk); return; }
    const b = e.target.closest("button[data-swhy]");
    if (!b || !res) return;
    const k = b.dataset.swhy, from = b.dataset.from || "", fromStory = level === "story";
    setLevel("full");
    if (k === "timeline" || k === "dates") { tl2Open = true; renderTimeline(); }
    const el = $(WHY_TO[k]) || $("seatDecision");
    for (let d = el.closest("details"); d; d = d.parentElement ? d.parentElement.closest("details") : null) d.open = true;
    const target = k === "pilotLen" && el ? el.closest("label") || el : el;
    if (fromStory) whyLand(target, from, k);
    window.requestAnimationFrame(() => {
      target.scrollIntoView({ block: "start", behavior: "smooth" });
      (k === "pilotLen" ? el : target).focus({ preventScroll: true });
    });
  });
  $("seatWhyBack").addEventListener("click", () => {
    const from = whyFrom;
    setLevel("story");
    const t = from ? [...document.querySelectorAll("#seatStoryCard button[data-swhyopen]")].find((x) => x.dataset.key === from) : null;
    if (t) { t.scrollIntoView({ block: "center" }); t.focus({ preventScroll: true }); } else if ($("seatStoryTitle")) $("seatStoryTitle").focus();
  });
  $("seatWhyClose").addEventListener("click", whyDone);

  // ---------- setup: scenario choice ----------
  const eqTerm = (sym, name, own) => `<span class="bt${sym.length > 2 ? " word" : ""}" style="--tc:${OWN[own][1]}"><span class="bsym">${sym}</span><span class="bname">${name}</span></span>`;
  const op = (x) => `<span class="bop">${x}</span>`;
  const lab = (sym, name) => `<span class="bt opl"><span class="bsym">${sym}</span><span class="bname">${name}</span></span>`;
  function seatEqIdea() {
    const sum = (sym, name, own) => eqTerm(`\u03A3${sym}`, name, own);
    const total = `<span class="bt total"><span class="bsym">Net value</span><span class="bname">&nbsp;</span></span>`;
    const l0 = total + op("=") + sum("V", "Value of each correct task", "business") + op(MINUS) + sum("M", "Fixing each wrong output", "users") + op(MINUS) + sum("H", "Checking each task", "users") + op(MINUS) + eqTerm("AI spend", "Licenses and credits", "finops");
    const legend = ["business", "it", "users", "finops"].map((k) => `<span><i style="--tc:${OWN[k][1]}"></i>${OWN[k][0]}</span>`).join("");
    return `<p class="eqstep"><b>The idea.</b> Correct tasks earn value. Wrong outputs take time to fix. Checking takes people's time. Licenses and credits are the bill. Net value is what is left.</p>` +
      `<div class="bline" role="img" aria-label="The idea: net value equals the value of every correct task, minus the time to fix every wrong output, minus the time to check every task, minus the licenses and credits.">${l0}</div>` +
      `<p class="ownlegend"><span class="muted">Led by</span>${legend}</p>`;
  }
  function seatEq() {
    const total = `<span class="bt total"><span class="bsym">Net value</span><span class="bname">&nbsp;</span></span>`;
    const l1 = total + op("=") + lab("\u03A3", "weeks, groups") + eqTerm("N", "Tasks", "business") + op("[") + eqTerm("a", "Success rate", "users") + op("\u00B7") + eqTerm("V", "Value of a correct task", "business") + op(MINUS) + lab(`(1 ${MINUS} a)\u00B7`, "share wrong") + eqTerm("M", "Cost of a wrong output", "users") + op(MINUS) + eqTerm("H", "Check time", "users") + op("]") + op(MINUS) + lab("\u03A3", "weeks") + eqTerm("Spend", "AI spend", "finops");
    const l2 = eqTerm("N", "Tasks a week", "business") + op("=") + eqTerm("Licenses", "Live licenses", "it") + op("\u00D7") + eqTerm("active", "Weekly active share", "business") + op("\u00D7") + eqTerm("tasks", "Tasks per active user", "business");
    const l3 = eqTerm("V", "Value of a correct task", "business") + op("=") + eqTerm("W", "Hourly labor cost", "business") + op("\u00D7") + eqTerm("T", "Hours today", "business") + op("\u00D7") + eqTerm("S", "AI share", "business") + op("\u00D7") + eqTerm("r", "Realized share", "business") + op("+") + eqTerm("G", "New value", "business");
    const l4 = eqTerm("Spend", "AI spend each week", "finops") + op("=") + eqTerm("Licenses", "Live licenses", "it") + op("\u00D7") + eqTerm("q", "License price increase", "finops") + op("+") + eqTerm("p", "Price per credit", "finops") + lab("\u00D7 max(0,", "only credits above") + eqTerm("N\u00B7c", "Credits used", "it") + op(MINUS) + eqTerm("U\u2080", "Included credits", "finops") + op(")");
    return `<p class="eqstep"><b>The same equation.</b> People drive the number of tasks, and licenses carry most of the bill. Each group of users is an outcome type.</p>` +
      `<div class="bline" role="img" aria-label="Net value equals, added up over every week and group: tasks times the success rate times the value of a correct task, minus the share wrong times the cost of a wrong output, minus check time. Then minus AI spend.">${l1}</div>` +
      `<div class="bline" role="img" aria-label="Tasks a week equal live licenses times the weekly active share times tasks per active user.">${l2}</div>` +
      `<div class="bline" role="img" aria-label="The value of a correct task equals hourly labor cost times hours today times the AI share times the realized share, plus new value.">${l3}</div>` +
      `<div class="bline" role="img" aria-label="AI spend each week equals live licenses times the license price increase, plus the price per credit times the credits used above the included credits.">${l4}</div>`;
  }
  // ---------- setup: who brings what. The same three deciding roles as the agent; IT is the technical role ----------
  // "Where it lives today" comes from Microsoft Learn, November 2026.
  const SROLES = [
    { id: "business", name: "Business owner", own: "business", q: "Is it worth funding?", terms: [["N", "business"], ["V", "business"]], pick: "I'm the business owner",
      bring: ["The groups of users and their decision dates", "Value of a correct task (V): labor value (wage, time, AI share, realized share) plus new value", "How much people use it (N): weekly active share and tasks per active user", "The release rule, with finance", "Success rate and check time, from end users (a, H)"],
      today: ["V: public wage statistics plus your time studies; before-and-after results for new value", "N: the audit log in Settings, then usage by group (planned)", "a and H: checks on a sample of real outputs, with time logs"] },
    { id: "it", name: "IT", own: "it", q: "Which licenses and limits do we set?", terms: [["Licenses", "it"], ["c", "it"], ["F", "it"]], pick: "I'm in IT",
      bring: ["Licenses for each group", "Credit use: the share of tasks that use credits and the credits per task (c)", "The credit limit for each user and the spare licenses to move, when Control is on", "Other fixed fees (F)"],
      today: ["Seats: your rollout plan, then the license list in the admin console (planned)", "c: the v2 rate card, then monthly credit statements (planned)", "Limits: credit limits in the admin console (planned)"],
    },
    { id: "finops", name: "FinOps for AI lead", own: "finops", q: "What will it cost, and how sure are we?", terms: [["q", "finops"], ["p", "finops"], ["U\u2080", "finops"]], pick: "I'm the FinOps for AI lead",
      bring: ["License price, and what the same users pay today (q)", "The license term and its anniversary", "Price per credit (p) and credits included a month (U\u2080)"],
      today: ["q: your agreement and price list", "p and U\u2080: the credits your plan includes, then top-ups at $10 a credit", "Spend: monthly credit statements (planned)"],
      own2: "You keep the result: AI spend over time, as a range." },
  ];
  const SEAT_REQUEST = [
    "FinOps for AI planning simulator: data request for an IntuigenceAI rollout",
    "Planning workshop on [date]. Bring each number as low, likely and high, with its source. A best guess with a range is fine.",
    "",
    "Business owner",
    "- The groups of users and each group's decision date.",
    "- Value of a correct task (V): hourly labor cost with benefits (W), minutes per task today (T), the AI share of the task (S), the plan for freed time (r) and new value per task (G). Today: public wage statistics plus your time studies; before-and-after results for new value.",
    "- How much people use it (N): weekly active share and tasks per active user a week. Today: the audit log in Settings, then usage by group (planned).",
    "- The release rule, with finance: the weekly active share and time saved each next group needs, and for how many weeks in a row.",
    "",
    "IT",
    "- Licenses for each group. Today: your rollout plan, then the license list in the admin console (planned).",
    "- Credit use (c): the share of tasks that use credits and the credits per task. Today: the v2 rate card, then monthly credit statements (planned).",
    "- Other fixed fees a month (F). Today: your invoices and agreement.",
    "- Control settings: the monthly credit limit for each user, the share of blocked work approved on request, the share of spare licenses to move each month and the admin time it takes. Today: credit limits in the admin console (planned).",
    "",
    "End users",
    "- Success rate (a): the share of outputs that are right, from checks on a sample of real outputs.",
    "- Check minutes per task (H) and the extra minutes a wrong output costs (M), from time logs.",
    "",
    "FinOps for AI lead",
    "- License price a month and what the same users pay today (q). Today: your agreement and price list.",
    "- The license term and the license anniversary.",
    "- Price per credit (p) and credits included a month for all users (U0). Today: the credits your plan includes, then top-ups at $10 a credit.",
  ].join("\n");
  const sroleCard = (r) => `<div class="rolecard" data-srole="${r.id}" style="--tc:${OWN[r.own][1]}">` +
    `<div><h3>${r.name}</h3><p class="q">${r.q}</p></div><p class="rterms">${r.terms.map(([s, o]) => `<span class="tk" style="--tc:${OWN[o][1]}">${s}</span>`).join("")}</p>` +
    `<details class="rdet"><summary>What you bring</summary><div><p class="lbl">You bring</p><ul>${r.bring.map((x) => `<li>${x}</li>`).join("")}</ul></div>` +
    `<div><p class="lbl">Where it lives today</p><ul>${r.today.map((x) => `<li>${x}</li>`).join("")}</ul></div></details>` + (r.own2 ? `<p class="small strong">${r.own2}</p>` : "") +
    `<button type="button" class="btn pick" aria-pressed="false">${r.pick}</button></div>`;
  // What each role gets in "Who are you?": the question its story asks at each gate. Keep in step with the stories.
  const SROLE_QS = {
    business: ["Is it worth testing, and what must the pilot prove?", "What will each license cost at scale, and what will it return?", "Is the proof holding in real use?",
      "Does it hold at full volume, with spend under control?", "How many licenses do we hold for the next term?", "Keep, resize, switch or stop?"],
    it: ["What must the pilot measure, and can it read adoption?", "Which credit limit do we set, and are licenses ready to assign?", "Is the next group ready to go live?",
      "Does it hold at full volume, with credits under control?", "Which licenses can we reclaim at the anniversary?", "Which licenses can we reclaim at the renewal?"],
    finops: ["What will year 1 cost, and how much pays for idle licenses?", "Which forecast and guardrails do you approve?", "Is spend tracking the forecast?",
      "Does spend hold at full volume?", "How many licenses do we hold for the next term?", "Keep, resize, switch or stop?"],
  };
  // the picked role is the view the rollout opens on
  function paintSeatRoles() {
    document.querySelectorAll("#seatRoles .rolecard").forEach((c) => { const on = c.dataset.srole === view; c.classList.toggle("on", on); c.querySelector(".pick").setAttribute("aria-pressed", String(on)); });
    const r = SROLES.find((x) => x.id === view) || SROLES[0], host = $("seatRoleGets");
    if (!host) return;
    host.style.setProperty("--tc", OWN[r.own][1]);
    if (host.dataset.role !== r.id) { host.innerHTML = G.roleGets(r.name, r.own, SROLE_QS[r.id]); host.dataset.role = r.id; }
  }
  function copySeatRequest() {
    const done = (ok) => {
      $("seatCopyMsg").textContent = ok ? "Copied. Paste it into an email or a chat." : "Copying was blocked, so here is the list.";
      if (!ok) { $("seatReqText").textContent = SEAT_REQUEST; $("seatReqText").hidden = false; }
    };
    const fallback = () => {
      try {
        const ta = document.createElement("textarea"); ta.value = SEAT_REQUEST; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); done(ok);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SEAT_REQUEST).then(() => done(true), fallback); else fallback();
  }
  const SETUP_STEPS = () => Array.from(document.querySelectorAll("#setup .sstep:not(.scen):not(.seatstep)"));
  function paintScen() {
    document.querySelectorAll("#setup [data-scenario]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.scenario === scen)));
    for (const s of SETUP_STEPS()) s.hidden = scen === "seats";
    $("seatSetup").hidden = scen !== "seats";
    $("seatHow").hidden = scen !== "seats";
    // How it works shows the picked scenario
    for (const [id, on] of [["howAgent", scen !== "seats"], ["howNeedsAgent", scen !== "seats"], ["howNeedsSeats", scen === "seats"], ["obsBridgeAgent", scen !== "seats"], ["obsBridgeSeats", scen === "seats"]]) { const el = $(id); if (el) el.hidden = !on; }
    if ($("howGo")) $("howGo").textContent = scen === "seats" ? "Open the rollout simulator" : "Open the simulator";
    paintSeatRoles();
    const lede = document.querySelector("#setup .lede");
    if (lede) { if (!lede.dataset.agentText) lede.dataset.agentText = lede.textContent; lede.textContent = scen === "seats" ? "Make two choices, and the simulator answers it one gate at a time: the licenses to buy now, what the rollout is likely worth over 36 months and the chance of losing money. It works this out from one equation, your numbers and 2,000 possible futures." : lede.dataset.agentText; }
    $("skipSetup").textContent = scen === "seats" ? "Skip to the rollout simulator" : $("skipSetup").dataset.agentText || $("skipSetup").textContent;
    if (window.SetupKick) window.SetupKick();
  }
  const headerText = () => document.querySelector(".top .sample");
  let agentHeader = "";
  const seatHeader = () => { const h = headerText(); if (h && h.textContent !== "Sample rollout with illustrative numbers") { agentHeader = h.textContent; h.textContent = "Sample rollout with illustrative numbers"; } };
  function showSeats(focus) {
    window.SeatOpened = true; // the setup page now offers a way back without the choices
    $("setup").hidden = true; $("app").hidden = true; $("seatapp").hidden = false; $("openSetup").hidden = false; $("seatNumbers").hidden = true; $("seatOpenNumbers").hidden = false;
    for (const id of ["numbers", "openNumbers"]) { const el = document.getElementById(id); if (el) el.hidden = true; }
    seatHeader();
    try { history.replaceState(null, "", "#seats"); } catch (e) { /* sandboxed viewer */ }
    window.scrollTo(0, 0);
    setLevel(level); setView(view);
    if (!res) { paintInputs(); run(); } else if (level === "full") renderChart();
    if (focus) { const t = level === "story" ? $("seatStoryTitle") : $("seatTitle"); if (t) t.focus(); }
    if (pendS) seatRunPending();
  }
  function hideSeats() {
    $("seatapp").hidden = true; $("seatNumbers").hidden = true; $("seatOpenNumbers").hidden = true;
    const h = headerText(); if (h && agentHeader) h.textContent = agentHeader;
  }
  function pick(s) { scen = s; keep(SCEN, s); paintScen(); }
  function setSeatNumTab(t) {
    seatNumTab = SNUM_TABS.includes(t) ? t : "business";
    for (const x of SNUM_TABS) { const b = $(`snumt-${x}`), pn = $(`snump-${x}`); b.setAttribute("aria-selected", String(x === seatNumTab)); b.tabIndex = x === seatNumTab ? 0 : -1; pn.hidden = x !== seatNumTab; }
  }
  function showSeatNumbers(t, focus) {
    $("setup").hidden = true; $("app").hidden = true; $("seatapp").hidden = true; $("seatNumbers").hidden = false; $("openSetup").hidden = false;
    for (const id of ["numbers", "openNumbers", "seatOpenNumbers"]) { const el = document.getElementById(id); if (el) el.hidden = true; }
    setSeatNumTab(t || seatNumTab);
    paintSeatNumbers();
    try { history.replaceState(null, "", "#seatnumbers"); } catch (e) { /* sandboxed viewer */ }
    window.scrollTo(0, 0);
    if (focus) $("seatNumTitle").focus();
  }
  function seatRunPending() {
    const items = seatPendItems();
    if (!items.length) { pendS = null; paintSeatNumbers(); return; }
    inp = pendS; pendS = null;
    paintInputs(); saveInp(); $("seatReset").disabled = false;
    run(items.length === 1 ? `Updated: ${items[0].name}` : `Your numbers: ${items.length} changes`, items.length === 1 ? "" : `${items.map((x) => x.name).join(", ")}.`);
  }

  // ---------- wiring ----------
  $("seatSetupEq").innerHTML = seatEq();
  $("seatSetupIdea").innerHTML = seatEqIdea();
  $("seatGatesSetup").innerHTML = G.tiles(seatTiles());
  $("howNeedsSeats").innerHTML = G.howNeeds(NEEDS, "s");
  $("seatRoles").innerHTML = SROLES.map(sroleCard).join("");
  $("seatRoles").addEventListener("click", (e) => { const c = e.target.closest(".rolecard"); if (!c) return; view = c.dataset.srole; keep(VIEWK, view); paintSeatRoles(); });
  $("seatCopyReq").addEventListener("click", copySeatRequest);
  $("skipSetup").dataset.agentText = $("skipSetup").textContent;
  document.querySelectorAll("#setup [data-scenario]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.scenario)));
  $("setup").addEventListener("click", (e) => {
    const b = e.target.closest("#skipSetup");
    if (b && scen === "seats") { e.stopPropagation(); e.preventDefault(); showSeats(true); }
  }, true);
  $("openSeats").addEventListener("click", () => showSeats(true));
  for (const id of ["openSim", "backSim", "openSetup"]) $(id).addEventListener("click", () => { if (id !== "openSetup" || !$("seatapp").hidden || !$("seatNumbers").hidden) hideSeats(); if (id === "openSetup") paintScen(); });
  window.addEventListener("hashchange", () => {
    const h = location.hash.slice(1);
    if (h === "seats") { if ($("seatapp").hidden) showSeats(true); }
    else if (h === "seatnumbers") { if ($("seatNumbers").hidden) showSeatNumbers(null, true); }
    else if (!$("seatapp").hidden || !$("seatNumbers").hidden) hideSeats();
  });
  // a lever or a date changes now and reruns; a number on Your numbers waits in a copy of the plan
  function onSeatChange(e, hold) {
    if (inp.hist) return;
    const o = hold ? pendObj() : inp;
    const sp = e.target.closest("input[data-sp]");
    const el = sp || e.target.closest("input[data-k]");
    if (!el) return;
    const ok = sp ? readSpread(sp, o) : readInput(el, o);
    // repaint once the focus has moved on, so Tab and Enter keep their place
    window.setTimeout(hold ? paintSeatNumbers : paintInputs, 0);
    if (!hold && ok) changed();
  }
  function onSeatClick(e, hold) {
    if (inp.hist) return;
    const t = e.target.closest("[data-pricing]"), b = e.target.closest("[data-sopt]");
    if (!t && !b) return;
    const o = hold ? pendObj() : inp;
    if (t) { const pz = S.SEAT_PRICING[t.dataset.pricing]; if (pz) for (const f of PRICE_KEYS) o[f] = pz[f]; o.term = "annual"; }
    else {
      const v = b.dataset.v;
      if (b.dataset.sopt === "release") { o.ruleOn = v !== "dates"; o.releaseAt = v === "proof" ? "proof" : "date"; }
      else if (b.dataset.sopt === "termMonths") o.termMonths = +v;
      else if (b.dataset.sopt === "renew") o.renewRule = v;
      else if (b.dataset.sopt === "learn") o.learnGroups = v === "on";
      else if (b.dataset.sopt === "spreadReset") delete o.spreads;
    }
    if (hold) paintSeatNumbers(); else { paintInputs(); changed(); }
  }
  for (const id of ["seatNeeds", "seatTl2"]) { $(id).addEventListener("change", (e) => onSeatChange(e, false)); $(id).addEventListener("click", (e) => onSeatClick(e, false)); }
  $("seatNumbers").addEventListener("change", (e) => onSeatChange(e, true));
  $("seatNumbers").addEventListener("click", (e) => {
    const n = e.target.closest("button[data-snum]");
    if (n) { if (n.dataset.snum === "run") seatRunPending(); else { pendS = null; paintSeatNumbers(); } return; }
    const tb = e.target.closest("button[role=tab]");
    if (tb) { setSeatNumTab(tb.id.slice(6)); return; }
    onSeatClick(e, true);
  });
  $("seatNumbers").querySelector(".numtabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = SNUM_TABS.indexOf(seatNumTab), n = SNUM_TABS[(i + (e.key === "ArrowRight" ? 1 : SNUM_TABS.length - 1)) % SNUM_TABS.length];
    setSeatNumTab(n); $(`snumt-${n}`).focus(); e.preventDefault();
  });
  $("seatNumBack").addEventListener("click", () => showSeats(true));
  $("seatOpenNumbers").addEventListener("click", () => showSeatNumbers(null, true));
  $("seatPolicies").addEventListener("click", (e) => { const b = e.target.closest("[data-spol]"); if (!b) return; sel = +b.dataset.spol; logStep(stepNow(), res); renderAll(); $("seatAnnounce").textContent = `${mixName(sel)} selected.`; });
  // a need switch, in the inputs or in the story: Control or Optimize on or off. Every mix is already run, so nothing reruns.
  $("seatapp").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-sneed]");
    if (b) {
      if (!res || busy) return;
      const bit = Number(b.dataset.sneed);
      // Plan changes the inputs, so the rollout reruns; Control and Optimize pick another set that has already run
      if (bit === 4) { inp = { ...inp, plan: !planOn() }; saveInp(); $("seatReset").disabled = false; run(`Plan ${planOn() ? "on" : "off"}`); return; }
      sel ^= bit; logStep(stepNow(), res); renderAll();
      $("seatAnnounce").textContent = `${bit === 1 ? "Control" : "Optimize"} ${onBit(bit) ? "on" : "off"}. ${mixName(sel)}: likely net value ${money(res.policies[sel].net.p50)}, chance of losing money ${odds(res.policies[sel].lossChance)}.`;
      return;
    }
    const o = e.target.closest("button[data-snumopen]");
    if (o) { showSeatNumbers(o.dataset.snumopen || null, true); return; }
    const so = e.target.closest("button[data-sopen]");
    if (so) {
      tl2Open = true;
      if (res) renderTimeline(); else { ensureTl2(); $("seatTl2det").open = true; }
      const h = $("seatDates"), f = $("seatTl2grid").querySelector("input:not([disabled]), button:not([disabled])");
      if (h) h.scrollIntoView({ block: "start", behavior: "smooth" });
      window.setTimeout(() => (f || h).focus({ preventScroll: true }), 350);
    }
  });
  $("seatChartMode").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (!b) return; mode = b.dataset.mode; renderChart(); });
  $("seatPilot").addEventListener("click", () => loadPilot(!(inp.pilotResults || inp.hist)));
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-spact]");
    if (!b || !res || busy) return;
    if (b.dataset.spact === "sample") loadPilot(true); else if (b.dataset.spact === "back") loadPilot(false);
  });
  $("seatReset").addEventListener("click", () => { inp = fresh(); saveInp(); $("seatReset").disabled = true; walkLog.length = 0; paintInputs(); run("Back to the sample rollout"); });
  $("seatReset").disabled = !load(STORE);
  let lastW = 0;
  window.addEventListener("resize", () => { if (!res || $("seatapp").hidden || level === "story") return; const w = Math.floor($("seatChart").clientWidth); if (Math.abs(w - lastW) > 8) { lastW = w; renderChart(); } });
  // ---------- the page list: open any page of the rollout ----------
  const SNAV_PART = { decision: "seatDecision", levers: "seatLeversH", gatebar: "seatGatebar", equation: "seatEqCard", policies: "seatPolCard", groups: "seatRolesCard", chart: "seatChartCard", next: "seatNextCard" };
  function navLand(el) {
    if (!el) return;
    if (!el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
    window.requestAnimationFrame(() => {
      el.scrollIntoView({ block: "start" });
      el.focus({ preventScroll: true });
      el.classList.remove("whyflash"); void el.offsetWidth; el.classList.add("whyflash");
    });
  }
  function exportRows() {
    if (!res) return null;
    const P = res.policies, step = stepNow(), g = G.LIST[gateNow() - 1], card = $("seatStoryCard");
    const q = (sel) => { const e = card && card.querySelector(sel); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
    const r0 = (x) => Math.round(x), pc = (x) => +(x * 100).toFixed(1), led = (own) => (OWN[own] ? OWN[own][0] : "");
    const name = ($("seatTitle") || {}).textContent || "IntuigenceAI rollout at one plant";
    const R = (inp.roles || []).filter((ro) => ro && ro.seats > 0);
    const rows = [
      ["FinOps for AI Planning Simulator: export"],
      ["Plan", name], ["Scenario", "An IntuigenceAI rollout at one plant"], ["Exported", new Date().toLocaleString("en-US")],
      ["Where the plan is", `Gate ${g.n} of 6, ${g.name}${step >= 2 ? `, month ${walkOf(step).month}` : ""}`],
      ["Plan", planOn() ? "On" : "Off"], ["Control and Optimize", mixName(sel)], ["Futures simulated", S.RUNS],
      ["How to read it", "US dollars over 36 months unless a row says otherwise. Likely is the middle future. Low end: 10 in 100 futures do worse. High end: 10 in 100 do better."],
      [], ["The answer at this gate"], ["Question", q("#seatStoryTitle")], ["Answer", q(".stverdict")], ["Why", q(".stline")],
      [], ["Results by mix"],
      ["Mix", "Likely net value", "Low end", "High end", "Chance of a loss, %", "Idle share of the license bill, %", "Intui Credits, likely", "Spare licenses reused, average"],
      ...P.map((p, k) => [mixName(k), r0(p.net.p50), r0(p.net.p10), r0(p.net.p90), pc(p.lossChance), pc(p.idleShare), p.credit ? r0(p.credit.p50) : "", Number.isFinite(p.reusedMean) ? r0(p.reusedMean) : ""]),
      [], ["Settings"], ["Number", "Value", "Led by"],
      ...[...BILL, ...CTL, ...RULE, ...OPT, ...PILOTF].map(([k, label, kind, own]) => [label, shown(kind, inp[k]), led(own)]),
      [], ["Groups"], ["Number", ...R.map((ro) => ro.name), "Led by"],
      ...ROLEF.filter(([k]) => k !== "name").map(([k, label, kind, own]) => [label, ...R.map((ro) => shown(kind, ro[k])), led(own)]),
      [], [`Month by month, ${mixName(sel)}`], ["Month", "Net to date low", "Net to date likely", "Net to date high", "Licenses held, likely", "Weekly active users, likely"],
      ...P[sel].months.map((m, i) => [i + 1, r0(m.cum.p10), r0(m.cum.p50), r0(m.cum.p90), r0(m.seats), r0(m.active)]),
    ];
    return { name, rows };
  }
  window.SeatNav = {
    exportRows,
    leave() { if (!$("seatapp").hidden || !$("seatNumbers").hidden) hideSeats(); },
    pick(s) { pick(s); },
    open(v, lvl, part) {
      pick("seats"); showSeats(false);
      if (v && v !== view) setView(v);
      setLevel(lvl === "full" ? "full" : "story", !part);
      // before the first run ends the story has no title yet, so the page title takes the focus
      if (!part) { if (!res || !document.activeElement || document.activeElement === document.body || document.activeElement.id === "menuBtn") { const t = $("seatTitle"); if (t) t.focus(); } return; }
      if (part === "timeline") { tl2Open = true; if (res) renderTimeline(); else ensureTl2(); navLand($("seatTl2")); return; }
      if (part === "sources") { const d = document.querySelector(".seatsrc details"); d.open = true; navLand(d.querySelector("summary")); return; }
      navLand($(SNAV_PART[part]));
    },
    numbers(t) { pick("seats"); seatHeader(); showSeatNumbers(t, true); },
    // the guided tour: it starts over on the sample rollout with Plan only
    tour: {
      ready: () => !!res && !busy,
      step: () => stepNow(),
      dirty: () => !$("seatReset").disabled,
      reset() {
        pick("seats"); showSeats(false); setView("business"); setLevel("story", false);
        inp = fresh(); sel = 0; saveInp(); $("seatReset").disabled = true; walkLog.length = 0; paintInputs();
        run("Tour: started over on the sample rollout");
      },
      pilot() { loadPilot(true); },
      back() { loadPilot(false); },
      plain() {
        if (sel === 0 && planOn()) return;
        const rerun = !planOn(); sel = 0;
        if (rerun) { inp = { ...inp, plan: true }; saveInp(); run("Tour: back to Plan only"); } else { logStep(stepNow(), res); renderAll(); }
      },
    },
  };
  paintScen();
  if ((window.__h0 || "") === "#seats" || (window.__h0 || "") === "#seatnumbers") { scen = "seats"; paintScen(); showSeats(false); }
})();
