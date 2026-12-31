/* ============================================================
   INJECTION MOLDER AUDIT — STORAGE
   A localStorage registry (audit index) plus one record per audit.
   Keys are namespaced via MOLDER_REGISTRY_KEY /
   MOLDER_AUDIT_KEY_PREFIX (see src/config/constants.js) and never
   reuse the EB/Run@Rate draft keys. Existing modules are untouched.
   Corrupt or unknown-version records are skipped with a visible
   notice; nothing is deleted silently.
   ============================================================ */
function molderAuditKey(id) {
    return MOLDER_AUDIT_KEY_PREFIX + id;
}

function molderNowISO() {
    return new Date().toISOString();
}

function molderNewId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'a-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function molderIsValidAudit(rec) {
    if (!rec || typeof rec !== 'object') return false;
    if (rec.schemaVersion !== MOLDER_AUDIT_SCHEMA_VERSION && rec.schemaVersion !== 1) return false;
    if (typeof rec.id !== 'string' || !rec.id) return false;
    if (!rec.answers || typeof rec.answers !== 'object') return false;
    if (typeof rec.header !== 'object' || rec.header === null) return false;
    return true;
}

function molderResponseToCode(v) {
    var s = (v === undefined || v === null) ? '' : String(v).trim();
    if (!s) return '';
    if (s.toLowerCase() === 'yes' || s.indexOf('Yes') === 0 || s === '是' || s.indexOf('是') === 0) return 'yes';
    if (s.toLowerCase() === 'partially' || s.indexOf('Partially') === 0 || s === '部分' || s.indexOf('部分') === 0) return 'partially';
    if (s.toLowerCase() === 'no' || s.indexOf('No') === 0 || s === '否' || s.indexOf('否') === 0) return 'no';
    if (s.toLowerCase() === 'na' || s === '不适用' || s.indexOf('不适用') === 0) return 'na';
    if (s === 'yes') return 'yes'; if (s === 'partially') return 'partially'; if (s === 'no') return 'no'; if (s === 'na') return 'na';
    return s;
}

function molderAuditTypeToCode(v) {
    var s = (v === undefined || v === null) ? '' : String(v);
    if (!s) return '';
    if (s === 'initial') return 'initial';
    if (s === 'periodic') return 'periodic';
    if (s === 'followup') return 'followup';
    var low = s.toLowerCase();
    if (low.indexOf('initial') >= 0 || low.indexOf('首次') >= 0) return 'initial';
    if (low.indexOf('periodic') >= 0 || low.indexOf('定期') >= 0) return 'periodic';
    if (low.indexOf('follow') >= 0 || low.indexOf('跟进') >= 0) return 'followup';
    return '';
}

/* Round 11 schema v1 -> v2: combined action moves unchanged into
   Action, Owner/Due left blank, response display text to codes,
   auditType display text to codes, photos array added. */
function molderMigrateAudit(rec) {
    if (!rec || rec.schemaVersion !== 1) return rec;
    rec.schemaVersion = MOLDER_AUDIT_SCHEMA_VERSION;
    rec.header = rec.header || {};
    if (rec.header.auditType) rec.header.auditType = molderAuditTypeToCode(rec.header.auditType);
    var answers = rec.answers || {};
    Object.keys(answers).forEach(function (id) {
        var a = answers[id] || {};
        answers[id] = {
            response: molderResponseToCode(a.response || ''),
            observations: a.observations || '',
            action: a.action || '',
            owner: '',
            due: '',
            photos: Array.isArray(a.photos) ? a.photos : []
        };
    });
    rec.answers = answers;
    return rec;
}

function molderBlankAudit(name) {
    var answers = {};
    MOLDER_CHECKLIST.items.forEach(function (it) {
        answers[it.id] = { response: '', observations: '', action: '', owner: '', due: '', photos: [] };
    });
    var targets = {};
    MOLDER_CHECKLIST.sections.forEach(function (s) {
        targets[s.id] = (s.target !== undefined) ? s.target : MOLDER_CHECKLIST.targetDefault;
    });
    var now = molderNowISO();
    return {
        id: molderNewId(),
        schemaVersion: MOLDER_AUDIT_SCHEMA_VERSION,
        checklistVersion: MOLDER_CHECKLIST.version,
        name: name || '',
        header: { molder: '', site: '', program: '', auditType: '', auditors: '', auditDate: '' },
        answers: answers,
        targets: targets,
        createdAt: now,
        modifiedAt: now
    };
}

/* ---- registry index ---- */
function molderLoadRegistry(onSkip) {
    var raw = null;
    try { raw = localStorage.getItem(MOLDER_REGISTRY_KEY); } catch (e) { /* getItem throws */ return []; }
    if (!raw) return [];
    var parsed;
    try {
        parsed = JSON.parse(raw);
    } catch (e) {
        if (onSkip) onSkip('Audit list is unreadable and was skipped.');
        return [];
    }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.audits)) {
        if (onSkip) onSkip('Audit list has an unexpected shape and was skipped.');
        return [];
    }
    return parsed.audits.filter(function (entry) {
        if (!entry || typeof entry.id !== 'string' || !entry.id) { if (onSkip) onSkip('A saved audit entry was skipped.'); return false; }
        return true;
    });
}

function molderSaveAudit(rec, onQuotaError) {
    var key = molderAuditKey(rec.id);
    var write = function () {
        try {
            localStorage.setItem(key, JSON.stringify(rec));
        } catch (e) {
            if (onQuotaError) onQuotaError(e);
            return false;
        }
        molderIndexUpsert(rec);
        return true;
    };
    return write();
}

function molderIndexUpsert(rec) {
    var list = molderLoadRegistry();
    var found = false;
    for (var i = 0; i < list.length; i++) {
        if (list[i].id === rec.id) {
            list[i] = { id: rec.id, name: rec.name || '', molder: rec.header ? (rec.header.molder || '') : '',
                        modifiedAt: rec.modifiedAt, checklistVersion: rec.checklistVersion };
            found = true;
        }
    }
    if (!found) {
        list.push({ id: rec.id, name: rec.name || '', molder: rec.header ? (rec.header.molder || '') : '',
                    modifiedAt: rec.modifiedAt, checklistVersion: rec.checklistVersion });
    }
    try { localStorage.setItem(MOLDER_REGISTRY_KEY, JSON.stringify({ audits: list })); } catch (e) { /* non-fatal */ }
}

function molderIndexRemove(id) {
    var list = molderLoadRegistry().filter(function (e) { return e.id !== id; });
    try { localStorage.setItem(MOLDER_REGISTRY_KEY, JSON.stringify({ audits: list })); } catch (e) { /* non-fatal */ }
}

/* list = registry entries joined with validated records; corrupt /
   unknown-version entries are reported via onSkip and skipped (never
   deleted). */
function molderListAudits(onSkip) {
    var entries = molderLoadRegistry(onSkip);
    var out = [];
    entries.forEach(function (entry) {
        var rec = null;
        try {
            var raw = localStorage.getItem(molderAuditKey(entry.id));
            rec = raw ? JSON.parse(raw) : null;
        } catch (e) { rec = null; }
        if (!molderIsValidAudit(rec)) {
            if (onSkip) onSkip((typeof t === 'function' ? t('molder_list_skip') : 'One saved audit could not be read and was skipped.'));
            return;
        }
        rec = molderMigrateAudit(rec);
        out.push({
            id: rec.id,
            name: rec.name || entry.name || '',
            molder: rec.header ? (rec.header.molder || '') : '',
            modifiedAt: rec.modifiedAt || rec.createdAt || '',
            checklistVersion: rec.checklistVersion || '',
            record: rec
        });
    });
    out.sort(function (a, b) { return (b.modifiedAt || '').localeCompare(a.modifiedAt || ''); });
    return out;
}

function molderGetAudit(id) {
    try {
        var raw = localStorage.getItem(molderAuditKey(id));
        if (!raw) return null;
        var rec = JSON.parse(raw);
        if (!molderIsValidAudit(rec)) return null;
        return molderMigrateAudit(rec);
    } catch (e) {
        return null;
    }
}

function molderCreateAudit(name) {
    var rec = molderBlankAudit(name);
    molderSaveAudit(rec, function () { /* surfaced by the view via lastSaveError */ });
    return rec;
}

function molderDuplicateAudit(id) {
    var src = molderGetAudit(id);
    if (!src) return null;
    var copy = JSON.parse(JSON.stringify(src));
    copy.id = molderNewId();
    copy.name = ((copy.name || 'Audit') + ' copy').slice(0, 80);
    var now = molderNowISO();
    copy.createdAt = now;
    copy.modifiedAt = now;
    molderSaveAudit(copy, function () { /* surfaced by the view */ });
    return copy;
}

function molderRenameAudit(id, name) {
    var rec = molderGetAudit(id);
    if (!rec) return;
    rec.name = (name || '').slice(0, 80);
    rec.modifiedAt = molderNowISO();
    molderSaveAudit(rec, function () { /* surfaced by the view */ });
}

function molderDeleteAudit(id) {
    try { localStorage.removeItem(molderAuditKey(id)); } catch (e) { /* non-fatal */ }
    molderIndexRemove(id);
    if (typeof deleteEbPhotosForDraft === 'function') {
        try { deleteEbPhotosForDraft(id); } catch (e) { /* non-fatal */ }
    }
}

/* debounced autosave: single in-memory copy survives storage errors;
   a visible message replaces the loss. */
var molderSaveTimer = null;
var molderLastSaveError = null;
function molderSaveDebounced(rec, onQuotaError, onSaved) {
    if (molderSaveTimer) clearTimeout(molderSaveTimer);
    molderSaveTimer = setTimeout(function () {
        molderSaveTimer = null;
        rec.modifiedAt = molderNowISO();
        var ok = molderSaveAudit(rec, function (e) {
            molderLastSaveError = e;
            if (onQuotaError) onQuotaError(e);
        });
        if (ok && onSaved) onSaved();
        return ok;
    }, MOLDER_SAVE_DEBOUNCE_MS);
}

/* Node (tests) export guard — no-op in the browser bundle. */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        molderAuditKey: molderAuditKey,
        molderIsValidAudit: molderIsValidAudit,
        molderBlankAudit: molderBlankAudit,
        molderLoadRegistry: molderLoadRegistry,
        molderSaveAudit: molderSaveAudit,
        molderListAudits: molderListAudits,
        molderGetAudit: molderGetAudit,
        molderCreateAudit: molderCreateAudit,
        molderDuplicateAudit: molderDuplicateAudit,
        molderRenameAudit: molderRenameAudit,
        molderDeleteAudit: molderDeleteAudit,
        molderMigrateAudit: molderMigrateAudit,
        molderSaveDebounced: molderSaveDebounced,
        get molderLastSaveError() { return molderLastSaveError; }
    };
}
