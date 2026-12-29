// Checks for Commons categories named after players who have no lead photo, plus venue categories.
require('../public/players.js'); const fs = require('fs');
const list = JSON.parse(fs.readFileSync('tools/photos.json')), sleep = ms => new Promise(r => setTimeout(r, ms));
const get = async q => { for (let n = 0; n < 4; n++) { const r = await fetch('https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&' + new URLSearchParams(q), { headers: { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' } }), t = await r.text(); try { const j = JSON.parse(t); if (j.query) return j; if (j.batchcomplete) return { query: { pages: [] } }; } catch { /* throttled */ } await sleep(6000 * (n + 1)); } throw Error('throttled'); };
(async () => {
  const miss = PLAYERS.filter(p => !list[p.name]?.file), cats = [];
  for (const sfx of ['', ' (cricketer)']) for (let i = 0; i < miss.length; i += 45) { const j = await get({ action: 'query', titles: miss.slice(i, i + 45).map(p => 'Category:' + p.name + sfx).join('|'), prop: 'categoryinfo' }); for (const p of j.query.pages) if (p.categoryinfo?.files) cats.push(p.title); await sleep(700); }
  console.log(cats.length, 'categories');
  for (const c of [...cats, 'Category:Wankhede Stadium', 'Category:Narendra Modi Stadium', 'Category:Eden Gardens', 'Category:Gavels']) {
    const j = await get({ action: 'query', generator: 'categorymembers', gcmtitle: c, gcmtype: 'file', gcmlimit: 14, prop: 'imageinfo', iiprop: 'size|extmetadata', iiextmetadatafilter: 'LicenseShortName' });
    console.log('==', c); for (const p of j.query.pages) if (p.imageinfo) console.log('  ', p.title.slice(5), p.imageinfo[0].width + 'x' + p.imageinfo[0].height, p.imageinfo[0].extmetadata.LicenseShortName?.value); await sleep(700);
  }
})();
