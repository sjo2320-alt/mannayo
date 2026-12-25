import { summarize } from './usage-report.mjs';
import fs from 'node:fs';
import path from 'node:path';

const events = new Set('first day7 visit signup joined plaza work meetup date room hunt lecture focus report block error minute'.split(' '));
const day = ms => new Date(ms+32400000).toISOString().slice(0,10);
export function collector(dir) {
  const file = path.join(dir,'usage.json');
  let counts = {}, dirty = false, second = 0, requests = 0;
  try { counts = JSON.parse(fs.readFileSync(file,'utf8')); }
  catch (err) {
    if (err.code !== 'ENOENT') return (_,res) => res.writeHead(503).end();
  }
  let reported;
  function publish() {
    const today = day(Date.now());
    if (reported === today) return;
    const report = path.join(dir,'usage-report.json');
    try {
      fs.writeFileSync(report+'.tmp', JSON.stringify(summarize(counts), null, 2), {mode:0o600});
      fs.renameSync(report+'.tmp', report);
      reported = today;
    } catch { console.error('Usage report could not be saved'); }
  }
  function flush() {
    const cutoff = day(Date.now()-89*86400000);
    for (const date of Object.keys(counts)) {
      if (date < cutoff) { delete counts[date]; dirty = true; }
    }
    publish();
    if (!dirty) return;
    try {
      fs.writeFileSync(file+'.tmp',JSON.stringify(counts),{mode:0o600});
      fs.renameSync(file+'.tmp',file);
      dirty = false;
    } catch { console.error('Usage totals could not be saved'); }
  }
  flush();
  setInterval(flush,5000).unref();
  process.once('exit',flush);
  return (req,res) => {
    const reject = status => { res.writeHead(status); res.end(); };
    if (req.method !== 'POST' || req.headers['x-mannayo-consent'] !== '1' ||
        req.headers['sec-fetch-site'] !== 'same-origin') return reject(403);
    const size = Number(req.headers['content-length']);
    if (!Number.isInteger(size) || size < 1 || size > 12) return reject(400);
    const now = Math.floor(Date.now()/1000);
    if (now !== second) { second=now; requests=0; }
    if (++requests > 500) return reject(429);
    let event = '';
    req.on('data', chunk => { event += chunk.toString(); });
    req.on('end', () => {
      if (!events.has(event)) return reject(400);
      const row = counts[day(Date.now())] ??= {};
      row[event] = (row[event] || 0)+1;
      dirty = true;
      res.writeHead(204).end();
    });
  };
}
