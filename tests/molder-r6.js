#!/usr/bin/env node
'use strict';
/**
 * R6 phone-test fixes (Playwright, file://). No server, no ports.
 * P1 audit header 50:50, P2 export size consistency, P3 photo wording,
 * P4 audit How-to body, P5 FOR button contrast (contrast suite extended too).
 * Usage (from project root): node tests/molder-r6.js
 */
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass = 0, fail = 0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
function lum(col){
  const m = (col || '').match(/\d+/g); if (!m) return 0;
  const v = m.slice(0, 3).map(x => { x = Number(x) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function ratio(a,b){ const l1 = lum(a), l2 = lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); }
async function newPage(browser, w){
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const p = await ctx.newPage();
  p.on('dialog', async d => { await d.accept(); });
  await p.goto(FILE, { waitUntil: 'load' });
  await p.waitForTimeout(800);
  return { ctx, p };
}
async function goMolderEditor(p){
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForSelector('#module-molder:not(.hidden)');
  await p.click('#mldNewBtn'); await p.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p.waitForTimeout(500);
}
async function barBox(p){
  return p.evaluate(() => {
    function box(sel){
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const svg = el.querySelector('svg');
      const sr = svg ? svg.getBoundingClientRect() : { width: 0, height: 0 };
      return { w: Math.round(r.width), h: Math.round(r.height), padding: cs.padding,
        fontSize: cs.fontSize, fontWeight: cs.fontWeight, borderRadius: cs.borderRadius,
        iconW: Math.round(sr.width), iconH: Math.round(sr.height) };
    }
    return { exportBox: box('#barExportBtn'), add: box('.bar-add'), photo: box('.bar-photo') };
  });
}
(async() => {
  const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });

  /* ---------- P1: header 50:50 at 320 and 440 ---------- */
  console.log('\nP1 — audit header 50:50');
  for (const w of [320, 440]){
    const { ctx, p } = await newPage(browser, w);
    await goMolderEditor(p);
    const m = await p.evaluate(() => {
      const ids = { molder: 'mld-h-molder', site: 'mld-h-site', program: 'mld-h-program',
        type: 'mld-h-auditType', auditors: 'mld-h-auditors', date: 'mld-h-auditDate' };
      const out = {};
      for (const k of Object.keys(ids)){
        const r = document.getElementById(ids[k]).getBoundingClientRect();
        out[k] = { top: Math.round(r.top), w: Math.round(r.width) };
      }
      out.overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      out.dateType = document.getElementById('mld-h-auditDate').type;
      return out;
    });
    const pairs = [['molder','site'],['program','type'],['auditors','date']];
    let pairOk = true;
    for (const [a,b] of pairs){
      if (Math.abs(m[a].top - m[b].top) > 2 || Math.abs(m[a].w - m[b].w) > 2){
        pairOk = false; no(w + 'px pair ' + a + '|' + b + ' same top/equal width', JSON.stringify(m[a]) + ' vs ' + JSON.stringify(m[b]));
      }
    }
    if (pairOk) ok(w + 'px 3 pairs same top + equal width (±2px)');
    if (m.overflow <= 0) ok(w + 'px no horizontal overflow'); else no(w + 'px overflow', 'overflow=' + m.overflow);
    if (m.dateType === 'date') ok(w + 'px date input is native date'); else no(w + 'px date input type', m.dateType);
    let dateOk = false;
    try {
      await p.fill('#mld-h-auditDate', '2026-12-31');
      await p.waitForTimeout(200);
      dateOk = (await p.evaluate(() => document.getElementById('mld-h-auditDate').value)) === '2026-12-31';
    } catch (e) { dateOk = false; }
    if (dateOk) ok(w + 'px date input fillable'); else no(w + 'px date input fillable');
    await ctx.close();
  }

  /* ---------- P2: export size consistency at 375 and 1280 ---------- */
  console.log('\nP2 — export size consistency (Run@Rate reference)');
  for (const w of [375, 1280]){
    const { ctx, p } = await newPage(browser, w);
    const eb = await barBox(p);
    await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#capacityMenuItem');
    await p.waitForSelector('#module-capacity:not(.hidden)'); await p.waitForTimeout(500);
    const cap = await barBox(p);
    await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
    await p.waitForSelector('#module-molder:not(.hidden)'); await p.click('#mldNewBtn');
    await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(500);
    const mid = await barBox(p);
    console.log('  ' + w + 'px: EB ' + eb.exportBox.w + 'x' + eb.exportBox.h +
      ' | Run@Rate ' + cap.exportBox.w + 'x' + cap.exportBox.h +
      ' | Audit ' + mid.exportBox.w + 'x' + mid.exportBox.h);
    const fmt = b => b.padding + '|' + b.fontSize + '|' + b.fontWeight + '|' + b.borderRadius + '|' + b.iconW + 'x' + b.iconH;
    if (Math.abs(eb.exportBox.h - cap.exportBox.h) <= 1) ok(w + 'px EB height matches Run@Rate'); else no(w + 'px EB height', eb.exportBox.h + ' vs ' + cap.exportBox.h);
    if (fmt(eb.exportBox) === fmt(cap.exportBox)) ok(w + 'px EB padding/font/radius/icon matches Run@Rate'); else no(w + 'px EB metrics', fmt(eb.exportBox) + ' vs ' + fmt(cap.exportBox));
    if (Math.abs(mid.exportBox.w - cap.exportBox.w) <= 1 && Math.abs(mid.exportBox.h - cap.exportBox.h) <= 1) ok(w + 'px Audit matches Run@Rate size'); else no(w + 'px Audit size', mid.exportBox.w + 'x' + mid.exportBox.h + ' vs ' + cap.exportBox.w + 'x' + cap.exportBox.h);
    if (fmt(mid.exportBox) === fmt(cap.exportBox)) ok(w + 'px Audit padding/font/radius/icon matches Run@Rate'); else no(w + 'px Audit metrics', fmt(mid.exportBox) + ' vs ' + fmt(cap.exportBox));
    const ws = [eb.add.w, eb.photo.w, eb.exportBox.w];
    if (Math.max(...ws) - Math.min(...ws) <= 1) ok(w + 'px EB 3 buttons equal width'); else no(w + 'px EB equal width', ws.join(','));
    if (Math.abs(eb.add.h - eb.exportBox.h) <= 1 && Math.abs(eb.photo.h - eb.exportBox.h) <= 1) ok(w + 'px EB 3 buttons equal height'); else no(w + 'px EB equal height', ws.join(','));
    await ctx.close();
  }

  /* ---------- P3: photo button wording ---------- */
  console.log('\nP3 — photo button wording');
  {
    const { ctx, p } = await newPage(browser, 1280);
    await p.evaluate(() => { setLanguage('en'); });
    await p.click('#forBreakToggle'); await p.waitForTimeout(300);
    await p.click('#forAddBtn'); await p.waitForTimeout(300);
    const enTile = await p.evaluate(() => document.querySelector('.for-photo-add') ? document.querySelector('.for-photo-add').textContent.trim() : '(none)');
    if (enTile === '+ Photo') ok('FOR tile EN is "+ Photo"'); else no('FOR tile EN', enTile);
    await p.evaluate(() => setLanguage('zh')); await p.waitForTimeout(400);
    const zhTile = await p.evaluate(() => document.querySelector('.for-photo-add') ? document.querySelector('.for-photo-add').textContent.trim() : '(none)');
    if (zhTile === '+ 照片') ok('FOR tile ZH is "+ 照片"'); else no('FOR tile ZH', zhTile);
    // Observation Photo + Quick Photo labels in both languages
    const labels = {};
    for (const lang of ['en','zh']){
      await p.evaluate(l => setLanguage(l), lang); await p.waitForTimeout(400);
      labels[lang] = await p.evaluate(() => ({
        obs: document.querySelector('.obs-photo-add') ? document.querySelector('.obs-photo-add').textContent.trim() : '(none)',
        quick: document.querySelector('.bar-photo .bar-label') ? document.querySelector('.bar-photo .bar-label').textContent.trim() : '(none)',
        take: document.querySelector('#photoSourceOverlay .photo-source-action span') ? document.querySelector('#photoSourceOverlay .photo-source-action span').textContent.trim() : '(none)'
      }));
    }
    console.log('  labels EN:', JSON.stringify(labels.en), ' ZH:', JSON.stringify(labels.zh));
    if (labels.en.obs === 'Photo' && labels.zh.obs === '照片') ok('Observation Photo label Photo/照片'); else no('Observation Photo label', JSON.stringify(labels));
    if (labels.en.quick === 'Quick Photo' && labels.zh.quick === '快速照片') ok('Quick Photo label Quick Photo/快速照片'); else no('Quick Photo label', JSON.stringify(labels));
    // Inputs: FOR (picker, no capture), obs camera (forced) vs gallery (no capture), quick desktop (no capture)
    const inputAttrs = await p.evaluate(async () => {
      const out = {};
      const origClick = HTMLInputElement.prototype.click;
      function capture(fn){
        let cap = null;
        HTMLInputElement.prototype.click = function(){ cap = { accept: this.getAttribute('accept'), capture: this.getAttribute('capture'), multiple: this.hasAttribute('multiple') }; };
        try { fn(); } finally { HTMLInputElement.prototype.click = origClick; }
        document.querySelectorAll('input.photo-temp-input').forEach(el => el.remove());
        document.querySelectorAll('body > input[type=file]').forEach(el => el.remove());
        return cap;
      }
      out.for = capture(() => { const rid = document.querySelector('.for-record').dataset.recId; triggerForPhotoInput(rid); });
      const obsId = parseInt(document.querySelector('#observationContainer tr.obs-row-main').dataset.obsId, 10);
      // create* returns the input (click happens in trigger*); click it under the stub.
      out.obsCamera = capture(() => { const el = createCameraInput(obsId); if (el) el.click(); });
      out.obsGallery = capture(() => { const el = createGalleryInput(obsId); if (el) el.click(); });
      return out;
    });
    console.log('  input attrs:', JSON.stringify(inputAttrs));
    const forcesCam = a => a && a.capture && /environment|camera|user/.test(a.capture);
    if (inputAttrs.for && inputAttrs.for.accept === 'image/*' && !inputAttrs.for.capture) ok('FOR input is picker (accept image, no capture)'); else no('FOR input attrs', JSON.stringify(inputAttrs.for));
    if (forcesCam(inputAttrs.obsCamera)) ok('Take Photo input forces camera (capture)'); else no('Take Photo forces camera', JSON.stringify(inputAttrs.obsCamera));
    if (inputAttrs.obsGallery && !inputAttrs.obsGallery.capture) ok('Choose Photo input is gallery picker (no capture)'); else no('gallery no capture', JSON.stringify(inputAttrs.obsGallery));
    // No non-camera button uses camera/take wording
    const bad = [];
    const checks = [
      ['FOR tile EN', labels.en ? '' : ''], // covered above
    ];
    if (/拍照|Take/.test(labels.zh.obs)) bad.push('obs ZH says拍照');
    if (/快速拍照/.test(labels.zh.quick)) bad.push('quick ZH says快速拍照');
    if (/拍照/.test(zhTile)) bad.push('FOR ZH says拍照');
    if (bad.length === 0) ok('no non-camera button uses 拍照/Take wording'); else no('camera wording on non-camera buttons', bad.join(','));
    if (labels.en.take === 'Take Photo' && labels.zh.take === '拍照') ok('Take Photo selector keeps camera wording (forced)'); else no('Take Photo wording', JSON.stringify(labels.en) + ' / ' + JSON.stringify(labels.zh));
    // Audit photos
    await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
    await p.waitForSelector('#module-molder:not(.hidden)'); await p.click('#mldNewBtn');
    await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(500);
    await p.evaluate(() => setLanguage('zh')); await p.waitForTimeout(400);
    const mZh = await p.evaluate(() => { const b = document.querySelector('.mld-photo-wrap .mld-btn'); const i = document.querySelector('.mld-photo-wrap input[type=file]'); return { label: b ? b.textContent.trim() : '(none)', accept: i ? i.getAttribute('accept') : '(none)', capture: i ? i.getAttribute('capture') : '(none)' }; });
    await p.evaluate(() => setLanguage('en')); await p.waitForTimeout(400);
    const mEn = await p.evaluate(() => { const b = document.querySelector('.mld-photo-wrap .mld-btn'); const i = document.querySelector('.mld-photo-wrap input[type=file]'); return { label: b ? b.textContent.trim() : '(none)', accept: i ? i.getAttribute('accept') : '(none)', capture: i ? i.getAttribute('capture') : '(none)' }; });
    console.log('  audit EN:', JSON.stringify(mEn), ' ZH:', JSON.stringify(mZh));
    if (mEn.label === '+ Photo' && mZh.label === '+ 照片' && !mEn.capture) ok('Audit photo label + Photo/+ 照片 (picker)'); else no('Audit photo button', JSON.stringify(mEn) + ' / ' + JSON.stringify(mZh));
    await ctx.close();
  }

  /* ---------- P4: audit How-to body ---------- */
  console.log('\nP4 — audit How-to body');
  {
    const { ctx, p } = await newPage(browser, 1280);
    await goMolderEditor(p);
    await p.evaluate(() => setLanguage('en')); await p.waitForTimeout(400);
    await p.evaluate(() => showAbout()); await p.waitForTimeout(400);
    const en = await p.evaluate(() => {
      const b = document.getElementById('aboutBodyAudit');
      const cs = getComputedStyle(b);
      const lis = [...b.querySelectorAll('ol li')];
      return { hidden: b.classList.contains('hidden'), display: cs.display, count: lis.length,
        texts: lis.map(li => li.textContent.trim()),
        ebHidden: document.getElementById('aboutBodyEb').classList.contains('hidden'),
        rrHidden: document.getElementById('aboutBodyRunRate').classList.contains('hidden') };
    });
    console.log('  EN steps:', en.count, JSON.stringify(en.texts));
    if (!en.hidden && en.display !== 'none' && en.count === 8) ok('audit How-to visible with 8 steps (EN)'); else no('audit How-to EN', JSON.stringify(en));
    if (/New audit/.test(en.texts.join(' ')) && /Export Excel/.test(en.texts.join(' '))) ok('EN steps cover new audit + export'); else no('EN step keywords', en.texts.join(' | '));
    if (/Duplicate/.test(en.texts.join(' ')) && /Rename/.test(en.texts.join(' ')) && /Delete/.test(en.texts.join(' '))) ok('EN steps cover list actions'); else no('EN list actions', en.texts.join(' | '));
    await p.evaluate(() => { setLanguage('zh'); }); await p.waitForTimeout(500);
    await p.evaluate(() => showAbout()); await p.waitForTimeout(400);
    const zh = await p.evaluate(() => {
      const b = document.getElementById('aboutBodyAudit');
      const lis = [...b.querySelectorAll('ol li')];
      return { hidden: b.classList.contains('hidden'), count: lis.length, texts: lis.map(li => li.textContent.trim()) };
    });
    console.log('  ZH steps:', zh.count, JSON.stringify(zh.texts));
    if (!zh.hidden && zh.count === 8 && /新建审核/.test(zh.texts.join(' '))) ok('audit How-to 8 steps + switches to ZH'); else no('audit How-to ZH', JSON.stringify(zh));
    if (!/New audit|Export Excel/.test(zh.texts.join(' '))) ok('ZH steps fully translated (no EN leftovers)'); else no('ZH EN leftovers', zh.texts.join(' | '));
    await p.evaluate(() => closeAbout());
    // EB module still shows EB body, hides audit body
    await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#ebMenuItem');
    await p.waitForTimeout(500);
    await p.evaluate(() => showAbout()); await p.waitForTimeout(400);
    const ebShow = await p.evaluate(() => ({
      eb: document.getElementById('aboutBodyEb').classList.contains('hidden'),
      audit: document.getElementById('aboutBodyAudit').classList.contains('hidden') }));
    if (ebShow.eb === false && ebShow.audit === true) ok('EB How-to unchanged (EB shown, audit hidden)'); else no('EB How-to isolation', JSON.stringify(ebShow));
    await ctx.close();
  }

  /* ---------- P5: FOR contrast >= 4.5:1 ---------- */
  console.log('\nP5 — FOR Delete/Add contrast');
  {
    const { ctx, p } = await newPage(browser, 1280);
    await p.evaluate(() => setLanguage('en'));
    await p.click('#forBreakToggle'); await p.waitForTimeout(300);
    await p.click('#forAddBtn'); await p.waitForTimeout(300);
    for (const th of ['light','dark']){
      await p.evaluate(t => { document.documentElement.setAttribute('data-theme', t); }, th);
      await p.waitForTimeout(400);
      const c = await p.evaluate(() => {
        function bg(el){
          let cur = el;
          while (cur){
            const v = getComputedStyle(cur).backgroundColor;
            if (v && v !== 'rgba(0, 0, 0, 0)' && v !== 'transparent') return v;
            cur = cur.parentElement;
          }
          return getComputedStyle(document.body).backgroundColor;
        }
        function get(sel){
          const el = document.querySelector(sel);
          if (!el) return null;
          const cs = getComputedStyle(el);
          return { label: el.textContent.trim(), fg: cs.color, bg: bg(el) };
        }
        return { add: get('#forAddBtn'), del: get('.for-rec-actions .btn') };
      });
      for (const k of ['add','del']){
        const r = ratio(c[k].fg, c[k].bg);
        const name = th + ' ' + k + ' "' + c[k].label + '" ' + r.toFixed(2) + ':1';
        if (r >= 4.5) ok(name); else no(name, c[k].fg + ' vs ' + c[k].bg);
      }
    }
    await ctx.close();
  }

  await browser.close();
  console.log('\nMolder R6: ' + pass + ' PASS, ' + fail + ' FAIL');
  process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
