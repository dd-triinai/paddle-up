// Draws the ornament wheel used on the stage: our own motif of bats, gavels and a seamed ball. Used as a mask, so CSS picks the colour.
const fs = require('fs'), path = require('path'), o = [], C = 300, at = (a, s) => `<g transform="rotate(${a} ${C} ${C})">${s}</g>`;
const ring = (r, w, d = '') => `<circle cx="${C}" cy="${C}" r="${r}" stroke-width="${w}"${d ? ` stroke-dasharray="${d}" stroke-linecap="round"` : ''}/>`;
const dots = (r, n, w) => ring(r, w, `0 ${(2 * Math.PI * r / n).toFixed(3)}`);
o.push(ring(292, 4), dots(279, 96, 6), ring(266, 2), ring(150, 3), dots(139, 48, 5), ring(128, 2));
let teeth = ''; for (let i = 0; i < 48; i++) teeth += at(i * 7.5, `<path d="M${C} 9v-7"  stroke-width="12"/>`); o.push(teeth);
const bat = `<path d="M${C} 146V98" stroke-width="6"/><path d="M${C - 9} 98V50q9-12 18 0v48q-9 8-18 0z" stroke-width="3.5"/><path d="M${C} 92V56" stroke-width="2"/>`;
const gavel = `<path d="M${C} 146V88" stroke-width="5"/><rect x="${C - 20}" y="58" width="40" height="24" rx="4" stroke-width="3.5"/><path d="M${C - 11} 58v24M${C + 11} 58v24" stroke-width="2.5"/>`;
const ball = `<circle cx="${C}" cy="70" r="11" stroke-width="3.5"/><path d="M${C - 6} 61q6 9 0 18M${C + 6} 61q-6 9 0 18" stroke-width="2"/><path d="M${C} 146V90" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`;
for (let i = 0; i < 8; i++) o.push(at(i * 45, i % 2 ? gavel : bat), at(i * 45 + 22.5, ball));
o.push(ring(92, 4), ring(84, 1.5)); // the seamed ball in the middle
o.push(`<path d="M252 226q38 74 0 148M348 226q-38 74 0 148" stroke-width="3"/>`); let st = ''; for (let y = 238; y <= 362; y += 13) { const x = 19 * (1 - ((y - 300) / 74) ** 2); st += `<path d="M${(246 + x).toFixed(1)} ${y}h12M${(342 - x).toFixed(1)} ${y}h12" stroke-width="3"/>`; } o.push(st);
fs.writeFileSync(path.join(__dirname, '../public/wheel.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 612 612" fill="none" stroke="#000">${o.join('')}</svg>`);
