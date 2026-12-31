#!/usr/bin/env node
'use strict';
/**
 * Mode selector in hamburger menu test (Playwright, file://).
 * 1) No top tab bar, Mode group at top, aria-current + check.
 * 2) All three modes switch via menu, close menu, focus returns.
 * 3) Header mode label updates and follows EN/zh toggle.
 * 4) Escape closes and returns focus, Enter selects.
 * 5) 44px targets, no overflow at 360 and 1280, content higher.
 */
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass = 0, fail = 0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
(async()=>{
    const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    p.on('dialog', async d=>{await d.accept();});
    await p.goto(FILE, { waitUntil: 'load' });
    await p.waitForTimeout(900);
    const noTabs = await p.evaluate(()=> { const el=document.querySelector('.module-tabs'); return el && getComputedStyle(el).display==='none'; });
    if(noTabs) ok('no top tab bar present'); else no('no top tab bar present');
    const modeLabel0 = await p.textContent('#modeLabel');
    if(modeLabel0.trim()==='EB Report') ok('header mode label EB Report'); else no('header mode label EB Report',modeLabel0);
    const ebVisible0 = await p.evaluate(()=> !document.getElementById('module-eb').classList.contains('hidden'));
    if(ebVisible0) ok('default EB visible'); else no('default EB visible');
    // Menu opens, group label, aria-current/check for EB
    await p.click('#appMenuBtn');
    await p.waitForSelector('#appMenuOverlay:not(.hidden)');
    const group = await p.evaluate(()=> document.querySelector('.app-menu-section-label[data-i18n="mode_group"]').textContent);
    if(group.trim()==='Mode') ok('menu group label Mode'); else no('menu group label Mode',group);
    const curEb = await p.evaluate(()=> document.getElementById('ebMenuItem').getAttribute('aria-current')==='true');
    if(curEb) ok('EB aria-current true'); else no('EB aria-current true');
    const checkEb = await p.evaluate(()=> getComputedStyle(document.querySelector('#ebMenuItem .app-menu-item-check')).display!=='none');
    if(checkEb) ok('EB check mark visible (not colour alone)'); else no('EB check mark visible');
    const checkMolder = await p.evaluate(()=> getComputedStyle(document.querySelector('#molderMenuItem .app-menu-item-check')).display==='none');
    if(checkMolder) ok('inactive check hidden'); else no('inactive check hidden');
    // 44px targets
    const heights = await p.evaluate(()=> [...document.querySelectorAll('#ebMenuItem,#capacityMenuItem,#molderMenuItem')].map(el=>el.getBoundingClientRect().height));
    if(heights.every(h=>h>=44)) ok('menu items 44px min ('+heights.map(h=>Math.round(h)).join(',')+')'); else no('menu items 44px min',heights.join(','));
    // Switch to Run@Rate via menu
    await p.click('#capacityMenuItem');
    await p.waitForTimeout(400);
    const rnrVis = await p.evaluate(()=> !document.getElementById('module-capacity').classList.contains('hidden'));
    if(rnrVis) ok('menu switch to Run@Rate'); else no('menu switch to Run@Rate');
    const menuHidden = await p.evaluate(()=> document.getElementById('appMenuOverlay').classList.contains('hidden'));
    if(menuHidden) ok('menu closed after switch'); else no('menu closed after switch');
    const focusBtn = await p.evaluate(()=> document.activeElement && document.activeElement.id==='appMenuBtn');
    if(focusBtn) ok('focus returns to hamburger after switch'); else no('focus returns to hamburger after switch');
    const modeRnr = await p.textContent('#modeLabel');
    if(modeRnr.trim()==='Run@Rate') ok('header label Run@Rate'); else no('header label Run@Rate',modeRnr);
    // aria-current moved
    await p.click('#appMenuBtn');
    await p.waitForSelector('#appMenuOverlay:not(.hidden)');
    const curCap = await p.evaluate(()=> document.getElementById('capacityMenuItem').getAttribute('aria-current')==='true');
    const curEb2 = await p.evaluate(()=> document.getElementById('ebMenuItem').getAttribute('aria-current'));
    if(curCap && !curEb2) ok('aria-current moved to Run@Rate'); else no('aria-current moved to Run@Rate', 'cap='+curCap+' eb='+curEb2);
    // Escape closes and returns focus
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    const hiddenAfterEsc = await p.evaluate(()=> document.getElementById('appMenuOverlay').classList.contains('hidden'));
    const focusAfterEsc = await p.evaluate(()=> document.activeElement && document.activeElement.id==='appMenuBtn');
    if(hiddenAfterEsc && focusAfterEsc) ok('Escape closes and returns focus'); else no('Escape closes and returns focus', hiddenAfterEsc+' '+focusAfterEsc);
    // Switch to Molder via keyboard Enter
    await p.click('#appMenuBtn');
    await p.waitForSelector('#appMenuOverlay:not(.hidden)');
    await p.evaluate(()=> document.getElementById('molderMenuItem').focus());
    await p.waitForTimeout(100);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    const molderVis = await p.evaluate(()=> !document.getElementById('module-molder').classList.contains('hidden'));
    if(molderVis) ok('Enter selects Molder via menu'); else no('Enter selects Molder via menu');
    const modeMolder = await p.textContent('#modeLabel');
    if(modeMolder.trim()==='Molder Audit') ok('header label Molder Audit'); else no('header label Molder Audit',modeMolder);
    // Toggle to zh: header + menu follow, checklist bilingual stays (spot check)
    await p.evaluate(()=> setLanguage('zh'));
    await p.waitForTimeout(400);
    const modeZh = await p.textContent('#modeLabel');
    if(modeZh.includes('注塑审核')) ok('header label zh 注塑审核'); else no('header label zh 注塑审核',modeZh);
    await p.click('#appMenuBtn');
    await p.waitForSelector('#appMenuOverlay:not(.hidden)');
    const groupZh = await p.evaluate(()=> document.querySelector('.app-menu-section-label[data-i18n="mode_group"]').textContent);
    if(groupZh.includes('模式')) ok('menu group zh 模式'); else no('menu group zh 模式',groupZh);
    const curMolderZh = await p.evaluate(()=> document.getElementById('molderMenuItem').getAttribute('aria-current')==='true');
    if(curMolderZh) ok('Molder aria-current in zh'); else no('Molder aria-current in zh');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await p.evaluate(()=> setLanguage('en'));
    await p.waitForTimeout(300);
    const modeEnBack = await p.textContent('#modeLabel');
    if(modeEnBack.trim()==='Molder Audit') ok('header label back to EN'); else no('header label back to EN',modeEnBack);
    // Switch back to EB via menu (all three verified)
    await p.click('#appMenuBtn');
    await p.waitForSelector('#appMenuOverlay:not(.hidden)');
    await p.click('#ebMenuItem');
    await p.waitForTimeout(400);
    const ebVis2 = await p.evaluate(()=> !document.getElementById('module-eb').classList.contains('hidden'));
    if(ebVis2) ok('menu switch back to EB'); else no('menu switch back to EB');
    // 1280 no overflow, content higher (content top near header bottom)
    const over1280 = await p.evaluate(()=> document.documentElement.scrollWidth - window.innerWidth);
    if(over1280<=1) ok('1280 no overflow'); else no('1280 no overflow', over1280+'px');
    const contentTop = await p.evaluate(()=> {
        const h=document.querySelector('.topbar').getBoundingClientRect();
        const c=document.querySelector('.page-content').getBoundingClientRect();
        return { headerBottom:h.bottom, contentTop:c.top };
    });
    if(Math.abs(contentTop.contentTop - contentTop.headerBottom) < 6) ok('content starts at header bottom (no tab gap) tops '+Math.round(contentTop.contentTop)+' header '+Math.round(contentTop.headerBottom)); else no('content starts at header bottom', JSON.stringify(contentTop));
    // Reset EB only in EB mode (all three)
    async function resetCheck(modeItem, label, expectVisible){
      await p.click('#appMenuBtn');
      await p.waitForSelector('#appMenuOverlay:not(.hidden)');
      await p.waitForTimeout(200);
      const vis = await p.evaluate(()=>{ const el=document.getElementById('ebResetFormItem'); return getComputedStyle(el).display!=='none' && el.getBoundingClientRect().height>0; });
      if(vis===expectVisible) ok('Reset EB in '+label+': '+(expectVisible?'visible':'hidden')); else no('Reset EB in '+label, 'visible='+vis+' expect='+expectVisible);
      if(modeItem){ await p.click('#'+modeItem); await p.waitForTimeout(400); }
      else { await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
    }
    await resetCheck('capacityMenuItem', 'EB', true);
    await resetCheck('molderMenuItem', 'RunRate', false);
    await resetCheck(null, 'Molder', false);
    await p.close();
    // 360 no overflow + mode label under logo
    const p2 = await browser.newPage({ viewport: { width: 360, height: 740 } });
    p2.on('dialog', async d=>{await d.accept();});
    await p2.goto(FILE, { waitUntil: 'load' });
    await p2.waitForTimeout(800);
    const over360 = await p2.evaluate(()=> document.documentElement.scrollWidth - window.innerWidth);
    if(over360<=1) ok('360 no overflow'); else no('360 no overflow', over360+'px');
    const modeVisible360 = await p2.evaluate(()=> {
        const el=document.getElementById('modeLabel');
        const r=el.getBoundingClientRect();
        return r.width>0 && r.height>0 && r.top>=0;
    });
    if(modeVisible360) ok('mode label visible at 360'); else no('mode label visible at 360');
    // 360 header: wordmark visible 26px, icon + label kept, zh not truncated
    const hdr360 = await p2.evaluate(()=>{
      const wm=document.querySelector('.topbar-wordmark');
      const icon=document.querySelector('.topbar-factory-icon');
      const lbl=document.getElementById('modeLabel');
      return { wmDisp:getComputedStyle(wm).display, wmH:wm.getBoundingClientRect().height, iconDisp:getComputedStyle(icon).display, lblW:lbl.getBoundingClientRect().width, lblSW:lbl.scrollWidth, lblCW:lbl.clientWidth };
    });
    if(hdr360.wmDisp!=='none' && Math.abs(hdr360.wmH-26)<=1.5 && hdr360.iconDisp!=='none') ok('360 wordmark 26px visible, icon kept (h '+Math.round(hdr360.wmH)+')'); else no('360 wordmark 26px visible, icon kept', JSON.stringify(hdr360));
    await p2.evaluate(()=> setLanguage('zh'));
    await p2.waitForTimeout(300);
    const zh360 = await p2.evaluate(()=>{ const el=document.getElementById('modeLabel'); return { sw:el.scrollWidth, cw:el.clientWidth, text:el.textContent }; });
    if(zh360.sw <= zh360.cw + 1) ok('360 zh label not truncated ('+zh360.text+')'); else no('360 zh label not truncated', JSON.stringify(zh360));
    await p2.evaluate(()=> setLanguage('en'));
    await p2.waitForTimeout(200);
    await p2.click('#appMenuBtn');
    await p2.waitForSelector('#appMenuOverlay:not(.hidden)');
    await p2.waitForTimeout(300);
    await p2.screenshot({ path: path.join(require('os').tmpdir(), 'kilo', 'snapwalk-study', 'preview', 'menu-nav-360-EN.png') });
    await p2.close();
    await browser.close();
    console.log('\nMolder menu nav: '+pass+' PASS, '+fail+' FAIL');
    process.exit(fail>0?1:0);
})().catch(e=>{console.error('ERROR',e.stack||e.message);process.exit(1);});
