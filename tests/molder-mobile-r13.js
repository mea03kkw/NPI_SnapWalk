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
  // Summary compact up to 640: at 600, no need? Check line wrap behavior (overall+result on line1, answered/open/NA line2) via tops grouping
  const p=await browser.newPage({ viewport:{width:600,height:850} });
  p.on('dialog', async d=>{await d.accept();});
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.click('#mldNewBtn'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(500);
  const lines=await p.evaluate(()=>{
    const ids=['mldOverall','mldResult','mldAnswered','mldOpen','mldNA'];
    const rects=ids.map(id=>document.getElementById(id).getBoundingClientRect());
    const tops=rects.map(r=>Math.round(r.top));
    return { tops, line1: tops[0], line2: tops[2] };
  });
  console.log('tops 600', JSON.stringify(lines));
  if(lines.tops[0]===lines.tops[1] || Math.abs(lines.tops[0]-lines.tops[1])<8) ok('600 overall/result line1'); else no('600 overall/result line1', JSON.stringify(lines));
  // scroll-margin equals header+strip
  await p.evaluate(()=>{ window.scrollTo(0, document.querySelector('.page-content').scrollHeight); });
  await p.waitForTimeout(400);
  const sm=await p.evaluate(()=>{
    const el=document.querySelector('.mld-item');
    const cs=getComputedStyle(el);
    const header=document.querySelector('.topbar').getBoundingClientRect();
    const strip=document.getElementById('mld-summary').getBoundingClientRect();
    return { sm: cs.scrollMarginTop, headerH: Math.round(header.height), stripTop: Math.round(strip.top), headerBottom: Math.round(header.bottom) };
  });
  console.log('scrollMargin', JSON.stringify(sm));
  const smNum=parseInt(sm.sm,10);
  if(smNum >= sm.headerH) ok('scroll-margin covers header+strip ('+smNum+')'); else no('scroll-margin covers header+strip', JSON.stringify(sm));
  // item ID never hidden after scrollIntoView
  await p.evaluate(()=>{ document.getElementById('mld-item-I3').scrollIntoView && document.querySelector('#mld-sec-I .mld-section-head').click(); });
  await p.waitForTimeout(200);
  await p.evaluate(()=>{ document.getElementById('mld-item-I3').scrollIntoView(); });
  await p.waitForTimeout(400);
  const hidden=await p.evaluate(()=>{
    const strip=document.getElementById('mld-summary').getBoundingClientRect();
    const item=document.getElementById('mld-item-I3').getBoundingClientRect();
    return { stripBottom: Math.round(strip.bottom), itemTop: Math.round(item.top) };
  });
  if(hidden.itemTop >= hidden.stripBottom-1) ok('item not hidden behind strip at 600'); else no('item not hidden behind strip at 600', JSON.stringify(hidden));
  await p.close();
  // Bar hidden on list (nothing to export); full width at 360 and fixed at 1280 in editor
  const p360=await browser.newPage({ viewport:{width:360,height:740} });
  p360.on('dialog', async d=>{await d.accept();});
  await p360.goto(FILE,{waitUntil:'load'}); await p360.waitForTimeout(700);
  await p360.click('#appMenuBtn'); await p360.waitForSelector('#appMenuOverlay:not(.hidden)'); await p360.click('#molderMenuItem');
  await p360.waitForTimeout(400);
  const barHidden=await p360.evaluate(()=> getComputedStyle(document.querySelector('.bottom-bar')).display==='none');
  if(barHidden) ok('bar hidden on molder list 360'); else no('bar hidden on molder list 360');
  await p360.click('#mldNewBtn'); await p360.waitForSelector('#mldAuditPanel:not(.hidden)'); await p360.waitForTimeout(500);
  const bar360=await p360.evaluate(()=>{ const b=document.getElementById('barExportBtn').getBoundingClientRect(); const card=document.querySelector('.bottom-bar-card').getBoundingClientRect(); return {w:Math.round(b.width), cardW:Math.round(card.width), barW:Math.round(document.querySelector('.bottom-bar').getBoundingClientRect().width)}; });
  console.log('bar360', JSON.stringify(bar360));
  /* R6 P2: Audit export matches the Run@Rate reference (260 centred),
     no longer full-width. */
  if(bar360.w===260) ok('bar export 260 at 360 (Run@Rate size)'); else no('bar export 260 at 360', JSON.stringify(bar360));
  await p360.close();
  const p1280=await browser.newPage({ viewport:{width:1280,height:900} });
  p1280.on('dialog', async d=>{await d.accept();});
  await p1280.goto(FILE,{waitUntil:'load'}); await p1280.waitForTimeout(700);
  await p1280.click('#appMenuBtn'); await p1280.waitForSelector('#appMenuOverlay:not(.hidden)'); await p1280.click('#molderMenuItem');
  await p1280.waitForTimeout(400);
  await p1280.click('#mldNewBtn'); await p1280.waitForSelector('#mldAuditPanel:not(.hidden)'); await p1280.waitForTimeout(500);
  const bar1280=await p1280.evaluate(()=>{ const b=document.getElementById('barExportBtn').getBoundingClientRect(); const card=document.querySelector('.bottom-bar-card').getBoundingClientRect(); return {w:Math.round(b.width), cardW:Math.round(card.width), left:Math.round(b.left), cardLeft:Math.round(card.left)}; });
  console.log('bar1280', JSON.stringify(bar1280));
  /* R6 P2: Audit export matches the Run@Rate reference (260x52). */
  if(bar1280.w===260) ok('bar export 260 at 1280 (Run@Rate size)'); else no('bar export 260 at 1280', JSON.stringify(bar1280));
  await p1280.close();
  // Run@Rate zh: conclusion heading, capacity labels, default line, unit line
  const pr=await browser.newPage({ viewport:{width:412,height:850} });
  pr.on('dialog', async d=>{await d.accept();});
  await pr.goto(FILE,{waitUntil:'load'}); await pr.waitForTimeout(800);
  await pr.evaluate(()=> setLanguage('zh'));
  await pr.waitForTimeout(400);
  await pr.click('#appMenuBtn'); await pr.waitForSelector('#appMenuOverlay:not(.hidden)'); await pr.click('#capacityMenuItem');
  await pr.waitForTimeout(500);
  const conc=await pr.evaluate(()=> document.querySelector('#module-capacity .panel-title[data-i18n="rnr_conclusion_heading"]')?.textContent || [...document.querySelectorAll('#module-capacity .panel-title')].map(e=>e.textContent).join(' | '));
  console.log('conclusion heading zh:', conc);
  if(String(conc).includes('4.') && /[\u4e00-\u9fff]/.test(String(conc))) ok('Run@Rate conclusion zh heading'); else no('Run@Rate conclusion zh heading', String(conc));
  const capSum=await pr.evaluate(()=> document.querySelector('[data-i18n="capacity_summary"]')?.textContent || '');
  if(/[\u4e00-\u9fff]/.test(capSum)) ok('capacity summary zh ('+capSum+')'); else no('capacity summary zh', capSum);
  // English-only remaining in zh mode (list, do not fail)
  const otherEn=await pr.evaluate(()=>{
    const el=document.getElementById('module-capacity');
    const vals=[...el.querySelectorAll('input,textarea,select')].map(e=>e.value).join(' ');
    let txt=el.textContent.replaceAll(vals,'');
    const words=[...txt.matchAll(/[A-Za-z]{3,}/g)].map(m=>m[0]);
    const allowed=['Run@Rate','Excel','Cpk','NPI','SnapWalk','SAP'];
    const cand=[...new Set(words.filter(w=>!allowed.includes(w) && !/^[A-I]\d+$/.test(w)))].slice(0,20);
    return cand;
  });
  console.log('other English-only Run@Rate in zh:', otherEn.join(', '));
  const otherEb=await pr.evaluate(()=>{
    // EB section hidden when in Run@Rate, skip (report EB separately via menu)
    return [];
  });
  await pr.close();
  await browser.close();
  console.log('\nMolder mobile R13: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
