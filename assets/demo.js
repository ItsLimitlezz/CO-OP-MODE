// Sample squad for ?repo=demo, so the lobby and scoreboard can be seen without a real repo.
(function (root) {
  'use strict';

  const COLORS = { nova: '#39e7ff', pixel: '#ff4fcb', rook: '#f4f5f6', juno: '#39e7ff', byte: '#ff4fcb' };
  const user = (login) => ({
    login,
    avatar_url: 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#1c1f23"/>` +
      `<text x="20" y="26" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="16" fill="${COLORS[login]}">${login.slice(0, 2).toUpperCase()}</text></svg>`),
  });
  const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const link = '../#install';

  const issue = (number, title, opts = {}) => ({
    number, title, html_url: link, state: 'open', updated_at: hoursAgo(opts.h || 2),
    labels: [{ name: 'co-op' }].concat(opts.inGame ? [{ name: 'co-op:in-progress' }] : []),
    assignees: opts.who ? [user(opts.who)] : [],
  });
  const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);
  const pr = (number, issueNumber, title, who, opts = {}) => ({
    number, title: `#${issueNumber}: ${title}`, html_url: link, user: user(who), labels: [{ name: 'co-op' }],
    head: { ref: `co-op/${issueNumber}-${slug(title)}-${who}` }, body: `Closes #${issueNumber}`,
    state: opts.open ? 'open' : 'closed', draft: !!opts.draft, created_at: hoursAgo((opts.h || 1) + 1),
    merged_at: opts.open || opts.thrown ? null : hoursAgo(opts.h || 1),
    closed_at: opts.open ? null : hoursAgo(opts.h || 1),
  });

  root.CoopDemo = {
    repo: 'demo',
    name: 'demo-squad/space-shooter',
    issues: [
      issue(31, 'Add a pause menu with resume and quit'),
      issue(32, 'Screen shake when the player takes damage'),
      issue(33, 'Save the high score between sessions'),
      issue(34, 'Controller support for menus', { who: 'byte' }),
      issue(35, 'Boss health bar at the top of the screen', { who: 'nova', inGame: true }),
      issue(36, 'Fix enemies spawning inside walls', { who: 'rook', inGame: true }),
      issue(29, 'Sound effects for pickups', { who: 'pixel' }),
      issue(30, 'Settings screen: volume sliders', { who: 'juno' }),
    ],
    pulls: [
      pr(52, 29, 'Sound effects for pickups', 'pixel', { open: true, h: 1 }),
      pr(51, 30, 'Settings screen: volume sliders', 'juno', { open: true, draft: true, h: 2 }),
      pr(50, 28, 'Parallax star background', 'nova', { h: 3 }),
      pr(49, 27, 'Enemy wave spawner', 'nova', { h: 7 }),
      pr(48, 26, 'Power-up: triple shot', 'pixel', { h: 9 }),
      pr(47, 25, 'Title screen', 'rook', { h: 20 }),
      pr(46, 24, 'Player ship movement', 'nova', { h: 26 }),
      pr(45, 23, 'Collision between bullets and enemies', 'pixel', { h: 30 }),
      pr(44, 22, 'Game over screen', 'juno', { h: 44 }),
      pr(43, 21, 'Rewrite the renderer', 'rook', { h: 47, thrown: true }),
      pr(42, 20, 'Project setup and build script', 'byte', { h: 52 }),
    ],
  };
})(typeof self !== 'undefined' ? self : this);
