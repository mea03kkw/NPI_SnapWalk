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
  // Inject Round 11 audit (v1) directly into localStorage via page context after load
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.evaluate(()=>{
    const answers={};
    // Minimal: A1 Yes bilingual, combined action
    answers['A1']={ response:'Yes 是', observations:'old obs', action:'old combined Fix, owner Jane, due 2026-12-20' };
    const rec={ id:'test-mig-1', name:'Mig', schemaVersion:1, checklistVersion:'generic v1.0',
      header:{ molder:'M', site:'S', program:'P', auditType:'Periodic re-audit 定期复审', auditors:'A', auditDate:'2026-12-17' },
      answers, targets:{}, targetOverall:0.8, modifiedAt:'2026-12-17T00:00:00.000Z' };
    // answers for all other items empty to satisfy load (migration fills owner/due/photos for present keys only; missing keys okay)
    const regKey = MOLDER_REGISTRY_KEY;
    const pfx = MOLDER_AUDIT_KEY_PREFIX;
    localStorage.setItem(pfx+'test-mig-1', JSON.stringify(rec));
    let reg={audits:[]};
    try{ reg=JSON.parse(localStorage.getItem(regKey)||'{"audits":[]}')||{audits:[]}; }catch(e){}
    if(!Array.isArray(reg.audits)) reg={audits:[]};
    reg.audits.push({id:'test-mig-1',name:'Mig',modifiedAt:rec.modifiedAt,checklistVersion:'generic v1.0',molder:'M'});
    localStorage.setItem(regKey, JSON.stringify(reg));
  });
  await p.reload();
  await p.waitForTimeout(800);
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForTimeout(500);
  await p.click('.mld-card .mld-btn-primary');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(500);
  const mig = await p.evaluate(()=> {
    const a=molderCurrent.answers['A1'];
    return { code:a.response, action:a.action, owner:a.owner, due:a.due, schema:molderCurrent.schemaVersion, auditType: molderCurrent.header.auditType };
  });
  console.log(JSON.stringify(mig));
  if(mig.code==='yes') ok('migration response to code yes'); else no('migration response to code yes', mig.code);
  if(mig.action==='old combined Fix, owner Jane, due 2026-12-20') ok('migration action unchanged'); else no('migration action unchanged', mig.action);
  if(mig.owner==='' && mig.due==='') ok('migration owner/due blank'); else no('migration owner/due blank', mig.owner+'/'+mig.due);
  if(mig.auditType==='periodic') ok('migration auditType code periodic'); else no('migration auditType code', mig.auditType);
  await browser.close();
  console.log('\nMolder migration R12: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
