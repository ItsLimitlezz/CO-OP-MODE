# Co-op Lobby for Windows and Linux

The same lobby as the Mac app, built with Electron so it runs on Windows, Linux and macOS:
pick a squad repo, see its open `co-op` issues, then **Ready Up** or **Dry Run**.

## Why Electron

Everyone in the squad already has Node.js, because Claude Code installs with npm. Electron runs
on Node, so friends can start the app with two commands and no other compilers or toolchains.

## You need

- Node.js 18 or later
- [GitHub CLI](https://cli.github.com), signed in: `gh auth login`
- Claude Code, signed in with your own account
- **Windows only:** [Git for Windows](https://git-scm.com/download/win). Its Git Bash runs
  `ready-up.sh`, and Claude Code on Windows needs it too.

## Run it

```bash
cd desktop
npm install
npm start
```

Then pick the squad repo (or type `owner/name`). Ready Up needs a clone of that repo, so press
**Clone to ~/Co-op** or **I have a clone…**.

The window stays on top of your other windows and can be resized. The header shows the repo,
your stage (In Lobby, Ready Up, In Game, Victory, DNF, Dead) and what Claude is doing right now.

The task list refreshes itself every 10 seconds while the window is showing, so you see tasks get
claimed. If someone takes the task you picked, the header tells you.

**Dry Run** uses no Claude usage. **Ready Up** spends your own Claude usage.

## Notes

- On Windows, **Stop** ends the run right away, so the script can't tidy up after itself. The app
  then gives the task back for you with `ready-up.sh --release`. If that fails, the status line
  shows the command to run yourself.
- `npm run check` runs a syntax check and tests for the helper code.
- Not built into an installer yet. That's a later step (electron-builder).
