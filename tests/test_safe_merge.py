"""Regression tests execute the actual inline workflow gate, never GitHub mutations."""
from copy import deepcopy
from pathlib import Path
import textwrap
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
workflow = ROOT / ".github/workflows/safe-pr-automation.yml"
if not workflow.exists():
    workflow = Path(__file__).with_name("safe-pr-automation.yml")
body = workflow.read_text(encoding="utf-8").split("python3 - <<'PY'\n", 1)[1].rsplit("\n          PY", 1)[0]
gate = {"__name__": "safe_merge_gate"}
exec(compile(textwrap.dedent(body), str(workflow), "exec"), gate)


class GateTests(unittest.TestCase):
    def fixture(self, project):
        repo = "habich-web/" + project
        root = "repos/" + repo
        required = gate["REQUIRED"][project]
        sha, base = "candidate", "current-main"
        pr = dict(number=42, state="open", draft=False, mergeable=True, mergeable_state="clean",
                  head={"repo": {"full_name": repo}, "sha": sha}, base={"ref": "main", "sha": base},
                  labels=[{"name": "safe-auto-merge"}], user={"login": "coding-agent"},
                  requested_reviewers=[], requested_teams=[], changed_files=1)
        branch = {"protected": True, "commit": {"sha": base}, "protection": {
            "enabled": True, "required_status_checks": {"enforcement_level": "everyone",
            "contexts": [item[2] for item in required]}}}
        review = dict(id=1, user={"login": "habich-web"}, state="APPROVED",
                      author_association="OWNER", commit_id=sha)
        routes = {f"{root}/pulls/42": pr, f"{root}/branches/main": branch,
                  f"{root}/compare/{base}...{sha}": {"merge_base_commit": {"sha": base}, "behind_by": 0},
                  f"{root}/pulls/42/files": [{"filename": "engine.cpp"}],
                  f"{root}/pulls/42/reviews": [review],
                  f"{root}/commits/{sha}/check-runs": {"check_runs": [{"status": "completed", "conclusion": "success"}]},
                  f"{root}/actions/runs": {"workflow_runs": []}}
        for i, (path, name, job, steps, artifact) in enumerate(required, 100):
            run = {"id": i, "path": path, "name": name, "event": "pull_request",
                   "head_sha": sha, "head_repository": {"full_name": repo}, "status": "completed",
                   "conclusion": "success", "pull_requests": [{"number": 42,
                   "base": {"ref": "main", "sha": base}, "head": {"sha": sha}}]}
            routes[f"{root}/actions/runs"]["workflow_runs"].append(run)
            routes[f"{root}/actions/runs/{i}/jobs"] = {"jobs": [{"name": job, "status": "completed",
                "conclusion": "success", "steps": [{"name": step, "conclusion": "success"} for step in steps]}]}
            routes[f"{root}/actions/runs/{i}/artifacts"] = {"artifacts": [{"name": artifact,
                "expired": False, "size_in_bytes": 100}]}
        calls = []
        def get(path):
            path = urlsplit(path).path
            calls.append(path)
            return deepcopy(routes[path])
        return repo, root, routes, get, calls

    def test_exact_verified_head_eligible_for_both(self):
        for project in gate["REQUIRED"]:
            repo, root, routes, get, calls = self.fixture(project)
            self.assertEqual(gate["evaluate"](get, repo, 42), ("candidate", "verified"))
            self.assertEqual(calls.count(f"{root}/pulls/42/reviews"), 2)

    def test_unprotected_main_or_missing_required_checks_blocks(self):
        for project in gate["REQUIRED"]:
            for mode in ("unprotected", "missing-check", "admins-bypass"):
                repo, root, routes, get, _ = self.fixture(project)
                b = routes[f"{root}/branches/main"]
                if mode == "unprotected": b["protected"] = False
                elif mode == "missing-check": b["protection"]["required_status_checks"]["contexts"] = []
                else: b["protection"]["required_status_checks"]["enforcement_level"] = "non_admins"
                self.assertIsNone(gate["evaluate"](get, repo, 42)[0], mode)

    def test_stale_self_dismissed_or_changes_requested_review_blocks(self):
        for mode in ("stale", "self", "dismissed", "changes", "none"):
            repo, root, routes, get, _ = self.fixture("RETRO-FPS-FACTORY")
            reviews = routes[f"{root}/pulls/42/reviews"]
            if mode == "stale": reviews[0]["commit_id"] = "old-head"
            elif mode == "self": routes[f"{root}/pulls/42"]["user"]["login"] = "habich-web"
            elif mode == "dismissed": reviews[0]["state"] = "DISMISSED"
            elif mode == "changes": reviews.append(dict(reviews[0], id=2, state="CHANGES_REQUESTED"))
            else: reviews.clear()
            self.assertIsNone(gate["evaluate"](get, repo, 42)[0], mode)

    def test_collaborator_requires_verified_write_permission(self):
        repo, root, routes, get, _ = self.fixture("RETRO-FPS-FACTORY")
        r = routes[f"{root}/pulls/42/reviews"][0]
        r["user"]["login"] = "reader"; r["author_association"] = "COLLABORATOR"
        path = f"{root}/collaborators/reader/permission"
        routes[path] = {"permission": "read"}
        self.assertIsNone(gate["evaluate"](get, repo, 42)[0])
        routes[path] = {"permission": "write"}
        self.assertEqual(gate["evaluate"](get, repo, 42)[0], "candidate")

    def test_sensitive_changes_including_renames_require_manual_merge(self):
        for file in ({"filename": ".github/workflows/windows.yml"},
                     {"filename": "old.txt", "previous_filename": ".github/actions/runner/action.yml"},
                     {"filename": "AGENTS.md"}):
            repo, root, routes, get, _ = self.fixture("RETRO-FPS-FACTORY")
            routes[f"{root}/pulls/42/files"] = [file]
            self.assertIsNone(gate["evaluate"](get, repo, 42)[0])

    def test_stale_base_or_wrong_pr_or_wrong_repo_run_blocks(self):
        for mode in ("behind", "wrong-base", "wrong-pr", "wrong-repo", "wrong-workflow"):
            repo, root, routes, get, _ = self.fixture("RETRO-FPS-FACTORY")
            run = routes[f"{root}/actions/runs"]["workflow_runs"][0]
            if mode == "behind": routes[f"{root}/compare/current-main...candidate"]["behind_by"] = 1
            elif mode == "wrong-base": run["pull_requests"][0]["base"]["sha"] = "old"
            elif mode == "wrong-pr": run["pull_requests"][0]["number"] = 7
            elif mode == "wrong-repo": run["head_repository"]["full_name"] = "other/fork"
            else: run["path"] = ".github/workflows/fake.yml"
            self.assertIsNone(gate["evaluate"](get, repo, 42)[0], mode)

    def test_skipped_required_step_and_expired_or_missing_evidence_block(self):
        for mode in ("skipped", "empty", "expired", "missing", "latest-failed"):
            repo, root, routes, get, _ = self.fixture("RETRO-PLATFORM-FACTORY")
            artifact = routes[f"{root}/actions/runs/100/artifacts"]["artifacts"][0]
            if mode == "skipped":
                routes[f"{root}/actions/runs/100/jobs"]["jobs"][0]["steps"][2]["conclusion"] = "skipped"
            elif mode == "empty": artifact["size_in_bytes"] = 0
            elif mode == "expired": artifact["expired"] = True
            elif mode == "missing": artifact["name"] = "wrong"
            else:
                runs = routes[f"{root}/actions/runs"]["workflow_runs"]
                runs.append(dict(runs[0], id=103, conclusion="failure"))
            self.assertIsNone(gate["evaluate"](get, repo, 42)[0], mode)

    def test_label_or_head_change_rechecked_after_evidence(self):
        for mode in ("label", "head", "approval"):
            repo, root, routes, get, calls = self.fixture("RETRO-FPS-FACTORY")
            def changing(path):
                key = urlsplit(path).path
                if key == f"{root}/pulls/42" and calls.count(key) == 1:
                    if mode == "label": routes[key]["labels"].append({"name": "do-not-merge"})
                    elif mode == "head": routes[key]["head"]["sha"] = "different"
                if key == f"{root}/pulls/42/reviews" and calls.count(key) == 1 and mode == "approval":
                    routes[key][0]["state"] = "DISMISSED"
                return get(path)
            self.assertIsNone(gate["evaluate"](changing, repo, 42)[0])


if __name__ == "__main__":
    unittest.main()
