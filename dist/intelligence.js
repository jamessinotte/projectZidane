// MISP-inspired, defensive report triage. Local assessments, not incident severity.
import * as C from './core.js';
export const TRIAGE_VERSION='zidane-triage-1.2';
export const DEFAULT_WEIGHTS=Object.freeze({relevance:30,evidence:20,reliability:15,credibility:15,action:10,volume:10});
export const WEIGHT_LABELS={relevance:'Zidane relevance',evidence:'Evidence confidence',reliability:'Source reliability',credibility:'Information credibility',action:'Defensive usefulness',volume:'Report volume'};
export const WEIGHT_REASONS={relevance:'Directs scarce analyst time toward Zidane-relevant findings.',evidence:'Rewards stronger support for a finding.',reliability:'Separately reflects trust in the publisher.',credibility:'Separately reflects credibility of the specific information.',action:'Rewards a practical defensive follow-up.',volume:'A capped workload signal, not independent confirmation.'};
export function validateWeights(input){
 const keys=Object.keys(DEFAULT_WEIGHTS);
 if(!input||keys.some(k=>!Number.isInteger(input[k])||input[k]<0||input[k]>100)||keys.reduce((sum,k)=>sum+input[k],0)!==100)throw Error('Enter whole-number weights from 0 to 100 that total exactly 100%.');
 return Object.fromEntries(keys.map(k=>[k,input[k]]));
}
export function safeWeights(input){try{return validateWeights(input);}catch{return {...DEFAULT_WEIGHTS};}}
const weighted=(points,key,weights)=>points/DEFAULT_WEIGHTS[key]*weights[key];
const roundPoints=n=>Math.round(n*10)/10;
export const RELIABILITY=[['f','F — cannot judge'],['a','A — completely reliable'],['b','B — usually reliable'],['c','C — fairly reliable'],['d','D — not usually reliable'],['e','E — unreliable']];
export const CREDIBILITY=[['6','6 — cannot judge'],['1','1 — confirmed by other sources'],['2','2 — probably true'],['3','3 — possibly true'],['4','4 — doubtful'],['5','5 — improbable']];
export const AI_TRIAGE_RULES='[ZIDANE_TRIAGE_V1] Review the selected report passages for defensive intelligence triage. Use only cited passage IDs and locations. Distinguish observed facts, analyst inference, and hypothetical Zidane relevance. RETAIN only a supported finding with a documented or explicitly conditional general defensive lesson and actionable defensive check; missing essential evidence or profile information means DEFER. EXCLUDE only a demonstrated unsupported or irrelevant finding, not missing evidence, and never infer an entire report is irrelevant from partial coverage. Assess source reliability and information credibility separately; unknown is acceptable. Do not infer corroboration from repetition or invent ATT&CK IDs, indicators, or facts. Identify broad defensive themes, not attack paths or exploitation instructions. Volume affects review order only, never disposition. Return disposition, rationale, uncertainty, defensive next step and human checks. This is a draft, not a saved decision or authority to change review status.';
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
function bestPoints(passages,weights){
 let best={relevance:0,evidence:0,action:0};
 for(const p of passages){
  if(p.decision==='exclude')continue;
  for(const x of p.entries){
   if(!x.supported||x.decision==='exclude')continue;
   const relevance=({'directly relevant':30,'strongly analogous':25,'generally instructive':15})[x.relevance]??0;
   const evidence=({high:20,medium:15,low:8})[x.confidence]??0;
   const action=x.actionable?10:0;
   const candidate={relevance,evidence,action},sum=p=>Object.keys(p).reduce((n,k)=>n+weighted(p[k],k,weights),0);if(sum(candidate)>sum(best))best=candidate;
  }
 }
 return best;
}
export function scoreReport(passages,source,publisherCount,input=DEFAULT_WEIGHTS){
 const weights=safeWeights(input),g=sourceGrades(source),best=bestPoints(passages,weights);
 const raw={...best,reliability:({a:15,b:12,c:9,d:4,e:0,f:0})[g.reliability],credibility:({'1':15,'2':12,'3':8,'4':4,'5':0,'6':0})[g.credibility],volume:Math.min(10,Math.max(0,publisherCount-1)*5)};
 const points=Object.fromEntries(Object.entries(raw).map(([k,n])=>[k,roundPoints(weighted(n,k,weights))]));
 return {points,score:roundPoints(Object.entries(raw).reduce((sum,[k,n])=>sum+weighted(n,k,weights),0))};
}
export function prioritizeReview(reports,capacity,weights=DEFAULT_WEIGHTS){
 const compare=(a,b)=>b.score-a.score||(weights.volume?b.publisherCount-a.publisherCount:0)||a.key.localeCompare(b.key);
 const eligible=reports.filter(r=>r.needsReview&&r.decision!=='exclude');
 const retain=eligible.filter(r=>r.decision==='retain').sort(compare),defer=eligible.filter(r=>r.decision==='defer').sort(compare);
 const ordered=[];
 while(retain.length||defer.length){
  if(retain.length)ordered.push(retain.shift());
  if(defer.length)ordered.push(defer.shift());
  if(retain.length)ordered.push(retain.shift());
 }
 return {queue:ordered.slice(0,capacity).map(r=>r.key),overflow:ordered.slice(capacity).map(r=>r.key)};
}
export function buildIntelligence(repo,capacity=5,inputWeights=DEFAULT_WEIGHTS){
 const weights=safeWeights(inputWeights);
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
   const combined=(e.decision==='retain'&&validRetain&&a.evidence_status==='supports')?{
    campaignKey:norm(c.campaign||b.campaign),location:c.source_location,observation:c.observation,quote:c.quote,
    techniques:unique(a.attack_ids??[]).filter(id=>/^T\d{4}(?:\.\d{3})?$/.test(id)).flatMap(id=>{
     const row=String(a.notes??'').split('\n').find(line=>line.startsWith('ATT&CK '+id+':'));
     const mapping=String(row??'').slice(('ATT&CK '+id+':').length).trim();
     if(!mapping)return [];
     const match=mapping.match(/^(.+?) \[(enterprise-attack|ics-attack|mobile-attack)\] — ([\s\S]+)$/);
     return [{id,name:match?.[1]??'',reason:(match?.[3]??mapping).trim()}];
    }),
    action:String(a.next_step??'').trim(),context:C.zidaneProfileContext(b.profile,a),unknowns:a.unknowns,consequence:a.consequence
   }:null;
   p.entries.push({combined,analyst:run.analyst,updated:r.updated_at,decision:e.decision,awaiting:!reviewed&&!!e.awaiting_decision,reviewed,validRetain,relevance:a.relevance,supported:a.evidence_status==='supports',confidence:a.evidence_confidence?.level,actionable:!!String(a.next_step??'').trim(),attackIds:(reviewed&&e.decision==='retain'&&validRetain?(a.attack_ids??[]):[]).filter(id=>/^T\d{4}(?:\.\d{3})?$/.test(id)&&String(a.notes??'').includes('ATT&CK '+id+':')),profileContexts:reviewed&&e.decision==='retain'&&validRetain?C.zidaneProfileContext(b.profile,a):[],nextStep:reviewed&&e.decision==='retain'&&validRetain?String(a.next_step??'').trim():'',runId:r.id,candidateId:c.id});
  }
 }
 const campaignGroups=new Map();
 for(const g of groups.values())for(const c of g.campaigns){if(!campaignGroups.has(c))campaignGroups.set(c,[]);campaignGroups.get(c).push(g);}
 function publishersFor(gs){return unique(gs.filter(g=>g.passages.size).map(g=>norm(g.source.publisher)).filter(x=>x&&x!=='unknown'&&x!=='not known'&&x!=='not supplied'&&x!=='not provided'));}
 const reports=[...groups.values()].map(g=>{
  const passages=[...g.passages.values()].map(p=>({...classifyPassage(p.entries),key:p.key,candidateId:p.candidate.id,title:p.candidate.title}));
  const campaignKeys=[...g.campaigns],publishers=Math.max(0,...campaignKeys.map(c=>publishersFor(campaignGroups.get(c)??[]).length));
  const disposition=classifyReport(passages,g.source.coverage),scoring=scoreReport(passages,g.source,publishers,weights);
  const techniqueIds=unique(passages.filter(p=>p.decision==='retain'&&p.reviewed).flatMap(p=>p.entries.flatMap(x=>x.attackIds??[]))).sort();
  const profileContexts=[...new Map(passages.filter(p=>p.decision==='retain'&&p.reviewed).flatMap(p=>p.entries.filter(x=>x.reviewed&&x.decision==='retain'&&x.validRetain).flatMap(x=>(x.profileContexts??[]).map(ctx=>({...ctx,passageId:x.candidateId,runId:x.runId})))).map(ctx=>[ctx.tag,ctx])).values()];
  const actions=unique(passages.filter(p=>p.decision==='retain'&&p.reviewed).flatMap(p=>p.entries.filter(x=>x.reviewed&&x.decision==='retain'&&x.validRetain).map(x=>x.nextStep)));
  const tags=[...sourceTags(g.source),'zidane:triage="'+disposition.decision+'"',...campaignKeys.map(safeTag).filter(Boolean).map(c=>'zidane:campaign="'+c+'"'),...techniqueIds.map(t=>'zidane:attack-technique="'+t+'"'),...profileContexts.map(p=>p.tag)];
  return {key:g.key,source:g.source,currentSourceId:g.currentSourceId,campaignKeys,campaigns:campaignKeys.map(c=>campaignLabels.get(c)),publisherCount:publishers,relatedReportCount:Math.max(0,...campaignKeys.map(c=>(campaignGroups.get(c)??[]).length)),passages,techniqueIds,profileContexts,actions,tags,...disposition,...scoring,runRefs:[...g.runRefs.values()],aiChoices:[...g.aiChoices.entries()].map(([baselineId,choices])=>({baselineId,caseName:baseMap.get(baselineId)?.name??'',choices})),needsReview:disposition.decision==='defer'||(disposition.decision==='retain'&&(disposition.counts.reviewedRetain<disposition.counts.retain||disposition.counts.conflicts>0||disposition.counts.defer>0||disposition.counts.unassessed>0||g.source.coverage!=='complete'))};
 });
 reports.sort((a,b)=>rank[a.decision]-rank[b.decision]||b.score-a.score||(weights.volume?b.publisherCount-a.publisherCount:0)||String(a.source.title).localeCompare(String(b.source.title)));
 const reportCounts={retain:0,defer:0,exclude:0};reports.forEach(r=>reportCounts[r.decision]++);
 const adversaries=[...campaignGroups].map(([key,gs])=>{
  const rs=reports.filter(r=>r.campaignKeys.includes(key)),counts={retain:0,defer:0,exclude:0};rs.forEach(r=>counts[r.decision]++);
  return {name:campaignLabels.get(key),key,reportCount:rs.length,publisherCount:publishersFor(gs).length,score:Math.max(0,...rs.map(r=>r.score)),decision:counts.retain?'retain':counts.defer?'defer':'exclude',counts};
 }).sort((a,b)=>rank[a.decision]-rank[b.decision]||b.score-a.score||b.reportCount-a.reportCount||String(a.name).localeCompare(String(b.name)));
 const links=[];
 for(let i=0;i<reports.length;i++)for(let j=i+1;j<reports.length;j++){
  const a=reports[i],b=reports[j],campaigns=a.campaignKeys.filter(x=>b.campaignKeys.includes(x)).map(x=>campaignLabels.get(x)),techniques=a.techniqueIds.filter(x=>b.techniqueIds.includes(x));
  const contexts=a.profileContexts.filter(x=>b.profileContexts.some(y=>y.tag===x.tag)).map(({id,name,status,tag})=>({id,name,status,tag}));
  if(campaigns.length||techniques.length||contexts.length)links.push({from:a.key,to:b.key,fromTitle:a.source.title,toTitle:b.source.title,campaigns,techniques,contexts,relation:'shared analytical context; not proof of common attribution, corroboration or confirmed Zidane exposure'});
 }
 capacity=Math.max(1,Math.min(100,Math.floor(Number(capacity)||5)));
 const {queue,overflow}=prioritizeReview(reports,capacity,weights);
 return {version:TRIAGE_VERSION,weights,reports,reportCounts,adversaries,links,queue,overflow,capacity,notice:'Local review priority, not attack likelihood or incident severity. Distinct publisher names are a volume proxy, not proof of independent corroboration. Reviewed findings remain authoritative; decisions are not modified.'};
}
export function exportIntelligence(view){
 return {schema:'zidane.intelligence-triage.v1',version:view.version,generated_at:new Date().toISOString(),notice:view.notice,report_counts:view.reportCounts,adversaries:view.adversaries,review_queue:view.queue,deferred_workload:view.overflow,capacity:view.capacity,weights:view.weights,weight_method:'Conceptual configurable review-priority weights; not empirically validated. No effect on disposition.',reports:view.reports.map(r=>({source_id:r.source.id,source_title:r.source.title,url:r.source.url,publisher:r.source.publisher,coverage:r.source.coverage,campaigns:r.campaigns,disposition:r.decision,reason:r.reason,score:r.score,points:r.points,counts:r.counts,distinct_publisher_labels:r.publisherCount,related_report_count:r.relatedReportCount,reviewed_zidane_context:r.profileContexts,reviewed_defensive_actions:r.actions,context_tags:r.tags,reviewed_techniques:r.techniqueIds,passage_decisions:r.passages.map(p=>({id:p.candidateId,title:p.title,decision:p.decision,reviewed:p.reviewed,reason:p.reason,run_ids:unique(p.entries.map(x=>x.runId))}))})),relationships:view.links,interchange_notice:'Zidane local analytical export using MISP-style tags. Not a MISP event import. Use the existing reviewed-only MISP export for interchange.'};
}
// Keep the primary workflow short; detailed scoring and context remain accessible.
export function dashboardHtml(view,filter,actor,ai,H){
 const {h,head,stats,btn,badge,select,table,empty,alert}=H;
 const counts=view.reportCounts;
 const status=r=>badge(r.decision,r.decision==='exclude'?'Excluded':r.decision);
 const sourceUrl=s=>C.validUrl(s.url)?'<a href="'+h(s.url)+'" target="_blank" rel="noopener noreferrer">Read original report ↗</a>':'';
 const choiceList=[];
 for(const r of view.reports)for(const b of r.aiChoices){
  const label=(r.campaigns.join(', ')||r.source.title)+' · '+b.caseName;
  if(b.choices.length>1)choiceList.push([JSON.stringify([b.baselineId,b.choices.map(c=>c.id)]),label+' — all passages']);
  for(const c of b.choices)choiceList.push([JSON.stringify([b.baselineId,[c.id]]),label+' — '+c.title]);
 }
 const filtered=filter==='queue'?view.queue.map(k=>view.reports.find(r=>r.key===k)).filter(Boolean):view.reports.filter(r=>filter==='all'||(filter==='waiting'?view.overflow.includes(r.key):r.decision===filter));
 const weights=view.weights??DEFAULT_WEIGHTS;
 const scoreText=p=>Object.keys(DEFAULT_WEIGHTS).map(k=>WEIGHT_LABELS[k]+' '+p[k]+'/'+weights[k]).join(' · ');
 const cards=filtered.map(r=>{
  const own=r.runRefs.find(x=>C.identity(x.analyst)===C.identity(actor)),firstCase=r.aiChoices[0];
  const q=view.queue.includes(r.key)?'Review #'+(view.queue.indexOf(r.key)+1):view.overflow.includes(r.key)?'Waiting for review capacity':r.decision==='exclude'?'Archived for reference':'No outstanding review flagged';
  const action=own?btn(own.status==='complete'?'View analysis':'Continue analysis','open-run','data-id="'+h(own.id)+'"','primary small'):firstCase?btn('Start analysis','new-run','data-case="'+h(firstCase.baselineId)+'"','primary small'):btn('Create case','create-case','data-id="'+h(r.currentSourceId??'')+'"','primary small');
  return '<article class="triage-report-card"><div class="triage-card-top"><div><p class="triage-kicker">'+h(r.campaigns.join(', ')||'Campaign not assigned')+' · '+h(r.source.publisher)+'</p><h3>'+h(r.source.title)+'</h3></div>'+status(r)+'</div><p>'+h(r.reason)+'</p><div class="triage-meta"><span><strong>'+r.score+'/100</strong> review priority</span><span>'+r.passages.length+' evidence passage(s)</span><span>'+h(q)+'</span></div><div class="row triage-actions">'+action+(r.currentSourceId?btn('Rate source','edit-source','data-id="'+h(r.currentSourceId)+'"','small'):'')+sourceUrl(r.source)+'</div><details class="triage-details"><summary>Evidence and score details</summary><p>'+h(scoreText(r.points))+'</p><p>'+r.counts.retain+' retained · '+r.counts.defer+' deferred · '+r.counts.exclude+' excluded · '+r.counts.unassessed+' not assessed. '+r.counts.reviewedRetain+' independently reviewed retains; '+r.counts.conflicts+' conflicts. '+h(r.source.coverage)+' source coverage.</p><p>'+r.publisherCount+' distinct publisher labels across '+r.relatedReportCount+' related report(s). This is a volume proxy, not independent confirmation.</p>'+(r.profileContexts.length?'<p><strong>Reviewed Zidane context:</strong> '+h(r.profileContexts.map(p=>p.name+' ('+(p.status==='confirmed'?'documented scenario context':'conditional assumption')+')').join(' · '))+'</p>':'<p class="small">No independently reviewed Zidane context established yet.</p>')+'<details><summary>MISP context tags</summary><p class="truncated">'+h(r.tags.join(' · '))+'</p></details></details></article>';
 }).join('');
 const ready=view.reports.filter(r=>r.counts.reviewedRetain).length;
 const queueReports=view.queue.map(k=>view.reports.find(r=>r.key===k)).filter(Boolean);
 const queueRetain=queueReports.filter(r=>r.decision==='retain').length;
 const contextRows=[...new Map(view.reports.flatMap(r=>r.profileContexts.map(p=>[p.tag,p]))).values()].map(p=>({ ...p, reports:view.reports.filter(r=>r.profileContexts.some(x=>x.tag===p.tag))}));
 const recommendedActions=view.reports.flatMap(r=>r.actions.map(action=>({action,source:r.source.title})));
 const activeContext=choiceList.some(x=>x[0]===ai.context)?ai.context:choiceList[0]?.[0];
 return head('Intelligence','Intelligence dashboard','See what matters to Zidane, what needs review, and what is ready to share.',btn('Add a report','create-case','','primary','plus'))+
 '<section class="triage-steps" aria-label="How to use this dashboard"><div><span>1</span><strong>Add a report</strong><p>Save evidence from a credible source.</p></div><div><span>2</span><strong>Decide what matters</strong><p>Assess, retain, defer or exclude findings.</p></div><div><span>3</span><strong>Review and share</strong><p>Have a teammate check your decisions.</p></div></section>'+
 stats([['Reports',view.reports.length,'Unique sources','file'],['Retain',counts.retain,'Useful findings','check'],['Defer',counts.defer,'Needs review','clock'],['Excluded',counts.exclude,'Kept for reference','shield']])+
 '<section class="panel triage-summary"><div><h2>Executive summary</h2><p>'+h(view.queue.length+' reports in the next review batch; '+view.overflow.length+' waiting. '+ready+' reports contain independently reviewed retained evidence.')+'</p><p class="small">Priority ranks review work, not attack likelihood. The batch includes '+queueRetain+' retained report(s) and '+(queueReports.length-queueRetain)+' deferred report(s). Volume never changes a disposition.</p></div><div class="row">'+btn('Combined assessment','navigate','data-page="combined"','primary small')+btn('Review findings','navigate','data-page="review"','small')+btn('Export to MISP','navigate','data-page="exports"','primary small','download')+'</div></section>'+
 '<section class="panel executive-queue"><h2>Next review batch</h2><p class="small">Ranked within each disposition. A deferred investigation receives a slot when both queues have work and capacity allows.</p>'+(queueReports.length?'<ol class="review-batch">'+queueReports.map(r=>'<li><div><strong>'+h(r.source.title)+'</strong><p class="small">'+h(r.reason)+' · '+r.publisherCount+' publisher label(s)</p></div><span>'+status(r)+' <strong>'+r.score+'/100</strong></span></li>').join('')+'</ol>':empty('No pending reports','No outstanding review work is flagged.'))+'</section>'+
 '<section class="panel"><div class="section-head triage-section-head"><div><h2>Reports to work on</h2><p>Start with the highest-ranked reports. Open a report to assess its evidence.</p></div></div><div class="form-grid triage-filters">'+select('triage-filter','Show reports',[['all','All reports'],['queue','Next review batch'],['waiting','Waiting for capacity'],['retain','Retain'],['defer','Defer'],['exclude','Excluded']],filter,'data-change="triage-filter"')+select('triage-capacity','How many can the team review?',[1,3,5,10,20,50,100].map(x=>[String(x),String(x)]),String(view.capacity),'data-change="triage-capacity"')+'</div><details class="triage-details" data-workflow-detail="weightsOpen" '+(ai.weightsOpen?'open':'')+'><summary>Adjust review priority weights</summary><p class="small">Defaults are conceptual, not empirically validated: relevance and evidence receive half the score; source reliability and credibility receive 30%; defensive usefulness and capped volume receive 20%. Change priorities as the threat landscape evolves. This changes review order, never dispositions or incident severity.</p><form data-form="triage-weights"><div class="form-grid">'+Object.keys(DEFAULT_WEIGHTS).map(k=>'<div class="field"><label for="weight-'+k+'">'+h(WEIGHT_LABELS[k])+' (%)</label><input id="weight-'+k+'" name="'+k+'" type="number" min="0" max="100" step="1" value="'+weights[k]+'" required><p class="help">'+h(WEIGHT_REASONS[k])+'</p></div>').join('')+'</div><p class="small" data-weight-total role="status">Total: 100% (must equal 100%)</p><div class="row"><button class="btn primary small" type="submit">Save weights</button>'+btn('Restore defaults','reset-weights','','small')+'</div></form></details><div class="triage-report-list">'+(cards||empty('No reports match','Add a report or change the filter.',btn('Add report','create-case','','small','plus')))+'</div></section>'+
 '<section class="panel"><h2>Ask AI for help</h2><p>Get a suggested decision and defensive next step using evidence already saved in a case. You decide what to keep.</p>'+(choiceList.length?'<form data-form="triage-ai">'+select('triage-context','Choose report evidence',choiceList,activeContext)+'<details class="triage-details"><summary>AI engine and privacy</summary>'+select('triage-model','AI engine',ai.models,ai.model??ai.models[0][0])+'<p class="small">OpenAI uses project API credits and selected evidence. Use only public or approved material. On-device AI requires WebGPU and a model download. For long reports, choose a single passage.</p></details><button type="submit" class="btn primary" '+(ai.pending?'disabled':'')+'>Suggest a decision</button><p class="small" id="triage-ai-status" role="status" aria-live="polite">'+h(ai.status??'')+'</p></form>':empty('No evidence yet','Add a case with source passages to use AI.'))+'<div id="triage-ai-draft" '+(ai.answer?'':'hidden')+'><h3>AI suggestion — review before saving</h3><p class="small">'+h(ai.meta??'')+'</p><pre id="triage-ai-output">'+h(ai.answer??'')+'</pre></div></section>'+
 '<section class="panel"><h2>Adversary priorities</h2><p class="small">Grouped by campaign labels. These are not verified attribution.</p>'+(view.adversaries.length?'<div class="triage-adversaries">'+view.adversaries.map(a=>'<div class="triage-adversary"><div><strong>'+h(a.name)+'</strong><p>'+a.reportCount+' report(s) · '+a.publisherCount+' publisher label(s)</p></div><div>'+status(a)+'<p>'+a.score+'/100 priority</p></div></div>').join('')+'</div>':empty('No campaigns yet','Create a case with a campaign name.'))+'</section>'+
 '<section class="panel"><h2>Connections to Zidane</h2><p class="small">Only independently reviewed retained findings contribute these links. Documented scenario context is not proof of exposure; conditional links remain assumptions.</p>'+(contextRows.length?'<div class="triage-adversaries">'+contextRows.map(p=>'<div class="triage-adversary"><div><strong>'+h(p.name)+'</strong><p>'+h(p.reports.map(r=>r.source.title).join(' · '))+'</p></div><div>'+h(p.status==='confirmed'?'Documented context':'Conditional context')+'</div></div>').join('')+'</div>':empty('No reviewed connections yet','Select relevant company context in Evidence and have a teammate review the retained finding.'))+'</section>'+
 '<section class="panel"><h2>Reviewed defensive actions</h2>'+(recommendedActions.length?'<ul>'+recommendedActions.map(x=>'<li>'+h(x.action)+' <span class="small"> — '+h(x.source)+'</span></li>').join('')+'</ul>':empty('No reviewed actions yet','Retain and independently review findings to surface recommendations here.'))+'</section>'+
 '<section class="panel"><details><summary>Related reports ('+view.links.length+')</summary><p class="small">Shared campaign labels, reviewed ATT&CK techniques and shared Zidane context help you find relevant reports. These links do not prove attribution, corroboration or a vulnerability in Zidane. Custom context tags are also included in reviewed MISP events.</p>'+(view.links.length?table(['Report A','Report B','Shared context'],view.links.slice(0,50).map(l=>'<tr><td>'+h(l.fromTitle)+'</td><td>'+h(l.toTitle)+'</td><td>'+h([l.campaigns.length?'Campaign: '+l.campaigns.join(', '):'',l.techniques.length?'Reviewed ATT&CK: '+l.techniques.join(', '):'',l.contexts.length?'Zidane: '+l.contexts.map(p=>p.name+' ('+(p.status==='confirmed'?'documented context':'conditional')+')').join(', '):''].filter(Boolean).join(' · '))+'</td></tr>')):empty('No linked reports yet','Add more evidence and review mappings to find shared context.'))+(view.links.length>50?'<p class="small">Showing 50 relationships. The local summary includes all.</p>':'')+'</details></section>'+
 '<section class="panel"><details><summary>How decisions and scores work</summary><div class="decision-guide"><strong>Retain — keep useful intelligence</strong><p>At least one supported, rule-eligible saved finding. Independent review is shown separately.</p><strong>Defer — investigate further</strong><p>Missing evidence, uncertain relevance, conflicting decisions or incomplete source coverage.</p><strong>Excluded — keep for reference</strong><p>Only when coverage is complete and every passage was independently excluded.</p></div><p class="small">Priority score: adjustable conceptual weights, not calibrated probabilities. Current weights: '+h(Object.keys(DEFAULT_WEIGHTS).map(k=>WEIGHT_LABELS[k]+' '+weights[k]+'%').join(', '))+'. Unknown ratings earn no points. Volume never overrides evidence. This is a Zidane rubric, not a MISP severity score.</p><p class="small">MISP uses events for cases, attributes for typed facts, objects for structured groups, EventReports for narrative, taxonomies for classification, and galaxies for contextual knowledge. Zidane exports reviewed evidence as an unpublished private event, plus Admiralty and custom Zidane tags. Matching tags let a MISP analyst search related events; no live server correlation or galaxy synchronization is claimed. The local dashboard summary is a different JSON file for internal review only.</p><p class="small"><a href="https://www.misp-project.org/datamodels/" target="_blank" rel="noopener noreferrer">MISP data models</a> · <a href="https://misp-standard.org/formats/core/" target="_blank" rel="noopener noreferrer">MISP core format</a></p><details><summary>AI ruleset</summary><p>'+h(AI_TRIAGE_RULES)+'</p></details>'+btn('Download local dashboard summary','export-triage','','small','download')+'</details></section>';
}
