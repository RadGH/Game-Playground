#!/usr/bin/env bash
#
# Promote a commit to the STABLE server.
#
# Why this exists, in the user's words:
#   "The game does not load due to [a half-written import]. Is that because work is in progress?
#    Can we make it so the hosted server is a stable version and have a different server for
#    development?"
#
# Yes it was, and yes we can. There are two servers now:
#
#   port 8400  STABLE  — a git worktree at ~/claude/playground-stable, pinned to the `stable`
#                        branch. Nothing writes to it except this script. Safe to have open while
#                        an agent is halfway through rewriting a module.
#   port 8401  DEV     — the live working tree. Broken half the time, on purpose.
#
# Usage:
#   tools/publish-stable.sh              promote HEAD
#   tools/publish-stable.sh <ref>        promote a specific commit or branch
#   tools/publish-stable.sh --force      skip the test run (don't)
#
# It will REFUSE to publish a tree that does not pass `npm run test:unit`, because the whole point
# of a stable server is that you can trust it without asking anybody.
set -euo pipefail
cd "$(dirname "$0")/.."

REF="HEAD"
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    *) REF="$arg" ;;
  esac
done

SHA="$(git rev-parse --verify "$REF^{commit}")"
SUBJECT="$(git log -1 --format=%s "$SHA")"
STABLE_DIR="${STABLE_DIR:-$(cd .. && pwd)/playground-stable}"   # sibling worktree (~/claude/ on the VM, D:\playground\ on Windows)
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) WIN=1 ;; *) WIN=0 ;; esac   # Windows: Git Bash (Git for Windows)

if [ ! -d "$STABLE_DIR" ]; then
  echo "No stable worktree at $STABLE_DIR. Make one with:"
  echo "  git worktree add $STABLE_DIR stable"
  exit 1
fi

# --- the gate. A stable server that serves a broken build is worse than no stable server, because
# --- now you do not know which of the two to believe.
if [ "$FORCE" -eq 0 ]; then
  echo "Checking $SHA before publishing it…"
  T0=$SECONDS
  OLD="$(git -C "$STABLE_DIR" rev-parse HEAD 2>/dev/null || echo "")"   # what stable serves now; only changes since it are checked

  # Check THAT commit, not the working tree: agents keep half-finished edits in the working tree, and testing those made
  # this gate refuse good commits (and could pass bad ones). The check copy is a worktree KEPT between publishes, so a
  # publish only writes the files that changed — unpacking the whole 1.2 GB tree to a temp folder every time was slow
  # (owner 2026-11-30: publishing must be fast).
  CHECK="${CHECK_DIR:-$(cd .. && pwd)/playground-check}"
  if [ ! -e "$CHECK/.git" ]; then
    echo "  (first run: making the reusable check copy $CHECK — one time only)"
    git worktree add -q --detach "$CHECK" "$SHA"
  fi
  git -C "$CHECK" checkout -q -f --detach "$SHA"
  git -C "$CHECK" clean -q -fd -e node_modules
  if [ "$WIN" = 1 ] && [ -f "$CHECK/prototypes/tinyrts" ]; then
    # git writes the tinyrts symlink as a text file on Windows: make it a junction to the sibling repo, as on the VM
    rm -f "$CHECK/prototypes/tinyrts"
    MSYS_NO_PATHCONV=1 cmd /c mklink /J "$(cygpath -w "$CHECK/prototypes/tinyrts")" "$(cygpath -w "$(cd .. && pwd)/tinyrts")" >/dev/null
    git -C "$CHECK" update-index --skip-worktree prototypes/tinyrts
  fi
  # node_modules (the repo's and every game's own, e.g. prototypes/oathwild's `ws`) are linked from this tree, not
  # installed twice; test-results/ is git-ignored, so the copy needs its own
  for nm in node_modules */node_modules */*/node_modules prototypes/*/node_modules; do   # */*: e.g. planetkit/server has its own ws
    [ -d "$nm" ] && [ -d "$CHECK/$(dirname "$nm")" ] && [ ! -e "$CHECK/$nm" ] || continue
    if [ "$WIN" = 1 ]; then   # Git Bash `ln -s` copies the folder; a junction is the Windows link (no admin needed)
      MSYS_NO_PATHCONV=1 cmd /c mklink /J "$(cygpath -w "$CHECK/$nm")" "$(cygpath -w "$PWD/$nm")" >/dev/null
    else ln -s "$PWD/$nm" "$CHECK/$nm"; fi
  done
  mkdir -p "$CHECK/test-results"

  # Syntax-check the JavaScript that changed since stable (the rest parsed when it was published), which is what
  # catches a half-written import — node --test does not load the browser modules. One process for every file
  # (tools/check-syntax.mjs); `node --check` per file took ~4 minutes on Windows. No stable yet = check everything.
  if [ -n "$OLD" ]; then
    mkdir -p "$PWD/test-results"
    git diff --name-only --diff-filter=AMR "$OLD" "$SHA" -- '*.js' > "$PWD/test-results/.changed-js"
    [ -s "$PWD/test-results/.changed-js" ] && { node --experimental-vm-modules --no-warnings tools/check-syntax.mjs "$CHECK" - < "$PWD/test-results/.changed-js" \
      || { echo "Refusing to publish: that commit does not parse."; exit 1; }; } || echo "  no JavaScript changed"
  else
    node --experimental-vm-modules --no-warnings tools/check-syntax.mjs "$CHECK" || { echo "Refusing to publish: that commit does not parse."; exit 1; }
  fi
  echo "  syntax: $((SECONDS - T0)) s"

  # Unit tests: only the test folders that changed since stable (tools/unit-scope.mjs), never the abandoned games in
  # tools/test-skip.json (owner 2026-11-30: "Stop testing old games!"). `npm run test:unit` still runs everything by hand.
  # The full log is kept (test-results/publish-stable-unit.log) and the failing tests are named, so a refusal says what broke.
  mapfile -t GLOBS < <(node "$CHECK/tools/unit-scope.mjs" "$OLD" "$SHA")
  LOG="$PWD/test-results/publish-stable-unit.log"; mkdir -p "$(dirname "$LOG")"
  T1=$SECONDS
  if (( ${#GLOBS[@]} == 0 )); then
    echo "  no tested folder changed — unit tests skipped"
  elif ! { echo "  unit tests for: ${GLOBS[*]}"; ( cd "$CHECK" && node --test "${GLOBS[@]}" >"$LOG" 2>&1 ); } \
     && ! { echo "  Some tests failed — if they are only speed tests, rerunning them alone (busy machine, not a bug)…";
            node tools/retry-timing.mjs "$LOG" "$CHECK"; }; then
    echo "Refusing to publish: unit tests fail at $SHA:"
    grep -E '^ *not ok ' "$LOG" | sed 's/^ */    /' | head -20
    echo "  full log: $LOG"
    echo "  Use --force only if those failures are older than this change (check the commit before it)."
    exit 1
  fi
  echo "  …it parses and the tests pass (tests: $((SECONDS - T1)) s)."

  # Every game that changed since the last stable passes tools/prepublish-check.sh (a game that has not had its QA
  # pass yet gets it the first time it is published again — owner 2026-11-11, see tools/qa-passed.json): game-lint, every module
  # connected, every screen walked on a desktop and a phone (owner 2026-11-11: "so the rules are enforced even
  # when I forget them"). The screen walk is OFF by default since 2026-11-30 (speed over a
  # stray UI bug): WALK=1 / WALK=all turns it on.
  OLD="$(git -C "$STABLE_DIR" rev-parse HEAD 2>/dev/null || echo "")"
  # Only games whose PLAYABLE files changed: README, docs/ and tests/ edits (the "QA pass pending" notes, a test
  # moved to a new import) don't make a game go through its pass. SKIP_QA="game game" lets named games through for a
  # change that isn't game work (say why in the commit), and is printed so it is never silent.
  CHANGED="$( { [ -n "$OLD" ] && git diff --name-only "$OLD" "$SHA" -- prototypes || git ls-tree -r --name-only "$SHA" prototypes/; } \
    | grep -v -E '(^|/)(README[^/]*|[^/]*\.md)$|/(docs|tests|research|tools|ops)/' | awk -F/ 'NF>=3{print $2}' | sort -u || true)"   # || true: a commit touching only tests/docs leaves nothing to list, and grep's no-match must not end the script
  for g in $CHANGED; do
    [ -f "prototypes/$g/index.html" ] || continue
    if [[ " ${SKIP_QA:-} " == *" $g "* ]]; then echo "  SKIP_QA: $g's pre-publish checks skipped on request"; continue; fi
    if node -e 'process.exit(JSON.parse(require("fs").readFileSync("tools/test-skip.json","utf8")).skip.includes("prototypes/"+process.argv[1]) ? 0 : 1)' "$g" 2>/dev/null; then echo "  $g: abandoned (tools/test-skip.json) — pre-publish checks skipped"; continue; fi
    tools/prepublish-check.sh "$g" "$SHA" || { echo "Refusing to publish: $g fails its pre-publish checks (above). Do its QA pass (README note), or SKIP_QA=\"$g\" if this change is not game work."; exit 1; }
  done
fi

# Move the branch from INSIDE the worktree. `git branch -f stable` from here refuses, and correctly
# so — you cannot force-move a branch another worktree has checked out. `checkout -B` does both in
# the one place that is allowed to.
#
# The worktree is a serving copy and nothing but this script writes to it, so a hard reset first is
# safe and stops a stray file from blocking the checkout. `library/synced/` is git-ignored and
# survives it.
git -C "$STABLE_DIR" reset -q --hard
git -C "$STABLE_DIR" checkout -q -B stable "$SHA"

if [ "$WIN" = 1 ]; then IP="localhost"; else IP="$(hostname -I | awk '{print $1}')"; fi
echo
echo "STABLE is now $SHA"
echo "  $SUBJECT"
if [ "$WIN" = 1 ]; then
  # This PC has no local page servers (8400/8401): the copy people see is the live site.
  echo "  goes live with tools/publish-pages.sh (tools/go-live.sh does both)"
else
  echo "  http://$IP:8400/"
  echo
  echo "(restart the stable server if it is not running: tools/serve-both.sh)"
fi
