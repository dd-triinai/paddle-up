// Fetch the largest sensible version of every photo we already use.  node tools/get-large.js
const fs = require('fs'), L = JSON.parse(fs.readFileSync('tools/photos.json')), sleep = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now();
require('../public/players.js'); fs.mkdirSync('photos-large', { recursive: true });
(async () => {
  let ok = 0, bad = [];
  for (const p of PLAYERS) {
    const x = L[p.name], out = 'photos-large/' + p.id; if (!x?.url || fs.existsSync(out)) continue;
    if (Date.now() - t0 > 420e3) { bad.push('time'); break; }
    x.url = x.url.split('?')[0]; const want = x.w > x.h * 1.1 ? 1920 : 960, m = x.url.match(/^(.*)\/thumb(\/.*)\/\d+px-[^/]*$/);
    const url = !m ? x.url : x.w > want ? x.url.replace(/\/\d+px-/, `/${want}px-`) : m[1].replace('thumb.wikimedia', 'upload.wikimedia') + m[2];
    const r = await fetch(url, { headers: { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' } });
    if (r.ok) { fs.writeFileSync(out, Buffer.from(await r.arrayBuffer())); ok++; } else { bad.push(p.name + ' ' + r.status); if (r.status === 429) await sleep(15000); }
    await sleep(1800);
  }
  console.log('saved', ok, 'total', fs.readdirSync('photos-large').length, bad.join(', '));
})();
