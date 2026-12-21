// Co-op leaderboard card: counts merged co-op PRs in this repo and writes an SVG for the README.
// Runs inside GitHub Actions with the built-in GITHUB_TOKEN, so private repos work too.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const score = require('../scoreboard/score.js');
const { renderSvg } = require('./svg.js');

const repo = process.env.COOP_REPO || process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN || '';
const out = process.env.COOP_OUTPUT || '.co-op/leaderboard.svg';
const top = Number(process.env.COOP_TOP || 10);
const title = process.env.COOP_TITLE || 'CO-OP LEADERBOARD';
const api = process.env.GITHUB_API_URL || 'https://api.github.com';

if (!repo) {
  console.error('Set GITHUB_REPOSITORY (or COOP_REPO) to owner/name.');
  process.exit(1);
}

const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'co-op-mode-leaderboard' };
if (token) headers.Authorization = `Bearer ${token}`;

async function pulls() {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${api}/repos/${repo}/pulls?state=all&per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`GitHub answered ${res.status} for the pull request list.`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

async function avatarData(url) {
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}s=52`);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || 'image/png';
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

const bannedFile = path.join(process.cwd(), '.co-op', 'banned');
const banned = score.parseBanList(fs.existsSync(bannedFile) ? fs.readFileSync(bannedFile, 'utf8') : '');

const board = score.build(await pulls(), banned);
const shown = board.ranked.slice(0, top);
const avatars = {};
for (const p of shown) {
  if (p.avatar) {
    const data = await avatarData(p.avatar);
    if (data) avatars[p.login.toLowerCase()] = data;
  }
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, renderSvg({ repo, ranked: shown, avatars, top, title }));
console.log(`Wrote ${out}: ${shown.length} players, ${board.totals.kills} kills.`);
