# AI cost calculator versions

| Version | Date | What changed | Tag | Live page |
|---|---|---|---|---|
| 5.3 | December 2026 | The amounts for each person are asked for a week, not a month | `cost-v5.3` | `/cost/` |
| 5.2 | December 2026 | The work question uses two bases, each stated once: four amounts for each person in a month, two for the whole plant in a year | `cost-v5.2` | tag only |
| 5.1 | December 2026 | Back to the ask: what AI work costs and three ways to lower it (plan, control, optimize). Two questions in everyday amounts, prefilled from the price list | `cost-v5.1` | tag only |
| 5 | December 2026 | Audit: every number from the price list, official wage data or the visitor. Four questions, the tool picks the plan, each product has its own credits | `cost-v5` | tag only |
| 4.1 | December 2026 | Leads with the time AI has to save to pay for itself, with IntuigenceAI as the example | `cost-v4.1` | tag only |
| 4 | December 2026 | Only what IntuigenceAI sells: our three ways to buy, priced from price book v2 | `cost-v4` | tag only |
| 3.2 | December 2026 | IntuigenceAI as its own part of the bill, priced from price book v2 | `cost-v3.2` | `/cost/v3/` |
| 3.1 | December 2026 | GPUs and storage as an optional part of the bill | `cost-v3.1` | tag only |
| 3 | December 2026 | The example is a short guessing story, the result is on a light page | `cost-v3` | tag only |
| 2 | December 2026 | Guided questions, ranked steps with the math, IntuigenceAI branding | `cost-v2` | `/cost/v2/` |
| 1 | December 2026 | One long page with every field | `cost-v1` | `/cost/v1/` |

The formulas are in `model.js`. Run `node test.cjs` after any change to them.

## Go back to an earlier version

    git checkout cost-v2 -- cost/index.html cost/app.js cost/model.js

Then copy `cost/` to the `gh-pages` branch, which serves the site.
