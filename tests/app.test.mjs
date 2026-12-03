import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {indexedDB} from 'fake-indexeddb';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const seed = JSON.parse(await readFile(new URL('../dist/seed.json', import.meta.url), 'utf8'));

async function waitFor(check) {
  for (let i=0;i<100;i++) {
    const value=check();
    if(value)return value;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw new Error('The page did not reach the expected state.');
}

test('browser workflow opens a run and explains unsupported local AI without changing the assessment', async () => {
  const dom = new JSDOM(html, {url:'https://zidane.example/', pretendToBeVisual:true});
  const {window} = dom;
  window.scrollTo=()=>{};
  window.confirm=()=>true;
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  for(const name of ['window','document','location','history','localStorage','FormData','Blob'])globalThis[name]=window[name];
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:window.navigator});
  Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
  globalThis.indexedDB=indexedDB;
  globalThis.fetch=async()=>({ok:true,json:async()=>structuredClone(seed)});
  globalThis.BroadcastChannel=undefined;
  await import('../dist/app.js');
  await waitFor(()=>document.querySelector('[data-action="new-run"]'));
  document.querySelector('[data-action="new-run"]').click();
  const create=await waitFor(()=>document.querySelector('form[data-form="new-run"]'));
  create.querySelector('[name="name"]').value='Test analysis';
  create.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  const panel=await waitFor(()=>document.querySelector('.assistant-panel'));
  assert.match(panel.textContent,/Ask AI about the evidence/);
  assert.match(panel.textContent,/Runs on your device/);
  const form=panel.querySelector('form[data-form="assistant"]');
  form.querySelector('[name="assistant-question"]').value='What remains unknown?';
  form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await waitFor(()=>document.querySelector('.toast.error'));
  assert.match(document.querySelector('.toast.error').textContent,/WebGPU/);
  assert.match(document.querySelector('#assistant-status').textContent,/could not be completed/);
  assert.match(document.querySelector('.progress-area').textContent,/0 \/ 2 assessed/);
  dom.window.close();
});
