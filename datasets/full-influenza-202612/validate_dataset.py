# -*- coding: utf-8 -*-
"""Validate the synthetic dataset against Agent input schema and expected links."""
from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

DS = Path(__file__).resolve().parent
REPO = DS.parents[1]
sys.path.insert(0, str(REPO / "agent"))

from input.load import load_input  # noqa: E402
from validation import preprocess_input  # noqa: E402
from tools.rule_graph.spatiotemporal_graph import SpatiotemporalGraph  # noqa: E402

DATA = json.loads((DS / "agent-input.json").read_text(encoding="utf-8"))
EXPECTED = json.loads((DS / "expected_links.json").read_text(encoding="utf-8"))
loaded = load_input(DS / "agent-input.json")
prepared = preprocess_input(DATA)
GRAPH = SpatiotemporalGraph(DATA)
CASES = {c["case_no"]: c for c in DATA["cases"]}
PERSONS = {p["person_code"] for p in DATA["persons"]}
VENUES = {v["venue_code"] for v in DATA["venues"]}
CASE_TRACKS = {c: [] for c in CASES}
for track in DATA["tracks"]:
    mapped = GRAPH.person_case_map.get(track["person_code"])
    if mapped in CASE_TRACKS:
        CASE_TRACKS[mapped].append(track)


def overlaps(a: str, b: str):
    result = []
    for ta in CASE_TRACKS[a]:
        for tb in CASE_TRACKS[b]:
            if ta["venue_code"] != tb["venue_code"]:
                continue
            start = max(datetime.fromisoformat(ta["start_at"]), datetime.fromisoformat(tb["start_at"]))
            end = min(datetime.fromisoformat(ta["end_at"]), datetime.fromisoformat(tb["end_at"]))
            if start < end:
                result.append((start, end, ta["venue_code"], int((end - start).total_seconds() // 60)))
    return result


raw_pairs = {}
for i, a in enumerate(sorted(CASES)):
    for b in sorted(CASES)[i + 1:]:
        if overlaps(a, b):
            raw_pairs[(a, b)] = overlaps(a, b)
expected_pairs = {(x["source_case_no"], x["target_case_no"]) for x in EXPECTED["links"]}
checks = []
for link in EXPECTED["links"]:
    src, tgt, venue = link["source_case_no"], link["target_case_no"], link["venue_code"]
    start = datetime.fromisoformat(link["exposure_start"])
    end = datetime.fromisoformat(link["exposure_end"])
    src_onset = datetime.fromisoformat(CASES[src]["onset_at"])
    tgt_onset = datetime.fromisoformat(CASES[tgt]["onset_at"])
    checks.append({
        "link": f"{src}->{tgt}",
        "incubation": start + timedelta(days=2) <= tgt_onset <= end + timedelta(days=14),
        "infectious": start <= src_onset + timedelta(days=7) and end >= src_onset - timedelta(days=2),
        "contact": any(c["case_no"] == src and c["person_code"] == GRAPH.case_person_map[tgt] and c["venue_code"] == venue for c in DATA["contacts"]),
        "overlap": any(ov[2] == venue and ov[0] <= start and ov[1] >= end for ov in overlaps(src, tgt)),
    })

reference_errors = []
for track in DATA["tracks"]:
    if track["person_code"] not in PERSONS or track["venue_code"] not in VENUES or datetime.fromisoformat(track["start_at"]) >= datetime.fromisoformat(track["end_at"]):
        reference_errors.append("track " + track["track_no"])
for contact in DATA["contacts"]:
    if contact["case_no"] not in CASES or contact["person_code"] not in PERSONS or contact["venue_code"] not in VENUES or datetime.fromisoformat(contact["exposure_start"]) >= datetime.fromisoformat(contact["exposure_end"]):
        reference_errors.append("contact " + contact["contact_no"])
for lab in DATA["lab_results"]:
    if lab["person_code"] not in PERSONS or lab["venue_code"] not in VENUES:
        reference_errors.append("lab " + lab["sample_no"])
for epi in DATA["epi_records"]:
    if epi["case_no"] not in CASES:
        reference_errors.append("epi " + str(epi["paragraph_no"]))

peer_pairs = [f"{a}->{b}" for (a, b) in raw_pairs if (a, b) not in expected_pairs]
report = {
    "task_no": DATA["task_no"],
    "schema_loaded": bool(loaded),
    "preprocess_completeness": prepared["completenessScore"],
    "preprocess_passed": prepared["completenessReport"]["passed"],
    "preprocess_threshold": prepared["completenessReport"]["threshold"],
    "counts": {
        "persons": len(DATA["persons"]),
        "cases": len(DATA["cases"]),
        "venues": len(DATA["venues"]),
        "tracks": len(DATA["tracks"]),
        "contacts": len(DATA["contacts"]),
        "lab_results": len(DATA["lab_results"]),
        "epi_paragraphs": len(DATA["epi_records"]),
    },
    "cases": sorted(CASES),
    "lab_summary": {result: sum(1 for x in DATA["lab_results"] if x["result"] == result) for result in sorted({x["result"] for x in DATA["lab_results"]})},
    "raw_case_case_overlap_pairs": len(raw_pairs),
    "expected_links": len(EXPECTED["links"]),
    "peer_overlap_pairs": len(peer_pairs),
    "peer_pairs": peer_pairs,
    "expected_all_ok": all(all(item[key] for key in ("incubation", "infectious", "contact", "overlap")) for item in checks),
    "expected_checks": checks,
    "unlinked_cases": EXPECTED.get("unlinked_cases", []),
    "C015_case_overlaps": [f"{a}->{b}" for (a, b) in raw_pairs if "C20260415" in (a, b)],
    "cases_without_positive": [c for c in CASES if not any(l["person_code"] == GRAPH.case_person_map[c] and l["result"] == "POSITIVE" for l in DATA["lab_results"])],
    "reference_errors": reference_errors,
}
(DS / "validation_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({k: report[k] for k in ("counts", "preprocess_completeness", "preprocess_passed", "raw_case_case_overlap_pairs", "expected_links", "peer_overlap_pairs", "expected_all_ok", "unlinked_cases", "C015_case_overlaps", "reference_errors")}, ensure_ascii=False, indent=2))
