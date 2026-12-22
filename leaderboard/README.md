# Co-op leaderboard card

Show your squad's top 10 on your repo's README. A GitHub Action counts merged co-op pull requests,
draws a card, and commits it to your repo. It uses the built-in `GITHUB_TOKEN`, so it works for
private repos too, with no server and no sign-ups.

![Co-op leaderboard](https://raw.githubusercontent.com/ItsLimitlezz/CO-OP-MODE/main/.co-op/leaderboard.svg)

## Add it to your repo

1. Create `.github/workflows/co-op-leaderboard.yml`:

   ```yaml
   name: Co-op leaderboard
   on:
     pull_request:
       types: [closed]
     schedule:
       - cron: "17 */6 * * *"
     workflow_dispatch:
   permissions:
     contents: write
     pull-requests: read
   jobs:
     leaderboard:
       if: github.event_name != 'pull_request' || github.event.pull_request.merged == true
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
           with:
             ref: ${{ github.event.repository.default_branch }}
         - uses: ItsLimitlezz/CO-OP-MODE@main
   ```

2. Run it once: **Actions → Co-op leaderboard → Run workflow**. After that it updates every time a
   co-op PR merges, and every 6 hours.

3. Add the card to your README:

   ```markdown
   ![Co-op leaderboard](.co-op/leaderboard.svg)
   ```

## Options

```yaml
- uses: ItsLimitlezz/CO-OP-MODE@main
  with:
    top: 10                       # rows on the card
    title: Co-op leaderboard      # card title
    path: .co-op/leaderboard.svg  # where the card is written
```

## Notes

- A co-op PR is one from a `co-op/` branch or with the `co-op` label, which is what `ready-up.sh`
  makes. Kills are the ones that got merged.
- List a login in `.co-op/banned` (one per line) to keep a player off the card.
- If `main` is protected so nothing can push without review, the push step fails. Allow
  GitHub Actions to push, or set `path` to a file on an unprotected branch.
- The live scoreboard page for any public repo is in [`scoreboard/`](../scoreboard).
