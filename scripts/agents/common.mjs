import { spawnSync } from 'node:child_process';
const must = (ok, why) => {
  if (!ok) throw Error(why);
};
function execute(input, app, ...args) {
  const result = spawnSync(app, args, {
    encoding: 'utf8',
    input,
    maxBuffer: 32 * 1024 * 1024,
    timeout: 45000,
    env: {
      ...process.env,
      GH_HOST: 'github.com',
      GH_PROMPT_DISABLED: '1',
      GIT_TERMINAL_PROMPT: '0',
      GH_PAGER: 'cat',
    },
  });
  must(
    result.status === 0,
    app + ' ' + args[0] + ' failed. Verify the executable, configuration and access.',
  );
  return result.stdout.trim();
}
const run = (...args) => execute(undefined, ...args);
const git = (...a) => run('git', ...a);
const get = (k) => {
  const x = process.env[k];
  must(x && !/[\r\n]/.test(x), 'Set ' + k + ' inside the agent container.');
  return x;
};
export const sections = [
  'Outcome',
  'Context',
  'Constraints',
  'Acceptance criteria',
  'Verification',
  'Dependencies',
];
export function checkIssue(issue, n) {
  must(
    issue.number === Number(n) && issue.state === 'open' && !issue.pull_request,
    'Expected an open issue in the selected repository.',
  );
  must(
    issue.labels?.some((l) => l.name === 'agent-ready'),
    'The architect has not marked this issue agent-ready.',
  );
  const text = (issue.body || '').replaceAll('\r', '').replace(/<!--[\s\S]*?-->/g, '');
  const parts = text.split(/^### /m).slice(1);
  const fields = new Map(
    parts.map((p) => [p.split('\n')[0].trim(), p.split('\n').slice(1).join('\n').trim()]),
  );
  for (const section of sections) {
    const v = fields.get(section);
    must(v && !/^(_No response_|TBD|TODO)$/i.test(v), 'Missing issue field ' + section);
  }
  must(
    (fields.get('Acceptance criteria').match(/^- \[ \] .+/gm) || []).length >= 2,
    'Include at least two acceptance checks.',
  );
  must(
    /^none\.?$/i.test(fields.get('Dependencies')),
    'Unresolved dependencies. Return to the architect.',
  );
}
function environment() {
  const repo = get('AGENT_REPO'),
    login = get('AGENT_LOGIN'),
    key = get('AGENT_FINGERPRINT').toUpperCase(),
    base = get('AGENT_BASE');
  must(/^[A-Za-z0-9-]+\/[\w.-]+$/.test(repo) && !/^naxhq\//i.test(repo), 'Select your own fork.');
  must(/^[a-zA-Z0-9-]+$/.test(login), 'Check agent identity.');
  must(/^(?:[0-9A-F]{40}|[0-9A-F]{64})$/.test(key), 'Use the full primary GPG fingerprint.');
  must(/^[a-zA-Z0-9][\w./-]*$/.test(base), 'Check base branch.');
  git('check-ref-format', '--branch', base);
  const target = 'https://github.com/' + repo + '.git';
  must(
    git('remote', 'get-url', '--all', 'origin') === target &&
      git('remote', 'get-url', '--push', '--all', 'origin') === target,
    'Origin must fetch and push only to the configured HTTPS fork.',
  );
  must(
    base !== 'nexq-coordination' && !['.', '..'].includes(repo.split('/')[1]),
    'Invalid base or repository.',
  );
  return { repo, login, key, base };
}
function settings() {
  const { repo, login, key, base } = environment(),
    email = get('AGENT_EMAIL');
  must(/^[^\s<>@]+@[^\s<>@]+$/.test(email), 'Check agent email.');
  must(
    git('config', '--get', 'user.name') === login && git('config', '--get', 'user.email') === email,
    'Wrong Git identity.',
  );
  for (const role of ['AUTHOR', 'COMMITTER'])
    must(
      git('var', 'GIT_' + role + '_IDENT').startsWith(login + ' <' + email + '> '),
      'Unexpected identity override.',
    );
  must(
    git('config', '--bool', 'commit.gpgSign') === 'true' &&
      git('config', '--get', 'gpg.format') === 'openpgp' &&
      git('config', '--get', 'user.signingkey').toUpperCase() === key,
    'Configure OpenPGP signing with the agent key.',
  );
  const keys = run('gpg', '--batch', '--with-colons', '--list-secret-keys', key);
  must(
    keys
      .split('\n')
      .find((l) => l.startsWith('fpr:'))
      ?.split(':')[9] === key && keys.includes('<' + email + '>'),
    'Check the private key fingerprint and email.',
  );
  return { repo, login, key, base, email };
}
export { must, execute, run, git, get, environment, settings };
