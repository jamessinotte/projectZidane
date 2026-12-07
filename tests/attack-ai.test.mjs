import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';
import * as C from '../dist/core.js';
import {openStorage} from '../dist/storage.js';
import {ATTACK_VERSION} from '../dist/attack-catalog.js';
import {mappingBatches,mappingMessages,parseTechniqueDraft,verifyTechniqueSuggestions,techniqueNote} from '../dist/attack-ai.js';
import handler from '../api/ai.js';

const sample={id:'passage-1',title:'Synthetic test',quote:'The test report states that the actor used valid credentials.',observation:'The report describes use of legitimate accounts.',location:'QA section'};
const suggestion={passage_id:sample.id,id:'T1078',domain:'enterprise-attack',evidence_quote:'used valid credentials',reason:'The quoted behavior describes use of valid account credentials.'};
const catalog={domain:'enterprise-attack',version:ATTACK_VERSION,tactics:[],techniques:[{id:'T1078',name:'Valid Accounts',description:'Use legitimate credentials to gain or maintain access.',tactics:[],url:'https://attack.mitre.org/techniques/T1078/'}]};
test('AI mapping batches preserve every usable passage and disclose unusable evidence',()=>{
 const inputs=Array.from({length:9},(_,i)=>({...sample,id:'p-'+i}));
 const {batches,skipped}=mappingBatches([...inputs,{id:'no-quote',quote:''},{id:'oversized',quote:'x'.repeat(4501)}]);
 assert.equal(batches.length,3);assert.deepEqual(batches.flat().map(x=>x.id),inputs.map(x=>x.id));assert.equal(skipped.length,2);
 const messages=mappingMessages(batches[0]);assert.equal(messages.length,2);assert.match(messages[0].content,/Abstain/);assert.equal(JSON.parse(messages[1].content).passages.length,4);
 assert.throws(()=>mappingMessages(inputs),/one to four/);
});
test('AI mapping rejects unsupported quotations, wrong passage IDs, invalid domains and duplicates',()=>{
 const draft=parseTechniqueDraft({suggestions:[suggestion,{...suggestion},{...suggestion,id:'T9999',evidence_quote:'invented quotation'},{...suggestion,id:'T0000',passage_id:'other'},{...suggestion,id:'T1234',domain:'wrong'},{...suggestion,id:'invalid'}]},[sample]);
 assert.equal(draft.suggestions.length,1);assert.equal(draft.rejected,5);assert.equal(draft.suggestions[0].evidence_quote,'used valid credentials');
 assert.equal(parseTechniqueDraft({suggestions:[]},[sample]).suggestions.length,0);
 assert.throws(()=>parseTechniqueDraft({},[sample]),/suggestion list/);
});
test('official catalog supplies canonical names and rejects nonexistent or unavailable techniques',async()=>{
 const rows=[suggestion,{...suggestion,id:'T9999'},{...suggestion,id:'T0807',domain:'ics-attack'}];
 const result=await verifyTechniqueSuggestions(rows,async d=>{if(d==='ics-attack')throw Error('catalog offline');return catalog;});
 assert.equal(result.verified.length,1);assert.equal(result.verified[0].name,'Valid Accounts');assert.equal(result.invalid.length,1);assert.equal(result.unavailable.length,1);
 assert.match(techniqueNote(result.verified[0]),/^ATT&CK T1078: Valid Accounts \[enterprise-attack\] — /);
 assert.match(techniqueNote(result.verified[0]),/source words: “used valid credentials”/);
});

const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(body)});
test('technique API requires source evidence, returns structured mappings, and filters fabricated quotes',async()=>{
 const previous=process.env.OpenAI,oldFetch=globalThis.fetch;let calls=0;
 process.env.OpenAI='test-fixture-not-real';
 globalThis.fetch=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');const payload=JSON.parse(opts.body);assert.equal(payload.store,false);assert.equal(payload.text.format.name,'zidane_techniques');return response({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({suggestions:[suggestion,{...suggestion,id:'T9999',evidence_quote:'not in source'}]})}]}]});};
 const invoke=async body=>{const out={};const req={method:'POST',headers:{origin:'https://example.org',host:'example.org','content-type':'application/json','x-vercel-forwarded-for':'mapping-test'},body};await handler(req,{setHeader(){},status(n){out.status=n;return this;},json(v){out.data=v;return this;}});return out;};
 try{assert.equal((await invoke({task:'techniques',passages:[]})).status,400);assert.equal(calls,0);const ok=await invoke({task:'techniques',passages:[sample]});assert.equal(ok.status,200);assert.equal(ok.data.draft.suggestions.length,1);assert.equal(ok.data.draft.rejected,1);}
 finally{globalThis.fetch=oldFetch;if(previous===undefined)delete process.env.OpenAI;else process.env.OpenAI=previous;}
});

const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const seed=JSON.parse(await readFile(new URL('../dist/seed.json',import.meta.url),'utf8'));
const waitFor=async(check,label)=>{for(let i=0;i<250;i++){const value=check();if(value)return value;await new Promise(resolve=>setTimeout(resolve,8));}throw Error('Did not reach '+label+': '+(document.querySelector('#main')?.textContent??'').slice(0,250)+' '+(document.querySelector('.toast.error')?.textContent??'')+' '+(document.querySelector('[data-attack-ai-status]')?.textContent??''));};
test('Browser: AI techniques require approval, survive saving, and case-wide suggestions map the right passage',async()=>{
 const factory=new IDBFactory(),state=C.seedWorkspace(seed),repo=new C.Repository(state);
 const made=await C.createCaseFromReport(repo,{name:'AI mapping QA',url:'https://example.org/qa',profileVersion:'slides-2',ruleVersion:'slide-method-2',passages:[{title:'First QA passage',quote:sample.quote,observation:sample.observation,location:'QA 1'},{title:'Second QA passage',quote:'The second test report describes another use of valid credentials.',observation:sample.observation,location:'QA 2'}]},'Analyst');
 const run=C.createRun(repo,made.id,'Mapping QA','Analyst'),storage=await openStorage(factory);await storage.save(state,0);storage.close();
 const dom=new JSDOM(html,{url:'https://mapping-test.example/#/analysis',pretendToBeVisual:true}),w=dom.window;
 w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 for(const k of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[k]=w[k];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:w.navigator});
 Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
 globalThis.indexedDB=factory;globalThis.BroadcastChannel=undefined;
 // Compact catalog fixture stands in for the downloaded official catalog in this test.
 const dummy=Array.from({length:70},(_,i)=>({id:'T'+(2000+i),name:'QA fixture '+i,description:'QA fixture',tactics:[]}));
 w.localStorage.setItem('zidane.attack.v'+ATTACK_VERSION+'.enterprise-attack',JSON.stringify({...catalog,techniques:[...catalog.techniques,...dummy]}));
 let requests=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  if(path==='/api/ai'){
   const data=JSON.parse(opts.body);
   if(data.task==='section'){
    assert.equal(data.input.section,'attack');assert.deepEqual(data.input.questions.map(q=>q.index),[3]);
    assert.equal(data.input.profile.length,0);assert.ok(data.input.findings.every(p=>p.recorded_techniques?.some(t=>t.id==='T1078')));
    return response({draft:{answers:[{index:3,answer:'The reports describe use of valid credentials. No additional method is established.',evidence_ids:data.input.findings.map(p=>p.id),profile_ids:[]}]},model:'qa-fixture'});
   }
   assert.equal(data.task,'techniques');requests++;
   if(requests===1)return response({error:'QA quota limit'},429);
   return response({draft:{suggestions:data.passages.map(p=>({...suggestion,passage_id:p.id,evidence_quote:'valid credentials'})),rejected:0},model:'qa-fixture'});
  }
  throw Error('Unexpected request '+path);
 };
 const click=selector=>{const el=document.querySelector(selector);assert.ok(el,selector);el.click();};
 const current=async()=>{const st=await openStorage(factory);try{return new C.Repository((await st.load()).workspace).get('run',run.id).data;}finally{st.close();}};
 try{
  await import('../dist/app.js?ai-technique-flow');
  await waitFor(()=>document.querySelector('form[data-form=assessment]'),'draft assessment');
  click('[data-action=find-ai-techniques]');
  await waitFor(()=>document.querySelector('[data-attack-ai-status]')?.textContent.includes('QA quota limit'),'quota failure');
  assert.equal(document.querySelector('[data-action=find-ai-techniques]').disabled,false);
  click('[data-action=find-ai-techniques]');
  await waitFor(()=>document.querySelector('[data-action=accept-ai-technique]'),'validated technique card');
  assert.match(document.querySelector('[data-attack-ai-results]').textContent,/T1078 · Valid Accounts/);
  const form=document.querySelector('form[data-form=assessment]'),cid=form.querySelector('[name=candidate_id]').value;
  assert.deepEqual((await current()).assessments,{});
  assert.equal(form.querySelector('[name=attack_ids]').value,'');
  click('[data-action=accept-ai-technique]');
  assert.equal(form.querySelector('[name=attack_ids]').value,'T1078');
  assert.deepEqual((await current()).assessments,{});
  form.querySelector('[name=analyst_decision]').value='defer';form.querySelector('[name=decision_reason]').value='QA decision — not reviewed.';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Assessment saved'),'mapping saved');
  let saved=await current();assert.deepEqual(saved.assessments[cid].attack_ids,['T1078']);assert.match(saved.assessments[cid].notes,/source words/);assert.equal(saved.assessments[cid].analyst_decision,'defer');
  click('[data-tab=attack]');
  assert.equal(document.querySelectorAll('.recorded-technique').length,1);
  assert.equal(document.querySelector('.attack-manual').open,false);
  assert.equal(document.querySelectorAll('[name=q3]').length,1);
  const q=document.querySelector('[name=q3]');q.value='My unsaved methods note';q.dispatchEvent(new w.Event('input',{bubbles:true}));
  click('[data-action=find-ai-techniques]');
  await waitFor(()=>document.querySelectorAll('[data-action=accept-ai-technique]').length===1&&!document.querySelector('[data-action=find-ai-techniques]').disabled,'case-wide scan without duplicate saved suggestions');
  const second=made.data.candidates.find(c=>c.id!==cid).id;click('[data-action=accept-ai-technique][data-candidate="'+second+'"]');
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('AI-suggested technique added'),'second mapping saved');
  saved=await current();assert.deepEqual(saved.assessments[second].attack_ids,['T1078']);assert.equal(saved.assessments[second].analyst_decision,'');assert.equal(saved.assessments[cid].analyst_decision,'defer');
  assert.equal(document.querySelectorAll('.recorded-technique').length,1);
  assert.equal(document.querySelectorAll('.recorded-technique-source').length,2);
  assert.equal(document.querySelectorAll('[data-action=accept-ai-technique]').length,0);
  assert.equal(document.querySelector('[name=q3]').value,'My unsaved methods note');
  click('[data-action=draft-attack-summary]');
  await waitFor(()=>document.querySelector('[name=q3]').value.includes('The reports describe use of valid credentials.'),'methods summary draft');
  assert.match(document.querySelector('[name=q3]').value,/Source evidence:/);
  assert.equal((await current()).summary?.['3']??'','');
  document.querySelector('form[data-form=summary]').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>document.querySelector('.toast')?.textContent.includes('Case answers saved'),'methods summary saved');
  assert.match((await current()).summary['3'],/The reports describe use of valid credentials/);
  click('[data-tab=report]');assert.match(document.querySelector('#main').textContent,/T1078/);
  assert.doesNotMatch(document.querySelector('#main').textContent,/Unable to display this view/);
 }finally{dom.window.close();}
});
