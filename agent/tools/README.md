# 工具包（当前只定义模板）

当前没有具体业务工具，只有 `tool_template.py` 中的 `ToolTemplate` 定义：

| 字段 | 含义 |
|---|---|
| `tool_id` | 工具唯一标识，模型 tool_call 使用它 |
| `tool_message` | 给模型看的工具说明 |
| `parameters` | 参数 JSON Schema |
| `implementation` | 具体 Python 可调用对象，可先留 `None` |
| `read_only` | 是否只读，默认 True |
| `timeout_seconds` | 超时秒数，默认 30 |
| `max_retries` | 重试次数，默认 0 |

未来在 `tools/` 中定义工具函数并填好 `implementation` 后：

1. 把工具模板列表通过 `prompt.context_builder.build_context(..., tool_templates=[...])` 交给提示词层；
2. 在 `llm.orchestrator.run_agent` 中把工具实现映射通过 `tools={tool_id: implementation}` 传入；
3. `run_agent` 已经保留 `action=tool_call` → 执行 → 结果回填 → 再调用模型 的循环。

当前工具为空时，提示词会说明没有可用工具，只允许 `action=final`。
