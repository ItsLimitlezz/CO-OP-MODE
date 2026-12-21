// Renders the top players as an SVG card for a README. Pure function, no network.
'use strict';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

const RANK_COLORS = ['#f2c94c', '#c0c6d0', '#d08c5b'];

/**
 * @param {object} o
 * @param {string} o.repo owner/name, shown in the header
 * @param {Array} o.ranked players from score.build(), best first
 * @param {Object<string,string>} [o.avatars] login -> data: URI
 * @param {number} [o.top] how many rows
 * @param {string} [o.title]
 */
function renderSvg({ repo, ranked, avatars = {}, top = 10, title = 'CO-OP LEADERBOARD' }) {
  const rows = ranked.slice(0, top);
  const width = 520;
  const rowH = 40;
  const headH = 76;
  const height = headH + Math.max(rows.length, 1) * rowH + 18;
  const maxKills = Math.max(1, ...rows.map((p) => p.kills));
  const barX = 250;
  const barW = 170;

  const body = rows.length
    ? rows.map((p, i) => {
        const y = headH + i * rowH;
        const rankColor = RANK_COLORS[i] || '#8b91a0';
        const pic = avatars[p.login.toLowerCase()];
        const initials = esc(p.login.slice(0, 2).toUpperCase());
        const avatar = pic
          ? `<clipPath id="a${i}"><circle cx="74" cy="${y + 20}" r="13"/></clipPath>
      <image href="${pic}" x="61" y="${y + 7}" width="26" height="26" clip-path="url(#a${i})"/>`
          : `<circle cx="74" cy="${y + 20}" r="13" fill="#262b35"/>
      <text x="74" y="${y + 24}" text-anchor="middle" class="ini">${initials}</text>`;
        const len = Math.max(4, Math.round((p.kills / maxKills) * barW));
        const crown = i === 0 && p.kills > 0 ? ' 👑' : '';
        return `
    <g>
      ${i % 2 === 0 ? `<rect x="12" y="${y}" width="${width - 24}" height="${rowH}" rx="8" fill="#ffffff" fill-opacity="0.025"/>` : ''}
      <text x="34" y="${y + 25}" text-anchor="middle" class="rank" fill="${rankColor}">${i + 1}</text>
      ${avatar}
      <text x="98" y="${y + 25}" class="name">${esc(p.login.length > 18 ? p.login.slice(0, 17) + '…' : p.login)}${crown}</text>
      <rect x="${barX}" y="${y + 15}" width="${barW}" height="10" rx="5" fill="#262b35"/>
      <rect x="${barX}" y="${y + 15}" width="${len}" height="10" rx="5" fill="${i === 0 ? '#f2c94c' : '#5b8cff'}"/>
      <text x="${width - 24}" y="${y + 25}" text-anchor="end" class="kills">${p.kills} <tspan class="unit">${p.kills === 1 ? 'kill' : 'kills'}</tspan></text>
    </g>`;
      }).join('')
    : `<text x="${width / 2}" y="${headH + 26}" text-anchor="middle" class="empty">No kills yet. Ready up!</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)} for ${esc(repo)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1a1f2b"/><stop offset="1" stop-color="#0f1115"/>
    </linearGradient>
  </defs>
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, Helvetica, Arial, sans-serif; fill: #e8eaef; }
    .title { font-size: 17px; font-weight: 800; letter-spacing: 1.5px; }
    .repo { font-size: 12px; fill: #8b91a0; }
    .rank { font-size: 16px; font-weight: 800; }
    .name { font-size: 14px; font-weight: 600; }
    .kills { font-size: 15px; font-weight: 800; }
    .unit { font-size: 11px; font-weight: 500; fill: #8b91a0; }
    .ini { font-size: 10px; font-weight: 700; fill: #8b91a0; }
    .empty { font-size: 14px; fill: #8b91a0; }
  </style>
  <rect width="${width}" height="${height}" rx="14" fill="url(#bg)" stroke="#262b35"/>
  <text x="24" y="36" class="title">🎮 ${esc(title)}</text>
  <text x="24" y="56" class="repo">${esc(repo)} · merged co-op PRs</text>${body}
</svg>
`;
}

module.exports = { renderSvg };
