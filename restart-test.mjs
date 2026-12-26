// Are reports and classes still there after the server dies and starts again?
// Run: npm install && npm run test:restart
// Starts its own server on this computer with a throwaway data folder. It never touches the live one.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const PORT = 20000 + Math.floor(Math.random() * 20000), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mannayo-test-'));
const FILE = path.join(DIR, 'reports.jsonl'), CODE = 'restarttest1';
let child, bad = 0;
const fail = why => { console.log('FAIL', why); bad++; if (process.env.GITHUB_ACTIONS) console.log('::error title=restart test::' + String(why).replace(/\s+/g, ' ')); };   // GitHub shows this line on the run's first page
const check = (name, ok) => ok ? console.log('PASS', name) : fail(name);
const lines = () => fs.readFileSync(FILE, 'utf8').trimEnd().split('\n').map(l => JSON.parse(l));

function start() {
  return new Promise((done, stop) => {
    child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], { env: { ...process.env, PORT, DATA_DIR: DIR }, stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', d => { if (String(d).includes('mannayo on')) done(); });
    child.once('exit', c => stop(new Error('server stopped ' + c)));
    child.once('error', stop);
  });
}
// A hard kill, as in a crash: the server gets no chance to tidy up.
const kill = () => new Promise(done => { child.removeAllListeners('exit'); child.once('exit', done); child.kill('SIGKILL'); });

async function join(name, secret) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { origin: `http://127.0.0.1:${PORT}` }), got = [];
  ws.on('message', m => got.push(JSON.parse(m)));
  await new Promise((done, fail) => { ws.once('open', done); ws.once('error', fail); });
  const p = {
    send: m => ws.send(JSON.stringify(m)),
    async wait(t, ok = () => true) {
      for (let i = 0; i < 100; i++) { const m = got.find(x => x.t === t && ok(x)); if (m) return m; await new Promise(r => setTimeout(r, 50)); }
      throw new Error(`${name}: no "${t}" within 5 seconds`);
    },
    close: () => ws.close(),
  };
  p.send({ t: 'hello', code: CODE, name, secret });
  p.id = (await p.wait('welcome')).id;
  return p;
}
async function report(reason) {
  const a = await join('A', 'test-secret-aaaaaaaa'), b = await join('B', 'test-secret-bbbbbbbb');
  a.send({ t: 'report', id: b.id, reason });
  await a.wait('reported');
  return a;
}

try {
  await start();
  const a = await report('first');
  a.send({ t: 'class-add', title: 'test class', link: 'https://example.com/test', at: Date.now() + 3600000 });
  await a.wait('classes', m => m.list.length === 1);
  check('report saved', lines().length === 1);
  const before = fs.readFileSync(FILE, 'utf8');

  await kill(); await start();
  check('report unchanged after a restart', fs.readFileSync(FILE, 'utf8') === before);
  const again = await report('second');
  check('new report added after the old one', lines().map(l => l.reason).join() === 'first,second');
  check('class still there', (await again.wait('classes')).list[0]?.title === 'test class');

  for (const p of ['reports.jsonl', 'data/reports.jsonl', '..%2freports.jsonl', 'classes.json']) check(`/${p} is not served`, (await fetch(`http://127.0.0.1:${PORT}/${p}`)).status === 404);
} catch (e) {
  fail(e.message);
} finally {
  if (child && child.exitCode === null && !child.signalCode) await kill();
  fs.rmSync(DIR, { recursive: true, force: true });
}
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);