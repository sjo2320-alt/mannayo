// 2D plaza. Loaded only when the plaza tab opens; draws nothing while stopped or hidden.
(() => {
  const { T, W, H, PLACES, FIELD, map, solid, free } = MannayoMap, FRAME = 1000 / 30;
  // iPhones that stay on iOS 15 cannot draw rounded boxes; square ones keep the plaza working.
  CanvasRenderingContext2D.prototype.roundRect ||= function (x, y, w, h) { this.rect(x, y, w, h); };
  const TILE = { g: 0, p: 1, w: 2, t: 3, f: 4, x: 5 };

  // ---- art: files in assets/ replace the built-in drawing when they exist ----
  const art = {};
  for (const n of ['characters', 'tiles', 'buildings']) {
    const im = new Image();
    im.onload = () => { art[n] = im; ground = null; };
    im.src = `assets/${n}.png`;
  }
  let ground = null;
  function drawGround() {
    ground = document.createElement('canvas'); ground.width = W * T; ground.height = H * T;
    const c = ground.getContext('2d'); c.imageSmoothingEnabled = false;
    const box = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i * T, y = j * T, k = map[j][i];
      if (art.tiles) {
        c.drawImage(art.tiles, 0, 0, T, T, x, y, T, T);
        if (TILE[k]) c.drawImage(art.tiles, TILE[k] * T, 0, T, T, x, y, T, T);
        continue;
      }
      box('#8cc56a', x, y, T, T);
      for (let n = 0; n < 4; n++) box('#7ab659', x + (rnd() * 28 | 0), y + (rnd() * 28 | 0), 2, 4);
      if (k === 'p') {
        box('#dccfae', x, y, T, T); box('#cbbc97', x, y + 15, T, 2); box('#cbbc97', x + (j % 2 ? 8 : 22), y, 2, 15);
      } else if (k === 'w') {
        box('#4fb0d8', x, y, T, T); box('#8ed4ee', x + 5, y + 8, 12, 2); box('#8ed4ee', x + 14, y + 21, 10, 2);
      } else if (k === 't') {
        box('#6b4a2f', x + 13, y + 20, 6, 10); box('#2f7a45', x + 3, y + 4, 26, 18); box('#3f9657', x + 6, y + 1, 18, 12); box('#5cb46d', x + 9, y + 4, 6, 4);
      } else if (k === 'f') {
        for (const [a, b, q] of [[6, 8, '#f2688b'], [20, 6, '#ffd23f'], [13, 20, '#fff'], [24, 22, '#f2688b']]) { box(q, x + a, y + b, 6, 6); box('#f7a928', x + a + 2, y + b + 2, 2, 2); }
      } else if (k === 'x') { box('#a77a4b', x, y + 10, T, 4); box('#a77a4b', x, y + 20, T, 4); box('#80592f', x + 13, y + 5, 6, 24); }
    }
    PLACES.forEach((p, n) => {
      const x = p.x * T, y = p.y * T;
      if (art.buildings) c.drawImage(art.buildings, n * 256, 0, 256, 160, x, y, 256, 160);
      else {
        box(p.color, x, y + 40, 256, 120); box(p.roof, x - 6, y, 268, 46); box('#00000022', x, y + 46, 256, 5);
        for (const a of [18, 62, 168, 212]) { box('#fff', x + a - 2, y + 74, 30, 34); box('#a9e0f2', x + a, y + 76, 26, 30); box('#fff', x + a + 12, y + 76, 2, 30); }
        box('#4a3426', x + 104, y + 94, 48, 66); box('#6e4e38', x + 108, y + 98, 40, 62); box('#ffc933', x + 140, y + 128, 4, 6);
      }
      c.font = 'bold 18px "Malgun Gothic", sans-serif'; c.textAlign = 'center';
      box('#12302b', x + 78, y + 10, 100, 28); c.fillStyle = '#ffc933'; c.fillText(p.name, x + 128, y + 30);
    });
  }
  function drawPerson(c, a, i) {
    const x = Math.round(a.x), y = Math.round(a.y), step = a.moving ? 1 + (Math.floor(a.walk / 8) % 2) : 0;
    c.fillStyle = '#00000030'; c.beginPath(); c.ellipse(x, y + 5, 11, 4, 0, 0, 7); c.fill();
    if (art.characters) { c.drawImage(art.characters, (i % 8) * 96 + step * T, a.dir * T, T, T, x - 16, y - 26, T, T); return; }
    const box = (col, dx, dy, w, h) => { c.fillStyle = col; c.fillRect(x + dx, y + dy, w, h); };
    const l = step === 1 ? -3 : 0, r = step === 2 ? -3 : 0, k = a.look;
    box('#2b3350', -7, -4 + l, 6, 9); box('#2b3350', 1, -4 + r, 6, 9);
    box(k.top, -9, -15, 18, 13); box(k.top, -12, -14 - r, 4, 9); box(k.top, 8, -14 - l, 4, 9);
    box('#f3c9a5', -8, -29, 16, 15); box(k.hair, -9, -32, 18, 7);
    if (a.dir === 3) box(k.hair, -9, -28, 18, 12);
    else {
      if (a.dir === 1) box(k.hair, 4, -27, 5, 9); else if (a.dir === 2) box(k.hair, -9, -27, 5, 9);
      if (a.dir !== 2) box('#222', -5, -22, 2, 4);
      if (a.dir !== 1) box('#222', 3, -22, 2, 4);
    }
    if (k.hat) { box(k.hat, -10, -35, 20, 6); box(k.hat, a.dir === 1 ? -14 : -6, -30, a.dir === 0 ? 12 : 18, 2); }
  }

  // ---- world ----
  let cv, c, hooks, raf = 0, last = 0, now = 0, me, folk = [], slimes = [], keys = {}, path = [], target = null, inside = null, swing = 0, paused = true, friends = new Map(), sent = 0;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const person = (x, y, look) => ({ x, y, look, dir: 0, walk: 0, moving: false, say: '', until: 0 });
  const speak = (a, text) => { a.say = text.length > 60 ? text.slice(0, 60) + '…' : text; a.until = now + 2500 + text.length * 70; };

  function walk(a, dx, dy, speed) {
    const len = Math.hypot(dx, dy); a.moving = false;
    if (!len) return false;
    dx = dx / len * speed; dy = dy / len * speed;
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
    if (free(a.x + dx, a.y)) { a.x += dx; a.moving = true; }
    if (free(a.x, a.y + dy)) { a.y += dy; a.moving = true; }
    a.walk += speed;
    return a.moving;
  }
  function route(a, x, y) {                // breadth-first search over tiles
    const s = Math.floor(a.y / T) * W + Math.floor(a.x / T), g = Math.floor(y / T) * W + Math.floor(x / T);
    if (solid(g % W, g / W | 0)) return [];
    const from = new Map([[s, s]]), q = [s];
    for (let i = 0; i < q.length && !from.has(g); i++) for (const d of [1, -1, W, -W]) {
      const n = q[i] + d;
      if (!from.has(n) && !solid(n % W, n / W | 0)) { from.set(n, q[i]); q.push(n); }
    }
    const out = [];
    if (from.has(g)) for (let n = g; n !== s; n = from.get(n)) out.unshift({ x: (n % W) * T + 16, y: (n / W | 0) * T + 16 });
    return out;
  }
  function follow(a, list, speed) {
    const p = list[0];
    if (Math.hypot(p.x - a.x, p.y - a.y) <= speed) { list.shift(); return; }
    if (!walk(a, p.x - a.x, p.y - a.y, speed)) list.length = 0;
  }
  function spawnSlime(s) {
    do { s.x = (FIELD.x + 1.5 + Math.random() * (FIELD.w - 3)) * T; s.y = (FIELD.y + 1.5 + Math.random() * (FIELD.h - 3)) * T; } while (!free(s.x, s.y));
    s.hp = 3; s.dead = 0; s.vx = s.vy = 0; s.think = 0; s.hit = 0;
  }

  function tick() {
    const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (kx || ky) { path = []; target = null; walk(me, kx, ky, 4.4); }
    else if (path.length) follow(me, path, 4.4);
    else me.moving = false;
    if (target && dist(me, target) < 58) { path = []; const t = target; target = null; t.tx == null ? hooks.profile(t.id) : hooks.friend(t.id); }
    // They moved on while I was walking: go after them, or give up. Otherwise the card would pop up much later.
    if (target && !path.length && (target.tx != null && !friends.has(target.id) || !(path = route(me, target.x, target.y)).length)) target = null;

    for (const f of friends.values()) {     // glide towards the last position the server sent
      const dx = f.tx - f.x, dy = f.ty - f.y, len = Math.hypot(dx, dy);
      f.moving = len > 2;
      if (len > 160) { f.x = f.tx; f.y = f.ty; } else if (len > 0) { const s = Math.min(len, Math.max(4.4, len / 5)); f.x += dx / len * s; f.y += dy / len * s; f.walk += s; }
    }
    if (now - sent > 100) { sent = now; hooks.moved(Math.round(me.x), Math.round(me.y), me.dir); }

    const door = PLACES.find(p => Math.abs(me.x - (p.x + 4) * T) < 30 && Math.abs(me.y - (p.y + 5) * T) < 14);
    if (door && inside !== door.id && (me.dir === 3)) { inside = door.id; keys = {}; path = []; hooks.enter(door.id); return; }
    if (!door) inside = null;

    for (const a of folk) {
      if (hooks.blocked(a.id)) continue;
      if (dist(a, me) < 60) {
        a.path = []; a.moving = false;
        const dx = me.x - a.x, dy = me.y - a.y;
        a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
        if (now > a.greet) { a.greet = now + 25000; speak(a, a.lines[Math.random() * a.lines.length | 0]); }
      } else if (a.path.length) follow(a, a.path, 1.6);
      else { a.moving = false; if (now > a.think) { a.think = now + 3000 + Math.random() * 7000; a.path = route(a, a.hx + (Math.random() - .5) * 260, a.hy + (Math.random() - .5) * 180).slice(0, 8); } }
    }
    for (const s of slimes) {
      if (s.dead) { if (now > s.dead) spawnSlime(s); continue; }
      if (now > s.think) { s.think = now + 700 + Math.random() * 1500; const q = Math.random() * 6.3, v = Math.random() < .5 ? 0 : 1.1; s.vx = Math.cos(q) * v; s.vy = Math.sin(q) * v; }
      if (free(s.x + s.vx, s.y)) s.x += s.vx;
      if (free(s.x, s.y + s.vy)) s.y += s.vy;
    }
  }

  function bubble(a) {
    if (now > a.until) return;
    c.font = '13px "Malgun Gothic", sans-serif'; c.textAlign = 'center';
    const lines = []; let line = '';
    for (const ch of a.say) { if (c.measureText(line + ch).width > 150) { lines.push(line); line = ''; } line += ch; }
    lines.push(line);
    const w = Math.max(...lines.map(s => c.measureText(s).width)) + 18, h = lines.length * 17 + 10, x = Math.round(a.x - w / 2), y = Math.round(a.y - 56 - h);
    c.fillStyle = '#fff'; c.strokeStyle = '#12302b'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(x, y, w, h, 8); c.fill(); c.stroke();
    c.fillRect(a.x - 4, y + h - 2, 8, 4);
    c.fillStyle = '#12302b'; lines.forEach((s, i) => c.fillText(s, a.x, y + 18 + i * 17));
  }
  function label(a, text, color) {
    c.font = 'bold 12px "Malgun Gothic", sans-serif'; c.textAlign = 'center';
    c.lineWidth = 3; c.strokeStyle = '#12302b'; c.strokeText(text, a.x, a.y - 40); c.fillStyle = color; c.fillText(text, a.x, a.y - 40);
  }
  function view() {
    const k = cv.width / cv.clientWidth, w = cv.clientWidth, h = cv.clientHeight;
    const clamp = (v, size, max) => size >= max ? (max - size) / 2 : Math.max(0, Math.min(max - size, v));
    return { k, x: Math.round(clamp(me.x - w / 2, w, W * T)), y: Math.round(clamp(me.y - h / 2, h, H * T)), w, h };
  }
  function draw() {
    if (!ground) drawGround();
    const v = view();
    c.setTransform(v.k, 0, 0, v.k, 0, 0); c.imageSmoothingEnabled = false;
    c.fillStyle = '#2f7a45'; c.fillRect(0, 0, v.w, v.h);
    c.translate(-v.x, -v.y); c.drawImage(ground, 0, 0);
    const seen = a => a.x > v.x - 90 && a.x < v.x + v.w + 90 && a.y > v.y - 40 && a.y < v.y + v.h + 120;
    for (const s of slimes) if (!s.dead && seen(s)) {
      const b = Math.sin(now / 180 + s.x) * 2;
      c.fillStyle = '#00000030'; c.beginPath(); c.ellipse(s.x, s.y + 5, 12, 4, 0, 0, 7); c.fill();
      c.fillStyle = now < s.hit ? '#fff' : '#8b6bd6'; c.beginPath(); c.roundRect(s.x - 12, s.y - 13 - b, 24, 18 + b, 8); c.fill();
      c.fillStyle = '#201638'; c.fillRect(s.x - 6, s.y - 6 - b, 3, 5); c.fillRect(s.x + 3, s.y - 6 - b, 3, 5);
      if (s.hp < 3) { c.fillStyle = '#12302b'; c.fillRect(s.x - 13, s.y - 24, 26, 5); c.fillStyle = '#ff6b57'; c.fillRect(s.x - 12, s.y - 23, 8 * s.hp, 3); }
    }
    const all = [...folk.filter(a => !hooks.blocked(a.id)), ...friends.values(), me].filter(seen).sort((a, b) => a.y - b.y);
    for (const a of all) drawPerson(c, a, a === me ? 0 : a.n);
    if (now < swing) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(me.x, me.y - 10, 30, 0, 6.3); c.stroke(); }
    for (const a of all) label(a, a === me ? hooks.myLabel() : a.label, a === me ? '#ffc933' : a.tx == null ? '#fff' : '#9df0d0');
    for (const a of all) bubble(a);
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < FRAME - 2) return;
    last = t; now = t; tick();
    if (!paused) { draw(); G.frames++; }
  }

  // ---- input ----
  const KEY = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]');
  addEventListener('keydown', e => {
    if (paused || typing(e)) return;
    if (KEY[e.code]) { keys[KEY[e.code]] = true; e.preventDefault(); }
    else if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) G.attack(); }
  });
  addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = false; });
  addEventListener('blur', () => { keys = {}; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else if (!paused) run(); });
  const halt = () => { cancelAnimationFrame(raf); raf = 0; keys = {}; };
  const run = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function size() {
    if (!cv || !cv.clientWidth) return;
    const k = Math.min(devicePixelRatio || 1, 2);
    cv.width = cv.clientWidth * k; cv.height = cv.clientHeight * k;
    if (!paused && me) draw();
  }

  const G = window.MannayoGame = {
    frames: 0,
    get running() { return !!raf; },
    init(canvas, h, residents) {
      cv = canvas; c = cv.getContext('2d'); hooks = h;
      me = person(19.5 * T, 16.5 * T, h.myLook());
      const homes = [[14, 11], [24, 11], [15, 16], [25, 15], [8, 9], [33, 9], [19, 21], [12, 25]];
      folk = residents.map((r, i) => {
        const [x, y] = homes[i % homes.length].map(q => q * T + 16);
        return { ...person(x, y, r.look), id: r.id, n: i % 7 + 1, label: `${r.area} ${r.name}`, lines: r.lines, hx: x, hy: y, path: [], think: 0, greet: 0 };
      });
      slimes = Array.from({ length: 5 }, () => { const s = {}; spawnSlime(s); return s; });
      new ResizeObserver(size).observe(cv);
      cv.addEventListener('pointerdown', e => {
        const r = cv.getBoundingClientRect(), v = view(), x = e.clientX - r.left + v.x, y = e.clientY - r.top + v.y;
        document.activeElement?.blur();
        const who = [...friends.values(), ...folk].find(a => !hooks.blocked(a.id) && Math.abs(a.x - x) < 20 && y > a.y - 40 && y < a.y + 12);
        if (who) { target = who; path = dist(me, who) < 58 ? [] : route(me, who.x, who.y); return; }
        target = null;
        if (slimes.some(s => !s.dead && Math.hypot(s.x - x, s.y - y) < 24 && dist(s, me) < 62)) return G.attack();
        const b = PLACES.find(p => x >= p.x * T && x < (p.x + 8) * T && y >= p.y * T && y < (p.y + 5) * T);
        path = b ? route(me, (b.x + 4) * T, (b.y + 5) * T + 16) : route(me, x, y);
        if (b) path.push({ x: (b.x + 4) * T, y: (b.y + 5) * T + 6 });
      });
    },
    start() { paused = false; me.look = hooks.myLook(); size(); if (!document.hidden) run(); },
    stop() { paused = true; halt(); },
    say(text) {
      speak(me, text);
      const near = folk.filter(a => !hooks.blocked(a.id) && dist(a, me) < 150).sort((a, b) => dist(a, me) - dist(b, me))[0];
      if (near) setTimeout(() => speak(near, hooks.answer(near.id, text)), 900);
      return !!near;
    },
    place(x, y) { me.x = x; me.y = y; path = []; target = null; },
    friend(p) {                             // add or update a real person
      const f = friends.get(p.id);
      if (!f) friends.set(p.id, { ...person(p.x, p.y, p.look), id: p.id, n: 1 + p.id % 7, label: p.label, dir: p.dir, tx: p.x, ty: p.y });
      else { f.tx = p.x; f.ty = p.y; f.dir = p.dir; }
    },
    leave(id) {
      id == null ? friends.clear() : friends.delete(id);
      if (target?.tx != null && !friends.has(target.id)) { target = null; path = []; }   // no card for someone who just left
    },
    hear(id, text) { const f = friends.get(id); if (f) speak(f, text); },
    nameOf: id => friends.get(id)?.label,
    walkToField() {
      target = null;
      path = route(me, (FIELD.x + 2.5) * T, (FIELD.y + FIELD.h / 2 + 0.5) * T);
    },
    attack() {
      if (paused || now < swing) return;
      swing = now + 220;
      for (const s of slimes) if (!s.dead && dist(s, me) < 62) {
        s.hp--; s.hit = now + 120;
        const d = dist(s, me) || 1, nx = s.x + (s.x - me.x) / d * 14, ny = s.y + (s.y - me.y) / d * 14;
        if (free(nx, ny)) { s.x = nx; s.y = ny; }
        if (s.hp <= 0) { s.dead = now + 6000; hooks.defeat(); }
      }
    },
    debug: { free, route, solid, PLACES, step(n) { for (let i = 0; i < n; i++) { now += FRAME; tick(); } }, go(x, y) { path = route(me, x, y); return path.length; }, get me() { return me; }, get folk() { return folk; }, get slimes() { return slimes; }, get friends() { return friends; } }
  };
})();
