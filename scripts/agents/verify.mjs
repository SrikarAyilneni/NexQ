import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkIssue, checkPR, sections} from './task.mjs';
const template=readFileSync('.github/PULL_REQUEST_TEMPLATE.md','utf8');
const sample={number:7,state:'open',labels:[{name:'agent-ready'}],body:sections.map(h=>'### '+h+'\n\n'+(h==='Dependencies'?'None':h==='Acceptance criteria'?'- [ ] a\n- [ ] b':'An independently verifiable test')).join('\n\n')};
const pr=template.replace('Closes #','Verify practice card reset when a meeting ends.\n\nCloses #7')
.replace('- [ ] Refactor','- [x] Refactor')
.replace('## How was this tested?', '## How was this tested?\n\nTwo component tests passed in a synthetic harness.')
+'\n\nUnchecked items cover native OS runs and the full test suites, which were skipped.\n';
test('Accept a scoped REST issue',()=>checkIssue(sample,7));
test('Reject missing acceptance checks, incomplete issues, PRs and other IDs',()=>{
  for(const bad of [{labels:[]},{state:'closed'},{number:6},{pull_request:{}},{body:''},{body:sample.body.replace('None','Waiting on #3')},{body:sample.body.replace('- [ ] b','')}])
    assert.throws(()=>checkIssue({...sample,...bad},7));
});
test('Accept completed PR structure with explicit omissions',()=>checkPR(pr,template,7));
test('Reject boilerplate, wrong link, omitted checklist, missing evidence or unreported checks',()=>{
  for (const bad of [template,pr.replace('#7','#17'),pr.replace('## Checklist',''),pr.replace('Two component tests passed in a synthetic harness.',''),pr.replace('Unchecked items','')])
    assert.throws(()=>checkPR(bad,template,7));
});
