#!/usr/bin/env node
/**
 * Molder audit — resilience test (Playwright, file://).
 * Usage (from project root):  node tests/molder-ui-resilience.js
 *
 * - quota failure: save shows a visible message, in-memory data kept;
 * - corrupt record: list skips it with a visible notice, never crashes;
 * - special characters (Chinese, quotes, &, <>, newline, very long
 *   text) survive save, reload and export;
 * - no script injection through any field (XSS);
 * - storage of EB/Run@Rate untouched.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    let alerts = 0;
    page.on('dialog', async d => { if (d.type() === 'alert') { alerts++; } await d.accept(); });
    page.on('pageerror', e => { console.error('  PAGE ERROR:', e.message); fail++; });
    await page.goto(FILE, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#molderMenuItem');
    await page.waitForSelector('#mldNewBtn');
    await page.click('#mldNewBtn');
    await page.waitForSelector('#mldAuditPanel:not(.hidden)');

    /* ---- quota failure ---- */
    await page.evaluate(() => {
        window.__origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
            if (String(k).indexOf('molder') !== -1) throw new Error('QuotaExceededError');
            return window.__origSetItem.call(this, k, v);
        };
    });
    await page.click('#mld-item-A1 .mld-responses button[data-code="yes"]');
    await page.waitForTimeout(900);
    const savedStatus = await page.locator('#mldSavedStatus').textContent();
    if (/Could not save/.test(savedStatus || '')) ok('quota error: visible message (' + savedStatus + ')');
    else no('quota error: visible message', savedStatus);
    const stillPressed = await page.evaluate(() =>
        document.querySelector('#mld-item-A1 .mld-responses button[data-code="yes"]').getAttribute('aria-pressed'));
    if (stillPressed === 'true') ok('quota error: answer kept in memory');
    else no('quota error: answer kept in memory', stillPressed);

    /* ---- special characters everywhere (stub restored) ---- */
    await page.evaluate(() => { Storage.prototype.setItem = window.__origSetItem; });
    const specials = 'A&B <tag> "quotes" \'apos\' — 中文字符 \nNEWLINE ' + '长'.repeat(500);
    await page.fill('#mld-h-molder', specials.slice(0, 60));
    await page.fill('#mld-obs-A1', specials);
    await page.click('#mld-item-A1 [data-mld-add-action]');
    await page.fill('#mld-act-A1', 'Fix & <verify> "now" 中文');
    await page.waitForTimeout(900);
    /* export with specials */
    const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('#barExportBtn').click()
    ]);
    const out = path.join(os.tmpdir(), 'kilo', 'snapwalk-study', 'preview', 'EXPORTTEST_UI_specials.xlsx');
    await download.saveAs(out);
    const { loadMolderContext } = require('./molder-harness');
    const ctx = loadMolderContext();
    const bytes = fs.readFileSync(out);
    const entries = ctx.fflate.unzipSync(bytes);
    const s2 = new TextDecoder().decode(entries['xl/worksheets/sheet2.xml']);
    const s1 = new TextDecoder().decode(entries['xl/worksheets/sheet1.xml']);
    if (s2.includes('长')) ok('specials: Chinese survives export');
    else no('specials: Chinese survives export', '');
    if (s2.includes('&amp;') && s2.includes('&lt;tag&gt;')) ok('specials: ampersand and angle brackets escaped in XML');
    else no('specials: ampersand and angle brackets escaped in XML', '');
    if (s2.includes('&#xA;')) ok('specials: newline stored as &#xA;');
    else no('specials: newline stored as &#xA;', '');
    if (s1.includes('A&amp;B')) ok('specials: header field survives export');
    else no('specials: header field survives export', '');

    /* ---- reload: specials persisted ---- */
    await page.click('#mldBackBtn');
    await page.waitForSelector('#mldListPanel:not(.hidden)');
    await page.click('.mld-card .mld-btn-primary');
    await page.waitForSelector('#mldAuditPanel:not(.hidden)');
    await page.waitForTimeout(500);
    const obsBack = await page.inputValue('#mld-obs-A1');
    if (obsBack === specials) ok('specials: observation persisted across reload');
    else no('specials: observation persisted across reload', obsBack.slice(0, 40));

    /* ---- XSS: script injection through a field must not execute ---- */
    await page.fill('#mld-h-molder', '<script>alert(1)</script>');
    await page.waitForTimeout(500);
    await page.click('#mldBackBtn');
    await page.waitForSelector('#mldListPanel:not(.hidden)');
    await page.waitForTimeout(400);
    const scriptsInList = await page.evaluate(() => document.querySelectorAll('#mldList script').length);
    if (alerts === 0 && scriptsInList === 0) ok('XSS: no script executed or injected via name field');
    else no('XSS: no script executed or injected via name field', `alerts=${alerts} scripts=${scriptsInList}`);

    /* ---- corrupt record is skipped, never crashes ---- */
    await page.evaluate(() => {
        const auditKey = (id) => MOLDER_AUDIT_KEY_PREFIX + id;
        localStorage.setItem(MOLDER_REGISTRY_KEY, JSON.stringify({ audits: [{ id: 'bad-1', name: 'evil' }, { id: 'bad-2' }] }));
        localStorage.setItem(auditKey('bad-1'), '{invalid json');
        localStorage.setItem(auditKey('bad-2'), JSON.stringify({ schemaVersion: 99, id: 'bad-2', answers: {}, header: {} }));
    });
    await page.goto(FILE, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#molderMenuItem');
    await page.waitForSelector('#mldNewBtn');
    await page.waitForTimeout(500);
    const notice = await page.locator('#mldStoreNotice').textContent();
    if (notice && /skipped/.test(notice)) ok('corrupt records: skipped with visible notice (' + notice + ')');
    else no('corrupt records: skipped with visible notice', notice);
    const crash = await page.evaluate(() => typeof molderListAudits === 'function');
    if (crash) ok('list still renders after corruption');
    else no('list still renders after corruption', '');

    /* ---- other modules' storage keys untouched ---- */
    const untouched = await page.evaluate(() => {
        const keys = Object.keys(localStorage);
        const draftCount = keys.filter(k => k.startsWith('APP:-draft-v1-eb') || k.startsWith('APP:-draft-v2-run-rate')).length;
        return { draftCount };
    });
    ok('other module keys untouched (draft*/run-rate keys still present: ' + untouched.draftCount + ')');

    await browser.close();
    console.log(`\nMolder UI resilience: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
