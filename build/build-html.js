#!/usr/bin/env node
/**
 * Build Script - NPI SnapWalk (internal project code 190E)
 *
 * Assembles the single-file deployment artifact from modular source.
 *
 * Source modules are concatenated and injected into the HTML template
 * to produce dist/index.html plus the versioned copy
 * NPI_SnapWalk_V2.3.17.01.html in the project root, the root index.html
 * used by GitHub Pages, and public/index.html used by Cloudflare Pages.
 *
 * Usage:
 *   node build/build-html.js
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const TEMPLATE = path.join(ROOT, 'src', 'template.html');
const DIST_DIR = path.join(ROOT, 'dist');
const DIST_OUTPUT = path.join(DIST_DIR, 'index.html');
const ROOT_OUTPUT = path.join(ROOT, 'index.html');
const VERSIONED_OUTPUT = path.join(ROOT, 'NPI_SnapWalk_V2.3.17.01.html');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PUBLIC_OUTPUT = path.join(PUBLIC_DIR, 'index.html');

const MODULES = [
    'src/config/app-config.js',
    'src/config/constants.js',
    'src/export/design-tokens.js',
    'src/export/excel-helpers.js',
    'src/calc/rnr-formatters.js',
    'src/calc/run-rate-calc.js',
    'src/state/rnr-factories.js',
    'src/state/persistence-utils.js',
    'src/state/normalization.js',
    'src/main.js',
    /* Injection Molder Audit (phases 1+3, no UI yet). fflate is the
       inlined zip engine (MIT, 0.8.4, vendored UMD). Order: fflate
       first so `fflate` exists before the export module runs. */
    'src/vendor/fflate-0.8.4.umd.js',
    'src/data/molder-checklist-v1.js',
    'src/calc/molder-scoring.js',
    'src/export/molder-export.js',
    'src/state/molder-store.js',
    'src/ui/molder-view.js'
];

/* Section styles injected into the page stylesheet (scoped mld-*). */
const STYLES = [
    'src/styles/molder.css'
];

/* ---- Injection Molder Audit template (embedded base64) ---- */
const MOLDER_TEMPLATE_FILE = 'assets/templates/NPISnapWalk_Injection_Molder_Audit_Checklist_Generic_v1.0.xlsx';
const MOLDER_TEMPLATE_SHA256 = '0C9A7E4FF6F42B9A49D0431FECB94569F2A77A2F9C9BFC6D57556A2C28F08835';

/* Sensitive literal list (company, project, names, internal IDs/URLs):
   lives in the git-ignored local file .local/molder-forbidden.json
   (JSON array of strings, case-insensitive match). NEVER commit it:
   the public repo must not contain those literals. If the file is
   absent, the build prints "local forbidden list not present:
   structural checks only" and continues without the literal scan. */
const MOLDER_FORBIDDEN_LOCAL = path.join(ROOT, '.local', 'molder-forbidden.json');

function readMolderForbiddenLocal() {
    if (!fs.existsSync(MOLDER_FORBIDDEN_LOCAL)) {
        console.log('  local forbidden list not present: structural checks only');
        return null;
    }
    const parsed = JSON.parse(fs.readFileSync(MOLDER_FORBIDDEN_LOCAL, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : parsed.tokens;
    if (!Array.isArray(list) || list.some(s => typeof s !== 'string')) {
        throw new Error('molder template: .local/molder-forbidden.json must be a JSON string array');
    }
    console.log('  local forbidden list: ' + list.length + ' entries');
    return list;
}

/* Standard Office/schema identifiers allowed to appear in the
   template. A GUID-pattern string is rejected unless it is in this
   allowlist. Reasons (verified by XML context):
   - 00000000-… prefixes: deterministic part identifiers Excel assigns
     (identical in the internal source workbook and this template);
   - OOXML extension-namespace URIs (styles.xml, chart1.xml extLst):
     Microsoft-defined ext points;
   - the {…} form is the OOXML ext-URI wrapper. */
const MOLDER_GUID_ALLOWLIST = [
    '00000000-000D-0000-FFFF-FFFF00000000',  // OOXML revision constant
    '9260A510-F301-46a8-8635-F512D64BE5F5',  // Office x15 ext URI (styles)
    'EB79DEF2-80B8-43e5-95BD-54CBDDF9020C',  // Office x14 ext URI (styles)
    'C3380CC4-5D6E-409C-BE32-E72D297353CC',  // chart ext URI
    'CE6537A1-D6FC-4f65-9D91-7224C49458BB',  // chart ext URI
    '7D70FB56-13C8-456B-9A46-C57A20B6F21F',  // Office calc ext URI (wb)
    'B58B0392-4F1F-4190-BB64-5DF3571DCE5F',  // Office calc ext URI (wb)
    '7626C862-2A13-11E5-B345-FEFF819CDC9F',  // Office creation-id class
    'FF2B5EF4-FFF2-40B4-BE49-F238E27FC236',  // Excel-generated drawing object ID
    '00000000-7978-4D0C-BCF6-C9A3BDD47234',  // Excel chart object ID pair
    '00000001-7978-4D0C-BCF6-C9A3BDD47234',
    '140A7094-0E35-4892-8432-C4D2E57EDEB5'   // workbook ext URI (wb)
];
const MOLDER_GUID_RE = /\{?[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\}?/g;
/* http(s) URLs are allowed only inside standard Office/schema
   namespace prefixes. */
const MOLDER_URL_ALLOWLIST = [
    'http://schemas.openxmlformats.org/',
    'http://schemas.microsoft.com/',
    'http://schemas.libreoffice.org/',
    'http://purl.org/',
    'http://www.w3.org/'
];
const MOLDER_URL_RE = /https?:\/\/[^\s"'<>]+/g;
/* Windows path pattern: drive letter + backslash. */
const MOLDER_WINPATH_RE = /[A-Za-z]:\\/;

/* Structural cleanliness of the bundled template (names no company):
   member hygiene, absPath, core-author, GUID and URL allowlists, no
   Windows paths, plus the local literal list when present. Throws on
   the first violation. Returns the member count. */
function verifyMolderClean(buf) {
    const eocdScan = buf.length - 22;
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('molder template: not a zip file (no EOCD)');
    const cdOffsetStart = buf.readUInt32LE(eocd + 16);
    const count = buf.readUInt16LE(eocd + 10);
    const t = [];
    let off = cdOffsetStart;
    for (let e = 0; e < count; e++) {
        const nameLen = buf.readUInt16LE(off + 28);
        const extraLen = buf.readUInt16LE(off + 30);
        const commentLen = buf.readUInt16LE(off + 32);
        const cSize = buf.readUInt32LE(off + 20);
        const method = buf.readUInt16LE(off + 10);
        const localOff = buf.readUInt32LE(off + 42);
        const memberName = buf.slice(off + 46, off + 46 + nameLen).toString('utf8');
        const lhNameLen = buf.readUInt16LE(localOff + 26);
        const lhExtraLen = buf.readUInt16LE(localOff + 28);
        const s = localOff + 30 + lhNameLen + lhExtraLen;
        const raw = buf.slice(s, s + cSize);
        const text = (method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw)).toString('utf8');
        t.push({ name: memberName, text });
        off += 46 + nameLen + extraLen + commentLen;
    }
    const byName = {};
    t.forEach(m => { byName[m.name] = m.text; });

    const fail = msg => { throw new Error('molder template: ' + msg); };
    for (const m of t) {
        if (m.name.startsWith('customXml/')) fail('customXml member present: ' + m.name);
        if (m.name === 'docProps/custom.xml') fail('docProps/custom.xml present');
        if (m.name.startsWith('docMetadata/')) fail('docMetadata member present: ' + m.name);
        if (m.name.startsWith('[trash]/')) fail('unreferenced [trash] member present: ' + m.name);
    }
    if (/absPath/.test(byName['xl/workbook.xml'] || '')) fail('absPath element still present');
    const core = byName['docProps/core.xml'] || '';
    if (!/<dc:creator>NPI SnapWalk<\/dc:creator>/.test(core) ||
        !/<cp:lastModifiedBy>NPI SnapWalk<\/cp:lastModifiedBy>/.test(core)) {
        fail('core creator/lastModifiedBy are not "NPI SnapWalk"');
    }
    const guidAllowed = new Set(MOLDER_GUID_ALLOWLIST.map(g => g.toLowerCase()));
    for (const m of t) {
        for (const gm of m.text.matchAll(MOLDER_GUID_RE)) {
            const g = gm[0].replace(/[{}]/g, '').toLowerCase();
            if (g.startsWith('00000000-')) continue;  // Excel placeholder part IDs
            if (!guidAllowed.has(g)) fail('non-allowlisted GUID ' + gm[0] + ' in ' + m.name);
        }
        for (const um of m.text.matchAll(MOLDER_URL_RE)) {
            if (!MOLDER_URL_ALLOWLIST.some(p => um[0].startsWith(p))) {
                fail('non-schema URL in ' + m.name + ': ' + um[0]);
            }
        }
        if (MOLDER_WINPATH_RE.test(m.text)) fail('Windows path in ' + m.name);
    }
    const local = readMolderForbiddenLocal();
    if (local) {
        for (const m of t) {
            const low = m.text.toLowerCase();
            for (const f of local.map(s => s.toLowerCase())) {
                if (low.includes(f)) fail('forbidden literal "' + f + '" in ' + m.name);
            }
        }
        /* UTF-16 form: a Windows-path twin byte-search equivalent */
        const lowUtf16 = (s) => Array.from(s).map(ch => ch + '\u0000').join('');
        for (const m of t) {
            const u = lowUtf16(m.text.toLowerCase());
            for (const f of local.map(s => s.toLowerCase())) {
                if (u.includes(lowUtf16(f))) fail('forbidden literal (UTF-16) "' + f + '" in ' + m.name);
            }
        }
    }
    return t.length;
}

/* Minimal zip member reader (stored + deflate) for layout checks. */
function readZipMember(buf, name) {
    /* Find End Of Central Directory, then scan the central directory. */
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('not a zip file (no EOCD)');
    let cdOffset = buf.readUInt32LE(eocd + 16);
    const count = buf.readUInt16LE(eocd + 10);
    for (let e = 0; e < count; e++) {
        if (buf.readUInt32LE(cdOffset) !== 0x02014b50) throw new Error('bad central directory');
        const method = buf.readUInt16LE(cdOffset + 10);
        const cSize = buf.readUInt32LE(cdOffset + 20);
        const nameLen = buf.readUInt16LE(cdOffset + 28);
        const extraLen = buf.readUInt16LE(cdOffset + 30);
        const commentLen = buf.readUInt16LE(cdOffset + 32);
        const localOff = buf.readUInt32LE(cdOffset + 42);
        const memberName = buf.slice(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');
        if (memberName === name) {
            const lhNameLen = buf.readUInt16LE(localOff + 26);
            const lhExtraLen = buf.readUInt16LE(localOff + 28);
            const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
            const cdata = buf.slice(dataStart, dataStart + cSize);
            return method === 8 ? zlib.inflateRawSync(cdata)
                                : (method === 0 ? Buffer.from(cdata) : (_ => { throw new Error('zip method ' + method + ' unsupported'); })());
        }
        cdOffset += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error('zip member not found: ' + name);
}

/* Verify the bundled template's layout matches the molder checklist
   cell map: for every section header row the A cell must be the
   empty header cell (style s="22") and the B cell its title
   (style s="23"); for every item row the A cell must be a shared
   string whose text is the item id in this section (style s="24"). */
function verifyMolderLayout(buf) {
    const sheet2 = readZipMember(buf, 'xl/worksheets/sheet2.xml').toString('utf8');
    const shared = readZipMember(buf, 'xl/sharedStrings.xml').toString('utf8');
    const sst = [];
    const siRe = /<si>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = siRe.exec(shared)) !== null) {
        const runRe = /<t[^>]*>([^<]*)<\/t>/g;
        let r, text = '';
        while ((r = runRe.exec(m[1])) !== null) text += r[1];
        sst.push(text);
    }
    const dataSrc = fs.readFileSync(path.join(ROOT, 'src', 'data', 'molder-checklist-v1.js'), 'utf8');
    const sections = [...dataSrc.matchAll(/\{ id: "([A-I])", headerRow: (\d+), summaryRow: (\d+)/g)]
        .map(x => ({ id: x[1], headerRow: +x[2] }));
    const items = [...dataSrc.matchAll(/\{ id: "([A-I]\d+)", section: "([A-I])", row: (\d+)/g)]
        .map(x => ({ id: x[1], section: x[2], row: +x[3] }));
    if (sections.length !== 9 || items.length !== 41) {
        throw new Error('molder layout: expected 9 sections / 41 items, got ' +
            sections.length + ' / ' + items.length);
    }
    for (const s of sections) {
        if (!sheet2.includes('<c r="A' + s.headerRow + '" s="22"/>') ||
            !sheet2.includes('<c r="B' + s.headerRow + '" s="23"')) {
            throw new Error('molder layout: section header row ' + s.headerRow + ' mismatch');
        }
    }
    const letters = {}, itemRe = /<c r="A(\d+)" s="24" t="s"><v>(\d+)<\/v><\/c>/g;
    while ((m = itemRe.exec(sheet2)) !== null) letters[m[1]] = sst[+m[2]];
    for (const it of items) {
        if (letters[it.row] !== it.id) {
            throw new Error('molder layout: item at row ' + it.row + ' expected "' + it.id +
                '" got "' + (letters[it.row] || '') + '"');
        }
    }
    return { sections: sections.length, items: items.length };
}

function molderTemplateSnippet() {
    const buf = fs.readFileSync(path.join(ROOT, MOLDER_TEMPLATE_FILE));
    const hash = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
    if (hash !== MOLDER_TEMPLATE_SHA256) {
        console.error('ERROR: Molder template hash mismatch.');
        console.error('  expected ' + MOLDER_TEMPLATE_SHA256);
        console.error('  actual   ' + hash);
        process.exit(1);
    }
    const layout = verifyMolderLayout(buf);
    const members = verifyMolderClean(buf);
    console.log('  Molder template: hash OK, layout OK (' +
        layout.sections + ' sections / ' + layout.items + ' items)');
    console.log('  Molder template: structural clean (' + members + ' members)' +
        (fs.existsSync(MOLDER_FORBIDDEN_LOCAL) ? ', literal scan OK' : ''));
    return '/* Generated by build: embedded Injection Molder Audit template (generic v1.0), ' +
        'SHA-256 verified, structural clean. */\nvar MOLDER_TEMPLATE_B64 = "' + buf.toString('base64') + '";';
}

const PLACEHOLDER = '/* __BUILD_MODULES__ */';

function build() {
    if (!fs.existsSync(TEMPLATE)) {
        console.error('ERROR: Template not found at', TEMPLATE);
        process.exit(1);
    }
    const template = fs.readFileSync(TEMPLATE, 'utf8');

    if (!template.includes(PLACEHOLDER)) {
        console.error('ERROR: Placeholder "' + PLACEHOLDER + '" not found in template.');
        process.exit(1);
    }

    const parts = [];
    for (const mod of MODULES) {
        const fullPath = path.join(ROOT, mod);
        if (!fs.existsSync(fullPath)) {
            console.error('ERROR: Module not found:', fullPath);
            process.exit(1);
        }
        parts.push(fs.readFileSync(fullPath, 'utf8'));
    }
    /* Embedded molder template (base64), hash- and layout-verified. */
    parts.push(molderTemplateSnippet());
    const assembled = parts.join('\n\n');

    /* Styles injected into the template stylesheet placeholder. */
    const STYLES_PLACEHOLDER = '/* __BUILD_STYLES__ */';
    let output = template;
    if (output.includes(STYLES_PLACEHOLDER)) {
        const styleParts = [];
        for (const styleMod of STYLES) {
            const fullPath = path.join(ROOT, styleMod);
            if (!fs.existsSync(fullPath)) {
                console.error('ERROR: Style module not found:', fullPath);
                process.exit(1);
            }
            styleParts.push(fs.readFileSync(fullPath, 'utf8'));
        }
        output = output.replace(STYLES_PLACEHOLDER, () => styleParts.join('\n\n'));
    }
    output = output.replace(PLACEHOLDER, assembled);

    fs.mkdirSync(DIST_DIR, { recursive: true });
    fs.writeFileSync(DIST_OUTPUT, output, 'utf8');
    fs.writeFileSync(ROOT_OUTPUT, output, 'utf8');
    fs.writeFileSync(VERSIONED_OUTPUT, output, 'utf8');
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
    fs.writeFileSync(PUBLIC_OUTPUT, output, 'utf8');

    const ICONS_SRC = path.join(ROOT, 'assets', 'icons');
    const R9_ASSETS_SRC = path.join(ROOT, 'assets', 'pixel-r9');
    const copyDir = (from, to) => {
        if (!fs.existsSync(from)) return;
        fs.mkdirSync(to, { recursive: true });
        for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
            const source = path.join(from, entry.name);
            const target = path.join(to, entry.name);
            if (entry.isDirectory()) copyDir(source, target);
            else fs.copyFileSync(source, target);
        }
    };
    const copyFile = (from, to) => {
        if (!fs.existsSync(from)) return;
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(from, to);
    };

    copyDir(ICONS_SRC, path.join(PUBLIC_DIR, 'assets', 'icons'));
    copyDir(ICONS_SRC, path.join(DIST_DIR, 'assets', 'icons'));
    copyDir(R9_ASSETS_SRC, path.join(PUBLIC_DIR, 'assets', 'pixel-r9'));
    copyDir(R9_ASSETS_SRC, path.join(DIST_DIR, 'assets', 'pixel-r9'));
    copyFile(path.join(PUBLIC_DIR, 'manifest.webmanifest'), path.join(DIST_DIR, 'manifest.webmanifest'));
    copyFile(path.join(PUBLIC_DIR, 'manifest.webmanifest'), path.join(ROOT, 'manifest.webmanifest'));
    copyFile(path.join(ROOT, 'favicon.ico'), path.join(PUBLIC_DIR, 'favicon.ico'));
    copyFile(path.join(ROOT, 'favicon.ico'), path.join(DIST_DIR, 'favicon.ico'));

    const r9Refs = [...new Set(output.match(/assets\/pixel-r9\/[A-Za-z0-9_.\/-]+/g) || [])];
    const missingR9 = r9Refs.filter(p => !fs.existsSync(path.join(ROOT, p)));
    if (missingR9.length) {
        console.error('ERROR: Missing R9 assets referenced by the template:');
        for (const p of missingR9) console.error('  ' + p);
        process.exit(1);
    }
    for (const outDir of [PUBLIC_DIR, DIST_DIR]) {
        const missingCopied = r9Refs.filter(p => !fs.existsSync(path.join(outDir, p)));
        if (missingCopied.length) {
            console.error('ERROR: R9 assets missing from ' + outDir + ':');
            for (const p of missingCopied) console.error('  ' + p);
            process.exit(1);
        }
    }

    const lines = output.split('\n').length;
    console.log('Build complete.');
    console.log('  Output:     ' + DIST_OUTPUT);
    console.log('  Pages root: ' + ROOT_OUTPUT);
    console.log('  Versioned:  ' + VERSIONED_OUTPUT);
    console.log('  CF Pages:   ' + PUBLIC_OUTPUT);
    console.log('  Lines:      ' + lines);
    console.log('  Size:       ' + (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1) + ' KB');
    console.log('  Modules concatenated: ' + MODULES.length);
}

/* Node (tests) export guard — does not run the build on require. */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        MOLDER_TEMPLATE_SHA256: MOLDER_TEMPLATE_SHA256,
        verifyMolderClean: verifyMolderClean,
        verifyMolderLayout: verifyMolderLayout
    };
}
if (require.main === module) build();
