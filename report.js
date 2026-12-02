/* Read-only report projection: never normalize, mutate or persist student records. */
window.ReportView=(()=>{
  const labels={interest:'흥미',strength:'강점 후보',value:'가치·선호',verb:'관심 행동·진로 방향',experience:'경험·다음 활동',summary:'학생의 정리'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pending=s=>/^(없다|없음|없어요|모르겠다|모르겠음|모르겠어요|잘 모르겠다|잘 모르겠어요|아직 모르겠다)[.!?\s]*$/.test(s.trim());
  function groups(s){
    const out={},waiting=[];
    for(let day=1;day<=30;day++){
      const c=s.clues?.[day];if(!c||!s.completed?.[day])continue;
      const text=String(c.text??'');if(!text.trim())continue;
      if(pending(text)){waiting.push({day,text});continue;}
      const cat=Object.hasOwn(labels,c.cat)?c.cat:'other';
      out[cat]??=[];const same=out[cat].find(x=>x.text.trim()===text.trim());
      if(same)same.days.push(day);else out[cat].push({text,days:[day]});
    }
    return {out,waiting};
  }
  function grouped(s,compact=false){
    const {out,waiting}=groups(s);
    const rows=Object.entries({...labels,other:'기타 기록'}).map(([cat,label])=>{
      const entries=out[cat]||[];
      if(cat==='other'&&!entries.length)return '';
      const content=entries.length?entries.map(x=>`<span class="report-clue">${esc(x.text)} <small class="report-evidence">DAY ${x.days.join(', ')}</small></span>`).join(compact?'<br>':''):'<span class="report-muted">아직 정리된 단서가 없습니다.</span>';
      return compact?`<span class="manual-category"><b>${label}</b><br>${content}</span>`:`<section class="report-category"><h3>${label}</h3>${content}</section>`;
    }).join(compact?'<br>':'');
    const exploration=waiting.length?waiting.map(x=>`DAY ${x.day}: ${esc(x.text)}`).join(' · '):'따로 표시할 기록이 없습니다.';
    return rows+(compact?`<br><span class="manual-category"><b>추가 탐색이 필요한 기록</b><br>${exploration}</span>`:`<section class="report-category"><h3>추가 탐색이 필요한 기록</h3><p class="report-original">${exploration}</p></section>`);
  }
  async function create(s,identity,missions,photoReader){
    const count=Object.values(s.completed||{}).filter(Boolean).length;
    let days='';
    for(let day=1;day<=30;day++){
      const a=s.answers?.[day],c=s.clues?.[day];
      if(!s.completed?.[day]&&!a&&!c)continue;
      let photo='';
      if(missions[day-1]?.photo){
        try{const b=await photoReader(day);if(b)photo=`<figure><img src="${await blobToDataURL(b)}" alt="DAY ${day} 활동 사진"><figcaption>DAY ${day} 활동 사진</figcaption></figure>`;}
        catch(e){photo='<p class="report-muted">사진을 불러오지 못했습니다. 원본 사진을 삭제하지 않았습니다. 다시 보고서를 만들어 주세요.</p>';}
      }
      const clue=a?.clue??c?.text??'';
      const extra=c?.text!=null&&String(c.text)!==String(clue)?`<p class="report-field-label">별도로 저장된 단서</p><p class="report-original">${esc(c.text)}</p>`:'';
      days+=`<article class="day-report"><h3>DAY ${day} · ${esc(missions[day-1]?.title||'활동 기록')}${s.completed?.[day]?'':' · 미완료 기록'}</h3><p class="report-field-label">내 기록</p><p class="report-original" data-day="${day}">${esc(a?.answer??'')}</p><p class="report-field-label">단서 한 줄</p><p class="report-original">${esc(clue)}</p>${extra}${photo}</article>`;
    }
    const personal=s.manualText?`<section class="rsection"><h2>내가 직접 정리한 한 문장</h2><p class="report-original">${esc(s.manualText)}</p></section>`:'';
    const final=s.answers?.[30]?.answer?`<section class="rsection"><h2>학생이 작성한 나 사용설명서 · DAY 30</h2><p class="report-original">${esc(s.answers[30].answer)}</p></section>`:'';
    return `<div class="report"><header><p class="report-kicker">CAREER CLUE 30</p><h1>진로단서 30 활동보고서</h1><p class="report-subtitle">나의 경험에서 발견한 단서</p></header><table class="meta-table"><tbody><tr><th>학교</th><td>${esc(identity.school)}</td><th>학번 / 이름</th><td>${esc(identity.no)} / ${esc(identity.name)}</td></tr><tr><th>시작일</th><td>${esc(s.startDate||'기록 없음')}</td><th>완료</th><td>${count} / 30일</td></tr><tr><th>최근 완료일</th><td>${esc(s.lastCompletedDate||'기록 없음')}</td><th>보고서 생성일</th><td>${esc(identity.date)}</td></tr></tbody></table><section class="rsection"><h2>기록에서 모은 단서</h2><p class="report-note">학생이 작성한 단서를 활동 범주별로 모았습니다. 같은 범주의 동일한 표현은 묶고 근거 DAY를 표시했습니다. 적성이나 직업을 판정한 결과가 아닙니다. 환경에 대한 기록은 가치·선호 항목에서 확인할 수 있습니다.</p>${grouped(s)}</section>${personal}${final}<section class="rsection report-days"><h2>DAY별 활동 기록 · 원문</h2><p class="report-note">답변과 단서를 원문 그대로 보존했습니다. 요약에 묶이거나 탐색 중으로 표시된 기록도 아래에서 확인할 수 있습니다.</p>${days||'<p>아직 작성된 활동 기록이 없습니다.</p>'}</section><section class="rsection report-notice"><h2>이용 안내</h2><p>학생 기기에 저장된 기록을 바탕으로 만든 보고서입니다. 보고서 생성은 기존 답변과 진행상황을 변경하지 않으며, 학교·학번·이름 및 활동내용을 운영자 서버로 전송하지 않습니다.</p></section></div>`;
  }
  return {groups,grouped,create};
})();
