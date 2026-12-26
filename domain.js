// Rules with no screen code, so tests.html can check them.
const HOUR = 3600000;

// Spec 8.2: 100% until 5 hours before, then 20 points less per started hour, 0% in the last hour.
function refund(deposit, startAt, cancelAt) {
  const left = startAt - cancelAt;
  const rate = left >= 5 * HOUR ? 100 : left < 0 ? 0 : Math.floor(left / HOUR) * 20;
  const mine = Math.floor(deposit * rate / 100);
  return { rate, mine, theirs: deposit - mine };
}

// Mock settlement for me when both sides deposited the same amount. Returns what comes back to me.
function settle(outcome, deposit, startAt, at) {
  switch (outcome) {
    case 'attended': case 'safety': case 'mutual': return deposit;
    case 'they_noshow': return deposit * 2;
    case 'i_cancel': return refund(deposit, startAt, at).mine;
    default: throw new Error('unknown outcome ' + outcome);
  }
}

// Spec 3.3: private whispers need a mutual follow and no block.
// Whispers open once a date was accepted. There are no followers.
const canWhisper = (r, states) => !r?.blocked && states.some(s => s === 'accepted' || s === 'confirmed');

function ageText(age, mode) {
  if (mode === 'exact') return `${age}세`;
  if (mode === 'five') { const a = Math.floor(age / 5) * 5; return `${a}~${a + 4}세`; }
  if (mode === 'decade') return `${Math.floor(age / 10) * 10}대`;
  return '';
}
