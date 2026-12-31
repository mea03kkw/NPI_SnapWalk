#!/usr/bin/env node
/**
 * Molder audit — UI fixes test (Playwright, file://).
 * Usage (from project root):  node tests/molder-ui-fixes.js
 *
 * 1) Sticky summary never clipped under the app header (360 + 1280),
 *    mobile compact strip with Details toggle.
 * 2) "answered X of 41" next to the overall score.
 * 3) Chinese labels (tab 注塑审核, menu/list 注塑供应商审核).
 * 4) Checklist version without a 'v' prefix ("generic v1.0").
 * 5) Bottom bar: Add Observation / Quick Photo hidden in molder;
 *    Export Excel still mapped; other modules' bars unchanged.
 * 6) Selected answers coloured per response with a check mark.
 * 7) EN and ZH text on separate lines.
 * 8) Three tabs on one row at 600 px+.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });

    async function openMolder(page) {
        await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#molderMenuItem');
        await page.waitForSelector('#module-molder:not(.hidden)');
        await page.waitForSelector('#mldNewBtn');
        await page.click('#mldNewBtn');
        await page.waitForSelector('#mldAuditPanel:not(.hidden)');
    }

    /* ---------- desktop 1280 ---------- */
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    p.on('dialog', async d => { await d.accept(); });
    await p.goto(FILE, { waitUntil: 'load' });
    await p.waitForTimeout(800);
    await openMolder(p);
    await p.waitForTimeout(500);

    /* Tab/menu labels follow the EN/zh toggle (STRINGS + t()); list and
       header-field labels stay bilingual regardless of the toggle. */
    const tabEn = await p.textContent('#modeLabel');
    if (tabEn.trim() === 'Molder Audit') ok('tab label EN: Molder Audit');
    else no('tab label EN: Molder Audit', tabEn);
    const menuEn = await p.evaluate(() => document.querySelector('#molderMenuItem .app-menu-item-label').textContent);
    if (menuEn.trim() === 'Injection Molder Audit') ok('menu label EN: Injection Molder Audit');
    else no('menu label EN: Injection Molder Audit', menuEn);
    await p.evaluate(() => setLanguage('zh'));
    await p.waitForTimeout(300);
    const tabZh = await p.textContent('#modeLabel');
    if (tabZh.includes('注塑审核')) ok('tab label zh after toggle: 注塑审核');
    else no('tab label zh after toggle: 注塑审核', tabZh);
    const menuZh = await p.evaluate(() => document.querySelector('#molderMenuItem .app-menu-item-label').textContent);
    if (menuZh.includes('注塑供应商审核')) ok('menu label zh after toggle: 注塑供应商审核');
    else no('menu label zh after toggle: 注塑供应商审核', menuZh);
    await p.evaluate(() => setLanguage('en'));
    await p.waitForTimeout(300);
    const tabBack = await p.textContent('#modeLabel');
    if (tabBack.trim() === 'Molder Audit') ok('tab label returns to EN after toggle back');
    else no('tab label returns to EN after toggle back', tabBack);
    const listTitle = await p.evaluate(() => document.querySelector('#module-molder .panel-title').textContent);
    if (listTitle.trim() === 'Injection Molder Audits') ok('list title EN: Injection Molder Audits');
    else no('list title EN: Injection Molder Audits', listTitle);
    const molderLabel = await p.evaluate(() => {
        const labels = [...document.querySelectorAll('#mldAuditPanel label')];
        const l = labels.find(x => x.textContent.trim() === 'Molder');
        return l ? l.textContent : '';
    });
    if (molderLabel.trim() === 'Molder') ok('header field label EN: Molder');
    else no('header field label EN: Molder', molderLabel);

    /* version label without 'v' prefix */
    await p.click('#mldBackBtn');
    await p.waitForSelector('#mldListPanel:not(.hidden)');
    const meta = await p.locator('.mld-card-meta').first().textContent();
    if (meta.includes('generic v1.0') && !meta.includes('vgeneric')) ok('version label without v prefix (' + meta + ')');
    else no('version label without v prefix', meta);
    await p.click('.mld-card .mld-btn-primary');
    await p.waitForSelector('#mldAuditPanel:not(.hidden)');
    await p.waitForTimeout(400);

    /* answered X of 41 */
    const answered = await p.locator('#mldAnswered').textContent();
    if (/\d+\/41 answered/.test(answered)) ok('"answered X of 41" shown (' + answered + ')');
    else no('"answered X of 41" shown', answered);
    await p.click('#mld-item-A1 .mld-responses button[data-code="yes"]');
    await p.waitForTimeout(700);
    const answered2 = await p.locator('#mldAnswered').textContent();
    if (/1\/41 answered/.test(answered2)) ok('answered count updates (' + answered2 + ')');
    else no('answered count updates', answered2);

    /* strip never clipped under header, even scrolled */
    await p.evaluate(() => document.getElementById('mld-item-A1').scrollIntoView());
    await p.waitForTimeout(300);
    const clip = await p.evaluate(() => {
        const strip = document.getElementById('mld-summary');
        const header = document.querySelector('.topbar');
        const s = strip.getBoundingClientRect(), h = header.getBoundingClientRect();
        return { stripTop: s.top, headerBottom: h.bottom };
    });
    if (clip.stripTop >= clip.headerBottom - 1) ok(`desktop: strip top (${clip.stripTop}) >= header bottom (${clip.headerBottom}) after scrolling`);
    else no('desktop: strip not clipped under header', JSON.stringify(clip));

    /* no top tab bar (mode lives in the menu only) */
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(300);
    const noTabs = await p.evaluate(() => { const el = document.querySelector('.module-tabs'); return el && getComputedStyle(el).display === 'none'; });
    if (noTabs) ok('no top tab bar present (mode via menu)');
    else no('no top tab bar present (mode via menu)');

    /* answer colours + check mark */
    const yesBg = await p.evaluate(() => getComputedStyle(document.querySelector('#mld-item-A1 button[data-code="yes"]')).backgroundColor);
    if (yesBg === 'rgb(46, 125, 50)') ok('Yes selected: green (' + yesBg + ')');
    else no('Yes selected: green', yesBg);
    const yesCheck = await p.evaluate(() => {
        const b = document.querySelector('#mld-item-A1 button[data-code="yes"]');
        return getComputedStyle(b, '::before').content;
    });
    if (yesCheck.includes('✓')) ok('non-colour cue: check mark present ' + yesCheck);
    else no('non-colour cue: check mark present', yesCheck);
    await p.click('#mld-sec-B .mld-section-head');
    await p.click('#mld-item-B1 .mld-responses button[data-code="no"]');
    await p.waitForTimeout(500);
    const noBg = await p.evaluate(() => getComputedStyle(document.querySelector('#mld-item-B1 button[data-code="no"]')).backgroundColor);
    if (noBg === 'rgb(179, 38, 30)') ok('No selected: red (' + noBg + ')');
    else no('No selected: red', noBg);

    /* EN view: no CJK in molder container */
    const cjkCheck = await p.evaluate(() => {
        const el = document.getElementById('module-molder');
        return /[\u4e00-\u9fff]/.test(el.textContent) ? el.textContent.match(/[\u4e00-\u9fff]/g).slice(0,5).join(' ') : '';
    });
    if (!cjkCheck) ok('EN view contains no CJK in molder container');
    else no('EN view contains no CJK in molder container', cjkCheck);

    /* bottom bar rules */
    const bars = await p.evaluate(() => {
        const add = document.querySelector('.bottom-bar .bar-add');
        const photo = document.querySelector('.bottom-bar .bar-photo');
        const exp = document.getElementById('barExportBtn');
        const disp = el => getComputedStyle(el).display;
        return { add: disp(add), photo: disp(photo), exp: disp(exp) };
    });
    if (bars.add === 'none' && bars.photo === 'none' && bars.exp !== 'none') {
        ok('molder module: Add Observation + Quick Photo hidden, Export visible');
    } else no('molder module: bottom bar rules', JSON.stringify(bars));
    const keysBefore = await p.evaluate(() => Object.keys(localStorage).filter(k => k.includes('draft')).sort().join(','));
    await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#ebMenuItem');
    await p.waitForTimeout(400);
    const barsEb = await p.evaluate(() => {
        const add = document.querySelector('.bottom-bar .bar-add');
        return getComputedStyle(add).display;
    });
    const keysAfter = await p.evaluate(() => Object.keys(localStorage).filter(k => k.includes('draft')).sort().join(','));
    if (barsEb !== 'none' && keysBefore === keysAfter) ok('EB module: bottom bar restored, drafts untouched');
    else no('EB module: bottom bar restored, drafts untouched', barsEb + ' ' + keysAfter);
    await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');

    /* ---------- mobile 360 ---------- */
    const p2 = await browser.newPage({ viewport: { width: 360, height: 740 } });
    p2.on('dialog', async d => { await d.accept(); });
    await p2.goto(FILE, { waitUntil: 'load' });
    await p2.waitForTimeout(800);
    await openMolder(p2);
    await p2.waitForTimeout(400);
    const mobileClip = await p2.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
        return new Promise(r => setTimeout(() => {
            const s = document.getElementById('mld-summary').getBoundingClientRect();
            const h = document.querySelector('.topbar').getBoundingClientRect();
            const vis = document.querySelector('#mldOverall').getBoundingClientRect();
            r({ stripTop: s.top, headerBottom: h.bottom, overallTop: vis.top, winH: window.innerHeight });
        }, 400));
    });
    if (mobileClip.stripTop >= mobileClip.headerBottom - 1) ok(`mobile: strip top (${mobileClip.stripTop}) >= header bottom (${mobileClip.headerBottom})`);
    else no('mobile: strip not clipped under header', JSON.stringify(mobileClip));
    if (mobileClip.overallTop >= 0 && mobileClip.overallTop < mobileClip.winH) ok('mobile: overall score visible in viewport after scrolling');
    else no('mobile: overall score visible in viewport', JSON.stringify(mobileClip));
    const subVisible = await p2.evaluate(() => {
        const sub = document.querySelector('.mld-summary-sub');
        return getComputedStyle(sub).display;
    });
    if (subVisible === 'none') ok('mobile: summary compact by default (sub-row hidden)');
    else no('mobile: summary compact by default', subVisible);
    await p2.click('#mldToggle');
    await p2.waitForTimeout(300);
    const subVisible2 = await p2.evaluate(() => getComputedStyle(document.querySelector('.mld-summary-sub')).display);
    if (subVisible2 !== 'none') ok('mobile: Details toggle expands section details');
    else no('mobile: Details toggle expands section details', subVisible2);

    await browser.close();
    console.log(`\nMolder UI fixes: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
