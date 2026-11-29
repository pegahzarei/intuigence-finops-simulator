// Seat rollout (SC1): scenario choice in setup, the rollout's story for three roles, its inputs and full results.
// The same gates, clocks and story as the custom agent: the pilot is a time box, groups 2 and 3 are gates 3 and 4
// and open on proof from their decision dates, and the seat anniversaries are gates 5 and 6.
(() => {
  "use strict";
  const S = window.Sim, G = window.Gates;
  const $ = (id) => document.getElementById(id);
  const MINUS = "\u2212", DOT = " \u00B7 ";
  const money = (x, d = 1) => { const sign = x < 0 ? MINUS : "", a = Math.abs(x); if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(d)}M`; if (a >= 1e3) return `${sign}$${Math.round(a / 1e3)}k`; return `${sign}$${Math.round(a)}`; };
  const dollars = (x) => `${x < 0 ? MINUS : ""}$${Math.abs(x).toFixed(2)}`;
  // the ends of a range, to two significant figures: the ends move more between draws of the futures than the likely value does
  const ends = (x) => { const a = Math.abs(x), k = a >= 10 ? Math.pow(10, Math.floor(Math.log10(a)) - 1) : 1, v = Math.round(a / k) * k, s = x < 0 && v > 0 ? MINUS : "";
    return v >= 1e6 ? `${s}$${+(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M` : v >= 1e3 ? `${s}$${Math.round(v / 1e3)}k` : `${s}$${Math.round(v)}`; };
  const whole = (x) => Math.round(x).toLocaleString("en-US");
  const pctText = (x) => `${Math.round(x * 100)}%`;
  const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
  const pm = (x) => `\u00B1${Math.round(x * 100)}%`;
  const compact = (x) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e4 ? `${Math.round(x / 1e3)}k` : whole(x));
  // every chance on one base of 100, as in the custom agent view
  const odds = (p) => { if (!(p > 0)) return "0 in 100"; if (p < 0.005) return "under 1 in 100"; if (p >= 1) return "100 in 100"; if (p > 0.995) return "over 99 in 100"; return `${Math.round(p * 100)} in 100`; };
  const oddsCap = (p) => { const t = odds(p); return t.charAt(0).toUpperCase() + t.slice(1); };
  const per100 = (p) => `${Math.round(p * 100)} in 100`;
  const of100 = (p) => `${Math.round(p * 100)} of 100`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const wkN = (n) => `${n} ${n === 1 ? "week" : "weeks"}`;
  const OWN = { business: ["Business", "var(--own-business)"], dev: ["Developers", "var(--own-dev)"], it: ["IT", "var(--own-it)"], users: ["End users", "var(--own-users)"], finops: ["FinOps for AI lead", "var(--own-finops)"] };
  const STORE = "finopsai-sim-seats-v2", SCEN = "finopsai-sim-scenario", VIEWK = "finopsai-sim-seat-view";
  const load = (k) => { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } };
  const keep = (k, v) => { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };
  const fresh = () => JSON.parse(JSON.stringify(S.SEAT_DEFAULTS));
  // a saved session from an older version, or edited by hand: keep what this version can read, inside the limits the
  // inputs allow, and fill the rest from the defaults
  const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  const numOr = (v, d) => { const x = typeof v === "string" && v.trim() !== "" ? Number(v) : v; return typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : d; };
  const order3 = (o, lo, mid, hi) => { const a = Math.min(o[lo], o[mid], o[hi]), b = Math.max(o[lo], o[mid], o[hi]); o[mid] = Math.min(b, Math.max(a, o[mid])); o[lo] = a; o[hi] = b; };
  function cleanRole(x, d) {
    const o = { ...d };
    if (!isObj(x)) return o;
    for (const k of Object.keys(d)) o[k] = typeof d[k] === "number" ? numOr(x[k], d[k]) : typeof x[k] === "string" && x[k].trim() ? x[k].trim().slice(0, 40) : d[k];
    for (const k of ["S", "r", "a", "activeLo", "active", "activeHi", "cowork"]) o[k] = Math.min(1, o[k]);
    o.seats = Math.round(o.seats);
    order3(o, "activeLo", "active", "activeHi"); order3(o, "tasksLo", "tasks", "tasksHi");
    return o;
  }
  function cleanSeats(x) {
    const d = fresh();
    if (!isObj(x) || !Array.isArray(x.roles) || x.roles.length !== 3) return d;
    const o = { ...d }, pick = { term: ["annual", "monthly"], releaseAt: ["date", "proof"], renewRule: ["right", "keep"] };
    for (const k of Object.keys(d)) {
      if (typeof d[k] === "number") o[k] = numOr(x[k], d[k]);
      else if (typeof d[k] === "boolean") o[k] = typeof x[k] === "boolean" ? x[k] : d[k];
      else if (pick[k]) o[k] = pick[k].includes(x[k]) ? x[k] : d[k];
    }
    for (const k of ["ruleActive", "ruleTime", "approvedShare", "adoptLift", "headroom", "reassign"]) o[k] = Math.min(1, o[k]);
    // the release rule's sample default moved from 60% to 50% weekly active (Nov 26, 2026); a session still at 60% moves with it
    if (x.ruleActive === 0.6) o.ruleActive = d.ruleActive;
    // built-in ranges changed on this page: kept inside their limits, the rest from the defaults
    if (isObj(x.spreads)) o.spreads = S.seatSpreadsOf({ spreads: x.spreads }); else delete o.spreads;
    o.measErr = Math.min(0.5, o.measErr);
    o.ruleWeeks = Math.max(1, Math.min(26, Math.round(o.ruleWeeks)));
    o.pilotWeeks = Math.max(S.PILOT_MIN_WEEKS, Math.min(S.PILOT_MAX_WEEKS, Math.round(o.pilotWeeks)));
    o.pilotSeats = Math.max(10, Math.round(o.pilotSeats));
    o.commitMonth = Math.max(1, Math.min(34, Math.round(o.commitMonth)));
    o.roles = d.roles.map((r, k) => cleanRole(x.roles[k], r));
    o.roles[0].month = 0;
    o.roles[1].month = Math.max(1, Math.min(30, Math.round(o.roles[1].month)));
    o.roles[2].month = Math.max(o.roles[1].month, Math.min(34, Math.round(o.roles[2].month)));
    // pilot results need the measured active share and tasks; sessions saved before the plan figures fall back to the plan.
    // The plan's numbers the pilot replaced: those a session saved before every reading was kept are still in the group.
    const pr = x.pilotResults;
    o.pilotMeas = null;
    if (isObj(pr)) {
      const sv = cleanRole({ ...d.roles[0], ...(isObj(x.roles[0]) ? x.roles[0] : {}), ...(isObj(pr.saved) ? pr.saved : {}) }, d.roles[0]), saved = Object.fromEntries(S.SEAT_PILOT_KEYS.map((k) => [k, sv[k]]));
      const act = numOr(pr.active, null), tsk = numOr(pr.tasks, null);
      if (act !== null && tsk !== null && act <= 1) {
        o.pilotResults = { active: act, tasks: tsk, saved, planActive: numOr(pr.planActive, saved.active), planTasks: numOr(pr.planTasks, saved.tasks) };
        if (isObj(x.pilotMeas)) { const m = {}; for (const k of S.SEAT_MEAS_KEYS) { const v = numOr(x.pilotMeas[k], null); if (v !== null) m[k] = v; } o.pilotMeas = m; }
      } else Object.assign(o.roles[0], saved);   // unreadable results: back to gate 1 with the plan's ranges
    }
    o.hist = null;
    return o;
  }
  let inp = cleanSeats(load(STORE));
  let scen = load(SCEN) === "seats" ? "seats" : "agent";
  let res = null, sel = 0, mode = "cum", timer = 0, version = 0, busy = false, level = "story";
  let view = ["business", "it", "finops"].includes(load(VIEWK)) ? load(VIEWK) : "business";
  const saveInp = () => keep(STORE, { ...inp, hist: null });

  // ---------- inputs ----------
  // [key, label, kind, led by]; kind sets how a value shows: pct shows x100.
  const BILL = [
    ["seatPrice", "Seat price a month, $", "money", "finops"],
    ["seatToday", "Paid today for the same users, $ a month", "money", "finops"],
    ["monthlyPrice", "Monthly-term seat price, $", "money", "finops"],
    ["creditPrice", "Price per credit, $", "price", "finops"],
    ["includedCredits", "Credits included a month, all users", "count", "finops"],
    ["otherMonthly", "Other fixed fees a month, $", "money", "it"],
  ];
  // Control's levers: a per-user credit limit, and spare seats reassigned at each monthly review
  const CTL = [["userLimit", "Per-user credit limit a month", "count", "it"], ["approvedShare", "Blocked work approved on request, %", "pct", "it"],
    ["reassign", "Spare seats reassigned each month, %", "pct", "it"], ["controlMonthly", "Admin time for limits and seat reviews, $ a month", "money", "it"]];
  const RULE = [["ruleActive", "Weekly active users, at least % of the live groups' seats", "pct", "business"], ["ruleTime", "Time saved per active user, at least % of plan", "pct", "business"], ["ruleWeeks", "Held for this many weeks in a row", "count", "business"]];
  const PLANF = [["planMonthly", "FinOps for AI lead time for forecasts and seat reviews, $ a month", "money", "finops"]];
  const OPT = [["adoptCost", "Adoption program, $ per seat, once", "money", "business"], ["adoptLift", "Lift in weekly active share, points", "pct", "business"]];
  const PILOTF = [["pilotSeats", "Pilot seats, from group 1", "count", "business"], ["pilotWeeks", "Pilot length, weeks", "count", "business"], ["pilotWeekly", "Pilot support and measurement, $ a week", "money", "business"], ["measErr", "Value and check time measured within, \u00B1% in 12 weeks", "pct", "business"]];
  const ROLEF = [
    ["name", "Group", "text", "business", ""], ["seats", "Seats", "count", "it", ""], ["month", "Decision month, from go-live", "count", "business", ""],
    ["W", "Hourly labor cost, $", "money", "business", "W"], ["T", "Minutes per task today", "num", "business", "T"], ["S", "AI share of the task, %", "pct", "business", "S"],
    ["r", "Realized share, %", "pct", "business", "r"], ["G", "New value per task, $", "num", "business", "G"], ["a", "Success rate, %", "pct", "users", "a"],
    ["check", "Check minutes per task", "num", "users", "H"], ["missMin", "Extra minutes per wrong output", "num", "users", "M"],
    ["activeLo", "Weekly active share, low %", "pct", "business", ""], ["active", "Weekly active share, likely %", "pct", "business", ""], ["activeHi", "Weekly active share, high %", "pct", "business", ""],
    ["tasksLo", "Tasks per active user a week, low", "num", "business", "N"], ["tasks", "Tasks per active user a week, likely", "num", "business", "N"], ["tasksHi", "Tasks per active user a week, high", "num", "business", "N"],
    ["cowork", "Tasks run in Cowork, %", "pct", "it", "c"], ["creditsTask", "Credits per Cowork task", "count", "it", "c"],
  ];
  const shown = (kind, v) => (kind === "pct" ? +(v * 100).toFixed(1) : kind === "price" ? +(+v).toFixed(4) : +(+v).toFixed(2));
  const mark = (own, sym) => `<span class="tk" style="--tc:${OWN[own][1]}" title="Led by ${OWN[own][0]}">${sym || "\u2022"}</span>`;
  const one = ([k, label, kind, own], lock) => `<label class="grow"><span>${mark(own)} ${label}</span><input type="number" step="any" min="0" data-k="${k}" data-kind="${kind}" id="si-${k}" value="${shown(kind, inp[k])}"${lock ? " disabled" : ""}></label>`;
  const segOf = (name, label, opts, cur, lock) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-sopt="${name}" data-v="${v}" aria-pressed="${String(cur === v)}"${lock ? " disabled" : ""}>${t}</button>`).join("")}</div>`;
  const live = (j) => inp.roles[j] && inp.roles[j].seats > 0;
  // the gate dates: decision dates for groups 2 and 3, how the rule releases them, and the seat anniversaries.
  // They change on the When each gate comes line, where the dates show, one unit of the grid each.
  function datesHTML(lock) {
    const R = inp.roles, rel = inp.ruleOn === false ? "dates" : inp.releaseAt === "proof" ? "proof" : "date";
    const mf = (j, label) => `<label class="grow"><span>${mark("business")} ${label}</span><input type="number" step="1" min="1" data-role="${j}" data-k="month" data-kind="count" aria-label="${label}" value="${R[j].month}"${lock ? " disabled" : ""}></label>`;
    const unit = (h) => `<div class="tlunit">${h}</div>`;
    const segU = (title, name, opts, cur) => unit(`<p class="small strong">${title}</p>` + segOf(name, title, opts, cur, lock));
    const notes = [];
    if (live(1) && live(2) && R[1].month === R[2].month) notes.push("Gates 3 and 4 share a month: one decision on the same proof, so both groups go live together.");
    if (res && res.contract && res.contract.commit !== Math.round(inp.commitMonth)) notes.push(`The anniversary falls at month ${res.contract.commit}: no sooner than gate 4 can open.`);
    if (inp.term === "monthly") notes.push("Monthly seats are right-sized at each month end instead.");
    if (!planOn()) notes.push("Plan is off, so every seat is kept at each anniversary, whatever you pick here.");
    return (live(1) ? unit(mf(1, `Gate 3: ${esc(R[1].name)}, decision month`)) : "") + (live(2) ? unit(mf(2, `Gate 4: ${esc(R[2].name)}, decision month`)) : "") +
      segU("Release each next group", "release", [["date", "From its date, once the rule holds"], ["proof", "As soon as the rule holds"], ["dates", "On its date, no rule"]], rel) +
      unit(one(["commitMonth", "Gate 5: seat anniversary, month", "count", "finops"], lock)) +
      segU("Term from each anniversary", "termMonths", [["12", "12 months"], ["24", "24 months"]], String(inp.termMonths === 24 ? 24 : 12)) +
      segU("At each anniversary", "renew", [["right", "Right-size to recent use"], ["keep", "Keep every seat"]], inp.renewRule === "keep" ? "keep" : "right") +
      unit(one(["headroom", "Seat headroom when right-sizing, %", "pct", "finops"], lock)) +
      (notes.length ? `<p class="small muted tlnote">${notes.join(" ")}</p>` : "");
  }
  // ---------- where each input lives ----------
  // The levers sit inside their need in the panel, each folded to one line that shows its values, one open at a
  // time. The gate dates change on the When each gate comes line. The terms, group by group and by who leads
  // them, live on Your numbers, where a change waits and runs once, when you go back.
  const LEVERS = [
    { id: "pilot", need: "plan", own: "business", name: "Pilot, gate 1" },
    { id: "dates", need: "plan", own: "business", name: "Gate dates" },
    { id: "rule", need: "plan", own: "business", name: "Release rule for the next group" },
    { id: "planlead", need: "plan", own: "finops", name: "Planning toolkit" },
    { id: "control", need: "control", own: "it", name: "Credit limit and seat reassignment" },
    { id: "optimize", need: "optimize", own: "business", name: "Adoption program" },
  ];
  const pts = (x) => `${Math.round(x * 100)} ${Math.round(x * 100) === 1 ? "point" : "points"}`;
  function leverSum(id) {
    const R = inp.roles;
    if (id === "pilot") return `${whole(inp.pilotSeats)} seats from group 1${DOT}${wkN(Math.round(inp.pilotWeeks))}${DOT}${money(inp.pilotWeekly)} a week`;
    if (id === "dates") return cap([live(1) ? `gate 3 month ${R[1].month}` : "", live(2) ? `gate 4 month ${R[2].month}` : "", `anniversary month ${Math.round(inp.commitMonth)}`, keepSeats() ? "keep every seat" : "right-size to recent use"].filter(Boolean).join(DOT));
    if (id === "rule") return inp.ruleOn === false ? "Off: groups go live on their decision dates" : `${pctText(inp.ruleActive)} weekly active and ${pctText(inp.ruleTime)} of planned time saved, ${wkN(Math.round(inp.ruleWeeks))} in a row`;
    if (id === "control") return `Limit ${whole(inp.userLimit)} credits a user a month${DOT}${pctText(inp.reassign)} of spare seats reassigned${DOT}${money(inp.controlMonthly)} a month`;
    if (id === "optimize") return `${money(inp.adoptCost)} a seat, once${DOT}lifts weekly active use ${pts(inp.adoptLift)}`;
    if (id === "planlead") return `${keepSeats() ? "Every seat kept" : "Seats right-sized at each anniversary"}${DOT}${money(num(inp.planMonthly, 0))} a month of lead time`;
    return "";
  }
  const leverHTML = (L) => (L.id === "dates"
    ? `<button type="button" class="levlink" data-sopen="dates"><span class="owner-mark" style="background:${OWN[L.own][1]}" aria-hidden="true"></span><span class="gname"><span class="levtop"><b>${L.name}</b><span class="levgo">Change dates</span></span><span class="gsum" id="sgsum-dates"></span></span></button>`
    : `<details class="group lever" id="sgrp-${L.id}"><summary><span class="owner-mark" style="background:${OWN[L.own][1]}" aria-hidden="true"></span><span class="gname"><h3>${L.name}</h3><span class="gsum" id="sgsum-${L.id}"></span></span></summary><div class="sinbody" id="sgrpb-${L.id}"></div></details>`);
  function leverBody(id, walk) {
    const lockP = walk || !!inp.pilotResults;
    if (id === "pilot") return PILOTF.map((f) => one(f, lockP)).join("") + learnHTML(walk) + `<p class="small muted">${inp.pilotResults ? "The pilot has run, so its inputs are locked. Go back to gate 1 to change them." : "The pilot runs before any seats are committed. Its seats are bought for its length at the seat price increase."}</p>`;
    if (id === "rule") return RULE.map((f) => one(f, walk)).join("") + breakEvenHTML();
    if (id === "control") return CTL.map((f) => one(f, walk)).join("") + `<p class="small muted">${ctlNote()}</p>`;
    if (id === "optimize") return OPT.map((f) => one(f, walk)).join("");
    if (id === "planlead") return PLANF.map((f) => one(f, walk)).join("") + `<p class="small muted">Runs when Plan is on: seats right-sized to recent use at each anniversary. The lead's time is paid only when Plan is on.</p>`;
    return "";
  }
  // repaint part of the page and keep the focus on the same box, so tabbing through the numbers keeps its place
  const focusKey = (x) => (x.id ? `#${x.id}` : `${x.dataset.role || ""}|${x.dataset.k || x.dataset.sp || x.dataset.sopt || x.dataset.term || ""}|${x.dataset.si || x.dataset.v || ""}`);
  // A repaint that removes a box someone is typing in can fire that box's change event again: paint that one after.
  const painting = new Set();
  function keepFocus(host, paint) {
    if (painting.has(host)) { window.setTimeout(() => keepFocus(host, paint), 0); return; }
    painting.add(host);
    try {
      const a = document.activeElement, has = !!(a && a !== host && host.contains(a)), key = has ? focusKey(a) : "";
      paint();
      if (!has) return;
      const el = key.startsWith("#") ? document.getElementById(key.slice(1)) : [...host.querySelectorAll("input, button")].find((x) => focusKey(x) === key);
      if (el && host.contains(el) && !el.disabled) el.focus({ preventScroll: true });
    } finally { painting.delete(host); }
  }
  // When each gate comes: its summary and map repaint; the dates under them are a grid of their own
  function ensureTl2() {
    const t = $("seatTl2");
    if (!t || $("seatTl2det")) return;
    t.innerHTML = `<details id="seatTl2det"><summary><h2>When each gate comes</h2><span class="small muted" id="seatTl2sum"></span></summary><div id="seatTl2map"></div>` +
      `<div class="tldates"><div class="tldhead"><h3 id="seatDates" tabindex="-1">Change the dates</h3><p class="muted small">Led by Business, which sets each group's decision date, with the FinOps for AI lead, who sets the seat anniversary. Group 1 goes live at gate 2, when the pilot ends, and months count from then. The release rule decides when groups 2 and 3 go live.</p></div>` +
      `<div class="tlgrid sin" id="seatTl2grid"></div></div></details>`;
    $("seatTl2det").addEventListener("toggle", (e) => { tl2Open = e.target.open; });
  }
  function paintInputs() {
    const walk = !!inp.hist;
    ensureNeeds(); ensureTl2();
    const lk = $("seatLock");
    if (lk) lk.innerHTML = walk ? `<p class="small lockline">Sample results are loaded through month ${inp.hist.data.steps[inp.hist.step].month}. Inputs are locked so every step runs the same plan. Start over at gate 1 to change them.</p>` : "";
    for (const L of LEVERS) {
      const sum = $(`sgsum-${L.id}`);
      if (sum) sum.textContent = leverSum(L.id);
      const body = $(`sgrpb-${L.id}`);
      if (body) keepFocus(body, () => { body.innerHTML = leverBody(L.id, walk); });
    }
    const dg = $("seatTl2grid");
    if (dg) keepFocus(dg, () => { dg.innerHTML = datesHTML(walk); });
    paintSeatNumbers();
  }

  // ---------- Your numbers for the rollout: one tab per role, group by group ----------
  // A change here waits in a copy of the plan. Every change that waits runs once, when you go back or choose Run now.
  const SNUM_TABS = ["business", "it", "users", "finops", "ranges"];
  const LED_BY = { business: "Led by Business", it: "Led by IT", users: "Led by end users", finops: "Led by the FinOps for AI lead" };
  let pendS = null, seatNumTab = "business";
  const pendObj = () => (pendS = pendS || { ...JSON.parse(JSON.stringify({ ...inp, hist: null })), hist: null });
  const curNums = () => pendS || inp;
  const cleanLab = (t) => t.replace(/,? ?(\$|%)$/, "").trim();
  const sameN = (x, y) => (typeof x === "number" && typeof y === "number" ? Math.abs(x - y) < 1e-9 : x === y);
  function seatPendItems() {
    if (!pendS) return [];
    const out = [];
    for (const [k, label, , own] of BILL) if (!sameN(pendS[k], inp[k])) out.push({ name: cleanLab(label), tab: own === "it" ? "it" : "finops" });
    if ((pendS.term === "monthly") !== (inp.term === "monthly")) out.push({ name: "Seat term", tab: "finops" });
    inp.roles.forEach((ro, j) => {
      const pr = pendS.roles[j];
      if (!pr) return;
      for (const [k, label, , own] of ROLEF) if (k !== "month" && !sameN(pr[k], ro[k])) out.push({ name: k === "name" ? `Name of group ${j + 1}` : `${cleanLab(label)}, group ${j + 1}`, tab: own });
    });
    const a = S.seatSpreadsOf(inp), b = S.seatSpreadsOf(pendS);
    for (const [k, name] of SPR) if (!sameSp(a[k], b[k])) out.push({ name: `Range: ${name}`, tab: "ranges" });
    return out;
  }
  const ROLE_KEYS = { business: ["name", "W", "T", "S", "r", "G", "activeLo", "active", "activeHi", "tasksLo", "tasks", "tasksHi"], it: ["seats", "cowork", "creditsTask"], users: ["a", "check", "missMin"] };
  function seatCountIn(t, o) {
    const g = o.roles.length;
    if (t === "business") return (ROLE_KEYS.business.length - 1) * g;
    if (t === "it") return ROLE_KEYS.it.length * g + 1;
    if (t === "users") return ROLE_KEYS.users.length * g;
    if (t === "finops") return BILL.filter((f) => f[3] === "finops" && (f[0] !== "monthlyPrice" || o.term === "monthly")).length + 1;
    return SPR.length;
  }
  const seatCountLine = (o) => { const n = ["business", "it", "users", "finops"].reduce((t, k) => t + seatCountIn(k, o), 0), g = o.roles.length; return `${n} numbers across the bill and ${g} ${g === 1 ? "group" : "groups"}`; };
  const roleCols = (o) => o.roles.map((ro, j) => `<th scope="col" class="num">${j + 1}<span class="small muted block">${esc(ro.name)}</span></th>`).join("");
  function roleTable(o, keys, lock) {
    const rows = ROLEF.filter(([k]) => keys.includes(k)).map(([k, label, kind, own, sym]) => `<tr><th scope="row">${mark(own, sym)} ${label}</th>${o.roles.map((ro, j) => {
      const w = pendS && inp.roles[j] && !sameN(ro[k], inp.roles[j][k]) ? ' class="wait"' : "";
      return kind === "text"
        ? `<td><input type="text" maxlength="40" data-role="${j}" data-k="${k}" aria-label="${label}, group ${j + 1}" value="${esc(ro[k])}"${w}${lock ? " disabled" : ""}></td>`
        : `<td><input type="number" step="any" min="0" data-role="${j}" data-k="${k}" data-kind="${kind}" aria-label="${label}, group ${j + 1}" value="${shown(kind, ro[k])}"${w}${lock ? " disabled" : ""}></td>`;
    }).join("")}</tr>`).join("");
    return `<div class="tablewrap stbl"><table><thead><tr><th scope="col">Group</th>${roleCols(o)}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  const oneN = ([k, label, kind, own], o, lock) => `<label class="grow"><span>${mark(own)} ${label}</span><input type="number" step="any" min="0" data-k="${k}" data-kind="${kind}" id="sn-${k}" value="${shown(kind, o[k])}"${pendS && !sameN(o[k], inp[k]) ? ' class="wait"' : ""}${lock ? " disabled" : ""}></label>`;
  const termSeg = (o, lock) => `<p class="small strong">Seat term</p><div class="seg" role="group" aria-label="Seat term"><button type="button" data-term="annual" aria-pressed="${o.term !== "monthly"}"${lock ? " disabled" : ""}>Annual, held to the anniversary</button><button type="button" data-term="monthly" aria-pressed="${o.term === "monthly"}"${lock ? " disabled" : ""}>Monthly</button></div>`;
  const ncard = (sym, own, title, what, body, today) => `<section class="termcard"><div class="tchead">${sym ? mark(own, sym) : `<span class="owner-mark" style="background:${OWN[own][1]};height:18px" aria-hidden="true"></span>`}<div><h3>${title}</h3><p class="small muted">${what}</p></div></div><div class="sin sinbody">${body}</div>${today ? `<p class="tctoday small"><b>Where it lives today.</b> ${today}</p>` : ""}</section>`;
  const nhead = (own, text) => `<div class="numhead"><span class="owner-mark" style="background:${OWN[own][1]}" aria-hidden="true"></span><div><h2>${LED_BY[own]}</h2><p class="small muted">${text}</p></div></div>`;
  function seatPanelHTML(t, o, lock) {
    if (t === "business") return nhead("business", "The groups, what a correct task is worth and how much people use Copilot.") + `<div class="termgrid">` +
      ncard("", "business", "The groups", "Each group of users is an outcome type in the equation. To leave a group out, set its seats to 0 on the IT tab. Decision dates are on the When each gate comes line.", roleTable(o, ["name"], lock), "") +
      ncard("V", "business", "Value of a correct task", "Labor value plus new value: hourly labor cost times hours today times the AI share times the realized share, plus new value per task.", roleTable(o, ["W", "T", "S", "r", "G"], lock), "Public wage statistics and your own time studies for labor value. Before-and-after results for new value.") +
      ncard("N", "business", "Tasks: how much people use it", "Tasks a week are live seats times the weekly active share times tasks per active user. Each is a range: low, likely and high.", roleTable(o, ["activeLo", "active", "activeHi", "tasksLo", "tasks", "tasksHi"], lock), "The Microsoft Copilot usage report shows enabled and active users. Copilot Analytics in Viva Insights shows use and impact by group.") + `</div>`;
    if (t === "it") return nhead("it", "Seats for each group, Cowork use and other fixed fees.") + `<div class="termgrid">` +
      ncard("", "it", "Seats", "Seats for each group. Annual seats are held to the anniversary.", roleTable(o, ["seats"], lock), "Your rollout plan, then the Licenses page in the Microsoft 365 admin center.") +
      ncard("c", "it", "Cowork credits", "The share of tasks people run in Cowork, and the credits each one uses.", roleTable(o, ["cowork", "creditsTask"], lock), "The Copilot Credit Estimator, then credit use in Cost management in the Microsoft 365 admin center.") +
      ncard("F", "it", "Other fixed fees", "Fixed fees beyond seats and credits.", oneN(BILL.find((f) => f[0] === "otherMonthly"), o, lock), "Your invoices and agreement.") + `</div>`;
    if (t === "users") return nhead("users", "Whether each output is right, and the minutes spent checking it and fixing a wrong one.") + `<div class="termgrid">` +
      ncard("a", "users", "Getting each task right", "The success rate, check minutes per task and the extra minutes a wrong output costs.", roleTable(o, ["a", "check", "missMin"], lock), "Checks on a sample of real outputs, with time logs.") + `</div>`;
    if (t === "finops") return nhead("finops", "The bill: the seat term, seat prices and credit prices.") + `<div class="termgrid">` +
      ncard("q", "finops", "The bill", "Only the increase over what the same users pay today counts.", termSeg(o, lock) + BILL.filter((f) => f[3] === "finops" && (f[0] !== "monthlyPrice" || o.term === "monthly")).map((f) => oneN(f, o, lock)).join("") +
        `<p class="small muted">Microsoft lists no monthly-term price for Microsoft 365 E7, so enter your agreement's price.</p>`, "Your agreement and price list.") + `</div>`;
    return `<section class="termcard"><div class="tchead"><div><h3 id="seatAssume" tabindex="-1">Assumptions: ranges built into the model</h3><p class="small muted">Each future draws one value from every range. None is sourced yet: measure them in the pilot and the first groups, then set them here.</p></div></div><div class="sin sinbody">${spreadsHTML(lock, o)}</div></section>`;
  }
  function paintSeatNumbers() {
    if (!$("seatNumbers")) return;
    const o = curNums(), lock = !!inp.hist, items = seatPendItems(), bar = $("seatNumBar");
    if (bar) bar.innerHTML = lock ? `<span class="chip none">Locked</span><span class="small">Sample results are loaded, so every step runs the same plan. Start over at gate 1 to change these numbers.</span>`
      : items.length ? `<span class="chip watch">${items.length} ${items.length === 1 ? "change waits" : "changes wait"}</span><span class="small">${items.slice(0, 6).map((x) => x.name).join(", ")}${items.length > 6 ? ` and ${items.length - 6} more` : ""}. They run when you go back to the simulator.</span>` +
        `<span class="numbtns"><button type="button" class="btn small primary" data-snum="run">Run now</button><button type="button" class="btn small" data-snum="undo">Undo ${items.length === 1 ? "it" : "them"}</button></span>`
      : `<span class="chip none">No changes waiting</span><span class="small muted">${seatCountLine(o)}.</span>`;
    for (const t of SNUM_TABS) {
      const pn = $(`snump-${t}`);
      if (pn) keepFocus(pn, () => { pn.innerHTML = seatPanelHTML(t, o, lock); });
      const c = $(`snumc-${t}`), w = items.filter((x) => x.tab === t).length;
      if (c) { c.textContent = w ? `${w} waiting` : String(seatCountIn(t, o)); c.classList.toggle("wait", w > 0); }
    }
    const note = $("seatNumNote");
    if (note) note.textContent = inp.pilotResults && !lock ? "Group 1 holds what the pilot measured, and each of those numbers narrows to the pilot's error. Change one by hand and it takes the plan's range again." : "";
    const card = $("seatNumCard"), ch = SPR.filter(([k]) => !sameSp(S.seatSpreadsOf(inp)[k], S.SEAT_SPREADS[k])).length;
    if (card) card.innerHTML = `<div class="numtop"><h3>Your numbers</h3><button type="button" class="btn small" data-snumopen="">Open</button></div><p>${seatCountLine(inp)}.</p>` +
      `<p class="numroles">${[["business", "Business"], ["it", "IT"], ["users", "End users"], ["finops", "FinOps for AI lead"]].map(([t, n]) => `<button type="button" class="who who-${t}" data-snumopen="${t}">${n}</button>`).join("")}</p>` +
      `<p class="muted">${ch ? `${ch} ${ch === 1 ? "range" : "ranges"} changed from default.` : "Every range at its default."}${items.length ? ` ${items.length} ${items.length === 1 ? "change waits" : "changes wait"} to run.` : ""}</p>`;
  }
  // what Control does to seats, in a sentence under its levers
  const ctlNote = () => `When Control is on, the limit caps each person's Cowork credits. At each monthly review, a share of the spare seats in groups live 3 months or more goes to a pool. A group going live, or anyone who needs a seat, takes from the pool before you buy more.${inp.term === "monthly" ? " With a monthly term, seats are already right-sized each month." : keepSeats() ? " Every seat is kept at the anniversary, so the pool stays paid for." : " Right-sizing at the anniversary drops what is left in the pool."}`;
  // groups 2 and 3: learn from the pilot's measured use, or keep their plan until they go live
  function learnHTML(lock) {
    const on = inp.learnGroups !== false;
    return `<p class="small strong mt">Groups 2 and 3</p>` + segOf("learn", "Groups 2 and 3", [["on", "Learn from the pilot"], ["off", "Keep their plan"]], on ? "on" : "off", lock) +
      `<p class="small muted">${on ? "The pilot's read on weekly active use and tasks moves the plan for groups 2 and 3, at gate 1 and at gate 2." : "The pilot reads group 1 only. Groups 2 and 3 keep their plan until they go live, so the pilot cannot stop the rollout on their account."}</p>`;
  }
  // the release rule against break-even: where the rollout likely nets $0
  const breakEvenHTML = () => `<p class="small muted" id="seatBE" aria-live="polite">${breakEvenText()}</p>`;
  function breakEvenText() {
    const p = res && res.policies[sel], be = p ? p.breakEvenActive : null;
    if (be === null || be === undefined || !(inp.ruleOn !== false) || inp.roles.filter((r) => r.seats > 0).length < 2) return "";
    const gap = Math.round((inp.ruleActive - be) * 100);
    return `Break-even: with ${mixName(sel)} the rollout likely nets $0 near <b>${pctText(be)}</b> weekly active use. ${gap > 0 ? `Your rule sits ${gap} ${gap === 1 ? "point" : "points"} above it, a margin for a noisy read.` : gap < 0 ? `Your rule sits ${-gap} ${gap === -1 ? "point" : "points"} below it, so it can release groups that do not pay.` : "Your rule sits at it."}`;
  }
  // the rollout's built-in ranges and weekly noise, as the futures draw them
  const SPR = [
    ["r", "Realized share of saved time", "points below and above plan", 100, "business", "r"],
    ["a", "Success rate", "points below and above plan", 100, "users", "a"],
    ["M", "Cost of a wrong output", "% of plan, low and high", 100, "users", "M"],
    ["H", "Check time per task", "% of plan, low and high", 100, "users", "H"],
    ["cw", "Credits per Cowork task", "% of plan, low and high", 100, "it", "c"],
    ["half", "Weeks to half adoption", "weeks, low and high", 1, "business", "N"],
    ["lift", "Adoption program lift (Optimize)", "% of plan, low and high", 100, "business", "N"],
    ["noise", "Week-to-week noise in time saved", "\u00B1%, one value", 100, "business", "N"],
  ];
  const sameSp = (x, y) => (Array.isArray(x) ? x.every((v, k) => Math.abs(v - y[k]) < 1e-9) : Math.abs(x - y) < 1e-9);
  function spreadsHTML(lock, o = inp) {
    const now = S.seatSpreadsOf(o), ch = new Set(SPR.filter(([k]) => !sameSp(now[k], S.SEAT_SPREADS[k])).map((x) => x[0]));
    const box = (k, i, v, sc, label) => `<input type="number" step="any" min="0" id="ss-${k}-${i}" data-sp="${k}" data-si="${i}" aria-label="${label}" value="${+(v * sc).toFixed(sc === 1 ? 1 : 1)}"${lock ? " disabled" : ""}>`;
    const rows = SPR.map(([k, name, unit, sc, own, sym]) => {
      const v = now[k], d = S.SEAT_SPREADS[k], cells = Array.isArray(v) ? `<td>${box(k, 0, v[0], sc, `${name}, low`)}</td><td>${box(k, 1, v[1], sc, `${name}, high`)}</td>` : `<td colspan="2">${box(k, 0, v, sc, name)}</td>`;
      const def = Array.isArray(d) ? `${+(d[0] * sc).toFixed(1)} and ${+(d[1] * sc).toFixed(1)}` : `${+(d * sc).toFixed(1)}`;
      return `<tr><th scope="row">${mark(own, sym)} ${name}<span class="small muted block">${unit}${ch.has(k) ? ` \u00B7 default ${def}` : ""}</span></th>${cells}<td>${ch.has(k) ? `<span class="chip watch">Changed</span>` : `<span class="chip none">Default</span>`}</td></tr>`;
    }).join("");
    return `<div class="tablewrap stbl"><table><thead><tr><th scope="col">Range</th><th scope="col">Low</th><th scope="col">High</th><th scope="col">From</th></tr></thead><tbody>${rows}</tbody></table></div>` +
      (ch.size ? `<p class="small"><span class="chip watch">${ch.size} changed from default</span> <button type="button" class="linkbtn small" data-sopt="spreadReset" data-v="1"${lock ? " disabled" : ""}>Reset to defaults</button></p>` : "");
  }
  function readSpread(el, o = inp) {
    const k = el.dataset.sp, i = +el.dataset.si, row = SPR.find((x) => x[0] === k), v = Number(el.value);
    if (!row || el.value.trim() === "" || !Number.isFinite(v) || v < 0) return false;
    const now = S.seatSpreadsOf(o), next = Array.isArray(now[k]) ? now[k].slice() : v / row[3];
    if (Array.isArray(next)) next[i] = v / row[3];
    o.spreads = { ...now, [k]: next };
    o.spreads = S.seatSpreadsOf(o);
    return true;
  }
  function readInput(el, o = inp) {
    const k = el.dataset.k, kind = el.dataset.kind, j = el.dataset.role;
    const tgt = j === undefined ? o : o.roles[+j];
    if (kind === undefined) { tgt[k] = el.value.trim().slice(0, 40) || `Group ${+j + 1}`; return true; }
    let v = Number(el.value);
    if (el.value.trim() === "" || !Number.isFinite(v) || v < 0) { el.value = shown(kind, tgt[k]); return false; }
    const asked = kind === "pct" ? v / 100 : ["seats", "ruleWeeks", "pilotWeeks", "pilotSeats", "commitMonth", "month"].includes(k) ? Math.round(v) : v;
    if (kind === "pct") v = Math.min(v, 100) / 100;
    if (k === "seats" || k === "ruleWeeks") v = Math.round(v);
    if (k === "ruleWeeks") v = Math.max(1, Math.min(26, v));
    if (k === "pilotWeeks") v = Math.max(S.PILOT_MIN_WEEKS, Math.min(S.PILOT_MAX_WEEKS, Math.round(v)));
    if (k === "pilotSeats") v = Math.max(10, Math.round(v));
    if (k === "measErr") v = Math.min(v, 0.5);
    if (k === "commitMonth") v = Math.max(1, Math.min(34, Math.round(v)));
    if (k === "month") {
      // decision dates in order: group 2 from month 1, group 3 no sooner than group 2
      v = Math.round(v);
      if (+j === 1) { v = Math.max(1, Math.min(30, v)); if (o.roles[2] && o.roles[2].month < v) o.roles[2].month = v; }
      if (+j === 2) v = Math.max(o.roles[1] ? o.roles[1].month : 1, Math.min(34, v));
    }
    if (Math.abs(v - asked) > 1e-9 && window.SimNotice) {
      const sp = el.closest("label") && el.closest("label").querySelector("span");
      let lab = el.getAttribute("aria-label") || k;
      if (sp) { const c = sp.cloneNode(true); c.querySelectorAll(".tk").forEach((t) => t.remove()); lab = c.textContent.trim(); }
      lab = lab.replace(/, (%|\$)(?=,|$)/, "");
      el.value = shown(kind, v);
      window.SimNotice(`${lab}: ${v < asked ? "capped at" : "raised to"} ${shown(kind, v)}${kind === "pct" ? "%" : ""}, the ${v < asked ? "highest" : "lowest"} the simulator takes.`);
    }
    tgt[k] = v;
    if (j !== undefined) {
      const ro = tgt;
      if (k === "active") { ro.activeLo = Math.min(ro.activeLo, v); ro.activeHi = Math.max(ro.activeHi, v); }
      if (k === "activeLo") { ro.active = Math.max(ro.active, v); ro.activeHi = Math.max(ro.activeHi, ro.active); }
      if (k === "activeHi") { ro.active = Math.min(ro.active, v); ro.activeLo = Math.min(ro.activeLo, ro.active); }
      if (k === "tasks") { ro.tasksLo = Math.min(ro.tasksLo, v); ro.tasksHi = Math.max(ro.tasksHi, v); }
      if (k === "tasksLo") { ro.tasks = Math.max(ro.tasks, v); ro.tasksHi = Math.max(ro.tasksHi, ro.tasks); }
      if (k === "tasksHi") { ro.tasks = Math.min(ro.tasks, v); ro.tasksLo = Math.min(ro.tasksLo, ro.tasks); }
    }
    return true;
  }


  // ---------- Plan, Control and Optimize: the three needs of FinOps for AI, for the rollout ----------
  // As for the custom agent: Plan (4, on by default and kept in the inputs), Control (1) and Optimize (2) each switch on and off. Each
  // need shows its jobs, what it does to this rollout from here, its own levers and where Microsoft helps. Product
  // notes come from Microsoft Learn, November 2026.
  const NEEDS = [
    { id: "plan", bit: 4, dflt: true, name: "Plan", need: "Deciding what to fund", jobs: ["Evaluate", "Forecast", "Transact"], to: "seatSecPlan", lev: "pilot, gate dates and release rule",
      does: "Right-sizes seats to recent use at each anniversary, so the seats you renew match the seats in use. The pilot group, the gates and your release rule frame the rollout either way.",
      short: "the Microsoft Copilot usage report, the Copilot Credit Estimator, Microsoft 365 E7 and AI Flex Plan",
      a365: ["Business Analytics forecasts usage-based spend and tests a spend cap or model mix.", "Frontier"],
      ms: [["Evaluate", [["Microsoft Copilot usage report", "reads the pilot's enabled and active users."], ["Copilot Analytics", "dashboards in Viva Insights read adoption and impact."]]],
        ["Forecast", [["Copilot Credit Estimator", "models Cowork credit use before you buy."], ["Agent 365 Business Analytics", "puts spend, usage and value in one place. It reports value as dollars, assisted hours, success rate and satisfaction. It forecasts usage-based spend from recent use and runs what-ifs on a spend cap or model mix. Seat costs are not included.", "Frontier", "up"]]],
        ["Transact", [["Microsoft 365 E7", "puts Microsoft 365 E5, Copilot, Agent 365 and Microsoft Entra Suite in one license per user."], ["The Licenses page", "assigns seats to people and groups."],
          ["AI Flex Plan", "is one commitment, for one or three years, that pays for Copilot Credits and for Foundry, GitHub AI and Security Copilot use. You buy it through a Microsoft seller."],
          ["Copilot Credits", "also come pay-as-you-go, in prepaid capacity packs or through the Copilot Credit Pre-Purchase Plan."]]]] },
    { id: "control", bit: 1, name: "Control", need: "Keeping spend under control", jobs: ["Observe", "Control", "Report"], to: "seatSecControl", lev: "credit limit and seat reassignment",
      does: "Sets a monthly credit limit for each user and moves idle seats to the groups that need them. Costs admin time each month.",
      short: "cost management in Agent 365, the Licenses page and the Microsoft Copilot usage report",
      a365: ["spending policies set credit limits and alerts for the tenant, groups, users or a shared agent. Included with your Microsoft cloud subscription."],
      ms: [["Observe", [["Microsoft Copilot usage report", "shows who went 28 days without using Copilot."], ["Copilot Analytics", "shows credit use by agent, service and user on its Consumption Dashboard."]]],
        ["Control", [["Cost management in Agent 365", "keeps usage-billed Copilot services off until an admin creates a spending policy. Policies set monthly credit limits and alerts for the tenant, groups, users or a shared agent. It is included with your Microsoft cloud subscription.", "", "up"],
          ["The Licenses page", "moves seats from people who stopped using Copilot to people who need one."]]],
        ["Report", [["Cost management in Agent 365", "shows Copilot Credit use by user, group, agent and service. An Agent 365 license, on its own or in Microsoft 365 E7, adds cost views for non-Microsoft agents and AI services."]]]] },
    { id: "optimize", bit: 2, name: "Optimize", need: "Getting more from what you spend", jobs: ["Model", "Code", "Process"], to: "seatSecOptimize", lev: "adoption program",
      does: "Runs an adoption program that lifts active use. Costs a one-time amount per seat.",
      short: "the Copilot Success Kit, Organizational Messages and the Copilot Dashboard",
      a365: ["Business Analytics ties spend to use cases and value signals, and its recommendations show what to grow.", "Frontier"],
      ms: [["Model", [["Model access in spending policies", "sets which model families each group can use in Cowork, which also limits what Auto can pick.", "Rolling out"]]],
        ["Code", [["", "Microsoft runs this job inside Copilot."]]],
        ["Process", [["The Copilot Success Kit and Organizational Messages", "help people start."], ["The Copilot Dashboard", "in Viva Insights tracks adoption and impact."], ["Agent 365 Business Analytics", "ties spend to use cases and value signals, and its recommendations show what to grow.", "Frontier", "up"]]]] },
  ];
  const planOn = () => inp.plan !== false;
  const onBit = (bit, s = sel) => (bit === 4 ? planOn() : (s & bit) === bit);
  // a policy set's name with Plan as it is now, the set with neither Control nor Optimize, and whether seats are kept at each anniversary
  const mixName = (k) => S.mixName(k, planOn());
  const base0 = () => (planOn() ? "Plan only" : "alerts only");
  const keepSeats = () => inp.renewRule === "keep" || !planOn();
  // the selected set with Plan switched the other way, run once per set and inputs
  function planAlt() {
    if (!res) return null;
    if (!res.planAlt || res.planAlt.sel !== sel) res.planAlt = S.seatPlanAlt(inp, sel);
    return res.planAlt;
  }
  // The story's Control and Optimize cards: the Microsoft products that do each job, and what each need does at every gate.
  // From Microsoft Learn, November 2026.
  const NEED_STORY = {
    plan: {
      products: [["The Copilot Credit Estimator", "models Cowork credit use before you buy."],
        ["The Microsoft Copilot usage report", "reads enabled and active users, so each anniversary renews the seats in use."],
        ["Microsoft 365 E7", "puts Microsoft 365 E5, Copilot, Agent 365 and Microsoft Entra Suite in one license per user."],
        ["AI Flex Plan", "is one commitment, for one or three years, that pays for Copilot Credits and for Foundry, GitHub AI and Security Copilot use."]],
      gates: ["Estimate Cowork credits before you buy, and size the pilot group from them.",
        "Buy seats for group 1 from the pilot's active use.",
        "Group 2's seats are sized from the use group 1 shows.",
        "With every group live, the usage report shows the seats in use.",
        "At the anniversary, right-size seats to recent use plus headroom.",
        "At each renewal, right-size again from actuals."],
      off: ["The pilot group still runs. Without Plan, nothing is set up to right-size seats later.",
        "Group 1's seats are bought at go-live and kept.",
        "Seats for group 2 are bought in full, whatever use group 1 shows.",
        "With every group live, idle seats stay on the bill.",
        "No right-sizing at the anniversary: every seat is kept.",
        "No right-sizing at renewal: idle seats renew too."],
      note: "",
    },
    control: {
      products: [["Cost management in Agent 365", "shows Copilot Credits by user, group and agent, and sets spending limits for people, groups or a shared agent. It is included with your Microsoft cloud subscription. An Agent 365 license adds cost views for non-Microsoft agents and AI services."],
        ["The Licenses page", "moves idle seats to people who need one."],
        ["The Microsoft Copilot usage report", "shows who went 28 days without using Copilot."]],
      gates: ["Set a monthly credit limit for pilot users before they start using Cowork.",
        "Set the credit limit and the monthly seat review for each group before it goes live.",
        "Spare seats in live groups move to the next group before you buy more.",
        "With every group live, the credit limit holds heavy Cowork use, and you see who is near it.",
        "Seat reviews show the spare seats before you commit to the next term.",
        "Reclaim seats from people who went 28 days without using Copilot."],
      note: "",
    },
    optimize: {
      products: [["The Copilot Success Kit and Organizational Messages", "in the usage report help people start."],
        ["The Copilot Dashboard in Viva Insights", "tracks adoption and impact."],
        ["Agent 365 Business Analytics", "(Frontier) ties spend to use cases and value signals, and its recommendations show what to grow."]],
      gates: ["Plan the adoption program now, so each group starts with it on day one.",
        "Budget the program per seat for each group before it goes live.",
        "Each new group starts with the program, so active use climbs sooner.",
        "Track active use in the Copilot Dashboard, and focus on the groups that lag.",
        "More active users means more of the seats you hold earn their price.",
        "Active use shows how many seats are worth renewing."],
      note: "",
    },
  };
  const needCost = (bit) => (bit === 4 ? (num(inp.planMonthly, 0) > 0 ? `${money(num(inp.planMonthly, 0))} a month of FinOps for AI lead time` : "the FinOps for AI lead's time, set to $0 here") : bit === 1 ? `${money(num(inp.controlMonthly, 0))} a month in admin time` : `${money(num(inp.adoptCost, 0))} a seat, once, for the adoption program`);
  const endTxt = (v) => (v < 0 ? `a loss of ${ends(-v)}` : ends(v));
  const nextSets = (s = sel) => [1, 2].filter((b) => !onBit(b, s)).map((b) => s | b);
  const addsText = (d) => (money(Math.abs(d)) === money(0) ? "leaves the likely value unchanged" : d >= 0 ? `adds likely <b>${money(d)}</b>` : `lowers the likely value by <b>${money(-d)}</b>`);
  // a measure with one need on, against Plan only; when the two read the same on screen, say so
  const vsPlan = (now, was) => (now === was ? `<b>${now}</b>, the same as with ${base0()}` : `<b>${now}</b>, against ${was} with ${base0()}`);
  function moveText(bit) {
    const cur = res.policies[sel], alt = bit === 4 ? planAlt() : null, on = onBit(bit);
    const w = bit === 4 ? (on ? cur : alt) : res.policies[sel | bit], wo = bit === 4 ? (on ? alt : cur) : res.policies[sel & ~bit], d = w.net.p50 - wo.net.p50;
    const v = on ? ["Adds", "Lowers", "goes", "stays"] : ["Would add", "Would lower", "would go", "would stay"];
    const head = d >= 0 ? `${v[0]} likely <b>${money(d)}</b>` : `${v[1]} the likely value by <b>${money(-d)}</b>`;
    const a = wo.lossChance, b = w.lossChance;
    return `${head}, and ${Math.round(a * 100) === Math.round(b * 100) ? `the chance of a loss ${v[3]} at ${odds(b)}` : `the chance of a loss ${v[2]} from ${odds(a).replace(/ in 100$/, "")} to ${odds(b)}`}.`;
  }
  // Each task's likely net in each group, before the seat price: success x value - misses - check time - Cowork credits.
  // When it is below $0 in every group, more use only adds to the loss, and Control and Optimize can't make the rollout pay.
  function taskGap() {
    if (!res) return null;
    const price = Number.isFinite(inp.creditPrice) ? inp.creditPrice : 0.01;
    const gs = (inp.roles || []).filter((ro) => ro && ro.seats > 0).map((ro) => {
      const V = ro.W * ro.T / 60 * ro.S * ro.r + ro.G, M = (Number.isFinite(ro.missMin) ? ro.missMin : 3) / 60 * ro.W, H = ro.check / 60 * ro.W;
      return { seats: ro.seats, net: ro.a * V - (1 - ro.a) * M - H - ro.cowork * ro.creditsTask * price };
    });
    if (!gs.length || gs.some((x) => !(x.net < 0))) return null;
    const seats = gs.reduce((t, x) => t + x.seats, 0);
    return { net: gs.reduce((t, x) => t + x.net * x.seats, 0) / seats };
  }
  function needLine(n) {
    if (!res) return "Running the simulation&hellip;";
    if (n.bit === 4) return `${moveText(4)} Costs ${needCost(4)}.`;
    if (!n.bit) {
      const q = pilotOf();
      if (stepNow() === 0 && q) return `Here: the low end is ${endTxt(q.first.net.p10)} with the pilot and ${endTxt(q.straight.net.p10)} without it.`;
      return res.ruleOn ? "Here: groups 2 and 3 go live only once your release rule holds." : "Here: your release rule is off, so groups go live on their decision dates.";
    }
    const gap = taskGap();
    if (gap) return `Can't make this rollout pay: each task loses about ${dollars(-gap.net)} before the seat price. Costs ${needCost(n.bit)}.`;
    return `${moveText(n.bit)} Costs ${needCost(n.bit)}.`;
  }
  // the three needs on the setup page, from the same list as the need boxes: Plan on, Control and Optimize off, as the simulator first opens
  const needCardsHTML = () => NEEDS.map((n) => `<div class="needcard${n.dflt ? " on" : ""}">` +
    `<div class="needtop"><h3>${n.name}<span class="needwhat">${n.need}</span></h3><span class="chip none">${n.dflt ? "On by default" : "Switch on or off"}</span></div>` +
    `<p class="needjobs">${n.jobs.join(DOT)}</p><p class="ncdo">${n.does}</p>` +
    `<p class="ncms"><b>Where Microsoft helps:</b> ${cap(n.short)}.</p></div>`).join("");
  function needsHTML() {
    return NEEDS.map((n) => `<section class="needbox" id="sneed-${n.id}" aria-labelledby="sneedh-${n.id}">` +
      `<div class="needtop"><h3 id="sneedh-${n.id}">${n.name}<span class="needwhat">${n.need}</span></h3>` +
      (n.bit ? `<button type="button" class="switch nsw" role="switch" aria-checked="false" data-sneed="${n.bit}" aria-label="${n.name}: ${n.need.toLowerCase()}"><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="nswt">Off</span></button>`
        : `<span class="chip none">On by default</span>`) + `</div>` +
      `<p class="needjobs">${n.jobs.join(DOT)}</p><p class="needadd" id="sneedadd-${n.id}"></p>` +
      `<div class="needlevers">${LEVERS.filter((L) => L.need === n.id).map(leverHTML).join("")}</div>` +
      `<details class="mshelp"><summary>Where Microsoft helps</summary><dl>${G.msItems(n.ms)}</dl><p class="needsrc">From Microsoft Learn, November 2026.</p></details></section>`).join("");
  }
  // the need boxes, built once: one lever open at a time
  function ensureNeeds() {
    const host = $("seatNeeds");
    if (!host || host.firstChild) return;
    host.innerHTML = needsHTML();
    host.querySelectorAll("details.lever").forEach((d) => d.addEventListener("toggle", () => {
      if (d.open) host.querySelectorAll("details.lever[open]").forEach((x) => { if (x !== d) x.open = false; });
    }));
  }
  function renderNeeds() {
    const host = $("seatNeeds");
    if (!host) return;
    ensureNeeds();
    for (const n of NEEDS) {
      const box = $(`sneed-${n.id}`), add = $(`sneedadd-${n.id}`);
      if (!box || !add) continue;
      const on = !n.bit || onBit(n.bit);
      box.classList.toggle("on", on);
      const b = box.querySelector("button[data-sneed]");
      if (b) { b.setAttribute("aria-checked", String(on)); b.querySelector(".nswt").textContent = on ? "On" : "Off"; }
      add.innerHTML = needLine(n);
    }
  }

  // ---------- running ----------
  function setBusy(on) { busy = on; $("seatresults").setAttribute("aria-busy", String(on)); $("seatresults").classList.toggle("busy", on); }
  function run(note, detail) {
    const v = ++version;
    setBusy(true);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (v !== version) return;
      res = S.runSeats(inp, sel);
      setBusy(false);
      $("seatLoading").hidden = true; $("seatBody").hidden = false;
      logStep(stepNow(), res);
      renderAll();
      const p = res.policies[sel];
      $("seatAnnounce").textContent = `${note || "Range ready"}. ${mixName(sel)}: likely net value ${money(p.net.p50)}, chance of losing money ${odds(p.lossChance)}.${detail ? ` ${detail}` : ""}`;
    }, 30);
  }
  function changed() { saveInp(); $("seatReset").disabled = false; run("Updated"); }

  // ---------- gate 1: the pilot ----------
  // Before pilot results the rollout sits at gate 1 and the engine runs a pilot group in every future.
  // Sample results (illustrative) load every reading the pilot takes in group 1, and move it to gate 2.
  const stepNow = () => (inp.hist ? inp.hist.step : inp.pilotResults ? 1 : 0);
  const STEP_GATE = { 0: 1, 1: 2, 2: 3, 3: 3, 4: 4, 5: 5, 6: 6 };
  const gateNow = () => STEP_GATE[stepNow()];
  const pilotOf = () => (res && res.pilot ? res.pilot.policies[sel] : null);
  const aWeeks = (w) => `${/^(8|11|18)$/.test(String(w)) ? "an" : "a"} ${w}-week`;
  function loadPilot(on) {
    if (on && !inp.pilotResults) {
      inp = S.seatPilotLoad(inp, S.seatSampleReadings(inp));
    } else if (!on && (inp.pilotResults || inp.hist)) {
      if (inp.hist) inp = { ...inp.hist.base, plan: inp.plan !== false, hist: null };
      if (inp.pilotResults) { Object.assign(inp.roles[0], inp.pilotResults.saved); inp.pilotResults = null; }
      inp.pilotMeas = null;
    } else return;
    paintInputs(); saveInp(); $("seatReset").disabled = false;
    run(on ? "Gate 1 to gate 2: sample pilot results loaded" : "Pilot results removed: back to gate 1");
  }
  // what the pilot did to the plan for groups 2 and 3
  function learnLine() {
    const r = res ? res.roles.filter((ro) => ro.seats > 0) : [];
    if (r.length < 2) return "";
    if (inp.learnGroups === false) return "Groups 2 and 3 keep their plan until they go live.";
    const later = r.slice(1), one = (ro) => `${pctText(ro.active)} weekly active and ${ro.tasks.toFixed(1)} tasks a week`;
    if (later.every((ro) => one(ro) === one(later[0]))) return `${later.length > 1 ? "Groups 2 and 3 move" : "Group 2 moves"} with it: ${later.length > 1 ? "both now plan" : "it now plans"} on ${one(later[0])}.`;
    return `Groups 2 and 3 move with it: ${later.map((ro) => `${esc(ro.name)} now plans on ${one(ro)}`).join("; ")}.`;
  }
  // the release rule against break-even, in one sentence
  function ruleVsBreakEven(p) {
    const be = p.breakEvenActive;
    if (be === null) return "";
    const gap = Math.round((inp.ruleActive - be) * 100);
    if (gap > 15) return "That is well above break-even, so it holds back some groups that would pay.";
    if (gap > 5) return `That sits ${gap} points above break-even, a margin for a noisy read.`;
    return gap < -5 ? "That sits below break-even, so it can release groups that do not pay." : "That sits close to break-even.";
  }
  function seatPilotCheck() {
    const p = res.policies[sel], pr = inp.pilotResults;
    return { fcst: p.netMean, ok: p.netMean >= 0, active: pr.active, tasks: pr.tasks, planActive: pr.planActive, planTasks: pr.planTasks, reads: readsOf() };
  }
  // what the pilot read in group 1 against the plan, for the readings still in the inputs (a number changed by hand
  // after the pilot is the plan's again)
  function readsOf() {
    const pr = inp.pilotResults, pm = inp.pilotMeas || {}, r0 = inp.roles[0], sv = pr ? pr.saved : {}, out = [];
    if (!pr) return out;
    const on = (k) => Number.isFinite(pm[k]) && S.nearTo(r0[k], pm[k]), Lof = (ro) => ro.W * ro.T / 60 * ro.S;
    // sessions saved before every reading was kept carry active share and tasks only
    const old = !inp.pilotMeas;
    if (old || Number.isFinite(pm.active)) out.push({ k: "active", text: `weekly active share <b>${pctText(pr.active)}</b> (plan ${pctText(pr.planActive)})` });
    if (old || Number.isFinite(pm.tasks)) out.push({ k: "tasks", text: `<b>${pr.tasks.toFixed(1)}</b> tasks per active user a week (plan ${pr.planTasks.toFixed(1)})` });
    if (Number.isFinite(pm.half)) out.push({ k: "half", text: `half of lasting use by week <b>${+pm.half.toFixed(1)}</b>` });
    if (on("r")) out.push({ k: "r", text: `value of a correct task <b>${dollars(Lof(r0) * r0.r + r0.G)}</b> (plan ${dollars(Lof(r0) * sv.r + r0.G)})` });
    if (on("a")) out.push({ k: "a", text: `success <b>${pct1(r0.a)}</b> (plan ${pct1(sv.a)})` });
    if (on("check")) out.push({ k: "check", text: `check time <b>${+r0.check.toFixed(2)}</b> minutes a task (plan ${+sv.check.toFixed(2)})` });
    if (on("missMin")) out.push({ k: "missMin", text: `a wrong output costs <b>${+r0.missMin.toFixed(2)}</b> extra minutes (plan ${+sv.missMin.toFixed(2)})` });
    if (on("creditsTask")) out.push({ k: "creditsTask", text: `<b>${whole(r0.creditsTask)}</b> credits per Cowork task (plan ${whole(sv.creditsTask)})` });
    return out;
  }
  const readsText = (pc) => { const t = pc.reads.map((x) => x.text); return t.length > 1 ? `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]}` : t.join(""); };
  // the plan's estimates the results did not replace
  const notRead = (pc) => { const ks = new Set(pc.reads.map((x) => x.k)), miss = [["active", "weekly active use"], ["tasks", "tasks per user"], ["r", "value"], ["a", "success"], ["missMin", "misses"], ["check", "check time"], ["creditsTask", "credits per task"]].filter(([k]) => !ks.has(k)).map(([, t]) => t);
    return miss.length ? `${cap(miss.length > 1 ? `${miss.slice(0, -1).join(", ")} and ${miss[miss.length - 1]}` : miss[0])} ${miss.length > 1 ? "are" : "is"} still the plan's estimate${miss.length > 1 ? "s" : ""}.` : ""; };

  // ---------- the sample walk: gates 3 to 6 with results to date ----------
  // After gate 2, one sample future of the rollout (run on ${walkMix()}) supplies the months already past at each step.
  // Steps: 2 the gate 3 decision date, 3 the month group 2 opened (after a hold), 4 group 3, 5 the anniversary, 6 the renewal.
  const walkData = () => (inp.hist ? inp.hist.data : null);
  // the sample future runs on no Control or Optimize, with Plan as it was when the walk began
  const walkSampleOf = (b) => Object.assign(S.seatWalkSample(b), { plan: b.plan !== false });
  const walkMix = () => S.mixName(0, !(walkData() && walkData().plan === false));
  const baseOf = (cur) => (cur.hist ? cur.hist.base : { ...cur, hist: null });
  function planMonths() {
    const m = {}, K = res.contract;
    if (res.roles.length > 1) m[2] = res.dates[0];
    m[5] = K.commit;
    if (K.t2) m[6] = K.renew;
    return m;
  }
  const monthsNow = () => (walkData() ? walkData().months : planMonths());
  const walkSteps = () => Object.keys(monthsNow()).map(Number).sort((a, b) => a - b);
  const nextStepOf = (step) => { const s = walkSteps().filter((x) => x > step); return s.length ? s[0] : null; };
  const prevStepOf = (step) => { const s = walkSteps().filter((x) => x < step); return s.length ? s[s.length - 1] : 1; };
  const lastStep = () => Math.max(...walkSteps());
  // a step that shares its months with the step before (the anniversary in the same month as gate 4) loads none of its own
  const ownMonths = (step) => !(step === 5 && walkData() && walkData().steps[5] && walkData().steps[5].came.weeks === 0);
  function walkOf(step) {
    const month = monthsNow()[step], gate = STEP_GATE[step], pair = gate === 3 && res.together;
    return { step, gate, month, pair, label: step === 5 && !ownMonths(5) ? "the seat anniversary" : `month ${month}`,
      load: `${pair ? "Gates 3 and 4" : `Gate ${gate}`}, month ${month}` };
  }
  function walkLabel(step) {
    if (step === 0) return "Gate 1, before the pilot";
    if (step === 1) return "Gate 2, after the pilot";
    const W = walkOf(step);
    return `${W.pair ? "Gates 3 and 4" : `Gate ${W.gate}`}, month ${W.month}`;
  }
  // the rollout as it stood at gate 2, with one step's results to date and measured terms
  function walkStepInp(step, cur = inp, data = null) {
    const base = baseOf(cur), dd = data || (cur.hist ? cur.hist.data : walkSampleOf(base)), x = dd.steps[step];
    // Plan is a switch, like Control and Optimize: it keeps its setting from step to step
    return { ...base, plan: cur.plan !== false, hist: { step, H: x.H, path: dd.path, state: x.state, meas: x.meas, data: dd, base } };
  }
  function walkTo(step) {
    if (busy || !res) return;
    const cur = stepNow();
    if (step === cur) return;
    if (step === 0) { loadPilot(false); return; }
    if (step === 1) {
      if (cur === 0) { loadPilot(true); return; }
      inp = { ...inp.hist.base, plan: inp.plan !== false, hist: null }; paintInputs();
      run("Back to gate 2: results after the pilot", "Results to date removed. The rollout runs again from go-live at the pilot's numbers.");
      return;
    }
    if (cur === 0) return;
    setBusy(true);
    $("seatAnnounce").textContent = "Loading the sample results";
    window.setTimeout(() => {
      inp = walkStepInp(step); busy = false; paintInputs();
      const W = walkOf(step);
      run(step < cur ? `Back to ${W.load.toLowerCase()}` : `${W.load}: sample results loaded`);
    }, 30);
  }
  // for short demos: load every sample result through the last step, logging the range at each step on the way
  function walkJump() {
    const from = stepNow();
    if (busy || !res || from < 1) return;
    setBusy(true);
    $("seatAnnounce").textContent = "Loading every sample result";
    window.setTimeout(() => {
      const data = inp.hist ? inp.hist.data : walkSampleOf(baseOf(inp));
      const steps = Object.keys(data.months).map(Number).sort((a, b) => a - b), last = steps[steps.length - 1];
      let cur = inp;
      for (const st of steps.filter((x) => x > from && x < last)) { cur = walkStepInp(st, cur, data); const r = S.runSeats(cur); logStepAt(st, r, cur); }
      inp = walkStepInp(last, cur, data); busy = false; paintInputs();
      run(`Jumped to gate ${STEP_GATE[last]}: every sample result through month ${data.months[last]} loaded`);
    }, 30);
  }
  // the range at each step, as shown
  const walkLog = [];
  function logStepAt(step, r, cur) {
    const p = r.policies[sel];
    walkLog.length = Math.min(walkLog.length, step);
    walkLog[step] = { step, label: step <= 1 ? walkLabel(step) : (() => { const m = cur.hist.data.months[step], gt = STEP_GATE[step]; return `${gt === 3 && r.together ? "Gates 3 and 4" : `Gate ${gt}`}, month ${m}`; })(),
      p10: p.net.p10, p50: p.net.p50, p90: p.net.p90, loss: p.lossChance, pol: sel, y1: p.y1.p50, y1hi: p.y1.p90, own: !(step === 5 && cur.hist && cur.hist.data.steps[5].came.weeks === 0) };
  }
  const logStep = (step, r) => logStepAt(step, r, inp);
  const prevLog = (step) => { for (let k = step - 1; k >= 0; k--) if (walkLog[k] && walkLog[k].own) return walkLog[k]; return null; };
  function renderRange() {
    const host = $("seatStoryRange");
    if (!host) return;
    const rows = walkLog.filter((x) => x && x.own);
    if (rows.length < 2) { host.hidden = true; host.innerHTML = ""; return; }
    host.hidden = false;
    const lo = Math.min(0, ...rows.map((x) => x.p10)), hi = Math.max(0, ...rows.map((x) => x.p90)), span = hi - lo || 1;
    const x = (v) => (((v - lo) / span) * 100).toFixed(2), now = stepNow(), nowRow = ownMonths(now) ? now : prevStepOf(now);
    host.innerHTML = `<h2 id="srngH">How the range narrowed</h2><p class="small muted">Net value over 36 months at each step, 80 in 100 futures, with the likely value marked. The dashed line is $0.</p>` +
      `<ol class="rngrows" aria-labelledby="srngH">${rows.map((r) => `<li class="rngrow${r.step === nowRow ? " now" : ""}">` +
        `<span>${r.label}${r.pol !== sel ? ` <span class="muted">(${mixName(r.pol)})</span>` : ""}</span>` +
        `<span class="rngtrack" aria-hidden="true"><span class="rngzero" style="inset-inline-start:${x(0)}%"></span><span class="rngbar" style="inset-inline-start:${x(r.p10)}%;width:${(+x(r.p90) - +x(r.p10)).toFixed(2)}%"></span><span class="rngmed" style="inset-inline-start:${x(r.p50)}%"></span></span>` +
        `<span class="num">${ends(r.p10)} to ${ends(r.p90)}${DOT}likely ${money(r.p50)}${DOT}loss ${odds(r.loss)}</span></li>`).join("")}</ol>`;
  }
  // the walk's buttons, for the story and the full simulator
  function walkButtons(step, story) {
    const b = (k, text, cls) => `<button type="button" class="btn${cls ? ` ${cls}` : ""}" data-swalk="${k}">${text}</button>`;
    let out = "";
    const last = lastStep(), nx = nextStepOf(step), pv = prevStepOf(step);
    if (step >= 1 && nx !== null) out += b(nx, `${walkOf(nx).load}: sample results`, "primary");
    if (step >= 1 && nx !== null && nx < last) out += b("jump", `Jump to gate ${STEP_GATE[last]}`);
    if (step >= 2) out += b(pv, pv === 1 ? "Back to gate 2" : `Back to ${walkOf(pv).load.toLowerCase()}`);
    if (step >= 2 && step === last) out += b(0, "Start over at gate 1");
    return out + (story ? "" : `<span class="small muted">Sample results for this rollout, one future run on ${walkMix()}.</span>`);
  }
