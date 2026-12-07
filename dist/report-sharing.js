import * as C from './core.js';
import {validateSynthesis,combinedMarkdown} from './combined.js';
import {validateWeights} from './intelligence.js';

export const COMBINED_SCHEMA='zidane.combined.v1';
export const PACK_SCHEMA='zidane.report-pack.v1';
export const SHARE_SCHEMAS=['zidane.frontend.workspace.v1','zidane.case.v1','zidane.run.v1',COMBINED_SCHEMA,PACK_SCHEMA];
const ensure=(test,message)=>{if(!test)throw Error(message);};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string';
const arr=x=>Array.isArray(x);
const nonempty=x=>str(x)&&x.trim().length>0;
const idPattern=/^E[1-9]\d*$/;
const techPattern=/^T\d{4}(?:\.\d{3})?$/;
const textArray=x=>arr(x)&&x.every(str);
export const actionStages=[['now','Start here — immediate analytical priorities'],['next','Next — further investigation'],['later','Later — defensive considerations']];
export function actionStage(a){return actionStages.some(([key])=>key===a.stage)?a.stage:'next';}

export function collectCaseFiles(repo,keys=null){
 const selected=b=>keys===null||keys.includes(C.identity(b.campaign));
 const baselines=repo.list('baseline').filter(r=>selected(r.data));
 const ids=new Set(baselines.map(b=>b.id));
 const runs=repo.list('run').filter(r=>ids.has(r.data.baseline_id));
 return {cases:baselines.map(r=>C.caseInterchange(r.data)),analyses:runs.map(r=>C.buildBundle(repo,r.id,true))};
}
function validateView(v){
 ensure(obj(v)&&arr(v.campaigns)&&arr(v.reports)&&arr(v.findings)&&arr(v.techniques)&&arr(v.shared)&&arr(v.actions)&&textArray(v.missing)&&typeof v.includeDrafts==='boolean','Invalid combined report structure.');
 ensure(v.findings.length<=5000&&v.reports.length<=5000&&v.campaigns.length<=500,'Report has too many records.');
 validateWeights(v.weights);
 const names=new Map();
 for(const c of v.campaigns){ensure(obj(c)&&nonempty(c.key)&&nonempty(c.name)&&!names.has(c.key)&&Number.isInteger(c.reportCount)&&c.reportCount>=0,'Invalid campaign.');names.set(c.key,c.name);}
 const ids=new Set(),sources=new Set();
 for(const r of v.reports){ensure(obj(r)&&nonempty(r.key)&&str(r.title)&&C.validUrl(r.url)&&textArray(r.campaigns)&&r.campaigns.every(n=>[...names.values()].includes(n))&&['retain','defer','exclude'].includes(r.decision)&&Number.isFinite(r.score)&&r.score>=0&&r.score<=100&&str(r.coverage),'Invalid source report.');sources.add(r.key);}
 for(const f of v.findings){
  ensure(obj(f)&&str(f.id)&&idPattern.test(f.id)&&!ids.has(f.id)&&names.get(f.campaignKey)===f.campaign&&sources.has(f.sourceKey)&&C.validUrl(f.url)&&['source','title','location','observation','quote'].every(k=>str(f[k]))&&typeof f.reviewed==='boolean'&&arr(f.entries)&&f.entries.length>0&&arr(f.techniques),'Invalid finding.');ids.add(f.id);
  for(const e of f.entries)ensure(obj(e)&&typeof e.reviewed==='boolean'&&nonempty(e.runId)&&nonempty(e.candidateId)&&arr(e.techniques)&&arr(e.context)&&str(e.action),'Invalid finding provenance.');
  for(const t of f.techniques)ensure(obj(t)&&techPattern.test(t.id)&&str(t.name)&&nonempty(t.reason)&&typeof t.reviewed==='boolean','Invalid technique mapping.');
 }
 const refs=xs=>textArray(xs)&&xs.every(x=>ids.has(x));
 for(const t of [...v.techniques,...v.shared]){
  ensure(obj(t)&&techPattern.test(t.id)&&str(t.name)&&arr(t.campaigns)&&t.campaigns.length===t.campaignCount&&Number.isInteger(t.reviewedCampaignCount)&&t.reviewedCampaignCount>=0&&t.reviewedCampaignCount<=t.campaignCount,'Invalid technique summary.');
  for(const c of t.campaigns)ensure(obj(c)&&[...names.values()].includes(c.name)&&refs(c.evidenceIds)&&refs(c.reviewedIds)&&c.reviewedIds.every(x=>c.evidenceIds.includes(x)),'Invalid technique evidence references.');
 }
 ensure(v.shared.every(t=>t.campaignCount>=2)&&Number.isInteger(v.reviewed)&&v.reviewed===v.findings.filter(f=>f.reviewed).length,'Invalid report counts.');
 for(const a of v.actions)ensure(obj(a)&&nonempty(a.action)&&refs(a.evidenceIds)&&refs(a.reviewedIds)&&a.reviewedIds.every(x=>a.evidenceIds.includes(x)),'Invalid action reference.');
}
async function seal(payload){return {...payload,fingerprint:await C.fingerprint(payload)};}
function contents(file){const {fingerprint,...data}=file;return data;}
export async function makeCombinedFile(view,draft,repo=null,{title='',origin='workspace'}={}){
 validateView(view);if(draft)validateSynthesis(draft,{findings:view.findings});
 const cases=repo?collectCaseFiles(repo,view.campaigns.map(c=>c.key)):{cases:[],analyses:[]};
 return seal({schema:COMBINED_SCHEMA,id:C.newId('combined'),title:nonempty(title)?title.trim().slice(0,180):view.campaigns.map(c=>c.name).join(' + ').slice(0,180)||'Combined threat assessment',created_at:C.now(),origin,view:C.clone(view),draft:draft?C.clone(draft):null,...cases,notice:'Portable snapshot, not a verified publication. Imported reports are kept separate from live analyst decisions. Source excerpts and self-declared reviewer records are included.'});
}
export async function makeReportPack(repo){return seal({schema:PACK_SCHEMA,id:C.newId('reports'),created_at:C.now(),...collectCaseFiles(repo),notice:'Portable frozen case and analysis files. Existing conflicting IDs are not overwritten.'});}
export async function validateShareFile(file){
 ensure(obj(file)&&[COMBINED_SCHEMA,PACK_SCHEMA].includes(file.schema)&&nonempty(file.id)&&file.id.length<=200&&Number.isFinite(Date.parse(file.created_at))&&arr(file.cases)&&arr(file.analyses)&&file.cases.length+file.analyses.length<=5000,'Invalid report sharing file.');
 ensure(str(file.fingerprint)&&file.fingerprint===await C.fingerprint(contents(file)),'Report file is incomplete or changed. Ask the sender for the original JSON.');
 if(file.schema===COMBINED_SCHEMA){
  ensure(nonempty(file.title)&&file.title.length<=180&&['workspace','worked-example'].includes(file.origin),'Invalid report metadata.');
  validateView(file.view);
  if(file.draft!==null)validateSynthesis(file.draft,{findings:file.view.findings});
 }
 const scratch=new C.Repository(C.emptyWorkspace());
 for(const item of file.cases){ensure(item.schema==='zidane.case.v1','Invalid case entry.');await C.importInterchange(scratch,item,'Report file validation');}
 for(const item of file.analyses){ensure(item.schema==='zidane.run.v1','Invalid analysis entry.');await C.importInterchange(scratch,item,'Report file validation');}
 return file;
}
export async function mergeSupportingFiles(repo,file,actor){
 await validateShareFile(file);
 // Preflight in a clone. The caller additionally commits the full working workspace atomically.
 const scratch=new C.Repository(C.clone(repo.state));
 for(const item of [...file.cases,...file.analyses])await C.importInterchange(scratch,item,actor);
 for(const item of [...file.cases,...file.analyses])await C.importInterchange(repo,item,actor);
 return {cases:file.cases.length,analyses:file.analyses.length};
}
export function archiveReports(state){return Array.isArray(state.combined_reports)?state.combined_reports:[];}
export async function validateArchive(state){ensure(state.combined_reports===undefined||Array.isArray(state.combined_reports),'Invalid saved reports in backup.');const archive=archiveReports(state);ensure(archive.length<=250,'Too many saved reports in this backup.');const seen=new Set();for(const file of archive){ensure(file.schema===COMBINED_SCHEMA&&!seen.has(file.id),'Invalid or duplicate combined report.');await validateShareFile(file);seen.add(file.id);}return true;}
export async function addArchivedReport(state,file){
 await validateShareFile(file);ensure(file.schema===COMBINED_SCHEMA,'Not a combined assessment.');
 const archive=archiveReports(state),existing=archive.find(x=>x.id===file.id);
 if(existing){ensure(existing.fingerprint===file.fingerprint,'A different report uses this ID. The existing saved report was not overwritten.');return existing;}
 ensure(archive.length<250,'Saved report limit reached. Download and remove an older report first.');
 state.combined_reports=[file,...archive];return file;
}
export function reportText(file){
 return '# '+file.title+'\n\nSaved '+file.created_at.slice(0,10)+' · '+(file.origin==='worked-example'?'Worked example — illustrative analyst judgments, not independently reviewed.':'Saved assessment snapshot — verify before sharing.')+'\n\n'+combinedMarkdown(file.view,file.draft);
}
