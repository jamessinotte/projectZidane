import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';
import * as C from '../dist/core.js';
import {openStorage} from '../dist/storage.js';
import {makeSectionInput,parseSectionDraft,sectionMessages,sectionAnswerText} from '../dist/section-ai.js';
import {parseConnectionDraft,connectionMessages} from '../dist/connection-ai.js';
import handler from '../api/ai.js';

const seed=JSON.parse(await readFile(new URL('../dist/seed.json',import.meta.url),'utf8'));
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(body)});
async function fixture(){
 const state=C.seedWorkspace(seed),repo=new C.Repository(state);
 const made=await C.createCaseFromReport(repo,{name:'Summary QA',url:'https://example.org/report',profileVersion:'slides-2',ruleVersion:'slide-method-2',passages:[{title:'Administrative access',quote:'A synthetic report describes use of valid credentials.',observation:'The test describes legitimate account use.',location:'Section 1'}]},'Analyst');
 let run=C.createRun(repo,made.id,'Summary QA','Analyst');
 run=await C.addPassagesToDraft(repo,run.id,[{title:'Second source',quote:'A second synthetic report recommends checking monitoring coverage.',observation:'The test recommends a defensive check.',location:'Section 2'}],'Analyst',run.revision,{url:'https://example.net/report',title:'Second report'});
 const b=repo.get('baseline',run.data.baseline_id).data;
 return {state,repo,b,run};
}
function modelSection(input){return {answers:input.questions.map(q=>({index:q.index,answer:'QA draft for question '+q.index+'. The test evidence is limited.',evidence_ids:[input.findings[0].id],profile_ids:input.section==='zidane'?[input.profile[0].id]:[]}))};}
function modelConnection(b,c){return {reported_behavior:'The synthetic report discusses account use.',evidence_quote:'use of valid credentials',connection_reason:'The lesson may be relevant if a comparable account exists.',links:[{asset_id:'enterprise-identity',reason:'A comparable account is not confirmed.'},{asset_id:'invented',reason:'Must not be accepted.'}],relevance:'strongly analogous',assumptions:'Comparable accounts may exist.',unknowns:'Actual company access is unknown.',relevance_confidence:'high',confidence_reason:'The reported evidence is limited.',next_check:'Confirm inventory with the responsible team.'};}
test('Section drafts use exact sponsor question indexes and distinguish overview from company relevance',async()=>{
 const {b,run}=await fixture(),general=makeSectionInput(b,run.data,'general'),relevance=makeSectionInput(b,run.data,'zidane');
 assert.deepEqual(general.questions.map(x=>x.index),[0,1,2]);assert.deepEqual(relevance.questions.map(x=>x.index),[4,5,6]);assert.equal(general.profile.length,0);assert.ok(relevance.profile.length>0);
 assert.deepEqual(general.questions.map(q=>q.text),b.ruleset.questions.slice(0,3));assert.match(sectionMessages(general)[0].content,/Do not mention hypothetical Zidane impacts/);
 const chosen=makeSectionInput(b,run.data,'general','source:'+b.candidates[0].source_id);assert.equal(chosen.findings.length,1);assert.equal(chosen.scope.total,2);
 const draft=parseSectionDraft(modelSection(chosen),chosen);assert.match(sectionAnswerText(draft.answers[0],chosen),/Source evidence:.*Administrative access/s);assert.match(sectionAnswerText(draft.answers[0],chosen),/coverage is partial/);
 const malformed=modelSection(general);malformed.answers[0].evidence_ids=['not-real'];assert.throws(()=>parseSectionDraft(malformed,general),/unknown evidence reference/);
 const invalid=modelSection(general);invalid.answers[2].index=1;assert.throws(()=>parseSectionDraft(invalid,general),/invalid answer/);
 const rejected={...run.data,assessments:{[b.candidates[0].id]:{evidence_status:'unsupported',evaluation:{decision:'exclude'}}}};
 const remaining=makeSectionInput(b,rejected,'zidane');assert.equal(remaining.findings.length,1);assert.equal(remaining.scope.excluded_or_empty,1);
});
test('Connection analysis validates quotation and profile references, downgrades unverified relevance and confidence',async()=>{
 const {b}=await fixture(),c=b.candidates[0],draft=modelConnection(b,c);
 assert.match(connectionMessages(b,c.id,'unchecked')[0].content,/never determine the final connection status/i);
 const d=parseConnectionDraft(draft,b,c.id,'unchecked');assert.equal(d.relevance,'generally instructive');assert.equal(d.relevance_confidence,'medium');assert.equal(d.links.length,1);assert.equal(d.links[0].status,b.profile.assets.find(a=>a.id==='enterprise-identity').status);
 assert.throws(()=>parseConnectionDraft({...draft,evidence_quote:'invented source quotation'},b,c.id,'supports'),/not in the selected source/);
 const excluded=parseConnectionDraft(draft,b,c.id,'unsupported');assert.equal(excluded.relevance,'background');assert.equal(excluded.relevance_confidence,'low');
});
test('Cloud endpoint returns structured overview, relevance and connection drafts with validated references',async()=>{
 const {b,run}=await fixture(),oldFetch=globalThis.fetch,previous=process.env.OpenAI;process.env.OpenAI='test-fixture-not-real';
 globalThis.fetch=async(url,opts)=>{const payload=JSON.parse(opts.body);const input=JSON.parse(payload.input[1].content);const draft=payload.text.format.name==='zidane_section'?modelSection(input):modelConnection(b,b.candidates[0]);return response({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(draft)}]}]});};
 const invoke=async body=>{const out={};await handler({method:'POST',headers:{origin:'https://example.org',host:'example.org','content-type':'application/json','x-vercel-forwarded-for':'section-ai-test'},body},{setHeader(){},status(n){out.status=n;return this;},json(v){out.data=v;return this;}});return out;};
 try{
  for(const section of ['general','zidane']){const result=await invoke({task:'section',input:makeSectionInput(b,run.data,section)});assert.equal(result.status,200);assert.equal(result.data.draft.answers.length,3);}
  const result=await invoke({task:'connection',baseline:b,candidateId:b.candidates[0].id,evidenceStatus:'unchecked'});assert.equal(result.status,200);assert.equal(result.data.draft.relevance,'generally instructive');
  assert.equal((await invoke({task:'section',input:{section:'general'}})).status,400);
 }finally{globalThis.fetch=oldFetch;if(previous===undefined)delete process.env.OpenAI;else process.env.OpenAI=previous;}
});
const waitFor=async(check,label)=>{for(let i=0;i<250;i++){const x=check();if(x)return x;await new Promise(r=>setTimeout(r,8));}throw Error('Did not reach '+label+' '+(document.querySelector('.toast.error')?.textContent??'')+' '+(document.querySelector('[data-section-ai-status]')?.textContent??'')+' '+(document.querySelector('[data-connection-status]')?.textContent??'')+' '+(document.querySelector('#main')?.textContent??'').slice(0,200));};
test('Browser: evidence source groups, focused connection draft, case overview and Zidane relevance fill/save workflow',async()=>{
 const {state,b,run}=await fixture(),factory=new IDBFactory(),storage=await openStorage(factory);await storage.save(state,0);storage.close();
 const dom=new JSDOM(html,{url:'https://summary-qa.example/#/analysis',pretendToBeVisual:true}),w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 for(const k of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[k]=w[k];Object.defineProperty(globalThis,'navigator',{configurable:true,value:w.navigator});Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});globalThis.indexedDB=factory;globalThis.BroadcastChannel=undefined;
 let requests=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  if(path==='/api/ai'){const body=JSON.parse(opts.body);if(body.task==='connection')return response({draft:modelConnection(b,b.candidates[0]),model:'fixture'});if(body.task==='section'){requests++;if(requests===1)return response({error:'QA quota error'},429);return response({draft:modelSection(body.input),model:'fixture'});}}
  throw Error('Unexpected request '+path);
 };
 const click=selector=>{const el=document.querySelector(selector);assert.ok(el,selector);el.click();};
 const current=async()=>{const st=await openStorage(factory);try{return new C.Repository((await st.load()).workspace).get('run',run.id).data;}finally{st.close();}};
 try{
  await import('../dist/app.js?section-ai-browser');await waitFor(()=>document.querySelector('form[data-form=assessment]'),'assessment');
  const grouped=document.querySelector('[data-change=candidate]');assert.equal(grouped.querySelectorAll('optgroup').length,2);assert.match(document.querySelector('.evidence-library').textContent,/Finding 1 of 2/);
  const form=document.querySelector('form[data-form=assessment]');form.querySelector('[name=evidence_status]').value='supports';form.querySelector('[name=evidence_reason]').value='Keep this source verification.';form.querySelector('[name=attack_ids]').value='T1078';form.querySelector('[name=notes]').value='ATT&CK T1078: Valid Accounts [enterprise-attack] — QA only.';form.querySelector('[name=next_step]').value='Keep this defensive action.';
  click('[data-action=assessment-step][data-step="1"]');click('[data-action=generate-connection-ai]');await waitFor(()=>document.querySelector('[data-action=apply-connection-ai]'),'connection draft');
  assert.deepEqual((await current()).assessments,{});click('[data-action=apply-connection-ai]');assert.equal(form.querySelector('[name=evidence_status]').value,'supports');assert.equal(form.querySelector('[name=evidence_reason]').value,'Keep this source verification.');assert.equal(form.querySelector('[name=attack_ids]').value,'T1078');assert.equal(form.querySelector('[name=next_step]').value,'Keep this defensive action.');assert.equal(form.querySelector('[name=connection_status]').value,'unknown');
  assert.match(form.querySelector('[name=connection_reason]').value,/comparable account/);
  form.querySelector('[name=analyst_decision]').value='defer';form.querySelector('[name=decision_reason]').value='QA draft.';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Assessment saved'),'assessment saved');
  click('[data-tab=general-summary]');click('[data-action=generate-section-ai]');await waitFor(()=>document.querySelector('[data-section-ai-status]')?.textContent.includes('QA quota error'),'quota recovery');assert.equal(document.querySelector('[data-action=generate-section-ai]').disabled,false);
  click('[data-action=generate-section-ai]');await waitFor(()=>document.querySelector('[data-action=apply-section-ai]'),'overview draft');assert.equal(document.querySelectorAll('.section-ai-answer').length,3);assert.deepEqual((await current()).summary,{});
  click('[data-action=apply-section-ai]');assert.match(document.querySelector('[name=q0]').value,/Source evidence:/);assert.deepEqual((await current()).summary,{});document.querySelector('form[data-form=summary]').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Case answers saved'),'overview saved');
  click('[data-tab=zidane-summary]');click('[data-action=generate-section-ai]');await waitFor(()=>document.querySelector('[data-action=apply-section-ai]'),'relevance draft');click('[data-action=apply-section-ai]');assert.match(document.querySelector('[name=q4]').value,/Company context:/);document.querySelector('form[data-form=summary]').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Case answers saved'),'relevance saved');
  const saved=await current();assert.ok(saved.summary['0']);assert.ok(saved.summary['4']);assert.ok(saved.summary['6']);assert.match(saved.assessments[b.candidates[0].id].notes,/T1078/);
  assert.doesNotMatch(document.querySelector('#main').textContent,/Unable to display this view/);
 }finally{dom.window.close();}
});
