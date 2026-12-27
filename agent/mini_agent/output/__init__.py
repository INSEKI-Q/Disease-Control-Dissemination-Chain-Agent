"""输出模块：解析模型文本，并按候选链/主链模板检查结果。"""

from .check_output import OUTPUT_SCHEMA_VERSION, PENDING_REVIEW, check_output
from .parse_json import parse_json_output

__all__ = [
    "parse_json_output",
    "check_output",
    "OUTPUT_SCHEMA_VERSION",
    "PENDING_REVIEW",
]
