# 前端样例 v2：低装饰的三栏工作区

这是按第二版反馈重做的静态前端样例。第一版的主要问题也在这里记下来，方便后续接真实接口时不要再走回去：

- 首版有营销页式大卡片、渐变、阴影和“你好 reviewer”欢迎区，**太商业化**，不像日常使用的桌面工具；
- 首版把 `link:initial_review`、`query:read`、数据范围、角色能力说明直接显示在页面上，**人员权限写出来很突兀**；
- 首版工作区中间变成多标签业务面板，**挡住了原本要的严格三栏**；
- 首版左侧文件行像按钮列表而不是文件树，**没有真正的文件图标**；
- 首版中间堆了概览数字、证据、审核、报告等太多业务，**功能很全但杂乱**。

这一版修正为：只做界面和入口，权限只影响哪些菜单和按钮出现，**不在页面上解释权限**。

## 1. 现在长什么样

### 1.1 顶部

```text
[盾形标志] 流调传播链智能研判   首页   任务   综合查询   系统管理/数据管理/审计管理    🔔   reviewer 研判复核人员  正常  退出
```

- 没有演示角色下拉条、没有权限徽章、没有“数据范围”提示。
- 需要查看不同角色的界面时，用 URL 的 `?role=` 参数切换（见第 5 节），正式系统不会有这个开关。

### 1.2 首页

```text
最近任务                                                        [全部任务] [新建分析任务]
┌─────────────────────────────────────────────────────┬──────────────────────────┐
│ 最近任务                                             │ 我的待办                  │
│ 任务标题 / 编号        状态     病种       更新时间    │ 待初审/待终审任务          │
│ ...                                                  │                          │
│                                                      │ 快捷入口                  │
│                                                      │ 全部任务 / 综合查询 ...    │
└─────────────────────────────────────────────────────┴──────────────────────────┘
```

首页只保留任务入口。没有大幅欢迎语、没有数字卡片、没有权限说明。

### 1.3 工作区

进入任务后，工作区本体是 **严格三栏**：左文件、中预览、右 AI 推理进度。三栏高度相同，中间有一条竖线分隔，不再被业务标签替换。

```text
任务 / T20261228-004
某学校流感样病例聚集性疫情   待初审
T20261228-004   批次 IB-20261228-004   流行性感冒   高风险   version 2

┌── 工作区 ── 初审 ── 报告 ─────────────────────────────────────────────┐
├─────────────────┬─────────────────────────────────────┬─────────────────┤
│ 文件             │ candidate_link.md                   │ AI 推理进度      │
│ ▾ 输入文件 7     │                                     │ 分析完成，等待初审 │
│   📄 persons.json│      [传播链关系图：病例 A → 病例 B]     │ ▓▓▓▓▓▓▓▓░░ 82%  │
│   📄 cases.json  │      dashed 候选边 / solid 正式边      │ ✓ 解析输入       │
│   📄 venues.json │                                     │ ✓ 规则与图计算   │
│   ...            │     关系 代次 风险 可信度             │ ✓ 模型推理       │
│ ▾ 结果 1         │                                     │ ✓ 可信度评分     │
│   📝 candidate_link.md (selected)                       │ ● 人工复核       │
│ ▸ 模板 2         │                                     │  运行日志        │
└─────────────────┴─────────────────────────────────────┴─────────────────┘
```

关键交互：

1. **点击左侧任意输入文件**：中间从传播链切到该 JSON 文件的代码视图。文件预览有行号，没有嵌在中间的 Tab。
2. **点击左侧“结果”里的 `candidate_link.md`**：中间渲染传播链关系图。
3. **中间不再是选项卡**，只显示当前选中的单个文件或传播链结果。
4. 原先中间的业务内容被移到工作区**上方选项卡**：`工作区` / `初审`（专家为 `终审`）/ `报告`。
5. `初审/终审` 和 `报告` 是普通前台业务页，只在对应角色和状态下出现入口；不改变三栏的“工作区”本身。
6. 左侧文件使用**折角文档图标**：JSON 文件是米黄色 JSON 文档图标，结果文件是绿色 MD 图标，模板是紫色文档图标。分组可折叠，数量显示在分组标题右侧。
7. 右侧展示步骤、进度条和日志；错误会用文字标注，不能只靠颜色。

### 1.4 业务页（顶部选项卡）

- **初审页**：来源目标病例、候选链号、证据、规则命中、反向证据、审核意见、初审动作（确认通过 / 修改后通过 / 退回补充 / 合并 / 驳回）。
- **终审页**：候选链摘要、审核意见、终审 / 退回初审 / 驳回。
- **报告页**：报告类型、格式、目标编号、导出按钮。
- 初审页/终审页只在当前角色有审核权限时才有选项卡；不会出现“只有管理员才能点”的说明文字。

## 2. 视觉取向

- 背景：浅灰 `#f4f5f7` + 1px 边线；没有大圆角、渐变、投影和营销卡片。
- 按钮：低饱和蓝为主，次要操作白底细边；不使用大号图标按钮组成的卡片阵列。
- 状态：用小圆点 + 状态文字，不再用一堆彩色胶囊堆满页面。
- 字号：13px 基础，辅助 10～11px；内容优先，不做大标题式排版。
- 页面整体是“工具”，不是“宣传页”：首屏直接看到任务，进入工作区直接看到文件和结果。

参考截图：

![reviewer 首页](screenshots/home-reviewer.png)

![严格三栏工作区 · 默认渲染传播链](screenshots/workspace-reviewer.png)

![点击 persons.json 后的中间文件预览](screenshots/workspace-file.png)

![工作区上方的初审选项卡](screenshots/workspace-review.png)

![专家终审页](screenshots/workspace-expert.png)

## 3. 权限入口矩阵（只保存在文档里，不放进主界面）

权限码以 `epidemic-chain-auth/.../RoleDefinition.java` 和 `data.sql` 的默认映射为准。

### 3.1 角色 × 页面入口

| 入口 | admin 系统管理员 | data_admin 数据管理员 | reviewer 研判复核人员 | expert 专家/科室负责人 | auditor 审计人员 |
|---|:---:|:---:|:---:|:---:|:---:|
| 首页 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 任务列表 / 打开任务 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 综合查询 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 工作区三栏（文件 / 传播链结果 / 推理进度） | ✓ | ✓ | ✓ | ✓ | ✓ |
| 工作区上方“报告”选项卡 / 导出 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 工作区上方“初审”选项卡 / 初审动作 | — | — | ✓（仅 PENDING_REVIEW / NEED_MORE_INFO） | — | — |
| 工作区上方“终审”选项卡 / 终审动作 | — | — | — | ✓（仅 INITIAL_APPROVED） | — |
| 派发核查任务入口 | — | — | ✓ | ✓ | — |
| 系统管理 → 新建用户 | ✓ | — | — | — | — |
| 系统管理 → 角色授权 | ✓ | — | — | — | — |
| 数据管理 → 数据导入 | — | ✓ | — | — | — |
| 审计管理 → 审计查询 | ✓ | — | — | — | ✓ |
| 收消息 / 查看自己的通知 | ✓ | ✓ | ✓ | ✓ | ✓ |

说明：

- 没有对应权限的角色，对应的顶部菜单或上方选项卡**不显示**；没有状态条件的审核动作也不显示。
- 初审动作：`CONFIRM / MODIFY / REJECT / MERGE / NEED_MORE_INFO`，仅 `link:initial_review` 且 `PENDING_REVIEW` 或 `NEED_MORE_INFO`。当前状态已是 `NEED_MORE_INFO` 时，不显示再次“退回补充”。
- 终审动作：`APPROVE / REJECT / RETURN`，仅 `link:final_approve` 且 `INITIAL_APPROVED`。
- 高风险候选链的初审人与终审人必须不同；`APPROVE` 成功后同事务写 `confirmed_link`、`review_record`、`audit_log`。前端不提供绕过这个规则的入口。
- 派发：`link:initial_review` 或 `link:final_approve` 任一权限可以看到“派发核查任务”；仅 `query:read` 不够。当前样例只展示入口，因为疑点列表和可派发用户列表接口还没补。
- `admin` 默认没有 `data:import`，也不能初审/终审；`data_admin` 不能审计、也不能审批。

### 3.2 明确不要出现的按钮

1. 无 `link:initial_review`：没有初审提交按钮，没有“修改候选链”入口。
2. 无 `link:final_approve`：没有终审/退回初审按钮；reviewer 不能点终审。
3. 无 `data:import`：没有数据导入、批次查询入口；admin 默认也没有。
4. 无 `audit:read`：没有审计入口。
5. 无 `user:manage / permission:manage`：没有新建用户 / 角色授权。
6. 没有报告审批按钮：需求没有报告审批接口，`report_record.approved_by` 当前为 null。
7. 没有消息“标为已读”：当前后端没有 mark-read 接口；只展示 read 字段。
8. 没有审计手工新增/删除/修改：`append_audit_log` 由业务事务内部写入。
9. 没有任务反馈、关闭、手工超期处理：当前无对应 API；超期由 `list_notifications` 刷新。
10. 没有“设置”：没有 settings API。
11. 没有报告历史/下载：目前 export 只返回本地 `filePath`，没有 HTTP 下载流和历史列表。
12. 没有用户列表/可派发用户列表：当前后端没有查询接口，管理员只能用 userId 手输，派发无法选负责人。
13. 没有病例事实编辑：`save_case_data` / `get_case_for_edit` 尚未实现，查询页只读。

## 4. 需要补的后端接口（界面样板已留位）

| 缺口 | 受影响的位置 |
|---|---|
| 任务列表 / 我的待办 / 历史任务查询 | 首页的最近任务、待办、任务列表 |
| 疑点列表 `suspicion_item` 查询 | 派发核查任务目前没有 suspicionNo 来源 |
| 用户列表 / 可派发用户列表 | 角色授权的 userId、派发任务的 assigneeId 只能手输 |
| 通知标记已读 / 未读数 | 铃铛只能展示 read 字段，不能消未读 |
| 报告历史列表 / 下载 URL | 导出后不能下载或重新打开 |
| 任务反馈、关闭、超期处理 | 当前只有 dispatch 和 notifications |
| 审核待办查询 / 审核记录列表 | 审核页可由当前任务访问，但没有独立审核中心列表 |

现有可以直接接的接口：登录、退出、`/api/query/cases/search`、`/api/graph/chains/query`、`/api/reports/export`、`/api/review/submit`、`/api/tasks/dispatch`、`/api/notifications`、`/api/import/upload`、`/api/import/batches/{batchNo}`、`/api/admin/users`、`/api/admin/users/{id}/role`、`/api/audit/logs/query`、`/api/audit/logs`（审计追加以业务内部为主）。

## 5. 预览与验证

直接打开 `index.html`。角色只能通过 URL 预览，不在页面上显示角色切换条：

```text
index.html?role=reviewer&view=home
index.html?role=reviewer&view=workspace&task=T20261228-004
index.html?role=reviewer&view=workspace&task=T20261228-004&file=persons
index.html?role=reviewer&view=workspace&task=T20261228-004&tab=review
index.html?role=expert&view=workspace&task=T20261228-003&tab=review
index.html?role=admin&view=manage
index.html?role=auditor&view=manage
index.html?role=data_admin&view=manage
```

`file=` 可选 `persons / cases / venues / tracks / contacts / lab_results / epi_records / input_schema / output_schema / result`；`tab=` 可选 `workspace / review / report`。这些只是样例参数，正式系统由路由和登录权限控制。

已用 Edge headless 验证（DOM + 截图）：

- 工作区 DOM 中存在且只存在 3 个 `workspace-pane`，分别是文件、预览、推理进度；
- 中间没有 Tab 容器；点击 `persons.json` 后 `preview-body` 内是 `.code-view`，默认结果选中 `result` 时是 `.chain-result`；
- 页面正文没有 `link:initial_review`、`query:read`、权限、数据范围等开发者文案；
- reviewer 的初审页出现 5 个初审动作，expert 的终审页出现 3 个终审动作；admin 任务页没有审核或派发按钮；
- admin 管理页有用户管理、角色授权、审计日志，没有数据导入；
- data_admin 管理页只有数据导入；auditor 管理页只有审计日志；
- 所有样例页面在 1440 宽度下可正常渲染。

样例是纯静态 HTML/CSS/JS，未调用真实 API、未写数据库。
