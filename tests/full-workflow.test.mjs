import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';
import * as C from '../dist/core.js';
import {openStorage} from '../dist/storage.js';
import {DEFAULT_WEIGHTS} from '../dist/intelligence.js';
import {validateShareFile,archiveReports} from '../dist/report-sharing.js';
import handler from '../api/ai.js';

const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const seed=JSON.parse(await readFile(new URL('../dist/seed.json',import.meta.url),'utf8'));
const waitFor=async(check,label)=>{for(let i=0;i<250;i++){const value=check();if(value)return value;await new Promise(resolve=>setTimeout(resolve,8));}throw Error('Did not reach '+label+': '+(document.querySelector('#main')?.textContent??'').slice(0,400)+' '+(document.querySelector('.toast.error')?.textContent??''));};
const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(body)});
function browser(factory){
 const dom=new JSDOM(html,{url:'https://zidane-full-test.example/',pretendToBeVisual:true});
 const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 for(const k of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[k]=w[k];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:w.navigator});
 Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
 globalThis.indexedDB=factory;globalThis.BroadcastChannel=undefined;
 return dom;
}
function click(selector){const el=document.querySelector(selector);assert.ok(el,selector);el.click();}
function submit(form){form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));}
async function currentState(factory){const storage=await openStorage(factory);try{return (await storage.load()).workspace;}finally{storage.close();}}
async function fixture({review=true}={}){
 const state=C.seedWorkspace(seed),repo=new C.Repository(state);
 for(const label of ['QA campaign one','QA campaign two']){
  const made=await C.createCaseFromReport(repo,{name:label,url:'https://example.org/'+label.replaceAll(' ','-'),profileVersion:'slides-2',ruleVersion:'slide-method-2',passages:[{title:'Synthetic administrative activity',quote:'Synthetic test evidence about legitimate administrative activity.',observation:'Synthetic example for a defensive test only.',location:'Test section 1'}]},'Analyst');
  const b=made.data,c=b.candidates[0];
  let run=C.createRun(repo,made.id,label,'Analyst');
  const a={...C.blankAssessment(),evidence_status:'supports',evidence_reason:'The synthetic passage supports the test observation.',required_access:'Administrative access in the synthetic example.',profile_asset_ids:['enterprise-identity'],connection_status:'unknown',connection_reason:'A comparable account may be relevant if present.',zidane_pathway:'Only if a comparable account exists.',targetable_function:'Mission support',consequence:'Potential unauthorized access.',next_step:'Confirm the account inventory.',intelligence_requirement:'Identify account and access boundaries.',assumptions:'A comparable path may exist.',unknowns:'No actual Zidane account is established.',essential_unknowns:true,relevance:'generally instructive',evidence_confidence:{level:'high',reason:'The synthetic passage explicitly states it.'},relevance_confidence:{level:'medium',reason:'The project connection is conditional.'},analyst_decision:'retain',decision_reason:'Synthetic QA general lesson only.',attack_ids:['T1078'],notes:'ATT&CK T1078: Valid Accounts [enterprise-attack] — Synthetic QA mapping.'};
  run=C.saveAssessment(repo,run.id,c.id,a,'Analyst',run.revision);
  run=C.saveSummary(repo,run.id,Object.fromEntries(b.ruleset.questions.map((_,i)=>[String(i),'Synthetic answer — not actual threat intelligence.'])),'Analyst',run.revision);
  run=C.completeRun(repo,run.id,1,'Analyst',run.revision);
  if(review)C.reviewCandidate(repo,run.id,c.id,'retain','Synthetic QA review.','Reviewer',run.revision);
 }
 return state;
}
test('Browser: editable weights survive reload and backup restore; combined synthesis handles failure and saves a valid report',async()=>{
 const factory=new IDBFactory(),storage=await openStorage(factory);
 const initial=await fixture();await storage.save(initial,0);storage.close();
 let dom=browser(factory),calls=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const data=JSON.parse(opts.body);
  if(path==='/api/ai'&&data.task==='synthesis'){
   calls++;
   if(calls===1)return response({error:'Test quota limit reached.'},429);
   assert.equal(data.assessment.findings.length,2);
   const ids=data.assessment.findings.map(f=>f.id);
   return response({draft:{overview:'Synthetic combined QA result.',insights:[{text:'Both synthetic reports contain a shared theme.',evidence_ids:ids}],actions:[{stage:'now',text:'Confirm inventory.',why:'Synthetic evidence only.',evidence_ids:ids}],uncertainties:['No real exposure established.']}});
  }
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?full-workflow');
  await waitFor(()=>document.querySelector('[data-nav=intelligence]'),'workspace');
  click('[data-nav=intelligence]');
  let form=document.querySelector('form[data-form=triage-weights]');
  form.elements.relevance.value='35';form.elements.evidence.value='15';
  form.elements.relevance.dispatchEvent(new window.Event('input',{bubbles:true}));
  submit(form);
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Review weights saved'),'weights saved');
  const changed={...DEFAULT_WEIGHTS,relevance:35,evidence:15};
  assert.deepEqual((await currentState(factory)).triage_weights,changed);
  dom.window.close();dom=browser(factory);await import('../dist/app.js?full-reopen');
  await waitFor(()=>document.querySelector('[data-nav=intelligence]'),'reopen');
  click('[data-nav=intelligence]');form=document.querySelector('form[data-form=triage-weights]');
  assert.equal(form.elements.relevance.value,'35');
  click('[data-nav=combined]');
  // Choose just the two synthetic test campaigns; built-in starter cases have no saved findings.
  for(const input of [...document.querySelectorAll('[data-combined-campaign]')]){
   if(input.value.startsWith('qa campaign'))continue;
   const fresh=[...document.querySelectorAll('[data-combined-campaign]')].find(el=>el.value===input.value);
   fresh.checked=false;fresh.dispatchEvent(new window.Event('change',{bubbles:true}));
  }
  assert.match(document.querySelector('#main').textContent,/Valid Accounts/);
  click('[data-action=generate-combined]');
  await waitFor(()=>document.querySelector('#combined-ai-status')?.textContent.includes('Test quota limit reached'),'quota failure');
  assert.equal(document.querySelector('[data-action=generate-combined]').disabled,false);
  click('[data-action=generate-combined]');
  await waitFor(()=>document.querySelector('#main').textContent.includes('Synthetic combined QA result.'),'combined result');
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Combined assessment saved'),'archive saved');
  const saved=await currentState(factory);
  const files=archiveReports(saved);assert.equal(files.length,1);await validateShareFile(files[0]);
  assert.equal(files[0].view.shared[0].id,'T1078');
  click('[data-action=combined-tab][data-tab=saved]');
  click('[data-action=open-combined-saved]');
  assert.match(document.querySelector('#main').textContent,/Synthetic combined QA result/);
  // Restore a complete backup through the actual import UI.
  click('[data-nav=exports]');
  const upload=document.querySelector('#import-files'),backup=JSON.stringify({...saved,triage_weights:{...DEFAULT_WEIGHTS,relevance:40,evidence:10}});
  Object.defineProperty(upload,'files',{configurable:true,value:[{name:'workspace.json',size:backup.length,text:async()=>backup}]});
  upload.dispatchEvent(new window.Event('change',{bubbles:true}));
  await waitFor(()=>document.querySelector('[data-action=import-files]'),'backup preview');
  click('[data-action=import-files]');
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Workspace restored'),'backup restored');
  click('[data-nav=intelligence]');
  assert.equal(document.querySelector('form[data-form=triage-weights]').elements.relevance.value,'40');
  assert.equal(archiveReports(await currentState(factory)).length,1);
  assert.doesNotMatch(document.querySelector('#main').textContent,/Unable to display this view/);
 }finally{dom.window.close();}
});
function req(body,headers={},method='POST'){
 return {method,headers:{origin:'https://example.org',host:'example.org','content-type':'application/json','x-vercel-forwarded-for':'test-client',...headers},body};
}
async function invoke(request){
 const result={headers:{}};const res={setHeader(k,v){result.headers[k]=v;},status(n){result.status=n;return this;},json(data){result.body=data;return this;}};
 await handler(request,res);return result;
}
test('AI endpoint: rejects invalid input, cross-origin requests and malformed provider responses; recovers from quota errors',async()=>{
 const previous=process.env.OPENAI_API_KEY,oldFetch=globalThis.fetch;
 let calls=0,mode='quota';
 process.env.OPENAI_API_KEY='test-key-not-real';
 globalThis.fetch=async(url,opts)=>{
  calls++;assert.match(url,/api\.openai\.com\/v1\/responses/);
  const body=JSON.parse(opts.body);assert.equal(body.store,false);
  if(mode==='quota')return response({},429);
  if(mode==='malformed')return response({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'not JSON'}]}]});
  return response({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({passages:[{title:'Test evidence',quote:'Synthetic defensive evidence is present.',observation:'Synthetic test observation.'}]})}]}]});
 };
 try{
  assert.equal((await invoke(req({}, {},'GET'))).body.configured,true);
  assert.equal((await invoke(req({task:'extract',report:'x'},{origin:'https://wrong.example'}))).status,403);
  assert.equal((await invoke(req({task:'extract',report:'short'}))).status,400);
  assert.equal(calls,0);
  const body={task:'extract',report:'Synthetic defensive evidence is present. This is a QA fixture.',location:'Test'};
  const quota=await invoke(req(body));assert.equal(quota.status,429);assert.match(quota.body.error,/rate limit|credit/);
  mode='malformed';const malformed=await invoke(req(body));assert.equal(malformed.status,502);
  mode='ok';const success=await invoke(req(body));assert.equal(success.status,200);assert.equal(success.body.draft.passages.length,1);
  assert.equal(success.body.draft.passages[0].quote,'Synthetic defensive evidence is present.');
 }finally{globalThis.fetch=oldFetch;if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});

test('Browser: disabled review navigation, MISP and PDF exports, and combined synthesis for analyst-only findings',async()=>{
 const factory=new IDBFactory(),storage=await openStorage(factory);await storage.save(await fixture({review:false}),0);storage.close();
 const dom=browser(factory);let calls=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const data=JSON.parse(opts.body);
  if(path==='/api/ai'&&data.task==='synthesis'){
   calls++;assert.equal(data.assessment.findings.length,2);assert.ok(data.assessment.findings.every(f=>!f.reviewed));
   const ids=data.assessment.findings.map(f=>f.id);
   return response({draft:{overview:'Combined unreviewed analyst findings.',insights:[{text:'Shared administrative theme.',evidence_ids:ids}],actions:[{stage:'now',text:'Confirm inventory.',why:'Synthetic defensive check.',evidence_ids:ids}],uncertainties:['No confirmed exposure.']}});
  }
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?exports-no-review');await waitFor(()=>document.querySelector('[data-nav=exports]'),'workspace');
  const placeholder=document.querySelector('.nav-unavailable');assert.match(placeholder.textContent,/Review findings.*Not featured yet/);assert.equal(placeholder.getAttribute('aria-disabled'),'true');assert.equal(document.querySelector('[data-nav=review]'),null);
  click('[data-nav=exports]');
  assert.ok(document.querySelector('[data-action=export-misp]'));assert.ok(document.querySelector('[data-action=download-case-pdf]'));
  click('[data-nav=combined]');
  assert.equal(document.querySelector('[data-combined-drafts]'),null);
  const button=document.querySelector('[data-action=generate-combined]');assert.equal(button.disabled,false);assert.ok(document.querySelector('[data-action=download-combined-pdf]'));
  button.click();
  await waitFor(()=>document.querySelector('#main')?.textContent.includes('Combined unreviewed analyst findings.'),'combined synthesis');
  assert.equal(calls,1);
 }finally{dom.window.close();}
});
