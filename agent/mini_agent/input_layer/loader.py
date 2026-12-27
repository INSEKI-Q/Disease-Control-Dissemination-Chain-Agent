"""从 JSON 文件读取 agent-input-v0.2。"""

import json
from pathlib import Path

from ..errors import AgentError, InputValidationError
from .validator import normalize_input


def load_input(path: str | Path) -> dict:
    file_path = Path(path)
    try:
        text = file_path.read_text(encoding="utf-8")
        data = json.loads(text)
    except FileNotFoundError as exc:
        raise AgentError(f"找不到输入文件：{file_path}") from exc
    except json.JSONDecodeError as exc:
        raise InputValidationError([f"输入文件不是合法 JSON：{exc}"]) from exc
    except OSError as exc:
        raise AgentError(f"无法读取输入文件：{file_path}: {exc}") from exc
    return normalize_input(data)
