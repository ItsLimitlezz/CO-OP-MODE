'use strict';
/* global CoopScore */

const API = 'https://api.github.com';
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of children) node.append(c);
  return node;
}

function note(text, isError = false) {
  $('note').textContent = text;
  $('note').className = isError ? 'small error' : 'muted small';
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  const left = res.headers.get('x-ratelimit-remaining');
  if (res.status === 404) throw new Error('Repo not found. Private repos need the leaderboard card instead (see the README).');
  if (res.status === 403 && left === '0') {
    const reset = new Date(Number(res.headers.get('x-ratelimit-reset')) * 1000);
    throw new Error(`GitHub's limit for signed-out visitors is used up. Try again after ${reset.toLocaleTimeString()}.`);
  }
  if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
  return { data: await res.json(), left };
}

async function loadPulls(repo) {
  const all = [];
  let left = null;
  for (let page = 1; page <= 5; page++) {
    const r = await getJson(`${API}/repos/${repo}/pulls?state=all&per_page=100&page=${page}`);
    left = r.left;
    all.push(...r.data);
    if (r.data.length < 100) break;
  }
  return { pulls: all, left };
}

async function loadBanList(repo) {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/.co-op/banned`);
    return res.ok ? CoopScore.parseBanList(await res.text()) : new Set();
  } catch {
    return new Set();
  }
}

function avatar(p, size) {
  return el('img', { src: `${p.avatar || `https://github.com/${p.login}.png`}${p.avatar ? '&' : '?'}s=${size * 2}`, alt: '' });
}

function render(repo, board) {
  const { ranked, mvp, feed, totals, disqualified } = board;

  $('mvp').replaceChildren();
  $('mvp').hidden = !mvp;
  if (mvp) {
    $('mvp').append(
      avatar(mvp, 54),
      el('div', {},
        el('div', { className: 'label', textContent: '👑 MVP' }),
        el('div', { className: 'name', textContent: mvp.login }),
        el('div', { className: 'muted small', textContent: `${mvp.kills} kill${mvp.kills === 1 ? '' : 's'} in ${repo}` })),
    );
  }

  $('totals').replaceChildren(
    el('span', {}, el('b', { textContent: String(ranked.length) }), ' players'),
    el('span', {}, el('b', { textContent: String(totals.kills) }), ' kills'),
    el('span', {}, el('b', { textContent: String(totals.open) }), ' in game'),
  );

  const rows = ranked.map((p) => el('tr', { className: `r${p.rank}` },
    el('td', { className: 'rank', textContent: String(p.rank) }),
    el('td', { className: 'player' }, avatar(p, 28),
      el('a', { href: `https://github.com/${p.login}`, textContent: p.login, target: '_blank', rel: 'noopener' }),
      p === mvp ? ' 👑' : ''),
    el('td', { className: 'kills', textContent: String(p.kills) }),
    el('td', { textContent: String(p.open) }),
    el('td', { textContent: String(p.closed) }),
    el('td', { textContent: p.accuracy == null ? '—' : `${Math.round(p.accuracy * 100)}%` }),
  ));
  $('board').replaceChildren(...rows);
  if (!rows.length) {
    $('board').append(el('tr', {}, el('td', { colSpan: 6, className: 'muted', textContent: 'No co-op pull requests yet. Ready up!' })));
  }

  $('dq').hidden = !disqualified.length;
  $('dq').textContent = disqualified.length ? `Disqualified by the repo owner: ${disqualified.map((p) => p.login).join(', ')}` : '';
  $('boardWrap').hidden = false;

  const items = feed.map((e) => {
    const verb = e.kind === 'kill' ? 'got a kill' : e.kind === 'closed' ? 'threw' : 'readied up on';
    return el('li', {},
      el('time', { textContent: new Date(e.at).toLocaleString() }),
      el('b', { textContent: e.login }), ' ',
      el('span', { className: `kind-${e.kind}`, textContent: verb }), ' ',
      el('a', { href: e.url, target: '_blank', rel: 'noopener', textContent: `#${e.number} ${e.title}` }));
  });
  $('feed').replaceChildren(...items);
  $('feedWrap').hidden = !items.length;
}

async function load(input) {
  const repo = CoopScore.parseRepo(input);
  if (!repo) return note('Type a repo as owner/name, like ItsLimitlezz/CO-OP-MODE.', true);
  $('repo').value = repo;
  history.replaceState(null, '', `?repo=${encodeURIComponent(repo)}`);
  note(`Loading ${repo}…`);
  try {
    const [{ pulls, left }, banned] = await Promise.all([loadPulls(repo), loadBanList(repo)]);
    render(repo, CoopScore.build(pulls, banned));
    note(`${repo} · ${left ?? '?'} GitHub requests left this hour for signed-out visitors`);
  } catch (err) {
    note(err.message, true);
  }
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); load($('repo').value); });
const fromUrl = new URLSearchParams(location.search).get('repo');
load(fromUrl || 'ItsLimitlezz/CO-OP-MODE');
