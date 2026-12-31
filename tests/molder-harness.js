#!/usr/bin/env node
/**
 * Molder audit — shared Node test harness.
 * Loads the vendored fflate, the checklist data module, the scoring
 * module and the export module into a single vm context (the same
 * concatenation the browser bundle produces), so tests exercise the
 * exact code the page runs, with no DOM and no server.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(ROOT, 'assets', 'templates',
    'NPISnapWalk_Injection_Molder_Audit_Checklist_Generic_v1.0.xlsx');
const TEMPLATE_SHA256 = '0C9A7E4FF6F42B9A49D0431FECB94569F2A77A2F9C9BFC6D57556A2C28F08835';

function loadMolderContext() {
    const ctx = vm.createContext({
        TextDecoder, TextEncoder, atob, btoa, console,
        self: undefined
    });
    for (const file of [
        'src/vendor/fflate-0.8.4.umd.js',
        'src/data/molder-checklist-v1.js',
        'src/calc/molder-scoring.js',
        'src/export/molder-export.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
    }
    if (typeof ctx.buildMolderWorkbook !== 'function') {
        throw new Error('harness: buildMolderWorkbook not defined in context');
    }
    if (typeof ctx.fflate === 'undefined' || typeof ctx.fflate.unzipSync !== 'function') {
        throw new Error('harness: fflate not defined in context');
    }
    ctx.MOLDER_TEMPLATE_B64 = fs.readFileSync(TEMPLATE_PATH).toString('base64');
    ctx.MOLDER_TEMPLATE_PATH = TEMPLATE_PATH;
    ctx.TEMPLATE_SHA256 = TEMPLATE_SHA256;
    ctx.__ROOT = ROOT;
    return ctx;
}

/* Deterministic PRNG (mulberry32) for seeded random answer sets. */
function mulberry32(seed) {
    return function () {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const RESPONSES = ['Yes 是', 'Partially 部分', 'No 否', 'NA 不适用', ''];

function emptyAnswers(data) {
    const a = {};
    data.items.forEach(it => { a[it.id] = { response: '' }; });
    return a;
}

/* The six mandatory answer sets (unit-test scenarios reused in parity). */
function mandatorySets(data) {
    const mk = () => emptyAnswers(data);
    const allNa = mk(); Object.keys(allNa).forEach(id => { allNa[id] = { response: 'NA 不适用' }; });
    const one = mk(); one.A1 = { response: 'Yes 是' };
    const mixed = mk();
    mixed.A1 = { response: 'Yes 是' }; mixed.A2 = { response: 'Partially 部分' };
    mixed.B1 = { response: 'No 否' }; mixed.B2 = { response: 'NA 不适用' };
    const below = mk();
    Object.keys(below).forEach(id => { below[id] = { response: 'Yes 是' }; });
    below.B1 = { response: 'No 否' };   /* B = 3/4 below target, overall >= 0.8 */
    const allYes = mk(); Object.keys(allYes).forEach(id => { allYes[id] = { response: 'Yes 是' }; });
    const empty = mk();
    return { 'all-NA': allNa, 'one-answered': one, 'mixed': mixed,
             'below-override': below, 'all-yes': allYes, 'empty': empty };
}

/* Extract cached value for one formula cell from sheet XML. */
function cellCache(xml, addr) {
    const re = new RegExp('<c r="' + addr + '"[^>]*(?:/>|>([\\s\\S]*?)</c>)');
    const m = re.exec(xml);
    if (!m) return { missing: true };
    if (m[1] === undefined) return { empty: true };      /* self-closing cell */
    const pre = m[0].slice(0, m[0].indexOf('>') + 1);
    const vmatch = /<v>([\s\S]*?)<\/v>/.exec(m[1]);
    if (!vmatch || vmatch[1] === '') return { empty: true };
    const raw = vmatch[1];
    if (/t="str"/.test(pre)) return { string: raw.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') };
    const n = Number(raw);
    if (!Number.isNaN(n) && /^[0-9.eE+-]+$/.test(raw)) return { number: n };
    return { raw: raw };
}

/* Full cached-value map of a built workbook (124 formula cells).
   Keys: 'S:C13' (Summary) and 'E:6' (Checklist score column). */
function cachedMap(ctx, bytes, itemRows) {
    const entries = ctx.fflate.unzipSync(bytes);
    const dec = u8 => new TextDecoder('utf-8').decode(u8);
    const s1 = dec(entries['xl/worksheets/sheet1.xml']);
    const s2 = dec(entries['xl/worksheets/sheet2.xml']);
    const map = {};
    for (let r = 13; r <= 22; r++) {
        ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'K'].forEach(c => { map['S:' + c + r] = cellCache(s1, c + r); });
    }
    ['C24', 'C25', 'C26'].forEach(a => { map['S:' + a] = cellCache(s1, a); });
    itemRows.forEach(row => { map['E:' + row] = cellCache(s2, 'E' + row); });
    return map;
}

function answersFromCells(scored) {
    /* scoring output -> expected cached-value record per address */
    const out = {};
    const wrap = v => v === '' ? { empty: true }
        : typeof v === 'number' ? { number: v }
        : { string: v };
    for (const addr of Object.keys(scored.cells)) out['S:' + addr] = wrap(scored.cells[addr]);
    for (const row of Object.keys(scored.itemScores)) out['E:' + row] = wrap(scored.itemScores[row]);
    return out;
}

module.exports = { loadMolderContext, mulberry32, mandatorySets, emptyAnswers, cachedMap, answersFromCells, TEMPLATE_PATH, TEMPLATE_SHA256 };
