'use strict';
/* global coop */

const $ = (id) => document.getElementById(id);
const ui = {
  who: $('who'), spinner: $('spinner'), repoInput: $('repoInput'), repoList: $('repoList'),
  useRepo: $('useRepo'), cloneBar: $('cloneBar'), cloneBtn: $('cloneBtn'), chooseCloneBtn: $('chooseCloneBtn'),
  cloneInfo: $('cloneInfo'), tasksSection: $('tasksSection'), refresh: $('refresh'), error: $('error'),
  tasks: $('tasks'), empty: $('empty'), actions: $('actions'), readyUp: $('readyUp'), dryRun: $('dryRun'),
  stop: $('stop'), status: $('status'), log: $('log'), warn: $('warn'),
};

let state = {};
let issues = [];
let selected = null;
let running = false;

function show(el, on) { el.hidden = !on; }
function busy(on) { show(ui.spinner, on); }

// Friendly text for errors that come back from the main process.
function message(err) {
  return String(err && err.message ? err.message : err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

function setStatus(kind, text, url) {
  ui.status.className = `status ${kind}`;
  ui.status.textContent = text;
  if (url) {
    const a = document.createElement('a');
    a.textContent = 'Open PR';
    a.addEventListener('click', () => coop.openUrl(url));
    ui.status.appendChild(a);
  }
  show(ui.status, true);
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
    li.addEventListener('click', () => { selected = issue.number; renderTasks(); renderButtons(); });
    ui.tasks.appendChild(li);
  }
  show(ui.empty, issues.length === 0 && ui.error.hidden);
}

function renderButtons() {
  const issue = issues.find((i) => i.number === selected);
  const ready = !!issue && issue.status.canReadyUp && !!state.cloneDir && state.scriptFound && state.bashFound;
  ui.readyUp.disabled = !ready || running;
  ui.dryRun.disabled = !ready || running;
  show(ui.readyUp, !running);
  show(ui.dryRun, !running);
  show(ui.stop, running);
  ui.useRepo.disabled = running;
  ui.cloneBtn.disabled = running;
}

async function loadIssues() {
  if (!state.selectedRepo) return;
  busy(true);
  try {
    issues = await coop.issues();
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
    ui.status.hidden = true;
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
  renderButtons();
  setStatus('running', dryRun ? `Dry run on #${selected}…` : `Your Claude is working on #${selected}…`);
  try {
    await coop.readyUp(selected, dryRun);
  } catch (err) {
    running = false;
    renderButtons();
    setStatus('failed', message(err));
  }
}

coop.onOutput((text) => {
  if (ui.log.textContent === 'Nothing yet.') ui.log.textContent = '';
  ui.log.textContent += text;
  ui.log.scrollTop = ui.log.scrollHeight;
});

coop.onDone(async (result) => {
  running = false;
  setStatus(result.kind, result.text, result.url);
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
})();
