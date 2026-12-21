<div align="center">

# 🎮 Co-op Mode

**Squad up. Ready up. Ship.**

Co-op Mode turns a coding project into a squad match. Your friends each bring their own Claude,
grab a task from the board, and their Claude Code knocks it out on its own branch while the raid
leader reviews and merges the pull requests.

</div>

---

## Why

Everyone has their own Claude plan, and most of it sits idle. Co-op Mode pools the squad's power on
one project **without sharing anyone's account**. Each person runs work on their own machine, with
their own Claude login, by choice. Nobody borrows a plan, a token or a password.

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

### The rules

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

## What's in the box

| | |
|---|---|
| [`scripts/ready-up.sh`](scripts/ready-up.sh) | The engine. Claims an issue, runs Claude Code, opens the PR. Works on its own in any terminal. |
| [`app/CoopLobby`](app/CoopLobby) | **Mac app.** A floating, resizable lobby that stays on top of your editor, plus a menu bar icon. Swift and SwiftUI. |
| [`desktop`](desktop) | **Windows and Linux app.** The same lobby built with Electron. Also runs on Mac. |
| [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) | Where this is going: the live squad lobby and the scoreboard. |

## Get in the game

Everyone needs:

- A GitHub account with access to the squad repo, and the [GitHub CLI](https://cli.github.com) signed in: `gh auth login`
- Claude Code (`npm install -g @anthropic-ai/claude-code`), signed in with **your own** Claude account
- `jq` (optional, it adds Claude's summary to each PR and powers the live activity line)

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

## For the raid leader

- Write small, clear issues: one change each, with what "done" looks like.
- Add the `co-op` label. The `co-op:in-progress` label is created for you on the first ready-up.
- Protect `main` so co-op PRs need your review before they merge.
- Add a `.co-op/config` with your test command (for example `COOP_TEST_CMD=swift test`) so every
  squadmate's Claude checks its work before opening a PR.

## Coming next

- **Live lobby:** see the whole squad's status in real time, with chat for the trash talk.
- **Scoreboard:** merged PRs are kills, commits are hit markers, tokens burned are bonus damage,
  and an MVP at the end of every session.
- **Hosted squads:** free to self-host, with a hosted option for squads that don't want to run a server.

---

<div align="center">

Built by [@ItsLimitlezz](https://github.com/ItsLimitlezz). Bring your own Claude.

</div>
