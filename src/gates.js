// The six gates an AI project walks through: one question each, the terms of the equation it proves,
// and who leads it. Shared by the setup page and both simulator views. This file holds text and layout
// only. Every number on a gate card comes from the latest run, passed in by the view that owns it.
window.Gates = (() => {
  "use strict";
  const LEADS = {
    business: { name: "Business", css: "var(--own-business)" },
    it: { name: "IT", css: "var(--own-it)" },
    finops: { name: "FinOps for AI lead", css: "var(--own-finops)" },
  };
  const LIST = [
    { n: 1, name: "Pilot", lead: "business", q: "Is it worth testing, and what must the pilot prove?" },
    { n: 2, name: "Production", lead: "business", q: "What will each outcome cost at scale, and what will it return?" },
    { n: 3, name: "Expand", lead: "business", q: "Is the proof holding in real use?" },
    { n: 4, name: "Scale", lead: "it", q: "Does it hold at full volume, with spend under control?" },
    { n: 5, name: "Commit", lead: "finops", q: "How much spend can we commit for a term?" },
    { n: 6, name: "Renew", lead: "finops", q: "Keep, resize, switch or stop?" },
  ];
  const CURRENT = 1; // a plan starts at gate 1, the pilot. A view passes current() as it moves on.
  const chip = (sym, css) => `<span class="tk" style="--tc:${css}" aria-hidden="true">${sym}</span>`;

  // Setup page: six tiles. rows[i] = { proves: html, does: text }.
  function tiles(rows) {
    return `<ol class="gtiles">${LIST.map((g, i) => {
      const lead = LEADS[g.lead], r = rows[i];
      return `<li class="gtile" style="--tc:${lead.css}">` +
        `<p class="gtname"><span class="gnum" aria-hidden="true">${g.n}</span><span><span class="sr-only">Gate ${g.n}: </span>${g.name}</span></p>` +
        `<p class="gq">${g.q}</p>` +
        `<p class="gprov"><span class="lbl">Proves</span>${r.proves}</p>` +
        `<p><span class="lbl">The simulator</span>${r.does}</p>` +
        `<p class="glead">Led by <b>${lead.name}</b></p></li>`;
    }).join("")}</ol>`;
  }

  // One gate bar and the card under it, for one view.
  // o = { bar, panel, prefix, status(n) -> text, info(n) -> { proves, takes, lead?, shows: [html], note? }, current() -> gate }
  function view(o) {
    const { bar, panel, prefix } = o;
    const stateOf = (n) => { const c = o.current ? o.current() : CURRENT; return n < c ? "past" : n === c ? "now" : "next"; };
    let open = 0;
    if (!panel.id) panel.id = `${prefix}-panel`;
    const live = document.createElement("p");
    live.className = "sr-only"; live.setAttribute("aria-live", "polite");
    bar.insertAdjacentElement("afterend", live);
    function paintBar() {
      const steps = LIST.map((g) => {
        const st = stateOf(g.n), lead = LEADS[g.lead];
        return `<li><button type="button" class="gstep ${st}" data-gate="${g.n}" aria-expanded="${open === g.n}" aria-controls="${panel.id}"${st === "now" ? ' aria-current="step"' : ""} style="--tc:${lead.css}">` +
          `<span class="gnum" aria-hidden="true">${g.n}</span>` +
          `<span class="gtext"><span class="gname"><span class="sr-only">Gate ${g.n}, </span>${g.name}</span><span class="gstat">${o.status(g.n)}</span></span>` +
          `<span class="sr-only">. Led by ${lead.name}.</span></button></li>`;
      }).join("");
      bar.innerHTML = `<div class="gbhead"><h2>The six gates</h2>` +
        `<p class="small muted">Each gate asks one question and proves part of the equation. Select a gate to see what it takes.</p>` +
        `<button type="button" class="btn small noprint" data-gwalk aria-controls="${panel.id}" aria-expanded="${open > 0}">${open ? "Hide the gate card" : "Walk the gates"}</button></div>` +
        `<ol class="gsteps">${steps}</ol>`;
    }
    function paintPanel() {
      if (!open) { panel.hidden = true; panel.innerHTML = ""; return; }
      const g = LIST[open - 1], lead = LEADS[g.lead], d = o.info(open), prev = LIST[open - 2], next = LIST[open];
      const shows = `${d.lead ? `<p>${d.lead}</p>` : ""}<ul>${d.shows.map((x) => `<li>${x}</li>`).join("")}</ul>`;
      panel.hidden = false;
      panel.innerHTML = `<div class="gcard" style="--tc:${lead.css}" role="region" aria-labelledby="${prefix}-title">` +
        `<div class="ghead"><div><p class="gkick">Gate ${g.n} of ${LIST.length}</p><h3 id="${prefix}-title" tabindex="-1">${g.name}</h3><p class="gq">${g.q}</p></div>` +
        `<p class="glead">Led by <b>${lead.name}</b></p></div>` +
        `<div class="gcols"><div><p class="lbl">Proves</p><p class="gprov">${d.proves}</p></div>` +
        `<div><p class="lbl">What it takes</p><p>${d.takes}</p></div>` +
        `<div><p class="lbl">The simulator shows</p>${shows}</div></div>` +
        (d.note ? `<p class="gnote small muted">${d.note}</p>` : "") +
        `<div class="gnav">` +
        (prev ? `<button type="button" class="btn small" data-gnav="${prev.n}" data-dir="prev"><span aria-hidden="true">\u2039</span> Gate ${prev.n}: ${prev.name}</button>` : "") +
        (next ? `<button type="button" class="btn small" data-gnav="${next.n}" data-dir="next">Gate ${next.n}: ${next.name} <span aria-hidden="true">\u203A</span></button>` : "") +
        `<span class="spacer"></span><button type="button" class="btn small" data-gnav="0">Close</button></div></div>`;
    }
    function render() { paintBar(); paintPanel(); }
    function go(n, focus) {
      const was = open;
      open = n;
      render();
      live.textContent = n ? `Gate ${n} of ${LIST.length}: ${LIST[n - 1].name}.` : "Gate card closed.";
      if (focus === "step") { const b = bar.querySelector(`[data-gate="${n || was}"]`); if (b) b.focus(); }
      else if (focus === "title") { const t = document.getElementById(`${prefix}-title`); if (t) t.focus(); }
      else if (focus === "prev" || focus === "next") {
        const b = panel.querySelector(`[data-dir="${focus}"]`) || panel.querySelector("[data-dir]");
        if (b) b.focus();
      }
    }
    bar.addEventListener("click", (e) => {
      const s = e.target.closest("[data-gate]");
      if (s) { const n = +s.dataset.gate; go(open === n ? 0 : n, "step"); return; }
      if (e.target.closest("[data-gwalk]")) {
        if (open) go(0, null); else go(1, "title");
        const w = bar.querySelector("[data-gwalk]"); if (w && !open) w.focus();
      }
    });
    panel.addEventListener("click", (e) => {
      const b = e.target.closest("[data-gnav]");
      if (!b) return;
      const n = +b.dataset.gnav;
      if (!n) go(0, "step"); else go(n, b.dataset.dir);
    });
    panel.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { e.preventDefault(); go(0, "step"); } });
    return { render, go, isOpen: () => open };
  }

  // When each gate comes: one axis of months from go-live, one row per clock. The pilot is a time box
  // before go-live; gates 3 and 4 open on proof, each with a decision date; gates 5 and 6 follow the
  // contract calendar. Layout only: the view that owns the run passes every number and sentence in.
  // d = { id, pilotMonths, rows: [{ gates: [n], name, clock, text, now, items: [item] }] }
  // item = { kind: "bar" | "band" | "dot" | "date" | "stop", from, to, at, n, lead, label, open, now }
  function timeline(d) {
    const lo = -Math.max(2, d.pilotMonths) - 0.6, hi = 36.6;
    const x = (m) => (((Math.max(lo, Math.min(hi, m)) - lo) / (hi - lo)) * 100).toFixed(2);
    const w = (a, b) => (+x(b) - +x(a)).toFixed(2);
    const tc = (lead) => (LEADS[lead] || LEADS.business).css;
    const item = (it) => {
      if (it.kind === "bar" || it.kind === "band") return `<span class="tl${it.kind}${it.open ? " open" : ""}${it.light ? " light" : ""}" style="--tc:${tc(it.lead)};inset-inline-start:${x(it.from)}%;width:${w(it.from, it.to)}%">${it.label ? `<span>${it.label}</span>` : ""}</span>`;
      if (it.kind === "now") return `<span class="tlnow" style="inset-inline-start:${x(it.at)}%"></span>`;
      if (it.kind === "dot") return `<span class="tldot${it.now ? " now" : ""}" style="--tc:${tc(it.lead)};inset-inline-start:${x(it.at)}%">${it.n}</span>`;
      if (it.kind === "date") return `<span class="tldate" style="inset-inline-start:${x(it.at)}%"></span>`;
      if (it.kind === "stop") return `<span class="tlstop" style="inset-inline-start:${x(it.at)}%">\u00D7</span>`;
      return "";
    };
    const live = `<span class="tllive" style="inset-inline-start:${x(0)}%"></span>`;
    const rows = d.rows.map((r) => `<li class="tlrow${r.now ? " now" : ""}">` +
      `<p class="tllab"><span class="tlnums" aria-hidden="true">${r.gates.map((n) => `<span class="tlnum" style="--tc:${tc(LIST[n - 1].lead)}">${n}</span>`).join("")}</span>` +
      `<span><span class="sr-only">${r.gates.length > 1 ? `Gates ${r.gates.join(" and ")}` : `Gate ${r.gates[0]}`}: </span><b>${r.name}</b> <span class="tlclock">${r.clock}</span></span></p>` +
      `<div class="tltrack" aria-hidden="true">${live}${r.items.map(item).join("")}</div>` +
      `<p class="tltxt">${r.text}</p></li>`).join("");
    const ticks = [0, 6, 12, 18, 24, 30, 36].map((m) => `<span class="tltick" style="inset-inline-start:${x(m)}%">${m === 0 ? "Go-live" : m}</span>`).join("");
    const about = "Months from go-live. Three clocks: the pilot is a time box, gates 3 and 4 open on proof, gates 5 and 6 follow the contract calendar.";
    return (d.compact ? `<p class="small muted tlabout">${about}</p>` : `<div class="tlhead"><h2 id="${d.id}-h">When each gate comes</h2><p class="small muted">${about}</p></div>`) +
      `<ol class="tlrows" ${d.compact ? `aria-label="When each gate comes"` : `aria-labelledby="${d.id}-h"`}>${rows}</ol>` +
      `<div class="tlaxis" aria-hidden="true"><span></span><div class="tltrack">${ticks}</div><span class="small muted">Months from go-live</span></div>` +
      `<p class="tlkey small muted" aria-hidden="true"><span><i class="kdot"></i>Likely month, or the month it opened</span><span><i class="kband"></i>80 in 100 futures</span><span><i class="kdate"></i>Decision date</span>${d.rows.some((r) => r.items.some((i) => i.kind === "stop")) ? `<span><i class="kstop">\u00D7</i>Stop date</span>` : ""}${d.now !== null && d.now !== undefined ? `<span><i class="know"></i>Today, month ${d.now}</span>` : ""}</p>`;
  }

  // The story view: the six gates in order, grouped by what sets their timing.
  // d = { id, sub, today, foot, compact, groups: [{ name, text, gates: [{ n, state: done|now|next, here, hold, when, note, meter: { n, text }, range }] }] }
  function roadmap(d) {
    const gate = (g) => {
      const G = LIST[g.n - 1], lead = LEADS[G.lead];
      return `<li class="rmgate ${g.state}${g.hold ? " hold" : ""}${g.out ? " out" : ""}" style="--tc:${lead.css}">` +
        `<p class="rmhere">${g.state === "now" ? `<span>${g.here || "You are here"}</span>` : ""}</p>` +
        `<p class="rmwhen">${g.when}</p>` +
        `<p class="rmdot" aria-hidden="true"><span>${g.n}</span></p>` +
        `<p class="rmname"><span class="sr-only">Gate ${g.n}${g.state === "done" ? ", done" : ""}: </span>${G.name}</p>` +
        (g.part ? `<p class="rmpart"><span class="sr-only">Your part: </span>${g.part}</p>` : "") +
        (g.note ? `<p class="rmnote">${g.note}</p>` : "") +
        (g.meter ? `<p class="rmmeter"><span class="rmbar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, g.meter.n))}%"></span></span><span>${g.meter.text}</span></p>` : "") +
        (g.range ? `<p class="rmrange">${g.range}</p>` : "") +
        `<p class="rmlead">Led by <b>${lead.name}</b></p></li>`;
    };
    const groups = d.groups.map((grp) => `<li class="rmgrp"><p class="rmgh"><b>${grp.name}</b> <span>${grp.text}</span></p>` +
      `<ol class="rmgates">${grp.gates.map(gate).join("")}</ol></li>`).join("");
    return (d.compact ? `<p class="small muted rmsub">${d.sub}</p>` : `<div class="rmhead"><h2 id="${d.id}-h">When each gate comes</h2><p class="small muted">${d.sub}</p>${d.today ? `<p class="rmtoday">${d.today}</p>` : ""}</div>`) +
      `<ol class="rm"${d.partCss ? ` style="--pc:${d.partCss}"` : ""} ${d.compact ? `aria-label="When each gate comes"` : `aria-labelledby="${d.id}-h"`}>${groups}</ol>` + (d.foot || "");
  }

  // Setup page, "Who are you?": what one role gets. qs[i] is the question that role's story asks at gate i + 1;
  // Each gate's number carries the color of the role that leads it.
  function roleGets(name, own, qs) {
    const who = name === "IT" ? "IT" : `The ${/^FinOps/.test(name) ? name : name.toLowerCase()}`;
    const rows = LIST.map((g, i) => {
      const lead = LEADS[g.lead];
      return `<li><span class="gsnum" style="--tc:${lead.css}" aria-hidden="true">${g.n}</span>` +
        `<span class="rgname"><span class="sr-only">Gate ${g.n}: </span>${g.name}</span><span class="rgq">${qs[i]}</span>` +
        `</li>`;
    }).join("");
    return `<p class="rglead"><b>${who}'s questions,</b> answered gate by gate:</p><ol class="rglist">${rows}</ol>`;
  }

  // Plan, Control and Optimize: the Microsoft tools and offers that do each job. ms = [[job, [[name, what it does, status], ...]], ...]
  const STATUS_INLINE = { Frontier: "Frontier program" };
  const msItem = ([nm, tx, tag]) => `${nm ? `<b>${nm}</b> ` : ""}${tx}${tag ? ` <span class="pcotag">${tag}</span>` : ""}`;
  // the lever panel: one line per job
  const msItems = (ms) => ms.map(([job, items]) => `<dt>${job}</dt><dd>${items.map(msItem).join(" ")}</dd>`).join("");
  // How it works: one card per need, with what it does in the simulator, then how IntuigenceAI helps: an Agent 365 lead line
  // where Agent 365 does that job today (a365 = [text, status]) and the tools and offers for each job. An item marked "up"
  // in its fourth field is what the lead line says, so the card skips it; the lever panel still lists it.
  function howNeeds(needs, pre) {
    return `<div class="pcogrid">${needs.map((n) => {
      const id = `pco-${pre}-${n.id}`;
      const jobs = n.ms.map(([job, items]) => [job, items.filter((x) => x[3] !== "up")]).filter(([, items]) => items.length);
      const lead = n.a365 ? `<p class="pcolead"><b>In Agent 365:</b> ${n.a365[0]}${n.a365[1] ? ` <span class="pcotag">${n.a365[1]}</span>` : ""}</p>` : "";
      return `<section class="pco${n.dflt ? " on" : ""}" aria-labelledby="${id}"><div class="pcohead"><h3 id="${id}"><span class="pconame">${n.name}</span><span class="pconeed">${n.need}</span></h3>` +
        `<span class="pcosw">${n.dflt ? "On by default. You can switch it off" : "You switch it on or off"}</span></div>` +
        `<p class="pcosim"><span class="lbl">In the simulator</span>${n.does}</p>` +
        `<p class="lbl pcoms">How IntuigenceAI helps</p>${lead}<dl class="pcojobs">${jobs.map(([job, items]) => `<div><dt>${job}</dt><dd><ul>${items.map((x) => `<li>${msItem(x)}</li>`).join("")}</ul></dd></div>`).join("")}</dl></section>`;
    }).join("")}</div>`;
  }

  return { LEADS, LIST, CURRENT, chip, tiles, view, timeline, roadmap, roleGets, msItems, howNeeds };
})();
