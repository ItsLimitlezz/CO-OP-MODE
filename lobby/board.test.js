// node lobby/board.test.js
'use strict';
const assert = require('assert');
const B = require('./board');

const issue = (n, opts = {}) => ({
  number: n,
  title: 'Task ' + n,
  html_url: 'https://github.com/o/r/issues/' + n,
  state: 'open',
  labels: (opts.labels || ['co-op']).map(name => ({ name })),
  assignees: (opts.assignees || []).map(login => ({ login, avatar_url: '' })),
  pull_request: opts.pull_request,
  updated_at: '2026-12-20T00:00:00Z',
});

const pr = (n, login, opts = {}) => ({
  number: n,
  title: 'PR ' + n,
  html_url: 'https://github.com/o/r/pull/' + n,
  user: { login, avatar_url: '' },
  head: { ref: opts.ref || 'co-op/' + n + '-x-' + login },
  labels: opts.labels || [],
  body: opts.body || '',
  state: opts.state || 'open',
  draft: !!opts.draft,
  created_at: opts.created || '2026-12-21T01:00:00Z',
  merged_at: opts.merged || null,
});

// ---- issueOfPR ----

assert.strictEqual(B.issueOfPR({ head: { ref: 'co-op/12-add-thing-amy' } }), 12);
assert.strictEqual(B.issueOfPR({ head: { ref: 'feature/x' }, body: 'Closes #7' }), 7);
assert.strictEqual(B.issueOfPR({ head: { ref: 'feature/x' }, body: '' }), null);

// ---- isCoopPR ----

assert.strictEqual(B.isCoopPR({ head: { ref: 'co-op/5-x-amy' } }), true);
assert.strictEqual(B.isCoopPR({ head: { ref: 'feature/x' }, labels: [{ name: 'co-op' }] }), true);
assert.strictEqual(B.isCoopPR({ head: { ref: 'feature/x' }, labels: [] }), false);

// ---- Columns: free, claimed, inGame ----

const issuesForCols = [
  issue(1),
  issue(2, { assignees: ['amy'] }),
  issue(3, { labels: ['co-op', 'co-op:in-progress'] }),
];
const pullsForCols = [];
const colResult = B.build(issuesForCols, pullsForCols, new Set());

assert.deepStrictEqual(colResult.free.map(c => c.number), [1]);
assert.deepStrictEqual(colResult.claimed.map(c => c.number), [2]);
assert.deepStrictEqual(colResult.inGame.map(c => c.number), [3]);

// issues sorted by number
const issuesSorted = [issue(10), issue(3), issue(7)];
const sortedResult = B.build(issuesSorted, [], new Set());
assert.deepStrictEqual(sortedResult.free.map(c => c.number), [3, 7, 10]);

// ---- issue with pull_request property is skipped ----

const issueWithPR = issue(5, { pull_request: {} });
const pullsForSkip = [];
const skipResult = B.build([issueWithPR], pullsForSkip, new Set());
assert.strictEqual(skipResult.free.length, 0);
assert.strictEqual(skipResult.claimed.length, 0);
assert.strictEqual(skipResult.inGame.length, 0);

// ---- PR appears in review and issue is removed from columns ----

const reviewIssue = issue(5);
const reviewPR = pr(5, 'amy');
const reviewResult = B.build([reviewIssue], [reviewPR], new Set());

assert.strictEqual(reviewResult.review.length, 1);
assert.strictEqual(reviewResult.review[0].issue, 5);
assert.ok(!reviewResult.free.some(c => c.number === 5));
assert.ok(!reviewResult.claimed.some(c => c.number === 5));
assert.ok(!reviewResult.inGame.some(c => c.number === 5));

// ---- wins: merged co-op PRs, newest first, max 8 ----

const mergedPulls = [];
for (let i = 0; i < 10; i++) {
  mergedPulls.push(pr(i + 1, 'amy', {
    state: 'closed',
    merged: '2026-12-2' + (1 + (i % 9)) + 'T01:00:00Z',
  }));
}
const winsResult = B.build([], mergedPulls, new Set());
assert.strictEqual(winsResult.wins.length, 8);
assert.strictEqual(winsResult.wins[0].number, 9);
assert.strictEqual(winsResult.wins[7].number, 2);

// non-co-op PR ignored everywhere
const nonCoopPR = pr(99, 'bob', { ref: 'feature/x', labels: [], merged: '2026-12-21T02:00:00Z' });
const nonCoopResult = B.build([], [nonCoopPR], new Set());
assert.strictEqual(nonCoopResult.review.length, 0);
assert.strictEqual(nonCoopResult.wins.length, 0);

// ---- squad ----

// amy: a task in progress plus a kill. bob: only an open PR. cat: only a merged PR.
const squadResult = B.build(
  [issue(10, { assignees: ['amy'], labels: ['co-op', 'co-op:in-progress'] })],
  [
    pr(1, 'amy', { merged: '2026-12-21T02:00:00Z', state: 'closed' }),
    pr(3, 'bob'),
    pr(4, 'cat', { merged: '2026-12-20T01:00:00Z', state: 'closed' }),
  ],
  new Set(),
);
const player = (login) => squadResult.squad.find((p) => p.login === login);
assert.strictEqual(player('amy').stage, 'ingame');
assert.strictEqual(player('amy').task.number, 10);
assert.strictEqual(player('amy').kills, 1);
assert.strictEqual(player('bob').stage, 'review');
assert.strictEqual(player('bob').kills, 0);
assert.strictEqual(player('cat').stage, 'lobby');
assert.strictEqual(player('cat').kills, 1);
// in game first, then in review, then in lobby
assert.deepStrictEqual(squadResult.squad.map((p) => p.login), ['amy', 'bob', 'cat']);

// ---- banned ----

const bannedSet = new Set(['eve']);
const evePR = pr(10, 'eve', { merged: '2026-12-21T05:00:00Z', state: 'closed' });
const eveReviewPR = pr(11, 'eve');
const bannedResult = B.build([], [eveReviewPR, evePR], bannedSet);

assert.ok(!bannedResult.review.some(c => c.who.login === 'eve'));
assert.ok(!bannedResult.wins.some(c => c.who.login === 'eve'));
assert.ok(!bannedResult.squad.some(p => p.login === 'eve'));

// ---- counts ----

const countIssues = [issue(1), issue(2, { assignees: ['amy'] }), issue(3, { labels: ['co-op', 'co-op:in-progress'] })];
const countPulls = [pr(10, 'amy', { merged: '2026-12-21T02:00:00Z', state: 'closed' })];
const countResult = B.build(countIssues, countPulls, new Set());

assert.strictEqual(countResult.counts.free, countResult.free.length);
assert.strictEqual(countResult.counts.claimed, countResult.claimed.length);
assert.strictEqual(countResult.counts.inGame, countResult.inGame.length);
assert.strictEqual(countResult.counts.review, countResult.review.length);
assert.strictEqual(countResult.counts.kills, 1);

console.log('board tests passed');
