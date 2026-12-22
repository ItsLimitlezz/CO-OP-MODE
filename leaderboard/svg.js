// Renders the top players as an SVG card for a README. Pure function, no network.
'use strict';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));


/**
 * @param {object} o
 * @param {string} o.repo owner/name, shown in the header
 * @param {Array} o.ranked players from score.build(), best first
 * @param {Object<string,string>} [o.avatars] login -> data: URI
 * @param {number} [o.top] how many rows
 * @param {string} [o.title]
 */
function renderSvg({ repo, ranked, avatars = {}, top = 10, title = 'Co-op leaderboard' }) {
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
        const pic = avatars[p.login.toLowerCase()];
        const initials = esc(p.login.slice(0, 2).toUpperCase());
        const avatar = pic
          ? `<clipPath id="a${i}"><circle cx="74" cy="${y + 20}" r="13"/></clipPath>
      <image href="${pic}" x="61" y="${y + 7}" width="26" height="26" clip-path="url(#a${i})"/>`
          : `<circle cx="74" cy="${y + 20}" r="13" fill="#1c1f23"/>
      <text x="74" y="${y + 24}" text-anchor="middle" class="ini">${initials}</text>`;
        const len = Math.max(4, Math.round((p.kills / maxKills) * barW));
        return `
    <g>
      <text x="34" y="${y + 25}" text-anchor="middle" class="rank" fill="#949ba3">${i + 1}</text>
      ${avatar}
      <text x="98" y="${y + 25}" class="name">${esc(p.login.length > 18 ? p.login.slice(0, 17) + '…' : p.login)}</text>
      <rect x="${barX}" y="${y + 15}" width="${barW}" height="10" rx="3" fill="#1c1f23"/>
      <rect x="${barX}" y="${y + 15}" width="${len}" height="10" rx="3" fill="${i === 0 ? '#ff00b8' : '#39e7ff'}"/>
      <text x="${width - 24}" y="${y + 25}" text-anchor="end" class="kills">${p.kills} <tspan class="unit">${p.kills === 1 ? 'kill' : 'kills'}</tspan></text>
    </g>`;
      }).join('')
    : `<text x="${width / 2}" y="${headH + 26}" text-anchor="middle" class="empty">No kills yet. Ready up.</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)} for ${esc(repo)}">
  <style>
    text { font-family: "Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, Helvetica, Arial, sans-serif; fill: #f4f5f6; }
    .title { font-size: 20px; font-weight: 600; letter-spacing: -0.3px; }
    .repo { font-size: 12px; fill: #949ba3; }
    .rank { font-size: 16px; font-weight: 600; }
    .name { font-size: 14px; font-weight: 600; }
    .kills { font-size: 15px; font-weight: 600; fill: #39e7ff; }
    .unit { font-size: 11px; font-weight: 500; fill: #949ba3; }
    .ini { font-size: 10px; font-weight: 600; fill: #949ba3; }
    .empty { font-size: 14px; fill: #949ba3; }
  </style>
  <rect width="${width}" height="${height}" rx="10" fill="#0b0c0e"/>
  <text x="24" y="36" class="title">${esc(title)}</text>
  <text x="24" y="56" class="repo">${esc(repo)}, merged co-op pull requests</text>${body}
</svg>
`;
}

module.exports = { renderSvg };
