import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';
import * as C from '../dist/core.js';
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const seed=JSON.parse(await readFile(new URL('../dist/seed.json',import.meta.url),'utf8'));
const url='https://example.org/salt-typhoon';
const quote='The public report describes legitimate administrative tools being misused.';
const secondQuote='The public report identifies a need for improved defensive monitoring.';
const waitFor=async(check,label='expected page')=>{for(let i=0;i<250;i++){const x=check();if(x)return x;await new Promise(resolve=>setTimeout(resolve,8));}throw Error('Did not see '+label+': '+(globalThis.document?.querySelector('#main')?.textContent??'').slice(0,350)+'; '+(globalThis.document?.querySelector('[data-discovery-status]')?.textContent??''));};
const response=(value,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(value)});
function browser(idb=new IDBFactory()){
 const dom=new JSDOM(html,{url:'https://zidane-ui-test.example/',pretendToBeVisual:true});
 const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 for(const k of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[k]=w[k];
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:w.navigator});
 Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
 globalThis.indexedDB=idb;globalThis.BroadcastChannel=undefined;return dom;
}
function create(name='Salt Typhoon',website=url){
 document.querySelector('[data-action=create-case]').click();
 const form=document.querySelector('form[data-form=create-case]');
 assert.ok(form);
 form.querySelector('[name=case_name]').value=name;
 form.querySelector('[name=case_url]').value=website;
 form.querySelector('[name=case_url]').dispatchEvent(new window.Event('input',{bubbles:true}));
 return form;
}
function click(form,action){const el=form.querySelector('[data-action='+action+']');assert.ok(el,action);el.click();}
function submit(form){form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));}
function errorFree(){assert.doesNotMatch(document.querySelector('#main').textContent,/Unable to display this view|link is not defined/);}
const doc=(u,sections=[{text:quote,location:'Section 1'}])=>({url:u,title:'Public source report',publisher:'Public publisher',sections,truncated:false});
function extracted(q){return {draft:{passages:[{title:'Administrative activity',quote:q,observation:'The source reports a defensive concern.'}]}};}
test('Browser: direct source search, partial AI failure, save checked evidence, reopen, add second website, and navigate assessment tabs',async()=>{
 const idb=new IDBFactory();let dom=browser(idb);let aiCalls=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const body=JSON.parse(opts.body);
  if(path==='/api/source')return response(doc(body.url,[{text:quote,location:'Section 1'},{text:secondQuote,location:'Section 2'}]));
  if(path==='/api/ai'&&body.task==='extract'){aiCalls++;return aiCalls===2?response({error:'API credit limit reached.'},429):response(extracted(body.report));}
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?discovery-browser');
  await waitFor(()=>document.querySelector('[data-action=create-case]'),'home');
  let form=create();
  const websiteButton=form.querySelector('[data-action=find-evidence]:not([data-site-search])'),pasteInput=form.querySelector('[name=paste_article_text]'),pasteButton=form.querySelector('[data-action=find-pasted-evidence]');
  assert.ok(websiteButton&&pasteInput&&pasteButton);
  assert.match(websiteButton.textContent,/Analyze website with AI/);
  assert.equal(websiteButton.closest('details'),null);assert.equal(pasteInput.closest('details'),null);
  assert.ok(websiteButton.compareDocumentPosition(pasteInput)&window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(websiteButton.disabled,false);assert.equal(pasteButton.disabled,false);
  click(form,'find-evidence');
  await waitFor(()=>form.querySelector('[data-action=save-discovered]'),'discovery results');
  assert.match(form.querySelector('[data-discovery-results]').textContent,/API credit limit reached/);
  assert.match(form.querySelector('[data-discovery-results]').textContent,/Read 1 of 2/);
  assert.equal(form.querySelector('[data-discovery-results] a').href,url);
  assert.equal(form.querySelectorAll('[data-discovery-finding]').length,1);
  click(form,'save-discovered');
  await waitFor(()=>document.querySelector('form[data-form=assessment]'),'saved case');
  errorFree();
  assert.match(document.querySelector('.evidence-box').textContent,/legitimate administrative tools/);
  assert.ok(document.querySelector('#main a[href="'+url+'"]'));
  for(const tab of ['about','general-summary','zidane-summary','report','complete','assessment']){
   document.querySelector('[data-tab='+tab+']').click();errorFree();
  }
  document.querySelector('[data-action=add-passage]').click();
  form=document.querySelector('form[data-form=add-passage]');
  const url2='https://example.net/second-report';
  form.querySelector('[name=case_url]').value=url2;
  click(form,'find-evidence');
  await waitFor(()=>form.querySelector('[data-action=save-discovered]'),'second website evidence');
  click(form,'save-discovered');
  await waitFor(()=>document.querySelector('#main a[href="'+url2+'"]')&&!document.querySelector('#editor-dialog'),'second source saved');
  errorFree();
  assert.ok(document.querySelector('#main a[href="'+url+'"]'));
  document.querySelector('[data-nav=combined]').click();errorFree();
  document.querySelector('[data-action=combined-tab][data-tab=example]').click();errorFree();
  document.querySelector('[data-action=combined-tab][data-tab=saved]').click();errorFree();
  document.querySelector('[data-nav=exports]').click();errorFree();
  dom.window.close();dom=browser(idb);await import('../dist/app.js?discovery-reopen');
  await waitFor(()=>document.querySelector('[data-nav=analysis]'),'reopen');
  document.querySelector('[data-nav=analysis]').click();
  await waitFor(()=>document.querySelector('#main a[href="'+url2+'"]'),'persisted second website');
  errorFree();
 }finally{dom.window.close();}
});
test('Browser: invalid URL, blocked website, link-only save, retry, site search and cancellation recover without crashing',async()=>{
 const dom=browser();let mode='blocked',attempts=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const body=JSON.parse(opts.body);attempts++;
  if(mode==='cancel')return new Promise((_,reject)=>{opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});});
  if(path==='/api/source'&&mode==='blocked')return response({error:'The website refused the request or is unavailable.'},422);
  if(path==='/api/source')return response(doc(body.url));
  if(path==='/api/ai'&&body.task==='discover')return response({draft:{sources:[{url:'https://example.org/report',title:'Found report',publisher:'Example'},{url:'https://outside.example.net/article',title:'Outside',publisher:'Outside'}]}});
  if(path==='/api/ai'&&body.task==='extract')return response(extracted(quote));
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?discovery-failures');await waitFor(()=>document.querySelector('[data-action=create-case]'));
  let form=create('Blocked case','javascript:alert(1)');click(form,'find-evidence');
  await waitFor(()=>form.querySelector('[data-discovery-status]').textContent.includes('public report or website URL'),'invalid URL feedback');
  assert.match(form.querySelector('[data-discovery-status]').textContent,/public report or website URL/);
  assert.equal(attempts,0);
  form.querySelector('[name=case_url]').value=url;click(form,'find-evidence');
  await waitFor(()=>form.querySelector('[data-action=save-discovered]'),'blocked report fallback');
  assert.match(form.querySelector('[data-discovery-status]').textContent,/No evidence was extracted/);
  assert.match(form.querySelector('[data-discovery-results]').textContent,/refused the request/);
  assert.equal(form.querySelector('[data-action=find-evidence]').disabled,false);
  click(form,'save-discovered');
  await waitFor(()=>document.querySelector('.empty-source'),'link-only case');
  errorFree();assert.ok(document.querySelector('#main a[href="'+url+'"]'));
  document.querySelector('[data-action=add-passage][data-case]').click();
  form=document.querySelector('form[data-form=add-passage]');mode='ok';
  click(form,'find-evidence');await waitFor(()=>form.querySelector('[data-action=save-discovered]'));
  click(form,'save-discovered');await waitFor(()=>document.querySelector('form[data-form=assessment]'));errorFree();
  form=create('Site search','https://example.org/');
  form.querySelector('[data-site-search=true]').click();await waitFor(()=>form.querySelector('[data-action=save-discovered]'));
  assert.equal(form.querySelectorAll('[data-discovery-source]').length,1);assert.match(form.querySelector('[data-discovery-results]').textContent,/Found report|Public source report/);
  assert.doesNotMatch(form.querySelector('[data-discovery-results]').textContent,/Outside/);
  document.querySelector('[data-action=close-modal]').click();
  mode='cancel';form=create('Canceled case',url);click(form,'find-evidence');
  document.querySelector('[data-action=close-modal]').click();
  await waitFor(()=>!document.querySelector('#editor-dialog'));mode='ok';
  // The canceled request must release its lock so a fresh search can succeed.
  await new Promise(resolve=>setTimeout(resolve,30));form=create('Retry after cancel',url);click(form,'find-evidence');
  await waitFor(()=>form.querySelector('[data-action=save-discovered]'),'search after cancellation');
  errorFree();
 }finally{dom.window.close();}
});
test('Core: adding a new source preserves frozen inputs, retains prior findings and validates exports',async()=>{
 const repo=new C.Repository(C.seedWorkspace(seed));
 const profile=repo.list('profile')[0].id,rules=repo.list('rules')[0].id;
 const b=await C.createCaseFromReport(repo,{name:'New source test',url,profileVersion:profile,ruleVersion:rules,passages:[]},'Analyst');
 const run=C.createRun(repo,b.id,'Test','Analyst');
 const next=await C.addPassagesToDraft(repo,run.id,[{quote,observation:'Reported behavior',title:'First finding',location:'Section 1'}],'Analyst',run.revision,{url});
 const nextBase=repo.get('baseline',next.data.baseline_id).data;
 assert.equal(Object.values(nextBase.sources)[0].coverage,'partial');
 assert.equal(Object.values(repo.get('baseline',b.id).data.sources)[0].coverage,'not reviewed');
 const other=await C.addPassagesToDraft(repo,run.id,[{quote:secondQuote,observation:'Reported need',title:'Second finding',location:'Section 2'}],'Analyst',next.revision,{url:'https://example.net/other',title:'Other source'});
 const final=repo.get('baseline',other.data.baseline_id).data;
 assert.equal(Object.keys(final.sources).length,2);assert.equal(final.candidates.length,2);
 await C.validateBaseline(final);
 await C.importInterchange(new C.Repository(C.emptyWorkspace()),C.buildBundle(repo,run.id,true),'Recipient');
 assert.equal(C.validUrl('https://user:password@example.org/'),false);
});


test('Browser: paste an entire article before any website request, resume partial extraction, and save linked quotations',async()=>{
 const idb=new IDBFactory();let dom=browser(idb),calls=0,sourceCalls=0;
 const article=quote+'\n'+('Background text in the synthetic article. '.repeat(150))+'\n'+secondQuote;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const body=JSON.parse(opts.body);
  if(path==='/api/source'){sourceCalls++;return response({error:'Website is blocked.'},422);}
  if(path==='/api/ai'&&body.task==='extract'){
   calls++;assert.equal(body.campaign,'Pasted case');assert.ok(body.report.length<=5000);
   assert.ok(article.includes(body.report));assert.match(body.location,/Pasted article section/);
   if(calls===2)return response({error:'API credit limit reached.'},429);
   const q=body.report.includes(quote)?quote:secondQuote;
   return response({draft:{passages:[{title:'Source finding',quote:q,observation:'A reported defensive concern.'},{title:'Fabricated quotation',quote:'Not actually present in this source.',observation:'Invalid.'}]}});
  }
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?direct-pasted-article');await waitFor(()=>document.querySelector('[data-action=create-case]'));
  let form=create('Pasted case',url),input=form.querySelector('[name=paste_article_text]');
  assert.ok(input);assert.equal(input.closest('details'),null);assert.equal(sourceCalls,0);
  click(form,'find-pasted-evidence');
  await waitFor(()=>/at least 40 characters/.test(form.querySelector('[data-discovery-status]').textContent),'empty pasted article validation');
  assert.match(form.querySelector('[data-discovery-status]').textContent,/at least 40 characters/);
  assert.equal(calls,0);
  input.value=article;input.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.match(form.querySelector('[data-paste-count]').textContent,/27,000 characters/);
  click(form,'find-pasted-evidence');
  await waitFor(()=>form.querySelector('[data-action=save-discovered]'),'partial pasted-article results');
  assert.equal(sourceCalls,0);assert.equal(calls,2);assert.equal(form.querySelectorAll('[data-discovery-finding]').length,1);
  assert.match(form.querySelector('[data-discovery-status]').textContent,/Read 1 of 2 pasted section/);
  assert.match(form.querySelector('[data-discovery-results]').textContent,/API credit limit reached/);
  const savedSelection=form.querySelector('[data-discovery-finding]');savedSelection.checked=false;
  click(form,'find-pasted-evidence');
  await waitFor(()=>form.querySelectorAll('[data-discovery-finding]').length===2,'resumed pasted extraction');
  assert.equal(calls,3);assert.equal(sourceCalls,0);
  assert.equal(form.querySelector('[data-discovery-finding="0:0"]').checked,false);
  assert.equal(form.querySelector('[data-discovery-finding="0:1"]').checked,true);
  assert.match(form.querySelector('[data-discovery-status]').textContent,/Read 2 of 2 pasted section/);
  assert.doesNotMatch(form.querySelector('[data-discovery-results]').textContent,/Fabricated quotation/);
  click(form,'find-pasted-evidence');
  await waitFor(()=>/already been analyzed/.test(form.querySelector('[data-discovery-status]').textContent),'duplicate article validation');
  assert.match(form.querySelector('[data-discovery-status]').textContent,/already been analyzed/);
  assert.equal(calls,3);
  click(form,'save-discovered');
  await waitFor(()=>document.querySelector('form[data-form=assessment]'),'saved pasted findings');
  errorFree();assert.match(document.querySelector('.evidence-box').textContent,/improved defensive monitoring/);
  assert.ok(document.querySelector('#main a[href="'+url+'"]'));
  assert.match(document.querySelector('.evidence-box').textContent,/Pasted article section 2 of 2/);
  dom.window.close();dom=browser(idb);await import('../dist/app.js?direct-pasted-reopen');
  await waitFor(()=>document.querySelector('[data-nav=analysis]'));document.querySelector('[data-nav=analysis]').click();
  await waitFor(()=>document.querySelector('.evidence-box')?.textContent.includes(secondQuote),'reopened pasted article');
  errorFree();
 }finally{dom.window.close();}
});

test('Browser: both AI input options stay available and same-source extraction preserves pasted findings',async()=>{
 const dom=browser();let readerCalls=0,extractCalls=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const body=JSON.parse(opts.body);
  if(path==='/api/source'){readerCalls++;return response(doc(body.url,[{text:secondQuote,location:'Section 2'}]));}
  if(path==='/api/ai'&&body.task==='extract'){extractCalls++;return response(extracted(body.report));}
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?dual-intake-options');await waitFor(()=>document.querySelector('[data-action=create-case]'));
  const form=create('Both options',url),input=form.querySelector('[name=paste_article_text]');
  input.value=quote;input.dispatchEvent(new window.Event('input',{bubbles:true}));
  click(form,'find-pasted-evidence');
  await waitFor(()=>form.querySelector('[data-action=save-discovered]'),'pasted finding');
  assert.equal(readerCalls,0);assert.equal(extractCalls,1);
  const first=form.querySelector('[data-discovery-finding]');first.checked=false;
  click(form,'find-evidence');
  await waitFor(()=>form.querySelectorAll('[data-discovery-finding]').length===2,'website and pasted findings');
  assert.equal(readerCalls,1);assert.equal(extractCalls,2);
  assert.equal(input.value,quote);
  assert.equal(form.querySelector('[data-discovery-finding="0:0"]').checked,false);
  assert.equal(form.querySelector('[data-discovery-finding="0:1"]').checked,true);
  assert.match(form.querySelector('[data-discovery-results]').textContent,/Pasted article text supplied by analyst/);
  click(form,'find-pasted-evidence');
  await waitFor(()=>/already been analyzed/.test(form.querySelector('[data-discovery-status]').textContent),'preserved pasted checkpoint');
  assert.equal(extractCalls,2);
  click(form,'save-discovered');
  await waitFor(()=>document.querySelector('form[data-form=assessment]'),'saved selected website evidence');
  errorFree();assert.match(document.querySelector('.evidence-box').textContent,/improved defensive monitoring/);
 }finally{dom.window.close();}
});

test('Browser: one AI click fills all four sections for the current finding; review confirmation protects saving',async()=>{
 const dom=browser();let triageCalls=0;
 globalThis.fetch=async(path,opts={})=>{
  if(String(path).endsWith('/seed.json'))return response(seed);
  const body=JSON.parse(opts.body);
  if(path==='/api/source')return response(doc(body.url,[{text:quote,location:'Section 1'},{text:secondQuote,location:'Section 2'}]));
  if(path==='/api/ai'&&body.task==='extract')return response(extracted(body.report));
  if(path==='/api/ai'&&body.task==='triage'){
   triageCalls++;
   assert.equal(body.baseline.candidates.length,1);
   const candidate=body.baseline.candidates[0];assert.equal(body.candidateId,candidate.id);
   const asset=body.baseline.profile.assets.find(a=>a.status==='confirmed');
   return response({model:'test-fixture',draft:{suggested_evidence_status:'supports',supporting_quote:candidate.quote,suggested_connection_status:'unknown',suggested_essential_unknowns:true,evidence_reason:'The quotation supports the observation.',required_access:'Unknown from this passage.',relevance:'generally instructive',connection_reason:'A conditional lesson for the documented profile.',zidane_pathway:'A hypothetical connection; verify whether comparable accounts exist.',targetable_function:'Account administration',consequence:'Possible disruption if relevant accounts exist.',next_step:'Check whether comparable accounts exist.',solution_specifics:'Inventory approved account access.',defensive_requirement:'Review access controls.',intelligence_requirement:'Confirm account architecture.',assumptions:'Comparable accounts may exist.',unknowns:'The actual account architecture is unknown.',evidence_level:'medium',evidence_confidence_reason:'The quotation supports the observation.',relevance_level:'low',relevance_confidence_reason:'The actual company architecture is unconfirmed.',profile_asset_ids:[asset.id],suggested_decision:'defer',decision_reason:'Confirm the relevant company details first.'}});
  }
  throw Error('Unexpected request '+path);
 };
 try{
  await import('../dist/app.js?all-four-ai');await waitFor(()=>document.querySelector('[data-action=create-case]'));
  let form=create('Four-step AI',url);click(form,'find-evidence');
  await waitFor(()=>form.querySelectorAll('[data-discovery-finding]').length===2,'source findings');
  click(form,'save-discovered');await waitFor(()=>document.querySelector('form[data-form=assessment]'),'assessment form');
  const current=document.querySelector('form[data-form=assessment]'),id=current.elements.candidate_id.value;
  const button=document.querySelector('[data-action=ai-filter]');assert.match(button.textContent,/Fill all 4 sections with AI/);button.click();
  await waitFor(()=>current.dataset.aiAssessmentDraft==='true','all four sections filled');
  assert.equal(triageCalls,1);assert.equal(current.elements.evidence_status.value,'supports');assert.match(current.elements.evidence_reason.value,/quotation supports/);
  assert.equal(current.elements.connection_status.value,'unknown');assert.match(current.elements.connection_reason.value,/conditional lesson/);
  assert.match(current.elements.next_step.value,/Check whether/);assert.match(current.elements.consequence.value,/Possible disruption/);
  assert.equal(current.elements.analyst_decision.value,'defer');assert.match(current.elements.decision_reason.value,/Confirm the relevant/);
  assert.match(document.querySelector('[data-ai-filter-result]').textContent,/All 4 sections filled/);
  document.querySelector('[data-action=ai-review-decision]').click();
  assert.equal(current.querySelector('[data-step-panel="3"]').hidden,false);
  let confirmations=0;window.confirm=message=>{confirmations++;assert.match(message,/reviewed all four AI-filled sections/);return false;};
  submit(current);assert.equal(confirmations,1);assert.ok(current.isConnected);
  window.confirm=()=>true;submit(current);
  await waitFor(()=>{const f=document.querySelector('form[data-form=assessment]');return f&&f.elements.candidate_id.value!==id;},'next finding');
  const next=document.querySelector('form[data-form=assessment]');
  assert.equal(next.elements.evidence_status.value,'unchecked');assert.equal(next.elements.analyst_decision.value,'');
  assert.equal(triageCalls,1);errorFree();
 }finally{dom.window.close();}
});
