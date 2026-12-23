"""Offline regression: an empty agent proposal must reach the existing quarantine gate."""
import io
import json
import unittest
from unittest.mock import patch

from tools import gemini_multifile_pilot as pilot


class EmptyProposalTests(unittest.TestCase):
    def test_empty_proposal_fails_closed_without_writes_or_retries(self):
        issue = {
            "state": "open", "user": {"login": "owner"},
            "labels": [{"name": "agent-ready"}], "title": "Scoped test",
            "body": "Agent allowed files: generator.js",
        }
        env = {
            "ISSUE_NUMBER": "42", "GITHUB_REPOSITORY": "owner/repo",
            "GEMINI_API_KEY": "offline-placeholder",
        }
        for proposal in ('{"changes":[]}', '[]', '```json\n{"changes":[]}\n```'):
            with self.subTest(proposal=proposal):
                response = {"candidates": [{"content": {"parts": [{"text": proposal}]}}]}
                with patch.dict(pilot.os.environ, env, clear=True), \
                     patch.object(pilot, "run", side_effect=[json.dumps(issue), "[]"]), \
                     patch.object(pilot.Path, "read_text", return_value="const value=1;"), \
                     patch.object(pilot.Path, "write_text") as write_file, \
                     patch.object(pilot.subprocess, "run") as process, \
                     patch.object(pilot.urllib.request, "urlopen",
                                  return_value=io.BytesIO(json.dumps(response).encode())) as request:
                    with self.assertRaisesRegex(ValueError, "no safe changes; review before retrying"):
                        pilot.main()
                    request.assert_called_once()
                    write_file.assert_not_called()
                    process.assert_not_called()


if __name__ == "__main__":
    unittest.main()
