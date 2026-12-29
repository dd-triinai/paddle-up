// Downloads each player's photo listed in photos.json into public/photos/<id>.jpg|png
require('../public/players.js'); const fs = require('fs');
const list = JSON.parse(fs.readFileSync('tools/photos.json')), sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync('photos-raw', { recursive: true });
(async () => {
  const jobs = PLAYERS.filter(p => list[p.name]?.url); let ok = 0, bytes = 0; const bad = [];
  const worker = async () => { for (let p; p = jobs.shift();) {
    const f = 'photos-raw/' + p.id; if (fs.existsSync(f)) { ok++; continue; }
    for (let n = 0; n < 4; n++) {
      const r = await fetch(list[p.name].url, { headers: { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' } });
      if (r.ok && /^image\/(jpeg|png)/.test(r.headers.get('content-type'))) { const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(f, b); ok++; bytes += b.length; break; }
      if (n === 3) bad.push(p.name + ' ' + r.status); await sleep(3000 * (n + 1));
    } await sleep(250);
  } };
  await Promise.all([worker(), worker()]); console.log('have', ok, 'MB', (bytes / 1e6).toFixed(1), 'failed', bad.join(', '));
})();
