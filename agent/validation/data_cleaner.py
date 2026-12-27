"""数据清洗器（对应报告模块4的内部细分）。

这里只做固定、可解释的清洗：
- 去掉字符串首尾空白；
- 按业务编号去重，重复行只保留第一条；
- 对 companions 这类字符串数组也做 trim。

不做时间/关联硬校验，也绝不修改业务含义。
"""

from copy import deepcopy
import json

# 七个待预处理的数据数组。rule_params 是可选规则参数，不算在七个数据文件里。
SEVEN_DATA_KEYS = (
    "persons",
    "cases",
    "venues",
    "tracks",
    "contacts",
    "lab_results",
    "epi_records",
)

# 去重时优先使用的业务编号字段。
ID_FIELDS = {
    "persons": ("person_code",),
    "cases": ("case_no",),
    "venues": ("venue_code",),
    "tracks": ("track_no",),
    "contacts": ("contact_no",),
    "lab_results": ("sample_no",),
    "epi_records": ("case_no", "record_type", "paragraph_no"),
    "rule_params": ("disease_code", "param_code", "version_no"),
}


def _trim_strings(value):
    """递归去掉字符串首尾空白。"""
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, list):
        return [_trim_strings(item) for item in value]
    if isinstance(value, dict):
        return {key: _trim_strings(item) for key, item in value.items()}
    return value


def _dedupe_key(list_name: str, row):
    """生成一行的去重键：优先业务编号，缺少编号时退回整行 JSON。"""
    if isinstance(row, dict):
        fields = ID_FIELDS.get(list_name)
        if fields and all(row.get(field) not in (None, "") for field in fields):
            return tuple(str(row.get(field)) for field in fields)
    return json.dumps(row, ensure_ascii=False, sort_keys=True)


def clean_input_data(raw_data: dict):
    """清洗七个数据数组，返回 (清洗后的数据, 每个数组删除的重复条数)。"""
    data = deepcopy(raw_data)
    # 顶层元数据也去掉首尾空白。
    for key in ("schema_version", "task_no", "batch_id", "disease_code"):
        if isinstance(data.get(key), str):
            data[key] = data[key].strip()
    if isinstance(data.get("analysis_window"), dict):
        data["analysis_window"] = _trim_strings(data["analysis_window"])

    removed = {}
    for list_name in (*SEVEN_DATA_KEYS, "rule_params"):
        rows = data.get(list_name)
        if not isinstance(rows, list):
            continue
        seen = set()
        kept = []
        removed_count = 0
        for raw_row in rows:
            row = _trim_strings(raw_row)
            key = _dedupe_key(list_name, row)
            if key in seen:
                removed_count += 1
                continue
            seen.add(key)
            kept.append(row)
        data[list_name] = kept
        removed[list_name] = removed_count
    return data, removed
