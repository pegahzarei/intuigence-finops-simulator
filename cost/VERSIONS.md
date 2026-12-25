# AI cost calculator versions

| Version | Date | What changed | Tag | Live page |
|---|---|---|---|---|
| 2 | December 2026 | Guided questions, ranked steps with the math, IntuigenceAI branding | `cost-v2` | `/cost/` |
| 1 | December 2026 | One long page with every field | `cost-v1` | `/cost/v1/` |

The formulas are in `model.js`. Run `node test.cjs` after any change to them.

## Go back to version 1

    git checkout cost-v1 -- cost/index.html cost/model.js

Then copy `cost/` to the `gh-pages` branch, which serves the site.
