import test from 'node:test';
import assert from 'node:assert/strict';
import {citedReports} from '../api/ai.js';
test('discovery uses only actual citations from trusted domains, deduplicates and caps results',()=>{
 const annotation=(url,title)=>({type:'url_citation',url,title});
 const output=[{type:'message',content:[{type:'output_text',text:'https://invented.example/report',annotations:[
  annotation('https://www.cisa.gov/advisory#x','CISA'),
  annotation('https://www.cisa.gov/advisory#y','duplicate'),
  annotation('https://cisa.gov.evil.example/report','fake'),
  annotation('https://user:pass@cisa.gov/report','credentials'),
  annotation('https://attack.mitre.org/groups/example/','MITRE'),
  annotation('https://www.microsoft.com/security/report','Microsoft'),
  annotation('https://www.fbi.gov/report','FBI')
 ]}]}];
 const sources=citedReports(output);
 assert.equal(sources.length,3);assert.deepEqual(sources.map(s=>s.publisher),['www.cisa.gov','attack.mitre.org','www.microsoft.com']);
 assert.equal(sources[0].url,'https://www.cisa.gov/advisory');
 assert.deepEqual(citedReports([{type:'message',content:[{text:'uncited url',annotations:[]}]}]),[]);
});
