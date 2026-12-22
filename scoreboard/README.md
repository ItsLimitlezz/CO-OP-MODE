# Co-op Mode scoreboard

A single static page: type any public repo and it builds the leaderboard straight from GitHub.
No server, no accounts, no database. GitHub is the database.

- **Kills** are merged co-op pull requests (a `co-op/` branch or the `co-op` label).
- **In game** is open co-op PRs. **Thrown** is co-op PRs closed without merging.
- **MVP** is whoever has the most kills, ties going to fewer thrown PRs, then the earlier first kill.

## Anti-cheat

Kills only count pull requests that someone with merge rights accepted, so a player can't fake them
from their own machine. Repo owners can also disqualify a player by listing their GitHub login in
`.co-op/banned` on the default branch, one per line.

Token counts are left off for now, because each player's machine reports its own numbers. They can
come back once there's a way to verify them, like signed stamps or a small verifying server.

## Open it

- Online: https://itslimitlezz.github.io/CO-OP-MODE/scoreboard/. Add `?repo=owner/name` to open a specific repo, or `?repo=demo` for sample data.
- Locally: run `python3 -m http.server` in the repo root and open http://localhost:8000/scoreboard/. The page loads shared files from `../assets`, so open it through the server, not as a file.

Signed-out visitors get 60 GitHub requests an hour, which covers a few loads. Private repos need
the [leaderboard card](../leaderboard) instead, since that runs with the repo's own token.

`node scoreboard/score.test.js` runs the ranking tests.
