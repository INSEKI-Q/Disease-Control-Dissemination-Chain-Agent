(() => {
  "use strict";

  const ROLES = {
    admin: {
      username: "admin",
      name: "系统管理员",
      perms: ["user:manage", "permission:manage", "audit:read", "query:read"],
    },
    data_admin: {
      username: "data_admin",
      name: "数据管理员",
      perms: ["data:import", "query:read", "audit:read"],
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

  const API_BASE = "http://127.0.0.1:8080";
  const AGENT_API_BASE = "http://127.0.0.1:8100";
  const AUTH_STORAGE_KEY = "epidemic-chain-demo-session";
  const DEMO_ACCOUNTS = [
    { role: "reviewer", password: "Review@12345" },
    { role: "expert", password: "Expert@12345" },
    { role: "data_admin", password: "Data@12345" },
    { role: "auditor", password: "Audit@12345" },
    { role: "admin", password: "Admin@12345" },
  ];

  const STATUS_META = {
    PENDING_REVIEW: { label: "待初审", tone: "amber" },
    INITIAL_APPROVED: { label: "待终审", tone: "blue" },
    NEED_MORE_INFO: { label: "待补充", tone: "amber" },
    EXPERT_APPROVED: { label: "终审通过", tone: "green" },
    CONFIRMED: { label: "已确认", tone: "green" },
    REJECTED: { label: "已驳回", tone: "red" },
    MERGED: { label: "已合并", tone: "muted" },
  };

  const ROLE_CODE_TO_VIEW = {
    "系统管理员": "admin",
    "数据管理员": "data_admin",
    "研判复核人员": "reviewer",
    "专家/科室负责人": "expert",
    "审计人员": "auditor",
  };

  const ROLE_OPTIONS = [
    { code: "研判复核人员", label: "研判复核人员", permissions: ["link:initial_review", "query:read"] },
    { code: "专家/科室负责人", label: "专家/科室负责人", permissions: ["link:final_approve", "query:read"] },
    { code: "数据管理员", label: "数据管理员", permissions: ["data:import", "query:read", "audit:read"] },
    { code: "审计人员", label: "审计人员", permissions: ["audit:read", "query:read"] },
    { code: "系统管理员", label: "系统管理员", permissions: ["user:manage", "permission:manage", "audit:read", "query:read"] },
  ];

  const PERMISSION_LABELS = {
    "user:manage": "用户管理",
    "permission:manage": "权限管理",
    "audit:read": "审计日志",
    "query:read": "综合查询",
    "data:import": "数据导入",
    "link:initial_review": "初审",
    "link:final_approve": "终审",
  };

  const AUDIT_MODULE_LABELS = {
    AUTH: "登录认证",
    TASK: "任务流转",
    REVIEW: "审核",
    USER_MGMT: "用户与权限",
    IMPORT: "数据导入",
    REPORT: "报告导出",
  };

  const AUDIT_ACTION_LABELS = {
    LOGIN: "登录",
    LOGOUT: "退出登录",
    CREATE_USER: "创建用户",
    ASSIGN_ROLE: "调整角色与数据范围",
    IMPORT_UPLOAD: "导入并解析文件",
    EXPORT_REPORT: "导出报告",
    DISPATCH_VERIFICATION_TASK: "派发核查任务",
    TASK_DISPATCHED: "派发核查任务",
    WRITE_CONFIRMED_LINK: "写入正式传播链",
    TASK_CREATE: "创建任务",
    TASK_MODIFY: "修改任务",
    TASK_ADD_FILE: "添加文件",
    TASK_DELETE_FILE: "删除文件",
    TASK_REPORT_EXPORT: "导出任务报告",
    TASK_PUSH_FINAL_REVIEW: "初审通过并推送终审",
    TASK_FINAL_APPROVED: "终审通过",
    TASK_RETURN_FOR_MORE_INFO: "退回补充材料",
    TASK_RETURN_TO_INITIAL: "打回初审",
    TASK_INITIAL_REVIEW_OPEN: "重新打开初审",
    TASK_REJECT: "驳回候选链",
    TASK_MERGE: "合并候选链",
    TASK_STATUS_CHANGE: "更新任务状态",
    TASK_RERUN_AI_INFERENCE: "重新运行 AI 推理",
    TASK_DISPOSITION_COMPLETED: "结束流调处置",
    TASK_COMPLETION: "更新任务完成状态",
    TASK_UPDATE_WARNING_SIGNAL: "更新预警信号核实",
    CASE_REPORT_EXPORT: "导出病例报告列表",
    ALERT_RULE_SETTINGS_UPDATE: "更新预警规则参数",
    POPULATION_BASE_UPDATE: "更新人口基数配置",
    TASK_UPDATE_CONTACT_FOLLOW_UP: "更新密接随访",
    TASK_UPDATE_SAMPLE_TRACKING: "更新样本检测流转",
    TASK_ADD_COLLABORATION: "添加多机构协作记录",
    REVIEW_INITIAL_CONFIRM: "初审通过",
    REVIEW_INITIAL_MODIFY: "初审修改后通过",
    REVIEW_INITIAL_NEED_MORE_INFO: "初审退回补充",
    REVIEW_INITIAL_REJECT: "初审驳回",
    REVIEW_INITIAL_MERGE: "初审合并",
    REVIEW_INITIAL_APPROVE: "初审通过",
    REVIEW_EXPERT_APPROVE: "终审通过",
    REVIEW_EXPERT_RETURN: "终审退回初审",
    REVIEW_EXPERT_REJECT: "终审驳回",
    REVIEW_BAD_STAGE_CONFIRM: "越级审核（已拦截）",
  };

  const LEADERS = {
    expert: {
      id: "expert",
      name: "陈主任",
      title: "专家/科室负责人",
      scope: "呼吸道传染病 / 学校聚集性疫情",
    },
    expert_li: {
      id: "expert_li",
      name: "李副主任",
      title: "专家/科室负责人",
      scope: "学校卫生 / 呼吸道传染病",
    },
    expert_zhou: {
      id: "expert_zhou",
      name: "周主任",
      title: "专家/科室负责人",
      scope: "肠道传染病 / 食品安全",
    },
    expert_lin: {
      id: "expert_lin",
      name: "林主任",
      title: "专家/科室负责人",
      scope: "虫媒传染病 / 登革热",
    },
    expert_other: {
      id: "expert_other",
      name: "赵主任",
      title: "专家/科室负责人",
      scope: "虫媒传染病 / 学校卫生",
    },
  };

  const TASKS = [
    {
      id: "T20261228-004",
      title: "某学校流感样病例聚集性疫情",
      diseaseName: "流行性感冒",
      status: "PENDING_REVIEW",
      risk: "HIGH",
      riskLabel: "高风险",
      venueCode: "V-004",
      venueName: "上城区青少年假日活动中心",
      date: "2026-12-28",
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
      relationType: "PERSON_TO_PERSON",
      riskLevel: "HIGH",
      exposureStart: "2026-12-24T14:00",
      exposureEnd: "2026-12-24T16:00",
      evidence: [
        "TRK-20261228-004-01",
        "TRK-20261228-004-02",
        "CT-20261228-004-01",
        "LAB-20261228-004-01",
      ],
      ruleHits: ["潜伏期匹配 +30", "暴露时间窗重叠 +20", "场所风险 HIGH +25", "未戴口罩 +20"],
      counterEvidence: "尚未取得现场监控或访谈佐证。",
      modelReason: "两例病例在12月24日下午同处一室，轨迹时间窗重叠，接触记录支持传播链假设。",
      measures: ["补充场所通风与活动人数核实", "对密切接触者开展采样与健康监测", "核实病例共同暴露史"],
      scoreParts: { "病例引用": [20, 20], "场所引用": [15, 15], "暴露时间窗": [15, 15], "证据完整性": [10, 10], "证据可追溯": [14, 20], "模型理由": [8, 20] },
      assignedTo: "reviewer",
      responsibleLeaderIds: ["expert", "expert_li"],
      pushChain: [
        { stage: "上传", name: "数据管理员", time: "12-28 10:02" },
        { stage: "推送初审", name: "研判复核人员", time: "12-28 10:05" },
      ],
    },
    {
      id: "T20261228-003",
      title: "某餐厅诺如病毒胃肠炎聚集性疫情",
      diseaseName: "诺如病毒胃肠炎",
      status: "INITIAL_APPROVED",
      risk: "GENERAL",
      riskLabel: "一般风险",
      venueCode: "V-003",
      venueName: "新白鹿餐厅（湖滨88店）",
      date: "2026-12-27",
      updated: "12-27 16:20",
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
      relationType: "COMMON_EXPOSURE",
      riskLevel: "GENERAL",
      exposureStart: "2026-12-25T17:30",
      exposureEnd: "2026-12-25T19:00",
      evidence: [
        "TRK-20261228-003-01",
        "TRK-20261228-003-02",
        "CT-20261228-003-01",
        "LAB-20261228-003-01",
      ],
      ruleHits: ["共同进餐史 +25", "暴露时间窗重叠 +20", "呕吐物暴露 +20"],
      counterEvidence: "食源性或水源性暴露仍需结合食堂留样和供水记录核实。",
      modelReason: "病例在同一餐次共同进餐，暴露时间窗重叠，且有多例胃肠道症状病例。",
      measures: ["核查食堂留样、供水与厨工健康记录", "对同餐人员开展病例搜索", "查看呕吐物处置和消毒记录"],
      scoreParts: { "病例引用": [20, 20], "场所引用": [15, 15], "暴露时间窗": [15, 15], "证据完整性": [10, 10], "证据可追溯": [18, 20], "模型理由": [8, 20] },
      assignedTo: "expert",
      responsibleLeaderIds: ["expert"],
      pushChain: [
        { stage: "上传", name: "数据管理员", time: "12-27 15:10" },
        { stage: "初审", name: "研判复核人员", time: "12-27 16:15" },
        { stage: "推送终审", name: "陈主任", time: "12-27 16:20" },
      ],
    },
    {
      id: "T20261228-002",
      title: "某社区登革热输入风险线索",
      diseaseName: "登革热",
      status: "NEED_MORE_INFO",
      risk: "HIGH",
      riskLabel: "高风险",
      venueCode: "V-002",
      venueName: "清波街道社区服务活动中心",
      date: "2026-12-26",
      updated: "12-26 09:46",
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
      relationType: "COMMON_EXPOSURE",
      riskLevel: "HIGH",
      exposureStart: "2026-12-20T19:00",
      exposureEnd: "2026-12-20T21:00",
      evidence: ["TRK-20261228-002-01", "CT-20261228-002-01"],
      ruleHits: ["旅居史共同暴露 +20", "核心区范围 +20"],
      counterEvidence: "缺病例活动轨迹的完整时段与蚊媒监测数据。",
      modelReason: "两例病例有共同社区暴露史，但轨迹完整时段仍待补充。",
      measures: ["补充病例完整活动轨迹", "补充核心区布雷图指数与成蚊密度"],
      scoreParts: { "病例引用": [20, 20], "场所引用": [15, 15], "暴露时间窗": [15, 15], "证据完整性": [10, 10], "证据可追溯": [8, 20], "模型理由": [6, 20] },
      assignedTo: "reviewer",
      responsibleLeaderIds: ["expert_lin", "expert_other"],
      pushChain: [
        { stage: "上传", name: "数据管理员", time: "12-26 08:50" },
        { stage: "推送初审", name: "研判复核人员", time: "12-26 09:20" },
      ],
    },
    {
      id: "T20261228-001",
      title: "某学校基孔肯雅热风险线索",
      diseaseName: "基孔肯雅热",
      status: "CONFIRMED",
      risk: "GENERAL",
      riskLabel: "一般风险",
      venueCode: "V-001",
      venueName: "杭州市胜利小学（钱塘校区）",
      date: "2026-12-25",
      updated: "12-25 11:02",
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
      relationType: "PERSON_TO_PERSON",
      riskLevel: "GENERAL",
      exposureStart: "2026-12-19T09:00",
      exposureEnd: "2026-12-19T11:00",
      evidence: [
        "TRK-20261228-001-01",
        "TRK-20261228-001-02",
        "CT-20261228-001-01",
        "LAB-20261228-001-01",
      ],
      ruleHits: ["发病前1天防蚊暴露 +20", "暴露时间窗重叠 +20", "高蚊媒密度场所 +25"],
      counterEvidence: "无阻断性反向证据。",
      modelReason: "两例病例轨迹在蚊媒活跃场所重叠，实验室结果支持同一传播链。",
      measures: ["已现场核实，维持正式链", "持续蚊媒监测"],
      scoreParts: { "病例引用": [20, 20], "场所引用": [15, 15], "暴露时间窗": [15, 15], "证据完整性": [10, 10], "证据可追溯": [18, 20], "模型理由": [13, 20] },
      assignedTo: "expert_other",
      responsibleLeaderIds: ["expert_other"],
      pushChain: [
        { stage: "上传", name: "数据管理员", time: "12-25 08:50" },
        { stage: "推送初审", name: "研判复核人员", time: "12-25 09:20" },
        { stage: "推送终审", name: "赵主任", time: "12-25 10:20" },
        { stage: "确认", name: "赵主任", time: "12-25 11:02" },
      ],
    },
  ];

  const DEFAULT_INPUT_FILES = [
    { id: "person_csv", name: "人员信息.csv", label: "人员 · 2 行", kind: "csv" },
    { id: "case_xlsx", name: "病例数据.xlsx", label: "病例 · 2 行", kind: "xlsx" },
    { id: "venue_xlsx", name: "场所台账.xlsx", label: "场所 · 1 行", kind: "xlsx" },
    { id: "track_csv", name: "活动轨迹.csv", label: "轨迹 · 2 行", kind: "csv" },
    { id: "contact_csv", name: "密切接触记录.csv", label: "密接 · 1 行", kind: "csv" },
    { id: "lab_pdf", name: "实验室检测.pdf", label: "检测 · 2 份", kind: "pdf" },
    { id: "epi_docx", name: "流调笔录.docx", label: "笔录 · 1 份", kind: "docx" },
    { id: "notes_txt", name: "补充说明.txt", label: "补充材料", kind: "txt" },
  ];

  const MOCK_CASES = [
    { caseNo: "C20261228-004A", cardId: "CR-20261228-004A", name: "指示病例 A", caseType: "确诊病例", severity: "中型", current: "现症", onset: "2026-12-24 08:00", diagnosisAt: "2026-12-25 09:00", reportAt: "2026-12-28 09:40", diseaseName: "流行性感冒", region: "杭州市上城区", address: "上城区马市街社区北区2号楼（演示地址）", addressType: "本县区", diagnosisStatus: "急性病", populationCategory: "学生", age: 12, sex: "男", idCardMasked: "3301**********0012", idCardHash: "HASH-004A", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-004" },
    { caseNo: "C20261228-004B", cardId: "CR-20261228-004B", name: "续发病例 B", caseType: "确诊病例", severity: "轻型", current: "现症", onset: "2026-12-26 09:30", diagnosisAt: "2026-12-27 10:15", reportAt: "2026-12-28 10:05", diseaseName: "流行性感冒", region: "杭州市余杭区", address: "余杭区仓前街道（演示地址）", addressType: "本市其它县区", diagnosisStatus: "急性病", populationCategory: "学生", age: 11, sex: "女", idCardMasked: "3301**********0028", idCardHash: "HASH-004B", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-004" },
    { caseNo: "C20261228-003A", cardId: "CR-20261228-003A", name: "指示病例", caseType: "实验室诊断", severity: "轻型", current: "现症", onset: "2026-12-25 14:00", diagnosisAt: "2026-12-27 10:20", reportAt: "2026-12-27 15:10", diseaseName: "诺如病毒胃肠炎", region: "杭州市拱墅区", address: "拱墅区湖墅南路（演示地址）", addressType: "本省其它地市", diagnosisStatus: "未分类", populationCategory: "工人", age: 34, sex: "男", idCardMasked: "3301**********0107", idCardHash: "HASH-003A", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-003" },
    { caseNo: "C20261228-002A", cardId: "CR-20261228-002A", name: "指示病例 A", caseType: "确诊病例", severity: "轻型", current: "现症", onset: "2026-12-20 19:00", diagnosisAt: "2026-12-23 09:00", reportAt: "2026-12-26 08:50", diseaseName: "登革热", region: "杭州市上城区", address: "上城区光复路（演示地址）", addressType: "本县区", diagnosisStatus: "急性病", populationCategory: "离退人员", age: 62, sex: "男", idCardMasked: "3301**********0201", idCardHash: "HASH-002A", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-002" },
    { caseNo: "C20261228-002B", cardId: "CR-20261228-002B", name: "续发病例 B", caseType: "确诊病例", severity: "轻型", current: "现症", onset: "2026-12-21 10:00", diagnosisAt: "2026-12-23 11:30", reportAt: "2026-12-26 09:10", diseaseName: "登革热", region: "杭州市上城区", address: "上城区清波街道（演示地址）", addressType: "本县区", diagnosisStatus: "急性病", populationCategory: "离退人员", age: 58, sex: "女", idCardMasked: "3301**********0218", idCardHash: "HASH-002B", candidateCount: 1, confirmedCount: 0, taskId: "T20261228-002" },
    { caseNo: "C20261228-001B", cardId: "CR-20261228-001B", name: "续发病例", caseType: "确诊病例", severity: "轻型", current: "现症", onset: "2026-12-25 16:20", diagnosisAt: "2026-12-25 17:00", reportAt: "2026-12-25 18:10", diseaseName: "基孔肯雅热", region: "杭州市上城区", address: "上城区富春路（演示地址）", addressType: "本县区", diagnosisStatus: "急性病", populationCategory: "学生", age: 10, sex: "女", idCardMasked: "3301**********0056", idCardHash: "HASH-001B", candidateCount: 1, confirmedCount: 1, taskId: "T20261228-001" },
  ];

  const DEFAULT_POPULATION_BASE = {
    "杭州市上城区": 1200000,
    "杭州市余杭区": 1300000,
    "杭州市拱墅区": 1100000,
  };

  const DEFAULT_ALERT_SETTINGS = {
    missingLab: true,
    overdue: true,
    overdueDays: 1,
    needMoreInfo: true,
    initialApproved: true,
  };

  const NOTIFICATIONS_BY_ROLE = {
    reviewer: [
      { title: "待初审：某学校流感样病例聚集性疫情", content: "任务 T20261228-004 已生成候选链，请进入初审。", time: "12-28 10:42", read: false },
      { title: "待补充：某社区登革热输入风险线索", content: "任务 T20261228-002 被退回补充，补齐后可重新初审。", time: "12-26 09:46", read: false },
    ],
    expert: [
      { title: "待终审：某餐厅诺如病毒胃肠炎聚集性疫情", content: "任务 T20261228-003 已由研判复核人员推送给陈主任。", time: "12-27 16:20", read: false },
    ],
    admin: [],
    data_admin: [],
    auditor: [],
  };

  const PROGRESS_PHASES = [
    { id: "input", title: "输入文件", desc: "读取上传的原始文件" },
    { id: "parse", title: "解析文件", desc: "解析 xlsx / csv / docx / pdf / txt" },
    { id: "preprocess", title: "文件预处理", desc: "清洗、格式转换、完整度评分" },
    { id: "llm", title: "大模型推理", desc: "工具调用、多轮推理、可信度评分" },
    { id: "review", title: "人工复核", desc: "等待初审 / 终审" },
  ];

  const TASK_CHAIN_STAGES = [
    { id: "upload", label: "上传导入", mode: "auto", modeLabel: "自动", desc: "数据管理员上传文件并解析任务材料。" },
    { id: "inference", label: "智能研判", mode: "ai", modeLabel: "AI 自动", desc: "系统生成候选传播链、证据引用与风险评分。" },
    { id: "initial", label: "初审", mode: "human", modeLabel: "人工确认", desc: "研判复核人员确认、修改、退回补充或驳回。" },
    { id: "final", label: "终审", mode: "human", modeLabel: "人工确认", desc: "领域专家终审；通过后才写入正式传播链。" },
    { id: "disposition", label: "流调处置", mode: "collab", modeLabel: "人工协同", desc: "密接随访、样本检测流转和多机构协作记录。" },
    { id: "closure", label: "任务闭环", mode: "human", modeLabel: "人工确认", desc: "管理员确认任务完成并归档。" },
  ];

  const TASK_SORT_OPTIONS = [
    { value: "updated_desc", label: "更新时间：从新到旧" },
    { value: "updated_asc", label: "更新时间：从旧到新" },
    { value: "score_desc", label: "风险分：从高到低" },
    { value: "score_asc", label: "风险分：从低到高" },
    { value: "title_asc", label: "任务名称：A → Z" },
  ];

  const TEMPLATE_GROUPS = [
    {
      title: "数据导入模板",
      desc: "按文档 C-04：一期接收 xlsx/csv、docx/txt、可复制文字的 PDF；不处理扫描图片 OCR。",
      items: [
        { name: "import-template.xlsx", href: "templates/import-template.xlsx", kind: "xlsx", title: "七类数据导入模板（Excel）", meta: "1 个工作簿 · 7 个工作表" },
        { name: "import-template-csv.zip", href: "templates/import-template-csv.zip", kind: "csv", title: "七类数据 CSV 模板包", meta: "7 个 CSV 文件" },
      ],
    },
    {
      title: "2026版传染病报告卡（新增模板）",
      desc: "用户提供的《中华人民共和国传染病报告卡（2026版）》。它是单病例法定报告卡，不替代七类流调导入模板；字段如何对应见映射表。",
      items: [
        { name: "2026-report-card-blank.docx", href: "templates/report-card-2026/2026-report-card-blank.docx", kind: "docx", title: "2026版传染病报告卡（空白模板）", meta: "带 * 项为必填 · 已清除原文件残留勾选" },
        { name: "2026-report-card-example.docx", href: "templates/report-card-2026/2026-report-card-example.docx", kind: "docx", title: "2026版传染病报告卡（合成填写示例）", meta: "2 页 · 全部身份信息虚构" },
        { name: "2026-report-card-field-mapping.xlsx", href: "templates/report-card-2026/2026-report-card-field-mapping.xlsx", kind: "xlsx", title: "报告卡 → 七类流调表字段映射", meta: "2 个工作表 · 含隐私边界" },
      ],
    },
    {
      title: "Agent 输入 / 输出模板",
      desc: "Agent 的标准化输入是 JSON；它是上传文件解析、清洗后的数据契约，不是必须手工准备的唯一格式。",
      items: [
        { name: "agent-input.template.json", href: "templates/agent-input.template.json", kind: "json", title: "Agent 输入模板", meta: "agent-input-v0.2" },
        { name: "agent-output.template.json", href: "templates/agent-output.template.json", kind: "json", title: "Agent 输出模板", meta: "agent-output-v0.1" },
        { name: "agent-input-v0.2.schema.json", href: "templates/agent-input-v0.2.schema.json", kind: "json", title: "Agent 输入 JSON Schema", meta: "agent-input-v0.2" },
        { name: "agent-output-v0.1.schema.json", href: "templates/agent-output-v0.1.schema.json", kind: "json", title: "Agent 输出 JSON Schema", meta: "agent-output-v0.1" },
      ],
    },
    {
      title: "全部打包",
      desc: "把上面的模板与 CSV 模板打包成一个文件。",
      items: [
        { name: "all-templates.zip", href: "templates/all-templates.zip", kind: "zip", title: "下载全部模板", meta: "ZIP" },
      ],
    },
  ];

  const state = {
    role: "reviewer",
    accountUsername: "",
    userId: null,
    loggedIn: false,
    token: null,
    loginError: "",
    loginPrefill: "",
    pushFeedback: null,
    aiRerunPending: false,
    importFeedback: null,
    reportFeedback: null,
    page: "home",
    taskId: null,
    taskDataset: null,
    wsView: "workspace",
    selectedFile: "result",
    progressHidden: false,
    inputFiles: [],
    uploads: [],
    taskQuery: "",
    taskStatus: "all",
    taskSort: "updated_desc",
    taskDateFrom: "",
    taskDateTo: "",
    caseQuery: "",
    caseType: "all",
    caseDisease: "all",
    caseAudit: "all",
    caseDateFrom: "",
    caseDateTo: "",
    caseAddressType: "all",
    caseDiagnosisStatus: "all",
    casePopulation: "all",
    caseAgeGroup: "all",
    caseRegion: "all",
    caseAdvancedOpen: false,
    statsTab: "overview",
    statsYear: "all",
    statsIncidenceDisease: "all",
    populationBase: { ...DEFAULT_POPULATION_BASE },
    mapDay: "all",
    mapPerson: "all",
    mapRole: "all",
    mapTab: "chain",
    mapChainIndex: 0,
    mapVenue: "all",
    mapPeopleQuery: "",
    mapNavigatedLeg: null,
    mapPathA: "",
    mapPathB: "",
    mapDateStart: "",
    mapDateEnd: "",
    mapRouteMode: "walking",
    map3D: false,
    mapHeat: false,
    mapTimeFrom: "",
    mapTimeTo: "",
    alertFilter: "all",
    alertJudgmentFilter: "all",
    alertWarningTypeFilter: "all",
    alertSettings: { ...DEFAULT_ALERT_SETTINGS },
    graphScope: "all",
    manageSection: null,
    manageFeedback: null,
    showUserForm: false,
    userQuery: "",
    users: [],
    roleCatalog: [],
    usersLoaded: false,
    usersLoading: false,
    usersError: "",
    auditLogs: [],
    auditTotal: 0,
    auditPage: 1,
    auditPageSize: 20,
    auditModule: "all",
    auditUserId: "",
    auditDateFrom: "",
    auditDateTo: "",
    auditLoaded: false,
    auditLoading: false,
    auditError: "",
    auditExpandedId: null,
    chainExpandedStage: null,
    dashboardPulse: 0,
  };

  let toastTimer = null;
  let pendingDialog = null;
  let progressRun = null;
  let progressToken = 0;
  let uploadToken = 0;
  const taskSaveQueue = new Map();
  let routeMapInstance = null;
  let routeMapHeatmap = null;
  let routePlaybackTimer = null;
  const routePlanCache = new Map();
  let routeMapGeneration = 0;
  let routeMapMarkers = [];
  let routeMapInfoWindow = null;
  let simpleRouteMapRefreshTimer = null;
  let amapLoadPromise = null;
  const taskDatasetCache = new Map();
  const taskDatasetLoadPromises = new Map();
  const routeVenueGeoCache = new Map();
  const routeVenueGeoRequests = new Map();
  let dashboardMotionFrame = null;
  let dashboardMotionTimer = null;
  let dashboardMotionAnimations = [];
  let usersLoadPromise = null;
  let auditRequestToken = 0;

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

  function splitPaneIcon() {
    return `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="1.8" stroke="currentColor" stroke-width="1.4"/><path d="M10 3.5v13" stroke="currentColor" stroke-width="1.4"/></svg>`;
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

  function canEditTaskFiles() {
    return hasGlobalTaskView() || hasPerm("data:import") || hasPerm("link:initial_review") || hasPerm("link:final_approve");
  }

  function canDispatch() {
    return hasAnyPerm("link:initial_review", "link:final_approve");
  }

  function canManage() {
    return hasAnyPerm("user:manage", "permission:manage", "data:import", "audit:read");
  }

  function canConfirmTaskClosure() {
    return hasPerm("data:import") || hasGlobalTaskView();
  }

  function manageLabel() {
    if (hasAnyPerm("user:manage", "permission:manage")) return "系统管理";
    if (hasPerm("data:import")) return "数据管理";
    if (hasPerm("audit:read")) return "审计管理";
    return "管理";
  }

  function savedAuth() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(AUTH_STORAGE_KEY) || "null");
      return saved && ROLES[saved.role] ? saved : null;
    } catch (error) {
      return null;
    }
  }

  function rememberAuth() {
    try {
      sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
        role: state.role,
        token: state.token,
        accountUsername: state.accountUsername,
        userId: state.userId,
      }));
    } catch (error) {
      // file:// or a browser with disabled storage still works in-memory.
    }
  }

  function forgetAuth() {
    try {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch (error) {
      // ignore storage restrictions
    }
  }

  function authHeaders(includeJson = false) {
    const headers = {};
    if (includeJson) headers["Content-Type"] = "application/json";
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    return headers;
  }

  function persistTask(task) {
    if (!state.loggedIn || !state.token) return Promise.resolve(false);
    const previous = taskSaveQueue.get(task.id) || Promise.resolve();
    const run = previous.catch(() => {}).then(async () => {
      try {
        const response = await fetch(`${API_BASE}/api/workbench/tasks`, {
          method: "POST",
          headers: authHeaders(true),
          body: JSON.stringify(task),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.code !== 200) throw new Error(payload.message || `HTTP ${response.status}`);
        if (payload.data && payload.data.versionNo !== undefined) {
          task.versionNo = payload.data.versionNo;
          if (state.taskId === task.id && $("#workspaceDialog").open) renderWorkspaceDialog();
        }
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        toast(message.includes("其他用户更新")
          ? "保存冲突：任务已被其他用户更新，请刷新后重试"
          : `任务保存到后端失败：${message}`);
        return false;
      }
    });
    taskSaveQueue.set(task.id, run);
    run.finally(() => {
      if (taskSaveQueue.get(task.id) === run) taskSaveQueue.delete(task.id);
    });
    return run;
  }

  async function persistNotification(role, notification) {
    if (!state.loggedIn || !state.token) return false;
    try {
      const response = await fetch(`${API_BASE}/api/workbench/notifications`, {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify({
          role,
          title: notification.title,
          content: notification.content,
          time: notification.time,
          read: notification.read === true,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      return response.ok && payload.code === 200;
    } catch (error) {
      return false;
    }
  }

  async function loadWorkbenchFromBackend() {
    if (!state.loggedIn || !state.token) return;
    try {
      let response = await fetch(`${API_BASE}/api/workbench/tasks`, { headers: authHeaders() });
      let payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.code !== 200) return;
      let list = Array.isArray(payload.data) ? payload.data : [];
      if (list.length === 0 && TASKS.length > 0) {
        for (const task of TASKS.slice()) await persistTask(task);
        response = await fetch(`${API_BASE}/api/workbench/tasks`, { headers: authHeaders() });
        payload = await response.json().catch(() => ({}));
        list = Array.isArray(payload.data) ? payload.data : [];
      }
      if (Array.isArray(payload?.data) && payload.code === 200) {
        TASKS.splice(0, TASKS.length, ...list);
      }
      let notifResponse = await fetch(`${API_BASE}/api/workbench/notifications`, { headers: authHeaders() });
      let notifPayload = await notifResponse.json().catch(() => ({}));
      let notifications = Array.isArray(notifPayload.data) ? notifPayload.data : [];
      const localNotifications = NOTIFICATIONS_BY_ROLE[state.role] || [];
      if (notifications.length === 0 && localNotifications.length > 0) {
        for (const notification of localNotifications) await persistNotification(state.role, notification);
        notifResponse = await fetch(`${API_BASE}/api/workbench/notifications`, { headers: authHeaders() });
        notifPayload = await notifResponse.json().catch(() => ({}));
        notifications = Array.isArray(notifPayload.data) ? notifPayload.data : [];
      }
      if (Array.isArray(notifPayload?.data) && notifPayload.code === 200) {
        NOTIFICATIONS_BY_ROLE[state.role] = notifications.map((item) => ({
          id: item.id, title: item.title, content: item.content, time: item.time, read: item.read === true,
        }));
      }
    } catch (error) {
      // Backend unavailable: keep the current front-end demo data usable.
    }
  }

  function formatApiTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value).replace("T", " ").slice(0, 19);
    return date.toLocaleString("zh-CN", { hour12: false });
  }

  function prettyJson(value) {
    if (value === null || value === undefined) return "—";
    try {
      return JSON.stringify(value, null, 2);
    } catch (error) {
      return String(value);
    }
  }

  async function loadUsersFromBackend(force = false) {
    if (!hasAnyPerm("user:manage", "permission:manage")) return;
    if (!state.token) {
      if (!state.usersLoaded) {
        state.usersError = "预览模式未登录，无法读取后端账号数据。请退出后用系统管理员账号登录。";
        state.usersLoaded = true;
      }
      return;
    }
    if (state.usersLoading && usersLoadPromise) return usersLoadPromise;
    if (state.usersLoaded && !force) return;
    state.usersLoading = true;
    state.usersError = "";
    usersLoadPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE}/api/admin/users/overview`, { headers: authHeaders() });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.code !== 200 || !payload.data) {
          throw new Error(payload.message || `HTTP ${response.status}`);
        }
        state.users = Array.isArray(payload.data.users) ? payload.data.users : [];
        state.roleCatalog = Array.isArray(payload.data.roles) ? payload.data.roles : [];
        state.usersLoaded = true;
      } catch (error) {
        state.usersError = error instanceof Error ? error.message : String(error);
        state.usersLoaded = true;
      } finally {
        state.usersLoading = false;
        usersLoadPromise = null;
        if (state.loggedIn && state.page === "manage") render();
      }
    })();
    return usersLoadPromise;
  }

  async function loadAuditFromBackend() {
    if (!hasPerm("audit:read")) return;
    if (!state.token) {
      if (!state.auditLoaded) {
        state.auditError = "预览模式未登录，无法读取后端操作记录。请退出后用系统管理员、数据管理员或审计人员账号登录。";
        state.auditLoaded = true;
      }
      return;
    }
    if (state.auditLoading) return;
    const requestToken = ++auditRequestToken;
    state.auditLoading = true;
    state.auditError = "";
    const payloadRequest = auditQueryPayload(Math.max(1, state.auditPage), state.auditPageSize);
    try {
      const response = await fetch(`${API_BASE}/api/audit/logs/query`, {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify(payloadRequest),
      });
      const payload = await response.json().catch(() => ({}));
      if (requestToken !== auditRequestToken) return;
      if (!response.ok || payload.code !== 200 || !payload.data) {
        throw new Error(payload.message || `HTTP ${response.status}`);
      }
      state.auditLogs = Array.isArray(payload.data.records) ? payload.data.records : [];
      state.auditTotal = Number(payload.data.total) || 0;
      state.auditLoaded = true;
      state.auditExpandedId = null;
    } catch (error) {
      if (requestToken !== auditRequestToken) return;
      state.auditError = error instanceof Error ? error.message : String(error);
      state.auditLoaded = true;
    } finally {
      if (requestToken === auditRequestToken) {
        state.auditLoading = false;
        if (state.loggedIn && state.page === "manage") render();
      }
    }
  }

  function ensureManagementData() {
    if (!state.loggedIn || state.page !== "manage") return;
    const sections = manageSections();
    if (!sections.some((section) => section.id === state.manageSection)) {
      state.manageSection = sections[0]?.id || null;
    }
    if (hasAnyPerm("user:manage", "permission:manage")) void loadUsersFromBackend(false);
    if (hasPerm("audit:read") && !state.auditLoaded) void loadAuditFromBackend();
  }

  function auditQueryPayload(page, size) {
    const payload = { page, size };
    if (state.auditModule && state.auditModule !== "all") payload.module = state.auditModule;
    if (String(state.auditUserId).trim()) {
      const id = Number(String(state.auditUserId).trim());
      if (Number.isFinite(id) && id > 0) payload.userId = Math.round(id);
    }
    if (state.auditDateFrom) payload.startTime = `${state.auditDateFrom}T00:00:00`;
    if (state.auditDateTo) payload.endTime = `${state.auditDateTo}T23:59:59`;
    return payload;
  }

  function setManageFeedback(tone, message) {
    state.manageFeedback = { tone, message };
  }

  function downloadManageExport(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function appendClientAudit(action, objectType, objectId, after, module = "TASK") {
    if (!state.loggedIn || !state.token || !state.userId) return;
    try {
      const eventId = `UI-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
      await fetch(`${API_BASE}/api/audit/logs`, {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify({
          eventId,
          eventType: "FRONTEND_ACTION",
          module,
          action,
          objectType,
          objectId,
          beforeJson: null,
          afterJson: { ...after, source: "前端界面操作", request: "前端事件 → POST /api/audit/logs" },
          operatorId: Number(state.userId),
          result: "SUCCESS",
        }),
      });
    } catch (error) {
      // 审计补齐失败不打断当前前端操作；任务状态和文件操作仍由后端自动审计。
    }
  }

  function csvCell(value) {
    const text = value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);
    return `"${String(text).replace(/"/g, '""')}"`;
  }

  async function handleCreateUser(form) {
    if (!state.token) {
      setManageFeedback("error", "预览模式未登录，请先退出并用系统管理员账号登录。");
      render();
      return;
    }
    const data = new FormData(form);
    const payload = {
      username: String(data.get("username") || "").trim(),
      realName: String(data.get("realName") || "").trim(),
      orgCode: String(data.get("orgCode") || "").trim(),
      initialPassword: String(data.get("initialPassword") || ""),
      roleCode: String(data.get("roleCode") || ""),
      dataScope: String(data.get("dataScope") || "").trim(),
    };
    try {
      const response = await fetch(`${API_BASE}/api/admin/users`, {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body.code !== 200 || !body.data) throw new Error(body.message || `HTTP ${response.status}`);
      state.showUserForm = false;
      state.userQuery = "";
      state.auditLoaded = false;
      setManageFeedback("ok", `用户 ${payload.username} 已创建，初始角色：${payload.roleCode}，数据范围：${payload.dataScope}。`);
      await loadUsersFromBackend(true);
      toast("用户已创建");
    } catch (error) {
      setManageFeedback("error", `创建用户失败：${error instanceof Error ? error.message : String(error)}`);
      render();
    }
  }

  async function handleAssignRole(form) {
    if (!state.token) {
      setManageFeedback("error", "预览模式未登录，请先退出并用系统管理员账号登录。");
      render();
      return;
    }
    const data = new FormData(form);
    const userId = String(data.get("userId") || "").trim();
    const roleCode = String(data.get("roleCode") || "").trim();
    const dataScope = String(data.get("dataScope") || "").trim();
    if (!userId) {
      setManageFeedback("error", "请选择要调整授权的用户。");
      render();
      return;
    }
    try {
      const response = await fetch(`${API_BASE}/api/admin/users/${encodeURIComponent(userId)}/role`, {
        method: "PUT",
        headers: authHeaders(true),
        body: JSON.stringify({ roleCode, dataScope }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body.code !== 200 || !body.data) throw new Error(body.message || `HTTP ${response.status}`);
      state.auditLoaded = false;
      setManageFeedback("ok", `已更新用户 #${userId} 的角色为「${roleCode}」，数据范围为「${dataScope}」。`);
      await loadUsersFromBackend(true);
      toast("角色与权限已更新");
    } catch (error) {
      setManageFeedback("error", `调整授权失败：${error instanceof Error ? error.message : String(error)}`);
      render();
    }
  }

  async function fetchAllAuditForExport() {
    const all = [];
    let page = 1;
    let total = Infinity;
    while (all.length < total) {
      const response = await fetch(`${API_BASE}/api/audit/logs/query`, {
        method: "POST",
        headers: authHeaders(true),
        body: JSON.stringify(auditQueryPayload(page, 100)),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.code !== 200 || !payload.data) {
        throw new Error(payload.message || `HTTP ${response.status}`);
      }
      const records = Array.isArray(payload.data.records) ? payload.data.records : [];
      total = Number(payload.data.total) || 0;
      all.push(...records);
      if (records.length === 0 || records.length < 100) break;
      page += 1;
    }
    return all;
  }

  async function exportAuditLogs(format) {
    if (!state.token) {
      toast("请先登录后再导出操作记录");
      return;
    }
    toast("正在按当前筛选条件导出全部操作记录…");
    try {
      const records = await fetchAllAuditForExport();
      const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
      if (format === "json") {
        downloadManageExport(
          `audit-logs-${stamp}.json`,
          JSON.stringify({
            exportedAt: new Date().toISOString(),
            filters: auditQueryPayload(1, 100),
            total: records.length,
            records,
          }, null, 2),
          "application/json;charset=utf-8",
        );
      } else {
        const header = ["时间", "操作人ID", "操作人", "模块", "模块名称", "动作", "动作名称", "对象类型", "对象ID", "结果", "事件ID", "事件类型", "操作前JSON", "操作后JSON"];
        const lines = [header.map(csvCell).join(",")];
        records.forEach((record) => {
          lines.push([
            record.createdAt,
            record.userId,
            record.username,
            record.module,
            AUDIT_MODULE_LABELS[record.module] || record.module,
            record.action,
            AUDIT_ACTION_LABELS[record.action] || record.action,
            record.objectType,
            record.objectId,
            record.result,
            record.eventId,
            record.eventType,
            record.beforeJson,
            record.afterJson,
          ].map(csvCell).join(","));
        });
        downloadManageExport(`audit-logs-${stamp}.csv`, `\ufeff${lines.join("\r\n")}`, "text/csv;charset=utf-8");
      }
      setManageFeedback("ok", `已导出当前筛选条件下全部 ${records.length} 条操作记录（${format.toUpperCase()}）。`);
      render();
      toast(`操作记录已导出：${records.length} 条`);
    } catch (error) {
      setManageFeedback("error", `导出操作记录失败：${error instanceof Error ? error.message : String(error)}`);
      render();
      toast("导出操作记录失败");
    }
  }

  function reloadAuditNow() {
    auditRequestToken += 1;
    state.auditLoading = false;
    state.auditLoaded = true;
    void loadAuditFromBackend();
    render();
  }

  async function uploadTaskFileToBackend(taskId, file) {
    if (!state.token) return null;
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch(`${API_BASE}/api/workbench/tasks/${encodeURIComponent(taskId)}/files`, {
      method: "POST",
      headers: authHeaders(),
      body: formData,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.code !== 200 || !payload.data) {
      throw new Error(payload.message || `HTTP ${response.status}`);
    }
    return payload.data;
  }

  async function deleteTaskFileFromBackend(taskId, fileId) {
    if (!state.token) return;
    await fetch(`${API_BASE}/api/workbench/tasks/${encodeURIComponent(taskId)}/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
      headers: authHeaders(),
    }).catch(() => null);
  }

  function renderLoginPage() {
    return `
      <div class="login-shell">
        <aside class="login-visual" aria-label="登录页建筑照片">
          <div class="login-visual-copy">
            <span class="login-visual-kicker">公共卫生 · 流调与传播链研判</span>
            <h2>让每一条传播链<br>清晰可溯</h2>
            <p>汇聚多源流调数据，识别关键暴露与传播关联，为科学研判提供依据。</p>
          </div>
        </aside>
        <section class="login-panel">
          <div class="login-panel-inner">
            <header class="login-panel-head">
              <div class="login-brand">
                <svg class="brand-logo" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <path d="M14 2.7 23.6 6.5v6.2c0 5.4-3.8 9-9.6 11.4C8.2 21.7 4.4 18.1 4.4 12.7V6.5L14 2.7Z" stroke="currentColor" stroke-width="1.7"/>
                  <path d="M9.5 14h2.7l1.2-3.4 2.2 6.8 1.2-3.4h2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span>流调传播链智能研判</span>
              </div>
              <small class="login-version" title="界面资源版本">v18.7</small>
            </header>
            <div class="login-intro">
              <p class="login-eyebrow">WELCOME BACK</p>
              <h1>登录工作台</h1>
              <p>使用工作账号继续您的流调研判</p>
            </div>
            <form class="login-form" data-form="login-form">
              <label class="field">
                <span>用户名</span>
                <div class="login-input-shell">
                  <svg class="login-input-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="8" r="3.5" stroke="currentColor" stroke-width="1.6"/>
                    <path d="M4.8 20c.7-3.7 3.2-5.7 7.2-5.7s6.5 2 7.2 5.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                  </svg>
                  <input id="loginUsername" name="username" autocomplete="username" placeholder="请输入用户名" value="${escapeHtml(state.loginPrefill || "")}" required autofocus>
                </div>
              </label>
              <label class="field">
                <span>密码</span>
                <div class="login-input-shell">
                  <svg class="login-input-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" stroke-width="1.6"/>
                    <path d="M8.2 10V7.7a3.8 3.8 0 0 1 7.6 0V10M12 14.2v2.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                  </svg>
                  <input id="loginPassword" name="password" type="password" autocomplete="current-password" placeholder="请输入密码" required>
                </div>
              </label>
              ${state.loginError ? `<p class="login-error" role="alert">${escapeHtml(state.loginError)}</p>` : ""}
              <button class="btn btn-primary login-submit" type="submit">登录</button>
            </form>
            <details class="login-demo">
              <summary><span>演示账号</span><em>点击展开 · 选择角色自动填充</em></summary>
              <div class="login-help">
                <div class="login-accounts">
                  ${DEMO_ACCOUNTS.map((account) => {
                    const role = ROLES[account.role];
                    return `<button type="button" data-login-account="${account.role}" title="${escapeHtml(role.name)} · ${escapeHtml(role.username)} / ${escapeHtml(account.password)}"><strong>${escapeHtml(role.name)}</strong><span>${escapeHtml(role.username)} / ${escapeHtml(account.password)}</span></button>`;
                  }).join("")}
                </div>
              </div>
            </details>
            <p class="login-footnote">登录由 Spring Boot 认证服务提供；如未启动 8080 服务，将提示连接失败。</p>
          </div>
        </section>
      </div>
    `;
  }

  async function loginWithBackend(username, password) {
    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.code !== 200 || !payload.data) {
        state.loginError = payload.message || "用户名或密码错误";
        render();
        return;
      }
      const user = payload.data;
      const role = ROLES[user.username] ? user.username : ROLE_CODE_TO_VIEW[user.roleCode] || null;
      if (!role) {
        state.loginError = "该账号角色没有对应的前端工作台视图";
        render();
        return;
      }
      state.role = role;
      state.accountUsername = user.username;
      state.userId = user.userId ?? null;
      state.token = user.token;
      state.loggedIn = true;
      state.loginError = "";
      state.loginPrefill = "";
      state.page = "home";
      state.users = [];
      state.roleCatalog = [];
      state.usersLoaded = false;
      state.auditLogs = [];
      state.auditTotal = 0;
      state.auditLoaded = false;
      state.manageSection = null;
      await loadWorkbenchFromBackend();
      rememberAuth();
      withViewTransition(render);
      toast("登录成功");
    } catch (error) {
      state.loginError = "无法连接 Spring Boot 8080，请先启动后端服务";
      render();
    }
  }

  async function logoutCurrentUser() {
    const token = state.token;
    if (token) {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (error) {
        // 后端不可达时仍然退出本地界面
      }
    }
    forgetAuth();
    progressToken += 1;
    uploadToken += 1;
    progressRun = null;
    state.loggedIn = false;
    state.token = null;
    state.role = "reviewer";
    state.accountUsername = "";
    state.userId = null;
    state.page = "home";
    routeMapGeneration += 1;
    disposeRouteMap();
    state.taskId = null;
    state.pushFeedback = null;
    state.aiRerunPending = false;
    state.loginError = "";
    state.users = [];
    state.roleCatalog = [];
    state.usersLoaded = false;
    state.auditLogs = [];
    state.auditLoaded = false;
    state.manageSection = null;
    if ($("#workspaceDialog").open) $("#workspaceDialog").close();
    withViewTransition(render);
    toast("已退出登录");
  }

  function hasGlobalTaskView() {
    return state.role === "admin" || state.role === "data_admin";
  }

  function visibleTasks() {
    if (hasGlobalTaskView()) return TASKS.slice();
    return TASKS.filter((task) => task.assignedTo === state.role);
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

  function taskCompletionBadge(task, compact = false) {
    const completed = task.taskCompleted === true;
    const label = completed
      ? compact ? "已完成" : "✓ 工作台任务已完成"
      : compact ? "未完成" : "工作台任务未完成";
    return `<span class="task-complete-badge ${completed ? "done" : ""}">${label}</span>`;
  }

  function pushChainText(task) {
    if (!task.pushChain || task.pushChain.length === 0) return "—";
    return task.pushChain.map((item) => `${item.stage} ${item.name}`).join(" → ");
  }

  function chainStateLabel(stateValue) {
    return {
      done: "已完成",
      current: "进行中",
      blocked: "待补充",
      stopped: "已终止",
      skipped: "未进入",
      pending: "待处理",
    }[stateValue] || stateValue;
  }

  function buildTaskChain(task) {
    const pushChain = Array.isArray(task.pushChain) ? task.pushChain : [];
    const pushItem = (...names) => {
      for (let index = pushChain.length - 1; index >= 0; index -= 1) {
        if (names.includes(pushChain[index].stage)) return pushChain[index];
      }
      return null;
    };
    const hasCandidate = Boolean(task.candidateNo || task.lastInference);
    const hasUpload = pushChain.some((item) => item.stage === "上传") || hasCandidate;
    const status = task.status || "";
    const confirmed = status === "CONFIRMED";
    const completed = task.taskCompleted === true;
    const dispositionFinished = confirmed && Boolean(task.dispositionCompletedAt || task.taskCompleted === true);
    const terminal = ["REJECTED", "MERGED"].includes(status);
    const hadFinalPush = Boolean(pushItem("推送终审", "初审"));
    const dispositionUpdates = [
      ...(Array.isArray(task.contactFollowUps) ? task.contactFollowUps : []).map((item) => item.lastFollowUpAt),
      ...(Array.isArray(task.sampleTracking) ? task.sampleTracking : []).map((item) => item.updatedAt),
      ...(Array.isArray(task.collaborationLogs) ? task.collaborationLogs : []).map((item) => item.at),
    ].filter(Boolean);

    const states = {};
    states.upload = hasUpload ? "done" : "pending";
    states.inference = hasCandidate ? "done" : "pending";
    if (status === "NEED_MORE_INFO") states.initial = "blocked";
    else if (status === "PENDING_REVIEW") states.initial = "current";
    else if (["INITIAL_APPROVED", "CONFIRMED", "REJECTED", "MERGED"].includes(status)) states.initial = "done";
    else states.initial = "pending";

    if (status === "INITIAL_APPROVED") states.final = "current";
    else if (confirmed) states.final = "done";
    else if (terminal) states.final = hadFinalPush ? "stopped" : "skipped";
    else states.final = "pending";

    if (confirmed) states.disposition = dispositionFinished ? "done" : "current";
    else states.disposition = terminal ? "skipped" : "pending";
    if (completed) states.closure = "done";
    else if (dispositionFinished) states.closure = "current";
    else if (terminal) states.closure = "skipped";
    else states.closure = "pending";

    const reopened = status === "PENDING_REVIEW" && Boolean(pushItem("打回初审"));
    const finalEntry = pushItem("终审通过", "确认");
    const initialEntry = pushItem("推送终审", "初审");
    const currentStage = TASK_CHAIN_STAGES.find((stage) => states[stage.id] === "current") || null;
    const doneCount = TASK_CHAIN_STAGES.filter((stage) => states[stage.id] === "done").length;
    let currentLabel = currentStage ? currentStage.label : "待处理";
    if (status === "NEED_MORE_INFO") currentLabel = "待补充材料";
    else if (terminal) currentLabel = status === "REJECTED" ? "流程已驳回" : "流程已合并";
    else if (completed) currentLabel = "已完成";
    else if (status === "INITIAL_APPROVED") currentLabel = "终审";
    else if (status === "CONFIRMED" && dispositionFinished) currentLabel = "任务闭环";
    else if (status === "CONFIRMED") currentLabel = "流调处置";
    else if (status === "PENDING_REVIEW") currentLabel = "初审";

    const stages = TASK_CHAIN_STAGES.map((stage) => {
      const stateValue = states[stage.id] || "pending";
      let time = "";
      let detail = stage.desc;
      let actor = "";
      if (stage.id === "upload") {
        time = pushItem("上传")?.time || "—";
        actor = pushItem("上传")?.name || "";
        detail = "上传的原始材料已进入任务，等待解析和结构化。";
      } else if (stage.id === "inference") {
        time = task.lastInference?.at || "—";
        detail = task.lastInference?.status === "error"
          ? "最近一次 AI 推理失败，已保留原候选链，等待人工重试。"
          : "已生成候选传播链、证据引用和可信度评分；候选链不等同于正式结论。";
      } else if (stage.id === "initial") {
        time = status === "PENDING_REVIEW"
          ? "等待处理"
          : status === "NEED_MORE_INFO"
            ? (task.updated || "—")
            : stateValue === "done"
              ? (initialEntry?.time || task.updated || "—")
              : "—";
        actor = initialEntry?.name || "";
        detail = status === "NEED_MORE_INFO"
          ? "初审已退回，等待补充材料后重新进入初审。"
          : status === "PENDING_REVIEW"
            ? (reopened ? "专家已打回初审，等待研判复核人员重新处理。" : "等待研判复核人员确认、修改或退回。")
            : "初审已完成。";
      } else if (stage.id === "final") {
        time = status === "INITIAL_APPROVED"
          ? "等待处理"
          : stateValue === "done"
            ? (finalEntry?.time || task.updated || "—")
            : stateValue === "stopped"
              ? (task.updated || "—")
              : "—";
        actor = finalEntry?.name || "";
        detail = status === "INITIAL_APPROVED"
          ? "等待负责本领域的专家进行终审。"
          : confirmed
            ? "终审通过，正式传播链已经写入。"
            : terminal && hadFinalPush
              ? "流程在终审环节终止。"
              : terminal
                ? "初审阶段已终止，未进入终审。"
                : "初审通过后进入终审。";
      } else if (stage.id === "disposition") {
        time = task.dispositionCompletedAt
          || (task.taskCompleted ? (task.completedAt || "已完成") : (dispositionUpdates.length ? dispositionUpdates.slice(-1)[0] : (stateValue === "current" ? "待处理" : "—")));
        actor = task.dispositionCompletedBy || (task.taskCompleted ? task.completedBy : "") || "";
        detail = confirmed
          ? (dispositionFinished
            ? `流调处置已结束${task.dispositionCompletedBy ? `，结束人：${task.dispositionCompletedBy}` : ""}。${task.taskCompleted ? "任务已经确认闭环。" : "等待管理员确认任务闭环。"}`
            : (dispositionUpdates.length
              ? `已保存 ${dispositionUpdates.length} 条处置/协作记录，可继续更新随访、样本和协作信息。`
              : "终审通过后进入流调处置；请更新密接随访、样本流转或多机构协作记录。"))
          : terminal
            ? "流程已终止，不进入流调处置。"
            : "终审通过后进入流调处置。";
      } else if (stage.id === "closure") {
        time = completed ? (task.completedAt || "已完成") : (stateValue === "current" ? "待处理" : "—");
        actor = completed ? (task.completedBy || "") : "";
        detail = completed
          ? "数据管理员已确认任务完成，任务链闭环。"
          : stateValue === "current"
            ? "流调处置已经结束，等待管理员确认任务闭环。"
          : terminal
            ? "流程已终止，无需任务闭环。"
            : "流调处置完成后，由数据管理员确认任务完成。";
      }
      return {
        ...stage,
        state: stateValue,
        stateLabel: chainStateLabel(stateValue),
        time,
        actor,
        detail,
      };
    });
    return {
      stages,
      doneCount,
      progress: Math.round(doneCount / TASK_CHAIN_STAGES.length * 100),
      currentStageId: currentStage?.id || null,
      currentLabel,
      terminal,
    };
  }

  function taskChainMiniHtml(task) {
    const chain = buildTaskChain(task);
    return `
      <span class="task-chain-progress">
        <button class="task-chain-trigger" type="button" data-open-task="${escapeHtml(task.id)}" data-open-tab="disposition" data-chain-jump title="悬停查看任务链，点击进入流调处置并查看完整流程">
          <i></i><span>流程：${escapeHtml(chain.currentLabel)}</span><b>${chain.doneCount}/${TASK_CHAIN_STAGES.length}</b>
        </button>
        <span class="task-chain-popover" role="tooltip">
          <span class="task-chain-popover-head"><strong>任务链</strong><em>${chain.doneCount}/${TASK_CHAIN_STAGES.length} 已完成</em></span>
          <span class="task-chain-popover-list">
            ${chain.stages.map((stage) => `<span class="task-chain-popover-row" data-chain-state="${stage.state}"><i></i><b>${escapeHtml(stage.label)}</b><em>${escapeHtml(stage.stateLabel)}</em></span>`).join("")}
          </span>
          <span class="task-chain-popover-foot">点击进入流调处置查看完整任务链</span>
        </span>
      </span>
    `;
  }

  function renderTaskChainPanel(task) {
    const chain = buildTaskChain(task);
    const chainAction = (stage) => {
      if (!stage || stage.state !== "current") return "";
      if (stage.id === "initial" || stage.id === "final") {
        return canReview()
          ? `<button class="btn btn-small task-chain-action" type="button" data-ws-view="review">进入${escapeHtml(stage.label)}</button>`
          : "";
      }
      if (stage.id === "disposition") {
        return canUpdateDisposition()
          ? '<button class="btn btn-small task-chain-action" type="button" data-complete-disposition>结束流调处置</button>'
          : "";
      }
      if (stage.id === "closure") {
        return canConfirmTaskClosure()
          ? '<button class="btn btn-small task-chain-action" type="button" data-toggle-task-complete>确认任务闭环</button>'
          : "";
      }
      return "";
    };
    return `
      <section class="task-chain-panel" id="taskChainPanel" data-chain-current="${escapeHtml(chain.currentLabel)}" data-chain-done="${chain.doneCount}">
        <div class="task-chain-panel-head">
          <div>
            <span class="task-chain-kicker">TASK LIFECYCLE</span>
            <h3>任务链 · 业务处理进度</h3>
            <p>这里是任务从上传、研判、审核、处置到闭环的处理进度，不是 AI 推理阶段进度。</p>
          </div>
          <div class="task-chain-panel-meta">
            <span class="task-chain-current">当前：<b>${escapeHtml(chain.currentLabel)}</b></span>
            <span class="task-chain-count">${chain.doneCount}/${TASK_CHAIN_STAGES.length} 已完成</span>
          </div>
        </div>
        <div class="task-chain-progress-bar" aria-hidden="true"><i style="width:${chain.progress}%"></i></div>
        <ol class="task-chain-list">
          ${chain.stages.map((stage) => {
            const expanded = state.chainExpandedStage === stage.id;
            return `
              <li class="task-chain-step" data-chain-state="${stage.state}" data-chain-stage-id="${stage.id}">
                <button class="task-chain-step-button" type="button" data-chain-stage="${stage.id}" aria-expanded="${expanded}">
                  <span class="task-chain-step-icon">${stage.state === "done" ? "✓" : stage.state === "current" ? "›" : stage.state === "blocked" ? "!" : stage.state === "stopped" ? "×" : stage.state === "skipped" ? "–" : "·"}</span>
                  <span class="task-chain-step-copy">
                    <span class="task-chain-step-title"><strong>${escapeHtml(stage.label)}</strong><span class="task-chain-mode ${stage.mode}">${escapeHtml(stage.modeLabel)}</span></span>
                    <small>${escapeHtml(stage.desc)}</small>
                  </span>
                  <span class="task-chain-step-state"><b>${escapeHtml(stage.stateLabel)}</b><small>${escapeHtml(stage.time || "—")}</small></span>
                </button>
                ${expanded ? `
                  <div class="task-chain-step-detail">
                    <p>${escapeHtml(stage.detail)}</p>
                    <dl>
                      <div><dt>当前状态</dt><dd>${escapeHtml(stage.stateLabel)}</dd></div>
                      <div><dt>更新时间</dt><dd>${escapeHtml(stage.time || "—")}</dd></div>
                      ${stage.actor ? `<div><dt>处理人</dt><dd>${escapeHtml(stage.actor)}</dd></div>` : ""}
                    </dl>
                    ${chainAction(stage)}
                  </div>` : ""}
              </li>`;
          }).join("")}
        </ol>
        <div class="task-chain-legend">
          <span><i class="legend-dot auto"></i>自动 / AI 辅助</span>
          <span><i class="legend-dot human"></i>人工确认</span>
          <span><i class="legend-dot blocked"></i>待补充 / 异常</span>
          <span><i class="legend-dot stopped"></i>已终止</span>
        </div>
      </section>
    `;
  }

  function scrollToTaskChain() {
    window.setTimeout(() => {
      const panel = $("#taskChainPanel");
      if (!panel) return;
      panel.scrollIntoView({ block: "start", behavior: "smooth" });
      panel.classList.add("is-focused");
      window.setTimeout(() => panel.classList.remove("is-focused"), 1200);
    }, 80);
  }

  const ALERT_LEVEL_META = {
    high: { label: "高风险", order: 3 },
    medium: { label: "中风险", order: 2 },
    low: { label: "提示", order: 1 },
  };

  const WARNING_TYPE_OPTIONS = ["任务风险提示", "单病例预警", "时间序列", "时空探测", "其他"];
  const WARNING_JUDGMENT_OPTIONS = ["待判断", "疑似", "排除"];
  const WARNING_SITE_OPTIONS = ["未开展", "已开展"];
  const WARNING_RESPONSE_OPTIONS = ["待响应", "已响应", "继续关注"];

  function canUpdateWarningSignal() {
    return canReview() || hasGlobalTaskView();
  }

  function taskRegionName(task) {
    return task.regionName || "杭州市上城区";
  }

  function warningSignalNo(task, code) {
    return `SIG-${String(task.id).replace(/\D/g, "").slice(-8)}-${String(code).toUpperCase()}`;
  }

  function alertVisibleTasks() {
    const tasks = visibleTasks();
    if (hasGlobalTaskView()) return tasks;
    return tasks.filter((task) => task.assignedTo === state.role);
  }

  function buildAlerts() {
    const alerts = [];
    const closed = new Set(["CONFIRMED", "REJECTED", "MERGED"]);
    const alertSettings = state.alertSettings || DEFAULT_ALERT_SETTINGS;
    const overdueThreshold = Math.max(0, Number.isFinite(Number(alertSettings.overdueDays)) ? Number(alertSettings.overdueDays) : 1);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    alertVisibleTasks().forEach((task) => {
      if (task.taskCompleted) return;
      const status = STATUS_META[task.status]?.label || task.status;
      const evidence = Array.isArray(task.evidence) ? task.evidence : [];
      const savedSignals = task.warningSignals && typeof task.warningSignals === "object" ? task.warningSignals : {};
      const add = (code, severity, category, title, detail, recommendation) => {
        const id = `${task.id}-${code}`;
        const saved = savedSignals[id] && typeof savedSignals[id] === "object" ? savedSignals[id] : {};
        alerts.push({
          id, taskId: task.id, taskTitle: task.title,
          severity, category, title, detail, recommendation, status,
          signalNo: saved.signalNo || warningSignalNo(task, code),
          region: saved.region || taskRegionName(task),
          warningType: saved.warningType || "任务风险提示",
          signalIssuedAt: saved.signalIssuedAt || `${task.date || "—"} 08:00`,
          fillDate: saved.fillDate || "",
          preliminaryJudgment: saved.preliminaryJudgment || "待判断",
          suspected: saved.suspected || "否",
          spillover: saved.spillover || "否",
          abnormalCorrection: saved.abnormalCorrection || "否",
          onSiteInvestigation: saved.onSiteInvestigation || "未开展",
          responseStatus: saved.responseStatus || "待响应",
          verifyNote: saved.verifyNote || "",
          updatedAt: saved.updatedAt || "",
          updatedBy: saved.updatedBy || "",
        });
      };
      if (task.riskLevel === "HIGH" && !closed.has(task.status)) {
        add("high-risk", "high", "高风险传播链", `${task.diseaseName}高风险传播链尚未确认`,
          `${task.title} · 当前状态：${status}`,
          "优先进入初审/终审，核实暴露场所、接触方式和证据完整性。");
      }
      if (alertSettings.needMoreInfo !== false && task.status === "NEED_MORE_INFO") {
        add("need-more-info", "medium", "证据待补", "任务处于待补充状态",
          `${task.title} · 等待补充轨迹或访谈佐证`,
          "提示负责人补充轨迹时段、现场访谈或实验室证据后重新推理。");
      }
      if (alertSettings.initialApproved !== false && task.status === "INITIAL_APPROVED") {
        add("initial-approved", "medium", "终审待办", "初审已通过，等待终审",
          `${task.title} · 等待负责本领域的专家终审`,
          "确认负责人是否收到推送，并提醒在时限内完成终审。");
      }
      if (alertSettings.missingLab !== false && !evidence.some((item) => /^LAB/i.test(String(item)))) {
        add("missing-lab", "medium", "实验室证据", "缺少实验室检测证据",
          `${task.title} · 当前 evidence_refs 没有 LAB 检测记录`,
          "补充核酸检测/采样结果，或在审核意见中说明缺失原因。");
      }
      const dateValue = Date.parse(`${task.date}T00:00:00`);
      const overdueDays = Number.isFinite(dateValue) ? Math.floor((today.getTime() - dateValue) / 86400000) : 0;
      if (alertSettings.overdue !== false && overdueDays > overdueThreshold && !closed.has(task.status)) {
        add("overdue", "low", "超时未闭环", `任务超过 ${overdueDays} 天未闭环`,
          `${task.title} · 当前状态：${status}`,
          "检查是否卡在初审、终审或补充证据环节，必要时联系当前负责人。");
      }
    });
    return alerts.sort((a, b) =>
      (ALERT_LEVEL_META[b.severity]?.order || 0) - (ALERT_LEVEL_META[a.severity]?.order || 0)
      || a.taskId.localeCompare(b.taskId) || a.id.localeCompare(b.id));
  }

  function renderAlertsPage() {
    const all = buildAlerts();
    const allowed = ["all", "high", "medium", "low"];
    const filter = allowed.includes(state.alertFilter) ? state.alertFilter : "all";
    state.alertFilter = filter;
    const judgmentFilter = ["all", ...WARNING_JUDGMENT_OPTIONS].includes(state.alertJudgmentFilter) ? state.alertJudgmentFilter : "all";
    const warningTypeFilter = ["all", ...WARNING_TYPE_OPTIONS].includes(state.alertWarningTypeFilter) ? state.alertWarningTypeFilter : "all";
    state.alertJudgmentFilter = judgmentFilter;
    state.alertWarningTypeFilter = warningTypeFilter;
    const shown = all.filter((item) => (filter === "all" || item.severity === filter)
      && (judgmentFilter === "all" || item.preliminaryJudgment === judgmentFilter)
      && (warningTypeFilter === "all" || item.warningType === warningTypeFilter));
    const counts = { all: all.length, high: 0, medium: 0, low: 0 };
    all.forEach((item) => { counts[item.severity] += 1; });
    const filterButton = (code, label) => `
      <button class="alert-summary-card ${filter === code ? "active" : ""}" type="button" data-alert-filter="${code}">
        <strong>${counts[code]}</strong><span>${label}</span>
      </button>`;
    return `
      <div class="page-heading" data-alert-scope="${hasGlobalTaskView() ? "global" : "mine"}">
        <div>
          <h1>预警中心</h1>
          <p>根据当前可见任务风险规则派生预警；可核实信号并记录初步判断、调查和响应。数据范围：<b>${hasGlobalTaskView() ? "全部任务（系统管理员 / 数据管理员）" : `仅推送给 ${escapeHtml(currentRole().name)} 的任务`}</b></p>
        </div>
        <div class="page-heading-actions">
          ${hasGlobalTaskView() ? '<button class="btn" type="button" data-alert-settings>规则参数</button>' : ""}
          <button class="btn" type="button" data-nav="tasks">查看全部任务</button>
        </div>
      </div>
      <div class="alert-summary">
        ${filterButton("all", "全部预警")}
        ${filterButton("high", "高风险")}
        ${filterButton("medium", "中风险")}
        ${filterButton("low", "提示")}
      </div>
      <form class="alert-signal-filter" data-form="alert-signal-filter">
        <label class="field"><span>预警类型</span><select name="warningType"><option value="all">全部</option>${WARNING_TYPE_OPTIONS.map((value) => `<option value="${escapeHtml(value)}"${warningTypeFilter === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
        <label class="field"><span>初步判断</span><select name="judgment"><option value="all">全部</option>${WARNING_JUDGMENT_OPTIONS.map((value) => `<option value="${escapeHtml(value)}"${judgmentFilter === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>
        <button class="btn btn-small btn-primary" type="submit">筛选</button>
        <button class="btn btn-small" type="button" data-reset-alert-signal-filter>重置</button>
      </form>
      <section class="section alert-list-section">
        <div class="section-header"><h2>${filter === "all" ? "预警信号列表" : ALERT_LEVEL_META[filter].label}</h2><span>${shown.length} 条</span></div>
        <div class="alert-list">
          ${shown.length ? shown.map((item) => `
            <article class="alert-item ${item.severity}">
              <span class="alert-severity">${ALERT_LEVEL_META[item.severity]?.label || item.severity}</span>
              <div class="alert-copy">
                <div class="alert-signal-meta"><code>${escapeHtml(item.signalNo)}</code><span>${escapeHtml(item.region)}</span><span>${escapeHtml(item.warningType)}</span><time>发出 ${escapeHtml(item.signalIssuedAt)}</time></div>
                <div class="alert-title-line"><strong>${escapeHtml(item.title)}</strong><code>${escapeHtml(item.taskId)}</code><span>${escapeHtml(item.category)}</span></div>
                <p>${escapeHtml(item.detail)}</p>
                <small><b>处置建议：</b>${escapeHtml(item.recommendation)}</small>
                <div class="alert-signal-badges">
                  <span class="alert-signal-badge" data-tone="${item.preliminaryJudgment === "排除" ? "muted" : item.preliminaryJudgment === "疑似" ? "warn" : "info"}">初步判断：${escapeHtml(item.preliminaryJudgment)}</span>
                  <span class="alert-signal-badge">调查：${escapeHtml(item.onSiteInvestigation)}</span>
                  <span class="alert-signal-badge">响应：${escapeHtml(item.responseStatus)}</span>
                  ${item.suspected === "是" ? '<span class="alert-signal-badge" data-tone="warn">疑似</span>' : ""}
                  ${item.spillover === "是" ? '<span class="alert-signal-badge" data-tone="warn">外溢</span>' : ""}
                  ${item.abnormalCorrection === "是" ? '<span class="alert-signal-badge" data-tone="warn">异常订正</span>' : ""}
                </div>
                ${item.fillDate ? `<small class="alert-signal-verified">已核实：${escapeHtml(item.fillDate)} · ${escapeHtml(item.updatedBy || "—")}</small>` : ""}
              </div>
              <div class="alert-actions">
                <button class="btn btn-small" type="button" data-review-alert="${escapeHtml(item.id)}">${item.fillDate ? "查看核实" : "核实信号"}</button>
                <button class="btn btn-small" type="button" data-open-task="${escapeHtml(item.taskId)}">打开任务</button>
              </div>
            </article>`).join("") : '<div class="empty-line" style="padding:18px 14px;">当前筛选条件下没有活跃预警。</div>'}
        </div>
      </section>
      <p class="muted-note">预警为规则派生结果，用于提示办理优先级；核实信号只补充人工判断、调查和响应记录，不改变原始任务评分和审核结论。</p>
    `;
  }

  function openWarningSignalDialog(alert) {
    const task = taskById(alert.taskId);
    if (!task || !canUpdateWarningSignal()) {
      toast("当前角色不能核实预警信号");
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const options = (values, selected) => values.map((value) => `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(value)}</option>`).join("");
    const html = `
      <form class="warning-signal-form" id="warningSignalForm">
        <div class="warning-signal-summary">
          <strong>${escapeHtml(alert.signalNo)}</strong>
          <span>${escapeHtml(alert.title)}</span>
          <small>${escapeHtml(alert.taskId)} · ${escapeHtml(alert.category)} · 发出时间 ${escapeHtml(alert.signalIssuedAt)}</small>
        </div>
        <div class="warning-signal-grid">
          <label class="field"><span>预警地区</span><input name="region" value="${escapeHtml(alert.region)}"></label>
          <label class="field"><span>预警类型</span><select name="warningType">${options(WARNING_TYPE_OPTIONS, alert.warningType)}</select></label>
          <label class="field"><span>初步判断</span><select name="preliminaryJudgment">${options(WARNING_JUDGMENT_OPTIONS, alert.preliminaryJudgment)}</select></label>
          <label class="field"><span>填报日期</span><input name="fillDate" type="date" value="${escapeHtml(alert.fillDate || today)}"></label>
          <label class="field"><span>是否疑似</span><select name="suspected">${options(["否", "是"], alert.suspected)}</select></label>
          <label class="field"><span>是否外溢</span><select name="spillover">${options(["否", "是"], alert.spillover)}</select></label>
          <label class="field"><span>是否异常订正</span><select name="abnormalCorrection">${options(["否", "是"], alert.abnormalCorrection)}</select></label>
          <label class="field"><span>现场调查</span><select name="onSiteInvestigation">${options(WARNING_SITE_OPTIONS, alert.onSiteInvestigation)}</select></label>
          <label class="field"><span>响应情况</span><select name="responseStatus">${options(WARNING_RESPONSE_OPTIONS, alert.responseStatus)}</select></label>
          <label class="field full"><span>核实备注</span><textarea name="verifyNote" placeholder="核实经过、判断依据或后续安排">${escapeHtml(alert.verifyNote || "")}</textarea></label>
        </div>
        <p class="form-hint">初步判断为“排除”的信号不进入现场调查；保存后会写入任务数据并记录审计。</p>
      </form>`;
    showDialog("预警信号核实", html, "保存核实", null, () => {
      const form = $("#warningSignalForm");
      if (!form) return false;
      const data = new FormData(form);
      const record = {
        signalNo: alert.signalNo,
        region: String(data.get("region") || alert.region || "").trim(),
        warningType: String(data.get("warningType") || alert.warningType),
        signalIssuedAt: alert.signalIssuedAt,
        fillDate: String(data.get("fillDate") || today),
        preliminaryJudgment: String(data.get("preliminaryJudgment") || "待判断"),
        suspected: String(data.get("suspected") || "否"),
        spillover: String(data.get("spillover") || "否"),
        abnormalCorrection: String(data.get("abnormalCorrection") || "否"),
        onSiteInvestigation: String(data.get("onSiteInvestigation") || "未开展"),
        responseStatus: String(data.get("responseStatus") || "待响应"),
        verifyNote: String(data.get("verifyNote") || "").trim(),
        updatedAt: nowLabel(),
        updatedBy: currentRole().name,
      };
      if (record.preliminaryJudgment === "排除") record.onSiteInvestigation = "未开展";
      task.warningSignals = {
        ...(task.warningSignals && typeof task.warningSignals === "object" ? task.warningSignals : {}),
        [alert.id]: record,
      };
      void persistTask(task);
      render();
      toast("预警信号核实已保存");
      return true;
    });
  }

  function loadPopulationBase() {
    try {
      const saved = JSON.parse(localStorage.getItem("epidemic-chain-population-base") || "null");
      if (saved && typeof saved === "object") return { ...DEFAULT_POPULATION_BASE, ...saved };
    } catch (error) {
      // file:// or storage restrictions fall back to the documented demo denominators.
    }
    return { ...DEFAULT_POPULATION_BASE };
  }

  function savePopulationBase() {
    try {
      localStorage.setItem("epidemic-chain-population-base", JSON.stringify(state.populationBase));
    } catch (error) {
      // keep working in memory when storage is disabled.
    }
  }

  function loadAlertSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("epidemic-chain-alert-settings") || "null");
      if (saved && typeof saved === "object") return { ...DEFAULT_ALERT_SETTINGS, ...saved };
    } catch (error) {
      // fall back to defaults.
    }
    return { ...DEFAULT_ALERT_SETTINGS };
  }

  function saveAlertSettings() {
    try {
      localStorage.setItem("epidemic-chain-alert-settings", JSON.stringify(state.alertSettings));
    } catch (error) {
      // keep working in memory when storage is disabled.
    }
  }

  function openAlertSettingsDialog() {
    if (!hasGlobalTaskView()) {
      toast("只有系统管理员和数据管理员可以修改预警规则参数");
      return;
    }
    const settings = state.alertSettings || DEFAULT_ALERT_SETTINGS;
    const toggle = (name, label, hint, checked) => `
      <label class="alert-setting-row">
        <input type="checkbox" name="${name}"${checked ? " checked" : ""}>
        <span><b>${escapeHtml(label)}</b><small>${escapeHtml(hint)}</small></span>
      </label>`;
    const html = `
      <form class="alert-settings-form" id="alertSettingsForm">
        <p class="alert-settings-lede">这里只调整系统内任务风险预警的规则开关和阈值，不接入外部实时模型。</p>
        ${toggle("missingLab", "缺少实验室证据", "当任务 evidence_refs 没有 LAB 记录时提示", settings.missingLab !== false)}
        ${toggle("overdue", "超期未闭环", "超过指定天数仍未闭环时提示", settings.overdue !== false)}
        ${toggle("needMoreInfo", "待补充任务", "任务状态为“待补充”时提示", settings.needMoreInfo !== false)}
        ${toggle("initialApproved", "待终审任务", "初审通过等待终审时提示", settings.initialApproved !== false)}
        <label class="field"><span>超期阈值（天）</span><input name="overdueDays" type="number" min="0" max="30" value="${escapeHtml(String(settings.overdueDays ?? 1))}"></label>
      </form>`;
    showDialog("预警规则参数", html, "保存参数", null, () => {
      const form = $("#alertSettingsForm");
      if (!form) return false;
      const days = Math.max(0, Math.min(30, Number(form.querySelector('[name="overdueDays"]')?.value) || 0));
      state.alertSettings = {
        missingLab: Boolean(form.querySelector('[name="missingLab"]')?.checked),
        overdue: Boolean(form.querySelector('[name="overdue"]')?.checked),
        overdueDays: days,
        needMoreInfo: Boolean(form.querySelector('[name="needMoreInfo"]')?.checked),
        initialApproved: Boolean(form.querySelector('[name="initialApproved"]')?.checked),
      };
      saveAlertSettings();
      void appendClientAudit("ALERT_RULE_SETTINGS_UPDATE", "SETTING", "ALERT_SETTINGS", state.alertSettings, "TASK");
      render();
      toast("预警规则参数已保存");
      return true;
    });
  }

  function graphScopedTasks(scope = "all") {
    return visibleTasks().filter((task) => {
      if (scope === "high") return task.riskLevel === "HIGH";
      if (scope === "pending") return !["CONFIRMED", "REJECTED", "MERGED"].includes(task.status) && !task.taskCompleted;
      if (scope === "confirmed") return task.status === "CONFIRMED";
      return true;
    });
  }

  function buildChainGraph(scope = "all") {
    const tasks = graphScopedTasks(scope);
    const nodeMap = new Map();
    const edges = [];
    const ensureNode = (caseNo, personCode, task) => {
      let node = nodeMap.get(caseNo);
      if (!node) {
        node = { id: caseNo, caseNo, personCodes: new Set(), taskIds: new Set(), riskLevel: "GENERAL", confirmed: false };
        nodeMap.set(caseNo, node);
      }
      if (personCode) node.personCodes.add(personCode);
      node.taskIds.add(task.id);
      if (task.riskLevel === "HIGH") node.riskLevel = "HIGH";
      if (task.status === "CONFIRMED") node.confirmed = true;
      return node;
    };
    tasks.forEach((task) => {
      ensureNode(task.sourceCase, taskSourcePerson(task), task);
      ensureNode(task.targetCase, taskTargetPerson(task), task);
      edges.push({ taskId: task.id, from: task.sourceCase, to: task.targetCase, task });
    });
    const levels = new Map([...nodeMap.keys()].map((key) => [key, 0]));
    const indegree = new Map([...nodeMap.keys()].map((key) => [key, 0]));
    const adjacency = new Map([...nodeMap.keys()].map((key) => [key, []]));
    edges.forEach((edge) => {
      if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) return;
      adjacency.get(edge.from).push(edge.to);
      indegree.set(edge.to, indegree.get(edge.to) + 1);
    });
    const queue = [...nodeMap.keys()].filter((key) => indegree.get(key) === 0);
    while (queue.length) {
      const key = queue.shift();
      for (const next of adjacency.get(key)) {
        levels.set(next, Math.max(levels.get(next) || 0, (levels.get(key) || 0) + 1));
        indegree.set(next, indegree.get(next) - 1);
        if (indegree.get(next) === 0) queue.push(next);
      }
    }
    const nodes = [...nodeMap.values()].map((node) => ({
      ...node, personCodes: [...node.personCodes], taskIds: [...node.taskIds], level: levels.get(node.id) || 0,
    }));
    const byLevel = new Map();
    nodes.forEach((node) => {
      if (!byLevel.has(node.level)) byLevel.set(node.level, []);
      byLevel.get(node.level).push(node);
    });
    const gapX = 270;
    const gapY = 112;
    const nodeWidth = 216;
    const nodeHeight = 66;
    const pad = 42;
    const maxLevel = Math.max(0, ...nodes.map((node) => node.level));
    const maxPerLevel = Math.max(1, ...[...byLevel.values()].map((group) => group.length));
    const width = Math.max(920, pad * 2 + (maxLevel + 1) * gapX + nodeWidth);
    const height = Math.max(450, 64 + maxPerLevel * gapY);
    const positions = new Map();
    byLevel.forEach((group, level) => {
      group.sort((a, b) => a.id.localeCompare(b.id)).forEach((node, index) => {
        positions.set(node.id, { x: pad + level * gapX, y: 48 + index * gapY });
      });
    });
    const edgeGeometry = edges.map((edge) => {
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      const y1 = from ? from.y + nodeHeight / 2 : 0;
      const y2 = to ? to.y + nodeHeight / 2 : 0;
      return {
        ...edge,
        path: from && to ? `M ${from.x + nodeWidth} ${y1} C ${from.x + nodeWidth + 68} ${y1}, ${to.x - 68} ${y2}, ${to.x} ${y2}` : "",
      };
    });
    return { tasks, nodes, edges: edgeGeometry, positions, width, height, nodeWidth, nodeHeight };
  }

  function chainEdgeColor(task) {
    if (task.status === "CONFIRMED") return "#55c6a5";
    if (task.riskLevel === "HIGH") return "#ff997d";
    return "#68c4e8";
  }

  function renderChainGraphPanel(currentTask) {
    const allowed = ["all", "pending", "high", "confirmed"];
    const scope = allowed.includes(state.graphScope) ? state.graphScope : "all";
    state.graphScope = scope;
    const graph = buildChainGraph(scope);
    const scopeButtons = [["all", "全部任务"], ["pending", "未闭环"], ["high", "高风险"], ["confirmed", "已确认"]]
      .map(([value, label]) => `<button class="graph-scope-button ${scope === value ? "active" : ""}" type="button" data-graph-scope="${value}">${label}</button>`).join("");
    if (graph.nodes.length === 0) {
      return `<div class="subpage chain-graph-page"><div class="subpage-heading"><h2>传播链全图</h2><p>当前筛选条件下没有传播链节点。</p></div><div class="graph-scope-row">${scopeButtons}</div><div class="empty-line" style="padding:28px 0;">暂无传播链关系。</div></div>`;
    }
    const nodeHtml = graph.nodes.map((node) => {
      const point = graph.positions.get(node.id);
      const classes = ["chain-graph-node", node.riskLevel === "HIGH" ? "high" : "", node.confirmed ? "confirmed" : "",
        node.taskIds.includes(currentTask.id) ? "current" : ""].filter(Boolean).join(" ");
      const taskId = node.taskIds.includes(currentTask.id) ? currentTask.id : node.taskIds[0];
      return `<button class="${classes}" type="button" data-open-task="${escapeHtml(taskId)}" style="left:${point.x}px;top:${point.y}px;width:${graph.nodeWidth}px;height:${graph.nodeHeight}px" title="点击打开相关任务">
        <span class="graph-node-case">${escapeHtml(node.caseNo)}</span>
        <span class="graph-node-person">${escapeHtml(node.personCodes.join(" / "))}</span>
        <span class="graph-node-meta">第 ${node.level + 1} 层 · ${node.taskIds.length} 条链路${node.confirmed ? " · 已确认" : ""}</span>
      </button>`;
    }).join("");
    const edgeHtml = graph.edges.map((edge) => `<path d="${edge.path}" fill="none" stroke="${chainEdgeColor(edge.task)}" stroke-width="2.5" marker-end="url(#chainGraphArrow)"><title>${escapeHtml(edge.task.id)} · ${escapeHtml(edge.task.riskLabel)} · ${escapeHtml(STATUS_META[edge.task.status]?.label || edge.task.status)}</title></path>`).join("");
    const edgeList = graph.edges.map((edge) => `
      <button class="chain-edge-item ${edge.task.status === "CONFIRMED" ? "confirmed" : edge.task.riskLevel === "HIGH" ? "high" : ""}" type="button" data-open-task="${escapeHtml(edge.task.id)}">
        <span class="chain-edge-cases">${escapeHtml(edge.from)} <b>→</b> ${escapeHtml(edge.to)}</span>
        <span class="chain-edge-meta">${escapeHtml(edge.task.diseaseName)} · ${escapeHtml(edge.task.riskLabel)} · ${escapeHtml(STATUS_META[edge.task.status]?.label || edge.task.status)}</span>
      </button>`).join("");
    const highCount = graph.edges.filter((edge) => edge.task.riskLevel === "HIGH").length;
    const confirmedCount = graph.edges.filter((edge) => edge.task.status === "CONFIRMED").length;
    return `
      <div class="subpage chain-graph-page">
        <div class="subpage-heading chain-graph-heading">
          <div><h2>传播链全图</h2><p>汇总当前角色可见任务中的病例节点和有向传播关系；点击节点或关系行可以打开对应任务。</p></div>
          <span class="chain-graph-kind">可见任务范围</span>
        </div>
        <div class="graph-scope-row" role="tablist" aria-label="传播链全图筛选">${scopeButtons}</div>
        <div class="chain-graph-metrics">
          <span><b>${graph.nodes.length}</b> 个病例节点</span>
          <span><b>${graph.edges.length}</b> 条传播关系</span>
          <span><b>${highCount}</b> 条高风险</span>
          <span><b>${confirmedCount}</b> 条已确认</span>
        </div>
        <div class="chain-graph-scroll">
          <div class="chain-graph-canvas" style="width:${graph.width}px;height:${graph.height}px">
            <svg class="chain-graph-lines" width="${graph.width}" height="${graph.height}" viewBox="0 0 ${graph.width} ${graph.height}" aria-hidden="true">
              <defs><marker id="chainGraphArrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#9eb7c8"></path></marker></defs>
              ${edgeHtml}
            </svg>
            ${nodeHtml}
          </div>
        </div>
        <div class="chain-graph-legend">
          <span><i class="graph-dot high"></i>高风险 / 未确认</span>
          <span><i class="graph-dot confirmed"></i>已确认</span>
          <span><i class="graph-dot normal"></i>普通候选链</span>
          <span><i class="graph-dot current"></i>当前任务相关节点</span>
        </div>
        <div class="chain-edge-list">${edgeList}</div>
      </div>`;
  }

  function dashboardBarRows(items, total) {
    const max = Math.max(1, ...items.map((item) => item.value));
    return items.map((item) => {
      const width = Math.max(4, Math.round(item.value / max * 100));
      return `<div class="dash-bar-row"><span>${escapeHtml(item.label)}</span><div class="dash-bar-track"><i data-bar-width="${width}" style="width:${width}%"></i></div><b data-count-to="${item.value}">${item.value}</b></div>`;
    }).join("");
  }

  function buildCaseProfileGroups(cases) {
    const definitions = [
      { label: "病例分类", getter: (item) => item.caseType },
      { label: "诊断状态", getter: (item) => item.diagnosisStatus },
      { label: "现住址类型", getter: (item) => item.addressType },
      { label: "人群分类", getter: (item) => item.populationCategory },
      { label: "年龄组", getter: (item) => caseAgeGroupOf(item) },
    ];
    return definitions.map((definition) => {
      const counts = new Map();
      cases.forEach((item) => {
        const label = definition.getter(item) || "未分类";
        counts.set(label, (counts.get(label) || 0) + 1);
      });
      const rows = [...counts.entries()]
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "zh-CN"))
        .slice(0, 4);
      const max = Math.max(1, ...rows.map((row) => row.value));
      return {
        label: definition.label,
        rows: rows.map((row) => ({ ...row, width: Math.max(8, Math.round(row.value / max * 100)) })),
      };
    });
  }

  function renderEpidemicDashboard(currentTask) {
    const tasks = visibleTasks();
    const alerts = buildAlerts();
    const caseItems = visibleCaseItems();
    const caseProfileGroups = caseItems.length ? buildCaseProfileGroups(caseItems) : [];
    if (tasks.length === 0) {
      return `<div class="subpage dashboard-page"><div class="dashboard-empty"><span>EPIDEMIC SITUATION</span><h2>疫情大屏</h2><p>当前角色没有可见任务。</p></div></div>`;
    }
    const totalCases = tasks.reduce((sum, task) => sum + (Number(task.caseCount) || 0), 0);
    const confirmed = tasks.filter((task) => task.status === "CONFIRMED").length;
    const pending = tasks.filter((task) => ["PENDING_REVIEW", "NEED_MORE_INFO", "INITIAL_APPROVED"].includes(task.status)).length;
    const highRisk = tasks.filter((task) => task.riskLevel === "HIGH").length;
    const completed = tasks.filter((task) => task.taskCompleted).length;
    const avgScore = Math.round(tasks.reduce((sum, task) => sum + (Number(task.score) || 0), 0) / tasks.length);
    const diseaseMap = new Map();
    const venueMap = new Map();
    const dateMap = new Map();
    tasks.forEach((task) => {
      diseaseMap.set(task.diseaseName, (diseaseMap.get(task.diseaseName) || 0) + 1);
      const venue = venueMap.get(task.venueName) || { value: 0, cases: 0, type: venueDetails(task).type };
      venue.value += 1;
      venue.cases += Number(task.caseCount) || 0;
      venueMap.set(task.venueName, venue);
      dateMap.set(task.date, (dateMap.get(task.date) || 0) + 1);
    });
    const diseaseItems = [...diseaseMap.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
    const venueItems = [...venueMap.entries()].map(([label, info]) => ({ label, ...info })).sort((a, b) => b.cases - a.cases).slice(0, 6);
    const dateItems = [...dateMap.entries()].sort(([a], [b]) => a.localeCompare(b));
    const maxDate = Math.max(1, ...dateItems.map(([, value]) => value));
    const statusOrder = ["PENDING_REVIEW", "NEED_MORE_INFO", "INITIAL_APPROVED", "CONFIRMED", "REJECTED", "MERGED"];
    const statusItems = statusOrder.map((code) => ({ code, label: STATUS_META[code]?.label || code, value: tasks.filter((task) => task.status === code).length })).filter((item) => item.value > 0);
    const statusMax = Math.max(1, ...statusItems.map((item) => item.value));
    const alertList = alerts.slice(0, 5);
    const completionPercent = Math.round(completed / tasks.length * 100);
    const candidateReady = tasks.filter((task) => task.candidateNo || task.lastInference).length;
    const reviewed = tasks.filter((task) => ["INITIAL_APPROVED", "CONFIRMED"].includes(task.status)).length;
    const flowSteps = [
      { label: "材料上传", value: tasks.length, hint: "可见任务" },
      { label: "研判输出", value: candidateReady, hint: "已有候选链" },
      { label: "审核推进", value: reviewed, hint: "已过初审" },
      { label: "确认进处置", value: confirmed, hint: "已确认传播链" },
      { label: "任务闭环", value: completed, hint: "已完成" },
    ];
    const kpi = (label, value, hint, tone = "", countValue = value, suffix = "") => `<div class="dash-kpi ${tone}"><span>${label}</span><strong data-count-to="${countValue}" data-count-suffix="${suffix}">${countValue}${suffix}</strong><small>${hint}</small></div>`;
    return `
      <div class="subpage dashboard-page" data-dashboard-pulse="${state.dashboardPulse}">
        <div class="dashboard-hero">
          <div><span class="dashboard-kicker">EPIDEMIC SITUATION · COMMAND VIEW</span><h2>疫情态势大屏</h2><p>当前角色可见任务 · 传播链研判全链路态势</p></div>
          <div class="dashboard-live-group">
            <button class="dashboard-refresh" type="button" data-dashboard-refresh title="重新播放当前快照的数据流动">刷新数据流</button>
            <span class="dashboard-live"><i></i>当前快照 · 任务 ${tasks.length} 条</span>
          </div>
        </div>
        <section class="dash-flow-panel" aria-label="当前任务数据流">
          <div class="dash-flow-head">
            <div><h3>数据流动视图</h3><span>当前可见任务从材料上传到任务闭环的处理流转</span></div>
            <small>可视化动效基于当前任务快照，不表示外部实时数据${state.dashboardPulse ? ` · 已刷新 ${state.dashboardPulse} 次` : ""}</small>
          </div>
          <div class="dash-flow-track">
            <span class="dash-flow-line" aria-hidden="true"><i></i></span>
            <span class="dash-flow-packet p1" aria-hidden="true"></span>
            <span class="dash-flow-packet p2" aria-hidden="true"></span>
            <span class="dash-flow-packet p3" aria-hidden="true"></span>
            <div class="dash-flow-steps">
              ${flowSteps.map((step, index) => `<div class="dash-flow-step"><span class="dash-flow-index">0${index + 1}</span><strong>${escapeHtml(step.label)}</strong><b data-flow-value="${step.value}" data-count-to="${step.value}">${step.value}</b><small>${escapeHtml(step.hint)}</small></div>`).join("")}
            </div>
          </div>
        </section>
        <div class="dashboard-kpis">
          ${kpi("任务总数", tasks.length, "当前可见")}
          ${kpi("报告病例", totalCases, "任务病例数合计")}
          ${kpi("待审核任务", pending, "待初审 / 待补充 / 待终审", "amber")}
          ${kpi("已确认传播链", confirmed, "终审通过并确认", "green")}
          ${kpi("高风险任务", highRisk, "风险等级 HIGH", "red")}
          ${kpi("活跃预警", alerts.length, "规则派生，可进入预警中心", "amber")}
          ${kpi("平均风险分", avgScore, "当前任务平均分")}
          ${kpi("工作台完成率", `${completionPercent}%`, `${completed} / ${tasks.length} 已完成`, "green", completionPercent, "%")}
        </div>
        <div class="dashboard-main">
          <section class="dash-card dash-wide">
            <div class="dash-card-head"><h3>任务日期分布</h3><span>${dateItems.length} 个日期</span></div>
            <div class="dash-date-chart">
              ${dateItems.map(([date, value]) => {
                const height = Math.max(8, Math.round(value / maxDate * 105));
                return `<div class="dash-date-col"><span data-count-to="${value}">${value}</span><i data-bar-height="${height}" style="height:${height}px"></i><small>${escapeHtml(date.slice(5))}</small></div>`;
              }).join("")}
            </div>
          </section>
          <section class="dash-card">
            <div class="dash-card-head"><h3>病种分布</h3><span>任务数</span></div>
            <div class="dash-bars">${dashboardBarRows(diseaseItems, tasks.length)}</div>
          </section>
          <section class="dash-card">
            <div class="dash-card-head"><h3>审核状态</h3><span>任务数</span></div>
            <div class="dash-bars">${statusItems.map((item) => {
              const width = Math.max(4, Math.round(item.value / statusMax * 100));
              return `<div class="dash-bar-row"><span>${escapeHtml(item.label)}</span><div class="dash-bar-track"><i data-bar-width="${width}" style="width:${width}%"></i></div><b data-count-to="${item.value}">${item.value}</b></div>`;
            }).join("")}</div>
          </section>
          <section class="dash-card dash-wide">
            <div class="dash-card-head"><h3>重点场所</h3><span>病例数</span></div>
            <div class="dash-venue-list">${venueItems.map((item) => `<div><span><b>${escapeHtml(item.label)}</b><small>${escapeHtml(item.type)} · ${item.value} 个任务</small></span><strong data-count-to="${item.cases}">${item.cases}</strong></div>`).join("")}</div>
          </section>
          <section class="dash-card dash-wide">
            <div class="dash-card-head"><h3>活跃预警</h3><span>最多显示 5 条</span></div>
            <div class="dash-alert-list">${alertList.length ? alertList.map((item) => `<button type="button" data-open-task="${escapeHtml(item.taskId)}"><span class="dash-alert-level ${item.severity}">${escapeHtml(ALERT_LEVEL_META[item.severity]?.label || item.severity)}</span><span><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.taskId)} · ${escapeHtml(item.category)}</small></span></button>`).join("") : '<div class="dashboard-empty-line">暂无活跃预警</div>'}</div>
          </section>
          ${caseProfileGroups.length ? `
            <section class="dash-card dash-wide dash-profile-card">
              <div class="dash-card-head"><h3>病例画像</h3><span>当前可见病例明细 ${caseItems.length} 条</span></div>
              <div class="dash-profile-grid">
                ${caseProfileGroups.map((group) => `
                  <div class="dash-profile-group">
                    <h4>${escapeHtml(group.label)}</h4>
                    <div class="dash-profile-rows">
                      ${group.rows.map((row) => `<div class="dash-profile-row"><span>${escapeHtml(row.label)}</span><div class="dash-profile-track"><i data-bar-width="${row.width}" style="width:${row.width}%"></i></div><b data-count-to="${row.value}">${row.value}</b></div>`).join("")}
                    </div>
                  </div>`).join("")}
              </div>
            </section>` : ""}
        </div>
        <p class="dashboard-note">数据仅统计当前登录角色可见任务；数字和流动视图来自同一任务快照。疫情大屏为分析展示，不替代正式传染病报告、网络直报或人工审核结论。</p>
      </div>`;
  }

  function clearDashboardMotion() {
    if (dashboardMotionTimer) {
      clearTimeout(dashboardMotionTimer);
      dashboardMotionTimer = null;
    }
    if (dashboardMotionFrame) {
      cancelAnimationFrame(dashboardMotionFrame);
      dashboardMotionFrame = null;
    }
    dashboardMotionAnimations.forEach((animation) => {
      try { animation.cancel(); } catch (error) { /* animation already finished */ }
    });
    dashboardMotionAnimations = [];
  }

  function initDashboardMotion() {
    clearDashboardMotion();
    const root = $(".dashboard-page");
    if (!root) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const counters = $$("[data-count-to]", root).map((element, index) => ({
      element,
      target: Number(element.dataset.countTo) || 0,
      suffix: element.dataset.countSuffix || "",
      delay: index * 35,
    }));
    const widthBars = $$("[data-bar-width]", root);
    const heightBars = $$("[data-bar-height]", root);
    counters.forEach((item) => {
      item.element.textContent = `0${item.suffix}`;
    });
    root.classList.add("dashboard-energized");
    const animateBar = (element, finalValue, property) => {
      element.style[property] = finalValue;
      if (typeof element.animate !== "function") return;
      const animation = element.animate(
        [{ [property]: property === "width" ? "0%" : "0px" }, { [property]: finalValue }],
        {
          duration: 1500,
          delay: 120 + (Number(element.dataset.barOrder) || 0) * 45,
          easing: "cubic-bezier(0.22, 0.61, 0.36, 1)",
          fill: "both",
        },
      );
      dashboardMotionAnimations.push(animation);
    };
    widthBars.forEach((element, index) => {
      element.dataset.barOrder = String(index);
      animateBar(element, `${element.dataset.barWidth}%`, "width");
    });
    heightBars.forEach((element, index) => {
      element.dataset.barOrder = String(index);
      animateBar(element, `${element.dataset.barHeight}px`, "height");
    });
    dashboardMotionTimer = setTimeout(() => {
      dashboardMotionTimer = null;
      const startedAt = performance.now();
      const tick = (now) => {
        let running = false;
        counters.forEach((item) => {
          const progress = Math.min(1, Math.max(0, (now - startedAt - item.delay) / 1400));
          const eased = 1 - Math.pow(1 - progress, 3);
          item.element.textContent = `${Math.round(item.target * eased)}${item.suffix}`;
          if (progress < 1) running = true;
        });
        dashboardMotionFrame = running ? requestAnimationFrame(tick) : null;
      };
      dashboardMotionFrame = requestAnimationFrame(tick);
    }, 120);
  }

  const CONTACT_FOLLOW_UP_STATUSES = ["待判定", "待采样", "采样中", "健康监测", "已解除", "失访"];
  const SAMPLE_FLOW_STATUSES = ["已采样", "已送检", "实验室接收", "检测中", "已出结果", "已复核"];

  function ensureContactFollowUps(task) {
    const saved = new Map((Array.isArray(task.contactFollowUps) ? task.contactFollowUps : []).map((item) => [item.contactNo, item]));
    return evidenceFrames(task).contacts.rows.map(([contactNo, caseNo, personCode, relation, exposureStart, exposureEnd, venueCode, contactMode, durationMinutes, maskStatus]) => {
      const old = saved.get(contactNo) || {};
      return {
        contactNo, caseNo, personCode, relation, exposureStart, exposureEnd, venueCode,
        contactMode, durationMinutes, maskStatus,
        status: old.status || "待判定",
        nextFollowUpAt: old.nextFollowUpAt || "",
        notes: old.notes || "",
        lastFollowUpAt: old.lastFollowUpAt || "",
        updatedBy: old.updatedBy || "",
      };
    });
  }

  function ensureSampleTracking(task) {
    const saved = new Map((Array.isArray(task.sampleTracking) ? task.sampleTracking : []).map((item) => [item.sampleNo, item]));
    return evidenceFrames(task).labs.rows.map(([sampleNo, personCode, venueCode, sampleType, sampleTime, result, ctValue]) => {
      const old = saved.get(sampleNo) || {};
      return {
        sampleNo, personCode, venueCode, sampleType, sampleTime, result, ctValue,
        status: old.status || (result ? "已出结果" : "检测中"),
        updatedAt: old.updatedAt || "",
        updatedBy: old.updatedBy || "",
      };
    });
  }

  function canUpdateDisposition() {
    return canReview() || hasPerm("data:import") || hasGlobalTaskView();
  }

  function isDispositionFinished(task) {
    return Boolean(task && (task.dispositionCompletedAt || task.taskCompleted === true));
  }

  function completeDisposition() {
    const task = currentTask();
    if (!task) return;
    if (!canUpdateDisposition()) {
      toast("当前角色不能结束流调处置");
      return;
    }
    if (task.status !== "CONFIRMED") {
      toast("终审通过后才能结束流调处置");
      return;
    }
    if (isDispositionFinished(task)) {
      toast("流调处置已经结束");
      return;
    }
    showDialog(
      "结束流调处置",
      `<p>任务：<code>${escapeHtml(task.id)}</code> · ${escapeHtml(task.title)}</p>
       <p>将结束当前任务的流调处置阶段，任务链进入“任务闭环”。</p>
       <p>结束后由管理员确认任务闭环；已保存的随访、样本流转和协作记录都会保留。</p>`,
      "确认结束",
      null,
      () => {
        const time = nowLabel();
        task.dispositionCompletedAt = time;
        task.dispositionCompletedBy = currentRole().name;
        task.dispositionCompletedByRole = state.role;
        state.pushFeedback = {
          taskId: task.id,
          time,
          message: "流调处置已结束，等待管理员确认任务闭环",
        };
        void persistTask(task);
        renderWorkspaceDialog();
        toast("流调处置已结束");
        return true;
      },
    );
  }

  function dispositionClosureBar(task) {
    if (task.status !== "CONFIRMED") {
      if (["REJECTED", "MERGED"].includes(task.status)) {
        return '<div class="disposition-closure-bar" data-tone="muted"><span>流程已终止，不进入流调处置。</span></div>';
      }
      return '<div class="disposition-closure-bar" data-tone="wait"><span>当前尚未终审确认；终审通过并写入正式传播链后，才能进入并结束流调处置。</span></div>';
    }
    if (task.taskCompleted) {
      return `<div class="disposition-closure-bar" data-tone="done"><span><b>✓ 流调处置已结束，任务已闭环</b>${escapeHtml(task.completedBy || "数据管理员")} · ${escapeHtml(task.completedAt || "")}</span></div>`;
    }
    if (task.dispositionCompletedAt) {
      return `<div class="disposition-closure-bar" data-tone="done">
        <span><b>✓ 流调处置已结束</b>${escapeHtml(task.dispositionCompletedBy || "")} · ${escapeHtml(task.dispositionCompletedAt)} · 等待管理员确认任务闭环</span>
        ${canConfirmTaskClosure() ? '<button class="btn btn-small btn-primary" type="button" data-toggle-task-complete>确认任务闭环</button>' : ""}
      </div>`;
    }
    if (!canUpdateDisposition()) {
      return '<div class="disposition-closure-bar" data-tone="wait"><span>当前角色只读查看，等待有权限的处置人员结束流调处置。</span></div>';
    }
    return `<div class="disposition-closure-bar" data-tone="active">
      <span><b>流调处置进行中</b>完成随访、样本流转和协作记录后，点击右侧按钮结束本阶段。</span>
      <button class="btn btn-small btn-primary" type="button" data-complete-disposition>结束流调处置</button>
    </div>`;
  }

  function dispositionOptionList(options, selected) {
    return options.map((option) => `<option value="${escapeHtml(option)}"${option === selected ? " selected" : ""}>${escapeHtml(option)}</option>`).join("");
  }

  function renderDispositionPanel(task) {
    const contacts = ensureContactFollowUps(task);
    const samples = ensureSampleTracking(task);
    const logs = Array.isArray(task.collaborationLogs) ? task.collaborationLogs : [];
    const editable = canUpdateDisposition();
    const activeContacts = contacts.filter((item) => !["已解除", "失访"].includes(item.status)).length;
    const monitoring = contacts.filter((item) => item.status === "健康监测").length;
    const released = contacts.filter((item) => item.status === "已解除").length;
    const resultReady = samples.filter((item) => ["已出结果", "已复核"].includes(item.status)).length;
    const sampleReviewed = samples.filter((item) => item.status === "已复核").length;
    return `
      <div class="subpage disposition-page">
        <div class="subpage-heading disposition-heading">
          <div>
            <h2>流调处置闭环</h2>
            <p>密接随访、采样检测流转和跨机构协同记录；更新会写入当前任务 JSON，其他登录账号刷新后可见。</p>
          </div>
          <span class="disposition-kind">${editable ? "可更新处置" : "只读"}</span>
        </div>
        ${dispositionClosureBar(task)}
        ${renderTaskChainPanel(task)}
        <div class="disposition-kpis">
          <div><span>密接总数</span><strong>${contacts.length}</strong></div>
          <div><span>未解除</span><strong>${activeContacts}</strong></div>
          <div><span>健康监测中</span><strong>${monitoring}</strong></div>
          <div><span>已解除</span><strong>${released}</strong></div>
          <div><span>样本总数</span><strong>${samples.length}</strong></div>
          <div><span>已出结果 / 已复核</span><strong>${resultReady} / ${sampleReviewed}</strong></div>
        </div>
        <section class="disposition-section">
          <div class="disposition-section-head"><h3>密接人员随访</h3><span>状态流转：待判定 → 待采样 → 采样中 → 健康监测 → 已解除</span></div>
          ${contacts.length ? `<div class="contact-follow-list">${contacts.map((item) => `
            <article class="contact-follow-row" data-contact-row="${escapeHtml(item.contactNo)}">
              <div class="disposition-person">
                <strong>${escapeHtml(item.personCode)}</strong>
                <code>${escapeHtml(item.contactNo)}</code>
                <small>${escapeHtml(item.relation)} · ${escapeHtml(item.contactMode)} · ${escapeHtml(item.durationMinutes)} 分钟 · 口罩 ${escapeHtml(item.maskStatus)}</small>
                <small>${escapeHtml(item.exposureStart)} → ${escapeHtml(item.exposureEnd)} · 场所 ${escapeHtml(item.venueCode)}</small>
              </div>
              <label class="disposition-field"><span>随访状态</span><select data-contact-status ${editable ? "" : "disabled"}>${dispositionOptionList(CONTACT_FOLLOW_UP_STATUSES, item.status)}</select></label>
              <label class="disposition-field"><span>下次随访</span><input type="date" data-contact-next value="${escapeHtml(item.nextFollowUpAt)}" ${editable ? "" : "disabled"}></label>
              <label class="disposition-field disposition-notes"><span>随访备注</span><input type="text" data-contact-notes placeholder="采样结果、健康状况、失访原因等" value="${escapeHtml(item.notes)}" ${editable ? "" : "disabled"}></label>
              ${editable ? `<button class="btn btn-small" type="button" data-save-contact>保存随访</button>` : ""}
              <small class="disposition-updated">${item.lastFollowUpAt ? `上次更新：${escapeHtml(item.lastFollowUpAt)} · ${escapeHtml(item.updatedBy)}` : "尚未更新随访状态"}</small>
            </article>`).join("")}</div>` : '<div class="empty-line" style="padding:14px 0;">当前任务没有密接人员记录。</div>'}
        </section>
        <section class="disposition-section">
          <div class="disposition-section-head"><h3>实验室样本流程</h3><span>已采样 → 已送检 → 实验室接收 → 检测中 → 已出结果 → 已复核</span></div>
          ${samples.length ? `<div class="sample-tracking-list">${samples.map((item) => `
            <article class="sample-tracking-row" data-sample-row="${escapeHtml(item.sampleNo)}">
              <div class="disposition-person">
                <strong>${escapeHtml(item.sampleNo)}</strong>
                <code>${escapeHtml(item.personCode)}</code>
                <small>${escapeHtml(item.sampleType)} · 采样 ${escapeHtml(item.sampleTime)}</small>
                <small>${escapeHtml(item.result)} · Ct ${escapeHtml(String(item.ctValue ?? "—"))} · ${escapeHtml(item.venueCode)}</small>
              </div>
              <label class="disposition-field"><span>检测流转</span><select data-sample-status ${editable ? "" : "disabled"}>${dispositionOptionList(SAMPLE_FLOW_STATUSES, item.status)}</select></label>
              ${editable ? `<button class="btn btn-small" type="button" data-save-sample>保存样本状态</button>` : ""}
              <small class="disposition-updated">${item.updatedAt ? `上次更新：${escapeHtml(item.updatedAt)} · ${escapeHtml(item.updatedBy)}` : "尚未更新样本流转状态"}</small>
            </article>`).join("")}</div>` : '<div class="empty-line" style="padding:14px 0;">当前任务没有采样检测记录。</div>'}
        </section>
        <section class="disposition-section collaboration-section">
          <div class="disposition-section-head"><h3>多机构协作记录</h3><span>${logs.length} 条 · 任务内留痕</span></div>
          ${editable ? `<div class="collaboration-composer"><input type="text" data-collab-org placeholder="机构 / 部门，例如：区疾控中心、社区随访组" aria-label="协作机构"><textarea data-collab-text placeholder="协作请求、核查结果或反馈意见" aria-label="协作内容"></textarea><button class="btn btn-small" type="button" data-add-collaboration>添加协作记录</button></div>` : ""}
          <div class="collaboration-log-list">${logs.length ? logs.slice().reverse().map((item) => `
            <article class="collaboration-log"><div><strong>${escapeHtml(item.org)}</strong><span>${escapeHtml(item.author || item.role || "")}</span><time>${escapeHtml(item.at || "")}</time></div><p>${escapeHtml(item.text || "")}</p></article>`).join("") : '<div class="empty-line" style="padding:12px 0;">还没有跨机构协作记录。添加后会随任务 JSON 保存。</div>'}</div>
        </section>
        <p class="disposition-note">处置记录是业务协同留痕。预警和评分仍为规则/AI 辅助结果，进入正式结论前必须由有权限的人员审核。</p>
      </div>`;
  }

  function topNavItems() {
    return [
      { id: "home", label: "首页", visible: true },
      { id: "tasks", label: "任务", visible: hasPerm("query:read") },
      { id: "alerts", label: "预警", visible: hasPerm("query:read") && (hasGlobalTaskView() || visibleTasks().some((task) => task.assignedTo === state.role)) },
      { id: "query", label: "综合查询", visible: hasPerm("query:read") },
      { id: "stats", label: "统计分析", visible: hasPerm("query:read") },
      { id: "templates", label: "模板下载", visible: true },
      { id: "manage", label: manageLabel(), visible: canManage() },
      { id: "help", label: "帮助", visible: true },
    ];
  }

  function navigate(page) {
    if (!topNavItems().some((item) => item.id === page && item.visible)) return;
    state.page = page;
    if (!["tasks", "home"].includes(page)) {
      state.taskQuery = "";
      state.taskStatus = "all";
      state.taskSort = "updated_desc";
    }
    withViewTransition(() => {
      render();
      window.scrollTo(0, 0);
    });
  }

  function withViewTransition(update) {
    if (typeof document.startViewTransition === "function") {
      try {
        const transition = document.startViewTransition(update);
        transition.finished.catch(() => {});
        return;
      } catch (error) {
        // Fall through to a normal render on older Chromium builds.
      }
    }
    update();
  }

  function renderTopNav() {
    $("#topNav").innerHTML = topNavItems()
      .filter((item) => item.visible)
      .map((item) => `<button class="top-nav-button ${state.page === item.id ? "active" : ""}" type="button" data-nav="${item.id}">${escapeHtml(item.label)}</button>`)
      .join("");
  }

  function renderHeaderUser() {
    const role = currentRole();
    const displayName = state.accountUsername || role.username;
    $("#userName").textContent = displayName;
    $("#userRole").textContent = role.name;
    document.title = `流调传播链智能研判 · ${displayName}`;
  }

  function todoTasks() {
    if (!canReview()) return [];
    const tasks = visibleTasks();
    if (hasPerm("link:initial_review")) {
      return tasks.filter((task) => ["PENDING_REVIEW", "NEED_MORE_INFO"].includes(task.status));
    }
    return tasks.filter((task) => task.status === "INITIAL_APPROVED");
  }

  function taskTable(tasks) {
    if (tasks.length === 0) {
      return `<div class="empty-line" style="padding:16px 14px;">没有符合条件的任务。</div>`;
    }
    const showPushChain = hasGlobalTaskView();
    return `
      <table class="task-table">
        <thead>
          <tr><th>任务</th><th>状态 / 进度</th><th>病种</th><th>更新时间</th>${showPushChain ? "<th>推送链</th>" : ""}<th></th></tr>
        </thead>
        <tbody>
          ${tasks.map((task) => `
            <tr>
              <td><button class="task-title-button" type="button" data-open-task="${escapeHtml(task.id)}">${escapeHtml(task.title)}<span class="task-subline">${escapeHtml(task.id)}</span></button></td>
              <td class="task-status-cell">
                <div class="task-status-line">${statusLabel(task.status)} ${taskCompletionBadge(task, true)}</div>
                ${taskChainMiniHtml(task)}
              </td>
              <td>${escapeHtml(task.diseaseName)}</td>
              <td class="task-subline" style="margin-top:0;font-family:inherit;">${escapeHtml(task.updated)}</td>
              ${showPushChain ? `<td><span class="push-chain">${escapeHtml(pushChainText(task))}</span></td>` : ""}
              <td><button class="text-button" type="button" data-open-task="${escapeHtml(task.id)}">打开</button></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }

  function currentTaskSort() {
    return TASK_SORT_OPTIONS.some((option) => option.value === state.taskSort) ? state.taskSort : "updated_desc";
  }

  function currentTaskSortLabel() {
    return (TASK_SORT_OPTIONS.find((option) => option.value === currentTaskSort()) || TASK_SORT_OPTIONS[0]).label;
  }

  function taskSortSelectHtml() {
    const current = currentTaskSort();
    return `
      <label class="field">
        <span>排序</span>
        <select name="sort">
          ${TASK_SORT_OPTIONS.map((option) => `<option value="${option.value}"${current === option.value ? " selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
        </select>
      </label>`;
  }

  function taskUpdatedTime(task) {
    if (task.updatedAt) {
      const parsed = Date.parse(task.updatedAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    const updated = String(task.updated || "").trim();
    if (updated === "刚刚") return Date.now();
    const baseYear = Number(String(task.date || "").slice(0, 4)) || new Date().getFullYear();
    const match = updated.match(/(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);
    if (match) {
      return new Date(baseYear, Number(match[1]) - 1, Number(match[2]), Number(match[3]), Number(match[4])).getTime();
    }
    const dateOnly = Date.parse(`${task.date || ""}T00:00:00`);
    return Number.isFinite(dateOnly) ? dateOnly : 0;
  }

  function renderHome() {
    const tasks = visibleTasks();
    const filtered = filteredTasks();
    const activeFilters = Boolean(state.taskQuery.trim() || state.taskStatus !== "all"
      || (hasGlobalTaskView() && (state.taskDateFrom || state.taskDateTo)));
    const todos = todoTasks();
    const shortcuts = [{ nav: "tasks", label: "全部任务", meta: String(tasks.length) }];
    if (hasPerm("query:read")) shortcuts.push({ nav: "query", label: "综合查询", meta: "" });
    if (hasPerm("data:import")) shortcuts.push({ nav: "manage", label: "数据导入", meta: "", section: "data" });
    if (hasPerm("audit:read")) shortcuts.push({ nav: "manage", label: "审计日志", meta: "", section: "audit" });
    if (hasAnyPerm("user:manage", "permission:manage")) shortcuts.push({ nav: "manage", label: "用户与授权", meta: "", section: hasPerm("user:manage") ? "users" : "permissions" });
    shortcuts.push({ nav: "templates", label: "模板下载", meta: "" });
    shortcuts.push({ nav: "help", label: "使用帮助", meta: "" });
    return `
      <div class="page-heading">
        <div>
          <h1>最近任务</h1>
          <p>${hasGlobalTaskView() ? "可查看全部任务、按日期筛选并查看推送链。" : "只显示已经推送给你的任务。"}</p>
        </div>
        <div class="page-heading-actions">
          <button class="btn" type="button" data-nav="templates">模板下载</button>
          <button class="btn" type="button" data-nav="tasks">全部任务</button>
          <button class="btn btn-primary" type="button" data-demo-action="new-task">新建分析任务</button>
        </div>
      </div>
      <form class="filter-bar home-task-filter" data-form="task-filter">
        <label class="field grow">
          <span>搜索任务</span>
          <input name="query" type="search" placeholder="任务编号、标题、病种或候选链" value="${escapeHtml(state.taskQuery)}">
        </label>
        <label class="field">
          <span>状态</span>
          <select name="status">
            <option value="all"${state.taskStatus === "all" ? " selected" : ""}>全部</option>
            ${Object.entries(STATUS_META).map(([code, meta]) => `<option value="${code}"${state.taskStatus === code ? " selected" : ""}>${escapeHtml(meta.label)}</option>`).join("")}
          </select>
        </label>
        ${taskSortSelectHtml()}
        ${hasGlobalTaskView() ? `
          <label class="field"><span>开始日期</span><input name="dateFrom" type="date" value="${escapeHtml(state.taskDateFrom)}"></label>
          <label class="field"><span>结束日期</span><input name="dateTo" type="date" value="${escapeHtml(state.taskDateTo)}"></label>
        ` : ""}
        <button class="btn btn-primary" type="submit">筛选</button>
        <button class="btn" type="button" data-reset-task-filter>重置</button>
      </form>
      <div class="home-layout">
        <section class="section">
          <div class="section-header"><h2>${activeFilters ? "筛选结果" : (currentTaskSort() === "updated_desc" ? "最近任务" : "任务列表")}</h2><span>${activeFilters ? `命中 ${filtered.length} 条，显示前 ${Math.min(4, filtered.length)} 条 · ` : ""}${escapeHtml(currentTaskSortLabel())}</span></div>
          ${taskTable(filtered.slice(0, 4))}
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
              ${shortcuts.map((item) => `<button class="side-link" type="button" data-nav="${item.nav}"${item.section ? ` data-manage-target="${item.section}"` : ""}>${escapeHtml(item.label)}<small>${item.meta}</small></button>`).join("")}
            </div>
          </section>
        </aside>
      </div>
    `;
  }

  function filteredTasks() {
    const query = state.taskQuery.trim().toLowerCase();
    const tasks = visibleTasks().filter((task) => {
      const matchQuery = !query || `${task.id} ${task.title} ${task.diseaseName} ${task.candidateNo}`.toLowerCase().includes(query);
      const matchStatus = state.taskStatus === "all" || task.status === state.taskStatus;
      const matchFrom = !hasGlobalTaskView() || !state.taskDateFrom || task.date >= state.taskDateFrom;
      const matchTo = !hasGlobalTaskView() || !state.taskDateTo || task.date <= state.taskDateTo;
      return matchQuery && matchStatus && matchFrom && matchTo;
    });
    const sort = currentTaskSort();
    tasks.sort((a, b) => {
      if (sort === "updated_desc") return taskUpdatedTime(b) - taskUpdatedTime(a) || String(b.id).localeCompare(String(a.id), "zh-CN");
      if (sort === "updated_asc") return taskUpdatedTime(a) - taskUpdatedTime(b) || String(a.id).localeCompare(String(b.id), "zh-CN");
      if (sort === "score_desc" || sort === "score_asc") {
        const diff = (Number(a.score) || 0) - (Number(b.score) || 0);
        return (sort === "score_desc" ? -diff : diff) || taskUpdatedTime(b) - taskUpdatedTime(a);
      }
      if (sort === "title_asc") return String(a.title || "").localeCompare(String(b.title || ""), "zh-CN") || taskUpdatedTime(b) - taskUpdatedTime(a);
      return 0;
    });
    return tasks;
  }

  function renderTasksPage() {
    const all = visibleTasks();
    const tasks = filteredTasks();
    const global = hasGlobalTaskView();
    return `
      <div class="page-heading">
        <div>
          <h1>任务</h1>
          <p>${global ? `共 ${all.length} 个任务，可看到任务推送链。` : `只显示推送给你的 ${all.length} 个任务。`}</p>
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
        ${taskSortSelectHtml()}
        ${global ? `
          <label class="field"><span>开始日期</span><input name="dateFrom" type="date" value="${escapeHtml(state.taskDateFrom)}"></label>
          <label class="field"><span>结束日期</span><input name="dateTo" type="date" value="${escapeHtml(state.taskDateTo)}"></label>
        ` : ""}
        <button class="btn btn-primary" type="submit">筛选</button>
        <button class="btn" type="button" data-reset-task-filter>重置</button>
      </form>
      <section class="section">
        <div class="section-header"><h2>${tasks.length} 个任务</h2><span>${escapeHtml(currentTaskSortLabel())} · 点击任务标题打开工作区弹窗</span></div>
        ${taskTable(tasks)}
      </section>
    `;
  }

  function visibleCaseItems() {
    const ids = new Set(visibleTasks().map((task) => task.id));
    return MOCK_CASES.filter((item) => ids.has(item.taskId));
  }

  function caseAgeGroup(age) {
    const value = Number(age);
    if (!Number.isFinite(value)) return "未分类";
    if (value <= 4) return "0–4岁";
    if (value <= 14) return "5–14岁";
    if (value <= 24) return "15–24岁";
    if (value <= 44) return "25–44岁";
    if (value <= 64) return "45–64岁";
    return "65岁及以上";
  }

  function caseAgeGroupOf(item) {
    return item.ageGroup || caseAgeGroup(item.age);
  }

  function caseAuditInfo(item) {
    const task = taskById(item.taskId);
    const reviewed = Boolean(task && task.status === "CONFIRMED");
    let reviewedAt = "";
    if (task) {
      const hit = [...(Array.isArray(task.pushChain) ? task.pushChain : [])]
        .reverse()
        .find((entry) => ["终审通过", "确认"].includes(entry.stage));
      reviewedAt = hit?.time || (reviewed ? (task.updated || "") : "");
    }
    return {
      reviewed,
      status: reviewed ? "已审核" : "未审核",
      reviewedAt: reviewedAt || "—",
      taskStatus: task?.status || "—",
    };
  }

  function uniqueCaseValues(getter) {
    return [...new Set(visibleCaseItems().map(getter).filter((value) => value !== null && value !== undefined && String(value).trim()))]
      .sort((a, b) => String(a).localeCompare(String(b), "zh-CN"));
  }

  function caseOptionsHtml(values, selected) {
    return `<option value="all">全部</option>${values.map((value) => `<option value="${escapeHtml(value)}"${String(selected) === String(value) ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}`;
  }

  function caseFiltered() {
    const query = state.caseQuery.trim().toLowerCase();
    return visibleCaseItems().filter((item) => {
      const audit = caseAuditInfo(item);
      const onsetDate = String(item.onset || "").slice(0, 10);
      const searchText = [
        item.cardId, item.caseNo, item.name, item.caseType, item.diseaseName, item.current,
        item.region, item.address, item.addressType, item.diagnosisStatus, item.populationCategory,
      ].join(" ").toLowerCase();
      const matchesQuery = !query || searchText.includes(query);
      const matchesDisease = state.caseDisease === "all" || item.diseaseName === state.caseDisease;
      const matchesAudit = state.caseAudit === "all" || audit.status === state.caseAudit;
      const matchesType = state.caseType === "all" || item.caseType === state.caseType;
      const matchesAddressType = state.caseAddressType === "all" || item.addressType === state.caseAddressType;
      const matchesDiagnosis = state.caseDiagnosisStatus === "all" || item.diagnosisStatus === state.caseDiagnosisStatus;
      const matchesPopulation = state.casePopulation === "all" || item.populationCategory === state.casePopulation;
      const matchesAge = state.caseAgeGroup === "all" || caseAgeGroupOf(item) === state.caseAgeGroup;
      const matchesRegion = state.caseRegion === "all" || item.region === state.caseRegion;
      const matchesFrom = !state.caseDateFrom || onsetDate >= state.caseDateFrom;
      const matchesTo = !state.caseDateTo || onsetDate <= state.caseDateTo;
      return matchesQuery && matchesDisease && matchesAudit && matchesType && matchesAddressType
        && matchesDiagnosis && matchesPopulation && matchesAge && matchesRegion && matchesFrom && matchesTo;
    });
  }

  function caseDuplicateMatches(item) {
    return visibleCaseItems().filter((other) => {
      if (other.caseNo === item.caseNo) return false;
      const sameId = Boolean(item.idCardHash && other.idCardHash && item.idCardHash === other.idCardHash);
      const samePerson = other.name === item.name
        && String(other.onset || "").slice(0, 10) === String(item.onset || "").slice(0, 10)
        && other.diseaseName === item.diseaseName;
      return sameId || samePerson;
    });
  }

  function caseDetailHtml(item) {
    const audit = caseAuditInfo(item);
    const duplicateCount = caseDuplicateMatches(item).length;
    const field = (label, value, full = false) => `<div class="${full ? "full" : ""}"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value || "—")}</dd></div>`;
    return `
      <div class="case-detail">
        <div class="case-detail-head">
          <div>
            <h3>${escapeHtml(item.cardId || item.caseNo)}</h3>
            <p>${escapeHtml(item.name)} · ${escapeHtml(item.diseaseName || "—")} · <code>${escapeHtml(item.caseNo)}</code></p>
          </div>
          <span class="case-audit-chip" data-reviewed="${audit.reviewed}">${escapeHtml(audit.status)}</span>
        </div>
        <h4 class="case-detail-title">基本信息</h4>
        <dl class="case-detail-grid">
          ${field("姓名（演示代号）", item.name)}
          ${field("性别 / 年龄", `${item.sex || "—"} · ${item.age ?? "—"} 岁`)}
          ${field("人群分类", item.populationCategory)}
          ${field("证件信息", `${item.idCardMasked || "—"}（已脱敏）`)}
          ${field("现住址类型", item.addressType)}
          ${field("地区", item.region)}
          ${field("现住址", item.address, true)}
        </dl>
        <h4 class="case-detail-title">诊断与报告</h4>
        <dl class="case-detail-grid">
          ${field("疾病名称", item.diseaseName)}
          ${field("病例分类", item.caseType)}
          ${field("诊断状态", item.diagnosisStatus)}
          ${field("严重程度", item.severity)}
          ${field("临床结局", caseOutcomeLabel(item))}
          ${field("发病日期", item.onset)}
          ${field("诊断时间", item.diagnosisAt)}
          ${field("录入日期", item.reportAt || "—")}
          ${field("审核日期", audit.reviewedAt)}
        </dl>
        <div class="case-detail-tools">
          <span class="duplicate-inline ${duplicateCount ? "warn" : ""}">${duplicateCount ? `发现 ${duplicateCount} 条疑似重复病例` : "查重结果：未发现重复病例"}</span>
          <button class="btn btn-small" type="button" data-case-duplicate="${escapeHtml(item.caseNo)}">查看查重</button>
          <button class="btn btn-small" type="button" data-open-task="${escapeHtml(item.taskId)}">打开研判任务</button>
        </div>
        <p class="case-detail-note">姓名与证件号按脱敏规则展示；原始报告数据不使用真实身份信息发送给模型。</p>
      </div>`;
  }

  function caseDuplicateHtml(item) {
    const matches = caseDuplicateMatches(item);
    const rows = matches.map((other) => {
      const reason = item.idCardHash && other.idCardHash === item.idCardHash ? "证件号码哈希一致" : "姓名 + 发病日期 + 疾病一致";
      return `<li><div><strong>${escapeHtml(other.cardId || other.caseNo)}</strong><span>${escapeHtml(other.name)} · ${escapeHtml(other.diseaseName)}</span></div><small>${escapeHtml(reason)}</small><button class="text-button" type="button" data-case-detail="${escapeHtml(other.caseNo)}">查看</button></li>`;
    }).join("");
    return `
      <div class="duplicate-check">
        <div class="duplicate-target">
          <strong>${escapeHtml(item.cardId || item.caseNo)} · ${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.diseaseName)} · 发病 ${escapeHtml(String(item.onset || "").slice(0, 10))}</span>
        </div>
        ${matches.length
          ? `<div class="duplicate-alert"><strong>发现 ${matches.length} 条疑似重复病例</strong><span>建议交由人工审核确认，不自动合并。</span></div><ul class="duplicate-list">${rows}</ul>`
          : '<div class="duplicate-empty"><strong>未发现重复病例</strong><span>未匹配到相同证件哈希，或相同姓名 + 发病日期 + 疾病的病例。</span></div>'}
        <p class="case-detail-note">查重规则：证件号码哈希一致；或姓名、发病日期、疾病名称同时一致。</p>
      </div>`;
  }

  function openCaseDetail(caseNo) {
    const item = visibleCaseItems().find((entry) => entry.caseNo === caseNo);
    if (!item) {
      toast("病例不存在或当前角色不可见");
      return;
    }
    showDialog("病例报告详情", caseDetailHtml(item), "关闭");
  }

  function openCaseDuplicate(caseNo) {
    const item = visibleCaseItems().find((entry) => entry.caseNo === caseNo);
    if (!item) {
      toast("病例不存在或当前角色不可见");
      return;
    }
    showDialog("查重审核", caseDuplicateHtml(item), "关闭");
  }

  function exportCaseReportExcel() {
    const cases = caseFiltered();
    if (cases.length === 0) {
      toast("当前筛选条件下没有病例可导出");
      return;
    }
    const headers = ["卡片ID", "病例编号", "姓名", "性别", "年龄", "人群分类", "证件信息（脱敏）", "现住址", "现住址类型", "地区", "疾病名称", "病例分类", "诊断状态", "临床结局", "死亡日期", "发病日期", "诊断时间", "录入日期", "审核状态", "审核日期"];
    const rows = cases.map((item) => {
      const audit = caseAuditInfo(item);
      return [
        item.cardId || item.caseNo, item.caseNo, item.name, item.sex || "", item.age ?? "", item.populationCategory || "",
        item.idCardMasked || "", item.address || "", item.addressType || "", item.region || "", item.diseaseName || "",
        item.caseType || "", item.diagnosisStatus || "", caseOutcomeLabel(item), item.deathDate || "", item.onset || "", item.diagnosisAt || "", item.reportAt || "",
        audit.status, audit.reviewedAt,
      ];
    });
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>病例报告列表</title><style>table{border-collapse:collapse;font-family:"Microsoft YaHei",sans-serif;font-size:12px}th,td{border:1px solid #b8c8d4;padding:5px 8px;white-space:nowrap}th{background:#eaf2f7;font-weight:600}</style></head><body><h2>病例报告列表</h2><table><thead><tr>${headers.map((head) => `<th>${escapeHtml(head)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
    downloadReportBlob(`case-report-${new Date().toISOString().slice(0, 10)}.xls`, html, "application/vnd.ms-excel;charset=utf-8");
    toast(`已导出 ${cases.length} 条病例报告`);
    void appendClientAudit("CASE_REPORT_EXPORT", "CASE_REPORT", "CASE_REPORT_LIST", {
      count: cases.length,
      disease: state.caseDisease,
      auditStatus: state.caseAudit,
    }, "REPORT");
  }

  function renderQueryPage() {
    const cases = caseFiltered();
    const auditedCount = cases.filter((item) => caseAuditInfo(item).reviewed).length;
    const diseaseValues = uniqueCaseValues((item) => item.diseaseName);
    const typeValues = uniqueCaseValues((item) => item.caseType);
    const diagnosisValues = uniqueCaseValues((item) => item.diagnosisStatus);
    const addressValues = uniqueCaseValues((item) => item.addressType);
    const populationValues = uniqueCaseValues((item) => item.populationCategory);
    const ageValues = [...new Set(visibleCaseItems().map(caseAgeGroupOf))].sort((a, b) => a.localeCompare(b, "zh-CN"));
    const regionValues = uniqueCaseValues((item) => item.region);
    return `
      <div class="page-heading">
        <div>
          <h1>病例报告</h1>
          <p>病例明细、分类与查重；筛选条件支持组合使用。姓名和证件号按脱敏口径展示。</p>
        </div>
        <div class="page-heading-actions">
          <button class="btn" type="button" data-export-cases ${cases.length ? "" : "disabled"}>导出 Excel</button>
        </div>
      </div>
      <form class="case-filter-form" data-form="query-filter">
        <div class="filter-bar case-filter-main">
          <label class="field grow">
            <span>搜索病例</span>
            <input name="query" type="search" placeholder="卡片ID、姓名、疾病、地区、分类" value="${escapeHtml(state.caseQuery)}">
          </label>
          <label class="field">
            <span>疾病诊断</span>
            <select name="caseDisease">${caseOptionsHtml(diseaseValues, state.caseDisease)}</select>
          </label>
          <label class="field">
            <span>审核状态</span>
            <select name="caseAudit">
              <option value="all"${state.caseAudit === "all" ? " selected" : ""}>全部</option>
              <option value="未审核"${state.caseAudit === "未审核" ? " selected" : ""}>未审核</option>
              <option value="已审核"${state.caseAudit === "已审核" ? " selected" : ""}>已审核</option>
            </select>
          </label>
          <label class="field"><span>发病日期从</span><input name="caseDateFrom" type="date" value="${escapeHtml(state.caseDateFrom)}"></label>
          <label class="field"><span>到</span><input name="caseDateTo" type="date" value="${escapeHtml(state.caseDateTo)}"></label>
          <button class="btn btn-primary" type="submit">查询</button>
          <button class="btn" type="button" data-reset-case-filter>重置</button>
          <button class="btn case-advanced-toggle" type="button" data-toggle-case-advanced aria-expanded="${state.caseAdvancedOpen}">${state.caseAdvancedOpen ? "收起筛选" : "更多筛选"}</button>
        </div>
        <div class="case-advanced-panel" ${state.caseAdvancedOpen ? "" : "hidden"}>
          <div class="case-advanced-grid">
            <label class="field"><span>病例分类</span><select name="caseType">${caseOptionsHtml(typeValues, state.caseType)}</select></label>
            <label class="field"><span>诊断状态</span><select name="caseDiagnosisStatus">${caseOptionsHtml(diagnosisValues, state.caseDiagnosisStatus)}</select></label>
            <label class="field"><span>现住址类型</span><select name="caseAddressType">${caseOptionsHtml(addressValues, state.caseAddressType)}</select></label>
            <label class="field"><span>人群分类</span><select name="casePopulation">${caseOptionsHtml(populationValues, state.casePopulation)}</select></label>
            <label class="field"><span>年龄组</span><select name="caseAgeGroup">${caseOptionsHtml(ageValues, state.caseAgeGroup)}</select></label>
            <label class="field"><span>地区</span><select name="caseRegion">${caseOptionsHtml(regionValues, state.caseRegion)}</select></label>
          </div>
        </div>
      </form>
      <section class="section case-report-section">
        <div class="section-header"><h2>病例报告列表</h2><span>共 ${cases.length} 条 · 已审核 ${auditedCount} 条</span></div>
        ${cases.length === 0 ? '<div class="empty-line" style="padding:16px 14px;">没有匹配的病例，请调整筛选条件。</div>' : `
          <div class="case-table-wrap">
            <table class="task-table case-table">
              <thead><tr><th>卡片ID</th><th>姓名</th><th>现住址 / 地区</th><th>疾病名称</th><th>病例分类</th><th>发病 / 诊断</th><th>审核状态</th><th>操作</th></tr></thead>
              <tbody>
                ${cases.map((item) => {
                  const audit = caseAuditInfo(item);
                  return `
                    <tr>
                      <td><button class="task-title-button case-id-button" type="button" data-case-detail="${escapeHtml(item.caseNo)}">${escapeHtml(item.cardId || item.caseNo)}<span class="task-subline">${escapeHtml(item.caseNo)}</span></button></td>
                      <td><strong class="case-name">${escapeHtml(item.name)}</strong><small class="case-sub">${escapeHtml(item.sex || "—")} · ${escapeHtml(caseAgeGroupOf(item))} · ${escapeHtml(item.populationCategory || "未分类")}</small></td>
                      <td><span class="case-region">${escapeHtml(item.region || "—")}</span><small class="case-sub">${escapeHtml(item.addressType || "未分类")} · ${escapeHtml(item.address || "")}</small></td>
                      <td>${escapeHtml(item.diseaseName || "—")}</td>
                      <td><span class="case-tag">${escapeHtml(item.caseType || "—")}</span></td>
                      <td><span>${escapeHtml(item.onset || "—")}</span><small class="case-sub">诊断 ${escapeHtml(item.diagnosisAt || "—")}</small></td>
                      <td><span class="case-audit-chip" data-reviewed="${audit.reviewed}">${escapeHtml(audit.status)}</span><small class="case-sub">${escapeHtml(audit.reviewedAt)}</small></td>
                      <td><div class="case-actions"><button class="text-button" type="button" data-case-detail="${escapeHtml(item.caseNo)}">详情</button><button class="text-button" type="button" data-case-duplicate="${escapeHtml(item.caseNo)}">查重</button></div></td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </section>
      <p class="muted-note">病例信息来自当前系统可见数据；查重结果仅作提示，不自动合并，不替代人工审核。</p>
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

  function addMinutes(value, minutes) {
    const [datePart, timePart] = value.split("T");
    const [hours, mins] = timePart.split(":").map(Number);
    const total = hours * 60 + mins + minutes;
    return `${datePart}T${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function minutesBetween(start, end) {
    const toMinutes = (value) => {
      const [hours, mins] = value.split("T")[1].split(":").map(Number);
      return hours * 60 + mins;
    };
    return Math.max(0, toMinutes(end) - toMinutes(start));
  }

  function venueDetails(task) {
    const table = {
      "T20261228-004": ["COMMUNITY", "马市街社区北区2号楼", "120.5", "POOR", 120.176158, 30.256873],
      "T20261228-003": ["RESTAURANT", "平海路 124 号（湖滨 88 店）", "80.0", "POOR", 120.162138, 30.255253],
      "T20261228-002": ["COMMUNITY", "光复路 24 号", "60.0", "POOR", 120.17132, 30.241744],
      "T20261228-001": ["SCHOOL", "富春路 199 号", "90.0", "MIXED", 120.201317, 30.236284],
    }[task.id] || ["COMMUNITY", "马市街社区北区2号楼", "120.5", "POOR", 120.176158, 30.256873];
    return { type: table[0], address: table[1], area: table[2], ventilation: table[3], lng: table[4], lat: table[5] };
  }

  function taskSourcePerson(task) {
    return task.sourcePersonCode || task.sourceCase.replace(/^C/, "P");
  }

  function taskTargetPerson(task) {
    return task.targetPersonCode || task.targetCase.replace(/^C/, "P");
  }

  function staticEvidenceFrames(task) {
    const p1 = taskSourcePerson(task);
    const p2 = taskTargetPerson(task);
    const tail = task.id.slice(-3);
    const venue = task.venueCode;
    const venueInfo = venueDetails(task);
    const trackNos = task.evidence.filter((item) => item.startsWith("TRK"));
    const track1 = trackNos[0] || `TRK-${tail}-01`;
    const track2 = trackNos[1] || `TRK-${tail}-02`;
    const contactNo = task.evidence.find((item) => item.startsWith("CT")) || `CT-${tail}-01`;
    const labNos = task.evidence.filter((item) => item.startsWith("LAB"));
    const lab1 = labNos[0] || `LAB-${tail}-01`;
    const lab2 = labNos[1] || (lab1.endsWith("-01") ? `${lab1.slice(0, -2)}02` : `${lab1}-02`);
    const targetStart = addMinutes(task.exposureStart, 30);
    const overlap = minutesBetween(targetStart, task.exposureEnd);
    return {
      persons: {
        title: "人员信息", file: "人员信息.csv",
        columns: ["person_code", "sex", "age", "occupation", "region_code"],
        rows: [
          [p1, "M", 56, "退休", "330100"],
          [p2, "F", 32, "职员", "330100"],
        ],
      },
      cases: {
        title: "病例个案", file: "病例数据.xlsx · 病例个案表",
        columns: ["case_no", "case_type", "clinical_severity", "onset_at", "diagnosis_at", "isolation_start_at", "current_status"],
        rows: [
          [task.sourceCase, "CONFIRMED", "MODERATE", "2026-12-24T08:00", "2026-12-24T18:00", "2026-12-24T19:00", "ACTIVE"],
          [task.targetCase, "CONFIRMED", "MILD", "2026-12-26T09:30", "2026-12-26T13:00", "2026-12-26T14:00", "ACTIVE"],
        ],
      },
      venue: {
        title: "场所台账", file: "场所台账.xlsx · 场所表",
        columns: ["venue_code", "venue_name", "venue_type", "address", "indoor_outdoor", "area_sqm", "ventilation"],
        rows: [[venue, task.venueName, venueInfo.type, venueInfo.address, "INDOOR", venueInfo.area, venueInfo.ventilation]],
      },
      tracks: {
        title: "活动轨迹", file: "活动轨迹.csv",
        columns: ["track_no", "person_code", "person_role", "start_at", "end_at", "time_precision", "venue_code", "activity", "mask_status", "companions", "evidence_type", "certainty"],
        rows: [
          [track1, p1, "CASE", task.exposureStart, task.exposureEnd, "MINUTE", venue, "参加活动", "NO", p2, "TRACK", "CERTAIN"],
          [track2, p2, "CASE", targetStart, task.exposureEnd, "MINUTE", venue, "参加活动", "NO", p1, "TRACK", "CERTAIN"],
        ],
      },
      contacts: {
        title: "密切接触记录", file: "密切接触记录.csv",
        columns: ["contact_no", "case_no", "person_code", "relation", "exposure_start", "exposure_end", "venue_code", "contact_mode", "duration_minutes", "mask_status"],
        rows: [[contactNo, task.sourceCase, p2, "FRIEND", targetStart, task.exposureEnd, venue, task.contactMode || "同处一室", task.contactDurationMinutes ?? overlap, "NO"]],
      },
      labs: {
        title: "采样检测结果", file: "实验室检测.pdf · 结构化字段",
        columns: ["sample_no", "person_code", "venue_code", "sample_type", "sample_time", "result", "ct_value"],
        rows: [
          [lab1, p1, venue, "THROAT_SWAB", task.exposureEnd, "POSITIVE", "28.5"],
          [lab2, p2, venue, "THROAT_SWAB", targetStart, "POSITIVE", "26.8"],
        ],
      },
      epi: {
        title: "流调笔录", file: "流调笔录.docx · 段落",
        columns: ["case_no", "record_type", "interview_at", "paragraph_no", "text"],
        rows: [
          [task.sourceCase, "CASE_INVESTIGATION", "2026-12-25T10:00", "1", "问：发病前7天内是否参加过集体活动？"],
          [task.sourceCase, "CASE_INVESTIGATION", "2026-12-25T10:00", "2", `答：${task.exposureStart.slice(5, 10).replace("-", "月")}日下午到过${task.venueName}，时长约${task.contactDurationMinutes ?? overlap}分钟，室内人群较密集。`],
          [task.sourceCase, "CASE_INVESTIGATION", "2026-12-25T10:00", "3", "问：活动期间是否佩戴口罩？答：没有。"],
        ],
      },
    };
  }

  function taskDatasetFor(task) {
    const dataset = state.taskDataset;
    return dataset && dataset.taskId === task.id ? dataset : null;
  }

  function datasetFrames(dataset) {
    const normalized = dataset?.normalized || {};
    const hasData = ["persons", "cases", "venues", "tracks", "contacts", "lab_results", "epi_records"]
      .some((key) => Array.isArray(normalized[key]) && normalized[key].length > 0);
    if (!hasData) return null;
    const persons = normalized.persons || [];
    const cases = normalized.cases || [];
    const venues = normalized.venues || [];
    const tracks = normalized.tracks || [];
    const contacts = normalized.contacts || [];
    const labs = normalized.lab_results || [];
    const epi = normalized.epi_records || [];
    return {
      persons: {
        title: "人员信息", file: "人员信息.csv",
        columns: ["person_code", "sex", "age", "occupation", "region_code"],
        rows: persons.map((p) => [p.person_code, p.sex, p.age, p.occupation, p.region_code]),
      },
      cases: {
        title: "病例个案", file: "病例数据.xlsx · 病例个案表",
        columns: ["case_no", "case_type", "clinical_severity", "onset_at", "diagnosis_at", "isolation_start_at", "current_status"],
        rows: cases.map((c) => [c.case_no, c.case_type, c.clinical_severity, c.onset_at, c.diagnosis_at, c.isolation_start_at, c.current_status]),
      },
      venue: {
        title: "场所台账", file: "场所台账.xlsx · 场所表",
        columns: ["venue_code", "venue_name", "venue_type", "address", "indoor_outdoor", "area_sqm", "ventilation"],
        rows: venues.map((v) => [v.venue_code, v.venue_name, v.venue_type, v.address, v.indoor_outdoor, v.area_sqm, v.ventilation]),
      },
      tracks: {
        title: "活动轨迹", file: "活动轨迹.csv",
        columns: ["track_no", "person_code", "person_role", "start_at", "end_at", "time_precision", "venue_code", "activity", "mask_status", "companions", "evidence_type", "certainty"],
        rows: tracks.map((t) => [t.track_no, t.person_code, t.person_role, t.start_at, t.end_at, t.time_precision, t.venue_code, t.activity, t.mask_status, Array.isArray(t.companions) ? t.companions.join(";") : (t.companions || ""), t.evidence_type, t.certainty]),
      },
      contacts: {
        title: "密切接触记录", file: "密切接触记录.csv",
        columns: ["contact_no", "case_no", "person_code", "relation", "exposure_start", "exposure_end", "venue_code", "contact_mode", "duration_minutes", "mask_status"],
        rows: contacts.map((c) => [c.contact_no, c.case_no, c.person_code, c.relation, c.exposure_start, c.exposure_end, c.venue_code, c.contact_mode, c.duration_minutes, c.mask_status]),
      },
      labs: {
        title: "采样检测结果", file: "实验室检测.pdf · 结构化字段",
        columns: ["sample_no", "person_code", "venue_code", "sample_type", "sample_time", "result", "ct_value"],
        rows: labs.map((l) => [l.sample_no, l.person_code, l.venue_code, l.sample_type, l.sample_time, l.result, l.ct_value]),
      },
      epi: {
        title: "流调笔录", file: "流调笔录.docx · 段落",
        columns: ["case_no", "record_type", "interview_at", "paragraph_no", "text"],
        rows: epi.map((e) => [e.case_no, e.record_type, e.interview_at, e.paragraph_no, e.text]),
      },
    };
  }

  function evidenceFrames(task) {
    const dataset = taskDatasetFor(task);
    return (dataset && datasetFrames(dataset)) || staticEvidenceFrames(task);
  }

  function normalizeDateTime(value) {
    if (value === null || value === undefined || value === "") return null;
    let text = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)) return `${text.replace(" ", "T")}:00+08:00`;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return `${text}:00+08:00`;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(text)) return `${text}+08:00`;
    return text;
  }

  function parseLabDocumentRows(file) {
    const blocks = (Array.isArray(file.documents) ? file.documents : [])
      .flatMap((document) => Array.isArray(document.blocks) ? document.blocks : [])
      .map((block) => String(block.text || "").trim());
    const rows = [];
    const append = (sampleNo, personCode, venueCode, sampleType, sampleTime, result, ct) => {
      if (!sampleTime || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(sampleTime)) return;
      rows.push({
        sample_no: sampleNo,
        person_code: personCode,
        venue_code: venueCode,
        sample_type: sampleType,
        sample_time: sampleTime,
        result,
        ct_value: /^\d/.test(ct) ? Number(ct) : null,
      });
    };
    blocks.forEach((block, index) => {
      const base = block.match(/^(LAB-[A-Za-z0-9-]+)\s+([A-Z]\d{5,})\s+(V\d+)\s+([A-Z_]+)\s+(.*)$/i);
      if (!base) return;
      const [, sampleNo, personCode, venueCode, sampleType, tail] = base;
      // PDF text extraction may keep the full sample time in one block.
      const complete = tail.replace(/\s+/g, " ").match(
        /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[+-]\d{2}:\d{2}|Z)?)\s+(POSITIVE|NEGATIVE)\s+(\d+(?:\.\d+)?|[—–-])/i,
      );
      if (complete) {
        append(sampleNo, personCode, venueCode, sampleType, complete[1], complete[2].toUpperCase(), complete[3]);
        return;
      }
      // Poppler often splits "2026-12-" and "10T21:00:00+08:00" into adjacent blocks,
      // with the result column sitting between them. Reassemble the date from the next block.
      const split = tail.replace(/\s+/g, " ").match(
        /^(\d{4}-\d{2}-(?:\d{1,2})?)\s+(POSITIVE|NEGATIVE)\s+(\d+(?:\.\d+)?|[—–-])/i,
      );
      if (!split) return;
      for (let next = index + 1; next < blocks.length; next += 1) {
        if (/^LAB-/i.test(blocks[next])) break;
        const continuation = blocks[next].match(/^(\d{0,2}T\d{2}:\d{2}:\d{2}(?:[+-]\d{2}:\d{2}|Z)?)$/);
        if (!continuation) continue;
        append(sampleNo, personCode, venueCode, sampleType, `${split[1]}${continuation[1]}`,
          split[2].toUpperCase(), split[3]);
        break;
      }
    });
    return rows;
  }

  function parseEpiDocumentRows(file) {
    const blocks = (Array.isArray(file.documents) ? file.documents : [])
      .flatMap((document) => Array.isArray(document.blocks) ? document.blocks : []);
    const rows = [];
    let currentCase = null;
    blocks.forEach((block) => {
      const text = String(block.text || "").trim();
      const caseMatch = text.match(/病例\s+([A-Z]\d{6,})/);
      if (caseMatch) currentCase = caseMatch[1];
      const match = text.match(/record_type=([^｜|]+)[｜|]interview_at=([^｜|]+)[｜|]paragraph_no=(\d+)[：:](.*)/);
      if (!match || !currentCase) return;
      rows.push({
        case_no: currentCase,
        record_type: match[1].trim(),
        interview_at: normalizeDateTime(match[2].trim()),
        paragraph_no: Number(match[3]),
        text: match[4].trim(),
      });
    });
    return rows;
  }

  function normalizeTaskDataset(data) {
    const normalized = { persons: [], cases: [], venues: [], tracks: [], contacts: [], lab_results: [], epi_records: [] };
    const num = (value) => {
      if (value === null || value === undefined || value === "") return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const list = (value) => {
      if (Array.isArray(value)) return value.filter(Boolean);
      if (!value) return [];
      return String(value).split(/[;,；，、]/).map((item) => item.trim()).filter(Boolean);
    };
    (Array.isArray(data?.files) ? data.files : []).forEach((file) => {
      (Array.isArray(file.datasets) ? file.datasets : []).forEach((dataset) => {
        (Array.isArray(dataset.rows) ? dataset.rows : []).forEach((row) => {
          const type = String(dataset.dataType || "").toLowerCase();
          if (type === "person") {
            normalized.persons.push({
              person_code: row.person_code || null, sex: row.sex || null, age: num(row.age),
              occupation: row.occupation || null, region_code: row.region_code || null,
            });
          } else if (type === "case") {
            normalized.cases.push({
              case_no: row.case_no || null, case_type: row.case_type || null,
              clinical_severity: row.clinical_severity || null,
              onset_at: normalizeDateTime(row.onset_at), diagnosis_at: normalizeDateTime(row.diagnosis_at),
              isolation_start_at: normalizeDateTime(row.isolation_start_at), current_status: row.current_status || null,
            });
          } else if (type === "venue") {
            normalized.venues.push({
              venue_code: row.venue_code || null, venue_name: row.venue_name || null,
              venue_type: row.venue_type || null, address: row.address || null,
              indoor_outdoor: row.indoor_outdoor || null, area_sqm: num(row.area_sqm), ventilation: row.ventilation || null,
            });
          } else if (type === "track") {
            normalized.tracks.push({
              track_no: row.track_no || null, person_code: row.person_code || null,
              person_role: row.person_role || null, start_at: normalizeDateTime(row.start_at),
              end_at: normalizeDateTime(row.end_at), time_precision: row.time_precision || null,
              venue_code: row.venue_code || null, activity: row.activity || null,
              mask_status: row.mask_status || null, companions: list(row.companions),
              evidence_type: row.evidence_type || null, certainty: row.certainty || null,
            });
          } else if (type === "contact") {
            normalized.contacts.push({
              contact_no: row.contact_no || null, case_no: row.case_no || null,
              person_code: row.person_code || null, relation: row.relation || null,
              exposure_start: normalizeDateTime(row.exposure_start), exposure_end: normalizeDateTime(row.exposure_end),
              venue_code: row.venue_code || null, contact_mode: row.contact_mode || null,
              duration_minutes: num(row.duration_minutes), mask_status: row.mask_status || null,
            });
          } else if (type === "lab") {
            normalized.lab_results.push({
              sample_no: row.sample_no || null, person_code: row.person_code || null,
              venue_code: row.venue_code || null, sample_type: row.sample_type || null,
              sample_time: normalizeDateTime(row.sample_time), result: row.result || null, ct_value: num(row.ct_value),
            });
          } else if (type === "epi") {
            normalized.epi_records.push({
              case_no: row.case_no || null, record_type: row.record_type || null,
              interview_at: normalizeDateTime(row.interview_at), paragraph_no: num(row.paragraph_no), text: row.text || null,
            });
          }
        });
      });
      if (file.kind === "pdf") normalized.lab_results.push(...parseLabDocumentRows(file));
      if (file.kind === "docx") normalized.epi_records.push(...parseEpiDocumentRows(file));
    });
    return normalized;
  }

  async function loadTaskDataset(taskId, force = false) {
    if (!state.loggedIn || !state.token || !taskId) return null;
    if (!force && taskDatasetCache.has(taskId)) return taskDatasetCache.get(taskId);
    if (taskDatasetLoadPromises.has(taskId)) return taskDatasetLoadPromises.get(taskId);
    const promise = (async () => {
      try {
        const response = await fetch(`${API_BASE}/api/workbench/tasks/${encodeURIComponent(taskId)}/dataset`, { headers: authHeaders() });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.code !== 200 || !payload.data) throw new Error(payload.message || `HTTP ${response.status}`);
        const data = payload.data;
        const entry = { ...data, normalized: normalizeTaskDataset(data), loadedAt: Date.now() };
        taskDatasetCache.set(taskId, entry);
        return entry;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const reference = { taskId, files: [], warnings: [{ message: `任务文件预览加载失败：${message}` }], normalized: { persons: [], cases: [], venues: [], tracks: [], contacts: [], lab_results: [], epi_records: [] }, loadedAt: Date.now() };
        taskDatasetCache.set(taskId, reference);
        return reference;
      } finally {
        taskDatasetLoadPromises.delete(taskId);
      }
    })();
    taskDatasetLoadPromises.set(taskId, promise);
    return promise;
  }

  function rawFilePreview(task, fileId) {
    const frames = staticEvidenceFrames(task);
    const table = (key) => ({ type: "table", sheet: frames[key].file, columns: frames[key].columns, rows: frames[key].rows });
    const previews = {
      person_csv: table("persons"),
      case_xlsx: table("cases"),
      venue_xlsx: table("venue"),
      track_csv: table("tracks"),
      contact_csv: table("contacts"),
      lab_pdf: table("labs"),
      epi_docx: table("epi"),
      notes_txt: { type: "text", title: "补充说明.txt", paragraphs: [
        `该场所为${task.venueName}，通风情况：${venueDetails(task).ventilation}。`,
        "活动参与人数约 30 人；病例 A、B 均表示参加过同一时段的活动。",
      ] },
    };
    return previews[fileId] || { type: "text", title: "文件内容", paragraphs: ["文件内容暂不可预览。"] };
  }

  function withTimezone(value) {
    if (!value) return null;
    return value.length === 16 ? `${value}:00+08:00` : value;
  }

  function defaultAgentRuleParams(diseaseCode) {
    const definitions = [
      ["INCUBATION_DAYS", "2-14", "day"],
      ["INFECTIOUS_DAYS", "0-7", "day"],
      ["INFECTIOUS_PRE_ONSET_DAYS", "2", "day"],
      ["TIME_TOLERANCE_MINUTES", "0", "minute"],
      ["EXPOSURE_DURATION_MINUTES", "30", "minute"],
      ["RISK_HIGH_THRESHOLD", "70", "score"],
      ["RISK_GENERAL_THRESHOLD", "40", "score"],
    ];
    return definitions.map(([param_code, param_value, unit]) => ({
      disease_code: diseaseCode, param_code, param_value, unit,
      version_no: "R20261101", effective_from: "2026-11-01T00:00:00+08:00",
    }));
  }

  function buildAgentInputFromDataset(task, dataset, diseaseCode) {
    const normalized = dataset?.normalized || {};
    if (!Array.isArray(normalized.cases) || normalized.cases.length === 0) return null;
    return {
      schema_version: "agent-input-v0.2",
      task_no: task.id,
      batch_id: task.batchNo,
      disease_code: diseaseCode,
      analysis_window: {
        start_at: `${task.date}T00:00:00+08:00`,
        end_at: `${task.date}T23:59:59+08:00`,
      },
      persons: (normalized.persons || []).map((p) => ({
        person_code: p.person_code, sex: p.sex, age: Number.isFinite(Number(p.age)) ? Number(p.age) : null,
        occupation: p.occupation, region_code: p.region_code,
      })),
      cases: (normalized.cases || []).map((c) => ({
        case_no: c.case_no, case_type: c.case_type, clinical_severity: c.clinical_severity,
        onset_at: c.onset_at, diagnosis_at: c.diagnosis_at, isolation_start_at: c.isolation_start_at,
        current_status: c.current_status,
      })),
      venues: (normalized.venues || []).map((v) => ({
        venue_code: v.venue_code, venue_name: v.venue_name, venue_type: v.venue_type,
        address: v.address, indoor_outdoor: v.indoor_outdoor,
        area_sqm: Number.isFinite(Number(v.area_sqm)) ? Number(v.area_sqm) : null,
        ventilation: v.ventilation,
      })),
      tracks: (normalized.tracks || []).map((t) => ({
        track_no: t.track_no, person_code: t.person_code, person_role: t.person_role,
        start_at: t.start_at, end_at: t.end_at, time_precision: t.time_precision,
        venue_code: t.venue_code, activity: t.activity, mask_status: t.mask_status,
        companions: Array.isArray(t.companions) ? t.companions : [],
        evidence_type: t.evidence_type, certainty: t.certainty,
      })),
      contacts: (normalized.contacts || []).map((c) => ({
        contact_no: c.contact_no, case_no: c.case_no, person_code: c.person_code,
        relation: c.relation, exposure_start: c.exposure_start, exposure_end: c.exposure_end,
        venue_code: c.venue_code, contact_mode: c.contact_mode,
        duration_minutes: Number.isFinite(Number(c.duration_minutes)) ? Number(c.duration_minutes) : null,
        mask_status: c.mask_status,
      })),
      lab_results: (normalized.lab_results || []).map((l) => ({
        sample_no: l.sample_no, person_code: l.person_code, venue_code: l.venue_code,
        sample_type: l.sample_type, sample_time: l.sample_time, result: l.result,
        ct_value: Number.isFinite(Number(l.ct_value)) && l.ct_value !== null ? Number(l.ct_value) : null,
      })),
      epi_records: (normalized.epi_records || []).map((e) => ({
        case_no: e.case_no, record_type: e.record_type, interview_at: e.interview_at,
        paragraph_no: Number(e.paragraph_no), text: e.text,
      })),
      rule_params: defaultAgentRuleParams(diseaseCode),
    };
  }

  function buildAgentInput(task, dataset = taskDatasetFor(task)) {
    const diseaseCode = {
      "流行性感冒": "INFLUENZA",
      "诺如病毒胃肠炎": "NOROVIRUS",
      "登革热": "DENGUE",
      "基孔肯雅热": "CHIKUNGUNYA",
      "新型冠状病毒感染": "COVID19",
      "肺结核": "TUBERCULOSIS",
      "手足口病": "HFMD",
      "百日咳": "PERTUSSIS",
      "布鲁氏菌病": "BRUCELLOSIS",
      "发热伴血小板减少综合征": "SFTS",
      "猴痘": "MPOX",
    }[task.diseaseName] || "INFLUENZA";
    const datasetInput = buildAgentInputFromDataset(task, dataset, diseaseCode);
    if (datasetInput) return datasetInput;
    const frames = staticEvidenceFrames(task);
    return {
      schema_version: "agent-input-v0.2",
      task_no: task.id,
      batch_id: task.batchNo,
      disease_code: diseaseCode,
      analysis_window: {
        start_at: `${task.date}T00:00:00+08:00`,
        end_at: `${task.date}T23:59:59+08:00`,
      },
      persons: frames.persons.rows.map(([person_code, sex, age, occupation, region_code]) => ({
        person_code, sex, age: Number(age), occupation, region_code,
      })),
      cases: frames.cases.rows.map(([case_no, case_type, clinical_severity, onset_at, diagnosis_at, isolation_start_at, current_status]) => ({
        case_no, case_type, clinical_severity,
        onset_at: withTimezone(onset_at),
        diagnosis_at: withTimezone(diagnosis_at),
        isolation_start_at: withTimezone(isolation_start_at),
        current_status,
      })),
      venues: frames.venue.rows.map(([venue_code, venue_name, venue_type, address, indoor_outdoor, area_sqm, ventilation]) => ({
        venue_code, venue_name, venue_type, address, indoor_outdoor, area_sqm: Number(area_sqm), ventilation,
      })),
      tracks: frames.tracks.rows.map(([track_no, person_code, person_role, start_at, end_at, time_precision, venue_code, activity, mask_status, companions, evidence_type, certainty]) => ({
        track_no, person_code, person_role,
        start_at: withTimezone(start_at),
        end_at: withTimezone(end_at),
        time_precision, venue_code, activity, mask_status,
        companions: companions ? String(companions).split(/[,，、]/).map((item) => item.trim()).filter(Boolean) : [],
        evidence_type, certainty,
      })),
      contacts: frames.contacts.rows.map(([contact_no, case_no, person_code, relation, exposure_start, exposure_end, venue_code, contact_mode, duration_minutes, mask_status]) => ({
        contact_no, case_no, person_code, relation,
        exposure_start: withTimezone(exposure_start),
        exposure_end: withTimezone(exposure_end),
        venue_code, contact_mode, duration_minutes: Number(duration_minutes), mask_status,
      })),
      lab_results: frames.labs.rows.map(([sample_no, person_code, venue_code, sample_type, sample_time, result, ct_value]) => ({
        sample_no, person_code, venue_code, sample_type,
        sample_time: withTimezone(sample_time), result, ct_value: Number(ct_value),
      })),
      epi_records: frames.epi.rows.map(([case_no, record_type, interview_at, paragraph_no, text]) => ({
        case_no, record_type,
        interview_at: withTimezone(interview_at),
        paragraph_no: Number(paragraph_no), text,
      })),
      rule_params: [{
        disease_code: diseaseCode,
        param_code: "INCUBATION_DAYS",
        param_value: "1-7",
        unit: "day",
        version_no: "R20261201",
        effective_from: "2026-12-01T00:00:00+08:00",
      }],
    };
  }

  function shortDateTime(value) {
    return String(value || "").replace("T", " ").slice(0, 16);
  }

  function overlapMinutesBetween(startA, endA, startB, endB) {
    const a = Date.parse(startA), b = Date.parse(endA), c = Date.parse(startB), d = Date.parse(endB);
    if (![a, b, c, d].every(Number.isFinite)) return 0;
    return Math.max(0, Math.round((Math.min(b, d) - Math.max(a, c)) / 60000));
  }

  function buildDatasetPathSteps(task) {
    const dataset = taskDatasetFor(task);
    const normalized = dataset?.normalized || {};
    const tracks = Array.isArray(normalized.tracks) ? normalized.tracks : [];
    if (!tracks.length) return null;
    const sourcePerson = taskSourcePerson(task);
    const targetPerson = taskTargetPerson(task);
    const venue = task.venueCode;
    const start = task.exposureStart;
    const end = task.exposureEnd;
    const byTime = (a, b) => String(a.start_at).localeCompare(String(b.start_at));
    const sourceTracks = tracks.filter((track) => track.person_code === sourcePerson && track.venue_code === venue
      && overlapMinutesBetween(track.start_at, track.end_at, start, end) > 0).sort(byTime);
    const targetTracks = tracks.filter((track) => track.person_code === targetPerson && track.venue_code === venue
      && overlapMinutesBetween(track.start_at, track.end_at, start, end) > 0).sort(byTime);
    const sourceTrack = sourceTracks[0];
    const targetTrack = targetTracks[0];
    const contact = (normalized.contacts || []).find((item) => item.case_no === task.sourceCase
      && item.person_code === targetPerson && item.venue_code === venue);
    const labs = (normalized.lab_results || [])
      .filter((item) => item.person_code === sourcePerson || item.person_code === targetPerson)
      .sort((a, b) => String(a.sample_time).localeCompare(String(b.sample_time)))
      .slice(0, 4);
    const epi = (normalized.epi_records || [])
      .filter((item) => item.case_no === task.sourceCase || item.case_no === task.targetCase)
      .slice(0, 3);
    const steps = [];
    if (sourceTrack) {
      steps.push({
        time: `${shortDateTime(sourceTrack.start_at)}–${shortDateTime(sourceTrack.end_at).slice(11)}`,
        title: `${task.sourceCase} / ${sourcePerson} 进入 ${task.venueName}（${task.venueCode}）`,
        desc: `轨迹 ${sourceTrack.track_no}：${sourceTrack.activity || "活动"}；口罩：${sourceTrack.mask_status || "—"}；时间精度 ${sourceTrack.time_precision || "—"}。`,
        refs: sourceTrack.track_no,
      });
    }
    if (targetTrack && sourceTrack) {
      const overlap = overlapMinutesBetween(sourceTrack.start_at, sourceTrack.end_at, targetTrack.start_at, targetTrack.end_at);
      steps.push({
        time: `${shortDateTime(targetTrack.start_at)}–${shortDateTime(targetTrack.end_at).slice(11)}`,
        title: `${task.targetCase} / ${targetPerson} 与源病例在 ${task.venueName} 同场`,
        desc: `轨迹 ${targetTrack.track_no} 与 ${sourceTrack.track_no} 时间重叠 ${overlap} 分钟；${contact ? `密接 ${contact.contact_no}：${contact.contact_mode || "接触"}，${contact.duration_minutes ?? "—"} 分钟` : "未找到对应密接记录"}。`,
        refs: contact ? `${targetTrack.track_no}、${contact.contact_no}` : targetTrack.track_no,
      });
    }
    if (labs.length) {
      steps.push({
        time: "采样检测",
        title: `样本 ${labs.map((item) => item.sample_no).join(" / ")}`,
        desc: labs.map((item) => `${item.person_code}：${item.result}${item.ct_value !== null && item.ct_value !== undefined ? `，Ct ${item.ct_value}` : ""}`).join("；") + "。",
        refs: labs.map((item) => item.sample_no).join("、"),
      });
    }
    if (epi.length) {
      steps.push({
        time: "流调核实",
        title: `流调笔录（${task.sourceCase} / ${task.targetCase}）`,
        desc: epi.map((item) => `${item.case_no} 段${item.paragraph_no}：${item.text}`).join(" "),
        refs: epi.map((item) => `${item.case_no}-${item.paragraph_no}`).join("、"),
      });
    }
    return steps.length ? steps : null;
  }

  function buildPathSteps(task) {
    const datasetSteps = buildDatasetPathSteps(task);
    if (datasetSteps) return datasetSteps;
    const frames = staticEvidenceFrames(task);
    const sourcePerson = taskSourcePerson(task);
    const targetPerson = taskTargetPerson(task);
    const [sourceTrack, targetTrack] = frames.tracks.rows;
    const [contact] = frames.contacts.rows;
    const [lab] = frames.labs.rows;
    const [epi] = frames.epi.rows;
    return [
      {
        time: `${task.exposureStart.replace("T", " ")}–${task.exposureEnd.slice(11, 16)}`,
        title: `${task.sourceCase} / ${sourcePerson} 进入 ${task.venueName}（${task.venueCode}）`,
        desc: `轨迹 ${sourceTrack[0]}：${sourceTrack[3]} 至 ${sourceTrack[4]}。活动：${sourceTrack[7]}；口罩：${sourceTrack[8]}。`,
        refs: sourceTrack[0],
      },
      {
        time: `${targetTrack[3].replace("T", " ")}–${targetTrack[4].slice(11, 16)}`,
        title: `${task.targetCase} / ${targetPerson} 与指示病例处于同一场所`,
        desc: `轨迹 ${targetTrack[0]} 与 ${sourceTrack[0]} 在同一场所时间重叠 ${minutesBetween(targetTrack[3], targetTrack[4])} 分钟；接触记录 ${contact[0]}：${contact[4]} 至 ${contact[5]}，${contact[7]}，接触时长 ${contact[8]} 分钟。`,
        refs: `${targetTrack[0]}、${contact[0]}`,
      },
      {
        time: "采样检测",
        title: `样本 ${lab[0]} / ${frames.labs.rows[1][0]}`,
        desc: `${task.sourceCase} 与 ${task.targetCase} 的咽拭子核酸检测均为 POSITIVE；Ct 值 ${lab[6]} / ${frames.labs.rows[1][6]}。`,
        refs: `${lab[0]}、${frames.labs.rows[1][0]}`,
      },
      {
        time: "流调核实",
        title: `流调笔录段落 ${epi[3]}`,
        desc: `${epi[4]} ${frames.epi.rows[1][4]} ${frames.epi.rows[2][4]}`,
        refs: `EPI-${task.id.slice(-3)}`,
      },
    ];
  }

  function evidenceFileId(ref) {
    if (ref.startsWith("TRK")) return "track_csv";
    if (ref.startsWith("CT")) return "contact_csv";
    if (ref.startsWith("LAB")) return "lab_pdf";
    if (ref.startsWith("EPI")) return "epi_docx";
    return null;
  }

  function renderEvidenceDossier(task) {
    const frames = evidenceFrames(task);
    const entries = [
      ["persons", "人员信息", "人员信息.csv"],
      ["cases", "病例个案", "病例数据.xlsx · 病例个案表"],
      ["venue", "场所台账", "场所台账.xlsx · 场所表"],
      ["tracks", "活动轨迹", "活动轨迹.csv"],
      ["contacts", "密切接触记录", "密切接触记录.csv"],
      ["labs", "采样检测结果", "实验室检测.pdf · 结构化字段"],
      ["epi", "流调笔录", "流调笔录.docx · 段落"],
    ];
    return `
      <div class="evidence-dossier">
        ${entries.map(([key, title, file]) => {
          const frame = frames[key];
          const cited = frame.rows.filter((row) => task.evidence.includes(String(row[0]))).length;
          return `
            <details class="dossier-section" open>
              <summary><strong>${escapeHtml(title)}</strong><span class="dossier-file">${escapeHtml(file)}</span>${cited ? `<span class="dossier-cited">evidence_refs × ${cited}</span>` : ""}</summary>
              <div class="table-scroll">
                <table class="preview-table detail-table">
                  <thead><tr>${frame.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
                  <tbody>${frame.rows.map((row) => `<tr class="${task.evidence.includes(String(row[0])) ? "cited" : ""}">${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
                </table>
              </div>
            </details>
          `;
        }).join("")}
      </div>
    `;
  }

  function isDefaultInputFile(file) {
    return DEFAULT_INPUT_FILES.some((item) => item.id === file.id);
  }

  function renderServerFilePreview(file, serverFile) {
    const preview = serverFile?.preview;
    if (!preview) {
      return '<div class="empty-preview"><strong>暂无可预览内容</strong><span>后端没有返回该文件的预览结构。</span></div>';
    }
    if (preview.type === "text") {
      const paragraphs = (Array.isArray(preview.paragraphs) ? preview.paragraphs : [])
        .map((line) => typeof line === "string" ? line : String(line.text || ""))
        .filter((line) => line.trim());
      return `
        <article class="doc-preview">
          <h2>${escapeHtml(preview.title || file.name)}</h2>
          ${paragraphs.length ? paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join("") : '<p class="muted-note">文件没有可抽取的文本段落。</p>'}
        </article>`;
    }
    const sheets = Array.isArray(preview.sheets) ? preview.sheets : [];
    if (!sheets.length) {
      return '<div class="empty-preview"><strong>暂无可预览内容</strong><span>文件解析后没有返回表格数据。</span></div>';
    }
    return sheets.map((sheet) => `
      <div class="spreadsheet-preview">
        <div class="sheet-name">${escapeHtml(sheet.name || file.name)}</div>
        <div class="table-scroll">
          <table class="preview-table">
            <thead><tr>${(sheet.columns || []).map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
            <tbody>${(sheet.rows || []).map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>
      </div>`).join("");
  }

  function renderRawPreview(task) {
    const file = state.inputFiles.find((item) => item.id === state.selectedFile);
    if (!file) {
      return '<div class="empty-preview"><strong>文件已删除</strong></div>';
    }
    if (file.customText) {
      return `<pre class="doc-preview">${escapeHtml(file.customText)}</pre>`;
    }
    const dataset = taskDatasetFor(task);
    if (dataset) {
      const serverFiles = Array.isArray(dataset.files) ? dataset.files : [];
      const serverFile = serverFiles.find((item) => item.id === file.id)
        || (!isDefaultInputFile(file) ? serverFiles.find((item) => item.name === file.name) : null);
      if (serverFile) return renderServerFilePreview(file, serverFile);
    }
    if (!isDefaultInputFile(file)) {
      if (!dataset) {
        return '<div class="empty-preview"><strong>正在读取该任务的文件…</strong><span>正在从后端加载该任务自己的上传内容。</span></div>';
      }
      return '<div class="empty-preview"><strong>该文件尚未上传到服务器</strong><span>当前文件只有索引信息，无法预览。请在左侧删除该文件后重新上传，或重新创建任务时选择文件。</span></div>';
    }
    const preview = rawFilePreview(task, file.id);
    if (preview.type === "text") {
      return `
        <article class="doc-preview">
          <h2>${escapeHtml(preview.title)}</h2>
          ${preview.paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
        </article>
      `;
    }
    return `
      <div class="spreadsheet-preview">
        <div class="sheet-name">${escapeHtml(preview.sheet)}</div>
        <div class="table-scroll">
          <table class="preview-table">
            <thead><tr>${preview.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
            <tbody>${preview.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderFileRow(file, removable = true) {
    const selected = state.selectedFile === file.id;
    return `
      <div class="file-row ${selected ? "selected" : ""}">
        <button class="file-main" type="button" data-select-file="${file.id}">
          ${fileGlyph(file.kind || "txt", (file.kind || "txt").toUpperCase())}
          <span class="file-copy"><span class="file-name">${escapeHtml(file.name)}</span><span class="file-subline">${escapeHtml(file.label || "任务输入文件")}</span></span>
        </button>
        ${removable ? `<button class="file-remove" type="button" data-remove-file="${file.id}" aria-label="删除 ${escapeHtml(file.name)}">×</button>` : ""}
      </div>
    `;
  }

  function renderFilePane(task) {
    const editable = canEditTaskFiles();
    const uploads = editable ? state.uploads.map((item) => `
      <div class="upload-item">
        <div class="file-row upload-row">
          ${fileGlyph(item.kind, item.kind.toUpperCase())}
          <span class="file-copy"><span class="file-name">${escapeHtml(item.name)}</span><span class="file-subline">上传中 · ${Math.round(item.progress)}%</span></span>
        </div>
        <div class="upload-progress"><span style="width:${item.progress}%"></span></div>
      </div>
    `).join("") : "";
    return `
      <aside class="workspace-pane files-pane"${editable ? " data-drop-zone" : ""}>
        <div class="pane-bar"><strong>文件</strong><span class="pane-meta">${escapeHtml(task.id)}</span>${editable ? '<button class="pane-link" type="button" data-upload-trigger>上传文件</button>' : ""}</div>
        <div class="file-tree">
          <details class="file-group" open>
            <summary>输入文件<span>${state.inputFiles.length}</span></summary>
            ${uploads}
            ${state.inputFiles.map((file) => renderFileRow(file, editable)).join("")}
          </details>
          <details class="file-group" open>
            <summary>结果<span>1</span></summary>
            ${renderFileRow({ id: "result", name: "candidate_link.md", label: `候选传播链 · ${STATUS_META[task.status]?.label || task.status}`, kind: "md" }, false)}
          </details>
          <p class="file-help">${editable ? "数据管理员与初审/终审人员可上传或删除文件：拖入此区域，或点“上传文件”。支持 xlsx / csv / docx / pdf / txt；鼠标悬停可删除。" : "当前角色只读查看任务输入文件。"}</p>
          <button class="pane-link" type="button" data-nav="templates">模板下载</button>
        </div>
      </aside>
    `;
  }

  function renderChainResult(task) {
    const confirmed = task.status === "CONFIRMED";
    const scoreLines = Object.entries(task.scoreParts).map(([label, [earned, total]]) => `<span><b>${escapeHtml(label)}</b> ${earned}/${total}</span>`).join("");
    const knowledgeInfo = task.lastInference?.knowledge || null;
    const knowledgeHits = Array.isArray(knowledgeInfo?.hits) ? knowledgeInfo.hits : [];
    const sourcePerson = taskSourcePerson(task);
    const targetPerson = taskTargetPerson(task);
    const reviewLabel = hasPerm("link:final_approve") && !hasPerm("link:initial_review") ? "终审" : "初审";
    const field = (label, value, full = false) => `<div class="result-field${full ? " full" : ""}"><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`;
    const pathSteps = buildPathSteps(task);
    const inferredLinks = Array.isArray(task.inferredLinks) ? task.inferredLinks : [];
    const dataset = taskDatasetFor(task);
    const dataCounts = dataset?.normalized ? ["persons", "cases", "venues", "tracks", "contacts", "lab_results", "epi_records"].map((key) => ({ key, count: Array.isArray(dataset.normalized[key]) ? dataset.normalized[key].length : 0 })) : [];
    const hasDatasetCounts = dataCounts.some((item) => item.count > 0);
    const evidenceRefsHtml = `<div class="result-chips">${(Array.isArray(task.evidence) ? task.evidence : []).map((item) => {
      const fileId = evidenceFileId(item);
      return fileId
        ? `<button class="result-chip" type="button" data-select-file="${fileId}">${escapeHtml(item)}</button>`
        : `<code>${escapeHtml(item)}</code>`;
    }).join("")}</div>`;
    return `
      <div class="candidate-preview">
        <div class="candidate-preview-head">
          <div><strong>${confirmed ? "正式传播链结果" : "候选传播链结果"}</strong><span class="mono">${escapeHtml(confirmed ? task.confirmedLinkNo : task.candidateNo)}</span></div>
          <div class="candidate-preview-actions">
            ${canReview() ? `<button class="text-button" type="button" data-ws-view="review">进入${reviewLabel}修改审核 →</button>` : ""}
            <button class="text-button graph-entry" type="button" data-ws-view="graph">查看传播链全图 →</button>
            <button class="text-button map-entry" type="button" data-ws-view="map">${confirmed ? "查看正式链行动路径 →" : "查看候选链行动路径 →"}</button>
          </div>
        </div>
        ${hasDatasetCounts ? `<div class="inference-data-summary"><strong>本次推理数据范围</strong><span>人员 ${dataCounts[0].count} · 病例 ${dataCounts[1].count} · 场所 ${dataCounts[2].count} · 轨迹 ${dataCounts[3].count} · 密接 ${dataCounts[4].count} · 样本 ${dataCounts[5].count} · 笔录 ${dataCounts[6].count}</span><small>来自本任务上传文件，不读取其他任务工作区</small></div>` : ""}
        <section class="result-section">
          <h3>人员传播链</h3>
          <div class="person-chain-line">
            <span><b>${escapeHtml(task.sourceCase)}</b><em>${escapeHtml(sourcePerson)}</em></span>
            <span class="person-chain-arrow">→</span>
            <span><b>${escapeHtml(task.targetCase)}</b><em>${escapeHtml(targetPerson)}</em></span>
          </div>
          <dl class="result-grid">
            ${field("candidate_no", escapeHtml(task.candidateNo))}
            ${field("status", statusLabel(task.status))}
            ${field("source_case_no", escapeHtml(task.sourceCase))}
            ${field("target_case_no", escapeHtml(task.targetCase))}
            ${field("source_person_code", escapeHtml(sourcePerson))}
            ${field("target_person_code", escapeHtml(targetPerson))}
            ${field("relation_type", `${escapeHtml(task.relationType)} · ${escapeHtml(relationLabel(task.relationType))}`)}
            ${field("suggested_generation", escapeHtml(task.generation))}
            ${field("risk_level", escapeHtml(task.riskLevel))}
            ${field("risk_score", `${task.score} / 100`)}
            ${field("model_confidence", `${task.modelConfidence ?? task.score} / 100`)}
            ${task.lastInference?.quality?.candidate_score != null ? field("可信度评分（最近重推理）", `${task.lastInference.quality.candidate_score} / 100 · 阈值 ${task.lastInference.quality.candidate_threshold ?? "—"} · ${task.lastInference.quality.candidate_passed ? "通过" : "未通过"} · 第 ${task.lastInference.quality.score_attempts ?? 0} 次评分`) : ""}
            ${task.lastInference?.privacy ? field("隐私保护（最近推理）", `移除敏感字段 ${task.lastInference.privacy.removedSensitiveFields ?? 0} 项 · 文本掩码 ${task.lastInference.privacy.maskedMatches ?? 0} 处`) : ""}
            ${field("version_no", escapeHtml(task.versionNo))}
            ${field("exposure_start", escapeHtml(task.exposureStart))}
            ${field("exposure_end", escapeHtml(task.exposureEnd))}
            ${field("venue_code", escapeHtml(task.venueCode))}
            ${field("venue_name", escapeHtml(task.venueName))}
          </dl>
        </section>
        ${inferredLinks.length ? `<section class="result-section inferred-links-section">
          <h3>本次 AI 返回的候选传播链（${inferredLinks.length} 条）</h3>
          <p class="evidence-lede">以下为 Agent 本轮返回的全部候选链，按返回顺序展示；当前页面主流程字段展示第 1 条高优先级候选。同场轨迹重叠不等于已确认传播方向，仍需人工审核。</p>
          <div class="inferred-link-list">
            ${inferredLinks.map((link, index) => `<article class="inferred-link-item">
              <div class="inferred-link-head"><strong>#${index + 1} ${escapeHtml(link.source_case_no || "—")} → ${escapeHtml(link.target_case_no || "—")}</strong><span>${escapeHtml(relationLabel(link.relation_type))} · ${escapeHtml(link.risk_level || "UNKNOWN")}</span></div>
              <div class="inferred-link-meta"><span>场所 ${escapeHtml(link.venue_code || "—")}</span><span>${escapeHtml(shortDateTime(link.exposure_start))} 至 ${escapeHtml(shortDateTime(link.exposure_end))}</span><span>证据 ${escapeHtml(Array.isArray(link.evidence_refs) ? link.evidence_refs.join("、") : String(link.evidence_refs || "—"))}</span></div>
              <p>${escapeHtml(link.model_reason || "模型未提供理由")}</p>
              ${Array.isArray(link.rule_hits) && link.rule_hits.length ? `<small>规则命中：${escapeHtml(link.rule_hits.join("、"))}</small>` : ""}
            </article>`).join("")}
          </div>
        </section>` : ""}
        <section class="result-section">
          <h3>传播路径</h3>
          <ol class="path-steps">
            ${pathSteps.map((step) => `<li><time>${escapeHtml(step.time)}</time><div><strong>${escapeHtml(step.title)}</strong><p>${escapeHtml(step.desc)}</p><code>evidence_refs · ${escapeHtml(step.refs)}</code></div></li>`).join("")}
          </ol>
          ${task.pathSummary ? `<p class="path-summary"><b>人工补充/修正路径</b> ${escapeHtml(task.pathSummary)}</p>` : ""}
        </section>
        <section class="result-section">
          <h3>证据链明细（来自上传文件）</h3>
          <p class="evidence-lede">下列为关联人员、病例、场所、轨迹、接触记录、检测结果和流调笔录的原始字段；浅绿色行是被 evidence_refs 引用的记录。</p>
          ${renderEvidenceDossier(task)}
        </section>
        <section class="result-section">
          <h3>证据、规则与模型输出</h3>
          <dl class="result-grid">
            ${field("evidence_refs", evidenceRefsHtml, true)}
            ${field("rule_hits", `<ul class="result-list">${task.ruleHits.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`, true)}
            ${field("counter_evidence", escapeHtml(task.counterEvidence), true)}
            ${field("model_reason", escapeHtml(task.modelReason), true)}
          </dl>
        </section>
        <section class="result-section">
          <h3>评分明细</h3>
          <div class="score-grid">${scoreLines}</div>
        </section>
        ${knowledgeInfo ? `<section class="result-section knowledge-reference-section">
          <h3>知识库引用（最近重推理）</h3>
          <p class="knowledge-lede">检索查询：<code>${escapeHtml(knowledgeInfo.query || "—")}</code> · 命中 ${knowledgeHits.length} 条</p>
          ${knowledgeHits.length ? `<div class="knowledge-hit-list">${knowledgeHits.map((hit) => `<article class="knowledge-hit"><div><strong>${escapeHtml(hit.title || hit.knowledgeId)}</strong><code>${escapeHtml(hit.knowledgeId)}</code></div><span>${escapeHtml(hit.source || "")} · ${escapeHtml(hit.version || "")} · ${escapeHtml(hit.sourceLocation || "")}</span><p>${escapeHtml(hit.snippet || "")}</p></article>`).join("")}</div>` : '<p class="muted-note">本次知识库检索没有命中条目，推理结果未引用知识库内容。</p>'}
        </section>` : ""}
        <section class="result-section">
          <h3>操作建议</h3>
          <ol class="advice-list">${task.measures.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
        </section>
        <p class="muted-note">${confirmed ? "正式链来自 confirmed_link；来源候选链：" + escapeHtml(task.candidateNo) : "候选链只是线索，终审通过前不会写入 confirmed_link。"}</p>
      </div>
    `;
  }

  function relationLabel(value) {
    return { PERSON_TO_PERSON: "人际传播", COMMON_EXPOSURE: "共同暴露", COINCIDENCE: "巧合", UNKNOWN: "未知" }[value] || value;
  }

  function renderPreviewPane(task) {
    const isResult = state.selectedFile === "result";
    const file = state.inputFiles.find((item) => item.id === state.selectedFile);
    const name = isResult ? "candidate_link.md" : file?.name || "无文件";
    return `
      <section class="workspace-pane preview-pane">
        <div class="preview-toolbar">
          <strong>${escapeHtml(name)}</strong>
          <span>${isResult ? "渲染结果" : file ? escapeHtml(file.kind.toUpperCase()) : "文件预览"}</span>
        </div>
        <div class="preview-body">
          ${isResult ? renderChainResult(task) : renderRawPreview(task)}
        </div>
      </section>
    `;
  }

  function llmEvents(task) {
    const rounds = task.score >= 85 ? 2 : 3;
    const events = [];
    for (let round = 1; round <= rounds; round += 1) {
      events.push({ kind: "round", text: `第 ${round} 轮 · 正在推理` });
      events.push({ kind: "tool", text: "调用工具 tool · query_overlap" });
      events.push({ kind: "result", text: "返回 2 条时空交集" });
      events.push({ kind: "tool", text: "调用工具 tool · check_rules" });
      events.push({ kind: "result", text: `规则命中 ${task.ruleHits.length} 项，风险 ${task.risk}` });
      if (round === rounds) {
        events.push({ kind: "tool", text: "调用工具 tool · evaluate_chain_confidence" });
        events.push({ kind: "score", text: `评分中 · 候选链 ${task.score}/100` });
        events.push({ kind: "score", text: task.score >= 85 ? "评分完成 · 达到阈值 85" : "评分完成 · 未达阈值 85，转为人工复核" });
      } else {
        events.push({ kind: "round", text: "候选链证据不足，继续下一轮推理" });
      }
    }
    return events;
  }

  function finishedProgress(task) {
    return {
      taskId: task.id,
      stages: PROGRESS_PHASES.map((phase) => ({
        ...phase,
        status: phase.id === "review" ? (task.status === "CONFIRMED" ? "done" : "running") : "done",
      })),
      llmEvents: llmEvents(task),
      llmExpanded: false,
      finished: true,
      percent: task.status === "CONFIRMED" ? 100 : 97,
    };
  }

  function wait(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  function refreshProgressOnly(task) {
    if (state.wsView !== "workspace") return;
    const old = $("#progressPane");
    if (!old) return;
    old.outerHTML = renderProgressPane(task);
    const timeline = $("#llmTimeline");
    if (timeline) timeline.scrollTop = timeline.scrollHeight;
  }

  function startProgress(task, instant = false, onComplete = null) {
    const token = ++progressToken;
    progressRun = {
      taskId: task.id,
      stages: [],
      llmEvents: [],
      llmExpanded: false,
      finished: false,
      percent: 0,
    };
    if (instant) {
      progressRun = finishedProgress(task);
      refreshProgressOnly(task);
      if (typeof onComplete === "function") onComplete();
      return;
    }
    const active = () => token === progressToken && state.taskId === task.id && $("#workspaceDialog").open;
    void (async () => {
      const firstDurations = [360, 420, 420];
      for (let index = 0; index < 3; index += 1) {
        if (!active()) return;
        progressRun.stages.push({ ...PROGRESS_PHASES[index], status: "running" });
        progressRun.percent = [10, 35, 55][index];
        refreshProgressOnly(task);
        await wait(firstDurations[index]);
        if (!active()) return;
        progressRun.stages[progressRun.stages.length - 1].status = "done";
        progressRun.percent = [25, 50, 70][index];
        refreshProgressOnly(task);
      }
      if (!active()) return;
      progressRun.stages.push({ ...PROGRESS_PHASES[3], status: "running" });
      progressRun.llmExpanded = true;
      progressRun.percent = 74;
      refreshProgressOnly(task);
      const events = llmEvents(task);
      for (const event of events) {
        if (!active()) return;
        progressRun.llmEvents.push(event);
        progressRun.percent = Math.min(92, progressRun.percent + 1);
        refreshProgressOnly(task);
        await wait(190);
      }
      if (!active()) return;
      progressRun.stages[progressRun.stages.length - 1].status = "done";
      progressRun.llmExpanded = false;
      progressRun.percent = 94;
      refreshProgressOnly(task);
      if (!active()) return;
      progressRun.stages.push({ ...PROGRESS_PHASES[4], status: task.status === "CONFIRMED" ? "done" : "running" });
      progressRun.percent = task.status === "CONFIRMED" ? 100 : 97;
      progressRun.finished = true;
      refreshProgressOnly(task);
      if (typeof onComplete === "function") onComplete();
    })();
  }

  function renderProgressStep(stage, task) {
    const shared = (toggle = false) => `
      <span class="step-copy"><span class="step-title">${escapeHtml(stage.title)}</span><span class="step-desc">${escapeHtml(stage.desc)}</span></span>
    `;
    if (stage.id === "llm") {
      const expanded = progressRun.llmExpanded;
      return `
        <li class="progress-step ${stage.status} llm-step">
          <span class="step-marker"></span>
          <div class="step-content">
            <button class="step-toggle" type="button" data-toggle-llm aria-expanded="${expanded}">
              ${shared()}
              <span class="step-chevron">${expanded ? "▾" : "▸"}</span>
            </button>
            ${expanded ? `
              <div class="llm-timeline" id="llmTimeline" aria-label="大模型推理明细">
                ${progressRun.llmEvents.map((event) => `<div class="llm-event ${event.kind}"><span class="llm-dot"></span><span>${escapeHtml(event.text)}</span></div>`).join("")}
              </div>
            ` : ""}
          </div>
          <span class="step-time">${stage.status === "done" ? "完成" : stage.status === "error" ? "错误" : "进行中"}</span>
        </li>
      `;
    }
    return `
      <li class="progress-step ${stage.status}">
        <span class="step-marker"></span>
        <div class="step-content">${shared()}</div>
        <span class="step-time">${stage.status === "done" ? "完成" : stage.status === "error" ? "错误" : "进行中"}</span>
      </li>
    `;
  }

  function renderProgressPane(task) {
    const run = progressRun && progressRun.taskId === task.id ? progressRun : null;
    if (!run || run.stages.length === 0) {
      return `
        <aside class="workspace-pane progress-pane" id="progressPane">
          <div class="pane-bar">
            <span class="pane-title-group"><strong>AI 推理进度</strong><button class="pane-split" type="button" data-toggle-progress title="隐藏推理进度" aria-label="隐藏推理进度">${splitPaneIcon()}</button></span>
          </div>
          <div class="progress-body"><div class="progress-state">等待开始…</div></div>
        </aside>
      `;
    }
    const failed = run.stages.some((stage) => stage.status === "error");
    const stateText = run.finished
      ? task.status === "CONFIRMED" ? "复核完成，正式链已生成" : "等待人工复核"
      : failed ? "真实模型调用失败" : run.realLlm ? `正在等待真实模型 ${run.realLlm.model} 返回…` : "正在处理…";
    const modelNote = run.realLlm
      ? `<small>${escapeHtml(run.realLlm.model)}${run.realLlm.durationMs ? ` · ${(run.realLlm.durationMs / 1000).toFixed(1)} 秒` : ""} · 真实大模型</small>`
      : "";
    return `
      <aside class="workspace-pane progress-pane" id="progressPane">
        <div class="pane-bar">
          <span class="pane-title-group"><strong>AI 推理进度</strong><button class="pane-split" type="button" data-toggle-progress title="隐藏推理进度" aria-label="隐藏推理进度">${splitPaneIcon()}</button></span>
          <span class="pane-meta">${run.percent}%</span>
        </div>
        <div class="progress-body">
          <div class="progress-state">${escapeHtml(stateText)}${modelNote}</div>
          <div class="progress-bar"><span style="width:${run.percent}%"></span></div>
          <ol class="progress-steps">
            ${run.stages.map((stage) => renderProgressStep(stage, task)).join("")}
          </ol>
        </div>
      </aside>
    `;
  }

  function reviewTrail(task) {
    const trail = [];
    if (task.status === "NEED_MORE_INFO") trail.push(["10-22", "退回补充", "待补充轨迹或访谈佐证"]);
    if (["INITIAL_APPROVED", "CONFIRMED"].includes(task.status)) trail.push(["10:18", "初审通过", "研判复核人员 · 进入待终审"]);
    if (task.status === "PENDING_REVIEW") trail.push(["当前", "等待初审", "候选链等待研判复核人员处理"]);
    if (task.status === "INITIAL_APPROVED") trail.push(["当前", "等待终审", `已推送给 ${LEADERS[task.responsibleLeaderIds[0]]?.name || "专家"}`]);
    if (task.status === "CONFIRMED") trail.push(["11:02", "终审通过", `专家 · ${task.confirmedLinkNo}`]);
    return trail;
  }

  function editorValues(task, stage) {
    if (stage === "INITIAL") {
      const contact = evidenceFrames(task).contacts.rows[0];
      return {
        source_case_no: task.sourceCase,
        source_person_code: taskSourcePerson(task),
        target_case_no: task.targetCase,
        target_person_code: taskTargetPerson(task),
        relation_type: task.relationType,
        risk_level: task.riskLevel,
        suggested_generation: String(task.generation),
        risk_score: String(task.score),
        model_confidence: String(task.modelConfidence ?? task.score),
        exposure_start: task.exposureStart,
        exposure_end: task.exposureEnd,
        venue_code: task.venueCode,
        venue_name: task.venueName,
        contact_mode: task.contactMode || contact[7],
        duration_minutes: String(task.contactDurationMinutes ?? contact[8]),
        evidence_refs: task.evidence.join("\n"),
        rule_hits: task.ruleHits.join("\n"),
        counter_evidence: task.counterEvidence,
        model_reason: task.modelReason,
        measures: task.measures.join("\n"),
        path_summary: task.pathSummary || "",
      };
    }
    return {
      source_case_no: task.sourceCase,
      source_person_code: taskSourcePerson(task),
      target_case_no: task.targetCase,
      target_person_code: taskTargetPerson(task),
      relation_type: task.relationType,
      final_risk_level: task.riskLevel === "HIGH" ? "HIGH" : "GENERAL",
      generation: String(task.generation),
      exposure_start: task.exposureStart,
      exposure_end: task.exposureEnd,
      venue_code: task.venueCode,
      venue_name: task.venueName,
      evidence_summary: task.modelReason,
    };
  }

  function renderReviewFields(task, stage) {
    const values = editorValues(task, stage);
    const relationOptions = stage === "INITIAL" ? ["PERSON_TO_PERSON", "COMMON_EXPOSURE", "COINCIDENCE", "UNKNOWN"] : ["PERSON_TO_PERSON", "COMMON_EXPOSURE"];
    const relationSelect = `<select name="relation_type">${relationOptions.map((item) => `<option value="${item}"${values.relation_type === item ? " selected" : ""}>${item} · ${relationLabel(item)}</option>`).join("")}</select>`;
    if (stage === "INITIAL") {
      return `
        <div class="edit-grid">
          <label class="field"><span>来源病例 source_case_no</span><input name="source_case_no" value="${escapeHtml(values.source_case_no)}"></label>
          <label class="field"><span>来源人员 source_person_code</span><input name="source_person_code" value="${escapeHtml(values.source_person_code)}"></label>
          <label class="field"><span>目标病例 target_case_no</span><input name="target_case_no" value="${escapeHtml(values.target_case_no)}"></label>
          <label class="field"><span>目标人员 target_person_code</span><input name="target_person_code" value="${escapeHtml(values.target_person_code)}"></label>
          <label class="field"><span>关系类型 relation_type</span>${relationSelect}</label>
          <label class="field"><span>风险等级 risk_level</span><select name="risk_level">
            ${["HIGH", "GENERAL", "SUSPECTED_COINCIDENCE", "UNKNOWN"].map((item) => `<option value="${item}"${values.risk_level === item ? " selected" : ""}>${item}</option>`).join("")}
          </select></label>
          <label class="field"><span>建议代次 suggested_generation</span><input name="suggested_generation" type="number" min="1" value="${escapeHtml(values.suggested_generation)}"></label>
          <label class="field"><span>风险分数 risk_score</span><input name="risk_score" type="number" min="0" max="100" value="${escapeHtml(values.risk_score)}"></label>
          <label class="field"><span>模型可信度 model_confidence</span><input name="model_confidence" type="number" min="0" max="100" value="${escapeHtml(values.model_confidence)}"></label>
          <label class="field"><span>暴露开始 exposure_start</span><input name="exposure_start" type="datetime-local" value="${escapeHtml(values.exposure_start)}"></label>
          <label class="field"><span>暴露结束 exposure_end</span><input name="exposure_end" type="datetime-local" value="${escapeHtml(values.exposure_end)}"></label>
          <label class="field"><span>场所编号 venue_code</span><input name="venue_code" value="${escapeHtml(values.venue_code)}"></label>
          <label class="field"><span>场所名称 venue_name</span><input name="venue_name" value="${escapeHtml(values.venue_name)}"></label>
          <label class="field"><span>接触方式 contact_mode</span><input name="contact_mode" value="${escapeHtml(values.contact_mode)}"></label>
          <label class="field"><span>接触时长 duration_minutes</span><input name="duration_minutes" type="number" min="0" value="${escapeHtml(values.duration_minutes)}"></label>
          <label class="field full"><span>证据引用 evidence_refs（每行一项）</span><textarea name="evidence_refs">${escapeHtml(values.evidence_refs)}</textarea></label>
          <label class="field full"><span>规则命中 rule_hits（每行一项）</span><textarea name="rule_hits">${escapeHtml(values.rule_hits)}</textarea></label>
          <label class="field full"><span>反向证据 counter_evidence</span><textarea name="counter_evidence">${escapeHtml(values.counter_evidence)}</textarea></label>
          <label class="field full"><span>模型理由 model_reason</span><textarea name="model_reason">${escapeHtml(values.model_reason)}</textarea></label>
          <label class="field full"><span>操作建议 measures（每行一项）</span><textarea name="measures">${escapeHtml(values.measures)}</textarea></label>
          <label class="field full"><span>人工补充传播路径 path_summary（可选）</span><textarea name="path_summary" placeholder="可选：人工补充或修正路径描述">${escapeHtml(values.path_summary)}</textarea></label>
        </div>
      `;
    }
    return `
      <div class="edit-grid">
        <label class="field"><span>来源病例 source_case_no</span><input name="source_case_no" value="${escapeHtml(values.source_case_no)}"></label>
        <label class="field"><span>来源人员 source_person_code</span><input name="source_person_code" value="${escapeHtml(values.source_person_code)}"></label>
        <label class="field"><span>目标病例 target_case_no</span><input name="target_case_no" value="${escapeHtml(values.target_case_no)}"></label>
        <label class="field"><span>目标人员 target_person_code</span><input name="target_person_code" value="${escapeHtml(values.target_person_code)}"></label>
        <label class="field"><span>关系类型 relation_type</span>${relationSelect}</label>
        <label class="field"><span>最终风险 final_risk_level</span><select name="final_risk_level">
          <option value="HIGH"${values.final_risk_level === "HIGH" ? " selected" : ""}>HIGH</option>
          <option value="GENERAL"${values.final_risk_level === "GENERAL" ? " selected" : ""}>GENERAL</option>
        </select></label>
        <label class="field"><span>代次 generation</span><input name="generation" type="number" min="1" value="${escapeHtml(values.generation)}"></label>
        <label class="field"><span>暴露开始 exposure_start</span><input name="exposure_start" type="datetime-local" value="${escapeHtml(values.exposure_start)}"></label>
        <label class="field"><span>暴露结束 exposure_end</span><input name="exposure_end" type="datetime-local" value="${escapeHtml(values.exposure_end)}"></label>
        <label class="field"><span>场所编号 venue_code</span><input name="venue_code" value="${escapeHtml(values.venue_code)}"></label>
        <label class="field"><span>场所名称 venue_name</span><input name="venue_name" value="${escapeHtml(values.venue_name)}"></label>
        <label class="field full"><span>正式链证据摘要 evidence_summary</span><textarea name="evidence_summary">${escapeHtml(values.evidence_summary)}</textarea></label>
      </div>
    `;
  }

  function leaderOptions(task) {
    return task.responsibleLeaderIds.map((id) => LEADERS[id]).filter(Boolean);
  }

  function renderReviewPanel(task) {
    const initialRole = hasPerm("link:initial_review");
    const expertRole = hasPerm("link:final_approve");
    const initialAllowed = initialRole && ["PENDING_REVIEW", "NEED_MORE_INFO"].includes(task.status);
    const expertAllowed = expertRole && task.status === "INITIAL_APPROVED";
    const stage = initialAllowed || (initialRole && !expertRole) ? "INITIAL" : "EXPERT";
    const stageLabel = stage === "INITIAL" ? "初审" : "终审";
    const allowed = stage === "INITIAL" ? initialAllowed : expertAllowed;
    const scoreLine = Object.entries(task.scoreParts).map(([label, [earned, total]]) => `<span><b>${escapeHtml(label)}</b><em>${earned}/${total}</em></span>`).join("");
    const actionHint = allowed
      ? stage === "INITIAL" ? "字段可直接修改；点击通过会按是否修改提交 CONFIRM / MODIFY，点击打回提交 NEED_MORE_INFO。" : "字段可直接修改；点击通过提交 APPROVE，点击打回提交 RETURN。"
      : `当前任务状态为「${STATUS_META[task.status]?.label || task.status}」，不在${stageLabel}环节。`;

    return `
      <div class="subpage review-subpage">
        <div class="subpage-heading">
          <h2>${stageLabel} · 传播链结果模板</h2>
          <p>${escapeHtml(actionHint)}</p>
        </div>
        ${state.pushFeedback && state.pushFeedback.taskId === task.id ? `
          <div class="success-banner" role="status">
            <strong>✓ ${escapeHtml(state.pushFeedback.message)}</strong>
            <span>${escapeHtml(state.pushFeedback.time)} · ${state.pushFeedback.leaderId ? "已生成站内通知，接收人登录后可在消息中看到" : "状态已更新"}</span>
          </div>
        ` : ""}
        <section class="review-basic">
          <div class="basic-title">基本信息</div>
          <div class="review-brief">
            <div><span>候选链</span><strong>${escapeHtml(task.candidateNo)}</strong><em>version_no ${task.versionNo} · 状态 ${STATUS_META[task.status]?.label || task.status}</em></div>
            <div><span>传播关系</span><strong>${escapeHtml(task.sourceCase)} → ${escapeHtml(task.targetCase)}</strong><em>${escapeHtml(relationLabel(task.relationType))} · 代次 ${task.generation}</em></div>
          </div>
        </section>
        <section class="review-section">
          <h3>分数与评分明细</h3>
          <div class="review-score"><strong>${task.score}</strong><span>/ 100 可信度评分</span></div>
          <div class="score-grid">${scoreLine}</div>
        </section>
        <section class="review-section">
          <h3>操作建议</h3>
          <div class="measure-list">${task.measures.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </section>
        <section class="review-section">
          <h3>证据链明细（与工作区预览同一数据）</h3>
          <p class="evidence-lede">审核时可以看到候选链引用的全部关联原始字段：人员、病例、场所、轨迹、接触记录、采样检测和流调笔录。</p>
          ${renderEvidenceDossier(task)}
        </section>
        <form id="reviewForm" data-task-id="${escapeHtml(task.id)}" data-stage="${stage}" data-original="${escapeHtml(JSON.stringify(editorValues(task, stage)))}">
          <section class="review-section">
            <h3>传播链结果（可直接修改）</h3>
            <p class="edit-note"><b>可修改</b>：${stage === "INITIAL" ? "source_case_no、source_person_code、target_case_no、target_person_code、relation_type、risk_level、suggested_generation、risk_score、model_confidence、exposure_start/end、venue_code/name、contact_mode、duration_minutes、evidence_refs、rule_hits、counter_evidence、model_reason、measures、path_summary" : "source_case_no、source_person_code、target_case_no、target_person_code、relation_type、final_risk_level、generation、exposure_start/end、venue_code/name、evidence_summary"}。<b>只读</b>：candidate_no、status、version_no 和原始证据表（原始事实错误请更新文件后重新导入/推理）。</p>
            ${renderReviewFields(task, stage)}
            <label class="field full review-comment"><span>审核意见</span><textarea id="reviewComment" placeholder="填写审核意见、修改说明或退回原因"></textarea></label>
          </section>
          ${allowed ? `
            <div class="review-actions">
              <button class="btn btn-primary" type="button" data-review-submit="pass">通过</button>
              <button class="btn btn-warning" type="button" data-review-submit="return">打回</button>
              <details class="more-actions">
                <summary>其他处理</summary>
                ${stage === "INITIAL" ? '<button class="btn btn-danger" type="button" data-review-action="REJECT" data-stage="INITIAL">驳回</button><button class="btn" type="button" data-review-action="MERGE" data-stage="INITIAL">合并</button>' : '<button class="btn btn-danger" type="button" data-review-action="REJECT" data-stage="EXPERT">驳回</button>'}
              </details>
              <span class="spacer"></span>
              ${canDispatch() ? '<button class="btn btn-quiet" type="button" data-demo-action="dispatch">派发核查任务</button>' : ""}
            </div>
          ` : ""}
        </form>
        ${initialAllowed && stage === "INITIAL" ? `
          <section class="next-stage">
            <h3>推送下一阶段人员</h3>
            <p>仅显示负责本任务病种/领域的终审负责人，可手动选择推送对象。</p>
            <div class="leader-options">
              ${leaderOptions(task).map((leader) => `
                <label class="leader-option">
                  <input type="radio" name="nextLeader" value="${leader.id}">
                  <span class="leader-copy"><strong>${escapeHtml(leader.name)}</strong><span>${escapeHtml(leader.title)}</span><em>${escapeHtml(leader.scope)}</em></span>
                </label>
              `).join("")}
            </div>
            <button class="btn btn-primary" type="button" data-push-next>推送下一阶段</button>
          </section>
        ` : ""}
        <section class="review-section">
          <h3>审核记录</h3>
          <ul class="review-trail">
            ${reviewTrail(task).map(([time, title, desc]) => `<li><time>${escapeHtml(time)}</time><span><strong>${escapeHtml(title)}</strong> ${escapeHtml(desc)}</span></li>`).join("")}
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
          <p>按当前任务生成可下载报告：WORD 为 .doc，EXCEL 为 .xls，PDF 使用浏览器打印为 PDF。</p>
        </div>
        <form class="report-form" data-form="report-demo" data-task-id="${escapeHtml(task.id)}">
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
        <p id="reportFeedback" class="report-feedback ${state.reportFeedback ? (state.reportFeedback.ok ? "ok" : "error") : ""}">${state.reportFeedback ? escapeHtml(state.reportFeedback.message) : "报告会真实生成并下载文件；PDF 会打开新窗口的打印对话框，选择“另存为 PDF”。"}</p>
      </div>
    `;
  }

  function reportHtml(task, reportType, targetNo) {
    const scoreLine = Object.entries(task.scoreParts).map(([label, [earned, total]]) => `${escapeHtml(label)} ${earned}/${total}`).join("；");
    const trail = reviewTrail(task).map(([time, title, desc]) => `${escapeHtml(time)} ${escapeHtml(title)} ${escapeHtml(desc)}`).join("<br>");
    const path = buildPathSteps(task).map((step) => `<li><b>${escapeHtml(step.time)}</b> — ${escapeHtml(step.title)}<br>${escapeHtml(step.desc)}<br><small>证据：${escapeHtml(step.refs)}</small></li>`).join("");
    const rows = [
      ["任务名称", task.title],
      ["任务编号", task.id],
      ["报告类型", reportType],
      ["目标编号", targetNo],
      ["病种", task.diseaseName],
      ["当前状态", STATUS_META[task.status]?.label || task.status],
      ["候选链编号", task.candidateNo],
      ["来源病例 / 人员", `${task.sourceCase} / ${taskSourcePerson(task)}`],
      ["目标病例 / 人员", `${task.targetCase} / ${taskTargetPerson(task)}`],
      ["关系类型", `${task.relationType} · ${relationLabel(task.relationType)}`],
      ["风险等级 / 分数", `${task.riskLabel} · ${task.score} / 100`],
      ["建议代次", task.generation],
      ["暴露时间", `${task.exposureStart} 至 ${task.exposureEnd}`],
      ["场所", `${task.venueName}（${task.venueCode}）`],
      ["评分明细", scoreLine],
      ["证据引用", task.evidence.join("、")],
      ["规则命中", task.ruleHits.join("；")],
      ["反向证据", task.counterEvidence],
      ["模型理由", task.modelReason],
      ["操作建议", task.measures.join("；")],
      ["人工补充路径", task.pathSummary || "—"],
    ];
    const typeLabel = {
      CHAIN_REPORT: "传播链报告",
      CASE_REPORT: "病例报告",
      BATCH_REPORT: "批次报告",
      OVERVIEW_REPORT: "总览报告",
    }[reportType] || reportType;
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(typeLabel)} - ${escapeHtml(task.title)}</title>
<style>
body { margin: 34px 44px; color: #263a4d; font-family: "Microsoft YaHei", "SimSun", Arial, sans-serif; font-size: 12px; line-height: 1.75; }
h1 { font-size: 22px; margin: 0 0 4px; }
h2 { font-size: 14px; margin: 22px 0 8px; border-bottom: 1px solid #a9bac8; padding-bottom: 4px; }
.meta { color: #61788c; font-size: 11px; margin-bottom: 18px; }
table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
th, td { border: 1px solid #bccbd6; padding: 6px 8px; text-align: left; vertical-align: top; }
th { background: #eaf1f6; width: 170px; white-space: nowrap; }
ol { padding-left: 22px; }
li { margin-bottom: 8px; }
.foot { margin-top: 26px; color: #7a8b99; font-size: 10px; border-top: 1px solid #c9d5df; padding-top: 8px; }
</style></head><body>
<h1>${escapeHtml(typeLabel)}</h1>
<div class="meta">${escapeHtml(task.id)}　·　${escapeHtml(task.diseaseName)}　·　${escapeHtml(new Date().toLocaleString("zh-CN", { hour12: false }))}</div>
<table>${rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value ?? "")}</td></tr>`).join("")}</table>
<h2>传播路径</h2><ol>${path}</ol>
<h2>审核记录</h2><p>${trail || "暂无审核记录"}</p>
<p class="foot">本报告由前端原型从当前任务的实际字段生成；所有证据均应可回溯至上传的人员、病例、场所、轨迹、密接、检测与流调笔录。</p>
</body></html>`;
  }

  function downloadReportBlob(filename, html, mime) {
    const blob = new Blob(["\ufeff", html], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportReport(form) {
    const task = currentTask();
    if (!task) return;
    const data = new FormData(form);
    const reportType = String(data.get("reportType") || "CHAIN_REPORT");
    const format = String(data.get("format") || "WORD");
    const targetNo = String(data.get("targetNo") || task.candidateNo);
    const html = reportHtml(task, reportType, targetNo);
    const baseName = `report-${task.id}-${reportType}`;
    let exported = false;
    try {
      if (format === "PDF") {
        const win = window.open("about:blank", "_blank");
        if (!win) {
          downloadReportBlob(`${baseName}-print.html`, html, "text/html;charset=utf-8");
          state.reportFeedback = { ok: true, message: "浏览器拦截了打印窗口，已改为下载可打印的 HTML；用浏览器打开后打印为 PDF。" };
          toast("已下载可打印报告");
          void appendClientAudit("TASK_REPORT_EXPORT", "WORKBENCH_TASK", task.id, {
            taskId: task.id, reportType, format: "PDF(打印HTML)", targetNo,
          });
          render();
          return;
        }
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 500);
        state.reportFeedback = { ok: true, message: "已打开 PDF 打印窗口：选择“另存为 PDF”即可保存报告。" };
        toast("已打开 PDF 打印窗口");
        exported = true;
      } else if (format === "EXCEL") {
        downloadReportBlob(`${baseName}.xls`, html, "application/vnd.ms-excel;charset=utf-8");
        state.reportFeedback = { ok: true, message: `已生成并下载 ${baseName}.xls（Excel 可直接打开）` };
        toast("报告已导出为 Excel");
        exported = true;
      } else {
        downloadReportBlob(`${baseName}.doc`, html, "application/msword;charset=utf-8");
        state.reportFeedback = { ok: true, message: `已生成并下载 ${baseName}.doc（Word 可直接打开）` };
        toast("报告已导出为 Word");
        exported = true;
      }
      if (exported) {
        void appendClientAudit("TASK_REPORT_EXPORT", "WORKBENCH_TASK", task.id, {
          taskId: task.id, reportType, format, targetNo,
        });
      }
      render();
    } catch (error) {
      state.reportFeedback = { ok: false, message: `报告生成失败：${error instanceof Error ? error.message : String(error)}` };
      render();
    }
  }

  function shiftDateText(value, days) {
    const date = new Date(`${value}T00:00:00`);
    date.setDate(date.getDate() + days);
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  const ROUTE_TYPE_LABEL = {
    RESIDENCE: "居住地",
    COMMUNITY: "社区活动中心",
    MALL: "商场",
    MEDICAL: "采样点",
    HOSPITAL: "医疗机构",
    CLOSED_SPACE: "托管/室内场所",
    SCHOOL: "学校",
    RESTAURANT: "餐厅",
  };

  const SIMPLE_ROUTE_PATH_COLORS = ["#b23a2e", "#6a3d9a"];

  const ROUTE_VENUE_GEO = {
    "T20261228-004": { lng: 120.176158, lat: 30.256873, address: "马市街社区北区2号楼" },
    "T20261228-003": { lng: 120.162138, lat: 30.255253, address: "平海路 124 号（湖滨 88 店）" },
    "T20261228-002": { lng: 120.17132, lat: 30.241744, address: "光复路 24 号" },
    "T20261228-001": { lng: 120.201317, lat: 30.236284, address: "富春路 199 号" },
  };

  function staticMovementRouteData(task) {
    const venue = venueDetails(task);
    const venueGeo = ROUTE_VENUE_GEO[task.id] || ROUTE_VENUE_GEO["T20261228-004"];
    const day1 = task.exposureStart.slice(0, 10);
    const day2 = shiftDateText(day1, 1);
    const day3 = shiftDateText(day1, 2);
    const sourceStart = task.exposureStart.slice(11, 16);
    const sourceEnd = task.exposureEnd.slice(11, 16);
    const targetStart = addMinutes(task.exposureStart, 30).slice(11, 16);
    const sourcePerson = taskSourcePerson(task);
    const targetPerson = taskTargetPerson(task);
    const sourceLabel = task.relationType === "COMMON_EXPOSURE" ? "同场暴露人员 A" : "指示病例";
    const targetLabel = task.relationType === "COMMON_EXPOSURE" ? "同场暴露人员 B" : "关联病例";
    const persons = {
      source: { key: "source", code: sourcePerson, caseNo: task.sourceCase, label: sourceLabel, color: "#b54a3d", role: "CASE", routeIndex: 0 },
      target: { key: "target", code: targetPerson, caseNo: task.targetCase, label: targetLabel, color: "#2f73a4", role: "CASE", routeIndex: 1 },
    };
    const homeSource = { name: "湖滨街道东坡路社区（居住地所在社区）", address: "长生路蕙宜村4号（东坡路社区居委会参考点）", lng: 120.165606, lat: 30.257491, type: "RESIDENCE", crowded: false };
    const homeTarget = { name: "湖滨街道吴山路社区（居住地所在社区）", address: "仁和路与浣纱路交叉口东南20米（吴山路社区参考点）", lng: 120.167075, lat: 30.252775, type: "RESIDENCE", crowded: false };
    const mall = { name: "杭州湖滨银泰 in77", address: "延安路258号（龙翔桥地铁站C口附近）", lng: 120.163749, lat: 30.25283, type: "MALL", crowded: true };
    const clinic = { name: "上城区湖滨街道社区卫生服务中心（采样点）", address: "东平巷4号", lng: 120.16993, lat: 30.249728, type: "MEDICAL", crowded: false };
    const mainVenue = {
      name: task.venueName,
      address: venueGeo.address,
      lng: venueGeo.lng,
      lat: venueGeo.lat,
      type: venue.type,
      crowded: ["MALL", "SCHOOL", "RESTAURANT"].includes(venue.type),
    };
    const make = (person, date, start, end, point, activity, evidence, flags = {}) => ({
      person, venue: point.name, date, start, end, ...point, activity, evidence, ...flags,
    });
    const stops = [
      make("source", day1, "08:00", "11:30", homeSource, "居家 / 晨间活动", "流调笔录（演示）"),
      make("target", day1, "09:00", "12:00", homeTarget, "居家 / 上午活动", "流调笔录（演示）"),
      make("source", day1, sourceStart, sourceEnd, mainVenue, "参加场所活动", task.evidence[0] || "活动轨迹", { critical: true }),
      make("target", day1, targetStart, sourceEnd, mainVenue, "同场所活动，轨迹重叠", task.evidence[1] || "活动轨迹", { critical: true }),
      make("source", day1, "16:20", "17:30", mall, "购物、室内停留", "补充轨迹 POI（演示）", { mall: true }),
      make("target", day1, "16:20", "17:30", mall, "购物、室内停留", "补充轨迹 POI（演示）", { mall: true }),
      make("source", day2, "09:30", "09:55", clinic, "咽拭子采样", task.evidence.find((item) => item.startsWith("LAB")) || "采样检测结果（演示）"),
      make("target", day2, "10:05", "10:25", clinic, "咽拭子采样", task.evidence.find((item) => item.startsWith("LAB")) || "采样检测结果（演示）"),
      make("source", day3, "08:00", "18:00", homeSource, "居家健康监测", "流调笔录（演示）"),
      make("target", day3, "08:00", "18:00", homeTarget, "居家健康监测", "流调笔录（演示）"),
    ];
    // Keep the verified coordinates untouched. Marker collisions are handled
    // by AMap.Pixel offsets in mountRouteMap, not by moving POI coordinates.
    ["source", "target"].forEach((personKey) => {
      stops
        .filter((stop) => stop.person === personKey)
        .sort((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`))
        .forEach((stop, index) => { stop.order = index + 1; });
    });
    stops.forEach((stop) => {
      stop.precision = stop.type === "RESIDENCE"
        ? "社区居委会参考点（仅社区级，不定位到户）"
        : "高德 PlaceSearch 公开 POI";
    });
    ["source", "target"].forEach((personKey) => {
      const seen = new Map();
      stops
        .filter((stop) => stop.person === personKey)
        .sort((a, b) => a.order - b.order)
        .forEach((stop) => {
          const key = `${stop.lng.toFixed(6)},${stop.lat.toFixed(6)}`;
          stop.samePlaceOrder = seen.get(key) || 0;
          seen.set(key, stop.samePlaceOrder + 1);
        });
    });
    const venueCatalog = [...new Map(stops.map((stop) => [stop.venue, {
      key: stop.venue,
      code: "",
      name: stop.name,
      address: stop.address || "",
      type: stop.type || "UNKNOWN",
      lng: stop.lng,
      lat: stop.lat,
      precision: stop.precision || "演示地图坐标",
    }])).values()];
    Object.values(persons).forEach((person) => {
      person.stopCount = stops.filter((stop) => stop.person === person.key).length;
    });
    const dayLabels = {
      [day1]: "暴露日 · 重点场所 + 商场停留",
      [day2]: "采样检测 · 同日到访采样点",
      [day3]: "居家隔离 / 健康监测",
    };
    const days = [...new Set(stops.map((stop) => stop.date))].sort().map((date) => ({ date, label: dayLabels[date] || "行动轨迹" }));
    return {
      persons, stops, days, venueCatalog,
      confirmed: task.status === "CONFIRMED",
      linkNo: task.status === "CONFIRMED" ? task.confirmedLinkNo : task.candidateNo,
      datasetMode: false, hasRoleGroups: false, personCount: 2, caseCount: 2, contactCount: 0,
      trackCount: stops.length, venueCount: 5, usedVenueCount: 5, venuesWithoutTracks: [],
    };
  }

  function routeAddressKey(address) {
    return String(address || "").replace(/\s+/g, "").trim();
  }

  function simplifyRouteAddress(address) {
    const text = routeAddressKey(address);
    const masked = text.indexOf("某");
    if (masked > 0) return text.slice(0, masked);
    const district = text.match(/^(.+?[区县])/);
    return district && district[1] !== text ? district[1] : "";
  }

  function fallbackRouteVenueGeo(venue) {
    const seedText = String(venue?.venue_code || venue?.venue_name || venue?.address || "venue");
    let seed = 7;
    for (const character of seedText) seed = ((seed * 31) + character.codePointAt(0)) >>> 0;
    const angle = (seed % 360) * Math.PI / 180;
    const radius = 0.0012 + (seed % 9) * 0.00025;
    return {
      lng: 120.1672 + Math.cos(angle) * radius,
      lat: 30.2555 + Math.sin(angle) * radius * 0.8,
      precision: "未取得场所坐标，使用杭州中心附近近似位置",
      level: "近似",
    };
  }

  function routeVenueGeoFor(venue) {
    const key = routeAddressKey(venue?.address);
    return (key && routeVenueGeoCache.get(key)) || fallbackRouteVenueGeo(venue);
  }

  function routeVenueGeoMap(venues) {
    const result = new Map();
    const groups = new Map();
    (venues || []).forEach((venue) => {
      const geo = routeVenueGeoFor(venue);
      result.set(venue.venue_code, { ...geo });
      const key = `${Number(geo.lng).toFixed(4)},${Number(geo.lat).toFixed(4)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(venue.venue_code);
    });
    // A masked synthetic address may geocode to a street/district centre. Spread
    // venues sharing that centre a little so they remain individually clickable.
    groups.forEach((codes) => {
      if (codes.length < 2) return;
      codes.sort();
      codes.forEach((code, index) => {
        const base = result.get(code);
        if (!base) return;
        const angle = (-Math.PI / 2) + (2 * Math.PI * index) / codes.length;
        const spread = 0.0011;
        result.set(code, {
          ...base,
          lng: base.lng + Math.cos(angle) * spread,
          lat: base.lat + Math.sin(angle) * spread * 0.78,
          precision: `${base.precision} · 同中心多场所已错开显示`,
        });
      });
    });
    return result;
  }

  function geocodeAddressWithAmap(geocoder, address) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        resolve(value);
      };
      const guard = setTimeout(() => finish({ ok: false, error: "地理编码请求超时" }), 10000);
      try {
        geocoder.getLocation(address, (status, result) => {
          const geo = result?.geocodes?.[0];
          if (status !== "complete" || !geo?.location) {
            finish({ ok: false, error: String(status || "no result") });
            return;
          }
          finish({
            ok: true,
            lng: Number(geo.location.lng),
            lat: Number(geo.location.lat),
            level: geo.level || "",
            formatted: geo.formattedAddress || address,
          });
        });
      } catch (error) {
        finish({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
  }

  async function resolveDatasetVenueGeo(venues) {
    const Amap = window.AMap;
    if (!Amap || typeof Amap.Geocoder !== "function") return;
    const geocoder = new Amap.Geocoder();
    const seen = new Set();
    const pending = [];
    (venues || []).forEach((venue) => {
      const key = routeAddressKey(venue.address);
      if (!key || seen.has(key) || routeVenueGeoCache.has(key)) return;
      seen.add(key);
      if (routeVenueGeoRequests.has(key)) {
        pending.push(routeVenueGeoRequests.get(key));
        return;
      }
      const request = (async () => {
        const candidates = [venue.address, simplifyRouteAddress(venue.address)].filter(Boolean);
        const uniqueCandidates = [...new Set(candidates.map(routeAddressKey))];
        for (let index = 0; index < uniqueCandidates.length; index += 1) {
          const address = uniqueCandidates[index];
          const result = await geocodeAddressWithAmap(geocoder, address);
          if (!result.ok) continue;
          const approximate = ["区县", "乡镇", "道路", "开发区", "未知"].includes(result.level);
          const source = index === 0 ? "场所地址地理编码" : "简化场所地址地理编码";
          routeVenueGeoCache.set(key, {
            lng: result.lng,
            lat: result.lat,
            level: result.level,
            formattedAddress: result.formatted,
            precision: `${source}（${result.level || "地址"}${approximate ? " · 街道/城区中心近似" : ""}）`,
          });
          return;
        }
        routeVenueGeoCache.set(key, {
          ...fallbackRouteVenueGeo({ ...venue, address: venue.address }),
          formattedAddress: "",
        });
      })().finally(() => routeVenueGeoRequests.delete(key));
      routeVenueGeoRequests.set(key, request);
      pending.push(request);
    });
    if (pending.length) await Promise.allSettled(pending);
  }

  function routePersonColor(index, role) {
    const hue = Math.round((index * 137.508 + 18) % 360);
    const saturation = role === "CASE" ? 66 : 48;
    const lightness = role === "CASE" ? 42 : 48;
    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
  }

  function routeCasePersonCode(caseNo) {
    return String(caseNo || "").trim().replace(/^C/i, "P");
  }

  function routePersonDisplay(person) {
    if (!person) return "—";
    if (person.role === "CASE") return `${person.caseNo || person.label}（${person.code}）`;
    return `${person.code}（接触者）`;
  }

  function datasetMovementRouteData(task, dataset) {
    const normalized = dataset?.normalized || {};
    const tracks = Array.isArray(normalized.tracks) ? normalized.tracks : [];
    if (!tracks.length) return null;
    const venues = Array.isArray(normalized.venues) ? normalized.venues : [];
    const cases = Array.isArray(normalized.cases) ? normalized.cases : [];
    const venueByCode = new Map(venues.map((venue) => [venue.venue_code, venue]));
    const caseByPerson = new Map();
    cases.forEach((item) => {
      const personCode = routeCasePersonCode(item.case_no);
      if (personCode) caseByPerson.set(personCode, item.case_no);
    });
    const geoByVenue = routeVenueGeoMap(venues);
    const roleByPerson = new Map();
    tracks.forEach((track) => {
      if (track.person_code && track.person_role) {
        roleByPerson.set(track.person_code, String(track.person_role).toUpperCase());
      }
    });
    const personCodes = [...new Set(tracks.map((track) => track.person_code).filter(Boolean))];
    personCodes.sort((left, right) => {
      const leftCase = caseByPerson.has(left) ? 0 : 1;
      const rightCase = caseByPerson.has(right) ? 0 : 1;
      return leftCase - rightCase || left.localeCompare(right);
    });
    const persons = {};
    personCodes.forEach((code, index) => {
      const caseNo = caseByPerson.get(code) || null;
      const role = caseNo ? "CASE" : (roleByPerson.get(code) || "CONTACT");
      persons[code] = {
        key: code,
        code,
        caseNo,
        role,
        label: caseNo || code,
        color: routePersonColor(index, role),
        routeIndex: index,
      };
    });
    const stops = tracks.map((track) => {
      const venue = venueByCode.get(track.venue_code) || {};
      const geo = geoByVenue.get(track.venue_code) || fallbackRouteVenueGeo(venue);
      const startAt = track.start_at || "";
      const endAt = track.end_at || "";
      return {
        person: track.person_code,
        venue: track.venue_code,
        date: startAt.slice(0, 10),
        endDate: endAt.slice(0, 10) || startAt.slice(0, 10),
        start: startAt.slice(11, 16),
        end: endAt.slice(11, 16),
        startAt,
        endAt,
        name: venue.venue_name || track.venue_code || "未知场所",
        address: venue.address || "场所台账未填写地址",
        lng: geo.lng,
        lat: geo.lat,
        type: venue.venue_type || "UNKNOWN",
        crowded: ["SCHOOL", "RESTAURANT", "MALL"].includes(venue.venue_type),
        mall: venue.venue_type === "MALL",
        critical: false,
        activity: track.activity || "轨迹记录",
        evidence: `轨迹 ${track.track_no || "—"} · ${track.evidence_type || "轨迹记录"}`,
        maskStatus: track.mask_status || null,
        precision: geo.precision || "场所台账地址地理编码",
      };
    });
    const caseStops = stops.filter((stop) => persons[stop.person]?.role === "CASE");
    stops.forEach((stop) => {
      stop.critical = caseStops.some((other) => other.person !== stop.person
        && other.venue === stop.venue
        && Date.parse(other.startAt) < Date.parse(stop.endAt)
        && Date.parse(other.endAt) > Date.parse(stop.startAt));
    });
    personCodes.forEach((code) => {
      stops
        .filter((stop) => stop.person === code)
        .sort((left, right) => String(left.startAt).localeCompare(String(right.startAt)))
        .forEach((stop, index) => { stop.order = index + 1; });
    });
    personCodes.forEach((code) => {
      const seen = new Map();
      stops
        .filter((stop) => stop.person === code)
        .sort((left, right) => left.order - right.order)
        .forEach((stop) => {
          const key = `${stop.lng.toFixed(6)},${stop.lat.toFixed(6)}`;
          stop.samePlaceOrder = seen.get(key) || 0;
          seen.set(key, stop.samePlaceOrder + 1);
        });
    });
    const venueCatalog = venues.map((venue) => {
      const geo = geoByVenue.get(venue.venue_code) || fallbackRouteVenueGeo(venue);
      return {
        key: venue.venue_code,
        code: venue.venue_code,
        name: venue.venue_name || venue.venue_code,
        address: venue.address || "",
        type: venue.venue_type || "UNKNOWN",
        lng: geo.lng,
        lat: geo.lat,
        precision: geo.precision || "场所台账地址地理编码",
      };
    });
    personCodes.forEach((code) => {
      persons[code].stopCount = stops.filter((stop) => stop.person === code).length;
    });
    const dayInfo = new Map();
    stops.forEach((stop) => {
      if (!dayInfo.has(stop.date)) dayInfo.set(stop.date, { count: 0, people: new Set() });
      const info = dayInfo.get(stop.date);
      info.count += 1;
      info.people.add(stop.person);
    });
    const days = [...dayInfo.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, info]) => ({ date, label: `${info.count} 条轨迹 · ${info.people.size} 人` }));
    const usedVenues = new Set(stops.map((stop) => stop.venue));
    const venuesWithoutTracks = venues
      .filter((venue) => !usedVenues.has(venue.venue_code))
      .map((venue) => `${venue.venue_name || venue.venue_code}（${venue.venue_code}）`);
    const caseCount = Object.values(persons).filter((person) => person.role === "CASE").length;
    return {
      persons,
      stops,
      days,
      venueCatalog,
      confirmed: task.status === "CONFIRMED",
      linkNo: task.status === "CONFIRMED" ? task.confirmedLinkNo : task.candidateNo,
      datasetMode: true,
      hasRoleGroups: caseCount > 0 && caseCount < personCodes.length,
      personCount: personCodes.length,
      caseCount,
      contactCount: personCodes.length - caseCount,
      trackCount: stops.length,
      venueCount: venues.length,
      usedVenueCount: usedVenues.size,
      venuesWithoutTracks,
    };
  }

  function buildRouteVenueGroups(data) {
    return (data.venueCatalog || []).map((venue) => ({
      ...venue,
      visits: data.stops.filter((stop) => stop.venue === venue.key),
    }));
  }

  function routeVenueGroupsForDay(data, day) {
    return (data.venueGroups || []).map((venue) => {
      const visits = day === "all" ? venue.visits : venue.visits.filter((stop) => stop.date === day);
      const casePeople = new Set(visits.filter((stop) => data.persons[stop.person]?.role === "CASE").map((stop) => stop.person));
      const contactPeople = new Set(visits.filter((stop) => data.persons[stop.person]?.role !== "CASE").map((stop) => stop.person));
      return {
        ...venue,
        visits,
        trackCount: visits.length,
        caseCount: casePeople.size,
        contactCount: contactPeople.size,
      };
    });
  }

  function routeCandidateList(task) {
    const inferred = Array.isArray(task.inferredLinks) ? task.inferredLinks : [];
    if (inferred.length) return inferred;
    return [{
      candidate_no: task.candidateNo || "CL-1",
      source_case_no: task.sourceCase || null,
      target_case_no: task.targetCase || null,
      relation_type: task.relationType || "UNKNOWN",
      risk_level: task.riskLevel || "UNKNOWN",
      exposure_start: task.exposureStart || null,
      exposure_end: task.exposureEnd || null,
      venue_code: task.venueCode || null,
      venue_name: task.venueName || null,
      evidence_refs: Array.isArray(task.evidence) ? task.evidence : [],
    }];
  }

  function routeCandidateIndex(candidates) {
    const index = Number(state.mapChainIndex);
    return Number.isInteger(index) && index >= 0 && index < candidates.length ? index : 0;
  }

  function routePersonKeyForCase(data, caseNo) {
    if (!caseNo) return null;
    const person = Object.values(data.persons).find((item) => item.caseNo === caseNo);
    if (person) return person.key;
    const fallback = routeCasePersonCode(caseNo);
    return data.persons[fallback] ? fallback : null;
  }

  function routeCandidatePeople(data, candidate) {
    const people = [];
    [candidate?.source_case_no, candidate?.target_case_no].forEach((caseNo) => {
      const person = routePersonKeyForCase(data, caseNo);
      if (person && !people.includes(person)) people.push(person);
    });
    return people;
  }

  function routeSelectedDay(data) {
    return state.mapDay === "all" || data.days.some((day) => day.date === state.mapDay) ? state.mapDay : "all";
  }

  function routeFocusFor(task, data, day) {
    const candidates = routeCandidateList(task);
    const candidateIndex = routeCandidateIndex(candidates);
    const candidate = candidates[candidateIndex] || null;
    let people = [];
    if (state.mapTab === "chain" && candidate) {
      people = routeCandidatePeople(data, candidate);
    } else if (state.mapTab === "people" && state.mapPerson !== "all" && data.persons[state.mapPerson]) {
      people = [state.mapPerson];
    }
    const allStops = people.length ? data.stops.filter((stop) => people.includes(stop.person)) : [];
    const stops = allStops
      .filter((stop) => day === "all" || stop.date === day)
      .sort((left, right) => String(left.startAt || `${left.date}T${left.start}`)
        .localeCompare(String(right.startAt || `${right.date}T${right.start}`)));
    const legs = buildRouteLegs(stops);
    return {
      candidates, candidateIndex, candidate, people, allStops, stops,
      legs, navLegs: legs.filter((leg) => !leg.crossDay),
    };
  }

  function movementRouteData(task) {
    const dataset = taskDatasetFor(task);
    const datasetData = dataset ? datasetMovementRouteData(task, dataset) : null;
    const data = datasetData || staticMovementRouteData(task);
    data.venueGroups = buildRouteVenueGroups(data);
    return data;
  }

  function routeMapScene(task, data) {
    const day = routeSelectedDay(data);
    const focus = routeFocusFor(task, data, day);
    const venueGroups = routeVenueGroupsForDay(data, day);
    const selectedVenue = state.mapTab === "venues" && state.mapVenue !== "all"
      ? venueGroups.find((venue) => venue.key === state.mapVenue) || null
      : null;
    const visibleVenues = state.mapTab === "venues"
      ? (selectedVenue ? [selectedVenue] : venueGroups)
      : venueGroups.filter((venue) => venue.trackCount > 0);
    return { day, focus, venueGroups, selectedVenue, visibleVenues };
  }

  function routeHeatStops(data, scene) {
    let stops = data.stops.filter((stop) => scene.day === "all" || stop.date === scene.day);
    if (state.mapTab === "venues" && scene.selectedVenue) {
      stops = stops.filter((stop) => stop.venue === scene.selectedVenue.key);
    }
    return stops;
  }

  function routeSimplePersonLabel(person) {
    if (!person) return "未选择";
    if (person.role === "CASE") return `病例 ${person.caseNo || person.code}`;
    return `接触者 ${person.code || person.label}`;
  }

  function routeSimpleDateWindow(data) {
    const dates = data.days.map((day) => day.date);
    if (!dates.length) {
      return { dates: [], start: "", end: "", startIndex: 0, endIndex: 0, all: true };
    }
    let start = state.mapDateStart && dates.includes(state.mapDateStart) ? state.mapDateStart : dates[0];
    let end = state.mapDateEnd && dates.includes(state.mapDateEnd) ? state.mapDateEnd : dates[dates.length - 1];
    if (start > end) [start, end] = [end, start];
    const startIndex = dates.indexOf(start);
    const endIndex = dates.indexOf(end);
    return {
      dates, start, end, startIndex, endIndex,
      all: startIndex === 0 && endIndex === dates.length - 1,
    };
  }

  function routeSimpleInWindow(stop, window) {
    return !window.dates.length || (stop.date >= window.start && stop.date <= window.end);
  }

  function routeDefaultPathPair(task, data) {
    const people = [];
    const add = (code) => {
      if (code && data.persons[code] && !people.includes(code)) people.push(code);
    };
    const candidate = routeCandidateList(task)[0];
    if (candidate) routeCandidatePeople(data, candidate).forEach(add);
    if (people.length < 2) {
      [task.sourceCase, task.targetCase].forEach((caseNo) => add(routePersonKeyForCase(data, caseNo)));
    }
    if (people.length < 2) {
      Object.values(data.persons)
        .filter((person) => person.role === "CASE")
        .sort((left, right) => (left.routeIndex || 0) - (right.routeIndex || 0))
        .forEach((person) => add(person.key));
    }
    return [people[0] || null, people[1] || null];
  }

  function routeSelectedPathPeople(task, data) {
    const defaults = routeDefaultPathPair(task, data);
    const first = data.persons[state.mapPathA] ? state.mapPathA : defaults[0];
    const second = data.persons[state.mapPathB] ? state.mapPathB : defaults[1];
    return [first || null, second || null];
  }

  function routeSimplePaths(task, data, window) {
    return routeSelectedPathPeople(task, data).map((code, index) => {
      const person = code ? data.persons[code] : null;
      const stops = person
        ? data.stops
          .filter((stop) => stop.person === code && routeSimpleInWindow(stop, window))
          .slice()
          .sort((left, right) => routeStopTimeKey(left).localeCompare(routeStopTimeKey(right)))
        : [];
      return {
        code,
        person,
        color: SIMPLE_ROUTE_PATH_COLORS[index],
        stops,
      };
    });
  }

  function routeConvexHull(points) {
    const unique = [...new Map(points.map((point) => [
      `${Number(point[0]).toFixed(7)},${Number(point[1]).toFixed(7)}`,
      [Number(point[0]), Number(point[1])],
    ])).values()].sort((left, right) => left[0] - right[0] || left[1] - right[1]);
    if (unique.length <= 2) return unique;
    const cross = (origin, left, right) => (
      (left[0] - origin[0]) * (right[1] - origin[1])
      - (left[1] - origin[1]) * (right[0] - origin[0])
    );
    const lower = [];
    unique.forEach((point) => {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
        lower.pop();
      }
      lower.push(point);
    });
    const upper = [];
    unique.slice().reverse().forEach((point) => {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
        upper.pop();
      }
      upper.push(point);
    });
    lower.pop();
    upper.pop();
    return lower.concat(upper);
  }

  function routeBufferedHull(points, radius = 0.0007) {
    if (!points.length) return [];
    const expanded = [];
    points.forEach(([lng, lat]) => {
      for (let index = 0; index < 12; index += 1) {
        const angle = (2 * Math.PI * index) / 12;
        expanded.push([
          lng + Math.cos(angle) * radius,
          lat + Math.sin(angle) * radius * 0.82,
        ]);
      }
    });
    return routeConvexHull(expanded);
  }

  function routeSimpleRegions(data, window) {
    const casePoints = [];
    const contactPoints = [];
    const caseStops = [];
    const contactStops = [];
    data.stops.forEach((stop) => {
      if (!routeSimpleInWindow(stop, window)) return;
      const role = data.persons[stop.person]?.role;
      const point = [Number(stop.lng), Number(stop.lat)];
      if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return;
      if (role === "CASE") {
        casePoints.push(point);
        caseStops.push(stop);
      } else if (role === "CONTACT") {
        contactPoints.push(point);
        contactStops.push(stop);
      }
    });
    return {
      casePoints,
      contactPoints,
      caseHull: routeBufferedHull(casePoints),
      contactHull: routeBufferedHull(contactPoints),
      caseTracks: caseStops.length,
      contactTracks: contactStops.length,
    };
  }

  function routeDuration(stop) {
    let duration = 0;
    const startMs = Date.parse(stop.startAt || "");
    const endMs = Date.parse(stop.endAt || "");
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      duration = Math.round((endMs - startMs) / 60000);
    } else {
      const toMinutes = (value) => { const [hours, minutes] = String(value || "0:0").split(":").map(Number); return (hours || 0) * 60 + (minutes || 0); };
      duration = Math.max(0, toMinutes(stop.end) - toMinutes(stop.start));
    }
    return duration >= 60 ? `${(duration / 60).toFixed(duration % 60 === 0 ? 0 : 1)} 小时` : `${duration} 分钟`;
  }

  function routeTimeMinutes(value) {
    if (!value) return null;
    const parts = String(value).split(":").map(Number);
    if (parts.some((part) => Number.isNaN(part))) return null;
    return parts[0] * 60 + (parts[1] || 0);
  }

  function stopOverlapsTime(stop, from, to) {
    const start = routeTimeMinutes(from);
    const end = routeTimeMinutes(to);
    if (start === null && end === null) return true;
    const stopStart = routeTimeMinutes(stop.start);
    const stopEnd = routeTimeMinutes(stop.end);
    return (start === null || stopEnd >= start) && (end === null || stopStart <= end);
  }

  function buildHeatPoints(stops) {
    const buckets = new Map();
    stops.forEach((stop) => {
      const key = `${stop.lng.toFixed(6)},${stop.lat.toFixed(6)}`;
      if (!buckets.has(key)) buckets.set(key, { lng: stop.lng, lat: stop.lat, count: 0, people: new Set(), names: new Set() });
      const bucket = buckets.get(key);
      bucket.count += 1;
      bucket.people.add(stop.person);
      bucket.names.add(stop.name);
    });
    return [...buckets.values()].map((bucket) => ({ ...bucket, people: [...bucket.people], names: [...bucket.names] }));
  }

  const ROUTE_PLAN_MODES = {
    walking: { label: "步行", service: "Walking" },
    driving: { label: "驾车", service: "Driving" },
    line: { label: "直线示意", service: "" },
  };

  function routeStopTimeKey(stop) {
    return stop.startAt || `${stop.date}T${stop.start}`;
  }

  function routeLegKey(leg) {
    return `${leg.person}|${routeStopTimeKey(leg.from)}|${routeStopTimeKey(leg.to)}`;
  }

  function buildRouteLegs(shown) {
    const legs = [];
    const personKeys = [...new Set(shown.map((stop) => stop.person))];
    personKeys.forEach((personKey) => {
      const stops = shown
        .filter((stop) => stop.person === personKey)
        .sort((left, right) => routeStopTimeKey(left).localeCompare(routeStopTimeKey(right)));
      for (let index = 0; index < stops.length - 1; index += 1) {
        legs.push({
          person: stops[index].person,
          date: stops[index].date,
          from: stops[index],
          to: stops[index + 1],
          crossDay: stops[index].date !== stops[index + 1].date,
        });
      }
    });
    return legs;
  }

  function formatRouteDistance(meters) {
    return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
  }

  function formatRouteMinutes(seconds) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    return `${minutes} 分钟`;
  }

  function clearRoutePlayback() {
    if (routePlaybackTimer) {
      clearInterval(routePlaybackTimer);
      routePlaybackTimer = null;
    }
    const replayButton = document.querySelector("[data-simple-route-replay]");
    if (replayButton) {
      replayButton.textContent = "▶ 重演";
    }
  }

  function toggleRoutePlayback(button) {
    if (routePlaybackTimer) {
      clearRoutePlayback();
      if (button) button.textContent = "▶ 播放路线";
      toast("已停止路线回放");
      return;
    }
    const task = currentTask();
    const map = routeMapInstance;
    if (!task || !map || !routeMapInfoWindow) {
      toast("地图尚未加载，暂时不能播放路线");
      return;
    }
    const data = movementRouteData(task);
    const scene = routeMapScene(task, data);
    const focus = scene.focus;
    if (focus.people.length !== 1) {
      toast("请先在“人员”页签选择一名具体人员，再播放其路线");
      return;
    }
    const stops = focus.stops
      .slice()
      .sort((left, right) => routeStopTimeKey(left).localeCompare(routeStopTimeKey(right)));
    if (stops.length < 2) {
      toast("当前焦点不足两个站点，无法播放路线");
      return;
    }
    let index = 0;
    if (button) button.textContent = "■ 停止回放";
    const showStop = () => {
      if (!routeMapInstance) {
        clearRoutePlayback();
        return;
      }
      const stop = stops[index];
      routeMapInfoWindow.setContent(`<div class="route-info-shell">${routeInfoHtml(stop, data)}</div>`);
      routeMapInfoWindow.open(map, [stop.lng, stop.lat]);
      map.setZoomAndCenter(16, [stop.lng, stop.lat]);
      index += 1;
      if (index >= stops.length) {
        clearRoutePlayback();
        const currentButton = document.querySelector("[data-toggle-route-playback]");
        if (currentButton) currentButton.textContent = "▶ 播放路线";
        toast("路线回放完成");
      }
    };
    showStop();
    routePlaybackTimer = setInterval(showStop, 1500);
  }

  function planRouteLeg(AMap, leg, mode) {
    const serviceName = ROUTE_PLAN_MODES[mode]?.service;
    const startedAt = Date.now();
    const cacheKey = `${mode}|${leg.from.lng.toFixed(6)},${leg.from.lat.toFixed(6)}|${leg.to.lng.toFixed(6)},${leg.to.lat.toFixed(6)}`;
    if (routePlanCache.has(cacheKey)) {
      return Promise.resolve(routePlanCache.get(cacheKey));
    }
    return new Promise((resolve) => {
      const Service = serviceName ? AMap[serviceName] : null;
      if (typeof Service !== "function") {
        resolve({ ok: false, error: `高德${ROUTE_PLAN_MODES[mode]?.label || mode}路线插件未加载` });
        return;
      }
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (value.ok) routePlanCache.set(cacheKey, value);
        resolve(value);
      };
      const guard = setTimeout(() => finish({ ok: false, error: "路线规划请求超时" }), 12000);
      const callback = (status, result) => {
        clearTimeout(guard);
        const route = result?.routes?.[0];
        if (status !== "complete" || !route) {
          finish({ ok: false, error: String(status || "no route") });
          return;
        }
        const path = (route.steps || []).flatMap((step) => (Array.isArray(step.path) ? step.path : [])).map((point) =>
          point && point.lng !== undefined ? [Number(point.lng), Number(point.lat)] : [Number(point[0]), Number(point[1])]);
        if (!path.length) {
          finish({ ok: false, error: "路线规划没有返回折线" });
          return;
        }
        finish({ ok: true, path, distance: Number(route.distance) || 0, time: Number(route.time) || 0, elapsedMs: Date.now() - startedAt });
      };
      try {
        const service = new Service({ hideMarkers: true });
        service.search(new AMap.LngLat(leg.from.lng, leg.from.lat), new AMap.LngLat(leg.to.lng, leg.to.lat), callback);
      } catch (error) {
        clearTimeout(guard);
        finish({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
  }

  function routeDisplayType(stop) {
    if (stop.mall) return "人多重点场所";
    if (stop.critical) return "重点暴露节点";
    return ROUTE_TYPE_LABEL[stop.type] || stop.type;
  }

  async function navigateRouteLeg(index, mode) {
    const task = currentTask();
    if (!task) return;
    const data = movementRouteData(task);
    const scene = routeMapScene(task, data);
    const leg = scene.focus.navLegs?.[index];
    if (!leg) {
      toast("当前焦点没有这段可导航的同日路段");
      return;
    }
    const legKey = routeLegKey(leg);
    const routeMode = mode === "driving" ? "driving" : "walking";
    try {
      const AMap = await ensureAmap();
      let result = await planRouteLeg(AMap, leg, routeMode);
      if (!result.ok) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        result = await planRouteLeg(AMap, leg, routeMode);
      }
      if (!result.ok) {
        toast(`${ROUTE_PLAN_MODES[routeMode].label}单段导航失败：${result.error || "未返回路线"}`);
        return;
      }
      const current = currentTask();
      if (!current) return;
      const stillThere = routeMapScene(current, movementRouteData(current)).focus.navLegs
        ?.some((item) => routeLegKey(item) === legKey);
      if (!stillThere) return;
      const approximate = [leg.from.precision, leg.to.precision]
        .some((text) => /近似|街道|城区中心|简化/.test(String(text || "")));
      state.mapNavigatedLeg = {
        key: legKey,
        mode: routeMode,
        path: result.path,
        distance: result.distance,
        time: result.time,
        approximate,
      };
      renderWorkspaceDialog();
      toast(`${ROUTE_PLAN_MODES[routeMode].label}单段导航已生成${approximate ? "（坐标近似，仅供示意）" : ""}`);
    } catch (error) {
      toast(`单段导航失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function renderRouteStopList(data, stopList) {
    return stopList.map((stop) => {
      const originalIndex = data.stops.indexOf(stop);
      const person = data.persons[stop.person];
      return `
        <button class="route-stop-item ${stop.critical ? "is-critical" : ""} ${stop.crowded ? "is-crowded" : ""}" type="button" data-route-stop="${originalIndex}">
          <time>${escapeHtml(stop.date.slice(5))} ${escapeHtml(stop.start)}–${escapeHtml(stop.end)}</time>
          <span><b>${stop.order}. ${escapeHtml(stop.name)}</b><em><i style="background:${person.color}"></i>${escapeHtml(person.label)} · ${escapeHtml(routeDisplayType(stop))}</em></span>
        </button>`;
    }).join("");
  }

  function routeVenueName(data, code, fallback) {
    const venue = (data.venueCatalog || []).find((item) => item.code === code);
    return venue?.name || fallback || code || "—";
  }

  function routeRiskLabel(value) {
    return {
      HIGH: "高风险",
      GENERAL: "一般风险",
      SUSPECTED_COINCIDENCE: "疑似巧合",
      UNKNOWN: "待定",
    }[value] || value || "未知";
  }

  function routeCandidateTitle(candidate) {
    if (!candidate) return "未选择候选链";
    return `${candidate.source_case_no || "来源待定"} → ${candidate.target_case_no || "目标待定"}`;
  }

  function renderRouteDatasetStrip(data, focus) {
    return `
      <div class="route-dataset-strip">
        <span><b>${data.personCount}</b>人员</span>
        <span><b>${data.trackCount}</b>轨迹</span>
        <span><b>${data.venueCount}</b>场所</span>
        <span><b>${focus.people.length}</b>当前焦点</span>
      </div>`;
  }

  function renderRouteTabs(data, focus) {
    const tabs = [
      ["chain", "传播链", focus.candidates.length],
      ["people", "人员", data.personCount],
      ["venues", "场所", data.venueCount],
    ];
    return `
      <div class="route-map-tabs" role="tablist" aria-label="行动路径对象">
        ${tabs.map(([key, label, count]) => `<button class="route-map-tab ${state.mapTab === key ? "active" : ""}" type="button" role="tab" aria-selected="${state.mapTab === key ? "true" : "false"}" data-map-tab="${key}"><strong>${label}</strong><span>${count}</span></button>`).join("")}
      </div>`;
  }

  function renderRouteChainChoices(data, focus) {
    return `
      <div class="map-choice-list route-chain-list">
        ${focus.candidates.map((candidate, index) => {
          const active = index === focus.candidateIndex;
          const venue = routeVenueName(data, candidate.venue_code, candidate.venue_name);
          const when = candidate.exposure_start ? shortDateTime(candidate.exposure_start) : "暴露时间待定";
          return `<button class="map-choice-item ${active ? "active" : ""}" type="button" data-map-chain="${index}" aria-pressed="${active ? "true" : "false"}">
            <span class="map-choice-index">${String(index + 1).padStart(2, "0")}</span>
            <span class="map-choice-main"><strong>${escapeHtml(routeCandidateTitle(candidate))}</strong><em>${escapeHtml(venue)} · ${escapeHtml(when)}</em></span>
            <small>${escapeHtml(routeRiskLabel(candidate.risk_level))}</small>
          </button>`;
        }).join("")}
      </div>`;
  }

  function renderRoutePeopleChoices(data) {
    const roleValue = String(state.mapRole || "all").toLowerCase();
    const role = ["case", "contact"].includes(roleValue) ? roleValue : "all";
    const query = String(state.mapPeopleQuery || "");
    const queryLower = query.trim().toLowerCase();
    const persons = Object.values(data.persons)
      .sort((left, right) => (left.routeIndex || 0) - (right.routeIndex || 0))
      .filter((person) => role === "all" || (role === "case" ? person.role === "CASE" : person.role !== "CASE"));
    const visibleCount = persons.filter((person) => {
      const haystack = `${person.label} ${person.code} ${person.caseNo || ""}`.toLowerCase();
      return !queryLower || haystack.includes(queryLower);
    }).length;
    return `
      <div class="map-choice-tools">
        ${data.hasRoleGroups ? `<div class="route-role-filter" role="tablist" aria-label="按人员类型筛选">
          <button class="route-person-button ${role === "all" ? "active" : ""}" type="button" data-map-role="all">全部 ${data.personCount}</button>
          <button class="route-person-button ${role === "case" ? "active" : ""}" type="button" data-map-role="case">病例 ${data.caseCount}</button>
          <button class="route-person-button ${role === "contact" ? "active" : ""}" type="button" data-map-role="contact">接触者 ${data.contactCount}</button>
        </div>` : ""}
        <label class="route-person-search">
          <span>搜索</span>
          <input type="search" value="${escapeHtml(query)}" placeholder="病例号 / 人员编号" aria-label="搜索人员病例号或编号" data-map-people-query>
        </label>
      </div>
      <div class="map-choice-list route-people-list" data-map-person-list>
        ${persons.map((person) => {
          const haystack = `${person.label} ${person.code} ${person.caseNo || ""}`.toLowerCase();
          const hidden = queryLower && !haystack.includes(queryLower);
          const active = state.mapPerson === person.key;
          return `<button class="map-choice-item map-person-choice ${active ? "active" : ""}" type="button" data-map-person="${escapeHtml(person.key)}" data-map-person-row data-search="${escapeHtml(haystack)}" aria-pressed="${active ? "true" : "false"}" ${hidden ? "hidden" : ""}>
            <i class="map-person-dot" style="background:${person.color}"></i>
            <span class="map-choice-main"><strong>${escapeHtml(routePersonDisplay(person))}</strong><em>${person.role === "CASE" ? "病例" : "接触者"} · ${person.stopCount || 0} 条轨迹${person.caseNo && person.caseNo !== person.code ? ` · ${escapeHtml(person.code)}` : ""}</em></span>
          </button>`;
        }).join("")}
        <p class="map-empty-note" data-map-person-empty ${visibleCount > 0 ? "hidden" : ""}>没有匹配的人员。</p>
      </div>`;
  }

  function renderRouteVenueChoices(data, venueGroups, selectedVenue, day) {
    const prefix = day === "all" ? "" : `${day.slice(5)} `;
    return `
      <div class="map-choice-list route-venue-list">
        ${venueGroups.map((venue) => {
          const active = selectedVenue?.key === venue.key;
          const meta = venue.trackCount
            ? `${prefix}病例 ${venue.caseCount} · 接触者 ${venue.contactCount} · ${venue.trackCount} 条轨迹`
            : "台账有记录，暂无行动轨迹";
          return `<button class="map-choice-item map-venue-choice ${active ? "active" : ""}" type="button" data-map-venue="${escapeHtml(venue.key)}" aria-pressed="${active ? "true" : "false"}">
            <span class="map-choice-index">${escapeHtml(venue.code || "场所")}</span>
            <span class="map-choice-main"><strong>${escapeHtml(venue.name)}</strong><em>${escapeHtml(meta)}</em></span>
          </button>`;
        }).join("")}
      </div>`;
  }

  function applyMapPeopleSearch() {
    const input = document.querySelector("[data-map-people-query]");
    if (!input) return;
    const query = String(input.value || "").trim().toLowerCase();
    state.mapPeopleQuery = input.value || "";
    let visible = 0;
    document.querySelectorAll("[data-map-person-row]").forEach((row) => {
      const matches = !query || String(row.dataset.search || "").includes(query);
      row.hidden = !matches;
      if (matches) visible += 1;
    });
    const empty = document.querySelector("[data-map-person-empty]");
    if (empty) empty.hidden = visible > 0;
  }

  function renderRouteFocusCard(data, focus) {
    if (!focus.people.length) {
      return `<p class="map-empty-note">当前未选择具体人员；地图仅显示各场所聚合并统计人数。</p>`;
    }
    const candidate = focus.candidate;
    const title = state.mapTab === "chain" && candidate
      ? routeCandidateTitle(candidate)
      : focus.people.map((code) => routePersonDisplay(data.persons[code])).join("、");
    const personCode = focus.people[0];
    const person = data.persons[personCode];
    const exposure = state.mapTab === "chain" && candidate?.exposure_start
      ? `${shortDateTime(candidate.exposure_start)}${candidate.exposure_end ? `–${shortDateTime(candidate.exposure_end).slice(11)}` : ""} · ${routeVenueName(data, candidate.venue_code, candidate.venue_name)}`
      : `${focus.allStops.length} 条轨迹 · ${routePersonDisplay(person)}`;
    const canPlay = focus.people.length === 1 && focus.stops.length >= 2;
    return `
      <div class="map-focus-card">
        <div class="map-focus-card-head"><strong>当前焦点</strong><span>${focus.people.length} / ${data.personCount} 人 · ${state.mapDay === "all" ? "全部日期" : state.mapDay}</span></div>
        <h4>${escapeHtml(title)}</h4>
        <p>${escapeHtml(exposure)}</p>
        <div class="map-focus-people">${focus.people.map((code) => {
          const focusPerson = data.persons[code];
          return `<span><i style="background:${focusPerson.color}"></i>${escapeHtml(routePersonDisplay(focusPerson))}</span>`;
        }).join("")}</div>
        <div class="map-focus-actions">
          <span>地图只画这 ${focus.people.length} 人路径，其他 ${data.personCount - focus.people.length} 人按场所聚合显示。</span>
          <button class="route-playback-button" type="button" data-toggle-route-playback ${canPlay ? "" : "disabled"} title="${canPlay ? "按时间顺序播放当前人员路线" : "先选择一名具体人员，且至少有两个时间节点"}">${canPlay ? "▶ 播放路线" : "选择单人后可播放"}</button>
        </div>
      </div>`;
  }

  function renderRouteFocusNodes(data, focus) {
    if (!focus.people.length) return "";
    if (!focus.stops.length) return `<p class="map-empty-note">当前焦点在所选日期没有时间节点。</p>`;
    return `
      <div class="route-side-heading"><strong>${state.mapDay === "all" ? "全部时间节点" : "当日时间节点"}</strong><span>${focus.stops.length} 个</span></div>
      <div class="route-stop-list">${renderRouteStopList(data, focus.stops)}</div>`;
  }

  function renderRouteLegList(data, focus) {
    if (!focus.people.length) return "";
    const navLegs = focus.navLegs || [];
    if (!navLegs.length) {
      return `<div class="route-nav-block">
        <div class="route-side-heading"><strong>单段导航</strong><span>0 段</span></div>
        <p class="map-empty-note">当前焦点没有同一天相邻站点，因此没有可导航路段；跨日连线只做顺序示意。</p>
      </div>`;
    }
    return `
      <div class="route-nav-block">
        <div class="route-side-heading"><strong>单段导航</strong><span>${navLegs.length} 段</span></div>
        <p class="route-nav-hint">只对同一天相邻站点选择一段导航；跨日虚线只表示先后顺序，不参与导航。</p>
        <div class="route-nav-list">
          ${navLegs.map((leg, index) => {
            const key = routeLegKey(leg);
            const navigation = state.mapNavigatedLeg?.key === key ? state.mapNavigatedLeg : null;
            const person = data.persons[leg.person];
            const modeLabel = navigation ? (ROUTE_PLAN_MODES[navigation.mode]?.label || navigation.mode) : "";
            return `<div class="route-nav-item ${navigation ? "active" : ""}">
              <div class="route-nav-main">
                <strong><i style="background:${person.color}"></i>${escapeHtml(routePersonDisplay(person))} · 第 ${leg.from.order} 站 → 第 ${leg.to.order} 站</strong>
                <em>${escapeHtml(leg.date.slice(5))} ${escapeHtml(leg.from.start)} ${escapeHtml(leg.from.name)} → ${escapeHtml(leg.to.start)} ${escapeHtml(leg.to.name)}</em>
              </div>
              <div class="route-nav-actions">
                <button class="route-nav-button ${navigation?.mode === "walking" ? "active" : ""}" type="button" data-map-nav-index="${index}" data-map-nav-mode="walking">步行</button>
                <button class="route-nav-button ${navigation?.mode === "driving" ? "active" : ""}" type="button" data-map-nav-index="${index}" data-map-nav-mode="driving">驾车</button>
              </div>
              ${navigation ? `<small class="route-nav-result">${modeLabel} · ${formatRouteDistance(navigation.distance)} · ${formatRouteMinutes(navigation.time)}${navigation.approximate ? " · 坐标近似，仅供示意" : ""}</small>` : ""}
            </div>`;
          }).join("")}
        </div>
      </div>`;
  }

  function renderRouteVenueDetail(data, venue, day) {
    if (!venue) {
      return `<p class="map-empty-note">从上方场所清单选择一个场所，查看到访人员和具体时间节点；点击人员可切换到其完整路线。</p>`;
    }
    const byPerson = new Map();
    venue.visits.forEach((stop) => {
      if (!byPerson.has(stop.person)) byPerson.set(stop.person, []);
      byPerson.get(stop.person).push(stop);
    });
    const visitors = [...byPerson.entries()]
      .map(([person, visits]) => ({ person: data.persons[person], visits: visits.slice().sort((left, right) => routeStopTimeKey(left).localeCompare(routeStopTimeKey(right))) }))
      .filter((item) => item.person)
      .sort((left, right) => {
        const roleOrder = (left.person.role === "CASE" ? 0 : 1) - (right.person.role === "CASE" ? 0 : 1);
        return roleOrder || left.person.key.localeCompare(right.person.key);
      });
    return `
      <div class="map-focus-card venue-detail-card">
        <div class="map-focus-card-head"><strong>${escapeHtml(venue.code || "场所")}</strong><span>${day === "all" ? "全部日期" : day} · ${venue.trackCount} 条轨迹</span></div>
        <h4>${escapeHtml(venue.name)}</h4>
        <p>${escapeHtml(venue.address || "台账未填写地址")} · ${escapeHtml(ROUTE_TYPE_LABEL[venue.type] || venue.type)}</p>
        <p class="map-venue-counts">病例 ${venue.caseCount} 人 · 接触者 ${venue.contactCount} 人 · ${venue.trackCount} 条轨迹</p>
      </div>
      <div class="route-side-heading"><strong>到访人员</strong><span>${visitors.length} 人</span></div>
      <div class="map-visitor-list">
        ${visitors.length ? visitors.map(({ person, visits }) => {
          const times = visits.slice(0, 4).map((stop) => `${stop.date.slice(5)} ${stop.start}–${stop.end}`).join("、");
          const more = visits.length > 4 ? ` 等 ${visits.length} 次` : "";
          return `<button class="map-visitor-item" type="button" data-map-person="${escapeHtml(person.key)}">
            <i style="background:${person.color}"></i>
            <span><strong>${escapeHtml(routePersonDisplay(person))}</strong><em>${visits.length} 次到访 · ${escapeHtml(times)}${more}</em></span>
          </button>`;
        }).join("") : '<p class="map-empty-note">该场所台账暂无行动轨迹记录。</p>'}
      </div>`;
  }

  function renderRouteMapPanel(task) {
    if (!["chain", "people", "venues"].includes(state.mapTab)) state.mapTab = "chain";
    const data = movementRouteData(task);
    const scene = routeMapScene(task, data);
    const { day, focus, venueGroups } = scene;
    let selectedVenue = scene.selectedVenue;
    if (state.mapTab === "venues" && state.mapVenue !== "all" && !selectedVenue) {
      state.mapVenue = "all";
      selectedVenue = null;
    }
    state.mapDay = day;
    state.mapChainIndex = focus.candidateIndex;
    const timeFrom = state.mapTimeFrom || "";
    const timeTo = state.mapTimeTo || "";
    const heatStops = routeHeatStops(data, scene).filter((stop) => stopOverlapsTime(stop, timeFrom, timeTo));
    const heatPoints = buildHeatPoints(heatStops);
    const heatScope = state.mapTab === "venues" && selectedVenue ? selectedVenue.name : (day === "all" ? "全部日期" : day);
    const focusLabel = state.mapTab === "chain"
      ? `当前焦点：候选链 ${focus.candidateIndex + 1}/${focus.candidates.length}（${focus.people.length} 人）`
      : state.mapTab === "people"
        ? (focus.people.length ? `当前焦点：${routePersonDisplay(data.persons[focus.people[0]])}` : "当前焦点：未选择人员")
        : (selectedVenue ? `当前焦点：${selectedVenue.name}` : "当前焦点：场所总览");
    let tabContent = "";
    if (state.mapTab === "chain") {
      tabContent = `${renderRouteChainChoices(data, focus)}
        ${focus.people.length ? `${renderRouteFocusCard(data, focus)}${renderRouteFocusNodes(data, focus)}${renderRouteLegList(data, focus)}` : '<p class="map-empty-note">所选候选链没有匹配到输入人员，请切换到“人员”查看上传人员，或重新运行 AI 推理。</p>'}`;
    } else if (state.mapTab === "people") {
      tabContent = `${renderRoutePeopleChoices(data)}
        ${focus.people.length ? `${renderRouteFocusCard(data, focus)}${renderRouteFocusNodes(data, focus)}${renderRouteLegList(data, focus)}` : '<p class="map-empty-note">从上方人员列表选择一人；地图将只画该人员的路径，其他人员按场所聚合。</p>'}`;
    } else {
      tabContent = `${renderRouteVenueChoices(data, venueGroups, selectedVenue, day)}
        ${data.venuesWithoutTracks.length ? `<p class="route-coverage-note">场所台账 ${data.venueCount} 个，其中无轨迹记录：${escapeHtml(data.venuesWithoutTracks.join("、"))}。</p>` : ""}
        ${renderRouteVenueDetail(data, selectedVenue, day)}`;
    }
    return `
      <div class="subpage route-map-page">
        <div class="subpage-heading route-map-heading">
          <div>
            <h2>${data.datasetMode ? "行动路径 · 聚焦视图" : "感染人员行动路径"}</h2>
            <p>${data.confirmed ? "正式链" : "候选链"} ${escapeHtml(data.linkNo || "")} · ${focusLabel} · 全量 ${data.personCount} 人 / ${data.trackCount} 条轨迹 / ${data.venueCount} 个场所（${data.usedVenueCount} 个有轨迹）。当前只展开焦点人员路径，其余人员按场所聚合并统计人数。</p>
          </div>
          <span class="route-map-kind ${data.confirmed ? "confirmed" : ""}">${data.confirmed ? "正式链 ACTIVE" : "候选链"}</span>
        </div>
        <div class="route-view-toolbar">
          <div class="route-view-toggles">
            <button class="route-view-toggle ${state.map3D ? "active" : ""}" type="button" data-toggle-map-3d aria-pressed="${state.map3D ? "true" : "false"}">3D 倾斜</button>
            <button class="route-view-toggle ${state.mapHeat ? "active" : ""}" type="button" data-toggle-map-heat aria-pressed="${state.mapHeat ? "true" : "false"}" title="按当前日期、场所和时段显示系统内轨迹密度；不是现场实时客流。">到访热度</button>
          </div>
          <form class="route-time-filter" data-form="map-time-filter">
            <span>热度时段</span>
            <input type="time" name="timeFrom" value="${escapeHtml(timeFrom)}" aria-label="热度时段开始">
            <b>—</b>
            <input type="time" name="timeTo" value="${escapeHtml(timeTo)}" aria-label="热度时段结束">
            <button class="btn btn-small" type="submit">应用</button>
            <button class="btn btn-small" type="button" data-reset-map-time>全天</button>
          </form>
        </div>
        ${state.mapHeat ? `<p class="route-heat-caption" data-heat-points="${heatPoints.length}"><b>到访热度</b>：${escapeHtml(heatScope)} 当前时段内 ${heatStops.length} 条系统内轨迹记录，${heatPoints.length} 个点位。颜色越亮表示记录越密集，<em>不是现场实时客流</em>。</p>` : ""}
        <div class="route-day-strip" role="tablist" aria-label="按天查看行动路径">
          <button class="route-day-button ${day === "all" ? "active" : ""}" type="button" data-map-day="all"><strong>全部</strong><span>${data.days.length} 天完整路径</span></button>
          ${data.days.map((item) => `<button class="route-day-button ${day === item.date ? "active" : ""}" type="button" data-map-day="${item.date}"><strong>${escapeHtml(item.date.slice(5))}</strong><span>${escapeHtml(item.label)}</span></button>`).join("")}
        </div>
        <div class="route-map-layout">
          <aside class="route-map-side">
            ${renderRouteDatasetStrip(data, focus)}
            ${renderRouteTabs(data, focus)}
            ${state.mapTab !== "venues" ? '<div class="route-line-legend"><span><i class="route-line solid"></i>同日相邻·可单段导航</span><span><i class="route-line dashed"></i>跨日顺序·仅示意</span></div>' : ""}
            <div class="route-map-tab-panel">${tabContent}</div>
            <p class="route-map-note">地图只绘制当前焦点人员路径；所有 ${data.personCount} 名人员、${data.trackCount} 条轨迹仍可通过“人员 / 场所”页签选择查看。${data.datasetMode
              ? "场所坐标由台账地址经高德地理编码得到；含“某”的合成地址只能定位到街道/城区中心，仅用于演示，不代表真实住址。"
              : "旧演示任务没有上传内容，保留静态地图。"}跨日虚线只表示时间先后顺序，不参与单段导航。</p>
          </aside>
          <div class="route-map-stage">
            <div id="routeMap" class="route-map-canvas"><div class="route-map-loading">正在加载高德地图…</div></div>
            <div id="routeMapError" class="route-map-error" hidden></div>
          </div>
        </div>
      </div>
    `;
  }

  function disposeRouteMap() {
    clearRoutePlayback();
    if (routeMapHeatmap) {
      try { routeMapHeatmap.setMap(null); } catch (error) { /* heat layer already detached */ }
      routeMapHeatmap = null;
    }
    if (routeMapInstance) {
      try { routeMapInstance.destroy(); } catch (error) { /* map already detached */ }
      routeMapInstance = null;
    }
    routeMapMarkers = [];
    routeMapInfoWindow = null;
  }

  function ensureAmap() {
    if (window.AMap) return Promise.resolve(window.AMap);
    if (amapLoadPromise) return amapLoadPromise;
    const config = window.AMAP_CONFIG || {};
    if (!config.key) {
      return Promise.reject(new Error("未配置高德地图 Key，请参考 map-config.example.js 创建 map-config.js"));
    }
    amapLoadPromise = new Promise((resolve, reject) => {
      window._AMapSecurityConfig = { ...(window._AMapSecurityConfig || {}), securityJsCode: config.securityJsCode || "" };
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(config.key)}&plugin=AMap.HeatMap,AMap.Walking,AMap.Driving,AMap.Geocoder`;
      script.onload = () => {
        if (window.AMap) resolve(window.AMap);
        else { amapLoadPromise = null; reject(new Error("高德地图脚本已加载，但 AMap 对象不可用")); }
      };
      script.onerror = () => { amapLoadPromise = null; reject(new Error("高德地图脚本加载失败，请检查网络或 Key 域名限制")); };
      document.head.appendChild(script);
    });
    return amapLoadPromise;
  }

  function routeInfoHtml(stop, data) {
    const person = data.persons[stop.person];
    const sameSpotRecords = data.stops.filter((item) => item.name === stop.name && item.date === stop.date
      && stopOverlapsTime(item, state.mapTimeFrom, state.mapTimeTo));
    const sameSpotPeople = [...new Set(sameSpotRecords.map((item) => data.persons[item.person].label))];
    return `
      <div class="route-info-window">
        <div class="route-info-title"><strong>${escapeHtml(stop.name)}</strong><span class="${stop.crowded ? "crowded" : stop.critical ? "critical" : ""}">${escapeHtml(routeDisplayType(stop))}</span></div>
        <dl>
          <dt>顺序</dt><dd>${escapeHtml(person.label)} 第 ${stop.order} 站</dd>
          <dt>时间</dt><dd>${escapeHtml(stop.date)} ${escapeHtml(stop.start)}–${escapeHtml(stop.end)} · 停留 ${escapeHtml(routeDuration(stop))}</dd>
          <dt>同点位记录</dt><dd>${sameSpotRecords.length} 条系统内到访/暴露记录 · ${sameSpotPeople.length} 人（当前日期与热度时段）</dd>
          <dt>人员</dt><dd>${escapeHtml(routePersonDisplay(person))}</dd>
          <dt>活动</dt><dd>${escapeHtml(stop.activity)}</dd>
          <dt>地址</dt><dd>${escapeHtml(stop.address)}</dd>
          <dt>坐标精度</dt><dd>${escapeHtml(stop.precision || "高德 PlaceSearch 公开 POI")}</dd>
          <dt>场所类型</dt><dd>${escapeHtml(ROUTE_TYPE_LABEL[stop.type] || stop.type)}${stop.crowded ? " · 人多重点场所" : ""}</dd>
          <dt>口罩</dt><dd>${escapeHtml(stop.maskStatus ? ({ NO: "未戴口罩", YES: "已戴口罩", PARTIAL: "部分防护" }[stop.maskStatus] || stop.maskStatus) : (stop.critical || stop.mall ? "未戴口罩" : "—"))}</dd>
          <dt>证据</dt><dd>${escapeHtml(stop.evidence)}</dd>
        </dl>
      </div>
    `;
  }

  function routeMarkerHtml(stop, index, person, compact = false) {
    const classes = ["route-pin", stop.crowded || stop.mall ? "is-crowded" : "", stop.critical ? "is-critical" : ""].filter(Boolean).join(" ");
    return `
      <div class="${classes}${compact ? " route-pin-compact" : ""}" data-route-pin="${index}" title="${escapeHtml(routePersonDisplay(person))} · ${escapeHtml(stop.name)} · ${escapeHtml(stop.date.slice(5))} ${escapeHtml(stop.start)}">
        <span class="route-pin-dot" style="background:${person.color}">${stop.order}</span>
        ${compact ? "" : `<span class="route-pin-copy"><b>${escapeHtml(stop.name)}</b><em>${escapeHtml(stop.date.slice(5))} ${escapeHtml(stop.start)} · ${escapeHtml(routeDisplayType(stop))}</em></span>`}
      </div>
    `;
  }

  function routeMarkerOffset(stop, person, data, compact) {
    if (!data.datasetMode) {
      return { x: person.key === "source" ? -45 : 45, y: -46 * (stop.samePlaceOrder || 0) };
    }
    if (!compact) {
      return {
        x: (person.routeIndex || 0) % 2 === 0 ? -28 : 28,
        y: -36 * (stop.samePlaceOrder || 0),
      };
    }
    const angle = ((person.routeIndex || 0) * 137.5) * Math.PI / 180;
    const radius = 12 + ((person.routeIndex || 0) % 6) * 4;
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius - 18 * (stop.samePlaceOrder || 0),
    };
  }

  function routeVenueMarkerHtml(venue, active = false) {
    const title = venue.code ? `${venue.code} ${venue.name}` : venue.name;
    const label = venue.code || venue.name;
    const meta = venue.trackCount
      ? `病例${venue.caseCount}·接触${venue.contactCount}`
      : "无轨迹";
    return `
      <div class="route-venue-pin ${venue.trackCount ? "" : "is-empty"} ${active ? "active" : ""}" data-map-venue-pin="${escapeHtml(venue.key)}" title="${escapeHtml(`${title} · ${venue.trackCount} 条轨迹 · ${venue.precision || "场所聚合"}`)}">
        <b>${escapeHtml(label)}</b>
        <em>${escapeHtml(meta)}</em>
      </div>`;
  }

  async function mountRouteMap(task) {
    const token = ++routeMapGeneration;
    const container = $("#routeMap");
    if (!container) return;
    try {
      const AMap = await ensureAmap();
      if (token !== routeMapGeneration || !$("#routeMap") || state.wsView !== "map" || state.taskId !== task.id) return;
      const dataset = taskDatasetFor(task);
      if (dataset && Array.isArray(dataset.normalized?.venues) && dataset.normalized.venues.length) {
        await resolveDatasetVenueGeo(dataset.normalized.venues);
      }
      if (token !== routeMapGeneration || !$("#routeMap") || state.wsView !== "map" || state.taskId !== task.id) return;
      const data = movementRouteData(task);
      const scene = routeMapScene(task, data);
      const focusStops = state.mapTab === "venues" ? [] : scene.focus.stops;
      if (scene.visibleVenues.length === 0 && focusStops.length === 0) {
        container.innerHTML = '<div class="route-map-loading">当前日期没有路径节点</div>';
        return;
      }
      disposeRouteMap();
      container.innerHTML = "";
      const use3D = state.map3D === true;
      routeMapInstance = new AMap.Map("routeMap", {
        zoom: 14,
        center: [120.1672, 30.2555],
        mapStyle: "amap://styles/light",
        viewMode: use3D ? "3D" : "2D",
        pitch: use3D ? 46 : 0,
        rotation: use3D ? -10 : 0,
        rotateEnable: use3D,
        pitchEnable: use3D,
        showBuildingBlock: use3D,
      });
      const map = routeMapInstance;
      container.dataset.viewMode = use3D ? "3D" : "2D";
      if (typeof map.getPitch === "function") container.dataset.pitch = String(Math.round(map.getPitch()));
      routeMapInfoWindow = new AMap.InfoWindow({ isCustom: true, offset: new AMap.Pixel(0, -12) });
      map.on("click", () => {
        if (routeMapInfoWindow) routeMapInfoWindow.close();
      });
      const markerByIndex = new Map();
      const venueMarkers = [];
      const focusMarkers = [];
      scene.visibleVenues.forEach((venue) => {
        const marker = new AMap.Marker({
          position: [venue.lng, venue.lat],
          anchor: "top-center",
          offset: new AMap.Pixel(0, 16),
          content: routeVenueMarkerHtml(venue, state.mapTab === "venues" && scene.selectedVenue?.key === venue.key),
          zIndex: 100,
        });
        marker.on("click", () => {
          state.mapTab = "venues";
          state.mapVenue = venue.key;
          state.mapPerson = "all";
          state.mapDay = scene.day;
          state.mapNavigatedLeg = null;
          withViewTransition(renderWorkspaceDialog);
        });
        map.add(marker);
        routeMapMarkers.push(marker);
        venueMarkers.push(marker);
      });
      const compactMarkers = data.datasetMode && scene.focus.people.length > 1;
      focusStops.forEach((stop) => {
        const index = data.stops.indexOf(stop);
        const person = data.persons[stop.person];
        const offset = routeMarkerOffset(stop, person, data, compactMarkers);
        const marker = new AMap.Marker({
          position: [stop.lng, stop.lat],
          anchor: "bottom-center",
          offset: new AMap.Pixel(offset.x, offset.y),
          content: routeMarkerHtml(stop, index, person, compactMarkers),
          zIndex: stop.critical ? 130 : stop.crowded || stop.mall ? 120 : 110,
        });
        marker.on("click", () => {
          routeMapInfoWindow.setContent(`<div class="route-info-shell">${routeInfoHtml(stop, data)}</div>`);
          routeMapInfoWindow.open(map, marker.getPosition());
        });
        map.add(marker);
        routeMapMarkers.push(marker);
        focusMarkers.push(marker);
        markerByIndex.set(index, marker);
      });
      if (state.mapHeat === true) {
        if (typeof AMap.HeatMap !== "function") {
          throw new Error("高德热力图插件未加载，不能显示到访热度");
        }
        const heatPoints = buildHeatPoints(routeHeatStops(data, scene)
          .filter((stop) => stopOverlapsTime(stop, state.mapTimeFrom, state.mapTimeTo)));
        if (heatPoints.length) {
          routeMapHeatmap = new AMap.HeatMap(map, {
            radius: 44,
            opacity: [0, 0.72],
            zIndex: 60,
            gradient: { 0.15: "#4b9bd8", 0.4: "#42c8b1", 0.65: "#ffd25a", 0.85: "#ff9351", 1: "#d9483b" },
            ...(use3D ? { "3d": { heightScale: 1.4, heightMax: 80 } } : {}),
          });
          routeMapHeatmap.setDataSet({
            max: Math.max(1, ...heatPoints.map((point) => point.count)),
            data: heatPoints.map((point) => ({ lng: point.lng, lat: point.lat, count: point.count })),
          });
        }
      }
      document.querySelectorAll("[data-route-stop]").forEach((button) => {
        button.addEventListener("click", () => {
          const index = Number(button.dataset.routeStop);
          const stop = data.stops[index];
          const marker = markerByIndex.get(index);
          if (stop && marker) {
            routeMapInfoWindow.setContent(`<div class="route-info-shell">${routeInfoHtml(stop, data)}</div>`);
            routeMapInfoWindow.open(map, marker.getPosition());
            map.setZoomAndCenter(17, [stop.lng, stop.lat]);
          }
        });
      });
      const routePolylines = [];
      scene.focus.legs.forEach((leg) => {
        const person = data.persons[leg.person];
        const navigation = state.mapNavigatedLeg?.key === routeLegKey(leg) ? state.mapNavigatedLeg : null;
        const path = navigation?.path?.length
          ? navigation.path
          : [[leg.from.lng, leg.from.lat], [leg.to.lng, leg.to.lat]];
        const line = new AMap.Polyline({
          path,
          strokeColor: person?.color || "#52738b",
          strokeWeight: leg.crossDay ? 2.2 : navigation ? 5 : 3.5,
          strokeOpacity: leg.crossDay ? 0.52 : 0.9,
          strokeStyle: leg.crossDay ? "dashed" : "solid",
          showDir: true,
          zIndex: leg.crossDay ? 70 : navigation ? 90 : 80,
        });
        map.add(line);
        routePolylines.push(line);
      });
      const fitTargets = focusMarkers.length
        ? [...focusMarkers, ...routePolylines]
        : venueMarkers;
      map.setFitView(fitTargets, false, [70, 70, 70, 70], 16);
    } catch (error) {
      if (token !== routeMapGeneration) return;
      const message = error instanceof Error ? error.message : String(error);
      const errorBox = $("#routeMapError");
      if (errorBox) {
        errorBox.hidden = false;
        errorBox.innerHTML = `<strong>高德地图暂不可用</strong><span>${escapeHtml(message)}</span><span>左侧时间节点列表仍可查看路径数据。</span>`;
      }
      const loading = container?.querySelector(".route-map-loading");
      if (loading) loading.textContent = "地图加载失败，详见右侧提示。";
    }
  }

  function routePersonSelectOptions(data, selectedCode) {
    const groups = [
      ["病例", Object.values(data.persons).filter((person) => person.role === "CASE")],
      ["接触者", Object.values(data.persons).filter((person) => person.role !== "CASE")],
    ];
    return groups
      .filter(([, people]) => people.length)
      .map(([label, people]) => `<optgroup label="${label}">${people
        .slice()
        .sort((left, right) => (left.routeIndex || 0) - (right.routeIndex || 0))
        .map((person) => `<option value="${escapeHtml(person.key)}" ${person.key === selectedCode ? "selected" : ""}>${escapeHtml(routeSimplePersonLabel(person))}</option>`)
        .join("")}</optgroup>`)
      .join("");
  }

  function routeSimpleNodes(data, paths) {
    const nodes = [];
    paths.forEach((path) => {
      if (!path.person) return;
      path.stops.forEach((stop) => nodes.push({ stop, person: path.person, color: path.color }));
    });
    nodes.sort((left, right) => (
      routeStopTimeKey(left.stop).localeCompare(routeStopTimeKey(right.stop))
      || String(left.stop.person).localeCompare(String(right.stop.person))
    ));
    return nodes;
  }

  function renderSimpleRouteNodes(data, nodes) {
    if (!nodes.length) {
      return '<p class="route-simple-side-empty">当前日期范围内没有时间节点。</p>';
    }
    return nodes.map(({ stop, person, color }) => {
      const index = data.stops.indexOf(stop);
      return `<button class="route-simple-node" type="button" data-simple-route-node="${index}">
        <time>${escapeHtml(stop.date.slice(5))} ${escapeHtml(stop.start)}–${escapeHtml(stop.end)}</time>
        <span><i style="background:${color}"></i><b>${stop.order}. ${escapeHtml(stop.name)}</b><em>${escapeHtml(routeSimplePersonLabel(person))}</em></span>
      </button>`;
    }).join("");
  }

  function renderSimpleRouteMapPanel(task) {
    const data = movementRouteData(task);
    const range = routeSimpleDateWindow(data);
    const paths = routeSimplePaths(task, data, range);
    const nodes = routeSimpleNodes(data, paths);
    const routeMode = ROUTE_PLAN_MODES[state.mapRouteMode] ? state.mapRouteMode : "walking";
    state.mapRouteMode = routeMode;
    const routeSummaryInitial = routeMode === "line"
      ? "直线示意（未调用高德路线规划）"
      : `正在调用高德${ROUTE_PLAN_MODES[routeMode].label}路线规划…`;
    const dateScopedStops = data.stops.filter((stop) => routeSimpleInWindow(stop, range));
    const heatStops = dateScopedStops.filter((stop) => stopOverlapsTime(stop, state.mapTimeFrom, state.mapTimeTo));
    const heatPoints = buildHeatPoints(heatStops);
    const startPercent = range.dates.length > 1 ? (range.startIndex / (range.dates.length - 1)) * 100 : 0;
    const endPercent = range.dates.length > 1 ? (range.endIndex / (range.dates.length - 1)) * 100 : 100;
    const rangeText = range.all ? "全部时间" : `${range.start.slice(5)} 至 ${range.end.slice(5)}`;
    const heatScope = range.all ? "全部日期" : `${range.start.slice(5)} 至 ${range.end.slice(5)}`;
    const timelineHtml = `
      <div class="route-simple-timeline">
        <div class="route-timeline-head">
          <span>时间范围</span>
          <strong data-map-range-readout>${escapeHtml(rangeText)}</strong>
          <button class="route-timeline-reset" type="button" data-reset-simple-map-range ${range.all ? "hidden" : ""}>全部时间</button>
        </div>
        ${range.dates.length > 1 ? `
          <div class="route-timeline-track" style="--route-range-start:${startPercent}%;--route-range-end:${endPercent}%">
            <div class="route-timeline-rail"></div>
            <div class="route-timeline-selection"></div>
            <input type="range" min="0" max="${range.dates.length - 1}" step="1" value="${range.startIndex}" data-map-timeline-start aria-label="时间范围开始">
            <input type="range" min="0" max="${range.dates.length - 1}" step="1" value="${range.endIndex}" data-map-timeline-end aria-label="时间范围结束">
          </div>
          <div class="route-timeline-ticks" style="grid-template-columns:repeat(${range.dates.length},minmax(0,1fr))">
            ${range.dates.map((date) => `<span>${escapeHtml(date.slice(5))}</span>`).join("")}
          </div>
        ` : `<p class="route-timeline-single">${escapeHtml(range.dates[0] || "暂无日期")} · 当前任务只有一天记录</p>`}
      </div>`;
    return `
      <div class="subpage route-simple-page">
        <div class="route-simple-head">
          <div>
            <h2>行动路径</h2>
          </div>
          <div class="route-simple-legend" aria-label="活动范围图例">
            <span><i class="route-area-swatch case"></i>病例活动范围（${data.caseCount} 人）</span>
            ${data.contactCount ? `<span><i class="route-area-swatch contact"></i>接触者活动范围（${data.contactCount} 人）</span>` : ""}
          </div>
        </div>
        <div class="route-simple-controls">
          <label class="route-path-select">
            <span class="route-path-select-label"><i class="route-path-slot-dot" style="background:${SIMPLE_ROUTE_PATH_COLORS[0]}"></i>具体路径 1</span>
            <select data-map-path-slot="0" aria-label="选择第一条具体路径人员">${routePersonSelectOptions(data, paths[0].code)}</select>
          </label>
          <label class="route-path-select">
            <span class="route-path-select-label"><i class="route-path-slot-dot" style="background:${SIMPLE_ROUTE_PATH_COLORS[1]}"></i>具体路径 2</span>
            <select data-map-path-slot="1" aria-label="选择第二条具体路径人员">${routePersonSelectOptions(data, paths[1].code)}</select>
          </label>
          <div class="route-simple-tools">
            <div class="route-simple-route-modes">
              <span class="route-mode-label">路线</span>
              <div class="route-mode-buttons" role="tablist" aria-label="选择路线规划方式">
                ${Object.entries(ROUTE_PLAN_MODES).map(([value, meta]) => `<button class="route-mode-button ${routeMode === value ? "active" : ""}" type="button" data-simple-route-mode="${value}">${escapeHtml(meta.label)}</button>`).join("")}
              </div>
              <span class="route-plan-summary" data-simple-route-summary data-route-status="${routeMode === "line" ? "line" : "loading"}">${escapeHtml(routeSummaryInitial)}</span>
            </div>
            <button class="route-view-toggle ${state.map3D ? "active" : ""}" type="button" data-toggle-map-3d aria-pressed="${state.map3D ? "true" : "false"}">3D 倾斜</button>
            <button class="route-view-toggle ${state.mapHeat ? "active" : ""}" type="button" data-toggle-map-heat aria-pressed="${state.mapHeat ? "true" : "false"}" title="按当前日期范围、时段和人员轨迹显示热度峰值">热度峰值</button>
            <button class="route-playback-button" type="button" data-simple-route-replay ${paths.some((path) => path.stops.length) ? "" : "disabled"}>▶ 重演</button>
          </div>
        </div>
        ${state.mapHeat ? `<div class="route-simple-heatbar">
          <form class="route-time-filter" data-form="map-time-filter">
            <span>热度时段</span>
            <input type="time" name="timeFrom" value="${escapeHtml(state.mapTimeFrom || "")}" aria-label="热度时段开始">
            <b>—</b>
            <input type="time" name="timeTo" value="${escapeHtml(state.mapTimeTo || "")}" aria-label="热度时段结束">
            <button class="btn btn-small" type="submit">应用</button>
            <button class="btn btn-small" type="button" data-reset-map-time>全天</button>
          </form>
          <span class="route-simple-heat-caption" data-simple-heat-caption>热度峰值：${escapeHtml(heatScope)} ${heatStops.length} 条轨迹 · ${heatPoints.length} 个点位</span>
        </div>` : ""}
        ${timelineHtml}
        <div class="route-simple-body">
          <aside class="route-simple-side">
            <div class="route-simple-side-title"><strong>当前两名人员</strong><span>${paths.filter((path) => path.person).length} 人</span></div>
            <div class="route-simple-side-people">
              ${paths.filter((path) => path.person).map((path) => `<span><i style="background:${path.color}"></i>${escapeHtml(routeSimplePersonLabel(path.person))}</span>`).join("")}
            </div>
            <div class="route-side-heading"><strong>时间节点</strong><span data-simple-node-count>${nodes.length} 个</span></div>
            <div class="route-simple-node-list" data-simple-node-list>${renderSimpleRouteNodes(data, nodes)}</div>
            <p class="route-simple-side-note">点击节点定位地图；拖动上方时间轴筛选日期。</p>
          </aside>
          <div class="route-simple-stage">
            <div id="routeMap" class="route-map-canvas route-simple-canvas"><div class="route-map-loading">正在加载高德地图…</div></div>
            <div id="routeMapError" class="route-map-error" hidden></div>
          </div>
        </div>
      </div>
    `;
  }

  function routeSimplePathMarkerHtml(stop, person, color) {
    const title = `${routeSimplePersonLabel(person)} · ${stop.name} · ${stop.date.slice(5)} ${stop.start}`;
    return `<div class="route-path-stop" style="--path-color:${color}" title="${escapeHtml(title)}" data-path-stop="${escapeHtml(stop.startAt || `${stop.date}T${stop.start}`)}">${stop.order}</div>`;
  }

  function routeSimpleInfoHtml(stop, person) {
    return `
      <div class="route-simple-info">
        <div class="route-simple-info-title"><strong>${escapeHtml(stop.name)}</strong><span>${escapeHtml(routeSimplePersonLabel(person))}</span></div>
        <dl>
          <dt>顺序</dt><dd>第 ${stop.order} 站</dd>
          <dt>时间</dt><dd>${escapeHtml(stop.date)} ${escapeHtml(stop.start)}–${escapeHtml(stop.end)}</dd>
          <dt>活动</dt><dd>${escapeHtml(stop.activity)}</dd>
          <dt>地址</dt><dd>${escapeHtml(stop.address)}</dd>
        </dl>
      </div>`;
  }

  function toggleSimpleRouteReplay(button) {
    if (routePlaybackTimer) {
      clearRoutePlayback();
      if (button) button.textContent = "▶ 重演";
      toast("已停止路径重演");
      return;
    }
    const task = currentTask();
    const map = routeMapInstance;
    if (!task || !map || !routeMapInfoWindow) {
      toast("地图尚未加载，暂时不能重演路径");
      return;
    }
    const data = movementRouteData(task);
    const range = routeSimpleDateWindow(data);
    const paths = routeSimplePaths(task, data, range);
    const sequence = [];
    paths.forEach((path) => {
      if (!path.person) return;
      path.stops.forEach((stop) => sequence.push({ stop, person: path.person }));
    });
    if (!sequence.length) {
      toast("当前时间范围没有可重演的时间节点");
      return;
    }
    let index = 0;
    if (button) button.textContent = "■ 停止重演";
    const showStop = () => {
      if (!routeMapInstance || !routeMapInfoWindow) {
        clearRoutePlayback();
        return;
      }
      const item = sequence[index];
      routeMapInfoWindow.setContent(`<div class="route-simple-info-shell">${routeSimpleInfoHtml(item.stop, item.person)}</div>`);
      routeMapInfoWindow.open(routeMapInstance, [item.stop.lng, item.stop.lat]);
      routeMapInstance.setZoomAndCenter(16, [item.stop.lng, item.stop.lat]);
      index += 1;
      if (index >= sequence.length) {
        clearRoutePlayback();
        if (button) button.textContent = "▶ 重演";
        toast("路径重演完成");
      }
    };
    showStop();
    routePlaybackTimer = setInterval(showStop, 1800);
  }

  function updateSimpleTimelineUi(data) {
    const task = currentTask();
    const range = routeSimpleDateWindow(data);
    const readout = document.querySelector("[data-map-range-readout]");
    if (readout) readout.textContent = range.all ? "全部时间" : `${range.start.slice(5)} 至 ${range.end.slice(5)}`;
    const reset = document.querySelector("[data-reset-simple-map-range]");
    if (reset) reset.hidden = range.all;
    const startInput = document.querySelector("[data-map-timeline-start]");
    const endInput = document.querySelector("[data-map-timeline-end]");
    if (startInput) startInput.value = String(range.startIndex);
    if (endInput) endInput.value = String(range.endIndex);
    const track = document.querySelector(".route-timeline-track");
    if (track && range.dates.length > 1) {
      const startPercent = (range.startIndex / (range.dates.length - 1)) * 100;
      const endPercent = (range.endIndex / (range.dates.length - 1)) * 100;
      track.style.setProperty("--route-range-start", `${startPercent}%`);
      track.style.setProperty("--route-range-end", `${endPercent}%`);
    }
    if (task) {
      const paths = routeSimplePaths(task, data, range);
      const nodes = routeSimpleNodes(data, paths);
      const nodeList = document.querySelector("[data-simple-node-list]");
      if (nodeList) nodeList.innerHTML = renderSimpleRouteNodes(data, nodes);
      const nodeCount = document.querySelector("[data-simple-node-count]");
      if (nodeCount) nodeCount.textContent = `${nodes.length} 个`;
      const replayButton = document.querySelector("[data-simple-route-replay]");
      if (replayButton) replayButton.disabled = !paths.some((path) => path.stops.length);
      const heatCaption = document.querySelector("[data-simple-heat-caption]");
      if (heatCaption) {
        const heatStops = data.stops.filter((stop) => routeSimpleInWindow(stop, range)
          && stopOverlapsTime(stop, state.mapTimeFrom, state.mapTimeTo));
        const heatPoints = buildHeatPoints(heatStops);
        const heatScope = range.all ? "全部日期" : `${range.start.slice(5)} 至 ${range.end.slice(5)}`;
        heatCaption.textContent = `热度峰值：${heatScope} ${heatStops.length} 条轨迹 · ${heatPoints.length} 个点位`;
      }
    }
  }

  function scheduleSimpleRouteMapRefresh(delay = 120) {
    if (simpleRouteMapRefreshTimer) clearTimeout(simpleRouteMapRefreshTimer);
    simpleRouteMapRefreshTimer = setTimeout(() => {
      simpleRouteMapRefreshTimer = null;
      const task = currentTask();
      if (task && state.wsView === "map") void mountRouteMapV184(task);
    }, delay);
  }

  function applySimpleTimelineRange() {
    const task = currentTask();
    if (!task) return;
    const data = movementRouteData(task);
    const dates = data.days.map((day) => day.date);
    const startInput = document.querySelector("[data-map-timeline-start]");
    const endInput = document.querySelector("[data-map-timeline-end]");
    if (!dates.length || !startInput || !endInput) return;
    let start = Number(startInput.value) || 0;
    let end = Number(endInput.value) || 0;
    if (start > end) {
      if (document.activeElement === startInput) {
        start = end;
        startInput.value = String(start);
      } else {
        end = start;
        endInput.value = String(end);
      }
    }
    start = Math.max(0, Math.min(dates.length - 1, start));
    end = Math.max(0, Math.min(dates.length - 1, end));
    state.mapDateStart = dates[start];
    state.mapDateEnd = dates[end];
    updateSimpleTimelineUi(data);
    scheduleSimpleRouteMapRefresh();
  }

  function updateSimpleRouteSummary(text, status) {
    const summary = document.querySelector("[data-simple-route-summary]");
    if (!summary) return;
    summary.textContent = text;
    summary.dataset.routeStatus = status;
    summary.title = text;
  }

  async function mountRouteMapV184(task) {
    const token = ++routeMapGeneration;
    const container = $("#routeMap");
    if (!container) return;
    try {
      const AMap = await ensureAmap();
      if (token !== routeMapGeneration || !$("#routeMap") || state.wsView !== "map" || state.taskId !== task.id) return;
      const dataset = taskDatasetFor(task);
      if (dataset && Array.isArray(dataset.normalized?.venues) && dataset.normalized.venues.length) {
        await resolveDatasetVenueGeo(dataset.normalized.venues);
      }
      if (token !== routeMapGeneration || !$("#routeMap") || state.wsView !== "map" || state.taskId !== task.id) return;
      const data = movementRouteData(task);
      const range = routeSimpleDateWindow(data);
      const regions = routeSimpleRegions(data, range);
      const paths = routeSimplePaths(task, data, range);
      disposeRouteMap();
      container.innerHTML = "";
      const use3D = state.map3D === true;
      routeMapInstance = new AMap.Map("routeMap", {
        zoom: 13,
        center: [120.1672, 30.2555],
        mapStyle: "amap://styles/light",
        viewMode: use3D ? "3D" : "2D",
        pitch: use3D ? 46 : 0,
        rotation: use3D ? -10 : 0,
        rotateEnable: use3D,
        pitchEnable: use3D,
        showBuildingBlock: use3D,
      });
      const map = routeMapInstance;
      container.dataset.caseHullPoints = String(regions.caseHull.length);
      container.dataset.contactHullPoints = String(regions.contactHull.length);
      container.dataset.pathStops = String(paths.reduce((total, path) => total + path.stops.length, 0));
      container.dataset.dateStart = range.start;
      container.dataset.dateEnd = range.end;
      container.dataset.viewMode = use3D ? "3D" : "2D";
      container.dataset.heat = state.mapHeat ? "1" : "0";
      container.dataset.heatPoints = "0";
      if (typeof routeMapInstance.getPitch === "function") {
        container.dataset.pitch = String(Math.round(routeMapInstance.getPitch()));
      }
      routeMapInfoWindow = new AMap.InfoWindow({ isCustom: true, offset: new AMap.Pixel(0, -12) });
      map.on("click", () => {
        if (routeMapInfoWindow) routeMapInfoWindow.close();
      });
      const overlays = [];
      if (regions.caseHull.length >= 3) {
        const polygon = new AMap.Polygon({
          path: regions.caseHull,
          fillColor: "#176fa8",
          fillOpacity: 0.24,
          strokeColor: "#0f5179",
          strokeWeight: 2.2,
          strokeOpacity: 0.9,
          strokeStyle: "solid",
          zIndex: 55,
        });
        map.add(polygon);
        overlays.push(polygon);
      }
      if (regions.contactHull.length >= 3) {
        const polygon = new AMap.Polygon({
          path: regions.contactHull,
          fillColor: "#f3c134",
          fillOpacity: 0.26,
          strokeColor: "#a66d00",
          strokeWeight: 2.2,
          strokeOpacity: 0.9,
          strokeStyle: "dashed",
          zIndex: 60,
        });
        map.add(polygon);
        overlays.push(polygon);
      }
      if (regions.caseHull.length >= 3) {
        const outline = new AMap.Polygon({
          path: regions.caseHull,
          fillOpacity: 0,
          strokeColor: "#0f5179",
          strokeWeight: 2.6,
          strokeOpacity: 0.95,
          strokeStyle: "solid",
          zIndex: 66,
        });
        map.add(outline);
        overlays.push(outline);
      }
      if (state.mapHeat === true) {
        if (typeof AMap.HeatMap !== "function") {
          throw new Error("高德热力图插件未加载，不能显示热度峰值");
        }
        const heatStops = data.stops.filter((stop) => routeSimpleInWindow(stop, range)
          && stopOverlapsTime(stop, state.mapTimeFrom, state.mapTimeTo));
        const heatPoints = buildHeatPoints(heatStops);
        if (heatPoints.length) {
          container.dataset.heatPoints = String(heatPoints.length);
          routeMapHeatmap = new AMap.HeatMap(map, {
            radius: 42,
            opacity: [0, 0.72],
            zIndex: 65,
            gradient: { 0.15: "#4b9bd8", 0.4: "#42c8b1", 0.65: "#ffd25a", 0.85: "#ff9351", 1: "#d9483b" },
            ...(use3D ? { "3d": { heightScale: 1.4, heightMax: 80 } } : {}),
          });
          routeMapHeatmap.setDataSet({
            max: Math.max(1, ...heatPoints.map((point) => point.count)),
            data: heatPoints.map((point) => ({ lng: point.lng, lat: point.lat, count: point.count })),
          });
        }
      }
      paths.forEach((path, index) => {
        path.stops.forEach((stop) => {
          if (!path.person) return;
          const marker = new AMap.Marker({
            position: [stop.lng, stop.lat],
            anchor: "center",
            content: routeSimplePathMarkerHtml(stop, path.person, path.color),
            zIndex: 140 + index,
          });
          marker.on("click", () => {
            routeMapInfoWindow.setContent(`<div class="route-simple-info-shell">${routeSimpleInfoHtml(stop, path.person)}</div>`);
            routeMapInfoWindow.open(map, marker.getPosition());
          });
          map.add(marker);
          overlays.push(marker);
          routeMapMarkers.push(marker);
        });
      });
      const routeMode = ROUTE_PLAN_MODES[state.mapRouteMode] ? state.mapRouteMode : "walking";
      container.dataset.routeMode = routeMode;
      const drawSimplePathLine = (points, color, index) => {
        if (points.length < 2) return;
        const casing = new AMap.Polyline({
          path: points,
          strokeColor: "#ffffff",
          strokeWeight: 8,
          strokeOpacity: 0.9,
          strokeStyle: "solid",
          showDir: false,
          zIndex: 88,
        });
        const line = new AMap.Polyline({
          path: points,
          strokeColor: color,
          strokeWeight: 4.5,
          strokeOpacity: 0.96,
          strokeStyle: "solid",
          showDir: true,
          zIndex: 90 + index,
        });
        map.add(casing);
        map.add(line);
        overlays.push(casing, line);
      };
      if (routeMode === "line") {
        paths.forEach((path, index) => {
          drawSimplePathLine(path.stops.map((stop) => [stop.lng, stop.lat]), path.color, index);
        });
        updateSimpleRouteSummary("直线示意（未调用高德路线规划）", "line");
      } else {
        let totalLegs = 0;
        let plannedLegs = 0;
        let totalDistance = 0;
        let totalTime = 0;
        for (let index = 0; index < paths.length; index += 1) {
          const path = paths[index];
          if (path.stops.length < 2) continue;
          const legs = buildRouteLegs(path.stops);
          if (!legs.length) continue;
          const points = [];
          for (const leg of legs) {
            totalLegs += 1;
            let result = await planRouteLeg(AMap, leg, routeMode);
            if (!result.ok) {
              await new Promise((resolve) => setTimeout(resolve, 500));
              result = await planRouteLeg(AMap, leg, routeMode);
            }
            if (token !== routeMapGeneration || !$("#routeMap") || state.taskId !== task.id) return;
            if (result.ok) {
              plannedLegs += 1;
              totalDistance += result.distance;
              totalTime += result.time;
              const legPoints = result.path.map((point) => [Number(point[0]), Number(point[1])]);
              const closeTo = (point, target) => (
                Math.abs(point[0] - target[0]) < 1e-6 && Math.abs(point[1] - target[1]) < 1e-6
              );
              if (!legPoints.length) {
                points.push([leg.from.lng, leg.from.lat], [leg.to.lng, leg.to.lat]);
              } else {
                if (!closeTo(legPoints[0], [leg.from.lng, leg.from.lat])) {
                  legPoints.unshift([leg.from.lng, leg.from.lat]);
                }
                if (!closeTo(legPoints[legPoints.length - 1], [leg.to.lng, leg.to.lat])) {
                  legPoints.push([leg.to.lng, leg.to.lat]);
                }
                legPoints.forEach((point) => points.push(point));
              }
            } else {
              points.push([leg.from.lng, leg.from.lat], [leg.to.lng, leg.to.lat]);
            }
          }
          drawSimplePathLine(points, path.color, index);
        }
        const modeLabel = ROUTE_PLAN_MODES[routeMode].label;
        if (!totalLegs) {
          updateSimpleRouteSummary(`当前没有可规划的相邻站点`, "partial");
        } else {
          const detail = plannedLegs
            ? ` · ${formatRouteDistance(totalDistance)} · 约${formatRouteMinutes(totalTime)}`
            : "";
          updateSimpleRouteSummary(
            `${modeLabel}路径 · ${plannedLegs}/${totalLegs} 段规划成功${detail}${plannedLegs < totalLegs ? " · 失败段用直线兜底" : ""}`,
            plannedLegs === totalLegs ? "ok" : "partial",
          );
        }
      }
      if (overlays.length) {
        map.setFitView(overlays, false, [55, 55, 55, 55], 16);
      } else {
        map.setCenter([120.1672, 30.2555]);
      }
      // Read-only geometry snapshot for verification: lets tests compare the
      // rendered AMap polylines against the stop coordinates they must join.
      container.__routeVerification = {
        map,
        mode: routeMode,
        paths: paths.map((path) => ({
          code: path.code,
          color: path.color,
          stops: path.stops.map((stop) => ({ lng: stop.lng, lat: stop.lat, order: stop.order, name: stop.name })),
        })),
      };
    } catch (error) {
      if (token !== routeMapGeneration) return;
      const message = error instanceof Error ? error.message : String(error);
      const errorBox = $("#routeMapError");
      if (errorBox) {
        errorBox.hidden = false;
        errorBox.innerHTML = `<strong>高德地图暂不可用</strong><span>${escapeHtml(message)}</span>`;
      }
      const loading = container?.querySelector(".route-map-loading");
      if (loading) loading.textContent = "地图加载失败，详见提示。";
    }
  }

  function renderWorkspaceContent(task) {
    if (state.wsView === "review" && !canReview()) state.wsView = "workspace";
    const reviewTabLabel = hasPerm("link:final_approve") && !hasPerm("link:initial_review") ? "终审" : "初审";
    const chain = buildTaskChain(task);
    return `
      <div class="workspace-bar">
        <div>
          <div class="workspace-title">
            <h1>${escapeHtml(task.title)}</h1>
            ${statusLabel(task.status)}
            ${taskCompletionBadge(task)}
          </div>
          <div class="workspace-meta">
            <span class="mono">${escapeHtml(task.id)}</span>
            <span>批次 ${escapeHtml(task.batchNo)}</span>
            <span>${escapeHtml(task.diseaseName)}</span>
            <span>${escapeHtml(task.riskLabel)}</span>
            <span>version ${task.versionNo}</span>
            <span class="privacy-badge" title="真实推理仅发送代号、时间、地点和证据；姓名、证件号、联系电话不进入模型，误入文本中的号码会被掩码。">PII 已最小化</span>
            ${task.taskCompleted ? `<span>完成于 ${escapeHtml(task.completedAt || "")} · ${escapeHtml(task.completedBy || "数据管理员")}</span>` : ""}
          </div>
          ${hasGlobalTaskView() ? `<div class="push-chain-line">推送链：${escapeHtml(pushChainText(task))}</div>` : ""}
        </div>
        <div class="workspace-actions">
          <button class="btn btn-small workspace-chain-button" type="button" data-jump-chain title="查看完整任务链并进入流调处置">
            <span>任务链</span><i></i><b>${escapeHtml(chain.currentLabel)}</b>
          </button>
          ${canConfirmTaskClosure() ? `<button class="btn btn-small complete-task-button" type="button" data-toggle-task-complete>${task.taskCompleted ? "取消已完成" : (task.status === "CONFIRMED" ? "确认任务闭环" : "标记为已完成")}</button>` : ""}
          ${canReview() ? `<button class="btn btn-small rerun-ai" type="button" data-rerun-ai title="初审 / 终审可对已推送的任务重新运行 AI 推理"${state.aiRerunPending ? " disabled" : ""}>${state.aiRerunPending ? "真实模型推理中…" : "重新 AI 推理"}</button>` : ""}
          ${state.progressHidden ? `<button class="pane-split workspace-progress-restore" type="button" data-toggle-progress title="显示推理进度" aria-label="显示推理进度">${splitPaneIcon()}</button>` : ""}
        </div>
      </div>
      <nav class="workspace-tabs" aria-label="工作区页签">
        <button class="workspace-tab ${state.wsView === "workspace" ? "active" : ""}" type="button" data-ws-view="workspace">工作区</button>
        ${canReview() ? `<button class="workspace-tab ${state.wsView === "review" ? "active" : ""}" type="button" data-ws-view="review">${reviewTabLabel}</button>` : ""}
        <button class="workspace-tab ${state.wsView === "graph" ? "active" : ""}" type="button" data-ws-view="graph">传播链全图</button>
        <button class="workspace-tab ${state.wsView === "map" ? "active" : ""}" type="button" data-ws-view="map">行动路径</button>
        <button class="workspace-tab ${state.wsView === "dashboard" ? "active" : ""}" type="button" data-ws-view="dashboard">疫情大屏</button>
        <button class="workspace-tab ${state.wsView === "disposition" ? "active" : ""}" type="button" data-ws-view="disposition">流调处置</button>
        <button class="workspace-tab ${state.wsView === "report" ? "active" : ""}" type="button" data-ws-view="report">报告</button>
      </nav>
      <div class="workspace-body">
        ${state.wsView === "workspace" ? `<div class="workspace-viewport"><div class="workspace-grid ${state.progressHidden ? "progress-hidden" : ""}">${renderFilePane(task)}${renderPreviewPane(task)}${renderProgressPane(task)}</div></div>` : ""}
        ${state.wsView === "review" ? renderReviewPanel(task) : ""}
        ${state.wsView === "graph" ? renderChainGraphPanel(task) : ""}
        ${state.wsView === "map" ? renderSimpleRouteMapPanel(task) : ""}
        ${state.wsView === "dashboard" ? renderEpidemicDashboard(task) : ""}
        ${state.wsView === "disposition" ? renderDispositionPanel(task) : ""}
        ${state.wsView === "report" ? renderReportPanel(task) : ""}
      </div>
    `;
  }

  function renderWorkspaceDialog() {
    const task = currentTask();
    if (!task) return;
    clearDashboardMotion();
    routeMapGeneration += 1;
    disposeRouteMap();
    $("#workspaceDialogTitle").textContent = "任务工作区";
    $("#workspaceDialogBody").innerHTML = renderWorkspaceContent(task);
    if (state.wsView === "map") void mountRouteMapV184(task);
    if (state.wsView === "dashboard") initDashboardMotion();
  }

  function openTask(taskId, options = {}) {
    const task = taskById(taskId);
    if (!task || !visibleTasks().some((item) => item.id === task.id)) return;
    state.taskId = task.id;
    state.wsView = options.tab || "workspace";
    state.selectedFile = options.file || "result";
    state.progressHidden = false;
    state.aiRerunPending = false;
    state.mapDay = "all";
    state.mapPerson = "all";
    state.mapRole = "all";
    state.mapTab = "chain";
    state.mapChainIndex = 0;
    state.mapVenue = "all";
    state.mapPeopleQuery = "";
    state.mapNavigatedLeg = null;
    state.mapPathA = "";
    state.mapPathB = "";
    state.mapDateStart = "";
    state.mapDateEnd = "";
    state.mapRouteMode = "walking";
    if (simpleRouteMapRefreshTimer) {
      clearTimeout(simpleRouteMapRefreshTimer);
      simpleRouteMapRefreshTimer = null;
    }
    state.map3D = false;
    state.mapHeat = false;
    state.mapTimeFrom = "";
    state.mapTimeTo = "";
    state.graphScope = "all";
    state.chainExpandedStage = buildTaskChain(task).currentStageId || "upload";
    state.dashboardPulse = 0;
    state.pushFeedback = null;
    if (!Array.isArray(task.files)) task.files = DEFAULT_INPUT_FILES.map((file) => ({ ...file }));
    state.inputFiles = task.files.map((file) => ({ ...file }));
    state.taskDataset = taskDatasetCache.get(task.id) || null;
    state.uploads = [];
    uploadToken += 1;
    const dialog = $("#workspaceDialog");
    renderWorkspaceDialog();
    if (!dialog.open) dialog.showModal();
    startProgress(task, options.instant === true);
    renderWorkspaceDialog();
    if (state.loggedIn && state.token) {
      void loadTaskDataset(task.id).then((dataset) => {
        if (dataset && state.taskId === task.id && $("#workspaceDialog").open) {
          state.taskDataset = dataset;
          renderWorkspaceDialog();
        }
      });
    }
    window.scrollTo(0, 0);
  }

  function closeWorkspace() {
    clearDashboardMotion();
    progressToken += 1;
    uploadToken += 1;
    routeMapGeneration += 1;
    if (simpleRouteMapRefreshTimer) {
      clearTimeout(simpleRouteMapRefreshTimer);
      simpleRouteMapRefreshTimer = null;
    }
    disposeRouteMap();
    progressRun = null;
    state.aiRerunPending = false;
    state.taskId = null;
    state.taskDataset = null;
    const dialog = $("#workspaceDialog");
    withViewTransition(() => {
      if (dialog.open) dialog.close();
      render();
    });
  }

  function renderTemplatesPage() {
    return `
      <div class="page-heading">
        <div>
          <h1>模板下载</h1>
          <p>下载固定模板，准备好数据后再进入任务。</p>
        </div>
      </div>
      <div class="template-groups">
        ${TEMPLATE_GROUPS.map((group) => `
          <section class="template-group">
            <div class="template-group-heading"><h2>${escapeHtml(group.title)}</h2><p>${escapeHtml(group.desc)}</p></div>
            <div class="template-items">
              ${group.items.map((item) => `
                <div class="template-item">
                  ${fileGlyph(item.kind, item.kind.toUpperCase())}
                  <div class="template-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.name)} · ${escapeHtml(item.meta)}</span></div>
                  <a class="btn btn-small" href="${item.href}" download>下载</a>
                </div>
              `).join("")}
            </div>
          </section>
        `).join("")}
      </div>
      <p class="muted-note">本页是前端原型里的模板下载中心。正式生产环境应由后端模板下载接口返回最新版本；支持格式依据文档 C-04 和模块3解析器：xlsx、csv、docx、txt、可复制文字 PDF。</p>
    `;
  }

  function renderHelpPage() {
    return `
      <div class="page-heading">
        <div>
          <h1>使用帮助</h1>
          <p>第一次使用项目时，可以按下面的顺序了解整个流程。</p>
        </div>
      </div>
      <div class="help-layout">
        <section class="help-card">
          <h2>从输入文件到正式传播链</h2>
          <ol class="help-steps">
            <li><span class="help-num">1</span><div><strong>准备文件</strong><p>支持 xlsx、csv 表格，docx、txt 文档，以及可复制文字的 PDF。扫描图片 PDF 不做 OCR。上传前可在「模板下载」获取固定模板。</p></div></li>
            <li><span class="help-num">2</span><div><strong>导入与解析</strong><p>数据管理员上传文件，系统解析、清洗并生成源文件归档、导入批次和错误报告。解析后的七类数据会进入任务数据。</p></div></li>
            <li><span class="help-num">3</span><div><strong>Agent 分析</strong><p>系统按「输入文件 → 解析文件 → 文件预处理 → 大模型推理」处理，输出候选传播链、证据、反证、规则命中和可信度评分。候选链不是正式链。</p></div></li>
            <li><span class="help-num">4</span><div><strong>初审与修改</strong><p>被推送到初审的任务会出现在任务列表。进入工作区后可以查看原始文件、传播链和评分；初审页可直接修改传播链字段、评价结果，选择通过或打回。初审/终审人员可在任务弹窗顶部点击“重新 AI 推理”，让模型按当前输入重新生成候选。</p></div></li>
            <li><span class="help-num">5</span><div><strong>推送给终审负责人</strong><p>初审通过后，在初审页下方选择负责本任务的专家/科室负责人推送。系统只列出负责当前病种或领域的领导，由你手动选择。确认后页面显示推送成功、接收人和时间，接收人登录后会在站内消息中看到待终审任务。</p></div></li>
            <li><span class="help-num">6</span><div><strong>终审与正式链</strong><p>专家终审通过后，系统写入正式传播链；可退回初审或驳回。只有经过终审通过的结果才作为正式结论。</p></div></li>
          </ol>
        </section>
        <aside class="help-side">
          <section class="help-card">
            <h2>谁能看到任务</h2>
            <p>普通研判和专家只看推送给自己的任务；系统管理员和数据管理员能看到全部任务，可按日期筛选，并查看每个任务的推送链。</p>
          </section>
          <section class="help-card">
            <h2>文件格式说明</h2>
            <p>模块3的原始输入支持 <strong>xlsx / csv / docx / txt / 可复制文字的 pdf</strong>。Agent 使用的 <code>agent-input-v0.2</code> 是统一 JSON 数据契约，来自解析、预处理结果，不代表输入文件必须是 JSON。</p>
            <button class="btn" type="button" data-nav="templates">去下载模板</button>
          </section>
          <section class="help-card">
            <h2>状态颜色</h2>
            <p><span class="help-status done">绿色</span> 已完成；<span class="help-status running">黄色</span> 正在处理；<span class="help-status error">红色</span> 错误或停止。没有到达的流程阶段不会显示。</p>
          </section>
        </aside>
      </div>
    `;
  }

  function manageSections() {
    const sections = [];
    if (hasPerm("user:manage")) sections.push({ id: "users", label: "用户管理", hint: "全部账号与角色" });
    if (hasPerm("permission:manage")) sections.push({ id: "permissions", label: "权限管理", hint: "角色权限与授权" });
    if (hasPerm("audit:read")) sections.push({ id: "audit", label: "审计日志", hint: "操作留痕与导出" });
    if (hasPerm("data:import")) sections.push({ id: "data", label: "数据导入", hint: "上传与解析批次" });
    return sections;
  }

  function manageSectionIcon(id) {
    const paths = {
      users: '<circle cx="7" cy="7" r="2.2"/><circle cx="14" cy="8" r="1.8"/><path d="M3.2 16c.5-2.6 2.1-4 4.3-4s3.8 1.4 4.3 4M12.4 12.3c2.2-.3 3.7.9 4.2 3.2"/>',
      permissions: '<circle cx="7" cy="10" r="3"/><path d="M10 10h6.5M13.5 10v2.2M16 10v1.7M14.6 7.5v2.5"/>',
      audit: '<rect x="4" y="3" width="12" height="14" rx="1.5"/><path d="M7 7h6M7 10h6M7 13h4"/>',
      data: '<path d="M10 11V4M6.5 7.5 10 4l3.5 3.5M4 12v3.5h12V12"/>',
    };
    return `<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">${paths[id] || ""}</svg>`;
  }

  function userStatusMeta(status) {
    return {
      ACTIVE: { label: "正常", tone: "ok" },
      DISABLED: { label: "已停用", tone: "muted" },
      LOCKED: { label: "已锁定", tone: "warn" },
    }[status] || { label: status || "—", tone: "muted" };
  }

  function roleChipList(roleCodes) {
    if (!Array.isArray(roleCodes) || roleCodes.length === 0) return '<span class="manage-empty-value">未分配角色</span>';
    return roleCodes.map((code) => `<span class="role-chip">${escapeHtml(code)}</span>`).join("");
  }

  function permissionChipList(permissions) {
    if (!Array.isArray(permissions) || permissions.length === 0) return '<span class="manage-empty-value">无权限</span>';
    return permissions.map((code) => `<span class="permission-chip" title="${escapeHtml(code)}">${escapeHtml(PERMISSION_LABELS[code] || code)}</span>`).join("");
  }

  function renderUserCreateForm() {
    if (!state.showUserForm) return "";
    return `
      <form class="manage-form manage-create-form" data-form="user-create">
        <label class="field"><span>用户名</span><input name="username" placeholder="例如 new_reviewer" required autocomplete="off"></label>
        <label class="field"><span>姓名</span><input name="realName" placeholder="真实姓名或显示名" required autocomplete="off"></label>
        <label class="field"><span>机构编码</span><input name="orgCode" value="CDC3301" required></label>
        <label class="field"><span>初始密码</span><input name="initialPassword" type="password" placeholder="8–64 位，至少含字母和数字" required autocomplete="new-password"></label>
        <label class="field"><span>角色</span><select name="roleCode">${ROLE_OPTIONS.map((role) => `<option value="${escapeHtml(role.code)}">${escapeHtml(role.label)}</option>`).join("")}</select></label>
        <label class="field"><span>数据范围</span><input name="dataScope" value="330100" placeholder="例如 330100 / CDC3301 / 全部" required></label>
        <div class="manage-form-actions">
          <button class="btn btn-primary" type="submit">创建用户</button>
          <button class="btn" type="button" data-toggle-user-form>取消</button>
        </div>
      </form>`;
  }

  function renderDataImportSection() {
    return `
      <section class="manage-panel" data-manage-panel="data">
        <div class="manage-panel-head">
          <div><h2>数据导入</h2><p>上传数据文件，解析后生成导入批次；导入操作会写入审计日志。</p></div>
        </div>
        <div class="upload-box" data-pick-import-file><strong>选择数据文件</strong><span>支持 xlsx、csv、docx、pdf、txt；点击此区域选择文件，表格文件需使用“模板下载”中的固定模板</span></div>
        <form class="manage-form" data-form="import-demo">
          <label class="field"><span>输入文件 file</span><input id="importFile" name="file" type="file" required accept=".xlsx,.csv,.docx,.pdf,.txt"></label>
          <label class="field"><span>来源机构 sourceOrg</span><input name="sourceOrg" value="CDC3301"></label>
          <label class="field"><span>病种代码 diseaseCode</span><select name="diseaseCode"><option value="INFLUENZA">INFLUENZA</option><option value="NOROVIRUS">NOROVIRUS</option><option value="DENGUE">DENGUE</option><option value="CHIKUNGUNYA">CHIKUNGUNYA</option></select></label>
          <label class="field"><span>数据日期 dataDate</span><input name="dataDate" type="date" value="2026-12-28"></label>
          <label class="field"><span>请求号 requestId</span><input name="requestId" value="REQ-20261228-004"></label>
          <div class="report-actions"><button class="btn btn-primary" type="submit">上传并解析</button></div>
        </form>
        <div id="importFeedback" class="import-feedback ${state.importFeedback ? (state.importFeedback.ok ? "ok" : "error") : ""}">
          ${state.importFeedback ? escapeHtml(state.importFeedback.message) : "选择文件后点击“上传并解析”，将真实提交到 Spring Boot /api/import/upload。"}
        </div>
      </section>`;
  }

  function renderUsersManageSection() {
    const loading = state.usersLoading && state.users.length === 0;
    const query = state.userQuery.trim().toLowerCase();
    const filtered = state.users.filter((user) => {
      if (!query) return true;
      return [
        user.username, user.realName, user.orgCode, user.regionCode, user.status,
        ...(user.roleCodes || []), ...(user.permissions || []), ...(user.dataScopes || []),
      ].join(" ").toLowerCase().includes(query);
    });
    const activeCount = state.users.filter((user) => user.status === "ACTIVE").length;
    const inactiveCount = state.users.length - activeCount;
    const body = loading
      ? '<div class="manage-loading">正在读取全部人员信息…</div>'
      : state.usersError
        ? `<div class="manage-error"><strong>人员数据读取失败</strong><span>${escapeHtml(state.usersError)}</span></div>`
        : filtered.length === 0
          ? '<div class="manage-empty">没有符合条件的人员。</div>'
          : `
            <div class="manage-table-wrap user-table-wrap">
              <table class="manage-table user-table">
                <thead><tr><th>ID</th><th>账号 / 姓名</th><th>机构 / 区域</th><th>角色</th><th>数据范围</th><th>权限</th><th>状态</th><th>最近登录</th></tr></thead>
                <tbody>
                  ${filtered.map((user) => {
                    const meta = userStatusMeta(user.status);
                    return `<tr>
                      <td class="mono">#${escapeHtml(user.id)}</td>
                      <td><strong>${escapeHtml(user.username)}</strong><small>${escapeHtml(user.realName || "—")}</small></td>
                      <td><span>${escapeHtml(user.orgCode || "—")}</span><small>${escapeHtml(user.regionCode || "—")}</small></td>
                      <td><div class="manage-chip-list">${roleChipList(user.roleCodes)}</div></td>
                      <td>${Array.isArray(user.dataScopes) && user.dataScopes.length ? escapeHtml(user.dataScopes.join(" / ")) : '<span class="manage-empty-value">—</span>'}</td>
                      <td><div class="manage-chip-list">${permissionChipList(user.permissions)}</div></td>
                      <td><span class="user-status-chip" data-tone="${meta.tone}">${escapeHtml(meta.label)}</span></td>
                      <td class="manage-time">${escapeHtml(formatApiTime(user.lastLoginAt))}</td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>`;
    return `
      <section class="manage-panel" data-manage-panel="users">
        <div class="manage-panel-head">
          <div><h2>用户管理</h2><p>展示后端全部人员账号、角色、数据范围与权限；不包含密码或联系方式密文。</p></div>
          <div class="manage-panel-actions">
            <button class="btn btn-small" type="button" data-refresh-users ${state.usersLoading ? "disabled" : ""}>刷新人员</button>
            ${hasPerm("user:manage") ? `<button class="btn btn-small btn-primary" type="button" data-toggle-user-form>${state.showUserForm ? "收起新建" : "＋ 新建用户"}</button>` : ""}
          </div>
        </div>
        <div class="manage-stats">
          <div><span>全部人员</span><strong>${state.users.length}</strong></div>
          <div><span>正常账号</span><strong>${activeCount}</strong></div>
          <div><span>停用 / 锁定</span><strong>${inactiveCount}</strong></div>
          <div><span>角色类型</span><strong>${state.roleCatalog.length || ROLE_OPTIONS.length}</strong></div>
        </div>
        ${renderUserCreateForm()}
        <form class="filter-bar manage-filter" data-form="user-filter">
          <label class="field grow"><span>搜索人员</span><input name="query" type="search" value="${escapeHtml(state.userQuery)}" placeholder="账号、姓名、角色、机构或权限"></label>
          <button class="btn btn-primary" type="submit">搜索</button>
          <button class="btn" type="button" data-reset-user-filter>重置</button>
        </form>
        ${body}
      </section>`;
  }

  function renderPermissionsManageSection() {
    const loading = state.usersLoading && state.users.length === 0;
    const roles = state.roleCatalog.length ? state.roleCatalog : ROLE_OPTIONS.map((role) => ({ roleCode: role.code, permissions: role.permissions, userCount: 0 }));
    const permissionKeys = Object.keys(PERMISSION_LABELS);
    const activeUsers = state.users.filter((user) => user.status === "ACTIVE");
    return `
      <section class="manage-panel" data-manage-panel="permissions">
        <div class="manage-panel-head">
          <div><h2>权限管理</h2><p>查看五类角色默认权限、全部人员的实际授权和数据范围；列出的账号均来自后端 sys_user / user_permission。</p></div>
          <div class="manage-panel-actions"><button class="btn btn-small" type="button" data-refresh-users ${state.usersLoading ? "disabled" : ""}>刷新权限</button></div>
        </div>
        ${state.usersError ? `<div class="manage-error"><strong>人员与权限数据读取失败</strong><span>${escapeHtml(state.usersError)}</span></div>` : ""}
        <section class="manage-subpanel">
          <div class="manage-subpanel-head"><h3>角色权限矩阵</h3><span>✓ 表示该角色默认拥有此权限</span></div>
          <div class="manage-table-wrap">
            <table class="manage-table permission-matrix">
              <thead><tr><th>角色</th>${permissionKeys.map((key) => `<th title="${escapeHtml(key)}">${escapeHtml(PERMISSION_LABELS[key])}</th>`).join("")}<th>账号数</th></tr></thead>
              <tbody>
                ${roles.map((role) => `<tr>
                  <td><strong>${escapeHtml(role.roleCode)}</strong></td>
                  ${permissionKeys.map((key) => `<td class="matrix-cell">${(role.permissions || []).includes(key) ? '<span class="matrix-yes">✓</span>' : '<span class="matrix-no">—</span>'}</td>`).join("")}
                  <td>${escapeHtml(String(role.userCount ?? 0))}</td>
                </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </section>
        ${hasPerm("permission:manage") ? `
          <section class="manage-subpanel">
            <div class="manage-subpanel-head"><h3>调整用户授权</h3><span>变更角色与数据范围会写入审计日志，并替换该用户当前有效权限</span></div>
            <form class="manage-form role-assign-form" data-form="role-assign">
              <label class="field full"><span>选择用户</span><select name="userId" required>
                <option value="" selected disabled>请选择要调整授权的用户</option>
                ${state.users.length ? state.users.map((user) => `<option value="${escapeHtml(user.id)}"${user.status !== "ACTIVE" ? " disabled" : ""}>#${escapeHtml(user.id)} · ${escapeHtml(user.username)} · ${escapeHtml(user.realName || "—")}${user.status !== "ACTIVE" ? "（不可调整）" : ""}</option>`).join("") : '<option value="">暂无已加载用户</option>'}
              </select></label>
              <label class="field"><span>角色</span><select name="roleCode">${ROLE_OPTIONS.map((role) => `<option value="${escapeHtml(role.code)}">${escapeHtml(role.label)}</option>`).join("")}</select></label>
              <label class="field"><span>数据范围</span><input name="dataScope" value="330100" placeholder="例如 330100 / CDC3301 / 全部" required></label>
              <div class="manage-form-actions"><button class="btn btn-primary" type="submit" disabled>先选择用户再更新授权</button></div>
            </form>
          </section>` : ""}
        <section class="manage-subpanel">
          <div class="manage-subpanel-head"><h3>人员权限明细</h3><span>全部 ${state.users.length} 个账号，其中正常 ${activeUsers.length} 个</span></div>
          ${loading
            ? '<div class="manage-loading">正在读取人员权限…</div>'
            : state.usersError
              ? '<div class="manage-error"><span>无法显示人员权限明细。</span></div>'
              : state.users.length === 0
                ? '<div class="manage-empty">暂无人员数据。</div>'
                : `<div class="manage-table-wrap permission-user-wrap">
                    <table class="manage-table permission-user-table">
                      <thead><tr><th>ID</th><th>账号 / 姓名</th><th>角色</th><th>数据范围</th><th>权限明细</th><th>状态</th></tr></thead>
                      <tbody>
                        ${state.users.map((user) => `<tr>
                          <td class="mono">#${escapeHtml(user.id)}</td>
                          <td><strong>${escapeHtml(user.username)}</strong><small>${escapeHtml(user.realName || "—")}</small></td>
                          <td><div class="manage-chip-list">${roleChipList(user.roleCodes)}</div></td>
                          <td>${Array.isArray(user.dataScopes) && user.dataScopes.length ? escapeHtml(user.dataScopes.join(" / ")) : "—"}</td>
                          <td><div class="manage-chip-list">${permissionChipList(user.permissions)}</div></td>
                          <td><span class="user-status-chip" data-tone="${userStatusMeta(user.status).tone}">${escapeHtml(userStatusMeta(user.status).label)}</span></td>
                        </tr>`).join("")}
                      </tbody>
                    </table>
                  </div>`}
        </section>
      </section>`;
  }

  function auditDetailHtml(record) {
    const before = record.beforeJson;
    const after = record.afterJson;
    const changed = after && Array.isArray(after.changedFields) ? after.changedFields : [];
    return `
      <tr class="audit-detail-row">
        <td colspan="7">
          <div class="audit-detail">
            <div class="audit-detail-meta">
              <div><span>事件 ID</span><code>${escapeHtml(record.eventId || "—")}</code></div>
              <div><span>事件类型</span><code>${escapeHtml(record.eventType || "—")}</code></div>
              <div><span>操作人 ID</span><code>${escapeHtml(record.userId ?? "—")}</code></div>
              <div><span>对象类型 / ID</span><code>${escapeHtml(record.objectType || "—")} / ${escapeHtml(record.objectId || "—")}</code></div>
              <div><span>操作时间</span><code>${escapeHtml(formatApiTime(record.createdAt))}</code></div>
              <div><span>结果</span><code>${escapeHtml(record.result || "—")}</code></div>
            </div>
            ${changed.length ? `<div class="audit-changed-fields"><span>涉及字段</span>${changed.map((field) => `<code>${escapeHtml(field)}</code>`).join("")}</div>` : ""}
            ${after?.request ? `<div class="audit-request-line"><span>来源 / 请求</span><code>${escapeHtml(after.source || "—")} · ${escapeHtml(after.request)}</code></div>` : ""}
            <div class="audit-json-grid">
              <div><h4>操作前 beforeJson</h4><pre class="audit-json">${escapeHtml(prettyJson(before))}</pre></div>
              <div><h4>操作后 afterJson</h4><pre class="audit-json">${escapeHtml(prettyJson(after))}</pre></div>
            </div>
            <p class="audit-detail-note">展开内容来自后端 audit_log 的 before_json / after_json；密码、令牌和联系方式密文不会写入审计。</p>
          </div>
        </td>
      </tr>`;
  }

  function renderAuditManageSection() {
    const loading = state.auditLoading;
    const totalPages = Math.max(1, Math.ceil(state.auditTotal / state.auditPageSize));
    const moduleOptions = `<option value="all">全部模块</option>${Object.entries(AUDIT_MODULE_LABELS).map(([code, label]) => `<option value="${code}"${state.auditModule === code ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}`;
    let tableBody;
    if (loading && state.auditLogs.length === 0) {
      tableBody = '<div class="manage-loading">正在读取后端操作记录…</div>';
    } else if (state.auditError) {
      tableBody = `<div class="manage-error"><strong>操作记录读取失败</strong><span>${escapeHtml(state.auditError)}</span></div>`;
    } else if (state.auditLogs.length === 0) {
      tableBody = '<div class="manage-empty">当前筛选条件下没有操作记录。</div>';
    } else {
      tableBody = `
        <div class="manage-table-wrap audit-table-wrap">
          <table class="manage-table audit-table">
            <thead><tr><th>时间</th><th>操作人</th><th>模块</th><th>动作</th><th>对象</th><th>结果</th><th>详情</th></tr></thead>
            <tbody>
              ${state.auditLogs.map((record) => {
                const expanded = String(state.auditExpandedId) === String(record.id);
                return `<tr class="audit-row ${expanded ? "is-expanded" : ""}">
                  <td class="manage-time">${escapeHtml(formatApiTime(record.createdAt))}</td>
                  <td><strong>${escapeHtml(record.username || "—")}</strong><small>#${escapeHtml(record.userId ?? "—")}</small></td>
                  <td><span class="audit-module">${escapeHtml(AUDIT_MODULE_LABELS[record.module] || record.module || "—")}</span><small>${escapeHtml(record.module || "")}</small></td>
                  <td><span class="audit-action">${escapeHtml(AUDIT_ACTION_LABELS[record.action] || record.action || "—")}</span><small>${escapeHtml(record.action || "")}</small></td>
                  <td><span class="audit-object">${escapeHtml(record.objectId || "—")}</span><small>${escapeHtml(record.objectType || "")}</small></td>
                  <td><span class="audit-result" data-tone="${record.result === "SUCCESS" ? "ok" : "fail"}">${record.result === "SUCCESS" ? "成功" : record.result === "FAIL" ? "失败" : escapeHtml(record.result || "—")}</span></td>
                  <td><button class="audit-expand-button" type="button" data-audit-toggle="${escapeHtml(record.id)}" aria-expanded="${expanded}">${expanded ? "收起详情" : "展开详情"}<i>${expanded ? "▴" : "▾"}</i></button></td>
                </tr>${expanded ? auditDetailHtml(record) : ""}`;
              }).join("")}
            </tbody>
          </table>
        </div>`;
    }
    return `
      <section class="manage-panel" data-manage-panel="audit">
        <div class="manage-panel-head">
          <div><h2>审计日志</h2><p>操作记录来自后端 audit_log，覆盖任务创建与修改、添加/删除文件、AI 重推理、审核流转、密接随访、样本检测、协作记录、用户创建与授权、登录等操作。</p></div>
          <div class="manage-panel-actions">
            <button class="btn btn-small" type="button" data-refresh-audit ${loading ? "disabled" : ""}>刷新日志</button>
            <button class="btn btn-small" type="button" data-export-audit="csv" ${loading ? "disabled" : ""}>导出 CSV</button>
            <button class="btn btn-small" type="button" data-export-audit="json" ${loading ? "disabled" : ""}>导出 JSON</button>
          </div>
        </div>
        <div class="audit-scope-note"><span class="audit-scope-dot"></span>当前身份可查看全部操作记录；导出范围与当前筛选条件一致，不限于当前页。</div>
        <form class="filter-bar audit-filter" data-form="audit-filter">
          <label class="field"><span>用户 ID</span><input name="userId" type="number" min="1" value="${escapeHtml(state.auditUserId)}" placeholder="全部"></label>
          <label class="field"><span>模块</span><select name="module">${moduleOptions}</select></label>
          <label class="field"><span>开始日期</span><input name="dateFrom" type="date" value="${escapeHtml(state.auditDateFrom)}"></label>
          <label class="field"><span>结束日期</span><input name="dateTo" type="date" value="${escapeHtml(state.auditDateTo)}"></label>
          <button class="btn btn-primary" type="submit">查询</button>
          <button class="btn" type="button" data-reset-audit-filter>重置</button>
        </form>
        <div class="audit-summary">
          <span>共 <b>${state.auditTotal}</b> 条记录</span>
          <span>第 <b>${state.auditPage}</b> / ${totalPages} 页</span>
          <span>每页 ${state.auditPageSize} 条</span>
          ${loading ? '<span class="audit-loading-text">正在加载…</span>' : ""}
        </div>
        ${tableBody}
        <div class="audit-pagination">
          <button class="btn btn-small" type="button" data-audit-page="${state.auditPage - 1}" ${state.auditPage <= 1 || loading ? "disabled" : ""}>上一页</button>
          <span>第 ${state.auditPage} / ${totalPages} 页</span>
          <button class="btn btn-small" type="button" data-audit-page="${state.auditPage + 1}" ${state.auditPage >= totalPages || loading ? "disabled" : ""}>下一页</button>
        </div>
      </section>`;
  }

  function renderManagePage() {
    if (!canManage()) return '<div class="empty-line">没有可用的管理入口。</div>';
    const sections = manageSections();
    if (!sections.some((section) => section.id === state.manageSection)) {
      state.manageSection = sections[0]?.id || null;
    }
    const current = sections.find((section) => section.id === state.manageSection);
    if (!current) return '<div class="empty-line">没有可用的管理入口。</div>';
    const renderers = {
      users: renderUsersManageSection,
      permissions: renderPermissionsManageSection,
      audit: renderAuditManageSection,
      data: renderDataImportSection,
    };
    return `
      <div class="page-heading">
        <div>
          <h1>${escapeHtml(manageLabel())}</h1>
          <p>左侧为管理导航；当前角色可访问 ${sections.length} 个管理分区，页面数据从后端实时读取。</p>
        </div>
        <span class="manage-role-badge">${escapeHtml(currentRole().name)} · ${escapeHtml(state.accountUsername || currentRole().username)}</span>
      </div>
      <div class="manage-shell">
        <aside class="manage-sidebar" aria-label="管理分区导航">
          <div class="manage-sidebar-head"><span>管理导航</span><small>MANAGEMENT</small></div>
          <nav class="manage-sidebar-nav">
            ${sections.map((section) => `
              <button class="manage-nav-button ${state.manageSection === section.id ? "active" : ""}" type="button" data-manage-section="${section.id}" aria-current="${state.manageSection === section.id ? "page" : "false"}">
                <span class="manage-nav-icon">${manageSectionIcon(section.id)}</span>
                <span class="manage-nav-copy"><b>${escapeHtml(section.label)}</b><small>${escapeHtml(section.hint)}</small></span>
              </button>`).join("")}
          </nav>
          <div class="manage-sidebar-foot">
            <span>当前账号</span>
            <strong>${escapeHtml(state.accountUsername || currentRole().username)}</strong>
            <small>${hasPerm("audit:read") ? "审计日志只追加、不修改、不删除" : "按当前角色显示管理入口"}</small>
          </div>
        </aside>
        <div class="manage-content">
          ${state.manageFeedback ? `<div class="manage-feedback" data-tone="${escapeHtml(state.manageFeedback.tone || "ok")}">${escapeHtml(state.manageFeedback.message)}</div>` : ""}
          ${(renderers[state.manageSection] || renderDataImportSection)()}
        </div>
      </div>`;
  }

  function caseYearValue(item) {
    return String(item.onset || item.reportAt || "").slice(0, 4) || "未分类";
  }

  function caseIsDeceased(item) {
    return item.outcome === "死亡" || Boolean(item.deathDate);
  }

  function caseOutcomeLabel(item) {
    if (caseIsDeceased(item)) return `死亡${item.deathDate ? `（${item.deathDate}）` : ""}`;
    return item.outcome || "存活";
  }

  function buildStatsGroup(cases, label, getter) {
    const counts = new Map();
    cases.forEach((item) => {
      const value = getter(item) || "未分类";
      counts.set(value, (counts.get(value) || 0) + 1);
    });
    const rows = [...counts.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "zh-CN"));
    const max = Math.max(1, ...rows.map((row) => row.value));
    return {
      label,
      rows: rows.map((row) => ({ ...row, width: Math.max(8, Math.round(row.value / max * 100)) })),
    };
  }

  function renderStatsGroup(group) {
    return `
      <section class="stats-card stats-distribution-card">
        <div class="stats-card-head"><h3>${escapeHtml(group.label)}</h3><span>${group.rows.reduce((sum, row) => sum + row.value, 0)} 条</span></div>
        ${group.rows.length ? `<div class="stats-distribution-rows">${group.rows.map((row) => `<div class="stats-distribution-row"><span>${escapeHtml(row.name)}</span><div class="stats-distribution-track"><i style="width:${row.width}%"></i></div><b>${row.value}</b></div>`).join("")}</div>` : '<div class="empty-line">暂无病例数据</div>'}
      </section>`;
  }

  function renderStatsPage() {
    const allCases = visibleCaseItems();
    const allYears = [...new Set(allCases.map(caseYearValue))].sort().reverse();
    const year = state.statsYear === "all" || allYears.includes(state.statsYear) ? state.statsYear : "all";
    state.statsYear = year;
    const cases = allCases.filter((item) => year === "all" || caseYearValue(item) === year);
    const tasks = visibleTasks().filter((task) => year === "all" || String(task.date || "").slice(0, 4) === year);
    const tabs = [
      ["overview", "总览与年度"],
      ["demographics", "地区与人群"],
      ["incidence", "发病率"],
      ["spillover", "外溢观察"],
      ["quality", "质量统计"],
    ];
    const tab = tabs.some(([id]) => id === state.statsTab) ? state.statsTab : "overview";
    state.statsTab = tab;
    const yearSelect = `<label class="field stats-year-field"><span>年份</span><select data-stats-year><option value="all"${year === "all" ? " selected" : ""}>全部年份</option>${allYears.map((value) => `<option value="${escapeHtml(value)}"${year === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label>`;
    let body = "";

    if (tab === "overview") {
      const deaths = cases.filter(caseIsDeceased).length;
      const audited = cases.filter((item) => caseAuditInfo(item).reviewed).length;
      const diseaseMap = new Map();
      cases.forEach((item) => {
        const name = item.diseaseName || "未分类";
        const info = diseaseMap.get(name) || { name, total: 0, deaths: 0, audited: 0, pending: 0 };
        info.total += 1;
        if (caseIsDeceased(item)) info.deaths += 1;
        if (caseAuditInfo(item).reviewed) info.audited += 1;
        else info.pending += 1;
        diseaseMap.set(name, info);
      });
      const rows = [...diseaseMap.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "zh-CN"));
      body = `
        <div class="stats-kpis">
          <div><span>累计病例</span><strong>${cases.length}</strong><small>当前可见病例明细</small></div>
          <div><span>死亡数</span><strong>${deaths}</strong><small>${deaths ? "按结局字段统计" : "当前演示数据无死亡标记"}</small></div>
          <div><span>已审核</span><strong>${audited}</strong><small>已确认传播链病例</small></div>
          <div><span>未审核</span><strong>${cases.length - audited}</strong><small>待审核病例</small></div>
          <div><span>涉及地区</span><strong>${new Set(cases.map((item) => item.region).filter(Boolean)).size}</strong><small>现住址地区</small></div>
        </div>
        <section class="stats-card">
          <div class="stats-card-head"><h3>年度统计表</h3><span>按疾病汇总 · ${year === "all" ? "全部年份" : escapeHtml(year)}</span></div>
          ${rows.length ? `<div class="stats-table-wrap"><table class="stats-table"><thead><tr><th>疾病名称</th><th>发病数</th><th>死亡数</th><th>已审核</th><th>未审核</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(row.name)}</td><td>${row.total}</td><td>${row.deaths}</td><td>${row.audited}</td><td>${row.pending}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty-line">当前筛选条件下暂无病例。</div>'}
        </section>
        <p class="stats-note">当前为系统内可见病例快照，不是外部实时上报数据。死亡数仅统计明确标记结局为死亡或填写死亡日期的病例；演示数据当前为 0。</p>`;
    } else if (tab === "demographics") {
      const groups = [
        buildStatsGroup(cases, "分地区统计", (item) => item.region),
        buildStatsGroup(cases, "分年龄统计", (item) => caseAgeGroupOf(item)),
        buildStatsGroup(cases, "分人群分类统计", (item) => item.populationCategory),
      ];
      body = `<div class="stats-profile-grid">${groups.map(renderStatsGroup).join("")}</div><p class="stats-note">分地区、分年龄、分人群均按当前可见病例明细计算；可在“综合查询”中按相同维度筛选病例。</p>`;
    } else if (tab === "incidence") {
      const diseases = uniqueCaseValues((item) => item.diseaseName);
      const disease = state.statsIncidenceDisease === "all" || diseases.includes(state.statsIncidenceDisease) ? state.statsIncidenceDisease : "all";
      state.statsIncidenceDisease = disease;
      const incidenceCases = cases.filter((item) => disease === "all" || item.diseaseName === disease);
      const regions = [...new Set([...Object.keys(state.populationBase), ...allCases.map((item) => item.region).filter(Boolean)])].filter(Boolean).sort((a, b) => a.localeCompare(b, "zh-CN"));
      const rows = regions.map((region) => {
        const count = incidenceCases.filter((item) => item.region === region).length;
        const population = Number(state.populationBase[region]) || 0;
        const rate = population > 0 ? count / population * 100000 : null;
        return { region, count, population, rate };
      }).sort((a, b) => b.count - a.count || a.region.localeCompare(b.region, "zh-CN"));
      const editablePopulation = hasGlobalTaskView();
      const populationForm = editablePopulation ? `
        <form class="stats-population-form" data-form="population-base">
          <div class="stats-card-head"><h3>人口基数设置</h3><span>仅用于演示和功能验证</span></div>
          <div class="stats-population-grid">
            ${regions.map((region) => `<label class="field"><span>${escapeHtml(region)}（人）</span><input type="number" min="0" step="1000" data-population-region="${escapeHtml(region)}" value="${escapeHtml(String(state.populationBase[region] ?? ""))}"></label>`).join("")}
          </div>
          <div class="stats-form-actions"><button class="btn btn-small" type="submit">保存人口基数</button></div>
        </form>` : '<p class="stats-note">人口基数由系统管理员或数据管理员配置；当前角色只读查看。</p>';
      body = `
        <section class="stats-card">
          <div class="stats-card-head"><h3>发病率统计</h3><label class="stats-inline-field"><span>疾病病种</span><select data-stats-incidence-disease><option value="all"${disease === "all" ? " selected" : ""}>全部</option>${diseases.map((value) => `<option value="${escapeHtml(value)}"${disease === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}</select></label></div>
          <div class="stats-table-wrap"><table class="stats-table"><thead><tr><th>地区（区县级）</th><th>发病数</th><th>人口基数（演示）</th><th>发病率（/10万）</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(row.region)}</td><td>${row.count}</td><td>${row.population ? row.population.toLocaleString("zh-CN") : "待配置"}</td><td>${row.rate === null ? "待配置" : row.rate.toFixed(2)}</td></tr>`).join("")}</tbody></table></div>
        </section>
        ${populationForm}
        <p class="stats-note">发病率 = 发病数 ÷ 人口基数 × 100000。当前人口基数为演示数据，仅用于验证计算流程，不代表真实地区人口；接入真实人口数据后应替换并复核口径。</p>`;
    } else if (tab === "spillover") {
      const outside = cases.filter((item) => item.addressType && item.addressType !== "本县区");
      const twoHeat = outside.filter((item) => ["登革热", "基孔肯雅热"].includes(item.diseaseName)).length;
      const groups = new Map();
      outside.forEach((item) => {
        const key = `${item.diseaseName}||${item.addressType}`;
        const row = groups.get(key) || { disease: item.diseaseName, addressType: item.addressType, count: 0, twoHeat: 0 };
        row.count += 1;
        if (["登革热", "基孔肯雅热"].includes(item.diseaseName)) row.twoHeat += 1;
        groups.set(key, row);
      });
      const rows = [...groups.values()].sort((a, b) => b.count - a.count || a.disease.localeCompare(b.disease, "zh-CN"));
      body = `
        <div class="stats-kpis">
          <div><span>跨区域来源病例</span><strong>${outside.length}</strong><small>现住址类型不是本县区</small></div>
          <div><span>其中两热病例</span><strong>${twoHeat}</strong><small>登革热 / 基孔肯雅热</small></div>
          <div><span>涉及病种</span><strong>${new Set(outside.map((item) => item.diseaseName)).size}</strong><small>当前可见病例</small></div>
        </div>
        <section class="stats-card">
          <div class="stats-card-head"><h3>外溢观察表</h3><span>按疾病与现住址类型汇总</span></div>
          ${rows.length ? `<div class="stats-table-wrap"><table class="stats-table"><thead><tr><th>疾病名称</th><th>现住址类型</th><th>病例数</th><th>其中两热</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHtml(row.disease)}</td><td>${escapeHtml(row.addressType)}</td><td>${row.count}</td><td>${row.twoHeat}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty-line">当前筛选条件下没有跨区域来源病例。</div>'}
        </section>
        <p class="stats-note">外溢观察基于系统内病例现住址类型汇总，用于提示跨区域来源；不是实时外溢监测，也不替代疾控现场流调结论。</p>`;
    } else {
      const qualityRows = tasks.map((task) => {
        const evidence = Array.isArray(task.evidence) ? task.evidence : [];
        const missing = [];
        if (!evidence.some((item) => /^LAB/i.test(String(item)))) missing.push("缺LAB证据");
        if (task.status === "NEED_MORE_INFO") missing.push("待补充");
        if (task.riskLevel === "HIGH" && !["CONFIRMED", "REJECTED", "MERGED"].includes(task.status)) missing.push("高风险未确认");
        return { task, evidenceCount: evidence.length, missing };
      });
      const missingLabCount = qualityRows.filter((row) => row.missing.includes("缺LAB证据")).length;
      const needInfoCount = qualityRows.filter((row) => row.missing.includes("待补充")).length;
      const caseIssues = cases.filter((item) => !item.diagnosisStatus || item.diagnosisStatus === "未分类" || !item.addressType || !item.populationCategory || !item.idCardHash).length;
      const avgEvidence = tasks.length ? (qualityRows.reduce((sum, row) => sum + row.evidenceCount, 0) / tasks.length).toFixed(1) : "0.0";
      body = `
        <div class="stats-kpis">
          <div><span>平均证据引用数</span><strong>${avgEvidence}</strong><small>可见任务</small></div>
          <div><span>缺 LAB 证据任务</span><strong>${missingLabCount}</strong><small>需要补充实验室证据</small></div>
          <div><span>待补充任务</span><strong>${needInfoCount}</strong><small>等待材料补充</small></div>
          <div><span>病例信息待完善</span><strong>${caseIssues}</strong><small>诊断状态/现住址类型/人群分类等</small></div>
        </div>
        <section class="stats-card">
          <div class="stats-card-head"><h3>任务质量统计</h3><span>${qualityRows.length} 个可见任务</span></div>
          ${qualityRows.length ? `<div class="stats-table-wrap"><table class="stats-table"><thead><tr><th>任务</th><th>状态</th><th>风险</th><th>证据数</th><th>质量提示</th></tr></thead><tbody>${qualityRows.map((row) => `<tr><td><button class="text-button" type="button" data-open-task="${escapeHtml(row.task.id)}">${escapeHtml(row.task.id)}</button><span class="stats-cell-sub">${escapeHtml(row.task.title)}</span></td><td>${escapeHtml(STATUS_META[row.task.status]?.label || row.task.status)}</td><td>${escapeHtml(row.task.riskLabel || row.task.riskLevel || "—")}</td><td>${row.evidenceCount}</td><td>${row.missing.length ? escapeHtml(row.missing.join("、")) : "字段完整"}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty-line">当前筛选条件下暂无任务。</div>'}
        </section>
        <p class="stats-note">质量统计仅针对系统内当前可见任务与病例；证据提示用于辅助补齐材料，不改变原有审核结论。</p>`;
    }

    return `
      <div class="page-heading">
        <div>
          <h1>统计分析</h1>
          <p>年度、地区人群、发病率、外溢观察和质量统计；当前基于系统内可见数据快照，不冒充外部实时上报数据。</p>
        </div>
        <div class="page-heading-actions">${yearSelect}</div>
      </div>
      <nav class="stats-tabs" aria-label="统计分析页签">${tabs.map(([id, label]) => `<button class="stats-tab ${tab === id ? "active" : ""}" type="button" data-stats-tab="${id}">${label}</button>`).join("")}</nav>
      <div class="stats-body">${body}</div>`;
  }

  function renderPage() {
    const main = $("#mainContent");
    const pages = {
      home: renderHome,
      tasks: renderTasksPage,
      alerts: renderAlertsPage,
      query: renderQueryPage,
      stats: renderStatsPage,
      templates: renderTemplatesPage,
      help: renderHelpPage,
      manage: renderManagePage,
    };
    main.innerHTML = (pages[state.page] || renderHome)();
  }

  function render() {
    const main = $("#mainContent");
    if (!state.loggedIn) {
      document.body.classList.add("logged-out");
      main.className = "main-content login-main";
      main.innerHTML = renderLoginPage();
      return;
    }
    document.body.classList.remove("logged-out");
    main.className = "main-content";
    const visibleIds = topNavItems().filter((item) => item.visible).map((item) => item.id);
    if (!visibleIds.includes(state.page)) state.page = "home";
    if (state.page === "manage") main.classList.add("manage-main");
    renderTopNav();
    renderHeaderUser();
    ensureManagementData();
    renderPage();
    const unread = (NOTIFICATIONS_BY_ROLE[state.role] || []).filter((item) => !item.read).length;
    const badge = $("#notificationBadge");
    badge.hidden = unread === 0;
    badge.textContent = String(unread);
    if (state.taskId && $("#workspaceDialog").open) renderWorkspaceDialog();
  }

  function toast(message) {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
  }

  function showDialog(title, html, confirmText, toastText, onConfirm = null) {
    const dialog = $("#actionDialog");
    $("#dialogTitle").textContent = title;
    $("#dialogBody").innerHTML = html;
    $("#dialogConfirm").textContent = confirmText;
    pendingDialog = { toastText, onConfirm };
    if (!dialog.open) dialog.showModal();
  }

  function nowLabel() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return `${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  function applyPush(task, leader) {
    const time = nowLabel();
    task.status = "INITIAL_APPROVED";
    task.assignedTo = leader.id;
    task.pushChain = [...(task.pushChain || []), { stage: "推送终审", name: leader.name, time }];
    if (!NOTIFICATIONS_BY_ROLE[leader.id]) NOTIFICATIONS_BY_ROLE[leader.id] = [];
    NOTIFICATIONS_BY_ROLE[leader.id].unshift({
      title: `新任务待终审：${task.title}`,
      content: `任务 ${task.id} 已由初审推送给您，请进入终审。`,
      time,
      read: false,
    });
    state.pushFeedback = {
      taskId: task.id,
      leaderId: leader.id,
      leaderName: leader.name,
      time,
      message: `推送成功：已推送给 ${leader.name}（${leader.title}）`,
    };
    void persistTask(task);
    void persistNotification(leader.id, NOTIFICATIONS_BY_ROLE[leader.id][0]);
    renderWorkspaceDialog();
    toast(`推送成功：已推送给 ${leader.name}`);
  }

  function toggleTaskCompletion(taskId = state.taskId) {
    const task = taskId ? taskById(taskId) : currentTask();
    if (!task || !canConfirmTaskClosure()) {
      toast("只有系统管理员和数据管理员可以设置任务完成状态");
      return;
    }
    task.taskCompleted = !task.taskCompleted;
    task.completedAt = task.taskCompleted ? nowLabel() : null;
    task.completedBy = task.taskCompleted ? currentRole().name : null;
    state.pushFeedback = {
      taskId: task.id,
      time: nowLabel(),
      message: task.taskCompleted ? `工作台任务已完成：${currentRole().name}已确认完成` : "工作台任务已恢复为未完成",
    };
    if (state.taskId === task.id) renderWorkspaceDialog();
    else render();
    void persistTask(task);
    toast(task.taskCompleted ? "任务已标记为已完成" : "已取消任务完成状态");
  }

  const QUALITY_SCORE_PARTS = {
    case_refs: ["病例引用", 20],
    venue_ref: ["场所引用", 15],
    exposure_window: ["暴露时间窗", 15],
    evidence_present: ["证据完整性", 10],
    evidence_traceable: ["证据可追溯", 20],
    model_reason: ["模型理由", 20],
  };

  function applyRealInference(task, candidate, payload) {
    const oldSource = task.sourceCase;
    const oldTarget = task.targetCase;
    if (candidate.candidate_no) task.candidateNo = candidate.candidate_no;
    if (candidate.source_case_no) task.sourceCase = candidate.source_case_no;
    if (candidate.target_case_no) task.targetCase = candidate.target_case_no;
    if (oldSource !== task.sourceCase) delete task.sourcePersonCode;
    if (oldTarget !== task.targetCase) delete task.targetPersonCode;
    if (candidate.relation_type) task.relationType = candidate.relation_type;
    if (candidate.risk_level) {
      task.riskLevel = candidate.risk_level;
      task.riskLabel = { HIGH: "高风险", GENERAL: "一般风险", LOW: "低风险" }[candidate.risk_level] || candidate.risk_level;
    }
    if (candidate.exposure_start) task.exposureStart = String(candidate.exposure_start).slice(0, 16);
    if (candidate.exposure_end) task.exposureEnd = String(candidate.exposure_end).slice(0, 16);
    if (candidate.venue_code) task.venueCode = candidate.venue_code;
    if (candidate.venue_name) task.venueName = candidate.venue_name;
    if (Number.isFinite(Number(candidate.risk_score))) task.score = Number(candidate.risk_score);
    if (Number.isFinite(Number(candidate.model_confidence))) task.modelConfidence = Number(candidate.model_confidence);
    if (Number.isFinite(Number(candidate.suggested_generation))) task.generation = Number(candidate.suggested_generation);
    if (candidate.contact_mode) task.contactMode = candidate.contact_mode;
    if (Number.isFinite(Number(candidate.duration_minutes))) task.contactDurationMinutes = Number(candidate.duration_minutes);
    if (Array.isArray(candidate.measures)) task.measures = candidate.measures;
    if (candidate.path_summary) task.pathSummary = candidate.path_summary;
    if (Array.isArray(candidate.evidence_refs)) task.evidence = candidate.evidence_refs;
    if (Array.isArray(candidate.rule_hits)) task.ruleHits = candidate.rule_hits;
    if (Array.isArray(candidate.counter_evidence)) task.counterEvidence = candidate.counter_evidence.join("\n");
    else if (typeof candidate.counter_evidence === "string") task.counterEvidence = candidate.counter_evidence;
    if (candidate.model_reason) task.modelReason = candidate.model_reason;
    const quality = payload.quality || {};
    const candidateScore = Array.isArray(quality.candidate_scores)
      ? quality.candidate_scores.find((item) => item.candidate_no === task.candidateNo) || quality.candidate_scores[0]
      : null;
    if (candidateScore && Number.isFinite(Number(candidateScore.score))) {
      task.score = Number(candidateScore.score);
      task.modelConfidence = Number(candidateScore.score);
      if (candidateScore.criteria) {
        const scoreParts = {};
        Object.entries(candidateScore.criteria).forEach(([key, earned]) => {
          const meta = QUALITY_SCORE_PARTS[key];
          if (meta) scoreParts[meta[0]] = [Number(earned), meta[1]];
        });
        if (Object.keys(scoreParts).length) task.scoreParts = scoreParts;
      }
    }
    // A fresh inference is a new candidate, so even a task that was previously
    // returned, approved, rejected, or merged must go back to pending review.
    task.status = candidate.status || "PENDING_REVIEW";
    task.lastInference = {
      model: payload.model || "deepseek-chat",
      durationMs: payload.durationMs || 0,
      at: nowLabel(),
      mode: "real-llm",
      status: "success",
      candidateNo: task.candidateNo,
      modelSteps: payload.modelSteps || 0,
      toolCalls: payload.toolCalls || [],
      knowledge: payload.knowledge || payload.quality?.knowledge || null,
      privacy: payload.privacy || null,
      quality: quality.candidate_score === undefined ? null : {
        traceId: quality.traceId || null,
        candidate_score: quality.candidate_score,
        candidate_threshold: quality.candidate_threshold,
        candidate_passed: quality.candidate_passed,
        passed: quality.passed,
        score_attempts: quality.score_attempts,
        requires_human_review: quality.requires_human_review,
        issues: quality.issues || [],
        candidate_score_detail: candidateScore || null,
      },
    };
  }

  async function handleRerunAI() {
    const task = currentTask();
    if (!task || !canReview()) return;
    if (state.aiRerunPending) {
      toast("真实大模型正在返回，请稍候");
      return;
    }
    state.aiRerunPending = true;
    state.progressHidden = false;
    state.wsView = "workspace";
    progressToken += 1;
    const token = progressToken;
    progressRun = {
      taskId: task.id,
      stages: [
        { ...PROGRESS_PHASES[0], status: "done" },
        { ...PROGRESS_PHASES[1], status: "done" },
        { ...PROGRESS_PHASES[2], status: "done" },
        { ...PROGRESS_PHASES[3], status: "running" },
      ],
      llmEvents: [
        { kind: "round", text: "已生成 agent-input-v0.2，提交真实 Agent 推理（非离线 mock）…" },
        { kind: "tool", text: "等待 DeepSeek 多轮推理及实际工具调用返回…" },
      ],
      llmExpanded: true,
      finished: false,
      percent: 76,
      realLlm: { model: "deepseek-chat" },
    };
    renderWorkspaceDialog();
    toast("已提交真实 Agent：正在等待大模型返回，可能需要几十秒");
    try {
      const dataset = state.token ? await loadTaskDataset(task.id) : null;
      if (token !== progressToken || state.taskId !== task.id) return;
      if (dataset) state.taskDataset = dataset;
      const response = await fetch(`${AGENT_API_BASE}/api/agent/rerun`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: buildAgentInput(task, dataset || taskDatasetFor(task)) }),
      });
      const payload = await response.json().catch(() => ({ ok: false, error: "Agent 桥返回的不是 JSON" }));
      if (token !== progressToken || state.taskId !== task.id) return;
      if (!response.ok || !payload.ok) {
        const detail = payload.detail ? `：${String(payload.detail).split(/\r?\n/).filter(Boolean).slice(-2).join(" ")}` : "";
        throw new Error(`${payload.error || "真实 Agent 运行失败"}${detail}`);
      }
      const candidates = Array.isArray(payload.result?.candidate_links) ? payload.result.candidate_links : [];
      const candidate = candidates[0];
      if (!candidate) throw new Error("Agent 运行成功，但没有返回 candidate_links");
      applyRealInference(task, candidate, payload);
      task.inferredLinks = candidates;
      task.inferredConfirmedLinks = Array.isArray(payload.result?.confirmed_links) ? payload.result.confirmed_links : [];
      const actualTools = Array.isArray(payload.toolCalls) ? payload.toolCalls : [];
      const modelSteps = Number(payload.modelSteps) || 0;
      const knowledgeInfo = payload.knowledge || payload.quality?.knowledge || { query: "", hits: [] };
      const knowledgeHits = Array.isArray(knowledgeInfo.hits) ? knowledgeInfo.hits : [];
      const privacyReport = payload.privacy || { removedSensitiveFields: 0, maskedMatches: 0 };
      progressRun.stages[3].status = "done";
      progressRun.llmEvents = [
        { kind: "round", text: `真实 Agent：${modelSteps || "多"} 轮模型输出` },
        { kind: "round", text: `知识库检索：${knowledgeInfo.query || "—"}（命中 ${knowledgeHits.length} 条）` },
        ...knowledgeHits.slice(0, 3).map((hit) => ({ kind: "tool", text: `知识库命中 · ${hit.knowledgeId} · ${hit.title}` })),
        ...actualTools.map((tool, index) => ({ kind: "tool", text: `调用工具 tool · ${tool}（第 ${index + 1} 次）` })),
        ...(payload.quality && payload.quality.candidate_score != null ? [{
          kind: "result",
          text: `可信度评分：${payload.quality.candidate_score} / 100 · 阈值 ${payload.quality.candidate_threshold ?? "—"} · ${payload.quality.candidate_passed ? "通过" : "未通过"} · 第 ${payload.quality.score_attempts ?? 0} 次评分`,
        }] : []),
        { kind: "result", text: `隐私保护：移除敏感字段 ${privacyReport.removedSensitiveFields || 0} 项 · 文本掩码 ${privacyReport.maskedMatches || 0} 处` },
        { kind: "result", text: `本次返回候选传播链 ${candidates.length} 条（页面将全部列出，需人工审核）` },
        { kind: "result", text: `真实模型返回：${task.candidateNo} · ${task.riskLevel} · ${task.relationType}` },
      ];
      const toolSummary = actualTools.length
        ? `真实工具调用 ${actualTools.length} 次：${actualTools.join(" → ")}`
        : "真实模型已返回；本次未捕获到工具调用日志";
      progressRun.stages[3].desc = `${toolSummary} · 知识库命中 ${knowledgeHits.length} 条`;
      progressRun.llmExpanded = false;
      progressRun.percent = 94;
      progressRun.stages.push({ ...PROGRESS_PHASES[4], status: task.status === "CONFIRMED" ? "done" : "running" });
      progressRun.percent = task.status === "CONFIRMED" ? 100 : 97;
      progressRun.finished = true;
      progressRun.realLlm = { model: payload.model || "deepseek-chat", durationMs: payload.durationMs || 0 };
      state.aiRerunPending = false;
      const saved = await persistTask(task);
      renderWorkspaceDialog();
      const seconds = ((payload.durationMs || 0) / 1000).toFixed(1);
      toast(saved
        ? `真实大模型推理完成（${seconds} 秒），候选链已更新为 version ${task.versionNo}`
        : `真实大模型推理完成（${seconds} 秒），但保存到后端失败，请重试`);
    } catch (error) {
      if (token !== progressToken || state.taskId !== task.id) return;
      state.aiRerunPending = false;
      const message = error instanceof Error ? error.message : String(error);
      progressRun.stages[3].status = "error";
      progressRun.llmEvents.push({ kind: "result", text: `真实模型调用失败：${message}` });
      task.lastInference = { at: nowLabel(), mode: "real-llm", status: "error", error: message };
      renderWorkspaceDialog();
      toast(`真实大模型推理失败：${message}`);
    }
  }

  function createNewTask(title, diseaseCode, uploadedFiles = []) {
    const diseases = {
      INFLUENZA: { name: "流行性感冒", leaders: ["expert", "expert_li"] },
      NOROVIRUS: { name: "诺如病毒胃肠炎", leaders: ["expert_zhou"] },
      DENGUE: { name: "登革热", leaders: ["expert_lin"] },
      CHIKUNGUNYA: { name: "基孔肯雅热", leaders: ["expert_lin", "expert_other"] },
    };
    const disease = diseases[diseaseCode] || diseases.INFLUENZA;
    let ordinal = 5;
    while (TASKS.some((task) => task.id === `T20261228-${String(ordinal).padStart(3, "0")}`)) ordinal += 1;
    const suffix = String(ordinal).padStart(3, "0");
    const template = TASKS.find((task) => task.id === "T20261228-004") || TASKS[0];
    const task = JSON.parse(JSON.stringify(template).replaceAll("004", suffix));
    const assignee = ["reviewer", "expert"].includes(state.role) ? state.role : "reviewer";
    Object.assign(task, {
      id: `T20261228-${suffix}`,
      title,
      diseaseName: disease.name,
      date: "2026-12-28",
      updated: "刚刚",
      status: "PENDING_REVIEW",
      assignedTo: assignee,
      confirmedLinkNo: null,
      confirmedCount: 0,
      candidateCount: 1,
      versionNo: 1,
      taskCompleted: false,
      completedAt: null,
      completedBy: null,
      responsibleLeaderIds: disease.leaders,
      pushChain: [
        { stage: "上传", name: state.role === "data_admin" ? "数据管理员" : state.role === "admin" ? "系统管理员" : "当前用户", time: "刚刚" },
        { stage: "推送初审", name: assignee === "expert" ? "专家/科室负责人" : "研判复核人员", time: "刚刚" },
      ],
    });
    const customFiles = uploadedFiles.map((file, index) => {
      const lower = file.name.toLowerCase();
      const kind = lower.endsWith(".xlsx") ? "xlsx" : lower.endsWith(".csv") ? "csv" : lower.endsWith(".docx") ? "docx" : lower.endsWith(".pdf") ? "pdf" : lower.endsWith(".txt") ? "txt" : "txt";
      return { id: `new-${suffix}-${index}`, name: file.name, label: "上传文件", kind, customText: "" };
    });
    task.files = uploadedFiles.length
      ? customFiles
      : DEFAULT_INPUT_FILES.map((file) => ({ ...file }));
    TASKS.unshift(task);
    return task;
  }

  function openNewTaskDialog() {
    const html = `
      <div class="new-task-form">
        <label class="field"><span>任务名称</span><input id="newTaskTitle" value="新建传染病研判任务" autocomplete="off"></label>
        <label class="field"><span>病种</span><select id="newTaskDisease">
          <option value="INFLUENZA">流行性感冒</option>
          <option value="NOROVIRUS">诺如病毒胃肠炎</option>
          <option value="DENGUE">登革热</option>
          <option value="CHIKUNGUNYA">基孔肯雅热</option>
        </select></label>
        <label class="field full"><span>输入文件（可多选，xlsx / csv / docx / pdf / txt）</span><input id="newTaskFiles" type="file" multiple accept=".xlsx,.csv,.docx,.pdf,.txt"></label>
        <p class="form-hint">未选择文件时使用样例输入文件；创建后的任务会出现在任务列表，并自动纳入你的可见范围。</p>
      </div>
    `;
    showDialog("新建分析任务", html, "创建并开始分析", null, () => {
      const title = $("#newTaskTitle")?.value.trim();
      if (!title) {
        toast("请填写任务名称");
        return false;
      }
      const files = Array.from($("#newTaskFiles")?.files || []);
      const diseaseCode = $("#newTaskDisease")?.value;
      const task = createNewTask(title, diseaseCode, files);
      state.page = "tasks";
      state.taskQuery = "";
      state.taskStatus = "all";
      state.taskDateFrom = "";
      state.taskDateTo = "";
      render();
      void (async () => {
        await persistTask(task);
        if (files.length) await uploadNewTaskFiles(task, files);
        else if (state.page === "tasks") render();
      })();
      toast(files.length ? `任务 ${task.id} 已创建，正在上传 ${files.length} 个输入文件…` : `任务 ${task.id} 已创建并加入任务列表`);
      return true;
    });
  }

  function showReviewDialog(task, stage, action, changedFields = [], form = null) {
    const labels = {
      CONFIRM: "通过",
      MODIFY: "修改后通过",
      NEED_MORE_INFO: "打回待补充",
      MERGE: "合并到其他候选",
      REJECT: "驳回",
      APPROVE: "终审通过",
      RETURN: "打回退回初审",
    };
    const descriptions = {
      CONFIRM: "状态将进入待终审，候选链仍不会写为正式链。",
      MODIFY: "修改后的字段将进入待终审。",
      NEED_MORE_INFO: "状态将置为待补充，补充后可重新初审。",
      MERGE: "需选择被合并到的候选链；原候选将置为已合并。",
      REJECT: "候选链将驳回，不进入正式链。",
      APPROVE: "终审通过后系统写入正式传播链，并保留审核记录。",
      RETURN: "状态将退回待初审。",
    };
    const changed = changedFields.length
      ? `<p>已修改字段：${changedFields.map((field) => `<code>${escapeHtml(field)}</code>`).join("、")}</p>`
      : "";
    showDialog(
      labels[action] || action,
      `<p>将提交：<code>candidateNo=${escapeHtml(task.candidateNo)}</code>　<code>stage=${stage}</code>　<code>action=${escapeHtml(action)}</code></p>
       <p>${escapeHtml(descriptions[action] || "")}</p>${changed}
       <p>审核意见：${escapeHtml($("#reviewComment")?.value.trim() || "（未填写）")}</p>`,
      "确认",
      null,
      () => {
        if (form) applyReviewFields(form, task, stage);
        applyReviewAction(task, stage, action, changedFields);
        return true;
      }
    );
  }

  function applyReviewFields(form, task, stage) {
    const data = new FormData(form);
    const text = (name) => String(data.get(name) ?? "").trim();
    const lines = (name) => text(name).split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    const setText = (field, source, target) => {
      const value = text(source);
      if (value) task[target] = value;
    };
    const setNumber = (field, source, target, min = 0, max = 100) => {
      const value = Number(text(source));
      if (Number.isFinite(value) && value >= min && value <= max) task[target] = value;
    };

    setText("source_case_no", "source_case_no", "sourceCase");
    setText("source_person_code", "source_person_code", "sourcePersonCode");
    setText("target_case_no", "target_case_no", "targetCase");
    setText("target_person_code", "target_person_code", "targetPersonCode");
    setText("relation_type", "relation_type", "relationType");
    setText("venue_code", "venue_code", "venueCode");
    setText("venue_name", "venue_name", "venueName");
    setText("exposure_start", "exposure_start", "exposureStart");
    setText("exposure_end", "exposure_end", "exposureEnd");

    if (stage === "INITIAL") {
      setText("risk_level", "risk_level", "riskLevel");
      setNumber("risk_score", "risk_score", "score");
      setNumber("model_confidence", "model_confidence", "modelConfidence");
      setNumber("suggested_generation", "suggested_generation", "generation", 1, 99);
      setText("contact_mode", "contact_mode", "contactMode");
      setNumber("duration_minutes", "duration_minutes", "contactDurationMinutes", 0, 1440);
      task.evidence = lines("evidence_refs");
      task.ruleHits = lines("rule_hits");
      task.measures = lines("measures");
      task.counterEvidence = text("counter_evidence");
      task.modelReason = text("model_reason");
      task.pathSummary = text("path_summary");
    } else {
      setText("final_risk_level", "final_risk_level", "riskLevel");
      setNumber("generation", "generation", "generation", 1, 99);
      task.modelReason = text("evidence_summary");
    }
  }

  function applyReviewAction(task, stage, action, changedFields = []) {
    const time = nowLabel();
    if (action === "APPROVE") {
      task.status = "CONFIRMED";
      task.confirmedLinkNo = task.confirmedLinkNo || `LINK-${task.id.replace(/^T/, "")}-01`;
      task.confirmedCount = 1;
      task.pushChain = [...(task.pushChain || []), { stage: "终审通过", name: "专家/科室负责人", time }];
      state.pushFeedback = { taskId: task.id, time, message: `终审通过：已写入正式传播链 ${task.confirmedLinkNo}` };
      toast("终审通过，已写入正式传播链");
    } else if (action === "RETURN") {
      task.status = "PENDING_REVIEW";
      task.assignedTo = "reviewer";
      task.pushChain = [...(task.pushChain || []), { stage: "打回初审", name: "专家/科室负责人", time }];
      state.pushFeedback = { taskId: task.id, time, message: "已打回初审，任务已退回研判复核人员" };
      toast("已打回初审");
    } else if (action === "NEED_MORE_INFO") {
      task.status = "NEED_MORE_INFO";
      state.pushFeedback = { taskId: task.id, time, message: "已打回待补充，等待补充材料后重新初审" };
      toast("已打回待补充");
    } else if (action === "REJECT") {
      task.status = "REJECTED";
      state.pushFeedback = { taskId: task.id, time, message: "已驳回该候选传播链" };
      toast("已驳回该候选传播链");
    } else if (action === "MERGE") {
      task.status = "MERGED";
      state.pushFeedback = { taskId: task.id, time, message: "已合并该候选传播链" };
      toast("已合并该候选传播链");
    }
    if (changedFields.length && ["APPROVE", "REJECT", "MERGE"].includes(action)) {
      state.pushFeedback.message += `；已记录 ${changedFields.length} 项修改`;
    }
    void persistTask(task);
    renderWorkspaceDialog();
  }

  function changedReviewFields(form, stage) {
    const original = JSON.parse(form.dataset.original || "{}");
    const data = new FormData(form);
    const changed = [];
    for (const [key, oldValue] of Object.entries(original)) {
      const newValue = String(data.get(key) ?? "");
      if (newValue.trim() !== String(oldValue).trim()) changed.push(key);
    }
    return changed;
  }

  function handleReviewSubmit(kind) {
    const form = $("#reviewForm");
    if (!form) return;
    const task = currentTask();
    if (!task) return;
    const stage = form.dataset.stage;
    const changed = changedReviewFields(form, stage);
    let action;
    if (kind === "pass") {
      action = stage === "INITIAL" ? (changed.length ? "MODIFY" : "CONFIRM") : "APPROVE";
      if (stage === "INITIAL") {
        const selected = form.querySelector('input[name="nextLeader"]:checked') || $('input[name="nextLeader"]:checked');
        if (!selected) {
          toast("请先在“推送下一阶段人员”中选择负责人。");
          return;
        }
        const leader = LEADERS[selected.value];
        if (!leader) {
          toast("请选择负责本任务的终审负责人。");
          return;
        }
        showDialog(
          action === "MODIFY" ? "修改后通过并推送" : "通过并推送下一阶段",
          `<p>将提交：<code>action=${action}</code>，并选择下一阶段负责人：</p>
           <p><strong>${escapeHtml(leader.name)}</strong> · ${escapeHtml(leader.title)} · ${escapeHtml(leader.scope)}</p>
           ${changed.length ? `<p>已修改字段：${changed.map((field) => `<code>${escapeHtml(field)}</code>`).join("、")}</p>` : ""}`,
          "确认推送",
          null,
          () => {
            applyReviewFields(form, task, stage);
            applyPush(task, leader);
            return true;
          }
        );
        return;
      }
    } else if (kind === "return") {
      action = stage === "INITIAL" ? "NEED_MORE_INFO" : "RETURN";
    } else {
      return;
    }
    showReviewDialog(task, stage, action, changed, form);
  }

  function handlePushNext() {
    const task = currentTask();
    if (!task) return;
    const form = $("#reviewForm");
    const reviewStage = form?.dataset.stage || "INITIAL";
    const changed = form ? changedReviewFields(form, reviewStage) : [];
    const selected = $('input[name="nextLeader"]:checked');
    if (!selected) {
      toast("请选择负责本任务的下一阶段负责人。");
      return;
    }
    const leader = LEADERS[selected.value];
    if (!leader) return;
    showDialog(
      "推送下一阶段",
      `<p>将把任务 <code>${escapeHtml(task.id)}</code> 推送给：</p>
       <p><strong>${escapeHtml(leader.name)}</strong> · ${escapeHtml(leader.title)} · ${escapeHtml(leader.scope)}</p>
       <p>仅负责本任务领域的终审负责人可选；未获推送的终审人员不会看到该任务。</p>`,
      "确认推送",
      null,
      () => {
        if (form) applyReviewFields(form, task, reviewStage);
        applyPush(task, leader);
        return true;
      }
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

  function fileKindForName(name) {
    const extension = (name.split(".").pop() || "").toLowerCase();
    return ["xlsx", "csv", "docx", "pdf", "txt"].includes(extension) ? extension : "txt";
  }

  async function uploadNewTaskFiles(task, files) {
    if (!task || !Array.isArray(files) || files.length === 0) return;
    if (!state.token) {
      toast("当前是预览模式，文件仅保存在本地索引，无法上传预览");
      return;
    }
    const uploaded = [];
    for (const file of files) {
      try {
        const saved = await uploadTaskFileToBackend(task.id, file);
        if (saved) uploaded.push({ ...saved, label: "上传文件", customText: "" });
      } catch (error) {
        toast(`文件 ${file.name} 上传失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (uploaded.length === 0) return;
    task.files = uploaded;
    taskDatasetCache.delete(task.id);
    await persistTask(task);
    if (state.taskId === task.id) {
      state.inputFiles = uploaded.map((item) => ({ ...item }));
      state.selectedFile = uploaded[0].id;
      if ($("#workspaceDialog").open) renderWorkspaceDialog();
    } else {
      render();
    }
    toast(`已上传 ${uploaded.length} / ${files.length} 个任务输入文件`);
  }

  function simulateUploads(files) {
    const accepted = Array.from(files).filter((file) => /\.(xlsx|csv|docx|pdf|txt)$/i.test(file.name));
    if (accepted.length === 0) {
      toast("请选择 xlsx、csv、docx、pdf 或 txt 文件。");
      return;
    }
    const uploadTaskId = state.taskId;
    if (!uploadTaskId || !taskById(uploadTaskId)) {
      toast("请先打开一个任务，再上传文件");
      return;
    }
    const token = ++uploadToken;
    const pending = accepted.map((file, index) => ({
      id: `upload-${Date.now()}-${index}`,
      taskId: uploadTaskId,
      name: file.name,
      kind: fileKindForName(file.name),
      progress: 0,
      file,
    }));
    state.uploads.push(...pending.map(({ file, ...item }) => item));
    renderWorkspaceDialog();
    let tick = 0;
    const timer = setInterval(() => {
      if (token !== uploadToken) {
        clearInterval(timer);
        return;
      }
      tick += 1;
      let hasPending = false;
      state.uploads.forEach((item) => {
        if (item.progress < 100) {
          item.progress = Math.min(100, item.progress + 25);
          hasPending = hasPending || item.progress < 100;
        }
      });
      const completed = state.uploads.filter((item) => item.progress >= 100);
      state.uploads = state.uploads.filter((item) => item.progress < 100);
      completed.forEach(async (item) => {
        const source = pending.find((pendingItem) => pendingItem.id === item.id);
        const task = taskById(item.taskId || uploadTaskId);
        if (!task || !source?.file) return;
        if (state.token) {
          try {
            const saved = await uploadTaskFileToBackend(task.id, source.file);
            if (!saved) return;
            const uploadedFile = { ...saved, label: "上传文件", customText: "" };
            const baseFiles = Array.isArray(task.files)
              ? task.files.map((file) => ({ ...file }))
              : DEFAULT_INPUT_FILES.map((file) => ({ ...file }));
            const existingIndex = baseFiles.findIndex((file) => file.name === uploadedFile.name);
            if (existingIndex >= 0) {
              const old = baseFiles[existingIndex];
              if (String(old.id).startsWith("WF-") && old.id !== uploadedFile.id) {
                void deleteTaskFileFromBackend(task.id, old.id);
              }
              baseFiles[existingIndex] = uploadedFile;
            } else {
              baseFiles.push(uploadedFile);
            }
            task.files = baseFiles;
            taskDatasetCache.delete(task.id);
            if (state.taskId === task.id) {
              state.inputFiles = baseFiles.map((file) => ({ ...file }));
              state.selectedFile = uploadedFile.id;
            }
            void persistTask(task).then(async () => {
              if (state.taskId === task.id) {
                const dataset = await loadTaskDataset(task.id, true);
                if (dataset && state.taskId === task.id && $("#workspaceDialog").open) {
                  state.taskDataset = dataset;
                  renderWorkspaceDialog();
                }
              }
            });
            if (state.taskId === task.id) {
              toast(`文件 ${uploadedFile.name} 已上传，可点击预览`);
              renderWorkspaceDialog();
            }
          } catch (error) {
            toast(`文件上传到 Spring Boot 失败：${error instanceof Error ? error.message : String(error)}`);
          }
        } else {
          const localFile = { id: item.id, name: item.name, label: "补充材料", kind: item.kind, customText: "" };
          const baseFiles = Array.isArray(task.files) ? task.files.map((file) => ({ ...file })) : DEFAULT_INPUT_FILES.map((file) => ({ ...file }));
          const existingIndex = baseFiles.findIndex((file) => file.name === localFile.name);
          if (existingIndex >= 0) baseFiles[existingIndex] = localFile;
          else baseFiles.push(localFile);
          task.files = baseFiles;
          if (state.taskId === task.id) {
            state.inputFiles = baseFiles.map((file) => ({ ...file }));
            state.selectedFile = localFile.id;
          }
          if (state.taskId === task.id) renderWorkspaceDialog();
        }
      });
      renderWorkspaceDialog();
      if (!hasPending && state.uploads.length === 0) clearInterval(timer);
    }, 180);
  }

  function handleDemoAction(action) {
    if (action === "new-task") {
      openNewTaskDialog();
      return;
    }
    if (action === "dispatch") {
      const task = currentTask();
      if (task && canDispatch()) showDispatchDialog(task);
    }
  }

  async function submitImport(form) {
    const fileInput = form.querySelector('input[type="file"]');
    const file = fileInput?.files?.[0];
    if (!file) {
      state.importFeedback = { ok: false, message: "请先选择要导入的 xlsx / csv / docx / pdf / txt 文件" };
      render();
      return;
    }
    if (!state.token) {
      state.importFeedback = { ok: false, message: "当前是静态预览未登录状态，请先通过登录页使用数据管理员账号登录后再上传" };
      render();
      return;
    }
    const payload = new FormData(form);
    toast(`正在上传并解析 ${file.name}…`);
    try {
      const response = await fetch(`${API_BASE}/api/import/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${state.token}` },
        body: payload,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || body.code !== 200 || !body.data) {
        throw new Error(body.message || `上传失败（HTTP ${response.status}）`);
      }
      const data = body.data;
      state.importFeedback = {
        ok: Number(data.errorRows || 0) === 0,
        message: `上传成功：${file.name} → 批次 ${data.batchNo}；总行数 ${data.totalRows}，成功 ${data.successRows}，错误 ${data.errorRows}`,
      };
      toast("导入文件上传成功");
    } catch (error) {
      state.importFeedback = { ok: false, message: `上传失败：${error instanceof Error ? error.message : String(error)}` };
      toast("导入文件上传失败");
    }
    render();
  }

  function bindEvents() {
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const pickImportFile = target.closest("[data-pick-import-file]");
      if (pickImportFile) {
        $("#importFile")?.click();
        return;
      }
      const loginAccount = target.closest("[data-login-account]");
      if (loginAccount) {
        const account = DEMO_ACCOUNTS.find((item) => item.role === loginAccount.dataset.loginAccount);
        if (account) {
          const usernameInput = $("#loginUsername");
          const passwordInput = $("#loginPassword");
          if (usernameInput) usernameInput.value = ROLES[account.role].username;
          if (passwordInput) passwordInput.value = account.password;
          passwordInput?.focus();
        }
        return;
      }
      const nav = target.closest("[data-nav]");
      if (nav) {
        event.preventDefault();
        if ($("#workspaceDialog").open) {
          progressToken += 1;
          $("#workspaceDialog").close();
        }
        if (nav.dataset.manageTarget) state.manageSection = nav.dataset.manageTarget;
        navigate(nav.dataset.nav);
        return;
      }
      const open = target.closest("[data-open-task]");
      if (open) {
        event.preventDefault();
        if ($("#actionDialog").open) $("#actionDialog").close();
        openTask(open.dataset.openTask, open.dataset.openTab ? { tab: open.dataset.openTab } : {});
        if (open.dataset.openTab === "disposition") scrollToTaskChain();
        return;
      }
      const wsView = target.closest("[data-ws-view]");
      if (wsView) {
        state.wsView = wsView.dataset.wsView;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const jumpChain = target.closest("[data-jump-chain]");
      if (jumpChain) {
        state.wsView = "disposition";
        state.chainExpandedStage = buildTaskChain(currentTask()).currentStageId || state.chainExpandedStage;
        withViewTransition(renderWorkspaceDialog);
        scrollToTaskChain();
        return;
      }
      const chainStageButton = target.closest("[data-chain-stage]");
      if (chainStageButton) {
        const stageId = chainStageButton.dataset.chainStage;
        state.chainExpandedStage = state.chainExpandedStage === stageId ? null : stageId;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const dashboardRefresh = target.closest("[data-dashboard-refresh]");
      if (dashboardRefresh) {
        state.dashboardPulse = (Number(state.dashboardPulse) || 0) + 1;
        renderWorkspaceDialog();
        return;
      }
      const resetSimpleRange = target.closest("[data-reset-simple-map-range]");
      if (resetSimpleRange) {
        const task = currentTask();
        if (task) {
          state.mapDateStart = "";
          state.mapDateEnd = "";
          updateSimpleTimelineUi(movementRouteData(task));
          scheduleSimpleRouteMapRefresh(0);
        }
        return;
      }
      const simpleRouteNode = target.closest("[data-simple-route-node]");
      if (simpleRouteNode) {
        const task = currentTask();
        if (task && routeMapInstance && routeMapInfoWindow) {
          const data = movementRouteData(task);
          const stop = data.stops[Number(simpleRouteNode.dataset.simpleRouteNode)];
          if (stop) {
            const person = data.persons[stop.person];
            routeMapInfoWindow.setContent(`<div class="route-simple-info-shell">${routeSimpleInfoHtml(stop, person)}</div>`);
            routeMapInfoWindow.open(routeMapInstance, [stop.lng, stop.lat]);
            routeMapInstance.setZoomAndCenter(16, [stop.lng, stop.lat]);
            document.querySelectorAll("[data-simple-route-node]").forEach((item) => item.classList.toggle("active", item === simpleRouteNode));
          }
        }
        return;
      }
      const simpleReplayButton = target.closest("[data-simple-route-replay]");
      if (simpleReplayButton) {
        toggleSimpleRouteReplay(simpleReplayButton);
        return;
      }
      const simpleRouteModeButton = target.closest("[data-simple-route-mode]");
      if (simpleRouteModeButton) {
        state.mapRouteMode = simpleRouteModeButton.dataset.simpleRouteMode || "walking";
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapDayButton = target.closest("[data-map-day]");
      if (mapDayButton) {
        state.mapDay = mapDayButton.dataset.mapDay;
        state.mapNavigatedLeg = null;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapTabButton = target.closest("[data-map-tab]");
      if (mapTabButton) {
        state.mapTab = mapTabButton.dataset.mapTab || "chain";
        state.mapPerson = "all";
        state.mapVenue = "all";
        state.mapDay = "all";
        state.mapPeopleQuery = "";
        state.mapNavigatedLeg = null;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapChainButton = target.closest("[data-map-chain]");
      if (mapChainButton) {
        state.mapTab = "chain";
        state.mapChainIndex = Number(mapChainButton.dataset.mapChain) || 0;
        state.mapPerson = "all";
        state.mapVenue = "all";
        state.mapDay = "all";
        state.mapNavigatedLeg = null;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapRoleButton = target.closest("[data-map-role]");
      if (mapRoleButton) {
        state.mapTab = "people";
        state.mapRole = String(mapRoleButton.dataset.mapRole || "all").toLowerCase();
        state.mapPerson = "all";
        state.mapDay = "all";
        state.mapPeopleQuery = "";
        state.mapNavigatedLeg = null;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapPersonButton = target.closest("[data-map-person]");
      if (mapPersonButton) {
        state.mapTab = "people";
        state.mapPerson = mapPersonButton.dataset.mapPerson;
        state.mapVenue = "all";
        state.mapDay = "all";
        state.mapNavigatedLeg = null;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapVenueButton = target.closest("[data-map-venue]");
      if (mapVenueButton) {
        state.mapTab = "venues";
        state.mapVenue = mapVenueButton.dataset.mapVenue || "all";
        state.mapPerson = "all";
        state.mapDay = "all";
        state.mapNavigatedLeg = null;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const toggleMap3DButton = target.closest("[data-toggle-map-3d]");
      if (toggleMap3DButton) {
        state.map3D = !state.map3D;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const toggleMapHeatButton = target.closest("[data-toggle-map-heat]");
      if (toggleMapHeatButton) {
        state.mapHeat = !state.mapHeat;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const resetMapTimeButton = target.closest("[data-reset-map-time]");
      if (resetMapTimeButton) {
        state.mapTimeFrom = "";
        state.mapTimeTo = "";
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const mapNavButton = target.closest("[data-map-nav-index]");
      if (mapNavButton) {
        void navigateRouteLeg(Number(mapNavButton.dataset.mapNavIndex), mapNavButton.dataset.mapNavMode || "walking");
        return;
      }
      const routePlaybackButton = target.closest("[data-toggle-route-playback]");
      if (routePlaybackButton) {
        toggleRoutePlayback(routePlaybackButton);
        return;
      }
      const reviewAlertButton = target.closest("[data-review-alert]");
      if (reviewAlertButton) {
        const alertItem = buildAlerts().find((item) => item.id === reviewAlertButton.dataset.reviewAlert);
        if (alertItem) openWarningSignalDialog(alertItem);
        return;
      }
      const alertSettingsButton = target.closest("[data-alert-settings]");
      if (alertSettingsButton) {
        openAlertSettingsDialog();
        return;
      }
      const statsTabButton = target.closest("[data-stats-tab]");
      if (statsTabButton) {
        state.statsTab = statsTabButton.dataset.statsTab;
        withViewTransition(render);
        return;
      }
      const resetAlertSignalButton = target.closest("[data-reset-alert-signal-filter]");
      if (resetAlertSignalButton) {
        state.alertJudgmentFilter = "all";
        state.alertWarningTypeFilter = "all";
        withViewTransition(render);
        return;
      }
      const caseDetailButton = target.closest("[data-case-detail]");
      if (caseDetailButton) {
        openCaseDetail(caseDetailButton.dataset.caseDetail);
        return;
      }
      const caseDuplicateButton = target.closest("[data-case-duplicate]");
      if (caseDuplicateButton) {
        openCaseDuplicate(caseDuplicateButton.dataset.caseDuplicate);
        return;
      }
      const exportCasesButton = target.closest("[data-export-cases]");
      if (exportCasesButton) {
        exportCaseReportExcel();
        return;
      }
      const toggleCaseAdvancedButton = target.closest("[data-toggle-case-advanced]");
      if (toggleCaseAdvancedButton) {
        state.caseAdvancedOpen = !state.caseAdvancedOpen;
        render();
        return;
      }
      const resetCaseFilterButton = target.closest("[data-reset-case-filter]");
      if (resetCaseFilterButton) {
        state.caseQuery = "";
        state.caseType = "all";
        state.caseDisease = "all";
        state.caseAudit = "all";
        state.caseDateFrom = "";
        state.caseDateTo = "";
        state.caseAddressType = "all";
        state.caseDiagnosisStatus = "all";
        state.casePopulation = "all";
        state.caseAgeGroup = "all";
        state.caseRegion = "all";
        state.caseAdvancedOpen = false;
        render();
        return;
      }
      const alertFilterButton = target.closest("[data-alert-filter]");
      if (alertFilterButton) {
        state.alertFilter = alertFilterButton.dataset.alertFilter;
        withViewTransition(render);
        return;
      }
      const resetTaskFilter = target.closest("[data-reset-task-filter]");
      if (resetTaskFilter) {
        state.taskQuery = "";
        state.taskStatus = "all";
        state.taskSort = "updated_desc";
        state.taskDateFrom = "";
        state.taskDateTo = "";
        withViewTransition(render);
        return;
      }
      const manageSectionButton = target.closest("[data-manage-section]");
      if (manageSectionButton) {
        state.manageSection = manageSectionButton.dataset.manageSection;
        state.manageFeedback = null;
        withViewTransition(render);
        return;
      }
      const refreshUsersButton = target.closest("[data-refresh-users]");
      if (refreshUsersButton) {
        setManageFeedback("ok", "正在从后端刷新全部人员与权限信息…");
        render();
        void loadUsersFromBackend(true);
        return;
      }
      const toggleUserFormButton = target.closest("[data-toggle-user-form]");
      if (toggleUserFormButton) {
        state.showUserForm = !state.showUserForm;
        render();
        return;
      }
      const resetUserFilterButton = target.closest("[data-reset-user-filter]");
      if (resetUserFilterButton) {
        state.userQuery = "";
        render();
        return;
      }
      const refreshAuditButton = target.closest("[data-refresh-audit]");
      if (refreshAuditButton) {
        reloadAuditNow();
        return;
      }
      const auditToggleButton = target.closest("[data-audit-toggle]");
      if (auditToggleButton) {
        const auditId = auditToggleButton.dataset.auditToggle;
        state.auditExpandedId = String(state.auditExpandedId) === String(auditId) ? null : auditId;
        render();
        return;
      }
      const auditPageButton = target.closest("[data-audit-page]");
      if (auditPageButton && !auditPageButton.disabled) {
        const page = Number(auditPageButton.dataset.auditPage);
        if (Number.isFinite(page) && page > 0) {
          state.auditPage = page;
          reloadAuditNow();
        }
        return;
      }
      const resetAuditFilterButton = target.closest("[data-reset-audit-filter]");
      if (resetAuditFilterButton) {
        state.auditModule = "all";
        state.auditUserId = "";
        state.auditDateFrom = "";
        state.auditDateTo = "";
        state.auditPage = 1;
        reloadAuditNow();
        return;
      }
      const exportAuditButton = target.closest("[data-export-audit]");
      if (exportAuditButton) {
        void exportAuditLogs(exportAuditButton.dataset.exportAudit === "json" ? "json" : "csv");
        return;
      }
      const graphScopeButton = target.closest("[data-graph-scope]");
      if (graphScopeButton) {
        state.graphScope = graphScopeButton.dataset.graphScope;
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const saveContactButton = target.closest("[data-save-contact]");
      if (saveContactButton) {
        const task = currentTask();
        const row = saveContactButton.closest("[data-contact-row]");
        if (!task || !row || !canUpdateDisposition()) {
          toast("当前角色不能更新密接随访状态");
          return;
        }
        const contacts = ensureContactFollowUps(task);
        const contact = contacts.find((item) => item.contactNo === row.dataset.contactRow);
        if (!contact) return;
        contact.status = row.querySelector("[data-contact-status]")?.value || contact.status;
        contact.nextFollowUpAt = row.querySelector("[data-contact-next]")?.value || "";
        contact.notes = row.querySelector("[data-contact-notes]")?.value.trim() || "";
        contact.lastFollowUpAt = nowLabel();
        contact.updatedBy = currentRole().name;
        task.contactFollowUps = contacts;
        void persistTask(task);
        renderWorkspaceDialog();
        toast("密接随访状态已保存");
        return;
      }
      const saveSampleButton = target.closest("[data-save-sample]");
      if (saveSampleButton) {
        const task = currentTask();
        const row = saveSampleButton.closest("[data-sample-row]");
        if (!task || !row || !canUpdateDisposition()) {
          toast("当前角色不能更新样本检测状态");
          return;
        }
        const samples = ensureSampleTracking(task);
        const sample = samples.find((item) => item.sampleNo === row.dataset.sampleRow);
        if (!sample) return;
        sample.status = row.querySelector("[data-sample-status]")?.value || sample.status;
        sample.updatedAt = nowLabel();
        sample.updatedBy = currentRole().name;
        task.sampleTracking = samples;
        void persistTask(task);
        renderWorkspaceDialog();
        toast("样本检测状态已保存");
        return;
      }
      const addCollaborationButton = target.closest("[data-add-collaboration]");
      if (addCollaborationButton) {
        const task = currentTask();
        const composer = addCollaborationButton.closest(".collaboration-composer");
        const org = composer?.querySelector("[data-collab-org]")?.value.trim() || "";
        const text = composer?.querySelector("[data-collab-text]")?.value.trim() || "";
        if (!task || !canUpdateDisposition()) {
          toast("当前角色不能添加协作记录");
          return;
        }
        if (!org || !text) {
          toast("请填写协作机构和协作内容");
          return;
        }
        task.collaborationLogs = [...(Array.isArray(task.collaborationLogs) ? task.collaborationLogs : []), {
          at: nowLabel(), org, author: currentRole().name, role: state.role, text,
        }];
        void persistTask(task);
        renderWorkspaceDialog();
        toast("协作记录已保存");
        return;
      }
      const completeTaskButton = target.closest("[data-toggle-task-complete]");
      if (completeTaskButton) {
        toggleTaskCompletion(completeTaskButton.dataset.toggleTaskComplete || state.taskId);
        return;
      }
      const completeDispositionButton = target.closest("[data-complete-disposition]");
      if (completeDispositionButton) {
        completeDisposition();
        return;
      }
      const removeFile = target.closest("[data-remove-file]");
      if (removeFile) {
        event.stopPropagation();
        if (!canEditTaskFiles()) {
          toast("当前角色只读查看任务文件");
          return;
        }
        const removedId = removeFile.dataset.removeFile;
        state.inputFiles = state.inputFiles.filter((file) => file.id !== removedId);
        if (state.selectedFile === removedId) state.selectedFile = "result";
        const task = currentTask();
        if (task) {
          task.files = state.inputFiles.map((file) => ({ ...file }));
          taskDatasetCache.delete(task.id);
          void persistTask(task);
          void deleteTaskFileFromBackend(task.id, removedId).finally(() => {
            if (state.taskId === task.id && state.token) {
              void loadTaskDataset(task.id, true).then((dataset) => {
                if (dataset && state.taskId === task.id && $("#workspaceDialog").open) {
                  state.taskDataset = dataset;
                  renderWorkspaceDialog();
                }
              });
            }
          });
        }
        renderWorkspaceDialog();
        return;
      }
      const file = target.closest("[data-select-file]");
      if (file) {
        state.selectedFile = file.dataset.selectFile;
        const task = currentTask();
        if (task && state.loggedIn && state.token && !taskDatasetCache.has(task.id)) {
          state.taskDataset = null;
          renderWorkspaceDialog();
          void loadTaskDataset(task.id).then((dataset) => {
            if (dataset && state.taskId === task.id && $("#workspaceDialog").open) {
              state.taskDataset = dataset;
              renderWorkspaceDialog();
            }
          });
        } else {
          if (task) state.taskDataset = taskDatasetCache.get(task.id) || null;
          renderWorkspaceDialog();
        }
        return;
      }
      const uploadTrigger = target.closest("[data-upload-trigger]");
      if (uploadTrigger) {
        $("#filePicker").click();
        return;
      }
      const progressToggle = target.closest("[data-toggle-progress]");
      if (progressToggle) {
        state.progressHidden = !state.progressHidden;
        renderWorkspaceDialog();
        return;
      }
      const rerunAi = target.closest("[data-rerun-ai]");
      if (rerunAi) {
        handleRerunAI();
        return;
      }
      const llmToggle = target.closest("[data-toggle-llm]");
      if (llmToggle) {
        if (progressRun) progressRun.llmExpanded = !progressRun.llmExpanded;
        const task = currentTask();
        if (task) refreshProgressOnly(task);
        return;
      }
      const reviewSubmit = target.closest("[data-review-submit]");
      if (reviewSubmit) {
        handleReviewSubmit(reviewSubmit.dataset.reviewSubmit);
        return;
      }
      const pushNext = target.closest("[data-push-next]");
      if (pushNext) {
        handlePushNext();
        return;
      }
      const reviewAction = target.closest("[data-review-action]");
      if (reviewAction) {
        const task = currentTask();
        if (task) {
          const form = $("#reviewForm");
          const stage = reviewAction.dataset.stage;
          showReviewDialog(task, stage, reviewAction.dataset.reviewAction, form ? changedReviewFields(form, stage) : [], form);
        }
        return;
      }
      const demo = target.closest("[data-demo-action]");
      if (demo) {
        handleDemoAction(demo.dataset.demoAction);
        return;
      }
      const close = target.closest("[data-close-dialog]");
      if (close) {
        const dialog = close.closest("dialog");
        if (dialog && dialog.id !== "workspaceDialog") dialog.close();
      }
    });

    document.addEventListener("submit", (event) => {
      const form = event.target.closest("form[data-form]");
      if (!form) return;
      event.preventDefault();
      const data = new FormData(form);
      const type = form.dataset.form;
      if (type === "login-form") {
        void loginWithBackend(String(data.get("username") || "").trim(), String(data.get("password") || ""));
        return;
      }
      if (type === "import-demo") {
        void submitImport(form);
        return;
      }
      if (type === "report-demo") {
        exportReport(form);
        return;
      }
      if (type === "task-filter") {
        state.taskQuery = String(data.get("query") || "");
        state.taskStatus = String(data.get("status") || "all");
        state.taskSort = String(data.get("sort") || "updated_desc");
        state.taskDateFrom = String(data.get("dateFrom") || "");
        state.taskDateTo = String(data.get("dateTo") || "");
        render();
        return;
      }
      if (type === "user-filter") {
        state.userQuery = String(data.get("query") || "");
        render();
        return;
      }
      if (type === "user-create") {
        void handleCreateUser(form);
        return;
      }
      if (type === "role-assign") {
        void handleAssignRole(form);
        return;
      }
      if (type === "audit-filter") {
        const dateFrom = String(data.get("dateFrom") || "");
        const dateTo = String(data.get("dateTo") || "");
        if (dateFrom && dateTo && dateFrom > dateTo) {
          toast("开始日期不能晚于结束日期");
          return;
        }
        state.auditUserId = String(data.get("userId") || "");
        state.auditModule = String(data.get("module") || "all");
        state.auditDateFrom = dateFrom;
        state.auditDateTo = dateTo;
        state.auditPage = 1;
        reloadAuditNow();
        return;
      }
      if (type === "population-base") {
        const next = { ...state.populationBase };
        form.querySelectorAll("[data-population-region]").forEach((input) => {
          const region = input.dataset.populationRegion;
          const value = Number(input.value);
          if (region && Number.isFinite(value) && value >= 0) next[region] = Math.round(value);
        });
        state.populationBase = next;
        savePopulationBase();
        void appendClientAudit("POPULATION_BASE_UPDATE", "SETTING", "POPULATION_BASE", next, "REPORT");
        render();
        toast("人口基数已保存（演示配置）");
        return;
      }
      if (type === "map-time-filter") {
        const from = String(data.get("timeFrom") || "");
        const to = String(data.get("timeTo") || "");
        const fromMinutes = routeTimeMinutes(from);
        const toMinutes = routeTimeMinutes(to);
        if (fromMinutes !== null && toMinutes !== null && fromMinutes > toMinutes) {
          toast("热度时段开始时间不能晚于结束时间");
          return;
        }
        state.mapTimeFrom = from;
        state.mapTimeTo = to;
        renderWorkspaceDialog();
        return;
      }
      if (type === "query-filter") {
        state.caseQuery = String(data.get("query") || "");
        state.caseType = String(data.get("caseType") || "all");
        state.caseDisease = String(data.get("caseDisease") || "all");
        state.caseAudit = String(data.get("caseAudit") || "all");
        state.caseDateFrom = String(data.get("caseDateFrom") || "");
        state.caseDateTo = String(data.get("caseDateTo") || "");
        state.caseAddressType = String(data.get("caseAddressType") || "all");
        state.caseDiagnosisStatus = String(data.get("caseDiagnosisStatus") || "all");
        state.casePopulation = String(data.get("casePopulation") || "all");
        state.caseAgeGroup = String(data.get("caseAgeGroup") || "all");
        state.caseRegion = String(data.get("caseRegion") || "all");
        render();
        return;
      }
      if (type === "alert-signal-filter") {
        state.alertWarningTypeFilter = String(data.get("warningType") || "all");
        state.alertJudgmentFilter = String(data.get("judgment") || "all");
        render();
        return;
      }
      toast("样例：表单未连接后端，请求未发送。");
    });

    document.addEventListener("input", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.matches("[data-map-people-query]")) applyMapPeopleSearch();
      if (target?.matches("[data-map-timeline-start], [data-map-timeline-end]")) applySimpleTimelineRange();
    });

    document.addEventListener("change", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.matches("[data-stats-year]")) {
        state.statsYear = target.value || "all";
        render();
        return;
      }
      if (target.matches("[data-stats-incidence-disease]")) {
        state.statsIncidenceDisease = target.value || "all";
        render();
        return;
      }
      if (target.matches("[data-map-path-slot]")) {
        if (target.dataset.mapPathSlot === "0") state.mapPathA = target.value || "";
        else state.mapPathB = target.value || "";
        withViewTransition(renderWorkspaceDialog);
        return;
      }
      const userSelect = target.closest('form[data-form="role-assign"] select[name="userId"]');
      if (!userSelect) return;
      const form = userSelect.closest("form");
      const submit = form?.querySelector('button[type="submit"]');
      const user = state.users.find((item) => String(item.id) === String(userSelect.value));
      if (!form || !user) {
        if (submit) submit.disabled = true;
        return;
      }
      const roleSelect = form.querySelector('select[name="roleCode"]');
      const currentRole = Array.isArray(user.roleCodes) ? user.roleCodes[0] : "";
      if (roleSelect && currentRole && [...roleSelect.options].some((option) => option.value === currentRole)) {
        roleSelect.value = currentRole;
      }
      const scopeInput = form.querySelector('input[name="dataScope"]');
      if (scopeInput) {
        scopeInput.value = (Array.isArray(user.dataScopes) && user.dataScopes[0]) || user.regionCode || user.orgCode || "全部";
      }
      if (submit) {
        submit.disabled = false;
        submit.textContent = "更新角色与权限";
      }
    });

    $("#filePicker").addEventListener("change", (event) => {
      if (!canEditTaskFiles()) {
        event.target.value = "";
        return;
      }
      const files = event.target.files;
      if (files && files.length) simulateUploads(files);
      event.target.value = "";
    });

    document.addEventListener("dragover", (event) => {
      const zone = event.target.closest?.("[data-drop-zone]");
      if (!zone) return;
      event.preventDefault();
      zone.classList.add("drop-active");
    });
    document.addEventListener("dragleave", (event) => {
      const zone = event.target.closest?.("[data-drop-zone]");
      if (zone) zone.classList.remove("drop-active");
    });
    document.addEventListener("drop", (event) => {
      const zone = event.target.closest?.("[data-drop-zone]");
      if (!zone) return;
      event.preventDefault();
      zone.classList.remove("drop-active");
      if (event.dataTransfer?.files?.length) simulateUploads(event.dataTransfer.files);
    });

    $("#notificationButton").addEventListener("click", () => {
      renderNotifications();
      $("#notificationDialog").showModal();
    });

    $("#logoutButton").addEventListener("click", () => {
      void logoutCurrentUser();
    });

    $("#dialogConfirm").addEventListener("click", () => {
      const current = pendingDialog;
      if (!current) return;
      if (current.onConfirm && current.onConfirm() === false) return;
      $("#actionDialog").close();
      pendingDialog = null;
      if (current.toastText) toast(current.toastText);
    });

  $("#workspaceExit").addEventListener("click", closeWorkspace);
  $("#workspaceDialog").addEventListener("close", () => {
    clearDashboardMotion();
    if (state.taskId) {
      progressToken += 1;
      routeMapGeneration += 1;
      disposeRouteMap();
      progressRun = null;
        state.taskId = null;
        render();
      }
    });
    $("#workspaceDialog").addEventListener("cancel", () => {
      progressToken += 1;
    });

    $$("dialog").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog && dialog.id !== "workspaceDialog") dialog.close();
      });
    });
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    state.populationBase = loadPopulationBase();
    state.alertSettings = loadAlertSettings();
    const preview = params.get("preview");
    const saved = savedAuth();
    if (preview && ROLES[preview]) {
      state.role = preview;
      state.loggedIn = true;
    } else if (saved) {
      state.role = saved.role;
      state.accountUsername = saved.accountUsername || "";
      state.userId = saved.userId ?? null;
      state.token = saved.token || null;
      state.loggedIn = true;
    } else {
      const prefillRole = params.get("role");
      if (prefillRole && ROLES[prefillRole]) state.loginPrefill = prefillRole;
    }
    if (state.loggedIn && state.token) await loadWorkbenchFromBackend();
    const view = params.get("view");
    if (state.loggedIn) {
      const visibleIds = topNavItems().filter((item) => item.visible).map((item) => item.id);
      if (view === "workspace") state.page = "tasks";
      else if (view && visibleIds.includes(view)) state.page = view;
    }
    bindEvents();
    render();
    if (state.loggedIn && view === "workspace") {
      const requestedTask = params.get("task") || visibleTasks()[0]?.id;
      if (requestedTask && visibleTasks().some((task) => task.id === requestedTask)) {
        const tab = params.get("tab");
        const file = params.get("file");
        const instant = params.get("progress") === "done";
        openTask(requestedTask, {
          tab: ["workspace", "review", "graph", "map", "dashboard", "disposition", "report"].includes(tab) ? tab : "workspace",
          file: file || "result",
          instant,
        });
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
