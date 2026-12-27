"""agent-input-v0.2 字段规格。

规格来源：
- 用户提供的 agent-input-v0.2 实例结构（schema_version、task_no、batch_id、
  disease_code、analysis_window、persons、cases、venues、tracks、contacts、
  lab_results、epi_records、rule_params）；
- 需求分析报告 3.5 的七类输入文件字段字典；
- 用户确认“实际数据不一定完整”，因此只把生成候选传播链不可缺少的
  标识/连接/时间等字段列为必填，其余列为可选。

这里只做结构和类型校验，不重复模块4的业务规则清洗。
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class FieldSpec:
    kind: str
    required: bool = False
    minimum: float | None = None


@dataclass(frozen=True)
class ObjectSpec:
    fields: dict[str, FieldSpec]

    @property
    def required_names(self) -> tuple[str, ...]:
        return tuple(name for name, field in self.fields.items() if field.required)


def _f(kind: str, required: bool = False, minimum: float | None = None) -> FieldSpec:
    return FieldSpec(kind=kind, required=required, minimum=minimum)


TOP_LEVEL_SPEC = ObjectSpec({
    "schema_version": _f("str", required=True),
    "task_no": _f("str", required=True),
    "batch_id": _f("str"),
    "disease_code": _f("str", required=True),
    "analysis_window": _f("window", required=True),
    "persons": _f("objects:persons"),
    "cases": _f("objects:cases", required=True),
    "venues": _f("objects:venues"),
    "tracks": _f("objects:tracks"),
    "contacts": _f("objects:contacts"),
    "lab_results": _f("objects:lab_results"),
    "epi_records": _f("objects:epi_records"),
    "rule_params": _f("objects:rule_params"),
})

WINDOW_SPEC = ObjectSpec({
    "start_at": _f("datetime", required=True),
    "end_at": _f("datetime", required=True),
})

OBJECT_SPECS = {
    "persons": ObjectSpec({
        "person_code": _f("str", required=True),
        "sex": _f("str"),
        "age": _f("int", minimum=0),
        "occupation": _f("str"),
        "region_code": _f("str"),
    }),
    "cases": ObjectSpec({
        "case_no": _f("str", required=True),
        "case_type": _f("str", required=True),
        "clinical_severity": _f("str"),
        "onset_at": _f("datetime"),
        "diagnosis_at": _f("datetime"),
        "isolation_start_at": _f("datetime"),
        "current_status": _f("str"),
    }),
    "venues": ObjectSpec({
        "venue_code": _f("str", required=True),
        "venue_name": _f("str"),
        "venue_type": _f("str"),
        "address": _f("str"),
        "indoor_outdoor": _f("str"),
        "area_sqm": _f("number", minimum=0),
        "ventilation": _f("str"),
    }),
    "tracks": ObjectSpec({
        "track_no": _f("str", required=True),
        "person_code": _f("str", required=True),
        "person_role": _f("str"),
        "start_at": _f("datetime", required=True),
        "end_at": _f("datetime", required=True),
        "time_precision": _f("str"),
        "venue_code": _f("str"),
        "activity": _f("str"),
        "mask_status": _f("str"),
        "companions": _f("str_list"),
        "evidence_type": _f("str"),
        "certainty": _f("str"),
    }),
    "contacts": ObjectSpec({
        "contact_no": _f("str", required=True),
        "case_no": _f("str", required=True),
        "person_code": _f("str", required=True),
        "relation": _f("str"),
        "exposure_start": _f("datetime", required=True),
        "exposure_end": _f("datetime", required=True),
        "venue_code": _f("str"),
        "contact_mode": _f("str"),
        "duration_minutes": _f("int", minimum=0),
        "mask_status": _f("str"),
    }),
    "lab_results": ObjectSpec({
        "sample_no": _f("str", required=True),
        "person_code": _f("str", required=True),
        "venue_code": _f("str"),
        "sample_type": _f("str"),
        "sample_time": _f("datetime", required=True),
        "result": _f("str", required=True),
        "ct_value": _f("number"),
    }),
    "epi_records": ObjectSpec({
        "case_no": _f("str", required=True),
        "record_type": _f("str", required=True),
        "interview_at": _f("datetime"),
        "paragraph_no": _f("int", required=True, minimum=1),
        "text": _f("str", required=True),
    }),
    "rule_params": ObjectSpec({
        "disease_code": _f("str", required=True),
        "param_code": _f("str", required=True),
        "param_value": _f("scalar", required=True),
        "unit": _f("str"),
        "version_no": _f("str", required=True),
        "effective_from": _f("datetime", required=True),
    }),
}

OPTIONAL_ARRAY_NAMES = (
    "persons",
    "venues",
    "tracks",
    "contacts",
    "lab_results",
    "epi_records",
    "rule_params",
)
