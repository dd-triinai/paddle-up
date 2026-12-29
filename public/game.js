// Screens, controls, and who is in charge of a room.
{
const $ = id => document.getElementById(id), app = $('app');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const css = t => `--bg:${t.bg};--fg:${t.fg}`, tag = t => `<span class="tag" style="${css(t)}">${t.ab}</span>`;
const KIND = { BAT: 'Batter', WK: 'Wicketkeeper', AR: 'All-rounder', PACE: 'Fast bowler', SPIN: 'Spinner' };
const LAND = { IND: 'India', AUS: 'Australia', ENG: 'England', SA: 'South Africa', NZ: 'New Zealand', WI: 'West Indies', AFG: 'Afghanistan', SL: 'Sri Lanka', BAN: 'Bangladesh', ZIM: 'Zimbabwe' };
const status = p => p.os ? 'overseas' : p.unc ? 'uncapped' : 'capped';
// real photos: a portrait on the stage, a square thumbnail in lists, a line-up on posters
const initials = p => p.name.split(' ').map(w => w[0]).join('').slice(0, 2);
const src = p => `photos/${p.id}.webp`, tall = p => p.photo[1] / p.photo[0] > 1.75;
const RAW = new Set([98]); // shown as an uncut round picture
const star = p => !p.photo ? `<div class="mono">${initials(p)}<small>No free-to-use photo yet</small></div>` : `<img class="${RAW.has(p.id) ? 'raw' : p.photo[1] < 430 ? 'small' : tall(p) ? 'tall' : ''}" src="${src(p)}" alt="${p.name}">`;
const HAND = { L: 'left-hand', R: 'right-hand' }, cap = s => s[0].toUpperCase() + s.slice(1), low = s => s[0].toLowerCase() + s.slice(1);
const about = p => { // "Left-hand batter", "All-rounder, right-hand bat, off spin", "Left-arm fast"
  const h = HAND[p.hand];
  if (p.role === 'BAT') return h ? cap(h) + ' batter' : 'Batter';
  if (p.role === 'BOWL') return p.arm || KIND[p.kind];
  return KIND[p.kind] + (h ? ', ' + h + ' bat' : '') + (p.role === 'AR' && p.arm ? ', ' + low(p.arm) : '');
};
const fix = (n, d) => Number.isFinite(n) ? n.toFixed(d) : '-';
function career(p) { // [label, value] pairs from real IPL matches
  const s = STATS[p.id]; if (!s) return null; const [m, r, b, o, hs, w, bb, bc, bw, br] = s;
  const bat = [['Runs', r.toLocaleString('en-IN')], ['Strike rate', fix(r / b * 100, 1)], ['Average', o ? fix(r / o, 1) : '-'], ['Best score', b ? hs : '-']], bowl = [['Wickets', w], ['Economy', bb ? fix(bc / bb * 6, 2) : '-'], ['Best bowling', bw ? bw + '/' + br : '-']];
  return [['Matches', m], ...(p.role === 'BOWL' ? [...bowl, bat[0]] : p.role === 'AR' ? [bat[0], bat[1], ...bowl] : [...bat, ...(w ? [bowl[0]] : [])])];
}
const SHORT = { Matches: 'Mts', 'Strike rate': 'SR', Average: 'Avg', 'Best score': 'HS', Wickets: 'Wkts', Economy: 'Econ', 'Best bowling': 'Best' };
const face = p => p.photo ? `<img class="face" src="${src(p)}" alt="" loading="lazy">` : `<span class="face" aria-hidden="true">${initials(p)}</span>`;
const lineup = ps => `<div class="lineup">${ps.map(p => `<img src="${src(p)}" alt="${p.name}">`).join('')}</div>`;
const byName = n => PLAYERS.find(p => p.name === n && p.photo);
const clone = o => JSON.parse(JSON.stringify(o));

const P = Object.assign({ name: '', team: 0, kind: 'mega', full: 0, n: 6, lv: 1, quick: 0, sound: 1 }, (() => { try { return JSON.parse(localStorage.getItem('paddle')) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem('paddle', JSON.stringify(P)); } catch { /* private mode */ } };
let G = null; // the room we are in: {mode, code, S, host, conn, peers, at, look, seen, gone}

// ---------- sound ----------
let ac;
function tone(f, d, type = 'triangle', v = .12, at = 0) {
  if (!P.sound) return; // 1 voice and effects, 2 effects only, 0 silent
  try {
    ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
  } catch { /* no audio here */ }
}
const gavel = () => [0, .22].forEach(t => { tone(190, .12, 'square', .2, t); tone(900, .04, 'triangle', .2, t); });
const synth = globalThis.speechSynthesis; let voice, queued = null, talking = 0;
function findVoice() { // the most natural Indian English voice this device has
  const score = v => (/en.IN/i.test(v.lang) ? 20 : /en.GB/i.test(v.lang) ? 10 : /^en/i.test(v.lang) ? 4 : -99) + (/natural|neural|online|premium|enhanced/i.test(v.name) ? 8 : 0) + (/google/i.test(v.name) ? 4 : 0);
  voice = [...synth.getVoices()].sort((a, b) => score(b) - score(a))[0]; if (voice && score(voice) < 0) voice = null;
}
if (synth) { findVoice(); synth.onvoiceschanged = findVoice; }
const spoken = s => s.replace(/₹([\d.]+) Cr/g, (_, n) => { const [a, b] = (+n).toFixed(2).split('.'); return a + ' crore' + (+b ? ' ' + +b : ''); }).replace(/₹([\d.]+) L/g, '$1 lakh');
function speak(s, big = true) { // big lines cut in; a bid waits for the line before it, and only the newest bid is kept
  if (P.sound !== 1 || !synth) return;
  try {
    if (!big && talking && Date.now() - talking < 6000) { queued = s; return; }
    queued = null; synth.cancel(); const u = new SpeechSynthesisUtterance(spoken(s)); if (voice) u.voice = voice; u.lang = voice?.lang || 'en-IN'; u.rate = big ? 1.05 : 1.2; u.pitch = .95;
    const id = talking = Date.now(); u.onend = u.onerror = () => { if (talking !== id) return; talking = 0; if (queued) { const q = queued; queued = null; speak(q, false); } }; synth.speak(u);
  } catch { /* no voice here */ }
}
const hush = () => { queued = null; talking = 0; try { synth.cancel(); } catch { /* none */ } };
let toastT; const toast = s => { $('toast').textContent = s; clearTimeout(toastT); toastT = setTimeout(() => $('toast').textContent = '', 4500); };

// ---------- the room ----------
const mySeat = () => G?.S?.seats.find(s => s.cid === Net.cid), myTeam = () => mySeat()?.t ?? -1;

function clean(s) { // state from another page: coerce everything before it is used or shown
  try {
    const int = (x, d = 0) => Number.isFinite(+x) ? Math.round(+x) : d, tm = x => TEAMS[int(x, -1)] ? int(x) : -1, c = s.cfg; if (!c.kind) return null; // saved by an older version
    const ids = x => (Array.isArray(x) ? x : []).slice(0, 40).map(i => int(i, -1)).filter(i => PLAYERS[i]);
    return { v: 1, e: int(s.e), seq: int(s.seq), phase: ['lobby', 'prep', 'lot', 'rtm', 'sold', 'xi', 'end'].includes(s.phase) ? s.phase : 'lobby',
      cfg: { seed: String(c.seed).slice(0, 12), kind: c.kind === 'mini' ? 'mini' : 'mega', full: c.full ? 1 : 0, n: Math.min(10, Math.max(4, int(c.n))), lv: Math.min(2, Math.max(0, int(c.lv))), quick: c.quick ? 1 : 0, teams: c.teams.map(tm).filter(t => t >= 0) },
      seats: s.seats.slice(0, 10).map(x => ({ cid: String(x.cid).slice(0, 20), n: String(x.n).slice(0, 16), t: tm(x.t), ai: !!x.ai })),
      pick: Object.fromEntries(Object.entries(s.pick || {}).filter(([t]) => tm(t) >= 0).map(([t, x]) => [int(t), ids(x)])), ok: (s.ok || []).map(tm), xi: Object.fromEntries(Object.entries(s.xi || {}).filter(([t, x]) => tm(t) >= 0 && x).map(([t, x]) => [int(t), { xi: ids(x.xi).slice(0, 11), c: int(x.c, -1), i: int(x.i, -1) }])), rt: s.rt && tm(s.rt.t) >= 0 ? { t: tm(s.rt.t), s: Math.min(3, Math.max(1, int(s.rt.s))) } : null,
      res: (typeof s.res === 'string' ? E.unpack(s.res) : s.res).filter(r => PLAYERS[int(r[0], -1)]).map(r => [int(r[0]), tm(r[1]), int(r[2]), ...(r[3] ? [1] : [])]), b: int(s.b), w: tm(s.w),
      hist: s.hist.slice(-6).map(h => [tm(h[0]), int(h[1])]).filter(h => h[0] >= 0), out: s.out.map(tm), left: Math.max(0, int(s.left)), dur: Math.max(1, int(s.dur)), paused: !!s.paused };
  } catch { return null; }
}
function adopt(S) {
  const same = G.S && G.S.e === S.e && G.S.seq === S.seq; if (same) return;
  const old = G.S; G.S = S; G.at = Date.now() + S.left;
  Net.store.set('game', { mode: G.mode, code: G.code, S });
  react(old, S); draw();
}
function publish(S) { const c = clone(S); G.conn?.set({ s: { ...c, res: E.pack(c.res) } }); adopt(c); }
function takeCharge(S) { G.host = new E.Host(S, publish); G.host.push(); }

function solo(S) {
  leave(); G = { mode: 'solo', peers: [] };
  if (S) return takeCharge(S);
  const s = E.Host.fresh(config(), [{ cid: Net.cid, n: P.name || 'You', t: P.team, ai: false }]);
  G.host = new E.Host(s, publish); begin();
}
const config = () => ({ seed: Math.random().toString(36).slice(2, 10), kind: P.kind, full: P.full, n: P.n, lv: P.lv, quick: P.quick, teams: [] });
function begin() {
  const S = G.host.S, mine = S.seats.map(s => s.t), rest = TEAMS.map(t => t.id).filter(t => !mine.includes(t)).sort(() => Math.random() - .5);
  S.cfg.teams = [...mine, ...rest.slice(0, Math.max(0, S.cfg.n - mine.length))].sort((a, b) => a - b);
  G.host.start();
}
async function enter(code, S, asHost) {
  leave(); const me = G = { mode: 'multi', code, peers: [], gone: Date.now(), missing: {}, S: null, saved: S };
  app.innerHTML = `<div class="home"><div class="form"><h2>Opening the doors to room ${esc(code)}</h2><button data-a="leave">Cancel</button></div></div>`;
  try {
    const conn = await Net.join(code, ps => { if (G === me) { me.peers = ps; people(); } }, msg => { if (G === me) { toast(msg); leave(); home(); } });
    if (G !== me) return conn.leave();
    me.conn = conn; me.gone = Date.now(); chatBox(); conn.set({ cid: Net.cid, name: P.name || 'Player', pick: P.team });
    if (asHost) { G.host = new E.Host(E.Host.fresh(config(), [{ cid: Net.cid, n: P.name || 'Host', t: P.team, ai: false }]), publish); G.host.push(); }
    people();
  } catch (e) {
    if (G !== me) return; leave(); home();
    toast(e?.code === 'not_permitted' || e?.code === 'not_granted' ? 'This page isn’t allowed to open rooms for you.' : 'Multiplayer can’t connect from here. Open the game from its shared link or its server.');
  }
}
function leave() {
  if (!G) return; if (G.host && G.conn) G.conn.set({ s: null }); G.conn?.leave(); G = null; hush(); chatBox();
}
function people() { // someone joined, left, bid, or the host sent new state
  if (!G?.conn) return; hear();
  const lead = G.peers.filter(p => p.s && typeof p.s === 'object').sort((a, b) => (+b.s.e || 0) - (+a.s.e || 0) || (a.peer < b.peer ? -1 : 1))[0];
  if (G.host) {
    if (lead && !lead.me && (+lead.s.e || 0) >= G.host.S.e) { G.host = null; G.conn.set({ s: null }); } else return serve();
  }
  if (lead && !lead.me) { G.gone = 0; const S = clean(lead.s); if (S) adopt(S); } else G.gone ||= Date.now();
}
function serve() { // host only: seat people and take their bids
  const h = G.host, S = h.S, here = new Map(G.peers.filter(p => p.cid).map(p => [String(p.cid), p])); let ch = false;
  here.set(Net.cid, { cid: Net.cid, name: P.name || 'Host', pick: P.team, me: true });
  if (S.phase === 'lobby') {
    const seats = S.seats.filter(s => here.has(s.cid));
    for (const [cid, p] of here) {
      let s = seats.find(x => x.cid === cid); const free = t => TEAMS[t] && !seats.some(x => x.t === t && x.cid !== cid);
      if (!s) { if (seats.length >= 10) continue; s = { cid, n: '', t: -1, ai: false }; s.t = free(p.pick) ? p.pick : TEAMS.find(t => free(t.id)).id; seats.push(s); }
      else if (free(p.pick)) s.t = p.pick;
      s.n = String(p.name || 'Player').slice(0, 16);
    }
    ch = JSON.stringify(seats) !== G.lastSeats; G.lastSeats = JSON.stringify(seats); S.seats = seats;
  } else for (const s of S.seats) {
    const p = here.get(s.cid);
    if (!p) { G.missing[s.cid] ||= Date.now(); if (!s.ai && Date.now() - G.missing[s.cid] > 8000) { s.ai = true; ch = true; if (h.aiAt === Infinity) h.aiAt = 0; } continue; }
    delete G.missing[s.cid]; if (s.ai) { s.ai = false; ch = true; }
    if (p.me) continue;
    if (p.bid?.g === S.cfg.seed) h.bid(s.t, +p.bid.a, +p.bid.k); if (p.out?.g === S.cfg.seed) h.pass(s.t, +p.out.k);
    if (p.prep?.g === S.cfg.seed) h.prep(s.t, p.prep.ids, !!p.prep.ok); if (p.rtm?.g === S.cfg.seed) h.rtm(s.t, +p.rtm.k, +p.rtm.s, +p.rtm.a);
    if (p.side?.g === S.cfg.seed) h.side(s.t, p.side.s, true);
  }
  if (ch) h.push();
}
setInterval(() => {
  if (!G) return;
  if (G.host) { if (G.conn) serve(); G?.host?.tick(); }
  else if (G.conn && G.gone && Date.now() - G.gone > 4500) { // the host has gone: the first person still here carries on
    const S = G.S || G.saved, ids = G.peers.map(p => p.cid).filter(Boolean).map(String).sort();
    if (S) { if (ids[0] === Net.cid || Date.now() - G.gone > 9000) { const c = clean(clone(S)); c.e++; takeCharge(c); if (c.phase !== 'lobby') toast('The host left, so you are running the room now.'); } }
    else { const c = G.code; leave(); home(); toast('No open room has the code ' + c + '.'); }
  }
  clock();
}, 60);

function act(a) { // my own paddle
  const S = G?.S, t = myTeam(); if (!S || S.phase !== 'lot' || S.paused || t < 0) return;
  const k = S.res.length, amt = E.nextBid(S, E.derive(S).lot.p) + (a === 'jump' ? 100 : 0);
  if (a === 'out') G.host ? G.host.pass(t, k) : G.conn.set({ out: { g: S.cfg.seed, k } });
  else if (S.w !== t) G.host ? G.host.bid(t, amt, k) : G.conn.set({ bid: { g: S.cfg.seed, k, a: amt }, out: null });
}

function settle(ids, ok) { // my retentions or releases
  const S = G.S, t = myTeam(); if (S.phase !== 'prep' || t < 0 || S.ok.includes(t)) return;
  G.draft = ids; G.host ? G.host.prep(t, ids, ok) : G.conn.set({ prep: { g: S.cfg.seed, ids, ok } }); if (G?.S?.phase === 'prep') draw();
}
function reply(a) { // my answer in a Right to Match exchange
  const S = G.S, t = myTeam(), k = S.res.length; if (S.phase !== 'rtm' || S.paused) return;
  G.host ? G.host.rtm(t, k, S.rt.s, a) : G.conn.set({ rtm: { g: S.cfg.seed, k, s: S.rt.s, a } });
}
function name(ok) { // my playing side
  const S = G.S, t = myTeam(); if (S.phase !== 'xi' || t < 0 || S.ok.includes(t)) return;
  if (ok) G.host ? G.host.side(t, G.side, true) : G.conn.set({ side: { g: S.cfg.seed, s: G.side } }); if (G?.S?.phase === 'xi') draw();
}
const asked = S => S.phase !== 'rtm' ? -1 : S.rt.s === 2 ? S.w : S.rt.t;

// ---------- talk between tables ----------
const REACT = ['👏', '🔥', '😮', '😂', '💸'];
function hear() { // new lines from everyone in the room; each page shares its own last three
  G.heard ||= {}; G.log ||= [];
  for (const p of G.peers) {
    const id = String(p.cid || ''); if (!id || id === Net.cid || !Array.isArray(p.chat)) continue;
    for (const m of p.chat.slice(-3)) { const i = +m?.[0], text = String(m?.[1] ?? '').slice(0, 80); if (!(i > (G.heard[id] || 0)) || !text) continue; G.heard[id] = i; line(id, String(p.name || 'Player').slice(0, 16), text); }
  }
}
function line(id, who, text) {
  const t = G.S?.seats.find(s => s.cid === id)?.t ?? -1, me = id === Net.cid; G.log = [...G.log, { who, text, t, me }].slice(-60);
  const shut = $('chat').hidden; if (shut && !me) G.unread = (G.unread || 0) + 1;
  if (REACT.includes(text) || shut) pop(t, text, who); chatBox();
}
function say(text) {
  text = text.trim().slice(0, 80); if (!text || !G?.conn) return; G.sent = [...(G.sent || []), [Date.now(), text]].slice(-3);
  G.conn.set({ chat: G.sent }); G.log ||= []; line(Net.cid, P.name || 'You', text);
}
function pop(t, text, who) { // a line or reaction rises from that table
  const d = $('desk' + t), r = d?.getBoundingClientRect(), e = document.createElement('div'), big = REACT.includes(text); e.className = 'pop' + (big ? ' emo' : '');
  e.textContent = big ? text : who + ': ' + text; e.style.left = Math.min(innerWidth - 90, Math.max(90, r ? r.left + r.width / 2 : innerWidth / 2)) + 'px'; e.style.top = (r && r.top > 60 && r.top < innerHeight ? r.top : innerHeight * .6) + 'px';
  document.body.append(e); setTimeout(() => e.remove(), big ? 2200 : 4200);
}
function chatBox() {
  const c = $('chat'), on = !!G?.conn; if (!on) { c.hidden = true; return; }
  for (const b of document.querySelectorAll('.cnt')) b.textContent = G.unread ? ' (' + G.unread + ')' : '';
  $('log').innerHTML = (G.log || []).map(m => `<li class="${m.me ? 'me' : ''}">${TEAMS[m.t] ? tag(TEAMS[m.t]) : ''}<span><b>${esc(m.me ? 'You' : m.who)}</b> ${esc(m.text)}</span></li>`).join('') || '<li><span>Say hello to the other tables.</span></li>'; $('log').scrollTop = 1e6;
}
const chatBtn = () => G?.conn ? '<button data-a="chat">Chat<span class="cnt">' + (G.unread ? ' (' + G.unread + ')' : '') + '</span></button>' : '';

// ---------- the auctioneer ----------
function react(old, S) {
  if (['lobby', 'prep', 'xi', 'end'].includes(S.phase)) { if (S.phase === 'xi' && old?.phase === 'sold') { gavel(); speak('That is the end of the auction. Name your playing eleven.'); } if (S.phase === 'end' && old?.phase !== 'end') { G.season = null; gavel(); speak(TEAMS[E.season(S).champ].name + ' win the season!'); } return; }
  const D = E.derive(S), quiet = S.dur < 900;
  if (S.phase === 'rtm') {
    if (old?.phase === 'rtm' && old.rt.s === S.rt.s) return;
    const a = TEAMS[S.rt.t].city, b = TEAMS[S.w].city, p = D.lot.p;
    G.line = ['', `${a}, ${p.name} was your player. Will you use a Right to Match card at ${E.money(S.b)}?`, `${a} want to match. ${b}, you may raise your bid once.`, `${b} go up to ${E.money(S.b)}. ${a}, will you match it?`][S.rt.s];
    if (!quiet) { tone(620, .2); speak(G.line); }
  } else if (S.phase === 'lot') {
    const p = D.lot.p, first = S.res.length === 0 || D.lots[S.res.length - 1].set !== D.lot.set;
    if (S.w < 0) { G.line = `${p.name}, base price ${E.money(p.base)}. Who will start?`; if (!quiet && (!old || old.res.length !== S.res.length || old.phase !== 'lot')) speak(`${first ? D.lot.set + '. ' : ''}${p.name}. Base price ${E.money(p.base)}.`); }
    else if (!old || old.b !== S.b) {
      const me = myTeam(), c = TEAMS[S.w].city, m = E.money(S.b), lost = old && old.w === me && me >= 0 && old.res.length === S.res.length, jump = old?.b && S.b - old.b >= 100, i = Math.round(S.b / 5) % 3;
      G.line = lost ? `${m} with ${c}. It’s against you, ${TEAMS[me].city}.` : jump ? `Big jump! ${m} with ${c}.` : [`${m} with ${c}.`, `${c} say ${m}.`, `${m}, ${c}.`][i];
      if (!quiet) { tone(S.w === me ? 700 : 480, .14); speak(G.line, false); }
    }
  } else if (old?.phase !== 'sold') {
    const [id, t, b, viaRtm] = S.res[S.res.length - 1];
    G.line = viaRtm ? `Matched! ${PLAYERS[id].name} goes back to ${TEAMS[t].city} for ${E.money(b)}.` : t < 0 ? `No bids. ${PLAYERS[id].name} goes unsold.` : `Sold! ${PLAYERS[id].name} to ${TEAMS[t].city} for ${E.money(b)}.`;
    if (!quiet) { gavel(); speak(G.line); }
  }
  G.call = 0;
}
function clock() {
  const S = G?.S, bar = $('time'); if (!S || !bar) return;
  const on = S.phase === 'lot' || S.phase === 'rtm' || (['prep', 'xi'].includes(S.phase) && S.dur < 36e5), left = S.paused ? S.left : Math.max(0, G.at - Date.now()), f = on ? Math.min(1, left / S.dur) : 0;
  $('secs').textContent = on ? Math.ceil(left / 1000) : ''; bar.firstElementChild.style.transform = `scaleX(${f})`; bar.classList.toggle('late', f < .4);
  if (S.phase !== 'lot' || S.dur < 900 || S.paused) return;
  const call = f < .18 ? 2 : f < .4 ? 1 : 0;
  if (call > G.call) {
    G.call = call; const s = S.w < 0 ? ['', 'Any interest at all?', 'Last chance on this one.'][call] : ['', 'Going once…', 'Going twice…'][call];
    $('say').textContent = s; speak(s);
  }
}

// ---------- screens ----------
const opts = (id, label, list) => `<label>${label}<select id="${id}" data-p="${id}">${list.map(([v, t]) => `<option value="${v}"${P[id] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
const chips = (on, taken = {}) => `<div class="chips">${TEAMS.map(t => `<button data-team="${t.id}" style="${css(t)}" title="${t.name}" aria-pressed="${on === t.id}"${taken[t.id] ? ' disabled' : ''}>${t.ab}<small>${esc(taken[t.id] || t.city)}</small></button>`).join('')}</div>`;
const wheels = '<i class="wheel w1"></i><i class="wheel w2"></i>';
const poster = (h, p) => `<div class="poster arena" style="--lead:${TEAMS[mySeat()?.t ?? P.team]?.bg}">${wheels}<div class="back"></div><i class="wheel ring"></i><h1>${h}</h1><p>${p}</p>${lineup(['Virat Kohli', 'Rohit Sharma', 'Jasprit Bumrah'].map(byName).filter(Boolean))}</div>`;
const MODES = {
  mega: { name: 'Mega auction', about: 'Keep up to 6 players. Everyone else goes under the hammer. ₹120 Cr purse and Right to Match cards.', len: ['Short: squads of 11', 'Full: squads of 18 to 25'] },
  mini: { name: 'Mini auction', about: 'Keep your real squad. Release the players you don’t want and buy others in their place. ₹130 Cr salary cap.', len: ['Short: the main names', 'Full: every player on the list'] },
};
const invited = () => (location.hash.match(/^#join-([a-z]{5})$/i) || [])[1]?.toUpperCase();
const link = code => location.origin + location.pathname + '#join-' + code.toLowerCase();
function home() {
  const inv = invited();
  const saved = Net.store.get('game'), g = saved && clean(saved.S) ? saved : null;
  app.innerHTML = `<div class="home">${poster('Paddle Up', inv ? 'A friend has invited you to their IPL auction. Add your name, pick a franchise and join.' : 'The IPL auction game. Build the best squad your purse can buy, then see if it wins the season.')}
<div class="form"><label>Your name<input id="name" maxlength="16" autocomplete="off" placeholder="Shown to other players" value="${esc(P.name)}"></label>
<div><b>Your franchise</b>${chips(P.team)}</div>
${inv ? '' : `<div><b>Type of auction</b><div class="modes">${Object.entries(MODES).map(([k, m]) => `<button data-kind="${k}" aria-pressed="${P.kind === k}"><b>${m.name}</b><span>${m.about}</span></button>`).join('')}</div></div>
<div class="pair">${opts('n', 'Franchises', [4, 6, 8, 10].map(n => [n, n + ' teams']))}${opts('full', 'Length', MODES[P.kind].len.map((t, i) => [i, t]))}
${opts('lv', 'Rival bidding', [[0, 'Careful'], [1, 'Sharp'], [2, 'Ruthless']])}${opts('quick', 'Pace', [[0, 'Auction hall'], [1, 'Quick-fire']])}</div>`}
<div class="acts">${inv ? `<button class="go" data-a="accept">Join room ${inv}</button><button data-a="decline">Play something else</button>` : ''}${g ? `<button data-a="resume">Resume ${g.mode === 'solo' ? 'your solo auction' : 'room ' + esc(g.code)}</button>` : ''}
${inv ? '' : `<button class="go" data-a="solo">Play solo</button><button data-a="host">Host a multiplayer room</button>
<form class="join" id="join"><input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" aria-label="Room code" placeholder="Friend’s room code"><button>Join room</button></form>`}</div>
<p class="note">An unofficial fan game, not connected to the IPL or its teams. Player ratings are the game’s own. Squads and salaries are the real ones from November 2026. <button class="link" data-a="credits">Photo and data credits</button></p></div></div>`;
}
function lobby() {
  const S = G.S, me = mySeat(), taken = {}; S.seats.forEach(s => { if (s.cid !== Net.cid) taken[s.t] = s.n; });
  const c = S.cfg, fill = Math.max(0, c.n - S.seats.length);
  app.innerHTML = `<div class="home">${poster('Room open', window.claude?.use ? 'Friends open this same page and enter the code. They need access to the page, so share it with them first.' : 'Send friends the link, or read them the code.')}
<div class="form"><div><b>Room code</b><div class="big code">${esc(G.code)}</div></div>
${window.claude?.use ? '' : `<div class="invite">${QR(link(G.code))}<div><b>Invite friends</b><p class="note">Scan the code with a phone camera, or send the link. It opens straight into this room.</p><div class="row"><button data-a="copy">Copy link</button><button data-a="share">Share</button></div></div></div>`}
<div><b>Your franchise</b>${chips(me?.t, taken)}</div>
<ul class="people">${S.seats.map(s => `<li>${tag(TEAMS[s.t])}<span>${esc(s.n)}${s.cid === Net.cid ? ' (you)' : ''}</span></li>`).join('')}</ul>
<p class="note">${fill ? fill + ' computer-run franchise' + (fill > 1 ? 's' : '') + ' will fill the other tables. ' : ''}<b>${MODES[c.kind].name}.</b> ${MODES[c.kind].about} ${MODES[c.kind].len[c.full]}.</p>
<div class="acts">${G.host ? '<button class="go" data-a="begin">Start the auction</button>' : '<p><b>Waiting for the host to start.</b></p>'}${chatBtn()}<button data-a="leave">Leave room</button></div></div></div>`;
}

function prep() { // retention day (mega) or release day (mini)
  const S = G.S, me = myTeam(), mega = S.cfg.kind === 'mega', done = me < 0 || S.ok.includes(me), own = me < 0 ? [] : E.club(S.cfg, me);
  if (!$('prep')) {
    G.draft = S.pick[me] || (me < 0 ? [] : E.autoPick(S.cfg, me));
    const cards = [...own].sort((a, b) => b.p.rating - a.p.rating);
    app.innerHTML = `<div id="prep"><div class="arena top">${wheels}<header class="bar"><b>Paddle Up</b><span>${MODES[S.cfg.kind].name}${G.code ? ', room ' + esc(G.code) : ''}</span>${chatBtn()}<button data-a="leave">Leave</button></header>
<div class="intro"><h1>${me < 0 ? 'Teams are deciding' : mega ? 'Who stays with ' + TEAMS[me].city + '?' : 'Who leaves ' + TEAMS[me].city + '?'}</h1><p>${mega ? 'Tap the players you want to retain: up to 6, with at most 5 capped and 2 uncapped. Everyone else goes into the auction. Each retention you leave unused becomes a Right to Match card.' : 'Tap the players you want to release. Their salary goes back into your purse and they go into the auction. The list starts with the players ' + (me < 0 ? 'each team' : TEAMS[me].name) + ' really released in November 2026.'}</p></div></div>
<div class="cards">${cards.map(({ p, price }) => `<button class="card" data-pl="${p.id}">${p.photo ? `<img src="${src(p)}" alt="" loading="lazy">` : `<i>${initials(p)}</i>`}<em></em><b>${p.name}</b><small>${about(p)}, ${status(p)}</small><small>Rating ${p.rating}. Salary ${E.money(price)}</small></button>`).join('')}</div>
<section class="console"><div class="time" id="time"><i></i></div><div class="ctl"><div id="secs"></div><p id="why"></p><div class="btns"><button data-a="auto">${mega ? 'Suggest for me' : 'Real 2026 releases'}</button><button data-a="none">Clear</button><button class="go" data-a="lock" id="lock"></button></div></div></section></div>`;
    window.scrollTo(0, 0);
  }
  if (done) G.draft = S.pick[me] || G.draft;
  const f = E.format(S.cfg), kept = me < 0 ? [] : E.retained(S.cfg, me, G.draft), cost = kept.reduce((s, x) => s + x.price, 0), price = new Map(kept.map(x => [x.p.id, x.price]));
  const purse = f.purse - cost - (mega ? 0 : OTHER[me] || 0), os = kept.filter(x => x.p.os).length;
  for (const c of app.querySelectorAll('.card')) { const id = +c.dataset.pl, on = G.draft.includes(id); c.setAttribute('aria-pressed', String(on)); c.className = 'card' + (on ? mega ? ' keep' : ' drop' : ''); c.disabled = done; c.querySelector('em').textContent = !on ? '' : mega ? 'Retained, ' + E.money(price.get(id)) : 'Released'; }
  const wait = S.seats.filter(x => !x.ai && !S.ok.includes(x.t) && x.t !== me).map(x => esc(x.n));
  $('why').innerHTML = me < 0 ? 'You’re watching this auction.' : done ? 'Your list is in. ' + (wait.length ? 'Waiting for ' + wait.join(', ') + '.' : '') : mega ? `<b>${G.draft.length} of 6 retained.</b> Purse left ${E.money(purse)}. Right to Match cards: ${E.KEEP.all - G.draft.length}.` : `<b>${G.draft.length} released, ${kept.length} stay.</b> Purse ${E.money(purse)}. ${f.hi - kept.length} spots open, ${f.os - os} of them can be overseas.`;
  for (const b of $('prep').querySelectorAll('.btns button')) b.disabled = done;
  const bad = done ? '' : E.unready(S.cfg, me, G.draft); if (bad) { $('lock').disabled = true; $('why').innerHTML = `<b>${bad}.</b>`; }
  $('lock').textContent = done ? 'Locked in' : 'Go to the auction';
}
function side() { // name the playing eleven, a captain and an impact player
  const S = G.S, D = E.derive(S), me = myTeam(), done = me < 0 || S.ok.includes(me), q = D.sq[me];
  if (!$('side')) {
    G.side = q ? S.xi[me] || E.autoSide(q) : null; const rank = { WK: 0, BAT: 1, AR: 2, BOWL: 3 }, cards = q ? [...q.list].sort((a, b) => rank[a.p.role] - rank[b.p.role] || b.p.rating - a.p.rating) : [];
    app.innerHTML = `<div id="side"><div class="arena top">${wheels}<header class="bar"><b>Paddle Up</b><span>The auction is over${G.code ? ', room ' + esc(G.code) : ''}</span>${chatBtn()}<button data-a="leave">Leave</button></header>
<div class="intro"><h1>${me < 0 ? 'Teams are naming their sides' : 'Name your playing eleven'}</h1><p>Tap players to put them in or leave them out: 11 players, 4 overseas at most. An experienced captain, a left-hand and right-hand mix, and six bowlers including a spinner each make the side a little stronger.</p>
${q ? '<div class="pair picks"><label>Captain<select id="cap"></select></label><label>Impact player<select id="imp"></select></label></div>' : ''}</div></div>
<div class="cards">${cards.map(({ p }) => { const s = career(p); return `<button class="card" data-xi="${p.id}">${p.photo ? `<img src="${src(p)}" alt="" loading="lazy">` : `<i>${initials(p)}</i>`}<em></em><b>${p.name}</b><small>${about(p)}${p.os ? ', overseas' : ''}</small><small>Rating ${p.rating}, ${s ? s[0][1] + ' IPL matches' : 'no IPL matches yet'}</small></button>`; }).join('')}</div>
<section class="console"><div class="time" id="time"><i></i></div><div class="ctl"><div id="secs"></div><p id="why"></p><div class="btns"><button data-a="bestxi">Suggest for me</button><button data-a="noxi">Clear</button><button class="go" data-a="play" id="play"></button></div></div></section></div>`;
    window.scrollTo(0, 0);
  }
  if (!q) { $('why').textContent = 'You’re watching this auction.'; for (const b of $('side').querySelectorAll('.btns button')) b.disabled = true; $('play').textContent = 'Start the season'; return; }
  if (done) G.side = S.xi[me] || G.side; const s = G.side, bad = done ? '' : E.sideBad(q, s), r = E.rate(s), opt = (ids, on, none) => (none ? `<option value="-1">${none}</option>` : '') + ids.map(id => `<option value="${id}"${id === on ? ' selected' : ''}>${PLAYERS[id].name}</option>`).join('');
  for (const c of app.querySelectorAll('.card')) { const id = +c.dataset.xi, on = s.xi.includes(id); c.className = 'card' + (on || id === s.i ? ' keep' : ' bench'); c.setAttribute('aria-pressed', String(on)); c.disabled = done; c.querySelector('em').textContent = id === s.c ? 'Captain' : on ? 'Playing' : id === s.i ? 'Impact player' : ''; }
  $('cap').innerHTML = opt(s.xi, s.c, s.xi.includes(s.c) ? '' : 'Choose a captain'); $('imp').innerHTML = opt(q.list.map(x => x.p).filter(p => !s.xi.includes(p.id) && E.canSub(s.xi, p)).sort((a, b) => b.rating - a.rating).map(p => p.id), s.i, 'None'); $('cap').disabled = $('imp').disabled = done;
  const wait = S.seats.filter(x => !x.ai && !S.ok.includes(x.t) && x.t !== me).map(x => esc(x.n)), n = v => '+' + v.toFixed(1);
  $('why').innerHTML = done ? 'Your side is in. ' + (wait.length ? 'Waiting for ' + wait.join(', ') + '.' : '') : bad ? `<b>${bad}.</b> ${s.xi.length} of ${Math.min(11, q.list.length)} picked.` : `<b>Side strength ${r.all}.</b> Players ${r.base.toFixed(1)}, captain ${n(r.gain.captain)}, left-right mix ${n(r.gain.hands)}, bowling options ${n(r.gain.bowling)}.`;
  for (const b of $('side').querySelectorAll('.btns button')) b.disabled = done; if (bad) $('play').disabled = true; $('play').textContent = done ? 'Side named' : 'Start the season';
}
function hall() {
  const S = G.S, n = S.cfg.teams.length;
  app.innerHTML = `<div id="hall"><div class="show arena" id="show">${wheels}<header class="bar"><b>Paddle Up</b><span id="lotno"></span>${chatBtn()}${G.mode === 'solo' ? '<button data-a="pause" id="pause">Pause</button>' : ''}<button data-a="sound" id="sound"></button><button data-a="leave">Leave</button></header>
<section class="stage"><div class="back"></div><div class="arch"><span id="set"></span></div>
<div class="screen" id="info"></div>
<div class="star"><i class="wheel ring"></i><div id="star"></div><div class="chips2" id="corner"></div></div>
<div class="screen bids"><h3>In the bidding</h3><div class="duel" id="duel"></div><div class="call" id="pulpit"><img src="gavel.webp" alt=""><span id="say"></span></div></div>
<div class="third"><div class="plates" id="now"></div><div class="strip" id="strip"></div></div><div id="stamp"></div></section>
<div class="ticker" id="ticker"></div>
<div class="desks" style="--n:${n};--m:${n > 6 ? n / 2 : n}">${S.cfg.teams.map(t => `<button class="desk" id="desk${t}" data-look="${t}" style="${css(TEAMS[t])}" title="See ${TEAMS[t].name}’s squad"><b>${TEAMS[t].ab}</b><div></div></button>`).join('')}</div></div>
<section class="console"><div class="time" id="time"><i></i></div><div class="ctl"><div id="secs"></div><p id="why"></p><div class="btns" id="btns"></div></div></section>
<section class="panels"><div id="squad"></div><div id="next"></div><div id="sales"></div></section></div>`;
  window.scrollTo(0, 0);
}
const squadHTML = (D, t, sd) => {
  const q = D.sq[t], nd = E.needs(D.f, q), open = D.f.hi - q.list.length;
  return `<h2>${esc(TEAMS[t].name)}</h2><p class="need">${E.money(q.purse)} left, ${q.os} of ${D.f.os} overseas${D.mega ? ', ' + q.rtm + ' Right to Match card' + (q.rtm === 1 ? '' : 's') : ''}. ${open && !(q.list.length >= D.f.lo && !nd.length) ? 'Still needs ' + (nd.length ? nd.map(([r, n]) => n + ' ' + E.ROLE[r] + (n > 1 ? 's' : '')).join(', ') : 'any ' + (D.f.lo - q.list.length)) + '.' : open ? `${q.list.length} players, room for ${open} more.` : 'Squad complete.'}</p>
<ul class="list">${[...q.list].sort((a, b) => (sd ? sd.xi.includes(b.p.id) - sd.xi.includes(a.p.id) || (b.p.id === sd.i) - (a.p.id === sd.i) : 0) || b.p.rating - a.p.rating).map(x => `<li>${face(x.p)}<b class="rate">${x.p.rating}</b><span>${x.p.name}<small>${sd ? (x.p.id === sd.c ? 'Captain. ' : sd.xi.includes(x.p.id) ? 'Playing eleven. ' : x.p.id === sd.i ? 'Impact player. ' : 'Bench. ') : ''}${about(x.p)}${x.p.os ? ', overseas' : ''}${x.kept ? D.mega ? ', retained' : '' : x.rtm ? ', Right to Match' : ', bought'}</small></span><span>${E.money(x.price)}</span></li>`).join('')}${open ? `<li class="gap"><span>${open} open spot${open > 1 ? 's' : ''}</span><span></span></li>` : ''}</ul>`;
};
function draw() {
  const S = G.S;
  if (S.phase === 'lobby') return lobby();
  if (S.phase === 'end') return finish();
  if (S.phase === 'prep') return prep();
  if (S.phase === 'xi') return side();
  if (!$('hall')) hall();
  const D = E.derive(S), sold = S.phase === 'sold', me = myTeam(), p = sold ? D.last : D.lot.p, res = S.res[S.res.length - 1];
  const no = S.res.length + (sold ? 0 : 1), key = p.id + '/' + no + sold;
  $('lotno').textContent = `Lot ${no} of ${D.lots.length}` + (G.code ? `, room ${G.code}` : '') + (G.mode === 'multi' && me < 0 ? ', watching' : '');
  if (G.shown !== key || !$('star').innerHTML) {
    G.shown = key; const t = sold && TEAMS[res[1]];
    if ($('star').dataset.p !== String(p.id)) { $('star').dataset.p = p.id; $('star').innerHTML = star(p); }
    const st = career(p), guide = E.money(Math.max(p.base, Math.round(E.worth(p.rating) / 10) * 10)), was = p.was === undefined ? 'New' : TEAMS[p.was].ab;
    $('set').textContent = (sold ? D.lots[S.res.length - 1] : D.lot).set;
    $('info').innerHTML = `<h3>Player profile</h3><div class="big">${p.name}</div><p>${LAND[p.country]}, ${status(p)}</p><table><tbody>${[['Role', KIND[p.kind]], ['Bats', p.hand ? cap(HAND[p.hand]) : 'Not confirmed'], ['Bowls', p.arm || (p.hand ? 'Does not bowl' : 'Not confirmed')], ['Rating', p.rating], ['Guide price', guide], ['Last team', was]].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</tbody></table>`;
    $('corner').innerHTML = `<span><small>Rating</small>${p.rating}</span><span><small>Guide</small>${guide}</span><span><small>Last team</small>${was}</span>`;
    $('strip').innerHTML = `<div class="who1">${LAND[p.country]}<i></i>${about(p)}<i></i>${cap(status(p))}</div><div class="ipl"><b>IPL career</b>${st ? st.map(([a, b]) => `<span><abbr title="${a}">${SHORT[a] || a}</abbr> ${b}</span>`).join('') : '<span>No IPL matches yet</span>'}</div>`;
    $('stamp').innerHTML = sold ? `<div class="sold" style="${t ? css(t) : '--bg:#4a5563;--fg:#fff'}"><div class="roll" aria-hidden="true">${((t ? res[3] ? 'MATCHED' : 'SOLD' : 'UNSOLD') + ' ').repeat(14)}</div><div class="deal"><span><small>${p.name}</small>${t ? (res[3] ? 'Matched by ' : 'Sold to ') + t.ab : 'Unsold'}</span>${t ? `<b>${E.money(res[2])}</b>` : ''}</div></div>` : '';
    const past = S.res.slice(-9).reverse().map(([id, x, b]) => `<span>${x < 0 ? `${PLAYERS[id].name} unsold` : `${tag(TEAMS[x])}${PLAYERS[id].name} ${E.money(b)}`}</span>`), roll = (past.length ? past : D.lots.slice(0, 8).map(x => `<span>${x.p.name}, base ${E.money(x.p.base)}</span>`)).join('');
    $('ticker').innerHTML = `<b>${past.length ? 'Latest' : 'Up next'}</b><div><p class="${past.length && past.length < 5 ? 'still' : ''}" style="--s:${Math.max(18, (past.length || 8) * 5)}s">${roll}<span aria-hidden="true" class="again">${roll}</span></p></div>`;
    const nx = D.lots[S.res.length + (sold ? 0 : 1)]; if (nx?.p.photo) new Image().src = src(nx.p);
    $('pulpit').classList.toggle('knock', sold);
  }
  if (!G.call) $('say').textContent = G.line || 'Welcome to the auction.';
  $('show').style.setProperty('--lead', S.w >= 0 ? TEAMS[S.w].bg : '#0e6a5e');
  for (const t of S.cfg.teams) {
    const d = $('desk' + t), q = D.sq[t], seat = S.seats.find(s => s.t === t);
    d.className = 'desk' + (t === me ? ' me' : '') + (S.w === t ? ' lead' : '') + (asked(S) === t ? ' ask' : '') + (q.list.length >= D.f.hi ? ' full' : S.out.includes(t) && asked(S) !== t ? ' pass' : '');
    d.setAttribute('aria-pressed', String((G.look ?? me) === t));
    d.lastElementChild.innerHTML = `<b>${E.money(q.purse)}</b><span>${t === me ? 'You' : seat && !seat.ai ? esc(seat.n) : TEAMS[t].city}</span><i><span>${q.list.length}/${D.f.hi}</span>${D.mega ? `<span>${q.rtm} RTM</span>` : ''}</i>`;
  }
  const lt = TEAMS[S.w];
  $('now').innerHTML = `<div class="plate"><small>Base price</small><b>${E.money(p.base)}</b></div><div class="plate mid"><b>${p.name}</b></div><div class="plate"><small>${lt ? sold ? 'Sold for' : 'Current bid' : 'Current bid'}</small><b>${lt ? E.money(S.b) : '-'}</b></div>`;
  // the last two franchises to raise a paddle
  const two = []; for (const [t, a] of [...S.hist].reverse()) if (!two.some(x => x[0] === t) && two.length < 2) two.push([t, a]);
  if (S.phase === 'rtm' && !two.some(x => x[0] === S.rt.t)) two[1] = [S.rt.t, 0]; two.sort((a, b) => a[0] - b[0]);
  $('duel').innerHTML = [0, 1].map(i => { const x = two[i]; if (!x) return `<div class="table none">${two.length || i ? '' : sold ? 'No bids' : 'Waiting for a bid'}</div>`; const T = TEAMS[x[0]], seat = S.seats.find(s => s.t === x[0] && !s.ai), up = S.w === x[0]; return `<div class="table${up ? ' up' : ''}" style="${css(T)}"><i></i><b>${T.ab}</b><span>${x[1] ? E.money(x[1]) : 'Right to Match'}</span><small>${x[0] === me ? 'You' : seat ? esc(seat.n) : T.city}${up ? sold ? ', bought' : ', leading' : ''}</small></div>`; }).join('');
  const mine = asked(S);
  const mode = S.phase === 'rtm' ? 'rtm' + S.rt.s + (mine === me) + S.b : 'bid';
  if (G.btns !== mode || !$('btns').innerHTML) {
    G.btns = mode; const yes = (a, t) => `<button class="go" data-r="${a}">${t}</button>`, no = t => `<button data-r="-1">${t}</button>`;
    $('btns').innerHTML = mode === 'bid' ? '<button data-a="out" id="out">I’m out</button><button data-a="jump" id="jump"></button><button class="go" data-a="bid" id="bid"></button>'
      : mine !== me ? '' : S.rt.s === 1 ? no('Let the player go') + yes(0, 'Use RTM at ' + E.money(S.b)) : S.rt.s === 3 ? no('Decline') + yes(0, 'Match ' + E.money(S.b))
      : no('Stay at ' + E.money(S.b)) + [E.step(S.b), 100, 300].map(x => S.b + x).filter(a => !E.block(D.f, D.sq[me], p, a)).map(a => `<button data-r="${a}">Raise to ${E.money(a)}</button>`).join('');
  }
  if (S.phase === 'rtm') {
    $('why').textContent = S.paused ? 'Paused.' : mine !== me ? `${TEAMS[mine].name} are deciding.` : S.rt.s === 1 ? `${p.name} played for you last season. If you match, ${TEAMS[S.w].name} get one chance to raise. You have ${D.sq[me].rtm} card${D.sq[me].rtm === 1 ? '' : 's'} and ${E.money(D.sq[me].purse)}.` : S.rt.s === 2 ? `If you stay, ${TEAMS[S.rt.t].name} take ${p.name}. If you raise, they must match your new price.` : `Match it to keep ${p.name}, or ${TEAMS[S.w].name} get the player. You have ${E.money(D.sq[me].purse)}.`;
  } else bidding();
  function bidding() {
  const live = !sold && !S.paused && me >= 0 && S.w !== me, amt = sold ? 0 : E.nextBid(S, p), why = sold || me < 0 ? '' : E.block(D.f, D.sq[me], p, amt), far = sold || me < 0 || E.block(D.f, D.sq[me], p, amt + 100);
  $('bid').disabled = !live || !!why; $('bid').textContent = sold || S.w === me ? 'Bid' : 'Bid ' + E.money(amt);
  $('jump').disabled = !live || !!far; $('jump').textContent = sold ? 'Jump' : 'Jump ' + E.money(amt + 100);
  $('out').disabled = !live || S.out.includes(me);
  $('why').textContent = S.paused ? 'Paused.' : me < 0 ? 'You’re watching this auction.' : why ? why + '.' : S.out.includes(me) ? 'You’re out of this lot. You can still bid if you change your mind.' : `You have ${E.money(D.sq[me].purse)}. The most you can bid now is ${E.money(Math.max(0, E.maxBid(D.f, D.sq[me])))}.${matchMedia('(hover:hover)').matches ? ' Press Space to bid.' : ''}`;
  if (sold && !D.mega && p.os && res[1] >= 0 && res[2] > E.FEE) $('why').textContent = `In a mini auction an overseas player is paid ${E.money(E.FEE)} at most. The other ${E.money(res[2] - E.FEE)} goes to the BCCI.`;
  if (live && G.skip === D.lot.set && !S.out.includes(me)) setTimeout(() => G?.S === S && act('out'));
  }
  if ($('pause')) $('pause').textContent = S.paused ? 'Resume' : 'Pause';
  $('sound').textContent = ['Muted', 'Voice on', 'Sounds only'][P.sound];
  const pk = S.res.length + '/' + (G.look ?? me) + sold + G.skip; if (G.panel === pk && $('squad').innerHTML) return; G.panel = pk;
  $('squad').innerHTML = squadHTML(D, G.look ?? (me < 0 ? S.cfg.teams[0] : me));
  const up = D.lots.slice(S.res.length + (sold ? 0 : 1), S.res.length + 9);
  $('next').innerHTML = `<h2>Coming up</h2>${!sold && me >= 0 ? `<button data-a="skip">${G.skip === D.lot.set ? 'Join this set again' : 'Sit out this whole set'}</button>` : ''}<ul class="list">${up.map(x => `<li>${face(x.p)}<b class="rate">${x.p.rating}</b><span>${x.p.name}<small>${about(x.p)}, ${status(x.p)}</small></span><span>${E.money(x.p.base)}</span></li>`).join('') || '<li>Nobody left on the list.</li>'}</ul>`;
  $('sales').innerHTML = `<h2>Hammer falls</h2><ul class="list">${S.res.slice(-8).reverse().map(([id, t, b, m]) => `<li>${face(PLAYERS[id])}<span>${PLAYERS[id].name}<small>${t < 0 ? 'No bids' : TEAMS[t].name + (m ? ', matched' : '')}</small></span><span>${t < 0 ? 'Unsold' : E.money(b)}</span></li>`).join('') || '<li>The first lot is on the floor now.</li>'}</ul>`;
}
function finish() {
  const S = G.S, D = E.derive(S), me = myTeam(), s = G.season ||= E.season(S), ch = TEAMS[s.champ], place = s.table.findIndex(r => r.t === me) + 1;
  const buys = S.res.filter(r => r[1] >= 0).map(([id, t, b]) => ({ p: PLAYERS[id], t, b, d: E.worth(PLAYERS[id].rating) - b })), top = [...buys].sort((a, b) => b.b - a.b)[0], steal = [...buys].sort((a, b) => b.d - a.d)[0];
  const look = G.look ?? (me < 0 ? s.champ : me), who = S.seats.find(x => x.t === s.champ && !x.ai);
  const mine = s.champ === me ? 'Your squad won it all.' : s.runner === me ? 'You finished runners-up.' : me < 0 ? '' : place > 4 ? `You finished ${['', '1st', '2nd', '3rd'][place] || place + 'th'} and missed the playoffs.` : `You made the playoffs from ${['', '1st', '2nd', '3rd'][place] || place + 'th'} place.`;
  app.innerHTML = `<section class="champ arena" style="${css(ch)}"><div><div><h1>${ch.name} win the season</h1><p>${who && s.champ !== me ? esc(who.n) + '’s team' : 'They'} beat ${TEAMS[s.runner].name} in the final. ${mine}</p>${G.mode === 'solo' ? '<button data-a="solo">Play again</button>' : G.host ? '<button data-a="again">New auction, same room</button>' : ''}${chatBtn()}<button data-a="leave">Back to the start</button></div>${lineup(D.sq[s.champ].list.map(x => x.p).filter(p => p.photo).sort((a, b) => b.rating - a.rating).slice(0, 3).reverse())}</div></section>
<section class="panels"><div><h2>Season table</h2><table><thead><tr><th></th><th>Team</th><th>Won</th><th>Lost</th><th>NRR</th><th>Side</th></tr></thead><tbody>${s.table.map((r, i) => `<tr class="${r.t === me ? 'mine' : ''}"><td>${i + 1}</td><td>${tag(TEAMS[r.t])}</td><td>${r.w}</td><td>${r.l}</td><td>${(r.nrr >= 0 ? '+' : '−') + Math.abs(r.nrr).toFixed(2)}</td><td>${r.str}</td></tr>`).join('')}</tbody></table><p class="note">Side is the strength of the playing eleven with its captain and impact player. Results are simulated from it, with some luck.</p></div>
<div id="squad">${squadHTML(D, look, E.sideOf(S, D, look))}<label style="margin-top:14px">See another squad<select id="look">${S.cfg.teams.map(t => `<option value="${t}"${t === look ? ' selected' : ''}>${TEAMS[t].name}</option>`).join('')}</select></label></div>
<div><h2>Playoffs</h2><ul class="list">${s.games.map(g => `<li><span>${g.n}</span><span>${TEAMS[g.w].ab} beat ${TEAMS[g.l].ab}</span></li>`).join('')}</ul>
${top ? `<h2 style="margin-top:24px">Auction headlines</h2><ul class="list"><li>${tag(TEAMS[top.t])}<span>Biggest buy: ${top.p.name}</span><span>${E.money(top.b)}</span></li><li>${tag(TEAMS[steal.t])}<span>Best bargain: ${steal.p.name}</span><span>${E.money(steal.b)}</span></li></ul>` : ''}</div></section>`;
}

// ---------- input ----------
const readName = () => { if ($('name')) { P.name = $('name').value.trim().slice(0, 16); save(); } };
const does = {
  credits: () => { $('credits').innerHTML = `<h2>Photo and data credits</h2><p class="note" style="margin:8px 0 12px">IPL career figures are worked out from <a href="https://cricsheet.org" target="_blank" rel="noopener">Cricsheet</a> ball-by-ball data (Open Data Commons Attribution License), matches up to ${new Date(STATS_TO + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Batting hand and bowling style come from each player’s <a href="https://en.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> page.</p><p class="note" style="margin:8px 0 12px">Photos: From Wikimedia Commons, under the licence named beside each one. Player backgrounds were removed and photos resized. Cut-outs of CC BY-SA photos are shared under the same licence.</p><ul class="list" style="display:block">${[...CREDITS, ...PLAYERS.filter(p => p.photo).map(p => [p.name, ...p.photo.slice(2)])].map(([n, by, lic, u]) => `<li style="display:block;font:inherit">${esc(n)}: ${esc(by)}, ${esc(lic)}, <a href="${esc(u)}" target="_blank" rel="noopener">source</a></li>`).join('')}</ul><button data-a="shut">Close</button>`; $('credits').showModal(); },
  shut: () => $('credits').close(),
  solo: () => { readName(); solo(); }, host: () => { readName(); enter(Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[Math.random() * 23 | 0]).join(''), null, true); },
  resume: () => { const g = Net.store.get('game'), S = g && clean(g.S); if (!S) return; readName(); g.mode === 'solo' ? solo(S) : enter(g.code, S); },
  begin: () => { if (G.host) begin(); }, leave: () => { if (G?.S?.phase === 'end' || G?.S?.phase === 'lobby') Net.store.set('game', null); leave(); home(); },
  again: () => { const h = G.host; if (!h) return; Object.assign(h.S, { phase: 'lobby', pick: {}, ok: [], xi: {}, rt: null, res: [], hist: [], out: [], b: 0, w: -1 }); h.S.cfg = { ...h.S.cfg, seed: Math.random().toString(36).slice(2, 10), teams: [] }; G.lastSeats = ''; G.season = null; G.skip = null; G.look = undefined; G.shown = G.panel = ''; h.push(); },
  sound: () => { P.sound = [1, 2, 0][P.sound]; save(); if (P.sound !== 1) hush(); draw(); toast(['Muted.', 'The auctioneer calls every bid.', 'Sound effects only.'][P.sound]); },
  accept: () => { const c = invited(); if (!c) return; readName(); history.replaceState(null, '', location.pathname); enter(c); },
  decline: () => { readName(); history.replaceState(null, '', location.pathname); home(); },
  copy: async () => { try { await navigator.clipboard.writeText(link(G.code)); toast('Invite link copied.'); } catch { toast(link(G.code)); } },
  share: async () => { const text = 'Join my IPL auction room ' + G.code, url = link(G.code); try { if (!navigator.share) throw 0; await navigator.share({ title: 'Paddle Up', text, url }); } catch (e) { if (e?.name !== 'AbortError') does.copy(); } },
  chat: () => { const c = $('chat'); c.hidden = !c.hidden; G.unread = 0; chatBox(); if (!c.hidden && matchMedia('(hover:hover)').matches) $('line').focus(); },
  bestxi: () => { G.side = E.autoSide(E.derive(G.S).sq[myTeam()]); name(); }, noxi: () => { G.side = { xi: [], c: -1, i: -1 }; name(); }, play: () => name(true),
  pause: () => G.host.pause(!G.S.paused), skip: () => { const set = E.derive(G.S).lot?.set; G.skip = G.skip === set ? null : set; draw(); },
  auto: () => settle(E.autoPick(G.S.cfg, myTeam()), false), none: () => settle([], false), lock: () => settle(G.draft, true), bid: () => act('bid'), jump: () => act('jump'), out: () => act('out'),
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a) does[b.dataset.a]();
  else if (b.dataset.r) reply(+b.dataset.r);
  else if (b.dataset.kind) { P.kind = b.dataset.kind; save(); readName(); home(); app.querySelector('[data-kind="' + P.kind + '"]').focus(); }
  else if (b.dataset.say) say(b.dataset.say);
  else if (b.dataset.xi) {
    const id = +b.dataset.xi, s = { ...G.side }, inn = s.xi.includes(id); if (!inn && s.xi.length >= 11) return toast('Only 11 players can start. Leave someone out first.');
    s.xi = inn ? s.xi.filter(x => x !== id) : [...s.xi, id]; if (s.xi.filter(x => PLAYERS[x].os).length > 4) return toast('Only 4 overseas players can start.');
    if (s.i === id || (s.i >= 0 && !E.canSub(s.xi, PLAYERS[s.i]))) s.i = -1; if (!s.xi.includes(s.c)) s.c = -1; G.side = s; name();
  }
  else if (b.dataset.pl) {
    const id = +b.dataset.pl, ids = G.draft.includes(id) ? G.draft.filter(x => x !== id) : [...G.draft, id], bad = E.checkPick(G.S.cfg, myTeam(), ids);
    bad ? toast(bad + '.') : settle(ids, false);
  }
  else if (b.dataset.team) {
    P.team = +b.dataset.team; save();
    if (G?.conn) { G.conn.set({ pick: P.team }); if (G.host) serve(); } else { readName(); home(); app.querySelector('[data-team="' + P.team + '"]').focus(); }
  } else if (b.dataset.look) { G.look = +b.dataset.look; draw(); }
});
document.addEventListener('change', e => { if (e.target.dataset.p) { P[e.target.dataset.p] = +e.target.value; save(); } if (e.target.id === 'look') { G.look = +e.target.value; draw(); $('look').focus(); } if (e.target.id === 'name') readName(); if (e.target.id === 'cap') { G.side = { ...G.side, c: +e.target.value }; name(); $('cap').focus(); } if (e.target.id === 'imp') { G.side = { ...G.side, i: +e.target.value }; name(); $('imp').focus(); } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'talk') { say($('line').value); $('line').value = ''; return; } const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{5}$/.test(c)) return toast('Room codes are five letters.'); readName(); enter(c); });
document.addEventListener('keydown', e => { if (e.code === 'Space' && $('bid') && !e.repeat && !/INPUT|SELECT/.test(e.target.tagName) && !(e.target.tagName === 'BUTTON' && e.target.id !== 'bid')) { e.preventDefault(); act('bid'); } });
document.body.insertAdjacentHTML('beforeend', `<aside id="chat" hidden aria-label="Room chat"><header><b>Room chat</b><button data-a="chat">Close</button></header><ul id="log" aria-live="polite"></ul><div class="react">${REACT.map((x, i) => `<button data-say="${x}" aria-label="${['Clap', 'Fire', 'Surprised', 'Laugh', 'Big money'][i]}">${x}</button>`).join('')}</div><form id="talk"><input id="line" maxlength="80" autocomplete="off" aria-label="Message" placeholder="Message the room"><button>Send</button></form></aside>`);
addEventListener('hashchange', () => { if (!G && invited()) home(); });
home();
}
