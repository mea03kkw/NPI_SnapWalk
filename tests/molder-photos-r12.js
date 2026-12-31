#!/usr/bin/env node
'use strict';
const fs=require('fs');
const path=require('path');
const { chromium }=require('playwright');
const FILE='file:///'+path.resolve(__dirname,'..','public','index.html').replace(/\\/g,'/');
const CHROME_EXE='C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
function makePNG(w,h){
  // Minimal 1x1 red PNG base64 (decodes to image that compressImage can handle via createImageBitmap fallback)
  const b64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
  return Buffer.from(b64,'base64');
}
(async()=>{
  const browser=await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  const p=await browser.newPage({ viewport:{width:360,height:740} });
  p.on('dialog', async d=>{await d.accept();});
  p.on('pageerror', e=>console.log('PAGEERR',e.message));
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.evaluate(()=> setLanguage('en'));
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.click('#mldNewBtn'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(400);
  // c Photos: add 1, reload, 5, reload, 20, reload, delete one, delete audit cleanup
  async function addPhotos(n){
    const files=[];
    for(let i=0;i<n;i++) files.push({ name:'p'+i+'.png', mimeType:'image/png', buffer: makePNG(10,10) });
    await p.locator('#mld-photo-input-A1').setInputFiles(files);
    await p.waitForTimeout(1500);
  }
  await addPhotos(1);
  let c1 = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c1===1) ok('photos 1 thumb'); else no('photos 1 thumb',String(c1));
  await p.reload();
  await p.waitForTimeout(900);
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForTimeout(500);
  await p.click('.mld-card .mld-btn-primary');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(1000);
  let c1b = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c1b===1) ok('photos 1 persist reload'); else no('photos 1 persist reload',String(c1b));
  await addPhotos(5);
  let c6 = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c6===6) ok('photos 6 total (1+5)'); else no('photos 6 total',String(c6));
  await p.reload(); await p.waitForTimeout(900);
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForTimeout(500);
  await p.click('.mld-card .mld-btn-primary'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(1000);
  let c6b = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c6b===6) ok('photos 6 persist'); else no('photos 6 persist',String(c6b));
  await addPhotos(14);
  let c20 = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c20===20) ok('photos 20 thumbs'); else no('photos 20 thumbs',String(c20));
  await p.reload(); await p.waitForTimeout(900);
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForTimeout(500);
  await p.click('.mld-card .mld-btn-primary'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(1000);
  let c20b = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c20b===20) ok('photos 20 persist'); else no('photos 20 persist',String(c20b));
  // Delete one
  await p.locator('#mld-photos-A1 .mld-thumb-del').first().click();
  await p.waitForTimeout(500);
  let c19 = await p.evaluate(()=> document.querySelectorAll('#mld-photos-A1 .mld-thumb-cell').length);
  if(c19===19) ok('photos delete one ->19'); else no('photos delete one',String(c19));
  // Action/Owner/Due persist separately
  await p.click('#mld-item-A1 .mld-responses button[data-code="no"]');
  await p.waitForTimeout(300);
  await p.fill('#mld-act-A1','Fix it');
  await p.fill('#mld-owner-A1','Joe');
  await p.fill('#mld-due-A1','2026-12-31');
  await p.waitForTimeout(700);
  await p.reload(); await p.waitForTimeout(900);
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForTimeout(500);
  await p.click('.mld-card .mld-btn-primary'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(1000);
  const act = await p.inputValue('#mld-act-A1').catch(()=>'(hidden)');
  const own = await p.inputValue('#mld-owner-A1').catch(()=>'(hidden)');
  const due = await p.inputValue('#mld-due-A1').catch(()=>'(hidden)');
  if(act==='Fix it' && own==='Joe' && due==='2026-12-31') ok('action/owner/due persist'); else no('action/owner/due persist', act+'/'+own+'/'+due);
  // Delete audit, confirm no photo records remain (IDB count 0 for that draft)
  const auditId = await p.evaluate(()=> molderCurrentId);
  await p.click('#mldBackBtn'); await p.waitForSelector('#mldListPanel:not(.hidden)');
  await p.locator('.mld-card .mld-btn-danger').first().click();
  await p.waitForTimeout(1000);
  const remaining = await p.evaluate(async (aid)=>{
    try{
      const photos = await getEbPhotosForDraft ? null : null;
      return 'skip';
    }catch(e){ return 'err:'+e.message; }
  }, auditId);
  // Direct IDB count via openChildDB/getEbPhotosForDraft if exposed, else check via getEbPhoto for old uid? Simpler: list audits 0 and check IDB via window indexedDB open
  const idbCount = await p.evaluate(async (aid)=>{
    return new Promise((resolve)=>{
      const req=indexedDB.open('npi-snapwalk');
      req.onsuccess=()=>{ try{
        const db=req.result;
        if(!db.objectStoreNames.contains('eb-photos')) { resolve(0); return; }
        var store=db.transaction('eb-photos','readonly').objectStore('eb-photos');
        var cntReq=store.count();
        cntReq.onsuccess=()=>resolve(cntReq.result);
        cntReq.onerror=()=>resolve(-1);
      }catch(e){ resolve(-2); } };
      req.onerror=()=>resolve(-1);
    });
  }, auditId);
  if(idbCount===0) ok('audit delete removes photos (IDB 0)'); else no('audit delete removes photos', String(idbCount));
  await p.close();
  await browser.close();
  console.log('\nMolder photos R12: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
