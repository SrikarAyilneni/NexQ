import { randomUUID } from 'node:crypto';
import { must, run, git, get, execute, checkIssue } from './common.mjs';

const ref = 'refs/heads/nexq-coordination';
const notes = ['finding', 'decision', 'attempt', 'handoff'];
const owned = ['heartbeat', 'block', 'resume', 'release', 'review'];
const slug = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/;
const limit = 12 * 1024 * 1024;
const api = (path) => JSON.parse(run('gh', 'api', path));
export function verifyFork({ repo, login }) {
  must(api('user').login === login, 'Unexpected GitHub login.');
  const fork = api('repos/' + repo);
  must(
    fork.full_name === repo &&
      fork.fork &&
      fork.parent?.full_name?.toLowerCase() === 'naxhq/nexq' &&
      fork.has_issues,
    'Expected an issues-enabled NexQ fork.',
  );
}
function actor() {
  const id = get('AGENT_ID');
  must(slug.test(id), 'Set AGENT_ID to a distinct short name for this worker.');
  return id;
}
function validate(e) {
  must(
    Number.isSafeInteger(e.n) &&
      e.n > 0 &&
      typeof e.agent === 'string' &&
      slug.test(e.agent) &&
      typeof e.id === 'string' &&
      /^[a-f0-9-]{36}$/.test(e.id) &&
      typeof e.at === 'string' &&
      Number.isFinite(Date.parse(e.at)) &&
      typeof e.model === 'string' &&
      /^[\w .+:/()-]{1,70}$/.test(e.model) &&
      e.model.trim() &&
      typeof e.text === 'string' &&
      e.text.trim() &&
      e.text.length <= 1200 &&
      !/[\x00-\x1f\x7f]/.test(e.text) &&
      ['claim', ...notes, ...owned].includes(e.kind),
    'Invalid event. Supply a short model and a single line of 1–1200 characters.',
  );
  must(
    !/(?:github_pat_|gh[pousr]_|sk-[a-z0-9_-]{14}|-----BEGIN .*PRIVATE KEY|Bearer\s+\S+|(?:password|api[_-]?key|token)\s*[:=]\s*\S+)/i.test(
      e.text + ' ' + e.model + ' ' + e.agent,
    ),
    'Remove possible credentials before sharing.',
  );
}
// A claim establishes a generation. Subsequent transitions must reference that
// exact claim, even when the same worker later takes the issue again.
export function replay(events) {
  const states = new Map(),
    seen = new Set();
  for (const e of events) {
    validate(e);
    must(!seen.has(e.id), 'Duplicate event.');
    seen.add(e.id);
    const s = states.get(e.n) ?? { status: 'ready', owner: null, claim: null };
    states.set(e.n, s);
    s.latest = e;
    if (notes.includes(e.kind)) continue;
    if (e.kind === 'claim') {
      must(!s.owner, 'Issue #' + e.n + ' is already held by ' + s.owner + '.');
      s.owner = e.agent;
      s.claim = e.id;
      s.status = 'active';
    } else {
      must(
        s.owner === e.agent && s.claim === e.claim,
        'Only the current claim holder can change this task.',
      );
      if (e.kind === 'release') {
        s.owner = null;
        s.claim = null;
        s.status = 'ready';
        delete s.pr;
      }
      if (e.kind === 'block') {
        must(s.status === 'active', 'Block an active task.');
        s.status = 'blocked';
      }
      if (e.kind === 'resume') {
        must(['blocked', 'review'].includes(s.status), 'Resume a blocked or reviewed task.');
        s.status = 'active';
        delete s.pr;
      }
      if (e.kind === 'review') {
        must(
          s.status === 'active' && /^#[1-9]\d*$/.test(e.text),
          'Review requires an active task and PR number.',
        );
        s.status = 'review';
        s.pr = Number(e.text.slice(1));
      }
    }
    if (e.kind !== 'heartbeat') s.transition = e;
    s.updated = e.at;
  }
  return states;
}

export function project(repo, issues, events, now = Date.now()) {
  const states = replay(events),
    tasks = [];
  for (const issue of issues) {
    if (issue.pull_request) continue;
    const n = issue.number,
      s = states.get(n);
    if (!s && !issue.labels?.some((x) => x.name === 'agent-ready')) continue;
    let status = s?.status ?? 'ready',
      reason = '';
    if (issue.state === 'closed') status = 'done';
    else
      try {
        checkIssue(issue, n);
      } catch (err) {
        status = 'blocked';
        reason = err.message;
      }
    if (!reason && status === 'blocked') reason = s.transition.text;
    const updated = s?.updated ?? issue.updated_at;
    tasks.push({
      n,
      title: issue.title.replace(/^\[Task\]\s*/i, ''),
      status,
      reason,
      owner: s?.owner ?? null,
      updated,
      pr: s?.pr,
      stale:
        !!s?.owner &&
        ['active', 'blocked'].includes(status) &&
        now - Date.parse(updated) > 2 * 3600000,
    });
    states.delete(n);
  }
  must(
    !states.size,
    'Tracked issues missing from GitHub. Check permissions or transferred issues.',
  );
  return { repo, tasks, events: [...events].reverse(), synced: new Date(now).toISOString() };
}

// Git plumbing keeps coordination commits independent of the application,
// its worktrees and the current index. There is no force push.
const network = (...args) =>
  git('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', ...args);
function verifyTip(oid, key) {
  git('verify-commit', oid);
  must(git('show', '-s', '--format=%GP', oid) === key, 'Unexpected coordination signer.');
}
export function readJournal({ repo, key }) {
  const remote = network('ls-remote', '--refs', 'origin', ref);
  if (!remote) return { tip: null, events: [] };
  const [tip, name] = remote.split(/\s+/);
  must(/^[a-f0-9]{40}$/.test(tip) && name === ref, 'Unexpected remote response.');
  network('fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin', tip);
  verifyTip(tip, key);
  must(
    git('ls-tree', '--name-only', tip) === 'journal.json',
    'Unexpected files on coordination branch.',
  );
  const file = tip + ':journal.json';
  must(
    Number(git('cat-file', '-s', file)) <= limit,
    'Journal too large. Archive with the maintainer.',
  );
  const data = JSON.parse(git('cat-file', 'blob', file));
  must(
    data.version === 1 && data.repo === repo && Array.isArray(data.events),
    'Unexpected journal format or fork.',
  );
  replay(data.events);
  return { tip, events: data.events };
}
export function publish({ repo, key }, journal, event) {
  const events = [...journal.events, event];
  replay(events);
  const json = JSON.stringify({ version: 1, repo, events }, null, 2) + '\n';
  must(Buffer.byteLength(json) <= limit, 'Coordination journal is full.');
  const blob = execute(json, 'git', 'hash-object', '-w', '--stdin');
  const tree = execute('100644 blob ' + blob + '\tjournal.json\n', 'git', 'mktree');
  const msg =
    'chore(agents): ' + event.kind + ' for issue ' + event.n + '\n\nAgent-Model: ' + event.model;
  const oid = git(
    'commit-tree',
    tree,
    ...(journal.tip ? ['-p', journal.tip] : []),
    '-S' + key,
    '-m',
    msg,
  );
  verifyTip(oid, key);
  try {
    network(
      '-c',
      'push.followTags=false',
      '-c',
      'remote.origin.mirror=false',
      'push',
      '--porcelain',
      'origin',
      oid + ':' + ref,
    );
  } catch {
    // A lost response may hide a successful write. Resolve by event ID before
    // advising a retry. Never start a worktree on an ambiguous result.
    let current;
    try {
      current = readJournal({ repo, key });
    } catch {
      throw Error('Push outcome unknown. Inspect team status before retrying.');
    }
    if (!current.events.some((x) => x.id === event.id)) {
      replay([...current.events, event]);
      throw Error(
        'Update did not land. Refresh status and retry after checking access and concurrent updates.',
      );
    }
    if (event.kind === 'claim')
      must(replay(current.events).get(event.n)?.claim === event.id, 'Claim already released.');
  }
  return event;
}

export function requireOwner(config, n) {
  verifyFork(config);
  const state = replay(readJournal(config).events).get(n);
  must(state?.owner === actor() && state.status === 'active', 'Review requires your active claim.');
  checkIssue(api('repos/' + config.repo + '/issues/' + n), n);
}
export function record(config, kind, n, text, expectedClaim) {
  must(Number.isSafeInteger(n) && n > 0, 'Invalid issue number.');
  const agent = actor(),
    model = get('AGENT_MODEL');
  verifyFork(config);
  const journal = readJournal(config),
    state = replay(journal.events).get(n);
  if (expectedClaim) must(state?.claim === expectedClaim, 'Claim changed.');
  const path = 'repos/' + config.repo;
  const issue = api(path + '/issues/' + n);
  must(issue.number === n && !issue.pull_request, 'Expected an issue.');
  if (['claim', 'resume', 'review', 'heartbeat'].includes(kind)) checkIssue(issue, n);
  else
    must(
      state || issue.labels?.some((l) => l.name === 'agent-ready'),
      'Unknown coordination task.',
    );
  if (kind === 'review') {
    must(/^#[1-9]\d*$/.test(text), 'Supply the pull request number.');
    const pr = api(path + '/pulls/' + text.slice(1));
    must(
      pr.state === 'open' &&
        pr.base.ref === config.base &&
        pr.head.repo?.full_name === config.repo &&
        pr.head.ref.startsWith('agent/' + n + '-'),
      'Expected the open PR for this fork, base and issue branch.',
    );
  }
  const event = { id: randomUUID(), n, kind, agent, model, text, at: new Date().toISOString() };
  if (owned.includes(kind)) event.claim = state?.claim;
  return publish(config, journal, event);
}
export function snapshot(config) {
  verifyFork(config);
  const { events } = readJournal(config);
  const issues = [];
  for (let page = 1; ; page++) {
    const batch = api(
      'repos/' +
        config.repo +
        '/issues?state=all&sort=created&direction=asc&per_page=100&page=' +
        page,
    );
    must(Array.isArray(batch), 'Unexpected issue list.');
    issues.push(...batch);
    if (batch.length < 100) break;
  }
  return project(config.repo, issues, events);
}
