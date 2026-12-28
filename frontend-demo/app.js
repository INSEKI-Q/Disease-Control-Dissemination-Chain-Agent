(() => {
  "use strict";

  const ROLE_ORDER = ["admin", "data_admin", "reviewer", "expert", "auditor"];

  const ROLES = {
    admin: {
      username: "admin",
      name: "系统管理员",
      shortName: "系统管理员",
      status: "正常",
      scope: "全部",
      scopeDetail: "全部数据范围",
      intro: "管理用户与授权、查看审计，也可使用只读综合查询与报告导出。",
      perms: ["user:manage", "permission:manage", "audit:read", "query:read"],
    },
    data_admin: {
      username: "data_admin",
      name: "数据管理员",
      shortName: "数据管理员",
      status: "正常",
      scope: "本机构 · CDC3301",
      scopeDetail: "本机构数据范围",
      intro: "负责上传和查询导入批次，可使用只读综合查询、图谱和报告导出。",
      perms: ["data:import", "query:read"],
    },
    reviewer: {
      username: "reviewer",
      name: "研判复核人员",
      shortName: "复核人员",
      status: "正常",
      scope: "本辖区 · 330100",
      scopeDetail: "本辖区数据范围",
      intro: "处理待初审候选链；可执行初审动作，并可派发核查任务。",
      perms: ["link:initial_review", "query:read"],
    },
    expert: {
      username: "expert",
      name: "专家/科室负责人",
      shortName: "专家",
      status: "正常",
      scope: "本辖区 · 330100",
      scopeDetail: "本辖区数据范围",
      intro: "处理初审通过后的待终审候选链；通过后由后端写入正式链。",
      perms: ["link:final_approve", "query:read"],
    },
    auditor: {
      username: "auditor",
      name: "审计人员",
      shortName: "审计人员",
      status: "正常",
      scope: "全部",
      scopeDetail: "全部数据范围",
      intro: "只读查看审计日志、综合查询、图谱与报告；没有审核或派发入口。",
      perms: ["audit:read", "query:read"],
    },
  };

  const STATUS_META = {
    PENDING_REVIEW: { label: "待初审", className: "badge-orange" },
    INITIAL_APPROVED: { label: "待终审", className: "badge-blue" },
    NEED_MORE_INFO: { label: "待补充", className: "badge-amber" },
    EXPERT_APPROVED: { label: "终审通过", className: "badge-green" },
    CONFIRMED: { label: "已确认", className: "badge-green" },
    REJECTED: { label: "已驳回", className: "badge-red" },
    MERGED: { label: "已合并", className: "badge-gray" },
  };

  const TASKS = [
    {
      id: "T20261228-004",
      title: "某学校流感样病例聚集性疫情",
      diseaseName: "流行性感冒",
      diseaseCode: "INFLUENZA",
      status: "PENDING_REVIEW",
      risk: "HIGH",
      riskLabel: "高风险",
      updated: "12-28 10:42",
      region: "330100",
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
      counterEvidence: "尚未取得现场监控或访谈佐证；候选链不得当作正式链。",
      markdown:
        "# 任务 T20261228-004\n\n## 候选传播链\n- 病例 C20261228-004A → C20261228-004B\n- 关系：人际传播 · 代次 1\n- 风险：HIGH\n- 证据：TRK-20261228-004-01、TRK-20261228-004-02、CT-20261228-004-01\n\n> 候选链状态：PENDING_REVIEW（待初审）\n> 只有专家终审通过后，后端才会写入 confirmed_link。",
    },
    {
      id: "T20261228-003",
      title: "某餐厅诺如病毒胃肠炎聚集性疫情",
      diseaseName: "诺如病毒胃肠炎",
      diseaseCode: "NOROVIRUS",
      status: "INITIAL_APPROVED",
      risk: "GENERAL",
      riskLabel: "一般风险",
      updated: "12-28 10:18",
      region: "330100",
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
      counterEvidence: "食源性/水源性暴露仍需结合食堂留样和供水记录核实。",
      markdown:
        "# 任务 T20261228-003\n\n## 候选传播链\n- 病例 C20261228-003A → C20261228-003B\n- 关系：共同暴露 · 代次 1\n- 风险：GENERAL\n- 现状：INITIAL_APPROVED（待终审）\n\n> 初审已通过，但仍不是正式结论。",
    },
    {
      id: "T20261228-002",
      title: "某社区登革热输入风险线索",
      diseaseName: "登革热",
      diseaseCode: "DENGUE",
      status: "NEED_MORE_INFO",
      risk: "HIGH",
      riskLabel: "高风险",
      updated: "12-28 09:46",
      region: "330100",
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
      markdown:
        "# 任务 T20261228-002\n\n## 待补充\n- 缺病例 C20261228-002A 的完整活动轨迹\n- 缺核心区布雷图指数与成蚊密度\n\n> 当前状态：NEED_MORE_INFO（待补充）",
    },
    {
      id: "T20261228-001",
      title: "某学校基孔肯雅热风险线索",
      diseaseName: "基孔肯雅热",
      diseaseCode: "CHIKUNGUNYA",
      status: "CONFIRMED",
      risk: "GENERAL",
      riskLabel: "一般风险",
      updated: "12-28 09:12",
      region: "330100",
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
      counterEvidence: "无阻断性反向证据；已终审并写入正式链。",
      markdown:
        "# 任务 T20261228-001\n\n## 正式传播链\n- 正式链号：LINK-20261228-001\n- 病例：C20261228-001A → C20261228-001B\n- 状态：ACTIVE\n\n> 本正式链来自 confirmed_link；来源候选链为 CAND-20261228-001-01。",
    },
  ];

  const INPUT_FILES = [
    { name: "persons.json", label: "人员", count: "2 条", icon: "JS" },
    { name: "cases.json", label: "病例", count: "2 条", icon: "JS" },
    { name: "venues.json", label: "场所", count: "1 条", icon: "JS" },
    { name: "tracks.json", label: "轨迹", count: "2 条", icon: "JS" },
    { name: "contacts.json", label: "接触", count: "1 条", icon: "JS" },
    { name: "lab_results.json", label: "实验室", count: "2 条", icon: "JS" },
    { name: "epi_records.json", label: "流调记录", count: "1 条", icon: "JS" },
  ];

  const TEMPLATE_FILES = [
    { name: "agent-input-v0.2.schema.json", label: "输入模板" },
    { name: "agent-output-v0.1.schema.json", label: "输出模板" },
  ];

  const MOCK_CASES = [
    {
      caseNo: "C20261228-004A",
      name: "指示病例 A",
      caseType: "确诊病例",
      clinicalSeverity: "中型",
      currentStatus: "现症",
      onset: "2026-12-24 08:00",
      region: "330100",
      candidateCount: 1,
      confirmedCount: 0,
      taskId: "T20261228-004",
    },
    {
      caseNo: "C20261228-004B",
      name: "续发病例 B",
      caseType: "确诊病例",
      clinicalSeverity: "轻型",
      currentStatus: "现症",
      onset: "2026-12-26 09:30",
      region: "330100",
      candidateCount: 1,
      confirmedCount: 0,
      taskId: "T20261228-004",
    },
    {
      caseNo: "C20261228-003A",
      name: "指示病例",
      caseType: "实验室诊断",
      clinicalSeverity: "轻型",
      currentStatus: "现症",
      onset: "2026-12-25 14:00",
      region: "330100",
      candidateCount: 1,
      confirmedCount: 0,
      taskId: "T20261228-003",
    },
    {
      caseNo: "C20261228-001B",
      name: "续发病例",
      caseType: "确诊病例",
      clinicalSeverity: "轻型",
      currentStatus: "现症",
      onset: "2026-12-25 16:20",
      region: "330100",
      candidateCount: 1,
      confirmedCount: 1,
      taskId: "T20261228-001",
    },
  ];

  const MOCK_AUDIT = [
    { time: "12-28 10:42:11", userId: 3, username: "reviewer", module: "REVIEW", action: "SUBMIT_REVIEW", object: "CAND-20261228-004-01", result: "SUCCESS" },
    { time: "12-28 10:21:37", userId: 3, username: "reviewer", module: "TASK", action: "DISPATCH_VERIFICATION_TASK", object: "VT-20261228-004", result: "SUCCESS" },
    { time: "12-28 10:18:05", userId: 3, username: "reviewer", module: "REVIEW", action: "SUBMIT_REVIEW", object: "CAND-20261228-003-01", result: "SUCCESS" },
    { time: "12-28 09:58:20", userId: 4, username: "expert", module: "REVIEW", action: "SUBMIT_REVIEW", object: "CAND-20261228-001-01", result: "SUCCESS" },
    { time: "12-28 09:42:07", userId: 2, username: "data_admin", module: "IMPORT", action: "IMPORT_UPLOAD", object: "IB-20261228-004", result: "SUCCESS" },
    { time: "12-28 09:30:19", userId: 5, username: "auditor", module: "AUDIT", action: "QUERY_AUDIT_LOG", object: "audit_log", result: "SUCCESS" },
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

  const WS_TABS = [
    { id: "overview", label: "结果概览" },
    { id: "graph", label: "传播链图" },
    { id: "evidence", label: "证据与规则" },
    { id: "review", label: "审核记录" },
    { id: "markdown", label: "Markdown 预览" },
  ];

  const state = {
    role: "reviewer",
    page: "home",
    taskId: null,
    wsTab: "overview",
    taskQuery: "",
    taskStatus: "all",
    caseQuery: "",
    caseType: "all",
  };

  let toastTimer = null;
  let pendingDialog = null;

  const ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m3 11 9-8 9 8v9h-6v-6H9v6H3v-9Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    tasks: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    review: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12 4.2 4.2L19 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    query: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="6.8" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    manage: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3 5 6v6c0 4.2 3 7.2 7 9 4-1.8 7-4.8 7-9V6l-7-3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    help: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M9.5 9.2a2.6 2.6 0 1 1 4.1 2.1c-1 .7-1.6 1.2-1.6 2.4M12 17h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.7" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5v5l3.2 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13m0 0-5-5m5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12 4.2 4.2L19 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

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

  function badge(status) {
    const meta = STATUS_META[status] || { label: status, className: "badge-gray" };
    return `<span class="badge ${meta.className}">${escapeHtml(meta.label)}</span>`;
  }

  function riskBadge(task) {
    const className = task.risk === "HIGH" ? "badge-red" : "badge-gray";
    return `<span class="badge ${className}">${escapeHtml(task.riskLabel || task.risk)}</span>`;
  }

  function taskById(taskId) {
    return TASKS.find((task) => task.id === taskId) || null;
  }

  function currentTask() {
    return taskById(state.taskId);
  }

  function reviewStatuses() {
    if (hasPerm("link:initial_review")) return ["PENDING_REVIEW", "NEED_MORE_INFO"];
    if (hasPerm("link:final_approve")) return ["INITIAL_APPROVED"];
    return [];
  }

  function myReviewTasks() {
    const allowed = reviewStatuses();
    return TASKS.filter((task) => allowed.includes(task.status));
  }

  function taskAction(task) {
    if (hasPerm("link:initial_review") && ["PENDING_REVIEW", "NEED_MORE_INFO"].includes(task.status)) {
      return { label: "进入初审", className: "btn-primary" };
    }
    if (hasPerm("link:final_approve") && task.status === "INITIAL_APPROVED") {
      return { label: "进入终审", className: "btn-primary" };
    }
    return { label: "进入工作区", className: "btn-ghost" };
  }

  function topNavItems() {
    return [
      { id: "home", label: "首页", visible: true },
      { id: "tasks", label: "任务中心", visible: hasPerm("query:read") },
      { id: "review", label: "审核中心", visible: canReview() },
      { id: "query", label: "综合查询", visible: hasPerm("query:read") },
      { id: "manage", label: manageLabel(), visible: canManage() },
      { id: "help", label: "帮助", visible: true },
    ];
  }

  function navigate(page) {
    if (page !== "workspace" && !topNavItems().some((item) => item.id === page && item.visible)) {
      toast("当前角色没有这个入口。");
      return;
    }
    state.page = page;
    state.wsTab = "overview";
    render();
    window.scrollTo(0, 0);
  }

  function openTask(taskId) {
    if (!taskById(taskId)) return;
    if (!hasPerm("query:read")) {
      toast("当前角色没有 query:read 查询权限。");
      return;
    }
    state.page = "workspace";
    state.taskId = taskId;
    state.wsTab = "overview";
    render();
    window.scrollTo(0, 0);
  }

  function renderTopNav() {
    const activeId = state.page === "workspace" ? "tasks" : state.page;
    $("#topNav").innerHTML = topNavItems()
      .filter((item) => item.visible)
      .map((item) => `
        <button class="nav-button ${activeId === item.id ? "active" : ""}"
                type="button" data-nav="${item.id}">${escapeHtml(item.label)}</button>
      `)
      .join("");
  }

  function renderIdentity() {
    const role = currentRole();
    $("#identity").innerHTML = `
      <div class="identity-item">
        <span class="identity-label">人员</span>
        <span class="identity-value">${escapeHtml(role.username)}</span>
      </div>
      <div class="identity-item">
        <span class="identity-label">身份</span>
        <span class="identity-value">${escapeHtml(role.name)}</span>
      </div>
      <div class="identity-item">
        <span class="identity-label">状态</span>
        <span class="identity-value active-status"><span class="status-dot"></span>${escapeHtml(role.status)}</span>
      </div>
    `;
    $("#statusScope").textContent = `数据范围：${role.scope}`;
    document.title = `流调传播链智能研判 · ${role.name}`;
  }

  function permissionSummary() {
    const items = [];
    if (hasPerm("link:initial_review")) items.push(["审核", "初审：确认 / 修改 / 退回 / 合并 / 驳回"]);
    if (hasPerm("link:final_approve")) items.push(["审核", "终审：通过 / 退回 / 驳回"]);
    if (canDispatch()) items.push(["任务", "可派发核查任务"]);
    if (hasPerm("data:import")) items.push(["数据", "上传导入、批次查询"]);
    if (hasPerm("audit:read")) items.push(["审计", "只读查询，不提供删改按钮"]);
    if (hasPerm("user:manage")) items.push(["用户", "可新建用户"]);
    if (hasPerm("permission:manage")) items.push(["授权", "可分配角色和数据范围"]);
    if (hasPerm("query:read")) items.push(["查询", "综合查询 / 图谱 / 报告导出"]);
    if (items.length === 0) items.push(["账号", "仅登录与消息入口"]);
    return items;
  }

  function renderSidebar() {
    const role = currentRole();
    const shortcuts = [];
    if (canReview()) {
      shortcuts.push({ page: "review", icon: "review", label: "我的待办", badge: myReviewTasks().length });
    }
    shortcuts.push({ page: "tasks", icon: "clock", label: "历史任务" });
    if (hasPerm("query:read")) shortcuts.push({ page: "query", icon: "query", label: "综合查询" });
    if (canManage()) shortcuts.push({ page: "manage", icon: "manage", label: manageLabel() });

    $("#sidebar").innerHTML = `
      <div class="sidebar-title">操作栏</div>
      <div class="sidebar-nav">
        ${shortcuts.map((item) => `
          <button class="side-button ${state.page === item.page ? "active" : ""}"
                  type="button" data-nav="${item.page}">
            ${ICONS[item.icon] || ""}
            <span>${escapeHtml(item.label)}</span>
            ${item.badge ? `<span class="side-badge">${item.badge}</span>` : ""}
          </button>
        `).join("")}
      </div>
      <div class="side-divider"></div>
      <div class="sidebar-title">当前角色能做什么</div>
      <div class="sidebar-card">
        <div class="permission-summary">
          ${permissionSummary().map(([label, text]) => `<span><b>${escapeHtml(label)}</b>${escapeHtml(text)}</span>`).join("")}
        </div>
      </div>
      <div class="sidebar-card">
        <h4>数据范围</h4>
        <strong>${escapeHtml(role.scope)}</strong>
        <p>${escapeHtml(role.scopeDetail)}。服务端仍按 token 对应的权限和数据范围过滤。</p>
      </div>
      <div class="sidebar-card">
        <h4>快捷提示</h4>
        <p>业务入口由权限控制；未授权入口不渲染。没有状态条件时，即使有权限也不显示可提交按钮。</p>
      </div>
    `;
  }

  function renderTaskTable(tasks) {
    if (tasks.length === 0) {
      return `<div class="empty-state"><strong>没有符合条件的任务</strong>可以调整筛选条件，或回到首页查看全部任务。</div>`;
    }
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>任务</th>
              <th>状态</th>
              <th>病种</th>
              <th>更新时间</th>
              <th>入口</th>
            </tr>
          </thead>
          <tbody>
            ${tasks.map((task) => {
              const action = taskAction(task);
              return `
                <tr>
                  <td>
                    <div class="task-cell">
                      <span class="task-name">${escapeHtml(task.title)}</span>
                      <span class="task-meta mono">${escapeHtml(task.id)} · ${escapeHtml(task.batchNo)}</span>
                    </div>
                  </td>
                  <td>${badge(task.status)}</td>
                  <td>${escapeHtml(task.diseaseName)}</td>
                  <td class="task-meta">${escapeHtml(task.updated)}</td>
                  <td><button class="btn btn-small ${action.className}" type="button" data-open-task="${escapeHtml(task.id)}">${escapeHtml(action.label)}</button></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderTodoList(tasks) {
    if (tasks.length === 0) {
      return `<div class="empty-state"><strong>没有待你处理的人工审核</strong>${canReview() ? "新任务进入待办后会显示在这里。" : "当前角色没有 link:initial_review / link:final_approve 审核权限。"}</div>`;
    }
    return `
      <div class="todo-list">
        ${tasks.map((task) => `
          <button class="todo-item" type="button" data-open-task="${escapeHtml(task.id)}">
            <span class="todo-icon">${ICONS.review}</span>
            <span class="todo-copy">
              <span class="todo-title">${escapeHtml(task.title)}</span>
              <span class="todo-meta">${escapeHtml(task.id)} · ${escapeHtml(task.diseaseName)} · ${escapeHtml(task.updated)}</span>
            </span>
            <span class="todo-arrow">›</span>
          </button>
        `).join("")}
      </div>
    `;
  }

  function renderCapabilityList() {
    return `<div class="permission-summary">
      ${permissionSummary().map(([label, text]) => `<span><b>${escapeHtml(label)}</b>${escapeHtml(text)}</span>`).join("")}
    </div>`;
  }

  function renderHome() {
    const role = currentRole();
    const todos = myReviewTasks();
    const inProgress = TASKS.filter((task) => ["PENDING_REVIEW", "INITIAL_APPROVED", "NEED_MORE_INFO"].includes(task.status)).length;
    const confirmed = TASKS.filter((task) => task.status === "CONFIRMED").length;

    return `
      <section class="hero-card card">
        <div>
          <span class="eyebrow">工作首页</span>
          <h1>你好，${escapeHtml(role.username)}</h1>
          <p>${escapeHtml(role.intro)}</p>
          <div class="hero-chips">
            <span class="soft-chip"><span class="status-dot"></span>账号状态 · ${escapeHtml(role.status)}</span>
            <span class="soft-chip">身份 · ${escapeHtml(role.name)}</span>
            <span class="soft-chip">数据范围 · ${escapeHtml(role.scope)}</span>
          </div>
        </div>
        <div class="hero-focus">
          <span>当前工作范围</span>
          <strong>${escapeHtml(role.scope)}</strong>
          <small>数据范围由 token 对应权限决定；这里只做前端提示。</small>
        </div>
      </section>

      <div class="metric-grid">
        <section class="metric-card" style="--metric-color:#b45309;--metric-tint:#fff5df;">
          <div class="metric-top"><span>待我处理</span><span class="metric-icon">${ICONS.review}</span></div>
          <div class="metric-value">${todos.length}</div>
          <div class="metric-note">${canReview() ? "与当前角色审核阶段匹配" : "当前角色没有人工审核权限"}</div>
        </section>
        <section class="metric-card" style="--metric-color:#1d4ed8;--metric-tint:#eaf2ff;">
          <div class="metric-top"><span>进行中的任务</span><span class="metric-icon">${ICONS.clock}</span></div>
          <div class="metric-value">${inProgress}</div>
          <div class="metric-note">待初审、待终审、待补充的任务</div>
        </section>
        <section class="metric-card" style="--metric-color:#15803d;--metric-tint:#eaf8ef;">
          <div class="metric-top"><span>已确认正式链</span><span class="metric-icon">${ICONS.check}</span></div>
          <div class="metric-value">${confirmed}</div>
          <div class="metric-note">只有专家终审通过后才会写入</div>
        </section>
      </div>

      <div class="home-grid">
        <section class="card card-padding">
          <div class="card-header">
            <div>
              <h2 class="card-title">最近任务</h2>
              <p class="card-subtitle">任务列表是工作区入口；状态变化决定当前可执行动作。</p>
            </div>
            <button class="link-button" type="button" data-nav="tasks">查看全部任务 →</button>
          </div>
          ${renderTaskTable(TASKS)}
        </section>

        <div class="stack">
          <section class="card card-padding">
            <div class="card-header">
              <div>
                <h2 class="card-title">我的待办</h2>
                <p class="card-subtitle">只显示当前角色权限 + 当前任务状态都允许的操作入口。</p>
              </div>
              ${canReview() ? `<span class="badge badge-blue">${todos.length} 项</span>` : ""}
            </div>
            ${renderTodoList(todos)}
          </section>
          <section class="card card-padding">
            <div class="card-header">
              <h2 class="card-title">当前身份可做的事</h2>
            </div>
            ${renderCapabilityList()}
            <div class="callout">
              <strong>只做入口提示，不做授权：</strong>隐藏按钮不是安全边界。所有写操作仍由 Spring Security / PermissionChecker 在服务端重新校验。
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function taskFiltered() {
    const query = state.taskQuery.trim().toLowerCase();
    return TASKS.filter((task) => {
      const matchesQuery = !query ||
        `${task.id} ${task.title} ${task.diseaseName} ${task.candidateNo}`.toLowerCase().includes(query);
      const matchesStatus = state.taskStatus === "all" || task.status === state.taskStatus;
      return matchesQuery && matchesStatus;
    });
  }

  function renderTasksPage() {
    const filtered = taskFiltered();
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow">任务中心</span>
          <h1>任务列表</h1>
          <p class="page-subtitle">当前角色：${escapeHtml(currentRole().name)}。这里列出可以进入工作区的任务，状态标签和动作入口由权限决定。</p>
        </div>
        <div class="page-heading-actions">
          <span class="badge badge-blue">共 ${TASKS.length} 个任务</span>
        </div>
      </div>
      <section class="card filter-card">
        <form class="filter-form" data-form="task-filter">
          <label class="form-field grow">
            <span>搜索任务</span>
            <input name="query" type="search" placeholder="任务编号 / 标题 / 病种 / 候选链" value="${escapeHtml(state.taskQuery)}">
          </label>
          <label class="form-field">
            <span>任务状态</span>
            <select name="status">
              <option value="all"${state.taskStatus === "all" ? " selected" : ""}>全部状态</option>
              ${Object.entries(STATUS_META).map(([code, meta]) => `<option value="${code}"${state.taskStatus === code ? " selected" : ""}>${escapeHtml(meta.label)}</option>`).join("")}
            </select>
          </label>
          <button class="btn btn-primary" type="submit">应用筛选</button>
          <button class="btn btn-ghost" type="button" data-demo-action="reset-task-filter">重置</button>
        </form>
      </section>
      <section class="card card-padding">
        <div class="card-header">
          <div>
            <h2 class="card-title">${filtered.length} 个符合条件的任务</h2>
            <p class="card-subtitle">点击入口进入工作区；进入后仍只看到当前身份允许的审核/只读状态。</p>
          </div>
        </div>
        ${renderTaskTable(filtered)}
      </section>
    `;
  }

  function renderReviewPage() {
    const tasks = myReviewTasks();
    const isInitial = hasPerm("link:initial_review");
    const isExpert = hasPerm("link:final_approve");
    const roleLabel = isInitial ? "初审" : isExpert ? "终审" : "审核";
    const hint = isInitial
      ? "初审处理 PENDING_REVIEW / NEED_MORE_INFO：CONFIRM、MODIFY、REJECT、MERGE、NEED_MORE_INFO。"
      : "终审只处理 INITIAL_APPROVED：APPROVE、REJECT、RETURN。";
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow">审核中心</span>
          <h1>${roleLabel}待办</h1>
          <p class="page-subtitle">当前角色：${escapeHtml(currentRole().name)} · ${escapeHtml(hint)}</p>
        </div>
        <div class="page-heading-actions">
          ${isInitial ? '<span class="perm-badge">link:initial_review</span>' : ""}
          ${isExpert ? '<span class="perm-badge">link:final_approve</span>' : ""}
        </div>
      </div>
      <div class="callout callout-warning">
        <strong>高风险链：</strong>初审人与终审人必须不同；即使有按钮，前端也不绕过服务端的双人校验、状态机、字段白名单和乐观版本校验。
      </div>
      <section class="card card-padding" style="margin-top: 16px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">${tasks.length} 个待处理${roleLabel}任务</h2>
            <p class="card-subtitle">列表只负责入口；进入工作区后再按状态显示动作条。</p>
          </div>
        </div>
        ${renderTaskTable(tasks)}
        ${tasks.length === 0 ? '<div class="callout">当前没有待处理的审核任务。可以到任务中心查看其它状态的只读工作区。</div>' : ""}
      </section>
    `;
  }

  function caseFiltered() {
    const query = state.caseQuery.trim().toLowerCase();
    return MOCK_CASES.filter((item) => {
      const matchesQuery = !query || `${item.caseNo} ${item.name} ${item.caseType} ${item.currentStatus}`.toLowerCase().includes(query);
      const matchesType = state.caseType === "all" || item.caseType === state.caseType;
      return matchesQuery && matchesType;
    });
  }

  function renderQueryPage() {
    const cases = caseFiltered();
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow">综合查询</span>
          <h1>病例与链路检索</h1>
          <p class="page-subtitle">POST /api/query/cases/search · 需要 query:read。样例只做前端展示，不发送真实请求。</p>
        </div>
        <div class="page-heading-actions"><span class="perm-badge">query:read</span></div>
      </div>
      <section class="card filter-card">
        <form class="filter-form" data-form="query-filter">
          <label class="form-field grow">
            <span>关键词</span>
            <input name="query" type="search" placeholder="病例编号 / 名称 / 类型" value="${escapeHtml(state.caseQuery)}">
          </label>
          <label class="form-field">
            <span>诊断类型</span>
            <select name="caseType">
              <option value="all"${state.caseType === "all" ? " selected" : ""}>全部类型</option>
              <option value="确诊病例"${state.caseType === "确诊病例" ? " selected" : ""}>确诊病例</option>
              <option value="实验室诊断"${state.caseType === "实验室诊断" ? " selected" : ""}>实验室诊断</option>
            </select>
          </label>
          <button class="btn btn-primary" type="submit">查询</button>
          <button class="btn btn-ghost" type="button" data-demo-action="reset-query-filter">重置</button>
        </form>
      </section>
      <section class="card card-padding">
        <div class="card-header">
          <div>
            <h2 class="card-title">${cases.length} 条病例结果</h2>
            <p class="card-subtitle">接口返回会把 sourceFiles、candidateLinks、confirmedLinks 分开；候选链与正式链不能混在一起。</p>
          </div>
        </div>
        ${cases.length === 0 ? '<div class="empty-state"><strong>没有匹配的病例</strong>可以调整关键词或类型。</div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>病例编号</th><th>诊断类型</th><th>临床严重程度</th><th>现况</th><th>发病时间</th><th>链路</th><th>入口</th></tr>
              </thead>
              <tbody>
                ${cases.map((item) => `
                  <tr>
                    <td><div class="task-cell"><span class="task-name mono">${escapeHtml(item.caseNo)}</span><span class="task-meta">${escapeHtml(item.name)} · ${escapeHtml(item.region)}</span></div></td>
                    <td><span class="badge badge-gray">${escapeHtml(item.caseType)}</span></td>
                    <td>${escapeHtml(item.clinicalSeverity)}</td>
                    <td><span class="badge badge-green">${escapeHtml(item.currentStatus)}</span></td>
                    <td class="task-meta">${escapeHtml(item.onset)}</td>
                    <td><span class="task-meta">候选 ${item.candidateCount} · 正式 ${item.confirmedCount}</span></td>
                    <td><button class="btn btn-small btn-ghost" type="button" data-open-task="${escapeHtml(item.taskId)}">进入工作区</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
        <div class="callout"><strong>只读查询：</strong>所有只读角色都要经过 query:read；关键词、地区、数据范围和脱敏由服务端统一处理，前端不能自行扩大数据范围。</div>
      </section>
    `;
  }

  function renderImportPanel() {
    return `
      <section class="card card-padding">
        <div class="card-heading">
          <div>
            <h2>数据导入</h2>
            <p>POST /api/import/upload · 上传后生成导入批次，再可按 batchNo 查询解析结果。</p>
          </div>
          <span class="perm-badge">data:import</span>
        </div>
        <div class="upload-zone">
          <strong>选择或拖入数据文件（原型）</strong>
          <small>支持 xlsx / csv / docx / pdf / txt；样例不会上传文件</small>
        </div>
        <div class="form-grid">
          <label class="form-field">
            <span>来源机构 sourceOrg</span>
            <input value="CDC3301" aria-label="来源机构">
          </label>
          <label class="form-field">
            <span>病种 diseaseCode</span>
            <select aria-label="病种">
              <option>INFLUENZA</option><option>NOROVIRUS</option><option>DENGUE</option><option>CHIKUNGUNYA</option>
            </select>
          </label>
          <label class="form-field">
            <span>数据日期 dataDate</span>
            <input type="date" value="2026-12-28" aria-label="数据日期">
          </label>
          <label class="form-field">
            <span>请求号 requestId</span>
            <input value="REQ-20261228-004" aria-label="请求号">
          </label>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" type="button" data-demo-action="import">上传并解析（演示）</button>
          <span class="inline-note">同请求号幂等；同文件换请求号也会做重复导入判断。</span>
        </div>
        <div class="callout"><strong>入口范围：</strong>只有 data:import 的数据管理员显示这个入口；admin 也没有数据导入权限（其默认权限为 user:manage、permission:manage、audit:read、query:read）。</div>
      </section>
    `;
  }

  function renderCreateUserPanel() {
    return `
      <section class="card card-padding">
        <div class="card-heading">
          <div>
            <h2>新建用户</h2>
            <p>POST /api/admin/users · 创建账号并写默认角色权限。</p>
          </div>
          <span class="perm-badge">user:manage</span>
        </div>
        <form data-form="demo-form" data-demo-toast="原型：将调用 POST /api/admin/users；未发送请求。">
          <div class="form-grid">
            <label class="form-field"><span>用户名 username</span><input value="new_reviewer" aria-label="用户名"></label>
            <label class="form-field"><span>姓名 realName</span><input value="新复核人员" aria-label="姓名"></label>
            <label class="form-field"><span>机构编码 orgCode</span><input value="CDC3301" aria-label="机构编码"></label>
            <label class="form-field"><span>初始密码 initialPassword</span><input type="password" value="Input@12345" aria-label="初始密码"></label>
            <label class="form-field"><span>角色 roleCode</span><select aria-label="角色"><option>研判复核人员</option><option>专家/科室负责人</option><option>数据管理员</option><option>审计人员</option><option>系统管理员</option></select></label>
            <label class="form-field"><span>数据范围 dataScope</span><select aria-label="数据范围"><option>330100</option><option>CDC3301</option><option>全部</option></select></label>
          </div>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">创建用户（演示）</button>
            <span class="inline-note">密码只由后端 BCrypt 保存，前端不读取 password_hash。</span>
          </div>
        </form>
      </section>
    `;
  }

  function renderAssignRolePanel() {
    return `
      <section class="card card-padding">
        <div class="card-heading">
          <div>
            <h2>角色授权</h2>
            <p>PUT /api/admin/users/{userId}/role · 需 permission:manage。</p>
          </div>
          <span class="perm-badge">permission:manage</span>
        </div>
        <form data-form="demo-form" data-demo-toast="原型：将调用 PUT /api/admin/users/{userId}/role；未发送请求。">
          <div class="form-grid">
            <label class="form-field"><span>用户 ID userId</span><input value="8" inputmode="numeric" aria-label="用户ID"></label>
            <label class="form-field"><span>角色 roleCode</span><select aria-label="新角色"><option>研判复核人员</option><option>专家/科室负责人</option><option>数据管理员</option><option>审计人员</option><option>系统管理员</option></select></label>
            <label class="form-field full"><span>数据范围 dataScope</span><input value="330100" aria-label="新数据范围"></label>
          </div>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">更新角色（演示）</button>
            <span class="inline-note">服务端会替换该用户的 user_permission 行并写审计；角色 code 以系统定义为准。</span>
          </div>
        </form>
        <div class="callout callout-warning"><strong>接口缺口：</strong>当前后端没有“用户列表 / 可派发用户”查询接口；真实页面无法用下拉框选择 userId，只能先补列表接口或由测试人员手工填 ID。</div>
      </section>
    `;
  }

  function renderAuditPanel() {
    return `
      <section class="card card-padding">
        <div class="card-heading">
          <div>
            <h2>审计日志</h2>
            <p>POST /api/audit/logs/query · 只读查询；支持 userId、module、startTime、endTime、page、size。</p>
          </div>
          <span class="perm-badge">audit:read</span>
        </div>
        <div class="form-grid">
          <label class="form-field"><span>userId</span><input placeholder="例如 3" aria-label="userId"></label>
          <label class="form-field"><span>module</span><input placeholder="REVIEW / TASK / REPORT" aria-label="module"></label>
        </div>
        <div class="table-wrap" style="margin-top: 13px;">
          <table class="data-table audit-table">
            <thead><tr><th>时间</th><th>用户</th><th>模块</th><th>动作</th><th>对象</th><th>结果</th></tr></thead>
            <tbody>
              ${MOCK_AUDIT.map((row) => `
                <tr>
                  <td class="task-meta">${escapeHtml(row.time)}</td>
                  <td>${escapeHtml(row.username)} <span class="task-meta">#${row.userId}</span></td>
                  <td><span class="badge badge-gray">${escapeHtml(row.module)}</span></td>
                  <td class="mono">${escapeHtml(row.action)}</td>
                  <td class="mono">${escapeHtml(row.object)}</td>
                  <td><span class="badge badge-green">${escapeHtml(row.result)}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div class="callout"><strong>只读边界：</strong>审计页面没有“新增 / 修改 / 删除”按钮；append_audit_log 由业务操作内部写入。审计回溯要求对象、结果、事件号可追溯。</div>
      </section>
    `;
  }

  function renderManagePage() {
    if (!canManage()) {
      return `<div class="empty-state"><strong>当前角色没有管理入口</strong>需要使用管理权限。</div>`;
    }
    const sections = [];
    if (hasPerm("data:import")) sections.push(renderImportPanel());
    if (hasPerm("user:manage")) sections.push(renderCreateUserPanel());
    if (hasPerm("permission:manage")) sections.push(renderAssignRolePanel());
    if (hasPerm("audit:read")) sections.push(`<div class="full-span">${renderAuditPanel()}</div>`);
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow">${escapeHtml(manageLabel())}</span>
          <h1>${escapeHtml(manageLabel())}</h1>
          <p class="page-subtitle">当前角色：${escapeHtml(currentRole().name)}。只显示本角色有权限的入口与操作。</p>
        </div>
      </div>
      <div class="manage-grid">${sections.join("")}</div>
    `;
  }

  function matrixRows() {
    return [
      ["只读查询 / 图谱 / 报告", (role) => role.perms.includes("query:read")],
      ["初审动作", (role) => role.perms.includes("link:initial_review")],
      ["终审动作", (role) => role.perms.includes("link:final_approve")],
      ["派发核查任务", (role) => role.perms.includes("link:initial_review") || role.perms.includes("link:final_approve")],
      ["数据导入", (role) => role.perms.includes("data:import")],
      ["审计查询", (role) => role.perms.includes("audit:read")],
      ["新建用户", (role) => role.perms.includes("user:manage")],
      ["角色授权", (role) => role.perms.includes("permission:manage")],
      ["我的通知", () => true],
    ];
  }

  function renderHelpPage() {
    return `
      <div class="page-heading">
        <div>
          <span class="eyebrow">帮助</span>
          <h1>原型说明与权限矩阵</h1>
          <p class="page-subtitle">这个页面是权限入口一览，不是授权后台；真实权限由后端决定。</p>
        </div>
      </div>
      <div class="help-grid">
        <section class="card card-padding help-card">
          <h2>怎么用这个样例</h2>
          <p>这是静态 HTML/CSS/JS 原型，不连接后端、不发送请求。顶部黄色条用于切换角色，预览同一个页面在不同身份下会显示哪些菜单和操作入口。实际系统中没有这个角色开关，角色由登录 token 决定。</p>
          <ul>
            <li>首页：任务入口、最近任务、我的待办、权限提示。</li>
            <li>任务中心：按状态筛选，入口按角色和任务状态变化。</li>
            <li>工作区：左资料 / 中结果 / 右推理进度；审核动作固定在底部操作条。</li>
            <li>管理：按权限显示数据导入、新建用户、角色授权、审计查询。</li>
            <li>没有权限的入口直接不显示；状态不允许时显示原因，不显示可点击按钮。</li>
          </ul>
          <div class="callout callout-warning"><strong>接口缺口：</strong>任务列表、审核待办、用户列表、可派发用户列表、通知已读、报告历史/下载、任务反馈/关闭等后端接口目前没有；样例中这些位置用演示数据或只展示入口。</div>
        </section>
        <section class="card card-padding help-card">
          <h2>后端已存在的权限码</h2>
          <p>来自 <code>RoleDefinition.java</code> 与 <code>data.sql</code>：</p>
          <div class="result-strip">
            <span class="perm-badge">user:manage</span>
            <span class="perm-badge">permission:manage</span>
            <span class="perm-badge">data:import</span>
            <span class="perm-badge">link:initial_review</span>
            <span class="perm-badge">link:final_approve</span>
            <span class="perm-badge">audit:read</span>
            <span class="perm-badge">query:read</span>
          </div>
          <p style="margin-top: 13px;">当前五类演示角色的默认权限：admin = user:manage + permission:manage + audit:read + query:read；data_admin = data:import + query:read；reviewer = link:initial_review + query:read；expert = link:final_approve + query:read；auditor = audit:read + query:read。</p>
        </section>
      </div>
      <section class="card card-padding" style="margin-top: 17px;">
        <div class="card-header"><h2 class="card-title">功能入口矩阵</h2></div>
        <div class="matrix-wrap">
          <table class="matrix-table">
            <thead><tr><th>功能入口</th>${ROLE_ORDER.map((code) => `<th>${escapeHtml(ROLES[code].shortName)}</th>`).join("")}</tr></thead>
            <tbody>
              ${matrixRows().map(([label, predicate]) => `
                <tr>
                  <td>${escapeHtml(label)}</td>
                  ${ROLE_ORDER.map((code) => predicate(ROLES[code]) ? '<td><span class="matrix-yes">✓</span></td>' : '<td><span class="matrix-no">—</span></td>').join("")}
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div class="callout"><strong>注意：</strong>“我的通知”是所有已登录账号都有的入口；数据只返回当前用户自己的通知。审核动作还要额外满足当前任务状态：初审只能处理 PENDING_REVIEW / NEED_MORE_INFO，终审只能处理 INITIAL_APPROVED。</div>
      </section>
    `;
  }

  function renderFilesPanel(task) {
    return `
      <aside class="panel panel-padding">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">任务资料</h2>
            <p class="panel-caption">${escapeHtml(task.batchNo)} · ${escapeHtml(task.diseaseName)}</p>
          </div>
          <span class="badge badge-green">已解析</span>
        </div>
        <div class="file-group">
          <div class="file-group-head">输入文件 <span class="count">${INPUT_FILES.length} 类</span></div>
          <div class="file-list">
            ${INPUT_FILES.map((file) => `
              <div class="file-item">
                <span class="file-icon json-icon">${file.icon}</span>
                <span class="file-copy"><span class="file-name">${escapeHtml(file.name)}</span><span class="file-meta">${escapeHtml(file.label)} · ${escapeHtml(file.count)}</span></span>
                <span class="file-status">✓</span>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="file-group">
          <div class="file-group-head">模板文件 <span class="count">只读</span></div>
          <div class="file-list">
            ${TEMPLATE_FILES.map((file) => `
              <div class="file-item">
                <span class="file-icon template-icon">T</span>
                <span class="file-copy"><span class="file-name">${escapeHtml(file.name)}</span><span class="file-meta">${escapeHtml(file.label)} · 固定模板</span></span>
                <span class="file-status locked" title="只读模板">${ICONS.lock}</span>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="file-footnote">模板文件只读；输入文件来自导入批次。工作区只展示当前数据范围内的资料，跨范围内容不返回。</div>
      </aside>
    `;
  }

  function renderOverviewTab(task) {
    const confirmed = task.status === "CONFIRMED";
    const statusHint = confirmed
      ? `<div class="callout callout-success"><strong>正式链已生成：</strong>后端在终审通过时于同一事务写入 confirmed_link、review_record 和 audit_log。候选链保留为历史记录。</div>`
      : `<div class="callout callout-warning"><strong>候选链不是正式结论：</strong>当前状态 ${escapeHtml((STATUS_META[task.status] || {}).label || task.status)}。只有专家终审通过，后端才会写入 confirmed_link。</div>`;
    return `
      <div class="summary-strip">
        <div class="summary-cell"><span>病例节点</span><strong>${task.caseCount}</strong><em>当前数据范围内</em></div>
        <div class="summary-cell"><span>候选传播链</span><strong>${task.candidateCount}</strong><em>仍需人工复核</em></div>
        <div class="summary-cell"><span>正式传播链</span><strong>${task.confirmedCount}</strong><em>confirmed_link ACTIVE</em></div>
      </div>
      ${statusHint}
      <div class="result-grid" style="margin-top: 14px;">
        <div class="result-box candidate">
          <div class="box-head"><strong>候选传播链</strong>${badge(task.status)}</div>
          <div class="task-meta mono">${escapeHtml(task.candidateNo)}</div>
          <div class="case-arrow">${escapeHtml(task.sourceCase)} <span aria-hidden="true">→</span> ${escapeHtml(task.targetCase)}</div>
          <p>关系：人际传播 · 代次 ${task.generation}</p>
          <p>风险：${escapeHtml(task.riskLabel)} · 模型可信度 ${task.score}/100</p>
          <p>版本：version_no=${task.versionNo} · 证据引用 ${task.evidence.length} 条</p>
        </div>
        <div class="result-box confirmed ${confirmed ? "" : "empty"}">
          <div class="box-head"><strong>正式传播链</strong>${confirmed ? '<span class="badge badge-green">ACTIVE</span>' : '<span class="badge badge-gray">未生成</span>'}</div>
          ${confirmed ? `
            <div class="task-meta mono">${escapeHtml(task.confirmedLinkNo)}</div>
            <div class="case-arrow">${escapeHtml(task.sourceCase)} <span aria-hidden="true">→</span> ${escapeHtml(task.targetCase)}</div>
            <p>来源候选链：${escapeHtml(task.candidateNo)}</p>
            <p>终审人：expert · 仅终审通过后由服务端写入</p>
          ` : `
            <p>尚未形成正式链。</p>
            <p>候选链未经终审通过，不写入 confirmed_link，也不可作为正式结论导出。</p>
          `}
        </div>
      </div>
    `;
  }

  function renderGraphTab(task) {
    const confirmed = task.status === "CONFIRMED";
    const edgeColor = confirmed ? "#12854a" : "#d08b25";
    const dash = confirmed ? "" : 'stroke-dasharray="9 8"';
    const edgeLabel = confirmed ? "正式链 · ACTIVE" : `候选链 · ${(STATUS_META[task.status] || {}).label || task.status}`;
    return `
      <div class="chain-legend">
        <span class="legend-item"><span class="legend-line"></span>候选链（虚线）</span>
        <span class="legend-item"><span class="legend-line solid"></span>正式链（实线）</span>
        <span class="legend-item"><span class="badge badge-gray">${escapeHtml(task.diseaseName)}</span></span>
      </div>
      <div class="graph-frame">
        <svg class="graph-svg" viewBox="0 0 720 310" role="img" aria-label="候选链与正式链图谱示例">
          <defs>
            <marker id="chainArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill="${edgeColor}"></path>
            </marker>
          </defs>
          <path d="M 245 158 C 315 76 405 76 475 158" fill="none" stroke="${edgeColor}" stroke-width="2.5" ${dash} marker-end="url(#chainArrow)"></path>
          <rect x="38" y="118" width="210" height="82" rx="17" fill="#ffffff" stroke="#c0d5ee" stroke-width="1.5"></rect>
          <rect x="472" y="118" width="210" height="82" rx="17" fill="#ffffff" stroke="#c0d5ee" stroke-width="1.5"></rect>
          <circle cx="62" cy="141" r="6" fill="${edgeColor}"></circle>
          <circle cx="496" cy="141" r="6" fill="${edgeColor}"></circle>
          <text x="143" y="151" text-anchor="middle" fill="#1e3554" font-size="14" font-weight="700">${escapeHtml(task.sourceCase)}</text>
          <text x="143" y="173" text-anchor="middle" fill="#7a8ca5" font-size="10">指示病例 · 数据范围内</text>
          <text x="577" y="151" text-anchor="middle" fill="#1e3554" font-size="14" font-weight="700">${escapeHtml(task.targetCase)}</text>
          <text x="577" y="173" text-anchor="middle" fill="#7a8ca5" font-size="10">关联病例 · 待复核</text>
          <text x="360" y="50" text-anchor="middle" fill="${edgeColor}" font-size="11" font-weight="700">${escapeHtml(edgeLabel)}</text>
          <text x="360" y="72" text-anchor="middle" fill="#7f8fa6" font-size="10">score ${task.score} · generation ${task.generation}</text>
          <rect x="266" y="244" width="188" height="31" rx="15.5" fill="#f8fbff" stroke="#e1edf9"></rect>
          <text x="360" y="264" text-anchor="middle" fill="#5e7290" font-size="10">图谱查询 · POST /api/graph/chains/query</text>
        </svg>
      </div>
      <p class="graph-note">示例节点/边仅用于展示候选边虚线、正式边实线以及 risk/score 的位置；真实页面应调用图谱接口并按数据范围渲染。</p>
    `;
  }

  function renderEvidenceTab(task) {
    return `
      <div class="evidence-grid">
        <div class="evidence-block">
          <h4>证据引用 evidence_refs</h4>
          <div class="evidence-chips">
            ${task.evidence.map((item) => `<span class="evidence-chip">${escapeHtml(item)}</span>`).join("")}
          </div>
          <p>证据编号可回到输入文件的 tracks / contacts / lab_results 记录；前端只展示引用，不修改原始证据。</p>
        </div>
        <div class="evidence-block">
          <h4>规则命中 rule_hits</h4>
          ${task.ruleHits.map((item, index) => `<div class="rule-item ${index === task.ruleHits.length - 1 ? "warn" : ""}"><span class="rule-dot"></span><span>${escapeHtml(item)}</span></div>`).join("")}
        </div>
        <div class="evidence-block">
          <h4>反向证据 / 待补证</h4>
          <p>${escapeHtml(task.counterEvidence)}</p>
          <div class="callout callout-warning" style="margin-top: 9px;">反向证据不能被前端隐藏；最终审核要结合它在审核意见中说明。</div>
        </div>
        <div class="evidence-block">
          <h4>模型解释 model_reason（示例）</h4>
          <p>轨迹在场所和时间窗上存在交集，结合接触记录形成候选传播链；该解释只作线索，不替代现场流调与人工复核。</p>
          <p>machine confidence：${task.score}/100 · version_no：${task.versionNo}</p>
        </div>
      </div>
    `;
  }

  function reviewTrail(task) {
    const items = [];
    if (task.status === "NEED_MORE_INFO") {
      items.push({ cls: "current", title: "退回补充", desc: "reviewer · 补充轨迹或访谈佐证后再进入初审", time: "10:22" });
    }
    if (["INITIAL_APPROVED", "CONFIRMED"].includes(task.status)) {
      items.push({ cls: "good", title: "初审通过", desc: "reviewer · 证据链校验通过，进入待终审", time: "10:18" });
    }
    if (task.status === "PENDING_REVIEW") {
      items.push({ cls: "current", title: "等待初审", desc: "当前状态允许 link:initial_review 执行初审", time: "当前" });
    }
    if (task.status === "INITIAL_APPROVED") {
      items.push({ cls: "current", title: "等待终审", desc: "当前状态允许 link:final_approve 执行终审", time: "当前" });
    }
    if (task.status === "CONFIRMED") {
      items.push({ cls: "good", title: "终审通过并写入正式链", desc: `expert · ${task.confirmedLinkNo} · 同事务写 confirmed_link / review_record / audit_log`, time: "11:02" });
    }
    if (task.status === "REJECTED") items.push({ cls: "current", title: "已驳回", desc: "候选链不进入正式链", time: "—" });
    return items;
  }

  function renderReviewTab(task) {
    const trail = reviewTrail(task);
    return `
      ${trail.length > 0 ? `
        <ol class="timeline">
          ${trail.map((item) => `
            <li class="timeline-item ${item.cls}">
              <span class="timeline-dot"></span>
              <div><div class="timeline-title">${escapeHtml(item.title)}</div><div class="timeline-desc">${escapeHtml(item.desc)}</div></div>
              <span class="timeline-time">${escapeHtml(item.time)}</span>
            </li>
          `).join("")}
        </ol>
      ` : `<div class="empty-state"><strong>尚无审核记录</strong>候选链默认为 PENDING_REVIEW，等待研判复核人员处理。</div>`}
      <div class="callout"><strong>审核留痕：</strong>审核动作由后端写 review_record 和 audit_log；失败也会留痕。当前页面不展示“直接改状态”的入口。</div>
    `;
  }

  function renderMarkdownTab(task) {
    return `
      <pre class="markdown-preview">${escapeHtml(task.markdown)}</pre>
      <div class="callout">Markdown 是便于审阅的中间产物，不是正式链路表；正式数据在 backend 的 confirmed_link。PDF/Word/Excel 导出由 report_service 生成。</div>
    `;
  }

  function renderTabs(task) {
    return `
      <div class="ws-tabs" role="tablist" aria-label="工作区内容">
        ${WS_TABS.map((tab) => `<button class="ws-tab ${state.wsTab === tab.id ? "active" : ""}" type="button" role="tab" aria-selected="${state.wsTab === tab.id}" data-ws-tab="${tab.id}">${escapeHtml(tab.label)}</button>`).join("")}
      </div>
      <section class="tab-panel" role="tabpanel">
        ${state.wsTab === "overview" ? renderOverviewTab(task) : ""}
        ${state.wsTab === "graph" ? renderGraphTab(task) : ""}
        ${state.wsTab === "evidence" ? renderEvidenceTab(task) : ""}
        ${state.wsTab === "review" ? renderReviewTab(task) : ""}
        ${state.wsTab === "markdown" ? renderMarkdownTab(task) : ""}
      </section>
    `;
  }

  function reviewActionDialog(task, stage, action) {
    const names = {
      CONFIRM: ["确认通过", "候选链进入 INITIAL_APPROVED，等待专家终审；不会写 confirmed_link。"],
      MODIFY: ["修改后通过", "按后端字段白名单修改候选链后进入 INITIAL_APPROVED；不接受越权字段。"],
      NEED_MORE_INFO: ["退回补充", "状态置 NEED_MORE_INFO，待补充资料；重新进入初审。"],
      MERGE: ["合并到其他候选", "需要 merge_target_candidate_no；原候选置 MERGED，目标候选保持不变。"],
      REJECT: ["驳回", "候选链进入 REJECTED，仍保留 review_record 和审计。"],
      APPROVE: ["终审通过", "后端同事务写 confirmed_link、review_record、audit_log；高风险初审人与终审人不得相同。"],
      RETURN: ["退回初审", "状态退回 PENDING_REVIEW，重新进入初审阶段。"],
    };
    const [label, description] = names[action] || [action, ""];
    const stageCode = stage === "INITIAL" ? "INITIAL" : "EXPERT";
    showActionDialog({
      eyebrow: `${stage === "INITIAL" ? "初审" : "终审"} · ${task.candidateNo}`,
      title: `确认执行“${label}”吗？`,
      bodyHtml: `
        <p>将调用 <code>POST /api/review/submit</code>，stage=<code>${stageCode}</code>，action=<code>${escapeHtml(action)}</code>，candidateNo=<code>${escapeHtml(task.candidateNo)}</code>，versionNo=<code>${task.versionNo}</code>。</p>
        <p>${escapeHtml(description)}</p>
        <div class="callout callout-warning"><strong>安全边界：</strong>前端不提交角色/权限 JSON；服务端从 token 取当前用户、权限和数据范围，再检查状态机、字段白名单、高风险双人规则和乐观版本。</div>
        <label class="form-field full" style="margin-top: 12px;"><span>审核意见（原型字段）</span><textarea placeholder="可填写审核意见或修改说明"></textarea></label>
      `,
      confirmText: "确认（演示，不提交）",
      toastText: `原型：将调用 /api/review/submit（${stageCode}/${action}）；未发送真实请求。`,
    });
  }

  function dispatchDialog(task) {
    showActionDialog({
      eyebrow: `任务派发 · ${task.id}`,
      title: "派发核查任务（入口示例）",
      bodyHtml: `
        <p>将调用 <code>POST /api/tasks/dispatch</code>：suspicionNo、content、assigneeId、dueDate 四个字段必填。当前角色有 <code>${hasPerm("link:initial_review") ? "link:initial_review" : "link:final_approve"}</code>，因此可看到这个入口。</p>
        <div class="callout callout-warning"><strong>后端缺口：</strong>目前没有“疑点列表 / 可派发用户列表”查询接口。真实页面需要先补列表 API，才能从疑点卡片进入派发并选择负责人；这里只演示权限入口。</div>
        <label class="form-field full" style="margin-top: 12px;"><span>任务内容（示例）</span><textarea placeholder="请核实轨迹与接触记录是否一致"></textarea></label>
      `,
      confirmText: "确认派发（演示，不提交）",
      toastText: "原型：将调用 /api/tasks/dispatch；未发送真实请求。",
    });
  }

  function exportDialog(task) {
    showActionDialog({
      eyebrow: `报告导出 · ${task.id}`,
      title: "导出报告（入口示例）",
      bodyHtml: `
        <p>将调用 <code>POST /api/reports/export</code>：reportType、targetNo、format。</p>
        <div class="form-grid" style="margin-top: 12px;">
          <label class="form-field"><span>报告类型</span><select aria-label="报告类型"><option>CASE_REPORT</option><option>CHAIN_REPORT</option><option>BATCH_REPORT</option><option>OVERVIEW_REPORT</option></select></label>
          <label class="form-field"><span>导出格式</span><select aria-label="导出格式"><option>WORD</option><option>PDF</option><option>EXCEL</option></select></label>
        </div>
        <div class="callout"><strong>权限：</strong>导出只要求 query:read；真正报告内容由后端按数据范围生成，候选链不会混同为正式链。后端目前没有报告历史列表或下载 URL，样例只展示导出入口。</div>
      `,
      confirmText: "确认导出（演示，不提交）",
      toastText: "原型：将调用 /api/reports/export；未发送真实请求。",
    });
  }

  function renderActionBar(task) {
    const isInitialAllowed = hasPerm("link:initial_review") && ["PENDING_REVIEW", "NEED_MORE_INFO"].includes(task.status);
    const isExpertAllowed = hasPerm("link:final_approve") && task.status === "INITIAL_APPROVED";
    const hasReviewPermission = canReview();
    let buttons = "";
    if (isInitialAllowed) {
      buttons = `
        <button class="btn btn-small btn-primary" type="button" data-review-action="CONFIRM" data-stage="INITIAL">确认通过</button>
        <button class="btn btn-small btn-ghost" type="button" data-review-action="MODIFY" data-stage="INITIAL">修改后通过</button>
        ${task.status !== "NEED_MORE_INFO" ? '<button class="btn btn-small btn-warning" type="button" data-review-action="NEED_MORE_INFO" data-stage="INITIAL">退回补充</button>' : ""}
        <button class="btn btn-small btn-ghost" type="button" data-review-action="MERGE" data-stage="INITIAL">合并</button>
        <button class="btn btn-small btn-danger" type="button" data-review-action="REJECT" data-stage="INITIAL">驳回</button>
      `;
    } else if (isExpertAllowed) {
      buttons = `
        <button class="btn btn-small btn-success" type="button" data-review-action="APPROVE" data-stage="EXPERT">终审通过</button>
        <button class="btn btn-small btn-warning" type="button" data-review-action="RETURN" data-stage="EXPERT">退回初审</button>
        <button class="btn btn-small btn-danger" type="button" data-review-action="REJECT" data-stage="EXPERT">驳回</button>
      `;
    }
    if (canDispatch()) {
      buttons = `<button class="btn btn-small btn-ghost" type="button" data-demo-action="dispatch">派发核查任务</button>${buttons}`;
    }

    let infoTitle;
    let infoDetail;
    if (isInitialAllowed || isExpertAllowed) {
      infoTitle = `${isInitialAllowed ? "初审动作" : "终审动作"} · version_no=${task.versionNo}`;
      infoDetail = task.risk === "HIGH"
        ? "高风险链：初审人与终审人必须不同；所有写操作由后端二次校验。"
        : "操作会提交后端状态机校验；前端不提交角色、权限 JSON。";
    } else if (hasReviewPermission) {
      const ownStage = hasPerm("link:initial_review") ? "初审" : "终审";
      infoTitle = `${ownStage}入口当前不可用`;
      infoDetail = `任务状态为「${(STATUS_META[task.status] || {}).label || task.status}」，与 ${ownStage} 可处理状态不匹配；状态不应由前端绕过。`;
    } else {
      infoTitle = "只读查看";
      infoDetail = `当前角色（${currentRole().name}）没有 link:initial_review / link:final_approve；可以查看、导出，但不能审核。`;
    }
    if (!buttons) {
      buttons = `<span class="read-only-note">${ICONS.lock}<span>没有可提交的审核按钮。只读不是故障，是权限和任务状态共同决定的结果。</span></span>`;
    }

    return `
      <div class="actionbar">
        <div class="actionbar-info"><strong>${escapeHtml(infoTitle)}</strong><small>${escapeHtml(infoDetail)}</small></div>
        <div class="actionbar-buttons">${buttons}</div>
      </div>
    `;
  }

  function renderProgressPanel(task) {
    const isConfirmed = task.status === "CONFIRMED";
    const progress = isConfirmed ? 100 : task.status === "INITIAL_APPROVED" ? 86 : 78;
    let reviewState = "active";
    let reviewDesc;
    if (isConfirmed) {
      reviewState = "done";
      reviewDesc = "终审通过，已写入正式链";
    } else if (task.status === "INITIAL_APPROVED") {
      reviewDesc = "初审通过，等待终审";
    } else if (task.status === "NEED_MORE_INFO") {
      reviewDesc = "待补充资料，可重新初审";
    } else {
      reviewDesc = "等待初审 · 不自动写入正式链";
    }

    return `
      <aside class="panel progress-panel">
        <div class="progress-top"><strong>AI 推理进度</strong><span>${progress}%</span></div>
        <div class="progress-bar"><div class="progress-fill" style="width:${progress}%"></div></div>
        <ul class="step-list">
          <li class="step-item done"><span class="step-icon">✓</span><span class="step-copy"><span class="step-title">输入文件读取</span><span class="step-desc">7 类输入文件 · JSON 校验通过</span></span><span class="step-time">10:40</span></li>
          <li class="step-item done"><span class="step-icon">✓</span><span class="step-copy"><span class="step-title">解析与预处理</span><span class="step-desc">清洗、引用校验、完整度评分</span></span><span class="step-time">10:41</span></li>
          <li class="step-item done"><span class="step-icon">✓</span><span class="step-copy"><span class="step-title">规则 / 图工具 + 大模型推理</span><span class="step-desc">query_overlap · check_rules · 候选链</span></span><span class="step-time">10:41</span></li>
          <li class="step-item done"><span class="step-icon">✓</span><span class="step-copy"><span class="step-title">传播链可信度评分</span><span class="step-desc">候选 ${task.score}/100 · 阈值 85</span></span><span class="step-time">10:42</span></li>
          <li class="step-item ${reviewState}"><span class="step-icon">${isConfirmed ? "✓" : "!"}</span><span class="step-copy"><span class="step-title">人工复核</span><span class="step-desc">${escapeHtml(reviewDesc)}</span></span><span class="step-time">${isConfirmed ? "11:02" : "当前"}</span></li>
        </ul>
        <details class="log-box" open>
          <summary>运行日志（示例）</summary>
          <div class="log-row"><span class="log-time">10:40:02</span><span class="log-level">INFO</span><span>输入 schema 校验通过</span></div>
          <div class="log-row"><span class="log-time">10:41:03</span><span class="log-level">INFO</span><span>query_overlap 返回 2 条交集</span></div>
          <div class="log-row"><span class="log-time">10:41:20</span><span class="log-level ${task.risk === "HIGH" ? "warn" : ""}">${task.risk === "HIGH" ? "WARN" : "INFO"}</span><span>${task.risk === "HIGH" ? "高风险候选链等待人工复核" : "候选链已生成，等待人工复核"}</span></div>
          <div class="log-row"><span class="log-time">10:41:42</span><span class="log-level ${task.status === "NEED_MORE_INFO" ? "warn" : ""}">${task.status === "NEED_MORE_INFO" ? "WARN" : "INFO"}</span><span>${task.status === "NEED_MORE_INFO" ? "待补充资料，未进入正式链" : "未写入 confirmed_link"}</span></div>
        </details>
        <p class="panel-caption" style="margin-top: 11px;">步骤条是状态摘要，不是 Agent 输出；真实日志与推理过程由后端/Agent 返回。没有错误时不伪造 ERROR，错误必须使用红色文字 + 图标 + 文本说明。</p>
      </aside>
    `;
  }

  function renderWorkspace() {
    const task = currentTask();
    if (!task) {
      return `<div class="empty-state"><strong>没有找到任务</strong><button class="btn btn-ghost" type="button" data-nav="tasks">返回任务中心</button></div>`;
    }
    return `
      <div class="workspace-headbar">
        <button class="back-button" type="button" data-nav="tasks">← 返回任务中心</button>
        <div class="workspace-head-copy">
          <span class="eyebrow">工作区 / ${escapeHtml(task.id)}</span>
          <h1>${escapeHtml(task.title)}</h1>
          <div class="workspace-head-meta">
            ${badge(task.status)}
            <span class="badge badge-gray">${escapeHtml(task.diseaseName)}</span>
            ${riskBadge(task)}
            <span class="task-meta">version_no ${task.versionNo} · ${escapeHtml(task.updated)}</span>
          </div>
        </div>
        <div class="workspace-head-actions">
          <button class="btn btn-soft btn-small" type="button" data-demo-action="export">${ICONS.download}导出报告</button>
        </div>
      </div>
      <div class="workspace-grid">
        ${renderFilesPanel(task)}
        <section class="workspace-center">
          ${renderTabs(task)}
          ${renderActionBar(task)}
        </section>
        ${renderProgressPanel(task)}
      </div>
    `;
  }

  function renderMain() {
    const renderers = {
      home: renderHome,
      tasks: renderTasksPage,
      review: renderReviewPage,
      query: renderQueryPage,
      manage: renderManagePage,
      help: renderHelpPage,
      workspace: renderWorkspace,
    };
    const renderer = renderers[state.page] || renderHome;
    $("#mainContent").innerHTML = renderer();
    document.body.classList.toggle("workspace-mode", state.page === "workspace");
  }

  function render() {
    const role = currentRole();
    const visible = topNavItems().filter((item) => item.visible).map((item) => item.id);
    if (state.page !== "workspace" && state.page !== "home" && !visible.includes(state.page)) {
      state.page = "home";
    }
    if (state.page === "workspace" && !state.taskId) state.taskId = TASKS[0].id;
    renderTopNav();
    renderIdentity();
    renderSidebar();
    renderMain();
    const select = $("#roleSelect");
    if (select && select.value !== state.role) select.value = state.role;
    const badgeEl = $("#notificationBadge");
    const roleNotifications = NOTIFICATIONS_BY_ROLE[state.role] || [];
    const unread = roleNotifications.filter((item) => !item.read).length;
    badgeEl.hidden = unread === 0;
    badgeEl.textContent = String(unread);
    $("#notificationButton").title = unread ? `站内消息（${unread} 条未读）` : "站内消息";
    $("#statusScope").textContent = `数据范围：${role.scope}`;
  }

  function toast(message) {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("show"), 3200);
  }

  function showActionDialog({ eyebrow, title, bodyHtml, confirmText, toastText }) {
    $("#dialogEyebrow").textContent = eyebrow;
    $("#dialogTitle").textContent = title;
    $("#dialogBody").innerHTML = bodyHtml;
    $("#dialogConfirm").textContent = confirmText;
    pendingDialog = { toastText };
    $("#actionDialog").showModal();
  }

  function renderNotifications() {
    const notifications = NOTIFICATIONS_BY_ROLE[state.role] || [];
    const list = $("#notificationList");
    if (notifications.length === 0) {
      list.innerHTML = '<div class="empty-state"><strong>当前角色暂无通知</strong>站内待办和超时提醒由后端生成。</div>';
      return;
    }
    list.innerHTML = notifications.map((item) => `
      <div class="notification-item ${item.read ? "" : "unread"}">
        <div class="notification-title">${escapeHtml(item.title)}</div>
        <p class="notification-content">${escapeHtml(item.content)}</p>
        <div class="notification-time">${escapeHtml(item.time)} · ${item.read ? "已读" : "未读"}</div>
      </div>
    `).join("");
  }

  function handleDemoAction(action) {
    if (action === "reset-task-filter") {
      state.taskQuery = "";
      state.taskStatus = "all";
      render();
      return;
    }
    if (action === "reset-query-filter") {
      state.caseQuery = "";
      state.caseType = "all";
      render();
      return;
    }
    if (action === "dispatch") {
      const task = currentTask();
      if (!task) return;
      if (!canDispatch()) return toast("当前角色没有派发核查任务的权限。");
      dispatchDialog(task);
      return;
    }
    if (action === "export") {
      const task = currentTask();
      if (!task) return;
      if (!hasPerm("query:read")) return toast("当前角色没有 query:read，不能导出报告。");
      exportDialog(task);
      return;
    }
    if (action === "import") {
      if (!hasPerm("data:import")) return toast("当前角色没有 data:import，不能导入数据。");
      toast("原型：将调用 POST /api/import/upload；未上传文件、未发送请求。");
      return;
    }
    if (action === "logout") {
      toast("原型：真实系统会调用 POST /api/auth/logout 并返回登录页。");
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
      const tab = target.closest("[data-ws-tab]");
      if (tab) {
        state.wsTab = tab.dataset.wsTab;
        render();
        return;
      }
      const close = target.closest("[data-close-dialog]");
      if (close) {
        close.closest("dialog")?.close();
        return;
      }
      const review = target.closest("[data-review-action]");
      if (review) {
        const task = currentTask();
        if (task) reviewActionDialog(task, review.dataset.stage, review.dataset.reviewAction);
        return;
      }
      const demo = target.closest("[data-demo-action]");
      if (demo) {
        handleDemoAction(demo.dataset.demoAction);
      }
    });

    document.addEventListener("submit", (event) => {
      const form = event.target.closest("form[data-form]");
      if (!form) return;
      event.preventDefault();
      const data = new FormData(form);
      if (form.dataset.form === "task-filter") {
        state.taskQuery = String(data.get("query") || "");
        state.taskStatus = String(data.get("status") || "all");
        render();
        return;
      }
      if (form.dataset.form === "query-filter") {
        state.caseQuery = String(data.get("query") || "");
        state.caseType = String(data.get("caseType") || "all");
        render();
        return;
      }
      if (form.dataset.form === "demo-form") {
        toast(form.dataset.demoToast || "原型表单：未发送真实请求。");
      }
    });

    $("#roleSelect").addEventListener("change", (event) => {
      state.role = event.target.value;
      if (state.page !== "workspace" && state.page !== "home") {
        const visible = topNavItems().filter((item) => item.visible).map((item) => item.id);
        if (!visible.includes(state.page)) state.page = "home";
      }
      render();
      toast(`已切换到界面预览角色：${currentRole().name}。切换仅改变可见入口，不是授权。`);
    });

    $("#notificationButton").addEventListener("click", () => {
      renderNotifications();
      $("#notificationDialog").showModal();
    });

    $("#logoutButton").addEventListener("click", () => {
      toast("原型：真实系统会调用 POST /api/auth/logout 并返回登录页。");
    });

    $("#dialogConfirm").addEventListener("click", () => {
      const dialog = $("#actionDialog");
      dialog.close();
      if (pendingDialog?.toastText) toast(pendingDialog.toastText);
      pendingDialog = null;
    });

    $$("dialog").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  function populateRoleSelect() {
    $("#roleSelect").innerHTML = ROLE_ORDER.map((code) => {
      const role = ROLES[code];
      return `<option value="${code}">${escapeHtml(role.name)} · ${escapeHtml(role.username)}</option>`;
    }).join("");
  }

  function init() {
    populateRoleSelect();
    const params = new URLSearchParams(window.location.search);
    const requestedRole = params.get("role");
    if (requestedRole && ROLES[requestedRole]) state.role = requestedRole;
    const requestedTask = params.get("task");
    if (requestedTask && taskById(requestedTask)) state.taskId = requestedTask;
    const requestedView = params.get("view");
    if (requestedView === "workspace") {
      state.page = "workspace";
      if (!state.taskId) state.taskId = TASKS[0].id;
    } else if (requestedView) {
      const visible = topNavItems().filter((item) => item.visible).map((item) => item.id);
      if (visible.includes(requestedView)) state.page = requestedView;
    }
    const requestedTab = params.get("tab");
    if (requestedTab && WS_TABS.some((tab) => tab.id === requestedTab)) {
      state.wsTab = requestedTab;
    }
    $("#roleSelect").value = state.role;
    bindEvents();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
