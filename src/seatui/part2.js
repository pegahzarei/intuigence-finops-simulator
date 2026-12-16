
  // ---------- the full simulator: header, decision box, equation, policy sets, groups, chart ----------
  function paintHead() {
    const pl = res && res.pilot ? res.pilot.plan : null, step = stepNow();
    if (step === 0) $("seatSub").innerHTML = `Gate 1 of 6, Pilot: fund ${aWeeks(pl ? pl.weeks : inp.pilotWeeks)} pilot with ${whole(pl ? pl.seats : inp.pilotSeats)} licenses${DOT}then licenses plus Intui Credits over 36 months`;
    else if (step === 1) $("seatSub").innerHTML = `Gate 2 of 6, Production: buy licenses for group 1${DOT}licenses plus Intui Credits${DOT}36 months`;
    else { const W = walkOf(step), g = G.LIST[W.gate - 1]; $("seatSub").innerHTML = `${W.pair ? "Gates 3 and 4 of 6, Expand and scale" : `Gate ${g.n} of 6, ${g.name}`}: month ${W.month}${DOT}results to date from the sample`; }
    $("seatPilot").setAttribute("aria-checked", inp.pilotResults ? "true" : "false");
  }
  function renderPilotDecision() {
    const pp = pilotOf(), pl = res.pilot.plan, b = pp.bar, st = pp.straight, fi = pp.first, r0 = res.roles[0];
    const bars = [], mz = measOf() || {};
    if (mz.A && b.A !== null && b.A > 0 && b.A < 0.95) bars.push(`<li><span>Weekly active share in ${esc(r0.name)} <b>${pct1(b.A)}</b> or more, read against the ramp the pilot measures (plan ${pctText(b.planA)})</span><span class="who who-business">Business</span></li>`);
    else if (mz.A && b.A !== null && b.A >= 0.95) bars.push(`<li><span>No active share gets there with the other terms at the plan</span><span class="who who-business">Business</span></li>`);
    if (mz.r && b.V !== null && b.V > 0) bars.push(`<li><span>Value of a correct task <b>${dollars(b.V)}</b> or more, from time saved against the baseline (plan ${dollars(b.planV)})</span><span class="who who-business">Business</span></li>`);
    if (mz.a && b.a !== null && b.a > 0 && b.a < 0.99) bars.push(`<li><span>Success rate <b>${pct1(b.a)}</b> or more (plan ${pctText(b.planSuccess)})</span><span class="who who-users">End users</span></li>`);
    const also = [["N", "tasks per active user"], ["H", "check time"], ["M", "misses"], ["cw", "Intui Credits per task"]].filter(([k]) => mz[k]).map(([, t]) => t);
    if (also.length) bars.push(`<li><span>${cap(listText(also))} ${also.length > 1 ? "are" : "is"} measured too</span><span class="who who-it">IT</span><span class="who who-users">End users</span></li>`);
    if (unread().length) bars.push(`<li><span>Too short to read ${listText(unread())}: ${unread().length > 1 ? "they keep" : "it keeps"} the plan's range</span><span class="who who-business">Business</span></li>`);
    $("seatDecision").innerHTML =
      `<div class="dhead"><h2>The decision at gate 1, Pilot: test with a pilot group before committing licenses</h2><p class="small muted">With <b>${mixName(sel)}</b>${DOT}the pilot runs in each of ${S.RUNS.toLocaleString("en-US")} simulated futures, then the rollout for 36 months</p></div>` +
      `<div class="cells">` +
      `<div class="cell"><p class="muted">This round: the pilot</p><p class="big num">Up to ${ends(pp.spend.p90)}</p><p class="small">Likely ${money(pp.spend.p50)}${DOT}${pl.weeks} weeks${DOT}${whole(pl.seats)} licenses from ${esc(r0.name)}</p></div>` +
      `<div class="cell"><p class="muted">Gate 2 goes ahead</p><p class="big num">${per100(pp.passChance)}</p><p class="small">futures, where the rollout re-forecast at the pilot's numbers stays at $0 or more</p></div>` +
      `<div class="cell"><p class="muted">Net value, pilot first</p><p class="big num">${ends(fi.net.p10)} to ${ends(fi.net.p90)}</p><p class="small">Likely ${money(fi.net.p50)} over the pilot and 36 months${DOT}committing licenses straight away: <span style="white-space:nowrap">${ends(st.net.p10)} to ${ends(st.net.p90)}</span>, likely ${money(st.net.p50)}</p></div>` +
      `<div class="cell" id="seatLossCell" tabindex="-1"><p class="muted">Chance of losing over ${money(pp.lossLine)}</p><p class="big num">${oddsCap(fi.bigLoss)}</p><p class="small">About what the pilot costs${DOT}straight to committing seats: <span style="white-space:nowrap">${odds(st.bigLoss)}</span></p></div>` +
      `</div><div class="truths" id="seatTruths" tabindex="-1"><h3>What the pilot has to show for gate 2</h3><ul>${bars.join("")}</ul></div>` +
      `<p class="small muted">One term at a time, the others at the plan. Together they make one test: the rollout, re-forecast at the pilot's numbers, stays at $0 or more. ${inp.learnGroups !== false ? "The pilot's read on use carries to groups 2 and 3." : "Groups 2 and 3 stay at their plan, whatever the pilot reads."} At the plan's numbers the re-forecast comes to ${money(b.fcst, 2)}.</p>` +
      seatValueHTML(pp) + seatTestsHTML() +
      `<div class="pilotact noprint"><button type="button" class="btn primary" data-spact="sample">Run the pilot: load the sample results</button><span class="small muted">Measured use moves the rollout to gate 2.</span></div>`;
  }
  // ---------- what the pilot buys: less risk of loss, and a sharper forecast ----------
  // Less risk of loss works like insurance: the pilot and going live later are paid in every future, and losses
  // avoided pay out only where the rollout was wrong. A sharper forecast: the plan's guesses replaced by measured
  // numbers, so the ranges you commit to narrow. The preview is gate 2 as it would look if the pilot read the plan's
  // own numbers; a reading above or below the plan moves each range at about the same width, so only widths show.
  const signed = (x) => (x >= 0 ? "+" : MINUS) + money(Math.abs(x));
  // what the pilot reads: a term it cannot read more closely than the plan's range keeps that range
  const measOf = () => { const pp = pilotOf(); return pp && pp.sharp ? pp.sharp.err.meas : null; };
  const UNREAD = [["A", "weekly active use"], ["half", "how fast people start"], ["N", "tasks per active user"], ["r", "the value of a correct task"], ["a", "the success rate"], ["M", "the cost of a wrong output"], ["H", "check time"], ["cw", "credits per task"]];
  const unread = () => { const m = measOf(); return m ? UNREAD.filter(([k]) => !m[k]).map(([, t]) => t) : []; };
  const listText = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs.join(""));
  // the shortest pilot, at these licenses, that reads a term
  const weeksToRead = (k) => { for (let w = S.PILOT_MIN_WEEKS; w <= S.PILOT_MAX_WEEKS; w++) if (S.seatPilotErrOf({ ...inp, pilotResults: null, pilotMeas: null, pilotWeeks: w }).meas[k]) return w; return null; };
  const narText = (n) => (n >= 0.005 ? `${Math.round(n * 100)}% narrower` : n <= -0.005 ? `${Math.round(-n * 100)}% wider` : "About the same");
  const spanOf = (r) => r.p90 - r.p10, narrowOf = (b, a) => (spanOf(b) > 0 ? 1 - spanOf(a) / spanOf(b) : 0);
  const seatBuysText = (pp) => `It stops the rollout in ${per100(pp.stopChance)} futures, after about ${money(pp.spend.p50)}. Of the futures that would lose money straight away, it stops ${per100(pp.caught)}. Of those that would make money, it stops ${per100(pp.wrongStop)}. Rollouts that pass still lose money in ${per100(pp.passLoss)} futures.`;
  function seatCoverTable(pp) {
    const c = pp.cover, pl = res.pilot.plan;
    const row = (n, note, v, strong) => `<tr${strong ? ' style="background:var(--tint)"' : ""}><th scope="row" style="font-weight:${strong ? 600 : 500}">${n}${note ? `<br><span class="small muted" style="font-weight:400">${note}</span>` : ""}</th><td class="num${strong ? " strong" : ""}">${signed(c[v])}</td></tr>`;
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl wrap1"><thead><tr><th scope="col">On average, per future</th><th scope="col" class="num">Net value</th></tr></thead><tbody>` +
      row("The pilot", "Support, measurement, pilot licenses and credits, less the value of its tasks. Paid in every future", "pilot") +
      row(`Going live ${wkN(pl.weeks)} later`, "Rollout weeks pushed past month 36. Paid in every future that goes ahead", "wait") +
      row("Losses avoided", "Rollouts the pilot stops that would have lost money", "avoided") +
      row("Value given up", "Rollouts the pilot stops that would have made money", "givenUp") +
      row("Pilot first, against buying licenses straight away", "", "total", true) + `</tbody></table></div>`;
  }
  function seatCoverNote(pp) {
    const fi = pp.first.net, st = pp.straight.net;
    return `The pilot and going live later are paid in every future, like a premium. Losses avoided pay out only where the rollout was wrong. ` +
      (fi.p10 > st.p10 ? `So the likely value can fall while the low end rises: 10 in 100 futures ${lowTxt(fi.p10)} pilot first. Buying licenses straight away, they ${lowTxt(st.p10)}.`
        : "Here the low end does not rise, so the pilot buys little cover. What it buys is a sharper forecast.");
  }
  function seatSharpRows() {
    const sh = pilotOf().sharp, b = sh.before, a = sh.after, mr = (r) => `${ends(r.p10)} to ${ends(r.p90)}`;
    return [
      { key: "per", name: `Each task in ${esc(res.roles[0].name)} nets`, today: `${dollars(b.perOut.p10)} to ${dollars(b.perOut.p90)}`, wide: dollars(spanOf(a.perOut)), n: narrowOf(b.perOut, a.perOut) },
      { key: "m12", name: "Net value by month 12", today: mr(b.by12), wide: money(spanOf(a.by12)), n: narrowOf(b.by12, a.by12) },
      { key: "m24", name: "Net value by month 24", today: mr(b.by24), wide: money(spanOf(a.by24)), n: narrowOf(b.by24, a.by24) },
      { key: "net", name: "Net value over 36 months", today: mr(b.net), wide: money(spanOf(a.net)), n: narrowOf(b.net, a.net) },
      { key: "y1", name: "Year-1 spend", today: mr(b.y1), wide: money(spanOf(a.y1)), n: narrowOf(b.y1, a.y1) },
    ];
  }
  function seatSharpTable(rows = seatSharpRows()) {
    return `<div class="tablewrap" style="max-height:none"><table class="tight rtbl wrap1"><thead><tr><th scope="col">What you forecast</th><th scope="col" class="num">Today, 80 in 100 futures</th><th scope="col" class="num">After the pilot</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><th scope="row" style="font-weight:500">${r.name}</th><td class="num">${r.today}</td><td class="num"><b>${narText(r.n)}</b><br><span class="small muted">${r.wide} wide</span></td></tr>`).join("") + `</tbody></table></div>`;
  }
  function seatSharpNote(rows = seatSharpRows()) {
    const sh = pilotOf().sharp, per = rows.find((r) => r.key === "per"), top = rows.reduce((m, r) => (r.n > m.n ? r : m), rows[0]);
    return `After the pilot: the range gate 2 would show if the pilot reads your plan's numbers. A reading above or below the plan moves each range, at about the same width.` +
      (top.key === "m12" || top.key === "m24" ? ` ${top.name} narrows most, because the pilot reads how many people use it, how much, and how fast they start.` : "") +
      (per.n < 0.15 ? ` Each task narrows less: a time study within ${pm(sh.err.V)} is about as wide as the plan's own range for value. A tighter study narrows it more.` : "");
  }
  function seatValueHTML(pp) {
    return `<h3 class="mt" id="seatPilotBuys" tabindex="-1">What the pilot buys</h3><div class="buys">` +
      `<div class="buy"><h4>Less risk of loss</h4><p class="small">${seatBuysText(pp)}</p>${seatCoverTable(pp)}<p class="small muted">${seatCoverNote(pp)}</p></div>` +
      `<div class="buy"><h4>A sharper forecast</h4><p class="small">The pilot replaces the plan's guesses with measured numbers, so you commit to how much value comes, and when, from narrower ranges.</p>${seatSharpTable()}<p class="small muted">${seatSharpNote()}</p></div></div>`;
  }
  // What the pilot tests: one row per number, the plan's range, the range after the pilot (read at the plan's numbers),
  // how the pilot measures it, and the first point that tests it if licenses are bought straight away. Until then the
  // plan's number runs as if it were true, with group 1's licenses held to the anniversary.
  function seatTestRows() {
    const sh = pilotOf().sharp, b = sh.before.terms, a = sh.after.terms, e = sh.err, r0 = res.roles[0], R = res.roles, d3 = res.dates[0], W = r0.W > 0 ? r0.W : 1;
    const pc = (r) => `${pctText(r.p10)} to ${pctText(r.p90)}`, pc1 = (r) => `${pct1(r.p10)} to ${pct1(r.p90)}`, usd = (r) => `${dollars(r.p10)} to ${dollars(r.p90)}`;
    const n1 = (r, u = "") => `${r.p10.toFixed(1)} to ${r.p90.toFixed(1)}${u}`, mins = (r) => n1({ p10: r.p10 * 60 / W, p90: r.p90 * 60 / W }, " minutes");
    const g3 = R.length > 1 ? `Gate 3, month ${d3}` : null, off = !res.ruleOn;
    const use = (t) => (!g3 ? "No later group: no gate tests it" : off ? "No gate: groups go live on their dates" : `${g3}: ${t}`);
    const noGate = !g3 ? "No later group: no gate tests it" : off ? "No gate: groups go live on their dates" : "No gate tests it: your release rule reads use only";
    const rows = [
      { name: `Weekly active share, ${esc(r0.name)}`, who: "Business", today: pc(b.A), after: pc(a.A), how: `The usage reports: the share of ${whole(e.seats)} pilot people active in weeks ${e.weeks - e.live + 1} to ${e.weeks}, read against the ramp`, later: use(`your release rule, ${pctText(inp.ruleActive)} weekly active`) },
      { name: "Weeks to half adoption", who: "Business", today: n1(b.half, " weeks"), after: n1(a.half, " weeks"), how: "The weekly curve: within half a week once use levels off, 4 weeks past half", later: use("a slow start holds your release rule") },
      { name: "Tasks per active user a week", who: "Business", today: n1(b.N), after: n1(a.N), how: "The usage reports, across the pilot's active people", later: use(`your release rule, time saved ${pctText(inp.ruleTime)} of plan`) },
      { name: "Success rate", who: "End users", today: pc1(b.a), after: pc1(a.a), how: `${whole(e.checks)} users' checks on real work`, later: noGate },
      { name: "Value of a correct task", who: "Business", today: usd(b.V), after: usd(a.V), how: `A time study against the baseline, within ${pm(e.V)}`, later: noGate },
      { name: "Extra minutes per wrong output", who: "End users", today: mins(b.M), after: mins(a.M), how: `Users log the time to recover, within ${pm(e.M)}`, later: noGate },
      { name: "Check minutes per task", who: "End users", today: mins(b.H), after: mins(a.H), how: `The same time study, within ${pm(e.H)}`, later: noGate },
      { name: "Credits per task", who: "IT", today: `${whole(b.cw.p10)} to ${whole(b.cw.p90)}`, after: `${whole(a.cw.p10)} to ${whole(a.cw.p90)}`, how: "Billing, by task", later: "Month 1, on the first bill" },
    ];
    const keyOf = ["A", "half", "N", "a", "r", "M", "H", "cw"], m = e.meas || {};
    rows.forEach((r, i) => { if (!m[keyOf[i]]) Object.assign(r, { after: "Unchanged", how: `Not read: ${aWeeks(e.weeks)} pilot with ${whole(e.seats)} licenses measures it less closely than your plan's range` }); });
    if (R.length > 1) rows.push({ name: R.length > 2 ? "Groups 2 and 3" : "Group 2", who: "Business", today: "Plan ranges", after: inp.learnGroups !== false ? "Use moves with group 1" : "Unchanged",
      how: "Not tested: the pilot runs in group 1 only", later: R.length > 2 ? "Gates 3 and 4, once each group goes live" : "Gate 3, once it goes live" });
    return rows;
  }
  function seatTestsHTML() {
    const rows = seatTestRows(), r0 = res.roles[0];
    return `<h3 class="mt" id="seatPilotTests" tabindex="-1">What the pilot tests, and when you would find out without it</h3>` +
      `<p class="small muted lead">Without a pilot, ${whole(r0.seats)} licenses for ${esc(r0.name)} are bought on the plan's numbers${inp.term !== "monthly" ? " and held to the anniversary" : ""}. Each number runs as if it were true until the point in the last column tests it. ${res.ruleOn ? "Your release rule reads use only, so no gate tests value, success, misses or check time." : "With the release rule off, no gate tests any of them."}</p>` +
      `<div class="tablewrap" style="max-height:none"><table class="tight rtbl wrap1"><thead><tr><th scope="col">The plan's number</th><th scope="col" class="num">Today, 80 in 100 futures</th><th scope="col" class="num">After the pilot</th><th scope="col">How the pilot measures it</th><th scope="col">Without the pilot, first tested</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><th scope="row" style="font-weight:500">${r.name}<br>${whoChip(r.who)}</th><td class="num">${r.today}</td><td class="num">${r.after}</td><td class="small">${r.how}</td><td class="small" style="white-space:normal">${r.later}</td></tr>`).join("") +
      `</tbody></table></div><p class="small muted">After the pilot: the range gate 2 would show if the pilot reads your plan's numbers.</p>`;
  }
  const liveTxt = (lv) => (lv.p50 > 35 ? "Not by month 36" : lv.p50 < 1 ? "Now" : `Month ${lv.p50}`);
  const monthOf = (m) => (m < 1 ? "now" : `month ${m}`);
  // when a next group goes live: its decision date, and with the rule how often it is ready by then
  function nextLine(j) {
    const p = res.policies[sel], d = res.dates[j - 1], g = j === 1 ? p.g3 : p.g4, never = j === 1 ? p.g3never : p.g4never, by = j === 1 ? p.g3byDate : p.g4byDate;
    if (!res.ruleOn) return { big: `Month ${d}`, sub: "On its decision date. The rule is off." };
    if (never >= 0.995) return { big: "Not by month 36", sub: "The rule never holds in these futures" };
    return { big: g.p50 > 36 ? "Not by month 36" : `Likely month ${g.p50}`, sub: `Decision date month ${d}: ready by then in ${of100(by)} futures${never >= 0.005 ? `. ${cap(of100(never))} never by month 36` : ""}` };
  }
  function ruleItems() {
    return [`Weekly active users reach <b>${pctText(inp.ruleActive)}</b> or more of the live groups' licenses`, `Time saved per active user reaches <b>${pctText(inp.ruleTime)}</b> or more of plan`, `Both hold for <b>${inp.ruleWeeks}</b> weeks in a row`];
  }
  function renderDecision() {
    paintHead();
    const step = stepNow();
    if (step === 0 && res.pilot) { renderPilotDecision(); return; }
    if (step >= 2) { renderWalkDecision(); return; }
    const p = res.policies[sel], roles = res.roles, r0 = roles[0], q = res.q;
    const nx = roles.length > 1 ? nextLine(1) : { big: "One group", sub: "No next group in this plan" };
    const truths = [];
    if (p.breakEvenActive !== null) truths.push(`<li><span>Weekly active use averages <b>${pctText(p.breakEvenActive)}</b> or more of licenses (plan ${pctText(p.aBar)}). Below that, the likely result turns negative</span><span class="who who-business">Business</span></li>`);
    if (p.breakEvenR !== null) truths.push(`<li><span>People put <b>${pctText(p.breakEvenR)}</b> or more of the freed time to use (plan ${pctText(p.rBar)})</span><span class="who who-business">Business</span></li>`);
    if (res.ruleOn) truths.push(`<li><span>Before each next group: weekly active use of <b>${pctText(inp.ruleActive)}</b> or more of the live groups' licenses and time saved of <b>${pctText(inp.ruleTime)}</b> of plan or more, for ${inp.ruleWeeks} weeks in a row</span><span class="who who-business">Business</span><span class="small muted">with finance</span></li>`);
    truths.push(onBit(1) ? `<li><span>About <b>${per100(p.atLimit)}</b> active users reach the ${whole(inp.userLimit)}-credit limit in a month. ${pctText(inp.approvedShare)} of the blocked work is approved on request</span><span class="who who-it">IT</span></li>`
      : `<li><span>No per-user credit limit while Control is off. Intui Credits are billed as they are used</span><span class="who who-it">IT</span></li>`);
    $("seatDecision").innerHTML =
      `<div class="dhead"><h2>The decision at gate 2, Production: buy licenses for group 1 and agree the rule for the rest</h2><p class="small muted">With <b>${mixName(sel)}</b>${DOT}ranges hold the middle 80 in 100 of ${S.RUNS.toLocaleString("en-US")} simulated futures</p></div>` +
      `<div class="cells">` +
      `<div class="cell"><p class="muted">Licenses bought now (${esc(r0.name)})</p><p class="big num">${whole(r0.seats)} licenses</p><p class="small">${money(r0.seats * q * 12)} a year over today's licenses${DOT}${inp.term === "monthly" ? "monthly term" : "held to the anniversary"}</p></div>` +
      `<div class="cell"><p class="muted">Gate 3, Expand: next group${roles[1] ? ` (${esc(roles[1].name)})` : ""}</p><p class="big num">${nx.big}</p><p class="small">${nx.sub}</p></div>` +
      `<div class="cell"><p class="muted">Net value over 36 months</p><p class="big num">${ends(p.net.p10)} to ${ends(p.net.p90)}</p><p class="small">Likely ${money(p.net.p50)}${DOT}AI spend ${ends(p.spend.p10)} to ${ends(p.spend.p90)}</p></div>` +
      `<div class="cell" id="seatLossCell" tabindex="-1"><p class="muted">Chance of losing money</p><p class="big num">${oddsCap(p.lossChance)}</p><p class="small">Idle licenses likely ${money(p.unused.p50)} over 36 months</p></div>` +
      `</div>` + (() => {
        if (!inp.pilotResults) return "";
        const pc = seatPilotCheck();
        return `<div class="pilotres"><span class="small strong">Gate 1, the pilot</span><span class="chip ${pc.ok ? "pass" : "stop"}">${pc.ok ? "Passed" : "Did not pass"}</span>` +
          `<span class="small">At the pilot's numbers the rollout nets ${money(pc.fcst, 2)} on average. Measured in ${esc(r0.name)}: ${readsText(pc)}. Each narrows to the pilot's error. Sample results, illustrative. ${notRead(pc)}${pc.ok ? "" : " Stop here, or change the plan and run the pilot again."}</span>` +
          `<button type="button" class="linkbtn small noprint" data-spact="back">Back to gate 1</button></div>`;
      })() + `<div class="truths" id="seatTruths" tabindex="-1"><h3>What has to be true</h3><ul>${truths.join("")}</ul></div>` +
      `<div class="pilotact noprint">${walkButtons(1, false)}</div>`;
  }
  // gates 3 to 6: what is spent so far, the next gate, the range and the odds, then what came in
  function renderWalkDecision() {
    const step = stepNow(), W = walkOf(step), g = G.LIST[W.gate - 1], x = inp.hist.data.steps[step], p = res.policies[sel], c = x.came, s0 = x.state;
    const cell = (t, big, sub, id) => `<div class="cell"${id ? ` id="${id}" tabindex="-1"` : ""}><p class="muted">${t}</p><p class="big num">${big}</p><p class="small">${sub}</p></div>`;
    const g3open = s0.g[1] !== null && s0.g[1] !== undefined, g4open = s0.g[2] !== null && s0.g[2] !== undefined, R = res.roles.length, rn = p.renew[0], rn2 = p.renew[1];
    const second = R > 1 && !g3open ? cell(`${W.pair ? "Gates 3 and 4" : "Gate 3"} at month ${p.nextReview}`, of100(p.g3next), "futures, where the rule has held by then")
      : R > 2 && !g4open ? cell(`Gate 4, Scale: ${esc(res.roles[2].name)}`, p.g4.p50 > 36 ? "Not by month 36" : `Month ${p.g4.p50}`, `Decision date month ${res.dates[1]}: ready in ${of100(p.g4byDate)}`)
      : step < 6 && rn ? cell(`Licenses for ${termAt(0)}, at month ${res.contract.commit}`, whole(keepSeats() ? rn.held : rn.rz), keepSeats() ? "Every license kept" : `Right-sized from ${whole(rn.held)}${DOT}saves likely ${money(rn.save.p50)}`)
      : rn2 ? cell(`Licenses for ${termAt(1)}, at month ${res.contract.renew}`, whole(keepSeats() ? rn2.held : rn2.rz), `From ${whole(rn2.held)} held${DOT}saves likely ${money(rn2.save.p50)}`)
      : cell("Next renewal", "After month 36", "Outside this plan's 36 months");
    $("seatDecision").innerHTML =
      `<div class="dhead"><h2>The decision at ${W.pair ? "gates 3 and 4, Expand and scale" : `gate ${g.n}, ${g.name}`}: month ${W.month}</h2><p class="small muted">With <b>${mixName(sel)}</b>${DOT}results to date from the sample${DOT}ranges hold the middle 80 in 100 of ${S.RUNS.toLocaleString("en-US")} futures from here</p></div>` +
      `<div class="cells">` +
      cell(`So far, months 1 to ${W.month}`, `${money(p.pastSpend, 2)} spent`, `Value delivered likely ${money(p.pastValue.p50, 2)}${DOT}net likely ${money(p.pastNet.p50, 2)}`) + second +
      cell("Net value over 36 months", `${ends(p.net.p10)} to ${ends(p.net.p90)}`, `Likely ${money(p.net.p50)}${DOT}the months still to run, likely ${money(p.fwdNet.p50)}`) +
      cell("Chance of losing money", oddsCap(p.lossChance), "Over 36 months, results to date included", "seatLossCell") +
      `</div>` +
      `<div class="truths" id="seatCame" tabindex="-1"><h3>What came in: ${W.label}</h3><ul><li><span>${cameText(step)}</span><span class="who who-it">IT</span><span class="tag tag-your-data">Your data</span></li>` +
      (step !== 5 || ownMonths(5) ? `<li><span>${measuredText(step)}</span><span class="who who-business">Business</span><span class="tag tag-your-data">Your data</span></li>` : "") + `</ul></div>` +
      `<div class="truths" id="seatTruths" tabindex="-1"><h3>What has to stay true</h3><ul>${mustOf(3).map((m) => `<li><span>${m.text}</span>${whoChip(m.who)}</li>`).join("")}</ul></div>` +
      `<div class="pilotact noprint">${walkButtons(step, false)}</div>`;
  }
  function renderEq() {
    const e = res.policies[sel].parts;
    const row = (lab, v, cls) => `<span${cls ? ` class="${cls}"` : ""}>${lab}</span><span class="num${cls ? ` ${cls}` : ""}">${money(v, 2)}</span>`;
    $("seatEqItems").innerHTML = row("Value of correct tasks, a \u00B7 V", e.value) + row(`${MINUS} Wrong outputs, (1 ${MINUS} a) \u00B7 M`, -e.miss) + row(`${MINUS} Check time, H`, -e.review) +
      row(`${MINUS} Licenses, the increase over today`, -e.seat) + row(`${MINUS} Intui Credits above included`, -e.credit) + (e.other ? row(`${MINUS} ${otherLabel()}`, -e.other) : "") + row("= Net value", e.net, "tot");
  }
  // what the "other" line holds: other fees, Control's admin time, the adoption program
  const otherLabel = () => { const it = []; if (num(inp.otherMonthly, 0) > 0) it.push("other fees"); if (onBit(1) && num(inp.controlMonthly, 0) > 0) it.push("admin time"); if (onBit(2)) it.push("the adoption program");
    const t = it.length > 1 ? `${it.slice(0, -1).join(", ")} and ${it[it.length - 1]}` : it[0] || "other fees"; return cap(t); };
  const seatCostOf = (i) => ["No extra cost", `Costs ${needCost(1)}`, `Costs ${needCost(2)}`, `Costs ${needCost(1)} and ${needCost(2)}`][i];
  function renderPolicies() {
    const all = res.policies.flatMap((x) => [x.net.p10, x.net.p90]);
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), pos = (v) => ((v - lo) / Math.max(hi - lo, 1)) * 100, pilot = stepNow() === 0 && res.pilot;
    $("seatPolicies").innerHTML = res.policies.map((r, i) => {
      const pol = S.SEAT_POLICIES[i], on = sel === i, g2 = res.roles.length > 1 && stepNow() <= 1 ? `group 2 ${!res.ruleOn ? monthOf(res.dates[0]) : r.g3.p50 > 36 ? "likely not by month 36" : `likely ${monthOf(r.g3.p50)}`}` : "";
      return `<button type="button" class="pol${on ? " on" : ""}" data-spol="${i}" aria-pressed="${on}" aria-label="${pol.name}: ${pol.levers}. Net value ${ends(r.net.p10)} to ${ends(r.net.p90)}, likely ${money(r.net.p50)}, ${odds(r.lossChance)} chance of losing money">` +
        `<span class="prow"><span class="strong">${pol.name}</span><span class="small num">${oddsCap(r.lossChance)} chance of a loss</span></span>` +
        `<span class="muted small block">${pol.levers}. ${seatCostOf(i)}.</span>` +
        `<span class="pbar" aria-hidden="true"><span class="pzero" style="inset-inline-start:${pos(0)}%"></span><span class="prange" style="inset-inline-start:${pos(r.net.p10)}%;width:${pos(r.net.p90) - pos(r.net.p10)}%"></span><span class="pmed" style="inset-inline-start:${pos(r.net.p50)}%"></span></span>` +
        `<span class="small num block">${ends(r.net.p10)} to ${ends(r.net.p90)}${DOT}likely ${money(r.net.p50)}${g2 ? DOT + g2 : ""}</span>` +
        (pilot ? `<span class="small num block">Pilot first: ${ends(res.pilot.policies[i].first.net.p10)} to ${ends(res.pilot.policies[i].first.net.p90)}${DOT}gate 2 goes ahead in ${per100(res.pilot.policies[i].passChance)}</span>` : "") + `</button>`;
    }).join("");
    const R = res.policies, d = (k) => R[k].net.p50 - R[0].net.p50;
    $("seatPolsum").innerHTML = `On its own, Control ${addsText(d(1))} and Optimize ${addsText(d(2))}. Together they ${addsText(d(3)).replace(/^adds/, "add").replace(/^lowers/, "lower")}.`;
    $("seatPolhelp").innerHTML = `<p class="small strong">Where IntuigenceAI helps</p><ul class="small mshlist">${NEEDS.map((n) => `<li><b>${n.name}:</b> ${n.short}.</li>`).join("")}</ul>`;
  }
  function renderRoles() {
    const p = res.policies[sel];
    $("seatRoleRows").innerHTML = p.role.map((ro, j) => `<tr><th scope="row">${j + 1}. ${esc(ro.name)}</th><td class="num">${whole(ro.bought)}</td><td class="num">${j === 0 ? "Month 0" : !res.ruleOn ? `Month ${res.dates[j - 1]}` : liveTxt(ro.live)}</td>` +
      `<td class="num">${pctText(ro.activeShare)}</td><td class="num">${money(ro.unused)}</td><td class="num">${dollars(ro.costPerActive)}</td>` +
      `<td class="num">${whole(ro.credits.p50)}${DOT}${whole(ro.credits.p90)}</td><td class="num">${onBit(1) ? pctText(ro.atLimit) : "No limit"}</td>` +
      `<td class="num">${Math.round(ro.payMinutes)} (plan ${Math.round(ro.plannedMinutes)})</td><td class="num">${dollars(ro.netPerSeat)}</td></tr>`).join("");
  }
  function renderNext() {
    const p = res.policies[sel], R = res.roles;
    $("seatNext").innerHTML = R.slice(1).map((ro, k) => {
      const j = k + 1, nx = nextLine(j), never = j === 1 ? p.g3never : p.g4never, om = openedAt(j), d = res.dates[j - 1];
      const head = `<p class="muted">Gate ${j + 2}, ${G.LIST[j + 1].name}. Group ${j + 1}: ${esc(ro.name)}, ${whole(ro.seats)} licenses</p>`;
      // in the walk, a group already released is a fact
      if (om !== null) return `<div class="gatecard">${head}<p class="big num">Month ${om}</p><p class="small">Went live ${om > d ? `${om - d} ${om - d === 1 ? "month" : "months"} after its decision date` : om < d ? `${d - om} ${d - om === 1 ? "month" : "months"} before its decision date` : "on its decision date"}, in the sample results.</p></div>`;
      return `<div class="gatecard">${head}<p class="big num">${nx.big}</p><p class="small">${nx.sub}</p>${res.ruleOn ? `<p class="small mt">Released by month 36 in ${of100(Math.max(0, 1 - never))} futures.</p>` : ""}</div>`;
    }).join("") || `<p class="small muted">One group only.</p>`;
  }
  const fmtK = (v) => { const s = v < 0 ? MINUS : "", a = Math.abs(v); return a < 1 ? "$0" : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(1)}M` : `${s}$${Math.round(a / 1e3)}k`; };
  function renderChart() {
    const host = $("seatChart");
    if (!host || !res) return;
    const p = res.policies[sel], W = Math.max(320, Math.floor(host.clientWidth || 640)), H = 240;
    const mg = { t: 16, r: 12, b: 30, l: 62 }, iw = W - mg.l - mg.r, ih = H - mg.t - mg.b, ms = p.months;
    const cum = mode === "cum";
    const vals = cum ? ms.flatMap((m) => [m.cum.p10, m.cum.p90, 0]) : ms.flatMap((m) => [m.seats, m.active, 0]);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1) hi = lo + 1;
    const raw = (hi - lo) / 4, p10 = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * p10).find((v) => v >= raw) || 10 * p10;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const x = (i) => mg.l + (i / 35) * iw, y = (v) => mg.t + ih - ((v - lo) / (hi - lo)) * ih;
    const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
    const tl = (v) => (cum ? fmtK(v) : whole(v));
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${cum ? `Cumulative net value by month under ${mixName(sel)}: likely ${money(ms[35].cum.p50)} by month 36, 80 in 100 futures between ${ends(ms[35].cum.p10)} and ${ends(ms[35].cum.p90)}` : `Licenses held and active users by month, likely values, under ${mixName(sel)}`}">`;
    for (const t of ticks) svg += `<line x1="${mg.l}" x2="${W - mg.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--border)"/><text x="${mg.l - 6}" y="${y(t) + 4}" text-anchor="end">${tl(t)}</text>`;
    for (const m of [0, 5, 11, 17, 23, 29, 35]) svg += `<text x="${x(m)}" y="${H - 10}" text-anchor="middle">${m + 1}</text>`;
    if (inp.hist) { const nowM = walkOf(stepNow()).month; svg += `<line x1="${x(nowM - 0.5)}" x2="${x(nowM - 0.5)}" y1="${mg.t}" y2="${mg.t + ih}" stroke="var(--muted-fg)" stroke-dasharray="3 3"/><text x="${x(nowM - 0.5) + 4}" y="${mg.t + 10}">Today</text>`; }
    if (cum) {
      const band = ms.map((m, i) => `${x(i)},${y(m.cum.p90)}`).join(" ") + " " + ms.map((m, i) => `${x(35 - i)},${y(ms[35 - i].cum.p10)}`).join(" ");
      svg += `<polygon points="${band}" fill="var(--sim-value)" opacity="0.18"/>`;
      svg += `<line x1="${mg.l}" x2="${W - mg.r}" y1="${y(0)}" y2="${y(0)}" stroke="var(--fg)" stroke-width="1"/>`;
      svg += `<polyline fill="none" stroke="var(--sim-value)" stroke-width="2.5" points="${ms.map((m, i) => `${x(i)},${y(m.cum.p50)}`).join(" ")}"/>`;
    } else {
      svg += `<polyline fill="none" stroke="var(--sim-spend)" stroke-width="2.5" points="${ms.map((m, i) => `${x(i)},${y(m.seats)}`).join(" ")}"/>`;
      svg += `<polyline fill="none" stroke="var(--sim-value)" stroke-width="2.5" stroke-dasharray="6 4" points="${ms.map((m, i) => `${x(i)},${y(m.active)}`).join(" ")}"/>`;
    }
    host.innerHTML = svg + "</svg>";
    $("seatLegend").innerHTML = cum ? `<span><i style="background:var(--sim-value);height:3px"></i>Likely</span><span><i style="background:var(--sim-value);opacity:.25;height:10px"></i>80 in 100 futures</span><span class="small muted">Months from go-live</span>`
      : `<span><i style="background:var(--sim-spend);height:3px"></i>Licenses held</span><span><i style="background:var(--sim-value);height:3px"></i>Active users, dashed</span><span class="small muted">Likely values, months from go-live</span>`;
    const last = ms[35];
    $("seatChartSummary").textContent = cum ? `Cumulative net value reaches ${money(last.cum.p50)} by month 36 in the likely case.` : `By month 36, ${whole(last.active)} of ${whole(last.seats)} licenses are in active use in the likely case.`;
    document.querySelectorAll("#seatChartMode [data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  }

  // ---------- the six gates: a bar across the top, one card per gate ----------
  // Names, questions and leads come from the shared Gates module. Every number comes from this run.
  const sChip = (sym, own) => G.chip(sym, OWN[own][1]);
  const SEAT_PROVES = [
    [[["N", "business"], ["T", "business"], ["W", "business"]], "The value baseline", "tasks a week, minutes per task today and the hourly cost of that time"],
    [[["a", "users"], ["c", "it"], ["H", "users"], ["M", "users"]], "Measured in the pilot", "use and how fast it ramps, success rate, value per task, check time, the cost of a wrong output and credits per task"],
    [[["N", "business"], ["r", "business"]], "In real use", "active users, tasks and the share of freed time put to use"],
    [[["N", "business"], ["c", "it"]], "At full volume, with credit limits", "every group live, with Intui Credits under a per-user limit"],
    [[["Licenses", "it"], ["U\u2080", "finops"]], "Held for the term", "the licenses kept at the anniversary and the included credits"],
    [[], "Every term, from a full term of actual use", ""],
  ];
  const SEAT_DOES = [
    "Runs a pilot group in every future: what it costs, how often gate 2 goes ahead, how much risk of loss it removes and how much it sharpens the forecast.",
    "Re-runs the rollout at the pilot's numbers and shows what buying licenses for group 1 costs and returns, as a range.",
    "Buys licenses for group 2 once active use and time saved hold your rule's weeks in a row, from its decision date, and shows how often that happens by then.",
    "Does the same for group 3. With Control on, a per-user limit caps Intui Credits and spare licenses move to the next group.",
    "Right-sizes licenses at the anniversary to recent use plus headroom, and shows what that saves.",
    "Renews from a full term of actual use: keep, resize or stop.",
  ];
  const chipsOf = (cs) => cs.map(([sym, own]) => sChip(sym, own)).join("");
  const seatTiles = () => SEAT_PROVES.map(([cs, short], i) => ({ proves: `${chipsOf(cs)} ${short}`, does: SEAT_DOES[i] }));
  const provesLine = (n) => { const [cs, short, long] = SEAT_PROVES[n - 1]; return `${chipsOf(cs)} ${short}${long ? `: ${long}` : ""}.`; };
  const openedAt = (j) => { const h = inp.hist; if (!h) return null; const w = h.state.g[j]; return w === null || w === undefined ? null : S.reviewMonthOf(w); };
  function gateStatus(n) {
    const p = res.policies[sel], step = stepNow(), gn = gateNow(), pp = pilotOf();
    if (n === 1) return step === 0 ? "You are here" : seatPilotCheck().ok ? "Passed" : "Did not pass";
    if (n === 2) return step === 0 ? (pp ? `${per100(pp.passChance)} go ahead` : "Next") : step === 1 ? "You are here" : "Went live";
    if (n === 3 || n === 4) {
      const j = n - 2;
      if (!res.roles[j]) return `No group ${j + 1}`;
      const om = openedAt(j);
      if (om !== null) return `Opened month ${om}`;
      if (gn === n || (n === 4 && gn === 3 && res.together)) return step === 2 && monthsNow()[3] ? "On hold" : "You are here";
      if (!res.ruleOn) return `Month ${res.dates[j - 1]}, its date`;
      const g = j === 1 ? p.g3 : p.g4;
      return g.p50 > 36 ? "Not by month 36" : `Likely month ${g.p50}`;
    }
    if (n === 5) return step === 5 ? "You are here" : step > 5 ? "Done" : `Month ${res.contract.commit}`;
    return step === 6 ? "You are here" : res.contract.t2 ? `Month ${res.contract.renew}` : "After month 36";
  }
  function gateInfo(n) {
    const p = res.policies[sel], roles = res.roles, proves = provesLine(n), step = stepNow();
    if (n === 1) {
      const pp = pilotOf(), r0 = roles[0];
      if (step === 0 && pp) {
        const pl = res.pilot.plan, b = pp.bar, bits = [];
        const mz = measOf() || {};
        if (mz.A && b.A !== null && b.A > 0 && b.A < 0.95) bits.push(`weekly active share ${pct1(b.A)} or more (plan ${pctText(b.planA)})`);
        if (mz.r && b.V !== null && b.V > 0) bits.push(`value of a correct task ${dollars(b.V)} or more (plan ${dollars(b.planV)})`);
        return { proves, takes: `Record the value baseline, then fund ${aWeeks(pl.weeks)} pilot with ${whole(pl.seats)} licenses from ${esc(r0.name)}: likely ${money(pp.spend.p50)}. No product measures value, misses or check time for you yet, so the pilot records them, with use and how fast people start.`,
          lead: "The simulator runs the pilot in every future:",
          shows: [`Gate 2 goes ahead in <b>${per100(pp.passChance)}</b> futures, where the rollout re-forecast at the pilot's numbers stays at $0 or more.`,
            bits.length ? `What the pilot has to show, one term at a time: ${bits.join("; ")}.` : `Too short to read ${listText(unread())}: the plan's range stays.`,
            `Net value, pilot plus 36 months: <b>${ends(pp.first.net.p10)} to ${ends(pp.first.net.p90)}</b>, against ${ends(pp.straight.net.p10)} to ${ends(pp.straight.net.p90)} committing licenses straight away.`,
            `<button type="button" class="linkbtn" data-spact="sample">Run the pilot: load the sample results</button>`],
          note: inp.learnGroups !== false ? "A pilot in one group reads use for the whole rollout. Groups that differ from it still show up only at gates 3 and 4." : "The pilot reads group 1 only. Groups 2 and 3 keep their plan and show up at gates 3 and 4." };
      }
      const pc = seatPilotCheck();
      return { proves, takes: "Done: the pilot ran and its results are loaded.", lead: `What the pilot measured in ${esc(r0.name)}:`,
        shows: [...pc.reads.map((x) => `${cap(x.text)}.`), learnLine(),
          `<button type="button" class="linkbtn" data-spact="back">Back to gate 1, before the pilot</button>`],
        note: `Sample results, illustrative. Each reading narrows to the pilot's error. ${notRead(pc)}`.trim() };
    }
    if (n === 2) {
      const r0 = roles[0];
      return { proves, takes: "Buy licenses for group 1 once the pilot's numbers hold, and agree the release rule for the other groups with finance.",
        shows: [`Licenses bought at gate 2: <b>${whole(r0.seats)}</b> for ${esc(r0.name)}, ${money(r0.seats * res.q * 12)} a year over today's licenses.`,
          `Net value over 36 months: <b>${ends(p.net.p10)} to ${ends(p.net.p90)}</b>, likely ${money(p.net.p50)}.`, `Chance of losing money: <b>${odds(p.lossChance)}</b>.`],
        note: step === 0 ? "Before the pilot, on the plan's numbers. Months count from go-live, after the pilot." : "The decision box below holds the full picture for this gate." };
    }
    if (n === 3 || n === 4) {
      const j = n - 2, ro = roles[j];
      if (!ro) return { proves, takes: "No group left to release.", shows: [`Every license in this plan goes live by gate ${n - 1}.`] };
      const nx = nextLine(j), shows = [`Group ${j + 1}, ${esc(ro.name)}, ${whole(ro.seats)} seats: ${nx.big.toLowerCase()}. ${nx.sub}.`];
      if (n === 4) shows.push(onBit(1) ? `About ${per100(p.atLimit)} active users reach the ${whole(inp.userLimit)}-credit limit in a month. ${pctText(inp.approvedShare)} of the blocked work is approved on request.` : "No per-user credit limit while Control is off. Intui Credits are billed as they are used.");
      return { proves, takes: res.ruleOn ? `Your release rule, checked at the review at the end of each month from the decision date: ${ruleItems().join("; ").replace(/<\/?b>/g, "")}.` : "The rule is off, so each group goes live on its decision date.",
        shows, note: res.ruleOn ? "The rule checks use and time saved. Realized value is not in the rule yet." : "" };
    }
    const rn = p.renew[n === 5 ? 0 : 1], right = !keepSeats();
    if (!rn) return { proves, takes: "Outside this plan's 36 months.", shows: [`The ${n === 5 ? "anniversary" : "renewal"} falls after month 36.`] };
    return { proves, takes: inp.term === "monthly" ? "Monthly licenses can be reduced at any month end, so they are right-sized each month." : `Licenses bought before the anniversary are held to it. Then ${right ? "they are right-sized to recent use plus headroom" : "every license is kept"} for the next term.`,
      shows: [`At month ${rn.month}: likely <b>${whole(rn.held)}</b> licenses held and ${whole(rn.peak)} in use at the recent peak.`,
        right ? `Right-sized to <b>${whole(rn.rz)}</b>, recent use plus ${pctText(inp.headroom)} headroom: saves likely ${money(rn.save.p50)} over the term.` : `Right-sizing to ${whole(rn.rz)} would save likely ${money(rn.save.p50)} over the term.`],
      note: "Change the gate dates or the anniversary rule on the When each gate comes line to compare." };
  }
  const gateView = G.view({ bar: $("seatGatebar"), panel: $("seatGatePanel"), prefix: "sg", status: gateStatus, info: gateInfo, current: gateNow });

  // ---------- when each gate comes: one roadmap, on the story and above the full simulator ----------
  const ROLE = {
    it: { name: "IT", css: "it", part: { 1: "Your telemetry", 2: "Credit limit", 3: "Licenses ready", 4: "You lead", 5: "Reclaim licenses", 6: "Reclaim licenses" } },
    finops: { name: "FinOps for AI lead", css: "finops", part: { 1: "Year 1 cost", 2: "Your forecast", 3: "Your forecast", 4: "Guardrails", 5: "You lead", 6: "You lead" } },
  };
  function roadmapData(id, detail) {
    const p = res.policies[sel], step = stepNow(), gn = gateNow(), R = res.roles.length, [d3, d4] = res.dates, K = res.contract, tg = res.together;
    const weeks = res.pilot ? res.pilot.plan.weeks : Math.round(inp.pilotWeeks);
    const state = (n) => (n < gn || (n === 4 && gn === 3 && tg && openedAt(2) !== null) ? "done" : n === gn ? "now" : "next");
    const meter = (x, text) => ({ n: Math.round(x * 100), text: `${text} in <b>${of100(x)}</b> futures` });
    const spread = (g, never) => (g.p10 > 36 ? `Not open by month 36 in ${of100(never)} futures` : g.p90 > 36 ? `Opens from month ${g.p10}. Not by month 36 in ${of100(never)} futures` : `80 in 100 futures: month ${g.p10} to ${g.p90}`);
    const proof = (n, j, date) => {
      const st = state(n), g = j === 1 ? p.g3 : p.g4, never = j === 1 ? p.g3never : p.g4never, by = j === 1 ? p.g3byDate : p.g4byDate, nxt = j === 1 ? p.g3next : p.g4next;
      if (!res.roles[j]) return { n, state: st, out: true, when: "None", note: "No group left to release" };
      const om = openedAt(j);
      if (om !== null) { const late = om - date; return { n, state: st === "now" ? "now" : "done", when: `Month ${om}`, note: `${esc(res.roles[j].name)} went live ${late > 0 ? `${late} ${late === 1 ? "month" : "months"} after its date` : late < 0 ? `${-late} ${late === -1 ? "month" : "months"} before its date` : "on its date"}` }; }
      if (!res.ruleOn) return { n, state: st, when: `Month ${date}`, note: `${esc(res.roles[j].name)} goes live on its date` };
      const range = detail ? spread(g, never) : "";
      if (st === "now" && inp.hist) return { n, state: st, hold: true, here: "You are here: on hold", when: `Month ${walkOf(step).month}`, note: `Its decision date was month ${date}`, meter: meter(nxt, `Ready by month ${p.nextReview}`), range };
      const likely = g.p50 > 36 ? "Likely not by month 36" : g.p50 !== date || detail ? `Likely month ${g.p50}` : "";
      return { n, state: st, when: `Month ${date}`, note: `${esc(res.roles[j].name)}: decision date${likely ? `. ${likely}` : ""}`, meter: meter(by, "Ready by then"), range };
    };
    const right = !keepSeats(), rv = walkData() && walkData().renewals ? walkData().renewals[0] : null;
    const gates = [
      { n: 1, state: state(1), when: "Start", note: step === 0 ? `Runs ${weeks} weeks with ${whole(res.pilot ? res.pilot.plan.seats : inp.pilotSeats)} licenses` : `Ran ${weeks} weeks` },
      { n: 2, state: state(2), when: `Week ${weeks}`, note: step === 0 ? "When the pilot ends" : step === 1 ? `Buy ${whole(res.roles[0].seats)} licenses for group 1` : "Group 1 went live: month 0" },
      R > 1 ? proof(3, 1, d3) : { n: 3, state: state(3), out: true, when: "None", note: "No group left to release" },
      tg && openedAt(2) === null ? { n: 4, state: state(4), when: `Month ${d4}`, note: "Opens with gate 3: one decision" } : R > 2 ? proof(4, 2, d4) : { n: 4, state: state(4), out: true, when: "None", note: "No group left to release" },
      { n: 5, state: state(5), when: `Month ${K.commit}`, note: step >= 5 && rv ? `${right ? `Right-sized to ${whole(rv.after)} licenses` : `Kept ${whole(rv.before)} licenses`}` : `License anniversary: ${right ? "right-size to recent use" : "keep every license"}` },
      K.t2 ? { n: 6, state: state(6), when: `Month ${K.renew}`, note: "Keep, resize or stop" } : { n: 6, state: state(6), out: true, when: `Month ${K.renew}`, note: K.renew === 36 ? "As this plan's 36 months end" : "After this plan's 36 months" },
    ];
    const change = step <= 1 ? `<button type="button" class="linkbtn small" data-swhy="dates">Change dates</button>` : "";
    const R0 = ROLE[view];
    if (R0) for (const x of gates) x.part = R0.part[x.n] || "";
    return {
      id, sub: "Six decisions, in order. Months count from go-live.", partCss: R0 ? `var(--own-${R0.css})` : "",
      today: step >= 2 ? `Today: month ${walkOf(step).month}` : "",
      groups: [
        { name: "Time box", text: `The pilot ${step === 0 ? "runs" : "ran"} ${weeks} weeks.`, gates: gates.slice(0, 2) },
        { name: res.ruleOn ? "Proof" : "Plan dates", text: !res.ruleOn ? (tg ? "Both go live on their decision date." : "Each goes live on its decision date.")
          : tg ? `One decision for both, once your rule holds ${inp.ruleWeeks} weeks.` : res.early ? `Opens once your rule holds ${inp.ruleWeeks} weeks.` : `From its decision date, once your rule holds ${inp.ruleWeeks} weeks.`, gates: gates.slice(2, 4) },
        { name: "Contract", text: `License anniversaries you set. Licenses are held to each one.`, gates: gates.slice(4) },
      ],
      foot: `<p class="rmfoot noprint">${change}${change ? `<span class="rmsep" aria-hidden="true">\u00B7</span>` : ""}<button type="button" class="linkbtn small" data-swhy="timeline">See the detailed timeline</button></p>`,
      footFull: change ? `<p class="rmfoot noprint">${change}</p>` : "",
    };
  }
  let tl2Open = false;
  function tlSummary() {
    const p = res.policies[sel], [d3, d4] = res.dates, K = res.contract, step = stepNow(), weeks = res.pilot ? res.pilot.plan.weeks : Math.round(inp.pilotWeeks);
    const g = (n, x, d) => `gate ${n} ${!res.ruleOn ? `month ${d}` : x.p50 > 36 ? "likely not by month 36" : `likely month ${x.p50}`}, decision date month ${d}`;
    const ct = `anniversary month ${K.commit}${DOT}${K.t2 ? `renewal month ${K.renew}` : "renewal after month 36"}`;
    if (step >= 2) return `Today: month ${walkOf(step).month}${DOT}${ct}`;
    const g34 = res.roles.length < 2 ? "one group only" : res.together ? `gates 3 and 4 together ${!res.ruleOn ? `month ${d3}` : p.g3.p50 > 36 ? "likely not by month 36" : `likely month ${p.g3.p50}`}, decision date month ${d3}` : `${g(3, p.g3, d3)}${res.roles.length > 2 ? `${DOT}${g(4, p.g4, d4)}` : ""}`;
    return `Pilot ${weeks} weeks${DOT}${g34}${DOT}${ct}`;
  }
  function renderTimeline() {
    const st = $("seatStoryTl");
    if (st) st.innerHTML = G.roadmap(roadmapData("seatStoryTl"));
    ensureTl2();
    const det = $("seatTl2det");
    if (!det) return;
    const d = roadmapData("seatTl2", true);
    $("seatTl2sum").innerHTML = tlSummary();
    $("seatTl2map").innerHTML = G.roadmap({ ...d, compact: true, foot: d.footFull });
    if (det.open !== tl2Open) det.open = tl2Open;
  }
