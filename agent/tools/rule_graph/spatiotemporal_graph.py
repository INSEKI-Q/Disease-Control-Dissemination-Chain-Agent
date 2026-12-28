"""时空图构建器（对应报告模块6的内部细分）。

把只读输入数据构建成“人员—场所—时间”图，并提供：
- query_cases：按场所和时间查询病例；
- query_tracks：按人员、场所和时间查询轨迹；
- query_overlap：找同一场所、同一时间段的两人时空交集；
- find_person_paths：内部多跳路径查询（不做最终结论）。

说明：输入模板的 cases 没有 person_code。为了让 query_cases 能按场所/时间
查询，本实现只在 case_no 与 track.person_role=CASE 的 person_code 具有唯一
相同数字后缀时建立联系（例如 C2026001 -> P2026001）。匹配不到时不猜测，
因此场所过滤时不会凭空把该病例关联到某个人。
"""

from datetime import datetime, timedelta, timezone
import logging
import re

from tools.tool_exception import ToolException

logger = logging.getLogger(__name__)
CHINA_TZ = timezone(timedelta(hours=8))

TRACK_OUTPUT_FIELDS = (
    "track_no", "person_code", "person_role", "start_at", "end_at",
    "time_precision", "venue_code", "activity", "mask_status",
    "companions", "evidence_type", "certainty",
)


def _parse_time(value, field_name: str) -> datetime:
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


def _optional_time(value, field_name: str):
    if value is None:
        return None
    return _parse_time(value, field_name)


def _normalise_place(place_id, required=False):
    """文档 placeId 是 long，输入模板 venue_code 是字符串，兼容两者并统一比较。"""
    if place_id is None:
        if required:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：缺少 placeId")
        return None
    if isinstance(place_id, bool) or not isinstance(place_id, (int, str)):
        raise ToolException(ToolException.PARAM_ERROR, "参数错误：placeId 类型错误")
    text = str(place_id).strip()
    if not text:
        if required:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：placeId 不能为空")
        return None
    return text


def _normalise_person_codes(person_codes):
    if person_codes is None:
        return None
    if not isinstance(person_codes, list):
        raise ToolException(ToolException.PARAM_ERROR, "参数错误：personCodes 必须是数组")
    result = set()
    for item in person_codes:
        if not isinstance(item, str) or not item.strip():
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：personCodes 元素必须是非空字符串")
        result.add(item.strip())
    return result or None


def _positive_interval_overlap(start_a, end_a, start_b, end_b):
    """返回两个时间段的正长度交集；没有正长度交集返回 None。"""
    overlap_start = max(start_a, start_b)
    overlap_end = min(end_a, end_b)
    if overlap_start < overlap_end:
        return overlap_start, overlap_end
    return None


class SpatiotemporalGraph:
    """在内存中只读构建人员—场所—时间图。"""

    def __init__(self, input_data: dict, case_person_map: dict | None = None):
        self.cases = {
            row.get("case_no"): row
            for row in (input_data.get("cases") or [])
            if isinstance(row, dict) and row.get("case_no")
        }
        self.tracks = [
            row for row in (input_data.get("tracks") or [])
            if isinstance(row, dict)
        ]
        self.case_person_map = dict(case_person_map) if case_person_map is not None else self._infer_case_person_map()
        self.person_case_map = {}
        for case_no, person_code in self.case_person_map.items():
            self.person_case_map.setdefault(person_code, case_no)

    def _infer_case_person_map(self) -> dict:
        """仅在编号有唯一共同数字后缀时推断 病例 -> 人员。"""
        mapping = {}
        for case_no, case in self.cases.items():
            direct = case.get("person_code")
            if isinstance(direct, str) and direct:
                mapping[case_no] = direct

        case_people = sorted({
            row.get("person_code") for row in self.tracks
            if row.get("person_role") == "CASE"
            and isinstance(row.get("person_code"), str)
            and row.get("person_code")
        })
        if not case_people:
            case_people = sorted({
                row.get("person_code") for row in self.tracks
                if isinstance(row.get("person_code"), str) and row.get("person_code")
            })

        def last_digits(value):
            groups = re.findall(r"\d+", str(value))
            return groups[-1] if groups else None

        for case_no in self.cases:
            if case_no in mapping:
                continue
            suffix = last_digits(case_no)
            if suffix is None:
                continue
            matches = [person for person in case_people if last_digits(person) == suffix]
            if len(matches) == 1:
                mapping[case_no] = matches[0]
        return mapping

    def _filter_tracks(self, place_id=None, start=None, end=None, person_codes=None):
        selected = []
        for row in self.tracks:
            if place_id is not None and str(row.get("venue_code")) != place_id:
                continue
            if person_codes is not None and row.get("person_code") not in person_codes:
                continue
            row_start = _parse_time(row.get("start_at"), "track.start_at")
            row_end = _parse_time(row.get("end_at"), "track.end_at")
            if start is not None and row_end < start:
                continue
            if end is not None and row_start > end:
                continue
            selected.append((row_start, row_end, row))
        selected.sort(key=lambda item: (item[0], item[1], str(item[2].get("track_no", ""))))
        return selected

    def _case_view(self, case):
        view = dict(case)
        person_code = self.case_person_map.get(case.get("case_no"))
        if person_code:
            view["person_code"] = person_code
        return view

    @staticmethod
    def _track_view(row):
        return {field: row.get(field) for field in TRACK_OUTPUT_FIELDS if field in row}

    def query_cases(self, placeId=None, startTime=None, endTime=None) -> dict:
        """按场所/时间查询病例；placeId 为空时按 onset_at 时间过滤。"""
        place = _normalise_place(placeId, required=False)
        start = _optional_time(startTime, "startTime")
        end = _optional_time(endTime, "endTime")
        if start is not None and end is not None and start > end:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：startTime 晚于 endTime")

        matched = list(self.cases.values())
        if place is not None:
            # 场所和时间表示“人在这段时间出现在这个场所”，所以通过 tracks 关联。
            people = {
                row.get("person_code")
                for _, _, row in self._filter_tracks(place, start, end)
                if row.get("person_code")
            }
            matched = [
                case for case in matched
                if self.case_person_map.get(case.get("case_no")) in people
            ]
        elif start is not None or end is not None:
            filtered = []
            for case in matched:
                onset = _optional_time(case.get("onset_at"), "case.onset_at")
                if onset is None:
                    continue
                if start is not None and onset < start:
                    continue
                if end is not None and onset > end:
                    continue
                filtered.append(case)
            matched = filtered

        matched.sort(key=lambda item: str(item.get("case_no", "")))
        return {"cases": [self._case_view(case) for case in matched]}

    def query_tracks(
            self, personCode=None, placeId=None, startTime=None, endTime=None
    ) -> dict:
        """按人员、场所、时间查询轨迹；条件都可空。"""
        if personCode is not None and (not isinstance(personCode, str) or not personCode.strip()):
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：personCode 必须是非空字符串")
        place = _normalise_place(placeId, required=False)
        start = _optional_time(startTime, "startTime")
        end = _optional_time(endTime, "endTime")
        if start is not None and end is not None and start > end:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：startTime 晚于 endTime")
        person_codes = {personCode.strip()} if isinstance(personCode, str) and personCode.strip() else None
        selected = self._filter_tracks(place, start, end, person_codes)
        return {"tracks": [self._track_view(row) for _, _, row in selected]}

    def query_overlap(
            self, placeId, startTime, endTime, personCodes=None
    ) -> dict:
        """找同一场所、同一时间段的两人交集事件。"""
        place = _normalise_place(placeId, required=True)
        start = _parse_time(startTime, "startTime")
        end = _parse_time(endTime, "endTime")
        if start > end:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：startTime 晚于 endTime")
        wanted = _normalise_person_codes(personCodes)
        selected = self._filter_tracks(place, start, end, wanted)

        events = {}
        for first_index in range(len(selected)):
            first_start, first_end, first_track = selected[first_index]
            for second_index in range(first_index + 1, len(selected)):
                second_start, second_end, second_track = selected[second_index]
                if first_track.get("person_code") == second_track.get("person_code"):
                    continue
                overlap = _positive_interval_overlap(
                    first_start, first_end, second_start, second_end
                )
                if overlap is None:
                    continue
                overlap_start, overlap_end = overlap

                # 人员对与证据顺序固定按 person_code 排序，避免 A/B、B/A 两种重复事件。
                if str(first_track.get("person_code")) <= str(second_track.get("person_code")):
                    p1, p2 = first_track.get("person_code"), second_track.get("person_code")
                    e1, e2 = first_track.get("track_no"), second_track.get("track_no")
                else:
                    p1, p2 = second_track.get("person_code"), first_track.get("person_code")
                    e1, e2 = second_track.get("track_no"), first_track.get("track_no")
                event = {
                    "person_codes": [p1, p2],
                    "source_case_no": self.person_case_map.get(p1),
                    "target_case_no": self.person_case_map.get(p2),
                    "venue_code": place,
                    "exposure_start": overlap_start.isoformat(),
                    "exposure_end": overlap_end.isoformat(),
                    "duration_minutes": int((overlap_end - overlap_start).total_seconds() // 60),
                    "evidence_refs": [e1, e2],
                }
                key = (
                    p1, p2, event["exposure_start"], event["exposure_end"],
                    tuple(event["evidence_refs"]),
                )
                events[key] = event

        ordered = sorted(events.values(), key=lambda item: (
            item["exposure_start"], item["exposure_end"], item["person_codes"]
        ))
        return {"overlaps": ordered}

    def _person_adjacency(self) -> dict[str, set[str]]:
        """根据同一场所的重叠轨迹构造人员共现无向图。"""
        adjacency = {}
        venues = sorted({
            str(row.get("venue_code")) for row in self.tracks if row.get("venue_code")
        })
        for venue in venues:
            selected = self._filter_tracks(place_id=venue)
            for first_index in range(len(selected)):
                first_start, first_end, first_track = selected[first_index]
                for second_index in range(first_index + 1, len(selected)):
                    second_start, second_end, second_track = selected[second_index]
                    first_person = first_track.get("person_code")
                    second_person = second_track.get("person_code")
                    if not first_person or not second_person or first_person == second_person:
                        continue
                    if _positive_interval_overlap(first_start, first_end, second_start, second_end) is None:
                        continue
                    adjacency.setdefault(first_person, set()).add(second_person)
                    adjacency.setdefault(second_person, set()).add(first_person)
        return adjacency

    def find_person_paths(
            self, source_person_code: str, target_person_code: str, max_hops: int = 3
    ) -> list[dict]:
        """内部多跳查询：返回共现图上的简单人员路径，不生成传播链结论。"""
        if (
                not isinstance(source_person_code, str) or not source_person_code.strip()
                or not isinstance(target_person_code, str) or not target_person_code.strip()
        ):
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：人员编号不能为空")
        if not isinstance(max_hops, int) or isinstance(max_hops, bool) or max_hops < 1:
            raise ToolException(ToolException.PARAM_ERROR, "参数错误：max_hops 必须是正整数")

        source = source_person_code.strip()
        target = target_person_code.strip()
        adjacency = self._person_adjacency()
        paths = []

        def walk(path):
            if len(path) - 1 > max_hops:
                return
            current = path[-1]
            if current == target:
                paths.append({
                    "person_codes": list(path),
                    "hops": len(path) - 1,
                })
                return
            for neighbour in sorted(adjacency.get(current, set())):
                if neighbour not in path:
                    walk(path + [neighbour])

        walk([source])
        return paths
