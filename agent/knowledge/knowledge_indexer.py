"""模块8 知识索引器。

从 ``knowledge/entries/*.json`` 读取知识条目，校验必填字段、knowledgeId 唯一性，
并按病种建立轻量索引。条目文件变化后重新构造索引即可生效，不需要改代码。
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from .knowledge_exception import KnowledgeException


DEFAULT_ENTRIES_DIR = Path(__file__).resolve().parent / "entries"
REQUIRED_FIELDS = (
    "knowledgeId",
    "title",
    "diseaseCodes",
    "category",
    "source",
    "version",
    "tags",
    "snippet",
)


class KnowledgeIndexer:
    """读取并索引知识条目。"""

    def __init__(self, entries_dir: str | Path | None = None):
        self.entries_dir = (
            Path(entries_dir) if entries_dir is not None else DEFAULT_ENTRIES_DIR
        )
        self.entries: list[dict] = []
        self.by_id: dict[str, dict] = {}
        self.by_disease: dict[str, list[dict]] = {}

    def load(self) -> "KnowledgeIndexer":
        if not self.entries_dir.is_dir():
            raise KnowledgeException(
                KnowledgeException.RETRIEVAL_FAILED,
                f"知识库目录不存在：{self.entries_dir}",
            )
        entries: list[dict] = []
        seen_ids: set[str] = set()
        try:
            for path in sorted(self.entries_dir.glob("*.json")):
                payload = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(payload, dict):
                    payload = payload.get("entries", [])
                if not isinstance(payload, list):
                    raise ValueError(f"{path.name}: 必须是条目数组")
                for index, raw in enumerate(payload):
                    entry = self._validate_entry(raw, path.name, index)
                    knowledge_id = entry["knowledgeId"]
                    if knowledge_id in seen_ids:
                        raise ValueError(f"knowledgeId 重复：{knowledge_id}")
                    seen_ids.add(knowledge_id)
                    entries.append(entry)
        except KnowledgeException:
            raise
        except (OSError, json.JSONDecodeError, TypeError, ValueError) as exc:
            raise KnowledgeException(
                KnowledgeException.RETRIEVAL_FAILED, f"知识索引加载失败：{exc}"
            ) from exc

        by_disease: dict[str, list[dict]] = {}
        for entry in entries:
            for code in entry["diseaseCodes"]:
                by_disease.setdefault(code, []).append(entry)
        self.entries = entries
        self.by_id = {entry["knowledgeId"]: entry for entry in entries}
        self.by_disease = by_disease
        return self

    def all_entries(self) -> list[dict]:
        return list(self.entries)

    def get(self, knowledge_id: str) -> dict | None:
        return self.by_id.get(knowledge_id)

    def find_by_disease(self, disease_code: str) -> list[dict]:
        return list(self.by_disease.get(str(disease_code).strip().upper(), []))

    def reload(self) -> "KnowledgeIndexer":
        return self.load()

    @staticmethod
    def _validate_entry(raw: object, filename: str, index: int) -> dict:
        where = f"{filename}[{index}]"
        if not isinstance(raw, dict):
            raise ValueError(f"{where}: 条目必须是对象")
        missing = [
            field
            for field in REQUIRED_FIELDS
            if field not in raw
            or raw.get(field) is None
            or (isinstance(raw.get(field), str) and not raw[field].strip())
        ]
        if missing:
            raise ValueError(f"{where}: 缺少字段 {','.join(missing)}")
        if not isinstance(raw["knowledgeId"], str):
            raise ValueError(f"{where}: knowledgeId 必须是字符串")
        if not isinstance(raw["tags"], list) or not raw["tags"]:
            raise ValueError(f"{where}: tags 必须是非空数组")
        if not isinstance(raw["diseaseCodes"], list) or not raw["diseaseCodes"]:
            raise ValueError(f"{where}: diseaseCodes 必须是非空数组")
        codes = [str(code).strip().upper() for code in raw["diseaseCodes"] if str(code).strip()]
        if not codes:
            raise ValueError(f"{where}: diseaseCodes 必须包含有效病种代码")
        entry = dict(raw)
        entry["diseaseCodes"] = codes
        if not isinstance(entry.get("sourceWeight", 0), (int, float)):
            raise ValueError(f"{where}: sourceWeight 必须是数字")
        if not re.fullmatch(r"[A-Za-z0-9._-]+", entry["knowledgeId"]):
            raise ValueError(f"{where}: knowledgeId 含非法字符")
        return entry
