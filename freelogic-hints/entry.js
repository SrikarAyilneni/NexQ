// Loaded by Vite in NexQ's existing windows. All audio and LLM traffic stays
// with NexQ. No new windows, network requests, global shortcuts or API key UI.
import {getCurrentWindow} from '@tauri-apps/api/window';
import {useScenarioStore} from '../src/stores/scenarioStore';
import {listen} from '@tauri-apps/api/event';
import {makePrompt, summaryPrompt, topics, hintStream} from './hints.mjs';
import css from './panel.css?inline';

const preference = 'freelogic.compactHint.v1';
function isOn() {
  try { return localStorage.getItem(preference) === 'yes'; } catch { return false; }
}
function mount(markup) {
  const host = document.createElement('div');
  host.id = 'freelogic-coaching';
  const ui = host.attachShadow({mode:'open'});
  const style = document.createElement('style');
  style.textContent = css;
  const t = document.createElement('template');
  // Only constant app markup is used here. Provider text always uses textContent.
  t.innerHTML = markup;
  ui.append(style,t.content.cloneNode(true));
  document.body.append(host);
  return selector => ui.querySelector(selector);
}
function launcher() {
  const q = mount(`
    <button type="button" class="launch">Hint studio</button>
    <dialog aria-labelledby="title">
      <header><div><div class="eyebrow">FreeLogic • Practice</div><h2 id="title">Hint studio</h2></div><button id="close">Close</button></header>
      <p>Ask for a single short question that helps you take the next step. Use for mocks or when the panel allows live coaching.</p>
      <label>Interview focus<select id="topic"></select></label>
      <textarea readonly aria-label="Scenario system prompt" rows="5"></textarea>
      <div class="controls"><button class="primary" id="install">Use preset</button><button id="copy">Copy prompt</button><button id="summary">Copy review</button></div>
      <small role="status" id="status">Use preset sets your default scenario for new sessions. Check the selection at start.</small>
      <ol>
        <li>Select the FreeLogic scenario when starting your next mock. Switch back in <b>AI Scenarios</b> after practice.</li>
        <li>Choose local transcription for both sides. In <b>LLM Providers</b> enter your own key and test the connection.</li>
        <li>Under <b>AI Actions</b>, turn on Question Detection and Auto-Answer for your practice session.</li>
      </ol>
      <label class="switch"><input type="checkbox" id="enable"> Show a compact hint card in the meeting window</label>
      <small>This checkbox controls the card only. It does not enable AI or audio. The original answer panel stays available. Cloud models receive prompt context. Use synthetic data.</small>
      <small>Window privacy depends on the desktop and sharing software. Treat shared content as visible.</small>
    </dialog>`);
  for (const title of Object.keys(topics)) q('#topic').add(new Option(title,title));
  const matches = (scenario, prompt) => scenario?.is_custom &&
    scenario.system_prompt === prompt && scenario.summary_prompt === summaryPrompt;
  const draw = () => { q('textarea').value = makePrompt(q('#topic').value); };
  const restoreTopic = () => {
    const active = useScenarioStore.getState().getActiveTemplate();
    q('#topic').value = Object.keys(topics).find(title => matches(active, makePrompt(title))) ?? 'Mixed panel';
    draw();
  };
  restoreTopic();
  q('#topic').onchange = draw;
  q('.launch').onclick = () => { q('#enable').checked = isOn(); restoreTopic(); q('dialog').showModal(); };
  q('#close').onclick = () => q('dialog').close();
  q('#enable').onchange = e => {
    try {
      localStorage.setItem(preference, e.target.checked ? 'yes' : 'no');
      q('#status').textContent = 'Card preference saved. This does not change your NexQ scenario.';
    } catch {
      e.target.checked = false;
      q('#status').textContent = 'Local storage unavailable. Use the normal answer panel.';
    }
  };
  q('#install').onclick = async () => {
    const topic = q('#topic').value;
    const prompt = makePrompt(topic);
    const name = 'FreeLogic · '+topic;
    q('#install').disabled = true;
    try {
      const store = useScenarioStore.getState();
      const found = store.customScenarios.find(s => matches(s, prompt));
      let preset = found;
      if (!preset) {
        const names = new Set(store.customScenarios.map(s=>s.name));
        let label = name;
        for(let n=2; names.has(label); ++n) label = name+' ('+n+')';
        preset = {id:'custom_'+crypto.randomUUID(), name:label, description:'One short guiding question at a time.',
          system_prompt:prompt, summary_prompt:summaryPrompt, is_custom:true};
        store.createCustomScenario(preset);
      }
      store.setActiveScenario(preset.id);
      q('#status').textContent = 'Selected '+preset.name+'. Confirm the scenario when starting a new mock.';
    } catch {
      q('#status').textContent = 'Could not select a preset. Copy the prompt and paste it in AI Scenarios.';
    } finally { q('#install').disabled = false; }
  };
  async function copy(value, kind) {
    try {
      await navigator.clipboard.writeText(value);
      q('#status').textContent = kind+' copied. Paste it into the matching scenario field.';
    } catch {
      q('textarea').value = value;
      q('textarea').focus();
      q('textarea').select();
      q('#status').textContent = kind+' selected. Press Ctrl+C to copy.';
    }
  }
  q('#copy').onclick = () => { draw(); void copy(q('textarea').value,'System prompt'); };
  q('#summary').onclick = () => { void copy(summaryPrompt,'Review prompt'); };
}
async function overlay() {
  const q = mount(`<section hidden id="card" aria-live="polite"><header><span class="eyebrow">Practice hint</span><button aria-label="Dismiss hint">Dismiss</button></header><p></p></section>`);
  let timer;
  const stream = hintStream();
  const clear = () => {
    clearTimeout(timer);
    q('#card').hidden = true;
    q('p').textContent = '';
  };
  const reset = () => { stream.reset(); clear(); };
  q('button').onclick = clear;
  const listeners = [];
  const stop = () => { reset(); for (const fn of listeners.splice(0)) fn(); };
  window.addEventListener('pagehide',stop,{once:true});
  window.addEventListener('storage', e => { if (e.key === preference) reset(); });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) reset(); });
  try {
    for (const key of ['meeting_started','meeting_ended','nexq:meeting_ended','llm_stream_start','llm_stream_token','llm_stream_end','llm_stream_error']) {
      listeners.push(await listen(key, e => {
        if (key.includes('meeting') || !isOn() || document.hidden) { reset(); return; }
        const hint = stream.handle(key,e.payload);
        if (hint) {
          clear();
          q('p').textContent = hint;
          q('#card').hidden = false;
          timer = setTimeout(clear,18000);
        }
      }));
    }
  } catch { stop(); console.warn('Compact hints unavailable. Use the NexQ response panel.'); }
}
try {
  const label = getCurrentWindow().label;
  if (label === 'launcher') launcher();
  if (label === 'overlay') void overlay();
} catch { console.warn('Hint studio requires NexQ desktop.'); }
