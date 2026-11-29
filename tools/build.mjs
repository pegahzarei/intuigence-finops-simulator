// Build the single shareable file: the page with every script inlined.
// The rollout UI is three parts joined in order; the engine drops its Node export.
// Usage: node tools/build.mjs   (writes dist/FinOps for AI Planning Simulator - demo.html)
import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => readFileSync(join(ROOT, "src", f), "utf8");
const seat = ["part1.js", "part2.js", "part3.js"].map((f) => src(join("seatui", f))).join("");
const dist = join(ROOT, "dist");
mkdirSync(dist, { recursive: true });
// every script must parse on its own before it goes in
writeFileSync(join(dist, ".seatui.check.js"), seat);
for (const f of [join(dist, ".seatui.check.js"), ...["sim.js", "gates.js", "ui.js", "nav.js", "tour.js"].map((f) => join(ROOT, "src", f))]) execFileSync(process.execPath, ["--check", f], { stdio: "inherit" });
const sim = src("sim.js").replace('if (typeof module !== "undefined") module.exports = Sim;', "");
const parts = { sim, gates: src("gates.js"), ui: src("ui.js"), seat, nav: src("nav.js"), tour: src("tour.js") };
for (const [name, js] of Object.entries(parts)) if (js.toLowerCase().includes("</script")) throw new Error(`${name} holds a closing script tag`);
const slot = (page, tag, js) => { if (!page.includes(tag)) throw new Error(`page has no ${tag} slot`); return page.split(tag).join(js); };
let out = src("page.html");
out = slot(out, "/*SIM*/", parts.sim.trim() + "\nwindow.Sim = Sim;");
out = slot(out, "/*GATES*/", parts.gates.trim());
out = slot(out, "/*UI*/", parts.ui.trim());
out = slot(out, "/*SEATUI*/", parts.seat.trim());
out = slot(out, "/*NAV*/", parts.nav.trim());
out = slot(out, "/*TOUR*/", parts.tour.trim());
const file = join(dist, "FinOps for AI Planning Simulator - demo.html"), tmp = file + ".tmp";
writeFileSync(tmp, out);
renameSync(tmp, file);
console.log(`${Buffer.byteLength(out)} bytes -> dist/FinOps for AI Planning Simulator - demo.html`);
