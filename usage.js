// Only fixed event names leave this browser. No analytics identifier.
window.usage = (() => {
  const key = 'mannayo.usage.v1';
  const day = () => Math.floor((Date.now() + 9 * 3600000) / 86400000);
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const enabled = () => Number.isInteger(read()?.start);
  const seen = new Set();
  function emit(event) {
    if (!enabled() || seen.has(event)) return;
    seen.add(event);
    fetch('./usage', { method:'POST', credentials:'omit', mode:'same-origin',
      referrerPolicy:'no-referrer', keepalive:true, headers:{'X-Mannayo-Consent':'1'},
      body:event }).catch(() => {});
  }
  function visit() {
    const state = read();
    if (!enabled() || document.hidden) return;
    emit('visit');
    if (state.last === day()) return;
    try { localStorage.setItem(key, JSON.stringify({...state, last:day()})); } catch { return; }
    if (day() === state.start) emit('first');
    if (day() - state.start === 7) emit('day7');
  }
  function control(first) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = enabled();
    box.onchange = () => {
      try {
        if (box.checked) {
          localStorage.setItem(key, JSON.stringify({start:day()}));
          visit();
          if (first) emit('signup');
        } else localStorage.removeItem(key);
      } catch { box.checked = enabled(); }
    };
    const wrap = document.createElement('div');
    const label = document.createElement('label');
    label.append(box, ' 서비스 개선을 위한 이용 통계 참여 (선택)');
    const note = document.createElement('p');
    note.className = 'sub';
    note.textContent = '가입·기능 사용·오류·신고·차단 여부와 이용 시간, 7일 뒤 재방문을 집계해요. 이 기기에 참여일과 방문일을 저장하고 서버에는 90일간 일별 합계만 보관해요. 거절해도 이용할 수 있어요. 내 공간에서 해제하면 이후 전송이 중단돼요.';
    wrap.append(label,note);
    return wrap;
  }
  let seconds = 0;
  setInterval(() => {
    if (!enabled()) { seconds=0; return; }
    if (!document.hidden && ++seconds % 60 === 0) {
      seen.delete('minute');
      emit('minute');
    }
  },1000);
  window.addEventListener('error',()=>emit('error'));
  window.addEventListener('unhandledrejection',()=>emit('error'));
  document.addEventListener('visibilitychange',visit);
  visit();
  return {emit,control};
})();
