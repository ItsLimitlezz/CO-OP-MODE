// node scoreboard/score.test.js
'use strict';
const assert = require('assert');
const S = require('./score');

const pr = (n, login, opts = {}) => ({
  number: n, title: `Task ${n}`, html_url: `https://github.com/o/r/pull/${n}`,
  user: { login, avatar_url: '' }, head: { ref: opts.ref || `co-op/${n}-task-${login}` },
  labels: opts.labels || [], state: opts.state || 'open',
  created_at: opts.created || `2026-12-2${n % 10}T01:00:00Z`, merged_at: opts.merged || null, closed_at: opts.closed || null,
});

const pulls = [
  pr(1, 'amy', { state: 'closed', merged: '2026-12-21T02:00:00Z', closed: '2026-12-21T02:00:00Z' }),
  pr(2, 'amy', { state: 'closed', merged: '2026-12-21T03:00:00Z', closed: '2026-12-21T03:00:00Z' }),
  pr(3, 'bob', { state: 'closed', merged: '2026-12-21T01:30:00Z', closed: '2026-12-21T01:30:00Z' }),
  pr(4, 'bob', { state: 'closed', closed: '2026-12-21T04:00:00Z' }),
  pr(5, 'cat'),
  pr(6, 'eve', { state: 'closed', merged: '2026-12-21T05:00:00Z', closed: '2026-12-21T05:00:00Z' }),
  pr(7, 'dan', { ref: 'feature/x' }),                            // not co-op
  pr(8, 'cat', { ref: 'fix', labels: [{ name: 'co-op' }] }),     // co-op by label
];

const board = S.build(pulls, S.parseBanList('# cheaters\n@Eve\n'));
assert.deepStrictEqual(board.ranked.map((p) => p.login), ['amy', 'bob', 'cat']);
assert.strictEqual(board.mvp.login, 'amy');
assert.strictEqual(board.ranked[0].kills, 2);
assert.strictEqual(board.ranked[1].closed, 1);
assert.strictEqual(board.ranked[2].open, 2);
assert.deepStrictEqual(board.disqualified.map((p) => p.login), ['eve']);
assert.ok(board.feed.every((e) => e.login !== 'eve'));
assert.strictEqual(board.totals.kills, 3);
assert.ok(!board.ranked.some((p) => p.login === 'dan'));

// tie on kills: fewer closed wins, then earlier first kill
const tie = S.build([
  pr(1, 'x', { state: 'closed', merged: '2026-12-21T02:00:00Z' }),
  pr(2, 'y', { state: 'closed', merged: '2026-12-21T01:00:00Z' }),
], new Set());
assert.deepStrictEqual(tie.ranked.map((p) => p.login), ['y', 'x']);

assert.strictEqual(S.build([], new Set()).mvp, null);
assert.strictEqual(S.parseRepo('https://github.com/ItsLimitlezz/CO-OP-MODE.git'), 'ItsLimitlezz/CO-OP-MODE');
assert.strictEqual(S.parseRepo('ItsLimitlezz/CO-OP-MODE'), 'ItsLimitlezz/CO-OP-MODE');
assert.strictEqual(S.parseRepo('not a repo'), null);

console.log('scoreboard tests passed');
