#!/usr/bin/env bash
# Every screen check, one at a time, on the built file. About 15 to 25 minutes. Output goes to test-output/.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; T="$ROOT/tests"
export NODE_OPTIONS="--require $T/skiphow.cjs"
mkdir -p "$ROOT/test-output/screens"; cd "$ROOT/test-output/screens"
echo "== layout, file, dark mode and phone width"; node "$T/screens-layout.cjs" 2>&1 | tail -40
echo "== print"; node "$T/screens-print.cjs" 2>&1 | tail -8
for v in business it finops; do echo "== rollout story: $v"; node "$T/rollout-story.cjs" $v 2>&1 | grep -E "ERRORS|PRINT|rror" | head -5; done
echo "== rollout full"; node "$T/rollout-full.cjs" 2>&1 | grep -E "ERRORS|PRINT|LANDING|link |rror" | cut -c1-260 | head -30
for v in developer business it finops; do echo "== agent roles: $v"; node "$T/agent-roles.cjs" $v fast 2>&1 | grep -E -i "error|print" | head -5; done
echo "== agent print by role"; node "$T/agent-print.cjs" 2>&1 | grep -E -i "pages|error" | cut -c1-200 | head -20
echo "== agent dates"; node "$T/agent-dates.cjs" 2>&1 | grep -E "focus|errors|TL2" | cut -c1-260 | head -8
echo "== done"
