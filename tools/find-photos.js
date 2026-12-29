// Looks up each player's lead photo on Wikipedia and its licence on Wikimedia Commons.
require('../public/players.js'); const fs = require('fs');
const UA = { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' };
const get = async (host, q, n = 0) => { // polite: one at a time, spaced out, backs off when asked
  await sleep(1500); const r = await fetch('https://' + host + '/w/api.php?format=json&formatversion=2&maxlag=5&' + new URLSearchParams(q), { headers: UA }), t = await r.text();
  try { const j = JSON.parse(t); if (j.query) return j; } catch { /* throttled */ }
  if (n > 5) throw Error(r.status + ' ' + t.slice(0, 120)); await sleep(1000 * Math.max(+r.headers.get('retry-after') || 0, 15 * (n + 1))); return get(host, q, n + 1); };
const strip = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const out = {}, miss = [];
  const look = async (titles) => {
    const j = await get('en.wikipedia.org', { action: 'query', titles: titles.join('|'), redirects: 1, prop: 'pageimages|description', piprop: 'name', pilimit: 50, pilicense: 'free' });
    const map = {}; for (const x of [...(j.query.normalized || []), ...(j.query.redirects || [])]) map[x.from] = x.to;
    const res = {}; for (const t of titles) { let k = t; while (map[k]) k = map[k]; res[t] = j.query.pages.find(p => p.title === k); } return res;
  };
  const pass = async (list, f) => { const left = []; for (let i = 0; i < list.length; i += 40) { const c = list.slice(i, i + 40), r = await look(c.map(f)); for (const p of c) { const g = r[f(p)]; if (g && /cricket/i.test(g.description || '')) out[p.name] = { page: g.title, desc: g.description, file: g.pageimage || null }; else left.push(p); } await sleep(400); } return left; };
  let left = await pass(PLAYERS, p => p.name); left = await pass(left, p => p.name + ' (cricketer)');
  for (const f of [p => p.name + ' (Indian cricketer)', p => p.name + ' (South African cricketer)']) left = await pass(left, f);
  for (const p of left) { const j = await get('en.wikipedia.org', { action: 'query', list: 'search', srsearch: p.name + ' cricketer IPL', srlimit: 3 }); console.log('unresolved', p.name, '->', j.query.search.map(s => s.title).join(' / ')); }
  const files = Object.entries(out).filter(x => x[1].file);
  for (let i = 0; i < files.length; i += 40) {
    const c = files.slice(i, i + 40), j = await get('commons.wikimedia.org', { action: 'query', titles: c.map(x => 'File:' + x[1].file.replace(/_/g, ' ')).join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 500 });
    for (const [, v] of c) { const g = j.query.pages.find(p => p.title === 'File:' + v.file.replace(/_/g, ' ')), ii = g?.imageinfo?.[0]; if (!ii) { v.file = null; continue; } const m = ii.extmetadata; Object.assign(v, { w: ii.width, h: ii.height, url: ii.thumburl, src: ii.descriptionurl, by: strip(m.Artist?.value).slice(0, 80), lic: m.LicenseShortName?.value }); }
    await sleep(400);
  }
  fs.writeFileSync('tools/photos.json', JSON.stringify(out, null, 1));
  const ok = Object.entries(out).filter(x => x[1].file);
  console.log('players', PLAYERS.length, 'pages', Object.keys(out).length, 'photos', ok.length);
  console.log('no photo:', PLAYERS.filter(p => !out[p.name]?.file).map(p => p.name + ' ' + p.rating).join(', '));
  const L = {}; ok.forEach(x => L[x[1].lic] = (L[x[1].lic] || 0) + 1); console.log(L);
  for (const [n, v] of ok) console.log(n, '|', v.page === n ? '' : v.page, '|', v.file, '|', v.w + 'x' + v.h);
  for (const q of ['Wankhede stadium night', 'cricket stadium floodlights night', 'auction gavel', 'stage spotlights empty']) { const j = await get('commons.wikimedia.org', { action: 'query', generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: 6, gsrlimit: 10, prop: 'imageinfo', iiprop: 'size|extmetadata', iiextmetadatafilter: 'LicenseShortName' }); console.log('==', q); for (const p of j.query.pages) console.log(p.title, p.imageinfo[0].width + 'x' + p.imageinfo[0].height, p.imageinfo[0].extmetadata.LicenseShortName?.value); }
})();
