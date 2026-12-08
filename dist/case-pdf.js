// Local PDF serialization of saved analysis data. No AI request or upload.
import {clientReport} from './report.js';
import {reportText} from './report-sharing.js';
const shown=v=>typeof v==='string'&&v.trim()?v.trim():v==null||v===''?'Not recorded':String(v);
const list=items=>[...new Set(items.filter(Boolean))].join(', ')||'None recorded';
const date=v=>v?String(v).replace('T',' ').replace(/\.\d+Z$/,' UTC').replace(/Z$/,' UTC'):'Not recorded';
const slug=v=>String(v??'report').normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'report';
export const casePdfName=b=>'zidane-'+slug(b.baseline.campaign)+'-case-report.pdf';
export const combinedPdfName=f=>'zidane-'+slug(f.title)+'-combined.pdf';
export function caseReportBlocks(bundle){
 const {run,baseline:b,records,quality}=bundle, report=clientReport(bundle);
 const blocks=[],add=(kind,text)=>blocks.push({kind,text:String(text)}),line=(label,v)=>add('body',label+': '+shown(v));
 const reviewers=[...new Set(records.flatMap(i=>i.review_history.map(r=>r.reviewer)))];
 const reviewed=quality.reviewed_candidates,total=records.length;
 const reviewStatus=reviewed===total&&total>0&&run.status==='complete'?'Reviewed — all findings have recorded reviewer decisions':reviewed?'Partially reviewed — '+reviewed+'/'+total+' findings':'No independent review recorded';
 add('title',report.title);add('subtitle','CASE REPORT / DEFENSIVE THREAT INTELLIGENCE');
 if(bundle.example)add('small','READ-ONLY WORKED EXAMPLE — Illustrative analyst judgments, not a saved case, live MISP event or independent review.');
 line('Analyst',run.analyst);line('Reviewer(s)',list(reviewers));
 line('Analysis status',run.status==='complete'?'Completed':'Draft — unfinished work may be included');
 line('Review status',reviewStatus);line('Completed',date(run.completed_at));line('Exported',date(bundle.generated_at));
 line('Case and versions',b.name+' | Profile '+b.profile.version+' | Rules '+b.ruleset.version);
 add('small','Names are self-declared workflow labels, not authenticated signatures. Review Findings is not featured yet; any prior reviewer records are preserved. Project Zidane is fictional. This report does not establish actual exposure or compromise.');
 add('section','Executive summary');
 const decisions=records.map(i=>i.effective_evaluation.awaiting_decision&&!i.review_history.length?'unassessed':i.effective_evaluation.decision);
 line('Findings',total+' total | '+['retain','defer','exclude','unassessed'].map(k=>decisions.filter(d=>d===k).length+' '+k).join(' | '));
 line('Source coverage',quality.source_coverage_complete?'Complete as recorded':'Partial or not established');
 if(quality.summary_affected_by_review_changes)add('small','Reviewer decisions changed after the original analysis. The seven frozen answers may need rechecking.');
 add('subheading','Priority defensive actions');
 const retained=records.filter(i=>i.effective_evaluation.decision==='retain'&&i.assessment&&!i.effective_evaluation.awaiting_decision);
 if(!retained.length)add('body','No retained actions recorded.');
 for(const i of retained)if(i.assessment.next_step)add('body',i.candidate.id+' — '+i.assessment.next_step);
 add('section','Case overview and Zidane relevance');
 for(const q of report.questions){add('subheading',(q.index+1)+'. '+q.question);add('body',shown(q.answer));}
 add('section','Source reports');
 for(const s of Object.values(b.sources)){
  add('subheading',s.title);line('Publisher / publication',shown(s.publisher)+' / '+shown(s.published));line('URL',s.url);line('Coverage',s.coverage);line('Coverage notes',s.coverage_notes);line('Admiralty reliability / credibility',(s.source_reliability??'f')+' / '+(s.information_credibility??'6'));
 }
 add('section','ATT&CK mapping summary');
 if(!report.attackMappings.length)add('body','No ATT&CK technique mappings have been saved.');
 for(const t of report.attackMappings){add('subheading',t.id+' '+(t.name||'Analyst mapping'));line('Finding',t.passageId+' — '+t.passageTitle);line('Reason',t.reason);line('Reference',t.url);}
 add('section','Evidence register and assessment');
 for(const [j,i] of records.entries()){
  const c=i.candidate,a=i.assessment,e=i.effective_evaluation;
  add('subheading',(j+1)+'. '+c.title+' ('+c.id+')');
  line('Latest decision',e.awaiting_decision&&!i.review_history.length?'Decision needed':e.decision);
  line('Decision rationale',e.reason);line('Initial analyst decision',i.initial_evaluation.decision);
  line('Source',i.source?.title);line('Location',c.source_location);line('Source URL',i.source?.url);
  add('label','Exact stored quotation');add('quote',shown(c.quote));line('Reported observation',c.observation);
  if(!a){add('small','Assessment not yet saved.');continue;}
  for(const [key,label] of [['evidence_status','Source support'],['evidence_reason','Evidence explanation'],['required_access','Required access'],['connection_status','Connection status'],['relevance','Zidane relevance'],['connection_reason','Connection explanation'],['zidane_pathway','Conditional relevance'],['targetable_function','Function affected'],['consequence','Potential impact'],['next_step','Next action'],['solution_specifics','Specific follow-up'],['defensive_requirement','Defensive requirement'],['intelligence_requirement','Intelligence requirement'],['assumptions','Assumptions'],['unknowns','Unknowns']])line(label,a[key]);
  line('Supporting context',list(b.profile.assets.filter(p=>a.profile_asset_ids.includes(p.id)).map(p=>p.name+' ('+p.status+')')));
  line('Essential unknowns',a.essential_unknowns?'Yes':'No');
  line('Source confidence',shown(a.evidence_confidence.level)+' — '+shown(a.evidence_confidence.reason));
  line('Relevance confidence',shown(a.relevance_confidence.level)+' — '+shown(a.relevance_confidence.reason));
  line('ATT&CK IDs',list(a.attack_ids??[]));line('Tags',list(a.tags??[]));
  if(a.misp_type)line('MISP attribute',a.misp_type+': '+a.misp_value+' (analyst-entered; verify against source)');
  if(a.notes)line('Analyst notes',a.notes);
  if(i.review_history.length){
   add('label','Recorded review history');
   for(const r of i.review_history)line(r.reviewer+' / '+date(r.at),r.previous_decision+' → '+r.decision+' — '+r.reason);
  }else add('small','No independent review recorded for this finding.');
 }
 add('section','Validation and limitations');
 line('Reviewer measurements',quality.target_status);
 if(run.validation){const v=run.validation;line('Recorded by',v.reviewer+' / '+date(v.at));line('Traceability',v.traceability+'/5 — '+v.traceability_reason);line('Usefulness',v.usefulness+'/5 — '+v.usefulness_reason);line('Unsupported claims initially / remaining',v.unsupported_initial+' / '+v.unsupported_remaining);line('Missed relevant items',v.missed_relevant);line('Unanswered questions',v.unanswered_questions);line('Review scope',v.notes);}
 else add('body','No reviewer quality measurements recorded. Do not interpret missing scores as successful validation.');
 if(reviewed===total&&total>0&&run.status==='complete'){add('label','Recorded review sign-off');line('Reviewer(s)',list(reviewers));line('Latest review',date(records.flatMap(i=>i.review_history.map(r=>r.at)).sort().at(-1)));}
 line('Analysis duration',run.elapsed_minutes==null?'Not recorded':run.elapsed_minutes+' minutes');
 add('small','Source quotations are selected excerpts. Retention represents analyst judgment under saved rules, not proof of an attack on Zidane or a certified security finding. Review priority is not a mitigation budget decision.');
 return blocks;
}
export function combinedReportBlocks(file){
 const blocks=[{kind:'title',text:file.title},{kind:'subtitle',text:'COMBINED LEADERSHIP ASSESSMENT'}];
 const runs=(file.analyses??[]).map(a=>a.run).filter(Boolean);
 const reviewers=runs.flatMap(run=>Object.values(run.reviews??{}).flat().map(r=>r.reviewer));
 blocks.push({kind:'body',text:'Analyst(s): '+list(runs.map(r=>r.analyst))},{kind:'body',text:'Recorded reviewer(s): '+list(reviewers)});
 if(!runs.length)blocks.push({kind:'small',text:'No individual analyst records attached to this snapshot.'});
 for(const raw of reportText(file).split('\n')){
  if(!raw.trim()||raw.startsWith('# '))continue;
  const match=raw.match(/^(#{2,4}) (.*)$/);
  blocks.push({kind:match?(match[1].length===2?'section':'subheading'):'body',text:match?match[2]:raw.startsWith('- ')?'• '+raw.slice(2):raw.replace(/\*\*/g,'')});
 }
 return blocks;
}
async function renderPdf(blocks,lib){
 const {PDFDocument,StandardFonts,rgb}=lib??await import('./vendor/pdf-lib.js');
 const doc=await PDFDocument.create(),regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const width=612,height=792,margin=48,usable=width-margin*2,bottom=52;
 const navy=rgb(.10,.23,.36),blue=rgb(.13,.34,.53),ink=rgb(.16,.21,.27),muted=rgb(.32,.39,.46),rule=rgb(.78,.85,.91);
 const supported=new Set(regular.getCharacterSet());let page,y,escaped=false;
 function clean(raw){return [...String(raw).replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/[\u00a0\u202f]/g,' ')].map(c=>{
  if(c==='\n'||supported.has(c.codePointAt(0)))return c;
  escaped=true;return '[U+'+c.codePointAt(0).toString(16).toUpperCase()+']';
 }).join('');}
 function newPage(){page=doc.addPage([width,height]);y=height-59;page.drawText('PROJECT ZIDANE  /  THREAT INTELLIGENCE',{x:margin,y:height-30,size:9,font:bold,color:blue});page.drawLine({start:{x:margin,y:height-38},end:{x:width-margin,y:height-38},thickness:.7,color:rule});}
 function wrap(input,font,size,max){
  const lines=[];
  for(const paragraph of clean(input).split('\n')){
   let line='';
   for(const word of paragraph.split(/ +/)){
    if(!word)continue;
    const next=line?line+' '+word:word;
    if(font.widthOfTextAtSize(next,size)<=max){line=next;continue;}
    if(line)lines.push(line);line='';
    if(font.widthOfTextAtSize(word,size)<=max){line=word;continue;}
    for(const ch of word){if(line&&font.widthOfTextAtSize(line+ch,size)>max){lines.push(line);line='';}line+=ch;}
   }
   lines.push(line);
  }
  return lines;
 }
 const styles={title:[23,28,bold,navy,0,8,0],subtitle:[9,13,bold,blue,0,13,0],section:[16,21,bold,navy,15,7,0],subheading:[12,17,bold,blue,8,4,0],label:[10,15,bold,ink,3,2,0],body:[10.5,15,regular,ink,0,4,0],quote:[10,14,regular,ink,0,7,12],small:[9,13,regular,muted,2,6,0]};
 newPage();
 for(const b of blocks){
  const [size,leading,font,color,before,after,indent]=styles[b.kind]??styles.body;
  const lines=wrap(b.text,font,size,usable-indent);
  // Keep headings with at least one following line; allow long content to flow.
  if(y-before-Math.min(lines.length,3)*leading<bottom+(['section','subheading','label'].includes(b.kind)?22:0))newPage();
  y-=before;
  for(const line of lines){if(y-leading<bottom)newPage();if(line)page.drawText(line,{x:margin+indent,y:y-size,size,font,color});y-=leading;}
  y-=after;
 }
 if(escaped){if(y<bottom+38)newPage();page.drawText('Unsupported glyphs are represented as [U+code]. Exact text remains in the JSON export.',{x:margin,y:y-10,size:8,font:regular,color:muted});}
 const pages=doc.getPages();
 pages.forEach((p,i)=>{p.drawLine({start:{x:margin,y:42},end:{x:width-margin,y:42},thickness:.6,color:rule});p.drawText('Project Zidane | Research prototype',{x:margin,y:26,size:8,font:regular,color:muted});const label='Page '+(i+1)+' / '+pages.length;p.drawText(label,{x:width-margin-regular.widthOfTextAtSize(label,8),y:26,size:8,font:regular,color:muted});});
 doc.setTitle(blocks[0]?.text||'Project Zidane report');doc.setCreator('Project Zidane');doc.setSubject('Saved analyst intelligence assessment');
 return doc.save();
}
export async function createCasePdf(bundle,lib){return renderPdf(caseReportBlocks(bundle),lib);}
export async function createCombinedPdf(file,lib){return renderPdf(combinedReportBlocks(file),lib);}
