#!/usr/bin/env bash
# Unattended run of WP-14.1, 14.2, 14.3 (14-launch-gaps-plan.md, section 10).
# One fresh Claude Code session per work package, in order, on stacked branches.
# Packages run one after another, not in parallel: they share one local Supabase stack
# and one dev-server port, and all three edit the message catalogs.
#
# Usage (owner's Mac):  caffeinate -dims bash ~/heap-fix/plan-14/agent-loops-14.sh
#
# The main checkout is left exactly as it is: this script never switches a branch,
# commits, or cleans there. Each session works in its own worktree under
# .claude/worktrees/. Until WP-14.1 is merged the plan is read from ~/heap-fix/plan-14/,
# and WP-14.1 commits it as its first commit.
# Re-running after an interruption skips every package already pushed.
#
# The whole script is one function, so Bash has read all of it before anything runs.
set -uo pipefail

main() {
  local REPO="${REPO:-$HOME/heap-fix}"
  local LOG="${LOG:-$HOME/heap-14-log.txt}"
  local MAX_TRIES="${MAX_TRIES:-40}" # attempts per package; a usage-limit pause is 15 minutes
  local PAUSE="${PAUSE:-900}"
  local PLAN="docs/spec/14-launch-gaps-plan.md"
  local STAGE="$REPO/plan-14"
  local FIRST="wp/14.1-share-metadata"

  cd "$REPO" || { echo "No repo at $REPO"; return 1; }
  command -v claude >/dev/null 2>&1 || { echo "The claude command is not on PATH."; return 1; }
  git fetch origin --prune || return 1

  # The plan must be readable from somewhere before the first session starts.
  if ! git cat-file -e "origin/main:$PLAN" 2>/dev/null \
    && ! git cat-file -e "origin/$FIRST:$PLAN" 2>/dev/null \
    && [ ! -f "$STAGE/14-launch-gaps-plan.md" ]; then
    echo "The plan is not on origin and not in $STAGE."; return 1
  fi

  run_package() {
    local id="$1" slug="$2" branch="$3" base="$4" f="" i
    local report="docs/reports/pull-requests/wp/$id-$slug.md"
    local prompt="Owner instruction for an unattended run. Run work package WP-$id (section 8 of the plan) with the work-package skill, under section 10 of the plan, which replaces the skill's stop-and-ask points. The plan is $PLAN on origin/$base; if it is not there, read $STAGE/14-launch-gaps-plan.md and follow its section 10 on committing it. Branch $branch from origin/$base, in a new Git worktree under .claude/worktrees/. Leave the main checkout at $REPO exactly as it is. If this is a continued session, first check the worktree's git status, its branch, and what is already committed and pushed, then carry on from there. Never open a pull request, merge, or push to main. When $branch is pushed with $report committed on it, print DONE as the last line, alone."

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

  run_package 14.1 share-metadata "$FIRST" main || return 1
  run_package 14.2 completion wp/14.2-completion "$FIRST" || return 1
  run_package 14.3 links-out wp/14.3-links-out wp/14.2-completion || return 1

  echo "== ALL THREE PUSHED $(date)" | tee -a "$LOG"
}

main "$@"
