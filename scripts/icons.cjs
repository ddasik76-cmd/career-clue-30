const {chromium}=require('@playwright/test');
const fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,channel:process.env.PW_CHANNEL||'msedge'});const page=await browser.newPage();
for(const size of [192,512]){await page.setViewportSize({width:size,height:size});await page.setContent('<style>body{margin:0}svg{width:100vw;height:100vh}</style>'+fs.readFileSync('icons/icon.svg','utf8'));await page.screenshot({path:`icons/icon-${size}.png`});}
await browser.close();})().catch(e=>{console.error(e);process.exit(1);});
