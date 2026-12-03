import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {indexedDB} from 'fake-indexeddb';

const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const seed=JSON.parse(await readFile(new URL('../dist/seed.json',import.meta.url),'utf8'));
async function waitFor(check){for(let i=0;i<150;i++){const value=check();if(value)return value;await new Promise(resolve=>setTimeout(resolve,10));}throw new Error('The expected page did not appear.');}
function makeBrowser(){
  const dom=new JSDOM(html,{url:'https://zidane-case-test.example/',pretendToBeVisual:true});
  const {window}=dom;window.scrollTo=()=>{};window.confirm=()=>true;window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  for(const name of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[name]=window[name];
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:window.navigator});
  Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
  globalThis.indexedDB=indexedDB;globalThis.fetch=async()=>({ok:true,json:async()=>structuredClone(seed)});globalThis.BroadcastChannel=undefined;
  return dom;
}

test('Create a case, open its source, assess multiple passages and reopen the work',async()=>{
  let dom=makeBrowser();
  try {
    await import('../dist/app.js?case-flow');
    (await waitFor(()=>document.querySelector('[data-action=create-case]'))).click();
    const form=document.querySelector('form[data-form=create-case]');
    assert.ok(form);assert.equal(form.querySelector('#case-source-link').hidden,true);
    const url=form.querySelector('[name=case_url]');
    url.value='javascript:alert(1)';url.dispatchEvent(new window.Event('input',{bubbles:true}));
    assert.equal(form.querySelector('#case-source-link').hidden,true);
    url.value='https://example.org/report';url.dispatchEvent(new window.Event('input',{bubbles:true}));
    assert.equal(form.querySelector('#case-source-link').hidden,false);
    assert.equal(form.querySelector('#case-source-link').href,'https://example.org/report');
    form.querySelector('[name=case_name]').value='Sandworm';
    form.querySelector('[name=passage_quote_0]').value='A quoted source passage.';
    form.querySelector('[name=passage_observation_0]').value='The reported victim was affected.';
    form.querySelector('[name=passage_location_0]').value='First paragraph';
    form.querySelector('[data-action=add-case-passage]').click();
    form.querySelector('[name=passage_title_1]').value='Another behavior';
    form.querySelector('[name=passage_quote_1]').value='A second cited passage.';
    form.querySelector('[name=passage_observation_1]').value='A second reported behavior.';
    form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('.assessment-panel form[data-form=assessment]'));
    assert.match(document.querySelector('.progress-area').textContent,/0 \/ 2 passages started/);
    assert.match(document.querySelector('.evidence-box').textContent,/A quoted source passage/);
    assert.equal(document.querySelector('.evidence-box a[href="https://example.org/report"]').target,'_blank');
    assert.match(document.querySelector('.misp-guide').textContent,/attribute records one typed value/);
    const assessment=document.querySelector('form[data-form=assessment]');
    assessment.querySelector('[name=misp_type]').value='domain';
    assessment.querySelector('[name=misp_value]').value='example.org';
    assessment.querySelector('[name=next_step]').value='Review supplier access.';
    assessment.querySelector('[name=solution_specifics]').value='Ask the support team to list their accounts.';
    assessment.querySelector('[name=analyst_decision]').value='defer';
    assessment.querySelector('[name=decision_reason]').value='The company connection needs review.';
    assessment.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('.progress-area').textContent.includes('1 / 2'));
    assert.equal(document.querySelector('[name=misp_type]').value,'domain');
    assert.equal(document.querySelector('[name=misp_value]').value,'example.org');
    assert.equal(document.querySelector('[name=analyst_decision]').value,'defer');
    assert.match(document.querySelector('.decision-box').textContent,/The company connection needs review/);
    document.querySelector('[data-tab=report]').click();
    assert.match(document.querySelector('.report-finding').textContent,/Review supplier access/);
    assert.match(document.querySelector('.report-finding').textContent,/Ask the support team to list their accounts/);
    assert.match(document.querySelector('.report-finding').textContent,/Deferred/);
    assert.match(document.querySelector('.report-heading').textContent,/No reviewer decisions/);
    let printed=false;window.print=()=>{printed=true;};document.querySelector('[data-action=print-client-report]').click();assert.equal(printed,true);
    assert.ok(document.querySelector('[data-action=download-client-report]'));
    document.querySelector('[data-tab=assessment]').click();
    const selector=document.querySelector('[data-change=candidate]');selector.value=selector.options[1].value;selector.dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.match(document.querySelector('.evidence-box').textContent,/A second cited passage/);
    dom.window.close();
    dom=makeBrowser();await import('../dist/app.js?case-flow-reopen');
    (await waitFor(()=>document.querySelector('[data-nav=analysis]'))).click();
    await waitFor(()=>document.querySelector('.assessment-panel form[data-form=assessment]'));
    assert.match(document.querySelector('.progress-area').textContent,/1 \/ 2 passages started/);
    assert.equal(document.querySelector('[name=misp_type]').value,'domain');
    assert.equal(document.querySelector('[name=misp_value]').value,'example.org');
    assert.equal(document.querySelector('[name=solution_specifics]').value,'Ask the support team to list their accounts.');
    document.querySelector('[data-nav=example]').click();
    assert.equal(document.querySelectorAll('.example-finding').length,4);
    assert.match(document.querySelector('.example-review').textContent,/not received an independent human review/i);
    assert.equal(document.querySelectorAll('.example-actions li').length,3);
  } finally {dom.window.close();}
});

test('Start with a website, add evidence later, and move through the guided steps',async()=>{
  const dom=makeBrowser();
  try {
    await import('../dist/app.js?source-first-flow');
    (await waitFor(()=>document.querySelector('[data-action=create-case]'))).click();
    const create=document.querySelector('form[data-form=create-case]');
    create.querySelector('[name=case_name]').value='Source first';
    create.querySelector('[name=case_url]').value='https://example.org/source';
    create.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('.empty-source'));
    assert.equal(document.querySelector('.empty-source a').href,'https://example.org/source');
    document.querySelector('[data-action=add-passage]').click();
    let add=document.querySelector('form[data-form=add-passage]');
    add.querySelector('[name=passage_quote_0]').value='An exact quoted passage.';
    add.querySelector('[name=passage_observation_0]').value='The report describes an incident.';
    add.querySelector('[name=passage_location_0]').value='Page 2';
    add.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('form[data-form=assessment]'));
    const form=document.querySelector('form[data-form=assessment]');
    assert.equal(form.querySelector('[data-step-panel="0"]').hidden,false);
    assert.equal(form.querySelector('[data-step-panel="1"]').hidden,true);
    form.querySelector('[name=evidence_reason]').value='The passage supports this observation.';
    form.querySelector('[data-action=assessment-next]').click();
    assert.equal(form.querySelector('[data-step-panel="0"]').hidden,true);
    assert.equal(form.querySelector('[data-step-panel="1"]').hidden,false);
    form.querySelector('[data-action=assessment-next]').click();
    assert.equal(form.querySelector('[data-step-panel="2"]').hidden,false);
    form.querySelector('[data-action=assessment-next]').click();
    assert.equal(form.querySelector('[data-step-panel="3"]').hidden,false);
    form.querySelector('[name=analyst_decision]').value='defer';
    form.querySelector('[name=decision_reason]').value='The Zidane connection is unknown.';
    form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('.progress-area').textContent.includes('1 / 1'));
    document.querySelector('[data-action=add-passage]').click();
    add=document.querySelector('form[data-form=add-passage]');
    add.querySelector('[name=passage_quote_0]').value='Another source passage.';
    add.querySelector('[name=passage_observation_0]').value='Another reported incident behavior.';
    add.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
    await waitFor(()=>document.querySelector('.progress-area').textContent.includes('1 / 2'));
    const selector=document.querySelector('[data-change=candidate]');selector.value=selector.options[0].value;selector.dispatchEvent(new window.Event('change',{bubbles:true}));
    assert.equal(document.querySelector('[name=evidence_reason]').value,'The passage supports this observation.');
    assert.equal(document.querySelector('[name=decision_reason]').value,'The Zidane connection is unknown.');
  } finally {dom.window.close();}
});
