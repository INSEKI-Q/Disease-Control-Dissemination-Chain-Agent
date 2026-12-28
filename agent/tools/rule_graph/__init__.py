"""模块6：规则与图计算的工具注册入口。

接口工具 ID（与文档接口名保持一致）：
    query_cases   -> 按场所/时间查询病例
    query_tracks  -> 按人员/场所/时间查询轨迹
    check_rules   -> 计算时间窗口与暴露风险规则
    query_overlap -> 查询人员、场所、时间交集

工具只读，不写数据库、不写正式链。内部细分：
    rule_calculator.py      规则计算器
    spatiotemporal_graph.py 时空图构建器
"""

import logging
import uuid

from tools.tool_exception import ToolException
from tools.tool_template import ToolTemplate

from .rule_calculator import RuleCalculator
from .spatiotemporal_graph import SpatiotemporalGraph

logger = logging.getLogger(__name__)

TOOL_ID_QUERY_CASES = "query_cases"
TOOL_ID_QUERY_TRACKS = "query_tracks"
TOOL_ID_CHECK_RULES = "check_rules"
TOOL_ID_QUERY_OVERLAP = "query_overlap"

TOOL_IDS = (
    TOOL_ID_QUERY_CASES,
    TOOL_ID_QUERY_TRACKS,
    TOOL_ID_CHECK_RULES,
    TOOL_ID_QUERY_OVERLAP,
)

TOOL_MESSAGES = {
    TOOL_ID_QUERY_CASES: (
        "只读：按场所和时间查询病例。参数 placeId（可空，可传场所编号字符串或数字）、"
        "startTime、endTime 均可空。返回 cases；case_no 可填候选链/主链的 "
        "source_case_no 或 target_case_no，其他脱敏病例信息用于推理。"
    ),
    TOOL_ID_QUERY_TRACKS: (
        "只读：按人员、场所和时间查询活动轨迹。personCode、placeId、startTime、endTime "
        "均可空。返回 tracks；track_no 可填 evidence_refs，person_code 可继续用于 "
        "query_overlap。"
    ),
    TOOL_ID_CHECK_RULES: (
        "计算时间窗口与暴露风险规则。输入 diseaseCode、exposureStart、exposureEnd，"
        "以及可空的 onsetTime、venueType、maskStatus、durationMinutes。返回 matchedRules、"
        "riskScore、riskLevel；matchedRules 可填候选链 rule_hits，riskLevel 可填候选链 "
        "risk_level，若为 HIGH/GENERAL 也可填主链 final_risk_level。riskScore 没有最终输出字段，"
        "只用于排序和解释；最终是否构成传播链仍由模型基于证据判断。"
    ),
    TOOL_ID_QUERY_OVERLAP: (
        "只读：查询同一场所、同一时间段内不同人员的时空交集。placeId、startTime、endTime "
        "必填，personCodes 可空。返回 overlaps；其中 source_case_no、target_case_no、"
        "exposure_start、exposure_end、venue_code、evidence_refs 与候选链同名字段一致，"
        "主链没有 evidence_refs 字段，需转写为 evidence_summary。"
    ),
}

# 工具入参 JSON Schema：字段名按报告模块6的 camelCase 接口。
QUERY_CASES_PARAMETERS = {
    "type": "object",
    "properties": {
        "placeId": {"type": ["string", "integer"], "description": "场所编号，可空；匹配 venue_code"},
        "startTime": {"type": "string", "format": "date-time", "description": "开始时间，可空"},
        "endTime": {"type": "string", "format": "date-time", "description": "结束时间，可空"},
    },
    "additionalProperties": False,
}

QUERY_TRACKS_PARAMETERS = {
    "type": "object",
    "properties": {
        "personCode": {"type": "string", "description": "人员编号，可空"},
        "placeId": {"type": ["string", "integer"], "description": "场所编号，可空"},
        "startTime": {"type": "string", "format": "date-time", "description": "开始时间，可空"},
        "endTime": {"type": "string", "format": "date-time", "description": "结束时间，可空"},
    },
    "additionalProperties": False,
}

CHECK_RULES_PARAMETERS = {
    "type": "object",
    "required": ["diseaseCode", "exposureStart", "exposureEnd"],
    "properties": {
        "diseaseCode": {"type": "string", "minLength": 1},
        "exposureStart": {"type": "string", "format": "date-time"},
        "exposureEnd": {"type": "string", "format": "date-time"},
        "onsetTime": {"type": "string", "format": "date-time", "description": "发病时间，可空"},
        "venueType": {"type": "string", "description": "场所类型，可空"},
        "maskStatus": {"type": "string", "description": "口罩情况，可空"},
        "durationMinutes": {"type": "integer", "minimum": 0, "description": "暴露时长，可空"},
    },
    "additionalProperties": False,
}

QUERY_OVERLAP_PARAMETERS = {
    "type": "object",
    "required": ["placeId", "startTime", "endTime"],
    "properties": {
        "placeId": {"type": ["string", "integer"], "description": "场所编号"},
        "startTime": {"type": "string", "format": "date-time"},
        "endTime": {"type": "string", "format": "date-time"},
        "personCodes": {
            "type": "array",
            "items": {"type": "string"},
            "description": "人员编号列表，可空",
        },
    },
    "additionalProperties": False,
}


def _check_params(params: dict, allowed: tuple[str, ...], required: tuple[str, ...] = ()):
    """人工校验模型传入的 camelCase 参数，未知参数也视为参数错误。"""
    if not isinstance(params, dict):
        raise ToolException(ToolException.PARAM_ERROR, "参数错误")
    unknown = set(params) - set(allowed)
    if unknown:
        raise ToolException(ToolException.PARAM_ERROR, f"参数错误：未知参数 {sorted(unknown)}")
    missing = [name for name in required if params.get(name) is None]
    if missing:
        raise ToolException(ToolException.PARAM_ERROR, f"参数错误：缺少 {missing}")


def build_rule_graph_tools(
        input_data: dict,
        trace_id: str | None = None,
        authorizer=None,
) -> list[ToolTemplate]:
    """为当前输入数据创建 4 个只读规则/图工具，可交给 run_agent 使用。

    authorizer 是可选回调：authorizer(tool_id, params) 返回 False -> TOOL-4031；
    回调自身抛异常 -> TOOL-4011。默认无外部权限系统时全部允许。
    trace_id 会写入告警日志和 ToolException。
    """
    trace_id = trace_id or uuid.uuid4().hex
    graph = SpatiotemporalGraph(input_data)
    rules = RuleCalculator(input_data)

    def wrap(tool_id: str, failure_message: str, handler):
        def implementation(**params):
            try:
                if authorizer is not None:
                    try:
                        allowed = authorizer(tool_id, params)
                    except ToolException:
                        raise
                    except Exception as exc:
                        raise ToolException(
                            ToolException.AUTH_FAILED, "内部鉴权失败", trace_id
                        ) from exc
                    if not allowed:
                        raise ToolException(ToolException.NO_PERMISSION, "无权限", trace_id)

                result = handler(params)
                if tool_id == TOOL_ID_QUERY_CASES and not result.get("cases"):
                    logger.warning("traceId=%s tool=%s 无匹配病例，返回空数组", trace_id, tool_id)
                elif tool_id == TOOL_ID_QUERY_TRACKS and not result.get("tracks"):
                    logger.warning("traceId=%s tool=%s 无匹配轨迹，返回空数组", trace_id, tool_id)
                elif tool_id == TOOL_ID_QUERY_OVERLAP and not result.get("overlaps"):
                    logger.warning("traceId=%s tool=%s 无时空交集，返回空数组", trace_id, tool_id)
                elif tool_id == TOOL_ID_CHECK_RULES and not result.get("matchedRules"):
                    logger.warning("traceId=%s tool=%s 无命中规则，riskLevel=UNKNOWN", trace_id, tool_id)
                return result
            except ToolException as exc:
                if exc.trace_id is None:
                    exc.trace_id = trace_id
                logger.warning(
                    "traceId=%s tool=%s code=%s message=%s",
                    trace_id, tool_id, exc.business_code, exc.message,
                )
                raise
            except Exception as exc:
                logger.exception("traceId=%s tool=%s 异常", trace_id, tool_id)
                raise ToolException(ToolException.TOOL_FAILED, failure_message, trace_id) from exc

        return implementation

    def query_cases_impl(params):
        _check_params(params, ("placeId", "startTime", "endTime"))
        return graph.query_cases(**params)

    def query_tracks_impl(params):
        _check_params(params, ("personCode", "placeId", "startTime", "endTime"))
        return graph.query_tracks(**params)

    def check_rules_impl(params):
        _check_params(
            params,
            ("diseaseCode", "exposureStart", "exposureEnd", "onsetTime",
             "venueType", "maskStatus", "durationMinutes"),
            ("diseaseCode", "exposureStart", "exposureEnd"),
        )
        return rules.check_rules(**params)

    def query_overlap_impl(params):
        _check_params(
            params,
            ("placeId", "startTime", "endTime", "personCodes"),
            ("placeId", "startTime", "endTime"),
        )
        return graph.query_overlap(**params)

    return [
        ToolTemplate(
            tool_id=TOOL_ID_QUERY_CASES,
            tool_message=TOOL_MESSAGES[TOOL_ID_QUERY_CASES],
            parameters=QUERY_CASES_PARAMETERS,
            implementation=wrap(TOOL_ID_QUERY_CASES, "工具执行失败", query_cases_impl),
        ),
        ToolTemplate(
            tool_id=TOOL_ID_QUERY_TRACKS,
            tool_message=TOOL_MESSAGES[TOOL_ID_QUERY_TRACKS],
            parameters=QUERY_TRACKS_PARAMETERS,
            implementation=wrap(TOOL_ID_QUERY_TRACKS, "工具执行失败", query_tracks_impl),
        ),
        ToolTemplate(
            tool_id=TOOL_ID_CHECK_RULES,
            tool_message=TOOL_MESSAGES[TOOL_ID_CHECK_RULES],
            parameters=CHECK_RULES_PARAMETERS,
            implementation=wrap(TOOL_ID_CHECK_RULES, "规则计算失败", check_rules_impl),
        ),
        ToolTemplate(
            tool_id=TOOL_ID_QUERY_OVERLAP,
            tool_message=TOOL_MESSAGES[TOOL_ID_QUERY_OVERLAP],
            parameters=QUERY_OVERLAP_PARAMETERS,
            implementation=wrap(TOOL_ID_QUERY_OVERLAP, "图查询失败", query_overlap_impl),
        ),
    ]
