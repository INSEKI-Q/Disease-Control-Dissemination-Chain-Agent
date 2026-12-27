"""输入模块：读取并检查 agent-input-v0.2 JSON。"""

from .read_input import load_input, normalize_input, validate_input

__all__ = ["load_input", "validate_input", "normalize_input"]
