# 前端样例 v16：路线规划细化与路径回放

这一版按 v3 反馈继续修正：退出按钮去边框、推理收起改图标、传播链预览改成完整内部字段与路径/建议，不再用简化关系图代替结果。

## 0. 输入文件格式的结论

**输入文件不必须是 JSON。**

- 需求文档 **C-04** 写的是：一期接收固定模板的 `xlsx / csv`、`docx / txt` 和**可复制文字的 PDF**，不处理扫描图片 OCR。
- 后端模块3的解析路由也是 `xlsx / csv / docx / pdf / txt`；PDF 只做文本抽取，`doc`（旧版 Word 二进制）不在支持范围内。
- `agent-input-v0.2` JSON 是 Agent 的**统一数据契约**：由上传的原始文件解析、清洗、预处理后生成。它不是要求用户手工准备的文件格式。
- 因此工作区左侧展示的是 **任务原始输入文件**：csv、xlsx、pdf、docx、txt 混合出现，带不同的折角文件图标；点哪个就在中间看到它的直接内容。Agent JSON 模板仍在“模板下载”里，供需要标准化数据包的场景使用。

因此，工作区三栏中的“输入文件”不再列 7 个 JSON，改为：

```text
人员信息.csv       病例数据.xlsx     场所台账.xlsx
活动轨迹.csv       密切接触记录.csv   实验室检测.pdf
流调笔录.docx      补充说明.txt
结果/candidate_link.md
```

前 8 个文件可用鼠标悬停显示 `×` 删除；也可以点击“上传文件”或把文件拖进文件区。每个上传中文件下面有进度条，到 100% 条消失、文件进入列表。

## 0.1 v5：登录、新建任务、推送反馈和重新推理

- **不再一进入就是登录状态**：直接打开 `index.html` 默认显示登录页。登录实际调用运行中的 Spring Boot `POST /api/auth/login`；右上角“退出”清除会话并回到登录页，退出请求调用 `POST /api/auth/logout`。
- 演示账号：`reviewer / Review@12345`、`expert / Expert@12345`、`data_admin / Data@12345`、`admin / Admin@12345`、`auditor / Audit@12345`。登录页有可点击回填的账号卡。页面刷新后会话保存在 sessionStorage；点退出后回到登录页。
- `?preview=reviewer&...` 是给静态截图用的**预览旁路**，不是正常入口。旧 `?role=` 不再自动登录，只会预填用户名。
- **可以新建任务**：首页“新建分析任务”打开弹窗，填写任务名称、病种、选择输入文件；创建后任务进入任务列表，状态为待初审，并带自己的输入文件。任务会通过 `POST /api/workbench/tasks` 落到 `workbench_task`，刷新/重新登录仍存在。
- **推送成功有反馈**：确认推送后，候选链状态变为待终审、接收人更新、pushChain 增加推送记录，页面出现绿色横幅“推送成功：已推送给 陈主任（专家/科室负责人）”并伴有 toast；同时给接收人生成站内消息。退出后用 `expert` 登录，顶部铃铛出现未读数字，消息中能看到“新任务待终审：…”及任务编号。
- **初审/终审可重新 AI 推理**：任务弹窗顶部对可审核角色显示“重新 AI 推理”按钮；现在它调用 `agent/reinfer_server.py`（8100）→ 子进程真实运行 `agent/agent.py` → DeepSeek 兼容接口，不再使用固定 5 秒的假动画。验证时代理调用耗时约 11.9 / 17.7 秒；返回后写回候选字段、`versionNo` 自增并提示真实模型和耗时。
- **交互结果有反馈**：其他审核动作也有状态变化和成功提示（终审通过写正式链、打回退回、待补充等）；此前“请求未发送”的样例 toast 已从推送路径移除。
- 登录、文件导入、重新推理、报告导出、任务列表/编辑/推送/通知/任务创建已经接到本地服务；其中 workbench 接口是本轮新增的 Spring Boot 持久化入口。

## 0.3 v6：全字段编辑、真实模型、导入导出

- **初审不再只改打分等“无关紧要”的字段**：`source_case_no`、`source_person_code`、`target_case_no`、`target_person_code` 也都可以改，人可以改对，病例/人员编号也可以改对；同时可改 `relation_type`、`risk_level`、`suggested_generation`、`risk_score`、`model_confidence`、`exposure_start/end`、`venue_code/name`、`contact_mode`、`duration_minutes`、`evidence_refs`、`rule_hits`、`counter_evidence`、`model_reason`、`measures`、`path_summary`。
- 只读只剩真正的系统标识/审计字段：`candidate_no`、`status`、`version_no`。七类原始证据表是原始输入证据，不在审核页直接改写；要通过补充/重新导入或重新推理修正。
- **重新 AI 推理是真的**：新增 `agent/reinfer_server.py`，`POST /api/agent/rerun` 接收前端从当前字段生成的 `agent-input-v0.2`，真正启动 `agent.py`（不传 `--mock`），调用 DeepSeek。健康检查 `GET http://127.0.0.1:8100/api/health`。本机实测两次，耗时 17.7 秒和 11.9 秒，返回 `candidate_links=1`。
  启动方式（在 `agent` 目录，先设置 `LLM_API_KEY`）：`python -X utf8 reinfer_server.py 8100`。
- **修改字段真的生效**：提交前读取表单，写回任务字段；再次渲染候选预览、人员编号、场所、路径、评分和操作建议都会用修改后的值。已验证把 source/target case+person、venue、contact、path_summary、measures 改掉后，打回待补充并切回工作区，预览显示新值。
- **数据导入有文件输入了**：数据管理页的“数据导入”表单增加 `input type=file name=file`，字段带 name，提交到真实 Spring Boot `POST /api/import/upload`，带登录 token；成功显示批次号、总行数、成功/错误行数。已用 `data_admin / Data@12345` 实际上传四类数据（13 行 13 成功 0 错误）；空模板或重复导入会显示后端错误信息。
- **数据管理员和初审/终审人员可改左侧文件**：`canEditTaskFiles()` = `data:import` 或 `link:initial_review/link:final_approve`；这两个角色能看到上传按钮、拖拽区、hover 删除和进度条。没有权限的角色只读查看。上传调用 `POST /api/workbench/tasks/{id}/files` 写入 `workbench_task_file`，删除调用 `DELETE` 并同步任务 JSON 的文件清单。
- **导出报告真的产出文件**：报告页提交后用当前任务字段生成 HTML 报告并实际下载：
  - WORD：`report-<taskId>-<TYPE>.doc`，可用 Word 打开；
  - EXCEL：`.xls`，可用 Excel 打开；
  - PDF：打开可打印报告窗口，使用浏览器“另存为 PDF”；弹窗被阻止时下载可打印 HTML。
  报告包含人员传播链、评分、路径、证据/规则/反证/模型理由、操作建议、人工补充路径和审核记录。

## 0.4 v7：后端持久化

新增 Spring Boot `WorkbenchController`（`/api/workbench`）和三张表：

- `workbench_task`：任务 JSON + 审核字段、候选链、推送链、审核状态、版本号；保存、刷新、配置可见性都从数据库读。
- `workbench_notification`：推送后给接收人的站内通知（标题、内容、时间、已读）。
- `workbench_task_file`：任务级上传文件的元数据和二进制内容，以及上传人。

- 登录成功（或带有效 token 刷新）会 `GET /api/workbench/tasks`。普通用户只返回 `assignedTo` 等于当前用户的任务；admin/data_admin 返回全部。第一次为空时会把前端初始样例任务写入数据库。
- `POST /api/workbench/tasks` 保存审核修改、状态、推送链、通知和重推理结果。审核字段修改、通过/打回、推送、重推理、新建任务、上传/删除文件都会调用它。
- `GET /api/workbench/notifications` 读取当前角色的真实通知；`POST /api/workbench/notifications` 在推送时写入接收人通知。刷新后通知未读数仍在。
- `POST /api/workbench/tasks/{taskId}/files`、`DELETE /api/workbench/tasks/{taskId}/files/{fileId}` 先做服务端权限检查（`data:import` 或初审/终审权限），再写入/删除文件；如果角色没有权限返回 403。
- 已验证：reviewer 改 `source_case_no/source_person_code/venue_name` 后推送 → 刷新后 reviewer 不再看到 T20261228-004，expert 登录能看到且审核页仍有修改后的字段；新建任务 T20261228-005 刷新后仍存在；上传文件刷新后仍存在，删除后刷新消失。

## 0.5 v8：高德地图行动路径

- 工作区顶部新增 **行动路径** 选项卡，位置在“初审/终审”后面、“报告”前面。
- 候选链预览和正式主链预览的标题右侧都新增入口：
  - `查看候选链行动路径 →`
  - `查看正式链行动路径 →`
- 地图使用 **高德地图 JS API 2.0**，支持：
  - 地图页不再受 900px 居中容器限制，铺满整个工作区弹窗；
  - 地图高度随视口扩展（`calc(100vh - 300px)`，最小 560px）；
  - 每个病例/人员不同颜色的行动路线，**Marker 圆点显示该人员自己的 1、2、3 站点序号**，折线带方向；
  - **人员路径筛选**：全部人员 / 指示病例 / 关联病例，打开地图默认只看指示病例，可切换人员或全部；
  - 按天筛选：全部、暴露日、采样日、居家监测日；
  - 每个节点标注日期 + 时间 + 场所/重点类型；
  - 重点暴露节点（同场所重叠）和人多重点场所（商场/学校/餐厅，如湖滨银泰 in77）使用红色/橙色重点样式；
  - 点击地图标记或左侧时间节点打开详情：时间、停留时长、人员/病例、活动、地址、场所类型、口罩情况、evidence_refs；
  - 点击标记会同时放大到对应地点。
  - 全部人员视图下，每个人的跨天路径连续连接；同一人员返回同一地点（如第 1 站和第 5 站都是居住社区）只用 Marker 像素偏移错开显示，**不修改真实坐标**。
- 地图配置通过本地文件 `frontend-demo/map-config.js` 提供：

```js
window.AMAP_CONFIG = {
  key: "高德 Web JS API key",
  securityJsCode: "高德安全密钥",
};
```

  `map-config.js` 已加入 `.gitignore`，**不要提交或推送密钥**。仓库只提交 `map-config.example.js`；本地打开地图前复制为 `map-config.js` 并填写；未配置时页面会显示“高德地图不可用”，左侧时间节点列表仍可看。
- **地点坐标已用高德 PlaceSearch 查证，不再使用随意坐标**：
  - 上城区青少年假日活动中心：马市街社区北区 2 号楼，`120.176158, 30.256873`；
  - 新白鹿餐厅（湖滨 88 店）：平海路 124 号，`120.162138, 30.255253`；
  - 清波街道社区服务活动中心：光复路 24 号，`120.171320, 30.241744`；
  - 杭州市胜利小学（钱塘校区）：富春路 199 号，`120.201317, 30.236284`；
  - 杭州湖滨银泰 in77：延安路 258 号，`120.163749, 30.252830`；
  - 上城区湖滨街道社区卫生服务中心：东平巷 4 号，`120.169930, 30.249728`；
  - 居住地只展示社区居委会参考点（东坡路社区、吴山路社区），是社区级而非门牌级定位；详情里写明坐标精度。
- 验证结果：候选链 T20261228-004 与正式链 T20261228-001 的入口均可进入地图；AMap 脚本/瓦片请求 200；Map 页宽度占满弹窗；点击“杭州湖滨银泰 in77”弹窗显示“第 3 站”、时间、人员、活动、地址、坐标精度、口罩和证据；按 12-25 筛选剩 2 个采样点 Marker；人员筛选可以只显示指示病例或关联病例；无 JS error。

## 0.6 v9：工作台任务完成状态 + 真实工具调用明细

- 工作台任务新增独立的完成状态 `taskCompleted / completedAt / completedBy`，与候选链状态（`PENDING_REVIEW / INITIAL_APPROVED / CONFIRMED` 等）分开：
  - 任务列表“状态”栏同时显示候选链状态和 **未完成 / 已完成**；
  - 工作区标题显示 **工作台任务未完成 / ✓ 工作台任务已完成**；
  - 已完成时 meta 显示完成时间与完成人。
- 仅数据管理员（`data:import` 权限）能在工作区看到 **标记为已完成 / 取消已完成** 按钮；点击后通过现有 `persistTask` 写入任务 JSON，刷新后仍存在。reviewer 看不到该按钮。
- 真实 Agent 桥接服务现在从 agent.py stdout 解析并返回：
  - `toolCalls`：实际执行的工具调用顺序；
  - `modelSteps`：实际模型输出轮数。
- 实测真实 DeepSeek 调用一次（约 13.8 秒）返回：

```json
{
  "modelSteps": 4,
  "toolCalls": ["query_overlap", "check_rules", "evaluate_chain_confidence"]
}
```

  推理完成后，进度阶段摘要显示“真实工具调用 3 次：query_overlap → check_rules → evaluate_chain_confidence”，展开时间线显示每次工具调用及 4 轮模型输出，不再只有通用的“调用工具”占位文案。

## 0.7 v10：页面过渡 + 重新推理评分写回

- 页面切换使用浏览器原生 **View Transitions**，新增 160–220ms 淡出/淡入动画，覆盖：
  - 顶部导航页面切换；
  - 登录成功进入首页、退出返回登录页；
  - 工作区 工作区 / 初审终审 / 行动路径 / 报告 页签切换；
  - 地图按天筛选、按人员筛选；
  - 退出工作区回到任务页面；
  - 打开工作区弹窗有 220ms 淡入上浮动画。
  - 支持 `prefers-reduced-motion`；不支持 View Transitions 的浏览器自动退回普通切换。
- 真实重新推理现在会把 `payload.quality` 的评分真正写回任务，而不是只显示结果：
  - `risk_score` / `task.score` 更新为 `quality.candidate_score`；
  - `modelConfidence` 同步更新；
  - `scoreParts` 从 `candidate_scores[0].criteria` 的 6 项映射成“病例引用 / 场所引用 / 暴露时间窗 / 证据完整性 / 证据可追溯 / 模型理由”；
  - `task.lastInference.quality` 保存 traceId、阈值、是否通过、评分次数、是否转人工和 issues；
  - 候选预览新增“可信度评分（最近重推理）”，显示分数、阈值、通过情况和评分次数；
  - 工具调用时间线增加“可信度评分”事件。
- 重新推理产生的是新候选，因此会把任何旧状态（待补充、待终审、已确认、已驳回、已合并）重置为 `PENDING_REVIEW（待初审）`，并按版本锁 `persistTask` 写入数据库。
- 实测（使用刚成功的真实 Agent 响应回放，避免当前 DeepSeek 上游超时影响）：

```text
T20261228-002 重新推理前：待补充，risk_score 74
重新推理后：待初审
risk_score 100 / modelConfidence 100
评分明细：6 项均为满分，共 100
数据库：status=PENDING_REVIEW, score=100, versionNo 自增，lastInference.quality 已保存
刷新页面：状态、分数、评分明细仍存在
```

## 0.8 v11：接入2026版传染病报告卡 + 知识库扩充

- 用户提供的 `2026版传染病报告卡(1).docx` 已分析并收入模板下载中心，**不替换**原七类流调导入模板：
  - `templates/report-card-2026/2026-report-card-blank.docx`：清除原文件“离退人员”前残留 √ 的空白模板；
  - `templates/report-card-2026/2026-report-card-example.docx`：合成填写示例，姓名/证件号/电话/单位全部虚构；
  - `templates/report-card-2026/2026-report-card-field-mapping.xlsx`：32项字段映射 + 说明，标清七类表对应、待扩展字段和隐私边界。
- 报告卡是单病例法定报告卡，不含轨迹、场所、密接、检测、笔录等传播链证据，不能替代 `import-template.xlsx`；映射分析见 `agent/docs/2026版传染病报告卡与七类流调表映射.md`。
- “模板下载”页面新增“2026版传染病报告卡（新增模板）”下载组；`all-templates.zip` 同步包含这三份文件。
- Agent 知识库从 60 条扩到 **96 条 / 21 个来源**（2026-12-29 网络补充 36 条）：
  - 新型冠状病毒感染 5 条；
  - 肺结核 3 条；
  - 手足口病 4 条；
  - 百日咳 4 条；
  - 布鲁氏菌病 4 条；
  - 发热伴血小板减少综合征 4 条；
  - 猴痘 3 条；
  - 2026版报告卡 4 条 + 传染病信息报告管理规范 5 条。
- 新病种别名：`COVID19 / TUBERCULOSIS / HFMD / PERTUSSIS / BRUCELLOSIS / SFTS / MPOX`；测试从 60 条总数更新为 96 条，并新增报告卡模板回归测试 `agent/tests/test_report_card_2026.py`。

## 0.9 v12：P0 治理能力

- **知识库进入真实重新推理**：`agent/reinfer_server.py` 会根据 `disease_code` 自动生成检索查询，并给 `agent.py` 传入 `--knowledge-query` 和 `--knowledge-top-k 5`；`quality.knowledge` 保存 query/topK/hits，桥接响应额外返回 `knowledge`。前端重新推理完成后显示“知识库引用（最近重推理）”列表（标题、knowledgeId、来源、版本、定位、摘要），并写入 `task.lastInference.knowledge`；推理时间线显示知识库检索查询、命中的前 3 条和命中总数。
- **PII 最小化保护**：新增 `agent/privacy/pii_guard.py`。进入 Agent 前，递归移除姓名/证件号/联系电话等敏感键名，对自由文本中的手机号、身份证号、邮箱、带标签的姓名进行掩码；桥接返回 `privacy` 统计，工作区标题显示“PII 已最小化”，候选预览显示移除敏感字段数和掩码处数，推理时间线显示隐私保护事件。
- **预警中心**：顶部导航新增“预警”页，按当前角色可见任务派生规则预警：高风险链未确认、待补充、待终审、缺少 LAB 证据、超过 1 天未闭环；支持高/中/提示/全部筛选，显示处置建议和“打开任务”入口。
- **传播链全图**：工作区新增“传播链全图”页签和候选结果入口。以当前角色可见任务为范围，汇总病例节点、有向传播关系、风险与确认状态；支持全部/未闭环/高风险/已确认筛选，节点和关系均可点击打开任务，不能形成图时显示空态。
- **疫情大屏**：工作区页签顺序为 工作区 / 初审或终审 / 传播链全图 / 行动路径 / 疫情大屏 / 报告（疫情大屏在行动路径后面、报告前面）。显示任务与病例总量、待审核、已确认、高风险、活跃预警、平均风险分、工作台完成率，以及任务日期分布、病种分布、审核状态、重点场所、活跃预警。**不设置医疗资源类指标**。

## 0.10 v13：白色大屏 + P1 流调处置闭环

- **疫情大屏改为白色主题**：白底、深色文字、浅色卡片，保留原有指标、图表和预警列表；不再使用深色背景。
- 工作区新增“**流调处置**”页签，位于“疫情大屏”后、“报告”前；原有“疫情大屏”仍在行动路径之后、报告之前。
- **密接随访闭环**：
  - 从当前任务的密接记录生成随访行；
  - 随访状态：待判定 / 待采样 / 采样中 / 健康监测 / 已解除 / 失访；
  - 可填写下次随访日期、随访备注；
  - 保存后写入 `task.contactFollowUps` 和任务 JSON，刷新后保留；
  - 顶部显示密接总数、未解除、健康监测中、已解除。
- **样本检测流转**：
  - 从当前任务的 lab_results 生成样本行（样本号、人员、类型、采样时间、结果、Ct）；
  - 检测状态：已采样 / 已送检 / 实验室接收 / 检测中 / 已出结果 / 已复核；
  - 保存后写入 `task.sampleTracking` 和任务 JSON。
- **多机构协作记录**：
  - 可填写机构/部门与协作内容；
  - 记录时间、当前角色与当前登录账号姓名；
  - 保存到 `task.collaborationLogs`，刷新后仍在。
- 实测：白底 `rgb(255, 255, 255)`；密接状态改为“健康监测”、样本状态改为“已复核”、新增社区随访协作记录后，刷新并重新打开任务均保留；无 JS 错误。

## 0.11 v14：工作区整体滚动、首页筛选与预警范围

- **工作区三栏滚动（v16 按反馈恢复）**：采用原三栏固定视口、各栏内部滚动；v14 的整页滚动方案已撤回。
- **首页任务筛选生效**：首页新增搜索、状态、日期筛选栏（日期只对管理员/数据管理员显示）和“重置”按钮；筛选后只显示命中的最近任务，标题变为“筛选结果”并显示命中数量。
- **预警范围校验**：预警明确使用当前用户可见任务，页面显示数据范围；管理员/数据管理员为 `global`，研判复核人员和专家为 `mine`；无任务权限的审计人员不再显示“预警”导航入口。
- 实测：首页搜索“诺如”后 4 条变 1 条，重置恢复 4 条；reviewer 仅看到推送给自己的任务预警（T20261228-002、T20261228-004），admin 看到全部任务预警；无 JS 错误。

## 0.12 v15：地图 3D 倾斜 + 到访热度

- 行动路径地图新增“**3D 倾斜**”开关：使用高德 JS API 2.0 `viewMode:"3D"`、`pitch:46`、旋转和建筑块；默认仍是 2D，可随时切换，`data-view-mode/data-pitch` 显示实际 `getPitch()` 结果（2D=0，3D=46）。
- 新增“**到访热度**”开关：加载高德 `AMap.HeatMap` 插件，把当前日期/人员及“热度时段”筛选内的系统内轨迹节点聚合成 `{lng,lat,count}` 数据集，按颜色显示到访/暴露记录密度；不是高德实时客流，也不能代表现场总人流量。
- 新增热度时段筛选（开始/结束时间 + 应用/全天）并在到访热度说明中显示命中记录数、点位数；点击地图 Marker 的详情弹窗新增“同点位记录：N 条系统内到访/暴露记录 · X 人（当前日期与热度时段）”。
- 实测：插件加载成功；默认 2D pitch=0，切 3D 后 pitch=46 且地图正常渲染；全部日期/来源病例显示 5 条记录/4 个点位，14:00–16:00 时段显示 2 条/2 个点位；无 JS 错误。

## 0.13 v16：路线规划细化 + 路径回放

- 行动路径新增路线规划方式：
  - **步行**：调用高德 `AMap.Walking`；
  - **驾车**：调用高德 `AMap.Driving`；
  - **直线示意**：保留原来的站点直连，不调用路线 API。
- 路线规划按同一人员按时间排序的相邻站点分段：每段生成高德 `steps[].path` 拼接后的道路折线，不再用直线连接。
- 显示路线规划汇总：成功段数、总距离、预计时间；例如 T20261228-004 指示病例：
  - 步行：4/4 段，5.4 km，约 72 分钟；
  - 驾车：4/4 段，7.4 km，约 43 分钟。
- 路线 API 失败时会重试一次，仍失败时该段用虚线直线兜底并标注失败段数。
- 新增“▶ 播放路线”：按当前日期/人员筛选的站点时间顺序自动定位、缩放并打开节点详情，1.5 秒一站，可点“■ 停止回放”；切换地图或关闭后自动清理计时器。
- 地图加载插件已扩展为 `AMap.HeatMap,AMap.Walking,AMap.Driving`；3D 倾斜与到访热度仍可同时使用。

## 0.2 对传播链的理解 / 可修改边界

传播链不是单独一条 `candidate_link` 记录，而是**从原始文件到正式链的完整证据链**：

```text
上传文件（人员/病例/场所/轨迹/密接/检测/流调笔录）
  → 解析成七类规范化记录
  → Agent 规则/图计算/模型找出共同暴露、时间重叠、检测结果等证据
  → candidate_link 候选链（candidate_no / source_case_no / target_case_no ...）
  → 初审/终审
  → confirmed_link 正式链
```

前端现在是分三层展示的：

1. **候选链记录字段**：`candidate_no`、来源/目标病例与人员、`relation_type`、`suggested_generation`、`risk_level`、`risk_score`、`model_confidence`、`exposure_start/end`、`venue_code/name`、`status`、`version_no` 等；
2. **传播路径**：人员 A 在该时段进入场所 → 人员 B 在同一场所轨迹重叠 N 分钟 → 接触记录 → 采样检测阳性（Ct 值）→ 流调笔录；
3. **证据链明细**：人员信息、病例个案、场所台账、活动轨迹、密切接触记录、采样检测结果、流调笔录七张表，`evidence_refs` 引用的行浅绿色高亮，引用标签可点击跳到对应原始文件。

**可修改 vs 只读（初审）**：

- 可修改：`source_case_no`、`source_person_code`、`target_case_no`、`target_person_code`、`relation_type`、`risk_level`、`suggested_generation`、`risk_score`、`model_confidence`、`exposure_start`、`exposure_end`、`venue_code`、`venue_name`、`contact_mode`、`duration_minutes`、`evidence_refs`、`rule_hits`、`counter_evidence`、`model_reason`、`measures`、`path_summary`；
- 只读：`candidate_no`、`status`、`version_no`，以及七类原始证据表；
- **终审**可修改：`source_case_no`、`source_person_code`、`target_case_no`、`target_person_code`、`relation_type`、`final_risk_level`、`generation`、`exposure_start`、`exposure_end`、`venue_code`、`venue_name`、`evidence_summary`。

原始证据事实不由审核页直接改：如果原始文件有错，应补充/重新上传或重新导入；重新 AI 推理会按当前输入产生新的候选版本，不能绕过审核直接写正式链。审核页的所有输入框就是“可修改信息设定”的可视化，审核记录会保留字段修改、通过、打回、推送等结果。

## 1. 本轮修改清单

1. **输入文件不再限制为 JSON**：支持 xlsx、csv、docx、pdf、txt；按格式使用不同折角文档图标和类型标记。
2. **左侧文件点击后在中间直接预览**：xlsx/csv 是表格网格（带工作表名、行列表头）；docx/pdf/txt 是文档正文预览；不是弹窗、不是摘要、不是用卡片代替内容。
3. **右栏严格按流程展示**：`输入文件 → 解析文件 → 文件预处理 → 大模型推理 → 人工复核`。绿色 = 已完成，黄色 = 正在处理，红色 = 错误/停止。
4. **大模型推理阶段自动展开层级竖线**：显示多轮“正在推理”、`调用工具 tool · query_overlap`、`check_rules`、`evaluate_chain_confidence`、`评分中 · 候选链 82/100` 等；可滚动，最多 172px。推理结束自动收起；点击“大模型推理”可以再次展开/收起。
5. **推理过程流式出现**：未到达的阶段不在 DOM 里，不是先全部显示再变灰。重新打开任务会重新按阶段出现。
6. **右侧 AI 推理进度可隐藏**：按钮是“AI 推理进度”文字旁边的**方框中间一条竖线**的通用分栏符号（不是文字按钮，也不是 `×`）；隐藏后三栏变两栏，顶部出现同样的图标按钮用于恢复。
7. **文件悬停删除和上传进度**：输入文件 hover 出 `×`；点击上传或拖拽文件，每个文件下方出现独立进度条，100% 后进度条消失、文件留下。
8. **初审改成传播链结果模板**：
   - 基本信息（候选号、来源→目标、版本、状态）；
   - 分数与评分明细（病例引用、场所引用、暴露时间窗、证据完整性、证据可追溯、模型理由）；
   - 操作建议；
   - 基本信息下面是可直接键入的字段：关系类型、风险等级、建议代次、风险分数、暴露起止、证据引用、反向证据、模型理由；
   - 主要按钮为“通过”“打回”，另有折叠的其他处理（驳回/合并）；
   - 初审页下方是“推送下一阶段人员”，只列出负责本任务领域的终审负责人。
   - 工作区中间 `candidate_link.md` **不再显示简化关系图**，而是直接显示完整传播链结果字段：`candidate_no`、`status`、`source_case_no`、`target_case_no`、`source_person_code`、`target_person_code`、`relation_type`、`suggested_generation`、`risk_level`、`risk_score`、`model_confidence`、`version_no`、`exposure_start`、`exposure_end`、`venue_code`、`venue_name`、`evidence_refs`、`rule_hits`、`counter_evidence`、`model_reason`；
   - 同时显示**人员传播链**（病例/人员代码）、**传播路径**（时间、场所、轨迹重叠、证据引用）、**评分明细**和**操作建议**；
   - 在传播路径下面增加**证据链明细（来自上传文件）**：直接列出与候选链关联的**人员信息、病例个案、场所台账、活动轨迹、密切接触记录、采样检测结果、流调笔录**七类原始字段表；`evidence_refs` 被引用行浅绿色高亮，证据引用按钮可点跳到对应文件；
   - 上方“初审/终审”页也显示同一份完整证据链明细，审核不是黑盒：审核人能看到传播路径和七类关联原始字段后，再修改候选字段、通过或打回；
   - 预览标题右侧有“进入初审修改审核 →”，可直接转到上方审核选项卡；上方审核页的字段同样可以修改后通过/打回。
9. **初审人员也能在任务工作区工作**：所有被推送到任务的初审/终审人员都可打开三栏工作区、查看文件；**数据管理员和初审/终审角色**可直接在左侧上传、拖入和删除任务文件（其他角色只读）。**注意：后端当前的上传接口要求 `data:import`，这个工作区上传行为需要后端补“任务级上传/删除”接口并允许任务参与人，否则会 403。**
10. **推送下一阶段人员**：初审页显示 `陈主任（呼吸道传染病/学校聚集性疫情）`、`李副主任（学校卫生/呼吸道传染病）` 等负责本任务领域的负责人；不负责本任务的其他领导不显示。点通过时会要求先选择负责人；也可以直接点“推送下一阶段”。
11. **任务可见性**：普通研判/专家只看到 `assignedTo` 是当前角色的任务，没有推送给他的任务不显示；系统管理员、数据管理员看全部任务，可按日期起止筛选，并在任务表和任务工作区里看到每个任务的推送链。审计人员当前样例没有任务（只做审计日志）。
12. **任务打开为弹窗**：点击任务打开一个占满页面的“任务工作区”窗口，不把顶部导航切到工作区页签。弹窗顶栏是**无边框的“← 退出”文字**（不是方框按钮，也不是“首页”）。退出后回到原来的首页或任务列表。
13. **恢复帮助**：顶栏有“帮助”，提供初次使用教程、输入格式说明、谁能看到任务、状态颜色。
14. **不在工作区也能下载模板**：顶栏“模板下载”和首页按钮都有专门页面，下载 `import-template.xlsx`、`import-template-csv.zip`、Agent input/output 模板和 schema、全部打包。工作区里也有“模板下载”文字入口。
15. **更简洁**：没有欢迎语、数字卡片、渐变、权限徽章。权限只看入口是否出现，不在主界面解释权限。

## 2. 工作区弹窗结构

```text
┌ workspace-dialog（独立弹窗）───────────────────────────────────────────────┐
│ ← 退出                                                                    │
├───────────────────────────────────────────────────────────────────────────┤
│ 某学校流感样病例聚集性疫情   待初审                                        │
│ T20261228-004 · 批次 … · 流行性感冒 · 高风险 · version 2                  │
│ 工作区 | 初审 | 报告          （上方选项卡，不是中间内容）                   │
│ ┌───────────────┬─────────────────────────────────────┬────────────────┐  │
│ │ 文件           │ candidate_link.md                   │ AI 推理进度     │  │
│ │ ▾ 输入文件 8   │ 人员传播链：病例 A → 病例 B           │ ◫  ✓ 输入文件  │  │
│ │  📄 人员信息.csv │                                      │ ✓ 解析文件     │  │
│ │  ▨ 病例数据.xlsx │                                      │ ✓ 文件预处理   │  │
│ │  …             │ 字段：candidate_no / source_case_no / … │ ✓ 大模型推理   │  │
│ │ ▾ 结果 1       │                                      │ ● 人工复核     │  │
│ │  📝 candidate_link.md                                │                │  │
│ │ 拖入文件、hover 出 ×、上传进度条                        │                │  │
│ └───────────────┴─────────────────────────────────────┴────────────────┘  │
└───────────────────────────────────────────────────────────────────────────┘
```

- 中间**没有**内嵌选项卡。只有一个预览区域：左侧选文件就渲染该文件；选 `candidate_link.md` 就直接渲染完整传播链内部字段、人员链、传播路径、证据/模型输出、评分和操作建议，不是简化关系图。
- 三栏用 CSS Grid：`244px minmax(0,1fr) 248px`，`min-width: 900px` 以保持严格三栏；窄屏通过外层横向滚动保住三栏。
- 在 `大模型推理` 阶段自动展开竖向时间线，内部可滚动；结束后自动收起，点它可手动展开/收起。
- 进度流式模拟：进入时先只显示“输入文件”，之后才出现“解析文件”“文件预处理”“大模型推理”“人工复核”；没有到达的阶段不渲染。

## 3. 权限与任务可见性

### 3.1 功能入口

| 入口 / 动作 | admin | data_admin | reviewer | expert | auditor |
|---|:---:|:---:|:---:|:---:|:---:|
| 首页、模板下载、帮助 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 任务列表 / 打开任务 | 全部 | 全部 | 只看到推给自己的 | 只看到推给自己的 | 无推送任务 |
| 综合查询 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 工作区三栏（文件预览 / 推导链 / 推理进度） | ✓ | ✓ | ✓ | ✓ | ✓ |
| 报告选项卡 / 导出 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 审核选项卡 | — | — | 初审 | 终审 | — |
| 通过 / 打回 | — | — | PENDING_REVIEW / NEED_MORE_INFO 时 | INITIAL_APPROVED 时 | — |
| 推送下一阶段人员 | — | — | ✓（仅初审） | — | — |
| 派发核查任务 | — | — | ✓ | ✓ | — |
| 数据管理 → 数据导入 / 批次 | — | ✓ | — | — | — |
| 管理 → 新建用户 / 角色授权 | ✓ | — | — | — | — |
| 管理 → 审计日志 | ✓ | — | — | — | ✓ |

补充：

- `admin` 默认没有 `data:import`，也没有初审/终审权限；`data_admin` 不能审计或审核。
- 初审的动作状态机仍保留后端的 `CONFIRM / MODIFY / REJECT / MERGE / NEED_MORE_INFO`：页面主按钮是“通过”和“打回”，“通过”会根据是否修改字段自动提交 `CONFIRM` 或 `MODIFY`，“打回”提交 `NEED_MORE_INFO`；驳回/合并在“其他处理”折叠中。
- 终审主按钮是“通过”和“打回”：`APPROVE / RETURN`；驳回为 `REJECT`；初审通过时高风险链的初审人与终审人必须不同。
- 任务数据范围：首页/任务列表只显示“推送给当前用户”的任务。系统管理员、数据管理员可见全部任务（可按 `dateFrom/dateTo` 筛选），并能看到每个任务的推送链。
- 上传/删除文件：`data:import`（数据管理员）和 `link:initial_review` / `link:final_approve`（初审/终审）可操作；系统管理员和审计人员只读。**后端需要任务级上传/删除 API**（当前只有 `data:import` 全局上传），见第 5 节。

### 3.2 明确没有出现的按钮

- 无审核权限：没有审核选项卡。
- 无 `link:initial_review`：没有初审“通过/打回/推送”；render 条件不满足，连按钮也不进入 DOM。
- 无 `link:final_approve`：没有终审动作。
- 无 `data:import`：没有数据管理菜单；`admin` 也没有。
- 无 `audit:read`：没有审计管理。
- 无 `user:manage / permission:manage`：没有新建用户/角色授权。
- 没有报告审批按钮：需求没有报告审批接口，`report_record.approved_by` 仍为 null。
- 没有消息“标已读”：后端只有 `list_notifications`，没有 mark-read 接口。
- 没有审计手工新增/删除/修改：`append_audit_log` 由业务事务内部写入。
- 没有任务反馈、关闭、超期人工操作：当前只有 dispatch 与 notifications。
- 没有设置页：没有 settings API。
- 没有报告历史/下载：export 只返回服务器本地 `filePath`，无 HTTP 下载流和历史列表。

## 4. 模板下载与帮助

顶栏有“模板下载”和“帮助”，首页也有“模板下载”按钮；不在工作区也能访问。

下载中心当前静态文件在 `templates/`：

- `import-template.xlsx`：七类数据导入 Excel 模板（人员表、病例个案表、场所表、活动轨迹表、密切接触记录表、采样检测结果表、流调笔录表）；
- `import-template-csv.zip`：七类 CSV 模板；
- `agent-input.template.json`、`agent-output.template.json`、对应 schema；
- `all-templates.zip`：全部打包。

说明：这些是前端静态样例文件；**正式版本应由后端提供模板下载接口**（模块3的“模板下载”职责，但当前后端没有 REST 模板下载端点）。

帮助页提供：

- 从文件准备、导入解析、预处理、Agent 推理到初审/终审的步骤；
- 原始输入格式与 Agent JSON 数据契约的区别；
- 谁能看到任务、如何推送下一阶段；
- 绿色/黄色/红色状态含义；
- 模板下载入口。

## 5. 仍需补的后端接口 / 数据结构

| 缺口 | 影响的界面 |
|---|---|
| 任务列表 / 我的待办 / 历史任务查询（按当前用户、分配关系过滤） | 首页、任务中心、审核待办目前都是前端样例数据 |
| `assignedTo`、`assigneeId`、下一阶段负责人、`pushChain` 字段及推送 API | “推送下一阶段人员”、任务可见性、管理员/数据管理员看推送链 |
| 任务级输入文件查询 | 左侧原始文件列表（当前用样例）：需要返回任务的文件清单、类型、大小、解析状态 |
| 任务级文件上传 / 删除 | 已新增 `/api/workbench/tasks/{id}/files` 与 DELETE，服务端校验 data_admin / 初审 / 终审权限；原全局 `/api/import/upload` 继续用于数据导入 |
| 新建任务 API（任务名、病种、输入文件、批次，创建后分配初审） | 首页“新建分析任务”；当前只在浏览器内存样例任务中生效，刷新丢失 |
| 初审/终审重新 AI 推理 | `agent/reinfer_server.py`（8100）真实调用 Agent/DeepSeek；结果通过 `/api/workbench/tasks` 落库；尚未收口到 Spring Boot 的用户授权/审计 |
| 推送成功后的站内通知查询/已读 API | 页面上已模拟成功横幅、站内消息、未读数；刷新或真实多账号仍需后端持久化 |
| 疑点列表 / 可派发用户列表 | 派发核查任务时选择 suspicionNo、assigneeId |
| 用户列表 | 角色授权（userId 手输）、推送负责人选择需要用户/角色/负责领域数据 |
| 通知标记已读与未读数 | 铃铛只能展示 read 字段 |
| 报告历史 / 下载 URL | 导出后无法下载或重开 |
| 任务反馈、关闭、超期处理 | FR-07 要求的反馈/关闭/超期当前没有独立 API |
| 审核记录查询 | 审核页现在由任务详情携带样例数据；需要审核记录列表接口 |
| 模版下载 REST | 前端静态模板可供原型预览；生产需后端返回最新模板 |

## 6. 预览与验证

正常入口是 `index.html`，先显示登录页，使用第 0.1 节的演示账号登录。下面的 `preview` URL 只用于截图/自动化验证，绕过登录：

```text
index.html?preview=reviewer&view=home
index.html?preview=reviewer&view=workspace&task=T20261228-004&progress=done
index.html?preview=reviewer&view=workspace&task=T20261228-004&progress=done&file=case_xlsx
index.html?preview=reviewer&view=workspace&task=T20261228-004&progress=done&tab=review
index.html?preview=expert&view=workspace&task=T20261228-003&progress=done&tab=review
index.html?preview=admin&view=tasks
index.html?preview=admin&view=manage
index.html?preview=auditor&view=manage
index.html?preview=reviewer&view=templates
index.html?preview=reviewer&view=help
```

`progress=done` 只是静态截图的快照参数；不传时会从“输入文件”开始流式播放。

已用 Edge headless + DOM 检查：

- 默认落地页含登录表单；真实调用 8080 用 reviewer 登录后进入最近任务，点击退出后回到登录页；
- 新建任务弹窗可创建任务并出现在任务列表（任务数增加，新任务行可见）；
- 初审 push 后出现绿色成功横幅“已推送给 陈主任”，状态变为待终审；退出并用 expert 登录后通知铃铛未读数变为 2，首条为“新任务待终审…”；
- 点击“重新 AI 推理”会真实经过 8100 桥启动 `agent.py` 调 DeepSeek；两次本机实测分别 17.7 秒、11.9 秒，返回真实 `candidate_links` 并提示 version 更新；不是固定 5 秒动画；
- `candidate_link.md` 预览包含 20 个结果字段标签，以及人员传播链、路径步骤、操作建议和“进入初审修改审核 →”入口；不再是关系图摘要；
- 候选预览与初审页都渲染 7 个证据表（人员信息、病例个案、场所台账、活动轨迹、密切接触记录、采样检测结果、流调笔录）；task004 有 4 条 evidence_refs 引用行高亮；
- AI 推理进度标题旁是方框竖线图标，不再出现 `×` 或“隐藏推理进度”文字按钮；点击图标后 `.workspace-grid.progress-hidden` 生效；
- 工作区是 `workspaceDialog` 弹窗；工作区主视图恰好 3 个 `workspace-pane`（文件/预览/推理进度），中间无 Tab；
- 访问 `file=case_xlsx` 时显示 `.spreadsheet-preview`、`preview-table`，不是弹窗/摘要；
- 自动流式：650ms 时只有“输入文件、解析文件”两个阶段；2300ms 时大模型推理正在运行、时间线展开 6 条事件；12 秒后五个阶段齐全、大模型推理自动收起；
- reviewer 任务列表只显示 T20261228-004 / 002；admin 显示全部 4 个，有日期筛选和推送链列；
- reviewer 初审页有“通过/打回”2 个主按钮、2 个负责人选项；expert 终审页有“通过/打回”2 个主按钮，没有下一阶段推送区；
- 主页面正文无 `link:initial_review`、`query:read`、`权限`、`数据范围` 等开发文案；没有角色切换条；
- 模板下载中的链接指向 `templates/` 的真实文件，帮助页和模板页都可从顶栏访问。

登录/退出、任务列表、审核修改、推送与通知、任务创建、任务级文件、数据导入和 Agent 重新推理均已真实调用本地服务并写入测试数据库；报告导出由前端生成实际可下载文件/打印窗口，尚未改为 Spring Boot `/api/reports/export` 的下载流。

## 7. 截图

![登录页：默认未登录，输入账号或点演示账号回填](screenshots/login.png)

![首页：最近任务、待办、模板下载](screenshots/home-reviewer.png)

![任务弹窗：工作区严格三栏，默认显示完整候选传播链字段](screenshots/workspace-reviewer.png)

![点击病例数据.xlsx：中间直接显示表格内容](screenshots/workspace-file.png)

![工作区上方的初审页：评分、操作建议、可修改字段、通过/打回、负责领导选择](screenshots/workspace-review.png)

![专家终审页](screenshots/workspace-expert.png)

![模板下载中心](screenshots/templates.png)

![使用帮助](screenshots/help.png)

![数据管理员：数据导入带真实文件输入，支持上传并解析](screenshots/manage-data-admin.png)

![候选链行动路径：高德地图、按天筛选、重点场所和点击详情](screenshots/amap-route-reviewer.png)

![正式主链行动路径](screenshots/amap-route-confirmed.png)
