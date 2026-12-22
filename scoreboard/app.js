'use strict';
/* global CoopScore, CoopSite, CoopDemo */
const { el, getAll, getBanText, avatar, ago, linkNav } = CoopSite;
const $ = (id) => document.getElementById(id);

function note(text, isError = false) {
  $('note').textContent = text;
  $('note').className = isError ? 'cm-error' : 'cm-muted';
}

function tile(label, n) {
  return el('div', { className: 'cm-tile' }, el('b', { textContent: String(n) }), el('span', { textContent: label }));
}

function render(repo, board) {
  const { ranked, mvp, feed, totals, disqualified } = board;

  const name = repo === CoopDemo.repo ? CoopDemo.name : repo;
  $('title').replaceChildren(el('span', { className: 'is-muted', textContent: name.split('/')[0] + '/' }), name.split('/')[1]);
  const faces = new Map([...ranked, ...disqualified].map((p) => [p.login, p.avatar]));

  $('mvp').hidden = !mvp;
  if (mvp) {
    $('mvpBody').replaceChildren(
      avatar(mvp, 88),
      el('div', {},
        el('div', { className: 'cm-mvp__label', textContent: 'MVP' }),
        el('div', { className: 'cm-mvp__name', textContent: mvp.login }),
        el('div', { className: 'cm-mvp__sub', textContent: `${mvp.kills} kill${mvp.kills === 1 ? '' : 's'} in ${name}` })),
    );
  }

  $('totals').replaceChildren(tile('Players', ranked.length), tile('Kills', totals.kills), tile('In game', totals.open), tile('Thrown', totals.closed));

  const rows = ranked.map((p) => el('tr', { className: `r${p.rank}` },
    el('td', { className: 'cm-rank', textContent: String(p.rank) }),
    el('td', { className: 'cm-player' }, avatar(p, 28),
      el('a', { href: `https://github.com/${p.login}`, textContent: p.login, target: '_blank', rel: 'noopener' }),
      p === mvp ? el('span', { className: 'lz-tag', textContent: 'MVP' }) : ''),
    el('td', { className: 'cm-kills cm-n', textContent: String(p.kills) }),
    el('td', { className: 'cm-n', textContent: String(p.open) }),
    el('td', { className: 'cm-n cm-opt', textContent: String(p.closed) }),
    el('td', { className: 'cm-n cm-opt', textContent: p.accuracy == null ? '—' : `${Math.round(p.accuracy * 100)}%` }),
  ));
  $('board').replaceChildren(...rows);
  if (!rows.length) {
    $('board').append(el('tr', {}, el('td', { colSpan: 6, className: 'cm-muted', textContent: 'No co-op pull requests yet. Ready up.' })));
  }

  $('dq').hidden = !disqualified.length;
  $('dq').textContent = disqualified.length ? `Disqualified by the repo owner: ${disqualified.map((p) => p.login).join(', ')}` : '';
  $('boardWrap').hidden = false;

  const items = feed.map((e) => {
    const verb = e.kind === 'kill' ? 'got a kill' : e.kind === 'closed' ? 'threw' : 'readied up on';
    return el('li', {},
      avatar({ login: e.login, avatar: faces.get(e.login) }, 24),
      el('span', { className: 'cm-grow' }, el('b', { textContent: e.login }), ' ', el('span', { className: e.kind === 'kill' ? 'cm-kill' : 'cm-muted', textContent: verb }), ' ', el('a', { href: e.url, target: '_blank', rel: 'noopener', textContent: '#' + e.number + ' ' + e.title })),
      el('time', { textContent: ago(e.at) }));
  });
  $('feed').replaceChildren(...items);
  $('feedWrap').hidden = !items.length;
}

async function load(input) {
  const demo = String(input).trim().toLowerCase() === CoopDemo.repo;
  const repo = demo ? CoopDemo.repo : CoopScore.parseRepo(input);
  if (!repo) return note('Type a repo as owner/name, like ItsLimitlezz/CO-OP-MODE.', true);
  $('repo').value = repo;
  history.replaceState(null, '', `?repo=${encodeURIComponent(repo)}`);
  linkNav(repo);
  document.title = repo + ' scoreboard · Co-op Mode';
  if (demo) {
    render(repo, CoopScore.build(CoopDemo.pulls, new Set()));
    return note('This is a demo squad with sample data. Type a real repo above to see its scoreboard.');
  }
  note(`Loading ${repo}…`);
  try {
    const [{ data: pulls, left }, banText] = await Promise.all([getAll('/repos/' + repo + '/pulls?state=all', 5), getBanText(repo)]);
    render(repo, CoopScore.build(pulls, CoopScore.parseBanList(banText)));
    note(`${repo} · ${left ?? '?'} GitHub requests left this hour for signed-out visitors`);
  } catch (err) {
    note(err.message, true);
  }
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); load($('repo').value); });
const fromUrl = new URLSearchParams(location.search).get('repo');
load(fromUrl || 'ItsLimitlezz/CO-OP-MODE');
