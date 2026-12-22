<div align="center">

# 🎮 Co-op Mode

**Squad up. Ready up. Ship.**

Co-op Mode turns a coding project into a squad match. Your friends each bring their own Claude,
grab a task from the board, and their Claude Code knocks it out on its own branch while the raid
leader reviews and merges the pull requests.

</div>

<div align="center">

**[Website](https://itslimitlezz.github.io/CO-OP-MODE/)** · **[Live lobby](https://itslimitlezz.github.io/CO-OP-MODE/lobby/)** · **[Scoreboard](https://itslimitlezz.github.io/CO-OP-MODE/scoreboard/)** · **[Demo squad](https://itslimitlezz.github.io/CO-OP-MODE/lobby/?repo=demo)**

</div>

<div align="center">

![Co-op leaderboard](.co-op/leaderboard.svg)

</div>

---

## What it is

Co-op Mode turns a coding project into a squad match. Your friends each bring their own AI coding
plan, grab a task from the board, and work it on their own machine. The raid leader reviews and
merges the pull requests.

Everyone has their own AI plan, and most of it sits idle. Co-op Mode pools the squad on one project
without sharing anyone's account. Each person runs the work on their own machine with their own
login. Nobody borrows a plan, a token or a password.

Want to see it first? Open the [demo squad](https://itslimitlezz.github.io/CO-OP-MODE/lobby/?repo=demo).

## Quick start

### Join a squad

1. Install the [GitHub CLI](https://cli.github.com) and sign in with `gh auth login`.
2. Install Claude Code with `npm install -g @anthropic-ai/claude-code` and sign in with your own account.
3. Get the lobby app for your system. See [Get the lobby](#get-the-lobby) below.
4. Pick the squad repo, pick a task, press **Ready Up**.

`jq` is optional. It adds the AI's summary to each pull request and the live activity line.

### Start a squad

1. Break the project into small GitHub issues, one change each, saying what done looks like.
2. Add the `co-op` label to each issue.
3. Protect `main` so pull requests need your review.
4. Share the lobby link `https://itslimitlezz.github.io/CO-OP-MODE/lobby/?repo=owner/name` with your squad.

Add a `.co-op/config` file with a line like `COOP_TEST_CMD=npm test` so every squadmate's AI checks
its work before opening a pull request.

## How a match works

1. **The raid leader sets the board.** Break the project into small GitHub issues and give each one
   the `co-op` label. Assign one to a squadmate, or leave it open for anyone.
2. **Join the lobby.** Open Co-op Lobby, pick the squad repo, and see every open co-op task with
   who has it.
3. **Ready up.** Pick a task and press **Ready Up**. The task is claimed for you so nobody doubles up.
4. **In game.** Your Claude Code works the task headless on a fresh branch. The lobby shows what
   it's doing live: reading files, editing, running tests.
5. **Victory.** Claude's work comes back as a pull request that closes the issue. The raid leader
   reviews and merges. That's a kill.

### Stages

| Stage | What it means |
|---|---|
| **In Lobby** | You're in the repo, no task picked yet |
| **Ready Up** | Task picked, clone ready, one press to go |
| **Warm-up** | A dry run: shows the task and branch you'd get, spends no usage |
| **In Game** | Your Claude is working the task |
| **Victory** | Pull request open for the raid leader |
| **DNF** | The run stopped, failed, changed nothing, or a squadmate grabbed the task first |
| **Dead** | You hit your Claude usage limit. The task goes back to the squad until you respawn |

Two people can't take the same task: claims are settled by who posted first, and the slower run
backs off on its own.

## Get the lobby

No install needed to watch: the [web lobby](https://itslimitlezz.github.io/CO-OP-MODE/lobby/) shows any public repo's board in a browser.

**Mac**

```bash
brew install gh jq
git clone https://github.com/ItsLimitlezz/CO-OP-MODE.git
open CO-OP-MODE/app/CoopLobby/Package.swift   # then press Run in Xcode
```

**Windows or Linux**

```bash
git clone https://github.com/ItsLimitlezz/CO-OP-MODE.git
cd CO-OP-MODE/desktop
npm install
npm start
```

On Windows, install [Git for Windows](https://git-scm.com/download/win) too. Its Git Bash runs the
script, and Claude Code on Windows needs it anyway.

**Terminal only**

```bash
cd your-squad-repo
/path/to/CO-OP-MODE/scripts/ready-up.sh --dry-run   # warm-up
/path/to/CO-OP-MODE/scripts/ready-up.sh             # ready up
```

Full script docs, settings and exit codes are in [`docs/READY_UP.md`](docs/READY_UP.md).

## What's in the box

| | |
|---|---|
| [`scripts/ready-up.sh`](scripts/ready-up.sh) | The engine. Claims an issue, runs the AI, opens the pull request. Works on its own in any terminal. |
| [`app/CoopLobby`](app/CoopLobby) | **Mac app.** A tiny always-on-top HUD with your stage and what Claude is doing, and the full lobby in the menu bar. Swift and SwiftUI. |
| [`desktop`](desktop) | **Windows and Linux app.** The same lobby built with Electron. Also runs on Mac. |
| [`lobby`](lobby) | **Web lobby.** The squad's live board in a browser: free tasks, who's in game, what's in review. Static, no accounts. |
| [`scoreboard`](scoreboard) | **Scoreboard page.** Paste any public repo and see its leaderboard. Static, no accounts. |
| [`leaderboard`](leaderboard) | **Top 10 card** for your README, kept fresh by a GitHub Action. Works on private repos. |
| [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) | Where this is going: the live squad lobby and more. |

## Bring your own AI

Claude Code does the work by default. If you are out of Claude usage, set `COOP_ENGINE` in your own
environment.

| `COOP_ENGINE` | What runs |
|---|---|
| `claude` | Claude Code (the default) |
| `codex` | Codex, in its `workspace-write` sandbox |
| `local-agent` | A model on your own machine, which has no usage limit |

```bash
COOP_ENGINE=codex ready-up.sh
```

The setting is read from your environment only, so a repo can never choose what runs on your
machine. A kill counts the same whichever engine got it. More in
[Choosing the engine](docs/READY_UP.md#choosing-the-engine).

## Fair play

- Kills are merged co-op pull requests. A maintainer has to merge them, so nobody can fake their way up the board.
- Claims are settled by who posted first, and only squad members' claims count. A stranger commenting on a public repo can't block a task.
- Repo owners can disqualify a player by adding their GitHub login to `.co-op/banned`.
- Token counts stay off the board until they can be verified.
- No AI login, token or password ever leaves anyone's machine.

## When a run goes wrong

A failed or stopped run hands its task back to the squad by itself. If a run was killed outright
(a crash, a power cut), the task can stay claimed. Give it back with:

```bash
ready-up.sh --release 12
```

The Windows and Linux app does this for you when you press Stop on Windows. Details are in
[If a run was killed](docs/READY_UP.md#if-a-run-was-killed).

## Show off your squad

Put a live top 10 on your repo's README. Add one workflow file and one image line, and a GitHub
Action redraws the card every time a co-op PR merges. Setup is in [`leaderboard/`](leaderboard).

```markdown
![Co-op leaderboard](.co-op/leaderboard.svg)
```

## The website

The whole site is static files in this repo, hosted free on GitHub Pages. There is no server and no
database: GitHub is the database.

| Page | What it is |
|---|---|
| [`index.html`](index.html) | Home page with the pitch and install steps |
| [`lobby/`](lobby) | Live board for any public repo. Add `?repo=owner/name` to the link |
| [`scoreboard/`](scoreboard) | Leaderboard and kill feed for any public repo |
| [`assets/`](assets) | Shared styles and helpers |

To run it on your own fork: **Settings → Pages → Deploy from a branch → main, / (root)**. To work on
it locally, run `python3 -m http.server` in the repo root and open http://localhost:8000. Add
`?repo=demo` to the lobby or scoreboard link to see sample data.

## Working on Co-op Mode

Everything has tests that run without touching GitHub or any AI:

```bash
bash scripts/ready-up.test.sh
node lobby/board.test.js
node scoreboard/score.test.js
node leaderboard/svg.test.js
cd desktop && npm run check
```

The plan for what comes next is in [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md).

## Coming next

- **Live chat and presence:** see who's online right now, with chat for the trash talk.
- **Verified token stats:** tokens burned as bonus damage, once the numbers can be checked.
- **Hosted squads:** free to self-host, with a hosted option for squads that don't want to run a server.

---

<div align="center">

Built by [@ItsLimitlezz](https://github.com/ItsLimitlezz). Bring your own AI.

</div>
