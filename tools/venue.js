const fs = require('fs');
const want = { v1: 'Narendra modi stadium 2023 Final between India and Australia.jpg', v2: 'India vs pakistan 2023 CWC.jpg', v3: 'Narendra Modi Stadium view from the gallery.jpg', v4: 'Wankhede ICC WCF.jpg', g1: '3D Judges Gavel.jpg', g2: '3D illustration image of a gavel - auction hammer - free to use in your projects 01.jpg', g3: '3D illustration image of a gavel - auction hammer - free to use in your projects 04.jpg', g4: '3D illustration image of a gavel - auction hammer - free to use in your projects 06.jpg' };
(async () => {
  const H = { 'User-Agent': 'cricket-photo-lookup/1.0 (generic script)' };
  const j = await (await fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, titles: Object.values(want).map(x => 'File:' + x).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 1280 }), { headers: H })).json();
  const cr = {};
  for (const [k, t] of Object.entries(want)) { const i = j.query.pages.find(p => p.title === 'File:' + t).imageinfo[0]; cr[k] = { file: t, src: i.descriptionurl, by: i.extmetadata.Artist?.value.replace(/<[^>]*>/g, '').trim(), lic: i.extmetadata.LicenseShortName.value }; const r = await fetch(i.thumburl || i.url, { headers: H }); if (r.ok) fs.writeFileSync('venue-raw/' + k, Buffer.from(await r.arrayBuffer())); else console.log(k, r.status); await new Promise(r => setTimeout(r, 500)); }
  fs.writeFileSync('tools/venue.json', JSON.stringify(cr, null, 1)); console.log(cr);
})();
