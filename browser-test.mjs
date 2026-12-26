// Runs the three test pages in a real Chrome on this computer and fails if any check fails.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const web = http.createServer((q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(1);
  if (!/^[\w-]+\.(html|js|mjs|css)$/.test(name) || !fs.existsSync(new URL(name, import.meta.url))) { r.statusCode = 404; return r.end(); }
  r.setHeader('Content-Type', TYPE[path.extname(name)] + '; charset=utf-8'); r.end(fs.readFileSync(new URL(name, import.meta.url)));
});
await new Promise(r => web.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${web.address().port}/`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mannayo-chrome-')), wait = ms => new Promise(r => setTimeout(r, ms));
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--no-first-run', '--window-size=1200,900', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
chrome.on('error', e => { console.log('::error title=browser test::' + e.message); process.exit(1); });
let failed = false;
const deadline = setTimeout(() => { console.log('::error title=browser test::time ran out'); chrome.kill('SIGKILL'); process.exit(1); }, 150000);
try {
  const file = path.join(dir, 'DevToolsActivePort');
  while (!fs.existsSync(file) || !fs.readFileSync(file, 'utf8').includes('\n')) await wait(100);
  const port = fs.readFileSync(file, 'utf8').split('\n')[0];
  for (const page of ['tests.html', 'sim.html', 'ui.html']) {
    const tab = await fetch(`http://127.0.0.1:${port}/json/new?${base}${page}`, { method: 'PUT' }).then(r => r.json());
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
    const read = () => new Promise(ok => { ws.once('message', m => ok(JSON.parse(m).result?.result?.value || '')); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'document.body ? document.body.innerText : ""' } })); });
    let text = '', sum; const end = Date.now() + 60000;
    while (!(sum = text.match(/(\d+)개 중 (\d+)개 통과/)) && Date.now() < end) { await wait(300); text = await read(); }
    const ok = !!sum && +sum[1] > 0 && sum[1] === sum[2]; failed ||= !ok;
    console.log(page, sum ? sum[0] : 'did not finish');
    if (!ok) for (const l of sum ? text.split('\n').filter(l => l.startsWith('실패')) : [text.slice(0, 200)]) console.log(`::error title=${page}::${l}`);
    ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`);
  }
} catch (e) { failed = true; console.log('::error title=browser test::' + e.message); }
clearTimeout(deadline); chrome.kill('SIGKILL'); web.close(); process.exit(failed ? 1 : 0);
