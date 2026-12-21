'use strict';
/* global coop */

const $ = (id) => document.getElementById(id);
const ui = {
  who: $('who'), spinner: $('spinner'), repoInput: $('repoInput'), repoList: $('repoList'),
  useRepo: $('useRepo'), cloneBar: $('cloneBar'), cloneBtn: $('cloneBtn'), chooseCloneBtn: $('chooseCloneBtn'),
  cloneInfo: $('cloneInfo'), tasksSection: $('tasksSection'), refresh: $('refresh'), error: $('error'),
  tasks: $('tasks'), empty: $('empty'), actions: $('actions'), readyUp: $('readyUp'), dryRun: $('dryRun'),
  stop: $('stop'), log: $('log'), warn: $('warn'),
  repoTitle: $('repoTitle'), stage: $('stage'), headline: $('headline'), openPr: $('openPr'),
};

let state = {};
let issues = [];
let selected = null;
let running = false;
let run = { kind: 'idle' }; // the last run's result, or { kind: 'running', issue, dryRun }
let activity = '';
let takenNotice = '';

function show(el, on) { el.hidden = !on; }
function busy(on) { show(ui.spinner, on); }

// Friendly text for errors that come back from the main process.
function message(err) {
  return String(err && err.message ? err.message : err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

function isReady() {
  const issue = issues.find((i) => i.number === selected);
  return !!issue && issue.status.canReadyUp && !!state.cloneDir && state.scriptFound && state.bashFound;
}

// Game-style stage under the repo name: In Lobby, Ready Up, Warm-up, In Game, Victory, DNF, Dead.
function stageOf() {
  switch (run.kind) {
    case 'running': return run.dryRun ? ['warmUp', 'WARM-UP'] : ['inGame', 'IN GAME'];
    case 'pr': return ['victory', 'VICTORY'];
    case 'dead': return ['dead', 'DEAD'];
    case 'failed': case 'stopped': case 'lostRace': case 'nothing': return ['dnf', 'DNF'];
    default: return isReady() ? ['readyUp', 'READY UP'] : ['lobby', 'IN LOBBY'];
  }
}

function headlineOf() {
  if (run.kind === 'running') {
    const now = activity || 'Working…';
    return run.dryRun ? `Warm-up on #${run.issue}: ${now}` : `#${run.issue}: ${now}`;
  }
  if (run.kind !== 'idle' && run.text) return run.text;
  if (takenNotice) return takenNotice;
  if (!state.selectedRepo) return 'Pick a squad repo to join its lobby.';
  if (isReady()) return `#${selected} picked. Ready when you are.`;
  return 'Pick a task to get ready.';
}

function renderHeader() {
  ui.repoTitle.textContent = state.selectedRepo || 'Co-op Mode';
  const [kind, label] = stageOf();
  ui.stage.className = `stage ${kind}`;
  ui.stage.textContent = label;
  ui.headline.textContent = headlineOf();
  ui.headline.title = ui.headline.textContent;
  show(ui.openPr, run.kind === 'pr' && !!run.url);
}

function renderRepo() {
  ui.repoInput.value = state.selectedRepo || '';
  const hasRepo = !!state.selectedRepo;
  show(ui.tasksSection, hasRepo);
  show(ui.actions, hasRepo);
  show(ui.cloneBar, hasRepo && !state.cloneDir);
  show(ui.cloneInfo, !!state.cloneDir);
  ui.cloneInfo.textContent = state.cloneDir ? `Clone: ${state.cloneDir}` : '';
  const warnings = [];
  if (!state.bashFound) warnings.push('Git Bash not found. Install Git for Windows, which Claude Code needs too.');
  if (state.cloneDir && !state.scriptFound) warnings.push("Can't find ready-up.sh.");
  ui.warn.textContent = warnings.join(' ');
  show(ui.warn, warnings.length > 0);
  renderButtons();
}

function renderTasks() {
  ui.tasks.replaceChildren();
  for (const issue of issues) {
    const li = document.createElement('li');
    if (!issue.status.canReadyUp) li.classList.add('locked');
    if (issue.number === selected) li.classList.add('selected');

    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = `#${issue.number}`;
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = issue.title;
    title.title = issue.title;
    const badge = document.createElement('span');
    badge.className = `badge ${issue.status.kind}`;
    badge.textContent = issue.status.label;

    li.append(num, title, badge);
    li.addEventListener('click', () => { selected = issue.number; takenNotice = ''; renderTasks(); renderButtons(); });
    ui.tasks.appendChild(li);
  }
  show(ui.empty, issues.length === 0 && ui.error.hidden);
}

function renderButtons() {
  const ready = isReady();
  ui.readyUp.disabled = !ready || running;
  ui.dryRun.disabled = !ready || running;
  show(ui.readyUp, !running);
  show(ui.dryRun, !running);
  show(ui.stop, running);
  ui.useRepo.disabled = running;
  ui.cloneBtn.disabled = running;
  renderHeader();
}

async function loadIssues(quiet = false) {
  if (!state.selectedRepo) return;
  if (!quiet) busy(true);
  try {
    const fresh = await coop.issues();
    // If the task you picked was free and a squadmate just claimed it, say so.
    if (selected != null && !running) {
      const before = issues.find((i) => i.number === selected);
      const after = fresh.find((i) => i.number === selected);
      if (before && before.status.canReadyUp && !(after && after.status.canReadyUp)) {
        takenNotice = after ? `A squadmate just took #${selected}. Pick another task.` : `#${selected} is no longer open. Pick another task.`;
        selected = null;
      }
    }
    issues = fresh;
    show(ui.error, false);
    if (!issues.some((i) => i.number === selected)) selected = null;
  } catch (err) {
    issues = [];
    ui.error.textContent = message(err);
    show(ui.error, true);
  } finally {
    busy(false);
    renderTasks();
    renderButtons();
  }
}

async function useRepo() {
  const name = ui.repoInput.value.trim();
  if (!name || name === state.selectedRepo) return;
  try {
    state = await coop.selectRepo(name);
    selected = null;
    takenNotice = '';
    run = { kind: 'idle' };
    renderRepo();
    await loadIssues();
  } catch (err) {
    ui.error.textContent = message(err);
    show(ui.error, true);
    show(ui.tasksSection, true);
  }
}

async function start(dryRun) {
  if (selected == null) return;
  ui.log.textContent = '';
  running = true;
  run = { kind: 'running', issue: selected, dryRun };
  activity = dryRun ? "Checking which branch you'd get" : `Claiming #${selected}`;
  renderButtons();
  try {
    await coop.readyUp(selected, dryRun);
  } catch (err) {
    running = false;
    run = { kind: 'failed', text: message(err) };
    renderButtons();
  }
}

coop.onOutput((text) => {
  if (ui.log.textContent === 'Nothing yet.') ui.log.textContent = '';
  const marker = '[co-op] activity: ';
  const latest = text.split('\n').filter((l) => l.startsWith(marker)).pop();
  if (latest) { activity = latest.slice(marker.length).trim(); renderHeader(); }
  ui.log.textContent += text;
  ui.log.scrollTop = ui.log.scrollHeight;
});

coop.onDone(async (result) => {
  running = false;
  activity = '';
  run = result;
  renderButtons();
  await loadIssues();
});

ui.useRepo.addEventListener('click', useRepo);
ui.repoInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') useRepo(); });
ui.repoInput.addEventListener('change', useRepo);
ui.refresh.addEventListener('click', loadIssues);
ui.readyUp.addEventListener('click', () => start(false));
ui.dryRun.addEventListener('click', () => start(true));
ui.stop.addEventListener('click', () => coop.stop());
ui.openPr.addEventListener('click', () => run.url && coop.openUrl(run.url));
ui.cloneBtn.addEventListener('click', async () => {
  ui.cloneBtn.disabled = true;
  ui.cloneBtn.textContent = 'Cloning…';
  try { state = await coop.clone(); } catch (err) { ui.error.textContent = message(err); show(ui.error, true); }
  ui.cloneBtn.textContent = 'Clone to ~/Co-op';
  renderRepo();
});
ui.chooseCloneBtn.addEventListener('click', async () => {
  try { state = await coop.chooseClone(); } catch (err) { ui.error.textContent = message(err); show(ui.error, true); }
  renderRepo();
});

// Keep the list live so you see tasks get claimed: every 10 seconds while the window is showing,
// every 60 when it's minimized or hidden, and not during your own run.
let polling = false;
function schedulePoll() {
  const seconds = document.visibilityState === 'visible' ? 10 : 60;
  setTimeout(async () => {
    if (!running && !polling && state.selectedRepo) {
      polling = true;
      try { await loadIssues(true); } finally { polling = false; }
    }
    schedulePoll();
  }, seconds * 1000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !running) loadIssues(true);
});

(async function init() {
  busy(true);
  state = await coop.state();
  renderRepo();
  try {
    const login = await coop.me();
    ui.who.textContent = `@${login}`;
  } catch (err) {
    ui.who.textContent = 'gh is not signed in. Run: gh auth login';
  }
  coop.repos().then((names) => {
    ui.repoList.replaceChildren(...names.map((n) => Object.assign(document.createElement('option'), { value: n })));
  }).catch(() => {});
  busy(false);
  await loadIssues();
  schedulePoll();
})();
