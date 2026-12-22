// Plain Node helpers with no Electron in them, so they can be tested on their own.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TASK_LABEL = 'co-op';
const CLAIM_LABEL = 'co-op:in-progress';

/** Who can take an issue right now: free, yours, someone else's, or in progress. */
function issueStatus(issue, me) {
  const labels = (issue.labels || []).map((l) => l.name);
  if (labels.includes(CLAIM_LABEL)) return { kind: 'inProgress', label: 'In progress', canReadyUp: false };
  const assignees = (issue.assignees || []).map((a) => a.login);
  const mine = me && assignees.some((a) => a.toLowerCase() === me.toLowerCase());
  if (mine) return { kind: 'yours', label: 'Yours', canReadyUp: true };
  if (assignees.length > 0) return { kind: 'taken', label: '@' + assignees[0], canReadyUp: false };
  return { kind: 'free', label: 'Free', canReadyUp: true };
}

/**
 * The bash that runs ready-up.sh. On Windows that's Git Bash, which Claude Code needs anyway.
 * WSL's bash.exe is skipped on purpose: it can't see Windows' gh and Claude Code.
 */
function findBash(env = process.env, platform = process.platform, exists = fs.existsSync) {
  if (platform !== 'win32') return 'bash';
  const candidates = [
    env.CLAUDE_CODE_GIT_BASH_PATH,
    env.ProgramFiles && path.join(env.ProgramFiles, 'Git', 'bin', 'bash.exe'),
    env['ProgramFiles(x86)'] && path.join(env['ProgramFiles(x86)'], 'Git', 'bin', 'bash.exe'),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe'),
    'C:\\Program Files\\Git\\bin\\bash.exe',
  ].filter(Boolean);
  return candidates.find((p) => exists(p)) || null;
}

/** Maps ready-up.sh's exit code (and output) to what the lobby shows. stopped: the user pressed Stop; released: false if giving the task back failed. */
function runResult({ code, signal, dryRun, output, issue, stopped, released }) {
  // On Windows a stopped run is killed outright and reports exit code 1 with no signal, so the app says so itself.
  if (stopped && released === false) {
    return { kind: 'stopped', text: 'Stopped, but #' + issue + ' is still claimed. Run: ready-up.sh --release ' + issue };
  }
  if (signal || (stopped && code !== 0)) return { kind: 'stopped', text: 'Stopped. The task went back to the squad.' };
  switch (code) {
    case 0: {
      if (dryRun) return { kind: 'dryRun', text: `Dry run OK for #${issue}. Nothing was claimed or run.` };
      const url = findPullRequestUrl(output);
      return url
        ? { kind: 'pr', text: `PR open for #${issue}.`, url }
        : { kind: 'idle', text: 'Nothing to do.' };
    }
    case 3: return { kind: 'dead', text: 'Dead. You hit your Claude usage limit. The task went back to the squad.' };
    case 5: return { kind: 'nothing', text: `Claude finished #${issue} without changing any files.` };
    case 6: return { kind: 'lostRace', text: `Someone grabbed #${issue} first. Pick another task.` };
    default: {
      const lines = output.trim().split('\n');
      return { kind: 'failed', text: lines[lines.length - 1] || `ready-up.sh exited with code ${code}.` };
    }
  }
}

function findPullRequestUrl(output) {
  const matches = output.match(/https:\/\/github\.com\/[^\s]+\/pull\/\d+/g);
  return matches ? matches[matches.length - 1] : null;
}

function stripColors(text) {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;]*m/g, '');
}

/** Where a fresh clone goes: ~/Co-op/<repo name>. */
function defaultCloneDir(repo, home = os.homedir()) {
  const name = repo.split('/').pop();
  return path.join(home, 'Co-op', name);
}

function isGitClone(dir) {
  return !!dir && fs.existsSync(path.join(dir, '.git'));
}

/** ready-up.sh to run: the squad repo's own copy, else the one in this Co-op Mode checkout. */
function findScript(cloneDir, bundledDir = path.join(__dirname, '..', '..', 'scripts')) {
  const candidates = [];
  if (cloneDir) candidates.push(path.join(cloneDir, 'scripts', 'ready-up.sh'));
  candidates.push(path.join(bundledDir, 'ready-up.sh'));
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/** True if a git remote URL points at owner/name (https or ssh, any case, with or without .git). */
function remoteMatches(remoteUrl, repo) {
  if (!remoteUrl || !repo) return false;
  const m = String(remoteUrl).trim().match(/github\.com[:/]+([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
  return !!m && m[1].toLowerCase() === repo.toLowerCase();
}

/** Git Bash wants /c/Users/... style paths for the script argument. */
function toBashPath(p, platform = process.platform) {
  if (platform !== 'win32') return p;
  return p.replace(/^([A-Za-z]):[\\/]/, (_, d) => `/${d.toLowerCase()}/`).replace(/\\/g, '/');
}

module.exports = {
  TASK_LABEL,
  CLAIM_LABEL,
  issueStatus,
  findBash,
  runResult,
  findPullRequestUrl,
  stripColors,
  defaultCloneDir,
  isGitClone,
  findScript,
  toBashPath,
  remoteMatches,
};
