#!/usr/bin/env bash
# Unattended run of WP-10.1, 10.3, 10.2, 10.4 (docs/spec/10-redesign-plan.md, section 9).
# One fresh Claude Code session per work package, in order, on stacked branches.
# Packages run one after another, not in parallel: they share one local Supabase stack
# and one dev-server port, so parallel runs would reset each other's database.
# Usage (owner's Mac):  caffeinate -dims bash ~/heap-fix/docs/runbooks/agent-loops.sh
set -uo pipefail

REPO="${REPO:-$HOME/heap-fix}"
LOG="${LOG:-$HOME/heap-redesign-log.txt}"
MAX_TRIES="${MAX_TRIES:-40}"   # attempts per package; a usage-limit pause is 15 minutes
PAUSE="${PAUSE:-900}"

cd "$REPO" || { echo "No repo at $REPO"; exit 1; }

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is not clean in $REPO. Commit or stash first."; exit 1
fi
git fetch origin --prune && git switch main && git pull --ff-only || exit 1
[ -f docs/spec/10-redesign-plan.md ] || { echo "Plan not on main yet."; exit 1; }

run_package() {
  local id="$1" slug="$2" branch="$3" base="$4" f="" i
  local prompt="Owner instruction for an unattended run. Run work package WP-$id from docs/spec/10-redesign-plan.md (section 6) with the work-package skill, under section 9 of that file, which replaces the skill's stop-and-ask points. Branch $branch from $base. If this is a continued session, first check git status, the current branch, and what is already committed and pushed, then carry on from there. Never open a pull request, merge, or push to main. When $branch is pushed with docs/reports/pull-requests/wp/$id-$slug.md committed on it, print DONE as the last line, alone."

  if git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1 \
     && git show "origin/$branch:docs/reports/pull-requests/wp/$id-$slug.md" >/dev/null 2>&1; then
    echo "== WP-$id already pushed, skipping" | tee -a "$LOG"; return 0
  fi

  echo "== WP-$id start $(date)" | tee -a "$LOG"
  for i in $(seq 1 "$MAX_TRIES"); do
    if claude --dangerously-skip-permissions --settings '{"sandbox":{"enabled":false}}' $f -p "$prompt" \
        | tee -a "$LOG" | grep -qx DONE; then
      git fetch origin --prune
      if git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
        echo "== WP-$id done $(date)" | tee -a "$LOG"; return 0
      fi
      echo "== WP-$id said DONE but $branch is not on origin; continuing" | tee -a "$LOG"
    fi
    f="-c"
    echo "== WP-$id attempt $i ended without DONE, pausing $(date)" | tee -a "$LOG"
    sleep "$PAUSE"
  done
  echo "== WP-$id gave up after $MAX_TRIES attempts $(date)" | tee -a "$LOG"; return 1
}

run_package 10.1 foundation      wp/10.1-foundation      main                   || exit 1
run_package 10.3 arabic-content  wp/10.3-arabic-content  wp/10.1-foundation     || exit 1
run_package 10.2 learner-screens wp/10.2-learner-screens wp/10.3-arabic-content || exit 1
run_package 10.4 admin-editor    wp/10.4-admin-editor    wp/10.3-arabic-content || exit 1

echo "== ALL FOUR PUSHED $(date)" | tee -a "$LOG"
