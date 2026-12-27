"""输入模板的字段规则表。

这个文件只回答两个问题：
1. 某个字段是不是必填；
2. 如果填了，它应该是什么类型。

真正执行检查的代码在 read_input.py。这样把“字段清单”和“检查逻辑”分开，
修改模板字段时只需要看这个文件。

类型名称：
- string：非空字符串
- integer：整数
- number：数字
- datetime：ISO 8601 日期时间字符串
- string_list：字符串数组
- string_or_number：字符串或数字
- window：analysis_window 对象
- objects:xxx：对齐 ARRAY_FIELDS 中名为 xxx 的对象数组
"""


def _rule(kind: str, required: bool = False, minimum=None) -> dict:
    """生成一条字段规则，减少下面规则表的重复写法。"""
    rule = {"type": kind, "required": required}
    if minimum is not None:
        rule["minimum"] = minimum
    return rule


# 最外层 JSON 字段：必填的只有任务标识、病种、时间窗口和病例。
TOP_LEVEL_FIELDS = {
    "schema_version": _rule("string", required=True),
    "task_no": _rule("string", required=True),
    "batch_id": _rule("string"),
    "disease_code": _rule("string", required=True),
    "analysis_window": _rule("window", required=True),
    "persons": _rule("objects:persons"),
    "cases": _rule("objects:cases", required=True),
    "venues": _rule("objects:venues"),
    "tracks": _rule("objects:tracks"),
    "contacts": _rule("objects:contacts"),
    "lab_results": _rule("objects:lab_results"),
    "epi_records": _rule("objects:epi_records"),
    "rule_params": _rule("objects:rule_params"),
}

# 分析时间窗口：开始和结束时间都必须有，且开始不能晚于结束。
WINDOW_FIELDS = {
    "start_at": _rule("datetime", required=True),
    "end_at": _rule("datetime", required=True),
}

# 七类数据及规则参数各自的字段规则。
# required=True 的字段是“能建立对象、引用或时间窗口”的最低要求；
# 其余字段都可省略或填 null（实际数据不一定完整）。
ARRAY_FIELDS = {
    "persons": {
        "person_code": _rule("string", required=True),
        "sex": _rule("string"),
        "age": _rule("integer", minimum=0),
        "occupation": _rule("string"),
        "region_code": _rule("string"),
    },
    "cases": {
        "case_no": _rule("string", required=True),
        "case_type": _rule("string", required=True),
        "clinical_severity": _rule("string"),
        "onset_at": _rule("datetime"),
        "diagnosis_at": _rule("datetime"),
        "isolation_start_at": _rule("datetime"),
        "current_status": _rule("string"),
    },
    "venues": {
        "venue_code": _rule("string", required=True),
        "venue_name": _rule("string"),
        "venue_type": _rule("string"),
        "address": _rule("string"),
        "indoor_outdoor": _rule("string"),
        "area_sqm": _rule("number", minimum=0),
        "ventilation": _rule("string"),
    },
    "tracks": {
        "track_no": _rule("string", required=True),
        "person_code": _rule("string", required=True),
        "person_role": _rule("string"),
        "start_at": _rule("datetime", required=True),
        "end_at": _rule("datetime", required=True),
        "time_precision": _rule("string"),
        "venue_code": _rule("string"),
        "activity": _rule("string"),
        "mask_status": _rule("string"),
        "companions": _rule("string_list"),
        "evidence_type": _rule("string"),
        "certainty": _rule("string"),
    },
    "contacts": {
        "contact_no": _rule("string", required=True),
        "case_no": _rule("string", required=True),
        "person_code": _rule("string", required=True),
        "relation": _rule("string"),
        "exposure_start": _rule("datetime", required=True),
        "exposure_end": _rule("datetime", required=True),
        "venue_code": _rule("string"),
        "contact_mode": _rule("string"),
        "duration_minutes": _rule("integer", minimum=0),
        "mask_status": _rule("string"),
    },
    "lab_results": {
        "sample_no": _rule("string", required=True),
        "person_code": _rule("string", required=True),
        "venue_code": _rule("string"),
        "sample_type": _rule("string"),
        "sample_time": _rule("datetime", required=True),
        "result": _rule("string", required=True),
        "ct_value": _rule("number"),
    },
    "epi_records": {
        "case_no": _rule("string", required=True),
        "record_type": _rule("string", required=True),
        "interview_at": _rule("datetime"),
        "paragraph_no": _rule("integer", required=True, minimum=1),
        "text": _rule("string", required=True),
    },
    "rule_params": {
        "disease_code": _rule("string", required=True),
        "param_code": _rule("string", required=True),
        "param_value": _rule("string_or_number", required=True),
        "unit": _rule("string"),
        "version_no": _rule("string", required=True),
        "effective_from": _rule("datetime", required=True),
    },
}

# 这些数组在顶层可省略/可 null。读取后会被补成空数组，后面处理不用再判断 None。
OPTIONAL_ARRAY_NAMES = (
    "persons",
    "venues",
    "tracks",
    "contacts",
    "lab_results",
    "epi_records",
    "rule_params",
)
