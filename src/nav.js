// The page list: a menu button at the start of the top bar opens one pane with every page of both scenarios.
// Pick one and the simulator goes there. The plan, the view and the Control and Optimize switches stay as they are.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const btn = $("menuBtn"), pane = $("navPane"), list = $("navList");
  if (!btn || !pane || !list || !window.AgentNav || !window.SeatNav) return;
  const A = window.AgentNav, S = window.SeatNav;
  const agent = (f) => () => { S.leave(); S.pick("agent"); f(); };
  const seats = (f) => () => f();
  const COLOR = { business: "var(--own-business)", dev: "var(--own-dev)", it: "var(--own-it)", users: "var(--own-users)", finops: "var(--own-finops)", none: "var(--slate)" };
  // [id, label, color, action]
  const aPart = (p) => agent(() => A.open(null, "full", p)), sPart = (p) => seats(() => S.open(null, "full", p));
  const GROUPS = [
    { title: "A custom agent", note: "Built by your developers and billed by the token.", items: [
      { id: "a-setup", name: "Setup", note: "Three choices to start: the scenario, your role and your starting point.", go: agent(() => { S.pick("agent"); A.setup(); }) },
      { id: "a-how", name: "How it works", note: "One equation, six gates, and how IntuigenceAI helps you plan, control and optimize.", go: agent(() => window.HowPage.open("agent")) },
      { id: "a-story", name: "The story", note: "One answer per gate, for each role.", go: agent(() => A.open(null, "story")), chips: [
        ["a-story-business", "Business owner", "business", agent(() => A.open("business", "story"))],
        ["a-story-developer", "Developer", "dev", agent(() => A.open("developer", "story"))],
        ["a-story-it", "IT", "it", agent(() => A.open("it", "story"))],
        ["a-story-finops", "FinOps for AI lead", "finops", agent(() => A.open("finops", "story"))]] },
      { id: "a-full", name: "The full simulator", note: "Every lever, chart and detail behind the story.", go: agent(() => A.open(null, "full")), chips: [
        ["a-full-decision", "The decision", "", aPart("decision")], ["a-full-levers", "Your levers", "", aPart("levers")], ["a-full-gatebar", "The six gates", "", aPart("gatebar")],
        ["a-full-timeline", "When each gate comes", "", aPart("timeline")], ["a-full-chart", "Monthly AI spend and value", "", aPart("chart")],
        ["a-full-policies", "What Control and Optimize add", "", aPart("policies")], ["a-full-log", "Changes", "", aPart("log")]],
        label2: "Detail tabs", chips2: [
        ["a-tab-gates", "Gate rule", "", aPart("tab:gates")], ["a-tab-reactions", "Reactions", "", aPart("tab:reactions")], ["a-tab-model", "Model choice", "", aPart("tab:model")],
        ["a-tab-commit", "Commit and guardrails", "", aPart("tab:commit")], ["a-tab-math", "Your equation", "", aPart("tab:math")], ["a-tab-scen", "Scenarios", "", aPart("tab:scen")]] },
      { id: "a-num", name: "Your numbers", note: "The numbers each role brings, and the ranges behind them. Changes wait and run once.", go: agent(() => A.numbers(null)), chips: [
        ["a-num-business", "Business", "business", agent(() => A.numbers("business"))], ["a-num-developers", "Developers", "dev", agent(() => A.numbers("developers"))],
        ["a-num-it", "IT", "it", agent(() => A.numbers("it"))], ["a-num-users", "End users", "users", agent(() => A.numbers("users"))],
        ["a-num-finops", "FinOps for AI lead", "finops", agent(() => A.numbers("finops"))], ["a-num-ranges", "Ranges and how people respond", "none", agent(() => A.numbers("ranges"))]] },
      { id: "a-about", name: "About the model", note: "How the 2,000 futures are built and read.", go: aPart("about") },
    ] },
    { title: "An IntuigenceAI rollout at one plant", note: "Groups of engineers and field teams, a v2 pricing plan and Intui Credits.", items: [
      { id: "s-setup", name: "Setup", note: "Two choices to start: the scenario and your role.", go: () => { S.leave(); S.pick("seats"); A.setup(); } },
      { id: "s-how", name: "How it works", note: "One equation, six gates, and how IntuigenceAI helps you plan, control and optimize.", go: () => { S.leave(); window.HowPage.open("seats"); } },
      { id: "s-story", name: "The story", note: "One answer per gate, for each role.", go: seats(() => S.open(null, "story")), chips: [
        ["s-story-business", "Business owner", "business", seats(() => S.open("business", "story"))],
        ["s-story-it", "IT", "it", seats(() => S.open("it", "story"))],
        ["s-story-finops", "FinOps for AI lead", "finops", seats(() => S.open("finops", "story"))]] },
      { id: "s-full", name: "The full simulator", note: "Every lever, chart and table behind the story.", go: seats(() => S.open(null, "full")), chips: [
        ["s-full-decision", "The decision", "", sPart("decision")], ["s-full-levers", "Your levers", "", sPart("levers")], ["s-full-gatebar", "The six gates", "", sPart("gatebar")],
        ["s-full-timeline", "When each gate comes", "", sPart("timeline")], ["s-full-equation", "Your equation", "", sPart("equation")],
        ["s-full-policies", "What Control and Optimize add", "", sPart("policies")], ["s-full-groups", "License results by group", "", sPart("groups")],
        ["s-full-chart", "Over 36 months", "", sPart("chart")], ["s-full-next", "Gates 3 and 4: next groups", "", sPart("next")],
        ["s-full-sources", "Where the numbers come from", "", sPart("sources")]] },
      { id: "s-num", name: "Your numbers", note: "The numbers each role brings, group by group, and the ranges. Changes wait and run once.", go: seats(() => S.numbers(null)), chips: [
        ["s-num-business", "Business", "business", seats(() => S.numbers("business"))], ["s-num-it", "IT", "it", seats(() => S.numbers("it"))],
        ["s-num-users", "End users", "users", seats(() => S.numbers("users"))], ["s-num-finops", "FinOps for AI lead", "finops", seats(() => S.numbers("finops"))],
        ["s-num-ranges", "Ranges", "none", seats(() => S.numbers("ranges"))]] },
    ] },
  ];
  // IntuigenceAI's version runs the rollout only: the custom agent, billed by the token, stays in the engine unlisted
  GROUPS.shift();
  const ACT = {};
  for (const g of GROUPS) for (const it of g.items) { ACT[it.id] = it.go; for (const c of [...(it.chips || []), ...(it.chips2 || [])]) ACT[c[0]] = c[3]; }
  // where the reader is now, read from the page itself
  function here() {
    const shown = (id) => { const e = $(id); return !!e && !e.hidden; };
    const sel = (q) => document.querySelector(q);
    if (shown("how")) return shown("howAgent") ? "a-how" : "s-how";
    if (shown("setup")) { const s = sel('#setup [data-scenario][aria-pressed="true"]'); return s && s.dataset.scenario === "seats" ? "s-setup" : "a-setup"; }
    if (shown("numbers")) { const t = sel('#numbers [role="tab"][aria-selected="true"]'); return t ? `a-num-${t.id.slice(5)}` : "a-num"; }
    if (shown("seatNumbers")) { const t = sel('#seatNumbers [role="tab"][aria-selected="true"]'); return t ? `s-num-${t.id.slice(6)}` : "s-num"; }
    if (shown("app")) { if (!shown("story")) return "a-full"; const v = sel('#views [data-view][aria-pressed="true"]'); return v ? `a-story-${v.dataset.view}` : "a-story"; }
    if (shown("seatapp")) { if (!shown("seatStory")) return "s-full"; const v = sel('#seatViews [data-sview][aria-pressed="true"]'); return v ? `s-story-${v.dataset.sview}` : "s-story"; }
    return "";
  }
  const cur = (id, now) => (id === now ? ' aria-current="page"' : "");
  const chip = ([id, label, color], now) => `<li><button type="button" class="navchip" data-nav="${id}"${cur(id, now)}>${color ? `<i style="--tc:${COLOR[color]}" aria-hidden="true"></i>` : ""}${label}</button></li>`;
  function paint() {
    const now = here();
    list.innerHTML = GROUPS.map((g, gi) => `<section class="navgrp" aria-labelledby="navg${gi}"><h3 id="navg${gi}">${g.title}</h3><p>${g.note}</p><ul class="navlist">` +
      g.items.map((it) => `<li><button type="button" class="navitem" data-nav="${it.id}"${cur(it.id, now)}><b>${it.name}</b><span>${it.note}</span></button>` +
        (it.chips ? `<ul class="navchips" aria-label="${it.name}">${it.chips.map((c) => chip(c, now)).join("")}</ul>` : "") +
        (it.chips2 ? `<p class="navsub">${it.label2}</p><ul class="navchips" aria-label="${it.label2}">${it.chips2.map((c) => chip(c, now)).join("")}</ul>` : "") + `</li>`).join("") +
      `</ul></section>`).join("");
  }
  function openPane() {
    paint();
    pane.showModal();
    btn.setAttribute("aria-expanded", "true");
    const c = list.querySelector('[aria-current="page"]');
    (c || $("navClose")).focus();
  }
  btn.addEventListener("click", openPane);
  $("navClose").addEventListener("click", () => pane.close());
  pane.addEventListener("close", () => btn.setAttribute("aria-expanded", "false"));
  // a click on the shaded page behind the pane closes it
  pane.addEventListener("click", (e) => { if (e.target === pane) pane.close(); });
  list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-nav]");
    if (!b || !ACT[b.dataset.nav]) return;
    pane.close();
    ACT[b.dataset.nav]();
  });
})();
// A short notice under the top bar, the export to a spreadsheet, and the setup page's reading time.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  // ---------- the notice: an export, or a number held inside its limits ----------
  const box = document.createElement("div");
  box.className = "notice noprint"; box.id = "simNotice"; box.setAttribute("role", "status"); box.hidden = true;
  box.innerHTML = '<p id="simNoticeT"></p><span class="noticebtns" id="simNoticeB"></span><button type="button" class="btn small" id="simNoticeX">Close</button>';
  document.body.appendChild(box);
  let timer = 0;
  const hide = () => { window.clearTimeout(timer); box.hidden = true; };
  $("simNoticeX").addEventListener("click", hide);
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") { hide(); e.stopPropagation(); } });
  window.SimNotice = (text, actions = []) => {
    window.clearTimeout(timer);
    const t = $("simNoticeT"), b = $("simNoticeB");
    box.hidden = false; t.textContent = ""; b.innerHTML = "";
    for (const [label, fn] of actions) {
      const x = document.createElement("button");
      x.type = "button"; x.className = "btn small primary"; x.textContent = label; x.addEventListener("click", fn);
      b.appendChild(x);
    }
    // the text lands a frame after the box shows, so screen readers announce it
    window.requestAnimationFrame(() => { t.textContent = text; });
    const wait = () => { timer = window.setTimeout(() => { if (box.contains(document.activeElement)) wait(); else box.hidden = true; }, actions.length ? 20000 : 8000); };
    wait();
  };

  // ---------- export: the plan and its results as a CSV file that opens in Excel ----------
  const cell = (v) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // text a spreadsheet would read as a formula
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const toCSV = (rows) => `${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
  const toTSV = (rows) => rows.map((r) => r.map((v) => (v === null || v === undefined ? "" : String(v)).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
  const fileName = (n) => `${String(n || "Plan").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "Plan"} - simulator export.csv`;
  function download(name, text) {
    try {
      const url = URL.createObjectURL(new Blob([`\uFEFF${text}`], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = name; a.hidden = true;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      return true;
    } catch (e) { return false; }
  }
  function copy(text) {
    const done = (ok) => window.SimNotice(ok ? "Copied. Paste it into Excel." : "Copying was blocked too. Save the file, open it in any modern browser, then export again.");
    const fallback = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); done(ok);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), fallback); else fallback();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-export]");
    if (!b) return;
    const seats = !!$("seatapp") && !$("seatapp").hidden, nav = seats ? window.SeatNav : window.AgentNav;
    const out = nav && nav.exportRows ? nav.exportRows() : null;
    if (!out) { window.SimNotice("The simulation is still running. Try again in a moment."); return; }
    const name = fileName(out.name), ok = download(name, toCSV(out.rows));
    window.SimNotice(ok ? `Downloaded ${name}. It opens in Excel. If nothing downloaded, copy the table instead.` : "Your browser blocked the download. Copy the table instead.",
      [["Copy as a table", () => copy(toTSV(out.rows))]]);
  });

  // ---------- the setup page's reading time, worked out from its own words at 238 words a minute ----------
  window.SetupKick = () => {
    const st = $("setup"), k = $("setupKick");
    if (!st || !k || st.hidden) return;
    const words = (el) => (el && !el.hidden && el.offsetParent !== null ? (el.innerText.match(/\S+/g) || []).length : 0);
    // the page as it first shows: what opens on click (My plan, pilot data, folded parts) does not count
    const folded = [...st.querySelectorAll("details[open]")].reduce((t, d) => t + words(d) - words(d.querySelector("summary")), 0);
    // nor does text only a screen reader hears
    const unseen = [...st.querySelectorAll(".sr-only")].filter((x) => !x.closest("details[open], #myplan, #pilotopts")).reduce((t, x) => t + words(x), 0);
    const n = (st.innerText.match(/\S+/g) || []).length - words($("myplan")) - words($("pilotopts")) - words($("tourCall")) - folded - unseen;
    if (n <= 0) return;
    const m = Math.max(1, Math.round(n / 238));
    k.textContent = `Start here \u00B7 about ${m} ${m === 1 ? "minute" : "minutes"} to read`;
  };
  window.SetupKick();
})();
// How it works: its own page between setup and the simulator. It opens the first time in a visit that a reader moves
// from setup to the simulator, unless they chose to skip it. The page list opens it any time.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const how = $("how");
  if (!how || !window.AgentNav || !window.SeatNav) return;
  const A = window.AgentNav, S = window.SeatNav, KEY = "finopsai-sim-skiphow";
  const PAGES = ["setup", "app", "numbers", "seatapp", "seatNumbers"];
  const skip = () => { try { return window.localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  let seen = false, next = null, bypass = false;
  const words = (el) => (el && !el.hidden && el.offsetParent !== null ? (el.innerText.match(/\S+/g) || []).length : 0);
  // its reading time, worked out like the setup page's: folded parts and screen-reader text do not count
  function kick() {
    const k = $("howKick");
    if (!k || how.hidden) return;
    const folded = [...how.querySelectorAll("details[open]")].reduce((t, d) => t + words(d) - words(d.querySelector("summary")), 0);
    const unseen = [...how.querySelectorAll(".sr-only")].filter((x) => !x.closest("details[open]")).reduce((t, x) => t + words(x), 0);
    const n = (how.innerText.match(/\S+/g) || []).length - folded - unseen, m = Math.max(1, Math.round(n / 238));
    k.textContent = `Before the simulator \u00B7 about ${m} ${m === 1 ? "minute" : "minutes"} to read`;
  }
  // the setup page says what comes next, while it still does
  const hints = () => { const on = !skip() && !seen; document.querySelectorAll("[data-howhint]").forEach((p) => { p.hidden = !on; }); };
  function show(sc, go) {
    S.pick(sc === "seats" ? "seats" : "agent");
    for (const id of PAGES) { const el = $(id); if (el) el.hidden = true; }
    how.hidden = false; seen = true; next = go;
    $("howSkip").checked = skip();
    try { history.replaceState(null, "", "#how"); } catch (e) { /* sandboxed viewer */ }
    window.scrollTo(0, 0);
    kick(); hints();
    $("howTitle").focus({ preventScroll: true });
  }
  function go() { const g = next; next = null; how.hidden = true; if (g) g(); }
  window.HowPage = { open(sc) { show(sc, sc === "seats" ? () => S.open(null, "story") : () => A.open(null, "story")); } };
  // the setup page's open buttons stop here first
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#openSim, #openSeats");
    if (!b || bypass || seen || skip()) return;
    if (b.id === "openSim" && A.canOpen && !A.canOpen()) return; // setup says what is missing
    e.preventDefault(); e.stopImmediatePropagation();
    show(b.id === "openSeats" ? "seats" : "agent", () => { bypass = true; try { b.click(); } finally { bypass = false; } });
  }, true);
  $("howGo").addEventListener("click", go);
  $("howSkipTop").addEventListener("click", go);
  $("howBack").addEventListener("click", () => { next = null; how.hidden = true; A.setup(); });
  $("howSkip").addEventListener("change", (e) => { try { window.localStorage.setItem(KEY, e.target.checked ? "1" : "0"); } catch (x) { /* storage blocked */ } });
  // any other page that shows closes this one
  const mo = new MutationObserver(() => { if (!how.hidden && PAGES.some((id) => $(id) && !$(id).hidden)) how.hidden = true; });
  for (const id of PAGES) { const el = $(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ["hidden"] }); }
  hints();
})();
// Terms of use: the first page in a browser. The reader confirms the simulator is a demonstration in development before
// any other page opens. The answer is saved in this browser, so the page comes back only when the terms change.
// The head script hides it early for a returning reader; data-version here and the date there move together.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const page = $("terms"), ok = $("termsOk");
  if (!page || !ok) return;
  const KEY = "finopsai-sim-terms", VER = page.dataset.version, root = document.documentElement;
  const agreed = () => { try { return window.localStorage.getItem(KEY) === VER; } catch (e) { return false; } };
  const others = () => [...document.body.children].filter((el) => el !== page && !/^(SCRIPT|NOSCRIPT|TEMPLATE)$/.test(el.tagName));
  let back = null;
  // its reading time, worked out like the other pages'
  function kick() {
    const n = (page.querySelector(".termswrap").innerText.match(/\S+/g) || []).length, m = Math.max(1, Math.round(n / 238));
    $("termsKick").textContent = `Before you begin \u00B7 about ${m} ${m === 1 ? "minute" : "minutes"} to read`;
  }
  function show(from) {
    back = from || null;
    for (const el of others()) el.inert = true;
    root.removeAttribute("data-terms");
    page.hidden = false; page.scrollTop = 0;
    document.body.classList.add("termson");
    kick();
    $("termsTitle").focus({ preventScroll: true });
  }
  function close() {
    page.hidden = true;
    document.body.classList.remove("termson");
    for (const el of others()) el.inert = false;
    const b = back; back = null;
    const to = b && b.isConnected && b.offsetParent !== null ? b : ["setupTitle", "howTitle", "planName", "seatTitle"].map($).find((x) => x && x.offsetParent !== null);
    if (to) to.focus({ preventScroll: true });
  }
  ok.addEventListener("click", () => {
    try { window.localStorage.setItem(KEY, VER); } catch (e) { /* storage blocked: the page asks again next visit */ }
    close();
  });
  // once acknowledged, a reader who opens the terms again can leave them with Escape
  page.addEventListener("keydown", (e) => { if (e.key === "Escape" && !page.hidden && agreed()) { e.preventDefault(); close(); } });
  const link = $("navTerms"), pane = $("navPane");
  if (link) link.addEventListener("click", () => { if (pane && pane.open) pane.close(); show($("menuBtn")); });
  window.Terms = { open() { show(document.activeElement); }, agreed, version: VER };
  if (agreed()) { page.hidden = true; root.removeAttribute("data-terms"); } else show(null);
  // the browser drops the focus when it scrolls to the address's #part at load, so put it back on the title
  window.addEventListener("load", () => { if (!page.hidden && !page.contains(document.activeElement)) $("termsTitle").focus({ preventScroll: true }); }, { once: true });
})();
