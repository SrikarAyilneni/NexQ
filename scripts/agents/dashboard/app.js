'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', value = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = value;
  return e;
};
const labels = {
  all: 'All tasks',
  ready: 'Ready',
  active: 'Active',
  blocked: 'Blocked',
  review: 'In review',
  done: 'Done',
};
const types = {
  finding: 'Finding',
  handoff: 'Handoff',
  decision: 'Decision',
  attempt: 'Attempt',
  block: 'Blocker',
  claim: 'Claim',
  release: 'Release',
  review: 'Review',
  resume: 'Resumed',
  heartbeat: 'Heartbeat',
};
let data,
  filter = 'all',
  memory = false,
  selected = null;
const age = (date) => {
  const m = Math.floor(
    ((data?.demo ? Date.parse(data.synced) : Date.now()) - Date.parse(date)) / 60000,
  );
  return m < 1
    ? 'now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : Math.floor(m / 1440) + 'd ago';
};
function avatar(name) {
  return el('span', 'avatar c' + (name.charCodeAt(0) % 4), name[0].toUpperCase());
}
function status(t) {
  return el('span', 'status ' + t.status, labels[t.status]);
}
function owner(t) {
  const o = el('span', 'owner');
  if (t.owner) {
    o.title = t.owner;
    o.append(avatar(t.owner), el('span', '', t.owner));
  } else o.textContent = 'Unassigned';
  return o;
}
function row(t) {
  const r = el('button', 'row'),
    issue = el('span', 'issue');
  issue.append(el('span', 'num', '#' + t.n), el('span', '', t.title));
  const time = el(
    'span',
    t.stale ? 'age stale' : 'age',
    t.stale ? 'Idle ' + age(t.updated).replace(' ago', '') : age(t.updated),
  );
  time.title = new Date(t.updated).toLocaleString();
  r.append(issue, status(t), owner(t), time);
  r.onclick = () => detail(t.n);
  return r;
}
function entry(e, inside = false) {
  const item = el(inside ? 'div' : 'button', 'entry'),
    by = el('div', 'byline');
  by.append(avatar(e.agent), el('strong', '', e.agent), el('span', 'age', age(e.at)));
  by.title = new Date(e.at).toLocaleString();
  item.append(
    by,
    el('p', '', e.text),
    el('span', 'tag ' + e.kind, types[e.kind]),
    el('span', 'meta', '  ·  #' + e.n + (inside ? '  ·  ' + e.model : '')),
  );
  if (!inside) item.onclick = () => detail(e.n);
  return item;
}
function detail(n) {
  const t = data.tasks.find((x) => x.n === n);
  if (!t) return $('detail').close();
  selected = n;
  $('issue-number').textContent = 'Issue #' + n;
  $('issue-title').textContent = t.title;
  $('info').replaceChildren(status(t), owner(t));
  if (t.reason) $('info').append(el('p', 'stale', t.reason));
  if (t.stale)
    $('info').append(
      el('p', 'stale', 'Idle for over two hours. Confirm ownership before reassignment.'),
    );
  $('links').replaceChildren();
  if (!data.demo) {
    function link(path, label) {
      const a = el('a', '', label + ' ↗');
      a.href = 'https://github.com/' + data.repo + '/' + path;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      $('links').append(a);
    }
    link('issues/' + n, 'GitHub issue');
    if (t.pr) link('pull/' + t.pr, 'PR #' + t.pr);
  }
  const history = data.events.filter((e) => e.n === n).map((e) => entry(e, true));
  $('history').replaceChildren(
    ...(history.length ? history : [el('p', 'empty', 'No entries yet.')]),
  );
  if (!$('detail').open) $('detail').showModal();
}
function render() {
  if (!data) return;
  const q = $('query').value.toLowerCase().trim(),
    worker = $('worker').value,
    kind = $('kind').value;
  $('repo').textContent = data.repo;
  $('title').textContent = memory ? 'Shared memory' : 'Agent overview';
  $('overview').setAttribute('aria-pressed', !memory);
  $('memory').setAttribute('aria-pressed', memory);
  $('grid').classList.toggle('full', memory);
  $('left').hidden = $('more').hidden = $('metrics').hidden = memory;
  $('kind').hidden = !memory;
  $('feed-title').textContent = memory ? 'Activity log' : 'Recent memory';
  $('reset').hidden = !(q || worker || kind || filter !== 'all');
  const hits = new Set(
    data.events
      .filter((e) => [e.text, e.agent, e.kind, e.model].join(' ').toLowerCase().includes(q))
      .map((e) => e.n),
  );
  const tasks = data.tasks.filter(
    (t) =>
      (hits.has(t.n) || ('#' + t.n + ' ' + t.title + ' ' + t.reason).toLowerCase().includes(q)) &&
      (!worker || memory || t.owner === worker),
  );
  const buttons = Object.keys(labels).map((key) => {
    const count = tasks.filter((t) => key === 'all' || key === t.status).length;
    const btn = el('button', 'metric ' + key);
    btn.setAttribute('aria-pressed', filter === key);
    const track = el('span', 'track');
    track.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 12; i++)
      track.append(el('i', i < Math.round((count * 12) / tasks.length) ? 'on' : ''));
    btn.append(el('span', 'key', labels[key]), el('b', '', count), track);
    btn.onclick = () => {
      filter = filter === key ? 'all' : key;
      render();
      $('metrics')
        .querySelector('.' + key)
        .focus();
    };
    return btn;
  });
  $('metrics').replaceChildren(...buttons);
  const shown = tasks
    .filter((t) => filter === 'all' || t.status === filter)
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.n - a.n);
  $('count').textContent = shown.length + ' of ' + data.tasks.length + ' tasks';
  $('tasks').replaceChildren(
    ...(shown.length
      ? shown.map(row)
      : [
          el(
            'p',
            'empty',
            data.tasks.length
              ? 'No matching tasks.'
              : 'No tasks yet. Label an issue agent-ready to list it here.',
          ),
        ]),
  );
  const ids = new Set(shown.map((t) => t.n));
  const entries = data.events.filter(
    (e) =>
      ids.has(e.n) &&
      (!worker || !memory || e.agent === worker) &&
      (!kind || e.kind === kind) &&
      (memory || !['claim', 'heartbeat', 'review'].includes(e.kind)) &&
      (!memory ||
        !q ||
        [e.text, e.agent, e.kind, e.model, '#' + e.n, data.tasks.find((t) => t.n === e.n)?.title]
          .join(' ')
          .toLowerCase()
          .includes(q)),
  );
  $('feed').replaceChildren(
    ...(entries.length
      ? (memory ? entries : entries.slice(0, 5)).map((e) => entry(e))
      : [el('p', 'empty', 'No matching entries.')]),
  );
  if ($('detail').open) detail(selected);
}
function view(mode) {
  memory = mode;
  filter = 'all';
  $('kind').value = '';
  $('worker').value = '';
  render();
}
$('overview').onclick = () => view(false);
$('more').onclick = $('memory').onclick = () => view(true);
$('kind').append(
  new Option('All entries', ''),
  ...Object.entries(types).map(([k, v]) => new Option(v, k)),
);
$('query').oninput = $('worker').onchange = $('kind').onchange = render;
$('reset').onclick = () => {
  $('query').value = '';
  view(memory);
};
$('close').onclick = () => $('detail').close();
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !$('detail').open && document.activeElement !== $('query')) {
    e.preventDefault();
    $('query').focus();
  }
});
function update({ data: next, error }) {
  if (next && next.synced !== data?.synced) {
    data = next;
    const names = [...new Set(data.events.map((e) => e.agent))].sort(),
      old = $('worker').value;
    $('worker').replaceChildren(
      new Option('All agents', ''),
      ...names.map((x) => new Option(x, x)),
    );
    if (names.includes(old)) $('worker').value = old;
    render();
  }
  const stale = error || (!data?.demo && data && Date.now() - Date.parse(data.synced) > 90000);
  $('alert').hidden = !stale;
  $('alert').textContent = stale
    ? data
      ? 'Sync interrupted. Showing the last successful snapshot.'
      : 'Cannot load GitHub. Run team.mjs status to check the fork, credentials and signing key.'
    : '';
  $('signal').textContent = stale
    ? 'Offline'
    : data?.demo
      ? 'Demo data'
      : data
        ? 'Live'
        : 'Connecting';
  $('signal').className = stale ? 'warn' : data && !data.demo ? 'live' : '';
  $('sync').textContent = data?.demo
    ? 'Synthetic tasks · Preview only'
    : data
      ? 'Last sync ' + new Date(data.synced).toLocaleTimeString() + ' · 30s refresh'
      : 'Reading GitHub…';
}
async function poll() {
  try {
    const r = await fetch('/api/state', { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw Error();
    update(await r.json());
  } catch {
    update({ error: true });
  }
  setTimeout(poll, 3000);
}
if (window.NEXQ_PREVIEW) update({ data: window.NEXQ_PREVIEW });
else poll();
