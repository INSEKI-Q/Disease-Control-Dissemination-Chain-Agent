(() => {
  "use strict";

  const ROLE_ORDER = ["admin", "data_admin", "reviewer", "expert", "auditor"];

  const ROLES = {
    admin: {
      username: "admin",
      name: "系统管理员",
      perms: ["user:manage", "permission:manage", "audit:read", "query:read"],
    },
    data_admin: {
      username: "data_admin",
      name: "数据管理员",
      perms: ["data:import", "query:read"],
    },
    reviewer: {
      username: "reviewer",
      name: "研判复核人员",
      perms: ["link:initial_review", "query:read"],
    },
    expert: {
      username: "expert",
      name: "专家/科室负责人",
      perms: ["link:final_approve", "query:read"],
    },
    auditor: {
      username: "auditor",
      name: "审计人员",
      perms: ["audit:read", "query:read"],
    },
  };

  const STATUS_META = {
    PENDING_REVIEW: { label: "待初审", tone: "amber" },
    INITIAL_APPROVED: { label: "待终审", tone: "blue" },
    NEED_MORE_INFO: { label: "待补充", tone: "amber" },
    EXPERT_APPROVED: { label: "终审通过", tone: "green" },
    CONFIRMED: { label: "已确认", tone: "green" },
    REJECTED: { label: "已驳回", tone: "red" },
    MERGED: { label: "已合并", tone: "muted" },
  };

  const TASKS = [
    {
      id: "T20261228-004",
      title: "某学校流感样病例聚集性疫情",
      diseaseName: "流行性感冒",
      status: "PENDING_REVIEW",
      risk: "HIGH",
      riskLabel: "高风险",
      updated: "12-28 10:42",
      batchNo: "IB-20261228-004",
      caseCount: 2,
      candidateCount: 1,
      confirmedCount: 0,
      candidateNo: "CAND-20261228-004-01",
      confirmedLinkNo: null,
      sourceCase: "C20261228-004A",
      targetCase: "C20261228-004B",
      generation: 1,
      versionNo: 2,
      score: 82,
      evidence: [
        "TRK-20261228-004-01",
        "TRK-20261228-004-02",
        "CT-20261228-004-01",
        "LAB-20261228-004-01",
      ],
      ruleHits: ["潜伏期匹配 +30", "暴露时间窗重叠 +20", "场所风险 HIGH +25", "未戴口罩 +20"],
      counterEvidence: "尚未取得现场监控或访谈佐证。",
    },
    {
      id: "T20261228-003",
      title: "某餐厅诺如病毒胃肠炎聚集性疫情",
      diseaseName: "诺如病毒胃肠炎",
      status: "INITIAL_APPROVED",
      risk: "GENERAL",
      riskLabel: "一般风险",
      updated: "12-28 10:18",
      batchNo: "IB-20261228-003",
      caseCount: 5,
      candidateCount: 1,
      confirmedCount: 0,
      candidateNo: "CAND-20261228-003-01",
      confirmedLinkNo: null,
      sourceCase: "C20261228-003A",
      targetCase: "C20261228-003B",
      generation: 1,
      versionNo: 2,
      score: 86,
      evidence: [
        "TRK-20261228-003-01",
        "TRK-20261228-003-02",
        "CT-20261228-003-01",
        "LAB-20261228-003-01",
      ],
      ruleHits: ["共同进餐史 +25", "暴露时间窗重叠 +20", "呕吐物暴露 +20"],
      counterEvidence: "食源性或水源性暴露仍需结合食堂留样和供水记录核实。",
    },
    {
      id: "T20261228-002",
      title: "某社区登革热输入风险线索",
      diseaseName: "登革热",
      status: "NEED_MORE_INFO",
      risk: "HIGH",
      riskLabel: "高风险",
      updated: "12-28 09:46",
      batchNo: "IB-20261228-002",
      caseCount: 3,
      candidateCount: 1,
      confirmedCount: 0,
      candidateNo: "CAND-20261228-002-01",
      confirmedLinkNo: null,
      sourceCase: "C20261228-002A",
      targetCase: "C20261228-002B",
      generation: 1,
      versionNo: 1,
      score: 74,
      evidence: ["TRK-20261228-002-01", "CT-20261228-002-01"],
      ruleHits: ["旅居史共同暴露 +20", "核心区范围 +20"],
      counterEvidence: "缺病例活动轨迹的完整时段与蚊媒监测数据。",
    },
    {
      id: "T20261228-001",
      title: "某学校基孔肯雅热风险线索",
      diseaseName: "基孔肯雅热",
      status: "CONFIRMED",
      risk: "GENERAL",
      riskLabel: "一般风险",
      updated: "12-28 09:12",
      batchNo: "IB-20261228-001",
      caseCount: 2,
      candidateCount: 1,
      confirmedCount: 1,
      candidateNo: "CAND-20261228-001-01",
      confirmedLinkNo: "LINK-20261228-001",
      sourceCase: "C20261228-001A",
      targetCase: "C20261228-001B",
      generation: 1,
      versionNo: 3,
      score: 91,
      evidence: [
        "TRK-20261228-001-01",
        "TRK-20261228-001-02",
        "CT-20261228-001-01",
        "LAB-20261228-001-01",
      ],
      ruleHits: ["发病前1天防蚊暴露 +20", "暴露时间窗重叠 +20", "高蚊媒密度场所 +25"],
      counterEvidence: "无阻断性反向证据。",
    },
  ];

  const INPUT_FILES = [
    { id: "persons", name: "persons.json", label: "人员", count: "2 条", kind: "json" },
    { id: "cases", name: "cases.json", label: "病例", count: "2 条", kind: "json" },
    { id: "venues", name: "venues.json", label: "场所", count: "1 条", kind: "json" },
    { id: "tracks", name: "tracks.json", label: "轨迹", count: "2 条", kind: "json" },
    { id: "contacts", name: "contacts.json", label: "接触", count: "1 条", kind: "json" },
    { id: "lab_results", name: "lab_results.json", label: "实验室", count: "2 条", kind: "json" },
    { id: "epi_records", name: "epi_records.json", label: "流调记录", count: "1 条", kind: "json" },
  ];

  const TEMPLATE_FILES = [
    { id: "input_schema", name: "agent-input-v0.2.schema.json", label: "输入模板", kind: "template" },
    { id: "output_schema", name: "agent-output-v0.1.schema.json", label: "输出模板", kind: "template" },
  ];

  const MOCK_CASES = [
    { caseNo: "C20261228-004A", name: "指示病例 A", caseType: "确诊病例", severity: "中型", current: "现症", onset: "2026-12-24 08:00", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-004" },
    { caseNo: "C20261228-004B", name: "续发病例 B", caseType: "确诊病例", severity: "轻型", current: "现症", onset: "2026-12-26 09:30", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-004" },
    { caseNo: "C20261228-003A", name: "指示病例", caseType: "实验室诊断", severity: "轻型", current: "现症", onset: "2026-12-25 14:00", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-003" },
    { caseNo: "C20261228-001B", name: "续发病例", caseType: "确诊病例", severity: "轻型", current: "现症", onset: "2026-12-25 16:20", candidateCount: 1, confirmedCount: 1, taskId: "T20261228-001" },
  ];

  const MOCK_AUDIT = [
    { time: "12-28 10:42:11", userId: 3, username: "reviewer", module: "REVIEW", action: "SUBMIT_REVIEW", object: "CAND-20261228-004-01", result: "SUCCESS" },
    { time: "12-28 10:21:37", userId: 3, username: "reviewer", module: "TASK", action: "DISPATCH_VERIFICATION_TASK", object: "VT-20261228-004", result: "SUCCESS" },
    { time: "12-28 10:18:05", userId: 3, username: "reviewer", module: "REVIEW", action: "SUBMIT_REVIEW", object: "CAND-20261228-003-01", result: "SUCCESS" },
    { time: "12-28 09:58:20", userId: 4, username: "expert", module: "REVIEW", action: "SUBMIT_REVIEW", object: "CAND-20261228-001-01", result: "SUCCESS" },
    { time: "12-28 09:42:07", userId: 2, username: "data_admin", module: "IMPORT", action: "IMPORT_UPLOAD", object: "IB-20261228-004", result: "SUCCESS" },
  ];

  const NOTIFICATIONS_BY_ROLE = {
    reviewer: [
      { title: "待初审：某学校流感样病例聚集性疫情", content: "任务 T20261228-004 已生成候选链，请进入初审。", time: "12-28 10:42", read: false, taskId: "T20261228-004" },
      { title: "待补充：某社区登革热输入风险线索", content: "任务 T20261228-002 被退回补充，补齐后可重新初审。", time: "12-28 09:46", read: false, taskId: "T20261228-002" },
    ],
    expert: [
      { title: "待终审：某餐厅诺如病毒胃肠炎聚集性疫情", content: "任务 T20261228-003 初审通过，请进行终审。", time: "12-28 10:18", read: false, taskId: "T20261228-003" },
    ],
    admin: [],
    data_admin: [],
    auditor: [],
  };

  const state = {
    role: "reviewer",
    page: "home",
    taskId: null,
    wsView: "workspace",
    selectedFile: "result",
    taskQuery: "",
    taskStatus: "all",
    caseQuery: "",
    caseType: "all",
  };

  let toastTimer = null;
  let pendingDialog = null;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function currentRole() {
    return ROLES[state.role];
  }

  function hasPerm(permission) {
    return currentRole().perms.includes(permission);
  }

  function hasAnyPerm(...permissions) {
    return permissions.some((permission) => hasPerm(permission));
  }

  function canReview() {
    return hasAnyPerm("link:initial_review", "link:final_approve");
  }

  function canDispatch() {
    return hasAnyPerm("link:initial_review", "link:final_approve");
  }

  function canManage() {
    return hasAnyPerm("user:manage", "permission:manage", "data:import", "audit:read");
  }

  function manageLabel() {
    if (hasAnyPerm("user:manage", "permission:manage")) return "系统管理";
    if (hasPerm("data:import")) return "数据管理";
    if (hasPerm("audit:read")) return "审计管理";
    return "管理";
  }

  function taskById(taskId) {
    return TASKS.find((task) => task.id === taskId) || null;
  }

  function currentTask() {
    return taskById(state.taskId);
  }

  function statusLabel(status) {
    const meta = STATUS_META[status] || { label: status, tone: "muted" };
    return `<span class="status-label" data-tone="${meta.tone}">${escapeHtml(meta.label)}</span>`;
  }

  function topNavItems() {
    const items = [
      { id: "home", label: "首页", visible: true },
      { id: "tasks", label: "任务", visible: hasPerm("query:read") },
      { id: "query", label: "综合查询", visible: hasPerm("query:read") },
    ];
    if (canManage()) {
      items.push({ id: "manage", label: manageLabel(), visible: true });
    }
    return items;
  }

  function navigate(page) {
    if (page !== "workspace" && !topNavItems().some((item) => item.id === page && item.visible)) {
      return;
    }
    state.page = page;
    state.wsView = "workspace";
    render();
    window.scrollTo(0, 0);
  }

  function openTask(taskId) {
    const task = taskById(taskId);
    if (!task || !hasPerm("query:read")) return;
    state.page = "workspace";
    state.taskId = taskId;
    state.wsView = "workspace";
    state.selectedFile = "result";
    render();
    window.scrollTo(0, 0);
  }

  function renderTopNav() {
    const activeId = state.page === "workspace" ? "tasks" : state.page;
    $("#topNav").innerHTML = topNavItems()
      .filter((item) => item.visible)
      .map((item) => `<button class="top-nav-button ${activeId === item.id ? "active" : ""}" type="button" data-nav="${item.id}">${escapeHtml(item.label)}</button>`)
      .join("");
  }

  function renderHeaderUser() {
    const role = currentRole();
    $("#userName").textContent = role.username;
    $("#userRole").textContent = role.name;
    document.title = `流调传播链智能研判 · ${role.username}`;
  }

  function todoTasks() {
    if (!canReview()) return [];
    if (hasPerm("link:initial_review")) {
      return TASKS.filter((task) => ["PENDING_REVIEW", "NEED_MORE_INFO"].includes(task.status));
    }
    return TASKS.filter((task) => task.status === "INITIAL_APPROVED");
  }

  function taskTable(tasks, compact = false) {
    if (tasks.length === 0) {
      return `<div class="empty-line" style="padding: 16px 14px;">没有符合条件的任务。</div>`;
    }
    return `
      <table class="task-table">
        <thead>
          <tr>${compact ? "" : "<th>编号</th>"}<th>任务</th><th>状态</th><th>病种</th><th>更新时间</th><th></th></tr>
        </thead>
        <tbody>
          ${tasks.map((task) => `
            <tr>
              ${compact ? "" : `<td><span class="task-subline" style="margin-top:0;">${escapeHtml(task.id)}</span></td>`}
              <td><button class="task-title-button" type="button" data-open-task="${escapeHtml(task.id)}">${escapeHtml(task.title)}<span class="task-subline">${escapeHtml(task.id)}</span></button></td>
              <td>${statusLabel(task.status)}</td>
              <td>${escapeHtml(task.diseaseName)}</td>
              <td class="task-subline" style="margin-top:0;font-family:inherit;">${escapeHtml(task.updated)}</td>
              <td><button class="text-button" type="button" data-open-task="${escapeHtml(task.id)}">打开</button></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }

  function renderHome() {
    const todos = todoTasks();
    const shortcuts = [];
    shortcuts.push({ nav: "tasks", label: "全部任务", meta: String(TASKS.length) });
    if (hasPerm("query:read")) shortcuts.push({ nav: "query", label: "综合查询", meta: "" });
    if (hasPerm("data:import")) shortcuts.push({ nav: "manage", label: "数据导入", meta: "" });
    if (hasPerm("audit:read")) shortcuts.push({ nav: "manage", label: "审计日志", meta: "" });
    if (hasAnyPerm("user:manage", "permission:manage")) shortcuts.push({ nav: "manage", label: "用户与授权", meta: "" });

    return `
      <div class="page-heading">
        <div>
          <h1>最近任务</h1>
          <p>打开已有任务继续研判，或到任务列表查看全部项目。</p>
        </div>
        <div class="page-heading-actions">
          <button class="btn" type="button" data-nav="tasks">全部任务</button>
          <button class="btn btn-primary" type="button" data-demo-action="new-task">新建分析任务</button>
        </div>
      </div>
      <div class="home-layout">
        <section class="section">
          <div class="section-header"><h2>最近任务</h2><span>按更新时间排序</span></div>
          ${taskTable(TASKS)}
        </section>
        <aside class="home-side">
          <section class="side-block">
            <h2>我的待办</h2>
            ${todos.length === 0 ? '<p class="empty-line">暂无</p>' : `
              <div class="side-todo">
                ${todos.map((task) => `<button type="button" data-open-task="${escapeHtml(task.id)}">${escapeHtml(task.title)}<time>${escapeHtml(task.updated)} · ${escapeHtml(STATUS_META[task.status]?.label || task.status)}</time></button>`).join("")}
              </div>
            `}
          </section>
          <section class="side-block">
            <h2>快捷入口</h2>
            <div class="side-links">
              ${shortcuts.map((item) => `<button class="side-link" type="button" data-nav="${item.nav}">${escapeHtml(item.label)}<small>${item.meta}</small></button>`).join("")}
            </div>
          </section>
        </aside>
      </div>
    `;
  }

  function filteredTasks() {
    const query = state.taskQuery.trim().toLowerCase();
    return TASKS.filter((task) => {
      const matchQuery = !query || `${task.id} ${task.title} ${task.diseaseName} ${task.candidateNo}`.toLowerCase().includes(query);
      return matchQuery && (state.taskStatus === "all" || task.status === state.taskStatus);
    });
  }

  function renderTasksPage() {
    const tasks = filteredTasks();
    return `
      <div class="page-heading">
        <div>
          <h1>任务</h1>
          <p>共 ${TASKS.length} 个任务。</p>
        </div>
      </div>
      <form class="filter-bar" data-form="task-filter">
        <label class="field grow">
          <span>搜索</span>
          <input name="query" type="search" placeholder="任务编号、标题、病种或候选链" value="${escapeHtml(state.taskQuery)}">
        </label>
        <label class="field">
          <span>状态</span>
          <select name="status">
            <option value="all"${state.taskStatus === "all" ? " selected" : ""}>全部</option>
            ${Object.entries(STATUS_META).map(([code, meta]) => `<option value="${code}"${state.taskStatus === code ? " selected" : ""}>${escapeHtml(meta.label)}</option>`).join("")}
          </select>
        </label>
        <button class="btn btn-primary" type="submit">筛选</button>
      </form>
      <section class="section">
        <div class="section-header"><h2>${tasks.length} 个任务</h2><span>点击任务标题打开</span></div>
        ${taskTable(tasks)}
      </section>
    `;
  }

  function caseFiltered() {
    const query = state.caseQuery.trim().toLowerCase();
    return MOCK_CASES.filter((item) => {
      const matchesQuery = !query || `${item.caseNo} ${item.name} ${item.caseType} ${item.current}`.toLowerCase().includes(query);
      return matchesQuery && (state.caseType === "all" || item.caseType === state.caseType);
    });
  }

  function renderQueryPage() {
    const cases = caseFiltered();
    return `
      <div class="page-heading">
        <div>
          <h1>综合查询</h1>
          <p>病例与传播链检索。</p>
        </div>
      </div>
      <form class="filter-bar" data-form="query-filter">
        <label class="field grow">
          <span>关键词</span>
          <input name="query" type="search" placeholder="病例编号、名称或诊断类型" value="${escapeHtml(state.caseQuery)}">
        </label>
        <label class="field">
          <span>诊断类型</span>
          <select name="caseType">
            <option value="all"${state.caseType === "all" ? " selected" : ""}>全部</option>
            <option value="确诊病例"${state.caseType === "确诊病例" ? " selected" : ""}>确诊病例</option>
            <option value="实验室诊断"${state.caseType === "实验室诊断" ? " selected" : ""}>实验室诊断</option>
          </select>
        </label>
        <button class="btn btn-primary" type="submit">查询</button>
      </form>
      <section class="section">
        <div class="section-header"><h2>病例</h2><span>${cases.length} 条</span></div>
        ${cases.length === 0 ? '<div class="empty-line" style="padding:16px 14px;">没有匹配的病例。</div>' : `
          <table class="task-table">
            <thead><tr><th>病例</th><th>诊断类型</th><th>严重程度</th><th>现况</th><th>发病时间</th><th>链路</th><th></th></tr></thead>
            <tbody>
              ${cases.map((item) => `
                <tr>
                  <td><button class="task-title-button" type="button" data-open-task="${escapeHtml(item.taskId)}">${escapeHtml(item.caseNo)}<span class="task-subline">${escapeHtml(item.name)}</span></button></td>
                  <td>${escapeHtml(item.caseType)}</td>
                  <td>${escapeHtml(item.severity)}</td>
                  <td>${escapeHtml(item.current)}</td>
                  <td>${escapeHtml(item.onset)}</td>
                  <td>候选 ${item.candidateCount} · 正式 ${item.confirmedCount}</td>
                  <td><button class="text-button" type="button" data-open-task="${escapeHtml(item.taskId)}">打开</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        `}
      </section>
    `;
  }

  function fileGlyph(kind, label) {
    return `
      <span class="file-glyph ${kind}" aria-hidden="true">
        <svg viewBox="0 0 25 30">
          <path d="M4 1.5h10l7 7v19.5H4z" fill="#fff" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M14 1.5v7h7" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
        </svg>
        <em>${escapeHtml(label)}</em>
      </span>
    `;
  }

  function sampleValue(task, fileId) {
    const p1 = task.sourceCase.replace(/^C/, "P");
    const p2 = task.targetCase.replace(/^C/, "P");
    const tail = task.id.slice(-3);
    const values = {
      persons: [
        { person_code: p1, sex: "M", age: 56, occupation: "退休", region_code: "330100" },
        { person_code: p2, sex: "F", age: 32, occupation: "职员", region_code: "330100" },
      ],
      cases: [
        { case_no: task.sourceCase, person_code: p1, case_type: "CONFIRMED", clinical_severity: "MODERATE", onset_at: "2026-12-24T08:00:00+08:00", current_status: "ACTIVE" },
        { case_no: task.targetCase, person_code: p2, case_type: "CONFIRMED", clinical_severity: "MILD", onset_at: "2026-12-26T09:30:00+08:00", current_status: "ACTIVE" },
      ],
      venues: [
        { venue_code: `V-${tail}`, venue_name: "社区活动中心", venue_type: "COMMUNITY", indoor_outdoor: "INDOOR", ventilation: "POOR", area_sqm: 120.5 },
      ],
      tracks: [
        { track_no: task.evidence[0], person_code: p1, venue_code: `V-${tail}`, start_at: "2026-12-24T14:00:00+08:00", end_at: "2026-12-24T16:00:00+08:00", activity: "参加活动", mask_status: "NO", certainty: "CERTAIN" },
        { track_no: task.evidence[1] || task.evidence[0], person_code: p2, venue_code: `V-${tail}`, start_at: "2026-12-24T14:30:00+08:00", end_at: "2026-12-24T16:00:00+08:00", activity: "参加活动", mask_status: "NO", certainty: "CERTAIN" },
      ],
      contacts: [
        { contact_no: task.evidence[2] || `CT-${tail}`, case_no: task.sourceCase, person_code: p2, relation: "FRIEND", venue_code: `V-${tail}`, contact_mode: "MEAL", duration_minutes: 90, mask_status: "NO" },
      ],
      lab_results: [
        { sample_no: `S-${tail}-01`, person_code: p1, sample_type: "THROAT_SWAB", sample_time: "2026-12-24T18:30:00+08:00", result: "POSITIVE", ct_value: 28.5 },
        { sample_no: `S-${tail}-02`, person_code: p2, sample_type: "THROAT_SWAB", sample_time: "2026-12-26T11:00:00+08:00", result: "POSITIVE", ct_value: 26.8 },
      ],
      epi_records: [
        { record_no: `EPI-${tail}`, case_no: task.sourceCase, interview_time: "2026-12-25T10:00:00+08:00", record_type: "CASE_INVESTIGATION", note: "病例自述参与同一场活动，时间、地点与轨迹记录一致。" },
      ],
      input_schema: {
        $id: "agent-input-v0.2",
        type: "object",
        required: ["schema_version", "task_no", "disease_code", "analysis_window", "persons", "cases"],
      },
      output_schema: {
        $id: "agent-output-v0.1",
        type: "object",
        required: ["schema_version", "task_no", "candidate_links", "confirmed_links"],
      },
    };
    return values[fileId] || [];
  }

  function fileText(task, fileId) {
    return JSON.stringify(sampleValue(task, fileId), null, 2);
  }

  function fileName(fileId) {
    const input = INPUT_FILES.find((file) => file.id === fileId);
    const template = TEMPLATE_FILES.find((file) => file.id === fileId);
    return input?.name || template?.name || fileId;
  }

  function codeView(text) {
    const lines = text.split("\n");
    return `<div class="code-view">${lines.map((line, index) => `<div class="code-line"><span class="code-num">${index + 1}</span><code>${escapeHtml(line)}</code></div>`).join("")}</div>`;
  }

  function renderFilePane(task) {
    const selected = state.selectedFile;
    const fileRow = (fileId, name, subline, kind = "json", em = "JSON") => `
      <button class="file-row ${selected === fileId ? "selected" : ""}" type="button" data-select-file="${fileId}">
        ${fileGlyph(kind, em)}
        <span class="file-copy"><span class="file-name">${escapeHtml(name)}</span><span class="file-subline">${escapeHtml(subline)}</span></span>
      </button>
    `;
    return `
      <aside class="workspace-pane files-pane">
        <div class="pane-bar"><strong>文件</strong><span class="pane-meta">${escapeHtml(task.id)}</span></div>
        <div class="file-tree">
          <details class="file-group" open>
            <summary>输入文件<span>7</span></summary>
            ${INPUT_FILES.map((file) => fileRow(file.id, file.name, `${file.label} · ${file.count}`)).join("")}
          </details>
          <details class="file-group" open>
            <summary>结果<span>1</span></summary>
            ${fileRow("result", "candidate_link.md", `候选传播链 · ${STATUS_META[task.status]?.label || task.status}`, "md", "MD")}
          </details>
          <details class="file-group">
            <summary>模板<span>2</span></summary>
            ${TEMPLATE_FILES.map((file) => fileRow(file.id, file.name, `${file.label}`, "template", "JSON")).join("")}
          </details>
        </div>
      </aside>
    `;
  }

  function renderChainResult(task) {
    const confirmed = task.status === "CONFIRMED";
    const edgeColor = confirmed ? "#3b835d" : "#b77a22";
    const dash = confirmed ? "" : 'stroke-dasharray="8 7"';
    const lineLabel = confirmed ? "正式链 · ACTIVE" : `候选链 · ${STATUS_META[task.status]?.label || task.status}`;
    const evidence = task.evidence;
    return `
      <div class="chain-result">
        <div class="chain-result-head">
          <strong>${confirmed ? "正式传播链" : "候选传播链"}</strong>
          <span class="mono">${escapeHtml(confirmed ? task.confirmedLinkNo : task.candidateNo)}</span>
        </div>
        <div class="chain-svg-wrap">
          <svg class="chain-svg" viewBox="0 0 720 245" role="img" aria-label="传播链关系图">
            <defs>
              <marker id="edgeArrow" viewBox="0 0 10 10" refX="8.8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M0 0 10 5 0 10z" fill="${edgeColor}"></path>
              </marker>
            </defs>
            <text x="360" y="37" text-anchor="middle" fill="${edgeColor}" font-size="11">${escapeHtml(lineLabel)}</text>
            <text x="360" y="56" text-anchor="middle" fill="#8b94a0" font-size="10">score ${task.score}　·　generation ${task.generation}</text>
            <path d="M 253 125 C 318 56 402 56 467 125" fill="none" stroke="${edgeColor}" stroke-width="1.8" ${dash} marker-end="url(#edgeArrow)"></path>
            <rect x="42" y="103" width="211" height="65" rx="5" fill="#ffffff" stroke="#bccddb" stroke-width="1.2"></rect>
            <rect x="468" y="103" width="211" height="65" rx="5" fill="#ffffff" stroke="#bccddb" stroke-width="1.2"></rect>
            <circle cx="62" cy="121" r="4.5" fill="${edgeColor}"></circle>
            <circle cx="488" cy="121" r="4.5" fill="${edgeColor}"></circle>
            <text x="148" y="130" text-anchor="middle" fill="#314557" font-size="13" font-weight="600">${escapeHtml(task.sourceCase)}</text>
            <text x="148" y="149" text-anchor="middle" fill="#8793a3" font-size="10">指示病例</text>
            <text x="574" y="130" text-anchor="middle" fill="#314557" font-size="13" font-weight="600">${escapeHtml(task.targetCase)}</text>
            <text x="574" y="149" text-anchor="middle" fill="#8793a3" font-size="10">关联病例</text>
            <text x="360" y="219" text-anchor="middle" fill="#8793a3" font-size="10">点击左侧输入文件可以查看对应数据</text>
          </svg>
        </div>
        <div class="chain-legend">
          <span><i class="legend-line${confirmed ? " solid" : ""}"></i>${confirmed ? "已写入 confirmed_link" : "候选边（待人工复核）"}</span>
          <span>证据 ${evidence.length} 条</span>
        </div>
        <dl class="chain-facts">
          <div><dt>关系</dt><dd>人际传播</dd></div>
          <div><dt>代次</dt><dd>${task.generation}</dd></div>
          <div><dt>风险</dt><dd>${escapeHtml(task.riskLabel)}</dd></div>
          <div><dt>可信度</dt><dd>${task.score} / 100</dd></div>
        </dl>
        <p class="muted-note">${confirmed ? "正式链来自 confirmed_link；来源候选链：" + escapeHtml(task.candidateNo) : "候选链只是线索，终审通过前不会写入 confirmed_link。"}</p>
      </div>
    `;
  }

  function renderPreviewPane(task) {
    const isResult = state.selectedFile === "result";
    const name = isResult ? "candidate_link.md" : fileName(state.selectedFile);
    const kind = isResult ? "md" : (TEMPLATE_FILES.some((file) => file.id === state.selectedFile) ? "JSON" : "JSON");
    const content = isResult ? renderChainResult(task) : codeView(fileText(task, state.selectedFile));
    return `
      <section class="workspace-pane preview-pane">
        <div class="preview-toolbar">
          <strong>${escapeHtml(name)}</strong>
          <span>${isResult ? "渲染结果" : escapeHtml(kind)}</span>
        </div>
        <div class="preview-body">
          ${content}
        </div>
      </section>
    `;
  }

  function progressSteps(task) {
    const isConfirmed = task.status === "CONFIRMED";
    const reviewDone = isConfirmed;
    const reviewCurrent = !isConfirmed;
    return `
      <ol class="progress-steps">
        <li class="progress-step done"><span class="step-marker"></span><span class="step-copy"><span class="step-title">解析输入</span><span class="step-desc">7 类输入文件</span></span><span class="step-time">10:40</span></li>
        <li class="progress-step done"><span class="step-marker"></span><span class="step-copy"><span class="step-title">规则与图计算</span><span class="step-desc">query_overlap · check_rules</span></span><span class="step-time">10:41</span></li>
        <li class="progress-step done"><span class="step-marker"></span><span class="step-copy"><span class="step-title">模型推理</span><span class="step-desc">候选传播链</span></span><span class="step-time">10:41</span></li>
        <li class="progress-step done"><span class="step-marker"></span><span class="step-copy"><span class="step-title">可信度评分</span><span class="step-desc">${task.score} / 100</span></span><span class="step-time">10:42</span></li>
        <li class="progress-step ${reviewDone ? "done" : reviewCurrent ? "current" : "waiting"}"><span class="step-marker"></span><span class="step-copy"><span class="step-title">人工复核</span><span class="step-desc">${isConfirmed ? "已确认，写入正式链" : "等待人工复核"}</span></span><span class="step-time">${isConfirmed ? "11:02" : "当前"}</span></li>
      </ol>
    `;
  }

  function renderProgressPane(task) {
    const isConfirmed = task.status === "CONFIRMED";
    const percent = isConfirmed ? 100 : task.status === "INITIAL_APPROVED" ? 86 : 82;
    const stateText = isConfirmed
      ? "复核完成，正式链已生成"
      : task.status === "INITIAL_APPROVED"
        ? "初审通过，等待终审"
        : task.status === "NEED_MORE_INFO"
          ? "待补充资料"
          : "分析完成，等待初审";
    return `
      <aside class="workspace-pane progress-pane">
        <div class="pane-bar"><strong>AI 推理进度</strong><span class="pane-meta">${percent}%</span></div>
        <div class="progress-body">
          <div class="progress-state">${escapeHtml(stateText)}</div>
          <div class="progress-bar"><span style="width:${percent}%"></span></div>
          ${progressSteps(task)}
          <details class="run-log" open>
            <summary>运行日志</summary>
            <div class="log-lines">
              <div class="log-line"><b>INFO</b>　输入 schema 校验通过</div>
              <div class="log-line"><b>INFO</b>　query_overlap 返回 2 条交集</div>
              <div class="log-line ${task.risk === "HIGH" ? "warn" : ""}"><b>${task.risk === "HIGH" ? "WARN" : "INFO"}</b>　${task.risk === "HIGH" ? "高风险候选链等待人工复核" : "候选链已生成，等待人工复核"}</div>
              <div class="log-line"><b>INFO</b>　未写入 confirmed_link</div>
            </div>
          </details>
        </div>
      </aside>
    `;
  }

  function reviewTrail(task) {
    const trail = [];
    if (task.status === "NEED_MORE_INFO") trail.push(["10-22", "退回补充", "reviewer · 待补充轨迹或访谈佐证"]);
    if (["INITIAL_APPROVED", "CONFIRMED"].includes(task.status)) trail.push(["10:18", "初审通过", "reviewer · 通过初审，进入待终审"]);
    if (task.status === "PENDING_REVIEW") trail.push(["当前", "等待初审", "候选链等待研判复核人员处理"]);
    if (task.status === "INITIAL_APPROVED") trail.push(["当前", "等待终审", "候选链等待专家/科室负责人处理"]);
    if (task.status === "CONFIRMED") trail.push(["11:02", "终审通过", `expert · ${task.confirmedLinkNo}`]);
    if (task.status === "REJECTED") trail.push(["—", "已驳回", "候选链不进入正式链"]);
    return trail;
  }

  function renderReviewPanel(task) {
    const stageInitial = hasPerm("link:initial_review");
    const stageExpert = hasPerm("link:final_approve");
    const initialAllowed = stageInitial && ["PENDING_REVIEW", "NEED_MORE_INFO"].includes(task.status);
    const expertAllowed = stageExpert && task.status === "INITIAL_APPROVED";
    const stageLabel = initialAllowed ? "初审" : expertAllowed ? "终审" : stageInitial ? "初审" : "终审";
    let actions = "";
    if (initialAllowed) {
      actions = `
        <button class="btn btn-primary" type="button" data-review-action="CONFIRM" data-stage="INITIAL">确认通过</button>
        <button class="btn" type="button" data-review-action="MODIFY" data-stage="INITIAL">修改后通过</button>
        ${task.status !== "NEED_MORE_INFO" ? '<button class="btn btn-warning" type="button" data-review-action="NEED_MORE_INFO" data-stage="INITIAL">退回补充</button>' : ""}
        <button class="btn" type="button" data-review-action="MERGE" data-stage="INITIAL">合并</button>
        <button class="btn btn-danger" type="button" data-review-action="REJECT" data-stage="INITIAL">驳回</button>
      `;
    } else if (expertAllowed) {
      actions = `
        <button class="btn btn-success" type="button" data-review-action="APPROVE" data-stage="EXPERT">终审通过</button>
        <button class="btn btn-warning" type="button" data-review-action="RETURN" data-stage="EXPERT">退回初审</button>
        <button class="btn btn-danger" type="button" data-review-action="REJECT" data-stage="EXPERT">驳回</button>
      `;
    }

    const stateHint = initialAllowed || expertAllowed
      ? "审核意见会随审核提交写入审核记录。"
      : `当前任务状态为「${STATUS_META[task.status]?.label || task.status}」，不在${stageLabel}环节。`;
    const stepLabel = initialAllowed || expertAllowed
      ? `${stageLabel} · ${task.candidateNo}`
      : `${stageLabel}`;

    return `
      <div class="subpage">
        <div class="subpage-heading">
          <h2>${stepLabel}</h2>
          <p>${stateHint}</p>
        </div>
        <div class="review-brief">
          <div><span>来源病例</span><strong>${escapeHtml(task.sourceCase)}</strong><em>→ ${escapeHtml(task.targetCase)}</em></div>
          <div><span>候选链</span><strong>${escapeHtml(task.candidateNo)}</strong><em>version_no ${task.versionNo} · 风险 ${escapeHtml(task.riskLabel)} · 可信度 ${task.score}</em></div>
        </div>
        <section class="review-section">
          <h3>证据</h3>
          <ul class="evidence-list">${task.evidence.map((item) => `<li><code>${escapeHtml(item)}</code></li>`).join("")}</ul>
        </section>
        <section class="review-section">
          <h3>规则命中</h3>
          <ul class="rule-list">${task.ruleHits.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        </section>
        <section class="review-section">
          <h3>反向证据 / 待补证</h3>
          <p class="review-note">${escapeHtml(task.counterEvidence)}</p>
        </section>
        <label class="field">
          <span>审核意见</span>
          <textarea id="reviewComment" placeholder="填写审核意见、修改说明或退回原因"></textarea>
        </label>
        <div class="review-actions">
          ${actions}
          <span class="spacer"></span>
          ${canDispatch() ? '<button class="btn btn-quiet" type="button" data-demo-action="dispatch">派发核查任务</button>' : ""}
        </div>
        <section class="review-section">
          <h3>审核记录</h3>
          <ul class="review-trail">
            ${reviewTrail(task).map(([time, title, desc]) => `<li><time>${escapeHtml(time)}</time><span><strong>${escapeHtml(title)}</strong>　${escapeHtml(desc)}</span></li>`).join("")}
          </ul>
        </section>
      </div>
    `;
  }

  function renderReportPanel(task) {
    return `
      <div class="subpage">
        <div class="subpage-heading">
          <h2>导出报告</h2>
          <p>按当前任务生成报告。</p>
        </div>
        <form class="report-form" data-form="report-demo">
          <label class="field">
            <span>报告类型</span>
            <select name="reportType">
              <option value="CHAIN_REPORT">CHAIN_REPORT</option>
              <option value="CASE_REPORT">CASE_REPORT</option>
              <option value="BATCH_REPORT">BATCH_REPORT</option>
              <option value="OVERVIEW_REPORT">OVERVIEW_REPORT</option>
            </select>
          </label>
          <label class="field">
            <span>导出格式</span>
            <select name="format">
              <option value="WORD">WORD</option>
              <option value="PDF">PDF</option>
              <option value="EXCEL">EXCEL</option>
            </select>
          </label>
          <label class="field">
            <span>目标编号</span>
            <input name="targetNo" value="${escapeHtml(task.candidateNo)}">
          </label>
          <div class="report-actions">
            <button class="btn btn-primary" type="submit">导出报告</button>
          </div>
        </form>
      </div>
    `;
  }

  function renderWorkspace() {
    const task = currentTask();
    if (!task) {
      return `<div class="empty-line">没有找到任务。</div>`;
    }
    if (state.wsView === "review" && !canReview()) state.wsView = "workspace";
    if (!["workspace", "review", "report"].includes(state.wsView)) state.wsView = "workspace";
    const reviewTabLabel = hasPerm("link:final_approve") && !hasPerm("link:initial_review") ? "终审" : "初审";
    return `
      <div class="workspace-bar">
        <div>
          <div class="breadcrumb"><button type="button" data-nav="tasks">任务</button> / <span>${escapeHtml(task.id)}</span></div>
          <div class="workspace-title">
            <h1>${escapeHtml(task.title)}</h1>
            ${statusLabel(task.status)}
          </div>
          <div class="workspace-meta">
            <span class="mono">${escapeHtml(task.id)}</span>
            <span>批次 ${escapeHtml(task.batchNo)}</span>
            <span>${escapeHtml(task.diseaseName)}</span>
            <span>${escapeHtml(task.riskLabel)}</span>
            <span>version ${task.versionNo}</span>
          </div>
        </div>
      </div>
      <nav class="workspace-tabs" aria-label="工作区页签">
        <button class="workspace-tab ${state.wsView === "workspace" ? "active" : ""}" type="button" data-ws-view="workspace">工作区</button>
        ${canReview() ? `<button class="workspace-tab ${state.wsView === "review" ? "active" : ""}" type="button" data-ws-view="review">${reviewTabLabel}</button>` : ""}
        <button class="workspace-tab ${state.wsView === "report" ? "active" : ""}" type="button" data-ws-view="report">报告</button>
      </nav>
      <div class="workspace-body">
        ${state.wsView === "workspace" ? `<div class="workspace-viewport"><div class="workspace-grid">${renderFilePane(task)}${renderPreviewPane(task)}${renderProgressPane(task)}</div></div>` : ""}
        ${state.wsView === "review" ? renderReviewPanel(task) : ""}
        ${state.wsView === "report" ? renderReportPanel(task) : ""}
      </div>
    `;
  }

  function renderManagePage() {
    if (!canManage()) return '<div class="empty-line">没有可用的管理入口。</div>';
    const blocks = [];
    if (hasPerm("data:import")) {
      blocks.push(`
        <section class="manage-block">
          <h2>数据导入</h2>
          <p>上传数据文件，解析后生成导入批次。</p>
          <div class="upload-box"><strong>选择或拖入数据文件</strong><span>支持 xlsx、csv、docx、pdf、txt</span></div>
          <form class="manage-form" data-form="import-demo">
            <label class="field"><span>来源机构</span><input value="CDC3301"></label>
            <label class="field"><span>病种代码</span><select><option>INFLUENZA</option><option>NOROVIRUS</option><option>DENGUE</option><option>CHIKUNGUNYA</option></select></label>
            <label class="field"><span>数据日期</span><input type="date" value="2026-12-28"></label>
            <label class="field"><span>请求号</span><input value="REQ-20261228-004"></label>
            <div class="report-actions"><button class="btn btn-primary" type="submit">上传并解析</button></div>
          </form>
        </section>
      `);
    }
    if (hasPerm("user:manage")) {
      blocks.push(`
        <section class="manage-block">
          <h2>用户管理</h2>
          <p>创建账号并写入角色默认权限。</p>
          <form class="manage-form" data-form="user-demo">
            <label class="field"><span>用户名</span><input value="new_reviewer"></label>
            <label class="field"><span>姓名</span><input value="新复核人员"></label>
            <label class="field"><span>机构编码</span><input value="CDC3301"></label>
            <label class="field"><span>初始密码</span><input type="password" value="Input@12345"></label>
            <label class="field"><span>角色</span><select><option>研判复核人员</option><option>专家/科室负责人</option><option>数据管理员</option><option>审计人员</option><option>系统管理员</option></select></label>
            <label class="field"><span>数据范围</span><select><option>330100</option><option>CDC3301</option><option>全部</option></select></label>
            <div class="report-actions"><button class="btn btn-primary" type="submit">创建用户</button></div>
          </form>
        </section>
      `);
    }
    if (hasPerm("permission:manage")) {
      blocks.push(`
        <section class="manage-block">
          <h2>角色授权</h2>
          <p>调整用户角色和数据范围。</p>
          <form class="manage-form" data-form="role-demo">
            <label class="field"><span>用户 ID</span><input value="8"></label>
            <label class="field"><span>角色</span><select><option>研判复核人员</option><option>专家/科室负责人</option><option>数据管理员</option><option>审计人员</option><option>系统管理员</option></select></label>
            <label class="field full"><span>数据范围</span><input value="330100"></label>
            <div class="report-actions"><button class="btn btn-primary" type="submit">更新角色</button></div>
          </form>
        </section>
      `);
    }
    if (hasPerm("audit:read")) {
      blocks.push(`
        <section class="manage-block">
          <h2>审计日志</h2>
          <p>按用户、模块和时间查询系统操作留痕。</p>
          <form class="filter-bar" style="margin-bottom:12px;" data-form="audit-demo">
            <label class="field"><span>用户 ID</span><input placeholder="例如 3"></label>
            <label class="field"><span>模块</span><input placeholder="REVIEW / TASK / REPORT"></label>
            <button class="btn btn-primary" type="submit">查询</button>
          </form>
          <table class="audit-table">
            <thead><tr><th>时间</th><th>用户</th><th>模块</th><th>动作</th><th>对象</th><th>结果</th></tr></thead>
            <tbody>
              ${MOCK_AUDIT.map((row) => `<tr><td>${escapeHtml(row.time)}</td><td>${escapeHtml(row.username)} <span style="color:#9aa4b1;">#${row.userId}</span></td><td>${escapeHtml(row.module)}</td><td class="mono">${escapeHtml(row.action)}</td><td class="mono">${escapeHtml(row.object)}</td><td>${escapeHtml(row.result)}</td></tr>`).join("")}
            </tbody>
          </table>
        </section>
      `);
    }
    return `
      <div class="page-heading"><div><h1>${escapeHtml(manageLabel())}</h1><p>当前身份可用的管理功能。</p></div></div>
      <div class="manage-layout">${blocks.join("")}</div>
    `;
  }

  function renderPage() {
    const main = $("#mainContent");
    main.classList.toggle("workspace-main", state.page === "workspace");
    const pages = {
      home: renderHome,
      tasks: renderTasksPage,
      query: renderQueryPage,
      manage: renderManagePage,
      workspace: renderWorkspace,
    };
    main.innerHTML = (pages[state.page] || renderHome)();
  }

  function render() {
    const visibleIds = topNavItems().filter((item) => item.visible).map((item) => item.id);
    if (state.page !== "workspace" && state.page !== "home" && !visibleIds.includes(state.page)) {
      state.page = "home";
    }
    if (state.page === "workspace" && !state.taskId) {
      state.taskId = TASKS[0].id;
    }
    renderTopNav();
    renderHeaderUser();
    renderPage();

    const unread = (NOTIFICATIONS_BY_ROLE[state.role] || []).filter((item) => !item.read).length;
    const badge = $("#notificationBadge");
    badge.hidden = unread === 0;
    badge.textContent = String(unread);
  }

  function toast(message) {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
  }

  function showDialog(title, html, confirmText, toastText) {
    $("#dialogTitle").textContent = title;
    $("#dialogBody").innerHTML = html;
    $("#dialogConfirm").textContent = confirmText;
    pendingDialog = { toastText };
    $("#actionDialog").showModal();
  }

  function showReviewDialog(task, stage, action) {
    const labels = {
      CONFIRM: "确认通过",
      MODIFY: "修改后通过",
      NEED_MORE_INFO: "退回补充",
      MERGE: "合并到其他候选",
      REJECT: "驳回",
      APPROVE: "终审通过",
      RETURN: "退回初审",
    };
    const descriptions = {
      CONFIRM: "状态将进入待终审，候选链仍不会写为正式链。",
      MODIFY: "按字段白名单修改后进入待终审。",
      NEED_MORE_INFO: "状态将置为待补充，补充后可重新初审。",
      MERGE: "需选择被合并到的候选链；原候选将置为已合并。",
      REJECT: "候选链将驳回，不进入正式链。",
      APPROVE: "终审通过后系统写入正式传播链，并保留审核记录。",
      RETURN: "状态将退回待初审。",
    };
    const comment = $("#reviewComment")?.value.trim() || "（未填写审核意见）";
    showDialog(
      labels[action] || action,
      `<p>将提交：<code>candidateNo=${escapeHtml(task.candidateNo)}</code>　<code>stage=${stage}</code>　<code>action=${escapeHtml(action)}</code></p>
       <p>${escapeHtml(descriptions[action] || "")}</p>
       <p>审核意见：${escapeHtml(comment)}</p>`,
      "确认",
      "样例：审核请求未发送。"
    );
  }

  function showDispatchDialog(task) {
    showDialog(
      "派发核查任务",
      `<p>任务：<code>${escapeHtml(task.id)}</code></p>
       <label class="field full" style="margin-top:12px;"><span>任务内容</span><textarea placeholder="请核实轨迹与接触记录是否一致"></textarea></label>`,
      "派发",
      "样例：任务派发请求未发送。"
    );
  }

  function renderNotifications() {
    const list = NOTIFICATIONS_BY_ROLE[state.role] || [];
    const container = $("#notificationList");
    if (list.length === 0) {
      container.innerHTML = '<p class="empty-line" style="padding:14px 16px;">暂无消息</p>';
      return;
    }
    container.innerHTML = list.map((item) => `
      <div class="notification-item">
        <div class="notification-title">${escapeHtml(item.title)}</div>
        <p>${escapeHtml(item.content)}</p>
        <time>${escapeHtml(item.time)} · ${item.read ? "已读" : "未读"}</time>
      </div>
    `).join("");
  }

  function handleDemoAction(action) {
    if (action === "new-task") {
      toast("样例中新建分析任务暂未接入。");
      return;
    }
    if (action === "dispatch") {
      const task = currentTask();
      if (task && canDispatch()) showDispatchDialog(task);
      return;
    }
  }

  function bindEvents() {
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const nav = target.closest("[data-nav]");
      if (nav) {
        event.preventDefault();
        navigate(nav.dataset.nav);
        return;
      }
      const open = target.closest("[data-open-task]");
      if (open) {
        openTask(open.dataset.openTask);
        return;
      }
      const wsView = target.closest("[data-ws-view]");
      if (wsView) {
        state.wsView = wsView.dataset.wsView;
        render();
        return;
      }
      const file = target.closest("[data-select-file]");
      if (file) {
        state.selectedFile = file.dataset.selectFile;
        render();
        return;
      }
      const review = target.closest("[data-review-action]");
      if (review) {
        const task = currentTask();
        if (task) showReviewDialog(task, review.dataset.stage, review.dataset.reviewAction);
        return;
      }
      const demo = target.closest("[data-demo-action]");
      if (demo) {
        handleDemoAction(demo.dataset.demoAction);
        return;
      }
      const close = target.closest("[data-close-dialog]");
      if (close) {
        close.closest("dialog")?.close();
      }
    });

    document.addEventListener("submit", (event) => {
      const form = event.target.closest("form[data-form]");
      if (!form) return;
      event.preventDefault();
      const data = new FormData(form);
      const type = form.dataset.form;
      if (type === "task-filter") {
        state.taskQuery = String(data.get("query") || "");
        state.taskStatus = String(data.get("status") || "all");
        render();
        return;
      }
      if (type === "query-filter") {
        state.caseQuery = String(data.get("query") || "");
        state.caseType = String(data.get("caseType") || "all");
        render();
        return;
      }
      toast("样例：表单未连接后端，请求未发送。");
    });

    $("#notificationButton").addEventListener("click", () => {
      renderNotifications();
      $("#notificationDialog").showModal();
    });

    $("#logoutButton").addEventListener("click", () => {
      toast("样例：退出登录请求未发送。");
    });

    $("#dialogConfirm").addEventListener("click", () => {
      $("#actionDialog").close();
      if (pendingDialog?.toastText) toast(pendingDialog.toastText);
      pendingDialog = null;
    });

    $$("dialog").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  function init() {
    const params = new URLSearchParams(window.location.search);
    const role = params.get("role");
    if (role && ROLES[role]) state.role = role;
    const tab = params.get("tab");
    if (["workspace", "review", "report"].includes(tab)) state.wsView = tab;
    const taskId = params.get("task");
    if (taskId && taskById(taskId)) state.taskId = taskId;
    const file = params.get("file");
    if (file && (INPUT_FILES.some((item) => item.id === file) || TEMPLATE_FILES.some((item) => item.id === file) || file === "result")) {
      state.selectedFile = file;
    }
    const view = params.get("view");
    if (view === "workspace") {
      state.page = "workspace";
      if (!state.taskId) state.taskId = TASKS[0].id;
    } else if (view) {
      const visibleIds = topNavItems().filter((item) => item.visible).map((item) => item.id);
      if (visibleIds.includes(view)) state.page = view;
    }
    bindEvents();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
