import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as C from '../dist/core.js';
import * as pdfLib from 'pdf-lib';
import {caseReportBlocks,createCasePdf,createCombinedPdf,combinedReportBlocks,casePdfName} from '../dist/case-pdf.js';
import {combinedExample} from '../dist/combined-example.js';
import {makeCombinedFile} from '../dist/report-sharing.js';
const seed=JSON.parse(await readFile(new URL('../dist/seed.json',import.meta.url),'utf8'));
const exported=JSON.parse(await readFile(new URL('./python-export.json',import.meta.url),'utf8'));
test('PDF exports contain original analyst and reviewer history and are valid paginated PDF bytes',async()=>{
 const repo=new C.Repository(C.emptyWorkspace());
 await C.importInterchange(repo,exported,'Recipient');
 const b=C.buildBundle(repo,exported.run.id,true);
 const blocks=caseReportBlocks(b),text=blocks.map(x=>x.text).join('\n');
 assert.ok(text.includes('Analyst: '+b.run.analyst));
 assert.match(text,/Evidence register and assessment/);
 assert.match(text,/Reviewer\(s\)/);
 for(const r of b.records)for(const v of r.review_history)assert.ok(text.includes(v.reviewer)&&text.includes(v.reason));
 for(const r of b.records)assert.ok(text.includes(r.candidate.quote));
 const bytes=await createCasePdf(b,pdfLib);
 assert.equal(Buffer.from(bytes).subarray(0,5).toString(),'%PDF-');
 assert.ok((await pdfLib.PDFDocument.load(bytes)).getPageCount()>1);
 assert.match(casePdfName(b),/\.pdf$/);
});
test('Draft PDF does not claim reviewer sign-off and combined PDF preserves illustrative scope',async()=>{
 const repo=new C.Repository(C.seedWorkspace(seed)),baseline=repo.list('baseline')[0].data;
 const run=C.createRun(repo,baseline.id,'Draft','Analyst A');
 const b=C.buildBundle(repo,run.id,true);
 const blocks=caseReportBlocks(b).map(x=>x.text).join('\n');
 assert.match(blocks,/No independent review recorded/);assert.match(blocks,/Draft/);assert.doesNotMatch(blocks,/Recorded review sign-off/);
 assert.ok((await pdfLib.PDFDocument.load(await createCasePdf(b,pdfLib))).getPageCount()>=1);
 const {view,draft}=combinedExample(),file=await makeCombinedFile(view,draft,null,{origin:'worked-example'});
 assert.match(combinedReportBlocks(file).map(x=>x.text).join('\n'),/Worked example/);
 assert.ok((await pdfLib.PDFDocument.load(await createCombinedPdf(file,pdfLib))).getPageCount()>=1);
});

test('Volt worked example uses actual report decisions and PDF builder without creating review records',async()=>{
 const {voltExampleBundle}=await import('../dist/volt-example.js');
 const {clientReport,clientReportMarkdown}=await import('../dist/report.js');
 const baseline=seed.baseline.find(b=>b.id==='starter-volt-slides'), before=JSON.stringify(baseline);
 const b=voltExampleBundle(baseline), report=clientReport(b);
 assert.equal(JSON.stringify(baseline),before);
 assert.equal(b.run.status,'complete');
 assert.equal(b.records.length,4);
 assert.deepEqual(b.counts,{defer:2,retain:2});
 assert.equal(report.questions.length,7);
 assert.equal(report.attackMappings.length,4);
 assert.equal(b.quality.reviewed_candidates,0);
 assert.match(report.title,/worked example/);
 assert.match(report.review,/No reviewer decisions/);
 assert.equal(C.mispReadiness(b).ready,true);
 for(const item of b.records){
  assert.equal(item.review_history.length,0);
  assert.deepEqual(item.effective_evaluation,C.evaluate(item.candidate,item.assessment,b.baseline.profile,b.baseline.ruleset,b.baseline.sources));
  assert.ok(item.assessment.solution_specifics&&item.assessment.intelligence_requirement);
  assert.ok(item.assessment.decision_reason&&item.assessment.unknowns);
 }
 const md=clientReportMarkdown(report), blocks=caseReportBlocks(b).map(x=>x.text).join('\n');
 assert.match(md,/Retained/);assert.match(md,/Deferred/);assert.match(md,/Specific steps/);
 assert.match(blocks,/READ-ONLY WORKED EXAMPLE/);assert.match(blocks,/No independent review recorded/);
 assert.doesNotMatch(blocks,/Recorded review sign-off/);
 assert.ok((await pdfLib.PDFDocument.load(await createCasePdf(b,pdfLib))).getPageCount()>1);
});
