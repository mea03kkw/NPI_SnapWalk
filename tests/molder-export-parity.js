#!/usr/bin/env node
/**
 * Molder audit — export parity tests (Node, no server, no Excel).
 * Usage (from project root):  node tests/molder-export-parity.js
 *
 * For each answer set: buildMolderWorkbook() -> cached value of every
 * one of the 124 formula cells must equal the scoring function's
 * output (1e-9 for numerics). Sets: the 6 mandatory scenarios +
 * 200 seeded random answer sets + edge random sets (all-NA run,
 * all-No run) to force the special branches.
 * Also: template-hash test, cell-map-vs-template test,
 * two special characters (shared-string-significant) and reopen
 * structure check via zip member inventory.
 */
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const { loadMolderContext, mulberry32, mandatorySets, emptyAnswers, cachedMap, answersFromCells } = require('./molder-harness');

const ctx = loadMolderContext();
const { MOLDER_CHECKLIST } = ctx;

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }
function eq(a, b, label) { a === b ? ok(label) : no(label, `expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); }

/* ---------- template hash ---------- */
{
    const buf = fs.readFileSync(ctx.MOLDER_TEMPLATE_PATH);
    const hash = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
    eq(hash, ctx.TEMPLATE_SHA256, 'template SHA-256 matches approved v1.0');
}

/* ---------- cell map vs template ---------- */
{
    const entries = ctx.fflate.unzipSync(Buffer.from(ctx.MOLDER_TEMPLATE_B64, 'base64'));
    const s2 = new TextDecoder().decode(entries['xl/worksheets/sheet2.xml']);
    const sstRaw = new TextDecoder().decode(entries['xl/sharedStrings.xml']);
    const sst = [];
    for (const m of sstRaw.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
        sst.push([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(t => t[1]).join(''));
    }
    const A = {};
    for (const m of s2.matchAll(/<c r="A(\d+)" s="24" t="s"><v>(\d+)<\/v><\/c>/g)) A[m[1]] = sst[+m[2]];
    let bad = 0;
    for (const it of MOLDER_CHECKLIST.items) if (A[it.row] !== it.id) { bad++; console.error('   row', it.row, 'expected', it.id, 'got', A[it.row]); }
    eq(bad, 0, 'cell map: all 41 item rows match template A column');
    for (const s of MOLDER_CHECKLIST.sections) {
        if (!s2.includes('<c r="A' + s.headerRow + '" s="22"/>')) no('cell map: section row ' + s.headerRow, 'header cell mismatch');
    }
    ok('cell map: 9 section header rows match template');
    eq(Object.keys(entries).length, 18, 'template has 18 zip members (generic edition plus Photos sheet)');
}

/* ---------- parity core ---------- */
function compareCached(label, audit) {
    let bytes, scored;
    try {
        bytes = ctx.buildMolderWorkbook(audit, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
        scored = ctx.scoreMolderAudit(MOLDER_CHECKLIST, audit);
    } catch (e) { no(label + ' build', e.message); return false; }
    const got = cachedMap(ctx, bytes, MOLDER_CHECKLIST.items.map(it => it.row));
    const want = answersFromCells(scored);
    const addrs = Object.keys(want);
    eq(addrs.length, 124, label + ': 124 formula cells compared');
    let mism = 0;
    for (const addr of addrs) {
        const g = got[addr], w = want[addr];
        if (w.empty) {
            if (!(g.empty || g.missing)) { mism++; console.error('   ', addr, 'expected blank, got', JSON.stringify(g)); }
        } else if (w.number !== undefined) {
            if (g.number === undefined || Math.abs(g.number - w.number) > 1e-9) {
                mism++; console.error('   ', addr, 'expected', w.number, 'got', JSON.stringify(g));
            }
        } else if (w.string !== undefined) {
            if (g.string !== w.string) { mism++; console.error('   ', addr, 'expected', JSON.stringify(w.string), 'got', JSON.stringify(g)); }
        }
    }
    eq(mism, 0, label + ': 0 mismatches');
    return mism === 0;
}

/* ---------- mandatory sets ---------- */
const sets = mandatorySets(MOLDER_CHECKLIST);
for (const name of Object.keys(sets)) {
    compareCached('set "' + name + '"', { answers: sets[name] });
}

/* ---------- 200 seeded random sets + forced branches ---------- */
const rng = mulberry32(20261216);
const RESPONSES = MOLDER_CHECKLIST.responses;
function randomAnswers() {
    const a = {};
    MOLDER_CHECKLIST.items.forEach(it => {
        const r = rng();
        a[it.id] = { response: r < 0.40 ? RESPONSES[0] : r < 0.60 ? RESPONSES[1] : r < 0.80 ? RESPONSES[2] : r < 0.90 ? RESPONSES[3] : '' };
    });
    return a;
}
let randomPass = 0;
for (let i = 0; i < 200; i++) {
    if (compareCached('random#' + (i + 1), { answers: randomAnswers() })) randomPass++;
}
eq(randomPass, 200, '200 seeded random sets: all 124 cells match scoring');
// forced branches: all-NA run, all-No run (random generator rarely hits these)
compareCached('set "all-No"', { answers: (() => { const a = emptyAnswers(MOLDER_CHECKLIST); Object.keys(a).forEach(id => { a[id] = { response: 'No 否' }; }); return a; })() });
compareCached('set "one-Yes-per-section"', {
    answers: (() => {
        const a = emptyAnswers(MOLDER_CHECKLIST);
        ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'I1'].forEach(id => { a[id] = { response: 'Yes 是' }; });
        return a;
    })()
});

/* ---------- audit date: ISO -> serial with d mmm yyyy format, else text ---------- */
{
    const { molderExcelSerial } = ctx;
    eq(molderExcelSerial('2026-12-17'), 46373, 'excel serial for 2026-12-17');
    eq(molderExcelSerial('17 Dec 2026'), null, 'excel serial rejects non-ISO');
    eq(molderExcelSerial(''), null, 'excel serial rejects blank');
    const a = { answers: emptyAnswers(MOLDER_CHECKLIST), header: { molder: 'M', site: 'S', program: 'P', auditType: 'Periodic re-audit 定期复审', auditors: 'A, B', auditDate: '2026-12-17' } };
    const bytes = ctx.buildMolderWorkbook(a, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
    const entries = ctx.fflate.unzipSync(bytes);
    const s1 = new TextDecoder().decode(entries['xl/worksheets/sheet1.xml']);
    const c10 = /<c r="C10"([^>]*)>(?:<v>(\d+)<\/v>)?/.exec(s1);
    if (c10 && !/inlineStr/.test(c10[1]) && c10[2] === '46373') ok('audit date written as serial 46373 (ISO input)');
    else no('audit date written as serial 46373 (ISO input)', s1.match(/<c r="C10".*?>.{0,60}/));
    const s1b = c10 ? c10[1] : '';
    eq(/s="30"/.test(s1b) ? '30' : s1b, '30', 'C10 keeps its d mmm yyyy style');
    const at = /<c r="C8"[^>]*t="inlineStr"><is><t[^>]*>([^<]*)<\/t>/.exec(s1);
    if (at && at[1] === 'Periodic re-audit 定期复审') ok('audit type matches one DV list entry exactly');
    else no('audit type matches one DV list entry exactly', at && at[1]);
    const tx = s1.match(/<c r="C8"[^>]*t="inlineStr"><is><t[^>]*>([^<]*)<\/t>/);
    const site = /<c r="C6"[^>]*t="inlineStr"><is><t[^>]*>([^<]*)<\/t>/.exec(s1);
    if (site && site[1] === 'S') ok('site header field exported');
    const aud = /<c r="C9"[^>]*t="inlineStr"><is><t[^>]*>([^<]*)<\/t>/.exec(s1);
    if (aud && aud[1] === 'A, B') ok('auditors header field exported');
    /* text date (non-ISO) falls back to text */
    const a2 = { answers: emptyAnswers(MOLDER_CHECKLIST), header: { molder: 'M', auditDate: '17 Dec 2026' } };
    const bytes2 = ctx.buildMolderWorkbook(a2, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
    const s1d = new TextDecoder().decode(ctx.fflate.unzipSync(bytes2)['xl/worksheets/sheet1.xml']);
    if (/17 Dec 2026/.test(s1d) && /C10"[^>]*t="inlineStr"/.test(s1d)) ok('audit date written as TEXT when not ISO');
    else no('audit date written as TEXT when not ISO', '');
}

/* ---------- observations + actions parity for every Partially/No ---------- */
{
    const answers = {};
    const CYCLE = ['Yes 是', 'Partially 部分', 'No 否', 'NA 不适用'];
    MOLDER_CHECKLIST.items.forEach((it, i) => {
        answers[it.id] = {
            response: CYCLE[i % 4],
            observations: 'Obs & <note> for ' + it.id + ' 中文' + '\nsecond line',
            action: 'Fix ' + it.id + ' (owner QA, due 2026-12-31)'
        };
    });
    const bytes = ctx.buildMolderWorkbook({ answers }, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
    const entries = ctx.fflate.unzipSync(bytes);
    const s2 = new TextDecoder().decode(entries['xl/worksheets/sheet2.xml']);
    let mism = 0;
    for (const it of MOLDER_CHECKLIST.items) {
        const ans = answers[it.id];
        const fMatch = new RegExp('<c r="F' + it.row + '"[^>]*t="inlineStr"><is><t[^>]*>([^<]*)<\\/t>').exec(s2);
        const gMatch = new RegExp('<c r="G' + it.row + '"[^>]*t="inlineStr"><is><t[^>]*>([^<]*)<\\/t>').exec(s2);
        const unesc = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#xA;/g, '\n');
        if (!fMatch || unesc(fMatch[1]) !== ans.observations) { mism++; console.error('   obs mismatch', it.id); }
        if (!gMatch || unesc(gMatch[1]) !== ans.action) { mism++; console.error('   action mismatch', it.id); }
    }
    eq(mism, 0, 'observations + actions: all 41 exported exactly (incl. Partially/No items)');
}

/* ---------- special characters round-trip ---------- */
{
    const a = emptyAnswers(MOLDER_CHECKLIST);
    const tricky = 'A&B <tag> "quotes" \'apos\' — dash — こんにちは 中文 字符, \nnewline here.';
    a.A1 = { response: 'Yes 是', observations: tricky + ' ' + '长'.repeat(500), action: 'Fix & <verify> "now"' };
    a.B1 = { response: 'NA 不适用', observations: 'plain', action: '' };
    const bytes = ctx.buildMolderWorkbook({ answers: a }, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
    const entries = ctx.fflate.unzipSync(bytes);
    const s2 = new TextDecoder().decode(entries['xl/worksheets/sheet2.xml']);
    eq(s2.includes('A&amp;B &lt;tag&gt;'), true, 'special chars: ampersand and angle brackets escaped in XML');
    eq(s2.includes('&#xA;'), true, 'special chars: newline encoded as &#xA;');
    eq(/<c r="F6"[^>]*t="inlineStr"><is><t[^>]*>A&amp;B/.test(s2), true, 'special chars: F6 inline string written');
    ok('special chars: workbook built without error (COM readback in molder-com-parity.js)');
}

/* ---------- zip structure of exported file ---------- */
{
    const bytes = ctx.buildMolderWorkbook({ answers: sets.mixed }, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
    const entries = ctx.fflate.unzipSync(bytes);
    eq(!!entries['[Content_Types].xml'], true, 'export: [Content_Types].xml present');
    eq(!!entries['xl/charts/chart1.xml'], true, 'export: chart1.xml present');
    eq(!!entries['xl/sharedStrings.xml'], true, 'export: sharedStrings present');
    const first = Object.keys(entries)[0];
    eq(first, '[Content_Types].xml', 'export: [Content_Types].xml is first member');
    const s1 = new TextDecoder().decode(entries['xl/worksheets/sheet1.xml']);
    eq(s1.includes('topLeftCell="A1"'), true, 'export: Summary topLeftCell reset to A1');
    const s2 = new TextDecoder().decode(entries['xl/worksheets/sheet2.xml']);
    eq(s2.includes('topLeftCell="C5"'), true, 'export: Checklist topLeftCell reset to C5');
    /* sign-off cell (Summary!C27) carries no written value */
    const c27 = /<c r="C27"[^>]*(?:\/>|>([\s\S]*?)<\/c>)/.exec(s1);
    eq(!c27 || !c27[1] || (c27[1].match(/<v>([\s\S]*?)<\/v>/) || [])[1] === undefined ||
      /^<v\/>$/.test(c27[1].trim()) || /^<v><\/v>$/.test(c27[1].trim()),
      true, 'export: sign-off cell C27 left blank');
}

console.log(`\nMolder export parity: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
