// Co-op Mode web lobby: sorts a repo's co-op issues and pull requests into the live board.
// Pure functions, no network, so it runs in the browser and in Node tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CoopBoard = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TASK_LABEL = 'co-op';
  const CLAIM_LABEL = 'co-op:in-progress';

  const labelNames = (item) => (item.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
  const person = (u) => ({ login: u.login, avatar: u.avatar_url || '' });

  function isCoopPR(pr) {
    const ref = (pr.head && pr.head.ref) || '';
    return ref.startsWith('co-op/') || labelNames(pr).includes(TASK_LABEL);
  }

  /** The issue a co-op PR works on: from its co-op/<n>-... branch, else "Closes #n" in the body. */
  function issueOfPR(pr) {
    const ref = (pr.head && pr.head.ref) || '';
    const fromRef = ref.match(/^co-op\/(\d+)(?:-|$)/);
    if (fromRef) return Number(fromRef[1]);
    const fromBody = String(pr.body || '').match(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/i);
    return fromBody ? Number(fromBody[1]) : null;
  }

  /**
   * @param {Array} issues open issues with the co-op label (GitHub's issues API, PRs are skipped)
   * @param {Array} pulls pull requests in any state
   * @param {Set<string>} [bannedSet] lowercase logins from .co-op/banned
   * @returns columns free, claimed, inGame and review (each a list of cards), wins (latest merged
   *   co-op PRs), squad (who is doing what) and counts.
   */
  function build(issues, pulls, bannedSet) {
    const banned = bannedSet || new Set();
    const ok = (login) => !banned.has(String(login).toLowerCase());
    const coop = (pulls || []).filter((pr) => pr.user && isCoopPR(pr) && ok(pr.user.login));

    const review = coop
      .filter((pr) => pr.state === 'open')
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((pr) => ({
        kind: 'review', number: pr.number, issue: issueOfPR(pr), title: pr.title, url: pr.html_url,
        who: person(pr.user), draft: !!pr.draft, at: pr.created_at,
      }));
    const inReview = new Set(review.map((c) => c.issue).filter(Boolean));

    const free = [];
    const claimed = [];
    const inGame = [];
    const tasks = (issues || [])
      .filter((i) => !i.pull_request && i.state !== 'closed')
      .sort((a, b) => a.number - b.number);
    for (const issue of tasks) {
      if (inReview.has(issue.number)) continue; // its PR card already stands for it
      const assignee = (issue.assignees || [])[0] || null;
      const card = {
        number: issue.number, issue: issue.number, title: issue.title, url: issue.html_url,
        who: assignee ? person(assignee) : null, at: issue.updated_at || issue.created_at,
      };
      if (labelNames(issue).includes(CLAIM_LABEL)) inGame.push({ ...card, kind: 'ingame' });
      else if (assignee) claimed.push({ ...card, kind: 'claimed' });
      else free.push({ ...card, kind: 'free' });
    }

    const merged = coop.filter((pr) => pr.merged_at);
    const wins = merged
      .slice()
      .sort((a, b) => String(b.merged_at).localeCompare(String(a.merged_at)))
      .slice(0, 8)
      .map((pr) => ({ kind: 'victory', number: pr.number, title: pr.title, url: pr.html_url, who: person(pr.user), at: pr.merged_at }));

    // Squad: everyone seen on the board, with the most active thing they are doing.
    const STAGE_ORDER = { ingame: 0, review: 1, claimed: 2, lobby: 3 };
    const squad = new Map();
    const seen = (who, stage, card) => {
      if (!who || !ok(who.login)) return;
      const key = who.login.toLowerCase();
      if (!squad.has(key)) squad.set(key, { login: who.login, avatar: who.avatar, stage: 'lobby', task: null, kills: 0 });
      const p = squad.get(key);
      if (!p.avatar && who.avatar) p.avatar = who.avatar;
      if (STAGE_ORDER[stage] < STAGE_ORDER[p.stage]) { p.stage = stage; p.task = card || null; }
    };
    for (const c of inGame) seen(c.who, 'ingame', c);
    for (const c of review) seen(c.who, 'review', c);
    for (const c of claimed) seen(c.who, 'claimed', c);
    for (const pr of merged) { seen(person(pr.user), 'lobby'); squad.get(pr.user.login.toLowerCase()).kills += 1; }

    const players = [...squad.values()].sort((a, b) =>
      STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage] || b.kills - a.kills || a.login.localeCompare(b.login));

    return {
      free, claimed, inGame, review, wins, squad: players,
      counts: { free: free.length, claimed: claimed.length, inGame: inGame.length, review: review.length, kills: merged.length, players: players.length },
    };
  }

  return { TASK_LABEL, CLAIM_LABEL, isCoopPR, issueOfPR, build };
});
