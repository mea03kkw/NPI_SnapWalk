#!/usr/bin/env node
'use strict';
/**
 * Molder summary strip test (Playwright, file://).
 * Desktop collapsed one line, second click closes.
 * Mobile collapsed at most 2 lines height <=90, no item behind strip.
 */
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
async function openMolder(p){
  await p.click('#appMenuBtn');
  await p.waitForSelector('#appMenuOverlay:not(.hidden)');
  await p.click('#molderMenuItem');
  await p.waitForSelector('#module-molder:not(.hidden)');
  await p.click('#mldNewBtn');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p.waitForTimeout(500);
}
(async()=>{
  const browser=await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  // Desktop
  const p=await browser.newPage({ viewport:{width:1280,height:900} });
  p.on('dialog', async d=>{await d.accept();});
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(900);
  await openMolder(p);
  const tops = await p.evaluate(()=> ['mldOverall','mldResult','mldAnswered','mldOpen','mldNA'].map(id=> document.getElementById(id).getBoundingClientRect().top));
  const oneLine = Math.max(...tops)-Math.min(...tops) < 15;
  if(oneLine) ok('desktop collapsed one line ('+tops.map(t=>Math.round(t)).join(',')+')'); else no('desktop collapsed one line',tops.join(','));
  const detHidden = await p.evaluate(()=> getComputedStyle(document.getElementById('mldDetails')).display==='none');
  if(detHidden) ok('desktop details hidden collapsed'); else no('desktop details hidden collapsed');
  await p.click('#mldToggle');
  await p.waitForTimeout(300);
  const detShown = await p.evaluate(()=> getComputedStyle(document.getElementById('mldDetails')).display!=='none');
  if(detShown) ok('desktop second state shows details'); else no('desktop second state shows details');
  await p.click('#mldToggle');
  await p.waitForTimeout(300);
  const detHidden2 = await p.evaluate(()=> getComputedStyle(document.getElementById('mldDetails')).display==='none');
  if(detHidden2) ok('desktop second click closes details'); else no('desktop second click closes details');
  await p.evaluate(()=>{ document.querySelector('#mld-sec-I .mld-section-head') && document.querySelector('#mld-sec-I .mld-section-head').click(); });
  await p.waitForTimeout(200);
  await p.evaluate(()=>{ document.getElementById('mld-item-I3') && document.getElementById('mld-item-I3').scrollIntoView(); });
  await p.waitForTimeout(400);
  const stripTop = await p.evaluate(()=>{ const s=document.getElementById('mld-summary').getBoundingClientRect(); const h=document.querySelector('.topbar').getBoundingClientRect(); return {s:s.top,h:h.bottom}; });
  if(Math.abs(stripTop.s - stripTop.h) <= 1) ok('desktop sticky equals header when scrolled (top '+stripTop.s+' header '+stripTop.h+')'); else no('desktop sticky equals header when scrolled',JSON.stringify(stripTop));
  const gapCheck = await p.evaluate(()=>{
    const h=document.querySelector('.topbar').getBoundingClientRect();
    const s=document.getElementById('mld-summary').getBoundingClientRect();
    const gapTop=h.bottom, gapBottom=s.top;
    const elems=[...document.querySelectorAll('#mldBody .mld-field, #mldBody .mld-item')].filter(el=>el.getBoundingClientRect().height>0);
    const visibleInGap = elems.some(el=>{ const r=el.getBoundingClientRect(); return r.top < gapBottom && r.bottom > gapTop && (gapBottom-gapTop) > 0; });
    return { gap: gapBottom-gapTop, visibleInGap };
  });
  if(gapCheck.gap <= 1 && !gapCheck.visibleInGap) ok('desktop no gap and nothing scrolled visible in gap (gap '+gapCheck.gap+')'); else no('desktop no gap and nothing visible', JSON.stringify(gapCheck));
  await p.close();
  // Mobile 360
  const p2=await browser.newPage({ viewport:{width:360,height:740} });
  p2.on('dialog', async d=>{await d.accept();});
  await p2.goto(FILE,{waitUntil:'load'});
  await p2.waitForTimeout(900);
  await openMolder(p2);
  const collapsed = await p2.evaluate(()=>{
    const s=document.getElementById('mld-summary').getBoundingClientRect();
    const els=['mldOverall','mldResult','mldAnswered'].map(id=>{ const r=document.getElementById(id).getBoundingClientRect(); return {id, top:r.top, bottom:r.bottom, w:r.width}; });
    const openHidden = getComputedStyle(document.getElementById('mldOpen')).display==='none';
    const naHidden = getComputedStyle(document.getElementById('mldNA')).display==='none';
    return { h:s.height, els, openHidden, naHidden, expanded: document.getElementById('mld-summary').classList.contains('expanded') };
  });
  console.log(JSON.stringify(collapsed));
  if(collapsed.h<=90) ok('mobile collapsed height '+Math.round(collapsed.h)+' <=90'); else no('mobile collapsed height '+Math.round(collapsed.h)+' <=90');
  function countLines(els){ const bands=[]; for(const e of els){ let found=false; for(const b of bands){ if(e.top < b.bottom && e.bottom > b.top){ b.top=Math.min(b.top,e.top); b.bottom=Math.max(b.bottom,e.bottom); found=true; break; } } if(!found) bands.push({top:e.top,bottom:e.bottom}); } return bands.length; }
  const lines = countLines(collapsed.els);
  if(lines<=2) ok('mobile collapsed at most 2 lines ('+lines+')'); else no('mobile collapsed at most 2 lines', lines);
  if(!collapsed.openHidden && !collapsed.naHidden) ok('mobile NA/open visible in line2 collapsed'); else no('mobile NA/open visible in line2 collapsed', JSON.stringify(collapsed));
  const noteHidden = await p2.evaluate(()=> {
    const note=document.querySelector('.mld-result-note');
    const r=note.getBoundingClientRect();
    return r.height===0 || r.width===0 || getComputedStyle(note.closest('.mld-summary-sub')).display==='none';
  });
  if(noteHidden) ok('mobile note in expanded'); else no('mobile note in expanded');
  // Expand shows NA/open/note
  await p2.click('#mldToggle');
  await p2.waitForTimeout(300);
  const expanded = await p2.evaluate(()=>{
    const s=document.getElementById('mld-summary');
    return { expanded: s.classList.contains('expanded'), openDisp: getComputedStyle(document.getElementById('mldOpen')).display, noteDisp: getComputedStyle(document.querySelector('.mld-result-note')).display };
  });
  if(expanded.expanded && expanded.openDisp!=='none') ok('mobile expanded shows NA/open'); else no('mobile expanded shows NA/open', JSON.stringify(expanded));
  await p2.click('#mldToggle');
  await p2.waitForTimeout(200);
  // No item hidden behind strip when scrolling to item
  await p2.evaluate(()=>{ document.getElementById('mld-item-A1').scrollIntoView(); });
  await p2.waitForTimeout(400);
  const behind = await p2.evaluate(()=>{
    const strip=document.getElementById('mld-summary').getBoundingClientRect();
    const item=document.getElementById('mld-item-A1').getBoundingClientRect();
    return { stripBottom: strip.bottom, itemTop: item.top };
  });
  if(behind.itemTop >= behind.stripBottom-1) ok('no item behind strip (item '+Math.round(behind.itemTop)+' >= strip bottom '+Math.round(behind.stripBottom)+')'); else no('no item behind strip', JSON.stringify(behind));
  // Sticky offset after tab gone: strip top equals header bottom (no gap)
  const off = await p2.evaluate(()=>{ const s=document.getElementById('mld-summary').getBoundingClientRect(); const h=document.querySelector('.topbar').getBoundingClientRect(); return {s:s.top,h:h.bottom}; });
  if(Math.abs(off.s - off.h) <= 1) ok('mobile sticky equals header (top '+off.s+' header '+off.h+')'); else no('mobile sticky equals header', JSON.stringify(off));
  // Export disabled on list screen with visible reason, enabled in audit
  const exportStates = await p2.evaluate(()=>{
    const bar=document.getElementById('barExportBtn');
    return { listDisabled: bar.disabled, listTitle: bar.title, listAria: bar.getAttribute('aria-disabled') };
  });
  // p2 is in audit (openMolder opened audit), so back to list to test disabled
  await p2.click('#mldBackBtn');
  await p2.waitForTimeout(400);
  const listState = await p2.evaluate(()=>{ const b=document.getElementById('barExportBtn'); return { disabled:b.disabled, title:b.title, aria:b.getAttribute('aria-disabled') }; });
  if(listState.disabled && listState.title && listState.aria==='true') ok('export disabled on list with reason ('+listState.title+')'); else no('export disabled on list with reason', JSON.stringify(listState));
  // Open audit again, enabled
  await p2.click('#mldNewBtn');
  await p2.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p2.waitForTimeout(300);
  const auditState = await p2.evaluate(()=>{ const b=document.getElementById('barExportBtn'); return { disabled:b.disabled }; });
  if(!auditState.disabled) ok('export enabled in audit'); else no('export enabled in audit', JSON.stringify(auditState));
  await p2.close();
  await browser.close();
  console.log('\nMolder summary: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
