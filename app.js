// Light shell: work, meetups, dates and profile. game.js is fetched only when the plaza opens.
const $ = id => document.getElementById(id);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') || k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const won = n => n.toLocaleString('ko-KR') + '원';
const when = t => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
const localInput = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---- virtual residents (never shown as real people) ----
const RESIDENTS = [
  { id: 'suji', name: '수지', area: '연남동', age: 27, ageMode: 'decade', job: '프리랜서 디자이너', bio: '낮에는 카페에서 작업하고 저녁엔 산책해요.', wants: ['커피', '산책', '친구'], look: { hair: '#5a3825', top: '#f2688b' }, lines: ['오늘 작업 끝! 커피 한잔 어때요?', '분수 앞이 제일 시원해요.'] },
  { id: 'minho', name: '민호', area: '합정동', age: 31, ageMode: 'five', job: '백엔드 개발자', bio: '재택 3년 차. 점심 메이트를 찾아요.', wants: ['식사', '공부', '친구'], look: { hair: '#1f1f24', top: '#3f78c9' }, lines: ['점심 뭐 먹을지 고민이에요.', '사무실에서 집중 타이머 써 봤어요?'] },
  { id: 'jiwoo', name: '지우', area: '홍대', age: 25, ageMode: 'exact', job: '대학원생', bio: '스터디룸 단골. 보드게임 좋아해요.', wants: ['공부', '취미', '커피'], look: { hair: '#8a5a2b', top: '#58a86b' }, lines: ['강의실에서 같이 공부해요!', '풀밭의 말랑이들 귀엽지 않아요?'] },
  { id: 'hana', name: '하나', area: '망원동', age: 34, ageMode: 'hidden', job: '베이커리 운영', bio: '빵 굽고 시장 구경하는 게 낙이에요.', wants: ['식사', '친구', '산책'], look: { hair: '#2d1b14', top: '#ffd23f' }, lines: ['망원시장 가 봤어요?', '빵 냄새 나지 않아요?'] },
  { id: 'dojun', name: '도준', area: '연남동', age: 29, ageMode: 'decade', job: '영상 편집자', bio: '진지하게 만날 사람을 찾고 있어요.', wants: ['소개팅', '커피', '취미'], look: { hair: '#30303a', top: '#8b6bd6', hat: '#2b3350' }, lines: ['안녕하세요, 자주 보이네요!', '영화 좋아하세요?'] },
  { id: 'yerin', name: '예린', area: '상수동', age: 28, ageMode: 'five', job: '간호사', bio: '쉬는 날엔 사람 만나는 게 좋아요.', wants: ['소개팅', '식사', '산책'], look: { hair: '#7a3b2e', top: '#ffffff' }, lines: ['오늘 쉬는 날이에요!', '강변 산책 코스 추천해 줄까요?'] },
  { id: 'taeo', name: '태오', area: '합정동', age: 38, ageMode: 'decade', job: '1인 사업가', bio: '일 얘기, 동네 얘기 환영해요. 연애 신청은 사양합니다.', wants: ['친구', '공부', '식사'], look: { hair: '#555', top: '#d6705c' }, lines: ['요즘 사업 어떠세요?', '조용히 일하기엔 사무실이 최고죠.'] }
];
const KINDS = ['커피', '식사', '산책', '친구', '공부', '취미', '소개팅'];
const HATS = [['', '없음', 0], ['#e2502f', '빨간 모자', 20], ['#2f7fc1', '파란 모자', 20], ['#ffc933', '황금 모자', 60]];

// ---- saved state ----
const KEY = 'mannayo.v1';
const fresh = () => ({
  me: null, coins: 0, wallet: 50000, kills: 0, questDone: false, hats: [''],
  tasks: [], sessions: [], focusDone: [], flowers: [], workStart: null, focusEnd: null, quiet: false,
  links: {}, follows: {}, talks: {}, dates: [],
  meetups: [
    { id: 'm1', title: '연남동 아침 커피', kind: '커피', at: Date.now() + 26 * HOUR, place: '연남동 경의선숲길', max: 4, people: ['수지', '하나'], host: '수지' },
    { id: 'm2', title: '조용히 같이 일해요', kind: '공부', at: Date.now() + 50 * HOUR, place: '합정역 근처 카페', max: 6, people: ['민호', '태오', '지우'], host: '민호' }
  ]
});
let S, seen = null, unsaved = false;   // seen: the stored text this tab last read or wrote
try { seen = localStorage.getItem(KEY); S = { ...fresh(), ...JSON.parse(seen) }; } catch { S = fresh(); }
// Take over what another tab stored. Objects keep their identity, so open dialogs still point at live data.
function adopt(o, n) {
  for (const k of Object.keys(o)) if (!(k in n)) delete o[k];
  for (const [k, v] of Object.entries(n)) o[k] = blend(o[k], v);
  return o;
}
function blend(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) { a.splice(0, a.length, ...b.map(x => { const y = x?.id && a.find(z => z?.id === x.id); return y ? adopt(y, x) : x; })); return a; }
  return a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b) ? adopt(a, b) : b;
}
// Three-way merge, used only while this tab holds changes it could not store yet.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function merge(base, mine, theirs, key) {
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (key === 'date') return theirs;   // one agreement, one outcome
  if (['coins', 'wallet', 'kills'].includes(key) && typeof base === 'number') return theirs + mine - base;
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const old = base || [], find = (l, x) => l.find(y => y.id === x.id);
    if (![...mine, ...theirs].some(x => x?.id)) return [...theirs, ...mine.slice(old.length).filter(x => typeof x !== 'string' || !theirs.includes(x))];
    return [...mine.filter(x => !find(old, x) && !find(theirs, x)), ...theirs.filter(x => find(mine, x) || !find(old, x)).map(x => find(mine, x) ? merge(find(old, x), find(mine, x), x, key === 'dates' ? 'date' : '') : x)];
  }
  if (mine && theirs && typeof mine === 'object' && typeof theirs === 'object') return Object.fromEntries([...new Set([...Object.keys(theirs), ...Object.keys(mine)])].map(k => [k, merge(base?.[k], mine[k], theirs[k], k)]));
  return mine;
}
// Money follows from what both tabs did, so the same date, hat or quest never counts twice.
function mergeAll(base, mine, theirs) {
  const all = merge(base, mine, theirs), both = (l, x) => !(base[l] || []).includes(x) && mine[l].includes(x) && theirs[l].includes(x);
  all.wallet = all.dates.reduce((n, d) => n - (d.deposit || 0) + (d.back || 0), fresh().wallet);
  for (const [c, , price] of HATS) if (both('hats', c)) all.coins += price;
  if (!base.questDone && mine.questDone && theirs.questDone) all.coins -= 30;
  return all;
}
// True when another tab had stored something newer, which this tab now shows.
function sync() {
  let raw; try { raw = localStorage.getItem(KEY); } catch { return false; }
  if (raw === seen) return false;
  if (raw === null || !tab) { location.reload(); return true; }
  try {
    const next = { ...fresh(), ...JSON.parse(raw) };
    adopt(S, unsaved ? JSON.parse(JSON.stringify(mergeAll({ ...fresh(), ...JSON.parse(seen) }, S, next))) : next);
  } catch { return false; }
  seen = raw; draw(); hud(); showSoon();
  return true;
}
function warn(on) { unsaved = on; $('unsaved').hidden = !on; }
// False when nothing was stored. Callers must not report success then.
function save() {
  if (sync() && !unsaved) { toast('다른 창에서 바뀐 기록을 불러왔어요. 방금 한 일을 다시 해 주세요.'); return false; }
  const raw = JSON.stringify(S);
  try { localStorage.setItem(KEY, raw); } catch { warn(true); toast(''); return false; }
  seen = raw; warn(false); return true;
}
addEventListener('storage', e => { if (e.key === KEY || e.key === null) sync(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
$('resave').onclick = () => { if (save()) toast('저장했어요.'); };
setInterval(() => { if (unsaved) save(); }, 5000);
const rel = id => S.follows[id] ||= {};
const dateStates = id => S.dates.filter(d => d.with === id).map(d => d.state);
const resident = id => RESIDENTS.find(r => r.id === id);

let toastTimer;
const note = $('toast');
// An open dialog covers the page, so the message moves inside it.
function toast(t) { ($('box').open ? $('box') : document.body).append(note); note.textContent = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => { note.textContent = ''; }, 3200); }
$('box').addEventListener('close', () => document.body.append(note));
function open(...kids) { $('box').replaceChildren(...kids, ...(note.parentNode === $('box') ? [note] : [])); if (!$('box').open) $('box').showModal(); $('box').scrollTop = 0; }
const close = () => $('box').close();
const closeBtn = (t = '닫기') => h('button', { type: 'button', className: 'plain', onclick: close }, t);
const field = (name, input) => h('label', {}, name, input);
const pick = (id, items, value) => { const s = h('select', { id }, items.map(([v, t]) => h('option', { value: v }, t))); s.value = value; return s; };
function face(look) {
  const box = (bg, l, t, w, hh) => h('i', { style: `background:${bg};left:${l}px;top:${t}px;width:${w}px;height:${hh}px` });
  return h('div', { className: 'face', 'aria-hidden': 'true' }, box(look.top, 8, 38, 36, 14), box('#f3c9a5', 12, 14, 28, 26), box(look.hat || look.hair, 10, 8, 32, 12), box('#222', 18, 25, 4, 6), box('#222', 30, 25, 4, 6));
}

// ---- navigation ----
const TABS = [['plaza', '광장'], ['work', '업무'], ['meetup', '모임'], ['date', '만남'], ['mine', '내 공간']];
let tab = null;
function go(next) {
  tab = next;
  $('nav').replaceChildren(h('strong', {}, '만나요!'),
    ...TABS.map(([id, t]) => h('button', { onclick: () => go(id), 'aria-current': id === (tab === 'room' ? 'work' : tab) ? 'page' : null }, t)),
    h('small', {}, '시험판. 주민은 모두 가상이고 돈은 모의 금액이에요.'));
  $('plaza').hidden = tab !== 'plaza'; $('page').hidden = tab === 'plaza';
  window.MannayoNet?.sit(tab === 'room');
  if (tab === 'plaza') startGame(); else { if (tab === 'room') window.MannayoNet?.resume(); else window.MannayoNet?.pause(); window.MannayoGame?.stop(); draw(); $('page').scrollTop = 0; }
  showSoon();
}
let drawn = null;
// Rebuilding the same page keeps text that was typed but not submitted.
const draw = () => {
  if (tab === 'plaza') { drawn = tab; return; }
  const boxes = () => [...$('page').querySelectorAll('input:not([type=checkbox])')], old = drawn === tab ? boxes() : [], at = old.indexOf(document.activeElement);
  $('page').replaceChildren(...PAGES[tab]().filter(Boolean)); drawn = tab;
  boxes().forEach((b, i) => { b.was = b.value; if (old[i] && old[i].value !== old[i].was) b.value = old[i].value; if (i === at) b.focus(); });
};
const update = () => { const ok = save(); draw(); hud(); showSoon(); return ok; };
// For timers: the work and room pages hold half-typed text, so they are not rebuilt behind the user's back.
const refresh = () => { const ok = save(); if (tab !== 'work' && tab !== 'room') draw(); hud(); showSoon(); return ok; };

// ---- plaza ----
let loading;
function startGame() {
  hud();
  loading ||= script('map.js').then(() => script('game.js')).then(() => MannayoGame.init($('world'), {
    friend: friendCard, moved: (x, y, dir) => window.MannayoNet?.moved(x, y, dir),
    profile, blocked: id => !!rel(id).blocked, myLook: () => S.me.look,
    myLabel: () => (S.me.showArea && S.me.area ? S.me.area + ' ' : '') + S.me.name,
    answer: (id, text) => {
      if (/안녕|하이|반가/.test(text)) return '안녕하세요! 반가워요.';
      if (/커피|밥|식사|산책|만나/.test(text)) return '좋아요! 저를 눌러서 "만나요"를 보내 주세요.';
      if (/\?|？|뭐|어디|왜/.test(text)) return '음, 저는 가상 주민이라 잘 몰라요.';
      return ['그렇군요!', '오, 재밌네요.', '더 얘기해 줘요.'][text.length % 3];
    },
    enter: id => id === 'class' ? openRoom() : go({ office: 'work', cafe: 'meetup', home: 'mine' }[id]),
    defeat: () => {
      S.coins += 3; S.kills++;
      if (S.kills >= 5 && !S.questDone) { S.questDone = true; S.coins += 30; if (save()) toast('첫 퀘스트 완료! 코인 30개를 받았어요. 내 공간에서 모자를 사 보세요.'); }
      save(); hud();
    }
  }, RESIDENTS));
  loading.then(() => { if (tab === 'plaza') { MannayoGame.start(); const c = invited(); if (window.MannayoNet) MannayoNet.resume(); else if (c) joinPlaza(c); } }).catch(() => { loading = null; toast('광장을 불러오지 못했어요. 광장을 다시 눌러 주세요.'); });
}
const script = src => new Promise((ok, no) => document.head.append(h('script', { src, onload: ok, onerror: no })));

// ---- plaza with invited friends ----
const invited = () => location.hash.match(/^#p=([a-z0-9]{10,20})$/)?.[1];
// Opening another invite link while the app is open changes only the address, without a reload.
addEventListener('hashchange', () => {
  const c = invited();
  if (!c || !S.me || c === window.MannayoNet?.code) return;
  close(); joinPlaza(c).then(() => { if (tab !== 'plaza' && tab !== 'room') go('plaza'); });
});
let netState = 'off';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => (b % 36).toString(36)).join('');
function showNet() {
  const n = window.MannayoGame?.debug.friends.size || 0;
  $('net').textContent = { on: `친구 광장, 근처에 ${n}명`, lost: '다시 연결하는 중', full: '광장이 가득 찼어요', off: '친구와 같이하기' }[netState];
}
// Half-typed text belongs to the plaza it was typed in, so it can never be sent to other people. Kept only until the page closes.
const drafts = {}, roomInput = () => document.querySelector('#roomTalk input');
function swapDrafts(from, to) {
  if (from === to) return;
  if (from) drafts[from] = [$('sayText').value, roomInput()?.value || ''];
  const [say, talk] = drafts[to] || ['', ''];
  $('sayText').value = say; if (roomInput()) roomInput().value = talk;
}
function joinPlaza(code) {
  return (window.MannayoNet ? Promise.resolve() : script('net.js')).then(() => {
    Object.assign(MannayoNet, { me: () => S.me, count: showNet, notice: toast, room: gotRoom, heard: roomHeard, spoke: id => { const name = friendName(id); if (name) spoke = [{ id, name, at: Date.now() }, ...spoke.filter(p => p.id !== id)].slice(0, 8); }, classes: l => { classes = l; showClasses(); showSoon(); }, status: s => { netState = s; if (s !== 'on') { room = null; classes = classes.map(c => ({ ...c, link: '' })); } showNet(); showRoom(); showClasses(); showSoon(); } });
    MannayoNet.sit(tab === 'room');
    history.replaceState(null, '', '#p=' + code);
    room = null; roomChat = []; classes = []; spoke = []; swapDrafts(MannayoNet.code, code); MannayoNet.join(code); if (tab === 'room') draw();
  }).catch(() => toast('친구 광장을 불러오지 못했어요. 다시 눌러 주세요.'));
}
const movePlaza = () => { const c = newCode(); joinPlaza(c).then(() => { if (window.MannayoNet?.code === c) friendsBox(); }); };   // show the link only once the plaza is ready
let spoke = [];   // people who talked in the last 10 minutes, so someone who left can still be reported
const friendName = id => room?.list.find(p => p.id === id)?.label || window.MannayoGame?.nameOf(id) || spoke.find(p => p.id === id)?.name;
const unsent = typed => toast('연결이 끊겨서 보내지 못했어요. ' + (typed ? '입력한 글은 남아 있어요.' : '잠시 뒤 다시 눌러 주세요.'));
function friendsBox() {
  const code = window.MannayoNet?.code, recent = spoke.filter(p => p.at > Date.now() - 600000);
  if (code) {
    const link = h('input', { readOnly: true, value: location.origin + location.pathname + '#p=' + code, 'aria-label': '초대 링크' });
    return open(h('h3', {}, '친구 광장'), h('p', { className: 'sub' }, '링크를 아는 사람은 누구나 들어올 수 있어요. 믿는 성인 친구에게만 보내고, 다른 사람에게 전하지 말아 달라고 해 주세요.'), link,
      h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => { link.select(); navigator.clipboard?.writeText(link.value).then(() => toast('초대 링크를 복사했어요.'), () => {}); } }, '링크 복사'),
        h('button', { onclick: () => { MannayoNet.quit(); classes = []; showSoon(); history.replaceState(null, '', location.pathname); close(); draw(); } }, '혼자 있기'), closeBtn()),
      recent.length > 0 && h('p', { className: 'sub' }, '최근에 말한 사람이에요. 나간 뒤에도 10분 동안 신고하거나 차단할 수 있어요.'),
      recent.length > 0 && h('div', { className: 'row' }, recent.map(p => h('button', { onclick: () => friendCard(p.id), 'aria-label': p.name + ', 신고와 차단' }, p.name))));
  }
  open(h('h3', {}, '친구와 같이하기'), h('p', {}, '나만의 광장을 만들고 링크로 친구를 초대하세요. 같은 광장에서 서로 보이고 말풍선으로 대화할 수 있어요.'),
    h('p', { className: 'sub' }, '친구에게는 닉네임, 공개한 동네, 캐릭터만 보여요.'),
    h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => {
      movePlaza();
    } }, '광장 만들기'), closeBtn()));
}
function friendCard(id) {
  const name = friendName(id);
  if (!name) return;
  const why = h('input', { maxLength: 200, placeholder: '무슨 일이 있었나요?', 'aria-label': '신고 이유' });
  open(h('h3', {}, name), h('p', { className: 'sub' }, '초대 링크로 접속한 사용자예요. 이름만으로는 신원을 확인할 수 없어요.'), why,
    h('div', { className: 'row' }, h('button', { onclick: () => { if (MannayoNet.report(id, why.value)) close(); else unsent(why.value); } }, '신고'),
      h('button', { className: 'bad', onclick: () => { if (confirm(`${name}님을 차단할까요? 서로 보이지 않아요.`)) { if (!MannayoNet.block(id)) return unsent(); spoke = spoke.filter(p => p.id !== id); afterBlock(); } } }, '차단'), closeBtn()));
}
// Without accounts a blocked person can clear the browser and return on the same link, so offer a new one.
function afterBlock() {
  open(h('h3', {}, '차단했어요'), h('p', {}, '이제 서로 보이지 않고 말도 들리지 않아요.'),
    h('p', { className: 'sub' }, '차단한 사람도 이 링크를 알면 다른 기기나 이름으로 다시 들어올 수 있어요. 걱정되면 새 광장으로 옮기고, 믿는 친구에게만 새 링크를 보내세요.'),
    h('div', { className: 'row' }, h('button', { className: 'main', onclick: movePlaza }, '새 광장으로 옮기기'), closeBtn('여기 있기')));
}
$('net').onclick = friendsBox;
$('toRoom').onclick = () => openRoom();

// ---- focus room: friends share one timer, talk only during breaks ----
let room = null, roomChat = [], classes = [];
function showClasses() {
  if (!$('classes')) return;
  $('classes').replaceChildren(...(classes.length ? [...classes].sort((a, b) => a.at - b.at).map(c => h('li', {},
    h('div', {}, h('h3', {}, c.title), h('span', { className: 'sub' }, `${when(c.at)}, ${c.name}, 신청 ${c.count}명`)),
    /^https:\/\//.test(c.link || '') && h('a', { className: 'btn', href: c.link, target: '_blank', rel: 'noopener noreferrer' }, '강의 들어가기'),
    c.mine ? h('button', { className: 'bad', onclick: () => { if (confirm('이 강의를 취소할까요?') && !MannayoNet.act({ t: 'class-del', id: c.id })) unsent(); } }, '강의 취소')
      : h('button', { onclick: () => { if (!MannayoNet.act({ t: 'class-join', id: c.id, on: !c.joined })) unsent(); } }, c.joined ? '신청 취소' : '신청하기')))
    : [h('li', { className: 'sub' }, '아직 열린 강의가 없어요.')]));
}
// One reminder per class, from 10 minutes before to 10 minutes after the start. Never during focus.
// While disconnected the class may have been cancelled, so the link gives way to a button that reconnects.
let soonKey = '';
function showSoon() {
  const now = Date.now(), told = S.told || [];
  const quiet = tab === 'room' && room?.phase === 'focus' || S.focusEnd > now || !window.MannayoNet?.code || !S.me;
  const c = quiet ? null : [...classes].sort((a, b) => a.at - b.at).find(c => (c.mine || c.joined) && Math.abs(c.at - now) <= 600000 && !told.includes(c.id));
  const text = c && (c.at > now ? `${c.title}, ${Math.ceil((c.at - now) / 60000)}분 뒤에 시작해요.` : `${c.title}, 시작했어요.`);
  const link = c && MannayoNet.online && /^https:\/\//.test(c.link || ''), key = c ? c.id + text + link : '';
  if (key === soonKey) return;
  soonKey = key;
  const done = () => { S.told = [...told, c.id].slice(-30); save(); showSoon(); };
  $('soon').replaceChildren(...(c ? [h('p', {}, text), h('div', { className: 'row' },
    link ? h('a', { className: 'btn main', href: c.link, target: '_blank', rel: 'noopener noreferrer', onclick: () => setTimeout(done) }, '강의 들어가기') : h('button', { className: 'main', onclick: openRoom }, '작업실에서 확인'), h('button', { onclick: done }, '닫기'))] : []));
}
setInterval(showSoon, 5000);
function newClass() {
  const title = h('input', { required: true, maxLength: 40, placeholder: '예: 포토샵 기초' }), link = h('input', { type: 'url', required: true, maxLength: 300, pattern: 'https://.+', placeholder: 'https://' });
  const at = h('input', { type: 'datetime-local', required: true, value: localInput(Date.now() + 24 * HOUR), min: localInput(Date.now()) });
  open(h('form', { onsubmit: e => { e.preventDefault(); if (MannayoNet.act({ t: 'class-add', title: title.value, at: new Date(at.value).getTime(), link: link.value })) close(); else unsent(true); } },
    h('h3', {}, '강의 열기'), h('p', { className: 'sub' }, '초대받은 친구에게 제목과 시간이 보여요. 회의 링크는 신청한 사람에게만 보여요.'),
    field('제목', title), h('br'), field('시간', at), h('br'), field('회의 링크', link),
    h('p', { className: 'sub' }, '강의 정보와 닉네임은 서버에 저장되고 강의 하루 뒤에 지워져요.'),
    h('div', { className: 'row' }, h('button', { className: 'main' }, '열기'), closeBtn('취소'))));
}
function openRoom() {
  const c = invited();
  go('room');
  if (!window.MannayoNet?.code && c) joinPlaza(c);
}
function gotRoom(m) {
  if (room?.phase === 'focus' && m.phase === 'rest') { if (!(Date.now() - S.focusDone[S.focusDone.length - 1] < 60000)) { S.focusDone.push(Date.now()); bloom(); } if (save()) toast('25분 집중 완료! 내 정원에 꽃이 피었어요. 5분 쉬어요.'); }
  room = { ...m, end: Date.now() + m.left };
  showRoom(); showSoon();
}
function roomHeard(id, text) { const p = room?.list.find(x => x.id === id); if (p) { roomChat = [...roomChat.slice(-49), [p.label, text]]; showRoom(); } }
const FLOWERS = ['#e2502f', '#f2688b', '#d99a00', '#8b6bd6', '#2f7fc1'];
const bloom = () => S.flowers.push(Math.random() * FLOWERS.length | 0);
const focusToday = () => S.focusDone.filter(t => new Date(t).toDateString() === new Date().toDateString()).length;
function showRoom() {
  if (tab !== 'room' || !$('roomClock')) return;
  const phase = room?.phase;
  $('roomCount').textContent = room ? `${room.list.length}명이 함께 있어요. 오늘 같이 집중 ${focusToday()}번` : { full: '자리가 가득 찼어요.' }[netState] || '연결하는 중이에요.';
  $('roomState').textContent = { focus: '집중하는 중. 대화는 쉬는 시간에 열려요.', rest: '쉬는 시간이에요. 이야기 나눠요.', idle: room?.host ? '준비되면 시작해 주세요.' : room?.stuck ? '방장이 보이지 않아요. 새 작업실에서 바로 시작할 수 있어요.' : '방장이 시작하면 함께 집중해요.' }[phase] || '';
  $('roomStart').hidden = !(phase === 'idle' && room.host);
  $('roomNew').hidden = !(phase === 'idle' && room.stuck);
  $('roomTalk').hidden = !room || phase === 'focus';
  $('seats').replaceChildren(...(room?.list || []).map((p, i) => {
    const kids = [face(p.look), h('span', {}, p.me ? p.label + ' (나)' : p.label)];
    return h('li', {}, p.me ? h('div', { className: 'seat' }, kids) : h('button', { className: 'seat', onclick: () => friendCard(p.id), 'aria-label': p.label + ', 신고와 차단' }, kids));
  }));
  $('roomLog').replaceChildren(...(roomChat.length ? roomChat.map(([n, t]) => h('p', {}, h('b', {}, n + ' '), t)) : [h('p', { className: 'sub' }, '첫 인사를 건네 보세요.')]));
  $('roomLog').scrollTop = $('roomLog').scrollHeight;
  roomClock();
}
function roomClock() { if ($('roomClock')) $('roomClock').textContent = mmss(room && room.phase !== 'idle' ? room.end - Date.now() : 25 * 60000); }
function hud() {
  showNet();
  $('coins').textContent = `코인 ${S.coins}`;
  $('quest').textContent = S.questDone ? `잡은 말랑이 ${S.kills}` : `퀘스트: 풀밭에서 말랑이 잡기 ${S.kills}/5`;
}
$('sayForm').onsubmit = e => {
  e.preventDefault();
  const t = $('sayText').value.trim();
  if (!t || !window.MannayoGame) return;
  if (window.MannayoNet?.code && !MannayoNet.say(t)) return unsent(true);   // keep the text until friends can hear it
  if (!MannayoGame.say(t) && !window.MannayoNet?.online) toast('가까이에 듣는 사람이 없어요.');
  $('sayText').value = ''; $('sayText').blur();
};
$('hit').onclick = () => window.MannayoGame?.attack();

// ---- resident profile, follow, whisper ----
function profile(id) {
  const r = resident(id), f = rel(id), talk = canWhisper(f, dateStates(id)), age = ageText(r.age, r.ageMode);
  if (f.blocked) return;
  open(
    h('div', { className: 'who' }, face(r.look), h('div', {}, h('h3', {}, r.name), h('span', { className: 'sub' }, `가상 주민, ${r.area}`))),
    h('p', {}, r.bio),
    h('p', { className: 'sub' }, [age, r.job].filter(Boolean).join(', '), h('br'), '관심: ' + r.wants.join(', ')),
    h('p', { className: 'sub' }, talk ? '만나기로 한 사이예요. 귓속말을 할 수 있어요.' : '"만나요"를 보내고 상대가 받아들이면 귓속말이 열려요.'),
    h('div', { className: 'row' },
      h('button', { className: 'main', onclick: () => ask(id) }, '만나요'),
      h('button', { disabled: !talk, onclick: () => whisper(id) }, '귓속말')),
    h('div', { className: 'row' },
      h('button', { className: 'bad', onclick: () => { if (confirm(`${r.name}님을 차단할까요? 광장에서도 보이지 않아요.`)) { S.follows[id] = { blocked: true }; close(); update(); } } }, '차단'), closeBtn()));
  $('box').dataset.id = id;
}
function whisper(id, draft = '') {
  const r = resident(id), log = S.talks[id] ||= [], input = h('input', { maxLength: 200, 'aria-label': '귓속말', autocomplete: 'off', value: draft });
  const list = h('div', { className: 'talk' }, log.length ? log.map(m => h('p', {}, h('b', {}, m.me ? '나 ' : r.name + ' '), m.text)) : h('p', { className: 'sub' }, '첫 귓속말을 보내 보세요.'));
  open(h('h3', {}, `${r.name}님과 귓속말`), list,
    h('form', { className: 'row', onsubmit: e => {
      e.preventDefault(); const t = input.value.trim(); if (!t || !canWhisper(rel(id), dateStates(id))) return;
      (S.talks[id] ||= []).push({ me: true, text: t }, { text: '(가상 주민의 자동 답장) 고마워요! 광장에서 또 봐요.' }); whisper(id, save() || unsaved ? '' : input.value);
    } }, input, h('button', { className: 'main' }, '보내기')),
    h('div', { className: 'row' }, closeBtn()));
  $('box').dataset.id = ''; list.scrollTop = list.scrollHeight; input.focus();
}

// ---- date requests ----
function ask(id) {
  const r = resident(id);
  if (S.dates.some(d => d.with === id && ['asked', 'accepted', 'confirmed'].includes(d.state))) { close(); go('date'); return toast(`${r.name}님과 진행 중인 약속이 있어요.`); }
  const wait = (rel(id).declinedAt || 0) + 24 * HOUR - Date.now();
  if (wait > 0) return toast(`${r.name}님이 거절했어요. 하루 뒤에 다시 신청할 수 있어요.`);
  const kind = pick('kind', KINDS.map(k => [k, k]), r.wants[0]);
  open(h('h3', {}, `${r.name}님에게 만나요 보내기`), h('p', { className: 'sub' }, '상대가 받아들여야 시간과 장소를 정할 수 있어요.'),
    field('무엇을 할까요', kind),
    h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => {
      const d = { id: uid(), with: id, kind: kind.value, state: 'asked' };
      S.dates.unshift(d); close(); if (update()) toast('신청을 보냈어요.'); setTimeout(() => answer(d.id), 3000);
    } }, '신청하기'), closeBtn('취소')));
  $('box').dataset.id = '';
}
function answer(did) {
  const d = S.dates.find(x => x.id === did);
  if (!d || d.state !== 'asked') return;
  const r = resident(d.with), yes = r.wants.includes(d.kind) && !rel(d.with).blocked;
  d.state = yes ? 'accepted' : 'declined';
  if (!yes) rel(d.with).declinedAt = Date.now();
  if ($('box').open && $('box').dataset.id === d.with) profile(d.with);
  if (refresh()) toast(yes ? `${r.name}님이 받아들였어요! 만남에서 약속을 정하세요.` : `${r.name}님이 정중히 거절했어요.`);
}
function plan(d) {
  const at = h('input', { type: 'datetime-local', required: true, value: localInput(Date.now() + 24 * HOUR), min: localInput(Date.now()) });
  const place = h('input', { required: true, maxLength: 60, placeholder: '예: 연남동 ○○카페 2호점' });
  const dep = pick('dep', [0, 5000, 10000, 30000].map(n => [n, n ? won(n) : '없음']), 5000);
  open(h('form', { onsubmit: e => {
    e.preventDefault();
    if (d.state !== 'accepted') return close();   // already settled in another tab
    const t = new Date(at.value).getTime(), n = Number(dep.value);
    if (!(t > Date.now())) return toast('지금보다 뒤의 시간을 골라 주세요.');
    if (n > S.wallet) return toast('모의 잔액이 부족해요.');
    S.wallet -= n; Object.assign(d, { at: t, place: place.value.trim(), deposit: n, state: 'confirmed' });
    const ok = update(); if (ok || unsaved) close();   // after a clash the form stays as typed
    if (ok) toast('가상 주민이 조건에 동의했어요. 약속이 확정됐어요.');
  } }, h('h3', {}, '약속 정하기'), h('p', { className: 'sub' }, '사람이 많은 공개된 장소를 추천해요.'),
    field('날짜와 시간', at), h('br'), field('정확한 장소', place), h('br'), field('예약금 (모의 금액)', dep),
    h('p', { className: 'sub' }, h('br'), '약속 5시간 전까지 취소하면 전액 돌려받고, 그 뒤로 1시간마다 20%씩 줄어요.'),
    h('div', { className: 'row' }, h('button', { className: 'main' }, '이대로 정하기'), closeBtn('취소'))));
}
function finish(d, outcome, text) {
  if (d.state !== 'confirmed') return close();
  const back = settle(outcome, d.deposit, d.at, Date.now());
  S.wallet += back; Object.assign(d, { state: 'done', result: text, back });
  close(); if (update()) toast(`${text}. ${won(back)}을 돌려받았어요.`);
}
function cancel(d) {
  const r = refund(d.deposit, d.at, Date.now());
  open(h('h3', {}, '약속을 취소할까요?'),
    h('p', {}, `지금 취소하면 ${r.rate}%인 ${won(r.mine)}을 돌려받고, ${won(r.theirs)}은 상대에게 가요.`),
    h('p', { className: 'sub' }, '위협을 느끼거나 응급 상황이면 안전 취소를 쓰세요. 언제든 전액 돌려받아요.'),
    h('div', { className: 'row' }, h('button', { className: 'bad', onclick: () => finish(d, 'i_cancel', '약속을 취소했어요') }, '취소하기'),
      h('button', { onclick: () => finish(d, 'safety', '안전 취소했어요') }, '안전 취소'), closeBtn('돌아가기')));
}

// ---- pages ----
let clock;
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const span = ms => { const m = Math.floor(ms / 60000); return m >= 60 ? `${m / 60 | 0}시간 ${m % 60}분` : `${m}분`; };
function tickClock() {
  roomClock();
  if (S.focusEnd && Date.now() >= S.focusEnd) { S.focusEnd = null; bloom(); if (refresh()) toast('25분 집중 완료! 내 정원에 꽃이 피었어요. 잠깐 쉬어요.'); }
  if ($('focus')) $('focus').textContent = mmss(S.focusEnd ? S.focusEnd - Date.now() : 25 * 60000);
  if ($('focusGo')) $('focusGo').textContent = S.focusEnd ? '그만하기' : '집중 시작';
}
setInterval(tickClock, 1000);

const PAGES = {
  room() {
    const back = h('button', { onclick: () => go('work') }, '나가기');
    if (!window.MannayoNet?.code && !invited()) return [
      h('h1', {}, '같이 집중하는 작업실'), h('p', {}, '친구와 같은 타이머로 25분 집중하고 5분 쉬어요. 집중하는 동안에는 대화가 닫혀서 방해받지 않아요.'),
      h('p', { className: 'sub' }, '초대 링크를 아는 사람만 들어와요. 닉네임, 공개한 동네, 캐릭터만 보이고 할 일은 보이지 않아요.'),
      h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => {
        joinPlaza(newCode());
      } }, '작업실 만들기'), back)];
    const input = h('input', { maxLength: 60, placeholder: '쉬는 시간 대화', 'aria-label': '작업실 대화', autocomplete: 'off' });
    setTimeout(() => { showRoom(); showClasses(); });
    return [
      h('h1', {}, '같이 집중하는 작업실'), h('p', { className: 'sub', id: 'roomCount' }),
      h('div', { className: 'row' }, h('button', { onclick: friendsBox }, '친구 초대'), back),
      h('div', { className: 'big', id: 'roomClock' }), h('p', { id: 'roomState', role: 'status' }),
      h('button', { className: 'main', id: 'roomStart', hidden: true, onclick: () => { if (!MannayoNet.start()) unsent(); } }, '같이 집중하기'),
      h('button', { className: 'main', id: 'roomNew', hidden: true, onclick: () => { joinPlaza(newCode()); toast('새 작업실이에요. 친구를 다시 초대해 주세요.'); } }, '새 작업실 만들기'),
      h('ul', { id: 'seats', 'aria-label': '함께 있는 사람' }),
      h('div', { id: 'roomTalk', hidden: true }, h('div', { className: 'talk', id: 'roomLog' }),
        h('form', { className: 'row', onsubmit: e => {
          e.preventDefault(); const t = input.value.trim(); if (!t) return;
          if (!MannayoNet.say(t)) return unsent(true);
          roomChat = [...roomChat.slice(-49), ['나', t]]; input.value = ''; showRoom();
        } }, input, h('button', { className: 'main' }, '보내기'))),
      h('h2', {}, '친구 강의'), h('ul', { className: 'list', id: 'classes' }), h('button', { onclick: newClass }, '강의 열기')
    ];
  },
  work() {
    const today = new Date().toDateString(), done = S.sessions.filter(s => new Date(s.from).toDateString() === today).reduce((n, s) => n + s.to - s.from, 0);
    const input = h('input', { maxLength: 100, placeholder: '할 일 적기', 'aria-label': '할 일', autocomplete: 'off' });
    const due = h('input', { type: 'date', 'aria-label': '마감일', style: 'flex:0 1 160px' });
    const link = (key, name) => {
      const i = h('input', { type: 'url', placeholder: 'https://', value: S.links[key] || '', 'aria-label': name + ' 링크' });
      const ok = /^https:\/\//.test(S.links[key] || '');
      return h('div', {}, h('label', {}, name), h('div', { className: 'row' }, i, h('button', { onclick: () => {
        if (i.value && !/^https:\/\/\S+$/.test(i.value.trim())) return toast('https://로 시작하는 주소를 넣어 주세요.');
        S.links[key] = i.value.trim(); if (update()) toast('저장했어요.');
      } }, '저장'), ok && h('a', { className: 'btn', href: S.links[key], target: '_blank', rel: 'noopener noreferrer' }, '열기')));
    };
    setTimeout(tickClock);
    return [
      h('h1', {}, '업무'), h('p', { className: 'sub' }, '여기 있는 동안 광장은 완전히 멈춰서 컴퓨터를 느리게 하지 않아요.'),
      h('button', { className: 'main', onclick: openRoom }, '친구와 같이 집중하기'),
      h('div', { className: 'grid' },
        h('div', {}, h('h2', {}, '오늘 일한 시간'), h('div', { className: 'big' }, span(done + (S.workStart ? Date.now() - S.workStart : 0))),
          h('p', { className: 'sub' }, S.workStart ? `${new Date(S.workStart).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 시작했어요.` : '아직 시작 전이에요.'),
          h('button', { className: S.workStart ? '' : 'main', onclick: () => { if (S.workStart) { S.sessions.push({ from: S.workStart, to: Date.now() }); S.workStart = null; } else S.workStart = Date.now(); update(); } }, S.workStart ? '업무 종료' : '업무 시작')),
        h('div', {}, h('h2', {}, '집중 타이머'), h('div', { className: 'big', id: 'focus' }), h('p', { className: 'sub' }, '25분 동안 한 가지만 해요.'),
          h('button', { id: 'focusGo', onclick: () => { S.focusEnd = S.focusEnd ? null : Date.now() + 25 * 60000; update(); } }, S.focusEnd ? '그만하기' : '집중 시작'))),
      h('h2', {}, '할 일'),
      h('form', { className: 'row', onsubmit: e => { e.preventDefault(); const t = input.value.trim(); if (!t) return; S.tasks.unshift({ id: uid(), text: t, due: due.value, done: false }); if (save() || unsaved) input.value = due.value = ''; draw(); document.querySelector('#page form input').focus(); } }, input, due, h('button', { className: 'main' }, '추가')),
      h('br'),
      S.tasks.length ? h('ul', { className: 'list' }, S.tasks.map(t => h('li', {},
        h('input', { type: 'checkbox', checked: t.done, 'aria-label': t.text + ' 완료', onchange: () => { t.done = !t.done; update(); } }),
        h('div', { className: t.done ? 'done' : '' }, t.text, t.due && h('span', { className: 'sub' }, `  ${t.due}까지`)),
        h('button', { className: 'plain', 'aria-label': t.text + ' 삭제', onclick: () => { S.tasks = S.tasks.filter(x => x !== t); update(); } }, '삭제')))) : h('p', { className: 'sub' }, '오늘 할 일을 하나 적어 보세요.'),
      h('h2', {}, '회의와 강의'), h('p', { className: 'sub' }, '쓰던 화상회의 주소를 저장해 두고 바로 여세요.'),
      h('div', { className: 'grid' }, link('meeting', '회의실'), link('lecture', '강의실'))
    ];
  },
  meetup() {
    const sorted = [...S.meetups].sort((a, b) => a.at - b.at);
    return [
      h('h1', {}, '모임'), h('p', { className: 'sub' }, '커피, 식사, 산책, 공부. 소개팅이 아니어도 좋아요.'),
      h('button', { className: 'main', onclick: newMeetup }, '모임 만들기'), h('h2', {}, '열려 있는 모임'),
      sorted.length ? h('ul', { className: 'list' }, sorted.map(m => {
        const mine = m.host === '나', joined = m.people.includes('나'), full = m.people.length >= m.max, past = m.at < Date.now();
        return h('li', {}, h('div', {}, h('h3', {}, m.title), h('span', { className: 'sub' }, `${m.kind}, ${when(m.at)}`, h('br'), `${m.place}, ${m.people.length}/${m.max}명 (${m.people.join(', ')})`)),
          mine ? h('button', { className: 'bad', onclick: () => { if (confirm('이 모임을 취소할까요?')) { S.meetups = S.meetups.filter(x => x !== m); update(); } } }, '모임 취소')
            : h('button', { disabled: past || full && !joined, onclick: () => { m.people = joined ? m.people.filter(p => p !== '나') : [...m.people, '나']; if (update()) toast(joined ? '참가를 취소했어요.' : '참가했어요!'); } }, past ? '지난 모임' : joined ? '참가 취소' : full ? '자리 없음' : '같이해요'));
      })) : h('p', { className: 'sub' }, '첫 모임을 만들어 보세요.')
    ];
  },
  date() {
    const STATE = { asked: '답을 기다리는 중', accepted: '받아들였어요. 약속을 정하세요.', declined: '이번엔 어렵대요', confirmed: '약속 확정' };
    const list = S.dates.filter(d => !rel(d.with).blocked || d.state === 'confirmed');
    return [
      h('h1', {}, '만남'), h('p', { className: 'sub' }, `서로 원할 때만 약속이 잡혀요. 모의 잔액 ${won(S.wallet)}`),
      h('h2', {}, '내 약속'),
      list.length ? h('ul', { className: 'list' }, list.map(d => h('li', {},
        h('div', {}, h('h3', {}, `${resident(d.with).name}님과 ${d.kind}`), h('span', { className: 'sub' },
          d.state === 'done' ? `${d.result}, ${won(d.back)} 돌려받음` : STATE[d.state],
          d.at && h('br'), d.at && `${when(d.at)}, ${d.place}, 예약금 ${won(d.deposit)}`)),
        d.state === 'accepted' && h('button', { className: 'main', onclick: () => plan(d) }, '약속 정하기'),
        d.state === 'confirmed' && [
          h('a', { className: 'btn', href: 'https://map.naver.com/p/search/' + encodeURIComponent(d.place), target: '_blank', rel: 'noopener noreferrer' }, '지도'),
          h('button', { onclick: () => result(d) }, '결과 체험'), h('button', { className: 'plain', onclick: () => cancel(d) }, '취소')]))) : h('p', { className: 'sub' }, '아직 약속이 없어요. 아래에서 마음에 드는 주민에게 신청해 보세요.'),
      h('h2', {}, '동네 주민'),
      h('ul', { className: 'list' }, RESIDENTS.map(r => rel(r.id).blocked
        ? h('li', {}, h('div', { className: 'sub' }, `${r.name}님을 차단했어요.`), h('button', { onclick: () => { S.follows[r.id] = {}; update(); } }, '차단 해제'))
        : h('li', {}, face(r.look), h('div', {}, h('h3', {}, r.name), h('span', { className: 'sub' }, `${r.area}, 관심: ${r.wants.join(', ')}`)), h('button', { onclick: () => profile(r.id) }, '프로필'))))
    ];
  },
  mine() {
    const m = S.me;
    return [
      h('div', { className: 'who' }, face(m.look), h('div', {}, h('h1', {}, m.name), h('span', { className: 'sub' }, `코인 ${S.coins}, 잡은 말랑이 ${S.kills}`))),
      h('h2', {}, '남에게 보이는 내 프로필'),
      h('p', {}, [m.name, m.showArea && m.area, ageText(m.age, m.ageMode), m.showJob && m.job].filter(Boolean).join(', '), h('br'), m.bio || '소개가 아직 없어요.'),
      h('button', { onclick: editMe }, '프로필과 공개 설정 바꾸기'), privacy(),
      h('h2', {}, '내 정원'), h('p', { className: 'sub' }, S.flowers.length ? `집중해서 피운 꽃 ${S.flowers.length}송이` : '25분 집중을 마치면 꽃이 한 송이씩 피어요. 혼자 해도 같이 해도 좋아요.'),
      S.flowers.length > 0 && h('div', { className: 'garden', 'aria-hidden': 'true' }, S.flowers.slice(-60).map(c => h('span', { style: 'color:' + FLOWERS[c] }, '✿'))),
      h('h2', {}, '모자 가게'), h('p', { className: 'sub' }, '광장 풀밭에서 말랑이를 잡으면 코인을 받아요.'),
      h('div', { className: 'row' }, HATS.map(([c, n, price]) => {
        const own = S.hats.includes(c), on = (m.look.hat || '') === c;
        return h('button', { disabled: on || !own && S.coins < price, onclick: () => { if (!own) { S.coins -= price; S.hats.push(c); } m.look.hat = c; update(); } }, on ? `${n} (착용 중)` : own ? n : `${n}, 코인 ${price}`);
      })),
      h('h2', {}, '문의'), h('p', {}, '고장, 신고, 개인정보 문의는 ', mail(), '로 보내 주세요.'),
      h('h2', {}, '내 데이터'), h('p', { className: 'sub' }, '프로필, 할 일, 약속, 꽃과 코인은 이 기기의 브라우저에만 저장돼요.'),
      h('div', { className: 'row' }, h('button', { onclick: () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })), download: 'mannayo-data.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } }, '내보내기'), h('button', { className: 'bad', onclick: () => { if (confirm('모든 기록을 지우고 처음부터 시작할까요? 되돌릴 수 없어요.')) { localStorage.removeItem(KEY); location.reload(); } } }, '모두 지우기'))
    ];
  }
};
function result(d) {
  open(h('h3', {}, '만남 결과 체험'), h('p', { className: 'sub' }, '시험판에서는 결과를 골라 정산이 어떻게 되는지 볼 수 있어요.'),
    h('div', { className: 'row' }, h('button', { className: 'main', onclick: () => finish(d, 'attended', '둘 다 참석했어요') }, '둘 다 참석'),
      h('button', { onclick: () => finish(d, 'they_noshow', '상대가 오지 않았어요') }, '상대 노쇼'), h('button', { onclick: () => finish(d, 'mutual', '합의해서 취소했어요') }, '합의 취소'), closeBtn()));
}
function newMeetup() {
  const title = h('input', { required: true, maxLength: 40 }), kind = pick('mk', KINDS.filter(k => k !== '소개팅').map(k => [k, k]), '커피');
  const at = h('input', { type: 'datetime-local', required: true, value: localInput(Date.now() + 24 * HOUR), min: localInput(Date.now()) }), place = h('input', { required: true, maxLength: 60 });
  const max = h('input', { type: 'number', min: 2, max: 10, value: 4, required: true });
  open(h('form', { onsubmit: e => {
    e.preventDefault(); const t = new Date(at.value).getTime();
    if (!(t > Date.now())) return toast('지금보다 뒤의 시간을 골라 주세요.');
    S.meetups.push({ id: uid(), title: title.value.trim() || kind.value, kind: kind.value, at: t, place: place.value.trim(), max: Number(max.value), people: ['나'], host: '나' });
    const ok = update(); if (ok || unsaved) close();
    if (ok) toast('모임을 만들었어요.');
  } }, h('h3', {}, '모임 만들기'), h('br'), field('제목', title), h('br'), field('종류', kind), h('br'), field('날짜와 시간', at), h('br'), field('장소', place), h('br'), field('정원', max),
    h('div', { className: 'row' }, h('button', { className: 'main' }, '만들기'), closeBtn('취소'))));
}
// The saved local profile already distinguishes first entry from a return visit.
function welcome() {
  const action = (title, detail, run) => h('button', {
    type: 'button', onclick: () => { close(); run(); }
  }, title, h('small', {}, detail));
  const hunt = () => {
    $('hit').focus();
    loading?.then(() => {
      if (tab !== 'plaza') return;
      MannayoGame.walkToField();
      toast('풀밭으로 이동해요. 말랑이 가까이에서 공격 버튼이나 스페이스를 누르세요.');
    }).catch(() => toast('광장을 다시 열어 주세요.'));
  };
  open(h('section', { className: 'welcome', 'aria-labelledby': 'welcomeTitle' },
    h('h2', { id: 'welcomeTitle' }, '무엇부터 해 볼까요?'),
    action('친구 초대', '우리만의 광장 링크 만들기', friendsBox),
    action('같이 집중하기', '25분 집중하고 5분 쉬기', openRoom),
    action('풀밭에서 말랑이 잡기', '풀밭까지 자동으로 걸어가기', hunt),
    closeBtn('닫고 광장 둘러보기')));
}

const mail = () => h('a', { href: 'mailto:sjo2001@naver.com' }, 'sjo2001@naver.com');
// Says only what the code does today. Change it together with server.mjs.
const privacy = () => h('details', { className: 'privacy' }, h('summary', {}, '내 정보는 어떻게 쓰이나요?'), h('ul', {},
  h('li', {}, '프로필, 꽃, 코인은 이 기기에만 저장돼요. 브라우저 기록을 지우면 사라져요.'),
  h('li', {}, '친구 광장에 들어가면 닉네임, 공개한 동네, 캐릭터가 서버를 거쳐 같은 광장 사람에게 보여요. 나이, 직업, 소개는 보내지 않아요.'),
  h('li', {}, '대화는 저장하지 않아요. 나간 사람의 마지막 말 10개만 신고할 수 있게 10분 동안 기억해요. 신고가 들어오면 신고 이유, 신고된 사람의 닉네임과 마지막 말 10개를 확인을 위해 서버에 보관해요.'),
  h('li', {}, '강의를 열면 제목, 시간, 회의 링크, 닉네임이 서버에 저장되고 강의 하루 뒤에 지워져요.'),
  h('li', {}, '신고, 차단, 강의 신청을 구분하려고 이 기기의 번호를 알아볼 수 없게 바꿔 함께 저장해요.'),
  h('li', {}, '접속할 때 인터넷 주소(IP)를 접속 수 제한에 잠깐 쓰고, 만나요는 따로 저장하지 않아요.'),
  h('li', {}, '문의: ', mail())));
function editMe() {
  const m = S.me || { look: { hair: '#30303a', top: '#17a398', hat: '' }, ageMode: 'decade', showArea: false, showJob: false }, first = !S.me;
  const name = h('input', { required: true, maxLength: 10, value: m.name || '' }), age = h('input', { type: 'number', min: 19, max: 99, required: true, value: m.age || '' });
  const area = h('input', { maxLength: 12, value: m.area || '', placeholder: '예: 연남동' }), job = h('input', { maxLength: 20, value: m.job || '' }), bio = h('textarea', { rows: 2, maxLength: 120, value: m.bio || '' });
  const mode = pick('am', [['exact', '정확한 나이'], ['five', '5살 단위'], ['decade', '연령대만'], ['hidden', '비공개']], m.ageMode);
  const sa = h('input', { type: 'checkbox', checked: m.showArea }), sj = h('input', { type: 'checkbox', checked: m.showJob });
  const hair = h('input', { type: 'color', value: m.look.hair, style: 'height:42px' }), top = h('input', { type: 'color', value: m.look.top, style: 'height:42px' });
  open(h('form', { onsubmit: e => {
    e.preventDefault(); name.value = name.value.replace(/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0]/g, '').trim(); if (!/[^\s\u200d\ufe0f]/.test(name.value)) { name.focus(); return toast('닉네임을 적어 주세요.'); }
    S.me = { name: name.value.trim(), age: Number(age.value), ageMode: mode.value, area: area.value.trim(), showArea: sa.checked, job: job.value.trim(), showJob: sj.checked, bio: bio.value.trim(), look: { hair: hair.value, top: top.value, hat: m.look.hat } };
    const ok = save(); if (ok || unsaved) close(); else return;
    go(first ? 'plaza' : tab);
    if (first && !invited()) welcome();
  } }, h('h1', {}, first ? '만나요!' : '프로필'), h('p', { className: 'sub' }, first ? '일하고, 모이고, 만나다. 우리의 두 번째 동네. 19세 이상만 쓸 수 있어요.' : '공개할 것만 골라 주세요.'),
    h('div', { className: 'grid' }, field('닉네임', name), field('나이', age), field('나이 공개', mode), field('동네', area), field('직업', job), field('머리 색', hair), field('옷 색', top)),
    field('소개', bio), h('div', { className: 'row' }, h('label', {}, sa, ' 동네 공개'), h('label', {}, sj, ' 직업 공개')), first && privacy(),
    h('div', { className: 'row' }, h('button', { className: 'main' }, first ? '동네로 들어가기' : '저장'), !first && closeBtn('취소'))));
}

$('box').addEventListener('cancel', e => { if (!S.me) e.preventDefault(); });
$('box').addEventListener('close', () => { if (!S.me) $('box').showModal(); });   // browsers close it anyway on a second Escape or back, which left an empty page
for (const d of S.dates) if (d.state === 'asked') setTimeout(() => answer(d.id), 3000);
if (S.me) go('plaza'); else editMe();
