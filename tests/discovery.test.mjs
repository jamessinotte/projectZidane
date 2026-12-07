import test from 'node:test';
import assert from 'node:assert/strict';
import {citedReports} from '../api/ai.js';
import {sameWebsite,readableDocument} from '../api/source.js';
import {extractMessages} from '../dist/ai-filter.js';
test('site search accepts citations only on the user supplied host, including www alias',()=>{
 const annotation=(url,title)=>({type:'url_citation',url,title});
 const output=[{type:'message',content:[{type:'output_text',text:'https://invented.example/report',annotations:[
  annotation('https://www.cisa.gov/advisory#x','CISA'),
  annotation('https://www.cisa.gov/advisory#y','duplicate'),
  annotation('https://cisa.gov.evil.example/report','fake'),
  annotation('https://user:pass@cisa.gov/report','credentials'),
  annotation('https://attack.mitre.org/groups/example/','MITRE'),
  annotation('https://cisa.gov/report2','CISA two'),
  annotation('https://sub.cisa.gov/report','subdomain excluded'),
  annotation('https://www.cisa.gov/report3','CISA three'),
  annotation('https://www.cisa.gov/report4','CISA four')
 ]}]}];
 const sources=citedReports(output,'https://cisa.gov');
 assert.equal(sources.length,3);
 assert.deepEqual(sources.map(s=>s.url),['https://www.cisa.gov/advisory','https://cisa.gov/report2','https://www.cisa.gov/report3']);
 assert.deepEqual(citedReports(output,'https://example.org'),[]);
 assert.deepEqual(citedReports([{type:'message',content:[{text:'uncited url',annotations:[]}]}],'https://cisa.gov'),[]);
 assert.throws(()=>citedReports(output,'http://127.0.0.1'));
});
test('scope rejects off-site redirects, lookalike hosts, credentials and unrelated subdomains',()=>{
 assert.equal(sameWebsite('https://www.example.org/article','https://example.org'),true);
 for(const u of ['https://example.org.evil.net','https://other.example.org','https://other.org','http://localhost','https://user:pass@example.org'])assert.equal(sameWebsite(u,'https://example.org'),false);
});
test('exact report reading can cover six sections; campaign is passed as extraction context',()=>{
 const doc=readableDocument('A useful defensive report paragraph. '.repeat(1600),'text/plain','https://example.org/report',6);
 assert.equal(doc.url,'https://example.org/report');assert.equal(doc.sections.length,6);assert.ok(doc.truncated);
 const m=extractMessages('A report describes a relevant defensive finding in the incident.','section 1','Example campaign');
 assert.equal(JSON.parse(m[1].content).campaign,'Example campaign');
});
