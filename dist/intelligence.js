// MISP-inspired, defensive report triage. Local assessments, not incident severity.
import * as C from './core.js';
export const TRIAGE_VERSION='zidane-triage-1.0';
export const RELIABILITY=[['f','F — cannot judge'],['a','A — completely reliable'],['b','B — usually reliable'],['c','C — fairly reliable'],['d','D — not usually reliable'],['e','E — unreliable']];
export const CREDIBILITY=[['6','6 — cannot judge'],['1','1 — confirmed by other sources'],['2','2 — probably true'],['3','3 — possibly true'],['4','4 — doubtful'],['5','5 — improbable']];
export const AI_TRIAGE_RULES='[ZIDANE_TRIAGE_V1] Review the selected report passages for defensive intelligence triage. Use only cited passage IDs and locations. Distinguish observed facts, analyst inference, and hypothetical Zidane relevance. RETAIN only a supported finding with a documented or explicitly conditional general defensive lesson and actionable defensive check; missing essential evidence or profile information means DEFER. EXCLUDE only a demonstrated unsupported or irrelevant finding, not missing evidence, and never infer an entire report is irrelevant from partial coverage. Assess source reliability and information credibility separately; unknown is acceptable. Do not infer corroboration from repetition or invent ATT&CK IDs, indicators, or facts. Identify broad defensive themes, not attack paths or exploitation instructions. Return suggested disposition, short evidence rationale, uncertainty, defensive next step, and what a human should verify. This is a draft, not a saved decision or authority to change review status.';
const norm=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
const unique=xs=>[...new Set(xs.filter(Boolean))];
const rank={retain:0,defer:1,exclude:2};
const safeTag=v=>norm(v).replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,100);
export function sourceKey(source){
 try{const u=new URL(source.url);if(!['http:','https:'].includes(u.protocol))throw Error();u.hash='';for(const p of [...u.searchParams.keys()])if(/^utm_/i.test(p)||['fbclid','gclid'].includes(p))u.searchParams.delete(p);u.searchParams.sort();return u.href.replace(/\/$/,'');}catch{return 'source:'+String(source.id??source.title??'unknown');}
}
export function sourceGrades(source={}){
 return {reliability:RELIABILITY.some(([v])=>v===source.source_reliability)?source.source_reliability:'f',credibility:CREDIBILITY.some(([v])=>v===source.information_credibility)?source.information_credibility:'6'};
}
export function sourceTags(source){
 const g=sourceGrades(source);
 return ['admiralty-scale:source-reliability="'+g.reliability+'"','admiralty-scale:information-credibility="'+g.credibility+'"'];
}
export function passageKey(c){return norm(c.campaign)+'|'+norm(c.quote||c.observation||c.id);}
export function classifyPassage(entries){
 // Each analyst contributes only their latest saved assessment of this passage.
 const byAnalyst=new Map();
 for(const x of [...entries].sort((a,b)=>String(b.updated??'').localeCompare(String(a.updated??''))))if(!byAnalyst.has(norm(x.analyst)))byAnalyst.set(norm(x.analyst),x);
 const all=[...byAnalyst.values()],decided=all.filter(x=>['retain','defer','exclude'].includes(x.decision)&&!x.awaiting);
 const distinct=unique(decided.map(x=>x.decision)),conflict=distinct.length>1;
 const retained=decided.filter(x=>x.decision==='retain'&&x.validRetain),invalid=decided.some(x=>x.decision==='retain'&&!x.validRetain);
 let decision='unassessed',reason='No saved analyst decision.',reviewed=false;
 if(conflict){decision='defer';reason='Analyses disagree; resolve the difference in review.';}
 else if(retained.length&&!invalid){decision='retain';reviewed=retained.some(x=>x.reviewed);reason=reviewed?'At least one valid retained finding has independent review.':'Eligible analyst-retained finding; independent review is pending.';}
 else if(decided.length&&decided.every(x=>x.decision==='exclude'&&x.reviewed)&&!invalid){decision='exclude';reviewed=true;reason='All recorded decisions for this passage are reviewed exclusions.';}
 else if(all.length){decision='defer';reason=invalid?'Retention requirements are not satisfied.':'Missing decision, evidence, profile information or independent review.';}
 return {decision,reason,reviewed,conflict,entries:all};
}
export function classifyReport(passages,coverage){
 const counts={retain:0,defer:0,exclude:0,unassessed:0,reviewedRetain:0,conflicts:0};
 for(const p of passages){counts[p.decision]++;if(p.decision==='retain'&&p.reviewed)counts.reviewedRetain++;if(p.conflict)counts.conflicts++;}
 if(counts.retain)return {decision:'retain',reason:counts.reviewedRetain?'Contains independently reviewed retained intelligence.':'Contains eligible analyst-retained intelligence; review pending.',counts};
 if(passages.length&&counts.exclude===passages.length&&coverage==='complete')return {decision:'exclude',reason:'Complete report coverage and all passages independently excluded. Keep provenance for audit.',counts};
 return {decision:'defer',reason:!passages.length?'No saved evidence yet.':counts.conflicts?'Conflicting judgments need review.':coverage!=='complete'?'Incomplete source coverage or unresolved findings.':'No eligible retained finding; additional evidence or review needed.',counts};
}
function bestPoints(passages){
 let best={relevance:0,evidence:0,action:0};
 for(const p of passages){
  if(p.decision==='exclude')continue;
  for(const x of p.entries){
   if(!x.supported||x.decision==='exclude')continue;
   const relevance=({'directly relevant':30,'strongly analogous':25,'generally instructive':15})[x.relevance]??0;
   const evidence=({high:20,medium:15,low:8})[x.confidence]??0;
   const action=x.actionable?10:0;
   if(relevance+evidence+action>best.relevance+best.evidence+best.action)best={relevance,evidence,action};
  }
 }
 return best;
}
export function scoreReport(passages,source,publisherCount){
 const g=sourceGrades(source),best=bestPoints(passages);
 const points={...best,reliability:({a:15,b:12,c:9,d:4,e:0,f:0})[g.reliability],credibility:({'1':15,'2':12,'3':8,'4':4,'5':0,'6':0})[g.credibility],volume:Math.min(10,Math.max(0,publisherCount-1)*5)};
 return {points,score:Object.values(points).reduce((a,b)=>a+b,0)};
}
export function buildIntelligence(repo,capacity=5){
 const sources=repo.list('source'),baselines=repo.list('baseline'),runs=repo.list('run');
 const groups=new Map(),byId=new Map(),campaignLabels=new Map(),baseMap=new Map(baselines.map(r=>[r.id,r.data]));
 const superseded=new Set(baselines.map(r=>r.data.supersedes).filter(Boolean));
 function register(s,current=false){
  if(!s||s.synthetic)return null;
  const key=sourceKey(s);
  if(!groups.has(key))groups.set(key,{key,source:s,currentSourceId:current?s.id:null,sourceIds:new Set(),campaigns:new Set(),passages:new Map(),runRefs:new Map(),aiChoices:new Map()});
  const g=groups.get(key);g.sourceIds.add(s.id);if(current&&!g.currentSourceId){g.source=s;g.currentSourceId=s.id;}
  if(current)byId.set(s.id,g);
  return g;
 }
 function add(g,c){if(!g||!c)return null;const k=passageKey(c);const campaign=norm(c.campaign);if(campaign){g.campaigns.add(campaign);if(!campaignLabels.has(campaign))campaignLabels.set(campaign,c.campaign);}
  if(!g.passages.has(k))g.passages.set(k,{key:k,candidate:c,entries:[]});return g.passages.get(k);
 }
 for(const r of sources)register(r.data,true);
 for(const r of repo.list('candidate'))add(byId.get(r.data.source_id),r.data);
 for(const r of baselines){
  const b=r.data;if(superseded.has(b.id)&&!runs.some(x=>x.data.baseline_id===b.id))continue;
  for(const s of Object.values(b.sources??{})){const g=register(s);if(g&&b.campaign){const key=norm(b.campaign);g.campaigns.add(key);if(!campaignLabels.has(key))campaignLabels.set(key,b.campaign);}}
  for(const c of b.candidates??[]){
   const g=register(b.sources[c.source_id]);if(!g)continue;add(g,c);
   if(!superseded.has(b.id)){const choices=g.aiChoices.get(b.id)??[];choices.push({id:c.id,title:c.title});g.aiChoices.set(b.id,choices);}
  }
 }
 for(const r of runs){
  const run=r.data,b=baseMap.get(run.baseline_id);if(!b)continue;
  for(const c of b.candidates??[]){
   const g=register(b.sources[c.source_id]),p=add(g,c);if(!p)continue;
   g.runRefs.set(r.id,{id:r.id,analyst:run.analyst,status:run.status});
   const a=run.assessments?.[c.id];if(!a)continue;
   const e=C.effectiveEvaluation(run,c.id,true),reviewed=!!run.reviews?.[c.id]?.length;
   let validRetain=false;if(e.decision==='retain'){try{validRetain=C.retentionIssues(c,a,b.profile,b.sources,b.ruleset.require_translation_fields??false,b.ruleset).length===0;}catch{}}
   p.entries.push({analyst:run.analyst,updated:r.updated_at,decision:e.decision,awaiting:!reviewed&&!!e.awaiting_decision,reviewed,validRetain,relevance:a.relevance,supported:a.evidence_status==='supports',confidence:a.evidence_confidence?.level,actionable:!!String(a.next_step??'').trim(),attackIds:(reviewed&&e.decision==='retain'&&validRetain?(a.attack_ids??[]):[]).filter(id=>/^T\d{4}(?:\.\d{3})?$/.test(id)&&String(a.notes??'').includes('ATT&CK '+id+':')),runId:r.id,candidateId:c.id});
  }
 }
 const campaignGroups=new Map();
 for(const g of groups.values())for(const c of g.campaigns){if(!campaignGroups.has(c))campaignGroups.set(c,[]);campaignGroups.get(c).push(g);}
 function publishersFor(gs){return unique(gs.filter(g=>g.passages.size).map(g=>norm(g.source.publisher)).filter(x=>x&&x!=='unknown'&&x!=='not known'));}
 const reports=[...groups.values()].map(g=>{
  const passages=[...g.passages.values()].map(p=>({...classifyPassage(p.entries),key:p.key,candidateId:p.candidate.id,title:p.candidate.title}));
  const campaignKeys=[...g.campaigns],publishers=Math.max(0,...campaignKeys.map(c=>publishersFor(campaignGroups.get(c)??[]).length));
  const disposition=classifyReport(passages,g.source.coverage),scoring=scoreReport(passages,g.source,publishers);
  const techniqueIds=unique(passages.filter(p=>p.decision==='retain'&&p.reviewed).flatMap(p=>p.entries.flatMap(x=>x.attackIds??[]))).sort();
  const tags=[...sourceTags(g.source),'zidane:triage="'+disposition.decision+'"',...campaignKeys.map(safeTag).filter(Boolean).map(c=>'zidane:campaign="'+c+'"'),...techniqueIds.map(t=>'zidane:attack-technique="'+t+'"')];
  return {key:g.key,source:g.source,currentSourceId:g.currentSourceId,campaignKeys,campaigns:campaignKeys.map(c=>campaignLabels.get(c)),publisherCount:publishers,passages,techniqueIds,tags,...disposition,...scoring,runRefs:[...g.runRefs.values()],aiChoices:[...g.aiChoices.entries()].map(([baselineId,choices])=>({baselineId,caseName:baseMap.get(baselineId)?.name??'',choices})),needsReview:disposition.decision==='defer'||(disposition.decision==='retain'&&(disposition.counts.reviewedRetain<disposition.counts.retain||disposition.counts.conflicts>0||disposition.counts.defer>0||disposition.counts.unassessed>0||g.source.coverage!=='complete'))};
 });
 reports.sort((a,b)=>rank[a.decision]-rank[b.decision]||b.score-a.score||b.publisherCount-a.publisherCount||String(a.source.title).localeCompare(String(b.source.title)));
 const reportCounts={retain:0,defer:0,exclude:0};reports.forEach(r=>reportCounts[r.decision]++);
 const adversaries=[...campaignGroups].map(([key,gs])=>{
  const rs=reports.filter(r=>r.campaignKeys.includes(key)),counts={retain:0,defer:0,exclude:0};rs.forEach(r=>counts[r.decision]++);
  return {name:campaignLabels.get(key),key,reportCount:rs.length,publisherCount:publishersFor(gs).length,score:Math.max(0,...rs.map(r=>r.score)),decision:counts.retain?'retain':counts.defer?'defer':'exclude',counts};
 }).sort((a,b)=>rank[a.decision]-rank[b.decision]||b.score-a.score||b.reportCount-a.reportCount||String(a.name).localeCompare(String(b.name)));
 const links=[];
 for(let i=0;i<reports.length;i++)for(let j=i+1;j<reports.length;j++){
  const a=reports[i],b=reports[j],campaigns=a.campaignKeys.filter(x=>b.campaignKeys.includes(x)).map(x=>campaignLabels.get(x)),techniques=a.techniqueIds.filter(x=>b.techniqueIds.includes(x));
  if(campaigns.length||techniques.length)links.push({from:a.key,to:b.key,fromTitle:a.source.title,toTitle:b.source.title,campaigns,techniques,relation:'shared analytical context; not proof of common attribution or corroboration'});
 }
 capacity=Math.max(1,Math.min(100,Math.floor(Number(capacity)||5)));
 const waiting=reports.filter(r=>r.needsReview&&r.decision!=='exclude').sort((a,b)=>rank[a.decision]-rank[b.decision]||b.score-a.score||b.publisherCount-a.publisherCount||a.key.localeCompare(b.key));
 const queue=waiting.slice(0,capacity).map(r=>r.key),overflow=waiting.slice(capacity).map(r=>r.key);
 return {version:TRIAGE_VERSION,reports,reportCounts,adversaries,links,queue,overflow,capacity,notice:'Local review priority, not attack likelihood or incident severity. Distinct publisher names are a volume proxy, not proof of independent corroboration. Reviewed findings remain authoritative; decisions are not modified.'};
}
export function exportIntelligence(view){
 return {schema:'zidane.intelligence-triage.v1',version:view.version,generated_at:new Date().toISOString(),notice:view.notice,report_counts:view.reportCounts,adversaries:view.adversaries,review_queue:view.queue,deferred_workload:view.overflow,capacity:view.capacity,reports:view.reports.map(r=>({source_id:r.source.id,source_title:r.source.title,url:r.source.url,publisher:r.source.publisher,coverage:r.source.coverage,campaigns:r.campaigns,disposition:r.decision,reason:r.reason,score:r.score,points:r.points,counts:r.counts,distinct_publisher_labels:r.publisherCount,context_tags:r.tags,reviewed_techniques:r.techniqueIds,passage_decisions:r.passages.map(p=>({id:p.candidateId,title:p.title,decision:p.decision,reviewed:p.reviewed,reason:p.reason,run_ids:unique(p.entries.map(x=>x.runId))}))})),relationships:view.links,interchange_notice:'Zidane local analytical export using MISP-style tags. Not a MISP event import. Use the existing reviewed-only MISP export for interchange.'};
}
export function dashboardHtml(view,filter,actor,ai,H){
 const {h,head,stats,btn,badge,select,table,empty,alert}=H;
 const sourceUrl=s=>C.validUrl(s.url)?'<a href="'+h(s.url)+'" target="_blank" rel="noopener noreferrer">Original report</a>':'';
 const status=r=>badge(r.decision,r.decision==='exclude'?'Excluded':r.decision);
 const counts=view.reportCounts,filtered=view.reports.filter(r=>filter==='all'||r.decision===filter);
 const choiceList=[];
 for(const r of view.reports)for(const b of r.aiChoices){const label=r.source.title+' · '+b.caseName; if(b.choices.length>1)choiceList.push([JSON.stringify([b.baselineId,b.choices.map(c=>c.id)]),label+' — all saved passages']);for(const c of b.choices)choiceList.push([JSON.stringify([b.baselineId,[c.id]]),label+' — '+c.title]);}
 const pointsText=p=>'Relevance '+p.relevance+'/30 · source reliability '+p.reliability+'/15 · credibility '+p.credibility+'/15 · evidence '+p.evidence+'/20 · defensive usefulness '+p.action+'/10 · volume '+p.volume+'/10';
 const rows=filtered.map(r=>{
  const own=r.runRefs.find(x=>C.identity(x.analyst)===C.identity(actor));
  const q=view.queue.includes(r.key)?'Next review batch':view.overflow.includes(r.key)?'Waiting for review capacity':r.decision==='exclude'?'Audit only':'No outstanding review flagged';
  return '<tr><td class="table-title"><strong>'+h(r.source.title)+'</strong><span class="small">'+h(r.source.publisher)+' · '+h(r.campaigns.join(', ')||'Unassigned campaign')+'</span><span class="small">'+h(r.source.coverage)+' coverage · '+sourceUrl(r.source)+'</span>'+(r.currentSourceId?btn('Grade source','edit-source','data-id="'+h(r.currentSourceId)+'"','small'):'')+(own?btn('Open analysis','open-run','data-id="'+h(own.id)+'"','small'):'')+'</td><td>'+status(r)+'<span class="small">'+h(r.reason)+'</span><span class="small">'+h(q)+'</span></td><td><strong>'+r.score+'/100</strong><progress value="'+r.score+'" max="100" aria-label="Review priority score"></progress><details><summary>Score breakdown</summary><p>'+h(pointsText(r.points))+'</p></details></td><td><strong>'+r.passages.length+' passages</strong><span class="small">'+r.counts.retain+' retain · '+r.counts.defer+' defer · '+r.counts.exclude+' excluded · '+r.counts.unassessed+' unassessed</span><span class="small">'+r.counts.reviewedRetain+' reviewed retains · '+r.counts.conflicts+' conflicts</span></td><td>'+r.publisherCount+'<span class="small">distinct publisher labels</span><details><summary>MISP context tags</summary><p class="truncated">'+h(r.tags.join(' · '))+'</p></details></td></tr>';
 });
 return head('Intelligence triage','Executive intelligence dashboard','Review the reports and campaigns most relevant to Zidane. The dashboard ranks work from existing saved evidence and decisions, without changing any assessment.',btn('Export triage summary','export-triage','','small','download'))+
 stats([['Unique reports',view.reports.length,'Deduplicated by source URL','file'],['Retain',counts.retain,'Contains eligible retained findings','check'],['Defer',counts.defer,'Needs evidence or review','clock'],['Excluded',counts.exclude,'Complete coverage and reviewed exclusions','shield']])+
 '<section class="panel"><h2>Executive summary</h2><p>'+h(view.adversaries.length+' campaign labels · '+view.queue.length+' reports in the next review batch · '+view.overflow.length+' waiting for capacity. '+counts.retain+' reports contain retained intelligence; '+view.reports.filter(r=>r.counts.reviewedRetain).length+' have at least one independently reviewed retain.')+'</p><p class="small">'+h(view.notice)+'</p><div class="form-grid">'+select('triage-capacity','Review capacity (reports per batch)',[1,3,5,10,20,50,100].map(x=>[String(x),String(x)]),String(view.capacity),'data-change="triage-capacity"','Capacity changes the work queue, never the disposition.')+select('triage-filter','Filter report disposition',[['all','All reports'],['retain','Retain'],['defer','Defer'],['exclude','Excluded']],filter,'data-change="triage-filter"')+'</div></section>'+
 '<section class="panel"><h2>Priority by adversary / campaign</h2><p class="small">Campaign labels are analyst-assigned, not verified attribution. Highest report score ranks a campaign; report volume breaks ties.</p>'+(view.adversaries.length?table(['Campaign','Disposition','Reports','Publisher labels','Top score'],view.adversaries.map(a=>'<tr><td><strong>'+h(a.name)+'</strong></td><td>'+status(a)+'</td><td>'+a.reportCount+'<span class="small"> · '+a.counts.retain+' retained / '+a.counts.defer+' deferred / '+a.counts.exclude+' excluded</span></td><td>'+a.publisherCount+'</td><td>'+a.score+'/100</td></tr>')):empty('No campaigns yet','Create a case and add source evidence.'))+'</section>'+
 '<section class="panel"><h2>Ranked report library</h2><p class="small">Retained reports lead, followed by deferred and excluded reports. Within each disposition, the rubric ranks priority. Grades are analyst-entered and default to unknown.</p>'+(rows.length?table(['Report','Disposition / queue','Priority score','Evidence volume','Related volume / tags'],rows):empty('No reports match','Add a source or change the filter.',btn('Add a source','edit-source','','small','plus')))+'</section>'+
 '<section class="panel"><h2>Cross-report intelligence relationships</h2><p class="small">These links reflect shared campaign labels or explicitly mapped, independently reviewed ATT&CK context. They are not IOC correlations, evidence of common attribution, or proof of a Zidane vulnerability.</p>'+(view.links.length?table(['Report A','Report B','Shared context'],view.links.slice(0,50).map(l=>'<tr><td>'+h(l.fromTitle)+'</td><td>'+h(l.toTitle)+'</td><td>'+h([l.campaigns.length?'Campaign: '+l.campaigns.join(', '):'',l.techniques.length?'Reviewed ATT&CK: '+l.techniques.join(', '):''].filter(Boolean).join(' · '))+'</td></tr>')):empty('No shared context yet','Add and review additional reports with common campaign labels or evidence-backed technique mappings.'))+(view.links.length>50?'<p class="small">Showing the first 50 relationships. Export for the full list.</p>':'')+'</section>'+
 '<section class="panel"><h2>AI triage assistant</h2><p>Use the existing local AI engine to propose a disposition, evidence rationale, defensive next step and missing information. AI cannot change saved decisions, scores, source grades or reviews.</p>'+(choiceList.length?'<form data-form="triage-ai">'+select('triage-context','Report and frozen evidence',choiceList,ai.context??choiceList[0][0])+select('triage-model','Local model',ai.models,ai.model??ai.models[0][0])+'<button type="submit" class="btn primary" '+(ai.pending?'disabled':'')+'>Analyze saved evidence</button><p class="small" id="triage-ai-status" role="status" aria-live="polite">'+h(ai.status??'')+'</p></form>':empty('No saved passages','Create a case with source evidence before running AI.'))+'<div id="triage-ai-draft" '+(ai.answer?'':'hidden')+'><h3>AI draft — not an analyst decision</h3><p class="small">'+h(ai.meta??'')+'</p><pre id="triage-ai-output">'+h(ai.answer??'')+'</pre></div><details><summary>Read the AI ruleset</summary><p>'+h(AI_TRIAGE_RULES)+'</p></details></section>'+
 '<section class="panel"><h2>MISP-guided rubric · '+h(TRIAGE_VERSION)+'</h2><div class="decision-guide"><strong>Retain</strong><p>At least one eligible saved retain decision; independently reviewed retains are distinguished from provisional decisions.</p><strong>Defer</strong><p>Missing evidence, unclear relevance, conflicting judgments, incomplete coverage or review needs. Volume can raise review priority but cannot override the evidence gate.</p><strong>Excluded</strong><p>Only when coverage is complete and every passage has an independent exclusion decision. Nothing is deleted.</p></div><h3>100-point prioritization</h3><p class="small">Relevance (30) + source reliability (15) + information credibility (15) + evidence confidence (20) + defensive usefulness (10) + distinct publisher volume (10). Relevance, evidence and usefulness come from one strongest supported, non-excluded passage. Unknown grades earn no points; volume is capped. This is a Zidane-specific rubric, not MISP\'s native severity scale.</p><h3>MISP architecture</h3><p class="small">Events organize investigations; event reports contain narrative, attributes record values, objects group related attributes, taxonomies classify context, galaxies contextualize actors and techniques, and correlation relates matching intelligence. Zidane stores local report references and context tags; its separate reviewed-only MISP export prepares an unpublished event. No MISP server is connected and this dashboard export is not a native event import.</p><p class="small"><a href="https://www.misp-project.org/datamodels/" target="_blank" rel="noopener noreferrer">MISP data models</a> · <a href="https://github.com/MISP/misp-taxonomies/tree/main/admiralty-scale" target="_blank" rel="noopener noreferrer">Admiralty Scale</a> · <a href="https://www.misp-project.org/best-practices-in-threat-intelligence.html" target="_blank" rel="noopener noreferrer">MISP best practices</a></p></section>';
}
