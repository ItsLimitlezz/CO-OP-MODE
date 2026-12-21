# Co-op Mode build plan

A squad of about five friends, each on their own Claude plan, works one repo together. The raid leader breaks the project into GitHub issues. Each friend readies up, their own Claude Code takes a task on its own branch and opens a pull request, and the leader reviews and merges. Later it gets a live lobby and a match-style scoreboard.

## Phases

1. **Ready-up script (now).** A shell script each person runs: claim a `co-op` issue, run Claude Code headless on a new branch, open a PR. No server. Done when the squad has merged real PRs made this way.
2. **Squad CLI.** Turn the script into a small Swift command-line tool (`coop ready`, `coop status`, `coop board`) with a config file per repo, so the Mac app can reuse the same code. Add a `coop board` view of open, claimed and in-review tasks from GitHub.
3. **Menu bar lobby (Mac app).** A Swift menu bar app: sign in with GitHub, pick the squad repo, press Ready Up. It runs the CLI underneath and shows your run live from Claude Code's stream-json output.
4. **Live lobby (Supabase).** Everyone in the squad sees each other's status in real time: ready, working, PR open, dead. Presence and chat for the trash talk.
5. **Scoreboard.** Merged PRs are kills, commits are hit markers, tokens burned are bonus damage, MVP at the end of a session. Hitting a usage limit marks you dead until reset.
6. **Ship it.** Open core on GitHub, free self-hosting, then a hosted squad tier and per-seat team pricing.

## Milestone 1 in detail

Already written: `ready-up.sh` and its README.

- **Pick:** lowest-numbered open issue labeled `co-op` that's assigned to you, else unassigned. Skips anything labeled `co-op:in-progress`.
- **Claim:** posts a claim comment, assigns you and adds `co-op:in-progress`. If two people ready up on the same issue at once, the older claim comment wins and the other backs off.
- **Branch:** `co-op/<issue>-<short-title>-<login>` from the default branch.
- **Run:** `claude -p --output-format json --permission-mode acceptEdits` with the issue as the prompt. Claude may read, edit and run read-only git commands, plus one test command you choose.
- **Ship:** the script commits, pushes and opens a PR that says `Closes #N`, with Claude's summary, turns and estimated cost.
- **Fail safe:** any failure hands the task back and throws away the half-done branch. A usage limit exits with code 3, which is "dead" for the scoreboard later.
- **Logs:** every run's JSON goes to `~/.co-op/runs/`, the raw data for scoring.

How to try it this week:

1. The raid leader adds the script to the co-op-mode repo, creates a `co-op` label and writes 3 small issues.
2. Each friend installs gh and Claude Code, clones the repo and runs `ready-up.sh --dry-run`, then `ready-up.sh`.
3. The raid leader reviews and merges. Note what broke and what felt slow. That list becomes milestone 2.

Open questions for milestone 1:

- Which test command each project uses (`swift test`, `xcodebuild test`, `npm test`), so Claude can check its work.
- Whether tasks should be assigned up front or first come, first served. The script supports both.
- Protect `main` so co-op PRs need the leader's review.

## Data model for the Supabase lobby (phase 4)

GitHub stays the source of truth for tasks and PRs. Supabase holds the live game state.

- **squads:** id, name, github_repo, leader_user_id, created_at
- **members:** squad_id, user_id, github_login, display_name, role (leader or member), joined_at
- **sessions:** id, squad_id, started_at, ended_at, mvp_user_id. One "match".
- **runs:** id, session_id, user_id, issue_number, branch, status (claimed, working, pr_open, merged, failed, dead), pr_url, started_at, finished_at, turns, tokens_in, tokens_out, cost_estimate_usd
- **events:** id, session_id, user_id, run_id, kind (ready, commit, pr_opened, pr_merged, limit_hit, revived, chat), payload json, created_at. The scoreboard is built from these.
- **presence:** Supabase Realtime presence per squad channel for who's online and ready, with no table needed.

Scoring from events: a `pr_merged` is a kill, a `commit` is a hit marker, tokens from `runs` are bonus damage, and `limit_hit` marks the player dead until `revived`. MVP is the most kills, ties broken by damage.

Security notes: row-level security so members only read their own squad, no Claude credentials ever leave anyone's machine, and the app only reports stats, never code or prompts.

## Stack

- **Lobby app:** Swift, SwiftUI menu bar app (MenuBarExtra), macOS 14 or later.
- **Core:** Swift CLI shared by the app (phase 2), shelling out to `gh`, `git` and `claude`.
- **Tasks and review:** GitHub Issues, branches and pull requests.
- **Agent:** Claude Code headless on each person's own machine and account.
- **Live state:** Supabase (Postgres, Realtime, Auth with GitHub sign-in).
