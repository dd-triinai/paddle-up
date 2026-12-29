// Serves the game and relays room state between players. No dependencies.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = +process.env.PORT || 3000, PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const FILES = new Set(fs.readdirSync(PUB, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => path.extname(f)));
const rooms = new Map(); // room -> Map(peer -> {res, presence})
const okName = s => /^[a-z0-9-]{1,48}$/.test(s || '');
const MAX_ROOMS = 500, MAX_PEERS = 40;

function send(room, msg) {
  const line = 'data: ' + JSON.stringify(msg) + '\n\n';
  for (const p of rooms.get(room)?.values() || []) p.res.write(line);
}
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), room = u.searchParams.get('room'), peer = u.searchParams.get('peer');
  if (u.pathname === '/api/ping') return res.end('ok');
  if (u.pathname.startsWith('/api/') && !(okName(room) && okName(peer))) return res.writeHead(400).end();
  if (u.pathname === '/api/events') {
    if (!rooms.has(room)) { if (rooms.size >= MAX_ROOMS) return res.writeHead(503).end(); rooms.set(room, new Map()); }
    const r = rooms.get(room);
    if (!r.has(peer) && r.size >= MAX_PEERS) return res.writeHead(503).end();
    r.get(peer)?.res.end();
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    const me = { res, presence: {} }; r.set(peer, me);
    res.write('data: ' + JSON.stringify({ all: [...r].map(([peer, p]) => ({ peer, presence: p.presence })) }) + '\n\n');
    send(room, { peer, presence: {} });
    const beat = setInterval(() => res.write(': beat\n\n'), 20000);
    res.on('close', () => {
      clearInterval(beat);
      if (r.get(peer) !== me) return;
      r.delete(peer); send(room, { left: peer });
      if (!r.size) rooms.delete(room);
    });
    return;
  }
  if (u.pathname === '/api/presence' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 16000) req.destroy(); });
    req.on('end', () => {
      const p = rooms.get(room)?.get(peer);
      if (!p) return res.writeHead(409).end();
      try { const v = JSON.parse(body); if (!v || typeof v !== 'object') throw 0; p.presence = v; } catch { return res.writeHead(400).end(); }
      send(room, { peer, presence: p.presence }); res.writeHead(204).end();
    });
    return;
  }
  const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  if (!FILES.has(f)) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'Content-Type': (TYPES[path.extname(f)] || 'application/octet-stream') + (f.endsWith('.webp') ? '' : '; charset=utf-8'), 'Cache-Control': f.endsWith('.webp') ? 'public, max-age=86400' : 'no-cache' });
  fs.createReadStream(path.join(PUB, f)).pipe(res);
}).listen(PORT, () => {
  console.log('Paddle Up is running.\n  On this computer:  http://localhost:' + PORT);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list)
    if (a.family === 'IPv4' && !a.internal) console.log('  On the same Wi-Fi: http://' + a.address + ':' + PORT);
});
