# 最小流调传播链 Agent demo

位于 `C:\Users\HUAWEI\Desktop\疾控传播链项目代码\agent`，与 `.git`、`epidemic-chain-auth` 同级。

按需求报告 Agent 相关模块的大类分顶层目录：

| 文档模块/大类 | 目录 | 当前内容 |
|---|---|---|
| 输入 | `input/` | `load.py`：读取 `agent-input-v0.2` 并用 JSON Schema 校验 |
| 数据校验与预处理（模块4） | `validation/` | `data_cleaner.py` + `rule_validator.py`：清洗、必填/引用校验、完整度评分 |
| 规则与图计算（模块6） | `tools/rule_graph/` | `rule_calculator.py` + `spatiotemporal_graph.py`：规则计算、时空图与四个只读工具 |
| 提示词与上下文构建（模块7） | `prompt/` | `prompt_assembler.py` + `context_builder.py` |
| 知识库检索（模块8） | `knowledge/` | `knowledge_indexer.py` + `retriever.py`：96条知识条目、按病种/分类检索、来源排序与兜底 |
| 工具/Skill 调用（模块9） | `tools/` | 工具模板、可信度评分工具、模块6规则/图工具 |
| 大模型推理与编排（模块10） | `llm/` | `openai_client.py`（OpenAI SDK）、`orchestrator.py`（核心循环）、`mock.py` |
| 输出解析与校验（模块11） | `output/` | `result.py`：JSON 解析、输出 Schema 与引用校验 |

根目录 `agent.py` 是命令行入口。

## 目录

```text
agent/
├── agent.py
├── input/load.py
├── validation/
│   ├── data_cleaner.py           # 去重、字符串规范
│   └── rule_validator.py         # 必填/时间/引用校验、完整度评分
├── prompt/
│   ├── __init__.py
│   ├── prompt_assembler.py       # 提示词组装器
│   └── context_builder.py        # 上下文构建器
├── knowledge/
│   ├── __init__.py               # 导出 search_knowledge / 索引器 / 检索器
│   ├── knowledge_exception.py    # KB-4001、KB-5001
│   ├── knowledge_indexer.py      # 条目读取校验、病种索引
│   ├── retriever.py              # 别名归一、关键词匹配、来源排序
│   ├── sources.json              # 21个来源的采用范围/有效性
│   ├── entries/                  # 96条：原有6类 + 新冠/肺结核/手足口病/百日咳/布鲁氏菌病/SFTS/猴痘/2026报告卡
│   └── README.md
├── tools/
│   ├── __init__.py
│   ├── tool_exception.py         # ToolException（TOOL-4001/4011/4031/5001）
│   ├── tool_template.py          # ToolTemplate
│   ├── chain_confidence.py       # 主链/候选链可信度评分工具
│   ├── rule_graph/
│   │   ├── __init__.py           # 4 个规则/图 ToolTemplate 的注册入口
│   │   ├── rule_calculator.py    # 潜伏期/传染期/风险基线
│   │   └── spatiotemporal_graph.py # 人员—场所—时间图/路径查询
│   └── README.md
├── llm/
│   ├── __init__.py
│   ├── openai_client.py          # call_llm(messages)
│   ├── orchestrator.py           # run_agent 循环
│   └── mock.py                   # MockLLM
├── output/
│   ├── __init__.py
│   └── result.py                 # parse_json / validate_final_result
├── examples/
│   └── scenarios/                # 23 个不同情况的测试输入文件 + manifest
├── templates/
├── schemas/
├── docs/
├── tests/
└── requirements.txt
```

## 模块7：提示词模板与上下文构建模块

报告 3.7.1 模块7的两个内部细分，分别放在两个文件里。

### 提示词组装器 `prompt/prompt_assembler.py`

负责模板选择、变量填充、格式约束：

- `PromptAssembler.select_template(task_type)`：只支持 `INITIAL`（初始分析）和 `REVISION`（修订分析）。
- `fill_template(template_text, values)`：用 `${task_no}`、`${task_type}` 等占位符填充。
- `format_knowledge_section(knowledge_hits)`：有知识库命中时拼接；为 `None`/`[]` 时返回空字符串，不影响提示词。
- `format_tools_section(tool_templates)`：有工具模板时列出工具和 `tool_call` 格式；没有工具时提示“本次没有可用工具，只输出 action=final”。
- `assemble(task_no, task_type, input_bundle, knowledge_hits=None, tool_templates=None)`：返回 `[system, user]` 两条消息。

系统提示词包括：任务编号/类型、人设、可选知识库片段、可选工具清单、输出格式约束。`task_no`、`task_type` 是变量填充。

### 上下文构建器 `prompt/context_builder.py`

对应文档 `build_context`：

```python
build_context(
    task_no: str,
    task_type: str,                 # INITIAL / REVISION
    input_bundle: dict,
    history_messages: list[dict],
    tool_results: list[dict],
    knowledge_hits: list[dict] = None,   # 可选，来自知识库模块
    tool_templates: list = None,         # 可选，来自工具模块
    max_tokens: int = None,
)
```

返回：

```json
{"messages": [...], "tokenCount": 1234, "truncated": false}
```

- `ContextBuilder.build` / `build_context` 按 `system -> 当前输入 -> 历史消息 -> 工具结果` 组织 messages。
- 历史消息和工具结果都会检查基本结构；工具结果支持任意 dict，带 `tool_id`/`data` 时优先使用。
- 当前没知识/工具时传空即可，构建结果相同，不需要额外数据。
- Token 用近似算法估算：非 ASCII 字符按 1 个，ASCII 字符约 4 个算 1 个，每条消息另加 4。这个算法不依赖某个模型专用分词器。
- 超限时按顺序截断并令 `truncated=true`：
  1. 丢最旧的历史消息；
  2. 丢最旧的工具结果；
  3. 丢可选的 knowledge/tool 片段；
  4. 只保留输入主干（`schema_version/task_no/disease_code/analysis_window/cases`），丢可选数组；
  5. 仍超限，抛 `PromptException(PROMPT-4091, "超出上下文或 Token 限制")`。
- 空输入：`PromptException(PROMPT-4001, "上下文输入为空")`。
- 组装过程中其他失败：`PromptException(PROMPT-5001, "上下文构建失败")`。

注意：`build_context` 输入字段在报告里是 `taskNo/taskType/inputBundle/historyMessages/toolResults`，这里用 snake_case 参数，意义一一对应；`knowledge_hits` 和 `tool_templates` 是可选扩展参数，当前没有数据时传空不会影响。

## 模块4：数据校验与预处理（主推理前固定执行）

`agent.py` 在读入 JSON 后、调用大模型之前，会执行 `validation/preprocess_input`：

1. **数据清洗** `data_cleaner.py`：去首尾空白，按业务编号去重（同一编号只留第一条）。
2. **必须资料检查** `rule_validator.py`：
   - 必须有 `cases`、`venues`、`tracks`，缺失或为空抛 `ValidationException(VALID-4001, "缺少必须资料：...")`；
   - 输入模板字段/类型不符合要求也抛 `VALID-4001`；
   - 时间倒置（tracks/contacts/analysis_window）抛 `VALID-4001`；
   - 已有的引用编号必须能在对应数组中查到，否则抛 `VALID-4001`。
3. **完整度评分**（0—100）：
   - `dataset_availability`：七个数据数组中有数据的比例（权重 40%）；
   - `field_completeness`：已有数据行里模板字段被填的比例（权重 60%）；
   - `completeness_score = 0.4 × dataset_availability + 0.6 × field_completeness`；
   - 阈值 **70**，低于阈值抛 `ValidationException(VALID-4001, "数据完整度不足...")`。
4. 通过后返回清洗后的统一输入，再进入主推理。

完整度明细（各数组行数、填充率、缺失数组、分数）在 `preprocess_input` 的返回值中；CLI 会打印分数，并可通过 `--quality-output` 保存。

### 输入

`input/load.py` 读取用户提供的 `agent-input-v0.2` 模板，`schemas/agent-input-v0.2.schema.json` 负责模板校验；缺失的可选数组会补成 `[]`。必填/可选字段见 [docs/输入字段分析.md](docs/输入字段分析.md)。

### 知识库

模块8已实现：[knowledge/README.md](knowledge/README.md) 有分类、字段和扩充方式；详细资料判定/切分见 [docs/知识库构建与来源说明.md](docs/知识库构建与来源说明.md)。

```python
from knowledge import search_knowledge
hits = search_knowledge("INFLUENZA", "流感 潜伏期", topK=5)
```

当前共有 **96条**条目、**21个来源**：原有60条（流感14、动物源性流感9、诺如15、登革/基孔肯雅14、流调表6、基础概念2）+ 2026-12-29网络补充36条（新冠5、肺结核3、手足口病4、百日咳4、布鲁氏菌病4、SFTS4、猴痘3、2026报告卡4、信息报告管理5）；`knowledge/entries/` 下按病种/资料分8个JSON文件。每条有 `knowledgeId/title/diseaseCodes/category/source/version/sourceLocation/tags/snippet` 等字段，返回 hits 至少含报告要求的 `knowledgeId/title/source/version/snippet/score`。检索支持病种别名（流感/INFLUENZA、诺如/NOROVIRUS等）、中文二元词匹配、同分按来源权重；无命中/资料不可用按报告兜底返回 `[]`，参数为空抛 `KB-4001`。每次search重新加载条目，增补新JSON文件无需改代码。默认仍可传入空知识片段，不影响旧调用。

前端“重新 AI 推理”现在会自动按 `disease_code` 生成知识库查询，调用桥接时传 `--knowledge-query`/`--knowledge-top-k 5`；`quality.knowledge` 保存命中条目，结果页展示知识库引用。进入 Agent 前另有 `privacy/pii_guard.py` 做敏感字段移除与手机号/证件号/邮箱/姓名掩码，桥接返回脱敏统计。

`prompt_assembler.py` 的 `knowledge_hits` 仍直接接受上述 hits。CLI 可选启用：

```powershell
python agent.py --input examples/demo_input.json --mock --knowledge-query "潜伏期 传染期"
```

### 工具

`tools/tool_template.py` 定义了 `ToolTemplate`：

```text
tool_id、tool_message、parameters、implementation、
read_only、timeout_seconds、max_retries
```

当前内部工具：

- `tools/chain_confidence.py` 的 `evaluate_chain_confidence`：可信度评分；
- `tools/rule_graph/` 的 4 个只读工具：`query_cases`、`query_tracks`、`check_rules`、`query_overlap`。

这四个规则/图工具由 `llm/orchestrator.py` 默认自动注册并写入 prompt，所以正常推理轮即可调用；没有来自外部数据库/业务表的工具。以后新增工具仍按 `ToolTemplate` 登记。`run_agent` 支持 `tools={tool_id: implementation}` 和 `tool_templates=[ToolTemplate(...)]`，也支持关闭默认注册：`enable_rule_graph_tools=False`。

### 模块6：规则与图计算工具

注册工具 ID 与接口名一致：

| tool_id | 作用 | input |
|---|---|---|
| `query_cases` | 按场所/时间查询病例 | `placeId`、`startTime`、`endTime` |
| `query_tracks` | 按人员/场所/时间查询轨迹 | `personCode`、`placeId`、`startTime`、`endTime` |
| `check_rules` | 时间窗口、传染期、场景风险规则 | `diseaseCode`、`exposureStart`、`exposureEnd`、`onsetTime`、`venueType`、`maskStatus`、`durationMinutes` |
| `query_overlap` | 同场所同时间段跨人员交集 | `placeId`、`startTime`、`endTime`、`personCodes` |

`check_rules` 的硬性分值：潜伏期匹配 30、暴露落在传染期 20、高风险场所 25、一般风险场所 10、未戴口罩 20、部分防护 10、暴露时长达标 15；满分 100，HIGH ≥70、GENERAL ≥40、其余 UNKNOWN。规则参数可来自输入的 `rule_params`。

`query_overlap` 的 `source_case_no`、`target_case_no`、`venue_code`、`exposure_start`、`exposure_end`、`evidence_refs` 与候选链同名字段直接对齐。`check_rules` 的 `matchedRules` 要转写到候选链 `rule_hits`，`riskLevel` 要转写到候选链 `risk_level` 或主链 `final_risk_level`；`riskScore` 没有最终输出字段。`final_risk_level` 只允许 HIGH/GENERAL，而工具可能返回 UNKNOWN。详细字段对齐和差异见 [docs/规则与图计算工具.md](docs/规则与图计算工具.md)。

### 工具预算与最终输出

`run_agent` 会为最终 `action=final` 和至多 3 次可信度评分预留步数，工具查询阶段通常只使用约三分之二的 `max_steps`。预算用尽后，编排器在上下文中移除规则/图工具并明确要求直接输出 final；如果模型仍返回 `action=tool_call`，该调用不会执行，只回填“必须最终输出/必须评分”的提示，避免大模型把全部步数耗在重复 `query_overlap` / `check_rules` 上。大上下文多病例数据建议传入 `--max-steps 30 --context-max-tokens 32000`。

### 传播链可信度评分门禁

`llm/orchestrator.py` 在模型输出 `action=final` 后，会**强制追加一轮大模型调用**，要求模型调用 `evaluate_chain_confidence`（`params={}`）。真正的待评分结果由编排器保存在 `pending_result` 中，工具不能接受模型自造分数。

评分指标（满分 100，独立计算）：

- 候选链 `candidate_score`，阈值 **85**
  - 病例引用 20、场所引用 15、暴露时间窗 15、证据非空 10、证据可追溯 20、模型理由 20
- 主链建议 `confirmed_score`，阈值 **90**
  - 病例引用 20、场所引用 10、暴露时间窗 15、证据摘要 10、对应候选链支持 20、待审安全 15、代次 10
- 任一链低于自己的阈值则 `passed=false`、`need_optimization=true`，编排器把扣分项/问题回填给模型，要求优化后重新 `action=final`；新 final 会再次强制调用评分工具。
- 最多 `max_score_attempts=3` 次；仍不达标时**调用内部工具 `request_human_review`**，返回低分结果但标记 `requires_human_review=true`，不伪造通过。
- `candidate_links` / `confirmed_links` 为空数组时视为没有待检查项，分数 100、通过。
- 分数是显式 demo 硬指标，只做 Agent 自检和排序，不是传播概率。

详细权重和判定见 [docs/可信度评分规则.md](docs/可信度评分规则.md)。评分结果通过 `run_agent(..., quality_out={})` 返回，CLI 用 `--quality-output` 保存。

### 大模型与输出

`llm/openai_client.py` 使用 OpenAI SDK：

```python
client = OpenAI(api_key=api_key, base_url=base_url)
response = client.chat.completions.create(
    model=model, messages=messages, temperature=0.1, max_tokens=8192,
)
```

环境变量：`LLM_API_KEY`（必填）、`LLM_BASE_URL`（默认 `https://api.deepseek.com/v1`）、`LLM_MODEL`（默认 `deepseek-chat`）、`LLM_TEMPERATURE`、`LLM_MAX_TOKENS`（默认 8192，多候选完整 JSON 需要更长输出）。

`output/result.py` 解析模型 JSON，用输出 Schema 校验候选链/主链建议，并检查 `task_no`、病例/场所引用、时间顺序和候选链编号是否重复。

## 运行

依赖见 `requirements.txt`（`openai`、`jsonschema`）。在 `agent` 目录：

```powershell
$env:PYTHONUTF8 = "1"
python agent.py --input examples/demo_input.json --mock --output runs/mock_output.json
```

带知识库上下文（可选按病种检索；`--knowledge-top-k` 默认5）：

```powershell
python agent.py --input examples/demo_input.json --mock --knowledge-query "潜伏期 传染期"
```

真实模型调用：

```powershell
$env:LLM_API_KEY = "你的API Key"
$env:LLM_BASE_URL = "https://api.deepseek.com/v1"
$env:LLM_MODEL = "deepseek-chat"
python agent.py --input examples/demo_input.json --output runs/output.json
```

大上下文多病例数据集建议同时提高上下文和步数上限，例如完整流感数据集：

```powershell
python agent.py `
  --input ../datasets/full-influenza-202612/agent-input.json `
  --context-max-tokens 32000 `
  --max-steps 30 `
  --knowledge-query "流感 潜伏期 传染期 临床表现" `
  --output runs/full-influenza-output.json `
  --quality-output runs/full-influenza-quality.json
```

仓库不包含任何真实 API Key；真实密钥通过 `LLM_API_KEY` 环境变量或本机被忽略的 `agent/.llm_api_key.local` 提供。当前环境已用真实 DeepSeek 接口验证完整数据集可返回 14 条候选链并通过可信度评分。

## 测试

```powershell
python -m unittest discover -s tests -t . -v
```

当前 **104 个测试通过**，包括：

- 输入模板与 JSON Schema 校验；
- 提示词模板选择、变量填充、知识片段可选、工具清单可选；
- 上下文消息顺序、`tokenCount`、截断 `truncated`、`PROMPT-4001/4091/5001`；
- 工具模板字段、提示词渲染、tool_call→回填→final 循环；
- 模块4：去重、必须资料缺失异常、时间倒置/引用校验、完整度评分与阈值；
- 可信度评分：候选链/主链独立分数、证据不可追溯降分、阈值门禁、优化循环、3 次失败转人工；
- 模块6：四个工具注册、查询过滤、时空交集、规则硬分、ToolException 异常、鉴权失败码、多跳路径；
- 模块6返回字段转写为候选链/主链后通过输出 Schema 和可信度评分；
- 模块8：96条知识条目索引/唯一性/21个来源覆盖、病种别名与分类过滤、topK和评分排序；
- 模块8：参数`KB-4001`、目录损坏/无命中兜底`KB-5001`路径、新增条目文件自动生效、CLI知识查询；
- `examples/scenarios/` 中 23 个不同情况的 JSON 输入文件（完整、重复、可选缺失、缺必须资料、类型/时间/引用错误、低完整度、非法 JSON 等）；
- OpenAI SDK 参数、环境变量、最大步数和最终结果引用校验。
- 工具预算预留最终输出/评分步数、最终阶段拒绝额外工具调用。

## Prompt 来源

提示词是经允许后按报告字段起草的，**不是报告原文**，当前版本 `agent-prompt-v1.1-draft`。详见 [docs/提示词来源.md](docs/提示词来源.md)。
