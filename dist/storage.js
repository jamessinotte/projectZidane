/* One transactional IndexedDB record keeps workspace saves atomic across tabs. */
export class StaleWorkspaceError extends Error {}
export function openStorage(indexedDBProvider = globalThis.indexedDB) {
  return new Promise((resolve, reject) => {
    if (!indexedDBProvider) { reject(new Error('This browser does not allow persistent local storage.')); return; }
    const request = indexedDBProvider.open('zidane-cti-browser', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onerror = () => reject(request.error ?? new Error('Browser storage could not be opened.'));
    request.onblocked = () => reject(new Error('Close older Zidane tabs, then reload to open browser storage.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve({
        persistent: true,
        load() { return new Promise((done, fail) => { const transaction=db.transaction('workspace','readonly'), r=transaction.objectStore('workspace').get('current'); r.onsuccess=()=>done(r.result??null); r.onerror=()=>fail(r.error); }); },
        save(workspace, expectedRevision) {
          return new Promise((done, fail) => {
            const transaction=db.transaction('workspace','readwrite'), store=transaction.objectStore('workspace'), request=store.get('current'); let next, conflict;
            request.onsuccess=()=>{
              const current=request.result?.revision??0;
              if (current!==expectedRevision) { conflict=new StaleWorkspaceError('Another tab saved changes. Reload the saved workspace before trying again. Your unsaved form is still on this page.'); transaction.abort(); return; }
              next={revision:current+1,workspace}; store.put(next,'current');
            };
            transaction.oncomplete=()=>done(next);
            transaction.onabort=()=>fail(conflict??transaction.error??new Error('Workspace save was interrupted. Previous saved data is unchanged.'));
            transaction.onerror=()=>{};
          });
        },
        close(){db.close();},
      });
    };
  });
}
export function memoryStorage() {
  let state=null;
  return {persistent:false, async load(){return state?structuredClone(state):null;}, async save(workspace,expected){if((state?.revision??0)!==expected)throw new StaleWorkspaceError('The workspace changed. Reload before saving.');state={revision:expected+1,workspace:structuredClone(workspace)};return structuredClone(state);},close(){}};
}
