import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LocalAssistant, makeMessages, MODELS} from '../dist/assistant.js';

const seed = JSON.parse(await readFile(new URL('../dist/seed.json', import.meta.url), 'utf8'));
const baseline = seed.baseline[0];

test('AI context contains the selected frozen passage and profile, not another passage', () => {
  const [candidate, other] = baseline.candidates;
  const messages = makeMessages(baseline, [candidate.id], 'What is unknown?');
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /untrusted data/);
  assert.match(messages[1].content, /What is unknown\?/);
  assert.ok(messages[1].content.includes(candidate.quote));
  assert.ok(messages[1].content.includes(candidate.source_location));
  assert.ok(messages[1].content.includes('assumption'));
  assert.ok(!messages[1].content.includes(other.quote));
});

test('AI context rejects empty questions, unknown candidates and oversized inputs', () => {
  assert.throws(() => makeMessages(baseline, [baseline.candidates[0].id], '  '), /question/);
  assert.throws(() => makeMessages(baseline, ['not-in-case'], 'What happened?'), /not in this frozen case/);
  const large = structuredClone(baseline);
  large.candidates[0].quote = 'x'.repeat(10000);
  assert.throws(() => makeMessages(large, [large.candidates[0].id], 'What happened?'), /too long/);
});

test('local assistant streams an answer and reuses its model without saving judgments', async () => {
  let loads = 0, stopped = 0, request;
  const assistant = new LocalAssistant(async () => {
    loads++;
    return {worker:{terminate(){stopped++;}},engine:{chat:{completions:{async create(value){
      request=value;
      return (async function*(){yield {choices:[{delta:{content:'Evidence '}}]};yield {choices:[{delta:{content:'is limited.'}}]};})();
    }}}}};
  });
  const before=JSON.stringify(baseline), updates=[];
  const args={baseline,candidateIds:[baseline.candidates[0].id],question:'What is supported?',model:MODELS[0].id,onText:text=>updates.push(text)};
  assert.equal(await assistant.ask(args), 'Evidence is limited.');
  assert.deepEqual(updates, ['Evidence ', 'Evidence is limited.']);
  assert.equal(request.stream, true);
  assert.equal(JSON.stringify(baseline), before);
  await assistant.ask(args);
  assert.equal(loads,1);
  await assistant.ask({...args,model:MODELS[1].id});
  assert.equal(loads,2);
  assert.equal(stopped,1);
});

test('local assistant reports a failed load and can be retried', async () => {
  let attempts=0;
  const assistant=new LocalAssistant(async()=>{
    if(++attempts===1)throw 'Model unavailable';
    return {worker:{terminate(){}},engine:{chat:{completions:{async create(){return (async function*(){yield {choices:[{delta:{content:'Try again.'}}]};})();}}}}};
  });
  const args={baseline,candidateIds:[baseline.candidates[0].id],question:'Question?',model:MODELS[0].id};
  await assert.rejects(assistant.ask(args),error=>error instanceof Error && /Model unavailable/.test(error.message));
  assert.equal(await assistant.ask(args),'Try again.');
});


test('local assistant explains when the worker cannot find a compatible GPU', async () => {
  const assistant=new LocalAssistant(async()=>{throw 'Error: Unable to find a compatible GPU. More details.';});
  const args={baseline,candidateIds:[baseline.candidates[0].id],question:'Question?',model:MODELS[0].id};
  await assert.rejects(assistant.ask(args),/No compatible GPU was found.*WebGPU/);
});
