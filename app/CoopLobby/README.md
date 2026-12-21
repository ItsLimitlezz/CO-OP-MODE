# Co-op Lobby (menu bar app)

A small Mac menu bar app on top of `scripts/ready-up.sh`. It lists the squad's `co-op` issues,
shows who has each one, and has a **Ready Up** button that runs the script for the task you pick.

## Run it

1. Open `app/CoopLobby/Package.swift` in Xcode 15 or later.
2. Press Run. A game controller icon shows up in your menu bar (no Dock icon).
3. Click it, choose your clone of the squad repo, and pick a task.

Or from Terminal: `cd app/CoopLobby && swift run`.

Building and opening the app uses no Claude usage. You need `gh` signed in (`gh auth login`).

## Buttons

- **Dry Run:** shows which task and branch you'd get. Claims nothing and uses no Claude usage.
- **Ready Up:** claims the task, runs your Claude Code on it, and opens a PR. This spends your own
  Claude usage.
- **Stop:** stops the run and hands the task back to the squad.

## What the icon means

| Icon | State |
|---|---|
| Game controller | Idle |
| Bolt | Your Claude is working |
| Seal with a check | PR open |
| Red octagon | Dead: you hit your usage limit |
| Triangle | Something failed, see the log |

## Notes

- Needs macOS 14 or later.
- The app runs the repo's own `scripts/ready-up.sh`. If your squad repo doesn't have it, use
  **Choose Script…** to point at a copy.
- This first version wasn't compiled before it was pushed. If Xcode shows an error, paste it
  back and it gets fixed.
- Next: the live lobby (everyone's status in real time) and the scoreboard, from the build plan.
