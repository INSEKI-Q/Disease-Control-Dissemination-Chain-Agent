"""第 3 块：工具定义（Agent 的手脚）。

工具只能读取 input_data，不写数据库，也不修改输入。
模型会按 prompts.py 的说明要求调用它们；agent.py 执行后把结果放回消息。
"""

from datetime import datetime


def _as_text(value) -> str:
    """工具参数容错：None 当空字符串。"""
    return "" if value is None else str(value).strip()


def _parse_time(value):
    """把 ISO 8601 时间字符串转成 datetime；不合法则返回 None。"""
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def build_tools(input_data: dict) -> dict:
    """根据当前输入数据生成一组工具函数，返回 {工具名: 函数} 字典。

    每次运行都生成新工具，这样工具读到的就是这一次任务的数据，
    不需要用全局变量保存输入。
    """
    cases = input_data.get("cases") or []
    tracks = input_data.get("tracks") or []
    contacts = input_data.get("contacts") or []
    lab_results = input_data.get("lab_results") or []
    epi_records = input_data.get("epi_records") or []

    def query_cases(keyword=""):
        """按关键词查病例；匹配 case_no、case_type、current_status、clinical_severity。

        例：query_cases("C2026001") 或 query_cases("CONFIRMED")。
        """
        keyword = _as_text(keyword).lower()
        if not keyword:
            return cases
        fields = ("case_no", "case_type", "current_status", "clinical_severity")
        return [
            case for case in cases
            if any(keyword in _as_text(case.get(field)).lower() for field in fields)
        ]

    def query_tracks(person_code="", venue_code=""):
        """按人员编号和/或场所编号查轨迹；两个参数都可为空。"""
        person_code = _as_text(person_code)
        venue_code = _as_text(venue_code)
        result = []
        for track in tracks:
            if person_code and track.get("person_code") != person_code:
                continue
            if venue_code and track.get("venue_code") != venue_code:
                continue
            result.append(track)
        return result

    def find_cooccurrence(venue_code):
        """查某个场所同时空接触：返回该场所轨迹，以及不同人员之间的时间重叠。

        只按轨迹的 start_at/end_at 判断时间重叠，不做其他业务规则推理。
        """
        venue_code = _as_text(venue_code)
        if not venue_code:
            raise ValueError("find_cooccurrence 需要 venue_code")

        venue_tracks = query_tracks(venue_code=venue_code)
        parsed = []
        for track in venue_tracks:
            start = _parse_time(track.get("start_at"))
            end = _parse_time(track.get("end_at"))
            if start is not None and end is not None and start <= end:
                parsed.append((start, end, track))

        overlaps = []
        # 两两比较同一场所的轨迹，找出不同人员且有重叠的时段。
        for i in range(len(parsed)):
            for j in range(i + 1, len(parsed)):
                start_a, end_a, track_a = parsed[i]
                start_b, end_b, track_b = parsed[j]
                person_a = track_a.get("person_code")
                person_b = track_b.get("person_code")
                if not person_a or not person_b or person_a == person_b:
                    continue
                overlap_start = max(start_a, start_b)
                overlap_end = min(end_a, end_b)
                if overlap_start <= overlap_end:
                    overlaps.append({
                        "person_a": person_a,
                        "person_b": person_b,
                        "track_a": track_a.get("track_no"),
                        "track_b": track_b.get("track_no"),
                        "start_at": overlap_start.isoformat(),
                        "end_at": overlap_end.isoformat(),
                    })
        return {
            "venue_code": venue_code,
            "tracks": venue_tracks,
            "overlaps": overlaps,
        }

    def query_contacts(case_no=""):
        """按病例编号查密切接触记录；留空则返回全部。"""
        case_no = _as_text(case_no)
        if not case_no:
            return contacts
        return [item for item in contacts if item.get("case_no") == case_no]

    def query_epi_records(case_no=""):
        """按病例编号查流调笔录段落；留空则返回全部。"""
        case_no = _as_text(case_no)
        if not case_no:
            return epi_records
        return [item for item in epi_records if item.get("case_no") == case_no]

    def query_lab_results(person_code=""):
        """按人员编号查采样检测结果；留空则返回全部。"""
        person_code = _as_text(person_code)
        if not person_code:
            return lab_results
        return [item for item in lab_results if item.get("person_code") == person_code]

    return {
        "query_cases": query_cases,
        "query_tracks": query_tracks,
        "find_cooccurrence": find_cooccurrence,
        "query_contacts": query_contacts,
        "query_epi_records": query_epi_records,
        "query_lab_results": query_lab_results,
    }
