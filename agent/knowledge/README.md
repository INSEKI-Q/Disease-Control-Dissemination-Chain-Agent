# 模块8：知识库检索（索引器 + 检索器）

已根据用户提供的8份资料建立可检索知识库。当前 **60条**知识条目，覆盖
流行性感冒、人感染动物源性流感、诺如病毒胃肠炎、登革热和基孔肯雅热，
并含4份流调表模板字段和2条传染病学基础概念。

原始PDF/Word资料不复制进仓库；这里只保存来源定位、版本和人工整理的短摘要。
来源判定与切分说明见 [docs/知识库构建与来源说明.md](../docs/知识库构建与来源说明.md)，
机器可读的来源清单见 [sources.json](sources.json)。

## 文件

```text
knowledge/
├── __init__.py               # 导出 search_knowledge / KnowledgeIndexer / KnowledgeRetriever 等
├── knowledge_exception.py    # KnowledgeException: KB-4001、KB-5001
├── knowledge_indexer.py      # 知识索引器：读取、校验、按病种建索引
├── retriever.py              # 检索器：别名归一、匹配打分、来源排序、兜底
├── sources.json              # 资料有效性判断、采用范围、未采用范围
├── entries/
│   ├── influenza.json              # 14条：2025诊疗方案9条 + 2017监测指南5条
│   ├── animal_influenza.json       # 9条
│   ├── norovirus.json              # 15条
│   ├── dengue_chikungunya.json     # 14条：2026防控方案12条 + 教材2条
│   ├── investigation_forms.json    # 6条：4份旧汇编流调表 + 2份2025版诺如调查表
│   └── general_infectious_disease.json  # 2条教材基础概念
└── README.md
```

## 分类与标签

每条知识只有一个主分类 `category`，同时带 `tags`、`diseaseCodes`、`version`
和 `sourceWeight`。当前分类：

| category | 中文 | 条目数 |
|---|---|---:|
| epidemiology | 流行病学特征 | 6 |
| clinical | 临床与诊断 | 4 |
| case_definition | 病例定义 | 7 |
| laboratory | 实验室检测与采样 | 6 |
| treatment | 治疗原则 | 1 |
| surveillance_reporting | 监测与报告 | 4 |
| investigation | 现场调查 | 6 |
| contact_management | 接触者管理 | 2 |
| infection_control | 感染控制 | 4 |
| prevention_control | 预防控制 | 2 |
| risk_assessment | 风险与分型 | 4 |
| outbreak_response | 暴发处置 | 5 |
| disinfection_detail | 消毒操作细节 | 1 |
| template | 流调表模板 | 6 |
| general_concept | 基础概念 | 2 |

条目示例：

```json
{
  "knowledgeId": "KB-FLU-002",
  "title": "流感潜伏期与临床表现",
  "diseaseCodes": ["INFLUENZA"],
  "category": "clinical",
  "categoryName": "临床与诊断",
  "source": "流行性感冒诊疗方案（2025年版）",
  "version": "2025版",
  "sourceFile": "流行性感冒诊疗方案(2025版）(1).pdf",
  "sourceLocation": "四、临床表现（PDF第3页）",
  "sourceWeight": 5,
  "tags": ["流感", "潜伏期", "发热", "肌肉酸痛", "儿童", "老年人", "临床表现"],
  "snippet": "潜伏期一般为1～7天，多为2～4天。……"
}
```

`sourceWeight` 是来源排序的辅助权重：最新专项指南5、监测/调查表4、教材3、
旧调查表汇编2；分数相同时才使用它，不会覆盖检索匹配分。

## 检索接口

对应报告模块8 `search_knowledge(diseaseCode, query, topK)`：

```python
from knowledge import search_knowledge

hits = search_knowledge("INFLUENZA", "流感 潜伏期", topK=3)
```

返回每条至少含 `knowledgeId/title/source/version/snippet/score`，另带
`category/sourceLocation/diseaseCodes` 便于溯源。`score` 为 0～1 的排序分，
只用于本次检索比较。

病种代码支持别名，大小写/连字符/下划线不敏感：

| 归一代码 | 可输入示例 |
|---|---|
| INFLUENZA | `INFLUENZA`、`FLU`、`流感`、`流行性感冒` |
| AVIAN_INFLUENZA | `AVIAN_INFLUENZA`、`禽流感`、`人禽流感`、`H5N1`、`H7N9` |
| NOROVIRUS | `NOROVIRUS`、`NORO`、`诺如`、`诺如病毒` |
| DENGUE | `DENGUE`、`登革热` |
| CHIKUNGUNYA | `CHIKUNGUNYA`、`CHIK`、`基孔肯雅热` |
| GENERAL | `GENERAL`、`通用` |

`ALL` 或 `*` 表示不限病种。指定具体病种时也会检索 `GENERAL` 基础概念；未知病种
（例如当前没有对应材料的 `COVID-19`）只会命中基础概念，不会伪造病种知识。

检索为**轻量关键词/字词匹配**：中文取二元词、英文数字词，标题权重最高，其次标签，
再次正文与分类；没有调用向量模型或外部嵌入。验证查询示例：

```text
INFLUENZA "流感 潜伏期"          -> KB-FLU-002
AVIAN_INFLUENZA "H5N1 10天 调查" -> KB-AVIAN-001
NOROVIRUS "诺如 聚集性疫情 暴发 判定标准" -> KB-NORO-005
DENGUE "布雷图指数 核心区"       -> KB-ARBO-010
CHIKUNGUNYA "关节痛 传染期"      -> KB-ARBO-002
```

## 参数、异常与兜底

- `diseaseCode` 为空、`query` 为空/没有可检索词、`topK` 不是正整数：
  抛 `KnowledgeException`，`business_code="KB-4001"`。
- 无命中：记录 `WARNING` 日志，返回 `[]`。
- 知识库目录不存在、JSON损坏、索引字段不合法：记录 `WARNING`，
  按报告兜底返回 `[]`。调试时可传 `raise_on_error=True` 得到
  `KnowledgeException(business_code="KB-5001")`。
- 每次 `search_knowledge()` 都会重新加载 `entries/*.json`，新增/修改资料无需改代码；
  也可以用 `KnowledgeIndexer(...).reload()` 显式重载。

## 补充资料

在 `knowledge/entries/` 新增一个 JSON 数组文件即可（文件名不限，自动被索引）。
每个条目必须有：

```text
knowledgeId, title, diseaseCodes, category, source, version, tags, snippet
```

`sourceFile/sourceLocation/sourceWeight/categoryName` 是建议字段。`knowledgeId` 必须
全局唯一；`tags` 和 `diseaseCodes` 必须是非空数组。新增后运行：

```powershell
python -m unittest discover -s tests -t . -p "test_knowledge.py" -v
```

## 与上下文/CLI的连接

`search_knowledge` 的返回可直接作为 `build_context(..., knowledge_hits=hits)` 的输入，
提示词会以“知识库参考片段（仅作参考；若与输入数据冲突，以输入数据为准）”展示。

命令行可以显式启用按病种检索：

```powershell
python agent.py --input examples/demo_input.json --mock --knowledge-query "潜伏期 传染期"
```

可选 `--knowledge-top-k`（默认5）。不传 `--knowledge-query` 时完全保持原来的无知识上下文
行为，兼容既有调用。

## 被测内容

`tests/test_knowledge.py` 覆盖：60条条目索引与唯一性、8份来源覆盖、代表性检索的
医学内容命中、别名/病种过滤、topK和字段契约、无命中/目录损坏/参数错误、
新增文件自动生效、检索结果可进入上下文、CLI知识查询选项；全量测试见根README。
