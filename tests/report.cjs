const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const serve=require('./server.cjs');
function fixture(n){const s={started:n>0,version:1,startDate:n?'2026-09-01':null,lastCompletedDate:n?'2026-11-30':null,completed:{},answers:{},clues:{},manualText:'학생이 직접 정리한 문장\n두 번째 줄 <원문>',badges:[]};
for(let d=1;d<=n;d++){s.completed[d]=true;const clue=d===3?'없다':d===4?'부족함이 없다':d===5?'모르겠다':d===6?'달리기.':'달리기';s.answers[d]={answer:`DAY ${d}의 원문\n줄바꿈과 <태그> & 따옴표를 보존합니다.`,clue,updatedAt:'2026-11-30T00:00:00.000Z'};s.clues[d]={cat:d<8?'interest':d<15?'strength':d<19?'value':d<25?'verb':d<30?'experience':'summary',phase:'원래 범주',text:clue};}
if(n>=27)s.answers[27].answer='긴 답변 시작\n'+('긴 원문을 페이지 경계에서 빠짐없이 보존합니다. '.repeat(16)+'\n').repeat(30)+'긴 답변 마지막 문장';
if(n===30)s.answers[30].answer='내가 직접 쓴 최종 정리입니다.\n내 표현 그대로 보존됩니다.';
return s;}
(async()=>{fs.mkdirSync('test-results',{recursive:true});
const {server,url}=await serve(),browser=await chromium.launch({headless:true,channel:process.env.PW_CHANNEL||'msedge'});
try{for(const n of [0,3,14,27,30]){
 const context=await browser.newContext({serviceWorkers:'block'}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(s=>{if(location.protocol==='http:'&&!localStorage.getItem('careerClue30_v1'))localStorage.setItem('careerClue30_v1',JSON.stringify(s));},fixture(n));
 await p.goto(url);await p.waitForFunction(()=>window.safety?.ready&&safety.editing);
 if(n>=27)await p.evaluate(async()=>{const canvas=document.createElement('canvas');canvas.width=600;canvas.height=900;const c=canvas.getContext('2d');c.fillStyle='#65a99b';c.fillRect(0,0,600,900);c.fillStyle='#17324d';c.font='36px sans-serif';c.fillText('PHOTO 25',120,400);const b=await new Promise(r=>canvas.toBlob(r));await setPhoto(25,b);});
 const snapshot=()=>p.evaluate(async()=>JSON.stringify({state,legacy:localStorage.getItem(KEY),current:await RecordStore.read('current','record'),history:await RecordStore.list('history'),drafts:await RecordStore.list('drafts'),original:await RecordStore.read('meta','legacyOriginal'),photo:await getPhoto(25).then(async b=>b?Array.from(new Uint8Array(await b.arrayBuffer())):null)}));
 const before=await snapshot();
 await p.evaluate(async()=>{closeModal('firstModal');document.getElementById('reportSchool').value='시험학교';document.getElementById('reportNo').value='0000';document.getElementById('reportName').value='가상 학생';await makeReport();});
 assert.equal(await snapshot(),before,`${n} days data changed`);
 assert.equal(await p.locator('#reportPreviewContent [data-day]').count(),n);
 for(let d=1;d<=n;d++)assert.equal(await p.locator(`#reportPreviewContent [data-day="${d}"]`).textContent(),fixture(n).answers[d].answer);
 if(n>=14){
 const summary=await p.locator('#reportPreviewContent .rsection').first().textContent();assert.ok(summary.includes('DAY 1, 2, 7'));assert.ok(summary.includes('부족함이 없다'));assert.ok(summary.includes('DAY 3: 없다'));assert.ok(summary.includes('DAY 5: 모르겠다'));
 }
 await p.pdf({path:`test-results/report-${n}.pdf`,format:'A4',printBackground:true,preferCSSPageSize:true});
 assert.equal(await snapshot(),before);assert.deepEqual(errors,[]);
 if(n===30){await p.setViewportSize({width:390,height:844});await p.screenshot({path:'test-results/report-mobile.png'});}
 console.log(`PASS ${n} days: report/PDF preserve state, database, history, drafts, dates, original and photos; original answers exact`);
 await context.close();
 }
 // Preserve a pre-update sample from the tagged production source, in the ignored test directory.
 const old=execFileSync('git',['show','report-before-20261202:index.html'],{encoding:'utf8'}).replace('<head>','<head><base href="../">');fs.writeFileSync('test-results/report-before.html',old);
 const ctx=await browser.newContext({serviceWorkers:'block'});await ctx.addInitScript(s=>{if(location.protocol==='http:')localStorage.setItem('careerClue30_v1',JSON.stringify(s));},fixture(3));
 const p=await ctx.newPage();await p.goto(url+'test-results/report-before.html');await p.waitForFunction(()=>window.safety?.ready);
 await p.evaluate(async()=>{document.getElementById('reportSchool').value='시험학교';document.getElementById('reportNo').value='0000';document.getElementById('reportName').value='가상 학생';await makeReport();});
 await p.pdf({path:'test-results/report-before.pdf',format:'A4',printBackground:true});await ctx.close();
 console.log('PASS pre-update report sample preserved');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
