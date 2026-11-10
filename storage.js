/* All record changes and their recovery copies commit in one IndexedDB transaction. */
window.RecordStore = (() => {
  const DB = 'careerClue30Records_v2';
  let opened;
  const copy = v => JSON.parse(JSON.stringify(v));
  function open() {
    if (opened) return opened;
    opened = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        for (const name of ['current','history','meta','drafts']) r.result.createObjectStore(name);
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; resolve(r.result); };
      r.onerror = () => { opened = null; reject(r.error); };
      r.onblocked = () => { opened = null; reject(Error('다른 창을 닫고 다시 열어 주세요.')); };
    });
    return opened;
  }
  async function read(store, key) {
    const db = await open();
    return new Promise((resolve,reject) => {
      const r = db.transaction(store).objectStore(store).get(key);
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
  }
  async function list(store) {
    const db = await open();
    return new Promise((resolve,reject) => {
      const r = db.transaction(store).objectStore(store).getAll();
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
  }
  async function initialize(raw, normalize, empty) {
    const existing = await read('current','record');
    if (existing) return existing;
    const state = raw === null ? empty() : normalize(JSON.parse(raw));
    const db = await open();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(['current','history','meta'],'readwrite');
      let record;
      const current = tx.objectStore('current'), r = current.get('record');
      r.onsuccess = () => {
        if(r.result) { record=r.result; return; }
        record={revision:1,state:copy(state),savedAt:new Date().toISOString(),reason:'기존 기록 이전'};
        current.put(record,'record'); tx.objectStore('history').put(record,1);
        tx.objectStore('meta').put(raw,'legacyOriginal');
        tx.objectStore('meta').put(raw,'legacyObserved');
      };
      tx.oncomplete = () => resolve(record);
      tx.onabort = () => reject(tx.error || Error('기록 이전을 완료하지 못했습니다. 원본은 유지됩니다.'));
      tx.onerror = () => {};
    });
  }
  async function commit(expected, state, reason, authorized) {
    const db = await open();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(['current','history'],'readwrite');
      let record, error;
      const s=tx.objectStore('current'), r=s.get('record');
      r.onsuccess=()=>{
        if(!authorized() || r.result?.revision!==expected) {
          error=Error('다른 창에서 기록이 변경됐습니다. 입력은 유지됩니다. 최신 기록을 확인한 뒤 다시 저장해 주세요.');
          tx.abort(); return;
        }
        record={revision:expected+1,state:copy(state),savedAt:new Date().toISOString(),reason};
        s.put(record,'record'); tx.objectStore('history').put(record,record.revision);
        const all=tx.objectStore('history').getAll();
        all.onsuccess=()=>{
          const rows=all.result.sort((a,b)=>b.revision-a.revision), keep=new Set(rows.slice(0,20).map(x=>x.revision)), dates=new Set();
          for(const row of rows) {
            const date=row.savedAt.slice(0,10);
            if(!dates.has(date) && dates.size<35) { dates.add(date); keep.add(row.revision); }
          }
          for(const row of rows) if(!keep.has(row.revision)) tx.objectStore('history').delete(row.revision);
        };
      };
      tx.oncomplete=()=>resolve(record);
      tx.onabort=()=>reject(error || tx.error || Error('저장에 실패했습니다. 입력을 내려받아 보관해 주세요.'));
      tx.onerror=()=>{};
    });
  }
  async function put(store,key,value) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(copy(value),key);
      if(store==='drafts'){
        const all=tx.objectStore(store).getAll();
        all.onsuccess=()=>{for(const row of all.result.sort((a,b)=>b.savedAt.localeCompare(a.savedAt)).slice(20))tx.objectStore(store).delete(row.id);};
      }
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>{};
    });
  }
  async function erase(expected, empty, authorized) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['current','history','meta','drafts'],'readwrite'); let record,error;
      const s=tx.objectStore('current'),r=s.get('record');
      r.onsuccess=()=>{
        if(!authorized()||r.result?.revision!==expected){error=Error('기록이 변경되었습니다. 다시 확인해 주세요.');tx.abort();return;}
        for(const name of ['history','meta','drafts'])tx.objectStore(name).clear();
        record={revision:expected+1,state:empty(),savedAt:new Date().toISOString(),reason:'전체 삭제'};
        s.put(record,'record');tx.objectStore('meta').put(null,'legacyObserved');
      };
      tx.oncomplete=()=>resolve(record);tx.onabort=()=>reject(error||tx.error);tx.onerror=()=>{};
    });
  }
  return {read,list,initialize,commit,put,erase,copy};
})();
