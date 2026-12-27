# 最小流调传播链 Agent demo

这是“流调传播链智能研判系统”的最小 Agent 服务 demo，位于 git 仓库的 `agent` 目录，与 `epidemic-chain-auth` 同级。数据按四步走：

```text
input -> prompt -> llm -> output
```

不包含知识库和工具层，也不包含模块4的业务规则清洗、人工复核、正式写库或 Spring Boot 接口。

## 1. 范围

| 目录 | 干什么 |
|---|---|
| `input/` | 读取 `agent-input-v0.2` 统一 JSON；校验模板、必填/可选字段、类型和时间关系 |
| `prompt/` | 读取 `persona_system.txt` + `output_format.txt`，拼成 system 消息；不拼接知识库、工具结果或历史消息 |
| `llm/` | OpenAI 兼容 `POST /chat/completions` 适配器；base_url、api_key、model、temperature、max_tokens 来自环境变量 |
| `output/` | 从模型文本解析 JSON；校验候选链/主链模板、枚举、引用编号和待审字段 |

输出约定：模型同时生成 `candidate_links` 和 `confirmed_links` 两个数组。
`confirmed_links` 是**待人工确认的主链建议**，不是正式主链：

- `status = PENDING_REVIEW`
- `link_no = null`
- `exposure_event_no = null`
- `source_candidate_no = null`
- `expert_approved_by = null`

该 pending 状态和 null 字段约定是用户确认的 demo 约定，不是需求报告表4-11的正式链状态枚举。

## 2. 目录（就是 input、prompt、llm、output）

```text
agent/
├── mini_agent/
│   ├── input/
│   │   ├── fields.py           # 字段规则表：必填、可选、类型（不再叫 spec.py）
│   │   └── read_input.py       # 读 JSON、校验字段、把可选数组补成 []
│   ├── prompt/
│   │   ├── build_messages.py   # 组装 system + user 两条消息
│   │   └── templates/          # persona_system.txt、output_format.txt
│   ├── llm/
│   │   ├── openai_api.py       # 调用 OpenAI 兼容 /chat/completions
│   │   └── mock_model.py       # 离线固定响应，不联网
│   ├── output/
│   │   ├── parse_json.py       # 从模型文本解析 JSON
│   │   └── check_output.py     # 检查候选链/主链模板
│   ├── settings.py             # 从环境变量读模型配置
│   ├── run_agent.py            # 主流程：input -> prompt -> llm -> output
│   ├── command_line.py         # 命令行入口
│   ├── errors.py               # 自定义错误
│   └── __main__.py
├── schemas/
│   ├── agent-input-v0.2.schema.json
│   └── agent-output-v0.1.schema.json
├── templates/
│   ├── agent-input.template.json     # 完整字段、值全部清空
│   └── agent-output.template.json
├── examples/
│   ├── demo_input.json               # 合成 demo 输入
│   └── mock_model_response.json      # 离线 mock 响应（不是模型真实结果）
├── docs/
│   └── 输入字段分析.md
└── tests/                            # Python 标准库 unittest
```

## 3. 快速开始

环境要求：Python 3.10+，只用标准库，不需要安装第三方包。

在 `agent` 目录运行：

### 3.1 离线 mock demo

`mock_model_response.json` 是开发夹具，只用于验证四步流程，**不是大模型推理结果**。

```powershell
cd C:\Users\HUAWEI\Desktop\疾控传播链项目代码\agent
python -m mini_agent --input examples/demo_input.json --mock --output runs/mock_output.json
```

成功输出会包含：

```text
候选链 1 条，主链建议 1 条
```

### 3.2 真实 OpenAI 兼容大模型调用

```powershell
$env:LLM_BASE_URL = "https://api.openai.com/v1"
$env:LLM_API_KEY = "你的API Key"
$env:LLM_MODEL = "你的模型名"
python -m mini_agent --input examples/demo_input.json --output runs/output.json --raw-output runs/raw.txt
```

环境变量：

| 变量 | 说明 | 默认 |
|---|---|---|
| LLM_BASE_URL | OpenAI 兼容服务的 base URL；代码追加 `/chat/completions` | 必填 |
| LLM_API_KEY | Bearer token；本地服务不需要可留空 | 空 |
| LLM_MODEL | 模型名 | 必填 |
| LLM_TEMPERATURE | 温度 | 0.2 |
| LLM_MAX_TOKENS | 最大输出 token | 4096 |
| LLM_TIMEOUT_SECONDS | HTTP 超时秒数 | 120 |
| LLM_JSON_MODE | 是否发送 `response_format: {"type":"json_object"}`；服务不支持时设 false | true |
| LLM_CHAT_COMPLETIONS_URL | 可选，直接指定完整 chat completions URL，优先于 base_url | 空 |

本次开发环境没有提供大模型 API Key，所以真实外部模型未调用；大模型适配器用本地 HTTP stub 测试了请求、鉴权头、响应解析和错误路径。用真实 API 前需填上面的环境变量。

## 4. 输入模板

输入来自用户提供的 `agent-input-v0.2` 统一模板：七个数据文件经过固定代码去冗余、清洗后得到以下字段集合：

- 顶层：`schema_version`、`task_no`、`batch_id`、`disease_code`、`analysis_window`
- 数据：`persons`、`cases`、`venues`、`tracks`、`contacts`、`lab_results`、`epi_records`
- 规则参数：`rule_params`

`templates/agent-input.template.json` 保留全部字段，把实例值清成 `null`；它用于查看字段，**不是可直接提交的输入**。填好必填字段、删掉不用的可选字段后再提交。

必填/可选分析见 [docs/输入字段分析.md](docs/输入字段分析.md)。概要：

- 顶层必填：`schema_version`、`task_no`、`disease_code`、`analysis_window`、`cases`（至少1条）
- `batch_id` 及其他数据数组可省略或为 `null`（按空数组处理）
- 各对象只保留标识/连接/时间等最低必要字段为必填，其余可选
- 输入 JSON 中未知字段会被拒绝，避免模板漂移
- `input/read_input.py` 只做结构、类型、时间顺序等基础校验，不做业务规则清洗

`examples/demo_input.json` 在用户提供的原始实例基础上补充了 `P2026002`、`C2026002`、`TRK-0002`、`S-0002` 四个合成项，用于展示一条有证据的候选链；这是 demo 数据，不是真实流调数据。

## 5. Prompt 文件

- `mini_agent/prompt/templates/persona_system.txt`：最小人设提示词
- `mini_agent/prompt/templates/output_format.txt`：输出格式提示词
- 组装方式：1 条 system（人设 + 输出格式）+ 1 条 user（统一输入 JSON）

**来源标注**：修订版8文档只有 Prompt 组成公式，没有提示词原文。这两段是经用户明确选择“允许按文档字段起草并标注”后，按文档字段/枚举和用户确认的输出约定起草的，版本 `mini-agent-prompt-draft-v0.1`，不是文档原文。证据/规则命中/反证采用通用 JSON 数组。

当前 prompt 不含知识库片段、工具结果、历史会话或工具调用消息。

## 6. 输出模板

`schemas/agent-output-v0.1.schema.json` 和 `templates/agent-output.template.json` 定义：

```json
{
  "schema_version": "agent-output-v0.1",
  "task_no": "...",
  "candidate_links": [],
  "confirmed_links": []
}
```

候选链字段（来自报告 3.5 输出数据字典和表4-9）：

`candidate_no`、`source_case_no`、`target_case_no`、`relation_type`、`risk_level`、`exposure_start`、`exposure_end`、`venue_code`、`evidence_refs`、`rule_hits`、`counter_evidence`、`model_reason`、`status`

主链建议字段（来自报告 3.5 输出数据字典和表4-11）：

`link_no`、`source_case_no`、`target_case_no`、`relation_type`、`generation`、`exposure_start`、`exposure_end`、`venue_code`、`exposure_event_no`、`final_risk_level`、`evidence_summary`、`source_candidate_no`、`expert_approved_by`、`status`

`output/check_output.py` 会验证：

- 顶层字段恰好是四个；`task_no` 与输入一致；
- 候选关系/风险枚举；主链关系/最终风险枚举；
- 候选链 `status=PENDING_REVIEW`；主链建议 `status=PENDING_REVIEW`；
- 主链建议 `link_no`/`exposure_event_no`/`source_candidate_no`/`expert_approved_by` 必须为 null；
- `source_case_no` 不等同 `target_case_no`；病例编号、场所编号如非空必须来自输入；
- `evidence_refs`、`rule_hits`、`counter_evidence` 是数组（用户确认的通用 JSON 数组约定）；
- 未知字段、缺字段、类型错误均拒绝。

## 7. 测试

在 `agent` 目录运行：

```powershell
python -m unittest discover -s tests -t . -v
```

当前结果：**26 个测试通过**。

覆盖：

- 输入 template 清空值、必填/可选、类型、日期、未知字段、schema_version；
- Prompt 仅 system+user 两条、人设/格式/输入拼接、prompt 版本；
- 输出 JSON 解析、代码围栏、候选/主链枚举、pending 状态、null 字段、引用校验；
- OpenAI 兼容客户端：URL、Bearer、body、`response_format`、HTTP 错误、配置缺失；
- Mock 四步流程和 CLI 输出，以及非法模型输出返回错误。

## 8. 未实现 / 边界

- 没有知识库检索；
- 没有工具/Skill 调用；
- 没有 Agent 任务表、审计、人工复核、正式入库接口；
- 没有重试编排、Token 精确统计、日志持久化；
- 本 demo 只产生待审候选链和主链建议，不写数据库，不声称审批通过。

## 9. 命名说明

- 目录统一叫 `input`、`prompt`、`llm`、`output`，不再叫 `input_layer`、`prompt_layer` 等。
- 原 `input_layer/spec.py` 已删除；它的内容只是输入字段规则，现在改名为 `input/fields.py`，并直接写成可读的字段规则字典。
- 原来拆在 `loader.py`/`validator.py` 的“读文件 + 校验”已合并到 `input/read_input.py`。
- `pipeline.py` 改名为 `run_agent.py`，`config.py` 改名为 `settings.py`，`cli.py` 改名为 `command_line.py`。
- 所有类和函数都加了中文说明，说明它“负责什么、什么时候用”；`loop`、`builder` 等命名不再作为目录或文件名出现。
