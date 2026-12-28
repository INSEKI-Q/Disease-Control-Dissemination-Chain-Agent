"""规则计算器（对应报告模块6的内部细分）。

计算潜伏期、传染期和场景风险基线：
- 时间窗口：暴露→发病是否在 INCUBATION_DAYS 范围内；
- 传染期：暴露是否与发病前后传染期重叠；
- 风险基线：场所类型、口罩、暴露时长加权，输出 riskScore/riskLevel。

硬性评分规则（满分 100）：
    INCUBATION_WINDOW_MATCH            +30
    EXPOSURE_IN_INFECTIOUS_PERIOD      +20
    HIGH_RISK_VENUE                    +25
    GENERAL_RISK_VENUE                 +10
    NO_MASK                            +20
    PARTIAL_MASK                       +10
    EXPOSURE_DURATION_THRESHOLD_MET    +15
    HIGH >= 70，GENERAL >= 40，其余 UNKNOWN

参数可来自输入的 rule_params，按 disease_code、param_code 取生效版本：
    INCUBATION_DAYS 默认 2-14（天）
    INFECTIOUS_DAYS 默认 0-7（发病后天数）
    INFECTIOUS_PRE_ONSET_DAYS 默认 2（发病前几天）
    TIME_TOLERANCE_MINUTES 默认 0
    EXPOSURE_DURATION_MINUTES 默认 30
    RISK_HIGH_THRESHOLD 默认 70
    RISK_GENERAL_THRESHOLD 默认 40
"""

from datetime import datetime, timedelta, timezone
import logging
import re

from tools.tool_exception import ToolException

logger = logging.getLogger(__name__)

CHINA_TZ = timezone(timedelta(hours=8))

DEFAULT_INCUBATION_DAYS = (2.0, 14.0)
DEFAULT_INFECTIOUS_DAYS = (0.0, 7.0)
DEFAULT_INFECTIOUS_PRE_ONSET_DAYS = 2.0
DEFAULT_TIME_TOLERANCE_MINUTES = 0.0
DEFAULT_EXPOSURE_DURATION_MINUTES = 30.0
DEFAULT_HIGH_RISK_THRESHOLD = 70.0
DEFAULT_GENERAL_RISK_THRESHOLD = 40.0

# 场所类型风险基线。未列出的类型不加分，不强行推断。
HIGH_RISK_VENUE_TYPES = {
    "RESTAURANT", "BAR", "KTV", "NIGHTCLUB", "CINEMA", "WEDDING",
    "PARTY", "GYM", "INDOOR_ENTERTAINMENT", "CLOSED_SPACE",
}
GENERAL_RISK_VENUE_TYPES = {
    "SUPERMARKET", "SHOP", "SHOPPING_MALL", "OFFICE", "SCHOOL",
    "HOSPITAL", "HOTEL", "PUBLIC_TRANSPORT", "FACTORY", "WORKPLACE",
}

NO_MASK_VALUES = {"NO", "NONE", "UNMASKED"}
PARTIAL_MASK_VALUES = {"PARTIAL", "IMPROPER"}
PROTECTED_MASK_VALUES = {"YES", "SURGICAL", "MEDICAL", "N95", "KN95", "PROTECTED"}


def _parse_datetime(value, field_name: str) -> datetime:
    """解析 ISO 8601；没有时区的时间按北京时间处理。参数错误统一抛 TOOL-4001。"""
    if isinstance(value, datetime):
        result = value
    elif isinstance(value, str) and value.strip():
        try:
            result = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError as exc:
            raise ToolException(ToolException.PARAM_ERROR, f"参数错误：{field_name} 不是有效时间") from exc
    else:
        raise ToolException(ToolException.PARAM_ERROR, f"参数错误：缺少或非法的 {field_name}")
    if result.tzinfo is None:
        result = result.replace(tzinfo=CHINA_TZ)
    return result


def _parse_range(value, default):
    """解析 "2-14" 这样的范围；无法解析时按规则计算失败处理。"""
    if value is None:
        return default
    if isinstance(value, (list, tuple)) and len(value) == 2:
        low, high = float(value[0]), float(value[1])
    else:
        text = str(value).strip()
        match = re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\s*", text)
        if not match:
            raise ToolException(ToolException.TOOL_FAILED, "规则计算失败：无法解析规则参数范围")
        low, high = float(match.group(1)), float(match.group(2))
    if high < low:
        raise ToolException(ToolException.TOOL_FAILED, "规则计算失败：规则参数范围倒置")
    return low, high


def _parse_number(value, default) -> float:
    if value is None:
        return float(default)
    try:
        return float(str(value).strip())
    except (TypeError, ValueError) as exc:
        raise ToolException(ToolException.TOOL_FAILED, "规则计算失败：无法解析规则参数") from exc


class RuleCalculator:
    """按病种规则参数计算时间窗口和暴露风险。"""

    def __init__(self, input_data: dict):
        self.input_data = input_data
        self.rule_params = input_data.get("rule_params") or []
        self._as_of = self._analysis_time()

    def _analysis_time(self):
        window = self.input_data.get("analysis_window") or {}
        value = window.get("start_at") if isinstance(window, dict) else None
        if not isinstance(value, str) or not value:
            return None
        try:
            return _parse_datetime(value, "analysis_window.start_at")
        except ToolException:
            return None

    def _get_param(self, disease_code: str, param_code: str):
        """取该病种、在分析时间前生效的最后一个版本。"""
        candidates = []
        for row in self.rule_params:
            if not isinstance(row, dict):
                continue
            if row.get("disease_code") != disease_code or row.get("param_code") != param_code:
                continue
            try:
                effective = _parse_datetime(row.get("effective_from"), "effective_from")
            except ToolException:
                continue
            if self._as_of is not None and effective > self._as_of:
                continue
            candidates.append((effective.timestamp(), str(row.get("version_no", "")), row))
        if not candidates:
            return None
        candidates.sort(key=lambda item: (item[0], item[1]))
        return candidates[-1][2]

    def _get_range(self, disease_code: str, param_code: str, default):
        row = self._get_param(disease_code, param_code)
        return _parse_range(row.get("param_value") if row else None, default)

    def _get_number(self, disease_code: str, param_code: str, default) -> float:
        row = self._get_param(disease_code, param_code)
        return _parse_number(row.get("param_value") if row else None, default)

    @staticmethod
    def _validate_optional_text(value, field_name):
        if value is not None and not isinstance(value, str):
            raise ToolException(ToolException.PARAM_ERROR, f"参数错误：{field_name} 必须是字符串")

    def check_rules(
            self,
            diseaseCode,
            exposureStart,
            exposureEnd,
            onsetTime=None,
            venueType=None,
            maskStatus=None,
            durationMinutes=None,
    ) -> dict:
        """计算时间窗口与暴露风险规则，返回 matchedRules/riskScore/riskLevel。"""
        if not isinstance(diseaseCode, str) or not diseaseCode.strip():
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：缺少 diseaseCode")
        start = _parse_datetime(exposureStart, "exposureStart")
        end = _parse_datetime(exposureEnd, "exposureEnd")
        if start > end:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：exposureStart 晚于 exposureEnd")

        onset = _parse_datetime(onsetTime, "onsetTime") if onsetTime is not None else None
        self._validate_optional_text(venueType, "venueType")
        self._validate_optional_text(maskStatus, "maskStatus")
        if durationMinutes is not None:
            if (
                    not isinstance(durationMinutes, int)
                    or isinstance(durationMinutes, bool)
                    or durationMinutes < 0
            ):
                raise ToolException(
                    ToolException.PARAM_ERROR, "参数错误：durationMinutes 必须是非负整数"
                )

        tolerance = timedelta(minutes=self._get_number(
            diseaseCode, "TIME_TOLERANCE_MINUTES", DEFAULT_TIME_TOLERANCE_MINUTES
        ))
        matched = []
        score = 0.0

        if onset is not None:
            min_incubation, max_incubation = self._get_range(
                diseaseCode, "INCUBATION_DAYS", DEFAULT_INCUBATION_DAYS
            )
            earliest_onset = start + timedelta(days=min_incubation) - tolerance
            latest_onset = end + timedelta(days=max_incubation) + tolerance
            if earliest_onset <= onset <= latest_onset:
                matched.append("INCUBATION_WINDOW_MATCH")
                score += 30

            after_min, after_max = self._get_range(
                diseaseCode, "INFECTIOUS_DAYS", DEFAULT_INFECTIOUS_DAYS
            )
            before = self._get_number(
                diseaseCode, "INFECTIOUS_PRE_ONSET_DAYS", DEFAULT_INFECTIOUS_PRE_ONSET_DAYS
            )
            infectious_start = onset + timedelta(days=after_min) - timedelta(days=before) - tolerance
            infectious_end = onset + timedelta(days=after_max) + tolerance
            if start <= infectious_end and end >= infectious_start:
                matched.append("EXPOSURE_IN_INFECTIOUS_PERIOD")
                score += 20

        venue_key = venueType.strip().upper() if isinstance(venueType, str) else None
        if venue_key in HIGH_RISK_VENUE_TYPES:
            matched.append("HIGH_RISK_VENUE")
            score += 25
        elif venue_key in GENERAL_RISK_VENUE_TYPES:
            matched.append("GENERAL_RISK_VENUE")
            score += 10

        mask_key = maskStatus.strip().upper() if isinstance(maskStatus, str) else None
        if mask_key in NO_MASK_VALUES:
            matched.append("NO_MASK")
            score += 20
        elif mask_key in PARTIAL_MASK_VALUES:
            matched.append("PARTIAL_MASK")
            score += 10

        duration_threshold = self._get_number(
            diseaseCode, "EXPOSURE_DURATION_MINUTES", DEFAULT_EXPOSURE_DURATION_MINUTES
        )
        if durationMinutes is not None and durationMinutes >= duration_threshold:
            matched.append("EXPOSURE_DURATION_THRESHOLD_MET")
            score += 15

        score = round(min(100.0, score), 2)
        high = self._get_number(diseaseCode, "RISK_HIGH_THRESHOLD", DEFAULT_HIGH_RISK_THRESHOLD)
        general = self._get_number(diseaseCode, "RISK_GENERAL_THRESHOLD", DEFAULT_GENERAL_RISK_THRESHOLD)
        if not matched or score < general:
            risk_level = "UNKNOWN"
        elif score >= high:
            risk_level = "HIGH"
        else:
            risk_level = "GENERAL"

        return {
            "matchedRules": matched,
            "riskScore": score,
            "riskLevel": risk_level,
        }
