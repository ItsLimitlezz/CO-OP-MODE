// Co-op Lobby for Windows and Linux (works on macOS too). Electron main process.
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const core = require('./core');

// ---------- settings ----------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try {
    return { selectedRepo: '', clones: {}, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) };
  } catch {
    return { selectedRepo: '', clones: {} };
  }
}

function saveSettings(settings) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
}

let settings;
let win;
let run = null; // the ready-up process while it runs
let runInfo = null; // stop state for that run

// ---------- running tools ----------
function toolEnv() {
  // Apps started from a desktop launcher can miss where gh and Claude Code live.
  const extra = process.platform === 'win32'
    ? []
    : [path.join(os.homedir(), '.local', 'bin'), '/usr/local/bin', '/opt/homebrew/bin'];
  const sep = process.platform === 'win32' ? ';' : ':';
  return { ...process.env, PATH: [process.env.PATH, ...extra].filter(Boolean).join(sep), NO_COLOR: '1' };
}

function gh(args, cwd = os.homedir()) {
  return new Promise((resolve, reject) => {
    execFile('gh', args, { cwd, env: toolEnv(), maxBuffer: 20 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        if (err.code === 'ENOENT') return reject(new Error('GitHub CLI (gh) is not installed or not on PATH.'));
        return reject(new Error((stderr || err.message).trim()));
      }
      resolve(stdout);
    });
  });
}

function originOf(dir) {
  return new Promise((resolve) => {
    execFile('git', ['-C', dir, 'remote', 'get-url', 'origin'], { env: toolEnv(), windowsHide: true },
      (err, stdout) => resolve(err ? '' : stdout.trim()));
  });
}

/** Throws unless dir is a clone whose origin is the picked repo, so Ready Up can't hit another project. */
async function checkClone(dir, repo) {
  if (!core.isGitClone(dir)) throw new Error('That folder is not a git clone.');
  const origin = await originOf(dir);
  if (!core.remoteMatches(origin, repo)) {
    throw new Error(`That folder is a clone of ${origin || 'something else'}, not ${repo}.`);
  }
}

function cloneDir() {
  const dir = settings.clones[settings.selectedRepo];
  return core.isGitClone(dir) ? dir : null;
}

function snapshot() {
  const dir = cloneDir();
  return {
    selectedRepo: settings.selectedRepo,
    cloneDir: dir,
    scriptFound: !!core.findScript(dir),
    bashFound: !!core.findBash(),
    running: !!run,
  };
}

// ---------- IPC ----------
ipcMain.handle('state', () => snapshot());

let me = '';
async function getMe() {
  if (!me) me = (await gh(['api', 'user', '--jq', '.login'])).trim();
  return me;
}

ipcMain.handle('me', () => getMe());

ipcMain.handle('repos', async () => {
  const out = await gh([
    'api', '--paginate',
    'user/repos?affiliation=owner,collaborator,organization_member&sort=pushed&per_page=100',
    '--jq', '.[].full_name',
  ]);
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
});

ipcMain.handle('select-repo', (_e, repo) => {
  const name = String(repo || '').trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw new Error('Use the form owner/name.');
  settings.selectedRepo = name;
  saveSettings(settings);
  return snapshot();
});

ipcMain.handle('issues', async () => {
  if (!settings.selectedRepo) return [];
  const out = await gh([
    'issue', 'list', '--repo', settings.selectedRepo,
    '--label', core.TASK_LABEL, '--state', 'open', '--limit', '100',
    '--json', 'number,title,url,assignees,labels',
  ]);
  const login = await getMe().catch(() => '');
  return JSON.parse(out)
    .sort((a, b) => a.number - b.number)
    .map((issue) => ({ number: issue.number, title: issue.title, url: issue.url, status: core.issueStatus(issue, login) }));
});

ipcMain.handle('choose-clone', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: `Pick your clone of ${settings.selectedRepo}`,
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths[0]) return snapshot();
  const dir = result.filePaths[0];
  await checkClone(dir, settings.selectedRepo);
  settings.clones[settings.selectedRepo] = dir;
  saveSettings(settings);
  return snapshot();
});

ipcMain.handle('clone', async () => {
  const repo = settings.selectedRepo;
  if (!repo) throw new Error('Pick a repo first.');
  const target = core.defaultCloneDir(repo);
  if (core.isGitClone(target)) {
    await checkClone(target, repo); // an older clone of another repo with the same name
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await gh(['repo', 'clone', repo, target], path.dirname(target));
  }
  settings.clones[repo] = target;
  saveSettings(settings);
  return snapshot();
});

ipcMain.handle('ready-up', async (_e, issue, dryRun) => {
  if (run) throw new Error('A run is already going.');
  const dir = cloneDir();
  if (!dir) throw new Error('Clone the repo first.');
  await checkClone(dir, settings.selectedRepo);
  const script = core.findScript(dir);
  if (!script) throw new Error("Can't find ready-up.sh.");
  const bash = core.findBash();
  if (!bash) throw new Error('Git Bash not found. Install Git for Windows (Claude Code needs it too).');

  const n = Number(issue);
  if (!Number.isInteger(n) || n <= 0) throw new Error('Bad issue number.');
  const args = [core.toBashPath(script), '--issue', String(n)];
  if (dryRun) args.push('--dry-run');

  let output = '';
  const child = spawn(bash, args, {
    cwd: dir,
    env: toolEnv(),
    // Own process group on Linux/macOS, so Stop reaches Claude Code too.
    detached: process.platform !== 'win32',
    windowsHide: true,
  });
  run = child;
  // What Stop needs to know about this run. `closed` resolves once the run is fully over.
  const info = { stopped: false, hardKilled: false };
  runInfo = info;
  let finish;
  info.closed = new Promise((resolve) => { finish = resolve; });

  const onData = (chunk) => {
    const text = core.stripColors(chunk.toString());
    output += text;
    if (!win.isDestroyed()) win.webContents.send('run-output', text);
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', (err) => onData(`\n${err.message}\n`));
  child.on('close', async (code, signal) => {
    // A hard kill skips ready-up.sh's own cleanup, so give the task back here.
    let released;
    if (info.hardKilled && !dryRun) {
      onData(`\n[co-op] Giving #${n} back to the squad...\n`);
      released = await releaseTask(bash, script, dir, n, onData);
    }
    run = null;
    runInfo = null;
    const result = core.runResult({ code, signal, dryRun: !!dryRun, output, issue: n, stopped: info.stopped, released });
    if (!win.isDestroyed()) win.webContents.send('run-done', result);
    finish();
  });
  return true;
});

/** Runs `ready-up.sh --release <issue>`. Resolves true if the task was given back. */
function releaseTask(bash, script, dir, issue, onData) {
  return new Promise((resolve) => {
    const child = spawn(bash, [core.toBashPath(script), '--release', String(issue)], {
      cwd: dir, env: toolEnv(), windowsHide: true,
    });
    const timer = setTimeout(() => { child.kill(); resolve(false); }, 60000);
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', () => { clearTimeout(timer); resolve(false); });
    child.on('close', (code) => { clearTimeout(timer); resolve(code === 0); });
  });
}

/** Stops the current run. Returns false if there is none, else a promise for when it is over. */
function stopRun() {
  if (!run || !runInfo) return false;
  const info = runInfo;
  if (info.stopped) return info.closed;
  info.stopped = true;
  if (process.platform === 'win32') {
    // Windows has no Ctrl-C for a background process, so end the whole tree. That kills bash
    // before its cleanup can run, so the close handler gives the task back with --release.
    info.hardKilled = true;
    spawn('taskkill', ['/pid', String(run.pid), '/T', '/F'], { windowsHide: true });
  } else {
    try { process.kill(-run.pid, 'SIGINT'); } catch { run.kill('SIGINT'); }
  }
  return info.closed;
}

ipcMain.handle('stop', () => !!stopRun());

ipcMain.handle('open-url', (_e, url) => {
  // Only open GitHub links, never anything else a page or log might contain.
  if (typeof url === 'string' && /^https:\/\/github\.com\//.test(url)) shell.openExternal(url);
});

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 440,
    height: 720,
    minWidth: 380,
    title: 'Co-op Lobby',
    backgroundColor: '#0b0c0e',
    autoHideMenuBar: true,
    alwaysOnTop: true, // floats over your editor like a game overlay
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.whenReady().then(() => {
  settings = loadSettings();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', async () => {
  // Wait for a stopped run to hand its task back before quitting.
  await stopRun();
  if (process.platform !== 'darwin') app.quit();
});
