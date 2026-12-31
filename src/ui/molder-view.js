/* ============================================================
   INJECTION MOLDER AUDIT — VIEW
   Two screens inside #module-molder: the audit list and the audit
   editor. UI text follows the app language toggle via STRINGS/t().
   Scoring is always computed by src/calc/molder-scoring.js — this
   file adds no scoring. User input only via textContent / value.
   Export runs fully offline (Blob + anchor, no CDN, no FileSaver).
   ============================================================ */
var molderCurrentId = null;
var molderCurrent = null;
var molderCollapsedSections = null;

function molderLang() { return (typeof appLanguage !== 'undefined' && appLanguage === 'zh') ? 'zh' : 'en'; }
function molderText(bilingual) {
    if (!bilingual) return '';
    var s = String(bilingual);
    var nl = s.split('\n');
    if (nl.length > 1) return molderLang() === 'zh' ? nl.slice(1).join('\n') : nl[0];
    var ii = s.indexOf('  ');
    if (ii >= 0) return molderLang() === 'zh' ? s.slice(ii + 2).trim() : s.slice(0, ii).trim();
    return s;
}
function molderT(key) { return (typeof t === 'function') ? t(key) : (key || ''); }
function molderFmt(key, map) {
    var s = molderT(key);
    if (map) Object.keys(map).forEach(function (k) { s = s.split('{' + k + '}').join(map[k]); });
    return s;
}
var MOLDER_CODES = ['yes', 'partially', 'no', 'na'];
function molderResponseLabel(code) {
    if (code === 'yes') return molderT('molder_yes');
    if (code === 'partially') return molderT('molder_partially');
    if (code === 'no') return molderT('molder_no');
    if (code === 'na') return molderT('molder_na');
    return '';
}
function molderResponseCodeForDisplay(display) {
    var s = (display === undefined || display === null) ? '' : String(display).trim();
    if (!s) return '';
    if (s.toLowerCase() === 'yes' || s === '是') return 'yes';
    if (s.toLowerCase() === 'partially' || s === '部分') return 'partially';
    if (s.toLowerCase() === 'no' || s === '否') return 'no';
    if (s.toLowerCase() === 'na' || s === '不适用') return 'na';
    if (s.indexOf('Yes') === 0 || s.indexOf('是') === 0) return 'yes';
    if (s.indexOf('Partially') === 0 || s.indexOf('部分') === 0) return 'partially';
    if (s.indexOf('No') === 0 || s.indexOf('否') === 0) return 'no';
    return 'na';
}
function molderAuditTypeOptions() {
    return [
        { value: 'initial', label: molderT('molder_type_initial') },
        { value: 'periodic', label: molderT('molder_type_periodic') },
        { value: 'followup', label: molderT('molder_type_followup') }
    ];
}
function molderAuditTypeLabel(code) {
    var opts = molderAuditTypeOptions();
    for (var i = 0; i < opts.length; i++) if (opts[i].value === code) return opts[i].label;
    return '';
}

function molderEscapeFilename(s) {
    return String(s || '').replace(/[<>:\"/\\|?*\x00-\x1F]/g, '').trim() ||
        'unknown';
}

/* ---- tiny DOM helpers (no innerHTML with dynamic text) ---- */
function molderEl(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
}

function molderNotice(msg) {
    var box = document.getElementById('mldStoreNotice');
    if (!box) return;
    box.textContent = msg || '';
    box.classList.toggle('show', !!msg);
}

function molderListNotice(msg) {
    var box = document.getElementById('mldListNote');
    if (!box) return;
    box.textContent = msg || '';
}

/* ---- list screen ---- */
function molderRenderList() {
    var list = document.getElementById('mldList');
    if (!list) return;
    molderNotice('');
    list.textContent = '';
    var entries = molderListAudits(function (skipMsg) { molderNotice(skipMsg); });
    if (entries.length === 0) {
        list.appendChild(molderEl('p', 'mld-note', molderT('molder_no_audits')));
        return;
    }
    entries.forEach(function (entry) {
        var card = molderEl('div', 'mld-card');
        card.setAttribute('role', 'listitem');
        var top = molderEl('div', 'mld-card-top');
        top.appendChild(molderEl('span', 'mld-card-name', entry.name || molderT('molder_untitled')));
        var cv = entry.checklistVersion || '';
        /* Display-translated only; the stored version string is unchanged. */
        if (cv === 'generic v1.0') cv = molderLang() === 'zh' ? '通用 v1.0' : 'generic v1.0';
        var meta = molderEl('span', 'mld-card-meta',
            (entry.molder ? entry.molder + ' · ' : '') +
            molderT('molder_modified') + ' ' + ((entry.modifiedAt || '').slice(0, 10) || '—') +
            ' · ' + cv);
        card.appendChild(top);
        card.appendChild(meta);
        var actions = molderEl('div', 'mld-card-actions');
        var openBtn = molderEl('button', 'mld-btn mld-btn-primary', molderT('molder_open'));
        openBtn.type = 'button';
        openBtn.addEventListener('click', function () { molderOpenAudit(entry.id); });
        var dupBtn = molderEl('button', 'mld-btn', molderT('molder_duplicate'));
        dupBtn.type = 'button';
        dupBtn.addEventListener('click', function () {
            var copy = molderDuplicateAudit(entry.id);
            if (copy) { molderRenderList(); molderListNotice(molderFmt('molder_copied', { name: copy.name })); }
        });
        var renBtn = molderEl('button', 'mld-btn', molderT('molder_rename'));
        renBtn.type = 'button';
        renBtn.addEventListener('click', function () { molderRenameFlow(entry.id, entry.name); });
        var delBtn = molderEl('button', 'mld-btn mld-btn-danger', molderT('molder_delete'));
        delBtn.type = 'button';
        delBtn.addEventListener('click', function () { molderDeleteFlow(entry.id, entry.name); });
        actions.appendChild(openBtn); actions.appendChild(dupBtn);
        actions.appendChild(renBtn); actions.appendChild(delBtn);
        card.appendChild(actions);
        list.appendChild(card);
    });
}

function molderRenameFlow(id, currentName) {
    var name = window.prompt(molderT('molder_rename_prompt'), currentName || '');
    if (name === null) return;
    molderRenameAudit(id, name.trim());
    molderRenderList();
}

function molderDeleteFlow(id, name) {
    var ok = window.confirm(molderFmt('molder_delete_confirm', { name: name || molderT('molder_untitled') }));
    if (!ok) return;
    molderDeleteAudit(id);
    if (molderCurrentId === id) { molderCurrentId = null; molderCurrent = null; }
    molderRenderList();
}

function molderNewAudit() {
    var prefix = molderLang() === 'zh' ? '新审核 ' : 'New audit ';
    var rec = molderCreateAudit(prefix + molderNowISO().slice(0, 10));
    molderOpenAudit(rec.id);
}

function molderOpenAudit(id) {
    var rec = molderGetAudit(id);
    if (!rec) { molderNotice('That audit could not be read and was skipped.'); molderRenderList(); return; }
    molderCurrentId = id;
    molderCurrent = rec;
    molderCollapsedSections = {};
    MOLDER_CHECKLIST.sections.forEach(function (s, i) { molderCollapsedSections[s.id] = i !== 0; });
    document.getElementById('mldListPanel').classList.add('hidden');
    document.getElementById('mldAuditPanel').classList.remove('hidden');
    molderRenderEditor();
    if (typeof syncBarExport === 'function') syncBarExport();
    var first = document.querySelector('#mldAuditPanel .mld-btn');
    if (first) first.focus();
}

/* ---- editor screen ---- */
function molderScoreCurrent() {
    return scoreMolderAudit(MOLDER_CHECKLIST, {
        answers: molderCurrent.answers,
        targets: molderCurrent.targets
    }, molderLang());
}

function molderScoreText(score) {
    return score === '' ? '—' : Math.round(score * 100) + '%';
}

function molderStatusClass(status) {
    var S = (typeof molderStatusFor === 'function') ? molderStatusFor(molderLang()) : MOLDER_STATUS;
    if (status === S.MEETS_TARGET || status === MOLDER_STATUS.MEETS_TARGET) return 'mld-status-meets';
    if (status === S.BELOW_TARGET || status === MOLDER_STATUS.BELOW_TARGET) return 'mld-status-below';
    if (status === S.NA_ONLY || status === MOLDER_STATUS.NA_ONLY) return 'mld-status-na';
    return 'mld-status-progress';
}

function molderRenderEditor() {
    var body = document.getElementById('mldBody');
    if (!body || !molderCurrent) return;
    body.textContent = '';
    var rec = molderCurrent;

    /* --- sticky summary strip (compact on mobile, details on tap) --- */
    var summary = molderEl('div', 'mld-summary');
    summary.id = 'mld-summary';
    summary.setAttribute('role', 'region');
    summary.setAttribute('aria-label', molderT('molder_score_summary'));
    /* Pin under the real header height (observed on the page), no gap. */
    var header = document.querySelector('.topbar');
    if (header) summary.style.top = header.getBoundingClientRect().bottom + 'px';
    var topRow = molderEl('div', 'mld-summary-top');
    var overall = molderEl('span', 'mld-overall', '—');
    overall.id = 'mldOverall';
    var answeredEl = molderEl('span', 'mld-answered', '');
    answeredEl.id = 'mldAnswered';
    var S = (typeof molderStatusFor === 'function') ? molderStatusFor(molderLang()) : MOLDER_STATUS;
    var resultEl = molderEl('span', 'mld-result mld-status-progress', S.IN_PROGRESS);
    resultEl.id = 'mldResult';
    var resultNote = molderEl('span', 'mld-result-note', molderT('molder_input_decision'));
    var toggle = molderEl('button', 'mld-toggle', molderT('molder_details'));
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.id = 'mldToggle';
    toggle.addEventListener('click', function () {
        var open = summary.classList.toggle('expanded');
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? molderT('molder_hide') : molderT('molder_details');
    });
    var openTop = molderEl('span', 'mld-collapsed-extra', molderFmt('molder_open_actions', { n: 0 }));
    openTop.id = 'mldOpen';
    var naTop = molderEl('span', 'mld-collapsed-extra', molderFmt('molder_na_count', { n: 0 }));
    naTop.id = 'mldNA';
    topRow.appendChild(overall); topRow.appendChild(resultEl);
    topRow.appendChild(answeredEl); topRow.appendChild(openTop); topRow.appendChild(naTop); topRow.appendChild(toggle);
    var subRow = molderEl('div', 'mld-summary-sub');
    var overAll = molderEl('span', '', molderFmt('molder_overall_target', { n: 80 }));
    overAll.id = 'mldTarget';
    subRow.appendChild(resultNote); subRow.appendChild(overAll);
    var naWarn = molderEl('div', 'mld-na-warn', molderT('molder_na_high'));
    naWarn.id = 'mldNAWarn';
    var details = molderEl('div', 'mld-section-details');
    details.id = 'mldDetails';
    summary.appendChild(topRow); summary.appendChild(subRow); summary.appendChild(naWarn); summary.appendChild(details);
    body.appendChild(summary);

    /* --- header fields --- */
    var headerBox = molderEl('div', 'mld-grid');
    headerBox.id = 'mldHeader';
    var fields = [
        ['molder', molderT('molder_h_molder'), 'text'],
        ['site', molderT('molder_h_site'), 'text'],
        ['program', molderT('molder_h_program'), 'text'],
        ['auditType', molderT('molder_h_type'), 'select'],
        ['auditors', molderT('molder_h_auditors'), 'text'],
        ['auditDate', molderT('molder_h_date'), 'date']
    ];
    fields.forEach(function (f) {
        var box = molderEl('div', 'mld-field' + ((f[0] === 'auditors' || f[0] === 'auditType') ? '' : ''));
        var label = molderEl('label', '', f[1]);
        var input;
        if (f[2] === 'select') {
            input = document.createElement('select');
            var empty = document.createElement('option');
            empty.value = ''; empty.textContent = '—';
            input.appendChild(empty);
            molderAuditTypeOptions().forEach(function (opt) {
                var o = document.createElement('option');
                o.value = opt.value; o.textContent = opt.label;
                input.appendChild(o);
            });
        } else {
            input = document.createElement('input');
            input.type = f[2];
        }
        label.htmlFor = 'mld-h-' + f[0];
        input.id = 'mld-h-' + f[0];
        input.setAttribute('maxlength', f[0] === 'auditors' || f[0] === 'molder' ? '200' : '120');
        input.value = rec.header[f[0]] || '';
        input.addEventListener('input', function () {
            molderCurrent.header[f[0]] = input.value;
            molderTouch();
        });
        box.appendChild(label); box.appendChild(input);
        headerBox.appendChild(box);
    });
    body.appendChild(headerBox);

    /* --- 9 sections x items --- */
    MOLDER_CHECKLIST.sections.forEach(function (sec) {
        body.appendChild(molderSectionElement(sec));
    });

    /* --- export status (single bottom-bar button only) --- */
    var exportRow = molderEl('div', 'mld-export-row');
    var expMsg = molderEl('span', 'mld-export-msg', '');
    expMsg.id = 'mldExportMsg';
    expMsg.setAttribute('role', 'status');
    expMsg.setAttribute('aria-live', 'polite');
    exportRow.appendChild(expMsg);
    body.appendChild(exportRow);

    MOLDER_CHECKLIST.items.forEach(function (it) {
        var ans = rec.answers[it.id] || {};
        if (!Array.isArray(ans.photos)) ans.photos = [];
        rec.answers[it.id] = ans;
        molderRenderPhotos(rec, it.id, ans);
    });
    molderUpdateSummary();
}

function molderSectionElement(sec) {
    var wrap = molderEl('div', 'mld-section');
    wrap.id = 'mld-sec-' + sec.id;
    var collapsed = !!molderCollapsedSections[sec.id];

    var head = molderEl('button', 'mld-section-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', String(!collapsed));
    var arrow = molderEl('span', 'mld-section-arrow', collapsed ? '▸' : '▾');
    var title = molderEl('span', 'mld-section-title', molderText(sec.title));
    var sub = molderEl('span', 'mld-section-sub', '');
    sub.id = 'mld-sec-sub-' + sec.id;
    head.appendChild(title); head.appendChild(arrow); head.appendChild(sub);

    var bodyEl = molderEl('div', 'mld-section-body');
    bodyEl.id = 'mld-sec-body-' + sec.id;
    if (collapsed) bodyEl.classList.add('hidden');
    head.addEventListener('click', function () {
        var nowCollapsed = !molderCollapsedSections[sec.id];
        molderCollapsedSections[sec.id] = nowCollapsed;
        bodyEl.classList.toggle('hidden', nowCollapsed);
        head.setAttribute('aria-expanded', String(!nowCollapsed));
        arrow.textContent = nowCollapsed ? '▸' : '▾';
    });

    var targetRow = molderEl('div', 'mld-target-row');
    var targetLabel = molderEl('label', '', molderT('molder_target'));
    targetLabel.htmlFor = 'mld-target-' + sec.id;
    var targetInput = document.createElement('input');
    targetInput.type = 'number';
    targetInput.min = '0'; targetInput.max = '100'; targetInput.step = '1';
    targetInput.id = 'mld-target-' + sec.id;
    var currentTarget = molderCurrent.targets[sec.id];
    if (currentTarget === undefined || currentTarget === null) currentTarget = sec.target;
    targetInput.value = Math.round(currentTarget * 100);
    targetInput.addEventListener('input', function () {
        var v = parseFloat(targetInput.value);
        if (isNaN(v)) v = 0;
        if (v < 0) v = 0; if (v > 100) v = 100;
        molderCurrent.targets[sec.id] = v / 100;
        molderTouch();
    });
    targetRow.appendChild(targetLabel); targetRow.appendChild(targetInput);
    bodyEl.appendChild(targetRow);

    MOLDER_CHECKLIST.items.filter(function (it) { return it.section === sec.id; }).forEach(function (it) {
        bodyEl.appendChild(molderItemElement(it));
    });

    wrap.appendChild(head);
    wrap.appendChild(bodyEl);
    return wrap;
}

function molderItemElement(it) {
    var rec = molderCurrent;
    var ans = rec.answers[it.id] || { response: '', observations: '', action: '', owner: '', due: '', photos: [] };
    if (ans.owner === undefined) ans.owner = '';
    if (ans.due === undefined) ans.due = '';
    if (!Array.isArray(ans.photos)) ans.photos = [];
    var code = molderResponseCodeForDisplay(ans.response || '');

    var wrap = molderEl('div', 'mld-item');
    wrap.id = 'mld-item-' + it.id;

    var idEl = molderEl('span', 'mld-item-id', it.id);
    var cpWrap = molderEl('div', 'mld-checkpoint', molderText(it.checkpoint || ''));
    var evWrap = molderEl('div', 'mld-evidence', molderText(it.evidence || ''));
    wrap.appendChild(idEl); wrap.appendChild(cpWrap); wrap.appendChild(evWrap);

    var respRow = molderEl('div', 'mld-responses');
    respRow.setAttribute('role', 'group');
    respRow.setAttribute('aria-label', 'Response for ' + it.id);
    MOLDER_CODES.forEach(function (cd) {
        var b = molderEl('button', '', molderResponseLabel(cd));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(code === cd));
        b.dataset.item = it.id;
        b.dataset.response = cd;
        b.dataset.code = cd;
        b.addEventListener('click', function () {
            // Existing re-tap behaviour: tapping the same segment again
            // keeps the same selection (does not clear).
            var newCode = cd;
            rec.answers[it.id] = ans;
            ans.response = newCode;
            code = newCode;
            respRow.querySelectorAll('button').forEach(function (x) {
                x.setAttribute('aria-pressed', String(x.dataset.code === newCode));
                x.classList.toggle('mld-selected', x.dataset.code === newCode);
            });
            wrap.classList.toggle('mld-show-action', newCode === 'no' || newCode === 'partially');
            var addBtn = wrap.querySelector('[data-mld-add-action]');
            var actAll = wrap.querySelector('.mld-action-all');
            var showNow = (newCode === 'no' || newCode === 'partially');
            if (actAll) actAll.style.display = showNow ? '' : 'none';
            if (addBtn) { addBtn.textContent = molderT('molder_add_action'); addBtn.style.display = showNow ? 'none' : ''; }
            molderTouch();
        });
        if (code === cd) b.classList.add('mld-selected');
        respRow.appendChild(b);
    });
    wrap.appendChild(respRow);

    var obsField = molderEl('div', 'mld-field');
    var obsLabel = molderEl('label', '', molderT('molder_observations'));
    obsLabel.htmlFor = 'mld-obs-' + it.id;
    var obs = document.createElement('textarea');
    obs.id = 'mld-obs-' + it.id;
    obs.rows = 2;
    obs.setAttribute('maxlength', '2000');
    obs.value = ans.observations || '';
    obs.addEventListener('input', function () { rec.answers[it.id] = ans; ans.observations = obs.value; molderTouch(); });
    obsField.appendChild(obsLabel); obsField.appendChild(obs);
    wrap.appendChild(obsField);

    // Photos (EB pipeline: compressImage + IndexedDB)
    var photoWrap = molderEl('div', 'mld-photo-wrap');
    var photoGrid = molderEl('div', 'mld-photo-grid');
    photoGrid.id = 'mld-photos-' + it.id;
    var photoCount = molderEl('span', 'mld-photo-count', molderFmt('molder_photo_count', { n: ans.photos.length }));
    var photoInput = document.createElement('input');
    photoInput.type = 'file';
    photoInput.accept = 'image/*';
    photoInput.setAttribute('multiple', '');
    photoInput.id = 'mld-photo-input-' + it.id;
    photoInput.style.display = 'none';
    var photoBtn = molderEl('button', 'mld-btn', molderT('molder_add_photo'));
    photoBtn.type = 'button';
    photoBtn.addEventListener('click', function () { photoInput.click(); });
    photoInput.addEventListener('change', function () {
        var files = photoInput.files ? Array.from(photoInput.files) : [];
        molderAddPhotos(rec, it.id, ans, files, function () { photoInput.value = ''; });
    });
    photoWrap.appendChild(photoCount); photoWrap.appendChild(photoBtn); photoWrap.appendChild(photoInput); photoWrap.appendChild(photoGrid);
    wrap.appendChild(photoWrap);

    // Action / Owner / Due, auto-expanded for No/Partially
    var showAction = (code === 'no' || code === 'partially');
    wrap.classList.toggle('mld-show-action', showAction);
    var actAll = molderEl('div', 'mld-action-all');
    if (!showAction) actAll.style.display = 'none';
    var actField = molderEl('div', 'mld-field mld-field-full');
    var actLabel = molderEl('label', '', molderT('molder_action'));
    actLabel.htmlFor = 'mld-act-' + it.id;
    var act = document.createElement('textarea');
    act.id = 'mld-act-' + it.id;
    act.rows = 2;
    act.setAttribute('maxlength', '500');
    act.value = ans.action || '';
    act.addEventListener('input', function () { rec.answers[it.id] = ans; ans.action = act.value; molderTouch(); });
    actField.appendChild(actLabel); actField.appendChild(act);
    actAll.appendChild(actField);
    var ownDue = molderEl('div', 'mld-owner-due');
    var ownField = molderEl('div', 'mld-field');
    var ownLabel = molderEl('label', '', molderT('molder_owner'));
    ownLabel.htmlFor = 'mld-owner-' + it.id;
    var own = document.createElement('input');
    own.type = 'text'; own.id = 'mld-owner-' + it.id; own.setAttribute('maxlength', '200');
    own.value = ans.owner || '';
    own.addEventListener('input', function () { rec.answers[it.id] = ans; ans.owner = own.value; molderTouch(); });
    ownField.appendChild(ownLabel); ownField.appendChild(own);
    var dueField = molderEl('div', 'mld-field');
    var dueLabel = molderEl('label', '', molderT('molder_due'));
    dueLabel.htmlFor = 'mld-due-' + it.id;
    var due = document.createElement('input');
    due.type = 'date'; due.id = 'mld-due-' + it.id;
    due.value = ans.due || '';
    due.addEventListener('input', function () { rec.answers[it.id] = ans; ans.due = due.value; molderTouch(); });
    dueField.appendChild(dueLabel); dueField.appendChild(due);
    ownDue.appendChild(ownField); ownDue.appendChild(dueField);
    actAll.appendChild(ownDue);
    wrap.appendChild(actAll);
    var addActionBtn = molderEl('button', 'mld-btn', molderT('molder_add_action'));
    addActionBtn.type = 'button';
    addActionBtn.setAttribute('data-mld-add-action', '1');
    if (showAction) addActionBtn.style.display = 'none';
    addActionBtn.addEventListener('click', function () {
        actAll.style.display = '';
        addActionBtn.style.display = 'none';
        wrap.classList.add('mld-action-open');
        if (act) act.focus();
    });
    wrap.appendChild(addActionBtn);

    return wrap;
}

function molderPhotoUid(auditId, itemId) {
    var uid = (itemId || '') + '-' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)));
    return uid.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 80);
}

function molderAddPhotos(rec, itemId, ans, files, done) {
    if (!files || !files.length) { if (done) done(); return; }
    var pending = files.length;
    var remaining = files.length;
    ans.photos = Array.isArray(ans.photos) ? ans.photos : [];
    files.forEach(function (file) {
        var compressFn = (typeof compressImage === 'function') ? compressImage : null;
        var promise = compressFn ? compressImage(file, 'molder') : Promise.resolve(file);
        Promise.resolve(promise).then(function (blob) {
            var uid = molderPhotoUid(rec.id, itemId);
            var entry = { id: uid, name: (file && file.name) ? String(file.name).slice(0, 120) : uid, size: blob ? blob.size : 0 };
            if (blob && typeof saveEbPhoto === 'function') {
                return saveEbPhoto(rec.id, uid, blob).then(function () { return entry; }).catch(function (e) { throw e; });
            }
            return entry;
        }).then(function (entry) {
            ans.photos.push(entry);
            rec.answers[itemId] = ans;
            molderTouch();
            molderRenderPhotos(rec, itemId, ans);
            if (--remaining === 0 && done) done();
        }).catch(function () {
            var status = document.getElementById('mldSavedStatus');
            if (status) status.textContent = molderT('molder_save_fail');
            if (--remaining === 0 && done) done();
        });
    });
}

function molderRenderPhotos(rec, itemId, ans) {
    var grid = document.getElementById('mld-photos-' + itemId);
    if (!grid) return;
    grid.textContent = '';
    var wrap = document.getElementById('mld-item-' + itemId);
    var countEl = wrap ? wrap.querySelector('.mld-photo-count') : null;
    if (countEl) countEl.textContent = molderFmt('molder_photo_count', { n: ans.photos.length });
    ans.photos.forEach(function (ph) {
        var thumb = molderEl('button', 'mld-thumb', '');
        thumb.type = 'button';
        thumb.setAttribute('aria-label', ph.name || ph.id);
        var img = document.createElement('img');
        img.alt = ph.name || ph.id;
        img.style.display = 'none';
        thumb.appendChild(img);
        if (typeof getEbPhoto === 'function') {
            getEbPhoto(rec.id, ph.id).then(function (r) {
                var blob = r && r.blob ? r.blob : (r || null);
                if (!blob) return;
                var url = URL.createObjectURL(blob);
                img.src = url;
                img.style.display = '';
                thumb.addEventListener('click', function () {
                    molderOpenPhotoViewer(url, thumb);
                });
            }).catch(function () {});
        }
        var del = molderEl('button', 'mld-thumb-del', '×');
        del.type = 'button';
        del.setAttribute('aria-label', molderT('molder_delete') + ' ' + (ph.name || ph.id));
        del.addEventListener('click', function (e) {
            e.stopPropagation();
            if (!window.confirm(molderT('molder_delete') + ' ' + (ph.name || ph.id) + '?')) return;
            if (typeof deleteEbPhoto === 'function') {
                deleteEbPhoto(rec.id, ph.id).catch(function () {});
            }
            ans.photos = ans.photos.filter(function (x) { return x.id !== ph.id; });
            rec.answers[itemId] = ans;
            molderTouch();
            molderRenderPhotos(rec, itemId, ans);
        });
        var cell = molderEl('div', 'mld-thumb-cell');
        cell.appendChild(thumb); cell.appendChild(del);
        grid.appendChild(cell);
    });
}

function molderOpenPhotoViewer(url, fromEl) {
    var old = document.getElementById('mldViewer');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.className = 'mld-viewer';
    overlay.id = 'mldViewer';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    var img = document.createElement('img');
    img.src = url;
    img.alt = '';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mld-viewer-close';
    closeBtn.textContent = molderLang() === 'zh' ? '关闭' : 'Close';
    closeBtn.setAttribute('aria-label', closeBtn.textContent);
    function close() {
        overlay.remove();
        document.removeEventListener('keydown', onKey);
        if (fromEl && fromEl.focus) fromEl.focus();
    }
    function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
    }
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    overlay.appendChild(img);
    overlay.appendChild(closeBtn);
    document.body.appendChild(overlay);
    closeBtn.focus();
}

function molderSyncScrollMargins() {
    var header = document.querySelector('.topbar');
    var strip = document.getElementById('mld-summary');
    if (!header || !strip) return;
    var total = header.getBoundingClientRect().height + strip.getBoundingClientRect().height + 8;
    document.querySelectorAll('.mld-item, .mld-section-head').forEach(function (el) {
        el.style.scrollMarginTop = total + 'px';
    });
}

/* ---- summary ---- */
function molderUpdateSummary() {
    if (!molderCurrent) return;
    var scored = molderScoreCurrent();
    var tot = scored.totals;
    var el = function (id) { return document.getElementById(id); };
    var overall = el('mldOverall');
    if (overall) overall.textContent = molderScoreText(tot.score);
    var result = el('mldResult');
    if (result) {
        result.textContent = tot.result;
        result.className = 'mld-result ' + molderStatusClass(tot.result);
    }
    var openEl = el('mldOpen');
    if (openEl) openEl.textContent = molderFmt('molder_open_actions', { n: tot.openActions });
    var naEl = el('mldNA');
    var answeredEl = el('mldAnswered');
    if (answeredEl) answeredEl.textContent = molderFmt('molder_answered', { a: tot.items.answered, t: tot.items.items });
    var naCount = tot.items.na;
    if (naEl) naEl.textContent = molderFmt('molder_na_count', { n: naCount });
    var targetEl = el('mldTarget');
    if (targetEl) targetEl.textContent = molderFmt('molder_overall_target', { n: Math.round(scored.overallTarget * 100) });
    var warn = el('mldNAWarn');
    if (warn) warn.classList.toggle('show', naCount > MOLDER_CHECKLIST.items.length / 4);

    var details = el('mldDetails');
    if (details && !details.dataset.filled) {
        MOLDER_CHECKLIST.sections.forEach(function (sec) {
            var row = molderEl('div', 'mld-det-row');
            row.id = 'mld-det-' + sec.id;
            details.appendChild(row);
        });
        details.dataset.filled = '1';
    }
    if (details) {
        MOLDER_CHECKLIST.sections.forEach(function (sec) {
            var agg = scored.sections[sec.id];
            var row = el('mld-det-' + sec.id);
            if (row) {
                row.textContent = molderText(sec.title) + ' · ' + molderScoreText(agg.score) + ' · ' + agg.status;
                row.className = 'mld-det-row ' + molderStatusClass(agg.status);
            }
        });
    }

    MOLDER_CHECKLIST.sections.forEach(function (sec) {
        var agg = scored.sections[sec.id];
        var sub = el('mld-sec-sub-' + sec.id);
        if (sub) {
            sub.textContent = molderFmt('molder_answered', { a: agg.counts.answered, t: agg.items }) +
                ' · ' + molderT('molder_section_score') + ' ' + molderScoreText(agg.score) +
                ' · ' + molderT('molder_section_target') + ' ' + Math.round(agg.target * 100) + '%' +
                ' · ' + agg.status;
        }
    });
    molderSyncScrollMargins();
}

function molderTouch() {
    if (!molderCurrent) return;
    var status = document.getElementById('mldSavedStatus');
    if (status) status.textContent = molderT('molder_saving');
    molderSaveDebounced(molderCurrent, function (e) {
        if (status) status.textContent = molderT('molder_save_fail');
    }, function () {
        if (status) status.textContent = molderT('molder_saved') + ' ' + (molderCurrent.modifiedAt || '').slice(11, 19);
    });
    molderUpdateSummary();
}

/* ---- export ---- */
function molderExportFileName(rec) {
    var molder = molderEscapeFilename(rec.header.molder);
    var date = molderEscapeFilename(rec.header.auditDate);
    return molder + '_' + date + '_injection_molder_audit.xlsx';
}

var molderExportBusy = false;
function molderExportFlow() {
    if (molderExportBusy) return Promise.resolve();
    molderExportBusy = true;
    var barBtn = document.getElementById('barExportBtn');
    var barLabel = barBtn ? barBtn.querySelector('.bar-label') : null;
    if (barBtn) { barBtn.disabled = true; barBtn.setAttribute('aria-disabled', 'true'); }
    if (barLabel) barLabel.textContent = molderT('exporting');
    function done() {
        molderExportBusy = false;
        if (barBtn) { barBtn.disabled = false; barBtn.setAttribute('aria-disabled', 'false'); }
        if (barLabel) barLabel.textContent = molderT('export_excel');
    }
    var msg = document.getElementById('mldExportMsg');
    var fail = function (text) { if (msg) msg.textContent = text; done(); };
    if (msg) msg.textContent = '';
    if (!molderCurrent) { fail(molderT('molder_nothing_export')); return Promise.resolve(); }
    var rec = molderCurrent;
    // Load all photo blobs for inline placement on Checklist rows.
    // The export is always bilingual; screen language is not passed.
    var photoJobs = [];
    Object.keys(rec.answers || {}).forEach(function (itemId) {
        var ans = rec.answers[itemId] || {};
        (ans.photos || []).forEach(function (ph) {
            if (typeof getEbPhoto === 'function') {
                photoJobs.push(getEbPhoto(rec.id, ph.id).then(function (r) {
                    var blob = r && r.blob ? r.blob : (r || null);
                    if (!blob) return null;
                    var job = { itemId: itemId, photoId: ph.id, name: ph.name || ph.id, blob: blob };
                    /* Blob -> bytes (stored compressed JPEG as-is). */
                    if (typeof Blob !== 'undefined' && blob instanceof Blob && typeof blob.arrayBuffer === 'function') {
                        return blob.arrayBuffer().then(function (ab) {
                            job.blob = new Uint8Array(ab);
                            return job;
                        }).catch(function () { return null; });
                    }
                    return job;
                }).catch(function () { return null; }));
            }
        });
    });
    var photosReady = Promise.all(photoJobs).then(function (list) {
        return list.filter(Boolean);
    }).catch(function () { return []; });
    return photosReady.then(function (photoList) {
        var bytes;
        try {
            bytes = buildMolderWorkbook(rec, MOLDER_CHECKLIST, MOLDER_TEMPLATE_B64, { photos: photoList });
            if (!bytes || !bytes.length) throw new Error('empty output');
        } catch (e) {
            fail(molderFmt('molder_export_fail', { e: (e && e.message ? e.message : 'unknown error') }));
            return;
        }
        try {
            var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = molderExportFileName(rec);
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
            if (msg) msg.textContent = molderFmt('molder_exported', { f: a.download });
            done();
        } catch (e) {
            fail(molderFmt('molder_export_fail', { e: (e && e.message ? e.message : 'unknown error') }));
        }
    });
}

/* ---- language refresh in place (keeps audit, scroll, typing) ---- */
function molderRefreshForLanguage() {
    if (typeof appState === 'undefined' || !appState || appState.currentModule !== MODULES.MOLDER) return;
    var st = document.getElementById('mldSavedStatus');
    var saved = st ? st.textContent : '';
    var winY = window.scrollY || 0;
    var pc = document.querySelector('.page-content');
    var pcTop = pc ? pc.scrollTop : 0;
    var activeId = document.activeElement && document.activeElement.id ? document.activeElement.id : '';
    var selStart = null, selEnd = null;
    if (document.activeElement && typeof document.activeElement.selectionStart === 'number') {
        selStart = document.activeElement.selectionStart;
        selEnd = document.activeElement.selectionEnd;
    }
    molderRenderActiveScreen();
    window.scrollTo(0, winY);
    if (pc) pc.scrollTop = pcTop;
    if (activeId) {
        var el = document.getElementById(activeId);
        if (el && typeof el.focus === 'function') {
            el.focus();
            if (selStart !== null && typeof el.setSelectionRange === 'function') {
                try { el.setSelectionRange(selStart, selEnd); } catch (e) {}
            }
        }
    }
    if (st) st.textContent = saved;
}

/* ---- screens + boot ---- */
function molderRenderActiveScreen() {
    if (molderCurrentId) {
        document.getElementById('mldListPanel').classList.add('hidden');
        document.getElementById('mldAuditPanel').classList.remove('hidden');
        molderRenderEditor();
    } else {
        document.getElementById('mldAuditPanel').classList.add('hidden');
        document.getElementById('mldListPanel').classList.remove('hidden');
        molderRenderList();
    }
    if (typeof syncBarExport === 'function') syncBarExport();
}

function initMolderModule() {
    var newBtn = document.getElementById('mldNewBtn');
    if (newBtn) newBtn.addEventListener('click', molderNewAudit);
    var backBtn = document.getElementById('mldBackBtn');
    if (backBtn) backBtn.addEventListener('click', function () {
        molderCurrentId = null;
        molderRenderActiveScreen();
    });
    if (typeof MOLDER_CHECKLIST === 'undefined') return;
    molderRenderActiveScreen();
}

/* Node (tests) export guard — no-op in the browser bundle. */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        molderExportFileName: molderExportFileName,
        molderEscapeFilename: molderEscapeFilename,
        molderScoreText: molderScoreText,
        molderAuditTypeOptions: molderAuditTypeOptions
    };
}
