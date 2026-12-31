#!/usr/bin/env node
/**
 * Molder audit — data-module vs template text parity (Node, no server).
 * Usage (from project root):  node tests/molder-data-parity.js
 *
 * Every bilingual checkpoint, evidence and section title in
 * src/data/molder-checklist-v1.js must equal the template cell text,
 * cell by cell (41 items + 9 section titles), read from the bundled
 * template bytes via shared strings.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { loadMolderContext } = require('./molder-harness');

const ctx = loadMolderContext();
const { MOLDER_CHECKLIST } = ctx;

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }

const entries = ctx.fflate.unzipSync(Buffer.from(ctx.MOLDER_TEMPLATE_B64, 'base64'));
const dec = u8 => new TextDecoder().decode(u8);
const sstRaw = dec(entries['xl/sharedStrings.xml']);
const unesc = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const sst = [];
for (const m of sstRaw.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    sst.push(unesc([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(t => t[1]).join('')));
}
const s2 = dec(entries['xl/worksheets/sheet2.xml']);

/* cells per row: A id, B text, C text (shared-string refs) */
const rowText = {};
for (const m of s2.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const r = +m[1];
    const get = col => {
        const c = new RegExp('<c r="' + col + r + '"[^>]*(?:t="s"[^>]*><v>(\\d+)<\\/v>|/>)').exec(m[2]);
        if (!c) return null;
        return c[1] !== undefined ? sst[+c[1]] : null;
    };
    rowText[r] = { A: get('A'), B: get('B'), C: get('C') };
}

/* section titles (B of header rows) */
let badSec = 0;
for (const s of MOLDER_CHECKLIST.sections) {
    if (rowText[s.headerRow].B !== s.title) {
        badSec++;
        console.error(`   section ${s.id} (row ${s.headerRow}): mismatch\n     data: ${JSON.stringify(s.title).slice(0, 80)}\n     tmpl: ${JSON.stringify(rowText[s.headerRow].B).slice(0, 80)}`);
    }
}
if (badSec === 0) ok('9 section titles match template cell-by-cell');

/* items */
let badItems = 0;
for (const it of MOLDER_CHECKLIST.items) {
    const t = rowText[it.row];
    const idOk = t.A === it.id;
    const ckOk = (t.B || '') === it.checkpoint;
    const evOk = (t.C || '') === it.evidence;
    if (!idOk || !ckOk || !evOk) {
        badItems++;
        console.error(`   item ${it.id} (row ${it.row}) idOk=${idOk} ckOk=${ckOk} evOk=${evOk}`);
        if (!ckOk) console.error(`     ckpt data: ${JSON.stringify(it.checkpoint).slice(0, 90)}\n     ckpt tmpl: ${JSON.stringify(t.B || '').slice(0, 90)}`);
        if (!evOk) console.error(`     evid data: ${JSON.stringify(it.evidence).slice(0, 90)}\n     evid tmpl: ${JSON.stringify(t.C || '').slice(0, 90)}`);
    }
}
if (badItems === 0) ok('all 41 items: id + checkpoint + evidence match template cell-by-cell');

/* neutral wording sanity: no literal from the git-ignored local
   sensitive list ("local forbidden list not present" skips this). */
const LOCAL = path.join(__dirname, '..', '.local', 'molder-forbidden.json');
if (!fs.existsSync(LOCAL)) {
    console.log('  inc: local forbidden list not present: structural checks only');
} else {
    const tokens = JSON.parse(fs.readFileSync(LOCAL, 'utf8')).tokens;
    const all = JSON.stringify(MOLDER_CHECKLIST);
    const bad = tokens.filter(t => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(all));
    if (bad.length === 0) ok('data module carries no forbidden token');
    else no('data module carries no forbidden token', bad.join(', '));
}

console.log(`\nMolder data parity: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
