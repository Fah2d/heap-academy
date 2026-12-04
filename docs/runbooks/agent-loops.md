# Unattended agent run (WP-10.x)

Runs the redesign work packages without the owner present, under `docs/spec/10-redesign-plan.md` section 9.

## Start

On the owner's Mac, with `~/heap-fix` clean and the plan merged on `main`:

```
caffeinate -dims bash ~/heap-fix/docs/runbooks/agent-loops.sh
```

`caffeinate` keeps the Mac awake for the whole run. Leave the lid open and the charger in.

## What it does

1. Updates `main`.
2. Runs one fresh Claude Code session per package, in order: 10.1, 10.3, 10.2, 10.4, each on its stacked branch.
3. A session that stops without printing `DONE` (usage limit, crash) is resumed with `-c` after 15 minutes, up to 40 times.
4. A package counts as finished only when its branch is on `origin` with its description file. Then the next one starts.
5. A package already pushed is skipped, so the script can be re-run after an interruption.

Packages run in sequence because they share one local Supabase stack and one dev-server port.

## Watch

```
tail -f ~/heap-redesign-log.txt
grep '^==' ~/heap-redesign-log.txt
```

## After the run

Each branch has `docs/reports/pull-requests/wp/10.x-<slug>.md`. Read its "Decisions taken without the owner", "Blocked", and "Needs the owner" sections, then open and merge the pull requests in order 10.1, 10.3, 10.2, 10.4 through the normal release process.

Merges are squashes, so after merging one package, move the next branch onto `main` before opening its pull request, then push it with `--force-with-lease` (a work-package branch, never `main`):

```
git fetch origin
git rebase --onto origin/main origin/wp/10.1-foundation wp/10.3-arabic-content
git push --force-with-lease origin wp/10.3-arabic-content
```

Do the same for 10.2 and 10.4 onto `main` once 10.3 is merged, with `origin/wp/10.3-arabic-content` as the old base.

## Stop

`Ctrl-C` in the terminal. Re-running the script resumes from the first package not yet pushed.
