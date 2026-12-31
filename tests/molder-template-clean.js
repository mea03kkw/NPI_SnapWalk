#!/usr/bin/env node
/**
 * Molder audit — template cleanliness test (Node, no server).
 * Usage (from project root):  node tests/molder-template-clean.js
 *
 * 1) Runs after `node build/build-html.js`:
 *    - the bundled template passes build-html.js's verifyMolderClean():
 *      structural rules (member hygiene, absPath, core author, GUID and
 *      URL allowlists, no Windows paths) plus the git-ignored local
 *      literal list when present ("local forbidden list not present:
 *      structural checks only" when it is);
 *    - the built index.html and the base64 template embedded in it
 *      contain no literal from the local list (if present);
 * 2) Proves the build-time guard fails the build on a violation: the
 *    poison string is generated at test time from the local list
 *    (or a neutral dummy when the list is absent); verifyMolderClean()
 *    must throw on the poisoned buffer.
 *
 * No sensitive literal is committed by this test.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MOLDER_TEMPLATE_SHA256, verifyMolderClean, verifyMolderLayout } = require('../build/build-html.js');
const { loadMolderContext } = require('./molder-harness');

let pass = 0, fail = 0;
function ok(label) { pass++; console.log('  PASS', label); }
function no(label, detail) { fail++; console.error('  FAIL', label, detail || ''); }

const ROOT = path.resolve(__dirname, '..');
const ctx = loadMolderContext();
const templateBuf = fs.readFileSync(path.join(ROOT, 'assets', 'templates',
    'NPISnapWalk_Injection_Molder_Audit_Checklist_Generic_v1.0.xlsx'));

/* local literal list (git-ignored, may be absent) */
const LOCAL = path.join(ROOT, '.local', 'molder-forbidden.json');
const LOCAL_TOKENS = (() => {
    if (!fs.existsSync(LOCAL)) return null;
    const j = JSON.parse(fs.readFileSync(LOCAL, 'utf8'));
    return (j.tokens || []).map(s => String(s).toLowerCase());
})();

/* ---- positive: the bundled template passes the build guard ---- */
try {
    const members = verifyMolderClean(templateBuf);
    ok(`bundled template clean (${members} members, ${LOCAL_TOKENS ? LOCAL_TOKENS.length + ' local literal(s)' : 'no local list'})`);
} catch (e) { no('bundled template clean', e.message); }

try {
    const l = verifyMolderLayout(templateBuf);
    ok(`bundled template layout OK (${l.sections} sections / ${l.items} items)`);
} catch (e) { no('bundled template layout', e.message); }

const hash = crypto.createHash('sha256').update(templateBuf).digest('hex').toUpperCase();
if (hash === MOLDER_TEMPLATE_SHA256) ok('bundled template hash matches build constant');
else no('bundled template hash matches build constant', `expected ${MOLDER_TEMPLATE_SHA256} got ${hash}`);

/* ---- negative: the guard must FAIL the build on a violation ----
   Poison is generated at test time (never committed): either the
   first literal from the local list, or a neutral dummy GUID when
   the list is absent. */
{
    const poison = LOCAL_TOKENS ? LOCAL_TOKENS[0] : '12345678-1234-1234-1234-1234567890ab';
    const poisoned = ctx.fflate.zipSync({
        'xl/dummy.xml': new TextEncoder().encode('<x>' + poison + '</x>'),
        '[Content_Types].xml': new TextEncoder().encode('<Types/>')
    });
    let threw = null;
    try { verifyMolderClean(Buffer.from(poisoned)); } catch (e) { threw = e.message; }
    if (threw) ok(`build guard fails on poisoned template ("${threw}")`);
    else no('build guard fails on poisoned template', 'no throw');
}

/* ---- the built page (must exist, from node build/build-html.js) ---- */
const pagePath = path.join(ROOT, 'dist', 'index.html');
if (!fs.existsSync(pagePath)) {
    no('built page exists (run node build/build-html.js)', 'missing ' + pagePath);
} else {
    const page = fs.readFileSync(pagePath, 'utf8');
    const b64 = /var MOLDER_TEMPLATE_B64 = "([A-Za-z0-9+/=]+)";/.exec(page);
    if (!b64) no('built page embeds template (MOLDER_TEMPLATE_B64)', 'not found');
    else {
        ok('built page embeds template (MOLDER_TEMPLATE_B64)');
        if (LOCAL_TOKENS) {
            const entries = ctx.fflate.unzipSync(Buffer.from(b64[1], 'base64'));
            let hits = 0;
            for (const name of Object.keys(entries)) {
                const text = new TextDecoder().decode(entries[name]).toLowerCase();
                for (const f of LOCAL_TOKENS) if (text.includes(f)) {
                    hits++; console.error('   hit', JSON.stringify(f), 'in embedded member', name);
                }
            }
            if (hits === 0) ok('embedded template: zero local-list hits');
            else no('embedded template: zero local-list hits', hits + ' hits');
        } else { console.log('  inc: local list absent — embedded literal scan skipped'); }
    }
    if (LOCAL_TOKENS) {
        let stripped = page.replace(/var MOLDER_TEMPLATE_B64 = "([A-Za-z0-9+/=]+)";/, 'var MOLDER_TEMPLATE_B64 = "<B64>";');
        const low = stripped.toLowerCase();
        let hits = 0;
        for (const f of LOCAL_TOKENS) {
            if (low.includes(f)) { hits++; console.error('   hit', JSON.stringify(f), 'in built page'); }
        }
        if (hits === 0) ok('built page (sans base64): zero local-list hits');
        else no('built page (sans base64): zero local-list hits', hits + ' hits');
    } else { console.log('  inc: local list absent — built-page literal scan skipped'); }
}

console.log(`\nMolder template clean: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
