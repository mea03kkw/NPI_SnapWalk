#!/usr/bin/env node
/**
 * Molder audit — Excel COM parity (LOCAL ONLY, not part of the standard
 * suite). Requires Microsoft Excel on this machine.
 * Usage (from project root):  node tests/molder-com-parity.js
 *
 * Builds exported workbooks for 10 answer sets (the 3 mandatory +
 * 3 more scenarios + 4 seeded random), opens each in Excel, reads
 * cached values as-stand, runs Application.CalculateFull(), and
 * compares every formula cell with the scoring function (1e-9).
 * Also verifies reopen features (DV / CF / merges / freeze /
 * autofilter / chart) and the special-character round-trip.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadMolderContext, mulberry32, mandatorySets, emptyAnswers, answersFromCells } = require('./molder-harness');

const ctx = loadMolderContext();
const { MOLDER_CHECKLIST } = ctx;

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'molder-com-'));
const sets = mandatorySets(MOLDER_CHECKLIST);
const rng = mulberry32(20261216);
const RESPONSES = MOLDER_CHECKLIST.responses;
function randomAnswers(seed) {
    const r = mulberry32(seed);
    const a = {};
    MOLDER_CHECKLIST.items.forEach(it => {
        const v = r();
        a[it.id] = { response: v < 0.40 ? RESPONSES[0] : v < 0.60 ? RESPONSES[1] : v < 0.80 ? RESPONSES[2] : v < 0.90 ? RESPONSES[3] : '' };
    });
    return a;
}

const jobs = [];
let fileIdx = 0;
function addJob(label, answers) {
    fileIdx++;
    const file = path.join(DIR, `comtest-${fileIdx}.xlsx`);
    const bytes = ctx.buildMolderWorkbook({ answers }, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64);
    fs.writeFileSync(file, Buffer.from(bytes));
    const scored = ctx.scoreMolderAudit(MOLDER_CHECKLIST, { answers });
    jobs.push({ file, label, cells: answersFromCells(scored) });
}
for (const name of ['all-NA', 'one-answered', 'mixed']) addJob('mandatory-' + name, sets[name]); // 3 mandatory
for (const name of ['below-override', 'all-yes', 'empty']) addJob('mandatory-' + name, sets[name]);
for (let i = 0; i < 4; i++) addJob('random-' + (i + 1), randomAnswers(777 + i));

/* special characters file */
const a = emptyAnswers(MOLDER_CHECKLIST);
const tricky = 'A&B <tag> "quotes" \'apos\' — dash — こんにちは 中文 字符, \nnewline here.';
const obs = tricky + ' ' + '长'.repeat(500);
a.A1 = { response: 'Yes 是', observations: obs, action: 'Fix & <verify> "now"' };
const specialFile = path.join(DIR, 'comtest-special.xlsx');
fs.writeFileSync(specialFile, Buffer.from(ctx.buildMolderWorkbook({ answers: a }, MOLDER_CHECKLIST, ctx.MOLDER_TEMPLATE_B64)));

const payload = {
    jobs,
    features: { file: jobs[0].file },
    special: { file: specialFile, cells: { F6: obs, G6: 'Fix & <verify> "now"' } }
};
const jobsFile = path.join(DIR, 'jobs.json');
fs.writeFileSync(jobsFile, JSON.stringify(payload), 'utf8');

console.log(`Molder COM parity: ${jobs.length} files (${fileIdx} sets on ${Object.keys(sets).length} mandatory + 4 random) in ${DIR}`);
let exitCode = 0;
try {
    execFileSync('powershell', [
        '-ExecutionPolicy', 'Bypass', '-File',
        path.join(__dirname, 'molder-com-parity.ps1'),
        '-JobsFile', jobsFile
    ], { stdio: 'inherit', timeout: 420000 });
} catch (e) {
    exitCode = typeof e.status === 'number' ? e.status : 1;
}
console.log('\nMolder COM parity test (Excel COM, local only)');
process.exit(exitCode === 0 ? 0 : 1);
