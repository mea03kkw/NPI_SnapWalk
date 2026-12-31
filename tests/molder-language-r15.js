#!/usr/bin/env node
'use strict';
const path=require('path');
const { chromium }=require('playwright');
const FILE='file:///'+path.resolve(__dirname,'..','public','index.html').replace(/\\/g,'/');
const CHROME_EXE='C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
// Allowlist (words that may stay English in zh mode): IDs (A1, OP-15, EB1, PP, ESP32, v1.0,
// checklist metric acronyms OEE/CAPA/IPQC/MES/FIFO/CTQ/GR/FAI/QA/HS/REACH/QC/PM/SPC),
// units (pcs, yr, wks, wk, h, min, s, MB), Run@Rate, Excel, Cpk, NPI, SnapWalk, DPV.
const ALLOW=new Set(['EB','PP','ESP','RUN','RATE','EXCEL','CPK','NPI','SNAPWALK','DPV','PCS','YR','WKS','WK','H','MIN','MB','OP','V','OEE','CAPA','IPQC','MES','FIFO','CTQ','GR','FAI','QA','HS','REACH','QC','PM','SPC']);
async function scan(p, sel){
  return p.evaluate((s)=>{
    const root=document.querySelector(s);
    if(!root) return {words:[], text:''};
    const parts=[];
    function vis(e){ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0; }
    root.querySelectorAll('*').forEach(function(e){
      if(!vis(e)) return;
      if(e.tagName==='INPUT'||e.tagName==='TEXTAREA'){ if(e.placeholder) parts.push(e.placeholder); return; }
      if(e.tagName==='SELECT'){ [...e.options].forEach(function(o){ parts.push(o.textContent); }); return; }
      if(e.children.length===0){ parts.push(e.textContent||''); }
    });
    const text=parts.join(' | ');
    // input values are stored data: exclude (already not included except placeholders/options)
    const words=[...new Set([...text.matchAll(/[A-Za-z]+/g)].map(m=>m[0]))];
    return {words, text:text.slice(0,500)};
  }, sel);
}
(async()=>{
  const browser=await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  const p=await browser.newPage({ viewport:{width:1280,height:900} });
  p.on('dialog', async d=>{ await d.accept(); });
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.evaluate(()=> setLanguage('zh'));
  await p.waitForTimeout(500);
  // EB
  await p.waitForTimeout(400);
  const eb=await scan(p,'#module-eb');
  let bad=eb.words.filter(w=>w.length>=2 && !ALLOW.has(w.toUpperCase()));
  console.log('EB words:', eb.words.join(', '));
  console.log('EB bad:', bad.join(', ') || '(none)');
  if(bad.length===0) ok('zh EB no English (allowlist only)'); else no('zh EB no English', bad.join(','));
  // Run@Rate
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#capacityMenuItem');
  await p.waitForTimeout(600);
  const rr2=await scan(p,'#module-capacity');
  bad=rr2.words.filter(w=>w.length>=2 && !ALLOW.has(w.toUpperCase()));
  console.log('RunRate words:', rr2.words.join(', '));
  console.log('RunRate bad:', bad.join(', ') || '(none)');
  if(bad.length===0) ok('zh Run@Rate no English (allowlist only)'); else no('zh Run@Rate no English', bad.join(','));
  // Molder list + editor
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForTimeout(600);
  const ml=await scan(p,'#module-molder');
  bad=ml.words.filter(w=>w.length>=2 && !ALLOW.has(w.toUpperCase()));
  console.log('Molder list words:', ml.words.join(', '));
  console.log('Molder list bad:', bad.join(', ') || '(none)');
  if(bad.length===0) ok('zh Molder list no English (allowlist only)'); else no('zh Molder list no English', bad.join(','));
  await p.click('#mldNewBtn');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p.waitForTimeout(800);
  const me=await scan(p,'#module-molder');
  bad=me.words.filter(w=>w.length>=2 && !ALLOW.has(w.toUpperCase()));
  console.log('Molder editor words:', me.words.join(', '));
  console.log('Molder editor bad:', bad.join(', ') || '(none)');
  if(bad.length===0) ok('zh Molder editor no English (allowlist only)'); else no('zh Molder editor no English', bad.join(','));
  // new audit default name in zh
  const name=await p.evaluate(()=> molderCurrent && molderCurrent.name);
  if(/^新审核 \d{4}-\d{2}-\d{2}$/.test(name||'')) ok('zh new audit default name '+name); else no('zh new audit default name', String(name));
  await p.close();
  await browser.close();
  console.log('\nMolder language R15: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
