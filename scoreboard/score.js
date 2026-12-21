// Co-op Mode scoreboard math. Pure functions, no network, so it runs in the browser and in Node tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CoopScore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** A co-op PR is one ready-up opened: a co-op/ branch or the co-op label. */
  function isCoopPR(pr) {
    const ref = (pr.head && pr.head.ref) || '';
    const labels = (pr.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
    return ref.startsWith('co-op/') || labels.includes('co-op');
  }

  function outcome(pr) {
    if (pr.merged_at) return 'merged';
    if (pr.state === 'closed') return 'closed';
    return 'open';
  }

  /** .co-op/banned: one GitHub login per line, # starts a comment. */
  function parseBanList(text) {
    return new Set(
      String(text || '')
        .split(/\r?\n/)
        .map((line) => line.replace(/#.*/, '').trim().replace(/^@/, '').toLowerCase())
        .filter(Boolean),
    );
  }

  /**
   * Builds the scoreboard. Kills are merged co-op PRs: a maintainer has to merge them, so they
   * can't be faked from a player's machine. Banned players are listed apart and never ranked.
   */
  function build(pulls, bannedSet) {
    const banned = bannedSet || new Set();
    const players = new Map();
    const events = [];

    for (const pr of pulls) {
      if (!isCoopPR(pr) || !pr.user) continue;
      const login = pr.user.login;
      const key = login.toLowerCase();
      if (!players.has(key)) {
        players.set(key, {
          login,
          avatar: pr.user.avatar_url || '',
          kills: 0,
          opened: 0,
          open: 0,
          closed: 0,
          firstKillAt: null,
          banned: banned.has(key),
        });
      }
      const p = players.get(key);
      const result = outcome(pr);
      p.opened += 1;
      if (result === 'merged') {
        p.kills += 1;
        if (!p.firstKillAt || pr.merged_at < p.firstKillAt) p.firstKillAt = pr.merged_at;
        events.push({ at: pr.merged_at, kind: 'kill', login, number: pr.number, title: pr.title, url: pr.html_url });
      } else if (result === 'closed') {
        p.closed += 1;
        events.push({ at: pr.closed_at, kind: 'closed', login, number: pr.number, title: pr.title, url: pr.html_url });
      } else {
        p.open += 1;
      }
      events.push({ at: pr.created_at, kind: 'opened', login, number: pr.number, title: pr.title, url: pr.html_url });
    }

    const all = [...players.values()];
    for (const p of all) p.accuracy = p.kills + p.closed > 0 ? p.kills / (p.kills + p.closed) : null;

    // Most kills first; then fewer PRs thrown away; then whoever got their first kill earlier.
    const ranked = all
      .filter((p) => !p.banned)
      .sort((a, b) =>
        b.kills - a.kills ||
        a.closed - b.closed ||
        String(a.firstKillAt || '9').localeCompare(String(b.firstKillAt || '9')) ||
        a.login.localeCompare(b.login));
    ranked.forEach((p, i) => { p.rank = i + 1; });

    const disqualified = all.filter((p) => p.banned).sort((a, b) => a.login.localeCompare(b.login));
    const mvp = ranked.length && ranked[0].kills > 0 ? ranked[0] : null;
    const feed = events
      .filter((e) => e.at && !banned.has(e.login.toLowerCase()))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 20);

    const totals = ranked.reduce(
      (t, p) => ({ kills: t.kills + p.kills, opened: t.opened + p.opened, open: t.open + p.open, closed: t.closed + p.closed }),
      { kills: 0, opened: 0, open: 0, closed: 0 },
    );

    return { ranked, disqualified, mvp, feed, totals };
  }

  /** Accepts owner/name or a github.com URL. Returns owner/name or null. */
  function parseRepo(input) {
    const text = String(input || '').trim().replace(/\.git$/, '').replace(/\/+$/, '');
    const m = text.match(/^(?:https?:\/\/github\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
    return m ? `${m[1]}/${m[2]}` : null;
  }

  return { isCoopPR, outcome, parseBanList, build, parseRepo };
});
