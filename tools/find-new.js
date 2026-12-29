// Free photos for players that have none (Wikipedia lead image), then a Commons title search for low-resolution ones.
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms)); require('../public/players.js');
const L = JSON.parse(fs.readFileSync('tools/photos.json')), F = 'tools/new.json', out = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : { lead: {}, find: {} };
const get = async (h, q) => { for (let n = 0; n < 6; n++) { const r = await fetch(`https://${h}/w/api.php?format=json&formatversion=2&maxlag=5&` + new URLSearchParams(q), { headers: { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' } }), t = await r.text(); try { const j = JSON.parse(t); if (!j.error) return j; } catch { /* throttled */ } await sleep(8000 * (n + 1)); } fs.writeFileSync(F, JSON.stringify(out)); throw Error('throttled'); };
const low = ['Umran Malik', 'Jofra Archer', 'Lockie Ferguson', 'Suyash Sharma', 'Venkatesh Iyer', 'Sunil Narine', 'Krunal Pandya', 'Shimron Hetmyer', 'Abdul Samad', 'Karun Nair', 'Vaibhav Sooryavanshi', 'Virat Kohli', 'Rohit Sharma', 'Suryakumar Yadav', 'Sam Curran', 'Jason Holder', 'Ruturaj Gaikwad', 'Hardik Pandya', 'Jasprit Bumrah', 'Prithvi Shaw', 'Aiden Markram', 'Shreyas Iyer'];
const info = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist|ImageDescription', iiurlwidth: 960 };
(async () => {
  const want = PLAYERS.filter(p => !L[p.name]?.url && !out.lead[p.name]).map(p => p.name), titles = {};
  for (let i = 0; i < want.length; i += 40) {
    const c = want.slice(i, i + 40), j = await get('en.wikipedia.org', { action: 'query', redirects: 1, titles: c.join('|'), prop: 'pageimages|description', piprop: 'name', pilimit: 50 });
    const back = Object.fromEntries((j.query.redirects || []).map(r => [r.from, r.to]));
    for (const n of c) { const p = j.query.pages.find(x => x.title === (back[n] || n)); if (p && !p.missing) out.lead[n] = { page: p.title, desc: p.description || '', file: p.pageimage || null }; else out.lead[n] = { page: null }; }
    await sleep(2000);
  }
  const f = Object.entries(out.lead).filter(([, v]) => v.file && !v.info);
  for (let i = 0; i < f.length; i += 25) { const c = f.slice(i, i + 25), j = await get('commons.wikimedia.org', { action: 'query', titles: c.map(x => 'File:' + x[1].file).join('|'), ...info }); const norm = Object.fromEntries((j.query.normalized || []).map(r => [r.from, r.to]));
    for (const [, v] of c) { const t = 'File:' + v.file, p = j.query.pages.find(x => x.title === (norm[t] || t)); v.info = p?.imageinfo?.[0] || 'none'; } await sleep(2000); }
  for (const n of low) { if (out.find[n]) continue; const j = await get('commons.wikimedia.org', { action: 'query', generator: 'search', gsrsearch: `intitle:"${n}" filetype:bitmap`, gsrnamespace: 6, gsrlimit: 20, ...info }); out.find[n] = (j.query?.pages || []).map(p => [p.title.slice(5), p.imageinfo[0]]); await sleep(2000); }
  fs.writeFileSync(F, JSON.stringify(out)); console.log('leads', Object.values(out.lead).filter(v => v.info?.url).length, 'searched', Object.keys(out.find).length);
})();
