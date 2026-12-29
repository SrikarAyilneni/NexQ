// Integration checks with the actual NexQ store, DOM, Vite entry and a fake Tauri bridge.
import {afterEach, expect, test, vi} from 'vitest';
const bridge = vi.hoisted(()=>({label:'launcher',callbacks:new Map(),saved:{}}));
vi.mock('@tauri-apps/api/window',()=>({getCurrentWindow:()=>({label:bridge.label})}));
vi.mock('@tauri-apps/api/event',()=>({listen:async(name,fn)=>{
  bridge.callbacks.set(name,fn);
  return ()=>bridge.callbacks.delete(name);
}}));
vi.mock('@tauri-apps/plugin-store',()=>({load:async()=>({
  get:async k=>bridge.saved[k],
  set:async (k,v)=>{bridge.saved[k]=v;},
})}));
import {useScenarioStore} from '../src/stores/scenarioStore';
import {makePrompt, summaryPrompt} from './hints.mjs';
afterEach(()=>{
  window.dispatchEvent(new Event('pagehide'));
  localStorage.clear();
  document.getElementById('freelogic-coaching')?.remove();
});
test('The launcher registers a real scenario and sets the next default',async()=>{
  bridge.label='launcher';
  await import('./entry.js?test-launcher');
  const root=document.querySelector('#freelogic-coaching').shadowRoot;
  root.querySelector('select').value='Cloud native';
  root.querySelector('#install').click();
  const scenario=useScenarioStore.getState().getActiveTemplate();
  expect(scenario.system_prompt).toBe(makePrompt('Cloud native'));
  expect(scenario.name).toBe('FreeLogic · Cloud native');
  await vi.waitFor(()=>expect(bridge.saved.defaultScenarioId).toBe(scenario.id));
  expect(bridge.saved.customScenarios).toContainEqual(scenario);
  root.querySelector('#install').click();
  expect(useScenarioStore.getState().customScenarios).toHaveLength(1);
});
test('A cancelled stream is ignored, then a completed stream displays and clears',async()=>{
  bridge.label='overlay';
  localStorage.setItem('freelogic.compactHint.v1','yes');
  await import('./entry.js?test-overlay');
  await vi.waitFor(()=>expect(bridge.callbacks.has('llm_stream_end')).toBe(true));
  const root=document.querySelector('#freelogic-coaching').shadowRoot;
  const card=root.querySelector('#card');
  function answer(request_id,cancelled){
    const send=(key,payload)=>bridge.callbacks.get('llm_stream_'+key)({payload:{request_id,...payload}});
    send('start',{mode:'Assist',system_prompt:makePrompt()});
    send('token',{token:'Hint | Which index '});
    send('token',{token:'leaves the window?'});
    send('end',{cancelled});
  }
  answer('first',true);expect(card.hidden).toBe(true);
  answer('second',false);expect(card.hidden).toBe(false);
  expect(card.querySelector('p').textContent).toBe('Which index leaves the window?');
  bridge.callbacks.get('meeting_ended')({payload:'id'});
  expect(card.hidden).toBe(true);
  expect(card.querySelector('p').textContent).toBe('');
});

test('Reopening restores only an exact active preset without writing to the store',async()=>{
  bridge.label='launcher';
  const before=useScenarioStore.getState();
  const dsa={id:'custom_dsa',name:'FreeLogic · DSA',is_custom:true,
    system_prompt:makePrompt('DSA'),summary_prompt:summaryPrompt};
  try {
    await import('./entry.js?test-reopen');
    const root=document.querySelector('#freelogic-coaching').shadowRoot;
    const dialog=root.querySelector('dialog');
    dialog.showModal=vi.fn();
    dialog.close=vi.fn();
    const check=(scenario,expected)=>{
      useScenarioStore.setState({activeScenarioId:scenario.id,customScenarios:[scenario]});
      const changed=vi.fn();
      const unsubscribe=useScenarioStore.subscribe(changed);
      try {
        root.querySelector('select').value='Cloud native';
        root.querySelector('.launch').click();
        expect(root.querySelector('select').value).toBe(expected);
        expect(root.querySelector('textarea').value).toBe(makePrompt(expected));
        root.querySelector('#close').click();
        expect(changed).not.toHaveBeenCalled();
      } finally { unsubscribe(); }
    };
    check(dsa,'DSA');
    check({...dsa,system_prompt:dsa.system_prompt+' edited'},'Mixed panel');
    check({...dsa,summary_prompt:'Edited review'},'Mixed panel');
    check({...dsa,name:'Unrelated',system_prompt:'Other task'},'Mixed panel');
    expect(dialog.showModal).toHaveBeenCalledTimes(4);
  } finally { useScenarioStore.setState(before,true); }
});
