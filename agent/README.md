# 最小流调传播链 Agent demo

位于 `C:\Users\HUAWEI\Desktop\疾控传播链项目代码\agent`，与 `.git`、`epidemic-chain-auth` 同级。

按需求报告中 Agent 模块的大类分顶层目录，不再做小类层层嵌套：

| 文档模块/大类 | 目录 | 文件 | 作用 |
|---|---|---|---|
| 输入 | `input/` | `load.py` | 读 `agent-input-v0.2`，用 JSON Schema 校验 |
| Prompt / Context | `prompt/` | `messages.py` | 最小人设提示词 + 输出格式提示词 |
| 知识库 | `knowledge/` | `__init__.py` | **空包，先占位** |
| 工具 / Skill | `tools/` | `__init__.py` | **空包，先占位** |
| 大模型推理与编排 | `llm/` | `openai_client.py`、`orchestrator.py`、`mock.py` | OpenAI SDK 调用 + 核心循环 |
| 输出解析与校验 | `output/` | `result.py` | 解析 JSON，校验候选链/主链结果 |

根目录的 `agent.py` 只做命令行入口：

```text
读输入 -> 调模型 -> 校验 final.result -> 打印/保存
```

`knowledge/` 和 `tools/` 当前只有 `__init__.py`，没有任何实现。
`llm/orchestrator.py` 的 `run_agent(..., tools=None)` 保留了工具回填循环；以后往 `tools/` 放实现后传进来即可。

## 目录

```text
agent/
├── agent.py                         # 命令行入口
├── input/load.py                    # 输入读取 + JSON Schema 校验
├── prompt/messages.py               # 人设/输出格式提示词 + build_messages
├── knowledge/__init__.py            # 空包
├── tools/__init__.py                # 空包
├── llm/
│   ├── openai_client.py             # OpenAI SDK 调用 call_llm(messages)
│   ├── orchestrator.py              # 核心循环 run_agent
│   └── mock.py                      # 离线 MockLLM
├── output/result.py                 # parse_json + validate_final_result
├── examples/demo_input.json         # 合成 demo 输入
├── examples/mock_final_response.json
├── templates/                       # 输入/输出空字段模板
├── schemas/                         # 输入/输出 JSON Schema
├── docs/                            # 字段分析、提示词来源
├── tests/
└── requirements.txt
```

## 运行

依赖（已在系统 Python 3.10 中可用）：

```powershell
pip install -r requirements.txt
```

### 离线 mock（不需要 API Key）

在 `agent` 目录：

```powershell
$env:PYTHONUTF8 = "1"
python agent.py --input examples/demo_input.json --mock --output runs/mock_output.json
```

注意：`mock_final_response.json` 是测试夹具，不是真实模型推理结果。

### 调 OpenAI 兼容模型

```powershell
$env:LLM_API_KEY = "你的API Key"
$env:LLM_BASE_URL = "https://api.deepseek.com/v1"
$env:LLM_MODEL = "deepseek-chat"
python agent.py --input examples/demo_input.json --output runs/output.json
```

`llm/openai_client.py` 使用 OpenAI SDK：

```python
client = OpenAI(api_key=api_key, base_url=base_url)
response = client.chat.completions.create(
    model=model,
    messages=messages,
    temperature=0.1,
    max_tokens=4096,
)
```

可选环境变量：`LLM_TEMPERATURE`（默认 `0.1`）、`LLM_MAX_TOKENS`（默认 `4096`）。
本次没有提供真实 API Key，所以真实模型尚未实际调用；SDK 调用参数已用 mock 客户端测试。

## 输入

`input/load.py` 使用 `schemas/agent-input-v0.2.schema.json` 校验。

- 顶层必填：`schema_version`、`task_no`、`disease_code`、`analysis_window`、`cases`
- 可省略或 `null`：`batch_id`、`persons`、`venues`、`tracks`、`contacts`、`lab_results`、`epi_records`、`rule_params`
- 缺失的可选数组自动补成 `[]`
- 字段必填/可选分析见 [docs/输入字段分析.md](docs/输入字段分析.md)

`templates/agent-input.template.json` 是清空实例值的完整模板。`examples/demo_input.json` 是合成 demo 数据。

## Prompt

`prompt/messages.py` 包含：

- `PERSONA_PROMPT`：最小人设提示词；
- `OUTPUT_FORMAT_PROMPT`：只返回一个 JSON，格式为：

```json
{"action":"final","result":{"schema_version":"agent-output-v0.1","task_no":"...","candidate_links":[],"confirmed_links":[]}}
```

当前 `tools/` 是空包，所以提示词明确说明没有工具，只能返回 `action=final`。
以后接入工具后再在提示词中添加工具清单和 `tool_call` 格式。

提示词是按报告字段起草的，不是报告原文；版本 `mini-agent-prompt-draft-v0.3`。详见 [docs/提示词来源.md](docs/提示词来源.md)。

## 输出

最终 `final.result` 顶层：

```json
{
  "schema_version": "agent-output-v0.1",
  "task_no": "...",
  "candidate_links": [],
  "confirmed_links": []
}
```

- `candidate_links`：候选传播链，字段来自报告 3.5 和表4-9
- `confirmed_links`：待审主链建议，字段来自报告 3.5 和表4-11
- 主链建议 `status=PENDING_REVIEW`
- `link_no`、`exposure_event_no`、`source_candidate_no`、`expert_approved_by` 必须为 null

`output/result.py` 会先过 JSON Schema，再检查 `task_no`、病例/场所编号引用、时间顺序、候选链编号是否重复。

## 核心循环

`llm/orchestrator.py`：

```text
while 步数 < 4:
    raw = llm_call(messages)
    decision = parse_json(raw)
    action == "final"     -> 校验并返回 result
    action == "tool_call" -> 执行 tools[名称](**参数)，把 assistant 的 tool_call 和工具返回追加进 messages，继续
```

- 最大 4 步，防止死循环；
- 未知 action、未知工具、参数错误、最终结果不合法都会抛明确错误；
- 工具结果以 JSON 放回 user 消息；
- 当前 `tools` 包为空，默认 `tools={}`，所以真实运行时只能走 `final`；
- 测试里注入一个临时工具，验证了 tool_call→工具执行→回填→final 的循环仍然可用。

## 测试

```powershell
python -m unittest discover -s tests -t . -v
```

当前结果：**21 个测试通过**。覆盖输入模板/Schema、提示词、OpenAI SDK 调用参数、核心循环、工具回填、最大步数和 final 结果校验。

## 与上一版相比删改了什么

- 删除 `mini_agent/`、`input_data.py`、`prompts.py`、`llm.py`、`mock_llm.py`、`tools.py` 这些平铺文件；
- 现在按大类目录放：`input/`、`prompt/`、`knowledge/`、`tools/`、`llm/`、`output/`；
- 原来自己写的大模型 HTTP 客户端改成 OpenAI SDK；
- 原来手写的输入/输出校验改为 JSON Schema（jsonschema 负责格式/枚举，少量引用检查由 output/result.py 负责）；
- `knowledge/` 和 `tools/` 按你的要求先创建为空包；
- 功能保留：读取输入、提示词、模型调用、输出候选链和主链建议、校验、非法输出报错。
