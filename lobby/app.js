'use strict';
/* global CoopScore, CoopBoard, CoopSite, CoopDemo */
const { el, getAll, getBanText, avatar, ago, linkNav } = CoopSite;
const $ = (id) => document.getElementById(id);
const REFRESH_MS = 180000;

function note(text, isError) {
  $('note').textContent = text;
  $('note').className = isError ? 'cm-error' : 'cm-muted';
}

function taskCard(c) {
  const whoNode = c.who
    ? el('span', { className: 'cm-task__who' }, avatar(c.who, 16), c.who.login)
    : el('span', { className: 'cm-task__who', textContent: 'open to anyone' });
  return el('a', { className: 'cm-task', href: c.url, target: '_blank', rel: 'noopener' },
    el('div', { className: 'cm-task__title', textContent: c.title }),
    el('div', { className: 'cm-task__meta' },
      el('span', { textContent: '#' + c.number }),
      c.draft ? el('span', { textContent: 'draft' }) : null,
      whoNode
    )
  );
}

function fillColumn(id, cards, emptyText) {
  const container = $(id);
  if (cards.length === 0) {
    container.replaceChildren(el('div', { className: 'cm-none', textContent: emptyText }));
  } else {
    container.replaceChildren(...cards.map(taskCard));
  }
  $(id + 'Count').textContent = String(cards.length);
}

const STAGES = {
  ingame: ['lz-status lz-status--live', 'In game'],
  review: ['lz-status lz-status--soon', 'In review'],
  claimed: ['lz-status lz-status--ok', 'Ready up'],
  lobby: ['lz-status', 'In lobby']
};

function render(repo, board) {
  const { counts, free, claimed, inGame, review, squad, wins } = board;
  const parts = (repo === CoopDemo.repo ? CoopDemo.name : repo).split('/');
  $('title').replaceChildren(el('span', { className: 'is-muted', textContent: parts[0] + '/' }), parts[1]);
  $('stats').replaceChildren(
    el('div', { className: 'cm-tile' }, el('b', { textContent: String(counts.free) }), el('span', { textContent: 'Free tasks' })),
    el('div', { className: 'cm-tile' }, el('b', { textContent: String(counts.inGame) }), el('span', { textContent: 'In game' })),
    el('div', { className: 'cm-tile' }, el('b', { textContent: String(counts.review) }), el('span', { textContent: 'In review' })),
    el('div', { className: 'cm-tile' }, el('b', { textContent: String(counts.kills) }), el('span', { textContent: 'Kills' })),
    el('div', { className: 'cm-tile' }, el('b', { textContent: String(counts.players) }), el('span', { textContent: 'Players' }))
  );
  fillColumn('free', free, 'No free tasks. Ask the raid leader for more.');
  fillColumn('claimed', claimed, 'Nobody is holding a task.');
  fillColumn('inGame', inGame, 'Nobody is in game.');
  fillColumn('review', review, 'No pull requests waiting.');

  const squadEl = $('squad');
  if (squad.length === 0) {
    squadEl.replaceChildren(el('li', { className: 'cm-none', textContent: 'No players yet. Ready up to join the squad.' }));
  } else {
    squadEl.replaceChildren(...squad.map((p) => el('li', {},
      avatar(p, 24),
      el('a', { className: 'cm-grow', href: 'https://github.com/' + p.login, target: '_blank', rel: 'noopener', textContent: p.login }),
      p.task ? el('span', { className: 'cm-num', textContent: '#' + p.task.number }) : null,
      el('span', { className: 'cm-num', textContent: p.kills + (p.kills === 1 ? ' kill' : ' kills') }),
      el('span', { className: STAGES[p.stage][0], textContent: STAGES[p.stage][1] })
    )));
  }

  const winsEl = $('wins');
  if (wins.length === 0) {
    winsEl.replaceChildren(el('li', { className: 'cm-none', textContent: 'No victories yet.' }));
  } else {
    winsEl.replaceChildren(...wins.map((w) => el('li', {},
      avatar(w.who, 24),
      el('a', { className: 'cm-grow', href: w.url, target: '_blank', rel: 'noopener', textContent: w.title }),
      el('time', { textContent: ago(w.at) })
    )));
  }

  $('content').hidden = false;
}

let current = null;

async function refresh(quiet) {
  if (!current) return;
  if (current === CoopDemo.repo) {
    render(current, CoopBoard.build(CoopDemo.issues, CoopDemo.pulls));
    $('live').hidden = true;
    return note('This is a demo squad with sample data. Type a real repo above to see its lobby.');
  }
  if (!quiet) note('Loading ' + current + '…');
  const asked = current;
  try {
    const [issues, pulls, banText] = await Promise.all([
      getAll('/repos/' + current + '/issues?state=open&labels=co-op', 2),
      getAll('/repos/' + current + '/pulls?state=all&sort=updated&direction=desc', 2),
      getBanText(current)
    ]);
    if (asked !== current) return; // the visitor switched repos while this was loading
    render(current, CoopBoard.build(issues.data, pulls.data, CoopScore.parseBanList(banText)));
    $('live').hidden = false;
    note('Updated ' + new Date().toLocaleTimeString() + ' · refreshes every 3 minutes · ' + (pulls.left ?? '?') + ' GitHub requests left this hour');
  } catch (err) {
    if (asked !== current) return;
    $('live').hidden = true;
    note(err.message, true);
  }
}

function load(input) {
  const repo = String(input).trim().toLowerCase() === CoopDemo.repo ? CoopDemo.repo : CoopScore.parseRepo(input);
  if (!repo) return note('Type a repo as owner/name, like ItsLimitlezz/CO-OP-MODE.', true);
  current = repo;
  $('repo').value = repo;
  history.replaceState(null, '', '?repo=' + encodeURIComponent(repo));
  linkNav(repo);
  document.title = repo + ' lobby · Co-op Mode';
  refresh(false);
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); load($('repo').value); });
setInterval(() => { if (!document.hidden) refresh(true); }, REFRESH_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
load(new URLSearchParams(location.search).get('repo') || 'ItsLimitlezz/CO-OP-MODE');
