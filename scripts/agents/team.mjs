import { environment, settings, must, git } from './common.mjs';
import { record, snapshot } from './coordination.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const help = `Run node scripts/agents/team.mjs followed by one of
  status [N]                         read issue state and shared history as JSON
  search "phrase"                    search across all issues and notes
  claim N                            reclaim an existing issue worktree
  heartbeat N                        signal that work continues
  block N "reason" | resume N "plan"
  finding|decision|attempt|handoff N "sanitized note"
  review N PR_NUMBER                 link an open PR on the configured base
  release N "handoff summary"        return ownership to the queue
  dashboard [--demo]                 read-only local dashboard
For a new task use task.mjs start N slug. All writes are signed and pushed to nexq-coordination.`;
async function main() {
  const [action, n, arg, ...extra] = process.argv.slice(2);
  if (!action || action === '--help') return console.log(help);
  if (action === 'dashboard') {
    must((!n || n === '--demo') && !arg && !extra.length, help);
    return (await import('./server.mjs')).serve(n === '--demo');
  }
  if (action === 'status' || action === 'search') {
    must(
      !arg && !extra.length && (action === 'status' ? !n || /^[1-9]\d*$/.test(n) : n?.trim()),
      help,
    );
    const data = snapshot(environment());
    const match = (s) => s.toLowerCase().includes(n.toLowerCase());
    const hits = new Set();
    if (action === 'search') {
      for (const e of data.events)
        if (match([e.text, e.agent, e.kind, e.model].join(' '))) hits.add(e.n);
      for (const t of data.tasks) if (match(t.title + ' ' + t.reason)) hits.add(t.n);
    }
    const keep = (x) => (action === 'search' ? hits.has(x.n) : !n || x.n === Number(n));
    data.tasks = data.tasks.filter(keep);
    data.events = data.events.filter(keep);
    return console.log(JSON.stringify(data, null, 2));
  }
  must(/^[1-9]\d*$/.test(n) && !extra.length, help);
  let text = arg;
  if (action === 'claim') {
    must(arg === undefined, help);
    text = git('branch', '--show-current');
    must(
      text.startsWith('agent/' + n + '-'),
      'Reclaim from the issue worktree. Use task.mjs start for a new one.',
    );
  } else if (action === 'heartbeat') {
    must(arg === undefined, help);
    text = 'Work continues';
  } else if (action === 'review') {
    must(/^[1-9]\d*$/.test(arg), help);
    text = '#' + arg;
  } else
    must(
      ['finding', 'decision', 'attempt', 'handoff', 'block', 'resume', 'release'].includes(
        action,
      ) && arg?.trim(),
      help,
    );
  const event = record(settings(), action, Number(n), text);
  console.log('Recorded', event.kind, 'for #' + n, 'by', event.agent, event.id);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
