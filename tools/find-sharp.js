// For players we have pages for: list every free Commons photo of that exact person (their own Commons category, or tagged as depicting them).
const fs = require('fs'), L = JSON.parse(fs.readFileSync('tools/photos.json')), sleep = ms => new Promise(r => setTimeout(r, ms));
const F = 'tools/sharp.json', out = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : { q: {}, c: {} }, t0 = Date.now(); let last = '';
const get = async (h, q) => { for (let n = 0; n < 4; n++) { const r = await fetch(`https://${h}/w/api.php?format=json&formatversion=2&` + new URLSearchParams(q), { headers: { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' } }), t = await r.text(); try { const j = JSON.parse(t); if (!j.error) return j; } catch { /* throttled */ } last = r.status + ' ' + t.slice(0, 90) + ' retry-after ' + r.headers.get('retry-after'); await sleep(6000 * (n + 1)); } fs.writeFileSync(F, JSON.stringify(out)); throw Error('throttled ' + last); };
(async () => {
  const pages = Object.entries(L).filter(([n]) => !out.q[n]);
  for (let i = 0; i < pages.length; i += 50) { const c = pages.slice(i, i + 50), j = await get('en.wikipedia.org', { action: 'query', titles: c.map(x => x[1].page).join('|'), prop: 'pageprops', ppprop: 'wikibase_item' }); for (const [n, v] of c) out.q[n] = j.query.pages.find(p => p.title === v.page)?.pageprops?.wikibase_item; }
  const need = Object.keys(out.q).filter(n => out.c[n] === undefined);
  for (let i = 0; i < need.length; i += 50) { const c = need.slice(i, i + 50), j = await get('www.wikidata.org', { action: 'wbgetentities', ids: c.map(n => out.q[n]).filter(Boolean).join('|'), props: 'claims' }); for (const n of c) out.c[n] = j.entities[out.q[n]]?.claims?.P373?.[0]?.mainsnak?.datavalue?.value || null; }
  out.f ||= {};
  for (const n of Object.keys(out.c)) { if (out.f[n] || !out.c[n]) continue; if (Date.now() - t0 > 400e3) break;
    const j = await get('commons.wikimedia.org', { action: 'query', generator: 'categorymembers', gcmtitle: 'Category:' + out.c[n], gcmtype: 'file', gcmlimit: 40, prop: 'imageinfo', iiprop: 'size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName' });
    out.f[n] = (j.query?.pages || []).filter(p => /jpeg|png/.test(p.imageinfo?.[0]?.mime)).map(p => [p.title.slice(5), p.imageinfo[0].width, p.imageinfo[0].height, p.imageinfo[0].extmetadata.LicenseShortName?.value]); await sleep(1500); }
  fs.writeFileSync(F, JSON.stringify(out)); const cats = Object.values(out.c).filter(Boolean).length;
  console.log('categories', cats, 'read', Object.keys(out.f).length, 'files', Object.values(out.f).flat().length);
})();
