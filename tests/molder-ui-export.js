#!/usr/bin/env node
/**
 * Molder audit — export-from-UI + offline test (Playwright, file://).
 * Usage (from project root):  node tests/molder-ui-export.js
 *
 * 1) Builds an audit in the UI, clicks the export button, captures the
 *    download, and compares every one of the 124 formula-cell caches
 *    with scoreMolderAudit. Three answer sets: mixed, all-NA, all-Yes.
 * 2) Repeats the export with all network requests blocked.
 * 3) Takes the Step-6 screenshots (360 px + desktop) into the scratch
 *    preview folder (not the repo).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');
const { loadMolderContext, mulberry32, cachedMap, answersFromCells } = require('./molder-harness');

const FILE = 'file:///' + path.resolve(__dirname, '..', 'public', 'index.html').replace(/\\/g, '/');
const CHROME_EXE = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(os.tmpdir(), 'kilo', 'snapwalk-study', 'preview');
const ctx = loadMolderContext();
const { MOLDER_CHECKLIST } = ctx;

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }

const ITEMS = MOLDER_CHECKLIST.items;
const itemMap = {};
ITEMS.forEach(it => { itemMap[it.id] = it.section; });

async function answerAll(page, answers) {
    for (const it of ITEMS) {
        const resp = (answers[it.id] || {}).response;
        if (!resp) continue;
        const head = '#mld-sec-' + it.section + ' .mld-section-head';
        if (!await page.locator(head).getAttribute('aria-expanded').then(v => v === 'true')) {
            await page.locator(head).click();
        }
        await page.locator('#mld-item-' + it.id + ' .mld-responses button')
            .filter({ hasText: resp }).first().click();
    }
}

async function buildAndExport(page, label, answers, setHeader) {
    await page.locator('#mldNewBtn').click();
    await page.waitForSelector('#mldAuditPanel:not(.hidden)');
    if (setHeader) {
        await page.fill('#mld-h-molder', 'Test Molder Co');
        await page.fill('#mld-h-program', 'Demo Program');
        await page.fill('#mld-h-auditDate', '2026-12-17');
    }
    await answerAll(page, answers);
    await page.waitForTimeout(700);
    const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('#barExportBtn').click()
    ]);
    const file = path.join(OUT, `EXPORTTEST_UI_${label}.xlsx`);
    await download.saveAs(file);
    return file;
}

function compareExport(file, answers) {
    const bytes = fs.readFileSync(file);
    const scored = ctx.scoreMolderAudit(MOLDER_CHECKLIST, { answers, targets: {} }, 'en');
    const got = cachedMap(ctx, bytes, ITEMS.map(it => it.row));
    const want = answersFromCells(scored);
    let mism = 0;
    for (const addr of Object.keys(want)) {
        const g = got[addr], w = want[addr];
        if (w.empty) { if (!(g.empty || g.missing)) { mism++; console.error('   ', addr, 'expected blank'); } }
        else if (w.number !== undefined) {
            if (g.number === undefined || Math.abs(g.number - w.number) > 1e-9) { mism++; console.error('   ', addr, 'expected', w.number, 'got', JSON.stringify(g)); }
        } else if (g.string !== w.string) { mism++; console.error('   ', addr, 'string mismatch'); }
    }
    if (mism === 0) ok(`${file}: 124 cached cells match scoring`);
    else no(`${file}: 124 cached cells match scoring`, mism + ' mismatches');
    return mism === 0;
}

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });

    /* mixed answers through the UI */
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('dialog', async d => { await d.accept(); });
    page.on('pageerror', e => { console.error('  PAGE ERROR:', e.message); fail++; });
    await page.goto(FILE, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#molderMenuItem');
    await page.waitForSelector('#module-molder:not(.hidden)');

    const answers = {};
    Object.keys(itemMap).forEach((id, i) => {
        const r = ['Yes', 'Partially', 'No', 'NA'][i % 4];
        answers[id] = { response: r, observations: id + ' observation', action: id + ' fix' };
    });
    answers.A1 = { response: 'Yes', observations: 'X', action: 'Y' };
    const mixedFile = await buildAndExport(page, 'mixed', answers, true);
    compareExport(mixedFile, answers);

    /* Step-6 screenshots: mixed-answers audit screen + list + summary strip */
    await page.screenshot({ path: path.join(OUT, 'EXPORTTEST_UI_audit_screen.png') });
    await page.locator('#mldBackBtn').click();
    await page.waitForSelector('#mldListPanel:not(.hidden)');
    await page.screenshot({ path: path.join(OUT, 'EXPORTTEST_UI_list_screen.png') });

    /* all-NA via UI */
    const naAnswers = {};
    ITEMS.forEach(it => { naAnswers[it.id] = { response: 'NA', observations: '', action: '' }; });
    const naFile = await buildAndExport(page, 'all-NA', naAnswers, false);
    compareExport(naFile, naAnswers);

    /* ---- offline: new context blocks all http(s) ---- */
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await ctx2.route(/https?:\/\//, r => r.abort());
    const p2 = await ctx2.newPage();
    p2.on('dialog', async d => { await d.accept(); });
    await p2.goto(FILE, { waitUntil: 'load' });
    await p2.waitForTimeout(800);
    await p2.click('#appMenuBtn'); await p2.waitForSelector('#appMenuOverlay:not(.hidden)'); await p2.click('#molderMenuItem');
    await p2.waitForSelector('#mldNewBtn');
    await p2.click('#mldNewBtn');
    await p2.waitForSelector('#mldAuditPanel:not(.hidden)');
    const offAnswers = {};
    ITEMS.forEach(it => { offAnswers[it.id] = { response: 'Yes', observations: '', action: '' }; });
    await answerAll(p2, offAnswers);
    await p2.waitForTimeout(700);
    const [dl2] = await Promise.all([
        p2.waitForEvent('download', { timeout: 15000 }),
        p2.locator('#barExportBtn').click()
    ]);
    const offFile = path.join(OUT, 'EXPORTTEST_UI_offline_allyes.xlsx');
    await dl2.saveAs(offFile);
    compareExport(offFile, offAnswers);
    ok('offline: section and export work with network blocked');

    /* mobile 360 px screenshots + overflow check */
    const ctx3 = await browser.newContext({ viewport: { width: 360, height: 740 }, acceptDownloads: true });
    const p3 = await ctx3.newPage();
    p3.on('dialog', async d => { await d.accept(); });
    await p3.goto(FILE, { waitUntil: 'load' });
    await p3.waitForTimeout(800);
    await p3.click('#appMenuBtn'); await p3.waitForSelector('#appMenuOverlay:not(.hidden)'); await p3.click('#molderMenuItem');
    await p3.waitForSelector('#mldNewBtn');
    await p3.click('#mldNewBtn');
    await p3.waitForSelector('#mldAuditPanel:not(.hidden)');
    await p3.evaluate(() => document.getElementById('mld-sec-A').scrollIntoView());
    await p3.waitForTimeout(400);
    await p3.screenshot({ path: path.join(OUT, 'EXPORTTEST_UI_mobile_360.png'), fullPage: false });
    const overflow = await p3.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow <= 1) ok('mobile 360px: no horizontal overflow (' + overflow + 'px)');
    else no('mobile 360px: no horizontal overflow', overflow + 'px over');

    await browser.close();
    console.log(`\nMolder UI export/offline: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
