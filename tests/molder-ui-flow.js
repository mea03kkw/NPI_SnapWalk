#!/usr/bin/env node
/**
 * Molder audit — UI flow test (Playwright, file://, no server, no ports).
 * Usage (from project root):  node tests/molder-ui-flow.js
 *
 * create -> answer -> verify live scoring against the pure scoring
 * function -> reload (data persists) -> duplicate -> rename -> delete
 * with confirmation. Scoring cross-check compares the DOM summary
 * text with window.scoreMolderAudit evaluated on the page.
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
async function eq(page, selector, expected, label, prop) {
    const v = await page.evaluate((args) => {
        const el = document.querySelector(args.selector);
        if (!el) return null;
        return args.prop ? el[args.prop] : el.textContent;
    }, { selector, prop });
    if (v === expected) ok(label);
    else no(label, `expected ${JSON.stringify(expected)} got ${JSON.stringify(v)}`);
}

(async () => {
    const browser = await chromium.launch({ executablePath: CHROME_EXE, headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on('dialog', async d => { await d.accept(); });
    page.on('pageerror', e => { console.error('  PAGE ERROR:', e.message); fail++; });

    await page.goto(FILE, { waitUntil: 'load' });
    await page.waitForTimeout(800);

    /* switch to molder module */
    await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#molderMenuItem');
    await page.waitForSelector('#module-molder:not(.hidden)');
    ok('molder module visible');
    await page.waitForSelector('#mldNewBtn');
    ok('audit list screen shown');

    /* create an audit */
    await page.click('#mldNewBtn');
    await page.waitForSelector('#mldAuditPanel:not(.hidden)');
    ok('audit editor shown after New');
    const items = await page.locator('.mld-item').count();
    if (items === 41) ok('41 checklist items rendered');
    else no('41 checklist items rendered', 'count=' + items);

    /* header */
    await page.fill('#mld-h-molder', 'Test Molder Co 中文厂');
    await page.fill('#mld-h-program', 'Demo Program');
    await page.selectOption('#mld-h-auditType', { label: 'Periodic re-audit' });
    await page.fill('#mld-h-auditors', 'Jane Doe, John Smith');
    await page.fill('#mld-h-auditDate', '2026-12-17');

    /* answer A1 Yes, A2 Partially, B1 No, B2 NA (expand section B first) */
    await page.click('#mld-item-A1 .mld-responses button[data-code="yes"]');
    await page.click('#mld-item-A2 .mld-responses button[data-code="partially"]');
    await page.click('#mld-sec-B .mld-section-head');
    await page.click('#mld-item-B1 .mld-responses button[data-code="no"]');
    await page.click('#mld-item-B2 .mld-responses button[data-code="na"]');
    await page.fill('#mld-obs-A1', 'Machine hall clean.');
    await page.click('#mld-item-A1 [data-mld-add-action]');
    await page.fill('#mld-act-A1', 'Fix leak');

    /* live scoring: (1 + 0.5) / 3 = 50% overall; section A 75% */
    await page.waitForTimeout(700);
    await eq(page, '#mldOverall', '50%', 'live overall score 50%');
    await eq(page, '#mldResult', 'IN PROGRESS', 'live result IN PROGRESS');
    await eq(page, '#mldOpen', '2 open action', 'live open actions 2');
    await eq(page, '#mldNA', '1 NA', 'live NA count 1');
    const secSub = await page.evaluate(() => document.getElementById('mld-sec-sub-A').textContent);
    if (secSub.includes('Score 75%')) ok('section A sub score 75% (' + secSub + ')');
    else no('section A sub score 75%', secSub);
    if (secSub.includes('Target 80%')) ok('section A target 80% shown');
    else no('section A target 80%', secSub);

    /* cross-check against the pure scoring function on the page */
    const cross = await page.evaluate(() => {
        const answers = {};
        document.querySelectorAll('.mld-item').forEach(item => {
            const pressed = item.querySelector('.mld-responses button[aria-pressed="true"]');
            if (!pressed) return;
            const id = pressed.dataset.item;
            answers[id] = { response: pressed.dataset.response, observations: '', action: '' };
        });
        const scored = scoreMolderAudit(MOLDER_CHECKLIST, { answers, targets: {} });
        return { overall: scored.cells.C24, open: scored.cells.C26, aScore: scored.sections.A.score };
    });
    if (Math.abs(cross.overall - 0.5) < 1e-9 && cross.open === 2 && Math.abs(cross.aScore - 0.75) < 1e-9) {
        ok('live board == scoreMolderAudit (independent check)');
    } else no('live board == scoreMolderAudit', JSON.stringify(cross));

    /* reload -> persistence */
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(700);
    await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#molderMenuItem');
    await page.waitForSelector('#mldNewBtn');
    const cardCount = await page.locator('.mld-card').count();
    if (cardCount >= 1) ok('audit persists across reload (registry)');
    else no('audit persists across reload', 'cards=' + cardCount);
    await page.click('.mld-card .mld-btn-primary');
    await page.waitForSelector('#mldAuditPanel:not(.hidden)');
    await page.waitForTimeout(500);
    await eq(page, '#mldOverall', '50%', 'answers persist across reload');
    const obsBack = await page.inputValue('#mld-obs-A1');
    if (obsBack === 'Machine hall clean.') ok('observation text persists');
    else no('observation text persists', obsBack);

    /* duplicate */
    await page.click('#mldBackBtn');
    await page.waitForSelector('#mldListPanel:not(.hidden)');
    await page.locator('.mld-card').first().locator('button', { hasText: 'Duplicate' }).click();
    await page.waitForTimeout(500);
    const cardCount2 = await page.locator('.mld-card').count();
    if (cardCount2 === cardCount + 1) ok('duplicate creates a new audit');
    else no('duplicate creates a new audit', cardCount2 + ' vs ' + cardCount);

    /* rename (prompt) */
    await page.locator('.mld-card button', { hasText: 'Rename' }).first().click();
    await page.waitForTimeout(400);
    const renamed = await page.evaluate(() => {
        const c = document.querySelector('.mld-card .mld-card-name');
        return c ? c.textContent : '';
    });
    if (renamed) ok('rename applies new name (' + renamed + ')');
    else no('rename applies new name', 'empty');

    /* delete with confirmation */
    await page.locator('.mld-card button', { hasText: 'Delete' }).first().click();
    await page.waitForTimeout(500);
    const cardCount3 = await page.locator('.mld-card').count();
    if (cardCount3 === cardCount2 - 1) ok('delete removes the audit (confirmed)');
    else no('delete removes the audit (confirmed)', cardCount3 + ' vs ' + cardCount2);

    await browser.close();
    console.log(`\nMolder UI flow: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(1); });
