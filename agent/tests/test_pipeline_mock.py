import json
from pathlib import Path
import shutil
import unittest
import uuid

from mini_agent.cli import DEFAULT_MOCK_RESPONSE, main
from mini_agent.input_layer import load_input
from mini_agent.llm_layer import MockLLMClient
from mini_agent.pipeline import run_pipeline

ROOT = Path(__file__).resolve().parents[1]


class PipelineMockTests(unittest.TestCase):
    def test_pipeline_runs_through_all_four_layers(self):
        bundle = load_input(ROOT / "examples" / "demo_input.json")
        raw = (ROOT / "examples" / "mock_model_response.json").read_text(encoding="utf-8")
        result = run_pipeline(bundle, MockLLMClient(raw))
        self.assertEqual(len(result.messages), 2)
        self.assertEqual(result.output["task_no"], "T202612270001")
        self.assertEqual(len(result.output["candidate_links"]), 1)
        self.assertEqual(len(result.output["confirmed_links"]), 1)
        self.assertEqual(result.output["candidate_links"][0]["status"], "PENDING_REVIEW")
        self.assertEqual(result.output["confirmed_links"][0]["status"], "PENDING_REVIEW")
        self.assertIsNone(result.output["confirmed_links"][0]["link_no"])
        self.assertEqual(result.prompt_version, "mini-agent-prompt-draft-v0.1")

    def test_cli_mock_writes_output(self):
        directory = ROOT / "runs" / ("test-" + uuid.uuid4().hex)
        directory.mkdir(parents=True, exist_ok=True)
        try:
            output = Path(directory) / "out.json"
            raw = Path(directory) / "raw.txt"
            code = main([
                "--input", str(ROOT / "examples" / "demo_input.json"),
                "--mock",
                "--mock-response", str(DEFAULT_MOCK_RESPONSE),
                "--output", str(output),
                "--raw-output", str(raw),
            ])
            self.assertEqual(code, 0)
            data = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(data["task_no"], "T202612270001")
            self.assertIn('"candidate_links"', raw.read_text(encoding="utf-8"))
        finally:
            shutil.rmtree(directory, ignore_errors=True)

    def test_cli_invalid_output_returns_error(self):
        directory = ROOT / "runs" / ("test-" + uuid.uuid4().hex)
        directory.mkdir(parents=True, exist_ok=True)
        try:
            bad_response = directory / "bad.json"
            bad = json.loads((ROOT / "examples" / "mock_model_response.json").read_text(encoding="utf-8"))
            bad["confirmed_links"][0]["link_no"] = "SHOULD-BE-NULL"
            bad_response.write_text(json.dumps(bad, ensure_ascii=False), encoding="utf-8")
            code = main([
                "--input", str(ROOT / "examples" / "demo_input.json"),
                "--mock",
                "--mock-response", str(bad_response),
                "--output", str(directory / "out.json"),
            ])
            self.assertEqual(code, 2)
            self.assertFalse((directory / "out.json").exists())
        finally:
            shutil.rmtree(directory, ignore_errors=True)
