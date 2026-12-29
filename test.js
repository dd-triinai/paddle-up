// Plays whole auctions on a fake clock and checks the rules held.   node test.js [mega|mini] [0 short|1 full]
for (const f of ['players', 'photos', 'squads', 'stats', 'hands', 'engine']) require('./public/' + f + '.js');
const assert = require('assert'), [, , only, part] = process.argv;
for (const kind of ['mega', 'mini']) if (!only || only === kind) for (const full of part ? [+part] : [0, 1]) for (const n of [4, 6, 8, 10]) for (const lv of [0, 1, 2]) {
  let now = 0, asked = 0;
  const S = E.Host.fresh({ seed: 'z' + kind + full + n + lv, kind, full, lv, teams: TEAMS.slice(0, n).map(t => t.id) }, [{ cid: 'me', n: 'Me', t: 0 }]);
  const h = new E.Host(S, () => {}, () => now); h.start();
  for (const q of TEAMS) assert.strictEqual(E.unready(S.cfg, q.id, E.autoPick(S.cfg, q.id)), '', q.ab);
  if (kind === 'mini') { h.prep(0, [], true); assert(!S.ok.length, 'an over-full squad was accepted'); }
  h.prep(0, E.autoPick(S.cfg, 0), true); let size = 0, wasRt = '';
  while (S.phase !== 'end') {
    now += 100; h.tick(); assert(now < 1e8, 'auction never ends');
    if (S.phase === 'xi') {
      const q = E.derive(S).sq[0], a = E.autoSide(q); assert.strictEqual(E.sideBad(q, a), ''); assert(E.sideBad(q, { ...a, xi: a.xi.slice(1) }));
      h.side(0, { ...a, c: -5 }, true); assert(!S.ok.length, 'a side without a captain was accepted'); h.side(0, a, true); assert(S.ok.includes(0));
    }
    const D = S.phase === 'prep' ? null : E.derive(S);
    if (S.phase === 'lot' && S.w !== 0) { // a simple human who bids up to a fair price
      const p = D.lot.p, a = E.nextBid(S, p);
      if (a <= E.worth(p.rating) && Math.random() < .1) h.bid(0, a, S.res.length); else if (a > E.worth(p.rating)) h.pass(0, S.res.length);
    }
    if (S.phase === 'rtm') { const k = S.res.length + '/' + S.rt.s; if (k !== wasRt) { wasRt = k; asked++; }
      if ((S.rt.s === 2 ? S.w : S.rt.t) === 0 && Math.random() < .05) h.rtm(0, S.res.length, S.rt.s, S.rt.s === 2 ? S.b + 20 : Math.random() < .5 ? 0 : -1); }
    size = Math.max(size, JSON.stringify({ ...S, res: E.pack(S.res) }).length); assert(size < 3800, 'state too big: ' + size);
  }
  assert.deepStrictEqual(E.unpack(E.pack(S.res)), S.res);
  const D = E.derive(S), own = new Set(); let few = 0;
  for (const q of Object.values(D.sq)) {
    assert(q.purse >= 0 && q.os <= D.f.os && q.list.length <= D.f.hi && q.rtm >= 0);
    if (kind === 'mega') assert(q.held <= 6 && q.unc <= 2 && q.held - q.unc <= 5);
    if (q.list.length < D.f.lo) { few++; assert(q.t === 0, 'a rival is short: ' + TEAMS[q.t].ab + ' ' + q.list.length); }
    for (const x of q.list) { assert(!own.has(x.p.id), 'player in two squads'); own.add(x.p.id); }
  }
  const s = E.season(S), top = S.res.reduce((a, r) => r[2] > a[2] ? r : a, [0, 0, 0]);
  console.log(`${kind} full ${full} teams ${n} level ${lv}: ${S.res.length} lots, ${S.res.filter(r => r[1] >= 0).length} sold, ${(now / 60000).toFixed(0)} min, rtm steps ${asked} won ${S.res.filter(r => r[3]).length}, state ${size}, top ${PLAYERS[top[0]].name} ${E.money(top[2])}, squads ${Object.values(D.sq).map(q => q.list.length)}, purse ${Object.values(D.sq).map(q => (q.purse / 100).toFixed(0))}, str ${s.table.map(r => r.str)}`);
}
console.log('ok');
