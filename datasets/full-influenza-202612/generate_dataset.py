# -*- coding: utf-8 -*-
r"""Generate a synthetic, internally consistent 7-file influenza dataset.

Run with the bundled Python (has python-docx, openpyxl, pypdf):
C:\Users\HUAWEI\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe
"""
from __future__ import annotations

import csv
import json
from datetime import datetime
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.shared import Cm, Pt
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment

OUT = Path(r"C:\Users\HUAWEI\Desktop\疾控传播链项目代码\datasets\full-influenza-202612")
OUT.mkdir(parents=True, exist_ok=True)
TMP = Path(r"C:\Users\HUAWEI\Documents\deepseek-harness\default-workspace\tmp")
TMP.mkdir(parents=True, exist_ok=True)

DISEASE = "INFLUENZA"
TASK_NO = "T20261230-FLU-001"
BATCH_ID = "IB-20261230-FLU-001"
START = "2026-12-01T00:00:00+08:00"
END = "2026-12-31T23:59:59+08:00"

PERSON_HEADERS = ["person_code", "sex", "age", "occupation", "region_code"]
CASE_HEADERS = ["case_no", "case_type", "clinical_severity", "onset_at", "diagnosis_at", "isolation_start_at", "current_status"]
VENUE_HEADERS = ["venue_code", "venue_name", "venue_type", "address", "indoor_outdoor", "area_sqm", "ventilation"]
TRACK_HEADERS = ["track_no", "person_code", "person_role", "start_at", "end_at", "time_precision", "venue_code", "activity", "mask_status", "companions", "evidence_type", "certainty"]
CONTACT_HEADERS = ["contact_no", "case_no", "person_code", "relation", "exposure_start", "exposure_end", "venue_code", "contact_mode", "duration_minutes", "mask_status"]
LAB_HEADERS = ["sample_no", "person_code", "venue_code", "sample_type", "sample_time", "result", "ct_value"]
EPI_HEADERS = ["case_no", "record_type", "interview_at", "paragraph_no", "text"]

persons = []
# 16 cases: P20260401-P20260416
case_person = {
    "C20260401": ("P20260401", "M", 9, "学生", "330102"),
    "C20260402": ("P20260402", "F", 10, "学生", "330102"),
    "C20260403": ("P20260403", "M", 9, "学生", "330102"),
    "C20260404": ("P20260404", "F", 11, "学生", "330102"),
    "C20260405": ("P20260405", "M", 10, "学生", "330102"),
    "C20260406": ("P20260406", "F", 10, "学生", "330102"),
    "C20260407": ("P20260407", "F", 38, "公司职员", "330102"),
    "C20260408": ("P20260408", "M", 6, "幼托儿童", "330102"),
    "C20260409": ("P20260409", "M", 41, "公司职员", "330102"),
    "C20260410": ("P20260410", "F", 12, "学生", "330102"),
    "C20260411": ("P20260411", "F", 40, "公司职员", "330102"),
    "C20260412": ("P20260412", "M", 68, "退休人员", "330102"),
    "C20260413": ("P20260413", "F", 65, "退休人员", "330102"),
    "C20260414": ("P20260414", "M", 13, "学生", "330102"),
    "C20260415": ("P20260415", "F", 10, "学生", "330102"),
    "C20260416": ("P20260416", "F", 34, "教师", "330102"),
}
non_case_people = [
    ("P20260417", "M", 10, "学生"), ("P20260418", "F", 10, "学生"),
    ("P20260419", "M", 11, "学生"), ("P20260420", "F", 9, "学生"),
    ("P20260421", "M", 12, "学生"), ("P20260422", "F", 9, "学生"),
    ("P20260423", "M", 10, "学生"), ("P20260424", "F", 10, "学生"),
    ("P20260425", "F", 58, "退休人员"), ("P20260426", "M", 62, "退休人员"),
    ("P20260427", "F", 55, "退休人员"), ("P20260428", "M", 66, "退休人员"),
    ("P20260429", "F", 60, "家务"), ("P20260430", "F", 57, "退休人员"),
    ("P20260431", "M", 12, "学生"), ("P20260432", "F", 13, "学生"),
    ("P20260433", "M", 11, "学生"), ("P20260434", "F", 14, "学生"),
    ("P20260435", "M", 12, "学生"), ("P20260436", "F", 13, "学生"),
    ("P20260437", "M", 40, "公司职员"), ("P20260438", "F", 38, "公司职员"),
    ("P20260439", "M", 62, "退休人员"), ("P20260440", "F", 60, "退休人员"),
]
for code, sex, age, occupation, region in case_person.values():
    persons.append([code, sex, age, occupation, region])
for code, sex, age, occupation in non_case_people:
    persons.append([code, sex, age, occupation, "330102"])

casess = [
    ["C20260401", "CONFIRMED", "MODERATE", "2026-12-10T08:00:00+08:00", "2026-12-11T09:00:00+08:00", "2026-12-11T10:00:00+08:00", "ISOLATED"],
    ["C20260402", "CONFIRMED", "MILD", "2026-12-12T08:00:00+08:00", "2026-12-12T14:00:00+08:00", "2026-12-12T15:00:00+08:00", "ISOLATED"],
    ["C20260403", "CONFIRMED", "MILD", "2026-12-12T14:00:00+08:00", "2026-12-13T09:00:00+08:00", "2026-12-13T10:00:00+08:00", "ISOLATED"],
    ["C20260404", "CONFIRMED", "MILD", "2026-12-13T09:00:00+08:00", "2026-12-13T15:00:00+08:00", "2026-12-13T16:00:00+08:00", "ISOLATED"],
    ["C20260405", "CONFIRMED", "MILD", "2026-12-13T16:00:00+08:00", "2026-12-14T09:00:00+08:00", "2026-12-14T10:00:00+08:00", "ISOLATED"],
    ["C20260406", "CONFIRMED", "MILD", "2026-12-13T18:00:00+08:00", "2026-12-14T10:00:00+08:00", "2026-12-14T11:00:00+08:00", "ISOLATED"],
    ["C20260407", "CONFIRMED", "MILD", "2026-12-14T10:00:00+08:00", "2026-12-14T16:00:00+08:00", "2026-12-14T17:00:00+08:00", "ISOLATED"],
    ["C20260408", "CONFIRMED", "MILD", "2026-12-15T08:00:00+08:00", "2026-12-15T14:00:00+08:00", "2026-12-15T15:00:00+08:00", "ISOLATED"],
    ["C20260409", "CONFIRMED", "MODERATE", "2026-12-15T18:00:00+08:00", "2026-12-16T09:00:00+08:00", "2026-12-16T10:00:00+08:00", "ISOLATED"],
    ["C20260410", "CONFIRMED", "MILD", "2026-12-15T09:00:00+08:00", "2026-12-15T15:00:00+08:00", "2026-12-15T16:00:00+08:00", "ISOLATED"],
    ["C20260411", "CONFIRMED", "MILD", "2026-12-17T10:00:00+08:00", "2026-12-17T16:00:00+08:00", "2026-12-17T17:00:00+08:00", "ISOLATED"],
    ["C20260412", "CONFIRMED", "MODERATE", "2026-12-12T18:00:00+08:00", "2026-12-13T10:00:00+08:00", "2026-12-13T11:00:00+08:00", "ISOLATED"],
    ["C20260413", "CONFIRMED", "MILD", "2026-12-14T09:00:00+08:00", "2026-12-14T16:00:00+08:00", "2026-12-14T17:00:00+08:00", "ISOLATED"],
    ["C20260414", "CONFIRMED", "MILD", "2026-12-17T15:00:00+08:00", "2026-12-18T09:00:00+08:00", "2026-12-18T10:00:00+08:00", "ISOLATED"],
    ["C20260415", "CONFIRMED", "MILD", "2026-12-09T08:00:00+08:00", "2026-12-09T15:00:00+08:00", "2026-12-09T16:00:00+08:00", "ISOLATED"],
    ["C20260416", "CONFIRMED", "MILD", "2026-12-12T12:00:00+08:00", "2026-12-13T08:00:00+08:00", "2026-12-13T09:00:00+08:00", "ISOLATED"],
]

venues = [
    ["V001", "家庭住所（指示病例家庭）", "RESIDENCE", "杭州市上城区湖滨街道某小区3幢", "INDOOR", 92, "GOOD"],
    ["V002", "家庭住所（C002家庭）", "RESIDENCE", "杭州市上城区小营街道某小区5幢", "INDOOR", 88, "GOOD"],
    ["V003", "清波街道社区活动中心", "COMMUNITY", "杭州市上城区清波街道光复路24号", "INDOOR", 220, "POOR"],
    ["V004", "校外托管机构小教室", "CLOSED_SPACE", "杭州市上城区解放路某托管点", "INDOOR", 45, "POOR"],
    ["V005", "学校合唱排练厅", "SCHOOL", "杭州市上城区某小学综合楼3层", "INDOOR", 180, "MIXED"],
    ["V006", "家庭住所（C003家庭）", "RESIDENCE", "杭州市上城区小营街道某小区8幢", "INDOOR", 85, "GOOD"],
    ["V007", "家庭住所（C004家庭）", "RESIDENCE", "杭州市上城区望江街道某小区2幢", "INDOOR", 90, "GOOD"],
    ["V008", "家庭住所（C010家庭）", "RESIDENCE", "杭州市上城区湖滨街道某小区6幢", "INDOOR", 95, "GOOD"],
    ["V009", "学校食堂", "RESTAURANT", "杭州市上城区某小学食堂", "INDOOR", 300, "MIXED"],
    ["V010", "社区卫生服务中心采样点", "HOSPITAL", "杭州市上城区湖滨街道社区卫生服务中心", "INDOOR", 120, "GOOD"],
]

tracks = []
contact_rows = []
labs = []


def add_track(person, role, start, end, venue, activity, mask="NO", companions=None, certainty="CERTAIN"):
    tracks.append([
        f"TRK-202612-{len(tracks) + 1:03d}", person, role, start, end, "MINUTE", venue,
        activity, mask, ";".join(companions or []), "TRACK", certainty,
    ])


def add_contact(case_no, person_code, relation, start, end, venue, mode, duration, mask="NO"):
    contact_rows.append([
        f"CT-202612-{len(contact_rows) + 1:03d}", case_no, person_code, relation,
        start, end, venue, mode, duration, mask,
    ])


def add_lab(person, sample_type, sample_time, result, ct=None):
    labs.append([
        f"LAB-202612-{len(labs) + 1:03d}", person, "V010", sample_type,
        sample_time, result, ct,
    ])


# --- Index case and school/community exposure tracks ---
add_track("P20260401", "CASE", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", "NO",
          ["P20260402", "P20260403", "P20260404", "P20260405", "P20260406", "P20260416", "P20260417", "P20260418", "P20260419", "P20260420", "P20260421", "P20260422"])
add_track("P20260401", "CASE", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "参加社区合唱交流", "NO",
          ["P20260412", "P20260425", "P20260426", "P20260427"])
add_track("P20260401", "CASE", "2026-12-10T08:00:00+08:00", "2026-12-10T17:00:00+08:00", "V001", "居家休息，18时出现发热", "—", [])
add_track("P20260401", "CASE", "2026-12-11T09:00:00+08:00", "2026-12-11T10:00:00+08:00", "V010", "咽拭子采样", "YES", [])

# C002 (P002) school + household
add_track("P20260402", "CASE", "2026-12-08T15:45:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", "NO", ["P20260401", "P20260416"])
add_track("P20260402", "CASE", "2026-12-12T08:00:00+08:00", "2026-12-12T14:00:00+08:00", "V002", "居家休息，母亲P007照护", "NO", ["P20260407"])
add_track("P20260402", "CASE", "2026-12-12T14:30:00+08:00", "2026-12-12T15:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C003
add_track("P20260403", "CASE", "2026-12-08T15:30:00+08:00", "2026-12-08T17:00:00+08:00", "V005", "参加学校合唱排练", "NO", ["P20260401", "P20260416"])
add_track("P20260403", "CASE", "2026-12-11T18:00:00+08:00", "2026-12-12T08:00:00+08:00", "V006", "居家，与弟弟P008同住一室", "NO", ["P20260408"])
add_track("P20260403", "CASE", "2026-12-12T14:00:00+08:00", "2026-12-13T08:00:00+08:00", "V006", "居家休息，与弟弟P008接触", "NO", ["P20260408"])
add_track("P20260403", "CASE", "2026-12-13T09:00:00+08:00", "2026-12-13T10:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C004
add_track("P20260404", "CASE", "2026-12-08T16:00:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", "NO", ["P20260401", "P20260416"])
add_track("P20260404", "CASE", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "校外托管小教室自习", "NO", ["P20260410", "P20260431", "P20260432", "P20260433"])
add_track("P20260404", "CASE", "2026-12-12T18:00:00+08:00", "2026-12-13T08:00:00+08:00", "V007", "居家，与父亲P009同住", "NO", ["P20260409"])
add_track("P20260404", "CASE", "2026-12-13T09:00:00+08:00", "2026-12-13T15:00:00+08:00", "V007", "居家休息，与父亲P009接触", "NO", ["P20260409"])
add_track("P20260404", "CASE", "2026-12-13T15:30:00+08:00", "2026-12-13T16:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C005/C006
add_track("P20260405", "CASE", "2026-12-08T15:30:00+08:00", "2026-12-08T17:15:00+08:00", "V005", "参加学校合唱排练", "NO", ["P20260401", "P20260416"])
add_track("P20260405", "CASE", "2026-12-14T09:00:00+08:00", "2026-12-14T10:00:00+08:00", "V010", "咽拭子采样", "YES", [])
add_track("P20260406", "CASE", "2026-12-08T15:45:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", "NO", ["P20260401", "P20260416"])
add_track("P20260406", "CASE", "2026-12-14T10:00:00+08:00", "2026-12-14T11:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C007
add_track("P20260407", "CASE", "2026-12-12T08:00:00+08:00", "2026-12-12T12:00:00+08:00", "V002", "照顾女儿C002", "NO", ["P20260402"])
add_track("P20260407", "CASE", "2026-12-14T08:00:00+08:00", "2026-12-14T12:00:00+08:00", "V002", "与P037同住居家", "NO", ["P20260437"])
add_track("P20260407", "CASE", "2026-12-14T16:00:00+08:00", "2026-12-14T17:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C008
add_track("P20260408", "CASE", "2026-12-11T18:00:00+08:00", "2026-12-12T08:00:00+08:00", "V006", "与姐姐C003同住一室", "NO", ["P20260403"])
add_track("P20260408", "CASE", "2026-12-15T14:00:00+08:00", "2026-12-15T15:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C009
add_track("P20260409", "CASE", "2026-12-12T18:00:00+08:00", "2026-12-13T08:00:00+08:00", "V007", "与女儿C004同住", "NO", ["P20260404"])
add_track("P20260409", "CASE", "2026-12-16T09:00:00+08:00", "2026-12-16T10:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C010
add_track("P20260410", "CASE", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "校外托管小教室自习", "NO", ["P20260404", "P20260431", "P20260432", "P20260433"])
add_track("P20260410", "CASE", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "校外托管小教室自习", "NO", ["P20260414", "P20260434", "P20260435", "P20260436"])
add_track("P20260410", "CASE", "2026-12-15T10:00:00+08:00", "2026-12-16T10:00:00+08:00", "V008", "居家，母亲P011照护", "NO", ["P20260411"])
add_track("P20260410", "CASE", "2026-12-15T15:30:00+08:00", "2026-12-15T16:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C011
add_track("P20260411", "CASE", "2026-12-15T10:00:00+08:00", "2026-12-16T10:00:00+08:00", "V008", "照顾女儿C010", "NO", ["P20260410"])
add_track("P20260411", "CASE", "2026-12-16T10:00:00+08:00", "2026-12-16T12:00:00+08:00", "V008", "与P038同住接触", "NO", ["P20260438"])
add_track("P20260411", "CASE", "2026-12-17T16:00:00+08:00", "2026-12-17T17:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C012
add_track("P20260412", "CASE", "2026-12-09T14:30:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "参加社区合唱交流", "NO", ["P20260401", "P20260425", "P20260426", "P20260427"])
add_track("P20260412", "CASE", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", "NO", ["P20260413", "P20260428", "P20260429", "P20260430"])
add_track("P20260412", "CASE", "2026-12-13T10:30:00+08:00", "2026-12-13T11:30:00+08:00", "V010", "咽拭子采样", "YES", [])
# C013
add_track("P20260413", "CASE", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", "NO", ["P20260412", "P20260428", "P20260429", "P20260430"])
add_track("P20260413", "CASE", "2026-12-13T09:00:00+08:00", "2026-12-13T11:00:00+08:00", "V003", "与P039、P040同场活动", "NO", ["P20260439", "P20260440"])
add_track("P20260413", "CASE", "2026-12-14T17:15:00+08:00", "2026-12-14T18:15:00+08:00", "V010", "咽拭子采样", "YES", [])
# C014
add_track("P20260414", "CASE", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "校外托管小教室自习", "NO", ["P20260410", "P20260434", "P20260435", "P20260436"])
add_track("P20260414", "CASE", "2026-12-18T09:00:00+08:00", "2026-12-18T10:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C015 (unlinked case)
add_track("P20260415", "CASE", "2026-12-07T15:30:00+08:00", "2026-12-07T17:00:00+08:00", "V005", "到合唱排练厅取物，未参加排练", "NO", ["P20260423", "P20260424"])
add_track("P20260415", "CASE", "2026-12-09T08:00:00+08:00", "2026-12-09T15:00:00+08:00", "V005", "在校但未参加排练（发热请假）", "YES", [])
add_track("P20260415", "CASE", "2026-12-09T15:30:00+08:00", "2026-12-09T16:00:00+08:00", "V010", "咽拭子采样", "YES", [])
# C016 teacher
add_track("P20260416", "CASE", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "组织学校合唱排练", "NO", ["P20260401", "P20260417", "P20260418", "P20260419", "P20260420", "P20260421", "P20260422"])
add_track("P20260416", "CASE", "2026-12-13T08:00:00+08:00", "2026-12-13T09:00:00+08:00", "V010", "咽拭子采样", "YES", [])

# Non-case tracks
for code, start, end, venue, activity, companions in [
    ("P20260417", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", ["P20260401", "P20260416"]),
    ("P20260418", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", ["P20260401", "P20260416"]),
    ("P20260419", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", ["P20260401", "P20260416"]),
    ("P20260420", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", ["P20260401", "P20260416"]),
    ("P20260421", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", ["P20260401", "P20260416"]),
    ("P20260422", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "参加学校合唱排练", ["P20260401", "P20260416"]),
    ("P20260423", "2026-12-07T15:30:00+08:00", "2026-12-07T17:00:00+08:00", "V005", "与P015短暂同场取物", ["P20260415", "P20260424"]),
    ("P20260424", "2026-12-07T15:30:00+08:00", "2026-12-07T17:00:00+08:00", "V005", "与P015短暂同场取物", ["P20260415", "P20260423"]),
    ("P20260425", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流", ["P20260401", "P20260412"]),
    ("P20260426", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流", ["P20260401", "P20260412"]),
    ("P20260427", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流", ["P20260401", "P20260412"]),
    ("P20260428", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", ["P20260412", "P20260413"]),
    ("P20260429", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", ["P20260412", "P20260413"]),
    ("P20260430", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", ["P20260412", "P20260413"]),
    ("P20260431", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "校外托管小教室自习", ["P20260404", "P20260410"]),
    ("P20260432", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "校外托管小教室自习", ["P20260404", "P20260410"]),
    ("P20260433", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "校外托管小教室自习", ["P20260404", "P20260410"]),
    ("P20260434", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "校外托管小教室自习", ["P20260410", "P20260414"]),
    ("P20260435", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "校外托管小教室自习", ["P20260410", "P20260414"]),
    ("P20260436", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "校外托管小教室自习", ["P20260410", "P20260414"]),
    ("P20260437", "2026-12-14T08:00:00+08:00", "2026-12-14T12:00:00+08:00", "V002", "与P007同住接触", ["P20260407"]),
    ("P20260438", "2026-12-16T10:00:00+08:00", "2026-12-16T12:00:00+08:00", "V008", "与P011同住接触", ["P20260411"]),
    ("P20260439", "2026-12-13T09:00:00+08:00", "2026-12-13T11:00:00+08:00", "V003", "社区活动", ["P20260413", "P20260440"]),
    ("P20260440", "2026-12-13T09:00:00+08:00", "2026-12-13T11:00:00+08:00", "V003", "社区活动", ["P20260413", "P20260439"]),
]:
    add_track(code, "CONTACT", start, end, venue, activity, "NO", companions)

# --- Contacts: case -> exposed person, aligned with overlapping tracks ---
for target, relation, start, end, venue, mode, duration in [
    ("P20260402", "同班同学/合唱队员", "2026-12-08T15:45:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 105),
    ("P20260403", "同班同学/合唱队员", "2026-12-08T15:30:00+08:00", "2026-12-08T17:00:00+08:00", "V005", "合唱排练同处一室", 90),
    ("P20260404", "同班同学/合唱队员", "2026-12-08T16:00:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 90),
    ("P20260405", "同班同学/合唱队员", "2026-12-08T15:30:00+08:00", "2026-12-08T17:15:00+08:00", "V005", "合唱排练同处一室", 105),
    ("P20260406", "同班同学/合唱队员", "2026-12-08T15:45:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 105),
    ("P20260416", "教师", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 120),
    ("P20260417", "合唱队员", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 120),
    ("P20260418", "合唱队员", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 120),
    ("P20260419", "合唱队员", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 120),
    ("P20260420", "合唱队员", "2026-12-08T15:30:00+08:00", "2026-12-08T17:30:00+08:00", "V005", "合唱排练同处一室", 120),
    ("P20260412", "社区合唱成员", "2026-12-09T14:30:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流同室", 90),
    ("P20260425", "社区合唱成员", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流同室", 120),
    ("P20260426", "社区合唱成员", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流同室", 120),
    ("P20260427", "社区合唱成员", "2026-12-09T14:00:00+08:00", "2026-12-09T16:00:00+08:00", "V003", "社区合唱交流同室", 120),
]:
    add_contact("C20260401", target, relation, start, end, venue, mode, duration)
for target, relation, start, end, venue, mode, duration in [
    ("P20260410", "同班/托管同学", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260431", "托管同学", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260432", "托管同学", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260433", "托管同学", "2026-12-11T18:30:00+08:00", "2026-12-11T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260409", "父亲", "2026-12-12T18:00:00+08:00", "2026-12-13T08:00:00+08:00", "V007", "共同居住", 840),
]:
    add_contact("C20260404", target, relation, start, end, venue, mode, duration)
for target, relation, start, end, venue, mode, duration in [
    ("P20260407", "母亲", "2026-12-12T08:00:00+08:00", "2026-12-12T12:00:00+08:00", "V002", "共同居住", 240),
]:
    add_contact("C20260402", target, relation, start, end, venue, mode, duration)
for target, relation, start, end, venue, mode, duration in [
    ("P20260408", "弟弟", "2026-12-11T18:00:00+08:00", "2026-12-12T08:00:00+08:00", "V006", "共同居住", 840),
]:
    add_contact("C20260403", target, relation, start, end, venue, mode, duration)
for target, relation, start, end, venue, mode, duration in [
    ("P20260411", "母亲", "2026-12-15T10:00:00+08:00", "2026-12-15T20:00:00+08:00", "V008", "共同居住", 600),
    ("P20260414", "托管同学", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260434", "托管同学", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260435", "托管同学", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "同室托管", 90),
    ("P20260436", "托管同学", "2026-12-14T18:30:00+08:00", "2026-12-14T20:00:00+08:00", "V004", "同室托管", 90),
]:
    add_contact("C20260410", target, relation, start, end, venue, mode, duration)
for target, relation, start, end, venue, mode, duration in [
    ("P20260413", "社区合唱成员/朋友", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", 120),
    ("P20260428", "社区合唱成员", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", 120),
    ("P20260429", "社区合唱成员", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", 120),
    ("P20260430", "社区合唱成员", "2026-12-11T09:00:00+08:00", "2026-12-11T11:00:00+08:00", "V003", "社区合唱练习", 120),
]:
    add_contact("C20260412", target, relation, start, end, venue, mode, duration)
for case_no, target, relation, start, end, venue, mode, duration in [
    ("C20260407", "P20260437", "配偶", "2026-12-14T08:00:00+08:00", "2026-12-14T12:00:00+08:00", "V002", "共同居住", 240),
    ("C20260411", "P20260438", "配偶", "2026-12-16T10:00:00+08:00", "2026-12-16T12:00:00+08:00", "V008", "共同居住", 120),
    ("C20260413", "P20260439", "社区朋友", "2026-12-13T09:00:00+08:00", "2026-12-13T11:00:00+08:00", "V003", "社区活动", 120),
    ("C20260413", "P20260440", "社区朋友", "2026-12-13T09:00:00+08:00", "2026-12-13T11:00:00+08:00", "V003", "社区活动", 120),
    ("C20260415", "P20260423", "同班同学", "2026-12-07T15:30:00+08:00", "2026-12-07T17:00:00+08:00", "V005", "短暂同场取物", 90),
    ("C20260415", "P20260424", "同班同学", "2026-12-07T15:30:00+08:00", "2026-12-07T17:00:00+08:00", "V005", "短暂同场取物", 90),
]:
    add_contact(case_no, target, relation, start, end, venue, mode, duration)

# --- Laboratory results ---
case_specs = [
    ("P20260401", "2026-12-11T09:30:00+08:00", "POSITIVE", 24.5),
    ("P20260402", "2026-12-12T14:30:00+08:00", "POSITIVE", 27.2),
    ("P20260403", "2026-12-13T09:30:00+08:00", "POSITIVE", 30.1),
    ("P20260404", "2026-12-13T15:30:00+08:00", "POSITIVE", 25.8),
    ("P20260405", "2026-12-14T09:30:00+08:00", "POSITIVE", 29.5),
    ("P20260406", "2026-12-14T10:30:00+08:00", "POSITIVE", 31.0),
    ("P20260407", "2026-12-14T16:30:00+08:00", "POSITIVE", 33.2),
    ("P20260408", "2026-12-15T14:30:00+08:00", "POSITIVE", 28.7),
    ("P20260409", "2026-12-16T09:30:00+08:00", "POSITIVE", 26.4),
    ("P20260410", "2026-12-15T15:30:00+08:00", "POSITIVE", 27.9),
    ("P20260411", "2026-12-17T16:30:00+08:00", "POSITIVE", 30.8),
    ("P20260412", "2026-12-13T10:45:00+08:00", "POSITIVE", 25.2),
    ("P20260413", "2026-12-14T17:30:00+08:00", "POSITIVE", 32.0),
    ("P20260414", "2026-12-18T09:30:00+08:00", "POSITIVE", 29.1),
    ("P20260415", "2026-12-09T15:30:00+08:00", "POSITIVE", 23.8),
    ("P20260416", "2026-12-13T08:30:00+08:00", "POSITIVE", 28.0),
]
add_lab("P20260401", "THROAT_SWAB", "2026-12-10T21:00:00+08:00", "NEGATIVE", None)
for person, time, result, ct in case_specs:
    add_lab(person, "THROAT_SWAB", time, result, ct)

negative_specs = [
    ("P20260417", "2026-12-12T09:00:00+08:00"), ("P20260418", "2026-12-12T09:10:00+08:00"),
    ("P20260419", "2026-12-12T09:20:00+08:00"), ("P20260420", "2026-12-12T09:30:00+08:00"),
    ("P20260423", "2026-12-10T10:00:00+08:00"), ("P20260424", "2026-12-10T10:10:00+08:00"),
    ("P20260425", "2026-12-12T10:00:00+08:00"), ("P20260426", "2026-12-12T10:10:00+08:00"),
    ("P20260427", "2026-12-12T10:20:00+08:00"), ("P20260428", "2026-12-14T10:00:00+08:00"),
    ("P20260429", "2026-12-14T10:10:00+08:00"), ("P20260430", "2026-12-14T10:20:00+08:00"),
    ("P20260431", "2026-12-13T10:00:00+08:00"), ("P20260432", "2026-12-13T10:10:00+08:00"),
    ("P20260433", "2026-12-13T10:20:00+08:00"), ("P20260434", "2026-12-16T10:00:00+08:00"),
    ("P20260435", "2026-12-16T10:10:00+08:00"), ("P20260436", "2026-12-16T10:20:00+08:00"),
    ("P20260437", "2026-12-15T10:00:00+08:00"), ("P20260438", "2026-12-17T10:00:00+08:00"),
    ("P20260439", "2026-12-15T10:10:00+08:00"), ("P20260440", "2026-12-15T10:20:00+08:00"),
]
for person, time in negative_specs:
    add_lab(person, "THROAT_SWAB", time, "NEGATIVE", None)

# --- Epi records: 4 paragraphs per case ---
onset_map = {row[0]: row[3] for row in casess}
diagnosis_map = {row[0]: row[4] for row in casess}
symptom_text = {
    "C20260401": "2026-12-10T08:00出现发热、咽痛、干咳，最高体温38.6℃，12-11到社区卫生服务中心就诊并采样，流感病毒核酸检测阳性。",
    "C20260402": "2026-12-12T08:00出现发热、头痛、咽痛，12-12下午采样，流感病毒核酸检测阳性。",
    "C20260403": "2026-12-12T14:00出现发热、乏力、干咳，12-13采样，流感病毒核酸检测阳性。",
    "C20260404": "2026-12-13T09:00出现发热、咽痛，12-13下午采样，流感病毒核酸检测阳性。",
    "C20260405": "2026-12-13T16:00出现发热、咳嗽，12-14采样，流感病毒核酸检测阳性。",
    "C20260406": "2026-12-13T18:00出现发热、咽痛、肌肉酸痛，12-14采样，流感病毒核酸检测阳性。",
    "C20260407": "2026-12-14T10:00出现发热、乏力，12-14采样，流感病毒核酸检测阳性。",
    "C20260408": "2026-12-15T08:00出现发热、咳嗽，12-15采样，流感病毒核酸检测阳性。",
    "C20260409": "2026-12-15T18:00出现发热、咽痛、乏力，12-16采样，流感病毒核酸检测阳性。",
    "C20260410": "2026-12-15T09:00出现发热、头痛，12-15采样，流感病毒核酸检测阳性。",
    "C20260411": "2026-12-17T10:00出现发热、咳嗽、全身酸痛，12-17采样，流感病毒核酸检测阳性。",
    "C20260412": "2026-12-12T18:00出现发热、干咳、乏力，12-13采样，流感病毒核酸检测阳性。",
    "C20260413": "2026-12-14T09:00出现发热、咽痛，12-14采样，流感病毒核酸检测阳性。",
    "C20260414": "2026-12-17T15:00出现发热、头痛、咳嗽，12-18采样，流感病毒核酸检测阳性。",
    "C20260415": "2026-12-09T08:00出现发热、咽痛，12-09采样，流感病毒核酸检测阳性。",
    "C20260416": "2026-12-12T12:00出现发热、咽痛、干咳，12-13采样，流感病毒核酸检测阳性。",
}
exposure_text = {
    "C20260401": "12-08 15:30-17:30在学校综合楼3层合唱排练厅参加合唱排练，与C20260402、C20260403、C20260404、C20260405、C20260406、C20260416等10余人同场，未戴口罩；12-09 14:00-16:00到清波街道社区活动中心参加合唱交流，与C20260412等同场，未戴口罩。",
    "C20260402": "12-08 15:45-17:30在学校合唱排练厅参加排练，与C20260401同场，未戴口罩；12-10至12-12上午居家，12-12上午由母亲P20260407照护，未戴口罩。",
    "C20260403": "12-08 15:30-17:00在学校合唱排练厅参加排练，与C20260401同场，未戴口罩；12-11晚至12-12早在家V006与弟弟P20260408同住一室，未戴口罩。",
    "C20260404": "12-08 16:00-17:30在学校合唱排练厅参加排练，与C20260401同场，未戴口罩；12-11 18:30-20:00在V004校外托管小教室与P20260410等同伴同室自习，未戴口罩；12-12晚至12-13早在家V007与父亲P20260409同住，未戴口罩。",
    "C20260405": "12-08 15:30-17:15在学校合唱排练厅参加排练，与C20260401同场，未戴口罩；发病后居家，未参加其他聚集活动。",
    "C20260406": "12-08 15:45-17:30在学校合唱排练厅参加排练，与C20260401同场，未戴口罩；发病后居家，未参加其他聚集活动。",
    "C20260407": "作为C20260402的母亲，12-12 08:00-12:00在家V002照护C20260402，未戴口罩；12-14 08:00-12:00与P20260437同住接触。",
    "C20260408": "作为C20260403的弟弟，12-11晚至12-12早在家V006与C20260403同住一室，未戴口罩；其余时间居家。",
    "C20260409": "作为C20260404的父亲，12-12 18:00至12-13 08:00在家V007与C20260404同住，未戴口罩；其余时间居家。",
    "C20260410": "12-11 18:30-20:00在V004托管小教室与C20260404同室，未戴口罩；12-14 18:30-20:00在V004与C20260414等同室，未戴口罩；12-15起在家V008由母亲P20260411照护。",
    "C20260411": "作为C20260410的母亲，12-15 10:00至12-16 10:00在家V008照护C20260410，未戴口罩；12-16 10:00-12:00与P20260438同住接触。",
    "C20260412": "12-09 14:30-16:00在V003社区活动中心与C20260401同场合唱交流，未戴口罩；12-11 09:00-11:00在V003与P20260413等社区朋友同场练习，未戴口罩。",
    "C20260413": "12-11 09:00-11:00在V003社区活动中心与C20260412同场练习，未戴口罩；12-13 09:00-11:00在V003与P20260439、P20260440同场活动。",
    "C20260414": "12-14 18:30-20:00在V004托管小教室与C20260410同室，未戴口罩；其余时间居家。",
    "C20260415": "12-07 15:30-17:00曾到学校合唱排练厅取物，与P20260423、P20260424短暂同场；12-08因身体不适请假，未参加合唱排练；12-09 08:00-15:00在校但未参加排练。",
    "C20260416": "12-08 15:30-17:30在学校合唱排练厅组织并参加合唱排练，与C20260401等未戴口罩；12-11至12-12居家，12-13到V010采样。",
}
close_text = {
    "C20260401": "与家人同住V001；同住人员已纳入密接排查；12-10上午在家休息，12-11到社区卫生服务中心采样。",
    "C20260402": "母亲P20260407（C20260407）为主要同住接触者；同班同学和合唱队员已排查。",
    "C20260403": "弟弟P20260408（C20260408）为同住接触者；同班同学和合唱队员已排查。",
    "C20260404": "父亲P20260409（C20260409）为同住接触者；托管班同学和合唱队员已排查。",
    "C20260405": "同住人员及同班同学已排查，暂未发现其他病例。",
    "C20260406": "同住人员及同班同学已排查，暂未发现其他病例。",
    "C20260407": "女儿C20260402已隔离；配偶P20260437已采样，结果为阴性。",
    "C20260408": "姐姐C20260403已隔离；其他同住人员已采样，结果为阴性。",
    "C20260409": "女儿C20260404已隔离；其他同住人员已采样，结果为阴性。",
    "C20260410": "母亲P20260411（C20260411）为同住接触者；托管班同学已排查。",
    "C20260411": "女儿C20260410已隔离；配偶P20260438已采样，结果为阴性。",
    "C20260412": "社区合唱成员P20260413（C20260413）为密切接触者；同住人员已排查。",
    "C20260413": "社区朋友P20260439、P20260440已采样，结果为阴性。",
    "C20260414": "同住人员及托管班同学已排查，暂未发现其他病例。",
    "C20260415": "同班同学P20260423、P20260424已采样，结果为阴性；未发现与其他病例有明确接触。",
    "C20260416": "同住人员及参加排练的合唱队员已排查。",
}
other_text = "否认近14天外地旅居史、禽类接触史和近期聚餐史；除上述场所外无其他聚集活动。"
epi_rows = []
for case_no, _, _, _, diag_at, _, _ in casess:
    pcode = case_person[case_no][0]
    interview_at = diag_at.replace("T", " ") if False else diag_at
    # Use an interview time 4 hours after diagnosis, same date/time arithmetic.
    dt = datetime.fromisoformat(diag_at) + __import__("datetime").timedelta(hours=4)
    interview_iso = dt.isoformat()
    for no, text in enumerate([symptom_text[case_no], exposure_text[case_no], close_text[case_no], other_text], start=1):
        epi_rows.append([case_no, "CASE_INVESTIGATION", interview_iso, no, text])

# --- Write CSV files ---
def write_csv(name, headers, rows):
    with (OUT / name).open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(headers)
        writer.writerows(rows)

write_csv("人员信息.csv", PERSON_HEADERS, persons)
write_csv("活动轨迹.csv", TRACK_HEADERS, tracks)
write_csv("密切接触记录.csv", CONTACT_HEADERS, contact_rows)

# --- Write XLSX files ---
def write_xlsx(name, sheet_name, headers, rows, widths):
    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name
    ws.append(headers)
    for row in rows:
        ws.append(row)
    header_fill = PatternFill("solid", fgColor="DCEAF3")
    header_font = Font(bold=True, color="28485F")
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")
    for idx, width in enumerate(widths, start=1):
        ws.column_dimensions[ws.cell(row=1, column=idx).column_letter].width = width
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    wb.save(OUT / name)

write_xlsx("病例数据.xlsx", "病例个案表", CASE_HEADERS, casess, [18, 14, 16, 30, 30, 30, 14])
write_xlsx("场所台账.xlsx", "场所表", VENUE_HEADERS, venues, [10, 30, 16, 46, 12, 10, 12])

# --- DOCX epi record ---
doc = Document()
style = doc.styles["Normal"]
style.font.name = "Microsoft YaHei"
style.font.size = Pt(10.5)
doc.add_heading("流感样病例聚集性疫情流调笔录", level=1)
doc.add_paragraph("任务编号：T20261230-FLU-001　病种：流行性感冒（INFLUENZA）　数据性质：合成演示数据，非真实病例")
doc.add_paragraph("说明：以下笔录按病例编号、访谈时间、段落编号组织；所有人员、地址和时间均为虚构，仅用于流调传播链推理训练与系统测试。")
for case_no, _, _, _, diag_at, _, _ in casess:
    pcode = case_person[case_no][0]
    doc.add_heading(f"病例 {case_no}（{pcode}）", level=2)
    for row in epi_rows:
        if row[0] != case_no:
            continue
        doc.add_paragraph(f"record_type={row[1]}｜interview_at={row[2]}｜paragraph_no={row[3]}：{row[4]}")
doc.save(OUT / "流调笔录.docx")

# --- Temporary DOCX lab report; converted to PDF by Word COM afterwards ---
lab_doc = Document()
lab_section = lab_doc.sections[0]
lab_section.orientation = WD_ORIENT.LANDSCAPE
lab_section.page_width, lab_section.page_height = lab_section.page_height, lab_section.page_width
for margin in (lab_section.top_margin, lab_section.bottom_margin, lab_section.left_margin, lab_section.right_margin):
    pass
lab_section.top_margin = Cm(1.4)
lab_section.bottom_margin = Cm(1.4)
lab_section.left_margin = Cm(1.5)
lab_section.right_margin = Cm(1.5)
lab_style = lab_doc.styles["Normal"]
lab_style.font.name = "Microsoft YaHei"
lab_style.font.size = Pt(9)
lab_doc.add_heading("流感样病例采样检测结果报告", level=1)
lab_doc.add_paragraph("任务编号：T20261230-FLU-001　检测方法：流感病毒核酸实时荧光PCR（咽拭子）　数据性质：合成演示数据")
lab_doc.add_paragraph("阳性判断参考：Ct值≤38且有典型扩增曲线；阴性：未检出或Ct值>38；Ct值越低通常提示核酸载量越高。")
table = lab_doc.add_table(rows=1, cols=len(LAB_HEADERS))
table.style = "Table Grid"
for i, header in enumerate(LAB_HEADERS):
    table.rows[0].cells[i].text = header
for row in labs:
    cells = table.add_row().cells
    for i, value in enumerate(row):
        cells[i].text = "—" if value is None else str(value)
lab_doc.add_paragraph("备注：本报告为合成流调演练数据；所有样本编号、人员编号、场所编号均为演示编号。")
lab_doc.save(TMP / "lab-report-temp.docx")

# --- Derived agent-input-v0.2 JSON ---
agent_input = {
    "schema_version": "agent-input-v0.2",
    "task_no": TASK_NO,
    "batch_id": BATCH_ID,
    "disease_code": DISEASE,
    "analysis_window": {"start_at": START, "end_at": END},
    "persons": [
        {"person_code": row[0], "sex": row[1], "age": row[2], "occupation": row[3], "region_code": row[4]}
        for row in persons
    ],
    "cases": [
        {
            "case_no": row[0], "case_type": row[1], "clinical_severity": row[2],
            "onset_at": row[3], "diagnosis_at": row[4], "isolation_start_at": row[5], "current_status": row[6],
        }
        for row in casess
    ],
    "venues": [
        {
            "venue_code": row[0], "venue_name": row[1], "venue_type": row[2], "address": row[3],
            "indoor_outdoor": row[4], "area_sqm": float(row[5]), "ventilation": row[6],
        }
        for row in venues
    ],
    "tracks": [
        {
            "track_no": row[0], "person_code": row[1], "person_role": row[2],
            "start_at": row[3], "end_at": row[4], "time_precision": row[5], "venue_code": row[6],
            "activity": row[7], "mask_status": row[8], "companions": [c for c in row[9].split(";") if c],
            "evidence_type": row[10], "certainty": row[11],
        }
        for row in tracks
    ],
    "contacts": [
        {
            "contact_no": row[0], "case_no": row[1], "person_code": row[2], "relation": row[3],
            "exposure_start": row[4], "exposure_end": row[5], "venue_code": row[6],
            "contact_mode": row[7], "duration_minutes": int(row[8]), "mask_status": row[9],
        }
        for row in contact_rows
    ],
    "lab_results": [
        {
            "sample_no": row[0], "person_code": row[1], "venue_code": row[2], "sample_type": row[3],
            "sample_time": row[4], "result": row[5], "ct_value": row[6],
        }
        for row in labs
    ],
    "epi_records": [
        {
            "case_no": row[0], "record_type": row[1], "interview_at": row[2],
            "paragraph_no": int(row[3]), "text": row[4],
        }
        for row in epi_rows
    ],
    "rule_params": [
        {"disease_code": DISEASE, "param_code": "INCUBATION_DAYS", "param_value": "2-14", "unit": "day", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
        {"disease_code": DISEASE, "param_code": "INFECTIOUS_DAYS", "param_value": "0-7", "unit": "day", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
        {"disease_code": DISEASE, "param_code": "INFECTIOUS_PRE_ONSET_DAYS", "param_value": "2", "unit": "day", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
        {"disease_code": DISEASE, "param_code": "TIME_TOLERANCE_MINUTES", "param_value": "0", "unit": "minute", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
        {"disease_code": DISEASE, "param_code": "EXPOSURE_DURATION_MINUTES", "param_value": "30", "unit": "minute", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
        {"disease_code": DISEASE, "param_code": "RISK_HIGH_THRESHOLD", "param_value": "70", "unit": "score", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
        {"disease_code": DISEASE, "param_code": "RISK_GENERAL_THRESHOLD", "param_value": "40", "unit": "score", "version_no": "R20261101", "effective_from": "2026-11-01T00:00:00+08:00"},
    ],
}
(OUT / "agent-input.json").write_text(json.dumps(agent_input, ensure_ascii=False, indent=2), encoding="utf-8")

# --- Expected (ground-truth design) links ---
expected = [
    {"source_case_no": "C20260401", "target_case_no": "C20260402", "venue_code": "V005", "exposure_start": "2026-12-08T15:45:00+08:00", "exposure_end": "2026-12-08T17:30:00+08:00", "duration_minutes": 105, "relation_type": "COMMON_EXPOSURE", "note": "同场合唱排练；共同暴露背景，不推断队员间方向性"},
    {"source_case_no": "C20260401", "target_case_no": "C20260403", "venue_code": "V005", "exposure_start": "2026-12-08T15:30:00+08:00", "exposure_end": "2026-12-08T17:00:00+08:00", "duration_minutes": 90, "relation_type": "COMMON_EXPOSURE"},
    {"source_case_no": "C20260401", "target_case_no": "C20260404", "venue_code": "V005", "exposure_start": "2026-12-08T16:00:00+08:00", "exposure_end": "2026-12-08T17:30:00+08:00", "duration_minutes": 90, "relation_type": "COMMON_EXPOSURE"},
    {"source_case_no": "C20260401", "target_case_no": "C20260405", "venue_code": "V005", "exposure_start": "2026-12-08T15:30:00+08:00", "exposure_end": "2026-12-08T17:15:00+08:00", "duration_minutes": 105, "relation_type": "COMMON_EXPOSURE"},
    {"source_case_no": "C20260401", "target_case_no": "C20260406", "venue_code": "V005", "exposure_start": "2026-12-08T15:45:00+08:00", "exposure_end": "2026-12-08T17:30:00+08:00", "duration_minutes": 105, "relation_type": "COMMON_EXPOSURE"},
    {"source_case_no": "C20260401", "target_case_no": "C20260416", "venue_code": "V005", "exposure_start": "2026-12-08T15:30:00+08:00", "exposure_end": "2026-12-08T17:30:00+08:00", "duration_minutes": 120, "relation_type": "COMMON_EXPOSURE"},
    {"source_case_no": "C20260401", "target_case_no": "C20260412", "venue_code": "V003", "exposure_start": "2026-12-09T14:30:00+08:00", "exposure_end": "2026-12-09T16:00:00+08:00", "duration_minutes": 90, "relation_type": "COMMON_EXPOSURE"},
    {"source_case_no": "C20260402", "target_case_no": "C20260407", "venue_code": "V002", "exposure_start": "2026-12-12T08:00:00+08:00", "exposure_end": "2026-12-12T12:00:00+08:00", "duration_minutes": 240, "relation_type": "PERSON_TO_PERSON", "note": "家庭照护，母亲"},
    {"source_case_no": "C20260403", "target_case_no": "C20260408", "venue_code": "V006", "exposure_start": "2026-12-11T18:00:00+08:00", "exposure_end": "2026-12-12T08:00:00+08:00", "duration_minutes": 840, "relation_type": "PERSON_TO_PERSON", "note": "家庭同住，弟弟"},
    {"source_case_no": "C20260404", "target_case_no": "C20260409", "venue_code": "V007", "exposure_start": "2026-12-12T18:00:00+08:00", "exposure_end": "2026-12-13T08:00:00+08:00", "duration_minutes": 840, "relation_type": "PERSON_TO_PERSON", "note": "家庭同住，父亲"},
    {"source_case_no": "C20260404", "target_case_no": "C20260410", "venue_code": "V004", "exposure_start": "2026-12-11T18:30:00+08:00", "exposure_end": "2026-12-11T20:00:00+08:00", "duration_minutes": 90, "relation_type": "COMMON_EXPOSURE", "note": "同室托管"},
    {"source_case_no": "C20260410", "target_case_no": "C20260411", "venue_code": "V008", "exposure_start": "2026-12-15T10:00:00+08:00", "exposure_end": "2026-12-15T20:00:00+08:00", "duration_minutes": 600, "relation_type": "PERSON_TO_PERSON", "note": "家庭照护，母亲"},
    {"source_case_no": "C20260410", "target_case_no": "C20260414", "venue_code": "V004", "exposure_start": "2026-12-14T18:30:00+08:00", "exposure_end": "2026-12-14T20:00:00+08:00", "duration_minutes": 90, "relation_type": "COMMON_EXPOSURE", "note": "同室托管"},
    {"source_case_no": "C20260412", "target_case_no": "C20260413", "venue_code": "V003", "exposure_start": "2026-12-11T09:00:00+08:00", "exposure_end": "2026-12-11T11:00:00+08:00", "duration_minutes": 120, "relation_type": "COMMON_EXPOSURE", "note": "社区合唱练习"},
]
(OUT / "expected_links.json").write_text(json.dumps({"task_no": TASK_NO, "disease_code": DISEASE, "links": expected, "unlinked_cases": ["C20260415"], "notes": "这些是设计基准链，不是模型输出；同场队员之间也存在互相重叠，方向需人工研判。"}, ensure_ascii=False, indent=2), encoding="utf-8")

# Manifest / counts
manifest = {
    "task_no": TASK_NO,
    "batch_id": BATCH_ID,
    "disease_code": DISEASE,
    "synthetic": True,
    "files": {
        "人员信息.csv": {"rows": len(persons)},
        "病例数据.xlsx": {"rows": len(casess), "sheet": "病例个案表"},
        "场所台账.xlsx": {"rows": len(venues), "sheet": "场所表"},
        "活动轨迹.csv": {"rows": len(tracks)},
        "密切接触记录.csv": {"rows": len(contact_rows)},
        "实验室检测.pdf": {"rows": len(labs), "converted_by": "Microsoft Word COM from generated DOCX"},
        "流调笔录.docx": {"paragraphs": len(epi_rows), "cases": len(casess)},
        "agent-input.json": {"derived": True},
        "expected_links.json": {"ground_truth_links": len(expected), "unlinked_cases": ["C20260415"]},
    },
}
(OUT / "dataset-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

print(json.dumps(manifest, ensure_ascii=False, indent=2))
print(f"OUT={OUT}")
