import { randomUUID } from 'node:crypto';
import { project } from './coordination.mjs';
import { sections } from './common.mjs';

export function demo() {
  const now = Date.now(),
    at = (m) => new Date(now - m * 60000).toISOString();
  const titles = [
    'Test the 15-second hint boundary',
    'Keep focus when Studio reopens',
    'Validate Linux microphone fallback',
    'Refresh the practice session layout',
    'Document Windows audio checks',
    'Reset cards after a meeting ends',
    'Use synthetic fixtures for prompts',
    'Add keyboard navigation to Studio',
    'Review the update channel',
    'Restore the default practice preset',
    'Check transcript cleanup on exit',
    'Handle an empty input device list',
  ];
  const issues = titles.map((title, i) => ({
    number: 42 - i,
    title,
    labels: [{ name: 'agent-ready' }],
    updated_at: at(30 + i * 4),
    state: i >= 9 ? 'closed' : 'open',
    body: sections
      .map(
        (h) =>
          '### ' +
          h +
          '\n' +
          (h === 'Dependencies'
            ? 'None'
            : h === 'Acceptance criteria'
              ? '- [ ] success\n- [ ] failure'
              : 'Sample only'),
      )
      .join('\n'),
  }));
  const events = [],
    claims = {};
  function add(n, agent, kind, text, m) {
    const id = randomUUID();
    const event = { id, n, kind, text, agent, model: 'Example', at: at(m) };
    if (kind === 'claim') claims[n] = id;
    else if (claims[n]) event.claim = claims[n];
    events.push(event);
  }
  add(33, 'Echo', 'claim', 'agent/33-preset', 235);
  add(33, 'Echo', 'handoff', 'Checked restore behavior with a synthetic preset.', 201);
  add(38, 'Lumen', 'claim', 'agent/38-audio', 160);
  add(38, 'Lumen', 'block', 'Waiting for a Windows host with a test microphone.', 135);
  add(39, 'Iris', 'claim', 'agent/39-layout', 46);
  add(40, 'Atlas', 'claim', 'agent/40-audio', 34);
  add(41, 'Iris-2', 'claim', 'agent/41-focus', 28);
  add(39, 'Iris', 'review', '#48', 23);
  add(42, 'Nova', 'claim', 'agent/42-hint-boundary', 16);
  add(
    40,
    'Atlas',
    'attempt',
    'The mock device only covered startup. Add a mid-session disconnect.',
    13,
  );
  add(
    41,
    'Iris-2',
    'decision',
    'Keep the selected focus when reopening Studio in the same session.',
    8,
  );
  add(
    42,
    'Nova',
    'finding',
    'hintStream accepts an injected clock. The boundary test can run without a timer.',
    3,
  );
  add(
    40,
    'Atlas',
    'handoff',
    'Use the synthetic device fixture for the Linux check. Windows needs a separate run.',
    1,
  );
  return { ...project('FreeLogic/NexQ', issues, events, now), demo: true };
}
