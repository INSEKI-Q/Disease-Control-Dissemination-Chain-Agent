# 场景输入文件

这里不是普通业务数据，而是用来测试模块4预处理和异常分支的合成输入。
`manifest.json` 列出全部 23 个文件及一句话说明。`tests/test_scenarios.py` 自动遍历这些文件。

| 文件 | 期望 |
|---|---|
| 01_valid_complete.json | 通过，完整度 100 |
| 02_valid_with_duplicates.json | 去重 persons/cases/tracks 各 1 条后通过，完整度 100 |
| 03_valid_optional_missing.json | 可选数组缺失仍通过，完整度 77.14 |
| 03b_valid_missing_persons_params.json | 缺 persons/rule_params 仍通过，完整度 94.28，可跑通完整 mock 评分 |
| 04_bad_missing_cases.json | `VALID-4001`：缺少必须资料 cases |
| 05_bad_missing_venues.json | `VALID-4001`：缺少必须资料 venues |
| 06_bad_missing_tracks.json | `VALID-4001`：缺少必须资料 tracks |
| 07_bad_empty_cases.json | `VALID-4001`：cases 为空 |
| 08_bad_missing_required_field.json | `VALID-4001`：病例缺少必填字段 case_type |
| 09_bad_age_type.json | `VALID-4001`：age 类型错误 |
| 10_bad_datetime_format.json | `VALID-4001`：date-time 格式错误 |
| 11_bad_track_time_order.json | `VALID-4001`：轨迹开始晚于结束 |
| 12_bad_contact_time_order.json | `VALID-4001`：密接暴露开始晚于结束 |
| 13_bad_venue_reference.json | `VALID-4001`：轨迹 venue_code 不存在 |
| 14_bad_case_reference.json | `VALID-4001`：笔录 case_no 不存在 |
| 15_bad_person_reference.json | `VALID-4001`：轨迹 person_code 不存在 |
| 16_bad_time_window.json | `VALID-4001`：分析窗口开始晚于结束 |
| 17_bad_unknown_field.json | `VALID-4001`：出现模板外字段 |
| 18_bad_schema_version.json | `VALID-4001`：schema_version 不匹配 |
| 19_low_completeness_sparse_fields.json | 七个数组存在但字段缺太多，完整度 62.86 < 70 |
| 20_low_completeness_minimal.json | 只有必须数组/必须字段，完整度 33.3 < 70 |
| 21_invalid_json.json | 非法 JSON，解析抛 `json.JSONDecodeError` |
| 22_empty_object.json | 空对象，`VALID-4001`：缺少 cases、venues、tracks |

也可以直接用 CLI 运行通过预处理的场景（mock 结果对应 01/02 的病例数据）：

```powershell
python agent.py --input examples/scenarios/01_valid_complete.json --mock --quality-output runs/s01_quality.json
python agent.py --input examples/scenarios/02_valid_with_duplicates.json --mock --quality-output runs/s02_quality.json
python agent.py --input examples/scenarios/03b_valid_missing_persons_params.json --mock --quality-output runs/s03b_quality.json
```
