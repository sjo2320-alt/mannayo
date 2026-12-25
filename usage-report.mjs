// Closed Korean calendar days only. Never serve this file over HTTP.
export function summarize(rows, now = Date.now()) {
  const date = n => new Date(now + 32400000 - n*86400000).toISOString().slice(0,10);
  const result = {through:date(1)};
  for (const days of [1,7,30]) {
    function total(key, offset=0) {
      let n=0;
      for(let i=1;i<=days;i++) n+=rows[date(i+offset)]?.[key] || 0;
      return n;
    }
    const visits=total('visit');
    const rate=(value,base=visits)=>base>=20 && value<=base ? +(100*value/base).toFixed(1) : null;
    const row = result[days] = {visits, signupCompletionPct:rate(total('joined'),total('signup')),
      day7Pct:rate(total('day7'),total('first',7)),
      visibleMinutesPerVisit:visits>=20 ? +(total('minute')/visits).toFixed(1) : null};
    for (const key of 'plaza work meetup date room hunt lecture focus report block error'.split(' '))
      row[key+'Pct']=rate(total(key));
  }
  return result;
}
