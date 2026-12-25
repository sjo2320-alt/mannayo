// Serves the app and runs invite-only plazas. Positions and speech live in memory only; reports go to a file.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { WebSocketServer } from 'ws';
import './map.js';

const { T, free } = globalThis.MannayoMap;
const PORT = Number(process.env.PORT) || 3000;
const DATA = path.resolve(process.env.DATA_DIR || './data');
const MAX_PEOPLE = 100, MAX_PLAZAS = 200, PER_ADDRESS = 10;
const SPEED = 170, HEAR = 260, SEE = 900;    // px per second, px, px
fs.mkdirSync(DATA, { recursive: true });

const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const FILE = /^\/(index\.html|tests\.html|(app|domain|game|map|net)\.js|app\.css|assets\/(characters|tiles|buildings)\.png)$/;
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0], name = p === '/' ? '/index.html' : p;
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('x-frame-options', 'DENY');
  if (p === '/health') return res.end('ok');
  if (!FILE.test(name)) { res.statusCode = 404; return res.end(); }
  fs.readFile(new URL('.' + name, import.meta.url), (err, buf) => {
    if (err) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', TYPE[name.split('.').pop()] + (name.endsWith('.png') ? '' : '; charset=utf-8'));
    res.setHeader('cache-control', 'no-cache');
    res.end(buf);
  });
});

const plazas = new Map();                    // code -> Map(id -> person)
const addresses = new Map();
let nextId = 1;
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const color = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
const send = (p, m) => { if (p.ws.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(JSON.stringify(m)); };
const hidden = (a, b) => a.blocks.has(b.key) || b.blocks.has(a.key);
const near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d;
const card = p => ({ id: p.id, x: p.x, y: p.y, dir: p.dir, label: p.label, look: p.look });

const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
server.on('upgrade', (req, socket, head) => {
  let host; try { host = new URL(req.headers.origin).host; } catch {}
  const ip = String(req.headers['x-forwarded-for'] || socket.remoteAddress).split(',').at(-1).trim();
  if (req.url !== '/ws' || host !== (req.headers['x-forwarded-host'] || req.headers.host) || (addresses.get(ip) || 0) >= PER_ADDRESS) return socket.destroy();
  wss.handleUpgrade(req, socket, head, ws => {
    addresses.set(ip, (addresses.get(ip) || 0) + 1);
    ws.on('close', () => { const n = addresses.get(ip) - 1; n ? addresses.set(ip, n) : addresses.delete(ip); });
    connect(ws);
  });
});

function connect(ws) {
  let me = null, plaza = null, code = '';
  ws.alive = true;
  const wait = setTimeout(() => { if (!me) ws.close(); }, 10000);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return ws.close(); }
    if (!m || typeof m !== 'object') return ws.close();
    if (!me) return m.t === 'hello' ? hello(m) : ws.close();
    const now = Date.now();
    if (m.t === 'move') move(m, now);
    else if (m.t === 'say') {
      const text = clean(m.text, 60);
      if (!text || now - me.said < 700) return;
      me.said = now; me.lines = [...me.lines.slice(-9), text];
      for (const p of plaza.values()) if (p !== me && near(p, me, HEAR) && !hidden(p, me)) send(p, { t: 'say', id: me.id, text });
    } else if (m.t === 'block' || m.t === 'report') {
      const p = plaza.get(m.id);
      if (!p || p === me) return;
      if (m.t === 'report') {
        if (now - me.reported < 5000) return;
        me.reported = now;
        const line = { at: new Date(now).toISOString(), plaza: createHash('sha256').update(code).digest('hex').slice(0, 12), by: me.key, who: p.key, name: p.label, reason: clean(m.reason, 200), lastLines: p.lines };
        fs.appendFile(path.join(DATA, 'reports.jsonl'), JSON.stringify(line) + '\n', e => e ? console.error('report not saved', e.message) : send(me, { t: 'reported' }));
      } else if (me.blocks.size < 200) {
        me.blocks.add(p.key);
        send(me, { t: 'blocked', key: p.key }); send(me, { t: 'gone', id: p.id }); send(p, { t: 'gone', id: me.id });
      }
    }
  });
  ws.on('close', () => {
    clearTimeout(wait);
    if (!me) return;
    plaza.delete(me.id);
    for (const p of plaza.values()) send(p, { t: 'gone', id: me.id });
    if (!plaza.size) plazas.delete(code);
  });

  function hello(m) {
    code = String(m.code); const name = clean(m.name, 10), secret = String(m.secret);
    if (!/^[a-z0-9]{10,20}$/.test(code) || !name || secret.length < 16 || secret.length > 64) return ws.close();
    plaza = plazas.get(code);
    if (!plaza && plazas.size >= MAX_PLAZAS || plaza && plaza.size >= MAX_PEOPLE) { ws.send('{"t":"full"}'); return ws.close(); }
    if (!plaza) plazas.set(code, plaza = new Map());
    let x, y; do { x = Math.round((14 + Math.random() * 11) * T); y = Math.round((15.3 + Math.random() * 2) * T); } while (!free(x, y));
    const area = clean(m.area, 12);
    me = { ws, id: nextId++, key: createHash('sha256').update(secret).digest('hex').slice(0, 24), label: (area ? area + ' ' : '') + name,
      look: { hair: color(m.look?.hair, '#30303a'), top: color(m.look?.top, '#17a398'), hat: color(m.look?.hat, '') },
      x, y, dir: 0, at: Date.now(), slack: 60, said: 0, reported: 0, lines: [], dirty: false, seen: new Set(),
      blocks: new Set((Array.isArray(m.blocks) ? m.blocks : []).slice(0, 200).map(String)) };
    plaza.set(me.id, me);
    send(me, { t: 'welcome', id: me.id, x, y });
    clearTimeout(wait);
  }
  function move(m, now) {
    const x = Number(m.x), y = Number(m.y);
    me.slack = Math.min(120, me.slack + (now - me.at) / 1000 * SPEED); me.at = now;
    const d = Math.hypot(x - me.x, y - me.y);
    if (!Number.isFinite(d) || d > me.slack || !free(x, y)) return send(me, { t: 'fix', x: me.x, y: me.y });
    me.slack -= d; me.x = x; me.y = y; me.dir = [0, 1, 2, 3].includes(m.dir) ? m.dir : 0; me.dirty = true;
  }
}

// Ten times a second: send each person only the people near them who moved, appeared or left view.
setInterval(() => {
  for (const plaza of plazas.values()) {
    const people = [...plaza.values()];
    for (const me of people) {
      const list = [];
      for (const p of people) {
        if (p === me) continue;
        const show = near(p, me, SEE) && !hidden(p, me);
        if (show && !me.seen.has(p.id)) { me.seen.add(p.id); list.push(card(p)); }
        else if (show && p.dirty) list.push({ id: p.id, x: p.x, y: p.y, dir: p.dir });
        else if (!show && me.seen.delete(p.id)) send(me, { t: 'gone', id: p.id });
      }
      if (list.length) send(me, { t: 'people', list });
    }
    for (const p of people) p.dirty = false;
  }
}, 100);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 30000);

server.listen(PORT, '0.0.0.0', () => console.log(`mannayo on ${PORT}`));
