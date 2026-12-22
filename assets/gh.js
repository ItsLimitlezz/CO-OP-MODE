// Shared by the lobby and scoreboard pages: small DOM helpers and signed-out GitHub API reads.
(function (root) {
  'use strict';

  const API = 'https://api.github.com';

  /** el('a', { href, textContent }, ...children). Text children are safe: nothing is parsed as HTML. */
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    for (const c of children) if (c != null && c !== '') node.append(c);
    return node;
  }

  /** GET a GitHub API path. Returns { data, left } where left is the requests left this hour. */
  async function getJson(path) {
    const res = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
    const left = res.headers.get('x-ratelimit-remaining');
    if (res.status === 404) throw new Error('Repo not found. Private repos need the leaderboard card instead (see the README).');
    if ((res.status === 403 || res.status === 429) && left === '0') {
      const reset = new Date(Number(res.headers.get('x-ratelimit-reset')) * 1000);
      throw new Error(`GitHub's limit for signed-out visitors is used up. Try again after ${reset.toLocaleTimeString()}.`);
    }
    if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
    return { data: await res.json(), left };
  }

  /** Every page of a list, up to maxPages of 100. */
  async function getAll(path, maxPages = 5) {
    const all = [];
    let left = null;
    for (let page = 1; page <= maxPages; page++) {
      const r = await getJson(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      left = r.left;
      all.push(...r.data);
      if (r.data.length < 100) break;
    }
    return { data: all, left };
  }

  /** .co-op/banned from the default branch, as raw text. Empty when the repo has none. */
  async function getBanText(repo) {
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/.co-op/banned`);
      return res.ok ? await res.text() : '';
    } catch {
      return '';
    }
  }

  function avatar(p, size) {
    const src = p.avatar && p.avatar.startsWith('data:') ? p.avatar : p.avatar ? `${p.avatar}${p.avatar.includes('?') ? '&' : '?'}s=${size * 2}` : `https://github.com/${p.login}.png?size=${size * 2}`;
    return el('img', { className: 'cm-avatar', src, alt: '', width: size, height: size, loading: 'lazy' });
  }

  /** "just now", "5m ago", "3h ago", "2d ago", then a date. */
  function ago(iso, now = Date.now()) {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
    return new Date(iso).toLocaleDateString();
  }

  /** Keeps ?repo= on the nav links, so moving between pages stays on the same squad. */
  function linkNav(repo) {
    for (const a of document.querySelectorAll('a[data-keep-repo]')) {
      const url = new URL(a.getAttribute('href'), location.href);
      url.searchParams.set('repo', repo);
      a.href = url.pathname + url.search;
    }
  }

  root.CoopSite = { el, getJson, getAll, getBanText, avatar, ago, linkNav };
})(typeof self !== 'undefined' ? self : this);
