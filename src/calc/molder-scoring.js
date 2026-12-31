/* ============================================================
   INJECTION MOLDER AUDIT — SCORING (pure, no DOM)
   Runs in Node (tests) and in the browser bundle.
   Computes the value of EVERY formula cell in the v1.0 workbook:
     - Checklist!E6:E54           per-item score (1 / 0.5 / 0 / "NA" / "")
     - Summary!C13:K21 x 9        per-section items/answered/Yes/Partially/No/NA/score/status
     - Summary!C22:K22            totals + overall score + total status
     - Summary!C24, C25, C26      overall score, result, open actions
     - chart series               9 section scores (number or null for blank)
   Status strings are the workbook's own bilingual strings, byte-exact.
   Rules mirror the workbook formulas:
     Yes = 1, Partially = 0.5, No = 0, NA excluded from the denominator.
     Section score = points / (Yes + Partially + No); "" when all are NA.
     Status: IN PROGRESS until every item in the section is answered;
     "NA only" when every answer is NA; compared against the target after.
     Overall MEETS TARGET only when overall >= target AND no section
     is BELOW TARGET.
   ============================================================ */
var MOLDER_STATUS = {
    IN_PROGRESS: 'IN PROGRESS 进行中',
    MEETS_TARGET: 'MEETS TARGET 达标',
    BELOW_TARGET: 'BELOW TARGET 未达标',
    NA_ONLY: 'NA only 仅不适用'
};
var MOLDER_STATUS_EN = {
    IN_PROGRESS: 'IN PROGRESS',
    MEETS_TARGET: 'MEETS TARGET',
    BELOW_TARGET: 'BELOW TARGET',
    NA_ONLY: 'NA only'
};
var MOLDER_STATUS_ZH = {
    IN_PROGRESS: '进行中',
    MEETS_TARGET: '达标',
    BELOW_TARGET: '未达标',
    NA_ONLY: '仅不适用'
};
function molderStatusFor(lang) {
    if (lang === 'en') return MOLDER_STATUS_EN;
    if (lang === 'zh') return MOLDER_STATUS_ZH;
    return MOLDER_STATUS;
}

/* Points for a single response. Returns "" for unanswered and "NA" for
   NA, mirroring Checklist!E cells. Accepts codes (yes/partially/no/na),
   bilingual display text and single-language display text. */
function molderResponseCode(response) {
    var v = (response === undefined || response === null) ? '' : String(response).trim();
    if (!v) return '';
    var low = v.toLowerCase();
    if (low === 'yes' || v.indexOf('Yes') === 0 || v === '是' || v.indexOf('是') === 0) return 'yes';
    if (low === 'partially' || v.indexOf('Partially') === 0 || v === '部分' || v.indexOf('部分') === 0) return 'partially';
    if (low === 'no' || v.indexOf('No') === 0 || v === '否' || v.indexOf('否') === 0) return 'no';
    if (low === 'na' || v === '不适用' || v.indexOf('NA') === 0 || v.indexOf('不适用') === 0) return 'na';
    if (v.indexOf('Yes') >= 0 || v.indexOf('是') >= 0) return 'yes';
    if (v.indexOf('Partially') >= 0 || v.indexOf('部分') >= 0) return 'partially';
    if (v.indexOf('No') >= 0 || v.indexOf('否') >= 0) return 'no';
    return 'na';
}
function molderItemScore(response) {
    var c = molderResponseCode(response);
    if (!c) return '';
    if (c === 'yes') return 1;
    if (c === 'partially') return 0.5;
    if (c === 'no') return 0;
    return 'NA';
}

/* Kind of a response: 'Yes' | 'Partially' | 'No' | 'NA' | '' (blank). */
function molderResponseKind(response) {
    var c = molderResponseCode(response);
    if (!c) return '';
    if (c === 'yes') return 'Yes';
    if (c === 'partially') return 'Partially';
    if (c === 'no') return 'No';
    return 'NA';
}

function molderSectionStatus(items, counts, score, target, lang) {
    var S = molderStatusFor(lang);
    if (counts.answered < items) return S.IN_PROGRESS;
    if (score === '') return S.NA_ONLY;
    return score >= target ? S.MEETS_TARGET : S.BELOW_TARGET;
}

/* Score one section given its answers (item ids in order) and target. */
function molderScoreSection(itemIds, answersById, target, lang) {
    var counts = { yes: 0, partially: 0, no: 0, na: 0, answered: 0 };
    var itemScores = {};
    for (var i = 0; i < itemIds.length; i++) {
        var id = itemIds[i];
        var resp = answersById[id] ? answersById[id].response : '';
        var kind = molderResponseKind(resp);
        itemScores[id] = molderItemScore(resp);
        if (kind === 'Yes') counts.yes++;
        else if (kind === 'Partially') counts.partially++;
        else if (kind === 'No') counts.no++;
        else if (kind === 'NA') counts.na++;
        if (kind) counts.answered++;
    }
    var denom = counts.yes + counts.partially + counts.no;
    var score = denom === 0 ? '' : (counts.yes + 0.5 * counts.partially) / denom;
    return {
        counts: counts, score: score, itemScores: itemScores,
        status: molderSectionStatus(itemIds.length, counts, score, target, lang)
    };
}

/* ------------------------------------------------------------
   scoreMolderAudit(data, audit)
   data:  MOLDER_CHECKLIST (src/data/molder-checklist-v1.js)
   audit: { answers: { A1: {response, observations?, action?}, ... },
            targets: { A: 0.8, ... } }  (targets optional per section;
            overall target comes from data.targetDefault or audit.targetOverall)
   Returns an object keyed by workbook cell address (Summary! and
   Checklist!E) holding the exact cached value the workbook would
   show, plus section aggregates and the chart series.
   ------------------------------------------------------------ */
function scoreMolderAudit(data, audit, lang) {
    data = data || MOLDER_CHECKLIST;
    audit = audit || {};
    var S = molderStatusFor(lang);
    var answersById = audit.answers || {};
    var targets = audit.targets || {};
    var overallTarget = (audit.targetOverall !== undefined && audit.targetOverall !== null)
        ? audit.targetOverall : data.targetDefault;

    var cells = {};          // Summary sheet: address -> value
    var itemScores = {};     // Checklist sheet column E: row -> value
    var sectionAgg = {};     // by section id
    var chart = { scores: [], targets: [] };

    var tot = { items: 0, answered: 0, yes: 0, partially: 0, no: 0, na: 0 };
    var belowCount = 0;

    data.sections.forEach(function (sec) {
        var itemIds = data.items.filter(function (it) { return it.section === sec.id; })
            .map(function (it) { return it.id; });
        var target = (targets[sec.id] !== undefined && targets[sec.id] !== null)
            ? targets[sec.id] : (sec.target !== undefined ? sec.target : data.targetDefault);
        var agg = molderScoreSection(itemIds, answersById, target, lang);
        agg.items = itemIds.length;
        agg.target = target;
        sectionAgg[sec.id] = agg;

        var r = sec.summaryRow;
        var c = agg.counts;
        cells['C' + r] = agg.items;
        cells['D' + r] = c.answered;
        cells['E' + r] = c.yes;
        cells['F' + r] = c.partially;
        cells['G' + r] = c.no;
        cells['H' + r] = c.na;
        cells['I' + r] = agg.score;
        cells['K' + r] = agg.status;

        tot.items += agg.items;
        tot.answered += c.answered;
        tot.yes += c.yes;
        tot.partially += c.partially;
        tot.no += c.no;
        tot.na += c.na;
        if (agg.status === S.BELOW_TARGET) belowCount++;

        chart.scores.push(agg.score === '' ? null : agg.score);
        chart.targets.push(target);

        data.items.filter(function (it) { return it.section === sec.id; })
            .forEach(function (it) { itemScores[it.row] = agg.itemScores[it.id]; });
    });

    var denom = tot.yes + tot.partially + tot.no;
    var overallScore = denom === 0 ? '' : (tot.yes + 0.5 * tot.partially) / denom;
    var totalStatus = molderSectionStatus(tot.items, tot, overallScore, overallTarget, lang);

    /* Mirrors the workbook C25 formula, whose I22="" branch returns
       "NA only" for an audit with no scored items (generic v1.0). */
    var result;
    if (tot.answered < tot.items) {
        result = S.IN_PROGRESS;
    } else if (overallScore === '') {
        result = S.NA_ONLY;
    } else {
        result = (overallScore >= overallTarget && belowCount === 0)
            ? S.MEETS_TARGET : S.BELOW_TARGET;
    }

    cells['C' + data.summary.totalRow] = tot.items;
    cells['D' + data.summary.totalRow] = tot.answered;
    cells['E' + data.summary.totalRow] = tot.yes;
    cells['F' + data.summary.totalRow] = tot.partially;
    cells['G' + data.summary.totalRow] = tot.no;
    cells['H' + data.summary.totalRow] = tot.na;
    cells['I' + data.summary.totalRow] = overallScore;
    cells['K' + data.summary.totalRow] = totalStatus;
    cells[data.summary.overallAddr] = overallScore;
    cells[data.summary.resultAddr] = result;
    cells[data.summary.openActionsAddr] = tot.partially + tot.no;

    return {
        cells: cells, itemScores: itemScores,
        sections: sectionAgg, totals: { items: tot, score: overallScore,
            status: totalStatus, result: result,
            openActions: tot.partially + tot.no, belowCount: belowCount },
        chart: chart, overallTarget: overallTarget
    };
}

/* Node (tests) export guard — no-op in the browser bundle. */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        MOLDER_STATUS: MOLDER_STATUS,
        MOLDER_STATUS_EN: MOLDER_STATUS_EN,
        MOLDER_STATUS_ZH: MOLDER_STATUS_ZH,
        molderStatusFor: molderStatusFor,
        molderResponseCode: molderResponseCode,
        molderItemScore: molderItemScore,
        molderResponseKind: molderResponseKind,
        molderSectionStatus: molderSectionStatus,
        molderScoreSection: molderScoreSection,
        scoreMolderAudit: scoreMolderAudit
    };
}
