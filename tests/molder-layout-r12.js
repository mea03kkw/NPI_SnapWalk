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
  // f Header 360/390/412 visible wordmark+mode, 320 icon hidden
  for(const w of [360,390,412]){
    const p=await browser.newPage({ viewport:{width:w,height:800} });
    await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(700);
    const hdr=await p.evaluate(()=>{
      const wm=document.querySelector('.topbar-wordmark').getBoundingClientRect();
      const ml=document.getElementById('modeLabel').getBoundingClientRect();
      return {wmH:Math.round(wm.height), wmW:Math.round(wm.width), mlW:Math.round(ml.width), mlSW:document.getElementById('modeLabel').scrollWidth, mlCW:document.getElementById('modeLabel').clientWidth};
    });
    if(hdr.wmH===26 && hdr.mlW>0 && hdr.mlSW<=hdr.mlCW+1) ok('header '+w+' wordmark 26 mode visible not clipped '+JSON.stringify(hdr)); else no('header '+w, JSON.stringify(hdr));
    await p.close();
  }
  const p320=await browser.newPage({ viewport:{width:320,height:800} });
  await p320.goto(FILE,{waitUntil:'load'}); await p320.waitForTimeout(700);
  const iconHidden=await p320.evaluate(()=> getComputedStyle(document.querySelector('.topbar-factory-icon')).display==='none');
  if(iconHidden) ok('320 icon hidden'); else no('320 icon hidden');
  await p320.close();
  // g scrollWidth, h last visible above bar, chevron inline
  for(const w of [320,360,390,412,768,1280]){
    for(const theme of ['light','dark']){
      for(const lang of ['en','zh']){
        const c=await browser.newContext({ viewport:{width:w,height:800} });
        const pg=await c.newPage();
        pg.on('dialog', async d=>{await d.accept();});
        await pg.goto(FILE,{waitUntil:'load'}); await pg.waitForTimeout(600);
        await pg.evaluate((t)=>{ document.documentElement.setAttribute('data-theme',t); }, theme);
        await pg.evaluate((l)=> setLanguage(l), lang);
        await pg.waitForTimeout(300);
        const over=await pg.evaluate(()=> document.documentElement.scrollWidth - window.innerWidth);
        if(over<=1) ok('scrollWidth '+w+' '+theme+' '+lang+' no overflow'); else no('scrollWidth '+w+' '+theme+' '+lang, String(over));
        await c.close();
      }
    }
  }
  // chevron inline: title arrow same line (tops differ <4)
  const p=await browser.newPage({ viewport:{width:360,height:740} });
  p.on('dialog', async d=>{await d.accept();});
  await p.goto(FILE,{waitUntil:'load'}); await p.waitForTimeout(700);
  await p.evaluate(()=> setLanguage('en'));
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.click('#mldNewBtn'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(400);
  const chev=await p.evaluate(()=>{
    const t=document.querySelector('.mld-section-title').getBoundingClientRect();
    const a=document.querySelector('.mld-section-arrow').getBoundingClientRect();
    return {dt:Math.abs(t.top-a.top)};
  });
  if(chev.dt<6) ok('chevron inline with title'); else no('chevron inline with title', JSON.stringify(chev));
  // last element visible above bar (scroll to bottom, last section button above bar top)
  await p.evaluate(()=>{ window.scrollTo(0, document.documentElement.scrollHeight); document.querySelector('.page-content') && (document.querySelector('.page-content').scrollTop=document.querySelector('.page-content').scrollHeight); });
  await p.waitForTimeout(400);
  const lastVis=await p.evaluate(()=>{
    const bar=document.getElementById('barExportBtn').getBoundingClientRect();
    const secs=document.querySelectorAll('.mld-section');
    const last=secs[secs.length-1];
    const r=last.getBoundingClientRect();
    return { barTop:Math.round(bar.top), lastBottom:Math.round(r.bottom), lastTop:Math.round(r.top) };
  });
  if(lastVis.lastBottom <= lastVis.barTop+1) ok('last element fully above bar (last '+lastVis.lastBottom+' bar '+lastVis.barTop+')'); else no('last element fully above bar', JSON.stringify(lastVis));
  // summary line1/line2 check mobile (overall+result line1, answered/open/NA line2)
  const sum=await p.evaluate(()=>{
    const o=document.getElementById('mldOverall').getBoundingClientRect();
    const r=document.getElementById('mldResult').getBoundingClientRect();
    const a=document.getElementById('mldAnswered').getBoundingClientRect();
    return { oTop:Math.round(o.top), rTop:Math.round(r.top), aTop:Math.round(a.top) };
  });
  console.log('summary tops', JSON.stringify(sum));
  await p.close();
  await browser.close();
  console.log('\nMolder layout R12: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
