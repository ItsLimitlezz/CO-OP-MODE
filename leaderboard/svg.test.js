// node leaderboard/svg.test.js
'use strict';
const assert = require('assert');
const { renderSvg } = require('./svg');

const svg = renderSvg({
  repo: 'o/r',
  ranked: [{ login: 'amy', kills: 3 }, { login: 'b<o>b', kills: 1 }],
  avatars: { amy: 'data:image/png;base64,AAAA' },
});
assert.ok(svg.startsWith('<svg'));
assert.ok(svg.includes('>amy<'));
assert.ok(!svg.includes('👑') && !svg.includes('linearGradient') && !svg.includes('🎮'));
assert.ok(svg.includes('#ff00b8') && svg.includes('#39e7ff'));
assert.ok(svg.includes('b&lt;o&gt;b'));
assert.ok(svg.includes('data:image/png;base64,AAAA'));
assert.ok(svg.includes('3 <tspan class="unit">kills</tspan>'));
assert.ok(svg.includes('1 <tspan class="unit">kill</tspan>'));
assert.ok(renderSvg({ repo: 'o/r', ranked: [] }).includes('No kills yet'));
console.log('leaderboard svg tests passed');
