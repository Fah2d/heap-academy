#!/usr/bin/env bash
# Unattended run of WP-15.1, 15.2, 15.3 (15-leaderboard-and-frames-plan.md, section 11).
# One fresh Claude Code session per work package, in order, on stacked branches.
# Packages run one after another, not in parallel: they share one local Supabase stack
# and one dev-server port, two of them add a migration, and two edit the message catalogs.
#
# Usage (owner's Mac):  caffeinate -dims bash ~/heap-fix/plan-15/agent-loops-15.sh
#
# The main checkout is left exactly as it is: this script never switches a branch,
# commits, or cleans there. Each session works in its own worktree under
# .claude/worktrees/. Until WP-15.1 is merged the plan is read from ~/heap-fix/plan-15/,
# and WP-15.1 commits it as its first commit.
# Re-running after an interruption skips every package already pushed.
#
# The whole script is one function, so Bash has read all of it before anything runs.
set -uo pipefail

main() {
  local REPO="${REPO:-$HOME/heap-fix}"
  local LOG="${LOG:-$HOME/heap-15-log.txt}"
  local MAX_TRIES="${MAX_TRIES:-40}" # attempts per package; a usage-limit pause is 15 minutes
  local PAUSE="${PAUSE:-900}"
  local PLAN="docs/spec/15-leaderboard-and-frames-plan.md"
  local STAGE="$REPO/plan-15"
  local FIRST="wp/15.1-leaderboard-data"

  cd "$REPO" || { echo "No repo at $REPO"; return 1; }
  command -v claude >/dev/null 2>&1 || { echo "The claude command is not on PATH."; return 1; }
  git fetch origin --prune || return 1

  # The plan must be readable from somewhere before the first session starts.
  if ! git cat-file -e "origin/main:$PLAN" 2>/dev/null \
    && ! git cat-file -e "origin/$FIRST:$PLAN" 2>/dev/null \
    && [ ! -f "$STAGE/15-leaderboard-and-frames-plan.md" ]; then
    echo "The plan is not on origin and not in $STAGE."; return 1
  fi

  run_package() {
    local id="$1" slug="$2" branch="$3" base="$4" f="" i
    local report="docs/reports/pull-requests/wp/$id-$slug.md"
    local prompt="Owner instruction for an unattended run. Run work package WP-$id (section 8 of the plan) with the work-package skill, under section 11 of the plan, which replaces the skill's stop-and-ask points. The plan is $PLAN on origin/$base; if it is not there, read $STAGE/15-leaderboard-and-frames-plan.md and follow its section 11 on committing it. Branch $branch from origin/$base, in a new Git worktree under .claude/worktrees/. Leave the main checkout at $REPO exactly as it is. If this is a continued session, first check the worktree's git status, its branch, and what is already committed and pushed, then carry on from there. Never open a pull request, merge, or push to main. When $branch is pushed with $report committed on it, print DONE as the last line, alone."

    if git cat-file -e "origin/$branch:$report" 2>/dev/null; then
      echo "== WP-$id already pushed, skipping" | tee -a "$LOG"; return 0
    fi

    echo "== WP-$id start $(date)" | tee -a "$LOG"
    for i in $(seq 1 "$MAX_TRIES"); do
      # $f is empty on the first attempt and -c (continue the session) after it.
      # shellcheck disable=SC2086
      if claude --dangerously-skip-permissions --settings '{"sandbox":{"enabled":false}}' $f -p "$prompt" \
        | tee -a "$LOG" | grep -qx DONE; then
        git fetch origin --prune
        if git cat-file -e "origin/$branch:$report" 2>/dev/null; then
          echo "== WP-$id done $(date)" | tee -a "$LOG"; return 0
        fi
        echo "== WP-$id said DONE but $report is not on origin/$branch; continuing" | tee -a "$LOG"
      fi
      f="-c"
      echo "== WP-$id attempt $i ended without DONE, pausing $(date)" | tee -a "$LOG"
      sleep "$PAUSE"
    done
    echo "== WP-$id gave up after $MAX_TRIES attempts $(date)" | tee -a "$LOG"; return 1
  }

  run_package 15.1 leaderboard-data "$FIRST" main || return 1
  run_package 15.2 leaderboard-page wp/15.2-leaderboard-page "$FIRST" || return 1
  run_package 15.3 frames wp/15.3-frames wp/15.2-leaderboard-page || return 1

  echo "== ALL THREE PUSHED $(date)" | tee -a "$LOG"
}

main "$@"
