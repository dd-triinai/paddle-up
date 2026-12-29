// A small QR code maker for invite links: byte mode, error level L, up to 106 characters. Returns an SVG string.
{
const TOTAL = [0, 26, 44, 70, 100, 134], EC = [0, 7, 10, 15, 20, 26], EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 285; }
const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function check(data, n) { // Reed-Solomon remainder
  let g = [1]; for (let i = 0; i < n; i++) g = [...g, 0].map((c, k) => c ^ mul(g[k - 1] || 0, EXP[i]));
  const r = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) g.forEach((c, k) => r[i + k] ^= mul(c, f)); }
  return r.slice(data.length);
}
const MASK = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
function grid(text) {
  const bytes = [...new TextEncoder().encode(text)], v = [1, 2, 3, 4, 5].find(v => bytes.length <= TOTAL[v] - EC[v] - 2); if (!v) return null;
  const cap = TOTAL[v] - EC[v]; let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0'); const data = bits.match(/.{8}/g).map(b => parseInt(b, 2)).slice(0, cap); for (let i = 0; data.length < cap; i++) data.push(i % 2 ? 17 : 236);
  const stream = [...data, ...check(data, EC[v])].map(b => b.toString(2).padStart(8, '0')).join(''), n = 17 + 4 * v, m = Array.from({ length: n }, () => Array(n).fill(null));
  const box = (r, c, s, f) => { for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (m[r + y]?.[c + x] !== undefined) m[r + y][c + x] = f(y, x) ? 1 : 0; };
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) box(r - 1, c - 1, 9, (y, x) => { const d = Math.max(Math.abs(y - 4), Math.abs(x - 4)); return d < 2 || d === 3; });
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = i % 2 ? 0 : 1;
  if (v > 1) box(n - 9, n - 9, 5, (y, x) => Math.max(Math.abs(y - 2), Math.abs(x - 2)) !== 1);
  for (let i = 0; i < 9; i++) { if (m[8][i] === null) m[8][i] = 0; if (m[i][8] === null) m[i][8] = 0; if (i < 8) { m[8][n - 1 - i] = 0; m[n - 1 - i][8] = 0; } } m[n - 8][8] = 1;
  const free = m.map(row => row.map(x => x === null)); let k = 0, up = true;
  for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const x of [c, c - 1]) if (free[r][x]) m[r][x] = +(stream[k++] || 0); } up = !up; }
  let best, low = Infinity;
  MASK.forEach((f, id) => {
    const g = m.map((row, r) => row.map((x, c) => free[r][c] && !f(r, c) ? x ^ 1 : x)); let d = 8 + id, e = d << 10; // 01 = level L
    for (let i = 14; i > 9; i--) if (e >> i & 1) e ^= 1335 << (i - 10);
    const fmt = ((d << 10) | e) ^ 21522, bit = i => fmt >> i & 1;
    for (let i = 0; i < 15; i++) { g[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = bit(i); g[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = bit(i); } g[n - 8][8] = 1;
    let bad = Math.abs(g.flat().reduce((a, b) => a + b) / n / n - .5) * 200; for (const rows of [g, g[0].map((_, c) => g.map(r => r[c]))]) for (const r of rows) for (const run of r.join('').match(/0{5,}|1{5,}/g) || []) bad += run.length - 2;
    if (bad < low) { low = bad; best = g; }
  });
  return best;
}
globalThis.QR = text => { const g = grid(text); if (!g) return ''; const n = g.length + 8; return `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="QR code for the invite link" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#06110f" d="${g.map((r, y) => r.map((x, c) => x ? `M${c + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')}"/></svg>`; };
}
