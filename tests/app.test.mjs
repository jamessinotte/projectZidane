import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {indexedDB} from 'fake-indexeddb';
import {LocalAssistant} from '../dist/assistant.js';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const seed = JSON.parse(await readFile(new URL('../dist/seed.json', import.meta.url), 'utf8'));

async function waitFor(check) {
  for (let i=0;i<100;i++) {
    const value=check();
    if(value)return value;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw new Error('The page did not reach the expected state.');
}

test('browser workflow handles unsupported AI and a pending request across passages', async () => {
  const dom = new JSDOM(html, {url:'https://zidane.example/', pretendToBeVisual:true});
  const {window} = dom;
  window.scrollTo=()=>{};
  window.confirm=()=>true;
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  for(const name of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[name]=window[name];
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:window.navigator});
  Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
  globalThis.indexedDB=indexedDB;
  globalThis.fetch=async()=>({ok:true,json:async()=>structuredClone(seed)});
  globalThis.BroadcastChannel=undefined;
  await import('../dist/app.js');
  await waitFor(()=>document.querySelector('[data-action="new-run"]'));
  // The worked example opens without creating or changing an analyst run.
  document.querySelector('[data-nav="example"]').click();
  assert.match(document.querySelector('.report-heading').textContent,/WORKED EXAMPLE/);
  assert.match(document.querySelector('.content').textContent,/Finding decisions at a glance/);
  assert.equal(document.querySelector('[data-group="exampleTab"][data-tab="report"]').getAttribute('aria-selected'),'true');
  document.querySelector('[data-group="exampleTab"][data-tab="evidence"]').click();
  assert.equal(document.querySelectorAll('.example-findings .passage-example').length,4);
  assert.match(document.querySelector('.example-findings .passage-example').textContent,/Check source.*Connect to Zidane.*Impact & action.*Decide/s);
  document.querySelector('[data-group="exampleTab"][data-tab="report"]').click();
  assert.match(document.querySelector('.report-heading').textContent,/WORKED EXAMPLE.*No reviewer decisions/s);
  assert.ok(document.querySelector('[data-action="download-example-pdf"]'));
  assert.deepEqual([...document.querySelectorAll('.report-status')].map(x=>x.textContent),['Deferred','Retained','Retained','Deferred']);
  assert.equal(document.querySelector('[data-action="export-misp"]'),null);
  document.querySelector('[data-nav="overview"]').click();
  document.querySelector('[data-action="new-run"]').click();
  const create=await waitFor(()=>document.querySelector('form[data-form="new-run"]'));
  create.querySelector('[name="name"]').value='Test analysis';
  const caseSelect=create.querySelector('[name=baseline_id]');
  caseSelect.value=[...caseSelect.options].find(o=>o.textContent.includes('Sandworm')).value;
  create.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>document.querySelector('[data-tab=assessment]'));
  document.querySelector('[data-tab=assessment]').click();
  const panel=await waitFor(()=>document.querySelector('.assistant-panel'));
  assert.match(panel.textContent,/Ask a follow-up question/);
  assert.match(panel.textContent,/browser-only processing/);
  assert.match(document.querySelector('.observation-block').textContent,/not a claim.*Zidane/i);
  assert.match(document.querySelector('.term-guide').textContent,/Hypervisor.*virtual computers/is);
  assert.match(document.querySelector('.passage-example').textContent,/Does Zidane have a hypervisor/i);
  assert.match(document.querySelector('.passage-example').textContent,/does not mention the SCADA system/i);
  assert.match(document.querySelector('.passage-example').textContent,/assumption/i);
  assert.match(document.querySelector('#help-evidence_status').textContent,/Compare the observation/);
  assert.equal(document.querySelector('[name=evidence_status]').value,'unchecked');
  const form=panel.querySelector('form[data-form="assistant"]');
  form.querySelector('[name="assistant-question"]').value='What remains unknown?';
  form.querySelector('[name="assistant-model"]').selectedIndex=1;
  form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>document.querySelector('.toast.error'));
  assert.match(document.querySelector('.toast.error').textContent,/WebGPU/);
  assert.match(document.querySelector('#assistant-status').textContent,/could not be completed/);
  assert.match(document.querySelector('.progress-area').textContent,/0\/2 passage decisions/);

  // Simulate a request in flight while the analyst moves to a different passage.
  const originalAsk=LocalAssistant.prototype.ask;
  let finish;
  LocalAssistant.prototype.ask=()=>new Promise(resolve=>{finish=resolve;});
  try {
    form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(form.querySelector('button[type=submit]').disabled,true);
    const candidate=document.querySelector('[data-change=candidate]');
    candidate.value=candidate.options[1].value;
    candidate.dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.match(document.querySelector('.passage-example').textContent,/did not determine how the actor first entered/i);
    assert.match(document.querySelector('#assistant-status').textContent,/another passage/);
    assert.equal(document.querySelector('.assistant-panel button[type=submit]').disabled,true);
    finish('A draft grounded in the selected passage.');
    await waitFor(()=>!document.querySelector('.assistant-panel button[type=submit]').disabled);
    assert.equal(document.querySelector('#assistant-status').textContent,'');
    const switched=document.querySelector('[data-change=candidate]');
    switched.value=switched.options[0].value;
    switched.dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.match(document.querySelector('#assistant-output').textContent,/selected passage/);
    assert.equal(document.querySelector('#assistant-result').hidden,false);
    assert.match(document.querySelector('.progress-area').textContent,/0\/2 passage decisions/);

    // Fields inside collapsed sections remain part of the saved assessment.
    const assessment=document.querySelector('form[data-form=assessment]');
    assessment.querySelector('[name=defensive_requirement]').value='Review remote access monitoring.';
    assessment.querySelector('[name=notes]').value='Keep the source limitations visible.';
    assessment.querySelector('[name=profile_asset_ids]').checked=true;
    assessment.querySelector('[name=analyst_decision]').value='defer';
    assessment.querySelector('[name=decision_reason]').value='The project connection is not established.';
    assessment.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('.progress-area').textContent.includes('1/2 passage decisions'));
    assert.equal(document.querySelector('[name=defensive_requirement]').value,'Review remote access monitoring.');
    assert.equal(document.querySelector('[name=notes]').value,'Keep the source limitations visible.');
    assert.equal(document.querySelector('[name=profile_asset_ids]').checked,true);

    // Declining to leave must keep the unsaved assessment and restore the selection.
    const note=document.querySelector('[name=evidence_reason]');
    note.value='Unsaved analyst notes';
    note.dispatchEvent(new window.Event('input',{bubbles:true}));
    window.confirm=()=>false;
    const selector=document.querySelector('[data-change=candidate]');
    const original=selector.value;
    selector.value=selector.options[1].value;
    selector.dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.equal(document.querySelector('[data-change=candidate]').value,original);
    assert.equal(document.querySelector('[name=evidence_reason]').value,'Unsaved analyst notes');
    assert.match(document.querySelector('#save-status').textContent,/Unsaved form changes/);

    // Selecting an import must also respect unsaved pasted text.
    window.confirm=()=>true;
    document.querySelector('[data-nav=exports]').click();
    const pasted=document.querySelector('form[data-form=paste-import] textarea');
    pasted.value='Unfinished JSON';
    pasted.dispatchEvent(new window.Event('input',{bubbles:true}));
    window.confirm=()=>false;
    const upload=document.querySelector('#import-files');
    Object.defineProperty(upload,'files',{configurable:true,value:[{size:2,text:async()=>'{ }'}]});
    upload.dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.equal(document.querySelector('form[data-form=paste-import] textarea').value,'Unfinished JSON');
    assert.match(document.querySelector('#save-status').textContent,/Unsaved form changes/);
  } finally {
    LocalAssistant.prototype.ask=originalAsk;
    dom.window.close();
  }
});
