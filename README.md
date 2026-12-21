# Co-op Mode

Squad coding with Claude Code. The raid leader breaks a project into GitHub issues labeled `co-op`.
Each squad member readies up on their own Claude plan, their Claude Code takes a task on its own
branch, and it comes back as a pull request for the leader to review and merge.

Nobody borrows anyone's plan or login. Each person runs work on their own account, by choice.

## Status

Milestone 1: the ready-up script, plus the lobby app for Mac, Windows and Linux.

- [`scripts/ready-up.sh`](scripts/ready-up.sh): claim a `co-op` issue, run Claude Code headless on a new branch, open a PR.
- [`docs/READY_UP.md`](docs/READY_UP.md): setup and usage for the script.
- [`app/CoopLobby`](app/CoopLobby): Mac menu bar app with the task list and a Ready Up button.
- [`desktop`](desktop): the same lobby for Windows and Linux (Electron).
- [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md): phases, milestone 1 in detail, and the data model for the live lobby.

## Quick start

```bash
brew install gh jq && gh auth login
claude                                   # sign in once with your own Claude account
git clone https://github.com/ItsLimitlezz/CO-OP-MODE.git && cd CO-OP-MODE
scripts/ready-up.sh --dry-run            # see which task you'd get
scripts/ready-up.sh                      # ready up
```
