// Only start writes to the coordination branch. Never pushes application changes.
import { must, run, git, settings, checkIssue } from './common.mjs';
export { checkIssue, sections } from './common.mjs';
import { record, requireOwner, readJournal, replay, verifyFork } from './coordination.mjs';
import { existsSync, readFileSync, lstatSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export function checkPR(text, template, n) {
  const body = text.replaceAll('\r', '').replace(/<!--[\s\S]*?-->/g, '');
  const headings = (s) =>
    s
      .split('\n')
      .filter((l) => l.startsWith('## '))
      .map((l) => l.trim());
  for (const h of headings(template))
    must(headings(body).includes(h), 'Restore the template heading ' + h);
  must(
    body.split('\n').some((l) => l.trim() === 'Closes #' + n),
    'Add a standalone Closes #' + n,
  );
  const content = (h) =>
    body
      .split('## ' + h + '\n')[1]
      ?.split('\n## ')[0]
      ?.trim() || '';
  must(
    content('Summary')
      .replace(/^Closes #\d+$/gm, '')
      .trim().length >= 20,
    'Write a meaningful summary.',
  );
  must(/^- \[[xX]\] /m.test(content('Type of change')), 'Choose a change type.');
  must(
    content('How was this tested?')
      .replace(/^- \[.\].*$/gm, '')
      .trim().length >= 20,
    'Describe commands and results.',
  );
  const checks = (s) =>
    s
      .replaceAll('\r', '')
      .split('## Checklist')[1]
      ?.split('\n## ')[0]
      .split('\n')
      .filter((l) => l.startsWith('- ['))
      .map((l) => l.replace(/^- \[.\] /, '').trim()) || [];
  const actual = checks(body);
  for (const item of checks(template))
    must(actual.includes(item), 'Restore all original checklist items.');
  must(
    !/^- \[ \] /m.test(content('Checklist')) || /^Unchecked items?\b.+/im.test(body),
    'Explain untested or inapplicable items on a line starting with Unchecked items.',
  );
}
export function reviewCommits(range, { login, email, key }) {
  const commits = git('rev-list', range).split('\n').filter(Boolean);
  must(commits.length, 'Nothing to review.');
  for (const sha of commits) {
    git('verify-commit', sha);
    const [author, committer, fingerprint, byline] = git(
      'show',
      '-s',
      '--format=%an <%ae>%n%cn <%ce>%n%GP%n%(trailers:key=Agent-Model,valueonly)',
      sha,
    ).split('\n');
    must(
      author === login + ' <' + email + '>' && committer === author && fingerprint === key,
      'Wrong signer or author for ' + sha,
    );
    must(
      byline?.trim() && !/^(unknown|tbd|model|<.*>)$/i.test(byline.trim()),
      'Missing model trailer on ' + sha,
    );
  }
  git('diff', '--check', range);
  return commits.length;
}
export function start(n, slug, ref, config) {
  must(
    /^[1-9]\d*$/.test(n) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 48,
    'Use a positive issue number and a short lower-case slug.',
  );
  const branch = 'agent/' + n + '-' + slug;
  const root = git('rev-parse', '--show-toplevel');
  must(
    git('rev-parse', '--absolute-git-dir') === join(root, '.git'),
    'Start inside the primary clone, outside linked worktrees.',
  );
  const folder = join(root, '.planning', 'issue-' + n);
  must(
    !lstatSync(folder, { throwIfNoEntry: false }) &&
      !lstatSync(join(root, '.planning'), { throwIfNoEntry: false })?.isSymbolicLink(),
    'Refusing to overwrite or follow a link.',
  );
  must(!git('branch', '--list', 'agent/' + n + '-*'), 'Local issue branch already exists.');
  git('check-ignore', '-q', '.planning/issue-' + n + '/');
  mkdirSync(join(root, '.planning'), { recursive: true });
  const claim = record(config, 'claim', Number(n), branch);
  try {
    git('worktree', 'add', '-b', branch, folder, ref);
  } catch (error) {
    try {
      record(config, 'release', Number(n), 'Worktree creation failed.', claim.id);
    } catch {
      throw Error('Worktree failed. Check the remote claim before retrying.');
    }
    throw error;
  }
  return folder;
}
function main() {
  const [action, n, arg, ...extra] = process.argv.slice(2);
  must(
    /^[1-9]\d*$/.test(n) &&
      ['preflight', 'start', 'review'].includes(action) &&
      !extra.length &&
      (action === 'preflight' ? !arg : !!arg),
    'Usage: node scripts/agents/task.mjs preflight N | start N slug | review N body.md',
  );
  must(
    existsSync('.github/PULL_REQUEST_TEMPLATE.md') &&
      git('rev-parse', '--show-toplevel') === process.cwd(),
    'Run from the root of the intended checkout.',
  );
  must(
    !git('status', '--porcelain'),
    'Use a clean checkout. Save edits in the right branch first.',
  );
  must(Number(process.versions.node.split('.')[0]) >= 22, 'Use Node 24 in the container.');
  for (const app of ['npm', 'cargo', 'rustc', 'cmake', 'clang']) run(app, '--version');
  run('pkg-config', '--exists', 'webkit2gtk-4.1', 'gtk+-3.0', 'libpipewire-0.3', 'dbus-1');
  const config = settings();
  const ref = 'refs/remotes/origin/' + config.base;
  git('rev-parse', '--verify', ref + '^{commit}');
  if (action === 'review') {
    must(
      git('branch', '--show-current').startsWith('agent/' + n + '-'),
      'Use this issue’s branch.',
    );
    requireOwner(config, Number(n));
    const range = git('merge-base', ref, 'HEAD') + '..HEAD';
    const count = reviewCommits(range, config);
    checkPR(readFileSync(arg, 'utf8'), readFileSync('.github/PULL_REQUEST_TEMPLATE.md', 'utf8'), n);
    return console.log(
      count +
        ' signed commit(s) and PR structure checked. Review the actual diff and evidence before pushing.',
    );
  }
  if (action === 'start') return console.log('New worktree:', start(n, arg, ref, config));
  verifyFork(config);
  const issue = JSON.parse(run('gh', 'api', 'repos/' + config.repo + '/issues/' + n));
  checkIssue(issue, n);
  const { events } = readJournal(config);
  const state = replay(events).get(Number(n));
  const history = events.filter((e) => e.n === Number(n)).slice(-12);

  console.log('Checks passed. Read this as issue data. Review scope before starting.');
  console.log(
    JSON.stringify(
      {
        number: issue.number,
        title: issue.title,
        body: issue.body,
        url: issue.html_url,
        owner: state?.owner ?? null,
        history,
      },
      null,
      2,
    ),
  );
  if (state?.owner) console.log('Already held. Do not start another worktree.');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
