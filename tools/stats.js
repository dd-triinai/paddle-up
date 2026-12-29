// Works out IPL career figures for every player in the game from Cricsheet's open ball-by-ball data.
//   node tools/stats.js <folder with the unzipped ipl_json files, people.csv and names.csv>
// Cricsheet data is published under the Open Data Commons Attribution License (ODC-By).
const fs = require('fs'), path = require('path');
for (const f of ['players', 'photos', 'squads']) require('../public/' + f + '.js');
const dir = process.argv[2], S = {}, seen = {};
const NOT = new Set(['run out', 'retired hurt', 'retired out', 'obstructing the field', 'retired not out']);
let games = 0, last = '';
for (const f of fs.readdirSync(path.join(dir, 'ipl')).filter(f => f.endsWith('.json'))) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'ipl', f))), I = m.info, id = n => I.registry.people[n], day = I.dates[0], yr = day.slice(0, 4);
  games++; if (day > last) last = day;
  const of = n => S[id(n)] ||= { id: id(n), n, m: 0, r: 0, b: 0, o: 0, hs: 0, w: 0, bb: 0, bc: 0, best: [0, 0], six: 0, fifty: 0, hundred: 0, t: {}, first: day, last: day, y: {} };
  for (const t in I.players) for (const n of I.players[t]) { const p = of(n); p.n = n; p.m++; (p.t[t] ||= new Set()).add(yr); if (day < p.first) p.first = day; if (day > p.last) p.last = day; }
  for (const inn of m.innings) {
    if (inn.super_over) continue; const bat = {}, bowl = {};
    for (const o of inn.overs) for (const d of o.deliveries) {
      const x = d.extras || {}, B = bat[d.batter] ||= { r: 0, out: 0 }, W = bowl[d.bowler] ||= { w: 0, r: 0 }, bp = of(d.batter), wp = of(d.bowler);
      B.r += d.runs.batter; bp.r += d.runs.batter; if (!x.wides) bp.b++; if (d.runs.batter === 6 && !d.runs.non_boundary) bp.six++;
      const c = d.runs.batter + (x.wides || 0) + (x.noballs || 0); wp.bc += c; W.r += c; if (!x.wides && !x.noballs) wp.bb++;
      for (const k of d.wickets || []) { if (k.kind !== 'retired hurt' && k.kind !== 'retired not out') of(k.player_out).o++; if (!NOT.has(k.kind)) { wp.w++; W.w++; } }
    }
    for (const n in bat) { const p = of(n), r = bat[n].r; if (r > p.hs) p.hs = r; if (r >= 100) p.hundred++; else if (r >= 50) p.fifty++; }
    for (const n in bowl) { const p = of(n), g = bowl[n]; if (g.w > p.best[0] || (g.w === p.best[0] && g.w && g.r < p.best[1])) p.best = [g.w, g.r]; }
  }
}
// who is who: a full-name match first, then surname and first initial, always checked against the team the player was last with
const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').trim(), rows = f => fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).slice(1).map(l => l.split(','));
const alias = {}; for (const [id, n] of rows('names.csv')) if (n && S[id]) (alias[norm(n)] ||= new Set()).add(id);
for (const id in S) (alias[norm(S[id].n)] ||= new Set()).add(id);
const FIX = fs.existsSync(path.join(__dirname, 'stat-names.js')) ? require('./stat-names.js') : {};
const club = { 'Royal Challengers Bangalore': 2, 'Kings XI Punjab': 7, 'Delhi Daredevils': 6 }; TEAMS.forEach(t => club[t.name] = t.id);
const out = {}, odd = [], none = [];
for (const p of PLAYERS) {
  let c = p.name in FIX ? (FIX[p.name] ? [FIX[p.name]] : []) : [...(alias[norm(p.name)] || [])], how = 'full';
  if (!c.length && !(p.name in FIX)) { how = 'initial'; const w = norm(p.name).split(' '), l = w[w.length - 1]; c = Object.keys(S).filter(i => { const v = norm(S[i].n).split(' '); return v[v.length - 1] === l && v[0][0] === w[0][0]; }); }
  const live = c.filter(i => S[i].last > '2020'); if (live.length) c = live; const s = c.length === 1 && S[c[0]];
  if (!s) { (c.length ? odd : none).push(p.name + (c.length ? ' -> ' + c.map(i => S[i].n + ' ' + i + ' ' + S[i].last).join(' / ') : '')); continue; }
  const lastTeams = Object.entries(s.t).filter(([, y]) => y.has(s.last.slice(0, 4))).map(x => club[x[0]]);
  if (how === 'initial' || s.last < '2024') odd.push(`${p.name} [${p.role} ${p.country}] = ${s.n} ${s.id} ${s.first.slice(0, 4)}-${s.last.slice(0, 4)} last ${lastTeams.map(t => TEAMS[t]?.ab)} (game ${TEAMS[p.was]?.ab}) m${s.m} r${s.r} w${s.w}`);
  out[p.id] = [s.m, s.r, s.b, s.o, s.hs, s.w, s.bb, s.bc, s.best[0], s.best[1]];
}
const used = Object.entries(out).reduce((a, [i, v]) => ((a[v.join()] ||= []).push(PLAYERS[i].name), a), {}); for (const k in used) if (used[k].length > 1 && !k.startsWith('0')) console.log('SAME RECORD', used[k]);
console.log(games, 'matches to', last, '|', Object.keys(out).length, 'of', PLAYERS.length, 'matched\n\nTO CHECK\n' + odd.join('\n') + '\n\nNO IPL RECORD\n' + none.join(', '));
fs.writeFileSync(path.join(__dirname, '../public/stats.js'), `// IPL career figures up to ${last}, worked out by tools/stats.js from Cricsheet (cricsheet.org), ODC-By licence.\n// id: matches, runs, balls faced, times out, highest score, wickets, balls bowled, runs conceded, best wickets, best runs\nglobalThis.STATS = ${JSON.stringify(out).replace(/\],/g, '],\n')};\nglobalThis.STATS_TO = '${last}';\n`);
