import {readFile,writeFile,mkdir} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../dist/core.js';
import {VOLT_EXAMPLE} from '../dist/volt-example.js';
import {clientReport,clientReportMarkdown} from '../dist/report.js';

const read=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const training=await read('training.json'), parity=await read('python-parity.json'), pythonExport=await read('python-export.json'), pythonMisp=await read('python-misp.json');
const seed=await read('../dist/seed.json');
function fixture(baseline=training.baseline){const state=C.emptyWorkspace(),repo=new C.Repository(state),b=C.clone(baseline);for(const [kind,values] of [['profile',[b.profile]],['rules',[b.ruleset]],['source',Object.values(b.sources)],['candidate',b.candidates],['baseline',[b]]])for(const data of values)repo.save(kind,data.id??data.version,data,'Fixture','fixture.created');return {state,repo,b};}
function completed(repo,b,actor='Analyst A',override={}){let r=C.createRun(repo,b.id,`Independent ${actor}`,actor);for(const c of b.candidates){const a=C.clone(training.assessment);if(c.id==='TRAIN-02')Object.assign(a,{profile_asset_ids:['training-ot'],essential_unknowns:true});if(c.id==='TRAIN-03')Object.assign(a,{relevance:'background',connection_reason:'Context only in this synthetic exercise.'});if(override[c.id])Object.assign(a,override[c.id]);r=C.saveAssessment(repo,r.id,c.id,a,actor,r.revision);}r=C.saveSummary(repo,r.id,Object.fromEntries(b.ruleset.questions.map((_,i)=>[String(i),'Unknown — synthetic fixture only.'])),actor,r.revision);return C.completeRun(repo,r.id,2,actor,r.revision);}
function reviewed(repo,record){let r=record;for(const [cid,a] of Object.entries(r.data.assessments))r=C.reviewCandidate(repo,r.id,cid,a.evaluation.decision,'Checked the synthetic fixture.','Reviewer',r.revision);return r;}

for(const row of parity.cases)test(`Python parity: ${row.name}`,()=>assert.deepEqual(C.evaluate(parity.baseline.candidates[0],row.assessment,parity.baseline.profile,parity.baseline.ruleset,parity.baseline.sources),row.expected));
test('Fingerprints validate the starter and imported training cases',async()=>{for(const b of seed.baseline)await C.validateBaseline(b);await C.validateBaseline(training.baseline);});
test('Neutral seed has evidence and no manufactured results',()=>{const r=new C.Repository(C.seedWorkspace(seed));assert.equal(r.list('source').length,2);assert.equal(r.list('candidate').length,8);assert.equal(r.list('baseline').length,2);assert.equal(r.list('run').length,0);assert.equal(r.list('profile')[0].data.assets.filter(a=>a.status==='confirmed').length,4);});
test('Starter cases use the seven questions from the sponsor brief',()=>{for(const b of seed.baseline){assert.equal(b.ruleset.questions_confirmed,true);assert.deepEqual(b.ruleset.questions,['What happened?','Who or what was targeted?','What did the adversary actually do?','How would ATT&CK describe the key behaviors?','Why could this matter to Project Zidane?','What should the client do with this information?','How confident are you, and what do we still not know?']);}});
test('Adding slide-aligned starters preserves old frozen cases and completed runs',async()=>{
 const state=C.emptyWorkspace(),repo=new C.Repository(state);await C.importInterchange(repo,pythonExport,'Importer');
 const oldCase=repo.get('baseline',pythonExport.baseline.id),oldRun=repo.get('run',pythonExport.run.id);
 assert.equal(await C.addBriefStarterCases(state,seed),true);
 assert.deepEqual(repo.get('baseline',oldCase.id),oldCase);assert.deepEqual(repo.get('run',oldRun.id),oldRun);
 assert.equal(repo.get('baseline','starter-volt-slides').data.candidates.length,4);
 assert.equal(repo.get('profile','slides-2').data.assets.find(a=>a.id==='transport-lifecycle').status,'confirmed');
 assert.equal(await C.addBriefStarterCases(state,seed),false);await C.validateWorkspace(state);
});
test('Worked example uses four traceable starter observations and marks its review limits',()=>{
 const b=seed.baseline.find(x=>x.campaign==='Volt Typhoon');
 assert.equal(VOLT_EXAMPLE.findings.length,4);assert.equal(VOLT_EXAMPLE.questions.length,7);assert.equal(VOLT_EXAMPLE.actions.length,3);
 for(const f of VOLT_EXAMPLE.findings){const c=b.candidates.find(x=>x.id===f.id);assert.ok(c);assert.equal(c.quote,f.quote);assert.equal(c.source_location.includes(`Page ${f.page}`),true);assert.match(f.techniqueUrl,/^https:\/\/attack\.mitre\.org\/techniques\//);}
 assert.match(VOLT_EXAMPLE.review,/not received an independent human review/i);assert.match(VOLT_EXAMPLE.scope,/does not establish that Volt Typhoon targeted Zidane/i);
});
test('The analyst can retain an explained Tier 3 lesson without inventing a confirmed pathway',()=>{
 const b=seed.baseline.find(x=>x.campaign==='Volt Typhoon'),c=b.candidates[0];
 const a={...C.blankAssessment(),evidence_status:'supports',evidence_reason:'The cited source reports appliance exploitation.',required_access:'A reachable vulnerable appliance.',profile_asset_ids:['comms-edge'],connection_status:'unknown',connection_reason:'An edge interface would be relevant if present.',zidane_pathway:'Possible only if an exposed path exists.',targetable_function:'Mission support',consequence:'Possible unauthorized access to supporting systems.',next_step:'Confirm the edge inventory.',intelligence_requirement:'Identify exposed services.',assumptions:'A comparable service might exist.',unknowns:'Zidane exposure is not established.',essential_unknowns:true,relevance:'generally instructive',evidence_confidence:{level:'high',reason:'The advisory states the behavior.'},relevance_confidence:{level:'medium',reason:'The scenario is relevant but exposure is unknown.'},analyst_decision:'retain',decision_reason:'Useful general lesson; applicability is unconfirmed.'};
 const result=C.evaluate(c,a,b.profile,b.ruleset,b.sources);assert.equal(result.decision,'retain');assert.equal(result.suggested_decision,'retain');assert.deepEqual(result.retention_issues,[]);
 const exclude=C.evaluate(c,{...a,analyst_decision:'exclude',decision_reason:'Not useful for this client.'},b.profile,b.ruleset,b.sources);assert.equal(exclude.decision,'exclude');assert.equal(exclude.suggested_decision,'retain');
 assert.throws(()=>C.evaluate(c,{...a,relevance:'strongly analogous'},b.profile,b.ruleset,b.sources),/Cannot retain/);
 assert.throws(()=>C.evaluate(c,{...a,unknowns:''},b.profile,b.ruleset,b.sources),/Cannot retain/);
});
test('Finishing a slide-aligned analysis requires an explained analyst decision',async()=>{
 const state=C.seedWorkspace(seed),repo=new C.Repository(state),b=await C.createCaseFromReport(repo,{name:'Decision test',url:'https://example.org',profileVersion:'slides-2',ruleVersion:'slide-method-2',passages:[{quote:'A test passage.',observation:'A reported behavior.',location:'Page 1'}]},'A');
 let r=C.createRun(repo,b.id,'Decision test','A');r=C.saveAssessment(repo,r.id,b.data.candidates[0].id,C.blankAssessment(),'A',r.revision);
 r=C.saveSummary(repo,r.id,Object.fromEntries(b.data.ruleset.questions.map((_,i)=>[String(i),'Unknown.'])),'A',r.revision);
 assert.throws(()=>C.completeRun(repo,r.id,1,'A',r.revision),/Choose and explain/);
 r=C.saveAssessment(repo,r.id,b.data.candidates[0].id,{...C.blankAssessment(),analyst_decision:'defer',decision_reason:'More source context is needed.'},'A',r.revision);
 r=C.completeRun(repo,r.id,1,'A',r.revision);const copy=new C.Repository(C.emptyWorkspace());await C.importInterchange(copy,C.buildBundle(repo,r.id),'Importer');
 assert.equal(copy.get('run',r.id).data.assessments[b.data.candidates[0].id].evaluation.decision,'defer');
});
test('Reviewed Tier 3 lessons retain their unknowns through MISP export',async()=>{
 const state=C.seedWorkspace(seed),repo=new C.Repository(state),b=repo.get('baseline','starter-volt-slides').data;
 let r=C.createRun(repo,b.id,'Slide-aligned analysis','A');
 for(const c of b.candidates){const a={...C.blankAssessment(),evidence_status:'supports',evidence_reason:'The source passage supports this behavior.',required_access:'Access described in the report.',profile_asset_ids:['enterprise-identity'],connection_status:'unknown',connection_reason:'A comparable identity path may matter.',zidane_pathway:'Only if a comparable account exists.',targetable_function:'Mission support',consequence:'Potential unauthorized access.',next_step:'Confirm the account inventory.',intelligence_requirement:'Identify account and access boundaries.',assumptions:'A comparable path may exist.',unknowns:'Zidane accounts are not established.',essential_unknowns:true,relevance:'generally instructive',evidence_confidence:{level:'high',reason:'The behavior is stated in the source.'},relevance_confidence:{level:'medium',reason:'The scenario path is not confirmed.'},analyst_decision:'retain',decision_reason:'Useful lesson, with a conditional pathway.'};r=C.saveAssessment(repo,r.id,c.id,a,'A',r.revision);}
 r=C.saveSummary(repo,r.id,Object.fromEntries(b.ruleset.questions.map((_,i)=>[String(i),'Unknown or conditional.'])),'A',r.revision);r=C.completeRun(repo,r.id,1,'A',r.revision);
 for(const c of b.candidates)r=C.reviewCandidate(repo,r.id,c.id,'retain','Reviewed as a general lesson.','B',r.revision);
 const bundle=C.buildBundle(repo,r.id,true),event=(await C.mispPayload(bundle)).Event;
 assert.equal(bundle.counts.retain,4);assert.ok(event.Attribute.some(a=>a.value.includes('Zidane accounts are not established')));
 assert.ok(event.Attribute.every(a=>a.to_ids===false&&a.disable_correlation===true));await C.validateWorkspace(state);
});
test('Invalid field and operator objects produce explained errors',()=>{for(const key of ['field','op'])for(const value of [[],{},null,1]){const r=C.clone(training.baseline.ruleset);r.rules[0].all[0][key]=value;assert.throws(()=>C.validateRules(r));}});
test('List/scalar rule combinations cannot silently fail',()=>{for(const condition of [{field:'tags',op:'in',value:['x']},{field:'profile_categories',op:'equals',value:'asset'},{field:'relevance',op:'contains_any',value:['background']}]){const r=C.clone(training.baseline.ruleset);r.rules[0].all=[condition];assert.throws(()=>C.validateRules(r));}});
test('Profile and rule versions are immutable',()=>{const {repo,b}=fixture();assert.throws(()=>C.saveProfile(repo,b.profile,'Editor'),C.ConflictError);assert.throws(()=>C.saveRules(repo,b.ruleset,'Editor'),C.ConflictError);});
test('Prototype-pollution IDs are rejected',()=>{const {repo}=fixture();for(const id of ['__proto__','constructor','prototype'])assert.throws(()=>repo.save('source',id,{id},'A','test'));assert.equal({}.polluted,undefined);});
test('Non-finite records cannot be serialized silently',()=>{const {repo}=fixture();assert.throws(()=>repo.save('source','bad',{n:NaN},'A','test'));assert.throws(()=>repo.save('source','bad',{n:Infinity},'A','test'));});
test('Saved record copies cannot be mutated outside a transaction',()=>{const {repo}=fixture();const r=repo.get('source','synthetic-source');r.data.title='Changed only in memory';assert.notEqual(repo.get('source',r.id).data.title,r.data.title);});
test('Frozen inputs survive subsequent evidence edits',async()=>{const {repo,b}=fixture();const frozen=await C.freezeCase(repo,b.campaign,'Frozen test',b.profile.version,b.ruleset.version,'Preparer');const source=repo.get('source','synthetic-source');source.data.title='Changed later';repo.save('source',source.id,source.data,'Editor','source.saved',source.revision);assert.equal(repo.get('baseline',frozen.id).data.sources['synthetic-source'].title,'Invented training incident');});
test('A report can create an isolated case with several passages and a usable analysis',async()=>{
  const {repo,b}=fixture();
  const input={name:b.campaign,url:'https://example.org/report',sourceTitle:'Example report',publisher:'',published:'',profileVersion:b.profile.version,ruleVersion:b.ruleset.version,passages:[{title:'First',quote:'First cited passage.',observation:'First reported behavior.',location:'Section 1'},{title:'Second',quote:'Second cited passage.',observation:'Second reported behavior.',location:'Section 2'}]};
  const made=await C.createCaseFromReport(repo,input,'Analyst');
  assert.deepEqual(made.data.candidates.map(c=>c.title),['First','Second']);
  assert.equal(Object.values(made.data.sources)[0].publisher,'Not supplied');
  assert.equal(Object.values(made.data.sources)[0].url,input.url);
  assert.equal(made.data.candidates.length,2); // Same campaign name must not pull in existing records.
  await C.validateBaseline(made.data);
  const run=C.createRun(repo,made.id,'New analysis','Analyst');
  assert.deepEqual(run.data.assessments,{});
  assert.equal((await C.validateWorkspace(repo.state)),true);
  const copy=new C.Repository(C.emptyWorkspace());await C.importInterchange(copy,C.caseInterchange(made.data),'Importer');
  assert.deepEqual(copy.get('baseline',made.id).data.candidates,made.data.candidates);
  const before=repo.state.audit.length;
  await assert.rejects(C.createCaseFromReport(repo,{...input,passages:null},'Analyst'),/list/);
  await assert.rejects(C.createCaseFromReport(repo,{...input,url:'javascript:alert(1)'},'Analyst'),/valid HTTP/);
  await assert.rejects(C.createCaseFromReport(repo,{...input,passages:[{title:'',location:'',quote:'',observation:'No evidence'}]},'Analyst'),/report’s words/);
  assert.equal(repo.state.audit.length,before);
});
test('A case can start with just a source and add evidence without changing older snapshots',async()=>{
  const {repo,b}=fixture();
  const created=await C.createCaseFromReport(repo,{name:'A new case',url:'https://example.org/report',profileVersion:b.profile.version,ruleVersion:b.ruleset.version,passages:[]},'Analyst');
  assert.equal(created.data.candidates.length,0);assert.equal(Object.values(created.data.sources)[0].url,'https://example.org/report');
  let run=C.createRun(repo,created.id,'My analysis','Analyst');
  const first={title:'Initial access',quote:'An exact source passage.',observation:'The report describes initial access.',location:'Page 2'};
  run=await C.addPassagesToDraft(repo,run.id,[first],'Analyst',run.revision);
  const firstSnapshot=repo.get('baseline',run.data.baseline_id).data;
  assert.equal(firstSnapshot.candidates.length,1);assert.equal(repo.get('baseline',created.id).data.candidates.length,0);
  const firstId=firstSnapshot.candidates[0].id;
  run=C.saveAssessment(repo,run.id,firstId,C.blankAssessment(),'Analyst',run.revision);
  const saved=C.clone(run.data.assessments[firstId]);
  await assert.rejects(C.addPassagesToDraft(repo,run.id,[{...first,quote:''}],'Analyst',run.revision),/report’s words/);
  await assert.rejects(C.addPassagesToDraft(repo,run.id,[first],'Analyst',run.revision-1),/changed/);
  run=await C.addPassagesToDraft(repo,run.id,[{...first,title:'A later behavior',quote:'Another exact passage.'}],'Analyst',run.revision);
  assert.deepEqual(run.data.assessments[firstId],saved);
  assert.equal(repo.get('baseline',firstSnapshot.id).data.candidates.length,1);
  assert.equal(repo.get('baseline',run.data.baseline_id).data.candidates.length,2);
  assert.equal((await C.validateWorkspace(repo.state)),true);
});
test('Independent runs start without another analyst’s decisions',()=>{const {repo,b}=fixture();completed(repo,b,'A');const other=C.createRun(repo,b.id,'Independent B','B');assert.deepEqual(other.data.assessments,{});});
test('Draft save evaluates gaps without inventing source support',()=>{const {repo,b}=fixture();let r=C.createRun(repo,b.id,'Draft','A');r=C.saveAssessment(repo,r.id,b.candidates[0].id,C.blankAssessment(),'A',r.revision);assert.equal(r.data.assessments[b.candidates[0].id].evaluation.decision,'defer');});
test('Run completion requires every candidate and seven answers',()=>{const {repo,b}=fixture();let r=C.createRun(repo,b.id,'Draft','A');assert.throws(()=>C.completeRun(repo,r.id,2,'A',r.revision));for(const c of b.candidates)r=C.saveAssessment(repo,r.id,c.id,training.assessment,'A',r.revision);assert.throws(()=>C.completeRun(repo,r.id,2,'A',r.revision));});
test('Completed initial analyses cannot be edited',()=>{const {repo,b}=fixture(),r=completed(repo,b);assert.throws(()=>C.saveAssessment(repo,r.id,'TRAIN-01',training.assessment,'Analyst A',r.revision));assert.throws(()=>C.saveSummary(repo,r.id,{},'Analyst A',r.revision));});
test('Stale revisions fail without adding an audit record',()=>{const {repo,b}=fixture(),r=C.createRun(repo,b.id,'Run','A');C.saveAssessment(repo,r.id,'TRAIN-01',training.assessment,'A',r.revision);const count=repo.state.audit.length;assert.throws(()=>C.saveAssessment(repo,r.id,'TRAIN-01',training.assessment,'A',r.revision),C.ConflictError);assert.equal(repo.state.audit.length,count);});
test('Self-review is rejected',()=>{const {repo,b}=fixture(),r=completed(repo,b);assert.throws(()=>C.reviewCandidate(repo,r.id,'TRAIN-01','retain','Self approval','Analyst A',r.revision));});
test('Review cannot bypass missing company details',()=>{const {repo,b}=fixture(),r=completed(repo,b);assert.throws(()=>C.reviewCandidate(repo,r.id,'TRAIN-02','retain','Force through','Reviewer',r.revision));});
test('Reviewer changes preserve initial decisions and append history',()=>{const {repo,b}=fixture();let r=completed(repo,b);r=C.reviewCandidate(repo,r.id,'TRAIN-01','exclude','The analogy is unsupported.','Reviewer',r.revision);r=C.reviewCandidate(repo,r.id,'TRAIN-01','defer','Ask for the architecture first.','Reviewer',r.revision);assert.equal(r.data.assessments['TRAIN-01'].evaluation.decision,'retain');assert.equal(r.data.reviews['TRAIN-01'].length,2);assert.equal(C.buildBundle(repo,r.id).counts.retain,1);assert.equal(C.buildBundle(repo,r.id,true).counts.defer,2);});
const quality=()=>({traceability:4,traceability_reason:'Synthetic review.',usefulness:4,usefulness_reason:'Synthetic review.',unsupported_initial:1,unsupported_remaining:0,missed_relevant:0,unanswered_questions:0,notes:'Synthetic score persistence only.'});
test('Every candidate must be reviewed before scoring',()=>{const {repo,b}=fixture(),r=completed(repo,b);assert.throws(()=>C.saveValidation(repo,r.id,quality(),'Reviewer',r.revision));});
test('Quality scores have strict bounds and explanations',()=>{const {repo,b}=fixture(),r=reviewed(repo,completed(repo,b));for(const patch of [{traceability:0},{usefulness:6},{unanswered_questions:8},{unsupported_remaining:2},{notes:''},{missed_relevant:-1}])assert.throws(()=>C.saveValidation(repo,r.id,{...quality(),...patch},'Reviewer',r.revision));});
test('New reviews invalidate current scores and retain previous measurements',()=>{const {repo,b}=fixture();let r=reviewed(repo,completed(repo,b));r=C.saveValidation(repo,r.id,quality(),'Reviewer',r.revision);r=C.reviewCandidate(repo,r.id,'TRAIN-01','defer','Recheck the pathway.','Reviewer',r.revision);assert.equal(r.data.validation,null);assert.equal(r.data.validation_history.length,1);});
test('Scores for revised decisions are not attributed to initial output',()=>{const {repo,b}=fixture();let r=reviewed(repo,completed(repo,b));r=C.reviewCandidate(repo,r.id,'TRAIN-01','exclude','Not useful for this case.','Reviewer',r.revision);r=C.saveValidation(repo,r.id,quality(),'Reviewer',r.revision);assert.equal(C.buildBundle(repo,r.id).quality.validation_applies_to_view,false);assert.equal(C.buildBundle(repo,r.id,true).quality.validation_applies_to_view,true);assert.match(C.markdownText(C.buildBundle(repo,r.id,true)),/Recheck these initial answers/);});
test('Agreement uses initial decisions and the shared denominator',()=>{const {repo,b}=fixture();const a=completed(repo,b,'A'),d=completed(repo,b,'B',{'TRAIN-01':{relevance:'generally instructive'}});let comparison=C.compareRuns(repo,a.id,d.id);assert.deepEqual([comparison.same,comparison.n,comparison.agreement_percent],[2,3,66.67]);C.reviewCandidate(repo,a.id,'TRAIN-01','exclude','Reviewer changed it.','Reviewer',a.revision);comparison=C.compareRuns(repo,a.id,d.id);assert.equal(comparison.agreement_percent,66.67);C.logDisagreement(repo,comparison,'TRAIN-01',C.CAUSES[4],'Different judgment of the analogy.','Reviewer');assert.equal(repo.list('disagreement').length,1);});
test('Different analysts and matching cases are necessary for agreement',async()=>{const {repo,b}=fixture();const a=completed(repo,b,'A'),same=completed(repo,b,'A');assert.throws(()=>C.compareRuns(repo,a.id,same.id));const other=await C.freezeCase(repo,b.campaign,'Different case',b.profile.version,b.ruleset.version,'Preparer');const d=completed(repo,other.data,'B');assert.throws(()=>C.compareRuns(repo,a.id,d.id));});
test('An empty case is valid and agreement is N/A',async()=>{const {repo,b}=fixture();const empty=await C.freezeCase(repo,'Empty campaign','No selected evidence',b.profile.version,b.ruleset.version,'Preparer');const a=completed(repo,empty.data,'A'),d=completed(repo,empty.data,'B');assert.equal(C.compareRuns(repo,a.id,d.id).agreement_percent,null);const bundle=C.buildBundle(repo,a.id);assert.deepEqual(bundle.records,[]);assert.equal(C.csvText(bundle).split('\r\n').length,2);});
test('No arbitrary finding count truncates a case',async()=>{const {repo,b}=fixture();for(let i=0;i<25;i++){const c={...C.clone(b.candidates[0]),id:`EXTRA-${String(i).padStart(2,'0')}`,campaign:'Large synthetic test'};repo.save('candidate',c.id,c,'Preparer','candidate.created');}const large=await C.freezeCase(repo,'Large synthetic test','Larger case',b.profile.version,b.ruleset.version,'Preparer');const r=completed(repo,large.data,'A');const bundle=C.buildBundle(repo,r.id);assert.equal(bundle.records.length,25);assert.equal(bundle.counts.retain,25);});
test('CSV provenance cannot be overwritten by analyst fields',()=>{const {repo,b}=fixture(),r=completed(repo,b),bundle=C.buildBundle(repo,r.id);bundle.records[0].assessment.source_url='https://wrong.example';bundle.records[0].assessment.quote='WRONG';const csv=C.csvText(bundle);assert.ok(csv.includes(b.candidates[0].quote));assert.ok(!csv.includes('https://wrong.example'));assert.ok(!csv.includes('WRONG'));});
test('CSV formula content is escaped while JSON keeps original text',()=>{const {repo,b}=fixture(),r=completed(repo,b),bundle=C.buildBundle(repo,r.id);bundle.records[0].candidate.quote='=SUM(1,2)';assert.match(C.csvText(bundle),/"'=SUM\(1,2\)"/);assert.match(C.jsonText(bundle),/"quote": "=SUM\(1,2\)"/);});
test('Unicode and multiline evidence survive JSON and CSV export',()=>{const {repo,b}=fixture(),r=completed(repo,b),bundle=C.buildBundle(repo,r.id);bundle.records[0].candidate.quote='“Evidence” — café, μ\nsecond line';const parsed=JSON.parse(C.jsonText(bundle));assert.equal(parsed.records[0].candidate.quote,bundle.records[0].candidate.quote);assert.ok(C.csvText(bundle).includes('“Evidence” — café, μ\nsecond line'));});
test('Reports label frozen initial answers and absent validation',()=>{const {repo,b}=fixture(),r=completed(repo,b),report=C.markdownText(C.buildBundle(repo,r.id));assert.match(report,/Initial analyst campaign summary/);assert.match(report,/No campaign validation results are claimed/);assert.match(report,/provisional/);});
test('A client report carries the analyst’s action details and clearly identifies review status',async()=>{
  const {repo,b,state}=fixture();
  let r=completed(repo,b,'Analyst A',{'TRAIN-01':{solution_specifics:'Ask the support team to list accounts and their permissions.'}});
  let draft=clientReport(C.buildBundle(repo,r.id,true));
  assert.match(draft.review,/No reviewer decisions/);
  assert.equal(draft.findings[0].specifics,'Ask the support team to list accounts and their permissions.');
  assert.match(clientReportMarkdown(draft),/Specific steps.*support team/);
  assert.match(C.markdownText(C.buildBundle(repo,r.id)),/Action details.*support team/);
  assert.match(C.csvText(C.buildBundle(repo,r.id)),/support team/);
  r=reviewed(repo,r);
  const bundle=C.buildBundle(repo,r.id,true),event=(await C.mispPayload(bundle)).Event;
  assert.ok(event.Attribute.some(a=>a.value.includes('Ask the support team')));
  r=C.reviewCandidate(repo,r.id,'TRAIN-01','exclude','The evidence needs reconsideration.','Reviewer',r.revision);
  draft=clientReport(C.buildBundle(repo,r.id,true));
  assert.equal(draft.summaryChanged,true);assert.equal(draft.findings[0].actionLabel,'Possible action or question');
  assert.match(clientReportMarkdown(draft),/Recheck the initial case answers/);
  await C.validateWorkspace(state);
});
test('A draft report labels an unfinished decision and does not claim a human review',()=>{
 const state=C.seedWorkspace(seed),repo=new C.Repository(state),b=seed.baseline.find(item=>item.id==='starter-volt-slides');
 let r=C.createRun(repo,b.id,'Draft','Analyst');
 r=C.saveAssessment(repo,r.id,b.candidates[0].id,{...C.blankAssessment(),solution_specifics:'Ask for the access inventory.'},'Analyst',r.revision);
 const report=clientReport(C.buildBundle(repo,r.id,true));
 assert.equal(report.status,'Draft analysis');assert.equal(report.findings[0].decision,'Decision needed');
 assert.match(report.review,/No reviewer decisions/);assert.match(clientReportMarkdown(report),/Ask for the access inventory/);
});
test('MISP requires completion and latest decisions, but not a second reviewer',async()=>{const {repo,b}=fixture();const draft=C.createRun(repo,b.id,'Draft','A');await assert.rejects(C.mispPayload(C.buildBundle(repo,draft.id,true)));let r=completed(repo,b);await assert.rejects(C.mispPayload(C.buildBundle(repo,r.id)));let bundle=C.buildBundle(repo,r.id,true);assert.equal(C.mispReadiness(bundle).ready,true);assert.equal(C.mispReadiness(bundle).analystOnlyRetained,1);let event=(await C.mispPayload(bundle)).Event;assert.ok(event.Tag.some(t=>t.name==='zidane:workflow="analyst-retained"'));assert.match(event.EventReport[0].content,/not independently reviewed/);r=C.reviewCandidate(repo,r.id,'TRAIN-01','retain','Synthetic approval.','Reviewer',r.revision);bundle=C.buildBundle(repo,r.id,true);assert.equal(C.mispReadiness(bundle).ready,true);assert.equal(C.mispReadiness(bundle).reviewedRetained,1);assert.match((await C.mispPayload(bundle)).Event.EventReport[0].content,/Independently reviewed by Reviewer/);});
test('MISP emits only retained findings, with private unpublished defaults',async()=>{const {repo,b}=fixture(),r=reviewed(repo,completed(repo,b)),event=(await C.mispPayload(C.buildBundle(repo,r.id,true))).Event;assert.equal(event.distribution,'0');assert.equal(event.published,false);assert.equal(event.analysis,'1');assert.equal(event.threat_level_id,'4');assert.ok(event.Attribute.every(a=>!a.to_ids&&a.disable_correlation&&a.distribution==='5'));const all=event.Attribute.map(a=>a.value).join('\n');assert.ok(all.includes('[TRAIN-01]'));assert.ok(!all.includes('[TRAIN-02]'));assert.ok(!all.includes('[TRAIN-03]'));assert.ok(all.includes('Source evidence: original passage'));assert.ok(all.includes('Analyst judgment: possible Zidane pathway'));});
test('MISP attributes are validated, saved and exported only for reviewed retained findings',async()=>{
  const {repo,b}=fixture();
  let run=C.createRun(repo,b.id,'Indicator test','Analyst A');
  assert.throws(()=>C.saveAssessment(repo,run.id,'TRAIN-01',{...training.assessment,misp_type:'domain',misp_value:''},'Analyst A',run.revision),/both/);
  assert.throws(()=>C.saveAssessment(repo,run.id,'TRAIN-01',{...training.assessment,misp_type:'sha256',misp_value:'123'},'Analyst A',run.revision),/64 hexadecimal/);
  assert.throws(()=>C.saveAssessment(repo,run.id,'TRAIN-01',{...training.assessment,misp_type:'ip-dst',misp_value:'999.2.3.4'},'Analyst A',run.revision),/valid IPv4 or IPv6/);
  run=reviewed(repo,completed(repo,b,'Analyst A',{'TRAIN-01':{misp_type:'domain',misp_value:'example.org'},'TRAIN-02':{misp_type:'filename',misp_value:'deferred.exe'}}));
  const bundle=C.buildBundle(repo,run.id,true),event=(await C.mispPayload(bundle)).Event;
  const attribute=event.Attribute.find(a=>a.type==='domain'&&a.value==='example.org');
  assert.equal(attribute.category,'External analysis');assert.equal(attribute.to_ids,false);assert.equal(attribute.disable_correlation,true);
  assert.ok(!event.Attribute.some(a=>a.value==='deferred.exe'));
  assert.match(C.csvText(bundle),/example\.org/);assert.match(C.markdownText(bundle),/MISP attribute value: example\.org/);
  await C.validateWorkspace(repo.state);
});
test('Repeated MISP exports keep stable unique identifiers',async()=>{const {repo,b}=fixture(),r=reviewed(repo,completed(repo,b)),bundle=C.buildBundle(repo,r.id,true);const a=await C.mispPayload(bundle),d=await C.mispPayload(bundle);assert.deepEqual(a,d);const ids=a.Event.Attribute.map(a=>a.uuid);assert.equal(ids.length,new Set(ids).size);assert.equal(a.Event.attribute_count,String(ids.length));});
test('Reviewer-removed findings are never shared through MISP',async()=>{const {repo,b}=fixture();let r=reviewed(repo,completed(repo,b));r=C.reviewCandidate(repo,r.id,'TRAIN-01','exclude','Removed after review.','Reviewer',r.revision);await assert.rejects(C.mispPayload(C.buildBundle(repo,r.id,true)),/no retained findings/);});
test('MISP independently rechecks retention conditions',async()=>{const {repo,b}=fixture(),r=reviewed(repo,completed(repo,b)),bundle=C.buildBundle(repo,r.id,true);bundle.records[0].assessment.profile_asset_ids=['training-ot'];await assert.rejects(C.mispPayload(bundle),/does not meet/);});
test('Original Python run exports import without changing initial judgments',async()=>{const repo=new C.Repository(C.emptyWorkspace());await C.importInterchange(repo,pythonExport,'Importer');assert.deepEqual(repo.get('run',pythonExport.run.id).data,pythonExport.run);const bundle=C.buildBundle(repo,pythonExport.run.id,true);assert.deepEqual(bundle.counts,{retain:1,defer:1,exclude:1});});
test('Browser MISP identifiers match the Python implementation',async()=>{const repo=new C.Repository(C.emptyWorkspace());await C.importInterchange(repo,pythonExport,'Importer');const event=(await C.mispPayload(C.buildBundle(repo,pythonExport.run.id,true))).Event;assert.equal(event.uuid,pythonMisp.Event.uuid);assert.deepEqual(event.Attribute.map(a=>a.uuid).sort(),pythonMisp.Event.Attribute.map(a=>a.uuid).sort());await mkdir(new URL('./output/',import.meta.url),{recursive:true});await writeFile(new URL('./output/browser-misp.json',import.meta.url),C.jsonText({Event:event}));});
test('Neutral case interchange contains no analyst judgments',async()=>{const value=C.caseInterchange(training.baseline);assert.ok(!('run' in value));assert.ok(!('assessments' in value));const repo=new C.Repository(C.emptyWorkspace());await C.importInterchange(repo,value,'Importer');assert.equal(repo.list('baseline').length,1);assert.equal(repo.list('run').length,0);});
test('Case fingerprint detects modified evidence',async()=>{const value=C.caseInterchange(training.baseline);value.baseline.candidates[0].quote='Changed after freezing';const repo=new C.Repository(C.emptyWorkspace());await assert.rejects(C.importInterchange(repo,value,'Importer'),/fingerprint/);assert.equal(repo.list('baseline').length,0);});
test('Imported decision tampering is rejected',async()=>{const value=C.clone(pythonExport);value.run.assessments['TRAIN-02'].evaluation.decision='retain';await assert.rejects(C.importInterchange(new C.Repository(C.emptyWorkspace()),value,'Importer'),/does not match/);});
test('Imported review cannot bypass retention or impersonate the analyst',async()=>{for(const [key,value] of [['decision','retain'],['reviewer',pythonExport.run.analyst]]){const bundle=C.clone(pythonExport);bundle.run.reviews['TRAIN-02'][0][key]=value;await assert.rejects(C.importInterchange(new C.Repository(C.emptyWorkspace()),bundle,'Importer'));}});
test('Importing the identical run twice is idempotent',async()=>{const repo=new C.Repository(C.emptyWorkspace());await C.importInterchange(repo,pythonExport,'Importer');const before=repo.state.audit.length;await C.importInterchange(repo,pythonExport,'Importer');assert.equal(repo.list('run').length,1);assert.equal(repo.state.audit.length,before);});
test('Conflicting run content does not overwrite a saved analysis',async()=>{const repo=new C.Repository(C.emptyWorkspace());await C.importInterchange(repo,pythonExport,'Importer');const changed=C.clone(pythonExport);changed.run.name='Different content';await assert.rejects(C.importInterchange(repo,changed,'Importer'),/already has different/);assert.equal(repo.get('run',pythonExport.run.id).data.name,pythonExport.run.name);});
test('Complete browser backups validate and preserve versions and review history',async()=>{const {repo,b,state}=fixture();reviewed(repo,completed(repo,b));const restored=JSON.parse(C.jsonText(state));assert.equal(await C.validateWorkspace(restored),true);assert.deepEqual(restored,state);});
test('Incomplete or tampered browser backups are rejected before restore',async()=>{const state=C.seedWorkspace(seed);const broken=C.clone(state);delete broken.collections.rules;await assert.rejects(C.validateWorkspace(broken));const changed=C.clone(state);Object.values(changed.collections.baseline)[0].data.candidates[0].quote='Tampered';await assert.rejects(C.validateWorkspace(changed),/fingerprint/);});
test('Imported measurements cannot bypass the score bounds or reviewer identity',async()=>{for(const patch of [{traceability:99},{reviewer:pythonExport.run.analyst}]){const value=C.clone(pythonExport);value.run.validation={...quality(),reviewer:'Reviewer',at:C.now(),...patch};await assert.rejects(C.importInterchange(new C.Repository(C.emptyWorkspace()),value,'Importer'));}});
test('Imports reject malformed summary answers and completion durations',async()=>{for(const change of [{elapsed_minutes:-1},{summary:{'0':['not text']}}]){const value=C.clone(pythonExport);Object.assign(value.run,change);await assert.rejects(C.importInterchange(new C.Repository(C.emptyWorkspace()),value,'Importer'));}});
test('Workspace restore validates source URLs and evidence text',async()=>{const state=C.seedWorkspace(seed),source=C.clone(state);Object.values(source.collections.source)[0].data.url='javascript:alert(1)';await assert.rejects(C.validateWorkspace(source),/source record/);const evidence=C.clone(state);Object.values(evidence.collections.candidate)[0].data.quote={invalid:'text'};await assert.rejects(C.validateWorkspace(evidence),/evidence text/);});

test('Native MISP EventReport references valid attributes and includes only retained findings',async()=>{
 const {repo,b}=fixture(),r=reviewed(repo,completed(repo,b)),bundle=C.buildBundle(repo,r.id,true);
 const readiness=C.mispReadiness(bundle);
 assert.equal(readiness.ready,true);assert.equal(readiness.retained,1);
 const payload=await C.mispPayload(bundle),e=payload.Event;
 assert.equal(C.validateMispImport(payload),true);
 assert.equal(e.EventReport.length,1);
 const content=e.EventReport[0].content;
 assert.match(content,/TRAIN-01/);assert.doesNotMatch(content,/TRAIN-02|TRAIN-03/);
 const ids=new Set(e.Attribute.map(a=>a.uuid));
 const refs=[...content.matchAll(/@\[attribute\]\(([0-9a-f-]+)\)/g)];
 assert.ok(refs.length>0);assert.ok(refs.every(m=>ids.has(m[1])));
 assert.equal(e.EventReport[0].distribution,'5');assert.equal(e.published,false);
 assert.equal(e.EventReport[0].uuid,(await C.mispPayload(bundle)).Event.EventReport[0].uuid);
 const bad=C.clone(payload);bad.Event.Attribute[0].to_ids=true;assert.throws(()=>C.validateMispImport(bad));
 const incomplete=C.clone(bundle);incomplete.records[0].review_history=[];
 assert.equal(C.mispReadiness(incomplete).ready,true);
 assert.match((await C.mispPayload(incomplete)).Event.EventReport[0].content,/not independently reviewed/);
});
