        /* ============================================================
           APPLICATION CONSTANTS
           ============================================================ */
        const MODULES = {
            EB_REPORT: "eb",
            CAPACITY: "capacity",
            MOLDER: "molder"
        };
        const MODULE_TITLES = {
            eb: "EB Report Creator",
            capacity: "Run@Rate Creator",
            molder: "Injection Molder Audit 注塑供应商审核"
        };
        const MODULE_HEADERS = {
            eb: { desktop: "Engineering Build Report Creator", mobile: "EB Report Creator" },
            capacity: { desktop: "Run@Rate Creator", mobile: "Run@Rate Creator" },
            molder: { desktop: "Injection Molder Audit 注塑供应商审核", mobile: "Molder Audit 注塑审核" }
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
            for_rate:            { en: 'FOR (Fall-Off Rate)', zh: '不良率' },
            for_breakdown:       { en: 'FOR Breakdown', zh: '不良分类明细' },
            failed_units:        { en: 'Unique failed units', zh: '不良台数' },
            for_type:            { en: 'FOR Type', zh: '不良类型' },
            for_desc:            { en: 'Description', zh: '不良描述' },
            for_photos:          { en: 'Photo(s)', zh: '不良照片' },
            for_qty:             { en: 'Defect Qty', zh: '不良数量' },
            add_for:             { en: '+ Add FOR', zh: '+ 新增不良' },
            total_defects:       { en: 'Total defects', zh: '不良总数' },
            calc:                { en: 'Calc', zh: '计算' },
            warn_failed_gt_build: { en: 'Unique failed units exceeds Build Qty.', zh: '不良台数超过试产数量。' },
            warn_failed_gt_total: { en: 'Unique failed units exceeds Total defects.', zh: '不良台数超过不良总数。' },
            for_effective:       { en: 'FOR (effective)', zh: 'FOR（采用值）' },
            for_source:          { en: 'FOR source', zh: '来源' },
            manual:              { en: 'Manual', zh: '手动' },
            no_records:          { en: 'No records', zh: '无记录' },
            edit:                { en: 'Edit', zh: '编辑' },
            for_delete:          { en: 'Delete FOR', zh: '删除不良' },
            for_add_photo:       { en: '+ Photo', zh: '+ 照片' },
            for_photo_limit:     { en: 'Up to 3 photos per record.', zh: '每条记录最多 3 张照片。' },
            photo_limit_reached: { en: '50 photos maximum.', zh: '最多 50 张照片。' },
            bottleneck_ct:       { en: 'Bottleneck Cycle Time (s)', zh: '瓶颈周期（秒）' },
            comments_remarks:    { en: 'Overall Comments & Remarks', zh: '总体意见和备注' },
            add_observation:     { en: 'Add Observation', zh: '新增观察项' },
            quick_photo:         { en: 'Quick Photo', zh: '快速照片' },
            export_excel:        { en: 'Export Excel', zh: '导出 Excel' },
            export_build_report: { en: 'Export Build Report to Excel (.xlsx)', zh: '导出试制报告 (.xlsx)' },
            exporting:           { en: 'Exporting...', zh: '导出中...' },
            generating:          { en: 'Generating...', zh: '生成中...' },
            photo_btn:           { en: 'Photo', zh: '照片' },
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
            rnr_report:          { en: 'Run@Rate', zh: 'Run@Rate' },
            rnr_creator:         { en: 'Run@Rate Creator', zh: 'Run@Rate' },
            molder_audit:        { en: 'Molder Audit', zh: '注塑审核' },
            molder_audit_full:   { en: 'Injection Molder Audit', zh: '注塑供应商审核' },
            mode_group:          { en: 'Mode', zh: '模式' },
            molder_list_title:   { en: 'Injection Molder Audits', zh: '注塑供应商审核' },
            molder_list_helper:  { en: 'Each saved audit is one molder visit. Answers are only ever used for scoring.', zh: '每次保存的审核对应一次注塑供应商访问。答案仅用于评分。' },
            molder_new_audit:    { en: 'New audit', zh: '新建审核' },
            molder_back_list:    { en: 'Back to list', zh: '返回列表' },
            molder_no_audits:    { en: 'No audits yet. Create the first one.', zh: '暂无审核，点击新建。' },
            molder_open:         { en: 'Open', zh: '打开' },
            molder_duplicate:    { en: 'Duplicate', zh: '复制' },
            molder_rename:       { en: 'Rename', zh: '重命名' },
            molder_delete:       { en: 'Delete', zh: '删除' },
            molder_delete_confirm: { en: 'Delete audit "{name}"? This cannot be undone.', zh: '删除审核“{name}”？此操作无法撤销。' },
            molder_rename_prompt: { en: 'New name for this audit:', zh: '此审核的新名称：' },
            molder_skip_read:    { en: 'That audit could not be read and was skipped.', zh: '该审核无法读取，已跳过。' },
            molder_score_summary: { en: 'Score summary', zh: '评分汇总' },
            molder_input_decision: { en: 'Input to decision only', zh: '仅供决策参考' },
            molder_details:      { en: 'Details', zh: '详情' },
            molder_hide:         { en: 'Hide', zh: '收起' },
            molder_na_high:      { en: 'NA count is high. A stated reason is required.', zh: '不适用项较多，需要说明原因。' },
            molder_open_actions: { en: '{n} open action', zh: '{n} 项待办' },
            molder_na_count:     { en: '{n} NA', zh: '{n} 不适用' },
            molder_answered:     { en: '{a}/{t} answered', zh: '已回答 {a}/{t}' },
            molder_overall_target: { en: 'Overall target: {n}%', zh: '总目标：{n}%' },
            molder_h_molder:     { en: 'Molder', zh: '注塑供应商' },
            molder_h_site:       { en: 'Site', zh: '厂区' },
            molder_h_program:    { en: 'Program / product', zh: '项目 / 产品' },
            molder_h_type:       { en: 'Audit type', zh: '审核类型' },
            molder_h_auditors:   { en: 'Auditor(s)', zh: '审核员' },
            molder_h_date:       { en: 'Audit date', zh: '审核日期' },
            molder_type_initial: { en: 'Initial qualification', zh: '首次认可' },
            molder_type_periodic: { en: 'Periodic re-audit', zh: '定期复审' },
            molder_type_followup: { en: 'Follow-up', zh: '跟进审核' },
            molder_target:       { en: 'Target %', zh: '目标%' },
            molder_observations: { en: 'Observations', zh: '观察记录' },
            molder_action:       { en: 'Action', zh: '措施' },
            molder_owner:        { en: 'Owner', zh: '责任人' },
            molder_due:          { en: 'Due', zh: '期限' },
            molder_add_action:   { en: '+ Add action', zh: '+ 添加措施' },
            molder_add_photo:    { en: '+ Photo', zh: '+ 照片' },
            molder_photo_count:  { en: 'Photos: {n}', zh: '照片：{n}' },
            molder_yes:          { en: 'Yes', zh: '是' },
            molder_partially:    { en: 'Partially', zh: '部分' },
            molder_no:           { en: 'No', zh: '否' },
            molder_na:           { en: 'NA', zh: '不适用' },
            molder_saving:       { en: 'Saving…', zh: '保存中…' },
            molder_saved:        { en: 'Saved', zh: '已保存' },
            molder_save_fail:    { en: 'Could not save: storage full. Your answers are kept on this screen; export an Excel copy now.', zh: '无法保存：存储已满。答案保留在当前屏幕；请立即导出 Excel。' },
            molder_nothing_export: { en: 'Nothing to export.', zh: '无可导出内容。' },
            molder_export_fail:  { en: 'Export failed: {e}', zh: '导出失败：{e}' },
            molder_exported:     { en: 'Exported {f}', zh: '已导出 {f}' },
            molder_list_skip:    { en: 'One saved audit could not be read and was skipped.', zh: '有一条已保存审核无法读取，已跳过。' },
            appearance_group:    { en: 'Appearance', zh: '外观' },
            molder_untitled:     { en: 'Untitled audit', zh: '未命名审核' },
            molder_copied:       { en: 'Copied as {name}.', zh: '已复制为 {name}。' },
            molder_modified:     { en: 'modified', zh: '修改于' },
            molder_section_score: { en: 'Score', zh: '得分' },
            molder_section_target: { en: 'Target', zh: '目标' },
            molder_how_heading:  { en: 'How to Use', zh: '使用方法' },
            molder_how_1:        { en: 'New audit: each saved audit is one molder visit, so open or create one audit per visit.', zh: '新建审核：每次保存的审核对应一次注塑供应商访问，每次访问打开或新建一份审核。' },
            molder_how_2:        { en: 'Audit list: Open an audit, Duplicate it, Rename it, or Delete it.', zh: '审核列表：打开已保存审核、复制、重命名或删除。' },
            molder_how_3:        { en: 'Audit details: fill in Molder, Site, Program / product, Audit type, Auditor(s) and Audit date.', zh: '审核资料：填写注塑供应商、厂区、项目 / 产品、审核类型、审核员和审核日期。' },
            molder_how_4:        { en: 'Answer section by section: Yes = 1, Partially = 0.5, No = 0. NA is excluded from scoring. Re-tapping the selected answer keeps it.', zh: '分章节答题：是 = 1、部分 = 0.5、否 = 0。不适用不计入评分。重复点击已选项不会取消。' },
            molder_how_5:        { en: 'Summary strip: overall score, status, answered x/y, open items (Partially + No), NA count, and Details for per-section scores.', zh: '汇总栏：总分、状态、已回答 x/y、待办项（部分 + 否）、不适用项数，以及“详情”可查看各章节得分。' },
            molder_how_6:        { en: 'Section headers: answered x/y, score, editable Target, and status (In progress / Meets target / Below target / NA only). Overall meets target only if the overall score reaches its target and no section is below target.', zh: '章节标题：已回答 x/y、得分、可编辑的目标、以及状态（进行中 / 达标 / 未达标 / 仅不适用）。总评分达到总目标且无任何章节未达标时才判定为达标。' },
            molder_how_7:        { en: 'Export Excel saves a bilingual workbook: Summary with audit info, scores and chart, plus Checklist with answers, observations, actions, owners, due dates and photos.', zh: '导出 Excel 为双语工作簿：汇总表含审核资料、得分和图表，检查表含答案、观察记录、措施、责任人、期限和照片。' },
            molder_how_8:        { en: 'Data stays on this device/browser only. Export before clearing browser data or changing device.', zh: '数据仅保存在本设备/本浏览器。清除浏览器数据或更换设备前请先导出。' },
            customer_demand:     { en: 'Customer Demand Inputs', zh: '客户需求输入' },
            planning_adjust:     { en: 'Planning Adjustment Inputs', zh: '计划调整输入' },
            system_results:      { en: 'System Generated Results', zh: '系统生成结果' },
            annual_vol:          { en: 'Annual Vol', zh: '年需求量' },
            cust_wks_yr:         { en: 'Cust Wks/Yr', zh: '客户周数/年' },
            cust_days_wk:        { en: 'Cust Days/Wk', zh: '客户天数/周' },
            vol_flex:            { en: 'Vol Flex %', zh: '需求波动 %' },
            seasonal_pct:        { en: 'Seasonal %', zh: '季节性 %' },
            base_dem_wk:         { en: 'Base Dem/Wk', zh: '基础需求/周' },
            adj_dem_wk:          { en: 'Adj Dem/Wk', zh: '调整后需求/周' },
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
            machine_ct:          { en: 'Machine CT', zh: '设备周期' },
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
            capacity_summary:    { en: 'Capacity Summary', zh: '产能汇总' },
            rnr_demand:          { en: 'Demand', zh: '需求' },
            rnr_plan:            { en: 'Plan', zh: '计划' },
            rnr_actual:          { en: 'Actual', zh: '实际' },
            rnr_status:          { en: 'Status', zh: '状态' },
            rnr_conclusion_heading: { en: '4. Conclusion', zh: '4. 结论' },
            rnr_cap_unit:        { en: 'pcs/week', zh: '件/周' },
            rnr_unit_line:       { en: 'Unit: pcs/week', zh: '单位：件/周' },
            summary_conclusion:  { en: 'Summary / Conclusion', zh: '总结 / 结论' },
            rerun_required:      { en: 'Re-run Required?', zh: '需重新验证？' },
            yes:                 { en: 'Yes', zh: '是' },
            no:                  { en: 'No', zh: '否' },
            select_dash:         { en: '-- Select --', zh: '-- 请选择 --' },
            reset_line:          { en: 'Reset this line', zh: '清空本产线' },
            ok:                  { en: 'OK', zh: '正常' },
            export_warning:      { en: 'Warning', zh: '警告' },
            export_warn_hint:    { en: 'File is getting large. Consider removing some photos.', zh: '文件较大，请考虑删除部分照片。' },
            export_size_warn:    { en: 'Consider removing photos', zh: '请考虑删除照片' },
            export_strong:       { en: 'Strong Warning', zh: '严重警告' },
            export_strong_hint:  { en: 'File is large. Export will require confirmation.', zh: '文件较大，导出需要确认。' },
            export_size_large:   { en: 'Large file — confirmation required', zh: '文件较大 — 需要确认' },
            export_blocked:      { en: 'Blocked', zh: '已阻止' },
            export_blocked_hint: { en: 'File exceeds safe size. Please reduce photos.', zh: '文件超过安全大小，请减少照片。' },
            export_size_blocked: { en: 'Too large — reduce photos', zh: '过大 — 请减少照片' },
            perf_over_warn:      { en: 'Actual Performance >100%', zh: '实际性能 >100%' },
            good_qty:            { en: 'Good Qty', zh: '合格品数' },
            quality:             { en: 'Quality', zh: '质量' },
            capacity_check:      { en: 'CAPACITY CHECK', zh: '产能检查' },
            customer_takt:       { en: 'Customer Takt', zh: '客户节拍' },
            required_ct:         { en: 'Required CT', zh: '所需周期' },
            machine_ct2:         { en: 'Machine CT', zh: '设备周期' },
            plan_per_wk:         { en: 'Plan/Wk', zh: '计划/周' },
            plan_ratio:          { en: 'Plan Ratio', zh: '计划比率' },
            oee_calculation:     { en: 'OEE CALCULATION', zh: 'OEE 计算' },
            planned_prod_time:   { en: 'Planned Production Time', zh: '计划生产时间' },
            operating_time:      { en: 'Operating Time', zh: '运行时间' },
            net_operating_time:  { en: 'Net Operating Time', zh: '净运行时间' },
            no_ploss_note:       { en: 'No planned performance-loss input — Net Operating Time = Operating Time.', zh: '无计划性能损失输入 — 净运行时间 = 运行时间。' },
            fully_productive:    { en: 'Fully Productive Time', zh: '完全生产时间' },
            projected_oee:       { en: 'PROJECTED OEE', zh: '预计 OEE' },
            oee_enter_note:      { en: 'Enter the operating pattern and planned losses to calculate projected OEE.', zh: '输入运行模式和计划损失以计算预计 OEE。' },
            metric:              { en: 'Metric', zh: '指标' },
            machine:             { en: 'Machine', zh: '设备' },
            actual:              { en: 'Actual', zh: '实际' },
            gap:                 { en: 'Gap', zh: '差距' },
            dem_wk:              { en: 'Dem/Wk', zh: '需求/周' },
            ct:                  { en: 'CT', zh: '周期' },
            ratio:               { en: 'Ratio', zh: '比率' },
            reset_eb_menu:       { en: 'Reset entire EB Report', zh: '清空 EB 报告' },
            reset_rnr_menu:      { en: 'Reset entire Run@Rate form', zh: '清空 Run@Rate 表单' },
            light:               { en: 'Light', zh: '浅色' },
            dark:                { en: 'Dark', zh: '深色' },
            system:              { en: 'System', zh: '跟随系统' },
            danger_zone:         { en: 'Danger zone', zh: '危险操作' },
            appearance:          { en: 'Appearance', zh: '外观' },
            smart_factory:       { en: 'Smart Factory IoT', zh: '智能工厂物联网' },
            smart_factory_title: { en: 'Smart Factory IoT (Future)', zh: '智能工厂物联网（未来）' },
            smart_factory_body:  { en: 'ESP32, sensors, machine connectivity, line monitoring and smart factory exploration.', zh: 'ESP32、传感器、设备连接、产线监控和智能工厂探索。' },
            future:              { en: 'Future', zh: '未来' },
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
            ph_project:          { en: 'e.g. Product Project Name', zh: '例：产品项目名称' },
            ph_build:            { en: 'e.g. EB1 / PP / Trial Run', zh: '例：EB1 / PP / 试运行' },
            ph_plan_qty:         { en: 'e.g. 50', zh: '例：50' },
            ph_auditor:          { en: 'e.g. Auditor Name', zh: '例：审核人姓名' },
            ph_factory:          { en: 'e.g. Factory Name / Line', zh: '例：工厂名称 / 产线' },
            ph_remark:           { en: 'Build scope, condition, risks, and notes...', zh: '试产范围、条件、风险和备注...' },
            main_build_title:    { en: '1. Main Build Information', zh: '1. 主要试产信息' },
            build_context_helper: { en: 'Basic visit and build context for the exported report.', zh: '导出报告用的基本访问和试产信息。' },
            eb_obs_title:        { en: '2. Observations / Issue Tracking', zh: '2. 观察记录 / 问题跟踪' },
            obs_helper:          { en: 'One item per observation, one photo per item.', zh: '每个观察项一条，每项一张照片。' },
            eb_result_title:     { en: '3. Build Result Summary', zh: '3. 试产结果汇总' },
            result_helper:       { en: 'Overall build result and key summary metrics.', zh: '总体试产结果和主要汇总指标。' },
            rnr_demand_title:    { en: '2. Demand & Daily Production Volume (DPV)', zh: '2. 需求与每日生产量 (DPV)' },
            rnr_lines_title:     { en: '3. Lines', zh: '3. 产线' },
            lines_helper:        { en: 'Select which line to edit. Only enabled lines are active and exported. Stages 3.1–3.3 repeat inside each line.', zh: '选择要编辑的产线。只有启用的产线才生效并导出。阶段 3.1–3.3 在每条产线内重复。' },
            ph_process:          { en: 'e.g. OP-15 / Station 3', zh: '例：OP-15 / 3 号工位' },
            ph_desc:             { en: 'Describe the issue, observation, or evidence...', zh: '描述问题、观察或证据...' },
            ph_follow:           { en: 'Action items...', zh: '行动项...' },
            ph_doc:              { en: 'Link or reference', zh: '链接或参考文件' },
            ph_actual:           { en: 'e.g. 48', zh: '例：48' },
            ph_for:              { en: 'e.g. 4.0% or 2 units', zh: '例：4.0% 或 2 件' },
            ph_ct:               { en: 'e.g. 32 s', zh: '例：32 秒' },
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

        /* Injection Molder Audit — new keys; existing draft keys untouched. */
        const MOLDER_REGISTRY_KEY = STORAGE_PREFIX + '-molder-registry-v1';
        const MOLDER_AUDIT_KEY_PREFIX = STORAGE_PREFIX + '-molder-audit-v1-';
        const MOLDER_AUDIT_SCHEMA_VERSION = 2;
        const MOLDER_SAVE_DEBOUNCE_MS = 400;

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
