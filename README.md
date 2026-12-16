# IntuigenceAI Planning Simulator

IntuigenceAI's version of the FinOps for AI Planning Simulator by Adam Bogobowicz. It answers one question before a plant funds an IntuigenceAI rollout: **what will it cost and return over 36 months?** It plays the rollout out in 2,000 possible futures, gate by gate, under the IntuigenceAI price book v2.

> **Status:** concept tool, for demonstration and discussion only. Numbers are illustrative. The engine, screens and method are Adam Bogobowicz's (upstream remote `adam`). This branch, `intuigence`, changes the prices, the user groups and the wording.

## What this branch changes

- **Prices.** The v2 price book: one Intui Credit is $10. Five presets: the named-user bundle ($15k a user a year, 2,250 credits), site-wide Small, Medium and Large ($150k, $1M, $2.5M a year with 22,500, 150,000 and 375,000 credits), and individual products ($18,500 a year, 1,850 credits).
- **Engine.** Two inputs added to the rollout: credits included per named user, and a one-time setup charge at go-live (first ingestion plus deployment-engineer days). The bill counts only credits beyond what the plan includes.
- **Sample plant.** 45 people in three groups: process engineers, maintenance engineers and field technicians, with credits per task from the v2 rate card.
- **Screens.** The rollout is the only scenario shown. The custom-agent scenario stays in the engine, unlisted, and its locked numbers are unchanged. "Where IntuigenceAI helps" lists what the product does today and marks the rest Planned.

## What it is

- **One offline file.** The build produces a single HTML file with no network calls. Inputs and saved scenarios stay in the browser.
- **Two scenarios.** A custom agent billed by tokens, and a company-wide Copilot rollout with seats plus Cowork credits. Both run on the same equation and engine.
- **One equation.** Net value = Σ N [a·V − (1 − a)·M − H] − Σ Spend, with Spend = F + p × max(0, Σ N·u − U₀). Each term is led by a role: Business, Developers, IT, End users or the FinOps for AI lead.
- **Six gates.** Pilot, Production, Expand, Scale, Commit, Renew. Each gate reruns the same math with measured numbers, so the range narrows.
- **Plan, Control and Optimize.** Three switches show what each FinOps for AI need adds to the plan.
- **For people on their own.** A terms of use page, a short guided tour and eight deep-dive chapters.

## Repository layout

| Path | What it holds |
|---|---|
| `src/page.html` | The page: markup, styles and the script slots the build fills |
| `src/sim.js` | The engine: 2,000 futures, weekly over 156 weeks, both scenarios |
| `src/gates.js` | Gate logic shared by the screens |
| `src/ui.js` | The custom agent screens: setup, story, full simulator, Your numbers |
| `src/seatui/part1.js` to `part3.js` | The Copilot rollout screens, joined in order at build time |
| `src/nav.js` | All pages, How it works, the terms of use page and shared notices |
| `src/tour.js` | The guided tour and its chapters |
| `tools/build.mjs` | Builds `dist/IntuigenceAI Planning Simulator - demo.html` |
| `tests/` | Number locks and browser checks (see below) |
| `docs/` | Decision log and the dynamics and loop diagrams |

## Build

Needs Node.js 20 or later.

```bash
npm install
npm run build
```

Open `dist/IntuigenceAI Planning Simulator - demo.html` in any modern browser. Share that one file.

## Checks

```bash
npx playwright install chromium   # once
npm test            # build, number locks, terms page (about 2 minutes)
npm run test:tour   # every tour stop and chapter (about 15 minutes)
npm run test:links  # every link in All pages (about 20 minutes)
npm run test:screens  # layout, dark mode, phone width, print, roles, dates (about 20 minutes)
npm run test:all
```

- **Number locks.** `tests/lock.cjs` hashes every number the engine produces for fixed plans and compares them with `tests/golden.json`. A change that should not move a number must keep both hashes. When a change is meant to move numbers, review the change, then run `npm run lock:update` and commit the new `golden.json` with a note saying why.
- **Browser checks** write to `test-output/`. Set `CHROME_PATH` to use an installed Chrome or Edge instead of Playwright's browser.
- **In GitHub.** `.github/workflows/checks.yml` runs `npm test` on every pull request and push to `main`. Run it by hand with "full" ticked to add the tour, link and screen checks.

## Working rules

- **Edit `src/`, never the built file.** The rollout UI lives in `src/seatui/`, in three parts.
- **Every number comes from the engine or a script.** No typed-in results in captions or copy.
- **Industry-neutral and source-neutral.** No customer, vendor or event-specific defaults or examples. Built-in default ranges need several independent public or Microsoft-published sources.
- **Wording.** Say "FinOps for AI", never bare "FinOps". Roles are "led by", never "owned by". No em or en dashes. Short, plain sentences.
- **Role colors.** Business #0067B8, Developers #6B2FAE, IT #00796B, End users #C25E00, FinOps for AI lead #475569.
- **Terms of use.** When the terms change, update both `data-version` on `#terms` and the date in the head script in `src/page.html`. Readers then see the page again.
- **Restricted material stays out.** No analyst reports or text quoted from them, no NDA or roadmap content, no internal-only formulas or confidential reports. Product names and preview status need checking before customer use.

## Status and open items

See `docs/decisions.md`. In short: default ranges still need cited sources, product names need confirming before customer use, and the terms of use need legal review.
