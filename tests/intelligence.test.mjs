import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as C from '../dist/core.js';
import * as T from '../dist/intelligence.js';
import {makeMessages} from '../dist/assistant.js';

const seed=JSON.parse(readFileSync(new URL('../dist/seed.json',import.meta.url),'utf8'));
const retained={analyst:'A',updated:'2026-12-04',decision:'retain',validRetain:true,reviewed:true,supported:true,relevance:'strongly analogous',confidence:'high',actionable:true};
test('canonical report URLs remove tracking and fragments without merging meaningful query variants',()=>{
 assert.equal(T.sourceKey({url:'https://example.com/r?utm_source=a#section'}),T.sourceKey({url:'https://example.com/r'}));
 assert.notEqual(T.sourceKey({url:'https://example.com/r?id=1'}),T.sourceKey({url:'https://example.com/r?id=2'}));
});
test('reviewed decisions and evidence gates govern disposition',()=>{
 assert.equal(T.classifyPassage([retained]).decision,'retain');
 assert.equal(T.classifyPassage([{...retained,validRetain:false}]).decision,'defer');
 assert.equal(T.classifyPassage([retained,{...retained,analyst:'B',decision:'exclude'}]).decision,'defer');
 assert.equal(T.classifyPassage([{...retained,decision:'exclude',reviewed:false}]).decision,'exclude');
 const excluded=T.classifyPassage([{...retained,decision:'exclude'}]);
 assert.equal(T.classifyReport([excluded],'partial').decision,'defer');
 assert.equal(T.classifyReport([excluded],'complete').decision,'exclude');
 assert.equal(T.classifyReport([T.classifyPassage([retained])],'partial').decision,'retain');
});
test('source grades use actual Admiralty taxonomy and unknown defaults',()=>{
 assert.deepEqual(T.sourceGrades({source_reliability:'wrong',information_credibility:'wrong'}),{reliability:'f',credibility:'6'});
 assert.deepEqual(T.sourceTags({source_reliability:'b',information_credibility:'2'}),['admiralty-scale:source-reliability="b"','admiralty-scale:information-credibility="2"']);
});
test('volume capped and does not change disposition',()=>{
 assert.equal(T.scoreReport([],{source_reliability:'a',information_credibility:'1'},999).points.volume,10);
 assert.equal(T.scoreReport([T.classifyPassage([{...retained,relevance:'directly relevant'}])],{source_reliability:'a',information_credibility:'1'},3).score,100);
 assert.equal(T.classifyReport([],'complete').decision,'defer');
});
test('real starter workspace: no fabricated reviewed decisions and adjustable review capacity',()=>{
 const repo=new C.Repository(C.seedWorkspace(seed));
 const first=T.buildIntelligence(repo,1),second=T.buildIntelligence(repo,10);
 assert.equal(first.reports.length,2);
 assert.deepEqual(first.reportCounts,{retain:0,defer:2,exclude:0});
 assert.equal(first.queue.length,1);assert.equal(first.overflow.length,1);
 assert.deepEqual(first.reportCounts,second.reportCounts);
 assert.equal(T.exportIntelligence(second).reports.length,2);
});
test('duplicate URLs, repeated passages, and publishers do not multiply volume; shared labels link reports',()=>{
 const a={id:'a',title:'A',url:'https://example.com/a',publisher:'Publisher 1',coverage:'partial'};
 const duplicate={...a,id:'duplicate',url:a.url+'?utm_source=copy#ref'};
 const b={id:'b',title:'B',url:'https://example.com/b',publisher:'Publisher 2',coverage:'partial'};
 const candidate=(id,source_id,quote)=>({id,source_id,quote,campaign:'Example',title:id});
 const data={source:[a,duplicate,b],candidate:[candidate('p','a','same evidence'),candidate('q','duplicate','same evidence'),candidate('r','b','different evidence')],baseline:[],run:[]};
 const repo={list:k=>data[k].map(d=>({id:d.id,data:d,updated_at:'2026-12-04'}))};
 const v=T.buildIntelligence(repo,1);
 assert.equal(v.reports.length,2);assert.equal(v.reports.find(x=>x.source.id==='a').passages.length,1);
 assert.equal(v.adversaries[0].publisherCount,2);assert.equal(v.adversaries[0].reportCount,2);assert.equal(v.links.length,1);
 assert.equal(v.reports[0].points.volume,5);assert.equal(v.reportCounts.defer,2);
});
test('AI prompt carries frozen rules, not invented source grades, and fits both starter cases',()=>{
 for(const b of seed.baseline){
   const m=makeMessages(b,b.candidates.map(c=>c.id),T.AI_TRIAGE_RULES);
   assert.match(m[1].content,/enabled_rules/);assert.match(m[1].content,/source_reliability/);
   assert.match(m[1].content,/draft, not a saved decision/);
 }
});

test('review capacity reserves a deferred slot without modifying disposition',()=>{
 const rows=[{key:'r1',decision:'retain',score:90},{key:'r2',decision:'retain',score:80},{key:'d1',decision:'defer',score:85},{key:'d2',decision:'defer',score:60},{key:'x',decision:'exclude',score:100}].map(r=>({...r,needsReview:true,publisherCount:1}));
 assert.deepEqual(T.prioritizeReview(rows,2),{queue:['r1','d1'],overflow:['r2','d2']});
 assert.deepEqual(T.prioritizeReview(rows,1).queue,['r1']);
 assert.deepEqual(T.prioritizeReview(rows,10).queue,['r1','d1','r2','d2']);
});
test('shared company tags distinguish documented scenario context from assumptions and omit absent entries',()=>{
 const profile={assets:[{id:'supplier',name:'Supplier',status:'confirmed'},{id:'remote',name:'Remote',status:'assumption'},{id:'absent',name:'Absent',status:'absent'}]};
 assert.deepEqual(C.zidaneProfileContext(profile,{profile_asset_ids:['supplier','remote','absent','unknown']}).map(x=>x.tag),['zidane:confirmed-context="supplier"','zidane:conditional-context="remote"']);
});
