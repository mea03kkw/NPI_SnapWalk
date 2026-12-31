#!/usr/bin/env node
/**
 * Molder audit — scoring unit tests (pure logic, no server, no Excel).
 * Usage (from project root):  node tests/molder-scoring.js
 *
 * Covers: all-NA audit, one answered item, mixed answers, a No that
 * pulls one section below target while the overall score is above
 * target (result must be BELOW TARGET), all Yes, empty audit, and
 * per-item score mapping.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { MOLDER_CHECKLIST, MOLDER_RESPONSES } = require('../src/data/molder-checklist-v1.js');
const { scoreMolderAudit, molderItemScore, MOLDER_STATUS } = require('../src/calc/molder-scoring.js');

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }
function eq(actual, expected, label) {
    if (actual === expected) ok(label);
    else no(label, `expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`);
}
function near(actual, expected, label) {
    if (typeof actual === 'number' && Math.abs(actual - expected) < 1e-9) ok(label);
    else no(label, `expected ~${expected} got ${actual}`);
}

function emptyAnswers() {
    const a = {};
    MOLDER_CHECKLIST.items.forEach(it => { a[it.id] = { response: '' }; });
    return a;
}
function setAll(a, resp) {
    Object.keys(a).forEach(id => { a[id] = { response: resp }; });
    return a;
}

/* --- per-item score mapping --- */
eq(molderItemScore('Yes 是'), 1, 'item score Yes = 1');
eq(molderItemScore('Partially 部分'), 0.5, 'item score Partially = 0.5');
eq(molderItemScore('No 否'), 0, 'item score No = 0');
eq(molderItemScore('NA 不适用'), 'NA', 'item score NA = "NA"');
eq(molderItemScore(''), '', 'item score blank = ""');
eq(MOLDER_RESPONSES.length, 4, 'four response values');
eq(MOLDER_RESPONSES[0], 'Yes 是', 'response value exact (Yes)');
eq(MOLDER_RESPONSES[3], 'NA 不适用', 'response value exact (NA)');

/* --- data sanity --- */
eq(MOLDER_CHECKLIST.items.length, 41, '41 items');
eq(MOLDER_CHECKLIST.sections.length, 9, '9 sections');
eq(new Set(MOLDER_CHECKLIST.items.map(i => i.id)).size, 41, 'unique item ids');
eq(MOLDER_CHECKLIST.items[0].id, 'A1', 'first item A1');
eq(MOLDER_CHECKLIST.items[40].id, 'I3', 'last item I3');

/* --- empty audit --- */
{
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: emptyAnswers() });
    eq(r.cells.I22, '', 'empty: overall score blank');
    eq(r.cells.K13, MOLDER_STATUS.IN_PROGRESS, 'empty: section A IN PROGRESS');
    eq(r.cells.K22, MOLDER_STATUS.IN_PROGRESS, 'empty: total IN PROGRESS');
    eq(r.cells.C25, MOLDER_STATUS.IN_PROGRESS, 'empty: result IN PROGRESS');
    eq(r.cells.C26, 0, 'empty: open actions 0');
    eq(r.chart.scores.every(s => s === null), true, 'empty: chart scores all null');
    eq(r.itemScores[6], '', 'empty: E6 blank');
}

/* --- all NA --- */
{
    const a = setAll(emptyAnswers(), 'NA 不适用');
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: a });
    eq(r.cells.I22, '', 'all-NA: overall score blank');
    eq(r.cells.K13, MOLDER_STATUS.NA_ONLY, 'all-NA: section A status NA only');
    eq(r.cells.K22, MOLDER_STATUS.NA_ONLY, 'all-NA: total status NA only');
    /* generic v1.0 template: C25 has an I22="" branch, so an all-NA
       audit no longer reports MEETS TARGET (verified in Excel COM). */
    eq(r.cells.C25, MOLDER_STATUS.NA_ONLY, 'all-NA: result NA only (not MEETS TARGET)');
    eq(r.itemScores[6], 'NA', 'all-NA: E6 = "NA"');
    eq(r.cells.C26, 0, 'all-NA: open actions 0');
}

/* --- one answered item --- */
{
    const a = emptyAnswers();
    a.A1 = { response: 'Yes 是' };
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: a });
    eq(r.cells.I13, 1, 'one answered: section A score 1.0 (only answered item counts)');
    eq(r.cells.K13, MOLDER_STATUS.IN_PROGRESS, 'one answered: A still IN PROGRESS (A2 unanswered)');
    eq(r.itemScores[6], 1, 'one answered: E6 = 1');
    eq(r.itemScores[7], '', 'one answered: E7 blank');
    eq(r.cells.C25, MOLDER_STATUS.IN_PROGRESS, 'one answered: result IN PROGRESS');
}

/* --- all Yes --- */
{
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: setAll(emptyAnswers(), 'Yes 是') });
    eq(r.cells.I22, 1, 'all Yes: overall 1.0');
    eq(r.cells.K22, MOLDER_STATUS.MEETS_TARGET, 'all Yes: total MEETS');
    eq(r.cells.C25, MOLDER_STATUS.MEETS_TARGET, 'all Yes: result MEETS');
    eq(r.cells.C26, 0, 'all Yes: open actions 0');
    eq(r.chart.scores.every(s => s === 1), true, 'all Yes: chart scores all 1');
}

/* --- mixed answers --- */
{
    const a = emptyAnswers();
    a.A1 = { response: 'Yes 是' }; a.A2 = { response: 'Partially 部分' };
    a.B1 = { response: 'No 否' }; a.B2 = { response: 'NA 不适用' };
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: a });
    eq(r.cells.I13, 0.75, 'mixed: section A (1 + 0.5) / 2 = 0.75');
    near(r.cells.I14, 0, 'mixed: section B 0 / 1 = 0 (NA excluded)');
    eq(r.cells.K13, MOLDER_STATUS.BELOW_TARGET, 'mixed: A complete at 2/2 with 0.75 < 0.8 -> BELOW TARGET');
    eq(r.cells.K14, MOLDER_STATUS.IN_PROGRESS, 'mixed: B IN PROGRESS (B3/B4 unanswered)');
    eq(r.cells.C26, 2, 'mixed: open actions = 1 Partially + 1 No = 2');
}

/* --- No pulls one section below target while overall above target --- */
{
    const a = setAll(emptyAnswers(), 'Yes 是');
    /* section B (4 items): one No, rest Yes -> 3/4 = 0.75 < 0.8 BELOW,
       but overall (41-1)/(40) stays above 0.8 -> result must be BELOW. */
    a.B1 = { response: 'No 否' };
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: a });
    eq(r.cells.I14, 0.75, 'below-override: section B score 0.75');
    eq(r.cells.K14, MOLDER_STATUS.BELOW_TARGET, 'below-override: B BELOW TARGET');
    if (r.cells.I22 >= 0.8) ok('below-override: overall still >= 0.8 (' + r.cells.I22.toFixed(3) + ')');
    else no('below-override: overall still >= 0.8', 'got ' + r.cells.I22);
    eq(r.cells.C25, MOLDER_STATUS.BELOW_TARGET, 'below-override: result BELOW TARGET despite overall');
    eq(r.cells.K13, MOLDER_STATUS.MEETS_TARGET, 'below-override: section A still MEETS');
}

/* --- target editability (per-section targets) --- */
{
    const a = emptyAnswers();
    a.A1 = { response: 'Partially 部分' }; a.A2 = { response: 'Yes 是' }; // 0.75
    const r = scoreMolderAudit(MOLDER_CHECKLIST, { answers: a, targets: { A: 0.7 } });
    eq(r.cells.K13, MOLDER_STATUS.MEETS_TARGET, 'targets: A at 0.75 MEETS with lowered 0.7 target');
    const r2 = scoreMolderAudit(MOLDER_CHECKLIST, { answers: a, targets: { A: 0.9 } });
    eq(r2.cells.K13, MOLDER_STATUS.BELOW_TARGET, 'targets: A at 0.75 BELOW with 0.9 target');
}

console.log(`\nMolder scoring: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
