// Invite-only plaza with real people. Loaded only when someone joins one. Connected only while the plaza is open.
(() => {
  let ws = null, code = '', wanted = false, retry = 0, timer, lastX, lastY, lastDir;
  let seat = false, heard = 0, reporting = false;
  const none = () => {}, idle = { leave: none, place: none, friend: none, hear: none, nameOf: none };
  const G = new Proxy({}, { get: (_, k) => (window.MannayoGame || idle)[k] });   // the plaza may not be loaded yet
  const secret = (() => {
    let s = localStorage.getItem('mannayo.secret');
    if (!s) { s = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('mannayo.secret', s); }
    return s;
  })();
  const blocks = () => { try { return JSON.parse(localStorage.getItem('mannayo.blocks')) || []; } catch { return []; } };
  // false when it could not be sent, so the caller keeps the text
  const send = m => { try { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; } catch { return false; } };

  function connect() {
    clearTimeout(timer);
    if (!wanted || ws) return;
    const s = ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws');
    let full = false;
    s.onopen = () => {
      const m = N.me();
      s.send(JSON.stringify({ t: 'hello', code, secret, blocks: blocks(), name: m.name, area: m.showArea ? m.area : '', look: m.look }));
    };
    s.onmessage = e => {
      if (ws !== s) return;   // a plaza I already left
      const m = JSON.parse(e.data); heard = Date.now();
      if (m.t === 'welcome') { retry = 0; G.leave(); G.place(m.x, m.y); lastX = m.x; lastY = m.y; if (seat) send({ t: 'sit', on: true }); N.status('on'); }
      else if (m.t === 'people') for (const p of m.list) { if (p.label || G.nameOf(p.id)) G.friend(p); N.count(); }
      else if (m.t === 'gone') { G.leave(m.id); N.count(); }
      else if (m.t === 'say') { N.spoke?.(m.id); if (seat) N.heard(m.id, m.text); else G.hear(m.id, m.text); }
      else if (m.t === 'room') N.room(m);
      else if (m.t === 'classes') N.classes(m.list);
      else if (m.t === 'notice') { reporting = false; N.notice(m.text); }
      else if (m.t === 'fix') G.place(m.x, m.y);
      else if (m.t === 'full') { full = true; wanted = false; }
      else if (m.t === 'reported') { reporting = false; N.notice('신고가 접수됐어요.'); }
      else if (m.t === 'blocked') localStorage.setItem('mannayo.blocks', JSON.stringify([...new Set([...blocks(), m.key])]));
    };
    s.onclose = () => {
      if (ws === s) ws = null;
      G.leave();
      if (reporting) { reporting = false; N.notice('신고가 접수됐는지 확인할 수 없어요. 다시 연결되면 한 번 더 신고해 주세요.'); }
      N.status(full ? 'full' : wanted ? 'lost' : 'off');
      if (wanted) timer = setTimeout(connect, Math.min(15000, 1000 * 2 ** retry++));
    };
  }
  // A phone that slept or changed networks can keep a dead connection that still looks open. Ask once and reconnect if nothing comes back.
  function wake() {
    if (document.hidden || !wanted) return;
    if (!ws) { retry = 0; return connect(); }
    if (ws.readyState !== 1) return;
    const s = ws, asked = Date.now(); send({ t: 'ping' });
    setTimeout(() => { if (ws !== s || heard >= asked) return; const end = s.onclose; s.onclose = s.onmessage = null; s.close(); retry = 0; end(); }, 4000);
  }
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);
  const N = window.MannayoNet = {
    me: null, status: null, room: null, heard: null, classes: null, act: send, count: null, notice: null,
    get online() { return ws?.readyState === 1; },
    get code() { return code; },
    join(c) { if (ws) { const old = ws; ws = null; old.onclose = null; old.close(); G.leave(); } code = c; wanted = true; retry = 0; reporting = false; connect(); },
    pause() { wanted = false; clearTimeout(timer); ws?.close(); },
    resume() { if (code) { wanted = true; connect(); } },
    quit() { code = ''; N.pause(); },
    moved(x, y, dir) { if (x !== lastX || y !== lastY || dir !== lastDir) { lastX = x; lastY = y; lastDir = dir; send({ t: 'move', x, y, dir }); } },
    sit(on) { if (seat !== on) { seat = on; send({ t: 'sit', on }); } },
    start: () => send({ t: 'start' }),
    say: text => send({ t: 'say', text }),
    block: id => send({ t: 'block', id }),
    report: (id, reason) => { const ok = send({ t: 'report', id, reason }); reporting ||= ok; return ok; }
  };
})();
