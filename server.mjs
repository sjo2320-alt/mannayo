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
const MAX_PEOPLE = 100, MAX_PLAZAS = 200, PER_ADDRESS = 100, MAX_ALL = 1000;   // phones on one carrier or a whole office can share an address
const SPEED = 170, HEAR = 260, SEE = 900;    // px per second, px, px
const FOCUS = Number(process.env.FOCUS_MS) || 25 * 60000, REST = Number(process.env.REST_MS) || 5 * 60000;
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
let nextId = Date.now() % 1e9,   // ids from before a restart must not point at someone else
  nextSeat = 1;
// Blank or direction-changing letters make empty, copied or mirrored names.
const UNSEEN = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0]/g;
const clean = (v, n) => { const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(UNSEEN, '').trim().slice(0, n); return /[^\s\u200d\ufe0f]/.test(s) ? s : ''; };
const color = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
const send = (p, m) => { if (p.ws.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(JSON.stringify(m)); };
const hidden = (a, b) => a.blocks.has(b.key) || b.blocks.has(a.key);
const near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d;
const card = p => ({ id: p.id, x: p.x, y: p.y, dir: p.dir, label: p.label, look: p.look });

// Focus room: one per plaza. The server owns the clock, so everyone (and anyone who reconnects) sees the same time left.
const seated = plaza => [...plaza.values()].filter(p => p.seat).sort((a, b) => a.seat - b.seat);
function sendRoom(plaza) {
  const people = seated(plaza), { phase, end } = plaza.room;
  for (const me of people) send(me, { t: 'room', phase, left: Math.max(0, end - Date.now()), host: people[0] === me, stuck: hidden(people[0], me),   // stuck: the host is blocked, so nobody visible can start
   
    list: people.filter(p => p === me || !hidden(p, me)).map(p => ({ id: p.id, label: p.label, look: p.look, me: p === me })) });
}

// Invite-only classes. Kept on disk because they are booked ahead. The meeting link goes only to the host and people signed up.
const BOOK = path.join(DATA, 'classes.json'), DAY = 86400000;
let books = {};
try { books = JSON.parse(fs.readFileSync(BOOK, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') { console.error('classes not loaded', e.message); try { fs.renameSync(BOOK, BOOK + '.bad'); } catch {} } }   // keep the unreadable file
function saveBooks(snapshot = books) {
  try {
    fs.writeFileSync(BOOK + '.tmp', JSON.stringify(snapshot));
    fs.renameSync(BOOK + '.tmp', BOOK);
    return true;
  } catch (e) {
    console.error('classes not saved', e.message);
    return false;
  }
}
const bookOf = code => createHash('sha256').update(code).digest('hex').slice(0, 24);
function sendClasses(plaza, book) {
  for (const me of plaza.values()) send(me, { t: 'classes', list: (books[book] || []).filter(c => !c.banned.includes(me.key) && !me.blocks.has(c.host)).map(c => {
    const mine = c.host === me.key, joined = c.people.includes(me.key);
    return { id: c.id, title: c.title, at: c.at, name: c.name, count: c.people.length, mine, joined, link: mine || joined ? c.link : undefined };
  }) });
}
function ban(book, host, key) { for (const c of books[book] || []) if (c.host === host && !c.banned.includes(key)) { c.banned.push(key); c.people = c.people.filter(k => k !== key); } }
function classAction(m, me, book, now) {
  const next = { ...books };
  const list = (books[book] || []).map(entry => ({ ...entry })), c = list.find(x => x.id === m.id);
  if (m.t === 'class-add') {
    const title = clean(m.title, 40), link = String(m.link ?? '').trim(), at = Number(m.at);
    if (!title || link.length > 300 || !/^https:\/\/[^\s"<>]+$/.test(link) || !(at > now && at < now + 90 * DAY)) return '강의 내용을 다시 확인해 주세요.';
    if (list.filter(x => x.host === me.key).length >= 3 || list.length >= 20 || !books[book] && Object.keys(books).length >= 500) return '지금은 강의를 더 열 수 없어요.';
    next[book] = [...list, { id: createHash('sha256').update(me.key + now + Math.random()).digest('hex').slice(0, 12), title, link, at, host: me.key, name: me.label, people: [], banned: [...me.blocks] }];
  } else if (!c || c.banned.includes(me.key)) return '없는 강의예요.';
  else if (m.t === 'class-del') { if (c.host !== me.key) return '연 사람만 취소할 수 있어요.'; next[book] = list.filter(x => x !== c); if (!next[book].length) delete next[book]; }
  else if (m.t === 'class-join') {
    if (c.host === me.key) return;
    next[book] = list;
    c.people = c.people.filter(k => k !== me.key);
    if (m.on) { if (c.people.length >= 30) return '자리가 가득 찼어요.'; c.people.push(me.key); }
  }
  if (!saveBooks(next)) return '저장하지 못했어요. 다시 시도해 주세요.';
  books = next;
}
setInterval(() => {
  let changed = false;
  for (const [b, list] of Object.entries(books)) { const keep = list.filter(c => c.at > Date.now() - DAY); if (keep.length !== list.length) { changed = true; if (keep.length) books[b] = keep; else delete books[b]; } }
  if (changed) saveBooks();
}, 600000);

const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
let told = false;
server.on('upgrade', (req, socket, head) => {
  if (!told) { told = true; console.log('forwarded hops', String(req.headers['x-forwarded-for'] || '').split(',').filter(Boolean).length); }   // a count only, never the address
  let host; try { host = new URL(req.headers.origin).host; } catch {}
  const ip = String(req.headers['x-forwarded-for'] || socket.remoteAddress).split(',').at(-1).trim();
  if (req.url !== '/ws' || host !== (req.headers['x-forwarded-host'] || req.headers.host) || wss.clients.size >= MAX_ALL || (addresses.get(ip) || 0) >= PER_ADDRESS) return socket.destroy();
  wss.handleUpgrade(req, socket, head, ws => {
    addresses.set(ip, (addresses.get(ip) || 0) + 1);
    ws.on('close', () => { const n = addresses.get(ip) - 1; n ? addresses.set(ip, n) : addresses.delete(ip); });
    connect(ws, ip);
  });
});

// A flood of reports must not fill the disk that the chat shares. Phones can share an address, so the limit is wide.
const reports = new Map(), REPORTS = Number(process.env.REPORTS_A_DAY) || 5000;   // everyone together: about 6 MB a day at most
setInterval(() => reports.clear(), DAY);

function connect(ws, ip) {
  let me = null, plaza = null, code = '', book = '';
  ws.alive = true;
  const wait = setTimeout(() => { if (!me) ws.close(); }, 10000);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  let second = 0, count = 0;
  // A malformed or flooding client loses its own connection. It must never take the server down for everyone.
  ws.on('message', raw => {
    const s = Math.floor(Date.now() / 1000);
    if (s !== second) { second = s; count = 0; }
    if (++count > 120) return ws.close();
    try { receive(raw); } catch (e) { console.error('bad message', e.message); ws.close(); }
  });
  function receive(raw) {
    let m; try { m = JSON.parse(raw); } catch { return ws.close(); }
    if (!m || typeof m !== 'object') return ws.close();
    if (!me) return m.t === 'hello' ? hello(m) : ws.close();
    const now = Date.now();
    if (m.t === 'move') move(m, now);
    else if (m.t === 'ping') send(me, { t: 'pong' });
    else if (m.t === 'sit') {
      if (!!me.seat === !!m.on || now - me.sat < 300 && m.on) return;
      me.sat = now; me.seat = m.on ? nextSeat++ : 0; sendRoom(plaza);
    } else if (['class-add', 'class-join', 'class-del'].includes(m.t)) {
      if (now - me.acted < 200) return;
      me.acted = now;
      const problem = classAction(m, me, book, now);
      if (problem) send(me, { t: 'notice', text: problem }); else sendClasses(plaza, book);
    } else if (m.t === 'start') {
      if (plaza.room.phase !== 'idle' || seated(plaza)[0] !== me) return;
      plaza.room = { phase: 'focus', end: now + FOCUS }; sendRoom(plaza);
    }
    else if (m.t === 'say') {
      const text = clean(m.text, 60);
      if (!text || now - me.said < 700 || me.seat && plaza.room.phase === 'focus') return;
      me.said = now; me.lines = [...me.lines.slice(-9), text];
      for (const p of plaza.values()) if (p !== me && !!p.seat === !!me.seat && (me.seat || near(p, me, HEAR)) && !hidden(p, me)) send(p, { t: 'say', id: me.id, text });
    } else if (m.t === 'block' || m.t === 'report') {
      const here = plaza.get(m.id), p = here || plaza.left.find(x => x.id === m.id);   // someone may say something and leave
      if (!p) return send(me, { t: 'notice', text: '나간 지 오래된 사람이라 처리하지 못했어요. 문의 메일로 알려 주세요.' });
      if (p === me) return;
      if (m.t === 'report') {
        if (now - me.reported < 5000) return send(me, { t: 'notice', text: '방금 신고를 보냈어요. 또 보내려면 5초 뒤에 다시 눌러 주세요.' });
        const sent = (reports.get(ip) || 0) + 1;
        if (sent > 100 || (reports.get('all') || 0) >= REPORTS) return send(me, { t: 'notice', text: '오늘 보낼 수 있는 신고를 다 썼어요. 문의 메일로 알려 주세요.' });
        reports.set(ip, sent); reports.set('all', (reports.get('all') || 0) + 1); me.reported = now;
        const line = { at: new Date(now).toISOString(), plaza: createHash('sha256').update(code).digest('hex').slice(0, 12), by: me.key, who: p.key, name: p.label, reason: clean(m.reason, 200), lastLines: p.lines };
        fs.appendFile(path.join(DATA, 'reports.jsonl'), JSON.stringify(line) + '\n', e => {
          if (!e) { console.log('report saved'); return send(me, { t: 'reported' }); }
          console.error('report not saved', e.code);
          me.reported = 0; for (const k of [ip, 'all']) reports.set(k, Math.max(0, (reports.get(k) || 0) - 1));   // so they can try again at once
          send(me, { t: 'notice', text: '신고를 저장하지 못했어요. 다시 보내 주세요. 계속 안 되면 문의 메일로 알려 주세요.' });
        });
      } else if (me.blocks.size < 200) {
        me.blocks.add(p.key);
        send(me, { t: 'blocked', key: p.key }); send(me, { t: 'gone', id: p.id }); if (here) send(p, { t: 'gone', id: me.id });
        sendRoom(plaza); ban(book, me.key, p.key); if (!saveBooks()) send(me, { t: 'notice', text: '차단은 됐지만 저장하지 못했어요. 잠시 뒤 다시 접속해 주세요.' }); sendClasses(plaza, book);
      }
    }
  }
  ws.on('close', () => {
    clearTimeout(wait);
    if (!me) return;
    plaza.delete(me.id);
    if (me.lines.length) {   // kept in memory for 10 minutes so they can still be reported
      const gone = { id: me.id, key: me.key, label: me.label, lines: me.lines }, from = plaza;
      from.left = [...from.left.slice(-49), gone]; setTimeout(() => { from.left = from.left.filter(x => x !== gone); }, 600000);
    }
    for (const p of plaza.values()) send(p, { t: 'gone', id: me.id });
    if (me.seat) sendRoom(plaza);
    if (!plaza.size) { plaza.emptyAt = Date.now(); if (plaza.room.phase === 'idle') plazas.delete(code); }
  });

  function hello(m) {
    code = String(m.code); const name = clean(m.name, 10) || (m.name ? '이름 없음' : ''), secret = String(m.secret);
    if (!/^[a-z0-9]{10,20}$/.test(code) || !name || secret.length < 16 || secret.length > 64) return ws.close();
    plaza = plazas.get(code);
    if (!plaza && plazas.size >= MAX_PLAZAS) for (const [c, p] of plazas) if (!p.size) { plazas.delete(c); break; }
    if (!plaza && plazas.size >= MAX_PLAZAS || plaza && plaza.size >= MAX_PEOPLE) { ws.send('{"t":"full"}'); return ws.close(); }
    if (!plaza) { plazas.set(code, plaza = new Map()); plaza.room = { phase: 'idle', end: 0 }; plaza.left = []; plaza.emptyAt = Date.now(); }
    let x, y; do { x = Math.round((14 + Math.random() * 11) * T); y = Math.round((15.3 + Math.random() * 2) * T); } while (!free(x, y));
    const area = clean(m.area, 12);
    me = { ws, id: nextId++, key: createHash('sha256').update(secret).digest('hex').slice(0, 24), label: (area ? area + ' ' : '') + name,
      look: { hair: color(m.look?.hair, '#30303a'), top: color(m.look?.top, '#17a398'), hat: color(m.look?.hat, '') },
      x, y, dir: 0, at: Date.now(), slack: 60, said: 0, reported: 0, seat: 0, sat: 0, acted: 0, lines: [], dirty: false, seen: new Set(),
      blocks: new Set((Array.isArray(m.blocks) ? m.blocks : []).filter(k => /^[0-9a-f]{24}$/.test(k)).slice(0, 200)) };
    plaza.set(me.id, me);
    send(me, { t: 'welcome', id: me.id, x, y });
    clearTimeout(wait);
    book = bookOf(code); for (const k of me.blocks) ban(book, me.key, k);
    sendClasses(plaza, book);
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
setInterval(() => {
  const now = Date.now();
  for (const [code, plaza] of plazas) {
    const r = plaza.room;
    if (!plaza.size && now - plaza.emptyAt > 120000) { plazas.delete(code); continue; }   // a refresh must not lose the timer
    if (r.phase === 'idle' || now < r.end) continue;
    plaza.room = r.phase === 'focus' ? { phase: 'rest', end: r.end + REST } : { phase: 'idle', end: 0 };
    sendRoom(plaza);
  }
}, 500);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 15000);

server.listen(PORT, '0.0.0.0', () => console.log(`mannayo on ${PORT}`));
