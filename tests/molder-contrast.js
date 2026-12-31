#!/usr/bin/env node
'use strict';
/**
 * Molder contrast test (Playwright, file://).
 * Dark and light: every molder control label, evidence text,
 * strip text and button, plus menu group and mode label.
 * Text >=4.5:1, control borders >=3:1. Fails below.
 */
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass = 0, fail = 0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
function lum(col){
  const m=(col||'').match(/\d+/g); if(!m) return 0;
  const v=m.slice(0,3).map(x=>{ x=Number(x)/255; return x<=0.03928? x/12.92 : Math.pow((x+0.055)/1.055,2.4); });
  return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2];
}
function ratio(a,b){ const l1=lum(a),l2=lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); }
async function checkTheme(page, theme){
  await page.evaluate((t)=>{ document.documentElement.setAttribute('data-theme', t); }, theme);
  await page.waitForTimeout(400);
  const items = await page.evaluate(()=>{
    function bg(el){
      let cur=el;
      while(cur){
        const v=getComputedStyle(cur).backgroundColor;
        if(v && v!=='rgba(0, 0, 0, 0)' && v!=='transparent') return v;
        cur=cur.parentElement;
      }
      return getComputedStyle(document.body).backgroundColor;
    }
    const out=[];
    function add(sel, kind){
      document.querySelectorAll(sel).forEach(el=>{
        if(getComputedStyle(el).display==='none') return;
        const r=el.getBoundingClientRect();
        if(r.width===0 || r.height===0) return;
        const cs=getComputedStyle(el);
        const txt=(el.textContent||'').trim().slice(0,30);
        out.push({ sel, kind, label: txt||sel, fg: cs.color, bg: bg(el), border: cs.borderTopColor, bgEl: cs.backgroundColor });
      });
    }
    add('#modeLabel','text');
    add('.mld-summary-top *','text');
    add('#mldOpen,#mldNA,#mldAnswered,#mldResult,#mldOverall','text');
    add('.mld-result-note','text');
    add('.mld-field label','text');
    add('.mld-checkpoint *','text');
    add('.mld-evidence *','text');
    add('.mld-item-id','text');
    add('.mld-section-title','text');
    add('.mld-section-sub','text');
    add('.mld-toggle','control');
    add('.mld-responses button','control');
    add('.mld-btn','control');
    add('.mld-section-head','text');
    add('.mld-target-row','text');
    // menu group when open
    const grp=document.querySelector('.app-menu-section-label[data-i18n="mode_group"]');
    if(grp){ const cs=getComputedStyle(grp); out.push({ sel:'mode-group', kind:'text', label: grp.textContent.trim(), fg: cs.color, bg: bg(grp), border: cs.borderTopColor }); }
    return out;
  });
  for(const it of items){
    const r=ratio(it.fg,it.bg);
    const name=theme+' '+it.sel+' "'+it.label+'"';
    if(r < 4.5) no(name+' text '+r.toFixed(2), it.fg+' vs '+it.bg);
    else ok(name+' text '+r.toFixed(2));
    // control borders only for buttons/inputs
    if(it.kind==='control'){
      const cmpBg = it.bgEl && it.bgEl!=='rgba(0, 0, 0, 0)' && it.bgEl!=='transparent' ? it.bgEl : it.bg;
      if(it.border === it.bgEl) { ok(name+' border solid-button (border==bg)'); continue; }
      const br=ratio(it.border, cmpBg);
      if(br < 3) no(name+' border '+br.toFixed(2), it.border+' vs '+cmpBg);
      else ok(name+' border '+br.toFixed(2));
    }
  }
}
(async()=>{
  const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('dialog', async d=>{await d.accept();});
  await p.goto(FILE, { waitUntil: 'load' });
  await p.waitForTimeout(900);
  await p.evaluate(()=> setLanguage('en'));
  await p.click('#appMenuBtn');
  await p.waitForSelector('#appMenuOverlay:not(.hidden)');
  await p.click('#molderMenuItem');
  await p.waitForSelector('#module-molder:not(.hidden)');
  await p.click('#mldNewBtn');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p.waitForTimeout(500);
  await p.evaluate(()=>{ document.querySelectorAll('.mld-section-head').forEach(h=>{ if(h.getAttribute('aria-expanded')!=='true') h.click(); }); });
  await p.waitForTimeout(500);
  await p.evaluate(()=>{ document.querySelectorAll('[data-mld-add-action]').forEach(b=>{ if(b.style.display!=='none') b.click(); }); });
  await p.waitForTimeout(500);
  await checkTheme(p,'light');
  await checkTheme(p,'dark');
  await browser.close();
  console.log('\nMolder contrast: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
