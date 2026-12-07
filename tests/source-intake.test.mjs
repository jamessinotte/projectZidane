import test from 'node:test';
import assert from 'node:assert/strict';
import {publicIPv4,validateSourceUrl,readableDocument} from '../api/source.js';
import {parseExtractedPassages} from '../dist/ai-filter.js';
test('only public addresses and anonymous standard-port URLs are accepted',()=>{
 for(const ip of ['127.0.0.1','169.254.169.254','10.0.0.1','192.168.1.2','172.16.0.1','100.64.1.1','::1','198.18.1.1','224.0.0.1'])assert.equal(publicIPv4(ip),false);
 assert.equal(publicIPv4('8.8.8.8'),true);
 for(const url of ['file:///etc/passwd','http://127.0.0.1','http://example.org:8080','https://user:password@example.org','http://service.internal'])assert.throws(()=>validateSourceUrl(url));
 assert.equal(validateSourceUrl('https://example.org/report#summary').href,'https://example.org/report');
});
test('website extraction removes scripts and navigation; quotes must match retrieved text',()=>{
 const doc=readableDocument('<title>Example &amp; Report</title><nav>Navigation</nav><main><p>Researchers documented suspicious login activity in the report and recommended account reviews.</p><script>bad()</script></main>','text/html','https://example.org/report');
 assert.equal(doc.title,'Example & Report');assert.equal(doc.sections.length,1);
 const source=doc.sections[0].text;assert.ok(source.includes('Researchers documented'));assert.ok(!source.includes('bad()'));
 const parsed=parseExtractedPassages(JSON.stringify({passages:[{title:'Account review',quote:'Researchers documented suspicious login activity',observation:'The report documented suspicious login activity.'},{title:'Fabricated',quote:'This sentence is not in the source',observation:'Invented.'}]}),source,'section 1');
 assert.equal(parsed.passages.length,1);
});
test('long websites are bounded and partial coverage is disclosed',()=>{
 const doc=readableDocument('A useful long report paragraph. '.repeat(1000),'text/plain','https://example.org/report');
 assert.equal(doc.sections.length,3);assert.ok(doc.truncated);assert.ok(doc.sections.every(s=>s.text.length<=5000));
});
