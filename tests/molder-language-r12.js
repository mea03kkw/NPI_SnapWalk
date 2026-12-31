#!/usr/bin/env node
'use strict';
const path=require('path');
const { chromium }=require('playwright');
const FILE='file:///'+path.resolve(__dirname,'..','public','index.html').replace(/\\/g,'/');
const CHROME_EXE='C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
(async()=>{
  const browser=await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  const p=await browser.newPage({ viewport:{width:1280,height:900} });
  p.on('dialog', async d=>{await d.accept();});
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(900);
  await p.evaluate(()=> setLanguage('en'));
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForSelector('#module-molder:not(.hidden)');
  await p.click('#mldNewBtn');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p.waitForTimeout(500);
  // a EN no CJK (excluding user text? Our audit has no user CJK, header empty)
  const enCjk = await p.evaluate(()=>{
    const el=document.getElementById('module-molder');
    const vals=[...el.querySelectorAll('input,textarea,select')].map(e=>e.value).join(' ');
    let txt=el.textContent.replaceAll(vals,'');
    const hits=txt.match(/[\u4e00-\u9fff]/g);
    return hits ? hits.slice(0,5).join(' ') : '';
  });
  if(!enCjk) ok('EN view no CJK'); else no('EN view no CJK', enCjk);
  // Type then toggle keeps text (EN -> zh -> EN)
  await p.fill('#mld-obs-A1','typing test keep');
  await p.fill('#mld-h-molder','Keep Name');
  await p.evaluate(()=> setLanguage('zh'));
  await p.waitForTimeout(500);
  const zhCjk = await p.evaluate(()=>{
    const el=document.getElementById('module-molder');
    const vals=[...el.querySelectorAll('input,textarea,select')].map(e=>e.value).join(' ');
    // Remove user values for English check below; for zh check ensure CJK present in UI labels
    return /[\u4e00-\u9fff]/.test(el.textContent);
  });
  if(zhCjk) ok('zh view has CJK UI'); else no('zh view has CJK UI');
  // zh no English except allowed (item IDs, Excel, Cpk, NPI SnapWalk): rough check checkpoint EN gone
  const zhEnglish = await p.evaluate(()=>{
    const cp=document.querySelector('#mld-item-A1 .mld-checkpoint').textContent;
    return /Presses/.test(cp) ? cp.slice(0,40) : '';
  });
  if(!zhEnglish) ok('zh checkpoint English gone'); else no('zh checkpoint English gone', zhEnglish);
  const kept1 = await p.inputValue('#mld-obs-A1');
  if(kept1==='typing test keep') ok('typing kept after zh toggle'); else no('typing kept after zh toggle', kept1);
  await p.evaluate(()=> setLanguage('en'));
  await p.waitForTimeout(500);
  const kept2 = await p.inputValue('#mld-obs-A1');
  if(kept2==='typing test keep') ok('typing kept after toggle back'); else no('typing kept after toggle back', kept2);
  const molderNameKept = await p.inputValue('#mld-h-molder');
  if(molderNameKept==='Keep Name') ok('header field kept'); else no('header field kept', molderNameKept);
  // b Answer row 4 segments one row at 320 and 360
  for(const w of [320,360]){
    const p2=await browser.newPage({ viewport:{width:w,height:800} });
    p2.on('dialog', async d=>{await d.accept();});
    await p2.goto(FILE,{waitUntil:'load'});
    await p2.waitForTimeout(800);
    await p2.click('#appMenuBtn'); await p2.waitForSelector('#appMenuOverlay:not(.hidden)'); await p2.click('#molderMenuItem');
    await p2.click('#mldNewBtn'); await p2.waitForSelector('#mldAuditPanel:not(.hidden)'); await p2.waitForTimeout(400);
    const row = await p2.evaluate(()=>{
      const row=document.querySelector('#mld-item-A1 .mld-responses');
      const btns=[...row.querySelectorAll('button')];
      const tops=btns.map(b=>Math.round(b.getBoundingClientRect().top));
      const h=btns.map(b=>Math.round(b.getBoundingClientRect().height));
      return { n:btns.length, tops, h, rowH:row.getBoundingClientRect().height };
    });
    if(row.n===4 && Math.max(...row.tops)-Math.min(...row.tops)<4 && row.h.every(v=>v>=44)) ok('answer 4-in-row h44 at '+w+' ('+row.h.join(',')+')'); else no('answer 4-in-row h44 at '+w, JSON.stringify(row));
    await p2.close();
  }
  // e Exactly one export button
  const countBtn = await p.evaluate(()=> document.querySelectorAll('#molderExportBtn').length + (document.getElementById('barExportBtn') ? 0 : 0));
  // bar is bottom bar, in-page 0
  const inPage = await p.evaluate(()=> document.querySelectorAll('#molderExportBtn').length);
  if(inPage===0) ok('exactly one export button (bottom bar only, in-page 0)'); else no('exactly one export button (in-page 0)', String(inPage));
  const labelEn = await p.evaluate(()=> document.querySelector('#barExportBtn .bar-label').textContent);
  if(labelEn.trim()==='Export Excel') ok('export label EN'); else no('export label EN',labelEn);
  await p.evaluate(()=> setLanguage('zh'));
  await p.waitForTimeout(400);
  const labelZh = await p.evaluate(()=> document.querySelector('#barExportBtn .bar-label').textContent);
  if(labelZh.trim()==='导出 Excel') ok('export label zh'); else no('export label zh',labelZh);
  await p.evaluate(()=> setLanguage('en'));
  await p.waitForTimeout(300);
  // double tap one download (click twice quickly while busy, expect 1 download event)
  // Use download wait with timeout, second click should be ignored (disabled during build)
  let downloads=0;
  p.on('download', ()=>{ downloads++; });
  const [dl] = await Promise.all([
    p.waitForEvent('download',{timeout:15000}).catch(()=>null),
    (async()=>{ await p.evaluate(()=>{ document.getElementById('barExportBtn').click(); document.getElementById('barExportBtn').click(); }); })()
  ]);
  await p.waitForTimeout(1000);
  if(dl && downloads===1) ok('double tap one download'); else no('double tap one download', 'dl='+(dl?'got':'none')+' count='+downloads);
  await p.close();
  await browser.close();
  console.log('\nMolder language R12: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
