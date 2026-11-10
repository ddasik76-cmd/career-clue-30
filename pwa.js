let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;document.getElementById('install-app').textContent='앱 설치하기';});
document.getElementById('install-app').onclick=async()=>{
  if(installPrompt){await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;return;}
  const d=dialog('진로단서30 설치 안내');
  paragraph(d,'기록을 먼저 백업한 뒤 설치해 주세요. 설치 후 완료 일수와 답변이 같은지 확인하세요. 앱 설치가 기기 간 동기화나 외부 백업을 대신하지는 않습니다.');
  paragraph(d,'Chrome·Edge: 브라우저 메뉴에서 앱 설치 또는 이 사이트를 앱으로 설치를 선택하세요. iPhone·iPad: Safari 공유 메뉴 → 홈 화면에 추가를 선택하세요. 기기와 브라우저 버전에 따라 메뉴가 다를 수 있습니다.');
  paragraph(d,'설치한 뒤에는 앱 아이콘으로 실행하세요. 앱과 웹페이지를 함께 열어도 같은 저장 환경에서는 한 창에서만 작성합니다.');
  action(d,'현재 기록 백업',downloadBackup);
  if(navigator.storage?.persist)action(d,'기기 저장 보호 요청',async()=>{const granted=await navigator.storage.persist();paragraph(d,granted?'브라우저가 지속 저장을 허용했습니다. 직접 삭제에 대비한 외부 백업은 여전히 필요합니다.':'이 브라우저에서는 지속 저장을 허용하지 않았습니다. 정기적으로 백업해 주세요.');});
};
if('launchQueue' in window)window.launchQueue.setConsumer(()=>window.focus());
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
    function showUpdate(){
      if(!reg.waiting)return;
      const b=document.getElementById('update-app');b.hidden=false;
      b.onclick=async()=>{
        try{await preserveDraft();}catch(e){statusMessage('초안을 보관하지 못했습니다. 입력을 먼저 내려받아 주세요.',true);return;}
        const d=dialog('새 버전 준비 완료');
        paragraph(d,'작성 중인 화면을 강제로 새로고침하지 않습니다. 기록 저장 또는 백업을 마친 뒤 진로단서30 앱과 브라우저 탭을 모두 닫았다가 다시 열면 새 버전이 적용됩니다.');
        action(d,'현재 기록 백업',downloadBackup);
        action(d,'현재 입력 내려받기',()=>saveBlob(collectDraft(),'career-clue30-draft.json'));
      };
    }
    function watchInstalling(){reg.installing?.addEventListener('statechange',()=>setTimeout(showUpdate,0));}
    showUpdate();watchInstalling();reg.addEventListener('updatefound',watchInstalling);
  }).catch(()=>statusMessage('오프라인 준비를 완료하지 못했습니다. 온라인에서 다시 실행해 주세요. 기록 저장 기능은 별도로 작동합니다.',true));
}
