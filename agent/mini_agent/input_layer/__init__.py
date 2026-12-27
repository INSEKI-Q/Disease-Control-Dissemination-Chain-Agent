"""输入层：读取并校验 agent-input-v0.2 统一模板。"""

from .loader import load_input
from .validator import normalize_input, validate_input

__all__ = ["load_input", "validate_input", "normalize_input"]
