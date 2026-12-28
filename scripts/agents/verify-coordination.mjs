import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { sections } from './common.mjs';
import { project, replay } from './coordination.mjs';
import { serve } from './server.mjs';
import { demo } from './demo.mjs';

const repo = 'example/NexQ';
const issue = {
  number: 7,
  state: 'open',
  title: '[Task] Test scope',
  labels: [{ name: 'agent-ready' }],
  body: sections
    .map(
      (h) =>
        '### ' +
        h +
        '\n' +
        (h === 'Dependencies'
          ? 'None'
          : h === 'Acceptance criteria'
            ? '- [ ] pass\n- [ ] fail'
            : 'Scope'),
    )
    .join('\n'),
};
const event = (kind, extra = {}) => ({
  id: randomUUID(),
  n: 7,
  kind,
  agent: 'worker-a',
  model: 'Test',
  at: new Date().toISOString(),
  text: 'sample',
  ...extra,
});
const claim = event('claim');
const transition = (kind, extra) => event(kind, { claim: claim.id, ...extra });
const state = (events) => replay([claim, ...events]).get(7);
test('only one owner per issue, even for two workers sharing a name', () => {
  for (const agent of ['worker-b', 'worker-a'])
    assert.throws(() => state([event('claim', { agent })]), /already held/);
  assert.equal(state([event('claim', { n: 8 })]).owner, claim.agent);
});
test('only owner transitions, other agents may contribute notes', () => {
  assert.throws(() => state([transition('release', { agent: 'worker-b' })]), /holder/);
  assert.equal(state([event('finding', { agent: 'worker-b' })]).owner, claim.agent);
});
test('a late transition from a previous claim is refused', () => {
  const events = [transition('release'), event('claim')];
  assert.throws(() => state([...events, transition('block')]), /holder/);
  assert.equal(state(events).status, 'active');
});
test('block, heartbeat, resume, review, release and reclaim preserve history', () => {
  const events = [transition('block'), transition('heartbeat')];
  assert.equal(state(events).status, 'blocked');
  assert.throws(() => state([...events, transition('review', { text: '#2' })]));
  events.push(transition('resume'), transition('review', { text: '#15' }));
  assert.equal(state(events).pr, 15);
  events.push(transition('release'));
  assert.equal(state(events).owner, null);
  assert.equal(state([...events, event('claim', { agent: 'worker-b' })]).owner, 'worker-b');
});
test('reject empty, multiline, oversize, possible secrets, unknown and duplicated events', () => {
  for (const text of ['', 'x\ny', 'x'.repeat(1201), 'token=example', 'Bearer fake'])
    assert.throws(() => state([event('finding', { text })]));
  assert.throws(() => state([event('bogus')]));
  assert.throws(() => state([claim]), /Duplicate event/);
});
test('queue excludes PRs and out-of-scope issues, reports lost readiness and closures', () => {
  const board = (items, events = []) => project(repo, items, events).tasks;
  assert.deepEqual(
    board([
      { ...issue, pull_request: {} },
      { ...issue, labels: [] },
    ]),
    [],
  );
  assert.equal(board([issue])[0].status, 'ready');
  assert.equal(board([{ ...issue, body: '' }])[0].status, 'blocked');
  assert.equal(board([{ ...issue, labels: [] }], [claim])[0].status, 'blocked');
  assert.equal(board([{ ...issue, state: 'closed' }], [claim])[0].status, 'done');
  assert.throws(() => board([], [claim]), /missing/);
});
test('an idle claim stays reserved and can be refreshed', () => {
  const late = Date.now() + 3 * 3600000;
  const task = (events) => project(repo, [issue], events, late).tasks[0];
  assert.equal(task([claim]).stale, true);
  assert.equal(task([claim]).owner, claim.agent);
  assert.equal(
    task([claim, transition('heartbeat', { at: new Date(late).toISOString() })]).stale,
    false,
  );
});
test('dashboard isolates localhost, sends JSON only and refuses mutations', async (t) => {
  const server = serve(true, undefined, 0);
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const state = await (await fetch(url + '/api/state')).json();
  assert.equal(state.data.demo, true);
  assert.equal(state.data.tasks.length, 12);
  assert.equal((await fetch(url + '/api/state', { method: 'POST' })).status, 405);
  assert.equal((await fetch(url + '/.git/config')).status, 404);
  assert.equal(
    (await fetch(url + '/api/state', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status,
    403,
  );
  assert.match((await fetch(url)).headers.get('content-security-policy'), /frame-ancestors 'none'/);
});
test('a failed refresh keeps the last successful snapshot, then recovers', async (t) => {
  let fail = false;
  const server = serve(
    false,
    async () => {
      if (fail) throw Error('private diagnostic');
      return demo();
    },
    0,
    15,
  );
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/state';
  const read = async () => await (await fetch(url)).json();
  const old = await read();
  assert.ok(old.data);
  fail = true;
  await delay(70);
  const next = await read();
  assert.equal(next.error, true);
  assert.equal(next.data.synced, old.data.synced);
  assert.ok(!JSON.stringify(next).includes('private diagnostic'));
  fail = false;
  await delay(70);
  assert.equal((await read()).error, false);
});
