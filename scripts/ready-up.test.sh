#!/usr/bin/env bash
# Tests for ready-up.sh. Run: bash scripts/ready-up.test.sh
#
# Nothing here touches GitHub or Claude. Each test gets a throwaway git clone with a local
# "origin", and stand-in `gh` and `claude` commands that are first on PATH. The stand-in gh keeps
# its state as JSON files and logs every call, so a test can check what the script asked for.
# Needs git and jq.

set -uo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/ready-up.sh"
command -v jq >/dev/null 2>&1 || { echo "ready-up tests skipped: jq is not installed"; exit 0; }

ROOT="$(mktemp -d)"
trap 'rm -rf "$ROOT"' EXIT
FAILS=0
TEST=""

# ---------- stand-in commands ----------
mkdir -p "$ROOT/bin"
cat > "$ROOT/bin/gh" <<'FAKE'
#!/usr/bin/env bash
# Stand-in gh. State lives in $COOP_FAKE: me, issue.json, comments.json, perms.json, calls.log.
S="$COOP_FAKE"
printf '%s\n' "$*" >> "$S/calls.log"
filter=""; prev=""
for a in "$@"; do [[ "$prev" == "--jq" ]] && filter="$a"; prev="$a"; done
out() { if [[ -n "$filter" ]]; then jq -r "$filter"; else cat; fi; }

case "$1 ${2:-}" in
  "auth status") exit 0 ;;
  "repo view")
    printf '{"nameWithOwner":"o/r","defaultBranchRef":{"name":"main"}}' | out ;;
  "api user") printf '{"login":"%s"}' "$(cat "$S/me")" | out ;;
  "api -X")   # gh api -X DELETE repos/o/r/issues/comments/<id>
    id="${4##*/}"
    jq --argjson id "$id" 'map(select(.id != $id))' "$S/comments.json" > "$S/comments.tmp" && mv "$S/comments.tmp" "$S/comments.json" ;;
  "api repos/o/r/issues/"*)   # the comments of an issue, one page
    if [[ "$2" == *"page=1" ]]; then out < "$S/comments.json"; else printf '[]' | out; fi ;;
  "api repos/o/r/collaborators/"*)   # .../collaborators/<login>/permission
    login="${2#repos/o/r/collaborators/}"; login="${login%%/*}"
    perm="$(jq -r --arg l "$login" '.[$l] // empty' "$S/perms.json")"
    [[ -n "$perm" ]] || exit 1
    printf '{"permission":"%s"}' "$perm" | out ;;
  "issue view") out < "$S/issue.json" ;;
  "issue list") jq '[.]' "$S/issue.json" | out ;;
  "issue comment")   # posts a claim as "me" with the next free id
    id="$(jq '([.[].id] | max // 100) + 1' "$S/comments.json")"
    jq --argjson id "$id" --arg me "$(cat "$S/me")" --arg body "$5" \
      '. + [{id: $id, body: $body, user: {login: $me}, author_association: "COLLABORATOR"}]' \
      "$S/comments.json" > "$S/comments.tmp" && mv "$S/comments.tmp" "$S/comments.json"
    echo "https://github.com/o/r/issues/$3#issuecomment-$id" ;;
  "issue edit"|"label create"|"pr edit") exit 0 ;;
  "pr create") echo "https://github.com/o/r/pull/99" ;;
  *) echo "fake gh: unexpected call: $*" >&2; exit 1 ;;
esac
FAKE

cat > "$ROOT/bin/claude" <<'FAKE'
#!/usr/bin/env bash
# Stand-in Claude Code: changes one file and prints a result line, or fails if told to.
printf '%s\n' "$*" >> "$COOP_FAKE/claude-args.log"
cat > /dev/null
[[ "${FAKE_CLAUDE_FAIL:-0}" == "1" ]] && { echo '{"type":"result","is_error":true,"result":"boom"}'; exit 1; }
echo "done by claude" > claude-was-here.txt
echo '{"type":"result","is_error":false,"result":"Did the task.","num_turns":2,"total_cost_usd":0.01}'
FAKE
cat > "$ROOT/bin/codex" <<'FAKE'
#!/usr/bin/env bash
# Stand-in Codex: changes one file and writes its last message to the --output-last-message file.
printf '%s\n' "$*" >> "$COOP_FAKE/codex-args.log"
cat > /dev/null
[[ "${FAKE_CODEX_FAIL:-0}" == "1" ]] && { echo "ERROR: You've hit your usage limit."; exit 1; }
prev=""
for a in "$@"; do [[ "$prev" == "--output-last-message" ]] && echo "Codex did the task." > "$a"; prev="$a"; done
echo "done by codex" > codex-was-here.txt
FAKE

cat > "$ROOT/bin/local-agent" <<'FAKE'
#!/usr/bin/env bash
# Stand-in local-agent <repo-dir> "<task>": changes one file in the repo, and commits it if told to.
printf '%s\n' "$1" >> "$COOP_FAKE/local-agent-args.log"
[[ "${FAKE_LOCAL_FAIL:-0}" == "1" ]] && { echo "the model limit reached its usage limit"; exit 2; }
cd "$1" || exit 1
echo "done by a local model" > local-was-here.txt
if [[ "${FAKE_LOCAL_COMMITS:-0}" == "1" ]]; then git add -A && git commit -q -m "local model commit"; fi
exit 0
FAKE
chmod +x "$ROOT/bin/gh" "$ROOT/bin/claude" "$ROOT/bin/codex" "$ROOT/bin/local-agent"

# ---------- helpers ----------
# setup NAME: a fresh clone in $CLONE, state in $COOP_FAKE. You are "amy", the issue is #7.
setup() {
  TEST="$1"
  local dir="$ROOT/$RANDOM$RANDOM"
  export COOP_FAKE="$dir/state"
  CLONE="$dir/clone"
  mkdir -p "$COOP_FAKE"
  echo amy > "$COOP_FAKE/me"
  echo '[]' > "$COOP_FAKE/comments.json"
  echo '{}' > "$COOP_FAKE/perms.json"
  : > "$COOP_FAKE/calls.log"
  set_issue '[]' '[{"name":"co-op"}]'
  git init -q --bare "$dir/origin.git"
  git init -q "$CLONE"
  (
    cd "$CLONE" || exit 1
    git config user.name Test; git config user.email test@example.com
    git checkout -q -b main
    echo hello > README.md; git add README.md; git commit -q -m first
    git remote add origin "$dir/origin.git"; git push -q -u origin main
  ) >/dev/null 2>&1
}

# set_issue ASSIGNEES_JSON LABELS_JSON: what `gh issue view` and `gh issue list` return for #7.
set_issue() {
  jq -n --argjson a "$1" --argjson l "$2" \
    '{number: 7, title: "Add a thing", state: "OPEN", url: "https://github.com/o/r/issues/7", body: "Please add a thing.", assignees: $a, labels: $l}' \
    > "$COOP_FAKE/issue.json"
}

# add_claim ID LOGIN [ASSOCIATION]: an existing claim comment on the issue.
add_claim() {
  jq --argjson id "$1" --arg login "$2" --arg assoc "${3:-COLLABORATOR}" \
    '. + [{id: $id, body: "<!-- co-op-claim -->\n@\($login) readied up", user: {login: $login}, author_association: $assoc}]' \
    "$COOP_FAKE/comments.json" > "$COOP_FAKE/comments.tmp" && mv "$COOP_FAKE/comments.tmp" "$COOP_FAKE/comments.json"
}

# run ARGS...: runs ready-up.sh in the clone. Sets $CODE and $OUT (stdout and stderr).
run() {
  OUT="$(cd "$CLONE" && PATH="$ROOT/bin:$PATH" HOME="$ROOT/home" COOP_CLAIM_WAIT=0 bash "$SCRIPT" "$@" 2>&1)"
  CODE=$?
}

fail() { FAILS=$((FAILS + 1)); printf 'FAIL [%s] %s\n' "$TEST" "$*"; }
expect_code() { [[ "$CODE" == "$1" ]] || fail "exit code $CODE, wanted $1. Output: $OUT"; }
expect_out() { [[ "$OUT" == *"$1"* ]] || fail "output lacks: $1. Output: $OUT"; }
called() { grep -qF -- "$1" "$COOP_FAKE/calls.log"; }
expect_called() { called "$1" || fail "gh was not called with: $1"; }
expect_not_called() { ! called "$1" || fail "gh was called with: $1"; }
claim_ids() { jq -r '[.[].id] | join(",")' "$COOP_FAKE/comments.json"; }
expect_claims() { [[ "$(claim_ids)" == "$1" ]] || fail "claim comments left: [$(claim_ids)], wanted [$1]"; }
branch() { git -C "$CLONE" symbolic-ref --short HEAD; }
expect_branch() { [[ "$(branch)" == "$1" ]] || fail "on branch $(branch), wanted $1"; }

# ---------- the normal run ----------
setup "happy path opens a PR"
run --issue 7
expect_code 0
expect_out "https://github.com/o/r/pull/99"
expect_called "issue edit 7 --repo o/r --add-assignee @me --add-label co-op:in-progress"
expect_called "pr create"
expect_claims ""            # the claim comment is removed once the PR is open
expect_branch main

setup "dry run claims nothing"
run --issue 7 --dry-run
expect_code 0
expect_not_called "issue comment"
expect_not_called "issue edit"

setup "an older claim by a squadmate wins the race"
add_claim 50 bob
run --issue 7
expect_code 6
expect_claims "50"
expect_not_called "--remove-label"
expect_branch main

# ---------- --release ----------
setup "release removes your own claim, the label and the assignment"
add_claim 50 amy
set_issue '[{"login":"amy"}]' '[{"name":"co-op"},{"name":"co-op:in-progress"}]'
run --release 7
expect_code 0
expect_claims ""
expect_called "issue edit 7 --repo o/r --remove-label co-op:in-progress --remove-assignee @me"

setup "release throws away the killed run's branch"
add_claim 50 amy
(cd "$CLONE" && git checkout -q -b co-op/7-add-a-thing-amy && echo half > half-done.txt && echo changed >> README.md)
run --release 7
expect_code 0
expect_branch main
[[ ! -e "$CLONE/half-done.txt" ]] || fail "half-done.txt is still there"
[[ -z "$(git -C "$CLONE" status --porcelain)" ]] || fail "the clone is still dirty"
git -C "$CLONE" show-ref --verify --quiet refs/heads/co-op/7-add-a-thing-amy && fail "the co-op branch still exists"

# ---------- more --release tests ----------
setup "release keeps the label when a squadmate still has a claim"
add_claim 50 bob
add_claim 51 amy
run --release 7
expect_code 0
expect_claims "50"
expect_not_called "--remove-label"
expect_called "issue edit 7 --repo o/r --remove-assignee @me"
expect_out "A squadmate still has a claim"

setup "release with nothing to release exits 0"
run --release 7
expect_code 0
expect_out "You had no claim on #7"
expect_not_called "--remove-assignee"
expect_called "issue edit 7 --repo o/r --remove-label co-op:in-progress"

setup "release leaves a dirty clone on another branch alone"
add_claim 50 amy
(cd "$CLONE" && git checkout -q -b my-own-work && echo mine > mine.txt && echo changed >> README.md)
run --release 7
expect_code 0
expect_branch my-own-work
expect_claims ""
[[ -e "$CLONE/mine.txt" ]] || fail "mine.txt was deleted"
grep -q changed "$CLONE/README.md" || fail "README.md was reset"

setup "release rejects a bad issue number"
run --release abc
expect_code 1
expect_out "--release must be an issue number"
expect_not_called "issue edit"

# ---------- only squad members' claims count ----------
setup "an outsider's older claim is ignored"
add_claim 50 mallory NONE
run --issue 7
expect_code 0
expect_out "Ignoring a claim by @mallory"
expect_called "api repos/o/r/collaborators/mallory/permission"
expect_called "pr create"

setup "an outsider with read access is ignored too"
add_claim 50 mallory CONTRIBUTOR
echo '{"mallory":"read"}' > "$COOP_FAKE/perms.json"
run --issue 7
expect_code 0
expect_out "they can't push to o/r"

setup "a private organisation member with write access still wins"
add_claim 50 bob CONTRIBUTOR
echo '{"bob":"write"}' > "$COOP_FAKE/perms.json"
run --issue 7
expect_code 6
expect_claims "50"

setup "an older claim of your own from another clone wins"
add_claim 50 amy NONE
run --issue 7
expect_code 6
expect_out "Another ready-up of yours already claimed #7"
expect_not_called "collaborators/amy"

setup "release drops the label when only an outsider's claim is left"
add_claim 50 mallory NONE
add_claim 51 amy
run --release 7
expect_code 0
expect_claims "50"
expect_called "issue edit 7 --repo o/r --remove-label co-op:in-progress --remove-assignee @me"

# ---------- engines ----------
# pushed_files: the commit message and file list of the branch the script pushed.
pushed_files() { git --git-dir="$(dirname "$CLONE")/origin.git" show --stat --format=%B "refs/heads/co-op/7-add-a-thing-amy"; }

setup "codex engine opens a PR"
COOP_ENGINE=codex run --issue 7
expect_code 0
expect_called "pr create"
expect_out "Codex is working on #7"
[[ "$(pushed_files)" == *"codex-was-here.txt"* ]] || fail "codex's file was not pushed"
[[ "$(pushed_files)" == *"Done by amy's Codex"* ]] || fail "the commit message doesn't name Codex"
grep -q -- "exec --sandbox workspace-write" "$COOP_FAKE/codex-args.log" || fail "codex was not run in the workspace-write sandbox"
[[ ! -e "$COOP_FAKE/claude-args.log" ]] || fail "claude was run too"

setup "local-agent engine opens a PR"
COOP_ENGINE=local-agent run --issue 7
expect_code 0
expect_called "pr create"
[[ "$(pushed_files)" == *"local-was-here.txt"* ]] || fail "the local model's file was not pushed"
[[ "$(pushed_files)" == *"Done by amy's local model"* ]] || fail "the commit message doesn't name the local model"

setup "an engine that commits its own work still gets a PR"
COOP_ENGINE=local-agent FAKE_LOCAL_COMMITS=1 run --issue 7
expect_code 0
expect_called "pr create"
[[ "$(pushed_files)" == *"local-was-here.txt"* ]] || fail "the local model's own commit was not pushed"

setup "a failing codex hands the task back as dead"
COOP_ENGINE=codex FAKE_CODEX_FAIL=1 run --issue 7
expect_code 3
expect_claims ""
expect_called "--remove-label co-op:in-progress"
expect_not_called "pr create"
expect_branch main

setup "a failing local model is never dead, just failed"
COOP_ENGINE=local-agent FAKE_LOCAL_FAIL=1 run --issue 7
expect_code 4
expect_claims ""
expect_not_called "pr create"
expect_branch main

setup "a failing claude hands the task back"
FAKE_CLAUDE_FAIL=1 run --issue 7
expect_code 4
expect_claims ""
expect_called "--remove-label co-op:in-progress"
expect_branch main

setup "COOP_ENGINE in .co-op/config is ignored"
(cd "$CLONE" && mkdir -p .co-op && echo 'COOP_ENGINE=codex' > .co-op/config && git add .co-op && git commit -q -m config && git push -q origin main) >/dev/null 2>&1
run --issue 7
expect_code 0
expect_out "Ignoring COOP_ENGINE in .co-op/config"
[[ -e "$COOP_FAKE/claude-args.log" ]] || fail "claude was not run"
[[ ! -e "$COOP_FAKE/codex-args.log" ]] || fail "codex was run although only the config asked for it"

setup "an unknown engine is refused"
COOP_ENGINE=gpt run --issue 7
expect_code 1
expect_out "COOP_ENGINE must be claude, codex or local-agent"
expect_not_called "issue comment"

setup "with no engine set, claude gets the same arguments as before"
run --issue 7
expect_code 0
WANT="-p --output-format stream-json --verbose --permission-mode acceptEdits --allowedTools Read,Edit,Write,Glob,Grep,Bash(git status:*),Bash(git diff:*),Bash(git log:*),Bash(ls:*)"
[[ "$(cat "$COOP_FAKE/claude-args.log")" == "$WANT" ]] || fail "claude was run with: $(cat "$COOP_FAKE/claude-args.log")"
[[ "$(pushed_files)" == *"Done by amy's Claude Code via Co-op Mode ready-up."* ]] || fail "the commit message changed"

# ---------- result ----------
if [[ $FAILS -gt 0 ]]; then
  echo "ready-up tests: $FAILS failed"
  exit 1
fi
echo "ready-up tests passed"
