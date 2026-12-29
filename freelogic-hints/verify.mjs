import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const {parseHint,hintStream,topics,makePrompt,summaryPrompt}=await import(existsSync(new URL('./hints.mjs',import.meta.url))?'./hints.mjs':'../extension/hints.mjs');
const question='What survives if the replica restarts?';
const ok='Hint | '+question;
function start(s,id='x'){s.handle('llm_stream_start',{request_id:id});}
function send(s,text,id='x'){s.handle('llm_stream_token',{token:text,request_id:id});}
function end(s,id='x'){return s.handle('llm_stream_end',{request_id:id});}
test('Five focus profiles and the review prompt',()=>{
  assert.equal(Object.keys(topics).length,5);
  for(const t of Object.keys(topics)) {
    const p=makePrompt(t);assert.ok(p.includes(topics[t]));assert.match(p,/12 words/);
    const examples=p.split('\n').filter(v=>v.startsWith('Hint | '));
    assert.equal(examples.length,3);assert.ok(examples.every(parseHint));
  }
  assert.match(summaryPrompt,/10-minute/);assert.throws(()=>makePrompt('bad'));
});
test('Accepts 12 words but not 13',()=>{
  assert.equal(parseHint(ok),question);
  assert.ok(parseHint('Hint | '+'word '.repeat(11)+'end?'));
  assert.equal(parseHint('Hint | '+'word '.repeat(12)+'end?'),null);
});
test('No untagged content, code, multiple questions, links or secrets',()=>{
 for(const x of [question,'Hint | First? Second?','Hint | A\nB?','Hint | <b>tag</b>?','Hint | https://example.com?','Hint | sk-placeholder?','Hint | answer.',undefined, 'Hint | '+'x'.repeat(180)+'?'])assert.equal(parseHint(x),null);
});
test('Every split of the prefix and text yields one completed card',()=>{
 for(let i=0;i<=ok.length;i++){
   const s=hintStream();start(s);send(s,ok.slice(0,i));send(s,ok.slice(i));
   assert.equal(end(s),question);assert.equal(end(s),null);
 }
});
test('Camel-case ID and delta field',()=>{
 const s=hintStream(); s.handle('llm_stream_start',{requestId:1});
 s.handle('llm_stream_token',{requestId:1,delta:ok});
 assert.equal(s.handle('llm_stream_end',{requestId:1}),question);
});
test('Stale response cannot replace newer hint',()=>{
 const s=hintStream();start(s,'1');start(s,'2');send(s,ok,'2');send(s,'Hint | Earlier?','1');
 assert.equal(end(s,'2'),question);assert.equal(end(s,'1'),null);
});
test('Expired, cancelled, wrong-shape and oversized requests are discarded',()=>{
 let time=10;const s=hintStream(()=>time);
 start(s);send(s,ok);assert.equal(s.handle('llm_stream_end',{request_id:'x',cancelled:true}),null);
 start(s);send(s,ok);time+=31000;assert.equal(end(s),null);
 start(s);send(s,ok);s.handle('llm_stream_error',{request_id:'x'});assert.equal(end(s),null);
 start(s);s.handle('llm_stream_token',{request_id:'x',bad:'payload'});send(s,ok);assert.equal(end(s),null);
 start(s); send(s,'Hint | '+'a'.repeat(220));send(s,ok);assert.equal(end(s),null);
 send(s,ok);assert.equal(end(s),null);
});
test('Duplicate suppression and session reset',()=>{
 let time=1;const s=hintStream(()=>time);
 const one=()=>{start(s); send(s,ok);return end(s)};
 assert.equal(one(),question);assert.equal(one(),null);time+=15001;assert.equal(one(),question);
 start(s);send(s,ok);s.reset();assert.equal(end(s),null);assert.equal(one(),question);
});

test('Rejected duplicate at 14,999 ms does not delay redisplay at 15,000 ms',()=>{
 let elapsed=0;
 const stream=hintStream(()=>elapsed);
 const complete=id=>{
  start(stream,id);
  send(stream,ok,id);
  return end(stream,id);
 };
 assert.equal(complete('first'),question);
 elapsed=14999;
 assert.equal(complete('early'),null);
 elapsed=15000;
 assert.equal(complete('boundary'),question);
});
