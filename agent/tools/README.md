# 工具包

`tool_template.py` 定义工具模板 `ToolTemplate`：

| 字段 | 含义 |
|---|---|
| `tool_id` | 工具唯一标识，模型 tool_call 使用它 |
| `tool_message` | 给模型看的工具说明 |
| `parameters` | 参数 JSON Schema |
| `implementation` | 具体 Python 可调用对象，可先留 `None` |
| `read_only` | 是否只读，默认 True |
| `timeout_seconds` | 超时秒数，默认 30 |
| `max_retries` | 重试次数，默认 0 |

当前已有一个内部工具 `chain_confidence.py`：

- `tool_id = evaluate_chain_confidence`
- 输入：无参数（params={}）；它读取 `llm.orchestrator` 保存的上一轮 final.result；
- 输出：`candidate_score`、`confirmed_score`（0—100）、`passed`、`need_optimization`、每条链的 `score` / `criteria` / `issues`；
- 阈值：候选链 85、主链 90；
- 候选链低于阈值或主链低于阈值 -> `passed=false`，模型必须优化后重新 final；
- 3 次评分仍不通过时，orchestrator 会调用内部工具 `request_human_review`，返回 `requires_human_review=true`；不会把低分结果改成高分，也不把待审主链写成正式链。

它不读取数据库，只读取当前编排器保存的结果；具体评分公式见 `docs/可信度评分规则.md`。

以后新增工具时：

1. 把工具模板列表通过 `prompt.context_builder.build_context(..., tool_templates=[...])` 交给提示词层；
2. 在 `llm.orchestrator.run_agent` 中把工具实现映射通过 `tools={tool_id: implementation}` 传入；
3. `run_agent` 已有 `action=tool_call` → 执行 → 结果回填 → 再调用模型 的循环。

`evaluate_chain_confidence` 是强制调用的内部工具，不受外部工具列表影响。

## 模块6：规则与图计算工具

`rule_graph/` 下按内部细分拆成两个文件：

- `rule_calculator.py`：规则计算器，`check_rules`，计算潜伏期、传染期、场
  景风险基线；
- `spatiotemporal_graph.py`：时空图构建器，`query_cases`、`query_tracks`、
  `query_overlap`，并有内部 `find_person_paths` 多跳查询。

`rule_graph/__init__.py` 提供 `build_rule_graph_tools(input_data, trace_id=None, authorizer=None)`，
注册 4 个 `ToolTemplate`（`tool_id`/`tool_message`/`parameters`/`implementation`）。
`run_agent` 默认自动加载这 4 个工具并把工具清单放入 prompt。

详细 ID、message、异常码和字段对齐见 `docs/规则与图计算工具.md`。
