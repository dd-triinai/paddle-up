// Auction rules, rival bidding and the season simulation. No DOM in here.
// One page (the host) runs Host; its state S is plain JSON that every page can render,
// and any page can take over from.  All money is in lakhs (100 lakh = 1 crore).
{
// mega: squads are torn up, each side keeps a few and everyone else is auctioned. mini: squads stay, and only released and new players are sold.
const XI = { size: 11, os: 4, min: { BAT: 3, WK: 1, AR: 2, BOWL: 3 } };
const FULL = { lo: 18, hi: 25, os: 8, min: { BAT: 4, WK: 2, AR: 3, BOWL: 6 } };
const SHORT = { lo: 11, hi: 11, os: 4, min: XI.min };
const format = c => c.kind === 'mini' ? { ...FULL, purse: 13000 } : c.full ? { ...FULL, purse: 12000 } : { ...SHORT, purse: 12000 };
const SLAB = [1800, 1400, 1100, 1800, 1400], UNCAPPED = 400, KEEP = { all: 6, capped: 5, unc: 2 }; // retention prices, highest-rated player first
const FEE = 1800; // in a mini auction an overseas player is paid at most this; the rest of the bid goes to the BCCI
const RESERVE = 30; // kept back for every slot still to fill
const T = { prep: 150000, xi: 120000, open: 9000, bid: 6000, sold: 3000, ask: 11000, fastOpen: 500, fastBid: 350, fastSold: 450 };

const hash = (...a) => { // deterministic 0..1
  let h = 2166136261;
  for (const c of a.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const worth = r => 30 + Math.max(0, r - 66) ** 2 * 2.35;
const step = b => b < 100 ? 5 : b < 200 ? 10 : b < 500 ? 20 : 25;
const nextBid = (S, p) => S.w < 0 ? p.base : S.b + step(S.b);
const money = l => l >= 100 ? '₹' + +(l / 100).toFixed(2) + ' Cr' : '₹' + l + ' L';

// ---------- before the auction: retentions (mega) or releases (mini) ----------
const club = (cfg, t) => SQUADS[t].filter(x => cfg.kind === 'mega' || !x.gone);
function checkPick(cfg, t, ids) { // '' when the list is allowed, else why not
  const own = club(cfg, t), ps = ids.map(id => own.find(x => x.p.id === id)?.p);
  if (ps.includes(undefined) || new Set(ids).size !== ids.length) return 'Those players are not yours';
  if (cfg.kind === 'mini') return own.length - ids.length < 11 ? 'Keep at least 11 players' : '';
  const unc = ps.filter(p => p.unc).length, os = ps.filter(p => p.os).length;
  return ps.length > KEEP.all ? 'You can keep 6 players at most' : ps.length - unc > KEEP.capped ? 'You can keep 5 capped players at most' : unc > KEEP.unc ? 'You can keep 2 uncapped players at most' : os > format(cfg).os ? 'Too many overseas players' : '';
}
function autoPick(cfg, t) { // what a computer-run franchise does: its real releases, or its best few retentions
  const own = club(cfg, t);
  if (cfg.kind === 'mini') return own.filter(x => x.left).map(x => x.p.id);
  const by = own.map(x => x.p).sort((a, b) => b.rating - a.rating || a.id - b.id), want = 2 + Math.round(hash(cfg.seed, 'keep', t) * 2), out = [];
  for (const p of by) if (!p.unc && p.rating >= 84 && out.length < want && (!p.os || out.filter(x => x.os).length < 2)) out.push(p);
  return [...out, ...by.filter(p => p.unc && p.rating >= 80).slice(0, KEEP.unc)].map(p => p.id);
}
function retained(cfg, t, ids) { // [{p, price}] held before the first lot
  const own = club(cfg, t);
  if (cfg.kind === 'mini') return own.filter(x => !ids.includes(x.p.id)).map(x => ({ p: x.p, price: x.price, kept: 1 }));
  let i = 0; return ids.map(id => PLAYERS[id]).sort((a, b) => b.rating - a.rating || a.id - b.id).map(p => ({ p, price: p.unc ? UNCAPPED : SLAB[i++], kept: 1 }));
}
function unready(cfg, t, ids) { // '' when the squad left over can legally go into the auction, else what is wrong
  const bad = checkPick(cfg, t, ids); if (bad) return bad;
  const f = format(cfg), k = retained(cfg, t, ids), n = { BAT: 0, WK: 0, AR: 0, BOWL: 0 }; k.forEach(x => n[x.p.role]++);
  const purse = f.purse - (cfg.kind === 'mini' ? OTHER[t] || 0 : 0) - k.reduce((a, x) => a + x.price, 0), os = k.filter(x => x.p.os).length;
  const gaps = Object.entries(f.min).reduce((a, [r, m]) => a + Math.max(0, m - n[r]), 0);
  if (k.length > f.hi) return 'Release ' + (k.length - f.hi) + ' more: a squad has 25 players at most';
  if (os > f.os) return 'Release ' + (os - f.os) + ' more overseas: 8 is the limit';
  if (purse < 0) return 'You are ' + money(-purse) + ' over the salary cap, so release more players';
  if (purse < RESERVE * Math.max(gaps, f.lo - k.length)) return 'That leaves too little money to fill the squad';
  if (gaps > f.hi - k.length) return 'Those players leave no room for a full side. Mix the roles more';
  return '';
}
const pickOf = (S, t) => S.pick?.[t] || autoPick(S.cfg, t);

let memoO = {};
function order(S) { // the running order of lots
  const cfg = S.cfg, key = [cfg.seed, cfg.kind, cfg.full, cfg.teams, JSON.stringify(S.pick || {})].join('/');
  if (memoO.key === key) return memoO.val;
  const f = format(cfg), mega = cfg.kind === 'mega', held = new Set(); let gap = 0;
  for (const t of mega ? cfg.teams : TEAMS.map(x => x.id)) {
    const k = retained(cfg, t, pickOf(S, t)); k.forEach(x => held.add(x.p.id));
    if (cfg.teams.includes(t)) gap += Math.max(mega ? 0 : 2, f.lo - k.length);
  }
  const pool = PLAYERS.filter(p => !held.has(p.id) && (mega || !AWAY.has(p.id))), pick = {};
  const want = cfg.full ? pool.length : Math.min(pool.length, Math.max(mega ? 0 : 40, Math.ceil(gap * 1.5)));
  for (const k of ['BAT', 'WK', 'AR', 'PACE', 'SPIN']) {
    const all = pool.filter(p => p.kind === k);
    let n = Math.ceil(all.length * want / pool.length);
    if (k === 'WK' && mega) n = Math.max(n, Math.min(all.length, cfg.teams.length + 2));
    pick[k] = all.map(p => [p, p.rating + hash(cfg.seed, 'pick', p.id) * 8 + (p.photo ? 5 : 0)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  }
  const mix = (arr, tag) => [...arr].sort((a, b) => hash(cfg.seed, tag, a.id) - hash(cfg.seed, tag, b.id)), chosen = Object.values(pick).flat(), out = [];
  const marquee = mega ? [...chosen].sort((a, b) => b.rating - a.rating || a.id - b.id).slice(0, 12) : [];
  mix(marquee, 'm').forEach((p, i) => out.push({ p, set: 'Marquee set ' + (i < 6 ? 1 : 2) }));
  const names = { BAT: 'batters', AR: 'all-rounders', WK: 'wicketkeepers', PACE: 'fast bowlers', SPIN: 'spinners' }, left = {};
  for (const u of [false, true]) for (const k in names) left[(u ? 'Uncapped ' : 'Capped ') + names[k]] = mix(pick[k].filter(p => p.unc === u && !marquee.includes(p)), 's');
  for (let i = 1; Object.values(left).some(a => a.length); i++) for (const k in left) for (const p of left[k].splice(0, 6)) out.push({ p, set: k + ', set ' + i });
  const cut = Math.max(12, Math.min(116, Math.round(out.length * 0.65))); // as in 2025: sets first, then a faster round
  out.forEach((x, i) => { if (i >= cut) { x.set = 'Accelerated round'; x.quick = 1; } });
  // names the franchises ask for at the very end, so a short list never leaves a side without a legal squad
  out.spare = ['BAT', 'WK', 'AR', 'PACE', 'SPIN'].flatMap(k => pool.filter(p => p.kind === k && !p.os && !chosen.includes(p)).sort((a, b) => b.rating - a.rating || a.id - b.id).filter((p, i) => i < 2 || p.base === RESERVE).slice(0, 5)).map(p => ({ p, set: 'Added at the teams’ request', quick: 1 }));
  memoO = { key, val: out };
  return out;
}

let memoD = {};
function derive(S) { // squads, purses and the current lot, all worked out from the results list
  const ord = order(S);
  if (memoD.ord === ord && memoD.res === S.res) return memoD.val;
  const f = format(S.cfg), sq = {}, mega = S.cfg.kind === 'mega';
  for (const t of S.cfg.teams) {
    const q = sq[t] = { t, purse: f.purse - (mega ? 0 : OTHER[t] || 0), list: [], os: 0, n: { BAT: 0, WK: 0, AR: 0, BOWL: 0 }, held: 0, unc: 0, rtm: 0 };
    for (const x of retained(S.cfg, t, pickOf(S, t))) { q.purse -= x.price; q.list.push(x); q.os += x.p.os; q.n[x.p.role]++; q.held++; q.unc += x.p.unc; }
    if (mega) q.rtm = KEEP.all - q.held;
  }
  const unsold = [];
  S.res.forEach(([id, t, price, r], i) => {
    const p = PLAYERS[id], q = sq[t];
    if (q) { q.purse -= price; q.list.push({ p, price, rtm: r }); q.os += p.os; q.n[p.role]++; if (r) { q.rtm--; q.held++; q.unc += p.unc; } } else if (i < ord.length) unsold.push(p);
  });
  const ranked = [...unsold].sort((a, b) => b.rating - a.rating || a.id - b.id), again = ranked.slice(0, S.cfg.teams.length * 2);
  again.push(...ranked.filter(p => !p.os && !again.includes(p)).slice(0, S.cfg.teams.length * 2)); // enough Indian players for every side to fill up
  const lots = S.res.length < ord.length ? ord : [...ord, ...again.map(p => ({ p, set: 'Unsold players, second call', quick: 1 })), ...ord.spare];
  const val = { f, sq, ord, lots, mega, lot: lots[S.res.length] || null, last: S.res.length ? PLAYERS[S.res[S.res.length - 1][0]] : null };
  memoD = { ord, res: S.res, val };
  return val;
}
const needs = (f, q) => Object.entries(f.min).map(([r, m]) => [r, Math.max(0, m - q.n[r])]).filter(x => x[1]);
const maxBid = (f, q) => q.purse - RESERVE * Math.max(0, f.lo - q.list.length - 1);
const ROLE = { BAT: 'batter', WK: 'wicketkeeper', AR: 'all-rounder', BOWL: 'bowler' };
function block(f, q, p, amt) { // '' when the team may bid, else the reason it may not
  const open = f.hi - q.list.length;
  if (open <= 0) return 'Your squad is full';
  if (p.os && q.os >= f.os) return 'You already have ' + f.os + ' overseas players';
  const nd = needs(f, q), after = nd.reduce((s, [r, n]) => s + n - (r === p.role ? 1 : 0), 0);
  if (after > open - 1) return 'Your last spots are reserved: you still need a ' + nd.map(x => ROLE[x[0]]).join(' and a ');
  if (amt > maxBid(f, q)) return 'Not enough purse left to bid ' + money(amt);
  return '';
}
function canMatch(D, t, p, amt) { // may this team use a Right to Match card on its former player?
  const q = D.sq[t]; if (!D.mega || !q || p.was !== t || q.rtm < 1) return false;
  return (p.unc ? q.unc < KEEP.unc : q.held - q.unc < KEEP.capped) && !block(D.f, q, p, amt);
}

function limit(S, D, t, p) { // the most a rival will pay
  const { f, sq } = D, q = sq[t], n = q.list.length, target = Math.min(f.hi, Math.max(f.lo, n) + (f.hi > f.lo ? 1 + Math.floor(hash(S.cfg.seed, 'size', t) * 3) : 0)), open = Math.max(1, target - n);
  const need = (needs(f, q).find(x => x[0] === p.role) || [0, 0])[1], better = q.list.filter(x => x.p.role === p.role && x.p.rating >= p.rating).length;
  let v = worth(p.rating) * (0.72 + 0.56 * hash(S.cfg.seed, 'v', t, p.id)) * [0.8, 1, 1.18][S.cfg.lv];
  v *= need ? 1.15 : better <= XI.min[p.role] ? 1 : better <= XI.min[p.role] + 2 ? 0.6 : 0.3;
  if (p.was === t && D.mega) v *= 1.1;
  const par = D.mega ? f.purse / (f.hi > f.lo ? 26 : 14) : 480, have = q.purse / open;
  v *= Math.min(2.1, Math.max(0.5, have / par));
  const all = Object.values(sq), roleNeed = all.reduce((s, x) => s + Math.max(0, f.min[p.role] - x.n[p.role]), 0);
  const scarce = need && D.lots.slice(S.res.length).filter(x => x.p.role === p.role).length < roleNeed * 1.5 + 2;
  const lotsLeft = D.lots.length - S.res.length, short = all.reduce((s, x) => s + Math.max(0, f.lo - x.list.length), 0);
  if (n < f.lo && (scarce || S.res.length >= D.ord.length || lotsLeft < short * 1.7)) v = Math.max(v, p.base * (1.2 + hash(S.cfg.seed, 'd', t, p.id)));
  return Math.min(v, maxBid(f, q), q.purse * (open > 3 ? 0.42 : 0.8));
}

class Host {
  constructor(S, onChange, now = Date.now) {
    this.S = S; this.change = onChange; this.now = now; this.end = now() + (S.left || 0); this.aiAt = this.wake(800);
  }
  static fresh(cfg, seats) {
    return { v: 1, e: 0, seq: 0, phase: 'lobby', cfg, seats, pick: {}, ok: [], xi: {}, rt: null, res: [], b: 0, w: -1, hist: [], out: [], left: 0, dur: 1, paused: false };
  }
  push() { this.S.seq++; this.S.left = Math.max(0, this.S.paused ? this.S.left : this.end - this.now()); this.change(this.S); }
  get pace() { return this.S.cfg.quick ? 0.6 : 1; }
  wake(ms) { const r = this.S.rt; return r && this.human(r.s === 2 ? this.S.w : r.t) ? Infinity : this.now() + ms; }
  human(t) { return this.S.seats.some(s => s.t === t && !s.ai); }
  setTimer(ms) { ms *= this.pace; this.end = this.now() + ms; this.S.dur = ms; }
  start() { // teams first settle who they keep or release
    const S = this.S, n = S.seats.filter(s => !s.ai).length; Object.assign(S, { res: [], pick: {}, ok: [], xi: {}, rt: null, phase: 'prep', b: 0, w: -1, hist: [], out: [] });
    this.S.dur = n > 1 ? T.prep : 36e5; this.end = this.now() + this.S.dur; this.push();
  }
  prep(t, ids, ok) { // a manager's list so far; ok = finished
    const S = this.S; if (S.phase !== 'prep' || S.ok.includes(t) || !S.cfg.teams.includes(t) || !Array.isArray(ids)) return;
    ids = ids.slice(0, 40).map(Number); if (ok ? unready(S.cfg, t, ids) : checkPick(S.cfg, t, ids)) return;
    if (!ok && String(S.pick[t]) === String(ids)) return;
    S.pick = { ...S.pick, [t]: ids }; if (ok) S.ok = [...S.ok, t];
    this.push();
  }
  side(t, s, ok) { // a manager's playing side so far; ok = finished
    const S = this.S; if (S.phase !== 'xi' || S.ok.includes(t) || !s || !Array.isArray(s.xi)) return;
    s = { xi: s.xi.slice(0, 11).map(Number), c: Number(s.c), i: Number(s.i) }; const q = derive(S).sq[t], bad = q ? sideBad(q, s) : 'x';
    if (bad) return; S.xi = { ...S.xi, [t]: s }; if (ok) S.ok = [...S.ok, t]; this.push();
  }
  get fast() { // nobody human can or wants to bid on this lot
    const S = this.S, D = derive(S);
    if (!D.lot || S.phase === 'prep') return !D.lot;
    return !S.seats.some(s => !s.ai && !S.out.includes(s.t) && (s.t === S.w || !block(D.f, D.sq[s.t], D.lot.p, nextBid(S, D.lot.p))));
  }
  openLot() {
    const S = this.S; Object.assign(S, { b: 0, w: -1, hist: [], out: [] });
    const D = derive(S), done = !D.lot || Object.values(D.sq).every(q => q.list.length >= D.f.hi);
    if (done) { // people name their side before the season starts
      const men = S.seats.filter(s => !s.ai && s.t >= 0); Object.assign(S, { ok: [], xi: {} });
      if (!men.length) { S.phase = 'end'; S.left = 0; return this.push(); }
      S.phase = 'xi'; S.dur = men.length > 1 ? T.xi : 36e5; this.end = this.now() + S.dur; return this.push();
    }
    S.phase = 'lot';
    const fast = this.fast;
    this.setTimer(fast ? T.fastOpen : T.open * (D.lot.quick ? 0.7 : 1)); this.aiAt = this.now() + (fast ? 60 : 1500 + Math.random() * 1800) * this.pace;
    this.push();
  }
  bid(t, amt, k) {
    const S = this.S; amt = Math.round(+amt);
    if (S.phase !== 'lot' || S.paused || k !== S.res.length || t === S.w) return false;
    const D = derive(S), min = nextBid(S, D.lot.p);
    if (!(amt >= min) || !D.sq[t] || block(D.f, D.sq[t], D.lot.p, amt)) return false;
    S.b = amt; S.w = t; S.hist = [...S.hist, [t, amt]].slice(-6); S.out = S.out.filter(x => x !== t);
    const fast = this.fast;
    this.setTimer(fast ? T.fastBid : T.bid * (D.lot.quick ? 0.75 : 1));
    this.aiAt = this.now() + this.pace * (fast ? 50 : Math.random() < 0.2 ? 3000 + Math.random() * 2300 : 700 + Math.random() * 1500);
    this.push(); return true;
  }
  pass(t, k) {
    const S = this.S;
    if (S.phase !== 'lot' || k !== S.res.length || S.out.includes(t) || t === S.w) return;
    S.out = [...S.out, t];
    if (this.fast) { this.setTimer(T.fastOpen); this.aiAt = this.now() + 50; }
    this.push();
  }
  rtm(t, k, s, a) { // an answer in the Right to Match exchange; a < 0 = no
    const S = this.S, r = S.rt; if (S.phase !== 'rtm' || S.paused || !r || k !== S.res.length || s !== r.s) return;
    const D = derive(S), p = D.lot.p; a = Math.round(+a);
    if (r.s === 1 && t === r.t) { if (a < 0) return this.hammer(S.w, S.b); S.rt = { ...r, s: 2 }; this.ask(S.w); }
    else if (r.s === 2 && t === S.w) {
      if (!(a > S.b)) return this.hammer(r.t, S.b, 1);
      if (a < S.b + step(S.b) || block(D.f, D.sq[t], p, a)) return;
      S.b = a; S.hist = [...S.hist, [t, a]].slice(-6);
      if (!canMatch(D, r.t, p, a)) return this.hammer(S.w, a);
      S.rt = { ...r, s: 3 }; this.ask(r.t);
    } else if (r.s === 3 && t === r.t) this.hammer(...(a < 0 ? [S.w, S.b] : [r.t, S.b, 1]));
  }
  ask(t) { // give one team time to answer
    const me = this.human(t), any = this.S.seats.some(s => !s.ai && [this.S.w, this.S.rt.t].includes(s.t));
    this.setTimer(me ? T.ask : any ? 2600 : this.wasFast ? 300 : 1500); this.aiAt = me ? Infinity : this.end - 50; this.push();
  }
  answer() { // computer-run teams in the exchange, and anyone who let the clock run out
    const S = this.S, r = S.rt, D = derive(S), p = D.lot.p, t = r.s === 2 ? S.w : r.t, k = S.res.length;
    if (this.human(t)) return this.rtm(t, k, r.s, -1);
    const top = limit(S, D, t, p);
    if (r.s !== 2) return this.rtm(t, k, r.s, top * (r.s === 1 ? 1.1 : 1.2) >= S.b ? 0 : -1);
    let a = S.b; while (a + step(a) <= Math.min(top * 1.15, maxBid(D.f, D.sq[t]))) a += step(a);
    this.rtm(t, k, 2, a > S.b ? a : -1);
  }
  hammer(t, amt, viaRtm) {
    const S = this.S, id = derive(S).lot.p.id;
    S.w = t; S.b = amt; S.rt = null; S.res = [...S.res, viaRtm ? [id, t, amt, 1] : [id, t, amt]]; S.phase = 'sold';
    this.setTimer(this.wasFast ? T.fastSold : t < 0 ? 1800 : T.sold); this.push();
  }
  pause(on) {
    const S = this.S; if (S.paused === on) return;
    if (on) { S.left = Math.max(0, this.end - this.now()); S.paused = true; }
    else { S.paused = false; this.end = this.now() + S.left; this.aiAt = this.wake(900); }
    this.push();
  }
  rival() {
    const S = this.S, D = derive(S), p = D.lot.p, amt = nextBid(S, p);
    const keen = S.cfg.teams.filter(t => t !== S.w && !this.human(t) && !block(D.f, D.sq[t], p, amt)).map(t => [t, limit(S, D, t, p)]).filter(x => x[1] >= amt);
    if (!keen.length) { this.aiAt = Infinity; return; }
    const [t, top] = keen[Math.floor(Math.random() * keen.length)];
    let a = amt;
    if (top > a * 1.8 && Math.random() < 0.6) for (let i = 0; i < 4; i++) a += step(a); // an early jump bid
    if (!this.bid(t, a, S.res.length)) this.bid(t, amt, S.res.length);
  }
  tick() {
    const S = this.S, now = this.now();
    if (S.paused || S.phase === 'lobby' || S.phase === 'end') return;
    if (S.phase === 'prep') {
      const men = S.seats.filter(s => !s.ai && s.t >= 0);
      if (now >= this.end || (men.length && men.every(s => S.ok.includes(s.t)))) {
        S.pick = Object.fromEntries(Object.entries(S.pick).filter(([t, ids]) => !unready(S.cfg, +t, ids))); // out of time with an illegal list: use the suggested one
        this.openLot();
      }
    } else if (S.phase === 'xi') {
      const men = S.seats.filter(s => !s.ai && s.t >= 0);
      if (now >= this.end || men.every(s => S.ok.includes(s.t))) { S.phase = 'end'; S.left = 0; this.push(); }
    } else if (S.phase === 'rtm') { if (now >= Math.min(this.end, this.aiAt)) this.answer(); }
    else if (S.phase === 'lot') {
      if (now >= this.end) {
        const D = derive(S), p = D.lot.p;
        this.wasFast = this.fast;
        if (S.w >= 0 && p.was !== S.w && canMatch(D, p.was, p, S.b)) { S.phase = 'rtm'; S.rt = { t: p.was, s: 1 }; this.ask(p.was); }
        else this.hammer(S.w, S.b);
      } else if (now >= this.aiAt) this.rival();
    } else if (now >= this.end) this.openLot();
  }
}

// ---------- after the auction: the playing side ----------
function bestXI(q) { // the highest-rated legal eleven
  const f = XI;
  const left = { ...f.min }; let need = Object.values(left).reduce((a, b) => a + b), xi = [], os = 0;
  for (const x of [...q.list].sort((a, b) => b.p.rating - a.p.rating)) {
    if (xi.length >= f.size || (x.p.os && os >= f.os)) continue;
    if (left[x.p.role] > 0) { left[x.p.role]--; need--; } else if (f.size - xi.length <= need) continue;
    xi.push(x); os += x.p.os;
  }
  return xi.map(x => x.p.id);
}
const caps = id => globalThis.STATS?.[id]?.[0] || 0; // IPL matches played
const canSub = (xi, p) => !p.os || xi.filter(id => PLAYERS[id].os).length < XI.os; // an overseas impact player only if the eleven has three or fewer
function autoSide(q, xi = bestXI(q)) {
  const rest = q.list.map(x => x.p).filter(p => !xi.includes(p.id) && canSub(xi, p)).sort((a, b) => b.rating - a.rating || a.id - b.id);
  return { xi, c: [...xi].sort((a, b) => caps(b) - caps(a) || a - b)[0] ?? -1, i: rest[0]?.id ?? -1 };
}
function sideBad(q, s) { // '' when the side may take the field, else what is wrong
  const own = new Set(q.list.map(x => x.p.id)), xi = s?.xi || [], ps = xi.map(id => PLAYERS[id]), best = bestXI(q);
  if (new Set(xi).size !== xi.length || xi.some(id => !own.has(id))) return 'Those players are not yours';
  if (ps.filter(p => p.os).length > XI.os) return 'Only 4 overseas players can start';
  if (xi.length > XI.size) return 'Only 11 players can start';
  if (xi.length < best.length) return 'Pick ' + (best.length - xi.length) + ' more';
  const n = l => r => l.filter(id => PLAYERS[id].role === r).length, mine = n(xi), top = n(best);
  for (const r in XI.min) if (mine(r) < Math.min(XI.min[r], top(r))) return 'You need at least ' + XI.min[r] + ' ' + ROLE[r] + (XI.min[r] > 1 ? 's' : '');
  if (xi.length && !xi.includes(s.c)) return 'Choose a captain from your eleven';
  if (s.i >= 0 && (!own.has(s.i) || xi.includes(s.i))) return 'The impact player must come from the bench';
  if (s.i >= 0 && !canSub(xi, PLAYERS[s.i])) return 'With 4 overseas starters, the impact player must be Indian';
  return '';
}
function rate(s) { // how strong a side is: its players, plus small gains for a well-built one
  const ps = s.xi.map(id => PLAYERS[id]), im = PLAYERS[s.i], bat = ps.filter(p => p.role !== 'BOWL'), bowl = ps.filter(p => p.role === 'BOWL' || p.role === 'AR');
  const base = (ps.reduce((a, p) => a + p.rating, 0) + (XI.size - ps.length) * 55 + (im ? im.rating : 60) * 0.5) / (XI.size + 0.5);
  const gain = { captain: Math.min(1, caps(s.c) / 150) * 0.5, hands: Math.min(3, bat.filter(p => p.hand === 'L').length, bat.filter(p => p.hand === 'R').length) / 3 * 0.4, bowling: bowl.length >= 6 && bowl.some(p => p.kind === 'SPIN' || /spin/i.test(p.arm || '')) ? 0.4 : 0 };
  return { base, gain, all: +(base + gain.captain + gain.hands + gain.bowling).toFixed(1) };
}
const sideOf = (S, D, t) => { const s = S.xi?.[t]; return s && !sideBad(D.sq[t], s) ? s : autoSide(D.sq[t]); };
function season(S) { // same seed and squads give every page the same season
  const D = derive(S), str = {}, row = {}; let g = 0;
  for (const t of S.cfg.teams) { str[t] = rate(sideOf(S, D, t)).all; row[t] = { t, str: str[t], w: 0, l: 0, nrr: 0 }; }
  const play = (a, b) => {
    const pr = 1 / (1 + Math.exp((str[b] - str[a]) / 4)), r = hash(S.cfg.seed, 'game', ++g, S.res.length), m = Math.abs(pr - r) * 1.6;
    const [w, l] = r < pr ? [a, b] : [b, a]; return { w, l, m };
  };
  const ts = S.cfg.teams;
  for (let leg = 0; leg < 2; leg++) ts.forEach((a, i) => ts.slice(i + 1).forEach(b => {
    const r = play(a, b); row[r.w].w++; row[r.l].l++; row[r.w].nrr += r.m; row[r.l].nrr -= r.m;
  }));
  const table = Object.values(row).sort((a, b) => b.w - a.w || b.nrr - a.nrr);
  for (const r of table) r.nrr /= r.w + r.l;
  const s = table.map(r => r.t), games = [], ko = (n, a, b) => { const r = play(a, b); games.push({ n, ...r }); return r; };
  const q1 = ko('Qualifier 1', s[0], s[1]), el = ko('Eliminator', s[2], s[3]), q2 = ko('Qualifier 2', q1.l, el.w), fin = ko('Final', q1.w, q2.w);
  return { table, games, champ: fin.w, runner: fin.l };
}
// Results travel between pages as six characters each, so a 200-lot auction still fits in a room.
const pack = res => res.map(([id, t, a, r]) => id.toString(36).padStart(2, '0') + (t < 0 ? '-' : (t + (r ? 10 : 0)).toString(36)) + a.toString(36).padStart(3, '0')).join('');
const unpack = s => (String(s).match(/.{6}/g) || []).map(x => { const c = x[2] === '-' ? -1 : parseInt(x[2], 36), r = c > 9; return [parseInt(x.slice(0, 2), 36), r ? c - 10 : c, parseInt(x.slice(3), 36), ...(r ? [1] : [])]; });
globalThis.E = { T, KEEP, SLAB, UNCAPPED, FEE, format, hash, worth, step, nextBid, money, club, checkPick, unready, autoPick, retained, pickOf, order, derive, needs, maxBid, block, canMatch, limit, Host, XI, bestXI, autoSide, sideBad, canSub, rate, sideOf, season, ROLE, pack, unpack };
}
