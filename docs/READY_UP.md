# Co-op Mode: ready-up script (milestone 1)

Your squad shares one GitHub repo. The raid leader writes tasks as GitHub issues labeled `co-op`.
Each squad member runs `ready-up.sh` on their own Mac. It claims a task, has **their own**
Claude Code do it on a new branch, then opens a pull request for the raid leader to review and merge.

Nobody uses anyone else's Claude plan or login. Each person spends their own usage, by choice.

## What happens when you ready up

1. Picks the lowest-numbered open `co-op` issue assigned to you. If none, takes an unassigned one.
   Issues already labeled `co-op:in-progress` are skipped.
2. Claims it: posts a short claim comment, assigns you and adds `co-op:in-progress`. If two
   squadmates ready up on the same issue at the same moment, the older claim comment wins and
   the other run backs off with exit code 6, so nobody spends their plan on a duplicate.
3. Makes a branch from the default branch: `co-op/<issue>-<short-title>-<you>`.
4. Runs Claude Code headless (`claude -p`) with the issue as the task.
5. Commits what Claude changed, pushes the branch, opens a PR that says `Closes #<issue>`,
   with Claude's summary, turn count and estimated usage in the description.
6. Drops `co-op:in-progress` (you stay assigned while the PR waits for review) and puts you back
   on the branch you started from.

If anything fails, the task goes back to the squad: the label comes off, you're unassigned
(unless the leader assigned it to you), and Claude's half-done changes are thrown away.
Pass `--keep-branch` to keep them for a look instead.

If Claude stops because you hit a usage limit, the script says you're **dead until it resets**,
hands the task back and exits with code 3. The future lobby will read that.

## Setup (each squad member, once)

```bash
brew install gh jq          # jq is optional, it adds Claude's summary and stats to the PR
gh auth login               # your own GitHub account, with access to the squad repo
npm install -g @anthropic-ai/claude-code   # or your usual Claude Code install
claude                      # sign in once with your own Claude Pro/Max account, then quit
git clone https://github.com/<leader>/<squad-repo>.git && cd <squad-repo>
```

Put `scripts/ready-up.sh` somewhere on your PATH, or run it from this repo.

## Use

```bash
ready-up.sh --dry-run      # which task would I get? changes nothing
ready-up.sh                # go
ready-up.sh --issue 12     # take a specific issue
ready-up.sh --draft        # open the PR as a draft
ready-up.sh --release 12   # give a task back after a run of yours was killed
ready-up.sh --help
```

Run it from inside your clone, with no uncommitted changes.

## Raid leader setup

- Create a `co-op` label and write each task as an issue with that label. Small, clear issues
  work best: one feature or fix, what "done" looks like, which files matter.
- Assign an issue to a squadmate to hand it to them, or leave it unassigned for anyone.
- The script creates `co-op:in-progress` the first time someone readies up.
- Protect `main` (Settings > Branches) so co-op PRs need your review before merging.

## Settings

Set as environment variables, or as `KEY=value` lines in `.co-op/config` at the repo root
(read as plain data, never run). Environment variables win.

| Setting | Default | What it does |
|---|---|---|
| `COOP_LABEL` | `co-op` | Label that marks squad tasks |
| `COOP_CLAIM_LABEL` | `co-op:in-progress` | Label added while someone works a task |
| `COOP_ALLOW_UNASSIGNED` | `1` | `0` = only take tasks assigned to you |
| `COOP_PERMISSION_MODE` | `acceptEdits` | Claude Code permission mode |
| `COOP_ALLOWED_TOOLS` | read, edit, read-only git | Tools Claude may use without asking |
| `COOP_TEST_CMD` | none | A test command Claude may run, e.g. `swift test` |
| `COOP_MODEL` | the engine's default | Model for Claude Code or Codex, e.g. `opus` |
| `COOP_EXTRA_PROMPT` | none | One line of extra instructions for every task |

Example `.co-op/config` for a Swift package:

```
COOP_TEST_CMD=swift test
COOP_EXTRA_PROMPT=Use Swift concurrency, no new dependencies.
```

### Choosing the engine

Claude Code does the work by default. If you are out of Claude usage, or you have another plan or a free local model, set `COOP_ENGINE` in your own environment:

| `COOP_ENGINE` | Runs | Notes |
|---|---|---|
| `claude` | Claude Code | The default. Shows live activity, turns and cost. |
| `codex` | `codex exec` | Runs in Codex's `workspace-write` sandbox: it can edit the clone and nothing else. |
| `local-agent` | `local-agent <repo> "<task>"` | A model on your own machine. It has no usage limit, so it can never be "dead". |

```bash
COOP_ENGINE=codex ready-up.sh
```

`COOP_ENGINE` is read from your environment only. A line for it in `.co-op/config` is ignored with a warning, because a repo must not choose what runs on your machine. The pull request says which engine did the work. A kill counts the same whichever engine got it.

`COOP_PERMISSION_MODE` and `COOP_ALLOWED_TOOLS` only apply to Claude Code. Codex is held by its own
sandbox, and `local-agent` runs with whatever your local setup allows, so only use it on repos
whose issues you trust.

### About permissions

Headless Claude Code can't stop and ask you. By default it may read and edit files and run
read-only git commands, and nothing else. Add your test command with `COOP_TEST_CMD` so it can
check its work. Avoid `bypassPermissions` unless the repo is sandboxed: the issue text is the
prompt, and anyone who can write issues can steer it.

## Run logs

While Claude works, the script prints one `[co-op] activity:` line per step (for example
`[co-op] activity: Editing Lobby.swift`), which the lobby apps show live. This needs `jq`.

Every run saves Claude Code's JSON result to `~/.co-op/runs/`, next to the full event stream
(`-stream.jsonl`). Those files are the raw data for
the scoreboard later: turns, estimated cost, success or failure.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | PR opened, or nothing to do |
| 1 | Setup problem (missing tool, dirty tree, branch already exists) |
| 3 | Usage limit hit, you're dead until it resets (never for `COOP_ENGINE=local-agent`) |
| 4 | The engine errored |
| 5 | The engine finished but changed no files |
| 6 | A squadmate claimed the same issue a moment earlier |

## Who can claim a task

Claims are settled by comment order: everyone who readies up on an issue posts a hidden claim
comment, and the oldest one wins. Only squad members' claims count. A claim counts when its author
is the repo's owner, a member or a collaborator, or has write access to the repo. On a public repo a
stranger can still post a claim comment, but the script ignores it and says so in the log.

## If a run was killed

A normal failure or Ctrl-C cleans up after itself. If the script was killed outright (a crash, a
power cut, or Stop in the Windows app before it could clean up), the issue keeps your claim comment,
the `co-op:in-progress` label and your assignment, and nobody can take it. Give it back with:

```bash
./ready-up.sh --release 12
```

That deletes your own claim comments on the issue and unassigns you. The label goes too, unless a
squadmate still has a claim. If your clone is still on the killed run's `co-op/12-...` branch, the
half-done work is thrown away and you're put back on the base branch. On any other branch no file is
touched. The Windows and Linux app runs this for you when you press Stop on Windows.

If the killed run had already pushed its branch, delete that branch on GitHub before retrying.

## Tested

`bash scripts/ready-up.test.sh` runs the script against a local git remote with stand-in `gh`,
`claude`, `codex` and `local-agent` commands: the happy path, a dry run, a lost claim race, claims by outsiders, `--release` and every engine. It needs `jq`.
Nothing in it touches GitHub or Claude.

The usage-limit path, `--keep-branch`, a dirty tree, branch collisions, a failed PR creation and
running without jq were checked by hand the same way. Written for macOS's bash 3.2 and Linux bash 5.
