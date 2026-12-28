"""Protect the Pages retry artifact naming contract without new dependencies."""
from pathlib import Path
import re
import unittest

WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/pages-game.yml"


class PagesArtifactIdentityTests(unittest.TestCase):
    def test_upload_and_deploy_use_same_attempt_specific_name(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        # These are the only two Pages action steps in the single publish job.
        # Match a complete step, not a string in a comment or a different step.
        steps = re.split(r"(?m)^      - ", source)[1:]
        def action_input(action, field):
            matches = [step for step in steps
                       if re.search(r"(?m)^(?: {8})?uses: actions/" +
                                    re.escape(action) + r"@[^\s]+$", step)]
            self.assertEqual(len(matches), 1, action)
            values = re.findall(r"(?m)^          " + re.escape(field) + r": (.+)$",
                                matches[0])
            self.assertEqual(len(values), 1, field)
            return values[0]

        upload = action_input("upload-pages-artifact", "name")
        deploy = action_input("deploy-pages", "artifact_name")
        self.assertEqual(upload, deploy)
        self.assertEqual(upload, "github-pages-${{ github.run_attempt }}")
        first = upload.replace("${{ github.run_attempt }}", "1")
        retry = upload.replace("${{ github.run_attempt }}", "2")
        self.assertNotEqual(first, retry)


if __name__ == "__main__":
    unittest.main()
