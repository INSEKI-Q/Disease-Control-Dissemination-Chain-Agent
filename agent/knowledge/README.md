# 知识库包（目前只有说明，检索功能待模块8实现）

当前 `knowledge/__init__.py` 是空包。没有知识条目时，提示词/上下文层仍然正常工作：

```python
build_context(
    task_no="T202612270001",
    task_type="INITIAL",
    input_bundle=input_data,
    history_messages=[],
    tool_results=[],
    knowledge_hits=[],
)
```

传入 `knowledge_hits` 时，`prompt/prompt_assembler.py` 会把它拼成知识库参考片段。按报告模块8的 `search_knowledge` 返回结构，每一条命中建议包含：

```json
{
  "knowledgeId": "K001",
  "title": "知识标题",
  "source": "来源",
  "version": "v1",
  "snippet": "知识片段",
  "score": 0.92
}
```

`knowledge_hits` 为空或缺失时不会产生任何知识库片段，也不会报错；后续往知识库补充条目后，`prompt/context_builder.py` 会在 Token 预算内自动包含这些片段，超出预算时才按策略丢弃。
