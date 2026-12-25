import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from './usage-report.mjs';
test('KST, calendar cohorts, small samples and current day excluded',()=>{
  const r=summarize({'2026-01-01':{first:40},'2026-01-08':{day7:10,visit:20,work:8,signup:4,joined:2},'2026-01-09':{visit:100}},Date.parse('2026-01-08T15:01:00Z'));
  assert.equal(r.through,'2026-01-08');
  assert.equal(r[1].day7Pct,25);
  assert.equal(r[1].workPct,40);
  assert.equal(r[1].signupCompletionPct,null);
  assert.equal(r[7].visits,20);
});
