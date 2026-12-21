# Co-op Lobby (menu bar app)

A small Mac menu bar app on top of `scripts/ready-up.sh`. Pick a squad repo and it lists that
repo's open `co-op` issues, shows who has each one, and has a **Ready Up** button that runs the
script for the task you pick.

## Run it

1. Open `app/CoopLobby/Package.swift` in Xcode 15 or later.
2. Press Run. Two things appear (no Dock icon):
   - **The HUD:** a small strip that floats on top of your other windows and shows the repo, your
     stage and what Claude is doing. Drag it anywhere by any part of it. Click it to open the lobby.
   - **The lobby:** the full view (repos, tasks, Ready Up) drops down from the game controller
     icon in the menu bar.
3. Pick the squad repo from your GitHub repos (or type `owner/name`), and pick a task.
4. To ready up, the app needs a clone of that repo on your Mac. Press **Clone to ~/Co-op**, or
   **I Have a Clone…** if you already have one.

Or from Terminal: `cd app/CoopLobby && swift run`.

Building and opening the app uses no Claude usage. You need `gh` signed in (`gh auth login`).

## Buttons

- **Dry Run:** shows which task and branch you'd get. Claims nothing and uses no Claude usage.
- **Ready Up:** claims the task, runs your Claude Code on it, and opens a PR. This spends your own
  Claude usage.
- **Stop:** stops the run and hands the task back to the squad.

## Live task list

The task list refreshes itself every 10 seconds while the lobby or HUD is showing (every 60 when
both are hidden, and not during your own run), so you see a Free task flip to a squadmate's name.
If someone takes the task you picked, the lobby tells you. The claim check at Ready Up still decides
any tie.

## The header

In the HUD and the lobby, next to the repo name, is your stage (In Lobby, Ready Up, Warm-up, In Game, Victory, DNF, Dead) and a
live line on what Claude is doing, like "Editing Lobby.swift". The live line needs `jq`.

## What the menu bar icon means

| Icon | State |
|---|---|
| Game controller | Idle |
| Bolt | Your Claude is working |
| Seal with a check | PR open |
| Red octagon | Dead: you hit your usage limit |
| Triangle | Something failed, see the log |

## Notes

- Needs macOS 14 or later.
- The app runs the squad repo's own `scripts/ready-up.sh` if it has one, otherwise the copy in
  this Co-op Mode checkout, so any repo with `co-op` issues works.
- Builds in Xcode on macOS 14 or later. If Xcode shows an error, paste it
  back and it gets fixed.
- Next: the live lobby (everyone's status in real time) and the scoreboard, from the build plan.
