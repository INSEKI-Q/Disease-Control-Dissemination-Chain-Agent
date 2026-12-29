"""模块8 知识检索器。

接口对应报告 ``search_knowledge(diseaseCode, query, topK)``：
- 返回 hits 列表，每条含 knowledgeId/title/source/version/snippet/score；
- diseaseCode 支持大小写别名（INFLUENZA/流感、NOROVIRUS/诺如等）；
- 中文采用轻量字词/二元词匹配，标题与标签权重高于正文，同分再用来源权重排序；
- 参数为空抛 KnowledgeException(KB-4001)；
- 无命中、知识库不可用或检索失败按报告兜底记录 WARNING 并返回 []；
  传入 raise_on_error=True 时内部失败会抛 KnowledgeException(KB-5001) 供调试。
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

from .knowledge_exception import KnowledgeException
from .knowledge_indexer import DEFAULT_ENTRIES_DIR, KnowledgeIndexer


logger = logging.getLogger(__name__)

_DISEASE_GROUPS = {
    "INFLUENZA": {
        "INFLUENZA", "FLU", "SEASONALINFLUENZA", "流感", "流行性感冒", "季节性流感",
    },
    "AVIAN_INFLUENZA": {
        "AVIANINFLUENZA", "ANIMALINFLUENZA", "禽流感", "人禽流感", "人感染禽流感",
        "动物源性流感", "人感染动物源性流感", "H5N1", "H7N9", "H9N2",
    },
    "NOROVIRUS": {
        "NOROVIRUS", "NORO", "诺如病毒", "诺如",
    },
    "DENGUE": {
        "DENGUE", "DF", "登革热",
    },
    "CHIKUNGUNYA": {
        "CHIKUNGUNYA", "CHIK", "CHIKV", "基孔肯雅热", "基孔肯雅",
    },
    "TUBERCULOSIS": {
        "TUBERCULOSIS", "TB", "结核病", "肺结核",
    },
    "HFMD": {
        "HFMD", "手足口病", "手足口",
    },
    "PERTUSSIS": {
        "PERTUSSIS", "WHOOPINGCOUGH", "百日咳",
    },
    "BRUCELLOSIS": {
        "BRUCELLOSIS", "BRUCELLA", "布鲁氏菌病", "布鲁菌病", "布病",
    },
    "SFTS": {
        "SFTS", "SFTSV", "发热伴血小板减少综合征", "发热伴血小板减少",
    },
    "MPOX": {
        "MPOX", "MONKEYPOX", "猴痘",
    },
    "COVID19": {
        "COVID19", "COVID-19", "新冠", "新冠病毒", "新型冠状病毒感染",
    },
    "GENERAL": {"GENERAL", "通用", "基础"},
}


def _normalize_code(value: str) -> str:
    return re.sub(r"[\s_-]+", "", value.strip()).upper()


_ALIAS_TO_CANONICAL: dict[str, str] = {}
for _canonical, _aliases in _DISEASE_GROUPS.items():
    for _alias in _aliases:
        _ALIAS_TO_CANONICAL[_normalize_code(_alias)] = _canonical


def normalize_disease_code(disease_code: str) -> str:
    """把中文/英文病种别名归一为知识条目使用的病种代码。"""

    normalized = _normalize_code(disease_code)
    if normalized in {"ALL", "*"}:
        return "ALL"
    return _ALIAS_TO_CANONICAL.get(normalized, normalized)


def _terms(text: str) -> set[str]:
    """中文二元词 + 英数字词；不依赖外部分词库。"""

    lowered = text.lower()
    result: set[str] = set()
    for word in re.findall(r"[a-z0-9]+", lowered):
        if len(word) >= 2:
            result.add(word)
    for run in re.findall(r"[\u4e00-\u9fff]+", lowered):
        if len(run) == 1:
            result.add(run)
        else:
            result.update(run[i:i + 2] for i in range(len(run) - 1))
            if len(run) <= 8:
                result.add(run)
    return result


def _validate_params(disease_code, query, top_k) -> None:
    if not isinstance(disease_code, str) or not disease_code.strip():
        raise KnowledgeException(KnowledgeException.PARAM_ERROR, "查询参数为空：diseaseCode")
    if not isinstance(query, str) or not query.strip():
        raise KnowledgeException(KnowledgeException.PARAM_ERROR, "查询参数为空：query")
    if isinstance(top_k, bool) or not isinstance(top_k, int) or top_k < 1:
        raise KnowledgeException(KnowledgeException.PARAM_ERROR, "查询参数错误：topK 必须为正整数")
    if not _terms(query):
        raise KnowledgeException(KnowledgeException.PARAM_ERROR, "查询参数为空：query")


class KnowledgeRetriever:
    """在已加载的知识索引上执行检索与来源排序。"""

    def __init__(self, indexer: KnowledgeIndexer | None = None):
        self.indexer = indexer or KnowledgeIndexer().load()

    def search(self, disease_code: str, query: str, top_k: int = 5) -> list[dict]:
        _validate_params(disease_code, query, top_k)
        wanted = normalize_disease_code(disease_code)
        wanted_cmp = _normalize_code(wanted)
        query_text = query.strip().lower()
        query_terms = _terms(query)
        ranked: list[tuple[float, float, str, dict]] = []
        for entry in self.indexer.all_entries():
            codes = {_normalize_code(code) for code in entry["diseaseCodes"]}
            if wanted_cmp not in {"ALL"} and wanted_cmp not in codes and "GENERAL" not in codes:
                continue
            score = self._score(entry, query_text, query_terms)
            if score <= 0:
                continue
            if wanted_cmp not in {"ALL", "GENERAL"} and wanted_cmp in codes:
                score = round(min(0.99, score + 0.04), 4)
            ranked.append((score, float(entry.get("sourceWeight", 0)), entry["knowledgeId"], entry))
        ranked.sort(key=lambda item: (-item[0], -item[1], item[2]))
        return [self._to_hit(entry, score) for score, _, _, entry in ranked[:top_k]]

    @staticmethod
    def _score(entry: dict, query_text: str, query_terms: set[str]) -> float:
        title = str(entry.get("title", "")).lower()
        tags = " ".join(str(tag) for tag in entry.get("tags", [])).lower()
        snippet = str(entry.get("snippet", "")).lower()
        category = (
            str(entry.get("category", "")) + " " + str(entry.get("categoryName", ""))
        ).lower()
        raw = 0.0
        if query_text and query_text in title:
            raw += 5.0
        if query_text and query_text in tags:
            raw += 2.5
        for term in query_terms:
            if term in title:
                raw += 2.0
            if term in tags:
                raw += 1.5
            if term in snippet:
                raw += 0.5
            if term in category:
                raw += 0.3
        if raw <= 0:
            return 0.0
        return round(min(0.99, raw / (raw + 5.0)), 4)

    @staticmethod
    def _to_hit(entry: dict, score: float) -> dict:
        return {
            "knowledgeId": entry["knowledgeId"],
            "title": entry["title"],
            "source": entry["source"],
            "version": entry["version"],
            "snippet": entry["snippet"],
            "score": score,
            "category": entry.get("category"),
            "sourceLocation": entry.get("sourceLocation"),
            "diseaseCodes": list(entry["diseaseCodes"]),
        }


def search_knowledge(
    diseaseCode: str,
    query: str,
    topK: int = 5,
    *,
    entries_dir: str | Path | None = None,
    raise_on_error: bool = False,
) -> list[dict]:
    """按病种/任务检索知识片段，返回报告模块8定义的 hits。"""

    _validate_params(diseaseCode, query, topK)
    try:
        indexer = KnowledgeIndexer(
            entries_dir if entries_dir is not None else DEFAULT_ENTRIES_DIR
        ).load()
        hits = KnowledgeRetriever(indexer).search(diseaseCode, query, topK)
    except KnowledgeException as exc:
        logger.warning("知识库检索失败，按兜底返回空列表：%s", exc)
        if raise_on_error:
            raise
        return []
    except Exception as exc:  # noqa: BLE001 - 检索兜底必须返回空列表
        logger.warning("知识库检索失败，按兜底返回空列表：%s", exc)
        if raise_on_error:
            raise KnowledgeException(KnowledgeException.RETRIEVAL_FAILED, "检索失败") from exc
        return []
    if not hits:
        logger.warning(
            "知识库无命中，返回空列表：diseaseCode=%s query=%s",
            diseaseCode,
            query,
        )
    return hits
