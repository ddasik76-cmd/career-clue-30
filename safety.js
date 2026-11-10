/* Safe UI adapter. Existing mission/report presentation is retained. */
const safety = window.safety = { ready:false, editing:false, transferring:false, revision:0, record:null, pending:null, tab:crypto.randomUUID(), release:null };
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('career-clue-30-v2') : null;
const statusEl=document.getElementById('save-status'), detailEl=document.getElementById('save-detail');
const takeEl=document.getElementById('takeover');
let draftTimer, draftDirty=false;
function statusMessage(message, error=false) {
  detailEl.textContent=message;document.getElementById('save-panel').dataset.error=String(error);
}
function refreshStatus() {
  const n=completedCount();
  statusEl.textContent=safety.ready ? `${n} / 30일 저장됨 · ${safety.editing?'이 창에서 작성 중':'읽기 전용'}${safety.record?.savedAt?' · '+new Date(safety.record.savedAt).toLocaleString('ko-KR'):''}` : '기록 확인 중';
  takeEl.hidden=!safety.ready || safety.editing;
}
function acceptRecord(record, redraw=true) {
  state=normalizeState(record.state);safety.revision=record.revision;safety.record=record;
  storageProblem=null;
  if(redraw) render();refreshStatus();
}
function writable() {return safety.ready && safety.editing && !safety.transferring;}
function requireWriter() {
  if(!writable()){statusMessage('다른 창에서 작성 중이거나 기록을 확인 중입니다. 이 창에서 이어하기를 눌러 주세요.',true);return false;}
  if(safety.pending){statusMessage('저장 중입니다. 잠시 기다려 주세요.');return false;}
  return true;
}
function saveBlob(value, name) {
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'}));
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportState(s, label='backup') {
  saveBlob({app:'career-clue-30',version:2,exportedAt:new Date().toISOString(),state:s},`career-clue30-${label}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
}
function collectDraft() {
  const missionOpen=document.getElementById('missionModal').classList.contains('open');
  const answer=missionOpen?document.getElementById('answerText'):null, clue=missionOpen?document.getElementById('clueText'):null, manual=document.getElementById('manualText');
  return {id:safety.tab,day:missionOpen?editingDay:null,answer:answer?.value,clue:clue?.value,manualText:manual?.value,savedAt:new Date().toISOString(),revision:safety.revision};
}
async function preserveDraft() {
  if(!draftDirty||!safety.editing)return;
  const draft=safety.draft||collectDraft();
  await RecordStore.put('drafts',safety.tab,draft);
}
document.addEventListener('input',e=>{
  if(!['answerText','clueText','manualText'].includes(e.target.id)||!safety.editing)return;
  draftDirty=true;safety.draft=collectDraft();clearTimeout(draftTimer);
  draftTimer=setTimeout(()=>preserveDraft().catch(()=>statusMessage('초안 보관에 실패했습니다. 창을 닫기 전에 입력을 내려받아 주세요.',true)),400);
});
// Block every old inline mutator in read-only windows, including photo actions.
document.addEventListener('click',e=>{
  const b=e.target.closest('[onclick],label[for="photoInput"],#startBtn');if(!b)return;
  if(/saveMission|saveManual|resetAll|deletePhoto|backupInput/.test(b.getAttribute('onclick')||'')||b.id==='startBtn'||b.htmlFor==='photoInput') {
    if(!writable()){e.preventDefault();e.stopImmediatePropagation();requireWriter();}
  }
},true);
const oldOpenMission=openMission;
openMission=function(day,edit){oldOpenMission(day,edit);if(!writable())document.querySelectorAll('#missionBody input,#missionBody textarea,#missionBody button[onclick^="saveMission"]').forEach(x=>x.disabled=true);};
const oldRender=render;
render=function(){oldRender();const manual=document.getElementById('manualText');if(manual)manual.readOnly=!writable();};
// Synchronous legacy entry points must never write the old key again.
saveState=function(){throw Error('안전한 저장 경로를 사용해야 합니다.');};
async function mutate(reason, change) {
  if(!requireWriter())return false;
  const next=RecordStore.copy(state);
  try {change(next);} catch(e){statusMessage(e.message,true);return false;}
  safety.pending=RecordStore.commit(safety.revision,next,reason,()=>writable());
  try {
    const record=await safety.pending;acceptRecord(record,false);updateTop();
    statusMessage('이 기기에 안전하게 저장했습니다.');channel?.postMessage({type:'changed'});
    return true;
  } catch(e) {
    statusMessage(`저장하지 못했습니다. ${e.message} 입력은 화면에 남아 있습니다. ‘기록 복구’에서 현재 입력을 내려받을 수 있어요.`,true);
    try{await preserveDraft();const latest=await RecordStore.read('current','record');if(latest)acceptRecord(latest,false);}catch(_){}
    return false;
  } finally {safety.pending=null;}
}
saveMission=async function(day,edit){
  if(!requireWriter())return;
  const a=document.getElementById('answerText').value.trim(),c=document.getElementById('clueText').value.trim();
  if(!a||!c){toast('내 기록과 단서 한 줄을 모두 적어주세요');return;}
  if(edit?!state.completed[day]:day!==nextDay()||!canDoNewDay()){toast('완료한 DAY를 수정하거나 다음 DAY부터 이어가 주세요');return;}
  const ok=await mutate(`DAY ${day} ${edit?'수정':'완료'}`,s=>{
    s.answers[day]={answer:a,clue:c,updatedAt:new Date().toISOString()};
    s.clues[day]={cat:MISSIONS[day-1].cat,phase:MISSIONS[day-1].phase,text:c};
    if(!edit){s.completed[day]=true;s.lastCompletedDate=todayKey();}
    s.badges=[[5,'첫 단서 발견'],[10,'나 관찰자'],[15,'강점 발견자'],[20,'진로 탐험가'],[25,'경험 탐험가'],[30,'나 사용설명서']].filter(([n])=>Object.keys(s.completed).length>=n).map(([n,t])=>({n,t}));
  });
  if(ok){draftDirty=false;closeModal('missionModal');render();toast(`DAY ${day} 기록을 저장했어요`);}
};
saveManual=async function(){const value=document.getElementById('manualText').value.trim();if(await mutate('한 문장 수정',s=>{s.manualText=value;})){draftDirty=false;toast('한 문장을 저장했어요');}};
document.getElementById('startBtn').addEventListener('click',async()=>{
  if(await mutate('시작',s=>{s.started=true;s.startDate=s.startDate||todayKey();})){closeModal('firstModal');render();}
});
downloadBackup=function(){exportState(state);};
downloadRawRecord=async function(){
  try{const raw=await RecordStore.read('meta','legacyOriginal');if(raw!=null)saveBlob(raw,'career-clue30-original.json');else {const old=localStorage.getItem(KEY);if(old!==null)saveBlob(old,'career-clue30-original.json');else exportState(state);}}
  catch(e){statusMessage(e.message,true);}
};
function mergeRecords(current,incoming,replaceConflicts=false) {
  const out=RecordStore.copy(current);let added=0,conflicts=0;
  for(let d=1;d<=30;d++) {
    const a=incoming.answers[d],c=incoming.clues[d];
    if(!a&&!incoming.completed[d]&&!c)continue;
    const exists=out.answers[d]||out.completed[d]||out.clues[d];
    const different=exists && (JSON.stringify(out.answers[d])!==JSON.stringify(a)||JSON.stringify(out.clues[d])!==JSON.stringify(c));
    if(different)conflicts++;
    if(!exists || replaceConflicts){if(a)out.answers[d]=a;if(c)out.clues[d]=c;if(!exists)added++;}
    if(incoming.completed[d])out.completed[d]=true;
  }
  if(!out.manualText || replaceConflicts)out.manualText=incoming.manualText || out.manualText;
  out.started=out.started||incoming.started;out.startDate=out.startDate||incoming.startDate;
  out.lastCompletedDate=[out.lastCompletedDate,incoming.lastCompletedDate].filter(Boolean).sort().at(-1)||null;
  out.badges=[[5,'첫 단서 발견'],[10,'나 관찰자'],[15,'강점 발견자'],[20,'진로 탐험가'],[25,'경험 탐험가'],[30,'나 사용설명서']].filter(([n])=>Object.keys(out.completed).length>=n).map(([n,t])=>({n,t}));
  return {state:out,added,conflicts};
}
function parseBackup(data) {
  if(data.app && data.app!=='career-clue-30')throw Error('다른 앱의 백업입니다.');
  const s=data.state||data;
  if(data.version && ![1,2].includes(data.version))throw Error('이 앱에서 지원하지 않는 백업 버전입니다.');
  if(!s || !s.answers || !s.completed || !s.clues)throw Error('답변과 진행정보가 들어 있는 백업을 선택해 주세요.');
  for(const [day,done] of Object.entries(s.completed))if(done===true&&(!s.answers[day]||!s.clues[day]))throw Error(`DAY ${day}의 답변이나 단서가 없습니다. 원본을 보존한 채 확인해 주세요.`);
  return normalizeState(s);
}
function dialog(title) {
  document.querySelector('.recovery-dialog')?.remove();
  const d=document.createElement('dialog');d.className='recovery-dialog';
  const h=document.createElement('h2');h.textContent=title;d.append(h);
  const close=document.createElement('button');close.textContent='닫기';close.onclick=()=>d.close();d.append(close);
  document.body.append(d);d.showModal();return d;
}
function paragraph(parent,text){const p=document.createElement('p');p.textContent=text;parent.append(p);return p;}
function action(parent,text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);return b;}
function reviewImport(incoming,label) {
  if(!requireWriter())return;
  const preview=mergeRecords(state,incoming), d=dialog('기록 비교 후 복원');
  paragraph(d,`현재 ${completedCount()}일 · 복원 자료 ${Object.keys(incoming.completed).length}일 · 추가 가능한 기록 ${preview.added}개 · 내용이 다른 일차 ${preview.conflicts}개`);
  paragraph(d,'기본 복원은 현재 답변을 유지하고 없는 일차만 추가합니다. 다른 답변으로 바꿀 때도 현재 기록은 자동 복구 이력에 남습니다.');
  const pre=document.createElement('pre');pre.textContent=Object.entries(incoming.answers).map(([day,a])=>`DAY ${day}\n현재: ${state.answers[day]?.answer||'(없음)'}\n복원: ${a.answer}\n현재 단서: ${state.answers[day]?.clue||''}\n복원 단서: ${a.clue}`).join('\n\n');d.append(pre);
  const expected=safety.revision;
  async function apply(replace){
    if(expected!==safety.revision){statusMessage('비교 중 기록이 변경되었습니다. 다시 비교해 주세요.',true);d.close();return;}
    if(replace&&!confirm('내용이 겹치는 일차를 복원 자료의 내용으로 바꿀까요? 복원 자료에 없는 일차는 유지됩니다.'))return;
    if(await mutate(label,s=>Object.assign(s,mergeRecords(s,incoming,replace).state))){d.close();render();toast('기록을 안전하게 합쳤어요');}
  }
  action(d,'현재 답변 유지 · 빠진 기록 추가',()=>apply(false));
  action(d,'겹치는 답변도 복원 자료로 변경',()=>apply(true));
}
importBackup=async function(e){
  const file=e.target.files?.[0];e.target.value='';if(!file||!requireWriter())return;
  try{reviewImport(parseBackup(JSON.parse(await file.text())),'백업 복원');}catch(err){statusMessage(`백업을 읽지 못했습니다. ${err.message} 기존 기록은 유지됩니다.`,true);}
};
async function showHistory(){
  const d=dialog('기록 복구와 백업');
  paragraph(d,'최근 저장 20개와 최근 기록일 35일의 마지막 저장본을 보관합니다. 업데이트 이전에 사라진 기록은 별도 백업이나 열린 예전 창에서 찾아야 합니다. 사진은 복구본에 포함되지 않습니다.');
  action(d,'현재 기록 내려받기',()=>exportState(state));
  action(d,'현재 입력 내려받기',()=>saveBlob({app:'career-clue-30-draft',draft:draftDirty?safety.draft||collectDraft():collectDraft()},'career-clue30-unsaved-draft.json'));
  action(d,'이전 버전 원본 내려받기',downloadRawRecord);
  try{
    const legacy=localStorage.getItem(KEY);
    if(legacy){action(d,'이전 버전 기록 비교',()=>{try{reviewImport(parseBackup(JSON.parse(legacy)),'이전 버전 기록 복원');}catch(e){statusMessage(e.message,true);}});}
    const drafts=(await RecordStore.list('drafts')).sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
    for(const draft of drafts.filter(x=>x.answer||x.clue||x.manualText).slice(0,20)) {
      const row=document.createElement('section');row.className='recovery-row';d.append(row);
      paragraph(row,`미저장 입력 보관본 · ${new Date(draft.savedAt).toLocaleString('ko-KR')} · DAY ${draft.day||'—'}`);
      const pre=document.createElement('pre');pre.textContent=[draft.answer,draft.clue,draft.manualText].filter(Boolean).join('\n');row.append(pre);
      action(row,'입력 내려받기',()=>saveBlob(draft,'career-clue30-draft.json'));
      action(row,'입력 화면에 가져오기',()=>{
        if(!requireWriter())return;
        if(draftDirty&&!confirm('현재 입력 대신 보관된 초안을 표시할까요? 현재 입력은 먼저 내려받아 보관해 주세요.'))return;
        d.close();
        if(draft.day){if(!state.completed[draft.day] && (draft.day!==nextDay()||!canDoNewDay())){statusMessage('해당 DAY를 아직 열 수 없습니다. 입력 내려받기로 보관해 주세요.');return;}
          openMission(draft.day,!!state.completed[draft.day]);document.getElementById('answerText').value=draft.answer||'';document.getElementById('clueText').value=draft.clue||'';
        }else{setTab('records');document.getElementById('manualText').value=draft.manualText||'';}
        draftDirty=true;safety.draft=collectDraft();
      });
    }
    for(const record of (await RecordStore.list('history')).sort((a,b)=>b.revision-a.revision)) {
      const row=document.createElement('section');row.className='recovery-row';d.append(row);
      paragraph(row,`${new Date(record.savedAt).toLocaleString('ko-KR')} · ${Object.keys(record.state.completed).length}일 · ${record.reason}`);
      action(row,'내려받기',()=>exportState(record.state,'recovery'));
      action(row,'비교 후 복원',()=>reviewImport(normalizeState(record.state),'자동 이력 복원'));
    }
  }catch(e){paragraph(d,'복구 목록을 읽지 못했습니다. '+e.message);}
}
document.getElementById('recovery-open').onclick=showHistory;
async function acquireEditor(){
  if(safety.editing)return true;
  if(!navigator.locks){statusMessage('이 브라우저는 안전한 한 창 작성을 지원하지 않습니다. 최신 Chrome·Edge·Safari 등으로 열어 주세요. 백업은 내려받을 수 있습니다.',true);return false;}
  return new Promise(resolve=>{
    navigator.locks.request('career-clue-30-editor-v2',{ifAvailable:true},async lock=>{
      if(!lock){refreshStatus();resolve(false);return;}
      try{
        const record=await RecordStore.read('current','record');
        const held=new Promise(r=>{safety.release=r;});
        safety.editing=true;safety.transferring=false;acceptRecord(record);statusMessage('이 창에서만 작성할 수 있습니다. 다른 창은 읽기 전용으로 보호됩니다.');
        if(!state.started)openModal('firstModal');
        resolve(true);await held;
      }catch(e){statusMessage(e.message,true);resolve(false);}
      finally{safety.editing=false;safety.release=null;refreshStatus();}
    }).catch(e=>{statusMessage(e.message,true);resolve(false);});
  });
}
async function yieldEditor(){
  if(!safety.editing||safety.transferring)return;
  // Prevent new writes; wait for any already-started transaction before handoff.
  const pending=safety.pending;
  if(pending){try{await pending;}catch(_){}await Promise.resolve();}
  safety.transferring=true;
  try{await preserveDraft();}catch(e){safety.transferring=false;statusMessage('초안을 보관하지 못해 창 전환을 중단했습니다. 현재 입력을 내려받은 뒤 다시 시도해 주세요.',true);return;}
  closeModal('missionModal');closeModal('firstModal');safety.editing=false;
  const release=safety.release;release?.();refreshStatus();
  statusMessage('다른 창으로 작성 권한을 넘겼습니다. 미저장 입력은 기록 복구에서 확인할 수 있어요.');
  setTimeout(()=>channel?.postMessage({type:'released'}),0);
}
let wantsEditor=false;
takeEl.onclick=async()=>{
  if(await acquireEditor())return;
  wantsEditor=true;channel?.postMessage({type:'request-editor'});
  statusMessage('다른 창에 전환을 요청했습니다. 응답이 없으면 기존 창을 확인·종료한 뒤 다시 눌러 주세요.');
  setTimeout(async()=>{if(wantsEditor){wantsEditor=false;await acquireEditor();}},1500);
};
if(channel)channel.onmessage=async e=>{
  if(e.data?.type==='request-editor')await yieldEditor();
  if(e.data?.type==='released'&&wantsEditor){wantsEditor=false;await acquireEditor();}
  if(e.data?.type==='changed'&&!safety.editing){try{acceptRecord(await RecordStore.read('current','record'));}catch(_){} }
};
const photoSet=setPhoto,photoRemove=removePhoto;
setPhoto=async function(day,blob){if(!requireWriter())throw Error('다른 창에서 작성 중입니다.');return photoSet(day,blob);};
removePhoto=async function(day){if(!requireWriter())throw Error('다른 창에서 작성 중입니다.');return photoRemove(day);};
resetAll=async function(){
  if(!requireWriter())return;
  if(!confirm('기록·자동 복구 이력·초안·사진·이전 버전 원본을 모두 영구 삭제할까요? 먼저 기록 백업을 내려받으세요.'))return;
  try{
    draftDirty=false;clearTimeout(draftTimer);
    safety.pending=(async()=>{await clearPhotos();localStorage.removeItem(KEY);return RecordStore.erase(safety.revision,defaultState,()=>writable());})();
    acceptRecord(await safety.pending);channel?.postMessage({type:'changed'});openModal('firstModal');statusMessage('이 기기의 기록과 복구 이력을 삭제했습니다.');
  }catch(e){statusMessage('삭제를 완료하지 못했습니다. '+e.message,true);}finally{safety.pending=null;}
};
window.addEventListener('beforeunload',e=>{if(draftDirty||safety.pending){e.preventDefault();e.returnValue='';}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)preserveDraft().catch(()=>{});});
window.addEventListener('pageshow',async e=>{if(e.persisted){safety.editing=false;safety.release?.();await acquireEditor();}});
window.addEventListener('storage',e=>{
  if(e.key===KEY)statusMessage('이전 버전의 창에서 기록 변경이 감지됐습니다. 새 기록은 보호됐습니다. 예전 창을 닫기 전에 백업을 내려받고 기록 복구에서 비교해 주세요.',true);
});
async function bootSafeApp(){
  try{
    let record=await RecordStore.read('current','record');
    if(!record){const raw=localStorage.getItem(KEY);record=await RecordStore.initialize(raw,parseBackup,defaultState);}
    safety.ready=true;acceptRecord(record);document.body.classList.add('records-ready');
    await acquireEditor();
    try{
      const raw=localStorage.getItem(KEY), observed=await RecordStore.read('meta','legacyObserved');
      if(raw!==null && raw!==observed)statusMessage('이전 버전의 기록이 변경되어 있습니다. 새 기록은 유지했습니다. 기록 복구에서 이전 버전 기록을 비교해 주세요.',true);
    }catch(e){statusMessage('새 기록을 불러왔습니다. 이전 버전 저장공간에는 접근할 수 없어 비교를 생략했습니다.');}
  }catch(e){
    safety.ready=false;document.body.classList.add('records-ready');storageProblem=e;showRecovery(e);statusMessage('기록을 읽지 못했습니다. 기존 기록은 유지됩니다. 원본을 내려받아 보관해 주세요. '+e.message,true);
  }
}
bootSafeApp();
