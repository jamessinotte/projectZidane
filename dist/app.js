import * as C from './core.js';
import {buildIntelligence,dashboardHtml,exportIntelligence,RELIABILITY,CREDIBILITY,AI_TRIAGE_RULES,sourceKey,sourceGrades,DEFAULT_WEIGHTS,validateWeights,safeWeights} from './intelligence.js';
import {buildCombined,synthesisPayload,validateSynthesis,combinedMarkdown} from './combined.js';
import {combinedHtml} from './combined-ui.js';
import {combinedExample} from './combined-example.js';
import {COMBINED_SCHEMA,PACK_SCHEMA,SHARE_SCHEMAS,makeCombinedFile,makeReportPack,validateArchive,addArchivedReport,archiveReports,mergeSupportingFiles,reportText} from './report-sharing.js';
import {archiveHtml,snapshotHtml,printSnapshot} from './combined-area.js';
import {openStorage, memoryStorage, StaleWorkspaceError} from './storage.js';
import {LocalAssistant, MODELS} from './assistant.js';
import {extractMessages,parseExtractedPassages,triageMessages,parseTriageDraft,splitPastedArticle,MAX_PASTED_ARTICLE} from './ai-filter.js';
import {VOLT_EXAMPLE} from './volt-example.js';
import {clientReport, clientReportMarkdown} from './report.js';
import {ATTACK_VERSION,ATTACK_DOMAINS,getAttackCatalog,loadAttackCatalog,listTacticTechniques,techniqueById} from './attack-catalog.js';
import {mappingBatches,parseTechniqueDraft,verifyTechniqueSuggestions,techniqueNote} from './attack-ai.js';
import {parseConnectionDraft} from './connection-ai.js';
import {makeSectionInput,parseSectionDraft,sectionAnswerText} from './section-ai.js';

const app = document.querySelector('#app');
const pages = {intelligence:'Intelligence dashboard',combined:'Combined assessments',about:'About Zidane',overview:'Home',guide:'Project guide',attackLibrary:'ATT&CK library',example:'Worked example',sources:'Source reports',evidence:'Add evidence',cases:'Saved cases',analysis:'Analyze reports',review:'Review findings',configuration:'Profile & rules',validation:'Compare analyses',exports:'Export & share'};
const paths = {
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 book:'M4 3h13a3 3 0 0 1 3 3v15H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3M6 17h14M7 7h8M7 11h6',
 file:'M14 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9zM14 2v7h7M7 13h10M7 17h7',
 layers:'m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
 compass:'m16 8-3 5-5 3 3-5 5-3ZM22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
 check:'m9 12 2 2 4-4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
 sliders:'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-4M20 13V3M1 10h6M9 12h6M17 17h6',
 chart:'M3 3v18h18M8 16v-4M13 16V8M18 16V5',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
 upload:'M12 16V4m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 plus:'M12 5v14M5 12h14',
 shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Zm-3 9 2 2 4-4',
 lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
 clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
 external:'M14 3h7v7m0-7L10 14M10 3H4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-6',
 menu:'M3 6h18M3 12h18M3 18h18',
 info:'M12 10v7M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
 browser:'M3 8h18M5 5h.01M8 5h.01M3 3h18v18H3z',
 refresh:'M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-2l2 3M4 16l2 3a7 7 0 0 0 12-2',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] ?? paths.file}"></path></svg>`;
const h = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const link=(url,label)=>C.validUrl(url)?`<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(label)}</a>`:h(label);
const title = value => String(value ?? '').replace(/(^|\s)\S/g, s => s.toUpperCase());
const badge = (value, label=value) => `<span class="badge ${['retain','defer','exclude','confirmed','assumption','absent','draft','complete','unassessed','background','partial','design','validation'].includes(value)?value:''}">${h(title(label))}</span>`;
const btn = (label,action,extra='',kind='',symbol='') => `<button type="button" class="btn ${kind}" data-action="${action}" ${extra}>${symbol&&symbol!=='arrow'?icon(symbol):''}${h(label)}</button>`;
const textBtn = (label,action,extra='',symbol='arrow') => `<button type="button" class="text-button" data-action="${action}" ${extra}>${h(label)}${symbol&&symbol!=='arrow'?icon(symbol):''}</button>`;
const option = (value,label,selected,disabled=false) => `<option value="${h(value)}" ${String(selected)===String(value)?'selected':''} ${disabled?'disabled':''}>${h(label)}</option>`;
const select = (name,label,options,value,extra='',help='') => `<div class="field"><label for="f-${name}">${h(label)}</label><select name="${name}" id="f-${name}" ${extra} ${help?`aria-describedby="help-${name}"`:''}>${options.map(o=>Array.isArray(o)?option(o[0],o[1],value,o[2]):option(o,title(o),value)).join('')}</select>${help?`<p class="help" id="help-${name}">${h(help)}</p>`:''}</div>`;
function field(name,label,value='',opts={}) {
 const attrs=`${opts.required?'required':''} ${opts.disabled?'disabled':''} ${opts.help?`aria-describedby="help-${name}"`:''}`;
 return `<div class="field ${opts.full?'full':''}"><label for="f-${name}">${h(label)}</label>${opts.rows?`<textarea name="${name}" id="f-${name}" rows="${opts.rows}" class="${opts.code?'code-editor':''}" placeholder="${h(opts.placeholder??'')}" ${attrs}>${h(value)}</textarea>`:`<input name="${name}" id="f-${name}" type="${opts.type??'text'}" value="${h(value)}" placeholder="${h(opts.placeholder??'')}" ${opts.type==='number'?`min="0" step="${opts.step??'1'}" ${opts.max!==undefined?`max="${opts.max}"`:''}`:''} ${attrs}>`}${opts.help?`<p class="help" id="help-${name}">${h(opts.help)}</p>`:''}</div>`;
}
const hidden = (name,value) => `<input type="hidden" name="${name}" value="${h(value)}">`;
const check = (name,label,checked=false) => `<label class="check"><input type="checkbox" name="${name}" ${checked?'checked':''}><span>${h(label)}</span></label>`;
const alert = (message,type='info') => `<div class="alert ${type}">${message}</div>`;
const empty = (heading,message,action='') => `<div class="empty"><div class="empty-icon">${icon('file')}</div><h3>${h(heading)}</h3><p>${h(message)}</p>${action}</div>`;
const formFooter = (label,note='Changes are saved in this browser.',symbol='check') => `<div class="form-footer"><p>${h(note)}</p><button type="submit" class="btn primary">${icon(symbol)}${h(label)}</button></div>`;
const table = (headers,rows) => `<div class="table-wrap"><table><thead><tr>${headers.map(s=>`<th>${h(s)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const line = (value,label) => `<div class="readonly-field"><dt>${h(label)}</dt><dd>${h(Array.isArray(value)?value.join(', '):(value||'Not recorded.'))}</dd></div>`;
const niceDate = value => { const date=new Date(value); return Number.isNaN(date.getTime())?'Unknown':date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); };

let actor='Analyst'; try{actor=localStorage.getItem('zidane-actor')||'Analyst';}catch{}
const ui={page:location.hash.slice(2) in pages?location.hash.slice(2):'overview',runId:null,candidateId:null,exampleTab:'about',analysisTab:'assessment',attackDomain:'enterprise-attack',attackTactic:'all',assessmentStep:0,reviewRunId:null,reviewCandidateId:null,reviewTab:'records',configTab:'profile',profileVersion:null,rulesVersion:null,evidenceCampaign:'all',leftRun:null,rightRun:null,exportRun:null,reviewedExport:false,modal:null,mobileMenu:false,imports:[]};
const assistant = new LocalAssistant();
const assistantModels=[['cloud','OpenAI (recommended)'],...MODELS.map(m=>[m.id,'On-device: '+m.label])];
const triageAi={pending:false,context:null,model:null,status:'',answer:'',meta:'',models:assistantModels};
ui.triageCapacity='5';ui.triageFilter='all';
ui.triageWeights={...DEFAULT_WEIGHTS};try{ui.triageWeights=safeWeights(JSON.parse(localStorage.getItem('zidane-triage-weights-v1')||'null'));}catch{}
ui.combinedSelection=null;ui.combinedIncludeDrafts=true;ui.combinedTab='build';ui.combinedSavedId=null;
const combinedAi={pending:false,status:'',draft:null,signature:''};
function applyWorkspaceWeights(){ui.triageWeights=safeWeights(state.triage_weights??DEFAULT_WEIGHTS);combinedAi.draft=null;combinedAi.status='';}
async function saveWeights(weights){
 const validated=validateWeights(weights);
 await commit(r=>{r.state.triage_weights=C.clone(validated);return validated;},storage.persistent?'Review weights saved on this device. Dispositions are unchanged.':'Review weights updated for this session only.',result=>{ui.triageWeights=result;ui.weightsOpen=true;combinedAi.draft=null;combinedAi.status='';});
}
function intelligenceView(){return buildIntelligence(repo(),ui.triageCapacity,ui.triageWeights);}
function combinedView(){const v=intelligenceView();return buildCombined(v,ui.combinedSelection,ui.combinedIncludeDrafts);}
function combinedSignature(v){return JSON.stringify(v);}
function currentCombinedDraft(v){return combinedAi.signature===combinedSignature(v)?combinedAi.draft:null;}
function exampleFile(){const {view,draft}=combinedExample();return {title:'Volt Typhoon + Sandworm — combined worked example',origin:'worked-example',created_at:'2026-12-07T00:00:00Z',view,draft,cases:[],analyses:[]};}
function savedCombined(id=ui.combinedSavedId){const file=archiveReports(state).find(x=>x.id===id);if(!file)throw Error('This saved report is no longer available.');return file;}
function combinedPage(){
 const H={h,head,stats,btn,empty,table,badge};
 const tabs='<div class="tabs" role="tablist" aria-label="Combined assessment area">'+[['build','Build assessment'],['example','Worked example'],['saved','Saved & imported reports']].map(([key,label])=>'<button type="button" class="tab '+(ui.combinedTab===key?'active':'')+'" role="tab" aria-selected="'+(ui.combinedTab===key)+'" data-action="combined-tab" data-tab="'+key+'">'+label+'</button>').join('')+'</div>';
 let body;
 if(ui.combinedTab==='example')body=snapshotHtml(exampleFile(),H,{example:true});
 else if(ui.combinedTab==='saved')body=ui.combinedSavedId&&archiveReports(state).some(x=>x.id===ui.combinedSavedId)?btn('Back to saved reports','combined-tab','data-tab="saved"','small')+snapshotHtml(savedCombined(),H):archiveHtml(archiveReports(state),ui.imports,H);
 else{const all=intelligenceView(),v=buildCombined(all,ui.combinedSelection,ui.combinedIncludeDrafts);body=combinedHtml(v,all.adversaries,{pending:combinedAi.pending,status:combinedAi.status,draft:currentCombinedDraft(v)},H);}
 return '<div class="intelligence-dashboard combined-area">'+tabs+body+'</div>';
}
async function activeCombinedFile({support=true}={}){
 if(ui.combinedTab==='example'){const f=exampleFile();return makeCombinedFile(f.view,f.draft,null,{title:f.title,origin:'worked-example'});}
 if(ui.combinedTab==='saved'&&ui.combinedSavedId)return savedCombined();
 const v=combinedView();if(!v.campaigns.length)throw Error('Select at least one campaign.');
 return makeCombinedFile(v,currentCombinedDraft(v),support?repo():null);
}
async function saveCombinedFile(file,{open=true}={}){
 return commit(async r=>addArchivedReport(r.state,file),'Combined assessment saved on this device.',result=>{if(open&&ui.page==='combined'){ui.combinedTab='saved';ui.combinedSavedId=result.id;}});
}
function shareCombinedFile(file){download('zidane_'+file.id+'.json',C.jsonText(file));notify('Shareable report downloaded. Your teammate can import this JSON in Zidane.');}

async function generateCombined(){
 if(combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending||filterBusy||websiteBusy){notify('Finish the active AI request first.',true);return;}
 const v=combinedView();
 if(v.campaigns.length<2||new Set(v.findings.map(f=>f.campaignKey)).size<2){notify('At least two campaigns need retained evidence.',true);return;}
 let payload;try{payload=synthesisPayload(v);}catch(e){notify(e.message,true);return;}
 const signature=combinedSignature(v);
 Object.assign(combinedAi,{pending:true,status:'Generating evidence-linked leadership assessment…',draft:null,signature});render();
 try{
  const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task:'synthesis',assessment:payload}),signal:AbortSignal.timeout(55000)});
  const result=await response.json().catch(()=>({error:'Cloud AI is unavailable on this host.'}));
  if(!response.ok)throw Error(result.error||'AI synthesis failed.');
  const draft=validateSynthesis(result.draft,payload);
  if(combinedSignature(combinedView())!==signature){combinedAi.status='Selection or saved evidence changed. Generate a new assessment.';return;}
  combinedAi.draft=draft;combinedAi.status='Draft ready. Verify the evidence references before sharing.';
  const file=await makeCombinedFile(v,draft,repo());
   if(ui.page!=='combined'||ui.modal||dirty||busy){combinedAi.status='Draft ready. Return to the combined assessment and save it when you are ready.';return;}
   const saved=await saveCombinedFile(file,{open:false});if(!saved)combinedAi.status='Draft ready, but automatic saving failed. Download the share file or save again.';
 }catch(error){combinedAi.status=error.message||'AI synthesis failed.';notify(combinedAi.status,true);}
 finally{combinedAi.pending=false;if(ui.page==='combined'&&!ui.modal&&!dirty)render();}
}
const assistantState = {pending:false, status:'', activity:null, result:null};
let storage, envelope, state, busy=false, dirty=false, otherTab=false, toastTimer;
const repo = () => new C.Repository(state);
const records = kind => repo().list(kind);
const data = (kind,id) => repo().get(kind,id).data;
// When a migration adds multiple versions in the same millisecond, prefer the
// slide-aligned starter; a later user-created version remains the default.
const preferredVersion = (items, starterId) => items.find(item=>item.id===starterId&&item.updated_at===items[0]?.updated_at)??items[0];
const activeProfile = () => preferredVersion(records('profile'),'slides-2')?.data;
const ownRuns = () => records('run').filter(r=>C.identity(r.data.analyst)===C.identity(actor));
const reviewRuns = () => records('run').filter(r=>r.data.status==='complete'&&C.identity(r.data.analyst)!==C.identity(actor));
const runLabel = r => `${r.data.campaign}${r.data.name===`${r.data.campaign} · CTI review`?'':` · ${r.data.name}`} · ${r.data.analyst}`;
const caseLabel = r => ['starter-volt-slides','starter-sandworm-slides'].includes(r.id)?`${r.data.campaign} · project example`:['starter-volt-brief','starter-sandworm-brief','starter-volt-2','starter-sandworm-2'].includes(r.id)?`${r.data.campaign} · earlier case version`:`${r.data.name} · ${r.data.campaign}`;
let channel; try{channel=new BroadcastChannel('zidane-workspace');channel.onmessage=()=>{otherTab=true;updateStorageStatus();};}catch{}

function notify(message,error=false) {
 clearTimeout(toastTimer); const node=document.querySelector('#notifications'); node.replaceChildren();
 const toast=document.createElement('div');toast.className=`toast ${error?'error':''}`;toast.setAttribute('role',error?'alert':'status');toast.append(document.createTextNode(message));
 const close=document.createElement('button');close.className='dismiss';close.textContent='×';close.setAttribute('aria-label','Dismiss notification');close.addEventListener('click',()=>toast.remove());toast.append(close);node.append(toast);
 if(!error)toastTimer=setTimeout(()=>toast.remove(),5500);
}
function updateStorageStatus() {
 const element=document.querySelector('#save-status');if(element)element.innerHTML=`<span class="dot"></span>${h(otherTab?'Updates in another tab':dirty?'Unsaved form changes':storage?.persistent?'Saved on this device':'Session only')}`;
 if(otherTab&&!document.querySelector('#external-update')) {const main=document.querySelector('#main');if(main){const banner=document.createElement('div');banner.id='external-update';banner.className='banner';banner.innerHTML=`<span>A different tab saved changes. Reload before your next save.</span>${btn('Reload saved workspace','reload','','small','refresh')}`;main.prepend(banner);}}
}
function clearDirty(){dirty=false;updateStorageStatus();}
function allowLeave(){return !dirty||window.confirm('This form has unsaved changes. Leave without saving them?');}
function workflowDetails(key,label,description,content){
 return '<section class="panel"><details data-workflow-detail="'+h(key)+'" '+(ui[key]?'open':'')+'><summary>'+h(label)+'</summary><p class="small">'+h(description)+'</p><div class="details-content">'+content+'</div></details></section>';
}

function workflowPage(page,options={}){
 const routes={
  guide:['about',{guideOpen:true}],
  attackLibrary:['analysis',{analysisTab:'attack',attackBrowseOpen:true}],
  sources:['intelligence',{intakeOpen:true}],
  evidence:['intelligence',{intakeOpen:true}],
  cases:['overview',{caseHistoryOpen:true}],
  configuration:['about',{profileOpen:true}],
  validation:['review',{reviewTab:'compare'}]
 };
 const route=routes[page];
 return route?{page:route[0],options:{...route[1],...options}}:{page,options};
}

function isAttackView(){return ui.page==='analysis'&&(ui.runId?ui.analysisTab==='attack'&&ui.attackManualOpen:ui.attackBrowseOpen);}

function aboutWorkflowPage(){
 return aboutPage()+workflowDetails('profileOpen','Company context for new cases','Update what is known about Zidane only when new project evidence becomes available. Existing cases retain the context they were created with.',configurationPage('profile',true))+workflowDetails('guideOpen','User manual: AI-assisted workflow','Step-by-step instructions for evidence discovery, analysis, prioritization and sharing.',guidePage(true));
}

function navigate(page,options={}) {
 if(busy||!allowLeave())return;cancelDiscovery();const next=workflowPage(page,options);Object.assign(ui,next.options,{page:next.page,mobileMenu:false,modal:null});dirty=false;location.hash=`/${next.page}`;render();window.scrollTo({top:0});
}
async function commit(callback,message,after) {
 if(busy)return;busy=true;document.documentElement.setAttribute('aria-busy','true');
 try{
  const working=C.clone(state),workingRepo=new C.Repository(working);
  const result=await callback(workingRepo);const saved=await storage.save(working,envelope.revision);
  envelope=saved;state=saved.workspace;dirty=false;otherTab=false;ui.modal=null;
  if(after)after(result);channel?.postMessage({revision:saved.revision});render();notify(message);return result;
 }catch(error){
  if(error instanceof StaleWorkspaceError){otherTab=true;updateStorageStatus();}
  notify(error.name==='QuotaExceededError'?'Browser storage is full. Download a workspace backup before freeing space; your previous saved data is unchanged.':error.message,true);
 }finally{busy=false;document.documentElement.removeAttribute('aria-busy');}
}
function download(filename,content,type='application/json') {
 const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function backup(){download('zidane_workspace_backup.json',C.jsonText({...state,triage_weights:ui.triageWeights}));notify('Workspace backup downloaded. Keep this file to move your work to another browser.');}
function head(eyebrow,heading,description,actions='') {return `<header class="page-head"><div><h1>${h(heading)}</h1><p>${h(description)}</p></div>${actions?`<div class="head-actions">${actions}</div>`:''}</header>`;}
function tabs(choices,current,group){return `<div class="tabs" role="tablist" aria-label="${h(group)}">${choices.map(([key,label])=>`<button type="button" class="tab ${current===key?'active':''}" role="tab" aria-selected="${current===key}" data-action="tab" data-group="${group}" data-tab="${key}">${h(label)}</button>`).join('')}</div>`;}
function stats(items){return `<div class="stats">${items.map(([label,value,foot,symbol])=>`<div class="stat"><div class="stat-label">${h(label)}${icon(symbol??'file')}</div><div class="stat-value">${h(value)}</div><div class="stat-foot">${h(foot??'')}</div></div>`).join('')}</div>`;}
function evidenceBox(c,s){
 const text=`${c.title} ${c.quote} ${c.observation}`;
 const terms=[
  [/\bOT\b|operational technology/i,'OT','Operational technology: systems that monitor or control physical processes.','https://csrc.nist.gov/glossary/term/ot'],
  [/hypervisor/i,'Hypervisor','Software that manages virtual computers on a physical machine.','https://csrc.nist.gov/pubs/sp/800/125/a/r1/final'],
  [/\bSCADA\b/i,'SCADA','Systems that collect operational data and can monitor or control equipment, often over a distance.','https://csrc.nist.gov/glossary/term/scada/'],
  [/valid credentials|valid accounts/i,'Valid credentials','Legitimate account credentials used to sign in. The phrase alone does not explain how they were obtained.',''],
  [/persistence/i,'Persistence','Maintaining access over time after an initial compromise.','https://attack.mitre.org/tactics/TA0003/'],
  [/\bLOTL\b|living.off.the.land/i,'Living off the land','Using tools already available in an environment to carry out malicious activity.',''],
 ].filter(([pattern])=>pattern.test(text));
 return `<section class="evidence-box"><h3>${h(c.title)}</h3><div class="evidence-comparison"><div class="original-passage"><div class="evidence-label"><span class="comparison-number">1</span> Original source passage</div><p class="evidence-definition">The exact words from the report.</p><blockquote>${h(c.quote||'No original passage has been entered.')}</blockquote><p class="source-location">${h(c.source_location||'Source location missing')}</p></div><div class="comparison-flow" aria-hidden="true"><span>Summarized as</span><span class="comparison-arrow">→</span></div><div class="observation-block"><div class="evidence-label"><span class="comparison-number">2</span> Summary of this passage</div><p class="evidence-definition">The interpretation to verify. It is not a claim about Zidane.</p><p>${h(c.observation||'Not recorded.')}</p></div></div><div class="button-row">${C.validUrl(s.url)?`<a class="btn small" href="${h(s.url)}" target="_blank" rel="noopener noreferrer">${icon('external')}View original report</a>`:''}<span class="small">${h(s.publisher)} · ${h(s.published)} · ${h(s.coverage)} coverage</span></div>${terms.length?`<details class="term-guide"><summary>Terms in this passage</summary><dl>${terms.map(([,name,definition,url])=>`<div><dt>${url?`<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(name)}</a>`:h(name)}</dt><dd>${h(definition)}</dd></div>`).join('')}</dl><p>These are general definitions; they do not establish Zidane’s architecture.</p></details>`:''}</section>`;
}
function exampleForPassage(c,b) {
 const v=VOLT_EXAMPLE.findings.find(f=>f.id===c.id&&f.quote===c.quote&&c.source_id==='cisa-aa24-038a');
 if(v)return `<details class="passage-example"><summary>See example reasoning for this passage</summary><dl><div><dt>Reported behavior</dt><dd>${h(v.observation)}</dd></div><div><dt>Access involved</dt><dd>${h(v.access)}</dd></div><div><dt>Question for Zidane</dt><dd>${h(v.zidane)}</dd></div><div><dt>Still unknown</dt><dd>${h(v.unknown)}</dd></div></dl><p>AI-assisted example; verify it against the source. It does not fill in your assessment.</p></details>`;
 const examples={
  'SW-01':{source:'mandiant-sandworm-2023',quote:'Sandworm gained access to the OT environment through a hypervisor',reported:'The reported victim’s operational environment was reached through a hypervisor.',check:'The displayed quote supports hypervisor access but does not mention the SCADA system. It only partly supports the full observation; check the surrounding report.',question:'Does Zidane have a hypervisor hosting a system that supports operations?',asset:'virtualization',action:'Confirm whether such a hypervisor and access path exist at Zidane.'},
  'SW-02':{source:'mandiant-sandworm-2023',quote:'it is unknown how Sandworm gained initial access to the victim.',reported:'Mandiant did not determine how the actor first entered the victim’s environment.',check:'The displayed passage supports that the initial entry method is unknown. Do not infer it from later access.',question:'What entry paths does Zidane have, and which are documented?',asset:null,action:'Do not invent an initial access method; identify what information is missing.'},
  'VT-01':{source:'cisa-aa24-038a',quote:'Volt Typhoon primarily relies on valid credentials for persistence',reported:'The advisory describes valid credentials being used to maintain access at reported victims.',check:'The displayed passage supports the persistence observation. It does not establish that Zidane uses the same accounts.',question:'Which Zidane accounts or remote services could provide ongoing access?',asset:'enterprise-identity',action:'Confirm which accounts and remote access paths Zidane actually uses.'},
  'VT-02':{source:'cisa-aa24-038a',quote:'Their actors primarily use LOTL for defense evasion',reported:'The advisory says the actors used living-off-the-land techniques for defense evasion.',check:'The displayed quote supports the use of living-off-the-land for evasion, but the detail about blending in appears in the surrounding report.',question:'Which administrative tools and monitoring would Zidane use to distinguish unusual activity?',asset:'enterprise-hosts',action:'Confirm Zidane’s systems and logging before proposing a specific detection.'},
 };
 const e=examples[c.id];if(!e||c.source_id!==e.source||c.quote.trim()!==e.quote)return '';
 const asset=e.asset?b.profile.assets.find(x=>x.id===e.asset):null;
 let profile='The report describes another organization. Check the Zidane profile before claiming a similar path exists.';
 if(asset?.status==='assumption')profile=`In this case, “${asset.name}” is an assumption. Confirm it before treating an essential connection as established.`;
 else if(asset?.status==='confirmed')profile=`“${asset.name}” is marked confirmed in this case. Check its supporting evidence and whether it provides a comparable path.`;
 else if(asset?.status==='absent')profile=`“${asset.name}” is marked absent in this case. Check whether any other documented path is relevant.`;
 return `<section class="passage-example"><div class="eyebrow">Worked example · guidance only</div><h3>From this report to Zidane</h3><dl><div><dt>Reported incident</dt><dd>${h(e.reported)}</dd></div><div><dt>Check the observation</dt><dd>${h(e.check)}</dd></div><div><dt>Question for Zidane</dt><dd>${h(e.question)}</dd></div><div><dt>Company profile</dt><dd>${h(profile)}</dd></div><div><dt>Possible next step</dt><dd>${h(e.action)}</dd></div></dl><p>This is an example, not a saved decision. Check the source and make your own assessment.</p></section>`;
}
function decisionBox(e) {return `<section class="decision-box ${e.decision}"><div class="row">${e.awaiting_decision?badge('unassessed','decision needed'):badge(e.context_only?'background':e.decision,e.context_only?'background context':e.decision)}<span class="small">${e.awaiting_decision?'Analyst decision not chosen':e.suggested_decision?'Saved analyst decision':'Saved filter decision'}</span></div><p>${h(e.reason)}</p>${e.suggested_decision?`<p class="hint">Rule suggestion: ${h(e.suggested_decision)} — ${h(e.suggested_reason)}</p>`:''}${e.retention_issues?.length?`<details><summary>What prevents retention (${e.retention_issues.length})</summary><ul>${e.retention_issues.map(s=>`<li>${h(s)}</li>`).join('')}</ul></details>`:''}<div class="hint">Decision guidance and company context were saved with this assessment.</div></section>`;}
function readonlyAssessment(a) {return `<dl class="readonly-grid">${[['required_access','Required access'],['connection_reason','Company connection'],['zidane_pathway','Possible Zidane pathway'],['targetable_function','Targetable function'],['consequence','Possible consequence'],['next_step','Client action or question'],['solution_specifics','Specific steps'],['defensive_requirement','Defensive requirement'],['intelligence_requirement','Intelligence requirement'],['assumptions','Working assumptions'],['unknowns','Unknowns'],['relevance','Relevance'],['evidence_reason','Source support explanation'],['misp_type','MISP attribute type'],['misp_value','MISP attribute value']].map(([key,label])=>line(a[key],label)).join('')}${line(`${a.evidence_confidence.level} — ${a.evidence_confidence.reason}`,'Evidence confidence')}${line(`${a.relevance_confidence.level} — ${a.relevance_confidence.reason}`,'Relevance confidence')}${line(a.attack_ids,'Optional ATT&CK mappings')}${line(a.profile_asset_ids,'Supporting profile entries')}</dl>`;}
function profileTable(profile) {return table(['Profile entry','Category','Status','Evidence or basis'],profile.assets.map(a=>`<tr><td class="table-title"><strong>${h(a.name)}</strong><span class="small mono">${h(a.id)}</span></td><td>${h(a.category)}</td><td>${badge(a.status)}</td><td class="excerpt-cell">${h(a.basis)}</td></tr>`));}
function snapshotDetails(b){return `<details><summary>Read saved company context and guidelines</summary><div class="details-content"><p class="small">${h(b.profile.notes??'')}</p>${profileTable(b.profile)}<pre>${h(C.jsonText(b.ruleset))}</pre><p class="mono">Input fingerprint: ${h(b.fingerprint)}</p></div></details>`;}

function intelligencePage(){
 const view=intelligenceView();
 return '<div class="intelligence-dashboard">'+dashboardHtml(view,ui.triageFilter,actor,{...triageAi,weightsOpen:ui.weightsOpen},{h,head,stats,btn,badge,select,table,empty,alert})+'</div>'+workflowDetails('intakeOpen','Manage source reports and prepare evidence','For reports not yet in a case: register a source, collect its passages, and create a case. To add evidence to an existing analysis, use its Evidence tab.',sourcesPage(true)+evidencePage(true))+workflowDetails('rulesOpen','Analysis guidelines for new cases','Review or update the versioned retain, defer, and exclude guidelines. This does not change earlier case decisions.',configurationPage('rules',true)+workflowDetails('ruleReferenceOpen','How the filter evaluates findings','Read the decision logic and retention requirements.',configurationPage('reference',true)));
}
async function analyzeTriage(form,values){
 if(combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending||filterBusy){notify('Finish the active AI request before starting another.',true);return;}
 const context=String(values['triage-context']??''),model=String(values['triage-model']??'');
 let selected;try{selected=JSON.parse(context);}catch{notify('Choose a report and its evidence.',true);return;}
 if(!Array.isArray(selected)||selected.length!==2||typeof selected[0]!=='string'||!Array.isArray(selected[1])||!selected[1].length){notify('Choose a report and its evidence.',true);return;}
 const [baselineId,ids]=selected,baseline=data('baseline',baselineId);
 const passages=ids.map(id=>baseline.candidates.find(c=>c.id===id));
 if(passages.some(c=>!c||!baseline.sources[c.source_id])||new Set(passages.map(c=>sourceKey(baseline.sources[c.source_id]))).size!==1){notify('Choose evidence from one report.',true);return;}
 if(!assistantModels.some(m=>m[0]===model)){notify('Select an AI engine.',true);return;}
 Object.assign(triageAi,{pending:true,context,model,status:'Preparing the rule-guided review…',answer:'',meta:''});
 const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
 const showStatus=status=>{triageAi.status=status;const node=document.querySelector('#triage-ai-status');if(node)node.textContent=status;};
 const box=document.querySelector('#triage-ai-draft');if(box)box.hidden=true;showStatus(triageAi.status);
 try{
  const answer=await askCaseAI({baseline,candidateIds:ids,model,question:AI_TRIAGE_RULES,onProgress:r=>showStatus(r.text||'Analyzing evidence…')});
  triageAi.answer=answer;triageAi.meta=baseline.name+' · '+ids.join(', ')+' · '+baseline.ruleset.version+' · '+(assistantModels.find(m=>m[0]===model)?.[1]??model);
  showStatus('Draft ready. Review the cited evidence and save any decisions in Analyze.');
 }catch(error){showStatus('AI analysis could not be completed. '+(error?.message??'Check browser support.'));notify(error?.message??'The local model could not start.',true);}
 finally{triageAi.pending=false;if(submit)submit.disabled=false;if(ui.page==='intelligence'&&!ui.modal&&!dirty)render();}
}
function caseProgress(b,run){
 const pending=b.candidates.filter(c=>{const a=run.assessments[c.id];return !a||(b.ruleset.analyst_decides&&(!a.analyst_decision?.trim()||!a.decision_reason?.trim()));});
 const unanswered=b.ruleset.questions.map((q,i)=>({question:q,index:i})).filter(q=>!run.summary[String(q.index)]?.trim());
 return {pending,unanswered,decided:b.candidates.length-pending.length,answered:b.ruleset.questions.length-unanswered.length,ready:!pending.length&&!unanswered.length};
}

function passageState(b,run,c){const a=run.assessments[c.id];if(!a)return 'Not started';if(b.ruleset.analyst_decides&&(!a.analyst_decision?.trim()||!a.decision_reason?.trim()))return 'Draft — decision needed';return title(a.evaluation?.decision||a.analyst_decision||'Saved');}

function nextCaseStep(b,run){
 if(run.status==='complete')return {tab:'report',label:'View completed report'};
 if(!b.candidates.length)return {tab:'assessment',label:'Add source evidence'};
 const p=caseProgress(b,run);
 if(p.pending.length)return {tab:'assessment',candidate:p.pending[0].id,label:'Continue evidence assessment'};
 const first=p.unanswered[0]?.index;
 if(first!==undefined)return {tab:first<3?'general-summary':first===3?'attack':'zidane-summary',label:first<3?'Complete case overview':first===3?'Describe attacker methods':'Complete Zidane relevance'};
 return {tab:'report',label:'Review your report'};
}

function caseStepButton(tab,label,kind='primary'){return btn(label,'tab','data-group="analysisTab" data-tab="'+h(tab)+'"',kind,'arrow');}

function overviewPage() {
 const allCases=records('baseline'),mine=ownRuns(),newIds=new Set(allCases.map(r=>r.id)),superseded=new Set(allCases.map(r=>r.data.supersedes).filter(Boolean));
 const cases=allCases.filter(r=>!superseded.has(r.id)&&!(['starter-volt-brief','starter-volt-2'].includes(r.id)&&newIds.has('starter-volt-slides'))&&!(['starter-sandworm-brief','starter-sandworm-2'].includes(r.id)&&newIds.has('starter-sandworm-slides')));
 const rows=cases.map(r=>{const b=r.data,source=Object.values(b.sources)[0];return `<article class="simple-case"><div><h3>${h(b.campaign)}</h3><p>${h(source?.publisher??b.name)} · ${b.candidates.length} source passage${b.candidates.length===1?'':'s'}</p><span class="small">${h(source?.coverage??'not reviewed')} report coverage</span></div>${btn(mine.some(run=>run.data.baseline_id===b.id&&run.data.status==='draft')?'Continue analysis':'Start analysis',mine.some(run=>run.data.baseline_id===b.id&&run.data.status==='draft')?'open-run':'new-run',mine.some(run=>run.data.baseline_id===b.id&&run.data.status==='draft')?`data-id="${h(mine.find(run=>run.data.baseline_id===b.id&&run.data.status==='draft').id)}"`:`data-case="${h(b.id)}"`,'small')}</article>`;}).join('');
 return `<div class="simple-overview"><header class="overview-heading"><div><div class="overline">PROJECT ZIDANE · INTELLIGENCE WORKSPACE</div><h1>Analyze threat intelligence</h1><p>Choose a report, verify evidence, and decide what matters to the fictional microreactor project.</p></div>${btn('Add a report','create-case','','primary','plus')}</header>
 <div class="start-path"><div><span>1</span><strong>Choose a source</strong><small>Open a report and save useful passages.</small></div><div><span>2</span><strong>Make the connection</strong><small>Explain what the behavior could mean for Zidane.</small></div><div><span>3</span><strong>Share the result</strong><small>Summarize what matters and what is unknown.</small></div></div>
 <div class="simple-layout"><div><section class="worked-link"><div><h2>Prioritize intelligence</h2><p>Rank reports and campaigns with MISP-guided retain, defer and exclude rules, a review queue and executive summary.</p></div>${btn('Open intelligence dashboard','navigate','data-page="intelligence"','small')}</section><section class="workspace-section"><div class="section-bar"><div><h2>Available cases</h2><p>Continue an existing case or start an independent analysis of a saved source.</p></div></div><div class="simple-cases">${rows||'<p class="workspace-empty">Create a case to begin.</p>'}</div><div class="simple-footnote">Cases contain selected passages, not the complete report. Open the source for context.</div></section>${workflowDetails('caseHistoryOpen','All saved case versions','Start an independent analysis or download the same neutral evidence for a teammate. Earlier versions stay available.',casesPage(true))}<section class="worked-link"><div><h2>See a guided example</h2><p>Follow four evidence-backed attacker behaviors through ATT&CK, Zidane relevance and a sample report.</p></div>${btn('View Volt Typhoon example','navigate','data-page="example"','small')}</section>
 <section class="workspace-section recent-work"><div class="section-bar"><div><h2>Your analyses</h2><p>Continue work saved in this browser.</p></div>${mine.length?textBtn('See all','navigate','data-page="analysis"'):''}</div>${mine.length?runTable(mine.slice(0,6)):`<div class="workspace-empty"><p>No analyses yet.</p><span>Choose a case above to start.</span></div>`}</section></div>
 <aside class="overview-side"><section class="side-section"><div class="side-label">START HERE</div><h2>New to the project?</h2><p>Read a quick overview of Zidane's mission before you begin.</p>${textBtn('About Zidane','navigate','data-page="about"')}</section><section class="side-section"><h2>Keep assumptions clear</h2><p>Zidane is fictional. A reported attack does not establish that it has the same systems or was targeted.</p></section><section class="side-section"><h2>How MISP fits</h2><p>MISP organizes and shares threat intelligence. This prototype saves your work locally and can prepare a MISP file after review.</p></section></aside></div></div>`;
}

function aboutPage(profile=activeProfile(),embedded=false) {
 const confirmed=profile?.assets.filter(a=>a.status==='confirmed')??[];
 const detail=id=>confirmed.find(a=>a.id===id)?.description??'Details have not been specified.';
 return `${embedded?'':head('ABOUT ZIDANE','What is Project Zidane?','Understand the fictional project before assessing cybersecurity threats.')}
 <section class="guide-lead"><div class="guide-kicker">THE PROJECT</div><h2>Transportable nuclear power</h2><p>Zidane is a fictional program preparing a transportable microreactor to provide dependable power, including for remote or mission-critical uses. This site helps analysts determine which real-world cybersecurity incidents might have lessons for Zidane.</p></section>
 <section class="panel guide-section"><h2>What Zidane does</h2><div class="guide-steps">
 <div><span>1</span><div><h3>Develop a microreactor</h3><p>${h(detail('microreactor-business'))}</p></div></div>
 <div><span>2</span><div><h3>Transport and deploy it</h3><p>${h(detail('transport-lifecycle'))}</p></div></div>
 <div><span>3</span><div><h3>Rely on suppliers and maintenance</h3><p>${h(detail('supplier-context'))}</p></div></div>
 <div><span>4</span><div><h3>Provide dependable power</h3><p>${h(detail('mission-power'))}</p></div></div>
 </div></section>
 <section class="panel guide-section"><h2>Why look at cyber threats?</h2><p>A report about compromised accounts, suppliers, communication equipment, or operational support might reveal an issue Zidane should consider. The goal is to identify a plausible connection and a practical response—not to claim Zidane suffered the reported attack.</p><div class="guide-example"><p><strong>Example:</strong> If attackers abused a supplier's account elsewhere, Zidane could investigate whether comparable supplier access exists in its own project.</p></div></section>
 <section class="panel guide-section"><h2>What is not confirmed?</h2><p>Zidane is a fictional scenario, not a documented deployed facility. Its exact vendors, user accounts, remote access, network architecture, control systems and security monitoring are unknown. Do not treat hypothetical systems as confirmed facts.</p></section>
 <section class="panel guide-section"><h2>How to use this website</h2><p>Add a credible report website, use AI to draft evidence and analysis, verify the findings, and decide what Zidane should investigate.</p><div class="button-row">${btn('Choose a case','navigate','data-page="overview"','primary','arrow')}${embedded?'':btn('Read the user manual','navigate','data-page="guide"','small')}</div></section>`;
}
function guidePage(embedded=false){return `${embedded?'':head('User manual','Project Zidane user manual','AI-assisted intelligence review, from a source website to a leadership assessment.')} 
 <section class="guide-lead"><div class="guide-kicker">THE PROJECT</div><h2>Decide which intelligence deserves Zidane's attention</h2><p>Zidane is a fictional transportable microreactor program. The team evaluates public cyber threat reports, decides which findings deserve limited analyst time, and identifies practical defensive questions. AI drafts the analysis; an analyst verifies the evidence and makes the decision.</p></section>
 <section class="panel guide-section"><h2>Start here: the AI-assisted workflow</h2><div class="guide-steps">
 <div><span>1</span><div><h3>Add a report</h3><p>Enter the campaign name and public article URL. Paste the entire article into the visible text box and click <strong>Analyze pasted article</strong>, or click <strong>Analyze website with AI</strong> to read the URL automatically. To discover related pages on the same website, use <strong>Search this entire site</strong>.</p><p>Open the original quotations, keep the useful findings checked, then click <strong>Save evidence &amp; continue</strong>. Each finding keeps its source, location, exact quotation and plain-language summary.</p></div></div>
 <div><span>2</span><div><h3>Review each finding in Evidence</h3><p>Use the source-grouped finding selector or Previous/Next. Click <strong>Fill all 4 sections with AI</strong> to populate the current finding in one action. Review or edit the source check, connection, impact and suggested decision, then confirm your judgment when saving.</p></div></div>
 <div><span>3</span><div><h3>Complete the case overview</h3><p>Open <strong>Case overview</strong>, choose the evidence to use and click <strong>Generate AI answers</strong>. Review all three answers and their supporting passages, select <strong>Fill answers for review</strong>, edit as needed and save. Describe the reported incident, affected targets and behaviors—not a Zidane incident.</p></div></div>
 <div><span>4</span><div><h3>Review attack methods</h3><p>Open <strong>Attack methods</strong>. Techniques already saved in Evidence appear here, grouped by MITRE ATT&amp;CK ID. Use <strong>Find techniques with AI</strong> to identify additional mappings. Review the supporting quotation and reason, then add only the techniques you agree with. Expand <strong>Add a technique manually</strong> when needed.</p><p>Click <strong>Draft summary with AI</strong> to fill the editable methods answer using saved evidence. Review it and select <strong>Save &amp; continue to Zidane relevance</strong>. Do not enter separate copies of the same evidence.</p></div></div>
 <div><span>5</span><div><h3>Explain Zidane relevance</h3><p>Use <strong>Generate AI answers</strong> in <strong>Zidane relevance</strong>. Review the three suggested answers about potentially affected functions, defensive checks, and confidence or missing information. Fill the answer fields, edit and save. Treat unconfirmed company details as assumptions.</p></div></div>
 <div><span>6</span><div><h3>Review and share the report</h3><p>Open <strong>Your report</strong> to check the evidence, decisions, methods, relevance and proposed actions. Complete all seven case questions and passage decisions before using <strong>Finish</strong>. Export the completed analysis JSON for a different analyst to review.</p></div></div>
 </div><div class="button-row">${btn('Add a report','create-case','','primary','plus')}${btn('See the worked example','navigate','data-page="example"','small')} </div></section>
 <section class="panel guide-section"><h2>Evidence: the four-step review</h2><dl class="guide-definitions">
 <div><dt>Check source</dt><dd>Compare the exact quotation with the summary. Choose Yes, partly/unclear, No, or Not checked. Explain the evidence support and required access, or state that access is unknown.</dd></div>
 <div><dt>Connect to Zidane</dt><dd>Click <strong>Analyze connection with AI</strong>, review the suggested profile links and uncertainties, then <strong>Fill connection fields</strong>. Confirm or correct the connection status yourself. Select the relevant company profile entries.</dd></div>
 <div><dt>Impact &amp; action</dt><dd>Explain the conditional impact on a Zidane function and propose a useful defensive check or information requirement. Never assume the fictional company has the reported system or vulnerability.</dd></div>
 <div><dt>Decide</dt><dd>Choose Retain, Defer or Exclude with a reason. Expand confidence and unknowns when needed. The Retain requirements checklist shows missing information. Save the decision to continue through the findings. Optional ATT&amp;CK and MISP fields remain under expandable technical details.</dd></div>
 </dl><p class="small">AI proposes answers and dropdown choices, including a suggested decision. It does not verify evidence or establish company facts. Confirm your review before saving the AI-filled assessment; the retention requirements still apply.</p></section>
 <section class="panel guide-section"><h2>Prioritize reports and combine campaigns</h2><dl class="guide-definitions">
 <div><dt>Intelligence dashboard</dt><dd>Review the ranked reports and next review batch. Use Rate source for reliability and credibility, set review capacity, and adjust review priority weights if appropriate. The conceptual 100-point score ranks analyst work—not attack severity, probability or mitigation spending.</dd></div>
 <div><dt>Retain / Defer / Exclude</dt><dd>Retain supported, useful intelligence; defer when more information is necessary; exclude unsupported or irrelevant findings with a reason. A general lesson may be retained with clear assumptions when the saved guidelines permit it. Report-level exclusion requires complete coverage and independent exclusion of all passages.</dd></div>
 <div><dt>Combined assessments</dt><dd>Choose at least two campaigns with eligible retained evidence in Build assessment. Compare exact saved ATT&amp;CK IDs across campaigns, then click <strong>Generate AI assessment</strong> for evidence-linked leadership insights and prioritized follow-up. Review the limitations and distinguish independently reviewed findings from preliminary ones.</dd></div>
 </dl><div class="button-row">${btn('Open dashboard','navigate','data-page="intelligence"','small')}${btn('Combined assessments','navigate','data-page="combined"','small')} </div></section>
 <section class="panel guide-section"><h2>Key words and a simple example</h2><dl class="guide-definitions">
 <div><dt>Campaign</dt><dd>A related set of reported cyber activity, such as Volt Typhoon.</dd></div>
 <div><dt>Finding</dt><dd>One source quotation, its location and a plain-language summary. The summary is an interpretation to verify, not a separate source.</dd></div>
 <div><dt>ATT&amp;CK technique</dt><dd>A standardized name and ID for a reported behavior. Each mapping points to a finding; one finding can support several techniques and several findings can support the same technique.</dd></div>
 <div><dt>Relevance</dt><dd>Directly relevant, strongly comparable, a useful general lesson, or background. Confidence in source evidence and confidence in Zidane relevance are separate.</dd></div>
 <div><dt>MISP</dt><dd>A standard for organizing and sharing threat intelligence. Zidane uses a MISP-guided review rubric and can export reviewed retained findings as an unpublished, organization-only event file. It is not connected to a MISP server.</dd></div>
 </dl><div class="guide-example"><p><strong>Illustrative evidence:</strong> A report describes misuse of legitimate accounts at another organization.</p><p><strong>Technique:</strong> Valid Accounts (T1078), if supported by the passage.</p><p><strong>Potential Zidane connection:</strong> Comparable accounts may matter if they exist. Their existence is not established.</p><p><strong>Defensive question:</strong> Which relevant accounts exist, and how are they managed?</p></div></section>
 <section class="panel guide-section"><h2>Review, export and collaborate</h2><p>In <strong>Review findings</strong>, a teammate using a different analyst label checks each completed finding and records a decision with a reason. They can record quality measurements and compare two independent runs on the same frozen inputs. Agreement does not establish correctness.</p><p>Use <strong>Export &amp; share</strong> to download an individual analysis, a neutral case, all reports, or a complete workspace backup. Import compatible JSON files in another browser. Combined assessments can be saved locally and shared through <strong>Download share file</strong>; PDF and Markdown are for reading. MISP export requires completion, all findings reviewed and at least one reviewed retain. Actual import into the receiving MISP instance must be checked.</p><p class="small">Saved work is local to this browser. Analyst names are workflow labels, not authenticated accounts. JSON report imports merge compatible records; restoring a full workspace backup replaces local work after confirmation.</p></section>
 <section class="panel guide-section"><h2>AI limits and project scope</h2><p>OpenAI is the default cloud assistant and uses the project's API credits. Use only public or approved evidence; selected evidence and company context may be sent for processing. The API key remains server-side. Some question and assessment tools also offer on-device WebLLM, which requires WebGPU and a model download.</p><p>Automatic discovery is restricted to the supplied website and reads supported HTML or plain text. PDF reports, login-required pages and some JavaScript-rendered websites may not be readable. Paste the full article into the text box at the beginning of Add a report and click Analyze pasted article. Long text is divided into sections (up to 27,000 characters per submission). Manual evidence entry remains available for specific findings. Search coverage may be partial; no findings does not mean no threats exist. If credits, connectivity or validation cause an error, retry with a shorter selection or continue manually.</p><p class="small">The original slides describe a broader goal of 5–8 curated campaigns and working MISP records. The revised beta proposal begins with Volt Typhoon and Sandworm; formal approval of the revised scope has not been recorded. ATT&amp;CK mapping is optional in the beta interface, but confirm the final submission requirements.</p></section>`;}

function exampleAiTip(label,prompt){
 return `<section class="example-ai-tip"><div><strong>How AI can help with ${h(label)}</strong><p>In an interactive case, first use <b>Find evidence with AI</b> to collect source passages, then use the AI tool in the corresponding analysis section. For extra questions, try: “${h(prompt)}” Verify all suggestions against the original source.</p></div>${btn('Try this in your own case','new-run','data-case="starter-volt-slides"','small','arrow')}</section>`;
}
function examplePage(){
 const e=VOLT_EXAMPLE;
 const current=['about','evidence','overview','attack','zidane','report'].includes(ui.exampleTab)?ui.exampleTab:'about';
 const sourceLink=(page,label)=>`<a href="${h(e.sourceUrl)}#page=${page}" target="_blank" rel="noopener noreferrer">${h(label)}</a>`;
 const answers=(indexes)=>indexes.map(i=>`<div class="example-answer"><h3>${h(e.questions[i][0])}</h3><p>${h(e.questions[i][1])}</p></div>`).join('');
 const smallSource=`<p class="small">Source: <a href="${h(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">${h(e.sourceTitle)}</a> · ${h(e.sourceDate)}. This walkthrough covers selected excerpts, not a full investigation.</p>`;
 const about=`<section class="guide-lead"><div class="guide-kicker">ABOUT ZIDANE</div><h2>A fictional transportable microreactor project</h2><p>Zidane's scenario involves providing dependable power, potentially including remote or mission-critical uses. Suppliers, logistics, transport and maintenance are relevant to its mission. The scenario does not confirm its exact networks, accounts, remote connections or industrial control architecture.</p></section>
 <section class="panel guide-section"><h2>What is this example supposed to show?</h2><p>We take a public cyber threat advisory about <strong>Volt Typhoon</strong>, identify four documented attacker behaviors, connect each to an ATT&CK technique, and ask whether a similar vulnerability or access path could matter to Zidane.</p><div class="guide-example"><strong>The important distinction</strong><p><b>Reported incident:</b> The advisory concerns other organizations. <b>Zidane analysis:</b> The possible consequences and recommendations are hypothetical until the project confirms its actual systems.</p></div>${smallSource}
 <div class="button-row">${btn('Next: review source evidence','tab','data-group="exampleTab" data-tab="evidence"','primary','arrow')}</div></section>`;
 const evidence=`<section class="panel"><h2>1. Evidence from the report</h2><p>Start with the source's words. Each observation is about the reported victims, not about Zidane. Use the page links to check the surrounding context.</p></section>
 <div class="example-findings">${e.findings.map((f,i)=>`<article class="example-finding"><div class="example-finding-head"><div><span class="eyebrow">Source passage ${i+1} of ${e.findings.length}</span><h3>${h(f.title)}</h3></div>${sourceLink(f.page,'CISA advisory · page '+f.page)}</div>
 <dl><div><dt>Quoted source wording</dt><dd>“${h(f.quote)}”</dd></div><div><dt>Plain-language observation</dt><dd>${h(f.observation)}</dd></div><div><dt>What access was involved?</dt><dd>${h(f.access)}</dd></div><div><dt>Source verification</dt><dd>${h(f.reviewCheck)}</dd></div></dl></article>`).join('')}</div>
 ${exampleAiTip('evidence','Explain what each quoted passage supports, where the evidence is located, and what it does not establish.')}
 <div class="button-row">${btn('Next: understand the case','tab','data-group="exampleTab" data-tab="overview"','primary','arrow')}</div>`;
 const overview=`<section class="panel"><h2>2. Case overview</h2><p>This section focuses entirely on the real-world advisory. It does not assume the same attack happened to Zidane.</p><div class="guide-example"><strong>One-paragraph incident summary</strong><p>${h(e.summary)}</p></div>${answers([0,1,2])}${smallSource}</section>
 ${exampleAiTip('the case overview','Summarize the incident, identify who was affected, and explain the sequence of documented attacker actions without adding unverified details.')}
 <div class="button-row">${btn('Next: ATT&CK techniques','tab','data-group="exampleTab" data-tab="attack"','primary','arrow')}</div>`;
 const attack=`<section class="panel"><h2>3. How the attack methods map to ATT&CK</h2><p><b>MITRE ATT&CK</b> is a reference that groups attacker goals (tactics) and methods (techniques). Each example below connects a named technique to the cited source passage. Selecting a technique is a judgment that must be checked against the advisory.</p><div class="button-row">${btn('Browse the complete ATT&CK library','navigate','data-page="attackLibrary"','small','book')}</div></section>
 <section class="panel"><h3>What methods did the attackers use?</h3>${answers([3])}</section>
 <div class="example-findings">${e.findings.map((f,i)=>`<article class="example-finding example-technique"><div class="example-finding-head"><div><span class="eyebrow">${h(f.tactic)} · ${i+1} of ${e.findings.length}</span><h3>${h(f.techniqueName)} (${h(f.technique)})</h3></div><a href="${h(f.techniqueUrl)}" target="_blank" rel="noopener noreferrer">Official technique</a></div><dl>
 <div><dt>Attacker goal</dt><dd>${h(f.attackerGoal)}</dd></div><div><dt>What the report actually describes</dt><dd>${h(f.observation)}</dd></div><div><dt>Supporting evidence</dt><dd>“${h(f.quote)}” · ${sourceLink(f.page,'CISA page '+f.page)}</dd></div><div><dt>Why this technique was selected</dt><dd>${h(f.reviewCheck)}</dd></div></dl><p class="example-check">These four techniques are specific to the selected passages. The ATT&CK library contains many more techniques and sub-techniques.</p></article>`).join('')}</div>
 ${exampleAiTip('ATT&CK mapping','Suggest ATT&CK technique IDs supported by the saved source passages. For each one, cite the passage and explain uncertainty; do not guess.')}
 <div class="button-row">${btn('Next: relevance to Zidane','tab','data-group="exampleTab" data-tab="zidane"','primary','arrow')}</div>`;
 const zidane=`<section class="panel"><h2>4. Could these behaviors matter to Zidane?</h2><div class="example-rating"><strong>${h(e.rating)}</strong><span>${h(e.ratingReason)}</span></div><p>The following are <strong>questions and possible impacts</strong>, not confirmed Zidane vulnerabilities.</p></section>
 <div class="example-findings">${e.findings.map(f=>`<article class="example-finding"><div class="example-finding-head"><div><span class="eyebrow">${h(f.tactic)}</span><h3>${h(f.title)}</h3></div><a href="${h(f.techniqueUrl)}" target="_blank" rel="noopener noreferrer">${h(f.technique)}</a></div><dl>
 <div><dt>Potential Zidane connection</dt><dd>${h(f.zidane)}</dd></div><div><dt>Possible consequence if the path exists</dt><dd>${h(f.consequence)}</dd></div><div><dt>What Zidane could check</dt><dd>${h(f.proposedCheck)}</dd></div><div><dt>Still unknown</dt><dd>${h(f.unknown)}</dd></div></dl></article>`).join('')}</div>
 <section class="panel"><h2>Suggested next steps</h2><p class="small">These are planning recommendations to validate against Zidane's real environment, not claims that the listed systems exist.</p><ol class="example-actions">${e.actions.map(a=>`<li>${h(a)}</li>`).join('')}</ol>${answers([4,5,6])}</section>
 ${exampleAiTip('Zidane relevance','Explain which behavior might be relevant to a transportable microreactor project. Separate known scenario facts, assumptions, possible impact and questions to check.')}
 <div class="button-row">${btn('Next: example report','tab','data-group="exampleTab" data-tab="report"','primary','arrow')}</div>`;
 const report=`<section class="panel example-report"><div class="section-head"><div><h2>5. Example case report</h2><p>This is how the results can be combined into one document.</p></div>${btn('Download example report','download-volt-example','','small','download')}</div>
 <h3>Incident summary</h3><p>${h(e.summary)}</p><div class="example-report-answers">${answers([0,1,2])}</div>
 <hr class="separator"><h3>ATT&CK analysis</h3><p>These are analyst-selected mappings supported by the cited advisory excerpts. Verify them before including them in a final intelligence report.</p>${answers([3])}
 ${e.findings.map(f=>`<div class="example-report-line"><strong>${h(f.techniqueName)} (${h(f.technique)})</strong> · ${h(f.tactic)}<p>${h(f.observation)} ${sourceLink(f.page,'Source page '+f.page)}</p><p><b>Source check:</b> ${h(f.reviewCheck)}</p></div>`).join('')}
 <hr class="separator"><h3>Relevance to Zidane</h3><div class="example-rating"><strong>${h(e.rating)}</strong><span>${h(e.ratingReason)}</span></div>${answers([4,5,6])}
 <h3>Recommended checks</h3><ol class="example-actions">${e.actions.map(a=>`<li>${h(a)}</li>`).join('')}</ol>
 <hr class="separator"><h3>Review status and limitations</h3><p>${h(e.review)}</p><p>${h(e.scope)}</p>${smallSource}</section>
 <div class="button-row">${btn('Download this example','download-volt-example','','primary','download')}${btn('Start your own analysis','new-run','data-case="starter-volt-slides"','small','plus')}</div>`;
 const content={about,evidence,overview,attack,zidane,report};
 return `${head('WORKED EXAMPLE','Volt Typhoon: from report to Zidane','A read-only walkthrough using selected CISA advisory passages. Follow the same steps as the analysis workspace.')}
 <section class="example-intro"><div class="example-intro-main"><div class="eyebrow">Guided source-based walkthrough</div><h2>${h(e.title)}</h2><p>${h(e.scope)}</p><div class="button-row"><a class="btn small" href="${h(e.sourceUrl)}" target="_blank" rel="noopener noreferrer">Read CISA advisory</a>${btn('Download example report','download-volt-example','','small','download')}${btn('Start your own analysis','new-run','data-case="starter-volt-slides"','small','plus')}</div></div><aside class="example-review"><strong>Not an independent review</strong><p>${h(e.review)}</p><span>${h(e.sourceDate)}</span></aside></section>
 ${tabs([['about','About Zidane'],['evidence','Evidence'],['overview','Case overview'],['attack','ATT&CK techniques'],['zidane','Relevance to Zidane'],['report','Example report']],current,'exampleTab')}
 ${content[current]}`;
}
function exampleMarkdown(){
 const e=VOLT_EXAMPLE;
 const lines=[`# ${e.title}`,'',e.scope,'',`**Review status:** ${e.review}`,'',
  `**Source:** ${e.sourceTitle} (${e.sourceDate})`,e.sourceUrl,'',
  '## 1. Case overview','',e.summary,''];
 const appendAnswers=indexes=>{for(const i of indexes){const [q,a]=e.questions[i];lines.push(`### ${q}`,'',a,'');}};
 appendAnswers([0,1,2]);
 lines.push('## 2. Source evidence','');
 for(const f of e.findings)lines.push(`### ${f.title}`,'',`Source: ${e.sourceUrl}#page=${f.page}`,'',`Excerpt: “${f.quote}”`,'',`Observation: ${f.observation}`,'',`Required access: ${f.access}`,'',`Source check: ${f.reviewCheck}`,'');
 lines.push('## 3. ATT&CK analysis','',
  'These ATT&CK mappings are examples based on selected source excerpts; they must be checked against the original advisory.','');
 appendAnswers([3]);
 for(const f of e.findings)lines.push(`### ${f.techniqueName} (${f.technique})`,'',`Attacker goal: ${f.tactic} — ${f.attackerGoal}`,'',`MITRE technique reference: ${f.techniqueUrl}`,'',`Evidence: ${f.observation} (${e.sourceUrl}#page=${f.page})`,'',`Mapping rationale and limitation: ${f.reviewCheck}`,'');
 lines.push('## 4. Relevance to Zidane','',`**Assessment:** ${e.rating}`,'',e.ratingReason,'');
 appendAnswers([4,5,6]);
 for(const f of e.findings)lines.push(`### ${f.title}: possible Zidane connection`,'',`Zidane question: ${f.zidane}`,'',`Possible consequence: ${f.consequence}`,'',`Recommended check: ${f.proposedCheck}`,'',`Still unknown: ${f.unknown}`,'');
 lines.push('## 5. Recommended checks','');
 for(const [i,a] of e.actions.entries())lines.push(`${i+1}. ${a}`);
 lines.push('','## 6. Limitations and review','',e.scope,'',e.review,'');
 return lines.join('\n');
}
function runTable(runs){return table(['Analysis','Status',''],runs.map(r=>`<tr><td class="table-title"><strong>${h(r.data.name)}</strong><span class="small">${h(r.data.campaign)} · ${h(r.data.analyst)}</span></td><td>${badge(r.data.status)}</td><td>${textBtn('Continue','open-run',`data-id="${h(r.id)}"`)}</td></tr>`));}

function sourcesPage(embedded=false) {
 const sources=records('source');
 return `${embedded?'<div class="section-head"><div><h2>Source reports</h2><p>Register a report or update its coverage and source ratings.</p></div>'+btn('Register source','edit-source','','small','plus')+'</div>':head('Preparation / reports','Source library','Original reporting, its coverage, and the gaps still to work through.',btn('Add a source','edit-source','','primary','plus'))}<section class="source-register">${sources.map(r=>{const x=r.data;return `<article class="source-register-row"><div class="source-register-copy"><p class="source-byline">${h(x.publisher)} · ${h(x.published)}</p><h2>${h(x.title)}</h2><p>${h(x.coverage_notes)}</p><div class="source-register-actions">${C.validUrl(x.url)?`<a href="${h(x.url)}" target="_blank" rel="noopener noreferrer">Original report ${icon('external')}</a>`:''}${textBtn('Edit source','edit-source',`data-id="${h(r.id)}"`,'')}${textBtn('Add evidence','edit-candidate',`data-case="${h(r.id)}"`,'plus')}</div></div><span class="source-coverage">${badge(x.coverage,x.coverage+' coverage')}</span></article>`;}).join('')}</section><p class="source-endnote">Starter excerpts represent partial coverage. Add the sponsor-provided material and record omissions before treating a case as fully reviewed.</p>`;
}
function evidencePage(embedded=false) {
 const campaigns=[...new Set(records('candidate').map(r=>r.data.campaign))].sort(), candidates=records('candidate').filter(r=>ui.evidenceCampaign==='all'||r.data.campaign===ui.evidenceCampaign);
 return `${embedded?'<div class="section-head"><div><h2>Prepared evidence</h2><p>Save original passages before creating a new case.</p></div>'+btn('Add evidence','edit-candidate','','small','plus')+'</div>':head('Preparation / original passages','Evidence intake','Record the report’s actual words and a neutral observation. The analyst’s company-specific interpretation belongs in the separate assessment.',btn('Add evidence','edit-candidate','','primary','plus'))}<div class="toolbar">${select('campaign-filter','Filter by campaign',[['all','All campaigns'],...campaigns.map(c=>[c,c])],ui.evidenceCampaign,'data-change="campaign"')}<span class="hint">${candidates.length} record${candidates.length===1?'':'s'}</span>${textBtn('Create case from evidence','freeze-case','','plus')}</div><section class="panel flush">${candidates.length?table(['Campaign / ID','Observation','Source location',''],candidates.map(r=>{const c=r.data;return `<tr><td class="table-title"><strong>${h(c.campaign)}</strong><span class="small mono">${h(c.id)}</span></td><td class="excerpt-cell"><strong>${h(c.title)}</strong><br>${h(c.observation)}</td><td class="excerpt-cell">${h(c.source_location||'Not entered')}</td><td>${btn('Edit','edit-candidate',`data-id="${h(r.id)}"`,'small')}</td></tr>`;})):empty('No evidence in this campaign','Add a passage and its source, or choose another campaign.')}</section>${alert('Draft evidence may be incomplete. The filter will defer a candidate when an essential passage, location or assessment is missing. Existing frozen cases keep their original copy when you edit a record.')}`;
}
function casesPage(embedded=false){const cases=records('baseline');return `${embedded?'':head('Preparation / repeatable inputs','Frozen cases','A case preserves its source set, candidate evidence, profile and rule version. Export neutral inputs so another analyst can work independently.',btn('Freeze a new case','freeze-case','','primary','lock'))}${cases.map(r=>{const b=r.data;return `<section class="panel"><div class="row between"><div><div class="eyebrow">${h(b.campaign)}</div><h2>${h(b.name)}</h2><div class="snapshot-label"><span>${b.candidates.length} candidate${b.candidates.length===1?'':'s'}</span><span>Profile ${h(b.profile.version)} / rules ${h(b.ruleset.version)}</span><span>${niceDate(b.created_at)}</span></div></div><div class="button-row">${btn('Neutral case JSON','export-case',`data-id="${h(b.id)}"`,'small','download')}${btn('Start analysis','new-run',`data-case="${h(b.id)}"`,'primary small','arrow')}</div></div><div class="spacer"></div>${snapshotDetails(b)}</section>`;}).join('')||empty('No frozen cases','Prepare source evidence, then freeze the inputs to start a repeatable analysis.')}`;}

function scenarioGuide(profile){const known=profile.assets.filter(a=>a.status==='confirmed');return `<details class="scenario-guide"><summary>What do we know about Zidane?</summary><p>This is a fictional project scenario. A scenario description does not establish a particular network, vendor, account or control system.</p><ul>${known.map(a=>`<li><strong>${h(a.name)}:</strong> ${h(a.description)}</li>`).join('')}</ul><p>Check the status and evidence for any other profile entry.</p></details>`;}
// Focused connection analysis stays a draft until explicitly applied and saved.
const connectionDrafts=new Map();
let activeConnection=null;
const connectionKey=(r,b,cid)=>r.id+'|'+b.fingerprint+'|'+cid;
function connectionAiHtml(d){
 const labels={'directly relevant':'Directly relevant','strongly analogous':'Strongly comparable','generally instructive':'Useful general lesson','background':'Background only'};
 return '<div class="connection-ai-result"><div class="row between"><strong>Suggested connection</strong><span class="small">'+h(labels[d.relevance])+' · '+h(d.relevance_confidence)+' confidence</span></div><div class="connection-evidence"><strong>What the report actually says</strong><p>'+h(d.reported_behavior)+'</p>'+(d.evidence_quote?'<blockquote>'+h(d.evidence_quote)+'</blockquote>':'<p class="small">No relevant supporting quotation identified.</p>')+'</div><h4>Why this could matter to Zidane</h4><p>'+h(d.connection_reason)+'</p><h4>Relevant company context</h4>'+(d.links.length?'<div class="connection-profile-list">'+d.links.map(a=>'<div><div class="row between"><strong>'+h(a.name)+'</strong>'+badge(a.status)+'</div><p>'+h(a.reason)+'</p>'+(a.basis?'<p class="small">Profile basis: '+h(a.basis)+'</p>':'')+'</div>').join('')+'</div>':'<p class="small">No specific supporting company detail identified.</p>')+
 (d.assumptions?'<h4>Assumptions — not confirmed</h4><p>'+h(d.assumptions)+'</p>':'')+'<h4>What remains unknown</h4><p>'+h(d.unknowns)+'</p><h4>Suggested defensive check</h4><p>'+h(d.next_check)+'</p><p class="small">Confidence rationale: '+h(d.confidence_reason)+'</p><div class="button-row">'+btn('Fill connection fields','apply-connection-ai','','primary','arrow')+'</div><p class="small">Review and edit the draft. Applying it preserves evidence verification and ATT&CK mappings, resets the company connection to Unknown, and clears any previous analyst decision for you to reconsider. Nothing is saved until you save the assessment.</p></div>';
}
function connectionAiPanel(record,b,c){
 const key=connectionKey(record,b,c.id),entry=connectionDrafts.get(key);
 return '<section class="ai-review-card connection-ai-panel" data-connection-ai data-run="'+h(record.id)+'" data-candidate="'+h(c.id)+'" data-fingerprint="'+h(b.fingerprint)+'"><h3>Analyze the connection to Zidane with AI</h3><p>Compare this finding with the saved company profile. Identify useful lessons, documented details and assumptions.</p><div class="button-row">'+btn(activeConnection?'Analyzing connection…':'Analyze connection with AI','generate-connection-ai',activeConnection?'disabled':'','primary','compass')+'</div><p class="small">Uses OpenAI project credits and the selected public or approved passage and company context. Suggestions are not verified company facts.</p><p class="small" data-connection-status role="status" aria-live="polite">'+h(entry?.status??'')+'</p><div data-connection-result>'+(entry?.draft?connectionAiHtml(entry.draft):'')+'</div></section>';
}
function refreshConnectionPanels(){
 for(const panel of document.querySelectorAll('[data-connection-ai]')){
  const record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id);
  if(b.fingerprint!==panel.dataset.fingerprint)continue;
  const entry=connectionDrafts.get(connectionKey(record,b,panel.dataset.candidate)),button=panel.querySelector('[data-action="generate-connection-ai"]');
  button.disabled=!!activeConnection;button.textContent=activeConnection?'Analyzing connection…':'Analyze connection with AI';
  panel.querySelector('[data-connection-status]').textContent=entry?.status??'';
  panel.querySelector('[data-connection-result]').innerHTML=entry?.draft?connectionAiHtml(entry.draft):'';
 }
}
async function generateConnectionAi(target){
 const panel=target.closest('[data-connection-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),candidate=b.candidates.find(c=>c.id===panel.dataset.candidate),form=panel.closest('form[data-form="assessment"]');
 if(!candidate||record.data.status!=='draft'||b.fingerprint!==panel.dataset.fingerprint||!form)throw Error('Choose a current draft passage.');
 if(activeConnection||activeDiscovery||websiteBusy||filterBusy||combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending)throw Error('Finish the current AI request first.');
 const evidenceStatus=form.querySelector('[name="evidence_status"]').value,baseline={campaign:b.campaign,profile:b.profile,sources:{[candidate.source_id]:b.sources[candidate.source_id]},candidates:[candidate]};
 const key=connectionKey(record,b,candidate.id),entry={status:'Comparing the original source with the saved Zidane profile…',draft:null,evidenceStatus};
 connectionDrafts.set(key,entry);activeConnection=entry;filterBusy=true;refreshConnectionPanels();
 try{
  const result=await discoveryRequest('/api/ai',{task:'connection',baseline,candidateId:candidate.id,evidenceStatus},55000);
  entry.draft=parseConnectionDraft(result.draft,baseline,candidate.id,evidenceStatus);
  entry.status='Draft ready. Check the source and company details before applying it.';
 }catch(error){entry.status=error?.name==='TimeoutError'?'The analysis timed out. Try again.':(error?.message||'Connection analysis failed. Try again.');}
 finally{activeConnection=null;filterBusy=false;refreshConnectionPanels();}
}
function applyConnectionAi(target){
 const panel=target.closest('[data-connection-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),form=panel.closest('form[data-form="assessment"]'),entry=connectionDrafts.get(connectionKey(record,b,panel.dataset.candidate));
 if(!entry?.draft||record.data.status!=='draft'||b.fingerprint!==panel.dataset.fingerprint||!form||form.querySelector('[name="candidate_id"]').value!==panel.dataset.candidate)throw Error('The case changed. Analyze the connection again.');
 if(form.querySelector('[name="evidence_status"]').value!==entry.evidenceStatus)throw Error('The evidence verification status changed. Generate a fresh connection draft.');
 if(!window.confirm('Fill the connection and relevance-confidence fields with this AI draft? Your source verification, attack mappings and impact fields will stay unchanged. Recheck the connection status and final decision before saving.'))return;
 const d=entry.draft,values={connection_reason:d.connection_reason,relevance:d.relevance,assumptions:d.assumptions,unknowns:d.unknowns,relevance_level:d.relevance_confidence,relevance_confidence_reason:d.confidence_reason,connection_status:'unknown'};
 for(const [key,value] of Object.entries(values)){const input=form.querySelector('[name="'+key+'"]');if(input)input.value=value;}
 for(const input of form.querySelectorAll('[name="profile_asset_ids"]'))input.checked=d.profile_asset_ids.includes(input.value);
 form.querySelector('[name="essential_unknowns"]').checked=true;
 const decision=form.querySelector('[name="analyst_decision"]'),reason=form.querySelector('[name="decision_reason"]');if(decision)decision.value='';if(reason)reason.value='';
 const notes=form.querySelector('[name="notes"]');if(notes&&!notes.value.includes('AI-assisted connection draft'))notes.value=[notes.value,'AI-assisted connection draft; verify company profile links, assumptions and relevance independently.'].filter(Boolean).join('\n');
 dirty=true;updateStorageStatus();showAssessmentStep(form,1);notify('Connection fields filled for your review. Source verification and techniques are unchanged.');
}
function assessmentForm(record,b,c) {
 const a=C.mergedAssessment(record.data.assessments[c.id]),assets=b.profile.assets;
 const evidenceChoices=[['unchecked','Not checked'],['supports','Yes — fully supports the summary'],['unclear','Partly / unclear — check the source context'],['unsupported','No — the summary is unsupported']];
 const connectionChoices=[['unknown','Unknown — need more information'],['established','Established — documented at Zidane'],['analogous','Analogous — a similar documented path'],['none','None — documented no relevant connection']];
 const relevanceChoices=[['directly relevant','Directly relevant'],['strongly analogous','Strongly comparable'],['generally instructive','Useful general lesson'],['background','Background only']];
 const example=VOLT_EXAMPLE.findings.find(f=>f.id===c.id);
 return `<form data-form="assessment">${hidden('run_id',record.id)}${hidden('revision',record.revision)}${hidden('candidate_id',c.id)}
 <div class="assessment-intro"><h2>Review this finding</h2><p>Check the source, connect it to Zidane, then decide what to keep.</p></div>${scenarioGuide(b.profile)}
 <section class="form-section"><div class="form-section-title"><h3>Does the evidence support the finding?</h3></div><div data-evidence-comparison-slot></div>${select('evidence_status','3. Does the original source passage support this summary?',evidenceChoices,a.evidence_status,'','Compare the observation (summary) with the quotation above.')}${field('evidence_reason','Why?',a.evidence_reason,{rows:2,placeholder:'Explain what the quotation supports or leaves unclear.'})}${field('required_access','What access was needed?',a.required_access,{rows:2,placeholder:'Account, device or system access; say unknown if the report does not specify.'})}
 ${attackAiPanel(record,b,c.id)}
 <details class="assessment-extra misp-guide" ${a.misp_type||a.misp_value?'open':''}><summary>MISP attribute <span>Optional</span></summary><div class="details-content"><p class="help">In MISP, an event groups related intelligence; an attribute records one typed value, such as a domain, IP address or file hash. If this source provides a relevant value, record it here and verify it against the report. The report link itself is not an indicator.</p><div class="form-grid">${select('misp_type','Attribute type',[['','No attribute'],['domain','Domain'],['ip-src','Source IP'],['ip-dst','Destination IP'],['url','URL'],['sha256','SHA-256 file hash'],['filename','Filename'],['text','Other text']],a.misp_type)}${field('misp_value','Attribute value',a.misp_value,{placeholder:'Copy the exact value from the source',help:'Optional. Enter a type and value together. A format check does not verify the source.'})}</div><p class="help">A reviewed, retained value is exported under “External analysis” and is not marked for detection. The download is prepared locally; this app is not connected to a MISP server. <a href="https://www.circl.lu/doc/misp/categories-and-types/" target="_blank" rel="noopener noreferrer">MISP categories and types</a></p></div></details></section>
 <section class="form-section"><div class="form-section-title"><h3>Could it matter to Zidane?</h3></div><p class="section-guidance">Compare the reported behavior with the saved Zidane profile. Mark unconfirmed connections as Unknown.</p>${connectionAiPanel(record,b,c)}<details class="connection-example"><summary>How do I find a connection?</summary><p>Example: a report describes stolen accounts. Zidane's scenario describes supplier and maintenance dependencies. If a supplier uses an account for support, misuse could matter; whether that account exists is unknown. Ask who has access and what they can reach.</p><p>This is a possible connection, not proof that Zidane uses those accounts or was attacked.</p></details><div class="form-grid">${select('connection_status','Connection to Zidane',connectionChoices,a.connection_status,'','Unknown: not enough company information. Established: documented at Zidane. Analogous: a comparable documented path. None: the profile supports no relevant connection.')}${select('relevance','Relevance to Zidane',relevanceChoices,a.relevance,'','Directly relevant: clear connection to Zidane. Strongly comparable: similar technology or dependencies. General lesson: useful behavior without a confirmed Zidane connection. Background: little practical relevance. Relevance and confidence are separate.')}</div>${field('connection_reason','Why could this matter to Zidane?',a.connection_reason,{rows:3,placeholder:'Name a relevant company detail or explain what is missing.'})}${field('zidane_pathway','Possible connection to a Zidane function',a.zidane_pathway,{rows:2,placeholder:'Describe the defensive relevance. Label any unconfirmed connection as hypothetical.'})}<div class="form-grid">${field('targetable_function','What function could be affected?',a.targetable_function,{rows:2,placeholder:'A relevant function, such as maintenance or communications.'})}${field('consequence','Potential impact',a.consequence,{rows:2,placeholder:'What could happen if the connection exists?'})}</div>${field('next_step','What should Zidane check or do?',a.next_step,{rows:2,placeholder:'A defensive check or question supported by the evidence.'})}${field('solution_specifics','Specific follow-up (optional)',a.solution_specifics,{rows:2,placeholder:'Who should check what, and how should the result be confirmed?'})}
 <details class="assessment-extra" ${a.profile_asset_ids.length?'open':''}><summary>Supporting company details <span>Needed for Retain</span></summary><div class="details-content"><p class="help">Confirmed means described by the case’s project evidence; an assumption is not verified. ${b.ruleset.allow_instructive_retention?'For a general lesson, an assumption can be used if you explain it and the remaining unknowns. Higher tiers require a documented connection.':'This older case requires confirmed supporting details for retention.'}</p><fieldset class="checks" aria-label="Supporting profile entries">${assets.map(p=>`<label class="check"><input type="checkbox" name="profile_asset_ids" value="${h(p.id)}" ${a.profile_asset_ids.includes(p.id)?'checked':''}><span>${h(p.name)}${badge(p.status)}</span></label>`).join('')}</fieldset></div></details>
 <details class="assessment-extra" ${a.defensive_requirement||a.intelligence_requirement?'open':''}><summary>Action or intelligence requirement <span>${b.ruleset.require_translation_fields?'Needed to retain a finding':'Optional'}</span></summary><div class="details-content"><p class="help">A defensive requirement is a protection or monitoring capability to evaluate. An intelligence requirement is information the client should obtain to make a better decision.</p>${field('defensive_requirement','Defensive requirement',a.defensive_requirement,{rows:2,placeholder:'For example: review monitoring of a confirmed access path.'})}${field('intelligence_requirement','Intelligence requirement',a.intelligence_requirement,{rows:2,placeholder:'For example: determine whether the relevant access path exists.'})}</div></details></section>
 <section class="form-section"><div class="form-section-title"><h3>How certain are you?</h3></div><p class="section-guidance">You can be confident about what the report says but less confident that it applies to Zidane.</p><div class="form-grid"><div>${select('evidence_level','Confidence in the source',C.CONFIDENCE,a.evidence_confidence.level,'','How well do the passage and its context support the observation?')}${field('evidence_confidence_reason','Why this confidence?',a.evidence_confidence.reason,{rows:3,placeholder:'Explain the strength or limits of the source evidence.'})}</div><div>${select('relevance_level','Confidence in Zidane relevance',C.CONFIDENCE,a.relevance_confidence.level,'','How well do confirmed company details support the proposed connection?')}${field('relevance_confidence_reason','Why this confidence?',a.relevance_confidence.reason,{rows:3,placeholder:'Explain what is confirmed or missing about Zidane.'})}</div></div>${field('assumptions','Assumptions',a.assumptions,{rows:2,placeholder:'For example: a remote support system may exist, but is unconfirmed.',help:'An assumption is something you are considering without project evidence confirming it.'})}${field('unknowns','What is still unknown?',a.unknowns,{rows:2,placeholder:'For example: does Zidane use this kind of access?',help:'List unanswered questions that would affect the decision.'})}${check('essential_unknowns','An essential source or company detail is still unknown',a.essential_unknowns)}<p class="help check-help">Leave this checked when a missing fact is necessary to establish the finding.</p></section>
 <details class="assessment-extra" ${example||a.attack_ids.length?'open':''}><summary>Choose ATT&CK techniques manually <span>Optional</span></summary><div class="details-content"><p class="help">ATT&CK describes adversary behavior. Check a technique against the passage before recording it. ${example?`For this excerpt, the advisory uses <a href="${h(example.techniqueUrl)}" target="_blank" rel="noopener noreferrer">${h(example.technique)} — ${h(example.techniqueName)}</a>.`:'<a href="https://attack.mitre.org/techniques/enterprise/" target="_blank" rel="noopener noreferrer">Browse ATT&CK techniques</a>.'}</p>${field('tags','Custom categories or tags',a.tags.join(', '),{placeholder:'Comma separated'})}${inlineAttackPicker(a)}${field('notes','Analyst notes',a.notes,{rows:3})}</div></details><div class="decision-guide"><strong>Choose what to do with this finding</strong><p><b>Retain:</b> keep supported, useful intelligence. <b>Defer:</b> more information is needed. <b>Exclude:</b> unsupported or not useful. Retention must meet the saved case guidelines.</p></div>${b.ruleset.analyst_decides?`<section class="analyst-choice"><h3>Your decision</h3><p class="help">Choose the outcome and explain it. The rule suggestion remains visible after saving. A general lesson can be retained while its unconfirmed pathway is labelled.</p>${select('analyst_decision','Decision',[['','Choose a decision'],['retain','Retain'],['defer','Defer'],['exclude','Exclude']],a.analyst_decision)}${field('decision_reason','Why did you choose it?',a.decision_reason,{rows:3,placeholder:'Explain the evidence, relevance and any limitations.'})}</section>`:''}${formFooter('Save assessment',b.ruleset.analyst_decides?'Your decision and the rule suggestion are saved separately.':'The filter will explain its decision and any missing details.')}</form>`;
}
function assistantPanel(b,c,run) {
 const result=assistantState.result;
 const visible=result?.runId===run.id&&result.section==='evidence'&&(result.scope==='case'||result.candidateId===c.id);
 const activity=assistantState.activity;
 const relevant=activity?.runId===run.id&&activity.section==='evidence'&&(activity.scope==='case'||activity.candidateId===c.id);
 const status=relevant?assistantState.status:(assistantState.pending?'An analysis is running in another passage.':'');
 return `<details class="assistant-panel" data-run="${h(run.id)}" data-candidate="${h(c.id)}" ${(assistantState.pending&&relevant)||visible?'open':''}>
  <summary class="assistant-heading"><span><strong>Ask a follow-up question</strong><small>Optional · does not fill or save the form</small></span></summary><div class="assistant-body">
  <p class="assistant-intro">Ask about this passage or the whole frozen case. The answer is a draft to check against the source; it will not change your assessment.</p>
  <form data-form="assistant"><div class="form-grid">${select('assistant-scope','Evidence to use',[['passage','Selected passage'],['case','All passages in this case']],'passage')}${select('assistant-model','AI engine',assistantModels,'cloud')}</div>
  ${field('assistant-question','Your question','',{rows:3,required:true,placeholder:'For example: What could this behavior mean for Zidane, and what information is missing?'})}
  <p class="assistant-note">OpenAI uses project API credits and receives selected passages and case context. Only use public or approved evidence. Choose on-device AI for browser-only processing (WebGPU required).</p>
  <div class="assistant-actions"><button type="submit" class="btn primary" ${assistantState.pending?'disabled':''}>${icon('compass')}Analyze evidence</button><span id="assistant-status" role="status" aria-live="polite">${h(status)}</span></div></form>
  <div id="assistant-result" class="assistant-result" ${visible?'':'hidden'}><div class="assistant-result-head"><strong>AI draft</strong><span id="assistant-result-meta">${visible?h(`${result.modelLabel} · ${result.ids.join(', ')}`):''}</span></div><p id="assistant-output">${visible?h(result.answer):''}</p><p class="assistant-note">Check every claim and source before using it. This draft is kept only for this browser session.</p>${btn('Copy draft','copy-assistant',`id="assistant-copy" ${visible?'':'disabled'}`,'small')}${btn('Download draft','download-assistant',`id="assistant-download" ${visible?'':'disabled'}`,'small','download')}</div>
 </div></details>`;
}



const TACTIC_EXPLANATIONS={
 'reconnaissance':'Learn about the target','resource-development':'Prepare tools and infrastructure',
 'initial-access':'Gain entry to a system','execution':'Run commands or malicious code',
 'persistence':'Keep access over time','privilege-escalation':'Gain higher permissions',
 'defense-evasion':'Avoid being detected','stealth':'Hide attacker activity',
 'defense-impairment':'Disrupt security controls',
 'credential-access':'Steal or obtain credentials','discovery':'Find accounts and systems',
 'lateral-movement':'Move between systems','collection':'Gather useful information',
 'command-and-control':'Communicate with compromised systems',
 'exfiltration':'Take data out','impact':'Disrupt or damage operations',
 'inhibit-response-function':'Prevent operators or safety systems from responding',
 'impair-process-control':'Interfere with industrial processes',
 'initial-access':'Get into a system or network'
};
const tacticLabel=t=>t.name+' — '+(TACTIC_EXPLANATIONS[t.shortname]||t.description?.slice(0,90)||'Attacker objective');
let attackLoading=new Map(),attackLoadError='';
function refreshCaseAttackPicker(){
 const node=app.querySelector('[data-case-attack-picker]');if(!node||!ui.runId||ui.page!=='analysis'||ui.analysisTab!=='attack')return false;
 const r=repo().get('run',ui.runId);if(r.data.status==='complete')return false;
 const passage=node.querySelector('[name="attack-passage"]')?.value,support=node.querySelector('[name="attack-support"]')?.value;
 node.outerHTML=attackPicker(data('baseline',r.data.baseline_id),r.data,r.revision);
 const current=app.querySelector('[data-case-attack-picker]');
 if(passage&&current?.querySelector('[name="attack-passage"]'))current.querySelector('[name="attack-passage"]').value=passage;
 if(support&&current?.querySelector('[name="attack-support"]'))current.querySelector('[name="attack-support"]').value=support;
 return true;
}
function ensureAttackCatalog(){
 const domain=ui.attackDomain;
 if(getAttackCatalog(domain)||attackLoading.has(domain)||attackLoadError)return;
 const promise=loadAttackCatalog(domain);attackLoading.set(domain,promise);
 promise.then(()=>{if(ui.attackDomain===domain)attackLoadError='';}).catch(e=>{if(ui.attackDomain===domain)attackLoadError=e.message||'Unable to load the official MITRE ATT&CK catalog.';}).finally(()=>{attackLoading.delete(domain);if(ui.attackDomain===domain&&isAttackView()&&!ui.modal){if(!refreshCaseAttackPicker()&&!dirty)render();}});
}
function attackChoices(form){
 const catalog=getAttackCatalog(ui.attackDomain);
 if(!catalog)return;
 const tactic=form.querySelector('[name="attack-tactic"]')?.value??'all';
 const search=form.querySelector('[name="attack-search"]')?.value??'';
 const techniques=listTacticTechniques(catalog,tactic,search);
 const picker=form.querySelector('[name="attack-technique"]');
 if(!picker)return;
 const selected=picker.value;
 picker.innerHTML=techniques.length?techniques.map(t=>option(t.id,`${t.name} (${t.id})${t.subtechnique?' · sub-technique':''}`,selected)).join(''):'<option value="">No matching techniques — try another category or search</option>';
 if(form.dataset.form==='attack-add'){picker.insertAdjacentHTML('afterbegin',option('','Choose a technique…',selected));if(!techniques.some(t=>t.id===selected))picker.value='';}else if(!techniques.some(t=>t.id===selected))picker.selectedIndex=0;
 const description=form.querySelector('#attack-technique-description'),link=form.querySelector('#attack-technique-link'),count=form.querySelector('#attack-result-count');
 const technique=techniqueById(catalog,picker.value);
 if(description)description.textContent=technique?.description||'Choose a technique to see its official description.';
 if(link){link.hidden=!technique;link.href=technique?.url||'https://attack.mitre.org/';}
 if(count)count.textContent=`${techniques.length} matching techniques · ${catalog.techniques.length} available in ${ATTACK_DOMAINS.find(d=>d.id===ui.attackDomain)?.label.split(' — ')[0]??'this domain'}`;
}
// AI mappings are session drafts until the analyst explicitly accepts one.
const attackAiDrafts=new Map(),attackAiScans=new Map();
let activeAttackScan=null;
const attackScanKey=(record,b)=>record.id+'|'+b.fingerprint;
const attackDraftKey=(record,b,cid)=>attackScanKey(record,b)+'|'+cid;
const attackDomainName=id=>({'enterprise-attack':'Enterprise','ics-attack':'Industrial control systems','mobile-attack':'Mobile'}[id]??id);
function attackAiRows(record,b,candidateId,form=null){
 const candidates=candidateId?b.candidates.filter(c=>c.id===candidateId):b.candidates;
 return candidates.map(c=>{
  const entry=attackAiDrafts.get(attackDraftKey(record,b,c.id));if(!entry)return '';
  const existing=form&&form.querySelector('[name="candidate_id"]')?.value===c.id?splitList(form.querySelector('[name="attack_ids"]')?.value):record.data.assessments[c.id]?.attack_ids??[];
  const heading=candidateId?'':'<h4>'+h(c.title)+'</h4>';
  const rows=entry.items.filter(t=>candidateId||!existing.includes(t.id)).map(t=>'<article class="ai-technique-suggestion"><div class="ai-technique-head"><div><strong>'+h(t.id+' · '+t.name)+'</strong><p class="small">'+h(attackDomainName(t.domain))+' · ID checked in MITRE v'+h(t.version)+'</p></div>'+btn(existing.includes(t.id)?'Added':'Add technique','accept-ai-technique','data-id="'+h(t.id)+'" data-candidate="'+h(c.id)+'" data-domain="'+h(t.domain)+'" '+(existing.includes(t.id)||activeAttackScan?'disabled':''),'small primary','plus')+'</div><div class="ai-technique-evidence"><span class="evidence-label">Supporting words from this passage</span><blockquote>'+h(t.evidence_quote)+'</blockquote></div><p><strong>Why this may fit:</strong> '+h(t.reason)+'</p><details><summary>Official MITRE definition</summary><p>'+h(t.definition||'Read the official technique for its definition.')+'</p><a href="'+h(t.url)+'" target="_blank" rel="noopener noreferrer">Read '+h(t.id)+' on MITRE ↗</a></details></article>').join('');
  if(!candidateId&&!rows&&!entry.unavailable)return '';
  return '<div class="ai-technique-group">'+heading+(rows||'<p class="small">No catalog-validated suggestions for this passage. That does not prove no technique occurred.</p>')+(entry.unavailable?'<p class="small">The catalog was unavailable for '+entry.unavailable+' proposed mapping(s). Retry or choose a technique manually.</p>':'')+'</div>';
 }).join('');
}
function attackAiPanel(record,b,candidateId=null){
 if(!b.candidates.length)return '';
 const scan=attackAiScans.get(attackScanKey(record,b)),pending=!!activeAttackScan;
 const fixed=candidateId?' data-candidate="'+h(candidateId)+'"':'';
 return '<section class="ai-review-card ai-technique-panel '+(candidateId?'':'case-technique-search')+'" data-attack-ai data-run="'+h(record.id)+'" data-fingerprint="'+h(b.fingerprint)+'"'+fixed+'><h3>Find techniques with AI</h3><p>Search saved evidence for reported techniques. Review each suggestion before adding it.</p>'+
 '<div class="button-row">'+btn(pending?'Checking evidence…':'Find techniques with AI','find-ai-techniques',pending?'disabled':'','primary','compass')+'</div>'+(candidateId?'':'<details class="attack-search-options"><summary>Choose specific evidence (optional)</summary>'+select('ai-attack-scope','Evidence to check',[['all','All saved passages ('+b.candidates.length+')'],...b.candidates.map(c=>[c.id,c.title])],'all')+'</details>')+'<p class="small">AI suggestions are checked against the MITRE catalog. You decide whether the source supports them.</p><p class="small" data-attack-ai-status role="status" aria-live="polite">'+h(scan?.status??'')+'</p><div data-attack-ai-results>'+attackAiRows(record,b,candidateId)+'</div></section>';
}
function refreshAttackAiPanels(){
 for(const panel of document.querySelectorAll('[data-attack-ai]')){
  try{
   const record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id);
   if(b.fingerprint!==panel.dataset.fingerprint||record.data.status!=='draft')continue;
   const scan=attackAiScans.get(attackScanKey(record,b)),button=panel.querySelector('[data-action="find-ai-techniques"]');
   button.disabled=!!activeAttackScan;button.textContent=activeAttackScan?'Checking evidence…':'Find techniques with AI';
   panel.querySelector('[data-attack-ai-status]').textContent=scan?.status??'';
   panel.querySelector('[data-attack-ai-results]').innerHTML=attackAiRows(record,b,panel.dataset.candidate||null,panel.closest('form[data-form="assessment"]'));
  }catch{}
 }
}
async function generateAttackAi(target){
 const panel=target.closest('[data-attack-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id);
 if(record.data.status!=='draft'||b.fingerprint!==panel.dataset.fingerprint)throw Error('Choose the current draft case before finding techniques.');
 if(activeAttackScan||websiteBusy||filterBusy||combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending)throw Error('Finish the current AI request first.');
 const scope=panel.dataset.candidate||panel.querySelector('[name="ai-attack-scope"]')?.value||'all';
 const candidates=scope==='all'?b.candidates:b.candidates.filter(c=>c.id===scope);
 const {batches,skipped}=mappingBatches(candidates);
 if(!batches.length)throw Error('No selected passage contains enough original source text. Add or shorten the evidence first.');
 const total=batches.reduce((n,x)=>n+x.length,0),scan={status:'Preparing selected source evidence…'},key=attackScanKey(record,b);
 attackAiScans.set(key,scan);activeAttackScan=scan;filterBusy=true;let checked=0,found=0,discarded=0,unavailable=0;
 const update=message=>{scan.status=message;refreshAttackAiPanels();};
 const current=()=>panel.isConnected&&ui.page==='analysis'&&ui.runId===record.id;
 try{
  for(const batch of batches){
   if(!current())break;
   update('Checking '+(checked+1)+'–'+(checked+batch.length)+' of '+total+' source passages…');
   const result=await discoveryRequest('/api/ai',{task:'techniques',passages:batch},55000);
   const parsed=parseTechniqueDraft(result.draft,batch);
   update('Checking suggested technique IDs against the official MITRE catalog…');
   const validated=await verifyTechniqueSuggestions(parsed.suggestions,loadAttackCatalog);
   for(const p of batch){
    attackAiDrafts.set(attackDraftKey(record,b,p.id),{items:validated.verified.filter(t=>t.passage_id===p.id),unavailable:validated.unavailable.filter(t=>t.passage_id===p.id).length});
   }
   checked+=batch.length;found+=validated.verified.length;
   unavailable+=validated.unavailable.length;
   discarded+=parsed.rejected+validated.invalid.length+(Number.isInteger(result.draft?.rejected)&&result.draft.rejected>=0?result.draft.rejected:0);
  }
  update('Checked '+checked+' of '+total+' passages. '+found+' catalog-validated suggestion(s), including any already saved.'+(skipped.length?' '+skipped.length+' passage(s) skipped because the original quotation was missing or too long.':'')+(discarded?' '+discarded+' unsupported or invalid suggestion(s) filtered out.':'')+(unavailable?' '+unavailable+' mapping(s) could not be catalog-checked; retry when MITRE is available.':'')+' Review and add the ones you agree with.');
 }catch(error){
  update('Checked '+checked+' of '+total+' passages. '+(error?.message||'AI technique search failed.')+' Previously completed suggestions are still available. Retry or choose a technique manually.');
 }finally{activeAttackScan=null;filterBusy=false;refreshAttackAiPanels();}
}
async function acceptAttackAi(target){
 const panel=target.closest('[data-attack-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),cid=target.dataset.candidate;
 if(record.data.status!=='draft'||b.fingerprint!==panel.dataset.fingerprint)throw Error('The case changed. Find fresh suggestions before adding one.');
 const c=b.candidates.find(x=>x.id===cid);
 const row=attackAiDrafts.get(attackDraftKey(record,b,cid))?.items.find(t=>t.id===target.dataset.id&&t.domain===target.dataset.domain);
 if(!c||!row||!c.quote.includes(row.evidence_quote)||!techniqueById(getAttackCatalog(row.domain),row.id))throw Error('That suggestion is no longer valid. Find techniques again.');
 const form=panel.closest('form[data-form="assessment"]');
 if(form){
  if(form.querySelector('[name="candidate_id"]').value!==cid)throw Error('Choose the same source passage before adding this technique.');
  const idsField=form.querySelector('[name="attack_ids"]'),notes=form.querySelector('[name="notes"]'),ids=splitList(idsField.value);
  if(ids.includes(row.id))return;
  ids.push(row.id);idsField.value=ids.join(', ');notes.value=[notes.value,techniqueNote(row)].filter(Boolean).join('\n');
  const selected=form.querySelector('[data-inline-attack-selected]');if(selected)selected.innerHTML=inlineAttackSelected(ids,notes.value);
  dirty=true;updateStorageStatus();refreshAttackAiPanels();notify('Technique added to the draft. Save your assessment to keep it.');
 }else{
  const summaryDraft=captureAttackSummaryDraft();
  if(!summaryDraft&&!allowLeave())return;
  await commit(r=>{
   const current=r.get('run',record.id),currentBaseline=r.get('baseline',current.data.baseline_id).data;
   if(currentBaseline.fingerprint!==b.fingerprint)throw Error('The case changed. Find fresh suggestions.');
   const a=C.mergedAssessment(current.data.assessments[cid]);
   if(a.attack_ids.includes(row.id))throw Error('This technique is already recorded for this passage.');
   a.attack_ids=[...a.attack_ids,row.id];a.notes=[a.notes,techniqueNote(row)].filter(Boolean).join('\n');
   return C.saveAssessment(r,current.id,cid,a,actor,current.revision);
  },'AI-suggested technique added. Review the methods summary before sharing.');
  restoreAttackSummaryDraft(summaryDraft);
 }
}
function inlineAttackPicker(a){
 return '<div data-inline-attack class="attack-picker">'+hidden('attack_ids',a.attack_ids.join(', '))+'<h4>Choose ATT&CK techniques</h4><p class="help">Choose an environment, attacker goal and technique. Only select techniques supported by this passage.</p>'+select('inline-attack-domain','1. Environment',ATTACK_DOMAINS.map(d=>[d.id,d.label]),ui.attackDomain)+select('inline-attack-category','2. Attacker goal / category',[['all','All categories']],'all','disabled')+field('inline-attack-search','Search (optional)','',{placeholder:'Technique name or ID',disabled:true})+select('inline-attack-technique','3. Technique / sub-technique',[['','Load the catalog to choose…']],'','disabled')+'<p class="small" data-inline-attack-status role="status">Load the official MITRE ATT&CK catalog.</p><div class="button-row">'+btn('Load technique catalog','inline-attack-load','','small','refresh')+'</div><p class="help" data-inline-attack-description></p><a data-inline-attack-link href="https://attack.mitre.org/" target="_blank" rel="noopener noreferrer" hidden>Read official MITRE technique</a>'+field('inline-attack-support','Why does this passage support the technique?','',{rows:2,placeholder:'Explain the supporting evidence.'})+'<div class="button-row">'+btn('Add technique','inline-attack-add','','small','plus')+'</div><div data-inline-attack-selected>'+inlineAttackSelected(a.attack_ids,a.notes)+'</div><p class="help">Selected techniques are included when you save the assessment and appear in Your report.</p></div>';
}

function inlineAttackSelected(ids,notes){
 return ids.length?'<p><strong>Selected techniques ('+ids.length+')</strong></p>'+ids.map(id=>{
  const marker=(notes||'').split('\n').find(line=>line.startsWith('ATT&CK '+id+':'));
  return '<div class="row between"><span>'+h(marker?.slice(('ATT&CK '+id+': ').length).split(' — ')[0]||'Recorded technique')+' · '+h(id)+'</span>'+btn('Remove','inline-attack-remove','data-id="'+h(id)+'"','small')+'</div>';
 }).join(''):'<p class="small">No techniques selected yet.</p>';
}

function inlineAttackChoices(panel){
 const domain=panel.querySelector('[name="inline-attack-domain"]').value,category=panel.querySelector('[name="inline-attack-category"]').value,search=panel.querySelector('[name="inline-attack-search"]').value;
 const picker=panel.querySelector('[name="inline-attack-technique"]'),catalog=getAttackCatalog(domain);
 if(!catalog)return;
 const selected=picker.value,techniques=listTacticTechniques(catalog,category,search);
 picker.innerHTML=option('',techniques.length?'Choose a technique…':'No matching techniques',selected)+techniques.map(t=>option(t.id,t.name+' ('+t.id+')'+(t.subtechnique?' · sub-technique':''),selected)).join('');
 if(!techniques.some(t=>t.id===selected))picker.value='';
 const technique=techniqueById(catalog,picker.value);
 panel.querySelector('[data-inline-attack-description]').textContent=technique?.description||'Choose a technique to see its official description.';
 const link=panel.querySelector('[data-inline-attack-link]');link.hidden=!technique;link.href=technique?.url||'https://attack.mitre.org/';
 panel.querySelector('[data-inline-attack-status]').textContent=techniques.length+' matching techniques · '+catalog.techniques.length+' in this environment';
}

async function loadInlineAttack(panel){
 const domain=panel.querySelector('[name="inline-attack-domain"]').value;
 const category=panel.querySelector('[name="inline-attack-category"]'),picker=panel.querySelector('[name="inline-attack-technique"]'),search=panel.querySelector('[name="inline-attack-search"]'),status=panel.querySelector('[data-inline-attack-status]'),load=panel.querySelector('[data-action="inline-attack-load"]');
 category.disabled=picker.disabled=search.disabled=true;
 category.innerHTML=option('all','All categories','all');picker.innerHTML=option('','Loading catalog…','');
 search.value='';panel.querySelector('[data-inline-attack-description]').textContent='';panel.querySelector('[data-inline-attack-link]').hidden=true;
 status.textContent='Loading official MITRE ATT&CK categories and techniques…';load.disabled=true;
 try{
  const catalog=await loadAttackCatalog(domain);
  if(!panel.isConnected||panel.querySelector('[name="inline-attack-domain"]').value!==domain)return;
  category.innerHTML=option('all','All categories','all')+catalog.tactics.map(t=>option(t.id,tacticLabel(t),'all')).join('');
  category.disabled=picker.disabled=search.disabled=false;load.hidden=true;inlineAttackChoices(panel);
 }catch(error){
  if(!panel.isConnected||panel.querySelector('[name="inline-attack-domain"]').value!==domain)return;
  status.textContent=error.message||'Could not load the official catalog. Try again.';
  picker.innerHTML=option('','Catalog unavailable','');load.hidden=false;load.textContent='Retry catalog download';
 }finally{if(panel.isConnected&&panel.querySelector('[name="inline-attack-domain"]').value===domain)load.disabled=false;}
}

function updateInlineAttack(panel,action,id){
 const form=panel.closest('form[data-form="assessment"]'),idsField=form.querySelector('[name="attack_ids"]'),notes=form.querySelector('[name="notes"]');
 let ids=splitList(idsField.value);
 if(action==='inline-attack-add'){
  const domain=panel.querySelector('[name="inline-attack-domain"]').value,category=panel.querySelector('[name="inline-attack-category"]').value,catalog=getAttackCatalog(domain);
  const technique=catalog?techniqueById(catalog,panel.querySelector('[name="inline-attack-technique"]').value):null,tactic=catalog?.tactics.find(t=>t.id===category),support=panel.querySelector('[name="inline-attack-support"]');
  if(!technique||(tactic&&!technique.tactics.includes(tactic.shortname))||!support.value.trim()||support.value.trim().length>1800){notify('Choose a technique and explain the supporting passage (up to 1,800 characters).',true);return;}
  if(ids.includes(technique.id)){notify('That technique is already selected for this passage.',true);return;}
  ids.push(technique.id);
  notes.value=[notes.value,'ATT&CK '+technique.id+': '+technique.name+' ['+domain+'] — '+support.value.trim().replace(/\s*\n\s*/g,' ')].filter(Boolean).join('\n');
  support.value='';panel.querySelector('[name="inline-attack-technique"]').value='';inlineAttackChoices(panel);
 }else{
  ids=ids.filter(x=>x!==id);notes.value=notes.value.split('\n').filter(line=>!line.startsWith('ATT&CK '+id+':')).join('\n');
 }
 idsField.value=ids.join(', ');panel.querySelector('[data-inline-attack-selected]').innerHTML=inlineAttackSelected(ids,notes.value);dirty=true;updateStorageStatus();refreshAttackAiPanels();
}

// Mapping edits never erase an unsaved methods answer.
function captureAttackSummaryDraft(){
 if(ui.page!=='analysis'||ui.analysisTab!=='attack')return null;
 const q=document.querySelector('form[data-form="summary"] [name="q3"]');
 return q?.dataset.edited==='true'?{runId:ui.runId,text:q.value}:null;
}
function restoreAttackSummaryDraft(draft){
 if(!draft||ui.page!=='analysis'||ui.analysisTab!=='attack'||ui.runId!==draft.runId)return;
 const q=document.querySelector('form[data-form="summary"] [name="q3"]');
 if(q){q.value=draft.text;q.dataset.edited='true';dirty=true;updateStorageStatus();}
}
function attackPicker(b,run,revision){
 if(!b.candidates.length)return '<section class="panel"><h3>Choose an attacker technique</h3><p>Add a source passage under Evidence before choosing a technique. Each mapping must point to a passage.</p></section>';
 const domain=ui.attackDomain,catalog=getAttackCatalog(domain);
 const domainField=select('attack-domain','ATT&CK catalog',ATTACK_DOMAINS.map(d=>[d.id,d.label]),domain);
 if(!catalog){
  return `<section class="panel attack-picker" data-case-attack-picker><h3>Find ATT&CK techniques</h3><p>Browse MITRE's complete official v${ATTACK_VERSION} technique catalog, including sub-techniques.</p>${domainField}
   <p role="status">${h(attackLoadError||'Loading all available tactics and techniques from MITRE… The first download may be large.')}</p>
   ${attackLoadError?btn('Retry loading catalog','retry-attack','','primary'):'<p class="small">After the first download, a compact catalog is cached in this browser when storage allows.</p>'}
   <p class="small">Source: <a href="https://github.com/mitre-attack/attack-stix-data" target="_blank" rel="noopener noreferrer">MITRE ATT&CK official dataset</a>.</p></section>`;
 }
 const tactic=ui.attackTactic&&catalog.tactics.some(t=>t.id===ui.attackTactic)?ui.attackTactic:'all';
 const visible=listTacticTechniques(catalog,tactic,'');
 return `<section class="panel attack-picker" data-case-attack-picker><h3>Find and add an ATT&CK technique</h3>
 <p class="small">Choose the type of environment, then what the attacker was trying to achieve. Search any of the ${catalog.techniques.length} official techniques and sub-techniques in this catalog. ATT&CK categories describe attacker behavior—not a claim about Zidane.</p>
 <form data-form="attack-add">${hidden('run_id',run.id)}${hidden('revision',revision)}
 ${domainField}
 ${select('attack-tactic','1. Attacker goal / category',[['all','All categories'],...catalog.tactics.map(t=>[t.id,tacticLabel(t)])],tactic,'','Tactics group techniques by the objective an attacker was trying to achieve.')}
 ${field('attack-search','2. Search techniques (optional)','',{placeholder:'Search by technique name, code or description'})}
 ${select('attack-technique','3. Select a technique',[['','Choose a technique…'],...visible.map(t=>[t.id,`${t.name} (${t.id})${t.subtechnique?' · sub-technique':''}`])],'','required')}
 <p id="attack-result-count" class="small">${visible.length} matching techniques · ${catalog.techniques.length} total in this catalog</p>
 <div class="attack-description"><p id="attack-technique-description">Choose a technique to read its description.</p><a id="attack-technique-link" target="_blank" rel="noopener noreferrer" href="https://attack.mitre.org/" hidden>Read official MITRE technique</a></div>
 ${select('attack-passage','4. Which report passage supports it?',b.candidates.map(c=>[c.id,c.title]),b.candidates.some(c=>c.id===ui.candidateId)?ui.candidateId:b.candidates[0].id)}
 ${field('attack-support','5. How does that passage support this technique?','',{rows:3,required:true,placeholder:'Quote or explain the relevant behavior in this report. Do not guess.'})}
 ${formFooter('Add technique to this case','The mapping is your draft assessment and is not verified automatically.','plus')}
 </form></section>`;
}

function attackLibraryPage(embedded=false){
 const catalog=getAttackCatalog(ui.attackDomain);
 let out=embedded?'':head('CYBERSECURITY REFERENCE','MITRE ATT&CK library','Browse the complete official ATT&CK v'+ATTACK_VERSION+' catalog. Select an environment, an attacker goal and a technique. No prior knowledge is required.');
 out+=`<section class="panel"><h2>What is MITRE ATT&CK?</h2><p>ATT&CK organizes the actions and methods commonly observed in real-world cyber intrusions. A tactic is an attacker goal (for example, gaining access); a technique describes how they try to achieve it. Choosing one does not mean it occurred in your case.</p>
 <p class="small">Available catalogs: Enterprise (business IT), Industrial Control Systems (industrial operations), and Mobile (phones and tablets). All current techniques and sub-techniques are loaded directly from MITRE's official v${ATTACK_VERSION} dataset, not from a short curated list.</p></section>`;
 if(!catalog){
  out+=`<section class="panel"><h2>Browse techniques</h2>${select('attack-domain','ATT&CK catalog',ATTACK_DOMAINS.map(d=>[d.id,d.label]),ui.attackDomain)}
  <p role="status">${h(attackLoadError||'Loading the full MITRE catalog…')}</p>${attackLoadError?btn('Retry catalog download','retry-attack','','primary'):''}
  <p class="small">The first download may be large. It is cached in this browser when storage is available.</p></section>`;
 }else{
  const tactic=ui.attackTactic&&catalog.tactics.some(t=>t.id===ui.attackTactic)?ui.attackTactic:'all';
  const matches=listTacticTechniques(catalog,tactic);
  out+=`<section class="panel"><h2>Browse all techniques</h2><form data-form="attack-browse">
   ${select('attack-domain','Environment',ATTACK_DOMAINS.map(d=>[d.id,d.label]),ui.attackDomain)}
   ${select('attack-tactic','Attacker goal / category',[['all','All categories'],...catalog.tactics.map(t=>[t.id,tacticLabel(t)])],tactic)}
   ${field('attack-search','Search (optional)','',{placeholder:'Technique name, ID or description'})}
   ${select('attack-technique','Technique or sub-technique',matches.map(t=>[t.id,`${t.name} (${t.id})`]),matches[0]?.id??'')}
   <p class="small" id="attack-result-count">${matches.length} matching techniques · ${catalog.techniques.length} total in this catalog</p>
   <div class="attack-description"><p id="attack-technique-description">${h(matches[0]?.description||'Select a technique to read its description.')}</p>
   <a id="attack-technique-link" href="${h(matches[0]?.url||'https://attack.mitre.org/')}" target="_blank" rel="noopener noreferrer">Read official MITRE technique</a></div></form>
   <p class="small">Source: <a href="https://github.com/mitre-attack/attack-stix-data" target="_blank" rel="noopener noreferrer">MITRE ATT&CK STIX data</a>, version ${ATTACK_VERSION}. Deprecated and revoked entries are excluded.</p></section>`;
 }
 out+=`<section class="panel"><h2>Connect a technique to a case</h2><p>To record an ATT&CK technique, open a case, select its ATT&CK techniques tab, then link the technique to the source passage that supports it.</p><div class="button-row">${btn('Open ATT&CK analysis','open-attack','','primary','arrow')}${btn('Create a case','create-case','','small','plus')}</div></section>`;
 return out;
}
function guidedAssistantPanel(b,run,section){
 const prompts={
  general:[['summary','Summarize what happened, who or what was targeted, and which facts the saved source passages support. Cite passage IDs and locations.'],['timeline','Outline the reported sequence of attacker actions, and distinguish documented facts from unknown details.']],
  attack:[['map','Identify any MITRE ATT&CK techniques supported directly by these passages. Explain each candidate technique, its evidence passage and source location. Do not guess IDs; say when none can be verified.'],['methods','Explain the attacker methods in everyday language, using only the saved report passages.']],
  zidane:[['connection','Based on the evidence and Zidane company context, explain possible exposure and what assumptions are still unconfirmed.'],['actions','Suggest two specific defensive checks for Zidane that logically follow from the evidence. Name missing information and avoid claiming Zidane was targeted.']],
 };
 const options=prompts[section]??prompts.general;
 const active=assistantState.activity?.runId===run.id&&assistantState.activity?.section===section;
 const visible=assistantState.result?.runId===run.id&&assistantState.result?.section===section;
 const result=assistantState.result;
 return `<details class="assistant-panel" data-run="${h(run.id)}" data-section="${h(section)}" ${active||visible?'open':''}><summary class="assistant-heading"><span><strong>Get AI help with this section</strong><small>Optional · uses your saved source passages</small></span></summary><div class="assistant-body">
 <p class="assistant-intro">Choose what the AI should analyze. It cannot fetch the whole report from its link. OpenAI uses project API credits and selected case context; choose on-device AI to keep processing in your browser. Verify every suggested claim or ATT&CK mapping.</p>
 ${b.candidates.length?`<form data-form="assistant">${select('assistant-scope','Which sources?',[['case','All saved passages'],...b.candidates.map(c=>[c.id,c.title])],'case')}
 ${select('assistant-model','AI engine',assistantModels,'cloud')}
 ${select('assistant-prompt','What should AI do?',options.map(([id])=>[id,id==='summary'?'Summarize the case':id==='timeline'?'Explain attack sequence':id==='map'?'Suggest evidence-backed ATT&CK techniques':id==='methods'?'Explain attacker methods':id==='connection'?'Evaluate possible Zidane connections':'Suggest defensive checks']),options[0][0])}
 ${field('assistant-question','Analysis instructions',options[0][1],{rows:3,required:true,help:'The AI reads only the saved passages and scenario context. Its response will not change any saved answer.'})}
 <div class="assistant-actions"><button type="submit" class="btn primary" ${assistantState.pending?'disabled':''}>${icon('compass')}Analyze saved sources</button><span id="assistant-status" role="status" aria-live="polite">${h(active?assistantState.status:assistantState.pending?'AI is analyzing another section.':'')}</span></div></form>`:'<p>Add at least one source passage under Evidence before using AI analysis.</p>'}
 <div id="assistant-result" class="assistant-result" ${visible?'':'hidden'}><div class="assistant-result-head"><strong>AI draft — verify with source</strong><span id="assistant-result-meta">${visible?h(result.modelLabel):''}</span></div><p id="assistant-output">${visible?h(result.answer):''}</p><p class="assistant-note">This is a draft, not a verified finding. Nothing is automatically saved to your case.</p>${btn('Copy draft','copy-assistant',`id="assistant-copy" ${visible?'':'disabled'}`,'small')}${btn('Download draft','download-assistant',`id="assistant-download" ${visible?'':'disabled'}`,'small','download')}</div></div></details>`;
}

function mispExportCard(runId){
 const bundle=C.buildBundle(repo(),runId,true),status=C.mispReadiness(bundle);
 const completed=bundle.run.status==='complete',own=C.identity(bundle.run.analyst)===C.identity(actor);
 const next=status.ready?btn('Download MISP JSON','export-misp','data-id="'+h(runId)+'"','primary','download'):!completed&&own?btn('Finish analysis','open-run-finish','data-id="'+h(runId)+'"','primary small'):completed&&!own&&status.reviewed<status.total?btn('Review remaining findings','open-review-run','data-id="'+h(runId)+'"','primary small'):completed&&own&&status.reviewed<status.total?btn('Download for teammate','export-analysis-share','data-id="'+h(runId)+'"','small','download'):'';
 return '<section class="panel misp-export-card"><div class="row between"><div><h2>Export to MISP</h2><p>Download a MISP event with reviewed findings, source references, tags and a readable report.</p></div>'+badge(status.ready?'retain':'defer',status.ready?'Ready to export':'Not ready yet')+'</div><div class="misp-export-progress"><div><strong>'+status.reviewed+' / '+status.total+'</strong><small>Passages reviewed</small></div><div><strong>'+status.retained+'</strong><small>Reviewed Retain findings</small></div></div>'+(status.ready?'<p>Ready. This file contains only independently reviewed retained intelligence.</p>':'<p><strong>What is left?</strong></p><ul class="misp-checklist">'+status.issues.map(i=>'<li>'+h(i)+'</li>').join('')+'</ul>')+next+(completed&&own&&status.reviewed<status.total?'<p class="small">A teammate can import your completed analysis JSON, enter their own name, review the findings, and download the MISP event in their browser.</p>':'')+'<details class="triage-details"><summary>How to use the file in MISP</summary><ol><li>Download the MISP JSON file when it is ready.</li><li>In your authorized MISP instance, use its MISP JSON event import (or ask an administrator to add the event via the MISP API).</li><li>Check the imported event, report, tags and distribution. Keep it unpublished until your team approves sharing.</li></ol><p class="small">Your organization only · unpublished · not marked for IDS · severity undefined. No server is contacted by Zidane. MISP assigns local record IDs on import. <a href="https://misp-standard.org/formats/core/" target="_blank" rel="noopener noreferrer">MISP format</a> · <a href="https://www.circl.lu/doc/misp/using-the-system/" target="_blank" rel="noopener noreferrer">MISP user guide</a></p></details></section>';
}
function clientReportView(runId){
 const bundle=C.buildBundle(repo(),runId,true);
 const report=clientReport(bundle),profile=bundle.baseline.profile;
 const display=value=>h(value||'Not entered yet.');
 const questions=(items)=>items.map(q=>`<div><h3>${h(q.question)}</h3><p>${display(q.answer)}</p></div>`).join('');
 const sources=`<section class="panel report-section"><h2>Source reports</h2>
  ${report.sources.length?report.sources.map(source=>`<div class="report-source">${link(source.url,source.title)}<p>${h(source.publisher)} · ${h(source.date)} · ${h(source.coverage)} coverage</p></div>`).join(''):'<p>No sources recorded.</p>'}
  <p class="small">The report reflects only passages saved to this case, not necessarily an entire source document.</p></section>`;
 const mappings=report.attackMappings??[];
 return `<section class="report-heading"><div><div class="eyebrow">YOUR CASE REPORT</div><h2>${h(report.title)}</h2><p>${h(report.status)} · ${h(report.review)}</p></div><div class="button-row">${btn('Print / save PDF','print-client-report','','primary')}${btn('Download Markdown','download-client-report','','small','download')}</div></section>
 <p class="report-note">This preview combines your saved work. Edit each tab to update the report.</p>${mispExportCard(runId)}
 ${report.summaryChanged?alert('Reviewer decisions changed. Recheck the initial case answers before using them as final.','warning'):''}
 <section class="panel report-section"><h2>About Project Zidane</h2><p>Project Zidane is a fictional transportable microreactor program. Cybersecurity findings here are possible risks to evaluate—not evidence that Zidane was targeted.</p><p class="small">${h(profile?.notes||'Specific systems and architecture are not independently confirmed.')}</p></section>
 ${sources}
 <section class="panel report-section"><div class="section-head"><div><h2>1. Case overview</h2><p>What the original cybersecurity report says happened.</p></div>${btn('Edit overview','tab','data-group="analysisTab" data-tab="general-summary"','small')}</div><div class="report-answers">${questions(report.questions.filter(q=>q.index<3))}</div></section>
 <section class="panel report-section"><div class="section-head"><div><h2>2. ATT&CK analysis</h2><p>Attack techniques matched to evidence passages by the analyst.</p></div>${btn('Edit techniques','tab','data-group="analysisTab" data-tab="attack"','small')}</div>
 <h3>What methods did the attackers use?</h3><p>${display(report.questions.find(q=>q.index===3)?.answer)}</p>
 <p class="small">ATT&CK technique mappings are analyst-selected and must be verified against the original report. The full picker uses MITRE ATT&CK v${ATTACK_VERSION}.</p>
 ${mappings.length?mappings.map(t=>`<article class="report-finding report-attack-mapping"><h3>${t.url?link(t.url,(t.name||'Technique')+' ('+t.id+')'):h((t.name||'Technique')+' ('+t.id+')')}</h3>
  <p><strong>Catalog:</strong> ${h(t.domain||'Not recorded')}</p>
  <p><strong>Evidence:</strong> ${h(t.passageTitle)} · ${link(t.sourceUrl,t.sourceTitle||'Source report')}${t.location?' · '+h(t.location):''}</p>
  <p><strong>Why it matches:</strong> ${display(t.reason)}</p>
  <p><strong>Possible Zidane connection:</strong> ${display(t.connection)}</p>
  <p class="small">Analyst mapping · Not independently verified</p></article>`).join(''):'<p>No ATT&CK techniques mapped yet. Use the ATT&CK techniques tab to select and link methods to evidence.</p>'}</section>
 <section class="panel report-section"><div class="section-head"><div><h2>3. Relevance to Zidane</h2><p>Potential exposure, practical actions and remaining unknowns.</p></div>${btn('Edit Zidane analysis','tab','data-group="analysisTab" data-tab="zidane-summary"','small')}</div><div class="report-answers">${questions(report.questions.filter(q=>q.index>=4))}</div></section>
 <section class="report-section"><div class="section-head"><div><h2>4. Evidence and proposed actions</h2><p>Each source passage, the analyst's assessment, and the recommended next step.</p></div>${btn('Edit evidence','tab','data-group="analysisTab" data-tab="assessment"','small')}</div>
 ${report.findings.length?report.findings.map(f=>`<article class="panel report-finding"><div class="report-finding-head"><div><h3>${h(f.title)}</h3><p>${h(f.review)}</p></div><span class="report-status">${h(f.decision)}</span></div>
 ${f.decisionReason?`<p class="small">Decision reason: ${h(f.decisionReason)}</p>`:''}
 <div class="report-columns"><div><h4>What the source says</h4><blockquote>${display(f.quote)}</blockquote><p>${link(f.sourceUrl,f.sourceTitle)}${f.location?' · '+h(f.location):''}</p><p><strong>Observation:</strong> ${display(f.observation)}</p><p><strong>Access involved:</strong> ${display(f.requiredAccess)}</p>
 ${f.attackMappings?.length?`<p><strong>ATT&CK techniques:</strong> ${f.attackMappings.map(t=>h((t.name||'Technique')+' ('+t.id+')')).join(', ')}</p>`:''}</div>
 <div><h4>Why it could matter to Zidane</h4><p>${display(f.connection)}</p><p><strong>Possible path:</strong> ${display(f.pathway)}</p><p><strong>Potential impact:</strong> ${display(f.impact)}</p><p><strong>Unknowns:</strong> ${display(f.unknowns)}</p>${f.assumptions?`<p><strong>Assumptions:</strong> ${h(f.assumptions)}</p>`:''}</div></div>
 <div class="report-solution"><h4>${h(f.actionLabel)}</h4><p>${display(f.action)}</p><p><strong>Specific steps:</strong> ${display(f.specifics)}</p></div>
 <p class="small report-confidence">Relevance: ${h(f.relevance||'not assessed')} · Source confidence: ${h(f.evidenceConfidence)} · Zidane relevance confidence: ${h(f.relevanceConfidence)}</p></article>`).join(''):'<section class="panel"><p>Add a source passage under Evidence to start building this section.</p></section>'}</section>`;
}
const sectionAiDrafts=new Map();let activeSectionAi=null;
const sectionAiKey=(record,b,section)=>record.id+'|'+record.revision+'|'+b.fingerprint+'|'+section;
function sectionDraftHtml(entry){
 if(!entry?.draft)return '';
 return '<div class="section-ai-draft"><div class="row between"><strong>AI draft — review before saving</strong><span class="small">'+entry.input.findings.length+' supporting passage(s) available</span></div>'+entry.draft.answers.map(a=>{
  const q=entry.input.questions.find(q=>q.index===a.index);
  return '<article class="section-ai-answer"><h4>'+h((a.index+1)+'. '+q.text)+'</h4><p>'+h(a.answer)+'</p><details><summary>Supporting evidence ('+a.evidence_ids.length+')</summary>'+(a.evidence_ids.length?a.evidence_ids.map(id=>{const f=entry.input.findings.find(x=>x.id===id);return '<div class="section-ai-citation"><strong>'+h(f.title)+'</strong><p class="small">'+h(f.source)+' · '+h(f.location||'Location not recorded')+' · '+h(f.evidence_status)+'</p><blockquote>'+h(f.quote)+(f.quote_truncated?'…':'')+'</blockquote></div>';}).join(''):'<p class="small">No specific supporting passage cited. Check this answer carefully.</p>')+'</details>'+(a.profile_ids.length?'<p class="small">Company context: '+h(a.profile_ids.map(id=>{const p=entry.input.profile.find(x=>x.id===id);return p.name+' ('+p.status+')';}).join('; '))+'</p>':'')+'</article>';
 }).join('')+'<div class="button-row">'+btn('Fill answers for review','apply-section-ai','','primary','arrow')+'</div><p class="small">The draft and evidence references are copied into the editable answers. Save only after checking them.</p></div>';
}
function sectionAiPanel(record,b,section){
 const key=sectionAiKey(record,b,section),entry=sectionAiDrafts.get(key),pending=!!activeSectionAi;
 const options=[['all','All saved findings ('+b.candidates.length+')'],...Object.values(b.sources).filter(s=>b.candidates.some(c=>c.source_id===s.id)).map(s=>['source:'+s.id,s.title+' — '+b.candidates.filter(c=>c.source_id===s.id).length+' finding(s)']),...b.candidates.map(c=>['finding:'+c.id,c.title])];
 return '<section class="ai-review-card section-ai-panel" data-section-ai data-run="'+h(record.id)+'" data-fingerprint="'+h(b.fingerprint)+'" data-revision="'+record.revision+'" data-section="'+h(section)+'"><h3>'+h(section==='general'?'Draft case overview with AI':'Analyze Zidane relevance with AI')+'</h3><p>'+h(section==='general'?'Answer the three overview questions from the original reported evidence.':'Draft the three relevance answers using evidence, saved analyst judgments and the frozen company profile.')+'</p>'+(b.candidates.length?select('section-ai-scope','Evidence to use',options,entry?.scope??'all',pending?'disabled':''):'<p class="small">Add evidence before generating a draft.</p>')+'<div class="button-row">'+btn(pending?'Generating draft…':'Generate AI answers','generate-section-ai',pending||!b.candidates.length?'disabled':'','primary','compass')+'</div><p class="small">Uses project OpenAI credits. Only public or approved saved evidence is sent; the draft does not save or verify anything automatically.</p><p class="small" role="status" aria-live="polite" data-section-ai-status>'+h(entry?.status??'')+'</p><div data-section-ai-results>'+sectionDraftHtml(entry)+'</div></section>';
}
function refreshSectionAiPanels(){
 for(const panel of document.querySelectorAll('[data-section-ai]')){
  try{
   const record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),key=sectionAiKey(record,b,panel.dataset.section);
   if(b.fingerprint!==panel.dataset.fingerprint||String(record.revision)!==panel.dataset.revision)continue;
   const entry=sectionAiDrafts.get(key),button=panel.querySelector('[data-action="generate-section-ai"]'),scope=panel.querySelector('[name="section-ai-scope"]');
   button.disabled=!!activeSectionAi||!b.candidates.length;button.textContent=activeSectionAi?'Generating draft…':'Generate AI answers';if(scope)scope.disabled=!!activeSectionAi;
   panel.querySelector('[data-section-ai-status]').textContent=entry?.status??'';
   panel.querySelector('[data-section-ai-results]').innerHTML=sectionDraftHtml(entry);
  }catch{}
 }
}
async function generateSectionAi(target){
 const panel=target.closest('[data-section-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id);
 if(record.data.status!=='draft'||b.fingerprint!==panel.dataset.fingerprint||String(record.revision)!==panel.dataset.revision)throw Error('The case changed. Reopen this section.');
 if(activeSectionAi||activeDiscovery||websiteBusy||filterBusy||combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending)throw Error('Finish the current AI request first.');
 const scope=panel.querySelector('[name="section-ai-scope"]')?.value??'all',section=panel.dataset.section;
 const key=sectionAiKey(record,b,section);let input;
 try{input=makeSectionInput(b,record.data,section,scope);}catch(error){sectionAiDrafts.set(key,{scope,status:error.message,draft:null});refreshSectionAiPanels();return;}
 const entry={scope,input,draft:null,status:'Drafting answers from the selected evidence…'};
 sectionAiDrafts.set(key,entry);activeSectionAi=entry;filterBusy=true;refreshSectionAiPanels();
 try{
  const result=await discoveryRequest('/api/ai',{task:'section',input},55000);
  entry.draft=parseSectionDraft(result.draft,input);
  entry.status='Draft ready. Review the answers and their supporting evidence.'+(input.scope.selected!==input.scope.total||input.scope.excluded_or_empty||input.findings.some(f=>f.quote_truncated)?' Coverage is limited to the selected usable excerpts.':'');
 }catch(error){entry.status=error?.name==='TimeoutError'?'The analysis timed out. Try again.':(error?.message||'Draft generation failed. Try again.');}
 finally{activeSectionAi=null;filterBusy=false;refreshSectionAiPanels();}
}
function applySectionAi(target){
 const panel=target.closest('[data-section-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),entry=sectionAiDrafts.get(sectionAiKey(record,b,panel.dataset.section)),form=panel.closest('form[data-form="summary"]');
 if(record.data.status!=='draft'||b.fingerprint!==panel.dataset.fingerprint||String(record.revision)!==panel.dataset.revision||!entry?.draft||!form)throw Error('The case changed. Generate fresh answers.');
 if(panel.querySelector('[name="section-ai-scope"]')?.value!==entry.scope)throw Error('The selected evidence changed. Generate fresh answers.');
 if(entry.draft.answers.some(a=>form.querySelector('[name="q'+a.index+'"]')?.value.trim())&&!window.confirm('Replace the three current answers with this AI draft? You can review and edit them before saving.'))return;
 for(const a of entry.draft.answers){const field=form.querySelector('[name="q'+a.index+'"]');if(field)field.value=sectionAnswerText(a,entry.input);}
 dirty=true;updateStorageStatus();notify('AI answers filled for review. Save this section after checking them.');
}
function attackSummaryAiPanel(record,b){
 const key=sectionAiKey(record,b,'attack'),entry=sectionAiDrafts.get(key);
 return '<div class="attack-summary-ai" data-attack-summary-ai data-run="'+h(record.id)+'" data-fingerprint="'+h(b.fingerprint)+'" data-revision="'+record.revision+'">'+btn(activeSectionAi?'Drafting…':'Draft summary with AI','draft-attack-summary',activeSectionAi||!b.candidates.length?'disabled':'','primary','compass')+'<p class="small" role="status" aria-live="polite" data-attack-summary-status>'+h(entry?.status??'')+'</p>'+(entry?.draft&&!entry.applied?btn('Use generated draft','apply-attack-summary','','small'):'')+'</div>';
}
function refreshAttackSummaryAi(){
 const panel=document.querySelector('[data-attack-summary-ai]');if(!panel)return;
 try{const record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id);if(String(record.revision)===panel.dataset.revision&&b.fingerprint===panel.dataset.fingerprint)panel.outerHTML=attackSummaryAiPanel(record,b);}catch{}
}
function applyAttackSummary(entry,form){
 const q=form?.querySelector('[name="q3"]');if(!q||!entry?.draft)return false;
 q.value=sectionAnswerText(entry.draft.answers[0],entry.input);q.dataset.edited='true';entry.applied=true;entry.status='Draft filled. Review it before saving.';dirty=true;updateStorageStatus();return true;
}
async function draftAttackSummary(target){
 const panel=target.closest('[data-attack-summary-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),form=panel.closest('form[data-form="summary"]'),q=form?.querySelector('[name="q3"]');
 if(!q||record.data.status!=='draft'||String(record.revision)!==panel.dataset.revision||b.fingerprint!==panel.dataset.fingerprint)throw Error('Reopen this case before drafting.');
 if(activeSectionAi||activeDiscovery||websiteBusy||filterBusy||combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending)throw Error('Finish the current AI request first.');
 if(q.value.trim()&&!window.confirm('Replace the current methods answer with an AI draft? You can edit it before saving.'))return;
 const key=sectionAiKey(record,b,'attack'),initialText=q.value;
 let input;try{input=makeSectionInput(b,record.data,'attack','all');}catch(e){sectionAiDrafts.set(key,{status:e.message,draft:null});refreshAttackSummaryAi();return;}
 const entry={input,draft:null,applied:false,status:'Drafting from saved evidence and techniques…'};
 sectionAiDrafts.set(key,entry);activeSectionAi=entry;filterBusy=true;refreshAttackSummaryAi();
 try{
  const result=await discoveryRequest('/api/ai',{task:'section',input},55000);
  entry.draft=parseSectionDraft(result.draft,input);entry.status='Draft ready. Use it when you are ready to edit.';
  const current=repo().get('run',record.id);
  if(form.isConnected&&ui.page==='analysis'&&ui.analysisTab==='attack'&&ui.runId===record.id&&current.revision===record.revision&&q.value===initialText)applyAttackSummary(entry,form);
 }catch(e){entry.status=e?.name==='TimeoutError'?'The request timed out. Try again.':(e?.message||'Draft generation failed. Try again.');}
 finally{activeSectionAi=null;filterBusy=false;refreshAttackSummaryAi();}
}
function fillSummaryFromFindings(form){
 const run=data('run',form.querySelector('[name="run_id"]').value),b=data('baseline',run.baseline_id);
 const findings=b.candidates.map(c=>({c,a:run.assessments[c.id]})).filter(({a})=>a&&a.evidence_status==='supports'&&!a.evaluation?.awaiting_decision&&['retain','defer'].includes(a.evaluation?.decision));
 const lines=(fn)=>findings.map(({c,a})=>{const value=fn(c,a);return value?.trim()?'• '+c.title+' ('+c.id+'): '+value.trim():'';}).filter(Boolean).join('\n');
 const drafts={q2:lines(c=>c.observation),q4:lines((c,a)=>[a.connection_reason,a.targetable_function&&'Possible affected function: '+a.targetable_function,a.consequence&&'Potential impact: '+a.consequence].filter(Boolean).join(' ')),q5:lines((c,a)=>[a.next_step,a.solution_specifics].filter(Boolean).join(' ')),q6:lines((c,a)=>[a.relevance_confidence?.level&&'Relevance confidence: '+a.relevance_confidence.level,a.relevance_confidence?.reason,a.unknowns,a.assumptions&&'Assumptions: '+a.assumptions].filter(Boolean).join(' '))};
 let count=0;
 for(const [name,value] of Object.entries(drafts)){const field=form.querySelector('[name="'+name+'"]');if(field&&!field.value.trim()&&value){field.value=value;count++;}}
 if(count){dirty=true;updateStorageStatus();notify('Filled '+count+' empty answer(s) from saved findings. Review and edit before saving.');}else notify('No empty answers can be filled from supported retain/defer findings. Your existing answers are unchanged.');
}
function summaryAnswerField(question,index,value,confirmed){
 const hints=[
  'Briefly describe the campaign and when it happened, if known.',
  'Name the organizations, sectors, systems, or people the source identifies.',
  'Describe the attacker behaviors supported by the passages you saved.',
  'Describe the methods or tools used in the attack. You do not need to know any cybersecurity classification codes.',
  'Name the Zidane function or partner that might be affected and explain the possible impact. Label assumptions.',
  'Give one concrete action: what to check, by whom, and why.',
  'State your confidence about the Zidane connection and list the most important missing facts.'
 ];
 const zidaneQuestions={3:'What methods or tools did the attackers use?',4:'What part of Zidane could this affect, and how?',5:'What should Zidane check or do next?',6:'What is still unknown, and how confident are you?'};
 return field(`q${index}`,zidaneQuestions[index]??`${index+1}. ${question}`,value,{rows:3,placeholder:confirmed?hints[index]:'Answer using your saved evidence; say when something is unknown.',help:index===3?'Describe the behavior in plain language. MITRE ATT&CK is an optional reference that categorizes how cyber attackers operate; you do not need to use it.':''});
}
function evidenceLibrary(b,run,done){
 const sources=Object.values(b.sources),c=b.candidates.find(x=>x.id===ui.candidateId),index=b.candidates.findIndex(x=>x.id===c?.id),progress=caseProgress(b,run);
 const source=c&&b.sources[c.source_id],a=c&&run.assessments[c.id];
 const add=done?'':btn('Add evidence','add-passage','data-id="'+h(run.id)+'"','primary','plus');
 const selected=c?'<div class="evidence-current"><div class="field"><label for="f-active-candidate">Finding '+(index+1)+' of '+b.candidates.length+'</label><select id="f-active-candidate" name="active-candidate" data-change="candidate">'+sources.map(s=>{
  const options=b.candidates.filter(x=>x.source_id===s.id);
  return options.length?'<optgroup label="'+h(s.title)+'">'+options.map(x=>option(x.id,(b.candidates.indexOf(x)+1)+'. '+x.title+' — '+passageState(b,run,x),c.id)).join('')+'</optgroup>':'';
 }).join('')+'</select></div><div class="button-row">'+btn('Previous','select-evidence-finding','data-id="'+h(b.candidates[index-1]?.id??'')+'" '+(index===0?'disabled':''),'small')+btn('Next','select-evidence-finding','data-id="'+h(b.candidates[index+1]?.id??'')+'" '+(index===b.candidates.length-1?'disabled':''),'small')+'</div></div><p class="evidence-current-source small">Source: '+link(source.url,source.title)+' · '+h(c.source_location||'Location not recorded')+'</p>':'<p>Start by adding a website, then let AI find evidence for you.</p>';
 return '<section class="panel evidence-library evidence-selection"><div class="section-head"><div><h2>Choose a finding</h2><p>'+progress.decided+' of '+b.candidates.length+' decisions saved</p></div>'+add+'</div>'+selected+
 '<details data-workflow-detail="evidenceLibraryOpen" '+(ui.evidenceLibraryOpen||!c?'open':'')+'><summary>Manage source reports ('+sources.length+')</summary><div class="evidence-source-groups">'+sources.map(s=>{
  const count=b.candidates.filter(x=>x.source_id===s.id).length;
  return '<div class="evidence-source-row"><div><strong>'+link(s.url,s.title)+'</strong><p class="small">'+count+' finding(s) · '+h(s.coverage)+' coverage</p></div>'+(!done?btn('Find more evidence','add-passage','data-id="'+h(run.id)+'" data-case="'+h(s.id)+'"','small','compass'):'')+'</div>';
 }).join('')+'</div></details></section>';
}
function recordedAttackGroups(b,run,done){
 const groups=new Map();
 for(const c of b.candidates){
  const a=run.assessments[c.id];
  for(const id of a?.attack_ids??[]){
   const note=(a.notes??'').split('\n').find(line=>line.startsWith('ATT&CK '+id+':'))??'';
   const parsed=note.match(/^ATT&CK T\d{4}(?:\.\d{3})?: (.+?) \[(enterprise-attack|ics-attack|mobile-attack)\] — (.*)$/);
   const g=groups.get(id)??{id,name:parsed?.[1]??getAttackCatalog(ui.attackDomain)?.techniques.find(t=>t.id===id)?.name??'Recorded technique',entries:[]};
   if(g.name==='Recorded technique'&&parsed?.[1])g.name=parsed[1];
   g.entries.push({c,a,reason:parsed?.[3]??note.replace(/^ATT&CK T\d{4}(?:\.\d{3})?:\s*/, '')});groups.set(id,g);
  }
 }
 return {count:groups.size,mappings:[...groups.values()].reduce((n,g)=>n+g.entries.length,0),html:[...groups.values()].map(g=>'<article class="recorded-technique"><div class="recorded-technique-header"><div><strong>'+h(g.name)+'</strong><p class="small">'+h(g.id)+' · '+g.entries.length+' supporting finding(s)</p></div>'+(/^T\d{4}(?:\.\d{3})?$/.test(g.id)?'<a class="btn small" target="_blank" rel="noopener noreferrer" href="https://attack.mitre.org/techniques/'+h(g.id.replace('.','/'))+'/">MITRE reference ↗</a>':'')+'</div><details><summary>View supporting evidence ('+g.entries.length+')</summary>'+g.entries.map(({c,a,reason})=>'<div class="recorded-technique-source"><div class="row between"><strong>'+h(c.title)+'</strong>'+(!done?btn('Remove mapping','remove-attack-mapping','data-id="'+h(g.id)+'" data-passage="'+h(c.id)+'"','small'):'')+'</div><p class="small">'+h(b.sources[c.source_id]?.title??'Source report')+' · '+h(c.source_location||'Location not recorded')+' · '+h(passageState(b,run,c))+'</p><blockquote>'+h(c.quote||'No source quotation recorded.')+'</blockquote>'+(reason?'<p><strong>Mapping reason:</strong> '+h(reason)+'</p>':'<p class="small">No mapping explanation recorded.</p>')+(a.evidence_status!=='supports'?'<p class="small">Source interpretation is not verified as supported.</p>':'')+'</div>').join('')+'</details></article>').join('')};
}
function attackMethodsPage(record,b,done){
 const run=record.data,groups=recordedAttackGroups(b,run,done);
 const techniques='<section class="panel attack-methods-panel"><div class="section-head"><div><h2>1. Review attack techniques</h2><p>'+groups.count+' unique technique(s) · '+groups.mappings+' evidence mapping(s)</p></div></div>'+
 (groups.html||'<p class="small">No techniques recorded yet. Use AI to find them or add one manually.</p>')+
 (!done?attackAiPanel(record,b)+'<details class="attack-manual" data-workflow-detail="attackManualOpen" '+(ui.attackManualOpen?'open':'')+'><summary>Add a technique manually</summary>'+attackPicker(b,run,record.revision)+'</details>':'')+
 '<p class="small">Mappings describe the reported incident, not confirmed Zidane activity. Only eligible findings contribute to combined assessments.</p></section>';
 const summary='<section class="panel attack-methods-panel"><h2>2. Summarize the reported methods</h2><p>Describe the reported behavior in plain language. You can save a summary even when no ATT&CK technique can be identified.</p>'+
 (!done?'<form data-form="summary">'+hidden('run_id',run.id)+hidden('revision',record.revision)+attackSummaryAiPanel(record,b)+summaryAnswerField(b.ruleset.questions[3]??'What methods did the attackers use?',3,run.summary['3']??'',true)+formFooter('Save & continue to Zidane relevance','Review the answer against the saved evidence.')+'</form>':'<p class="attack-saved-summary">'+h(run.summary['3']||'Not yet recorded.')+'</p>')+'</section>';
 return '<div class="attack-methods-workspace">'+techniques+summary+'<details class="attack-extra-help"><summary>More help with attack methods</summary>'+guidedAssistantPanel(b,run,'attack')+'</details></div>';
}
function analysisPage() {
 const mine=ownRuns();if(!mine.some(r=>r.id===ui.runId)){ui.runId=mine[0]?.id??null;if(ui.runId){const run=data('run',ui.runId),b=data('baseline',run.baseline_id),next=nextCaseStep(b,run);ui.analysisTab=next.tab;ui.candidateId=next.candidate??null;ui.assessmentStep=0;}}
 let out=head('Analysis','Analyze reports','Review evidence, connect it to Zidane, and create a report your team can review.',btn('Add a report','create-case','','small','plus'));
 if(!ui.runId)return out+`<section class="panel">${empty('Choose a case to begin','Your analysis starts with source evidence and blank decisions.',btn('Choose a saved case','new-run','','primary','arrow')+btn('Create a case','create-case','','small','plus'))}</section>`+workflowDetails('attackBrowseOpen','Explore ATT&CK techniques before starting','Browse attacker goals and techniques. Once a case exists, select a technique directly in its Evidence or ATT&CK tab.',attackLibraryPage(true));
 const r=repo().get('run',ui.runId),run=r.data,b=data('baseline',run.baseline_id),done=run.status==='complete',progress=caseProgress(b,run),next=nextCaseStep(b,run);
 const caseTabs=[['about','About Zidane'],['assessment','Evidence'],['general-summary','Case overview'],['attack','Attack methods'],['zidane-summary','Zidane relevance'],['report','Your report'],['complete','Finish']];
 const completeTabs={assessment:progress.pending.length===0&&b.candidates.length>0,'general-summary':[0,1,2].every(i=>run.summary[String(i)]?.trim()),attack:!!run.summary['3']?.trim(),'zidane-summary':[4,5,6].every(i=>run.summary[String(i)]?.trim()),report:done,complete:done};
 out+=`<div class="toolbar">${select('active-run','Your case',mine.map(r=>[r.id,runLabel(r)]),ui.runId,'data-change="active-run"')}${badge(run.status)}${btn('Start another analysis','new-run','','small','plus')}</div><div class="snapshot-label"><span>${h(b.name)}</span><span>${b.candidates.length} source passage${b.candidates.length===1?'':'s'}</span></div><div class="progress-area"><progress value="${progress.decided+progress.answered}" max="${b.candidates.length+b.ruleset.questions.length}" aria-label="Case completion progress"></progress><small>${progress.decided}/${b.candidates.length} passage decisions · ${progress.answered}/${b.ruleset.questions.length} case answers saved</small></div><div class="case-steps" role="group" aria-label="Case workflow">${caseTabs.map(([key,label],i)=>`<button type="button" class="case-step ${ui.analysisTab===key?'active':''} ${completeTabs[key]?'completed':''}" ${ui.analysisTab===key?'aria-current="step"':''} data-action="tab" data-group="analysisTab" data-tab="${key}"><span>${completeTabs[key]?'✓':i+1}</span><strong>${h(label)}</strong></button>`).join('')}</div><div class="case-next"><div><strong>${done?'Analysis complete':progress.ready?'Ready to review and finish':'Next recommended step'}</strong><p>${done?'The initial analysis is frozen. Export it or review the report.':progress.ready?'Check your report before sending it for independent review.':h(next.label)+'. Your saved work is kept as you move through the case.'}</p></div>${ui.analysisTab!==next.tab||(next.candidate&&next.candidate!==ui.candidateId)?btn(next.label,'resume-case',`data-id="${h(run.id)}"`,'primary small','arrow'):''}</div>`;
 if(ui.analysisTab==='about') {
  out+=`<section class="panel"><h2>Start this case</h2><p>Zidane is a fictional program developing a transportable microreactor to supply dependable power, including for remote or mission-critical use. Assess the source report against this mission; do not assume Zidane was targeted or uses the same systems.</p>${Object.values(b.sources).map(s=>`<p>${C.validUrl(s.url)?`<a href="${h(s.url)}" target="_blank" rel="noopener noreferrer">${h(s.title)} ↗</a>`:h(s.title)} · ${h(s.publisher)}</p>`).join('')}<div class="button-row">${done?caseStepButton('report','View report'):caseStepButton('assessment',b.candidates.length?'Start reviewing evidence':'Add source evidence')}</div></section>${scenarioGuide(b.profile)}${snapshotDetails(b)}${workflowDetails('caseAboutOpen','More about Zidane','Read the project overview using the context saved with this case.',aboutPage(b.profile,true))}`;
 }else if(ui.analysisTab==='assessment') {
  if(!b.candidates.some(c=>c.id===ui.candidateId))ui.candidateId=b.candidates[0]?.id??null;
  out+=evidenceLibrary(b,run,done);
   if(!ui.candidateId)return out+`<section class="panel empty-source"><h2>No findings yet</h2><p>Sources are saved. Select Find more evidence next to a saved source, or add another report.</p>${caseStepButton('general-summary','Case overview')}</section>`;
  const c=b.candidates.find(c=>c.id===ui.candidateId),a=run.assessments[c.id];
  out+=`<div class="analysis-workbench ${done?'':'draft-workbench'}"><div class="analysis-evidence"><div class="workspace-inspector-title"><span>${icon('book')} Reference &amp; help</span><small>Source context</small></div><div data-evidence-reference-slot>${evidenceBox(c,b.sources[c.source_id])}</div><details class="evidence-help"><summary>Extra help and AI questions</summary>${exampleForPassage(c,b)}${assistantPanel(b,c,run)}</details>${a?decisionBox(a.evaluation):''}</div><section class="panel assessment-panel"><div class="workspace-editor-title"><span>${icon('compass')} Assessment editor</span><small>${done?'Read only':'Draft workspace'}</small></div>${done?`<div class="lock-note">${icon('lock')}Initial analysis is frozen. Reviewer decisions are recorded separately.</div>${readonlyAssessment(a)}`:aiReviewPanel(r,b,c)+assessmentForm(r,b,c)}</section></div>`;
 }else if(ui.analysisTab==='general-summary'||ui.analysisTab==='zidane-summary'||ui.analysisTab==='summary') {
  const isGeneral=ui.analysisTab!=='zidane-summary';
  const fields=isGeneral?[0,1,2]:[4,5,6];
  const title=isGeneral?'Case overview':'Relevance to Zidane';
  const description=isGeneral?'Explain the reported incident, who was targeted, and what the attackers did. Focus on the source report—not Zidane.':'Focus on three things: what part of Zidane could be affected, what action to take, and what still needs to be checked.';
  const next=isGeneral?'Next, open ATT&CK techniques to describe the attacker methods, then explain the Zidane connection.':'Your answers will appear together in Your report.';
  out+=`<section class="panel"><div class="assessment-intro"><h2>${title}</h2><p>${description} Use your saved evidence and say when information is unknown.</p></div><form data-form="summary">${hidden('run_id',run.id)}${hidden('revision',r.revision)}<fieldset ${done?'disabled':''}>${!done?sectionAiPanel(r,b,isGeneral?'general':'zidane'):''}${!done?`<div class="summary-assist"><p>Reuse evidence you already assessed instead of typing it again. Only empty answers will be filled.</p>${btn('Use saved findings','use-findings','','small')}</div>`:''}${fields.filter(i=>i<b.ruleset.questions.length).map(i=>summaryAnswerField(b.ruleset.questions[i],i,run.summary[String(i)]??'',b.ruleset.questions_confirmed)).join('')}</fieldset>${done?'<p class="lock-note">Initial answers are frozen. Reviewer changes do not rewrite this summary.</p>':formFooter(isGeneral?'Save & continue to ATT&CK':'Save & view your report',next)}</form></section>${guidedAssistantPanel(b,run,isGeneral?'general':'zidane')}`;
 }else if(ui.analysisTab==='attack'){
  out+=attackMethodsPage(r,b,done);

 }else if(ui.analysisTab==='report'){
  out+=`<section class="panel"><div class="row between"><div><h2>Check before sharing</h2><p>${progress.ready?'All passage decisions and case answers are saved.':'Still missing '+progress.pending.length+' passage decision(s) and '+progress.unanswered.length+' case answer(s).'}</p></div><div class="button-row">${done?btn('Export & share','open-exports',`data-id="${h(run.id)}"`,'primary','download'):progress.ready?caseStepButton('complete','Finish for team review'):btn('Continue unfinished work','resume-case',`data-id="${h(run.id)}"`,'primary')}</div></div></section>`+clientReportView(run.id);
 }else{
  const missing=progress.pending.length,unanswered=progress.unanswered.length;
  out+=`<section class="panel"><h2>${done?'Run completed':'Ready for independent review?'}</h2><p class="small">Completing a run preserves its initial decisions and summary. After you finish, download the analysis for a different team member to review under their own name.</p><div class="confirmation-summary"><div><strong>${missing}</strong><span>Passages without a saved decision</span></div><div><strong>${unanswered}</strong><span>Unanswered case questions</span></div></div>${done?`${alert(`Completed ${niceDate(run.completed_at)}. Active analysis time: ${run.elapsed_minutes} minutes.`)}${btn('Open exports','open-exports',`data-id="${h(run.id)}"`,'primary','download')}`:`<form data-form="complete">${hidden('run_id',run.id)}${hidden('revision',r.revision)}${field('elapsed_minutes','Active analysis time in minutes',run.elapsed_minutes??0,{type:'number',step:'0.5',required:true})}${progress.ready?formFooter('Finish & prepare for review','This locks your initial decisions and answers. A teammate can review them separately.','lock'):btn('Continue unfinished work','resume-case',`data-id="${h(run.id)}"`,'primary','arrow')}</form>`}</section>`;
 }
 return out;
}

function reviewPage() {
 const eligible=reviewRuns();if(!eligible.some(r=>r.id===ui.reviewRunId))ui.reviewRunId=eligible[0]?.id??null;
 let out=head('Human review / evidence and reasoning','Review findings','Check the source interpretation, company connection, exclusions and omissions. Every approval or changed decision preserves the original analysis.');
 out+=tabs([['records','Review findings'],['summary','Case summary'],['quality','Quality checks'],['compare','Compare analyses']],ui.reviewTab,'reviewTab');
 if(ui.reviewTab==='compare')return out+validationPage(true);
 if(!ui.reviewRunId)return out+`<section class="panel">${empty('No completed runs by another analyst','Finish an analyst run, then have a different team member enter their name above to review it. You can also import an analyst’s completed JSON export.',btn('Import an analysis','goto-import','','','upload'))}</section>`;
 const r=repo().get('run',ui.reviewRunId),run=r.data,b=data('baseline',run.baseline_id),remaining=b.candidates.filter(c=>!run.reviews[c.id]?.length).length;
 out+=`<div class="toolbar">${select('review-run','Completed analysis',eligible.map(r=>[r.id,runLabel(r)]),run.id,'data-change="review-run"')}<span class="hint">${remaining} record${remaining===1?'':'s'} awaiting review</span></div><div class="snapshot-label"><span>Analyst: ${h(run.analyst)}</span><span>Profile ${h(b.profile.version)} / rules ${h(b.ruleset.version)}</span></div>`;
 if(ui.reviewTab==='records') {
  if(!b.candidates.some(c=>c.id===ui.reviewCandidateId))ui.reviewCandidateId=b.candidates[0]?.id??null;
  if(!ui.reviewCandidateId)return out+alert('This is an empty case. Review its coverage and summary, then record measurements with explicit limitations.');
  const c=b.candidates.find(c=>c.id===ui.reviewCandidateId),a=run.assessments[c.id],current=C.effectiveEvaluation(run,c.id,true),history=run.reviews[c.id]??[],issues=C.retentionIssues(c,a,b.profile,b.sources,b.ruleset.require_translation_fields??false,b.ruleset);
  out+=`<div class="toolbar">${select('review-candidate','Record to review',b.candidates.map(c=>[c.id,`${c.id} · ${c.title}`]),c.id,'data-change="review-candidate"')}${history.length?badge('complete','reviewed'):badge('draft','review pending')}</div>${evidenceBox(c,b.sources[c.source_id])}<div class="eyebrow">Initial analyst decision</div>${decisionBox(a.evaluation)}<section class="panel"><h2>Analyst reasoning</h2><div class="spacer"></div>${readonlyAssessment(a)}<div class="spacer"></div>${snapshotDetails(b)}</section><section class="panel"><h2>Record your review</h2><p class="small">Approvals and changes both need a reason. Retention requirements apply to reviewer decisions too.</p><form data-form="review">${hidden('run_id',run.id)}${hidden('revision',r.revision)}${hidden('candidate_id',c.id)}${select('decision','Reviewer decision',C.DECISIONS.map(d=>[d,title(d),d==='retain'&&issues.length>0]),current.decision)}${field('reason','Review reason', '',{rows:4,required:true,placeholder:'Explain the source check, the company connection, corrections or missing information.'})}${issues.length?`<details><summary>Retention requirements still missing (${issues.length})</summary><ul>${issues.map(i=>`<li>${h(i)}</li>`).join('')}</ul></details>`:''}${formFooter('Record review decision','The original assessment and all earlier reviews are preserved.')}</form></section>${history.length?`<section class="panel flush"><div class="panel-header"><h2>Review history</h2></div>${table(['Date / reviewer','Decision','Reason'],history.map(v=>`<tr><td>${niceDate(v.at)}<br><strong>${h(v.reviewer)}</strong></td><td>${h(v.previous_decision)} → ${badge(v.decision)}</td><td class="excerpt-cell">${h(v.reason)}</td></tr>`))}</section>`:''}`;
 }else if(ui.reviewTab==='summary'){
  out+=`${!b.ruleset.questions_confirmed?alert('The exact seven sponsor questions remain unconfirmed. Keep this limitation in the case review.','warning'):''}<section class="panel">${b.ruleset.questions.map((q,i)=>`<div class="review-summary"><h3>${i+1}. ${h(q)}</h3><p>${h(run.summary[String(i)]||'Unknown — not answered.')}</p></div>`).join('')}<p class="flow-note">These are the frozen initial answers. If reviewer decisions change, recheck the summary against the revised findings before using it for the client.</p></section>`;
 }else{
  const v=run.validation??{};
  out+=`<section class="panel"><h2>Reviewer measurements</h2><p class="score-help">Review every retained, deferred and excluded candidate before scoring the case. Targets are two scores ≥ 4/5, no unsupported claims remaining, and all seven sponsor questions addressed. Agreement and complete fields do not establish correctness.</p>${remaining?alert(`${remaining} candidate decisions still need review. Measurements can be saved after all are checked.`,'warning'):''}<form data-form="quality">${hidden('run_id',run.id)}${hidden('revision',r.revision)}<div class="form-grid">${select('traceability','Traceability score',[1,2,3,4,5].map(n=>[n,`${n} / 5`]),v.traceability??1)}${select('usefulness','Usefulness score',[1,2,3,4,5].map(n=>[n,`${n} / 5`]),v.usefulness??1)}${field('traceability_reason','Explain traceability',v.traceability_reason??'',{rows:3,required:true})}${field('usefulness_reason','Explain usefulness',v.usefulness_reason??'',{rows:3,required:true})}${field('unsupported_initial','Unsupported claims found initially',v.unsupported_initial??0,{type:'number'})}${field('unsupported_remaining','Unsupported claims remaining after review',v.unsupported_remaining??0,{type:'number'})}${field('missed_relevant','Missed relevant items found by reviewer',v.missed_relevant??0,{type:'number'})}${field('unanswered_questions','Unanswered sponsor questions',v.unanswered_questions??7,{type:'number',max:7})}</div>${field('notes','Review scope, omissions, interface issues and remaining limitations',v.notes??'',{rows:4,required:true})}<div class="form-footer"><p>Human review measurements; no score is inferred automatically.</p><button type="submit" class="btn primary" ${remaining?'disabled':''}>${icon('check')}Save reviewer measurements</button></div></form></section>${v.reviewer?alert(`Last recorded by ${h(v.reviewer)} on ${niceDate(v.at)}.`):''}`;
 }
 return out;
}

function configurationPage(section=ui.configTab,embedded=false) {
 let out=embedded?'':head('Company context','Company context & analysis guidelines','These settings are preselected for new cases. Change them only when the company assumptions or assessment guidance need updating.');
 if(!embedded)out+=tabs([['profile','Company context'],['rules','Analysis guidelines'],['reference','How decisions work']],section,'configTab');
 if(section==='profile'){
  const profiles=records('profile');if(!profiles.some(r=>r.id===ui.profileVersion))ui.profileVersion=preferredVersion(profiles,'slides-2').id;const p=data('profile',ui.profileVersion);
  out+=`<div class="toolbar">${select('profile-version','Company context version',profiles.map((r,i)=>[r.id,r.id==='slides-2'?'Default company context':`Custom context ${i+1}`]),ui.profileVersion,'data-change="profile-version"')}</div><p class="small">${h(p.notes??'')}</p><dl class="profile-ledger">${p.assets.map(a=>`<div class="profile-ledger-row"><div><dt>${h(a.name)}</dt><dd>${h(a.description)}</dd><dd class="profile-basis">${h(a.basis)}</dd></div><dd class="profile-state">${badge(a.status)}</dd></div>`).join('')}</dl><div class="spacer"></div><section class="panel"><h2>Edit the profile</h2><p class="small">Change the version before saving. Mark an entry confirmed only when project evidence establishes it.</p><form data-form="profile">${field('json','Profile JSON',C.jsonText(p),{rows:16,code:true,required:true})}${formFooter('Save new profile version','Existing frozen cases preserve their original profile.')}</form></section>`;
 }else if(section==='rules'){
  const rules=records('rules');if(!rules.some(r=>r.id===ui.rulesVersion))ui.rulesVersion=preferredVersion(rules,'slide-method-2').id;const p=data('rules',ui.rulesVersion);
  out+=`<div class="toolbar">${select('rules-version','Guidelines version',rules.map((r,i)=>[r.id,r.id==='slide-method-2'?'Default analysis guidelines':`Custom guidelines ${i+1}`]),ui.rulesVersion,'data-change="rules-version"')}</div>${!p.questions_confirmed?alert('The seven summary prompts are provisional. Replace them with the sponsor’s exact questions and set questions_confirmed to true once checked.','warning'):''}<section class="panel">${p.rules.map((r,i)=>`<div class="rule-row"><span class="rule-index">${i+1}</span><div><h3>${h(r.name)} ${r.enabled===false?'<span class="hint">· disabled</span>':''}</h3><p>${h(r.reason)}</p><div class="mono hint">${h(JSON.stringify(r.all))}</div></div>${badge(r.decision)}</div>`).join('')}</section><section class="panel"><h2>Edit analysis guidelines</h2><p class="small">The first enabled matching rule supplies a suggestion after the evidence and profile checks. The analyst chooses the decision; existing cases keep their original rules.</p><form data-form="rules">${field('json','Instruction-set JSON',C.jsonText(p),{rows:18,code:true,required:true})}${formFooter('Save new rule version','Save a new version to preserve earlier case results.')}</form></section>`;
 }else{
  out+=`<section class="panel"><h2>How decisions are made</h2><ol class="small"><li>The evidence and company-profile checks identify missing information or reasons to leave an observation out.</li><li>Otherwise, the first enabled matching rule provides a suggestion. If no rule matches, the suggestion is to defer.</li><li>The analyst chooses and explains the final decision. Retained findings must satisfy the requirements below.</li><li>Older cases keep the decision rules frozen with their original profile and instructions.</li></ol><hr class="separator"><h2>Editable conditions</h2><p class="small">Fields: <span class="mono">relevance, connection_status, tags, profile_categories, evidence_confidence.level, relevance_confidence.level</span>.</p><p class="small">Use <span class="mono">equals</span> or <span class="mono">in</span> for scalar fields, <span class="mono">contains_any</span> for list fields, and <span class="mono">has_value</span> for a presence check. Every condition in a rule must match. Conditions never execute arbitrary code.</p><hr class="separator"><h2>Retention requirements</h2><p class="small">A finding needs source evidence, observed behavior, required access, supporting profile entries, an explained pathway, a consequence, a useful action or question, and separate explained confidence in evidence and relevance. The current template also requires a targetable function and at least one defensive or intelligence requirement.</p><p class="small">For the slide-aligned rules, a Tier 3 lesson can be retained with its assumptions and unknowns clearly described. Higher-tier connections require essential company details. A reviewer cannot bypass the retention checks; older cases keep their original rules. ATT&CK mappings are optional in the prototype.</p><hr class="separator"><h2>How MISP fits</h2><p class="small">MISP is the sharing layer after analysis and review. The app creates an unpublished, organisation-only event JSON containing reviewed retained findings. Source passages, analyst judgments and confidence stay separate. Report links are references; they are not manufactured into detection indicators.</p></section>`;
 }
 return out;
}

function validationPage(embedded=false) {
 let out=embedded?'<section class="panel"><h2>Compare independent analyses</h2><p>Compare initial decisions by different analysts using the same case evidence. Agreement alone does not establish correctness.</p></section>':head('Validation / independent decisions','Compare analyst runs','Compare initial decisions from different analysts on the same frozen inputs. Agreement alone does not establish correctness.');
 const completed=records('run').filter(r=>r.data.status==='complete');
 if(completed.length<2)return out+`<section class="panel">${empty('Two independent analyses are needed','Complete two runs from the same case, or import the second analyst’s JSON export. Reviewer changes do not replace the initial comparison.',btn('Import an analysis','goto-import','','','upload'))}</section>`;
 if(!completed.some(r=>r.id===ui.leftRun))ui.leftRun=completed[0].id;const left=data('run',ui.leftRun),rightOptions=completed.filter(r=>r.id!==ui.leftRun&&r.data.baseline_id===left.baseline_id&&C.identity(r.data.analyst)!==C.identity(left.analyst));
 out+=`<div class="form-grid">${select('compare-left','First analyst run',completed.map(r=>[r.id,runLabel(r)]),ui.leftRun,'data-change="compare-left"')}${rightOptions.length?select('compare-right','Second independent run',rightOptions.map(r=>[r.id,runLabel(r)]),rightOptions.some(r=>r.id===ui.rightRun)?ui.rightRun:rightOptions[0].id,'data-change="compare-right"'):''}</div>`;
 if(!rightOptions.length)return out+alert('There is no completed run by a different analyst against this same frozen case. Import or complete one before comparing.');
 if(!rightOptions.some(r=>r.id===ui.rightRun))ui.rightRun=rightOptions[0].id;const comparison=C.compareRuns(repo(),ui.leftRun,ui.rightRun),differences=comparison.rows.filter(r=>!r.agrees);
 out+=`${stats([['Decision agreement',comparison.agreement_percent===null?'N/A':`${comparison.agreement_percent.toFixed(1)}%`,'Initial decisions only','chart'],['Same decision',comparison.same,'Retain / defer / exclude','check'],['Candidates compared',comparison.n,'Assessed by both analysts','file'],['Disagreements',differences.length,'Inspect the reasoning','layers']])}<p class="hint">Same initial decisions ÷ candidates assessed by both × 100. With zero candidates, agreement is not applicable.</p><section class="panel flush">${comparison.rows.length?table(['Candidate','First analyst','Second analyst','Agreement'],comparison.rows.map(r=>`<tr><td class="table-title"><strong>${h(r.title)}</strong><span class="small mono">${h(r.candidate_id)}</span></td><td>${badge(r.left)}<p class="hint">${h(r.left_reason)}</p></td><td>${badge(r.right)}<p class="hint">${h(r.right_reason)}</p></td><td>${r.agrees?badge('confirmed','same'):badge('defer','different')}</td></tr>`)):empty('No shared candidates','The denominator is zero, so agreement is not applicable.')}</section><details><summary>Optional ATT&CK diagnostic</summary><p class="small">${comparison.optional_attack_comparable} records have mappings from both analysts. Mapping agreement: ${comparison.optional_attack_agreement_percent===null?'N/A':comparison.optional_attack_agreement_percent+'%'}. Mapping agreement is not a pass criterion.</p></details><div class="spacer"></div>${btn('Download comparison JSON','export-comparison','','','download')}`;
 if(differences.length)out+=`<div class="spacer"></div><section class="panel"><h2>Explain a disagreement</h2><form data-form="disagreement">${hidden('left',ui.leftRun)}${hidden('right',ui.rightRun)}${select('candidate_id','Disputed candidate',differences.map(r=>[r.candidate_id,`${r.candidate_id} · ${r.title}`]),differences[0].candidate_id)}${select('cause','Cause',C.CAUSES,C.CAUSES[0])}${field('note','Explanation and proposed follow-up','',{rows:4,required:true})}${formFooter('Record disagreement')}</form></section>`;
 const logs=records('disagreement').map(r=>r.data).filter(d=>new Set([d.left_run,d.right_run]).has(ui.leftRun)&&new Set([d.left_run,d.right_run]).has(ui.rightRun));
 if(logs.length)out+=`<section class="panel flush"><div class="panel-header"><h2>Disagreement log</h2></div>${table(['Candidate','Cause','Explanation'],logs.map(d=>`<tr><td class="mono">${h(d.candidate_id)}</td><td>${h(d.cause)}</td><td>${h(d.note)}</td></tr>`))}</section>`;
 return out;
}

function exportsPage() {
 const all=records('run');if(!all.some(r=>r.id===ui.exportRun))ui.exportRun=(all.find(r=>C.mispReadiness(C.buildBundle(repo(),r.id,true)).ready)??all[0])?.id??null;
 let out=head('Sharing','Export & share','Download a reviewed MISP event, share an analysis with a teammate, or back up your work.')+`<section class="panel"><h2>Share all case reports at once</h2><p>One JSON file includes frozen cases and their analyses. Import it into another browser without replacing existing work.</p><div class="row">${btn('Download all reports','export-report-pack','','primary','download')}${btn('Combined assessments','navigate','data-page="combined"','small')}</div></section>`;
 if(ui.exportRun){const bundle=C.buildBundle(repo(),ui.exportRun,ui.reviewedExport),run=bundle.run;
  out+=`<div class="toolbar">${select('export-run','Choose a case to share',all.map(r=>[r.id,runLabel(r)]),run.id,'data-change="export-run"')}</div>${mispExportCard(run.id)}<section class="panel"><h2>Share with a teammate</h2><p>Download a Zidane analysis file so a teammate can review your work in their own browser. This is not a MISP event.</p><div class="button-row">${btn('Download analysis JSON','export-analysis-share','data-id="'+h(run.id)+'"','primary','download')}${btn('Download neutral case','export-case','data-id="'+h(run.baseline_id)+'"','small','download')}</div><p class="small">${run.status==='complete'?'Completed analysis; ready for a different reviewer.':'Draft analysis; finish it before requesting independent review.'}</p></section><section class="panel"><details><summary>Other report and data formats</summary><div class="details-content"><div class="row">${check('reviewed_view','Use the latest reviewer decisions where available',ui.reviewedExport)}${badge(run.status)}</div>${run.status!=='complete'?alert('Draft export: unassessed evidence and incomplete answers remain explicit.','warning'):''}${bundle.quality.summary_affected_by_review_changes?alert('Reviewer decisions changed. Recheck the frozen summary before using it for the client.','warning'):''}<div class="export-list">${[['Complete analysis JSON','Frozen evidence, decisions and audit records.','json'],['Spreadsheet CSV','One row per evidence passage.','csv'],['Markdown report','Sources, reasoning, findings and unknowns.','md']].map(([t,p,type])=>`<div class="export-row"><div><h3>${t}</h3><p>${p}</p></div>${btn('Download '+type.toUpperCase(),'export-run-file',`data-format="${type}"`,'small','download')}</div>`).join('')}</div><details><summary>Preview detailed report</summary><pre>${h(C.markdownText(bundle))}</pre></details></div></details></section>`;
 }else out+=`<section class="panel">${empty('No analyses to export yet','Start a blank run or import an existing analysis. You can back up the workspace at any time.')}</section>`;
 out+=`<hr class="separator"><div class="section-head"><div><h2>Move your workspace between browsers</h2><p>Saving happens on this device. Files make your work portable.</p></div></div><div class="split"><section class="panel" id="import-panel"><div class="eyebrow">Import case / analysis / backup</div><h2>Continue from an exported file</h2><p class="small">Import a combined report, a complete case report pack, a neutral case, an analyst run, or a browser backup.</p><div class="import-drop"><label for="import-files">Choose Zidane JSON files</label><input id="import-files" type="file" accept=".json,application/json" multiple><p>Processed locally · nothing is uploaded · up to 50 MB per file</p></div>${ui.imports.length?`<ul class="import-files">${ui.imports.map(f=>`<li><strong>${h(f.name)}</strong><br><span class="hint">${h(f.payload.schema??'Unknown format')}</span></li>`).join('')}</ul>${btn(ui.imports[0].payload.schema==='zidane.frontend.workspace.v1'?'Restore browser backup':'Import files','import-files','','primary','upload')}`:''}<details class="paste-import"><summary>Or paste exported JSON</summary><div class="details-content"><form data-form="paste-import">${field('json','Paste Zidane case, analysis, or workspace JSON','',{rows:8,code:true,required:true})}<button type="submit" class="btn small">Check pasted JSON</button></form></div></details><p class="flow-note">Combined reports open as saved snapshots. Report packs, cases and analyses merge into the current workspace; conflicting records are rejected. A complete backup restores the entire workspace after confirmation.</p></section><section class="panel"><div class="eyebrow">Complete workspace backup</div><h2>Keep a copy of your work</h2><p class="small">Download all sources, evidence, profile versions, frozen cases, analyses, reviews and history as a single JSON file.</p>${btn('Download workspace backup','backup','','','download')}<hr class="separator"><h3>Sharing with a second analyst</h3><ol class="small"><li>Download a neutral case above, or from Home → All saved case versions.</li><li>Have the other analyst import it in their browser.</li><li>Each person creates and completes their own run.</li><li>Import the completed run JSON files to review and compare.</li></ol><p class="flow-note">Analyst and reviewer names are self-declared labels. Browser storage is local; the app does not provide shared accounts or a live team database.</p></section></div>`;
 return out;
}

let filterBusy=false;
const aiDrafts=new Map();
function filterEngineFields(){
 return select('ai-filter-engine','AI engine',[['cloud','OpenAI (team API credits)'],...MODELS.map(m=>[m.id,'On-device: '+m.label])],'cloud')+'<p class="help">OpenAI receives only the selected excerpt and, for assessments, the saved company context and rules. Use public or approved material. The API key stays on the server. Cloud requests use the project’s API credits; usage limits apply.</p>';
}

const discoveredEvidence=new WeakMap();
const pastedArticleResults=new WeakMap();
let activeDiscovery=null;
function cancelDiscovery(){activeDiscovery?.abort();}
function discoveryError(error){if(error?.name==='TimeoutError')return 'The request timed out. Try again, or save the link and add evidence later.';if(error?.name==='AbortError')return 'Evidence search canceled. No unsaved findings were added.';return error?.message||'Evidence discovery could not finish. Save the link or try again.';}
function discoveryIdentity(form){
 const panel=form.querySelector('[data-discovery]'),name=form.querySelector('[name="case_name"]'),campaign=(name?.value||panel.dataset.campaign||'').trim();
 if(!campaign||campaign.length>160)throw Error('Enter a campaign or incident name first.');
 const websiteInput=form.querySelector('[name="case_url"]');let website;
 try{const raw=websiteInput.value.trim();if(!raw)throw Error();const u=new URL(/^[a-z]+:\/\//i.test(raw)?raw:'https://'+raw);if(!C.validUrl(u.href)||u.username||u.password||u.port||!u.hostname.includes('.'))throw Error();u.hash='';website=u.href;websiteInput.value=website;}catch{throw Error('Paste the specific public report or website URL first. The source link is required for evidence traceability.');}
 return {campaign,website,websiteInput,name};
}
function checkDiscoveryReady(form){
 if(websiteBusy||filterBusy||combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending)throw Error('Finish the active AI request before starting another.');
 if([...form.querySelectorAll('[data-case-passage] input,[data-case-passage] textarea')].some(el=>el.value.trim()))throw Error('Save or remove the current manual findings before starting an automatic search.');
}
function evidenceDiscoveryPanel(campaign=''){
 return '<section class="panel discovery-intake" data-discovery data-campaign="'+h(campaign)+'"><h3>Find evidence with AI</h3><p>Use the website link or paste the article. Both AI options are available below and lead to the same evidence review.</p><div class="article-url-card"><div class="article-input-heading"><span class="article-input-icon">'+icon('browser')+'</span><div><h4>Analyze the website link with AI</h4><p>AI reads the source URL above and finds relevant evidence. No copied article text is required.</p></div></div><div class="button-row">'+btn('Analyze website with AI','find-evidence','','primary','compass')+btn('Search this entire site','find-evidence','data-site-search="true"','small','browser')+'</div></div><div class="article-intake-or"><span>OR</span></div><div class="article-input-card"><div class="article-input-heading"><span class="article-input-icon">'+icon('file')+'</span><div><h4>Paste the entire article</h4><p>Copy the article from your browser and paste it here. You do not need to select individual passages.</p></div></div><div class="field"><label for="f-paste_article_text">Article text</label><textarea id="f-paste_article_text" name="paste_article_text" rows="9" placeholder="Paste the full article or report text here…" aria-describedby="paste-article-count"></textarea><p id="paste-article-count" class="small article-text-count" data-paste-count>0 / 27,000 characters</p></div><details class="paste-location"><summary>Page or section (optional)</summary>'+field('paste_article_location','Source location','',{placeholder:'For example: Incident update, September 2024'})+'</details><div class="button-row">'+btn('Analyze pasted article','find-pasted-evidence','','primary','compass')+'</div><p class="small">AI automatically reads the pasted text in sections and finds exact quotations. Review and save the findings below.</p></div><p class="small">Uses team OpenAI credits. Automatic website searches stay on the selected site. Submit only public or approved text.</p><p class="small" data-discovery-status role="status" aria-live="polite"></p><div data-discovery-results></div></section>';
}
function currentSelection(panel,entry){
 return new Map(entry.results.map((source,i)=>[source.url,{included:panel.querySelector('[data-discovery-source="'+i+'"]')?.checked??true,findings:new Map(source.passages.map((p,j)=>[p.quote,panel.querySelector('[data-discovery-finding="'+i+':'+j+'"]')?.checked??true]))}]));
}
function restoreDiscoverySelection(panel,results,selection){
 for(const [i,source] of results.entries()){
  const prior=selection.get(source.url);if(!prior)continue;
  const input=panel.querySelector('[data-discovery-source="'+i+'"]');if(input)input.checked=prior.included;
  for(const [j,p] of source.passages.entries())if(prior.findings.has(p.quote)){
   const box=panel.querySelector('[data-discovery-finding="'+i+':'+j+'"]');if(box)box.checked=prior.findings.get(p.quote);
  }
 }
}
function focusPastedArticle(panel){
 const box=panel.querySelector('[name="paste_article_text"]');if(box){box.focus();box.scrollIntoView?.({block:'center',behavior:'smooth'});}
}
async function discoveryRequest(path,payload,timeout=50000,signal=activeDiscovery?.signal){
 let response;
 try{response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)});}
 catch(error){if(error?.name==='AbortError'||error?.name==='TimeoutError')throw error;throw Error('Cannot reach the evidence service. Check your connection and try again.');}
 const data=await response.json().catch(()=>null);
 if(!response.ok){const error=Error(typeof data?.error==='string'&&data.error.trim()?data.error:'The evidence service returned an error ('+response.status+'). Try again or save the link.');error.status=response.status;throw error;}
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('The evidence service returned an unreadable response. Try again or save the link.');
 return data;
}
function discoveryResults(panel,results){
 const root=panel.querySelector('[data-discovery-results]');
 root.innerHTML='<div class="discovery-review"><h3>Review the evidence found</h3><p class="small">Keep the useful findings checked, then save them.</p>'+results.map((source,i)=>'<section class="discovery-source-group"><div class="evidence-source-header"><div><span class="eyebrow">Source '+(i+1)+'</span><h3>'+h(source.title)+'</h3><p class="small">'+link(source.url,source.publisher||'Open original report')+'</p></div>'+badge(source.passages.length?'draft':'unassessed',source.passages.length?source.passages.length+' findings':'Link only')+'</div><label class="discovery-include-source"><input type="checkbox" data-discovery-source="'+i+'" checked> Include this source</label>'+source.passages.map((p,j)=>'<article class="discovery-finding"><label class="discovery-finding-heading"><input type="checkbox" data-discovery-finding="'+i+':'+j+'" checked><span><strong>Finding '+(j+1)+': '+h(p.title)+'</strong><small>'+h(p.location||'Location not recorded')+'</small></span></label><div class="discovery-pair"><div><span class="eyebrow">Summary of this passage</span><p>'+h(p.observation)+'</p></div><details><summary>Original source quotation</summary><blockquote>'+h(p.quote)+'</blockquote></details></div></article>').join('')+'<p class="small">'+h(source.note)+'</p></section>').join('')+'</div>'+(results.length?btn('Save evidence & continue','save-discovered','','primary','check'):'');
}
async function findEvidence(target){
 const panel=target.closest('[data-discovery]'),form=panel.closest('form'),name=form.querySelector('[name="case_name"]'),campaign=(name?.value||panel.dataset.campaign||'').trim();
 if(!campaign||campaign.length>160)throw Error('Enter a campaign or incident name first.');
 const websiteInput=form.querySelector('[name="case_url"]');
 let website;
 try{const raw=websiteInput.value.trim();if(!raw)throw Error();const u=new URL(/^[a-z]+:\/\//i.test(raw)?raw:'https://'+raw);if(!C.validUrl(u.href)||u.username||u.password||u.port||!u.hostname.includes('.'))throw Error();u.hash='';website=u.href;websiteInput.value=website;}catch{throw Error('Paste the specific public report or website URL first.');}
 const siteSearch=target.dataset.siteSearch==='true'||(new URL(website).pathname==='/'&&!new URL(website).search);
 if(websiteBusy||filterBusy||combinedAi.pending||triageAi.pending||assistant.running||assistantState.pending)throw Error('Finish the active AI request before starting another.');
 if([...form.querySelectorAll('[data-case-passage] input,[data-case-passage] textarea')].some(el=>el.value.trim()))throw Error('Save or remove the current manual findings before starting an automatic search.');
 const status=panel.querySelector('[data-discovery-status]'),setStatus=s=>{if(status.isConnected)status.textContent=s;};
 const buttons=[...form.querySelectorAll('button[type="submit"],[data-action="find-evidence"],[data-action="find-pasted-evidence"],[data-action="save-discovered"]')];
 const controller=new AbortController();activeDiscovery=controller;websiteBusy=true;buttons.forEach(b=>b.disabled=true);if(name)name.readOnly=true;const originalLock=websiteInput.readOnly;websiteInput.readOnly=true;
 const previous=discoveredEvidence.get(form),matching=previous?.campaign===campaign&&previous?.website===website;
 const selection=matching?currentSelection(panel,previous):new Map();
 if(!matching){discoveredEvidence.delete(form);pastedArticleResults.delete(form);panel.querySelector('[data-discovery-results]').replaceChildren();}
 let results=[];
 try{
  let sources;
  if(siteSearch){
   setStatus('Searching '+new URL(website).hostname+' only…');
   const response=await discoveryRequest('/api/ai',{task:'discover',campaign,website});
   if(!form.isConnected||controller.signal.aborted)return;
   const host=value=>new URL(value).hostname.toLowerCase().replace(/^www\./,'');
   if(!Array.isArray(response.draft?.sources))throw Error('The search returned an unexpected response. Try a direct report link.');
   sources=response.draft.sources.filter(s=>s&&C.validUrl(s.url)&&host(s.url)===host(website)).slice(0,3);
  }else{
   sources=[{url:website,title:new URL(website).hostname,publisher:new URL(website).hostname}];
  }
  if(!sources.length){setStatus('No relevant pages were found on this website. Try a direct article link from the same site or paste the article text above.');focusPastedArticle(panel);return;}
  for(let i=0;i<sources.length;i++){
   if(!form.isConnected||controller.signal.aborted)return;
   const source=sources[i],s={...source,passages:[],note:'Source link found; no evidence verified yet.'};
   results.push(s);
   setStatus('Reading report '+(i+1)+' of '+sources.length+'…');
   try{
    const doc=await discoveryRequest('/api/source',{url:s.url,scope:website,maxSections:siteSearch?2:6},25000);
    if(!form.isConnected||controller.signal.aborted)return;
    if(doc.url&&(!C.validUrl(doc.url)||new URL(doc.url).hostname.replace(/^www\./,'').toLowerCase()!==new URL(website).hostname.replace(/^www\./,'').toLowerCase()))throw Error('The website redirected outside the selected site.');
    if(!Array.isArray(doc.sections)||!doc.sections.length||doc.sections.some(section=>typeof section?.text!=='string'||typeof section.location!=='string'))throw Error('No readable report sections were returned. Try the pasted-text fallback.');
    s.url=doc.url||s.url;s.title=typeof doc.title==='string'&&doc.title.trim()?doc.title:s.title;s.publisher=typeof doc.publisher==='string'&&doc.publisher.trim()?doc.publisher:s.publisher;
    // Read more of a direct report; keep multi-page searches within the API budget.
    const sections=doc.sections.slice(0,siteSearch?2:6);let checked=0,failed=0,lastError='';
    for(const section of sections){
     if(!form.isConnected||controller.signal.aborted)return;
     setStatus('Extracting evidence from report '+(i+1)+' of '+sources.length+' · section '+(checked+failed+1)+' of '+sections.length+'…');
     try{
      const result=await discoveryRequest('/api/ai',{task:'extract',report:section.text,location:section.location,campaign});
      if(!Array.isArray(result.draft?.passages))throw Error('AI returned an unexpected evidence format.');
      const parsed=parseExtractedPassages(JSON.stringify({passages:result.draft.passages}),section.text,section.location);
      for(const p of parsed.passages)if(!s.passages.some(x=>x.quote===p.quote))s.passages.push(p);
      checked++;
     }catch(error){if(controller.signal.aborted)return;failed++;lastError=discoveryError(error);if([401,403,429,503].includes(error.status)||error.name==='TimeoutError')break;}
    }
    s.note=(doc.truncated||checked<doc.sections.length?'Partial coverage: ':'')+'Read '+checked+' of '+doc.sections.length+' returned section(s). '+(s.passages.length?'Verify relevance before retaining.':'No exact quotations were extracted.')+(failed?' '+failed+' section(s) failed: '+lastError+' You can still save the link and any extracted evidence.':'');
   }catch(error){if(controller.signal.aborted)return;s.note='Partial or unavailable analysis: '+discoveryError(error)+' The source can still be saved for manual review.';}
  }
  if(!form.isConnected||controller.signal.aborted)return;
  if(matching){
   const merged=C.clone(previous.results);
   for(const source of results){
    const saved=merged.find(s=>s.url===source.url);
    if(!saved){merged.push(source);continue;}
    for(const p of source.passages)if(!saved.passages.some(x=>x.quote===p.quote))saved.passages.push(p);
    if(source.passages.length){saved.title=source.title;saved.publisher=source.publisher;}
    if(source.note&&!saved.note.includes(source.note))saved.note=[saved.note,source.note].filter(Boolean).join(' ');
   }
   results=merged;
  }
  discoveryResults(panel,results);restoreDiscoverySelection(panel,results,selection);discoveredEvidence.set(form,{campaign,website,results});dirty=true;updateStorageStatus();
  const count=results.reduce((n,s)=>n+s.passages.length,0);
  setStatus(count?'Found '+count+' evidence draft(s) from '+results.length+' page(s). Review the quotations and save the ones you want.':'No evidence was extracted. See the source notes below. Copy the article into the text box above and select Analyze pasted article, or save the source link.');if(!count)focusPastedArticle(panel);
 }catch(error){if(!controller.signal.aborted){setStatus(discoveryError(error)+' You can also paste the article text above.');focusPastedArticle(panel);}}
 finally{if(activeDiscovery===controller){activeDiscovery=null;websiteBusy=false;}if(form.isConnected){buttons.forEach(b=>b.disabled=false);if(name)name.readOnly=false;websiteInput.readOnly=originalLock;}}
}
async function findPastedEvidence(target){
 const panel=target.closest('[data-discovery]'),form=panel.closest('form');
 const {campaign,website,websiteInput,name}=discoveryIdentity(form);
 checkDiscoveryReady(form);
 const input=panel.querySelector('[name="paste_article_text"]'),locationInput=panel.querySelector('[name="paste_article_location"]');
 const article=input.value.trim(),location=locationInput.value.trim();
 const sections=splitPastedArticle(article,location);
 const entry=discoveredEvidence.get(form),matching=entry?.campaign===campaign&&entry?.website===website;
 // Preserve partial website results and checked findings only for the same source identity.
 const selection=matching?currentSelection(panel,entry):new Map();
 const results=matching?C.clone(entry.results):[];
 let source=results.find(x=>x.url===website);
 if(!source){
  source={url:website,title:form.querySelector('[name="case_source_title"]')?.value.trim()||campaign,publisher:form.querySelector('[name="case_publisher"]')?.value.trim()||new URL(website).hostname,passages:[],note:''};results.unshift(source);
 }
 const previous=pastedArticleResults.get(form);
 const completed=previous?.campaign===campaign&&previous.website===website&&previous.article===article&&previous.location===location&&matching?new Set(previous.completed):new Set();
 if(completed.size===sections.length){panel.querySelector('[data-discovery-status]').textContent='This pasted article has already been analyzed. Review the findings below, or paste another article.';return;}
 const checkpoint={campaign,website,article,location,completed};
 const controller=new AbortController(),status=panel.querySelector('[data-discovery-status]'),setStatus=message=>{if(status.isConnected)status.textContent=message;};
 const buttons=[...form.querySelectorAll('button[type="submit"],[data-action="find-evidence"],[data-action="find-pasted-evidence"],[data-action="save-discovered"]')];
 const locks=[websiteInput,name,input,locationInput].filter(Boolean).map(el=>[el,el.readOnly]);
 activeDiscovery=controller;websiteBusy=true;buttons.forEach(b=>b.disabled=true);locks.forEach(([el])=>el.readOnly=true);
 let failed=0,lastError='',rejected=0,added=0;
 try{
  for(const [i,section] of sections.entries()){
   if(completed.has(i))continue;
   if(!form.isConnected||controller.signal.aborted)return;
   setStatus('Reading pasted article · section '+(i+1)+' of '+sections.length+'…');
   try{
    const result=await discoveryRequest('/api/ai',{task:'extract',report:section.text,location:section.location,campaign});
    if(!form.isConnected||controller.signal.aborted)return;
    if(!Array.isArray(result.draft?.passages))throw Error('AI returned an unexpected evidence format.');
    const parsed=parseExtractedPassages(JSON.stringify({passages:result.draft.passages}),section.text,section.location);
    rejected+=parsed.rejected;
    for(const p of parsed.passages)if(!source.passages.some(x=>x.quote===p.quote)){source.passages.push(p);added++;}
    completed.add(i);
   }catch(error){
    if(controller.signal.aborted)return;
    failed++;lastError=discoveryError(error);
    if([401,403,429,503].includes(error.status)||error.name==='TimeoutError')break;
   }
  }
  if(!form.isConnected||controller.signal.aborted)return;
  source.note='Pasted article text supplied by analyst. Read '+completed.size+' of '+sections.length+' pasted section(s). '+(completed.size<sections.length?'Partial analysis; retry to process remaining sections. ':'')+(source.passages.length?'Verify quotations and context against the linked article. ':'No exact quotations found. ')+(failed?' '+failed+' section(s) failed: '+lastError:'')+(rejected?' '+rejected+' invalid or duplicate AI quotation(s) rejected.':'');
  discoveredEvidence.set(form,{campaign,website,results});pastedArticleResults.set(form,checkpoint);
  discoveryResults(panel,results);restoreDiscoverySelection(panel,results,selection);
  dirty=true;updateStorageStatus();
  setStatus((added?'Found '+added+' new evidence draft(s). ':'No new evidence drafts. ')+'Read '+completed.size+' of '+sections.length+' pasted section(s). '+(failed?lastError+' Review saved drafts below; retry for remaining sections.':'Review the quotations below and select Save evidence & continue.'));
 }finally{
  if(activeDiscovery===controller){activeDiscovery=null;websiteBusy=false;}
  if(form.isConnected){buttons.forEach(b=>b.disabled=false);locks.forEach(([el,value])=>el.readOnly=value);}
 }
}
async function saveDiscovered(target){
 const panel=target.closest('[data-discovery]'),form=panel.closest('form'),entry=discoveredEvidence.get(form);
 if(!entry||websiteBusy||filterBusy)throw Error('Find evidence first.');
 if([...form.querySelectorAll('[data-case-passage] input,[data-case-passage] textarea')].some(el=>el.value.trim()))throw Error('Manual findings are also in this form. Save them separately or clear them before saving selected AI findings.');
 if(!actor.trim())throw Error('Enter your analyst name before saving.');
 if(form.querySelector('[name="case_url"]').value.trim()!==entry.website)throw Error('The website changed. Search the new website before saving.');
 if(form.querySelector('[name="case_name"]')&&form.querySelector('[name="case_name"]').value.trim()!==entry.campaign)throw Error('The campaign name changed. Run evidence discovery again.');
 const selected=entry.results.flatMap((s,i)=>panel.querySelector('[data-discovery-source="'+i+'"]')?.checked?[{...s,passages:s.passages.filter((_,j)=>panel.querySelector('[data-discovery-finding="'+i+':'+j+'"]')?.checked)}]:[]);
 if(!selected.length)throw Error('Select at least one source.');
 const values=Object.fromEntries(new FormData(form).entries());
 await commit(async r=>{
  let run,changed=false;
  if(form.dataset.form==='create-case'){
   const first=selected[0],c=await C.createCaseFromReport(r,{name:entry.campaign,url:first.url,sourceTitle:first.title,publisher:first.publisher,profileVersion:values.profile_version,ruleVersion:values.rules_version,passages:first.passages},actor);
   run=C.createRun(r,c.id,entry.campaign+' · CTI review',actor);changed=true;
  }else{
   run=r.get('run',values.run_id);
   if(run.revision!==Number(values.revision))throw Error('The case changed. Reopen it before saving.');
  }
  for(const source of selected.slice(form.dataset.form==='create-case'?1:0)){
   const b=r.get('baseline',run.data.baseline_id).data,canonical=value=>{const u=new URL(value);u.hash='';return u.href;},existing=Object.values(b.sources).find(s=>canonical(s.url)===canonical(source.url));
   const passages=source.passages.filter(p=>!existing||!b.candidates.some(c=>c.source_id===existing.id&&c.quote===p.quote));
   if(existing&&!passages.length)continue;
   run=await C.addPassagesToDraft(r,run.id,passages,actor,run.revision,source);changed=true;
  }
  if(!changed)throw Error('These source links and quotations are already saved in this case. No duplicate findings were added.');
  return run;
 },'Selected source links and AI evidence drafts saved.',result=>{ui.runId=result.id;ui.candidateId=null;ui.analysisTab='assessment';ui.assessmentStep=0;ui.page='analysis';location.hash='/analysis';});
}

function aiReviewPanel(record,b,c){
 const key=record.id+'|'+c.id,entry=aiDrafts.get(key);
 const available=entry&&entry.fingerprint===b.fingerprint&&entry.revision===record.revision;
 return '<section class="ai-review-card" data-ai-review data-run="'+h(record.id)+'" data-candidate="'+h(c.id)+'"><div class="assessment-ai-bar"><div><strong>Complete this finding with AI</strong><p class="small">One click drafts all four sections. Review and edit before saving.</p></div>'+btn('Fill all 4 sections with AI','ai-filter','','primary','compass')+'</div><details><summary>AI settings</summary>'+filterEngineFields()+'</details><p class="small" data-ai-filter-status role="status" aria-live="polite"></p><div data-ai-filter-result>'+(available?aiDraftHtml(entry.draft,b,entry.model):'')+'</div></section>';
}
function aiDraftHtml(d,b,model,applied=false){
 if(applied)return '<div class="full-assessment-filled"><strong>'+icon('check')+' All 4 sections filled</strong><p class="small">AI draft · not verified or saved. Review the answers and proposed decision; then save.</p><div class="button-row">'+btn('Review decision','ai-review-decision','','small','arrow')+'</div></div>';
 return '<div class="full-assessment-filled"><strong>Draft ready</strong><p class="small">Your current form was not changed. Fill all four sections when ready.</p>'+btn('Apply AI draft','ai-apply','','primary','arrow')+'</div>';
}

async function requestFilter(task,payload,panel){
 if(activeDiscovery||combinedAi.pending||filterBusy||assistant.running||assistantState.pending||triageAi.pending)throw Error('Finish the current AI request first.');
 const engine=panel.querySelector('[name="ai-filter-engine"]').value;
 const status=panel.querySelector('[data-ai-filter-status]');
 const buttons=[...panel.querySelectorAll('[data-action="ai-extract"],[data-action="ai-filter"],[data-action="ai-read-url"]')];
 filterBusy=true;buttons.forEach(b=>b.disabled=true);
 const setStatus=message=>{if(status?.isConnected)status.textContent=message;};
 try{
  if(engine==='cloud'){
   setStatus('Sending selected evidence to OpenAI…');
   let response;
   try{response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,...payload}),signal:AbortSignal.timeout(55000)});}catch{throw Error('The cloud AI service could not be reached. Try the on-device option.');}
   const result=await response.json().catch(()=>({error:'Cloud AI is not available on this host.'}));
   if(!response.ok){throw Error(result.error||'AI request failed.');}
   if(!result.draft)throw Error('No usable draft was returned.');
   return result;
  }
  const messages=task==='extract'?extractMessages(payload.report,payload.location):triageMessages(payload.baseline,payload.baseline.candidates.find(c=>c.id===payload.candidateId));
  setStatus('Preparing on-device model…');
  const raw=await assistant.askMessages({messages,model:engine,maxTokens:1900,onProgress:r=>setStatus(r.text||'Running local model…')});
  return {draft:task==='extract'?parseExtractedPassages(raw,payload.report,payload.location):parseTriageDraft(raw,payload.baseline),model:engine};
 }catch(error){setStatus(error.message);throw error;}finally{filterBusy=false;buttons.forEach(b=>b.disabled=false);}
}

function addEvidenceDrafts(form,passages){
 const list=form.querySelector('#case-passages');
 let count=0;
 for(const passage of passages){
  if([...list.querySelectorAll('[data-case-passage] textarea[name^="passage_quote_"]')].some(el=>el.value.trim()===passage.quote))continue;
  let box=[...list.querySelectorAll('[data-case-passage]')].find(b=>[...b.querySelectorAll('input,textarea')].every(el=>!el.value.trim()));
  if(!box){const index=Number(form.dataset.nextPassage);form.dataset.nextPassage=String(index+1);list.insertAdjacentHTML('beforeend',newCasePassage(index));box=list.lastElementChild;}
  const i=box.dataset.casePassage;
  for(const key of ['title','quote','observation','location'])box.querySelector('[name="passage_'+key+'_'+i+'"]').value=passage[key];
  count++;
 }
 if(count){list.closest('details')?.setAttribute('open','');form.querySelector('[name="case_url"]').readOnly=true;dirty=true;updateStorageStatus();}
 return count;
}
let websiteBusy=false;

async function generateAssessmentDraft(target){
 const panel=target.closest('[data-ai-review]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),candidate=b.candidates.find(c=>c.id===panel.dataset.candidate);
 const form=panel.closest('.assessment-panel')?.querySelector('form[data-form="assessment"]');
 if(!candidate||!form||record.data.status!=='draft'||form.elements.candidate_id.value!==candidate.id)throw Error('Choose a draft passage.');
 if((dirty||record.data.assessments[candidate.id])&&!window.confirm('Replace the assessment answers for this finding with an AI draft? Existing ATT&CK mappings, MISP attributes and notes are preserved. Nothing is saved yet.'))return;
 const initial=JSON.stringify(serializeAssessment(form));
 const baseline={campaign:b.campaign,profile:b.profile,ruleset:b.ruleset,sources:{[candidate.source_id]:b.sources[candidate.source_id]},candidates:[candidate]};
 const result=await requestFilter('triage',{baseline,candidateId:candidate.id},panel);
 const d=parseTriageDraft(JSON.stringify(result.draft),baseline,candidate);
 const entry={draft:d,model:result.model,fingerprint:b.fingerprint,revision:record.revision};
 aiDrafts.set(record.id+'|'+candidate.id,entry);
 if(!panel.isConnected)return;
 if(repo().get('run',record.id).revision!==record.revision){panel.querySelector('[data-ai-filter-status]').textContent='The case changed. Generate a fresh draft.';return;}
 if(form.isConnected&&initial===JSON.stringify(serializeAssessment(form))){
  fillAssessmentDraft(panel,form,record,b,candidate,entry);
 }else{
  panel.querySelector('[data-ai-filter-result]').innerHTML=aiDraftHtml(d,b,result.model);
  panel.querySelector('[data-ai-filter-status]').textContent='Your form changed while AI was working. Apply the draft only if you want to replace those answers.';
 }
}
function fillAssessmentDraft(panel,form,record,b,candidate,entry){
 const d=entry.draft;
 const fields=['evidence_reason','required_access','connection_reason','zidane_pathway','targetable_function','consequence','next_step','solution_specifics','defensive_requirement','intelligence_requirement','assumptions','unknowns','evidence_confidence_reason','relevance_confidence_reason','relevance','evidence_level','relevance_level'];
 for(const key of fields){const el=form.elements.namedItem(key);if(el)el.value=d[key]??'';}
 for(const el of form.querySelectorAll('[name="profile_asset_ids"]'))el.checked=d.profile_asset_ids.includes(el.value);
 form.elements.evidence_status.value=d.suggested_evidence_status;
 form.elements.connection_status.value=d.suggested_connection_status;
 form.elements.essential_unknowns.checked=d.suggested_essential_unknowns;
 const choice=form.elements.analyst_decision,reason=form.elements.decision_reason;
 if(choice)choice.value=d.suggested_decision;
 if(reason)reason.value=d.decision_reason;
 // The saved project rubric is authoritative. A draft may suggest retain only
 // if the required fields are present; do not relax the existing retention gate.
 if(choice?.value==='retain'){
  const issues=C.retentionIssues(candidate,serializeAssessment(form),b.profile,b.sources,b.ruleset.require_translation_fields??false,b.ruleset);
  if(issues.length){choice.value='defer';if(reason)reason.value='Defer until the remaining retention requirements are addressed: '+issues.join(' ');}
 }
 const notes=form.elements.notes;
 if(notes&&!notes.value.includes('AI-assisted draft'))notes.value=[notes.value,'AI-assisted draft ('+entry.model+'); analyst review required before saving.'].filter(Boolean).join('\n');
 form.dataset.aiAssessmentDraft='true';
 panel.querySelector('[data-ai-filter-result]').innerHTML=aiDraftHtml(d,b,entry.model,true);
 panel.querySelector('[data-ai-filter-status]').textContent='';
 showAssessmentStep(form,0);dirty=true;updateStorageStatus();
}
function applyFilterDraft(target){
 const panel=target.closest('[data-ai-review]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id);
 const entry=aiDrafts.get(record.id+'|'+panel.dataset.candidate),form=panel.closest('.assessment-panel')?.querySelector('form[data-form="assessment"]');
 const candidate=b.candidates.find(c=>c.id===panel.dataset.candidate);
 if(!entry||entry.fingerprint!==b.fingerprint||entry.revision!==record.revision||!candidate||!form||record.data.status!=='draft'||form.elements.candidate_id.value!==candidate.id)throw Error('The case changed. Generate a fresh draft.');
 if((dirty||record.data.assessments[candidate.id])&&!window.confirm('Replace the current assessment answers with this AI draft? Nothing is saved yet.'))return;
 fillAssessmentDraft(panel,form,record,b,candidate,entry);
}

function newCasePassage(index) {
 return `<fieldset class="case-passage" data-case-passage="${index}"><legend>Passage ${index+1}</legend><p class="help">Choose a short piece of the report that you want to assess for Zidane.</p>${field(`passage_title_${index}`,'Short label · optional','',{placeholder:'For example: remote access'})}${field(`passage_quote_${index}`,'Words from the source','',{rows:3,placeholder:'Paste the relevant passage exactly as written.'})}${field(`passage_observation_${index}`,'What happened?','',{rows:3,placeholder:'In your own words, describe what this passage says happened.',help:'This is the observation: a statement about the reported incident, not a claim about Zidane.'})}${field(`passage_location_${index}`,'Source location · optional','',{placeholder:'Page, section or paragraph',help:'A source location is needed to retain a finding and helps someone check it.'})}${index?btn('Remove passage','remove-case-passage','','small'):''}</fieldset>`;
}
function modalHtml() {
 if(!ui.modal)return '';const {type,id,caseId}=ui.modal;let heading,body;
 if(type==='create-case'){
  const profiles=records('profile'),rules=records('rules'),prefill=id?records('source').find(r=>r.id===id)?.data:null;heading='Add a report';
  body=`<p>Enter the campaign name and source URL, then paste the entire article or let AI read the website.</p><form data-form="create-case" data-next-passage="1">
   ${field('case_name','Campaign or case name','',{required:true,placeholder:'For example: Volt Typhoon'})}${field('case_url','Website or report URL',prefill?.url??'',{type:'url',required:true,placeholder:'https://…',help:'Paste the specific public website or article to analyze.'})}<a class="btn small source-preview" id="case-source-link" target="_blank" rel="noopener noreferrer" ${prefill&&C.validUrl(prefill.url)?'href="'+h(prefill.url)+'"':'hidden'}>Open source website</a>
   <details class="case-optional"><summary>Source details · optional</summary><div class="details-content">${field('case_source_title','Report title',prefill?.title??'',{placeholder:'If different from the case name'})}<div class="form-grid">${field('case_publisher','Publisher',prefill?.publisher??'')}${field('case_published','Publication date',prefill?.published??'',{placeholder:'YYYY-MM-DD or unknown'})}</div></div></details>
   ${evidenceDiscoveryPanel()}<details class="case-optional"><summary>Manual evidence entry (optional)</summary><div class="details-content"><p class="help">Use this only to enter specific findings manually without AI.</p><div id="case-passages">${newCasePassage(0)}</div>${btn('Add another passage','add-case-passage','','small','plus')}</div></details>
   <p class="help">Zidane's company context and analysis guidelines are applied automatically.</p>${hidden('profile_version',preferredVersion(profiles,'slides-2')?.id)}${hidden('rules_version',preferredVersion(rules,'slide-method-2')?.id)}
   ${formFooter('Save link without AI','Saved in this browser. You can analyze the source later.','plus')}</form>`;
 }else if(type==='add-passage'){
  const record=repo().get('run',id),b=data('baseline',record.data.baseline_id),source=caseId?b.sources[caseId]:null;heading=source?'Analyze source':'Add source';
  body=`<p>Enter the source URL, then paste the article or let AI read the website. You can also save the link without analysis.</p><form data-form="add-passage" data-next-passage="1">${hidden('run_id',id)}${hidden('revision',record.revision)}${field('case_url','Website or report URL',source?.url??'',{required:true,type:'url',placeholder:'https://…'})}<details class="case-optional"><summary>Source details (optional)</summary>${field('case_source_title','Report title',source?.title??'')}${field('case_publisher','Publisher',source?.publisher??'')}</details>${evidenceDiscoveryPanel(b.campaign)}<details class="case-optional"><summary>Manual evidence entry (optional)</summary><div id="case-passages">${newCasePassage(0)}</div>${btn('Add another finding','add-case-passage','','small','plus')}</details>${formFooter('Save link / manual findings','Source links and any manually entered findings are saved to this case.','plus')}</form>`;
 }else if(type==='run'){
  const cases=records('baseline');heading='Start an analysis';body=cases.length?`<p>Choose a case. Your assessment starts with blank decisions.</p><form data-form="new-run">${select('baseline_id','Case',cases.map(r=>[r.id,caseLabel(r)]),caseId??cases[0].id)}${field('name','Analysis name',`${actor} · CTI review`,{required:true})}<p class="hint">Analyst: ${h(actor)}. Names are local workflow labels.</p>${formFooter('Start analysis','The source and company profile are saved with the case.','plus')}</form>`:alert('Freeze a case before starting an analysis.');
 }else if(type==='source'){
  const r=id?repo().get('source',id):null,s=r?.data??{};heading=id?'Edit source report':'Register a source report';
  body=`<form data-form="source">${hidden('id',id??'')}${hidden('revision',r?.revision??0)}${field('title','Report title',s.title??'',{required:true})}<div class="form-grid">${field('publisher','Publisher',s.publisher??'',{required:true})}${field('published','Publication date or unknown',s.published??'',{placeholder:'2024-02-07'})}</div>${field('url','Source URL',s.url??'',{type:'url',required:true,placeholder:'https://…'})}${select('coverage','Source coverage',['not reviewed','partial','complete'],s.coverage??'not reviewed')}<div class="form-grid">${select('source_reliability','MISP Admiralty: source reliability',RELIABILITY,sourceGrades(s).reliability,'','Grade the publisher independently; unknown is acceptable.')}${select('information_credibility','MISP Admiralty: information credibility',CREDIBILITY,sourceGrades(s).credibility,'','Grade the specific information; repetition alone is not confirmation.')}</div>${field('coverage_notes','Coverage notes and omissions',s.coverage_notes??'',{rows:4,required:true,placeholder:'Sections reviewed, source version and known omissions.'})}${formFooter('Save source','Existing frozen cases preserve their original source record.')}</form>`;
 }else if(type==='candidate'){
  const sources=records('source'),r=id?repo().get('candidate',id):null,c=r?.data??{};heading=id?'Edit source evidence':'Add a source passage';
  body=sources.length?`<form data-form="candidate">${hidden('id',id??'')}${hidden('revision',r?.revision??0)}${field('campaign','Campaign',c.campaign??'',{required:true,placeholder:'Volt Typhoon, Sandworm or another case'})}${field('title','Neutral behavior title',c.title??'',{required:true})}${select('source_id','Original source',sources.map(r=>[r.id,r.data.title]),c.source_id??(sources.some(s=>s.id===caseId)?caseId:sources[0].id))}${field('source_location','Page, section or paragraph',c.source_location??'')}${field('quote','Original passage · verbatim',c.quote??'',{rows:4})}${field('observation','Reported observation',c.observation??'',{rows:3,placeholder:'Keep company-specific interpretation in the analyst assessment.'})}${field('preparer_notes','Source context or preparer notes',c.preparer_notes??'',{rows:2,placeholder:'Do not suggest relevance decisions to independent analysts.'})}${formFooter('Save evidence draft','Drafts can be incomplete; missing essential information leads to deferral.')}</form>`:alert('Register an original source report first.');
 }else if(type==='freeze'){
  const profiles=records('profile'),rules=records('rules');heading='Create case from saved evidence';
  body=`<p>Save the selected evidence as a case that can be reviewed and compared later. Zidane's standard company context and guidelines will be used.</p><form data-form="freeze">${field('name','Case name','',{required:true,placeholder:'Sandworm first validation'})}${select('campaign','Campaign',Array.from(new Set(records('candidate').map(r=>r.data.campaign))).sort(),ui.evidenceCampaign==='all'?(records('candidate')[0]?.data.campaign??''):ui.evidenceCampaign,'required')}${hidden('profile_version',preferredVersion(profiles,'slides-2')?.id)}${hidden('rules_version',preferredVersion(rules,'slide-method-2')?.id)}${formFooter('Create case and start analysis','The source, evidence, company context, and guidelines are preserved for review.','plus')}</form>`;
 }
 return `<dialog class="dialog" id="editor-dialog"><div class="dialog-head"><h2>${h(heading??'Workspace editor')}</h2><button type="button" class="dialog-close" data-action="close-modal" aria-label="Close editor">×</button></div><div class="dialog-body">${body??''}</div></dialog>`;
}
function setupAssessmentSteps() {
 const form=document.querySelector('form[data-form="assessment"]');if(!form)return;
 const sections=[...form.querySelectorAll(':scope > .form-section')],scenario=form.querySelector(':scope > .scenario-guide');
 const attack=form.querySelector(':scope > details.assessment-extra'),decision=form.querySelector(':scope > .decision-guide'),choice=form.querySelector(':scope > .analyst-choice'),footer=form.querySelector(':scope > .form-footer');
 if(sections.length!==3||!footer)return;
 const connection=sections[1],pathway=connection.querySelector('[name="zidane_pathway"]')?.closest('.field'),impactGrid=connection.querySelector('[name="targetable_function"]')?.closest('.form-grid'),nextStep=connection.querySelector('[name="next_step"]')?.closest('.field'),specifics=connection.querySelector('[name="solution_specifics"]')?.closest('.field');
 const requirements=[...connection.querySelectorAll(':scope > details.assessment-extra')].at(-1);
 if(!pathway||!impactGrid||!nextStep||!specifics||!requirements)return;
 const impact=document.createElement('section');impact.className='form-section';impact.innerHTML='<div class="form-section-title"><h3>Impact and next action</h3></div>';
 impact.append(pathway,impactGrid,nextStep,specifics,requirements);
 const units=[sections[0],connection,impact,sections[2]];
 const nav=document.createElement('div');nav.className='assessment-steps';nav.setAttribute('role','group');nav.setAttribute('aria-label','Assessment steps');
 nav.innerHTML=['Check source','Connect to Zidane','Impact & action','Decide'].map((label,i)=>`<button type="button" data-action="assessment-step" data-step="${i}"><span>${i+1}</span>${label}</button>`).join('');
 form.insertBefore(nav,scenario??sections[0]);
 const panels=units.map((section,i)=>{const panel=document.createElement('div');panel.className='assessment-step-panel';panel.dataset.stepPanel=String(i);form.insertBefore(panel,footer);if(i===1&&scenario)panel.append(scenario);panel.append(section);return panel;});
 // Keep a single source/summary pair. It is directly above verification in
 // step one and available through a compact disclosure in later steps.
 const referenceSlot=form.closest('.analysis-workbench')?.querySelector('[data-evidence-reference-slot]');
 if(referenceSlot){const reference=document.createElement('details');reference.className='finding-reference';reference.dataset.findingReference='';reference.innerHTML='<summary>View the source and summary for this finding</summary>';reference.append(referenceSlot);nav.insertAdjacentElement('afterend',reference);}
 // Technical classification is available without forcing every analyst to
 // navigate optional MISP or manual ATT&CK fields.
 const technical=document.createElement('details');technical.className='finding-technical';technical.innerHTML='<summary>ATT&CK techniques and MISP details (optional)</summary>';
 const ai=sections[0].querySelector('[data-attack-ai]'),misp=sections[0].querySelector('.misp-guide');
 if(ai)technical.append(ai);if(attack)technical.append(attack);if(misp)technical.append(misp);panels[0].append(technical);
 // Decision comes first. Confidence is kept together and all original inputs
 // remain in the form, including when their details disclosure is collapsed.
 const decisionPanel=panels[3],confidence=units[3];
 if(decision)decisionPanel.prepend(decision);if(choice)decisionPanel.insertBefore(choice,confidence);
 const certainty=document.createElement('details');certainty.className='finding-confidence';certainty.dataset.findingConfidence='';certainty.innerHTML='<summary>Confidence and unknowns (needed for Retain)</summary>';certainty.append(confidence);decisionPanel.append(certainty);
 const checklist=document.createElement('details');checklist.className='retention-checklist';checklist.dataset.retentionChecklist='';checklist.innerHTML='<summary data-retention-heading>Retain requirements</summary><p class="small">You can defer or exclude with a reason. Retain requires source support, company relevance, confidence and a useful action.</p><ul data-retention-items></ul>';decisionPanel.append(checklist);
 const controls=document.createElement('div');controls.className='assessment-step-controls';controls.innerHTML=`<button class="btn small" type="button" data-action="assessment-back">Back</button><button class="btn primary" type="button" data-action="assessment-next">Continue</button>`;form.insertBefore(controls,footer);
 showAssessmentStep(form,ui.assessmentStep);
}
function syncEvidencePlacement(form){
 const workbench=form.closest('.analysis-workbench'),box=workbench?.querySelector('.evidence-box');
 const inlineSlot=form.querySelector('[data-evidence-comparison-slot]'),referenceSlot=workbench?.querySelector('[data-evidence-reference-slot]');
 if(!box||!inlineSlot||!referenceSlot)return;
 const manual=form.closest('details[data-workflow-detail="manualAssessmentOpen"]');
 const inline=ui.assessmentStep===0&&(!manual||manual.open);
 const destination=inline?inlineSlot:referenceSlot;
 if(box.parentElement!==destination)destination.append(box);
 workbench.classList.toggle('has-inline-comparison',inline);
 const reference=form.querySelector('[data-finding-reference]');if(reference){reference.hidden=inline;if(inline)reference.open=false;}
}
function showAssessmentStep(form,step) {
 ui.assessmentStep=Math.max(0,Math.min(3,step));
 for(const panel of form.querySelectorAll('[data-step-panel]'))panel.hidden=Number(panel.dataset.stepPanel)!==ui.assessmentStep;
 for(const button of form.querySelectorAll('.assessment-steps [data-step]')){const active=Number(button.dataset.step)===ui.assessmentStep;button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');}
 form.querySelector('[data-action="assessment-back"]').hidden=ui.assessmentStep===0;
 form.querySelector('[data-action="assessment-next"]').hidden=ui.assessmentStep===3;
 const save=form.querySelector('.form-footer button[type="submit"]');if(save)save.innerHTML=`${icon('check')}${ui.assessmentStep===3?'Save decision & continue':'Save progress'}`;
 syncEvidencePlacement(form);
 refreshRetentionChecklist(form);
}
function refreshRetentionChecklist(form){
 const root=form.querySelector('[data-retention-checklist]');if(!root)return;
 try{
  const record=repo().get('run',form.querySelector('[name="run_id"]').value),b=data('baseline',record.data.baseline_id),c=b.candidates.find(x=>x.id===form.querySelector('[name="candidate_id"]').value);if(!c)return;
  const a=serializeAssessment(form),issues=C.retentionIssues(c,a,b.profile,b.sources,b.ruleset.require_translation_fields??false,b.ruleset);
  root.querySelector('[data-retention-heading]').textContent=issues.length?'Retain: '+issues.length+' remaining requirement(s)':'Retain: all required information entered';
  root.querySelector('[data-retention-items]').innerHTML=issues.length?issues.map(i=>'<li>'+h(i)+'</li>').join(''):'<li>Check the accuracy of your assessment before retaining.</li>';
  if(a.analyst_decision==='retain'){root.open=true;const confidence=form.querySelector('[data-finding-confidence]');if(confidence&&issues.some(i=>/confidence/i.test(i)))confidence.open=true;}
 }catch{}
}
function workspaceCases(){
 const runs=ownRuns().slice(0,6);
 return '<div class="workspace-case-list"><div class="workspace-section-label"><span>Your analyses</span>'+btn('','new-run','aria-label="Start an independent analysis" title="Start an independent analysis"','workspace-icon-button','plus')+'</div>'+(runs.length?runs.map(r=>{
  const current=ui.page==='analysis'&&ui.runId===r.id;
  return '<button type="button" class="workspace-case-row '+(current?'selected':'')+'" data-action="open-run" data-id="'+h(r.id)+'" '+(current?'aria-current="true"':'')+' title="'+h(r.data.name)+'">'+icon('file')+'<span class="workspace-case-label"><strong>'+h(r.data.campaign)+'</strong><small>'+h(r.data.name)+'</small></span><span class="workspace-case-status '+(r.data.status==='complete'?'complete':'')+'" aria-label="'+h(r.data.status)+'" title="'+h(r.data.status)+'"></span></button>';
 }).join(''):'<p class="workspace-sidebar-empty">Your saved analyses will appear here.</p>')+'</div>';
}
function render() {
 const icons={intelligence:'chart',combined:'layers',attackLibrary:'layers',about:'info',overview:'grid',guide:'info',example:'book',sources:'book',evidence:'file',cases:'layers',analysis:'compass',review:'check',configuration:'sliders',validation:'chart',exports:'download'};
 const nav=(keys)=>keys.map(key=>`<a href="#/${key}" data-nav="${key}" class="nav-link ${ui.page===key?'active':''}" ${ui.page===key?'aria-current="page"':''}>${icon(icons[key])}<span>${h(pages[key])}</span></a>`).join('');
 let body;try{body=({intelligence:intelligencePage,combined:combinedPage,attackLibrary:attackLibraryPage,about:aboutWorkflowPage,overview:overviewPage,guide:guidePage,example:examplePage,sources:sourcesPage,evidence:evidencePage,cases:casesPage,analysis:analysisPage,review:reviewPage,configuration:configurationPage,validation:validationPage,exports:exportsPage}[ui.page]??overviewPage)();}catch(error){body=head('Workspace','Unable to display this view','Your saved data is still available.')+alert(h(error.message),'error')+btn('Download backup','backup','','','download');}
 const activeRun=ui.page==='analysis'&&ui.runId?ownRuns().find(r=>r.id===ui.runId):null;
 const initials=actor.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'A';
 app.innerHTML=`<div class="app-shell figma-workspace"><header class="workspace-topbar"><div class="topbar-location"><button class="mobile-menu" type="button" data-action="toggle-menu" aria-label="Toggle navigation" aria-expanded="${ui.mobileMenu}" aria-controls="workspace-navigation">${icon('menu')}</button><a class="workspace-logo" href="#/overview" data-nav="overview" aria-label="Project Zidane home"><span class="brand-symbol" aria-hidden="true">Z</span><strong>Zidane</strong></a><span class="topbar-divider">/</span><span class="workspace-crumb">${h(pages[ui.page])}</span>${activeRun?`<span class="topbar-divider case-crumb">/</span><strong class="workspace-active-case">${h(activeRun.data.campaign)}</strong>`:''}</div><div class="topbar-actions"><div class="saved-state" id="save-status"><span class="dot"></span>Saved on this device</div><div class="actor-control"><span class="workspace-avatar" aria-hidden="true">${h(initials)}</span><div><label for="actor-name">Analyst name</label><input id="actor-name" name="actor" value="${h(actor)}" aria-label="Analyst or reviewer name" placeholder="Your name" maxlength="80" title="Local analyst or reviewer label; this is not an authenticated account."></div></div></div></header><aside class="app-sidebar"><nav id="workspace-navigation" class="workspace-navigation ${ui.mobileMenu?'open':''}" aria-label="Primary navigation"><div class="sidebar-project"><div class="sidebar-project-icon">${icon('layers')}</div><div><strong>Project Zidane</strong><small>Intelligence workspace</small></div></div><div class="sidebar-create">${btn('Add a report','create-case','','primary','plus')}</div><div class="nav-group-label">Workspace</div>${nav(['overview','intelligence','analysis','review','combined','exports'])}${workspaceCases()}<div class="nav-group-label resources-label">Resources</div>${nav(['about','example'])}<div class="sidebar-note"><span class="dot"></span><div><strong>Local workspace</strong><small>Research prototype</small></div></div></nav></aside><div class="app-main"><main class="content" id="main">${!storage.persistent?alert('This session cannot save to browser storage. Keep a workspace backup before closing the page.','warning'):''}${body}<footer class="application-footer"><span>Project Zidane is fictional. Source evidence and analyst judgments are kept separate.</span><span>Browser-based research prototype</span></footer></main></div></div>${modalHtml()}`;
 setupAssessmentSteps();
 refreshAttackAiPanels();
 refreshConnectionPanels();
 refreshSectionAiPanels();
 const inline=app.querySelector('[data-inline-attack]');
 if(inline){const details=inline.closest('details');if(details)details.addEventListener('toggle',()=>{if(details.open&&inline.querySelector('[name="inline-attack-category"]').disabled&&!inline.querySelector('[data-action="inline-attack-load"]').disabled)loadInlineAttack(inline);});if(details?.open&&getAttackCatalog(inline.querySelector('[name="inline-attack-domain"]').value))loadInlineAttack(inline);}
 updateStorageStatus();
 if(isAttackView())ensureAttackCatalog();
 const dialog=document.querySelector('#editor-dialog');if(dialog){dialog.showModal();dialog.addEventListener('cancel',event=>{event.preventDefault();if(allowLeave()){cancelDiscovery();ui.modal=null;dirty=false;render();}});}
}

function serializeAssessment(form) {
 const fd=new FormData(form),a=C.blankAssessment();
 for(const key of Object.keys(a))if(typeof a[key]==='string')a[key]=String(fd.get(key)??'').trim();
 a.profile_asset_ids=fd.getAll('profile_asset_ids').map(String);a.tags=splitList(fd.get('tags'));a.attack_ids=splitList(fd.get('attack_ids'));
 a.evidence_confidence={level:fd.get('evidence_level'),reason:String(fd.get('evidence_confidence_reason')??'').trim()};
 a.relevance_confidence={level:fd.get('relevance_level'),reason:String(fd.get('relevance_confidence_reason')??'').trim()};a.essential_unknowns=fd.has('essential_unknowns');return a;
}
const splitList=value=>[...new Set(String(value??'').split(',').map(s=>s.trim()).filter(Boolean))];
async function askCaseAI({baseline,candidateIds,question,model,onProgress=()=>{},onText=()=>{}}){
 if(model!=='cloud')return assistant.ask({baseline,candidateIds,question,model,onProgress,onText});
 const ids=[...new Set(candidateIds)];const candidates=baseline.candidates.filter(c=>ids.includes(c.id));
 if(!ids.length||candidates.length!==ids.length)throw Error('Select valid source evidence.');
 const sources=Object.fromEntries(candidates.map(c=>[c.source_id,baseline.sources[c.source_id]]));
 const context={campaign:baseline.campaign,profile:baseline.profile,ruleset:baseline.ruleset,sources,candidates};
 onProgress({text:'Sending selected evidence to OpenAI…'});
 const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task:'ask',baseline:context,candidateIds:ids,question}),signal:AbortSignal.timeout(55000)});
 const result=await response.json().catch(()=>({error:'Cloud AI is unavailable on this host.'}));
 if(!response.ok||typeof result.draft?.answer!=='string'||!result.draft.answer.trim())throw Error(result.error||'No usable AI draft was returned.');
 return result.draft.answer.trim();
}
async function analyzeWithAssistant(form, values) {
 if(websiteBusy||combinedAi.pending||assistantState.pending||triageAi.pending||filterBusy||assistant.running){notify('Finish the current AI request first.',true);return;}
 const panel=form.closest('.assistant-panel'),runId=panel.dataset.run,candidateId=panel.dataset.candidate||null,section=panel.dataset.section||'evidence';
 const run=repo().get('run',runId).data,baseline=data('baseline',run.baseline_id);
 const scope=values['assistant-scope'], ids=scope==='case'?baseline.candidates.map(c=>c.id):[scope==='passage'?candidateId:scope];
 const question=String(values['assistant-question']??'').trim(), model=values['assistant-model'];
 const submit=form.querySelector('button[type="submit"]');
 const matches=()=>{const current=document.querySelector('.assistant-panel');return current?.dataset.run===runId&&(current.dataset.section||'evidence')===section&&(section!=='evidence'||scope==='case'||current.dataset.candidate===candidateId)?current:null;};
 const showStatus=text=>{assistantState.status=text;const node=matches()?.querySelector('#assistant-status');if(node)node.textContent=text;};
 const showText=text=>{const current=matches(),box=current?.querySelector('#assistant-result'),output=current?.querySelector('#assistant-output');if(box&&output){box.hidden=false;output.textContent=text;}};
 assistantState.pending=true;assistantState.activity={runId,candidateId,scope,section};assistantState.result=null;submit.disabled=true;showStatus('Preparing analysis…');
 for(const button of panel.querySelectorAll('#assistant-download,#assistant-copy'))button.disabled=true;
 const oldResult=panel.querySelector('#assistant-result');if(oldResult)oldResult.hidden=true;
 try {
  const answer=await askCaseAI({baseline,candidateIds:ids,question,model,onProgress:r=>showStatus(r.text||'Analyzing evidence…'),onText:showText});
  const modelLabel=assistantModels.find(m=>m[0]===model)?.[1]??model;
  assistantState.result={runId,candidateId,scope,section,ids,question,modelLabel,answer,caseName:baseline.name,fingerprint:baseline.fingerprint};
  const meta=matches()?.querySelector('#assistant-result-meta');if(meta)meta.textContent=`${modelLabel} · ${ids.join(', ')}`;
  for(const button of matches()?.querySelectorAll('#assistant-download,#assistant-copy')??[])button.disabled=false;
  showText(answer);showStatus('Draft ready. Review it against the original reporting.');
 } catch(error) {
  const incomplete=matches()?.querySelector('#assistant-result');if(incomplete)incomplete.hidden=true;
  showStatus('Analysis could not be completed.');
  notify(error?.message||'AI analysis could not start. Check the AI engine or try again.',true);
 } finally {
  assistantState.pending=false;submit.disabled=false;
  const active=document.querySelector('.assistant-panel');
  const current=active?.querySelector('button[type="submit"]');if(current)current.disabled=false;
  if(active&&!matches()){const status=active.querySelector('#assistant-status');if(status)status.textContent='';}
 }
}
document.addEventListener('submit',async event=>{
 const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();if(busy)return;
 const values=Object.fromEntries(new FormData(form)),revision=Number(values.revision??0),kind=form.dataset.form;
 if(kind==='assistant'){await analyzeWithAssistant(form,values);return;}
 if(kind==='triage-ai'){try{await analyzeTriage(form,values);}catch(error){notify(error.message,true);}return;}
 if(kind==='triage-weights'){try{await saveWeights(Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map(k=>[k,values[k]===''?NaN:Number(values[k])])));}catch(error){notify(error.message,true);}return;}
 if(kind==='attack-add'){
   const summaryDraft=captureAttackSummaryDraft();
  if(!actor.trim()){notify('Enter your analyst name before adding a technique.',true);return;}
  const id=String(values['attack-technique']??''),tactic=String(values['attack-tactic']??'all'),passage=String(values['attack-passage']??'');
  const domain=String(values['attack-domain']??''),support=String(values['attack-support']??'').trim();
  const catalog=getAttackCatalog(domain),selected=techniqueById(catalog,id),category=catalog?.tactics.find(t=>t.id===tactic);
  if(!selected||domain!==ui.attackDomain||(category&&!selected.tactics.includes(category.shortname))||!support||support.length>1800){
   notify('Choose a catalog technique and explain which report evidence supports it (up to 1,800 characters).',true);return;
  }
  const current=repo().get('run',values.run_id),baseline=data('baseline',current.data.baseline_id);
  if(!baseline.candidates.some(c=>c.id===passage)){notify('Choose a passage from this case.',true);return;}
  await commit(r=>{
   const record=r.get('run',values.run_id),existing=record.data.assessments[passage];
   const a=C.mergedAssessment(existing),marker='ATT&CK '+id+':';
   if(a.attack_ids.includes(id))throw new Error('This technique is already mapped to that passage. Review it or remove it before adding it again.');
   a.attack_ids=[...a.attack_ids,id];
   a.notes=[a.notes,`${marker} ${selected.name} [${domain}] — ${support}`].filter(Boolean).join('\n');
   return C.saveAssessment(r,values.run_id,passage,a,actor,record.revision);
  },'ATT&CK technique mapped to the source passage. Check its accuracy before using the report.');
  restoreAttackSummaryDraft(summaryDraft);
  return;
 }
 if(!actor.trim()){notify('Enter your analyst or reviewer name before saving.',true);return;}
 if(kind==='paste-import'){try{stageImportFiles([{name:'Pasted JSON',payload:JSON.parse(values.json)}]);}catch(error){notify(error.message,true);}return;}
 try{
  if(kind==='create-case'||kind==='add-passage'){
    if(websiteBusy||filterBusy)throw Error('Finish the AI analysis before saving.');
   const passages=[...form.querySelectorAll('[data-case-passage]')].map(section=>{const i=section.dataset.casePassage;return {title:values[`passage_title_${i}`]??'',quote:values[`passage_quote_${i}`]??'',observation:values[`passage_observation_${i}`]??'',location:values[`passage_location_${i}`]??''};}).filter(p=>Object.values(p).some(value=>String(value).trim()));
   if(kind==='create-case')await commit(async r=>{const c=await C.createCaseFromReport(r,{name:values.case_name,url:values.case_url,sourceTitle:values.case_source_title,publisher:values.case_publisher,published:values.case_published,profileVersion:values.profile_version,ruleVersion:values.rules_version,passages},actor);return C.createRun(r,c.id,`${c.data.name} · CTI review`,actor);},passages.length?'Case created. Review the first finding to begin.':'Case created. Your source link is saved.',result=>{ui.runId=result.id;ui.candidateId=null;ui.analysisTab='assessment';ui.assessmentStep=0;ui.page='analysis';location.hash='/analysis';});
   else await commit(r=>C.addPassagesToDraft(r,values.run_id,passages,actor,revision,{url:values.case_url,title:values.case_source_title,publisher:values.case_publisher}),'Source and findings saved.',result=>{const b=data('baseline',result.data.baseline_id);ui.candidateId=passages.length?b.candidates[b.candidates.length-passages.length]?.id??null:ui.candidateId;ui.analysisTab='assessment';ui.assessmentStep=0;});
  }
  else if(kind==='source')await commit(r=>{
   if(!values.title.trim()||!values.publisher.trim()||!values.coverage_notes.trim()||!C.validUrl(values.url))throw new Error('Provide a title, publisher, coverage notes and valid HTTP(S) URL.');
   const id=values.id||C.newId('source'),existing=values.id?r.get('source',id).data:{};
   return r.save('source',id,{id,title:values.title.trim(),publisher:values.publisher.trim(),published:values.published.trim()||'Unknown',url:values.url.trim(),coverage:values.coverage,coverage_notes:values.coverage_notes.trim(),source_reliability:sourceGrades({source_reliability:values.source_reliability}).reliability,information_credibility:sourceGrades({information_credibility:values.information_credibility}).credibility,synthetic:existing.synthetic??false},actor,'source.saved',revision);
  },'Source saved. Existing frozen inputs are unchanged.');
  else if(kind==='candidate')await commit(r=>{
   if(!values.campaign.trim()||!values.title.trim())throw new Error('Campaign and a neutral behavior title are required.');r.get('source',values.source_id);
   const id=values.id||C.newId('candidate');return r.save('candidate',id,{id,campaign:values.campaign.trim(),title:values.title.trim(),source_id:values.source_id,source_location:values.source_location.trim(),quote:values.quote.trim(),observation:values.observation.trim(),preparer_notes:values.preparer_notes.trim()},actor,'candidate.saved',revision);
  },'Evidence draft saved. Freeze a new case to use this version.');
  else if(kind==='freeze')await commit(async r=>{if(!values.campaign||!r.list('candidate').some(c=>c.data.campaign===values.campaign))throw new Error('Choose a campaign with prepared evidence.');const b=await C.freezeCase(r,values.campaign.trim(),values.name,values.profile_version,values.rules_version,actor);return C.createRun(r,b.id,`${b.data.name} · CTI review`,actor);},'Case created from the saved evidence. Start your analysis.',result=>{ui.runId=result.id;ui.candidateId=null;ui.analysisTab='assessment';ui.assessmentStep=0;ui.page='analysis';location.hash='/analysis';});
  else if(kind==='new-run')await commit(r=>C.createRun(r,values.baseline_id,values.name,actor),'Independent run created with blank judgments.',result=>{ui.runId=result.id;ui.candidateId=null;ui.analysisTab='about';ui.assessmentStep=0;ui.page='analysis';location.hash='/analysis';});
  else if(kind==='assessment'){const a=serializeAssessment(form),advance=ui.assessmentStep===3;if(form.dataset.aiAssessmentDraft==='true'&&!window.confirm('Have you reviewed all four AI-filled sections, checked the source quotation and Zidane context, and confirmed the proposed decision or corrected it? Save these as your analyst judgment?'))return;await commit(r=>C.saveAssessment(r,values.run_id,values.candidate_id,a,actor,revision),'Assessment saved and evaluated against the case guidelines.',result=>{if(!advance)return;const run=result.data,b=data('baseline',run.baseline_id);if(caseProgress(b,run).pending.some(c=>c.id===values.candidate_id))return;const next=nextCaseStep(b,run);ui.analysisTab=next.tab;ui.candidateId=next.candidate??null;ui.assessmentStep=0;});}
  else if(kind==='summary'){const tab=ui.analysisTab;await commit(r=>C.saveSummary(r,values.run_id,Object.fromEntries(Array.from({length:7},(_,i)=>[String(i),values[`q${i}`]??repo().get('run',values.run_id).data.summary[String(i)]??''])),actor,revision),'Case answers saved.',result=>{const ids=tab==='attack'?[3]:tab==='zidane-summary'?[4,5,6]:[0,1,2];if(ids.every(i=>result.data.summary[String(i)]?.trim()))ui.analysisTab=tab==='attack'?'zidane-summary':tab==='zidane-summary'?'report':'attack';});}
  else if(kind==='complete')await commit(r=>C.completeRun(r,values.run_id,Number(values.elapsed_minutes),actor,revision),'Analysis finished. Share it with a different reviewer.',result=>{ui.exportRun=result.id;ui.page='exports';location.hash='/exports';});
  else if(kind==='review')await commit(r=>C.reviewCandidate(r,values.run_id,values.candidate_id,values.decision,values.reason,actor,revision),'Review recorded. The original judgment and full review history are preserved.');
  else if(kind==='quality'){
   const v={};for(const k of ['traceability','usefulness','unsupported_initial','unsupported_remaining','missed_relevant','unanswered_questions'])v[k]=Number(values[k]);for(const k of ['traceability_reason','usefulness_reason','notes'])v[k]=values[k];
   await commit(r=>C.saveValidation(r,values.run_id,v,actor,revision),'Reviewer measurements recorded.');
  }else if(kind==='profile'){const p=JSON.parse(values.json);await commit(r=>C.saveProfile(r,p,actor),'New profile version saved.',result=>{ui.profileVersion=result.id;});}
  else if(kind==='rules'){const p=JSON.parse(values.json);await commit(r=>C.saveRules(r,p,actor),'New instruction-set version saved.',result=>{ui.rulesVersion=result.id;});}
  else if(kind==='disagreement')await commit(r=>C.logDisagreement(r,C.compareRuns(r,values.left,values.right),values.candidate_id,values.cause,values.note,actor),'Disagreement and follow-up recorded.');
 }catch(error){notify(error.message,true);}
});
document.addEventListener('click',async event=>{
 const evidence=event.target.closest('[data-combined-evidence]');if(evidence){event.preventDefault();const register=document.querySelector('[data-evidence-register]');if(register)register.open=true;document.getElementById('evidence-'+evidence.dataset.combinedEvidence)?.scrollIntoView({block:'center'});return;}
 const nav=event.target.closest('[data-nav]');if(nav){event.preventDefault();navigate(nav.dataset.nav);return;}
 const target=event.target.closest('[data-action]');if(!target||busy)return;const action=target.dataset.action,id=target.dataset.id;
 try{
  if(['assessment-next','assessment-back','assessment-step'].includes(action)){
   const form=target.closest('form[data-form="assessment"]'),step=action==='assessment-step'?Number(target.dataset.step):ui.assessmentStep+(action==='assessment-next'?1:-1);showAssessmentStep(form,step);
  }
  else if(action==='navigate')navigate(target.dataset.page);
  else if(action==='open-attack')navigate('analysis',{analysisTab:'attack',runId:ownRuns()[0]?.id??null});
  else if(action==='toggle-menu'){ui.mobileMenu=!ui.mobileMenu;document.querySelector('#workspace-navigation')?.classList.toggle('open',ui.mobileMenu);target.setAttribute('aria-expanded',String(ui.mobileMenu));}
  else if(action==='backup')backup();
  else if(action==='reset-weights'){await saveWeights({...DEFAULT_WEIGHTS});}
  else if(action==='generate-combined'){await generateCombined();}
  else if(action==='combined-tab'){if(!['build','example','saved'].includes(target.dataset.tab)||!allowLeave())return;ui.combinedTab=target.dataset.tab;ui.combinedSavedId=null;render();window.scrollTo({top:0});}
  else if(action==='open-combined-saved'){savedCombined(id);ui.combinedTab='saved';ui.combinedSavedId=id;render();window.scrollTo({top:0});}
  else if(action==='save-combined'||action==='save-combined-example'){await saveCombinedFile(await activeCombinedFile());}
  else if(action==='download-saved-combined'){shareCombinedFile(savedCombined(id));}
  else if(action==='export-combined-json'){shareCombinedFile(await activeCombinedFile());}
  else if(action==='export-report-pack'){download('zidane_all_reports.json',C.jsonText(await makeReportPack(repo())));notify('All case reports downloaded as one importable file.');}
  else if(action==='merge-combined-cases'){const file=savedCombined(id);await commit(r=>mergeSupportingFiles(r,file,actor),'Supporting cases and analyses imported. Existing conflicting records were not overwritten.',()=>{ui.combinedTab='build';ui.combinedSelection=null;ui.combinedSavedId=null;});}
  else if(action==='print-combined'){printSnapshot(await activeCombinedFile({support:false}));}
  else if(action==='export-combined'){const file=await activeCombinedFile({support:false});download('zidane_combined_threat_assessment.md',reportText(file),'text/markdown;charset=utf-8');notify('Combined assessment downloaded.');}
  else if(action==='export-triage'){download('zidane_intelligence_triage.json',C.jsonText(exportIntelligence(intelligenceView())));notify('Local triage and cross-report context exported. No MISP server contacted.');}
  else if(action==='print-client-report')window.print();
  else if(action==='download-client-report'&&ui.runId){const report=clientReport(C.buildBundle(repo(),ui.runId,true));download('zidane_case_report.md',clientReportMarkdown(report),'text/markdown;charset=utf-8');}
  else if(action==='remove-attack-mapping'){
   if(!ui.runId||!id)return;
   const passage=target.dataset.passage,run=repo().get('run',ui.runId),summaryDraft=captureAttackSummaryDraft();
   if(!run.data.assessments[passage]?.attack_ids.includes(id))return;
   await commit(r=>{
    const current=r.get('run',ui.runId),a=C.mergedAssessment(current.data.assessments[passage]);
    a.attack_ids=a.attack_ids.filter(value=>value!==id);
    a.notes=a.notes.split('\n').filter(line=>!line.startsWith('ATT&CK '+id+':')).join('\n');
    return C.saveAssessment(r,ui.runId,passage,a,actor,current.revision);
   },'Technique mapping removed. Review the methods summary before sharing.');
   restoreAttackSummaryDraft(summaryDraft);
  }
  else if(action==='find-evidence'){try{await findEvidence(target);}catch(error){const status=target.closest('[data-discovery]')?.querySelector('[data-discovery-status]');if(status)status.textContent=discoveryError(error);else throw error;}}
  else if(action==='save-discovered'){await saveDiscovered(target);}
  else if(action==='find-pasted-evidence'){try{await findPastedEvidence(target);}catch(error){const status=target.closest('[data-discovery]')?.querySelector('[data-discovery-status]');if(status)status.textContent=discoveryError(error);else throw error;}}
  else if(action==='ai-filter'){await generateAssessmentDraft(target);}
  else if(action==='ai-apply'){applyFilterDraft(target);}
  else if(action==='ai-review-decision'){const form=target.closest('.assessment-panel')?.querySelector('form[data-form="assessment"]');if(form)showAssessmentStep(form,3);}
  else if(action==='select-evidence-finding'){const run=ui.runId&&data('run',ui.runId),b=run&&data('baseline',run.baseline_id);if(!b?.candidates.some(c=>c.id===id)||ui.candidateId===id||!allowLeave())return;ui.candidateId=id;ui.assessmentStep=0;ui.evidenceLibraryOpen=false;dirty=false;render();document.querySelector('.evidence-selection')?.scrollIntoView({block:'start',behavior:'smooth'});}
  else if(action==='draft-attack-summary'){await draftAttackSummary(target);}
  else if(action==='apply-attack-summary'){const panel=target.closest('[data-attack-summary-ai]'),record=repo().get('run',panel.dataset.run),b=data('baseline',record.data.baseline_id),entry=sectionAiDrafts.get(sectionAiKey(record,b,'attack')),form=panel.closest('form[data-form="summary"]');if(!entry?.draft||String(record.revision)!==panel.dataset.revision||b.fingerprint!==panel.dataset.fingerprint)throw Error('Generate a fresh summary.');if(form.querySelector('[name="q3"]').value.trim()&&!window.confirm('Replace the current methods answer with the generated draft?'))return;applyAttackSummary(entry,form);refreshAttackSummaryAi();}
  else if(action==='generate-section-ai'){await generateSectionAi(target);}
  else if(action==='apply-section-ai'){applySectionAi(target);}
  else if(action==='generate-connection-ai'){await generateConnectionAi(target);}
  else if(action==='apply-connection-ai'){applyConnectionAi(target);}
  else if(action==='find-ai-techniques'){await generateAttackAi(target);}
  else if(action==='accept-ai-technique'){await acceptAttackAi(target);}
   else if(action==='use-findings'){fillSummaryFromFindings(target.closest('form[data-form="summary"]'));}
  else if(action==='inline-attack-load'){await loadInlineAttack(target.closest('[data-inline-attack]'));}
  else if(action==='inline-attack-add'||action==='inline-attack-remove'){updateInlineAttack(target.closest('[data-inline-attack]'),action,id);}
  else if(action==='retry-attack'){attackLoadError='';if(refreshCaseAttackPicker())ensureAttackCatalog();else render();}
  else if(action==='download-volt-example')download('zidane_volt_typhoon_worked_example.md',exampleMarkdown(),'text/markdown;charset=utf-8');
  else if(action==='copy-assistant'&&assistantState.result){await navigator.clipboard.writeText(assistantState.result.answer);notify('AI draft copied. Verify it before adding it to your assessment.');}
   else if(action==='download-assistant'&&assistantState.result){const r=assistantState.result;download('zidane_ai_draft.txt',`AI draft — check against the source\nCase: ${r.caseName}\nFingerprint: ${r.fingerprint}\nEvidence: ${r.ids.join(', ')}\nModel: ${r.modelLabel}\nQuestion: ${r.question}\n\n${r.answer}\n`,'text/plain;charset=utf-8');}
  else if(action==='goto-import'){navigate('exports');document.querySelector('#import-panel')?.scrollIntoView({block:'center',behavior:'smooth'});}
  else if(action==='open-run'||action==='resume-case'){const run=data('run',id),b=data('baseline',run.baseline_id),next=nextCaseStep(b,run);navigate('analysis',{runId:id,analysisTab:next.tab,assessmentStep:0,candidateId:next.candidate??null});}
  else if(action==='open-exports')navigate('exports',{exportRun:id});
  else if(['new-run','create-case','add-passage','edit-source','edit-candidate','freeze-case'].includes(action)){
   if(!allowLeave())return;cancelDiscovery();ui.modal={type:({'new-run':'run','create-case':'create-case','add-passage':'add-passage','edit-source':'source','edit-candidate':'candidate','freeze-case':'freeze'})[action],id,caseId:target.dataset.case};dirty=false;render();
  }else if(action==='add-case-passage'){
   const form=target.closest('form[data-form="create-case"],form[data-form="add-passage"]'),index=Number(form.dataset.nextPassage);form.dataset.nextPassage=String(index+1);form.querySelector('#case-passages').insertAdjacentHTML('beforeend',newCasePassage(index));dirty=true;updateStorageStatus();form.querySelector(`[name="passage_title_${index}"]`)?.focus();
  }else if(action==='remove-case-passage'){
   const section=target.closest('[data-case-passage]');if([...section.querySelectorAll('input,textarea')].some(el=>el.value.trim())&&!window.confirm('Remove this passage and its unsaved text?'))return;section.remove();dirty=true;updateStorageStatus();
  }else if(action==='close-modal'){if(allowLeave()){cancelDiscovery();ui.modal=null;dirty=false;render();}}
  else if(action==='tab'){if(!allowLeave())return;ui[target.dataset.group]=target.dataset.tab;dirty=false;render();}
  else if(action==='export-case')download(`zidane_${id}_neutral.json`,C.jsonText(C.caseInterchange(data('baseline',id))));
  else if(action==='export-run-file'){
   const bundle=C.buildBundle(repo(),ui.exportRun,ui.reviewedExport),format=target.dataset.format;
   const content=format==='json'?C.jsonText(bundle):format==='csv'?C.csvText(bundle):C.markdownText(bundle);
   download(`zidane_${ui.exportRun}_${ui.reviewedExport?'reviewed':'initial'}.${format}`,content,format==='json'?'application/json':format==='csv'?'text/csv;charset=utf-8':'text/markdown;charset=utf-8');
  }else if(action==='export-misp'){
   const runId=id||ui.exportRun||ui.runId, bundle=C.buildBundle(repo(),runId,true),payload=await C.mispPayload(bundle);
   download(`zidane_${runId}_misp.json`,C.jsonText(payload));notify('MISP event downloaded. Import it in your authorized MISP instance.');
  }else if(action==='export-analysis-share'){
   const runId=id||ui.exportRun||ui.runId;download(`zidane_${runId}_analysis.json`,C.jsonText(C.buildBundle(repo(),runId,true)));notify('Analysis downloaded for a teammate.');
  }else if(action==='open-run-finish'){
   navigate('analysis',{runId:id,analysisTab:'complete',candidateId:null});
  }else if(action==='open-review-run'){
   navigate('review',{reviewRunId:id,reviewCandidateId:null,reviewTab:'records'});
  }else if(action==='export-comparison'){
   const comparison=C.compareRuns(repo(),ui.leftRun,ui.rightRun),logs=records('disagreement').map(r=>r.data).filter(d=>[d.left_run,d.right_run].includes(ui.leftRun)&&[d.left_run,d.right_run].includes(ui.rightRun));download('zidane_comparison.json',C.jsonText({...comparison,disagreements:logs}));
  }else if(action==='import-files')await importSelected();
  else if(action==='reload'){
   if(!allowLeave())return;const current=await storage.load();if(current){envelope=current;state=current.workspace;applyWorkspaceWeights();otherTab=false;dirty=false;render();notify('Loaded the current saved workspace.');}
  }
 }catch(error){notify(error.message,true);}
});
document.addEventListener('input',event=>{
 if(event.target.name==='paste_article_text'){
  const panel=event.target.closest('[data-discovery]'),count=panel?.querySelector('[data-paste-count]');
  if(count)count.textContent=event.target.value.length.toLocaleString()+' / '+MAX_PASTED_ARTICLE.toLocaleString()+' characters'+(event.target.value.trim().length>MAX_PASTED_ARTICLE?' — paste a shorter portion':'');
 }
});
document.addEventListener('input',event=>{const form=event.target.closest('form[data-form]');if(form?.dataset.form==='summary'&&event.target.name==='q3')event.target.dataset.edited='true';if(form&&!['assistant','triage-ai','attack-browse'].includes(form.dataset.form)&&!String(event.target.name).startsWith('ai-filter-')&&!['attack-domain','attack-tactic','attack-search','attack-technique','attack-passage'].includes(event.target.name)){dirty=true;updateStorageStatus();}if(form?.dataset.form==='create-case'&&event.target.name==='case_url'){const link=form.querySelector('#case-source-link'),url=event.target.value.trim(),valid=C.validUrl(url);link.hidden=!valid;if(valid)link.href=url;else link.removeAttribute('href');}});
document.addEventListener('input',event=>{
 const assessment=event.target.closest('form[data-form="assessment"]');if(assessment&&ui.assessmentStep===3)refreshRetentionChecklist(assessment);
 const weightsForm=event.target.closest('form[data-form="triage-weights"]');if(weightsForm){const inputs=[...weightsForm.querySelectorAll('input[type="number"]')],total=inputs.reduce((sum,input)=>sum+Number(input.value),0);const label=weightsForm.querySelector('[data-weight-total]');label.textContent='Total: '+total+'% (must equal 100%)';const valid=total===100&&inputs.every(input=>input.value!==''&&input.validity.valid);weightsForm.querySelector('button[type="submit"]').disabled=!valid;}
 if(event.target.name==='attack-search')attackChoices(event.target.closest('form'));
 if(event.target.name==='inline-attack-search')inlineAttackChoices(event.target.closest('[data-inline-attack]'));
});
document.addEventListener('change',async event=>{
 const target=event.target;if(busy)return;
 try{
  if(target.matches('[data-combined-campaign],[data-combined-drafts]')){ui.combinedSelection=[...document.querySelectorAll('[data-combined-campaign]:checked')].map(el=>el.value);ui.combinedIncludeDrafts=!!document.querySelector('[data-combined-drafts]')?.checked;combinedAi.draft=null;combinedAi.status=combinedAi.pending?'Selection changed; the current draft will not be used.':'';render();return;}
  if(target.name==='analyst_decision'){const form=target.closest('form[data-form="assessment"]');if(form){dirty=true;updateStorageStatus();refreshRetentionChecklist(form);}return;}
  if(target.name==='ai-filter-engine')return;
  if(target.name==='inline-attack-domain'){const panel=target.closest('[data-inline-attack]');panel.querySelector('[data-action="inline-attack-load"]').hidden=false;await loadInlineAttack(panel);return;}
  if(['inline-attack-category','inline-attack-technique'].includes(target.name)){inlineAttackChoices(target.closest('[data-inline-attack]'));return;}
  if(target.name==='attack-domain'){if(ui.page==='analysis'&&ui.analysisTab==='attack'&&ui.runId){ui.attackDomain=target.value;ui.attackTactic='all';attackLoadError='';if(refreshCaseAttackPicker()){ensureAttackCatalog();return;}}if(!allowLeave()){target.value=ui.attackDomain;return;}ui.attackDomain=target.value;ui.attackTactic='all';attackLoadError='';dirty=false;render();return;}
  if(target.name==='attack-tactic'){ui.attackTactic=target.value;attackChoices(target.closest('form'));return;}
  if(target.name==='attack-technique'){attackChoices(target.closest('form'));return;}
  if(target.name==='assistant-prompt'){
   const instructions={summary:'Summarize what happened, who or what was targeted, and which facts the saved source passages support. Cite passage IDs and locations.',timeline:'Outline the reported sequence of attacker actions, and distinguish documented facts from unknown details.',map:'Identify any MITRE ATT&CK techniques supported directly by these passages. Explain each candidate technique, its evidence passage and source location. Do not guess IDs; say when none can be verified.',methods:'Explain the attacker methods in everyday language, using only the saved report passages.',connection:'Based on the evidence and Zidane company context, explain possible exposure and what assumptions are still unconfirmed.',actions:'Suggest two specific defensive checks for Zidane that logically follow from the evidence. Name missing information and avoid claiming Zidane was targeted.'};
   const question=target.closest('form')?.querySelector('[name="assistant-question"]');if(question)question.value=instructions[target.value]??question.value;
   return;
  }
  if(target.id==='actor-name'){
   const next=target.value.trim();if(!next){target.value=actor;notify('Enter a name to label analyst and reviewer actions.',true);return;}if(!allowLeave()){target.value=actor;return;}
   actor=next;try{localStorage.setItem('zidane-actor',actor);}catch{}dirty=false;ui.runId=null;ui.reviewRunId=null;render();return;
  }
  if(target.id==='import-files'){
   const selected=[...target.files];if(!selected.length)return;if(!allowLeave()){target.value='';return;}
   const imported=[];for(const file of selected){if(file.size>50*1024*1024)throw new Error('Choose JSON files no larger than 50 MB.');const payload=JSON.parse(await file.text());if(!SHARE_SCHEMAS.includes(payload.schema))throw new Error(`${file.name} is not a supported Zidane report, case, analysis or workspace export.`);imported.push({name:file.name,payload});}
   if(imported.some(f=>f.payload.schema==='zidane.frontend.workspace.v1')&&imported.length>1)throw new Error('Restore one complete workspace backup at a time. Case and analysis files can be imported together.');
   stageImportFiles(imported);return;
  }
  if(target.name==='reviewed_view'){if(!allowLeave()){target.checked=ui.reviewedExport;return;}ui.reviewedExport=target.checked;render();return;}
  const change=target.dataset.change;if(!change)return;
  const map={'triage-capacity':'triageCapacity','triage-filter':'triageFilter','active-run':'runId','candidate':'candidateId','review-run':'reviewRunId','review-candidate':'reviewCandidateId','profile-version':'profileVersion','rules-version':'rulesVersion','campaign':'evidenceCampaign','compare-left':'leftRun','compare-right':'rightRun','export-run':'exportRun'};
  if(!allowLeave()){if(map[change]&&ui[map[change]]!=null)target.value=ui[map[change]];return;}dirty=false;
  if(map[change])ui[map[change]]=target.value;
  if(change==='active-run'){const run=data('run',ui.runId),b=data('baseline',run.baseline_id),next=nextCaseStep(b,run);ui.analysisTab=next.tab;ui.candidateId=next.candidate??null;}if(['active-run','candidate'].includes(change)){ui.assessmentStep=0;ui.evidenceLibraryOpen=false;}if(change==='review-run')ui.reviewCandidateId=null;if(change==='compare-left')ui.rightRun=null;render();
 }catch(error){notify(error.message,true);}
});
function stageImportFiles(items) {
 const schemas=SHARE_SCHEMAS;
 for(const item of items)if(!item.payload||typeof item.payload!=='object'||!schemas.includes(item.payload.schema))throw new Error('Choose a supported Zidane report, workspace, case, or analyst JSON export.');
 if(items.some(i=>i.payload.schema==='zidane.frontend.workspace.v1')&&items.length>1)throw new Error('Restore one full workspace backup at a time.');
 ui.imports=items;dirty=false;render();notify('JSON checked. Use the import button to add it to this browser.');
}
async function importSelected() {
 if(!ui.imports.length)throw new Error('Choose an exported JSON file first.');
 const selected=ui.imports;
 if(selected[0].payload.schema==='zidane.frontend.workspace.v1'){
  await C.validateWorkspace(selected[0].payload);await validateArchive(selected[0].payload);if(selected[0].payload.triage_weights!==undefined)validateWeights(selected[0].payload.triage_weights);
  if(!window.confirm('Restore this complete backup? It will replace this browser’s current workspace. Download a current backup first if you need to preserve both.'))return;
  if(busy)return;busy=true;
  try{const saved=await storage.save(C.clone(selected[0].payload),envelope.revision);envelope=saved;state=saved.workspace;applyWorkspaceWeights();ui.imports=[];otherTab=false;dirty=false;channel?.postMessage({revision:saved.revision});render();notify('Workspace restored from the validated browser backup.');}finally{busy=false;}
 }else await commit(async r=>{let result=null,combinedId=null;for(const file of selected){const p=file.payload;if(p.schema===COMBINED_SCHEMA){const saved=await addArchivedReport(r.state,p);combinedId=saved.id;}else if(p.schema===PACK_SCHEMA)result=await mergeSupportingFiles(r,p,actor);else result=await C.importInterchange(r,p,actor);}return {result,combinedId};},'Files imported and validated. Existing conflicting records were not overwritten.',({result,combinedId})=>{ui.imports=[];if(result?.run_id)ui.exportRun=result.run_id;if(combinedId){ui.page='combined';ui.combinedTab='saved';ui.combinedSavedId=combinedId;location.hash='/combined';}});
}
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
document.addEventListener('toggle',event=>{const el=event.target;if(!el.isConnected||!el.matches('details[data-workflow-detail]'))return;ui[el.dataset.workflowDetail]=el.open;if(el.dataset.workflowDetail==='manualAssessmentOpen'){const form=el.querySelector('form[data-form="assessment"]');if(form)syncEvidencePlacement(form);}if((el.dataset.workflowDetail==='attackBrowseOpen'||el.dataset.workflowDetail==='attackManualOpen')&&el.open&&isAttackView())ensureAttackCatalog();},true);
window.addEventListener('hashchange',()=>{const requested=location.hash.slice(2);if(requested===ui.page)return;if(!(requested in pages))return;if(busy){history.replaceState(null,'',`#/${ui.page}`);return;}if(!allowLeave()){history.replaceState(null,'',`#/${ui.page}`);return;}cancelDiscovery();const next=workflowPage(requested);Object.assign(ui,next.options,{page:next.page,modal:null,mobileMenu:false});if(next.page!==requested)history.replaceState(null,'',`#/${next.page}`);dirty=false;render();});

async function boot(){
 try{
  try{storage=await openStorage();}catch{storage=memoryStorage();}
  envelope=await storage.load();
  if(!envelope){const response=await fetch(new URL('./seed.json',import.meta.url));if(!response.ok)throw new Error('Starter data could not be loaded. Refresh the page to try again.');const initial=C.seedWorkspace(await response.json());try{envelope=await storage.save(initial,0);}catch(error){if(error instanceof StaleWorkspaceError)envelope=await storage.load();else throw error;}}
  else {
   // Earlier cases remain untouched; add new starter cases when the brief is available.
   try{const response=await fetch(new URL('./seed.json',import.meta.url));if(response.ok){const updated=C.clone(envelope.workspace);if(await C.addBriefStarterCases(updated,await response.json()))envelope=await storage.save(updated,envelope.revision);}}
   catch(error){if(error instanceof StaleWorkspaceError)envelope=await storage.load();else console.warn('Could not add updated starter cases:',error);}
  }
  state=envelope.workspace;if(state.triage_weights===undefined){const migrated=C.clone(state);migrated.triage_weights=C.clone(ui.triageWeights);try{envelope=await storage.save(migrated,envelope.revision);state=envelope.workspace;}catch(error){if(error instanceof StaleWorkspaceError){envelope=await storage.load();state=envelope.workspace;}else console.warn('Could not save review settings:',error);}}applyWorkspaceWeights();const next=workflowPage(ui.page);if(next.page!==ui.page){Object.assign(ui,next.options,{page:next.page});history.replaceState(null,'',`#/${next.page}`);}render();
 }catch(error){app.innerHTML=`<div class="boot"><span class="boot-symbol">Z</span><h1>The workspace could not open</h1><p>${h(error.message)}</p><p>Refresh the page to try again. Existing browser data has not been cleared.</p></div>`;}
}
boot();
