        /* ============================================================
           APPLICATION CONSTANTS
           ============================================================ */
        const MODULES = {
            EB_REPORT: "eb",
            CAPACITY: "capacity"
        };
        const MODULE_TITLES = {
            eb: "EB Report Creator",
            capacity: "Run@Rate Creator"
        };
        const MODULE_HEADERS = {
            eb: { desktop: "Engineering Build Report Creator", mobile: "EB Report Creator" },
            capacity: { desktop: "Run@Rate Creator", mobile: "Run@Rate Creator" }
        };

        /* ============================================================
           CONSTANTS
           ============================================================ */
        const CATEGORIES = [
            { code: '1', label: 'Mechanical' },
            { code: '2', label: 'Electrical' },
            { code: '3', label: 'Software' },
            { code: '4', label: 'Process' },
            { code: '5', label: 'Tooling' },
            { code: '6', label: 'Material' },
            { code: '7', label: 'Packaging' },
            { code: '8', label: 'Operator' },
            { code: '9', label: 'Documentation' },
            { code: '10', label: 'Capacity' },
            { code: '11', label: 'Testing' },
            { code: '12', label: 'Same as Above' }
        ];

        /* "Same as Above" — lightweight observation inheritance. A row with
           this category inherits its observation fields from the nearest
           observation above whose category is NOT "Same as Above". One photo
           per item and one row per observation stay unchanged. */
        const SAME_AS_ABOVE_CATEGORY = 'Same as Above';

        function isSameAsAboveCategory(cat) {
            return cat === SAME_AS_ABOVE_CATEGORY;
        }

        const EB_STATUS_GROUPS = {
            red:    { key: 'red',    label: 'Open Items (Red)',          bg: '#FDECEC', text: '#C62828' },
            yellow: { key: 'yellow', label: 'Work In Progress (Yellow)', bg: '#FFF8E1', text: '#E65100' },
            green:  { key: 'green',  label: 'Completed (Green)',         bg: '#E8F5E9', text: '#2E7D32' }
        };
        const STATUSES = [
            { code: '1', label: 'OPEN', group: 'red' },
            { code: '2', label: 'NOT ADDRESSED', group: 'red' },
            { code: '3', label: 'IN PROGRESS', group: 'yellow' },
            { code: '4', label: 'UNDER ACTION', group: 'yellow' },
            { code: '5', label: 'IMPLEMENTED', group: 'green' },
            { code: '6', label: 'CLOSED', group: 'green' }
        ];
        const DEFAULT_OBS_STATUS = 'OPEN';

        function normalizeObsStatus(status) {
            var s = (status || '').toString().trim();
            if (!s) return DEFAULT_OBS_STATUS;
            var low = s.toLowerCase();
            if (low.indexOf('no solution') !== -1 || low.indexOf('high risk') !== -1) return 'OPEN';
            if (low.indexOf('further investigation') !== -1) return 'UNDER ACTION';
            if (low.indexOf('in progress') !== -1) return 'IN PROGRESS';
            if (low.indexOf('solid solution') !== -1) return 'IMPLEMENTED';
            if (low.indexOf('closed') !== -1) return 'CLOSED';
            var up = s.toUpperCase();
            for (var i = 0; i < STATUSES.length; i++) {
                if (STATUSES[i].label === up) return up;
            }
            return DEFAULT_OBS_STATUS;
        }

        /* ============================================================
           STRINGS — single bilingual dictionary (en / zh Simplified).
           Stored option values stay English (see CATEGORIES/STATUSES
           labels); only display text is looked up via t()/catText().
           ============================================================ */
        const STRINGS = {
            project_name:        { en: 'Project Name', zh: '项目名称' },
            build_identity:      { en: 'Build Identity', zh: '试产阶段' },
            date:                { en: 'Date', zh: '日期' },
            plan_quantity:       { en: 'Plan Quantity', zh: '计划数量' },
            auditor_name:        { en: 'Auditor Name', zh: '审核人姓名' },
            factory_line:        { en: 'Factory / Location / Line', zh: '工厂 / 地点 / 产线' },
            special_remark:      { en: 'Special Remark', zh: '特殊备注' },
            category:            { en: 'Category', zh: '类别' },
            process_id:          { en: 'Process ID', zh: '工序编号' },
            photo:               { en: 'Photo', zh: '照片' },
            issue_date:          { en: 'Issue Date', zh: '发现日期' },
            obs_description:     { en: 'Observation Description', zh: '观察描述' },
            follow_up_result:    { en: 'Follow Up / Result', zh: '跟进 / 结果' },
            target_date:         { en: 'Target Date', zh: '目标完成日期' },
            complete_date:       { en: 'Complete Date', zh: '完成日期' },
            support_doc:         { en: 'Supporting Document', zh: '相关文件' },
            item:                { en: 'Item', zh: '序号' },
            owner:               { en: 'Owner', zh: '责任人' },
            status:              { en: 'Status', zh: '状态' },
            observation:         { en: 'Observation', zh: '观察记录' },
            process_workstation: { en: 'Process ID / Workstation', zh: '工序编号 / 工位' },
            actual_build_qty:    { en: 'Actual Build Quantity', zh: '实际试产数量' },
            for_rate:            { en: 'FOR (Fall-Off Rate)', zh: 'FOR（不良率）' },
            bottleneck_ct:       { en: 'Bottleneck Cycle Time (s)', zh: '瓶颈 CT（秒）' },
            comments_remarks:    { en: 'Overall Comments & Remarks', zh: '总体意见和备注' },
            add_observation:     { en: 'Add Observation', zh: '新增观察项' },
            quick_photo:         { en: 'Quick Photo', zh: '快速拍照' },
            export_excel:        { en: 'Export Excel', zh: '导出 Excel' },
            export_build_report: { en: 'Export Build Report to Excel (.xlsx)', zh: '导出试制报告 (.xlsx)' },
            exporting:           { en: 'Exporting...', zh: '导出中...' },
            generating:          { en: 'Generating...', zh: '生成中...' },
            photo_btn:           { en: 'Photo', zh: '拍照' },
            remove:              { en: 'Remove', zh: '移除' },
            follow_details:      { en: 'Follow-up / Details', zh: '跟进 / 详情' },
            add:                 { en: '+ Add', zh: '+ 新增' },
            delete_obs_title:    { en: 'Delete observation', zh: '删除该观察记录' },
            add_photo:           { en: 'Add Photo', zh: '添加照片' },
            take_photo:          { en: 'Take Photo', zh: '拍照' },
            choose_photo:        { en: 'Choose Existing Photo', zh: '选择已有照片' },
            cancel:              { en: 'Cancel', zh: '取消' },
            processing_photo:    { en: 'Processing photo...', zh: '照片处理中...' },
            eb_report:           { en: 'EB Report', zh: 'EB 报告' },
            eb_creator:          { en: 'EB Report Creator', zh: 'EB 报告' },
            rnr_creator:         { en: 'Run@Rate Creator', zh: 'Run@Rate' },
            customer_demand:     { en: 'Customer Demand Inputs', zh: '客户需求输入' },
            planning_adjust:     { en: 'Planning Adjustment Inputs', zh: '计划调整输入' },
            system_results:      { en: 'System Generated Results', zh: 'System Generated Results' },
            annual_vol:          { en: 'Annual Vol', zh: '年需求量' },
            cust_wks_yr:         { en: 'Cust Wks/Yr', zh: '客户周数/年' },
            cust_days_wk:        { en: 'Cust Days/Wk', zh: '客户天数/周' },
            vol_flex:            { en: 'Vol Flex %', zh: '需求波动 %' },
            seasonal_pct:        { en: 'Seasonal %', zh: '季节性 %' },
            base_dem_wk:         { en: 'Base Dem/Wk', zh: 'Base Dem/Wk' },
            adj_dem_wk:          { en: 'Adj Dem/Wk', zh: 'Adj Dem/Wk' },
            dpv:                 { en: 'DPV', zh: 'DPV' },
            lines_enabled:       { en: 'Lines Enabled', zh: '启用产线数' },
            line_identity:       { en: 'Line Identity', zh: '产线标识' },
            line:                { en: 'Line', zh: '产线' },
            process_name:        { en: 'Process / Name', zh: '工序 / 名称' },
            location_field:      { en: 'Location', zh: '位置' },
            planned_capacity:    { en: '3.1 Planned Capacity', zh: '3.1 计划产能' },
            operating:           { en: 'Operating (production calendar)', zh: '运行（生产日历）' },
            shifts:              { en: 'Shifts', zh: '班次/天' },
            hrs_shift:           { en: 'Hrs/Shift', zh: '每班工时' },
            break_time:          { en: 'Break', zh: '休息时间/班' },
            maint:               { en: 'Maint', zh: '计划维护/班' },
            prod_days_wk:        { en: 'Prod Days/Wk', zh: '生产天数/周' },
            prod_wks_yr:         { en: 'Prod Wks/Yr', zh: '生产周数/年' },
            planned_losses:      { en: 'Planned Losses', zh: '计划损失时间' },
            co_time:             { en: 'C/O Time', zh: '换线时间' },
            co_per_shift:        { en: 'C/O per Shift', zh: '每班换线次数' },
            insp:                { en: 'Insp', zh: '检验/班' },
            breakdown:           { en: 'Breakdown', zh: '故障停机时间/班' },
            scrap_pct:           { en: 'Scrap %', zh: '报废率 %' },
            machine_ct:          { en: 'Machine CT', zh: '设备 CT' },
            actual_run_title:    { en: '3.2 Actual Run', zh: '3.2 实际运行' },
            actual_run_inputs:   { en: 'Actual Run Inputs', zh: '实际运行输入' },
            run_min:             { en: 'Run Min', zh: '运行时间（分钟）' },
            break_min:           { en: 'Break Min', zh: '休息/维护（分钟）' },
            co_insp_min:         { en: 'C/O+Insp', zh: '换线+检验（分钟）' },
            unpl_min:            { en: 'Unpl Min', zh: '非计划停机（分钟）' },
            parts:               { en: 'Parts', zh: '生产数量' },
            reject:              { en: 'Reject', zh: '不良数' },
            reject_reason:       { en: 'Reject Reason', zh: '不良原因' },
            run_note:            { en: 'Run Note', zh: '运行备注' },
            gap_analysis:        { en: '3.3 Capacity Gap Analysis', zh: '3.3 产能差距分析' },
            gap_tracking:        { en: 'Gap Tracking (fill when a gap is detected)', zh: '差距跟踪（检测到差距时填写）' },
            gap_reason:          { en: 'Gap Reason', zh: '差距原因' },
            corrective_action:   { en: 'Corrective Action', zh: '纠正措施' },
            capacity_summary:    { en: 'Capacity Summary', zh: 'Capacity Summary' },
            summary_conclusion:  { en: 'Summary / Conclusion', zh: '总结 / 结论' },
            rerun_required:      { en: 'Re-run Required?', zh: '需重新验证？' },
            yes:                 { en: 'Yes', zh: '是' },
            no:                  { en: 'No', zh: '否' },
            select_dash:         { en: '-- Select --', zh: '-- 请选择 --' },
            reset_line:          { en: 'Reset this line', zh: '清空本产线' },
            reset_eb_menu:       { en: 'Reset entire EB Report', zh: '清空 EB 报告' },
            reset_rnr_menu:      { en: 'Reset entire Run@Rate form', zh: '清空 Run@Rate 表单' },
            light:               { en: 'Light', zh: '浅色' },
            dark:                { en: 'Dark', zh: '深色' },
            system:              { en: 'System', zh: '跟随系统' },
            danger_zone:         { en: 'DANGER ZONE', zh: '危险操作' },
            appearance:          { en: 'APPEARANCE', zh: '外观' },
            reset_eb_title:      { en: 'Reset the entire EB Report?', zh: '清空整个 EB 报告？' },
            reset_eb_body:       { en: 'This will permanently remove the current EB Report form data, observations, follow-up information, attached photos, and saved draft from this browser. This action cannot be undone.', zh: '将永久清除当前 EB 报告表单数据、观察记录、跟进信息、已附照片和已保存草稿，此操作无法撤销。' },
            reset_eb_btn:        { en: 'Reset EB Report', zh: '清空 EB 报告' },
            reset_rnr_title:     { en: 'Reset entire Run@Rate form?', zh: '清空整个 Run@Rate 表单？' },
            reset_rnr_body:      { en: 'This will permanently clear project information, demand inputs, all lines, conclusion and rerun selection. EB Report data will not be affected.', zh: '将永久清除项目信息、需求输入、所有产线、结论和重新验证选择，EB 报告数据不受影响。' },
            reset_rnr_btn:       { en: 'Reset Run@Rate', zh: '清空 Run@Rate' },
            req_project:         { en: 'Project Name is required.', zh: '项目名称为必填项。' },
            req_build:           { en: 'Build Identity is required.', zh: '试产阶段为必填项。' },
            req_date:            { en: 'Date is required.', zh: '日期为必填项。' },
            req_plan_qty:        { en: 'Plan Quantity is required.', zh: '计划数量为必填项。' },
            req_category:        { en: 'Item #N: Category is required.', zh: '第 N 项：类别为必填项。' },
            req_process:         { en: 'Item #N: Process ID is required.', zh: '第 N 项：工序编号为必填项。' },
            req_desc:            { en: 'Item #N: Observation Description is required.', zh: '第 N 项：观察描述为必填项。' },
            req_status:          { en: 'Item #N: Status is required.', zh: '第 N 项：状态为必填项。' },
            req_same_above:      { en: 'Item #N: "Same as Above" has no source observation above it.', zh: '第 N 项：“同上”上面没有来源观察记录。' },
            fix_before_export:   { en: 'Please fix the following before exporting:', zh: '导出前请先修正以下项：' },
            delete_obs_confirm:  { en: 'Delete this observation? This cannot be undone.', zh: '删除该观察记录？此操作无法撤销。' },
            delete_draft_confirm: { en: 'Delete the saved draft? All text data saved in browser storage will be permanently removed.', zh: '删除已保存的草稿？保存在浏览器中的所有文字数据将被永久移除。' },
            reset_line_confirm:  { en: 'Reset Line N? Project information and other lines will be kept.', zh: '清空产线 N？项目信息和其他产线将保留。' },
            ph_project:          { en: 'e.g. Product Project Name', zh: '例：Product Project Name' },
            ph_build:            { en: 'e.g. EB1 / PP / Trial Run', zh: '例：EB1 / PP / Trial Run' },
            ph_plan_qty:         { en: 'e.g. 50', zh: '例：50' },
            ph_auditor:          { en: 'e.g. Auditor Name', zh: '例：Auditor Name' },
            ph_factory:          { en: 'e.g. Factory Name / Line', zh: '例：Factory Name / Line' },
            ph_remark:           { en: 'Build scope, condition, risks, and notes...', zh: '试产范围、条件、风险和备注...' },
            ph_process:          { en: 'e.g. OP-15 / Station 3', zh: '例：OP-15 / Station 3' },
            ph_desc:             { en: 'Describe the issue, observation, or evidence...', zh: '描述问题、观察或证据...' },
            ph_follow:           { en: 'Action items...', zh: '行动项...' },
            ph_doc:              { en: 'Link or reference', zh: '链接或参考文件' },
            ph_actual:           { en: 'e.g. 48', zh: '例：48' },
            ph_for:              { en: 'e.g. 4.0% or 2 units', zh: '例：4.0% or 2 units' },
            ph_ct:               { en: 'e.g. 32 s', zh: '例：32 s' },
            ph_comments:         { en: 'Build completed with minor issues listed above. Action items in follow-up.', zh: '试产已完成，问题见上。后续行动见跟进。' },
            ph_reject_reason:    { en: 'Describe rejection causes...', zh: '描述不良原因...' },
            ph_run_note:         { en: 'Trial observations...', zh: '试运行观察...' },
            ph_gap_reason:       { en: 'Observed cause...', zh: '观察到的原因...' },
            ph_corrective:       { en: 'Action...', zh: '措施...' },
            ph_conclusion:       { en: 'Overall assessment conclusion...', zh: '总体评估结论...' },
            rnr_val_hours:       { en: 'Hrs/Shift must be > 0.', zh: '每班工时必须大于 0。' },
            rnr_val_shifts:      { en: 'Shifts per Day must be > 0.', zh: '每日班次必须大于 0。' },
            rnr_val_prod_days:   { en: 'Prod Days/Wk must be > 0.', zh: '每周生产天数必须大于 0。' },
            rnr_val_prod_wks:    { en: 'Prod Wks/Yr must be > 0.', zh: '每年生产周数必须大于 0。' },
            rnr_val_break:       { en: 'Break + planned maintenance must be less than total shift minutes.', zh: '休息时间加计划维护必须小于每班总分钟数。' },
            rnr_val_downtime:    { en: 'Total downtime exceeds total run duration.', zh: '总停机时间超出总运行时长。' },
            rnr_val_reject:      { en: 'Rejected parts cannot exceed total parts run.', zh: '不良数不能超过总生产数。' },
            rnr_val_review:      { en: 'Review Machine CT or run data.', zh: '请检查设备 CT 或运行数据。' },
            theme_light_note:    { en: 'Light theme', zh: '浅色主题' },
            theme_dark_note:     { en: 'Dark theme', zh: '深色主题' },
            theme_system_note:   { en: 'Following device appearance', zh: '跟随设备的外观' }
        };

        const CATEGORY_ZH = {
            'Mechanical': '机械', 'Electrical': '电气', 'Software': '软件',
            'Process': '工艺', 'Tooling': '工装/模具', 'Material': '物料',
            'Packaging': '包装', 'Operator': '人员', 'Documentation': '文件',
            'Capacity': '产能', 'Testing': '测试', 'Same as Above': '同上'
        };

        const STATUS_ZH = {
            'OPEN': '待处理', 'NOT ADDRESSED': '未处理', 'IN PROGRESS': '进行中',
            'UNDER ACTION': '措施执行中', 'IMPLEMENTED': '已实施', 'CLOSED': '已关闭'
        };

        const PHOTO_MAX_WIDTH = 1280;
        const PHOTO_JPEG_QUALITY = 0.77;
        const MAX_TOTAL_PHOTOS = 50;
        /* Storage keys — namespaced per module for multi-module support. */
        const STATE_KEY = STORAGE_PREFIX + '-state-v1';
        const DRAFT_KEY = STORAGE_PREFIX + '-draft-v1-eb';
        const RUNRATE_DRAFT_KEY = STORAGE_PREFIX + '-draft-v2-run-rate';
        const LEGACY_CAPACITY_DRAFT_KEY = STORAGE_PREFIX + '-draft-v1-capacity';
        const LEGACY_DRAFT_KEY = STORAGE_PREFIX + '-legacy-draft-v1';
        const DRAFT_DEBOUNCE_MS = 500;
        const DRAFT_MAX_AGE_DAYS = 30;

        /* IndexedDB — durable photo persistence for compressed Blobs only.
           No original files, Base64 strings or Data URLs are stored here.
           localStorage keeps only text, numbers, structure and lightweight
           photo metadata; blobs never touch localStorage. */
        const IDB_NAME = STORAGE_PREFIX;
        const IDB_VERSION = 1;
        const IDB_STORE = 'eb-photos';
        const IDB_RETRY_MS = 10000;
        const PHOTO_RECORD_SCHEMA_VERSION = 2;


        /* ============================================================
           INDEXEDDB PHOTO STORAGE — native wrapper, no libraries
           Each record is keyed by "<draftId>:<obsUid>" so a photo always
           belongs to exactly one draft observation, even after visual
           renumbering. stable draftId + obsUid are required because the
           transient numeric obsId changes when observations are deleted.
           ============================================================ */
        let idbPromise = null;
        let idbFailedAt = 0;

        function openAppDatabase() {
            if (idbPromise) return idbPromise;
            if (typeof indexedDB === 'undefined' || !indexedDB.open) {
                return Promise.reject(new Error('IndexedDB is not available in this browser'));
            }
            if (idbFailedAt && Date.now() - idbFailedAt < IDB_RETRY_MS) {
                return Promise.reject(new Error('IndexedDB unavailable after a recent failure'));
            }
            idbPromise = new Promise(function(resolve, reject) {
                var req;
                try {
                    req = indexedDB.open(IDB_NAME, IDB_VERSION);
                } catch (e) {
                    idbFailedAt = Date.now();
                    idbPromise = null;
                    reject(e);
                    return;
                }
                req.onupgradeneeded = function(ev) {
                    var db = ev.target.result;
                    if (!db.objectStoreNames.contains(IDB_STORE)) {
                        var store = db.createObjectStore(IDB_STORE, { keyPath: 'id' });
                        store.createIndex('byDraft', 'draftId', { unique: false });
                    }
                };
                req.onsuccess = function(ev) {
                    idbFailedAt = 0;
                    resolve(ev.target.result);
                };
                req.onerror = function(ev) {
                    idbFailedAt = Date.now();
                    idbPromise = null;
                    reject(ev.target.error || new Error('IndexedDB open failed'));
                };
                req.onblocked = function() {
                    console.warn('[NPI SnapWalk] IndexedDB open blocked by another connection');
                };
            });
            return idbPromise;
        }

        function blobToArrayBuffer(blob) {
            if (blob && typeof blob.arrayBuffer === 'function') {
                return blob.arrayBuffer();
            }
            return new Promise(function(resolve, reject) {
                try {
                    var reader = new FileReader();
                    reader.onload = function() { resolve(reader.result); };
                    reader.onerror = function() { reject(reader.error || new Error('FileReader failed')); };
                    reader.readAsArrayBuffer(blob);
                } catch (e) {
                    reject(e);
                }
            });
        }

        function normalizePhotoRecord(rec) {
            if (!rec) return null;
            if (rec.buffer instanceof ArrayBuffer) {
                try {
                    rec.blob = new Blob([rec.buffer], { type: rec.mimeType || 'image/jpeg' });
                } catch (e) {
                    return null;
                }
            }
            if (rec.blob instanceof Blob) return rec;
            return null;
        }

        function saveEbPhoto(draftId, obsUid, blob) {
            if (!isSafeIdToken(draftId) || !isSafeIdToken(obsUid) || !(blob instanceof Blob)) {
                return Promise.reject(new Error('Invalid photo record identity or blob'));
            }
            return blobToArrayBuffer(blob).then(function(buffer) {
                return openAppDatabase().then(function(db) {
                    return new Promise(function(resolve, reject) {
                        var record = {
                            id: draftId + ':' + obsUid,
                            draftId: draftId,
                            obsUid: obsUid,
                            buffer: buffer,
                            mimeType: blob.type || 'image/jpeg',
                            size: blob.size,
                            updatedAt: new Date().toISOString(),
                            schemaVersion: PHOTO_RECORD_SCHEMA_VERSION
                        };
                        var tx;
                        try {
                            tx = db.transaction(IDB_STORE, 'readwrite');
                        } catch (e) {
                            reject(e);
                            return;
                        }
                        tx.objectStore(IDB_STORE).put(record);
                        tx.oncomplete = function() { resolve(record); };
                        tx.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB write failed')); };
                        tx.onabort = function(ev) { reject((ev.target && ev.target.error) || new Error('IndexedDB write aborted')); };
                    });
                });
            });
        }

        function getEbPhoto(draftId, obsUid) {
            if (!isSafeIdToken(draftId) || !isSafeIdToken(obsUid)) {
                return Promise.reject(new Error('Invalid photo record identity'));
            }
            return openAppDatabase().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var tx;
                    try {
                        tx = db.transaction(IDB_STORE, 'readonly');
                    } catch (e) {
                        reject(e);
                        return;
                    }
                    var req = tx.objectStore(IDB_STORE).get(draftId + ':' + obsUid);
                    req.onsuccess = function() {
                        resolve(normalizePhotoRecord(req.result));
                    };
                    req.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB read failed')); };
                });
            });
        }

        function deleteEbPhoto(draftId, obsUid) {
            if (!isSafeIdToken(draftId) || !isSafeIdToken(obsUid)) {
                return Promise.reject(new Error('Invalid photo record identity'));
            }
            return openAppDatabase().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var tx;
                    try {
                        tx = db.transaction(IDB_STORE, 'readwrite');
                    } catch (e) {
                        reject(e);
                        return;
                    }
                    tx.objectStore(IDB_STORE).delete(draftId + ':' + obsUid);
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB delete failed')); };
                    tx.onabort = function(ev) { reject((ev.target && ev.target.error) || new Error('IndexedDB delete aborted')); };
                });
            });
        }

        function getEbPhotosForDraft(draftId) {
            if (!isSafeIdToken(draftId)) {
                return Promise.reject(new Error('Invalid draft identity'));
            }
            return openAppDatabase().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var valid = Object.create(null);
                    var present = Object.create(null);
                    var tx;
                    try {
                        tx = db.transaction(IDB_STORE, 'readonly');
                    } catch (e) {
                        reject(e);
                        return;
                    }
                    var req = tx.objectStore(IDB_STORE).index('byDraft').getAll(draftId);
                    req.onsuccess = function() {
                        var list = req.result || [];
                        for (var i = 0; i < list.length; i++) {
                            var raw = list[i];
                            if (!raw || !isSafeIdToken(raw.obsUid)) continue;
                            var rec = normalizePhotoRecord(raw);
                            present[raw.obsUid] = rec || raw;
                            if (rec && rec.blob instanceof Blob) valid[raw.obsUid] = rec;
                        }
                        resolve({ valid: valid, present: present });
                    };
                    req.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB read failed')); };
                });
            });
        }

        function getEbPhotoStatsForDraft(draftId) {
            if (!isSafeIdToken(draftId)) {
                return Promise.reject(new Error('Invalid draft identity'));
            }
            return openAppDatabase().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var tx;
                    try {
                        tx = db.transaction(IDB_STORE, 'readonly');
                    } catch (e) {
                        reject(e);
                        return;
                    }
                    var req = tx.objectStore(IDB_STORE).index('byDraft').getAll(draftId);
                    req.onsuccess = function() {
                        var list = req.result || [];
                        var bytes = 0;
                        for (var i = 0; i < list.length; i++) {
                            if (list[i] && typeof list[i].size === 'number') bytes += list[i].size;
                        }
                        resolve({ count: list.length, bytes: bytes });
                    };
                    req.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB read failed')); };
                });
            });
        }

        function deleteEbPhotosForDraft(draftId) {
            return openAppDatabase().then(function(db) {
                return new Promise(function(resolve, reject) {
                    var tx;
                    try {
                        tx = db.transaction(IDB_STORE, 'readwrite');
                    } catch (e) {
                        reject(e);
                        return;
                    }
                    var store = tx.objectStore(IDB_STORE);
                    var keysReq = store.index('byDraft').getAllKeys(draftId);
                    keysReq.onsuccess = function() {
                        var keys = keysReq.result || [];
                        for (var i = 0; i < keys.length; i++) store.delete(keys[i]);
                    };
                    keysReq.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB read failed')); };
                    tx.oncomplete = function() { resolve(); };
                    tx.onerror = function(ev) { reject(ev.target.error || new Error('IndexedDB delete failed')); };
                    tx.onabort = function(ev) { reject((ev.target && ev.target.error) || new Error('IndexedDB delete aborted')); };
                });
            });
        }

        function logStorageEstimate() {
            if (navigator.storage && typeof navigator.storage.estimate === 'function') {
                navigator.storage.estimate().then(function(info) {
                    console.info('[NPI SnapWalk] storage estimate quota=' + (info.quota || '?') + ' used=' + (info.usage || '?'));
                }).catch(function() {});
            }
        }
