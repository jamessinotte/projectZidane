import * as C from './core.js';
import {openStorage, memoryStorage, StaleWorkspaceError} from './storage.js';
import {LocalAssistant, MODELS} from './assistant.js';

const app = document.querySelector('#app');
const pages = {overview:'Overview',sources:'Source reports',evidence:'Evidence intake',cases:'Frozen cases',analysis:'Analyst workspace',review:'Review queue',configuration:'Profile & rules',validation:'Compare runs',exports:'Exports & backup'};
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
const title = value => String(value ?? '').replace(/(^|\s)\S/g, s => s.toUpperCase());
const badge = (value, label=value) => `<span class="badge ${['retain','defer','exclude','confirmed','assumption','absent','draft','complete','unassessed','background','partial','design','validation'].includes(value)?value:''}">${h(title(label))}</span>`;
const btn = (label,action,extra='',kind='',symbol='') => `<button type="button" class="btn ${kind}" data-action="${action}" ${extra}>${symbol&&symbol!=='arrow'?icon(symbol):''}${h(label)}</button>`;
const textBtn = (label,action,extra='',symbol='arrow') => `<button type="button" class="text-button" data-action="${action}" ${extra}>${h(label)}${symbol&&symbol!=='arrow'?icon(symbol):''}</button>`;
const option = (value,label,selected,disabled=false) => `<option value="${h(value)}" ${String(selected)===String(value)?'selected':''} ${disabled?'disabled':''}>${h(label)}</option>`;
const select = (name,label,options,value,extra='') => `<div class="field"><label for="f-${name}">${h(label)}</label><select name="${name}" id="f-${name}" ${extra}>${options.map(o=>Array.isArray(o)?option(o[0],o[1],value,o[2]):option(o,title(o),value)).join('')}</select></div>`;
function field(name,label,value='',opts={}) {
 const attrs=`${opts.required?'required':''} ${opts.disabled?'disabled':''}`;
 return `<div class="field ${opts.full?'full':''}"><label for="f-${name}">${h(label)}</label>${opts.rows?`<textarea name="${name}" id="f-${name}" rows="${opts.rows}" class="${opts.code?'code-editor':''}" placeholder="${h(opts.placeholder??'')}" ${attrs}>${h(value)}</textarea>`:`<input name="${name}" id="f-${name}" type="${opts.type??'text'}" value="${h(value)}" placeholder="${h(opts.placeholder??'')}" ${opts.type==='number'?`min="0" step="${opts.step??'1'}" ${opts.max!==undefined?`max="${opts.max}"`:''}`:''} ${attrs}>`}${opts.help?`<p class="help">${h(opts.help)}</p>`:''}</div>`;
}
const hidden = (name,value) => `<input type="hidden" name="${name}" value="${h(value)}">`;
const check = (name,label,checked=false) => `<label class="check"><input type="checkbox" name="${name}" ${checked?'checked':''}><span>${h(label)}</span></label>`;
const alert = (message,type='info') => `<div class="alert ${type}">${message}</div>`;
const empty = (heading,message,action='') => `<div class="empty"><div class="empty-icon">${icon('file')}</div><h3>${h(heading)}</h3><p>${h(message)}</p>${action}</div>`;
const formFooter = (label,note='Changes are saved in this browser.',symbol='check') => `<div class="form-footer"><p>${h(note)}</p><button type="submit" class="btn primary">${icon(symbol)}${h(label)}</button></div>`;
const table = (headers,rows) => `<div class="table-wrap"><table><thead><tr>${headers.map(s=>`<th>${h(s)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const line = (value,label) => `<div class="readonly-field"><dt>${h(label)}</dt><dd>${h(Array.isArray(value)?value.join(', '):(value||'Not recorded.'))}</dd></div>`;
const niceDate = value => { const date=new Date(value); return Number.isNaN(date.getTime())?'Unknown':date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); };

let actor='James'; try{actor=localStorage.getItem('zidane-actor')||'James';}catch{}
const ui={page:location.hash.slice(2) in pages?location.hash.slice(2):'overview',runId:null,candidateId:null,analysisTab:'assessment',reviewRunId:null,reviewCandidateId:null,reviewTab:'records',configTab:'profile',profileVersion:null,rulesVersion:null,evidenceCampaign:'all',leftRun:null,rightRun:null,exportRun:null,reviewedExport:false,modal:null,mobileMenu:false,imports:[]};
const assistant = new LocalAssistant();
const assistantState = {pending:false, status:'', activity:null, result:null};
let storage, envelope, state, busy=false, dirty=false, otherTab=false, toastTimer;
const repo = () => new C.Repository(state);
const records = kind => repo().list(kind);
const data = (kind,id) => repo().get(kind,id).data;
const activeProfile = () => records('profile')[0]?.data;
const ownRuns = () => records('run').filter(r=>C.identity(r.data.analyst)===C.identity(actor));
const reviewRuns = () => records('run').filter(r=>r.data.status==='complete'&&C.identity(r.data.analyst)!==C.identity(actor));
const runLabel = r => `${r.data.name} · ${r.data.analyst} · ${r.data.campaign}`;
const caseLabel = r => `${r.data.name} · profile ${r.data.profile.version} / rules ${r.data.ruleset.version}`;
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
function navigate(page,options={}) {
 if(busy||!allowLeave())return;Object.assign(ui,options,{page,mobileMenu:false,modal:null});dirty=false;location.hash=`/${page}`;render();window.scrollTo({top:0});
}
async function commit(callback,message,after) {
 if(busy)return;busy=true;document.documentElement.setAttribute('aria-busy','true');
 const working=C.clone(state),workingRepo=new C.Repository(working);
 try{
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
function backup(){download('zidane_workspace_backup.json',C.jsonText(state));notify('Workspace backup downloaded. Keep this file to move your work to another browser.');}
function head(eyebrow,heading,description,actions='') {return `<header class="page-head"><div><h1>${h(heading)}</h1><p>${h(description)}</p></div>${actions?`<div class="head-actions">${actions}</div>`:''}</header>`;}
function tabs(choices,current,group){return `<div class="tabs" role="tablist" aria-label="${h(group)}">${choices.map(([key,label])=>`<button type="button" class="tab ${current===key?'active':''}" role="tab" aria-selected="${current===key}" data-action="tab" data-group="${group}" data-tab="${key}">${h(label)}</button>`).join('')}</div>`;}
function stats(items){return `<div class="stats">${items.map(([label,value,foot,symbol])=>`<div class="stat"><div class="stat-label">${h(label)}${icon(symbol??'file')}</div><div class="stat-value">${h(value)}</div><div class="stat-foot">${h(foot??'')}</div></div>`).join('')}</div>`;}
function evidenceBox(c,s){return `<section class="evidence-box"><div class="eyebrow">Source evidence · frozen input</div><h3>${h(c.title)}</h3><blockquote>${h(c.quote||'No original passage has been entered.')}</blockquote><p class="source-location">${h(c.source_location||'Source location missing')}</p><p><strong>Reported observation</strong><br>${h(c.observation||'Not recorded.')}</p><div class="button-row">${C.validUrl(s.url)?`<a class="btn small" href="${h(s.url)}" target="_blank" rel="noopener noreferrer">${icon('external')}View original report</a>`:''}<span class="small">${h(s.publisher)} · ${h(s.published)} · ${h(s.coverage)} coverage</span></div></section>`;}
function decisionBox(e) {return `<section class="decision-box ${e.decision}"><div class="row">${badge(e.context_only?'background':e.decision,e.context_only?'background context':e.decision)}<span class="small">Saved filter decision</span></div><p>${h(e.reason)}</p>${e.retention_issues?.length?`<details><summary>What prevents retention (${e.retention_issues.length})</summary><ul>${e.retention_issues.map(s=>`<li>${h(s)}</li>`).join('')}</ul></details>`:''}<div class="hint">Rule ${h(e.matched_rule??'unassessed')} · Profile ${h(e.profile_version??'—')} · Rules ${h(e.rules_version??'—')}</div></section>`;}
function readonlyAssessment(a) {return `<dl class="readonly-grid">${[['required_access','Required access'],['connection_reason','Company connection'],['zidane_pathway','Possible Zidane pathway'],['targetable_function','Targetable function'],['consequence','Possible consequence'],['next_step','Client action or question'],['defensive_requirement','Defensive requirement'],['intelligence_requirement','Intelligence requirement'],['assumptions','Working assumptions'],['unknowns','Unknowns'],['relevance','Relevance'],['evidence_reason','Source support explanation']].map(([key,label])=>line(a[key],label)).join('')}${line(`${a.evidence_confidence.level} — ${a.evidence_confidence.reason}`,'Evidence confidence')}${line(`${a.relevance_confidence.level} — ${a.relevance_confidence.reason}`,'Relevance confidence')}${line(a.attack_ids,'Optional ATT&CK mappings')}${line(a.profile_asset_ids,'Supporting profile entries')}</dl>`;}
function profileTable(profile) {return table(['Profile entry','Category','Status','Evidence or basis'],profile.assets.map(a=>`<tr><td class="table-title"><strong>${h(a.name)}</strong><span class="small mono">${h(a.id)}</span></td><td>${h(a.category)}</td><td>${badge(a.status)}</td><td class="excerpt-cell">${h(a.basis)}</td></tr>`));}
function snapshotDetails(b){return `<details><summary>Read the frozen profile and instruction set</summary><div class="details-content"><p class="small">${h(b.profile.notes??'')}</p>${profileTable(b.profile)}<pre>${h(C.jsonText(b.ruleset))}</pre><p class="mono">Input fingerprint: ${h(b.fingerprint)}</p></div></details>`;}

function overviewPage() {
 const cases=records('baseline'),mine=ownRuns(),profile=activeProfile();
 const assumptions=profile.assets.filter(a=>a.status==='assumption').length;
 const rows=cases.slice(0,6).map(r=>{const b=r.data;return `<tr><td><strong>${h(b.campaign)}</strong><span class="case-subtitle">${h(b.name)}</span></td><td>${b.candidates.length} passage${b.candidates.length===1?'':'s'}</td><td>Profile ${h(b.profile.version)}<span class="case-subtitle">Rules ${h(b.ruleset.version)}</span></td><td class="case-actions">${btn('Start analysis','new-run',`data-case="${h(b.id)}"`,'small')}</td></tr>`;}).join('');
 const profileText=assumptions?`${assumptions} profile ${assumptions===1?'entry is':'entries are'} marked as assumptions. Confirm the essential access paths before retaining a finding.`:'Review the profile and confirm the access paths that matter to each finding.';
 return `<div class="overview"><header class="overview-heading"><div><div class="overline">PROJECT ZIDANE / RESEARCH PROTOTYPE</div><h1>Intelligence overview</h1><p>Assess reported threat activity against Zidane’s fictional microreactor program.</p></div>${btn('New analysis','new-run','','primary','plus')}</header>
 <div class="overview-counts" aria-label="Workspace contents"><div><strong>${records('source').length}</strong><span>Source reports</span></div><div><strong>${records('candidate').length}</strong><span>Evidence passages</span></div><div><strong>${cases.length}</strong><span>Frozen cases</span></div><div><strong>${mine.length}</strong><span>Your analyses</span></div></div>
 <div class="overview-layout"><div class="overview-main"><section class="workspace-section"><div class="section-bar"><div><h2>Frozen cases</h2><p>Start an independent analysis from a fixed set of inputs.</p></div>${textBtn('All cases','navigate','data-page="cases"')}</div><div class="case-table table-wrap"><table><thead><tr><th>Campaign / case</th><th>Evidence</th><th>Snapshot</th><th><span class="visually-hidden">Action</span></th></tr></thead><tbody>${rows||'<tr><td colspan="4">No frozen cases yet. Add evidence and freeze a case to begin.</td></tr>'}</tbody></table></div></section>
 <section class="workspace-section recent-work"><div class="section-bar"><div><h2>Recent analyses</h2><p>Your work saved in this browser.</p></div>${mine.length?textBtn('All analyses','navigate','data-page="analysis"'):''}</div>${mine.length?runTable(mine.slice(0,6)):`<div class="workspace-empty"><p>No analyses yet.</p><span>Start from a frozen case or import an existing analysis.</span>${textBtn('Import a file','goto-import','','upload')}</div>`}</section></div>
 <aside class="overview-side"><section class="side-section"><div class="side-label">PROJECT CONTEXT</div><h2>Company profile</h2><p>${h(profileText)}</p>${textBtn('Review profile','navigate','data-page="configuration"')}</section><section class="side-section"><div class="side-label">WORKING METHOD</div><h2>Keep the evidence clear</h2><ul><li>Record what the source reports.</li><li>Separate project assumptions from confirmed facts.</li><li>Review decisions before sharing.</li></ul></section><section class="side-section"><div class="side-label">STORAGE</div><h2>Saved on this device</h2><p>Analyses stay in this browser. Download a backup to move your work.</p>${textBtn('Exports & backup','navigate','data-page="exports"')}</section></aside></div></div>`;
}
function runTable(runs){return table(['Analysis','Status','Retain / Defer / Exclude','Actions'],runs.map(r=>{const counts={retain:0,defer:0,exclude:0};Object.values(r.data.assessments).forEach(a=>counts[a.evaluation.decision]++);return `<tr><td class="table-title"><strong>${h(r.data.name)}</strong><span class="small">${h(r.data.campaign)} · ${h(r.data.analyst)}</span></td><td>${badge(r.data.status)}</td><td>${counts.retain} / ${counts.defer} / ${counts.exclude}</td><td>${textBtn('Open','open-run',`data-id="${h(r.id)}"`)}</td></tr>`;}));}
function sourcesPage() {
 const sources=records('source');
 return `${head('Preparation / reports','Source library','Original reporting, its coverage, and the gaps still to work through.',btn('Add a source','edit-source','','primary','plus'))}<section class="source-register">${sources.map(r=>{const x=r.data;return `<article class="source-register-row"><div class="source-register-copy"><p class="source-byline">${h(x.publisher)} · ${h(x.published)}</p><h2>${h(x.title)}</h2><p>${h(x.coverage_notes)}</p><div class="source-register-actions">${C.validUrl(x.url)?`<a href="${h(x.url)}" target="_blank" rel="noopener noreferrer">Original report ${icon('external')}</a>`:''}${textBtn('Edit source','edit-source',`data-id="${h(r.id)}"`,'')}</div></div><span class="source-coverage">${badge(x.coverage,x.coverage+' coverage')}</span></article>`;}).join('')}</section><p class="source-endnote">Starter excerpts represent partial coverage. Add the sponsor-provided material and record omissions before treating a case as fully reviewed.</p>`;
}
function evidencePage() {
 const campaigns=[...new Set(records('candidate').map(r=>r.data.campaign))].sort(), candidates=records('candidate').filter(r=>ui.evidenceCampaign==='all'||r.data.campaign===ui.evidenceCampaign);
 return `${head('Preparation / original passages','Evidence intake','Record the report’s actual words and a neutral observation. The analyst’s company-specific interpretation belongs in the separate assessment.',btn('Add evidence','edit-candidate','','primary','plus'))}<div class="toolbar">${select('campaign-filter','Filter by campaign',[['all','All campaigns'],...campaigns.map(c=>[c,c])],ui.evidenceCampaign,'data-change="campaign"')}<span class="hint">${candidates.length} record${candidates.length===1?'':'s'}</span>${textBtn('Freeze a case','freeze-case','','lock')}</div><section class="panel flush">${candidates.length?table(['Campaign / ID','Observation','Source location',''],candidates.map(r=>{const c=r.data;return `<tr><td class="table-title"><strong>${h(c.campaign)}</strong><span class="small mono">${h(c.id)}</span></td><td class="excerpt-cell"><strong>${h(c.title)}</strong><br>${h(c.observation)}</td><td class="excerpt-cell">${h(c.source_location||'Not entered')}</td><td>${btn('Edit','edit-candidate',`data-id="${h(r.id)}"`,'small')}</td></tr>`;})):empty('No evidence in this campaign','Add a passage and its source, or choose another campaign.')}</section>${alert('Draft evidence may be incomplete. The filter will defer a candidate when an essential passage, location or assessment is missing. Existing frozen cases keep their original copy when you edit a record.')}`;
}
function casesPage(){const cases=records('baseline');return `${head('Preparation / repeatable inputs','Frozen cases','A case preserves its source set, candidate evidence, profile and rule version. Export neutral inputs so another analyst can work independently.',btn('Freeze a new case','freeze-case','','primary','lock'))}${cases.map(r=>{const b=r.data;return `<section class="panel"><div class="row between"><div><div class="eyebrow">${h(b.campaign)}</div><h2>${h(b.name)}</h2><div class="snapshot-label"><span>${b.candidates.length} candidate${b.candidates.length===1?'':'s'}</span><span>Profile ${h(b.profile.version)} / rules ${h(b.ruleset.version)}</span><span>${niceDate(b.created_at)}</span></div></div><div class="button-row">${btn('Neutral case JSON','export-case',`data-id="${h(b.id)}"`,'small','download')}${btn('Start analysis','new-run',`data-case="${h(b.id)}"`,'primary small','arrow')}</div></div><div class="spacer"></div>${snapshotDetails(b)}</section>`;}).join('')||empty('No frozen cases','Prepare source evidence, then freeze the inputs to start a repeatable analysis.')}`;}

function assessmentForm(record,b,c) {
 const a=C.mergedAssessment(record.data.assessments[c.id]),assets=b.profile.assets;
 return `<form data-form="assessment">${hidden('run_id',record.id)}${hidden('revision',record.revision)}${hidden('candidate_id',c.id)}
 <section class="form-section"><div class="form-section-title"><span>01</span><h3>Source support and required access</h3></div>${select('evidence_status','Does the passage support the observation?',C.EVIDENCE,a.evidence_status)}${field('evidence_reason','Explain the support or limitation',a.evidence_reason,{rows:3,placeholder:'What does the passage establish? What does it leave uncertain?'})}${field('required_access','Required access and dependencies',a.required_access,{rows:3,placeholder:'State the access needed for the observed behavior. Separate unknown initial access from later observed access.'})}</section>
 <section class="form-section"><div class="form-section-title"><span>02</span><h3>Connect the behavior to Zidane</h3></div><div class="field"><div class="field-label">Supporting profile entries</div><fieldset class="checks" aria-label="Supporting profile entries">${assets.map(p=>`<label class="check"><input type="checkbox" name="profile_asset_ids" value="${h(p.id)}" ${a.profile_asset_ids.includes(p.id)?'checked':''}><span>${h(p.name)}${badge(p.status)}</span></label>`).join('')}</fieldset><p class="help">An essential entry must be confirmed with project evidence before retention.</p></div>${select('connection_status','Connection to the documented profile',C.CONNECTIONS,a.connection_status)}${field('connection_reason','Explain the connection or reason for exclusion',a.connection_reason,{rows:3})}${field('zidane_pathway','Possible Zidane pathway',a.zidane_pathway,{rows:3,placeholder:'Explain how an equivalent path could exist, with assumptions made explicit.'})}${field('targetable_function','Targetable Zidane function',a.targetable_function,{rows:2,placeholder:'Which business, support or operational function could be affected?'})}<div class="form-grid">${field('consequence','Possible business consequence',a.consequence,{rows:3})}${field('next_step','Useful client action or question',a.next_step,{rows:3})}${field('defensive_requirement','Defensive requirement',a.defensive_requirement,{rows:3,placeholder:'What capability, monitoring or control should be evaluated?'})}${field('intelligence_requirement','Intelligence requirement',a.intelligence_requirement,{rows:3,placeholder:'What specific information would change the decision?'})}</div>${b.ruleset.require_translation_fields?'<p class="hint">This rule version requires a targetable function and at least one defensive or intelligence requirement.</p>':''}${select('relevance','Relevance',C.RELEVANCE,a.relevance)}</section>
 <section class="form-section"><div class="form-section-title"><span>03</span><h3>Confidence and uncertainty</h3></div><div class="form-grid"><div>${select('evidence_level','Evidence confidence',C.CONFIDENCE,a.evidence_confidence.level)}${field('evidence_confidence_reason','Explain the evidence confidence',a.evidence_confidence.reason,{rows:3})}</div><div>${select('relevance_level','Relevance confidence',C.CONFIDENCE,a.relevance_confidence.level)}${field('relevance_confidence_reason','Explain the relevance confidence',a.relevance_confidence.reason,{rows:3})}</div></div>${field('assumptions','Working assumptions',a.assumptions,{rows:3,placeholder:'Keep these separate from the report’s factual observations.'})}${field('unknowns','Unknowns and follow-up questions',a.unknowns,{rows:3})}${check('essential_unknowns','An essential evidence or company detail is still unknown',a.essential_unknowns)}</section>
 <details><summary>Optional mappings and analyst notes</summary><div class="details-content">${field('tags','Custom categories or tags',a.tags.join(', '),{placeholder:'Comma separated'})}${field('attack_ids','ATT&CK IDs · optional',a.attack_ids.join(', '),{placeholder:'T1078, T1059'})}${field('notes','Analyst notes',a.notes,{rows:3})}</div></details>${formFooter('Save assessment & apply filter','The filter checks explicit judgments. A reviewer still needs to verify the evidence.')}</form>`;
}
function assistantPanel(b,c,run) {
 const result=assistantState.result;
 const visible=result?.runId===run.id&&(result.scope==='case'||result.candidateId===c.id);
 const activity=assistantState.activity;
 const relevant=activity?.runId===run.id&&(activity.scope==='case'||activity.candidateId===c.id);
 const status=relevant?assistantState.status:(assistantState.pending?'An analysis is running in another passage.':'');
 return `<details class="assistant-panel" data-run="${h(run.id)}" data-candidate="${h(c.id)}" ${(assistantState.pending&&relevant)||visible?'open':''}>
  <summary class="assistant-heading"><span><strong>Ask AI about the evidence</strong><small>Optional research aid</small></span><span class="assistant-local">Runs on your device</span></summary><div class="assistant-body">
  <p class="assistant-intro">Ask about this passage or the whole frozen case. The answer is a draft to check against the source; it will not change your assessment.</p>
  <form data-form="assistant"><div class="form-grid">${select('assistant-scope','Evidence to use',[['passage','Selected passage'],['case','All passages in this case']],'passage')}${select('assistant-model','Local model',MODELS.map(m=>[m.id,m.label]),MODELS[0].id)}</div>
  ${field('assistant-question','Your question','',{rows:3,required:true,placeholder:'For example: What could this behavior mean for Zidane, and what information is missing?'})}
  <p class="assistant-note">The first use downloads model files. A compatible WebGPU browser is required. Your question and case details are processed in this browser.</p>
  <div class="assistant-actions"><button type="submit" class="btn primary" ${assistantState.pending?'disabled':''}>${icon('compass')}Analyze evidence</button><span id="assistant-status" role="status" aria-live="polite">${h(status)}</span></div></form>
  <div id="assistant-result" class="assistant-result" ${visible?'':'hidden'}><div class="assistant-result-head"><strong>AI draft</strong><span id="assistant-result-meta">${visible?h(`${result.modelLabel} · ${result.ids.join(', ')}`):''}</span></div><p id="assistant-output">${visible?h(result.answer):''}</p><p class="assistant-note">Check every claim and source before using it. This draft is kept only for this browser session.</p>${btn('Download draft','download-assistant',`id="assistant-download" ${visible?'':'disabled'}`,'small','download')}</div>
 </div></details>`;
}
function analysisPage() {
 const mine=ownRuns();if(!mine.some(r=>r.id===ui.runId))ui.runId=mine[0]?.id??null;
 let out=head('Independent analysis / your runs','Analyst workspace','Every run starts with blank judgments against a frozen case. Keep your decisions independent until the team is ready to compare them.',btn('Start a blank run','new-run','','primary','plus'));
 if(!ui.runId)return out+`<section class="panel">${empty('Your own assessment, from the same inputs','Choose a frozen case to start. Other analysts’ judgments are kept out of this view.',btn('Choose a case','new-run','','primary','arrow'))}</section>`;
 const r=repo().get('run',ui.runId),run=r.data,b=data('baseline',run.baseline_id),done=run.status==='complete';
 out+=`<div class="toolbar">${select('active-run','Your analysis',mine.map(r=>[r.id,runLabel(r)]),ui.runId,'data-change="active-run"')}${badge(run.status)}${btn('Export neutral inputs','export-case',`data-id="${h(b.id)}"`,'small','download')}</div><div class="snapshot-label"><span>${h(b.name)}</span><span>Profile ${h(b.profile.version)} · rules ${h(b.ruleset.version)}</span><span>${b.candidates.length} candidate${b.candidates.length===1?'':'s'}</span></div><div class="progress-area"><progress value="${Object.keys(run.assessments).length}" max="${b.candidates.length||1}" aria-label="Candidate assessment progress"></progress><small>${Object.keys(run.assessments).length} / ${b.candidates.length} assessed</small></div>${snapshotDetails(b)}${tabs([['assessment','Assess evidence'],['summary','Campaign summary'],['complete','Complete run']],ui.analysisTab,'analysisTab')}`;
 if(ui.analysisTab==='assessment') {
  if(!b.candidates.some(c=>c.id===ui.candidateId))ui.candidateId=b.candidates[0]?.id??null;
  if(!ui.candidateId)return out+`<section class="panel">${empty('This case has no candidate evidence','An empty result is valid. Document coverage and explicit unknowns in the summary.')}</section>`;
  const c=b.candidates.find(c=>c.id===ui.candidateId),a=run.assessments[c.id];
  out+=`<div class="toolbar">${select('active-candidate','Candidate evidence',b.candidates.map(c=>[c.id,`${c.id} · ${c.title}`]),ui.candidateId,'data-change="candidate"')}${a?badge(a.evaluation.decision):badge('unassessed')}</div><div class="analysis-workbench"><div class="analysis-evidence">${evidenceBox(c,b.sources[c.source_id])}${assistantPanel(b,c,run)}${a?decisionBox(a.evaluation):''}</div><section class="panel assessment-panel">${done?`<div class="lock-note">${icon('lock')}Initial analysis is frozen. Reviewer decisions are recorded separately.</div>${readonlyAssessment(a)}`:assessmentForm(r,b,c)}</section></div>`;
 }else if(ui.analysisTab==='summary') {
  out+=`${!b.ruleset.questions_confirmed?alert('This older case uses draft questions. A new starter case includes the seven questions from slide 15 of the sponsor’s introductory brief.','warning'):''}<section class="panel"><form data-form="summary">${hidden('run_id',run.id)}${hidden('revision',r.revision)}<fieldset ${done?'disabled':''}>${b.ruleset.questions.map((q,i)=>field(`q${i}`,`${i+1}. ${q}`,run.summary[String(i)]??'',{rows:3,placeholder:i===3&&b.ruleset.questions_confirmed?'ATT&CK is optional; explain a mapping if used or state that none was applied.':'Use supported findings. State Unknown and a useful follow-up question where necessary.'})).join('')}</fieldset>${done?'<p class="lock-note">Initial analyst answers are frozen. Changes to record decisions do not rewrite this summary.</p>':formFooter('Save campaign summary')}</form></section>`;
 }else{
  const missing=b.candidates.filter(c=>!run.assessments[c.id]).length,unanswered=b.ruleset.questions.filter((_,i)=>!run.summary[String(i)]?.trim()).length;
  out+=`<section class="panel"><h2>${done?'Run completed':'Ready for independent review?'}</h2><p class="small">Completing a run preserves its initial decisions and summary. A different reviewer can append decisions and quality measurements.</p><div class="confirmation-summary"><div><strong>${missing}</strong><span>Candidates without an assessment</span></div><div><strong>${unanswered}</strong><span>Unanswered summary prompts</span></div></div>${done?`${alert(`Completed ${niceDate(run.completed_at)}. Active analysis time: ${run.elapsed_minutes} minutes.`)}${btn('Open exports','open-exports',`data-id="${h(run.id)}"`,'primary','download')}`:`<form data-form="complete">${hidden('run_id',run.id)}${hidden('revision',r.revision)}${field('elapsed_minutes','Active analysis time in minutes',run.elapsed_minutes??0,{type:'number',step:'0.5',required:true})}${formFooter('Complete & freeze run','All candidates and seven summary answers must be saved. Explicit unknowns are valid.','lock')}</form>`}</section>`;
 }
 return out;
}

function reviewPage() {
 const eligible=reviewRuns();if(!eligible.some(r=>r.id===ui.reviewRunId))ui.reviewRunId=eligible[0]?.id??null;
 let out=head('Human review / evidence and reasoning','Review queue','Check the source interpretation, company connection, exclusions and omissions. Every approval or changed decision preserves the original analysis.');
 if(!ui.reviewRunId)return out+`<section class="panel">${empty('No completed runs by another analyst','Finish an analyst run, then have a different team member enter their name above to review it. You can also import an analyst’s completed JSON export.',btn('Import an analysis','goto-import','','','upload'))}</section>`;
 const r=repo().get('run',ui.reviewRunId),run=r.data,b=data('baseline',run.baseline_id),remaining=b.candidates.filter(c=>!run.reviews[c.id]?.length).length;
 out+=`<div class="toolbar">${select('review-run','Completed analysis',eligible.map(r=>[r.id,runLabel(r)]),run.id,'data-change="review-run"')}<span class="hint">${remaining} record${remaining===1?'':'s'} awaiting review</span></div><div class="snapshot-label"><span>Analyst: ${h(run.analyst)}</span><span>Profile ${h(b.profile.version)} / rules ${h(b.ruleset.version)}</span></div>${tabs([['records','Record review'],['summary','Campaign summary'],['quality','Quality measurements']],ui.reviewTab,'reviewTab')}`;
 if(ui.reviewTab==='records') {
  if(!b.candidates.some(c=>c.id===ui.reviewCandidateId))ui.reviewCandidateId=b.candidates[0]?.id??null;
  if(!ui.reviewCandidateId)return out+alert('This is an empty case. Review its coverage and summary, then record measurements with explicit limitations.');
  const c=b.candidates.find(c=>c.id===ui.reviewCandidateId),a=run.assessments[c.id],current=C.effectiveEvaluation(run,c.id,true),history=run.reviews[c.id]??[],issues=C.retentionIssues(c,a,b.profile,b.sources,b.ruleset.require_translation_fields??false);
  out+=`<div class="toolbar">${select('review-candidate','Record to review',b.candidates.map(c=>[c.id,`${c.id} · ${c.title}`]),c.id,'data-change="review-candidate"')}${history.length?badge('complete','reviewed'):badge('draft','review pending')}</div>${evidenceBox(c,b.sources[c.source_id])}<div class="eyebrow">Initial analyst decision</div>${decisionBox(a.evaluation)}<section class="panel"><h2>Analyst reasoning</h2><div class="spacer"></div>${readonlyAssessment(a)}<div class="spacer"></div>${snapshotDetails(b)}</section><section class="panel"><h2>Record your review</h2><p class="small">Approvals and changes both need a reason. Retention requirements apply to reviewer decisions too.</p><form data-form="review">${hidden('run_id',run.id)}${hidden('revision',r.revision)}${hidden('candidate_id',c.id)}${select('decision','Reviewer decision',C.DECISIONS.map(d=>[d,title(d),d==='retain'&&issues.length>0]),current.decision)}${field('reason','Review reason', '',{rows:4,required:true,placeholder:'Explain the source check, the company connection, corrections or missing information.'})}${issues.length?`<details><summary>Retention requirements still missing (${issues.length})</summary><ul>${issues.map(i=>`<li>${h(i)}</li>`).join('')}</ul></details>`:''}${formFooter('Record review decision','The original assessment and all earlier reviews are preserved.')}</form></section>${history.length?`<section class="panel flush"><div class="panel-header"><h2>Review history</h2></div>${table(['Date / reviewer','Decision','Reason'],history.map(v=>`<tr><td>${niceDate(v.at)}<br><strong>${h(v.reviewer)}</strong></td><td>${h(v.previous_decision)} → ${badge(v.decision)}</td><td class="excerpt-cell">${h(v.reason)}</td></tr>`))}</section>`:''}`;
 }else if(ui.reviewTab==='summary'){
  out+=`${!b.ruleset.questions_confirmed?alert('The exact seven sponsor questions remain unconfirmed. Keep this limitation in the case review.','warning'):''}<section class="panel">${b.ruleset.questions.map((q,i)=>`<div class="review-summary"><h3>${i+1}. ${h(q)}</h3><p>${h(run.summary[String(i)]||'Unknown — not answered.')}</p></div>`).join('')}<p class="flow-note">These are the frozen initial answers. If reviewer decisions change, recheck the summary against the revised findings before using it for the client.</p></section>`;
 }else{
  const v=run.validation??{};
  out+=`<section class="panel"><h2>Reviewer measurements</h2><p class="score-help">Review every retained, deferred and excluded candidate before scoring the case. Targets are two scores ≥ 4/5, no unsupported claims remaining, and all seven sponsor questions addressed. Agreement and complete fields do not establish correctness.</p>${remaining?alert(`${remaining} candidate decisions still need review. Measurements can be saved after all are checked.`,'warning'):''}<form data-form="quality">${hidden('run_id',run.id)}${hidden('revision',r.revision)}<div class="form-grid">${select('traceability','Traceability score',[1,2,3,4,5].map(n=>[n,`${n} / 5`]),v.traceability??1)}${select('usefulness','Usefulness score',[1,2,3,4,5].map(n=>[n,`${n} / 5`]),v.usefulness??1)}${field('traceability_reason','Explain traceability',v.traceability_reason??'',{rows:3,required:true})}${field('usefulness_reason','Explain usefulness',v.usefulness_reason??'',{rows:3,required:true})}${field('unsupported_initial','Unsupported claims found initially',v.unsupported_initial??0,{type:'number'})}${field('unsupported_remaining','Unsupported claims remaining after review',v.unsupported_remaining??0,{type:'number'})}${field('missed_relevant','Missed relevant items found by reviewer',v.missed_relevant??0,{type:'number'})}${field('unanswered_questions','Unanswered sponsor questions',v.unanswered_questions??7,{type:'number',max:7})}</div>${field('notes','Review scope, omissions, interface issues and remaining limitations',v.notes??'',{rows:4,required:true})}<div class="form-footer"><p>Human review measurements; no score is inferred automatically.</p><button type="submit" class="btn primary" ${remaining?'disabled':''}>${icon('check')}Save reviewer measurements</button></div></form></section>${v.reviewer?alert(`Last recorded by ${h(v.reviewer)} on ${niceDate(v.at)}.`):''}`;
 }
 return out;
}

function configurationPage() {
 let out=head('Configuration / versioned instructions','Profile & rules','Keep confirmed company facts separate from assumptions. Save changes as a new version, then freeze a new case to apply them.');
 out+=tabs([['profile','Zidane profile'],['rules','Instruction set'],['reference','Rule reference']],ui.configTab,'configTab');
 if(ui.configTab==='profile'){
  const profiles=records('profile');if(!profiles.some(r=>r.id===ui.profileVersion))ui.profileVersion=profiles[0].id;const p=data('profile',ui.profileVersion);
  out+=`<div class="toolbar">${select('profile-version','Profile version',profiles.map(r=>[r.id,`${r.id} · ${r.data.name??'Company profile'}`]),ui.profileVersion,'data-change="profile-version"')}</div><p class="small">${h(p.notes??'')}</p><dl class="profile-ledger">${p.assets.map(a=>`<div class="profile-ledger-row"><div><dt>${h(a.name)}</dt><dd>${h(a.description)}</dd><dd class="profile-basis">${h(a.basis)}</dd></div><dd class="profile-state">${badge(a.status)}</dd></div>`).join('')}</dl><div class="spacer"></div><section class="panel"><h2>Edit the profile</h2><p class="small">Change the version before saving. Mark an entry confirmed only when project evidence establishes it.</p><form data-form="profile">${field('json','Profile JSON',C.jsonText(p),{rows:16,code:true,required:true})}${formFooter('Save new profile version','Existing frozen cases preserve their original profile.')}</form></section>`;
 }else if(ui.configTab==='rules'){
  const rules=records('rules');if(!rules.some(r=>r.id===ui.rulesVersion))ui.rulesVersion=rules[0].id;const p=data('rules',ui.rulesVersion);
  out+=`<div class="toolbar">${select('rules-version','Instruction-set version',rules.map(r=>[r.id,`Rules ${r.id}`]),ui.rulesVersion,'data-change="rules-version"')}</div>${!p.questions_confirmed?alert('The seven summary prompts are provisional. Replace them with the sponsor’s exact questions and set questions_confirmed to true once checked.','warning'):''}<section class="panel">${p.rules.map((r,i)=>`<div class="rule-row"><span class="rule-index">${i+1}</span><div><h3>${h(r.name)} ${r.enabled===false?'<span class="hint">· disabled</span>':''}</h3><p>${h(r.reason)}</p><div class="mono hint">${h(JSON.stringify(r.all))}</div></div>${badge(r.decision)}</div>`).join('')}</section><section class="panel"><h2>Edit the instruction set</h2><p class="small">The first enabled matching rule applies after the required evidence and profile checks.</p><form data-form="rules">${field('json','Instruction-set JSON',C.jsonText(p),{rows:18,code:true,required:true})}${formFooter('Save new rule version','Save a new version to preserve earlier case results.')}</form></section>`;
 }else{
  out+=`<section class="panel"><h2>Decision order</h2><ol class="small"><li>Unsupported observations with a recorded explanation are excluded.</li><li>Explained background stays separate from retained findings.</li><li>A supported observation with an explained absence of a company connection can be excluded.</li><li>Missing evidence, unconfirmed essential company details or missing confidence explanations defer a candidate.</li><li>The first enabled matching rule applies. No match means defer.</li></ol><hr class="separator"><h2>Editable conditions</h2><p class="small">Fields: <span class="mono">relevance, connection_status, tags, profile_categories, evidence_confidence.level, relevance_confidence.level</span>.</p><p class="small">Use <span class="mono">equals</span> or <span class="mono">in</span> for scalar fields, <span class="mono">contains_any</span> for list fields, and <span class="mono">has_value</span> for a presence check. Every condition in a rule must match. Conditions never execute arbitrary code.</p><hr class="separator"><h2>Retention requirements</h2><p class="small">A finding needs source evidence, observed behavior, required access, confirmed supporting profile entries, an explained pathway, a consequence, a useful action or question, and separate explained confidence in evidence and relevance. The current template also requires a targetable function and at least one defensive or intelligence requirement.</p><p class="small">Essential unknowns must be resolved. A reviewer cannot bypass the retention checks. There is no required number of findings and ATT&CK mappings are optional.</p><hr class="separator"><h2>How MISP fits</h2><p class="small">MISP is the sharing layer after analysis and review. The app creates an unpublished, organisation-only event JSON containing reviewed retained findings. Source passages, analyst judgments and confidence stay separate. Report links are references; they are not manufactured into detection indicators.</p></section>`;
 }
 return out;
}

function validationPage() {
 let out=head('Validation / independent decisions','Compare analyst runs','Compare initial decisions from different analysts on the same frozen inputs. Agreement alone does not establish correctness.');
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
 const all=records('run');if(!all.some(r=>r.id===ui.exportRun))ui.exportRun=all[0]?.id??null;
 let out=head('Interchange / portable records','Exports & backup','Download source evidence, frozen versions and decision history. Import a case or analyst run to continue in this browser.');
 if(ui.exportRun){const bundle=C.buildBundle(repo(),ui.exportRun,ui.reviewedExport),run=bundle.run;
  out+=`<div class="toolbar">${select('export-run','Analysis to export',all.map(r=>[r.id,runLabel(r)]),run.id,'data-change="export-run"')}</div><div class="row">${check('reviewed_view','Use the latest reviewer decisions where available',ui.reviewedExport)}${badge(run.status)}</div>${run.status!=='complete'?alert('Draft export: unassessed evidence and incomplete summary answers remain explicit.','warning'):''}${ui.reviewedExport?alert(`Reviewed ${bundle.quality.reviewed_candidates} of ${bundle.quality.total_candidates} candidate decisions. Unreviewed records keep their initial decisions.`):''}${bundle.quality.summary_affected_by_review_changes?alert('Reviewer decisions changed. Recheck the frozen initial summary against the revised findings before using its answers for the client.','warning'):''}<div class="spacer"></div><section class="export-list">${[['Complete JSON','Frozen inputs, initial decisions, reviews, and audit records.','json'],['Records CSV','One evidence-rich row per candidate, ready for a spreadsheet.','csv'],['Case-study report','Sources, reasoning, findings, and explicit unknowns in Markdown.','md']].map(([t,p,type])=>`<div class="export-row"><div><h3>${t}</h3><p>${p}</p></div>${btn('Download '+type.toUpperCase(),'export-run-file',`data-format="${type}"`,'small','download')}</div>`).join('')}</section><div class="spacer"></div><section class="panel sharing-panel"><div class="row between"><div><div class="eyebrow">MISP / structured sharing</div><h2>Reviewed findings, ready for interchange</h2></div>${btn('Download MISP event','export-misp','','primary','download')}</div><p class="small">Complete the run, review every candidate, and select the reviewed view. The event includes only retained findings. It remains unpublished and organisation-only, with undefined threat severity and non-IDS analytical attributes.</p><p class="hint">No MISP server is contacted. Source confidence is kept separate from severity. An empty finding set remains a valid local result.</p></section><p class="hint">Quality target status: ${h(bundle.quality.target_status)}</p><details><summary>Preview the case-study report</summary><pre>${h(C.markdownText(bundle))}</pre></details>`;
 }else out+=`<section class="panel">${empty('No analyses to export yet','Start a blank run or import an existing analysis. You can back up the workspace at any time.')}</section>`;
 out+=`<hr class="separator"><div class="section-head"><div><h2>Move your workspace between browsers</h2><p>Saving happens on this device. Files make your work portable.</p></div></div><div class="split"><section class="panel" id="import-panel"><div class="eyebrow">Import case / analysis / backup</div><h2>Continue from an exported file</h2><p class="small">Import a neutral case to start independently, a completed run for review or comparison, or a complete browser backup to restore your workspace.</p><div class="import-drop"><label for="import-files">Choose Zidane JSON files</label><input id="import-files" type="file" accept=".json,application/json" multiple><p>Processed locally · nothing is uploaded · up to 50 MB per file</p></div>${ui.imports.length?`<ul class="import-files">${ui.imports.map(f=>`<li><strong>${h(f.name)}</strong><br><span class="hint">${h(f.payload.schema??'Unknown format')}</span></li>`).join('')}</ul>${btn(ui.imports[0].payload.schema==='zidane.frontend.workspace.v1'?'Restore browser backup':'Import files','import-files','','primary','upload')}`:''}<details class="paste-import"><summary>Or paste exported JSON</summary><div class="details-content"><form data-form="paste-import">${field('json','Paste Zidane case, analysis, or workspace JSON','',{rows:8,code:true,required:true})}<button type="submit" class="btn small">Check pasted JSON</button></form></div></details><p class="flow-note">Case and run imports merge into the current workspace. Conflicting frozen inputs or different versions of the same run ID are rejected. A complete backup restores the entire workspace after confirmation.</p></section><section class="panel"><div class="eyebrow">Complete workspace backup</div><h2>Keep a copy of your work</h2><p class="small">Download all sources, evidence, profile versions, frozen cases, analyses, reviews and history as a single JSON file.</p>${btn('Download workspace backup','backup','','','download')}<hr class="separator"><h3>Sharing with a second analyst</h3><ol class="small"><li>Export a neutral case from Frozen cases.</li><li>Have the other analyst import it in their browser.</li><li>Each person creates and completes their own run.</li><li>Import the completed run JSON files to review and compare.</li></ol><p class="flow-note">Analyst and reviewer names are self-declared labels. Browser storage is local; the app does not provide shared accounts or a live team database.</p></section></div>`;
 return out;
}

function modalHtml() {
 if(!ui.modal)return '';const {type,id,caseId}=ui.modal;let heading,body;
 if(type==='run'){
  const cases=records('baseline');heading='Start an independent analysis';body=cases.length?`<p>Choose the frozen inputs. Your new run starts with blank judgments.</p><form data-form="new-run">${select('baseline_id','Frozen case',cases.map(r=>[r.id,caseLabel(r)]),caseId??cases[0].id)}${field('name','Analysis name','',{required:true,placeholder:`${actor} · independent analysis`})}<p class="hint">Analyst: ${h(actor)}. Names are local workflow labels.</p>${formFooter('Create blank run','The source, rule and profile versions are preserved with the case.','plus')}</form>`:alert('Freeze a case before starting an analysis.');
 }else if(type==='source'){
  const r=id?repo().get('source',id):null,s=r?.data??{};heading=id?'Edit source report':'Register a source report';
  body=`<form data-form="source">${hidden('id',id??'')}${hidden('revision',r?.revision??0)}${field('title','Report title',s.title??'',{required:true})}<div class="form-grid">${field('publisher','Publisher',s.publisher??'',{required:true})}${field('published','Publication date or unknown',s.published??'',{placeholder:'2024-02-07'})}</div>${field('url','Source URL',s.url??'',{type:'url',required:true,placeholder:'https://…'})}${select('coverage','Source coverage',['not reviewed','partial','complete'],s.coverage??'not reviewed')}${field('coverage_notes','Coverage notes and omissions',s.coverage_notes??'',{rows:4,required:true,placeholder:'Sections reviewed, source version and known omissions.'})}${formFooter('Save source','Existing frozen cases preserve their original source record.')}</form>`;
 }else if(type==='candidate'){
  const sources=records('source'),r=id?repo().get('candidate',id):null,c=r?.data??{};heading=id?'Edit source evidence':'Add a source passage';
  body=sources.length?`<form data-form="candidate">${hidden('id',id??'')}${hidden('revision',r?.revision??0)}${field('campaign','Campaign',c.campaign??'',{required:true,placeholder:'Volt Typhoon, Sandworm or another case'})}${field('title','Neutral behavior title',c.title??'',{required:true})}${select('source_id','Original source',sources.map(r=>[r.id,r.data.title]),c.source_id??sources[0].id)}${field('source_location','Page, section or paragraph',c.source_location??'')}${field('quote','Original passage · verbatim',c.quote??'',{rows:4})}${field('observation','Reported observation',c.observation??'',{rows:3,placeholder:'Keep company-specific interpretation in the analyst assessment.'})}${field('preparer_notes','Source context or preparer notes',c.preparer_notes??'',{rows:2,placeholder:'Do not suggest relevance decisions to independent analysts.'})}${formFooter('Save evidence draft','Drafts can be incomplete; missing essential information leads to deferral.')}</form>`:alert('Register an original source report first.');
 }else if(type==='freeze'){
  const profiles=records('profile'),rules=records('rules');heading='Freeze a repeatable case';
  body=`<p>The snapshot includes every candidate in the campaign, referenced sources, and the selected profile and rule versions.</p><form data-form="freeze">${field('name','Case name','',{required:true,placeholder:'Sandworm first validation'})}${field('campaign','Exact campaign name',ui.evidenceCampaign==='all'?'Volt Typhoon':ui.evidenceCampaign,{required:true})}${select('profile_version','Profile version',profiles.map(r=>r.id),profiles[0]?.id)}${select('rules_version','Rule version',rules.map(r=>r.id),rules[0]?.id)}${formFooter('Freeze case','A case with zero candidates is allowed. Frozen inputs cannot be edited.','lock')}</form>`;
 }
 return `<dialog class="dialog" id="editor-dialog"><div class="dialog-head"><h2>${h(heading??'Workspace editor')}</h2><button type="button" class="dialog-close" data-action="close-modal" aria-label="Close editor">×</button></div><div class="dialog-body">${body??''}</div></dialog>`;
}
function render() {
 const icons={overview:'grid',sources:'book',evidence:'file',cases:'layers',analysis:'compass',review:'check',configuration:'sliders',validation:'chart',exports:'download'};
 const nav=(keys)=>keys.map(key=>`<a href="#/${key}" data-nav="${key}" class="nav-link ${ui.page===key?'active':''}" ${ui.page===key?'aria-current="page"':''}>${icon(icons[key])}${pages[key]}</a>`).join('');
 let body;try{body=({overview:overviewPage,sources:sourcesPage,evidence:evidencePage,cases:casesPage,analysis:analysisPage,review:reviewPage,configuration:configurationPage,validation:validationPage,exports:exportsPage}[ui.page]??overviewPage)();}catch(error){body=head('Workspace','Unable to display this view','Your saved data is still available.')+alert(h(error.message),'error')+btn('Download backup','backup','','','download');}
 app.innerHTML=`<div class="app-shell"><aside class="app-sidebar"><a class="sidebar-brand" href="#/overview" data-nav="overview" aria-label="Project Zidane overview"><span class="brand-symbol" aria-hidden="true">Z</span><span><strong>PROJECT ZIDANE</strong><small>Intelligence workspace</small></span></a><nav id="workspace-navigation" class="workspace-navigation ${ui.mobileMenu?'open':''}" aria-label="Primary navigation"><div class="nav-group-label">WORKSPACE</div>${nav(['overview','sources','evidence','cases','analysis','review'])}<div class="nav-group-label settings-label">MANAGE</div>${nav(['configuration','validation','exports'])}<div class="sidebar-note">Research prototype<br>Browser-based workspace</div></nav></aside><div class="app-main"><header class="workspace-topbar"><div class="topbar-location"><button class="mobile-menu" type="button" data-action="toggle-menu" aria-label="Toggle navigation" aria-expanded="${ui.mobileMenu}" aria-controls="workspace-navigation">${icon('menu')}</button><span>PROJECT ZIDANE</span><span class="topbar-divider">/</span><strong>${h(pages[ui.page])}</strong></div><div class="topbar-actions"><div class="saved-state" id="save-status"><span class="dot"></span>Saved on this device</div><div class="actor-control"><label for="actor-name">Working as</label><input id="actor-name" name="actor" value="${h(actor)}" aria-label="Analyst or reviewer name" placeholder="Your name" maxlength="80" title="Local analyst or reviewer label; this is not an authenticated account."></div></div></header><main class="content" id="main">${!storage.persistent?alert('This session cannot save to browser storage. Keep a workspace backup before closing the page.','warning'):''}${body}<footer class="application-footer"><span>Project Zidane is fictional. Source evidence and analyst judgments are kept separate.</span><span>Browser-based research prototype</span></footer></main></div></div>${modalHtml()}`;
 updateStorageStatus();
 const dialog=document.querySelector('#editor-dialog');if(dialog){dialog.showModal();dialog.addEventListener('cancel',event=>{event.preventDefault();if(allowLeave()){ui.modal=null;dirty=false;render();}});}
}

function serializeAssessment(form) {
 const fd=new FormData(form),a=C.blankAssessment();
 for(const key of Object.keys(a))if(typeof a[key]==='string')a[key]=String(fd.get(key)??'').trim();
 a.profile_asset_ids=fd.getAll('profile_asset_ids').map(String);a.tags=splitList(fd.get('tags'));a.attack_ids=splitList(fd.get('attack_ids'));
 a.evidence_confidence={level:fd.get('evidence_level'),reason:String(fd.get('evidence_confidence_reason')??'').trim()};
 a.relevance_confidence={level:fd.get('relevance_level'),reason:String(fd.get('relevance_confidence_reason')??'').trim()};a.essential_unknowns=fd.has('essential_unknowns');return a;
}
const splitList=value=>[...new Set(String(value??'').split(',').map(s=>s.trim()).filter(Boolean))];
async function analyzeWithAssistant(form, values) {
 if(assistantState.pending)return;
 const panel=form.closest('.assistant-panel'),runId=panel.dataset.run,candidateId=panel.dataset.candidate;
 const run=repo().get('run',runId).data,baseline=data('baseline',run.baseline_id);
 const scope=values['assistant-scope'], ids=scope==='case'?baseline.candidates.map(c=>c.id):[candidateId];
 const question=String(values['assistant-question']??'').trim(), model=values['assistant-model'];
 const submit=form.querySelector('button[type="submit"]');
 const matches=()=>{const current=document.querySelector('.assistant-panel');return current?.dataset.run===runId&&(scope==='case'||current.dataset.candidate===candidateId)?current:null;};
 const showStatus=text=>{assistantState.status=text;const node=matches()?.querySelector('#assistant-status');if(node)node.textContent=text;};
 const showText=text=>{const current=matches(),box=current?.querySelector('#assistant-result'),output=current?.querySelector('#assistant-output');if(box&&output){box.hidden=false;output.textContent=text;}};
 assistantState.pending=true;assistantState.activity={runId,candidateId,scope};assistantState.result=null;submit.disabled=true;showStatus('Preparing analysis…');
 const downloadButton=panel.querySelector('#assistant-download');if(downloadButton)downloadButton.disabled=true;
 const oldResult=panel.querySelector('#assistant-result');if(oldResult)oldResult.hidden=true;
 try {
  const answer=await assistant.ask({baseline,candidateIds:ids,question,model,onProgress:r=>showStatus(r.text||'Loading model…'),onText:showText});
  const modelLabel=MODELS.find(m=>m.id===model)?.label??model;
  assistantState.result={runId,candidateId,scope,ids,question,modelLabel,answer,caseName:baseline.name,fingerprint:baseline.fingerprint};
  const meta=matches()?.querySelector('#assistant-result-meta');if(meta)meta.textContent=`${modelLabel} · ${ids.join(', ')}`;
  const download=matches()?.querySelector('#assistant-download');if(download)download.disabled=false;
  showText(answer);showStatus('Draft ready. Review it against the original reporting.');
 } catch(error) {
  const incomplete=matches()?.querySelector('#assistant-result');if(incomplete)incomplete.hidden=true;
  showStatus('Analysis could not be completed.');
  notify(error?.message||'The local model could not start. Check browser support and try again.',true);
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
 if(!actor.trim()){notify('Enter your analyst or reviewer name before saving.',true);return;}
 if(kind==='paste-import'){try{stageImportFiles([{name:'Pasted JSON',payload:JSON.parse(values.json)}]);}catch(error){notify(error.message,true);}return;}
 try{
  if(kind==='source')await commit(r=>{
   if(!values.title.trim()||!values.publisher.trim()||!values.coverage_notes.trim()||!C.validUrl(values.url))throw new Error('Provide a title, publisher, coverage notes and valid HTTP(S) URL.');
   const id=values.id||C.newId('source'),existing=values.id?r.get('source',id).data:{};
   return r.save('source',id,{id,title:values.title.trim(),publisher:values.publisher.trim(),published:values.published.trim()||'Unknown',url:values.url.trim(),coverage:values.coverage,coverage_notes:values.coverage_notes.trim(),synthetic:existing.synthetic??false},actor,'source.saved',revision);
  },'Source saved. Existing frozen inputs are unchanged.');
  else if(kind==='candidate')await commit(r=>{
   if(!values.campaign.trim()||!values.title.trim())throw new Error('Campaign and a neutral behavior title are required.');r.get('source',values.source_id);
   const id=values.id||C.newId('candidate');return r.save('candidate',id,{id,campaign:values.campaign.trim(),title:values.title.trim(),source_id:values.source_id,source_location:values.source_location.trim(),quote:values.quote.trim(),observation:values.observation.trim(),preparer_notes:values.preparer_notes.trim()},actor,'candidate.saved',revision);
  },'Evidence draft saved. Freeze a new case to use this version.');
  else if(kind==='freeze')await commit(r=>C.freezeCase(r,values.campaign.trim(),values.name,values.profile_version,values.rules_version,actor),'Case frozen with its exact inputs.',()=>{ui.page='cases';location.hash='/cases';});
  else if(kind==='new-run')await commit(r=>C.createRun(r,values.baseline_id,values.name,actor),'Independent run created with blank judgments.',result=>{ui.runId=result.id;ui.candidateId=null;ui.analysisTab='assessment';ui.page='analysis';location.hash='/analysis';});
  else if(kind==='assessment'){const a=serializeAssessment(form);await commit(r=>C.saveAssessment(r,values.run_id,values.candidate_id,a,actor,revision),'Assessment saved and evaluated against the frozen rules.');}
  else if(kind==='summary')await commit(r=>C.saveSummary(r,values.run_id,Object.fromEntries(Array.from({length:7},(_,i)=>[String(i),values[`q${i}`]??''])),actor,revision),'Initial campaign summary saved.');
  else if(kind==='complete')await commit(r=>C.completeRun(r,values.run_id,Number(values.elapsed_minutes),actor,revision),'Initial analysis completed and frozen.');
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
 const nav=event.target.closest('[data-nav]');if(nav){event.preventDefault();navigate(nav.dataset.nav);return;}
 const target=event.target.closest('[data-action]');if(!target||busy)return;const action=target.dataset.action,id=target.dataset.id;
 try{
  if(action==='navigate')navigate(target.dataset.page);
  else if(action==='toggle-menu'){ui.mobileMenu=!ui.mobileMenu;document.querySelector('#workspace-navigation')?.classList.toggle('open',ui.mobileMenu);target.setAttribute('aria-expanded',String(ui.mobileMenu));}
  else if(action==='backup')backup();
  else if(action==='download-assistant'&&assistantState.result){const r=assistantState.result;download('zidane_ai_draft.txt',`AI draft — check against the source\nCase: ${r.caseName}\nFingerprint: ${r.fingerprint}\nEvidence: ${r.ids.join(', ')}\nModel: ${r.modelLabel}\nQuestion: ${r.question}\n\n${r.answer}\n`,'text/plain;charset=utf-8');}
  else if(action==='goto-import'){navigate('exports');document.querySelector('#import-panel')?.scrollIntoView({block:'center',behavior:'smooth'});}
  else if(action==='open-run')navigate('analysis',{runId:id,analysisTab:'assessment',candidateId:null});
  else if(action==='open-exports')navigate('exports',{exportRun:id});
  else if(['new-run','edit-source','edit-candidate','freeze-case'].includes(action)){
   if(!allowLeave())return;ui.modal={type:({'new-run':'run','edit-source':'source','edit-candidate':'candidate','freeze-case':'freeze'})[action],id,caseId:target.dataset.case};dirty=false;render();
  }else if(action==='close-modal'){if(allowLeave()){ui.modal=null;dirty=false;render();}}
  else if(action==='tab'){if(!allowLeave())return;ui[target.dataset.group]=target.dataset.tab;dirty=false;render();}
  else if(action==='export-case')download(`zidane_${id}_neutral.json`,C.jsonText(C.caseInterchange(data('baseline',id))));
  else if(action==='export-run-file'){
   const bundle=C.buildBundle(repo(),ui.exportRun,ui.reviewedExport),format=target.dataset.format;
   const content=format==='json'?C.jsonText(bundle):format==='csv'?C.csvText(bundle):C.markdownText(bundle);
   download(`zidane_${ui.exportRun}_${ui.reviewedExport?'reviewed':'initial'}.${format}`,content,format==='json'?'application/json':format==='csv'?'text/csv;charset=utf-8':'text/markdown;charset=utf-8');
  }else if(action==='export-misp'){
   const bundle=C.buildBundle(repo(),ui.exportRun,ui.reviewedExport),payload=await C.mispPayload(bundle);
   download(`zidane_${ui.exportRun}_misp.json`,C.jsonText(payload));notify('Reviewed MISP event downloaded. No server was contacted.');
  }else if(action==='export-comparison'){
   const comparison=C.compareRuns(repo(),ui.leftRun,ui.rightRun),logs=records('disagreement').map(r=>r.data).filter(d=>[d.left_run,d.right_run].includes(ui.leftRun)&&[d.left_run,d.right_run].includes(ui.rightRun));download('zidane_comparison.json',C.jsonText({...comparison,disagreements:logs}));
  }else if(action==='import-files')await importSelected();
  else if(action==='reload'){
   if(!allowLeave())return;const current=await storage.load();if(current){envelope=current;state=current.workspace;otherTab=false;dirty=false;render();notify('Loaded the current saved workspace.');}
  }
 }catch(error){notify(error.message,true);}
});
document.addEventListener('input',event=>{const form=event.target.closest('form[data-form]');if(form&&form.dataset.form!=='assistant'){dirty=true;updateStorageStatus();}});
document.addEventListener('change',async event=>{
 const target=event.target;if(busy)return;
 try{
  if(target.id==='actor-name'){
   const next=target.value.trim();if(!next){target.value=actor;notify('Enter a name to label analyst and reviewer actions.',true);return;}if(!allowLeave()){target.value=actor;return;}
   actor=next;try{localStorage.setItem('zidane-actor',actor);}catch{}dirty=false;ui.runId=null;ui.reviewRunId=null;render();return;
  }
  if(target.id==='import-files'){
   const selected=[...target.files];if(!selected.length)return;if(!allowLeave()){target.value='';return;}
   const imported=[];for(const file of selected){if(file.size>50*1024*1024)throw new Error('Choose JSON files no larger than 50 MB.');const payload=JSON.parse(await file.text());if(!['zidane.frontend.workspace.v1','zidane.case.v1','zidane.run.v1'].includes(payload.schema))throw new Error(`${file.name} is not a supported Zidane workspace, case or analysis export.`);imported.push({name:file.name,payload});}
   if(imported.some(f=>f.payload.schema==='zidane.frontend.workspace.v1')&&imported.length>1)throw new Error('Restore one complete workspace backup at a time. Case and analysis files can be imported together.');
   stageImportFiles(imported);return;
  }
  if(target.name==='reviewed_view'){if(!allowLeave()){target.checked=ui.reviewedExport;return;}ui.reviewedExport=target.checked;render();return;}
  const change=target.dataset.change;if(!change)return;
  const map={'active-run':'runId','candidate':'candidateId','review-run':'reviewRunId','review-candidate':'reviewCandidateId','profile-version':'profileVersion','rules-version':'rulesVersion','campaign':'evidenceCampaign','compare-left':'leftRun','compare-right':'rightRun','export-run':'exportRun'};
  if(!allowLeave()){if(map[change]&&ui[map[change]]!=null)target.value=ui[map[change]];return;}dirty=false;
  if(map[change])ui[map[change]]=target.value;
  if(change==='active-run')ui.candidateId=null;if(change==='review-run')ui.reviewCandidateId=null;if(change==='compare-left')ui.rightRun=null;render();
 }catch(error){notify(error.message,true);}
});
function stageImportFiles(items) {
 const schemas=['zidane.frontend.workspace.v1','zidane.case.v1','zidane.run.v1'];
 for(const item of items)if(!item.payload||typeof item.payload!=='object'||!schemas.includes(item.payload.schema))throw new Error('Choose a supported Zidane workspace, case, or analyst JSON export.');
 if(items.some(i=>i.payload.schema==='zidane.frontend.workspace.v1')&&items.length>1)throw new Error('Restore one full workspace backup at a time.');
 ui.imports=items;dirty=false;render();notify('JSON checked. Use the import button to add it to this browser.');
}
async function importSelected() {
 if(!ui.imports.length)throw new Error('Choose an exported JSON file first.');
 const selected=ui.imports;
 if(selected[0].payload.schema==='zidane.frontend.workspace.v1'){
  await C.validateWorkspace(selected[0].payload);
  if(!window.confirm('Restore this complete backup? It will replace this browser’s current workspace. Download a current backup first if you need to preserve both.'))return;
  if(busy)return;busy=true;
  try{const saved=await storage.save(C.clone(selected[0].payload),envelope.revision);envelope=saved;state=saved.workspace;ui.imports=[];otherTab=false;dirty=false;channel?.postMessage({revision:saved.revision});render();notify('Workspace restored from the validated browser backup.');}finally{busy=false;}
 }else await commit(async r=>{let result;for(const file of selected)result=await C.importInterchange(r,file.payload,actor);return result;},'Files imported. Frozen inputs and initial analyst decisions were checked.',result=>{ui.imports=[];if(result?.run_id)ui.exportRun=result.run_id;});
}
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
window.addEventListener('hashchange',()=>{const next=location.hash.slice(2);if(next===ui.page)return;if(!(next in pages))return;if(!allowLeave()){history.replaceState(null,'',`#/${ui.page}`);return;}ui.page=next;ui.modal=null;ui.mobileMenu=false;dirty=false;render();});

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
  state=envelope.workspace;render();
 }catch(error){app.innerHTML=`<div class="boot"><span class="boot-symbol">Z</span><h1>The workspace could not open</h1><p>${h(error.message)}</p><p>Refresh the page to try again. Existing browser data has not been cleared.</p></div>`;}
}
boot();
