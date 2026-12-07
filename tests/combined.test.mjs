import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../dist/core.js';
import * as T from '../dist/intelligence.js';
import {buildCombined,synthesisPayload,synthesisMessages,validateSynthesis,combinedMarkdown} from '../dist/combined.js';
import {combinedHtml} from '../dist/combined-ui.js';
const seed=JSON.parse(readFileSync(new URL('../dist/seed.json',import.meta.url),'utf8'));
const weights={relevance:0,evidence:0,reliability:0,credibility:0,action:100,volume:0};
const counts={retain:1,defer:0,exclude:0};
const entry=(campaignKey,id,techniques,reviewed=true,extra={})=>({decision:'retain',validRetain:true,supported:true,awaiting:false,reviewed,runId:'run-'+id,candidateId:id,confidence:'high',combined:{campaignKey,location:'section '+id,observation:'Saved observation '+id,quote:'Original source evidence',techniques:techniques.map(t=>({id:t,name:'Technique '+t,reason:'Evidence-linked mapping'})),action:'Review monitoring coverage',context:[],unknowns:'Exposure not established',consequence:'Conditional relevance'},...extra});
const passage=(key,entries,extra={})=>({key,title:key,decision:'retain',conflict:false,entries,...extra});
function fixture(){
 const r={key:'source-a',source:{title:'Report A',url:'https://example.com/a',coverage:'partial'},campaignKeys:['a','b'],decision:'retain',score:60,passages:[passage('a1',[entry('a','a1',['T1078','T1059.001']),entry('a','a1',['T1078'])]),passage('a2',[entry('a','a2',['T1078'])]),passage('deferred',[entry('b','d',['T1059.001'])],{decision:'defer'})]};
 const b={key:'source-b',source:{title:'Report B',url:'https://example.com/b',coverage:'complete'},campaignKeys:['b'],decision:'retain',score:50,passages:[passage('b1',[entry('b','b1',['T1078','T1059'],false)]),passage('conflict',[entry('b','c',['T1059.001'])],{conflict:true}),passage('invalid',[entry('b','i',['T1059.001'],true,{validRetain:false})])]};
 return {weights:T.DEFAULT_WEIGHTS,adversaries:[{key:'a',name:'Campaign A',reportCount:1,counts},{key:'b',name:'Campaign B',reportCount:2,counts}],reports:[r,b]};
}
test('default weights unchanged, custom weights affect priority but not decision',()=>{
 assert.deepEqual(T.safeWeights(null),T.DEFAULT_WEIGHTS);
 assert.throws(()=>T.validateWeights({...weights,volume:1}),/100%/);
 assert.throws(()=>T.validateWeights({...weights,relevance:-1,action:101}));
 const p=T.classifyPassage([{analyst:'A',updated:'2026-12-07',decision:'retain',validRetain:true,reviewed:true,supported:true,relevance:'strongly analogous',confidence:'high',actionable:true}]);
 assert.equal(T.scoreReport([p],{},1,weights).score,100);
 assert.equal(T.scoreReport([p],{},1).score,55);
 const repo=new C.Repository(C.seedWorkspace(seed));
 const baseline=T.buildIntelligence(repo,5),custom=T.buildIntelligence(repo,5,weights);
 assert.deepEqual(custom.reportCounts,baseline.reportCounts);
 assert.deepEqual(T.exportIntelligence(custom).weights,weights);
 assert.deepEqual(custom.reports.map(r=>r.decision),baseline.reports.map(r=>r.decision));
});
test('distinct campaign overlap excludes deferred, conflicted and invalid findings; no false sharing via multi-campaign source',()=>{
 const v=buildCombined(fixture());
 assert.equal(v.findings.length,3);
 assert.equal(v.shared.length,1);
 assert.equal(v.shared[0].id,'T1078');
 assert.equal(v.shared[0].campaignCount,2);
 assert.equal(v.shared[0].reviewedCampaignCount,1);
 assert.equal(v.techniques.find(t=>t.id==='T1059.001').campaignCount,1);
 assert.equal(v.techniques.find(t=>t.id==='T1059').campaignCount,1);
 assert.equal(v.actions.length,1);
 assert.equal(v.actions[0].evidenceIds.length,3);
 assert.deepEqual(v.missing,[]);
});
test('reviewed-only view and selected campaign scope retain evidence integrity',()=>{
 const v=buildCombined(fixture(),null,false);
 assert.equal(v.findings.length,2);assert.equal(v.shared.length,0);assert.deepEqual(v.missing,['Campaign B']);
 const selected=buildCombined(fixture(),['b']);
 assert.equal(selected.findings.length,1);assert.equal(selected.campaigns.length,1);
 assert.equal(buildCombined(fixture(),[]).reports.length,0);
 assert.throws(()=>synthesisMessages(synthesisPayload(selected)));
});
test('AI prompt carries actual evidence and validates citation IDs; markdown export contains evidence and caveats',()=>{
 const v=buildCombined(fixture()),p=synthesisPayload(v);
 assert.equal(p.shared.length,1);assert.equal(synthesisMessages(p).length,2);
 const draft={overview:'Preliminary combined assessment.',insights:[{text:'Common mapping',evidence_ids:['E1','E3']}],actions:[{text:'Review defenses',evidence_ids:['E2']}],uncertainties:['No confirmed exposure.']};
 assert.deepEqual(validateSynthesis(draft,p),draft);
 assert.throws(()=>validateSynthesis({...draft,actions:[{text:'unsupported',evidence_ids:['E99']}]},p));
 assert.throws(()=>validateSynthesis({...draft,insights:[{text:'unsupported',evidence_ids:[]}]},p));
 const markdown=combinedMarkdown(v,draft);
 assert.match(markdown,/Common adversary techniques/);assert.match(markdown,/E1, E3/);assert.match(markdown,/not a risk score/);assert.match(markdown,/https:\/\/example.com\/a/);
});
test('starter workspace does not fabricate cross-campaign findings',()=>{
 const v=buildCombined(T.buildIntelligence(new C.Repository(C.seedWorkspace(seed))));
 assert.equal(v.findings.length,0);assert.equal(v.shared.length,0);assert.ok(v.campaigns.length>=2);
});
test('leadership screen renders evidence links and avoids fabricated overlap in empty state',()=>{
 const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const H={h:esc,head:(_,title,desc)=>esc(title)+' '+esc(desc),stats:()=>'',btn:(name,action)=>'<button data-action="'+esc(action)+'">'+esc(name)+'</button>',empty:(a,b)=>esc(a)+' '+esc(b),table:(_,rows)=>rows.join(''),badge:esc};
 const view=buildCombined(fixture());
 const output=combinedHtml(view,fixture().adversaries,{pending:false},H);
 assert.match(output,/data-combined-evidence="E1"/);assert.match(output,/Generate AI assessment/);assert.match(output,/T1078/);
 const empty=combinedHtml(buildCombined(fixture(),[]),fixture().adversaries,{pending:false},H);
 assert.match(empty,/No shared techniques established yet/);
});
