// Quick checks for the pure helpers: `node src/core.test.js`
'use strict';
const assert = require('assert');
const core = require('./core');

const me = 'juan';
assert.deepStrictEqual(core.issueStatus({ labels: [], assignees: [] }, me).kind, 'free');
assert.deepStrictEqual(core.issueStatus({ labels: [], assignees: [{ login: 'Juan' }] }, me).kind, 'yours');
assert.deepStrictEqual(core.issueStatus({ labels: [], assignees: [{ login: 'sam' }] }, me).label, '@sam');
assert.deepStrictEqual(core.issueStatus({ labels: [{ name: 'co-op:in-progress' }], assignees: [] }, me).canReadyUp, false);

assert.strictEqual(core.findBash({}, 'linux'), 'bash');
assert.strictEqual(
  core.findBash({ ProgramFiles: 'C:\\Program Files' }, 'win32', (p) => p.includes('Git')),
  require('path').join('C:\\Program Files', 'Git', 'bin', 'bash.exe'),
);
assert.strictEqual(core.findBash({}, 'win32', () => false), null);

assert.strictEqual(core.toBashPath('C:\\Users\\sam\\Co-op\\x\\scripts\\ready-up.sh', 'win32'), '/c/Users/sam/Co-op/x/scripts/ready-up.sh');
assert.strictEqual(core.toBashPath('/home/sam/x.sh', 'linux'), '/home/sam/x.sh');

const pr = core.runResult({ code: 0, dryRun: false, issue: 3, output: 'log\nhttps://github.com/o/r/pull/12\n' });
assert.deepStrictEqual([pr.kind, pr.url], ['pr', 'https://github.com/o/r/pull/12']);
assert.strictEqual(core.runResult({ code: 0, dryRun: true, issue: 3, output: '' }).kind, 'dryRun');
assert.strictEqual(core.runResult({ code: 3, issue: 3, output: '' }).kind, 'dead');
assert.strictEqual(core.runResult({ code: 6, issue: 3, output: '' }).kind, 'lostRace');
assert.strictEqual(core.runResult({ code: 5, issue: 3, output: '' }).kind, 'nothing');
assert.strictEqual(core.runResult({ code: 1, issue: 3, output: 'a\nboom\n' }).text, 'boom');
assert.strictEqual(core.runResult({ code: null, signal: 'SIGINT', issue: 3, output: '' }).kind, 'stopped');
const winStop = core.runResult({ code: 1, stopped: true, issue: 3, output: 'a\nboom\n' });
assert.deepStrictEqual([winStop.kind, winStop.text], ['stopped', 'Stopped. The task went back to the squad.']);
const stuck = core.runResult({ code: 1, stopped: true, released: false, issue: 3, output: '' });
assert.strictEqual(stuck.kind, 'stopped');
assert.ok(stuck.text.includes('ready-up.sh --release 3'));
assert.strictEqual(core.stripColors('\x1b[1;36m[co-op]\x1b[0m hi'), '[co-op] hi');
assert.ok(core.findScript(null, require('path').join(__dirname, '..', '..', 'scripts')).endsWith('ready-up.sh'));

assert.ok(core.remoteMatches('https://github.com/ItsLimitlezz/CO-OP-MODE.git', 'itslimitlezz/co-op-mode'));
assert.ok(core.remoteMatches('git@github.com:ItsLimitlezz/CO-OP-MODE.git', 'ItsLimitlezz/CO-OP-MODE'));
assert.ok(core.remoteMatches('https://github.com/o/r', 'o/r'));
assert.ok(!core.remoteMatches('https://github.com/o/other.git', 'o/r'));
assert.ok(!core.remoteMatches('', 'o/r'));

console.log('core tests passed');
