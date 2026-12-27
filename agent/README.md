# 最小流调传播链 Agent demo

位于 `C:\Users\HUAWEI\Desktop\疾控传播链项目代码\agent`，与 `.git`、`epidemic-chain-auth` 同级。

核心就是六块，按块放在文件里：

| 块 | 干什么 | 文件 |
|---|---|---|
| 1. 大模型连接配置 | 用 OpenAI SDK 调 OpenAI 兼容模型 | `llm.py` |
| 2. 输入数据 | 读 `agent-input-v0.2` JSON，检查模板 | `input_data.py` |
| 3. 工具定义 | 只读查询输入数据，给模型当“手脚” | `tools.py` |
| 4. 提示词 | 人设提示词 + 输出格式/工具调用协议 | `prompts.py` |
| 5. 核心执行循环 | 调模型 → 执行工具并回填 → 再调模型 → 收到 final 结束 | `agent.py` |
| 6. 运行输出 | 校验 final.result，打印并可选保存 JSON | `agent.py` |

没有知识库。工具是本地内存函数，只读输入数据，不写数据库。

## 目录

```text
agent/
├── llm.py                    # 第1块：大模型连接
├── input_data.py             # 第2块：输入数据读取/JSON Schema 校验
├── tools.py                  # 第3块：本地只读工具
├── prompts.py                # 第4块：提示词
├── agent.py                  # 第5、6块：循环和最终输出
├── mock_llm.py               # 离线 mock 模型（按顺序返回固定回复）
├── examples/
│   ├── demo_input.json                    # 合成 demo 输入
│   ├── mock_tool_call_response.json       # 第1步 mock：要求调工具
│   └── mock_final_response.json           # 第2步 mock：final 结果
├── templates/
│   ├── agent-input.template.json          # 输入模板，值已清空
│   └── agent-output.template.json
├── schemas/
│   ├── agent-input-v0.2.schema.json
│   └── agent-output-v0.1.schema.json
├── docs/输入字段分析.md
└── tests/
```

## 运行

依赖：`openai`、`jsonschema`。`requirements.txt` 已列出。

### 离线 mock（不需要 API Key）

在 `agent` 目录：

```powershell
$env:PYTHONUTF8 = "1"
python agent.py --input examples/demo_input.json --mock --output runs/mock_output.json
```

会看到：

1. 第1步模型要求调用 `find_cooccurrence`；
2. 程序执行工具，把结果作为下一条 user 消息回填；
3. 第2步模型返回 `action=final`；
4. 校验 final.result 后打印并保存。

注意：`mock_llm.py` 返回的固定回复只是测试夹具，不是真实模型推理结果。

### 调真实大模型

```powershell
$env:LLM_API_KEY = "你的API Key"
$env:LLM_BASE_URL = "https://api.deepseek.com/v1"
$env:LLM_MODEL = "deepseek-chat"
python agent.py --input examples/demo_input.json --output runs/output.json
```

`llm.py` 使用 OpenAI SDK：

```python
client = OpenAI(api_key=..., base_url=...)
resp = client.chat.completions.create(
    model=..., messages=messages, temperature=0.1, max_tokens=4096
)
```

可选环境变量：`LLM_TEMPERATURE`（默认 `0.1`）、`LLM_MAX_TOKENS`（默认 `4096`）。

## 输入数据

`input_data.py` 用 `schemas/agent-input-v0.2.schema.json` 检查输入。

- 顶层必填：`schema_version`、`task_no`、`disease_code`、`analysis_window`、`cases`
- 可省略或 `null`：`batch_id`、`persons`、`venues`、`tracks`、`contacts`、`lab_results`、`epi_records`、`rule_params`
- 缺失的可选数组会补成 `[]`
- 对象内部的必填/可选字段见 [docs/输入字段分析.md](docs/输入字段分析.md)

`templates/agent-input.template.json` 是清空实例值的完整字段模板。`examples/demo_input.json` 是合成 demo 数据：使用用户提供的实例，并补充 P2026002、C2026002、TRK-0002、S-0002，以展示有证据的候选链。

## 工具

`tools.py` 的 `build_tools(input_data)` 返回 6 个只读函数：

| 工具 | 用途 |
|---|---|
| `query_cases(keyword="")` | 按病例编号/类型/状态/分型关键词查病例 |
| `query_tracks(person_code="", venue_code="")` | 按人员或场所筛选轨迹 |
| `find_cooccurrence(venue_code)` | 查某场所不同人员的轨迹时间重叠 |
| `query_contacts(case_no="")` | 查密接记录 |
| `query_epi_records(case_no="")` | 查流调笔录段落 |
| `query_lab_results(person_code="")` | 查检测结果 |

`find_cooccurrence` 返回 `venue_code`、该场所的 `tracks` 和 `overlaps`（人员对、轨迹号、重叠开始/结束时间）。

## Prompt

`prompts.py` 只有两段：

- `PERSONA_PROMPT`：最小人设提示词
- `OUTPUT_FORMAT_PROMPT`：工具清单 + 每一步 JSON 协议

每一步只允许两种 JSON：

```json
{"action":"tool_call","tool":"find_cooccurrence","params":{"venue_code":"V001"}}
```

```json
{"action":"final","result":{...候选链和主链建议结果...}}
```

`agent.py` 把模型原始 tool_call 作为 assistant 消息，再把工具结果作为 user 消息回填；最多循环 `MAX_STEPS=4` 步，防止死循环。

提示词是按报告字段起草的，**不是报告原文**；版本 `mini-agent-prompt-draft-v0.2`。文档只给了 Prompt 组成公式，具体人设和输出格式文本没有给，上一轮已征得你同意按字段起草。证据/规则命中/反证仍使用通用 JSON 数组。

## 输出

最终 `result` 顶层字段：

```json
{
  "schema_version": "agent-output-v0.1",
  "task_no": "...",
  "candidate_links": [],
  "confirmed_links": []
}
```

- `candidate_links`：候选传播链；字段来自报告 3.5 和表4-9
- `confirmed_links`：待审主链建议；字段来自报告 3.5 和表4-11
- 主链建议固定 `status=PENDING_REVIEW`
- 终审字段 `link_no`、`exposure_event_no`、`source_candidate_no`、`expert_approved_by` 为 null
- final.result 先过 `schemas/agent-output-v0.1.schema.json`，再检查病例/场所引用、时间顺序和 task_no 是否对得上

## 测试

```powershell
python -m unittest discover -s tests -t . -v
```

当前结果：**25 个测试通过**。覆盖：

- 输入字段、类型、必填/可选、时间窗口；
- 工具查询、时间重叠；
- prompt 内容、工具调用/结束协议；
- `llm.call_llm` 的 OpenAI SDK 参数和环境变量；
- final 直接结束、tool_call→工具回填→final 的两步循环、最大步数和非法输出拦截。

真实大模型本次没有调用（没有提供 API Key）；`llm.py` 的 SDK 参数已用 mock 客户端验证。
