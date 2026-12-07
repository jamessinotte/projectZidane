import {actionStages,actionStage,reportText,COMBINED_SCHEMA,PACK_SCHEMA} from './report-sharing.js';
import {validUrl} from './core.js';

export function actionPlanHtml(actions,h,refs){
 if(!actions?.length)return '<p class="small">No recommended actions yet.</p>';
 return actionStages.map(([stage,label])=>{
  const rows=actions.filter(x=>actionStage(x)===stage);
  return rows.length?'<div class="combined-action-group"><h3>'+h(label)+'</h3><ol>'+rows.map(x=>'<li><strong>'+h(x.text)+'</strong>'+(x.why?'<p>'+h(x.why)+'</p>':'')+'<span class="small">Evidence: '+refs(x.evidence_ids)+'</span></li>').join('')+'</ol></div>':'';
 }).join('');
}
export function sharingImportHtml(items,H){
 const {h,btn}=H;
 return '<section class="panel"><h2>Import shared reports</h2><p>Open a Zidane JSON report or a set of case analyses sent by a teammate. Nothing is uploaded.</p><div class="import-drop"><label for="import-files">Choose JSON files</label><input id="import-files" type="file" accept=".json,application/json" multiple><p>Up to 50 MB per file. PDF and Markdown are reading formats, not editable workspace imports.</p></div>'+
 (items.length?'<ul class="import-files">'+items.map(f=>'<li><strong>'+h(f.name)+'</strong><br><span class="small">'+h(f.payload.schema===COMBINED_SCHEMA?'Combined assessment':f.payload.schema===PACK_SCHEMA?'Case report pack':f.payload.schema)+'</span></li>').join('')+'</ul>'+btn('Import selected files','import-files','','primary','upload'):'')+'</section>';
}
export function archiveHtml(archive,items,H){
 const {h,head,btn,empty}=H;
 return head('Leadership','Saved & imported reports','Open a previously saved assessment or import a report from a teammate.')+
 '<section class="panel"><div class="section-head"><div><h2>Your saved combined reports</h2><p>Saved snapshots stay on this browser. Share one JSON file to preserve evidence, findings, AI analysis and the included case files.</p></div>'+btn('Build assessment','combined-tab','data-tab="build"','primary small')+'</div>'+
 (archive.length?'<div class="triage-report-list">'+archive.map(f=>'<article class="triage-report-card"><div class="triage-card-top"><div><h3>'+h(f.title)+'</h3><p class="small">'+h(f.created_at.slice(0,10))+' · '+f.view.campaigns.length+' campaigns · '+f.view.findings.length+' findings · '+h(f.origin==='worked-example'?'Worked example':f.draft?'AI-assisted snapshot':'Evidence-based snapshot')+'</p></div></div><div class="row">'+btn('Open report','open-combined-saved','data-id="'+h(f.id)+'"','primary small')+btn('Download share file','download-saved-combined','data-id="'+h(f.id)+'"','small','download')+'</div></article>').join('')+'</div>':empty('No saved assessments','Generate or save an assessment in Build assessment, or import a shared JSON file.'))+'</section>'+sharingImportHtml(items,H);
}
export function snapshotHtml(file,H,{example=false}={}){
 const {h,head,stats,btn,table,empty}=H,v=file.view,ai=file.draft;
 const refs=ids=>(ids??[]).map(id=>'<a href="#evidence-'+h(id)+'" data-combined-evidence="'+h(id)+'">'+h(id)+'</a>').join(', ');
 const source=(url,label)=>validUrl(url)?'<a href="'+h(url)+'" target="_blank" rel="noopener noreferrer">'+h(label)+' ↗</a>':h(label);
 const buttons=example?btn('Save example as report','save-combined-example','','primary','download'):btn('Download share file','download-saved-combined','data-id="'+h(file.id)+'"','primary','download');
 const techniqueRow=t=>'<tr><td>'+h(t.id)+' '+h(t.name)+'</td><td>'+t.campaignCount+'/'+v.campaigns.length+' campaigns<br><span class="small">'+t.reviewedCampaignCount+' independently reviewed</span></td><td>'+t.campaigns.map(c=>'<div>'+h(c.name)+' · '+refs(c.evidenceIds)+'</div>').join('')+'</td></tr>';
 return head('Leadership',file.title,example?'Worked demonstration · source-based, preliminary, no independent human review.':'Saved report snapshot · '+file.created_at.slice(0,10),buttons+btn('Download PDF','download-combined-pdf','','small','download'))+
 (example||file.origin==='worked-example'?'<div class="alert info">Worked example only. It does not create real analyst records, assign real review scores, or claim Zidane was targeted. Source coverage is partial.</div>':'<div class="alert info">This is a saved snapshot. It does not change current workspace decisions. Verify the source evidence before sharing.</div>')+
 stats([['Campaigns',v.campaigns.length,'Selected','layers'],['Source reports',v.reports.length,'Unique sources','file'],['Shared techniques',v.shared.length,'Exact saved ID matches','chart'],['Findings',v.findings.length,v.reviewed+' with independent review','check']])+
 '<section class="panel"><h2>Executive assessment</h2>'+(ai?'<p>'+h(ai.overview)+'</p><h3>What we learned from combining the campaigns</h3><ul>'+ai.insights.map(x=>'<li>'+h(x.text)+' <span class="small">['+refs(x.evidence_ids)+']</span></li>').join('')+'</ul>':'<p>No AI synthesis was saved. The evidence-based technique comparison and analyst-recorded actions are available below.</p>')+'</section>'+
 '<section class="panel"><h2>Prioritized action plan</h2>'+(ai?actionPlanHtml(ai.actions,h,refs):v.actions.length?'<ul>'+v.actions.map(x=>'<li>'+h(x.action)+' <span class="small">['+refs(x.evidenceIds)+']</span></li>').join('')+'</ul>':'<p>No actions recorded.</p>')+'<p class="small">Analytical follow-up first. Mitigation spending is a separate future decision requiring confirmed exposure, impact, controls and cost.</p></section>'+
 '<section class="panel"><h2>Shared adversary techniques</h2>'+(v.shared.length?table(['Technique','Coverage','Evidence'],v.shared.map(techniqueRow)):empty('No exact shared mapping established','Absence of saved evidence is not evidence of absence.'))+
 (v.techniques.some(t=>t.campaignCount===1)?'<details class="triage-details"><summary>Campaign-specific techniques</summary>'+table(['Technique','Coverage','Evidence'],v.techniques.filter(t=>t.campaignCount===1).map(techniqueRow))+'</details>':'')+'</section>'+
 '<section class="panel"><h2>Limitations and uncertainty</h2>'+(ai?'<ul>'+ai.uncertainties.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>':'')+(v.missing.length?'<p>No eligible retained evidence for '+h(v.missing.join(', '))+'.</p>':'')+'<p class="small">No conclusion establishes Zidane exposure or independent corroboration. Check the source evidence before sharing.</p></section>'+
 '<section class="panel"><h2>Reports evaluated</h2>'+(v.reports.length?table(['Source','Campaign','Coverage'],v.reports.map(r=>'<tr><td>'+source(r.url,r.title)+'</td><td>'+h(r.campaigns.join(', '))+'</td><td>'+h(r.coverage)+'</td></tr>')):'<p>No sources recorded.</p>')+'</section>'+
 '<section class="panel"><details class="triage-details" data-evidence-register><summary>Evidence register ('+v.findings.length+')</summary>'+v.findings.map(f=>'<article class="triage-report-card" id="evidence-'+h(f.id)+'"><h3>'+h(f.id)+' · '+h(f.campaign)+': '+h(f.title)+'</h3><p>'+source(f.url,f.source)+' · '+h(f.location)+'</p><p>'+h(f.observation)+'</p>'+(f.quote?'<blockquote>'+h(f.quote)+'</blockquote>':'')+'<p class="small">'+(f.reviewed?'Independent review recorded for at least one finding entry.':'Analyst-assessed — not independently reviewed.')+'</p><ul>'+f.techniques.map(t=>'<li>'+h(t.id)+' '+h(t.name)+' — '+h(t.reason)+'</li>').join('')+'</ul></article>').join('')+'</details></section>'+
 '<section class="panel"><h2>Share this report</h2><p>JSON preserves the report and supporting case data for import. PDF is for reading and presentation.</p><div class="row">'+buttons+btn('Download PDF','download-combined-pdf','','small','download')+btn('Download Markdown','export-combined','','small','download')+'</div>'+
 (!example&&(file.cases.length||file.analyses.length)?'<details class="triage-details"><summary>Continue analysis from the supporting files</summary><p>'+file.cases.length+' frozen case file(s) and '+file.analyses.length+' analysis file(s). Add them to your current workspace without overwriting conflicting records.</p>'+btn('Import supporting cases and analyses','merge-combined-cases','data-id="'+h(file.id)+'"','small','upload')+'</details>':'')+'</section>';
}
// Use an isolated print view instead of printing the application navigation or controls.
export function printSnapshot(file){
 const old=document.getElementById('combined-print');if(old)old.remove();
 const root=document.createElement('article');root.id='combined-print';
 for(const line of reportText(file).split('\n')){
  if(!line.trim())continue;
  const m=line.match(/^(#{1,4}) (.*)$/),isList=line.startsWith('- ');
  const el=document.createElement(m?'h'+Math.min(m[1].length,4):'p');
  el.textContent=m?m[2]:isList?'• '+line.slice(2):line;root.append(el);
 }
 document.body.append(root);document.body.classList.add('combined-printing');
 const cleanup=()=>{root.remove();document.body.classList.remove('combined-printing');};
 window.addEventListener('afterprint',cleanup,{once:true});window.print();
}
