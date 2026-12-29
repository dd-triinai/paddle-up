// Swap in the better pictures chosen by hand (each file page names the player).  node tools/pick.js
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms)); require('../public/players.js');
const L = JSON.parse(fs.readFileSync('tools/photos.json')), N = JSON.parse(fs.readFileSync('tools/new.json')), S = JSON.parse(fs.readFileSync('tools/sharp.json'));
const all = [...Object.values(S.f).flat().map(x => x[0]), ...Object.values(N.find).flat().map(x => x[0]), ...Object.values(N.lead).map(v => v.file?.replace(/_/g, ' ')).filter(Boolean)];
const choose = { 'Virat Kohli': 'Virat Kohli portrait', 'Yashasvi Jaiswal': 'Yashasvi Jaiswal 2.', 'Shubman Gill': 'New Zealand v India, 1st Test (November 2026) – 10 (cropped)', 'Rohit Sharma': 'Rohit Sharma during the India vs Australia 4th', 'Ajinkya Rahane': 'Ajinkya Rahane 2016', 'Jake Fraser-McGurk': '20261222 Fraser-McGurk', 'Kane Williamson': 'Kane Williamson in Cricket World Cup 2019', 'KL Rahul': 'LOKESH RAHUL-15573141953 (cropped)', 'Sanju Samson': 'Sanju.Samson', 'Rishabh Pant': 'Rishabh Pant in PMO', 'Axar Patel': 'Axar.Patel', 'Ravindra Jadeja': 'Ravindra Jadeja in 2018', 'Shivam Dube': 'Shivam Dube.', 'Vijay Shankar': 'Vijay Shankar 5', 'Mitchell Marsh': 'Mitchell Marsh century celebration', 'Arshdeep Singh': 'Arshdeep Singh 2022', 'Mohammed Siraj': 'Mohammed Siraj.', 'Mohammed Shami': 'Mohammed Shami (Indian Cricket team training', 'Aiden Markram': 'Aiden Markram (cropped)' };
for (const n of ['Dan Lawrence', 'Shai Hope', 'Suryansh Shedge', 'Jamie Overton', 'Rehan Ahmed', 'Cooper Connolly', 'Brydon Carse', 'Ben Stokes', 'James Coles', 'Auqib Nabi', 'Ishant Sharma', 'Arjun Tendulkar', 'Rasikh Salam', 'Kyle Jamieson', 'Mustafizur Rahman', 'Ben Dwarshuis', 'Jacob Duffy', 'Richard Gleeson', 'Gerald Coetzee', 'Sonny Baker', 'Nahid Rana', 'Shreyas Gopal', 'Ben Duckett']) choose[n] = N.lead[n].file.replace(/_/g, ' ');
const more = fs.existsSync('tools/more.json') ? JSON.parse(fs.readFileSync('tools/more.json')) : {}; Object.assign(choose, more);
const UA = { headers: { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' } }, strip = s => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
(async () => {
  const done = fs.existsSync('tools/picked.json') ? JSON.parse(fs.readFileSync('tools/picked.json')) : {};
  const todo = Object.entries(choose).filter(([n]) => !done[n]).map(([n, t]) => [n, all.find(f => f.startsWith(t)) || t]);
  for (let i = 0; i < todo.length; i += 20) {
    const c = todo.slice(i, i + 20); let j;
    for (let k = 1; k < 7; k++) { try { j = await (await fetch('https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&' + new URLSearchParams({ action: 'query', titles: c.map(x => 'File:' + x[1]).join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', iiurlwidth: 960 }), UA)).json(); break; } catch { await sleep(8000 * k); } }
    for (const [n, t] of c) {
      const p = j?.query.pages.find(x => x.title === 'File:' + t), x = p?.imageinfo?.[0]; if (!x) { console.log('not found:', n, t); continue; }
      const id = PLAYERS.find(q => q.name === n).id, want = x.width > x.height * 1.1 ? 1920 : 960, m = x.thumburl?.split('?')[0];
      const url = x.width <= want || !m ? x.url.split('?')[0] : m.replace(/\/\d+px-/, `/${want}px-`);
      for (let k = 1; k < 6; k++) { const r = await fetch(url, UA); if (r.ok) { fs.writeFileSync('photos-large/' + id, Buffer.from(await r.arrayBuffer())); L[n] = { ...L[n], page: n, file: t, w: x.width, h: x.height, url: m || url, src: x.descriptionurl, by: strip(x.extmetadata.Artist?.value), lic: x.extmetadata.LicenseShortName?.value }; done[n] = id; break; } if (k === 5) console.log(n, r.status); await sleep(6000 * k); }
      await sleep(1200);
    }
    fs.writeFileSync('tools/photos.json', JSON.stringify(L, null, 1)); fs.writeFileSync('tools/picked.json', JSON.stringify(done));
  }
  console.log('picked', Object.keys(done).length);
  if (process.argv[2]) { // one search each for leading players who still have nothing
    const out = {}; for (const p of PLAYERS.filter(p => p.rating >= 78 && !L[p.name]?.url)) { for (let k = 1; k < 5; k++) { try { const j = await (await fetch('https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&' + new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `intitle:"${p.name}" filetype:bitmap`, gsrnamespace: 6, gsrlimit: 12, prop: 'imageinfo', iiprop: 'size|extmetadata', iiextmetadatafilter: 'ImageDescription|LicenseShortName' }), UA)).json(); out[p.name] = (j.query?.pages || []).map(x => [x.title.slice(5), x.imageinfo[0].width, x.imageinfo[0].height, x.imageinfo[0].extmetadata.LicenseShortName?.value, strip(x.imageinfo[0].extmetadata.ImageDescription?.value).slice(0, 90)]); break; } catch { await sleep(7000 * k); } } await sleep(1500); }
    fs.writeFileSync('tools/more-found.json', JSON.stringify(out, null, 1)); console.log('searched', Object.keys(out).length);
  }
})();
