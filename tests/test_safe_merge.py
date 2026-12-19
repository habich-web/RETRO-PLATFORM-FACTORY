"""Regression tests execute the actual inline workflow gate, never GitHub mutations."""
from copy import deepcopy
import subprocess
from pathlib import Path
import textwrap
import unittest
from unittest.mock import patch
import os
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


    def solo_fixture(self, project="RETRO-FPS-FACTORY"):
        repo, root, routes, get, calls = self.fixture(project)
        checks = routes[f"{root}/branches/main"]["protection"]["required_status_checks"]
        checks["checks"] = [{"context": item[2], "app_id": 15368}
                            for item in gate["REQUIRED"][project]]
        source = "engine/src/engine.cpp" if project == "RETRO-FPS-FACTORY" else "generator.js"
        test = "tests/core_tests.cpp" if project == "RETRO-FPS-FACTORY" else "tests/generator.test.cjs"
        routes[f"{root}/pulls/42"]["changed_files"] = 2
        routes[f"{root}/pulls/42/reviews"] = []
        routes[f"{root}/pulls/42/files"] = [
            {"filename": source, "status": "modified", "additions": 1, "deletions": 1,
             "patch": "@@ -1 +1 @@\n-old implementation\n+new implementation"},
            {"filename": test, "status": "modified", "additions": 1, "deletions": 0,
             "patch": "@@ -0,0 +1 @@\n+assert(true);"},
        ]
        return repo, root, routes, get, calls

    def test_solo_opt_in_is_not_fake_approval_and_default_stays_independent(self):
        for project in gate["REQUIRED"]:
            repo, root, routes, get, calls = self.solo_fixture(project)
            self.assertIsNone(gate["evaluate"](get, repo, 42)[0], project)
            sha, reason = gate["evaluate"](get, repo, 42, solo=True)
            self.assertEqual(sha, "candidate", project)
            self.assertIn("no human approval", reason)
            self.assertEqual(routes[f"{root}/pulls/42/reviews"], [])

    def test_solo_requires_opt_in_and_app_bound_branch_checks(self):
        for variant in ("label", "missing-app", "any-app", "wrong-app", "stale-base", "behind", "no-artifact"):
            repo, root, routes, get, _ = self.solo_fixture()
            if variant == "label":
                routes[f"{root}/pulls/42"]["labels"] = []
            elif variant == "missing-app":
                routes[f"{root}/branches/main"]["protection"]["required_status_checks"].pop("checks")
            elif variant == "any-app":
                routes[f"{root}/branches/main"]["protection"]["required_status_checks"]["checks"][0]["app_id"] = -1
            elif variant == "wrong-app":
                routes[f"{root}/branches/main"]["protection"]["required_status_checks"]["checks"][0]["app_id"] = 42
            elif variant == "stale-base":
                routes[f"{root}/pulls/42"]["base"]["sha"] = "old-base"
            elif variant == "behind":
                routes[f"{root}/compare/current-main...candidate"]["behind_by"] = 1
            else:
                routes[f"{root}/actions/runs/100/artifacts"]["artifacts"] = []
            self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True)[0], variant)

    def test_solo_scope_review_rejects_risky_incomplete_and_test_weakening_changes(self):
        for variant in ("workflow", "policy", "tool", "rename", "delete", "binary", "truncated",
                        "test-delete", "no-regression", "fake-test", "unregistered-test", "too-large", "hidden-path"):
            repo, root, routes, get, _ = self.solo_fixture()
            files = routes[f"{root}/pulls/42/files"]
            f = files[0]
            if variant == "workflow": f["filename"] = ".github/workflows/windows.yml"
            elif variant == "policy": f["filename"] = "docs/SAFE_AUTOMERGE.md"
            elif variant == "tool": f["filename"] = "tools/cathedral_sweep.py"
            elif variant == "rename": f["previous_filename"] = "engine/src/base.cpp"
            elif variant == "delete": f["status"] = "removed"
            elif variant == "binary": f.pop("patch")
            elif variant == "truncated": f["additions"] = 2
            elif variant == "test-delete":
                files[1].update(deletions=1, patch="@@ -1 +1 @@\n-assert(false);\n+assert(true);")
            elif variant == "no-regression":
                files.pop(); routes[f"{root}/pulls/42"]["changed_files"] = 1
            elif variant == "fake-test": files[1]["patch"] = "@@ -0,0 +1 @@\n+// no checks"
            elif variant == "unregistered-test": files[1]["filename"] = "tests/not_run.cpp"
            elif variant == "too-large":
                f.update(additions=1501, deletions=0, patch="@@ -0,0 +1,1501 @@\n"+"\n".join(["+line"]*1501))
            else: f["filename"] = "engine/src/../.github/workflows/escape.cpp"
            self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True)[0], variant)

    def test_solo_does_not_ignore_changes_requested_or_changed_pr(self):
        for mode in ("existing-change-request", "late-change-request", "late-head", "late-label"):
            repo, root, routes, get, calls = self.solo_fixture()
            request = dict(id=1, user={"login": "habich-web"}, state="CHANGES_REQUESTED",
                           author_association="OWNER", commit_id="candidate")
            if mode == "existing-change-request":
                routes[f"{root}/pulls/42/reviews"].append(request)
            def changing(path):
                key = urlsplit(path).path
                if key == f"{root}/pulls/42" and calls.count(key) == 1:
                    if mode == "late-head": routes[key]["head"]["sha"] = "new-head"
                    if mode == "late-label": routes[key]["labels"].append({"name": "do-not-merge"})
                if key == f"{root}/pulls/42/reviews" and calls.count(key) == 1 and mode == "late-change-request":
                    routes[key].append(request)
                return get(path)
            self.assertIsNone(gate["evaluate"](changing, repo, 42, solo=True)[0], mode)

    def test_solo_requires_latest_exact_ci_and_successful_named_steps(self):
        for mode in ("wrong-base", "wrong-head", "wrong-pr", "skipped-step", "latest-failed"):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            run = routes[f"{root}/actions/runs"]["workflow_runs"][0]
            if mode == "wrong-base": run["pull_requests"][0]["base"]["sha"] = "old"
            elif mode == "wrong-head": run["head_sha"] = "wrong"
            elif mode == "wrong-pr": run["pull_requests"][0]["number"] = 8
            elif mode == "skipped-step": routes[f"{root}/actions/runs/100/jobs"]["jobs"][0]["steps"][0]["conclusion"] = "skipped"
            else: routes[f"{root}/actions/runs"]["workflow_runs"].append(dict(run, id=103, conclusion="failure"))
            self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True)[0], mode)


    def test_permanent_owner_opt_in_never_waives_blocking_labels(self):
        for label in ("do-not-merge", "blocked", "needs-human"):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            routes[f"{root}/pulls/42"]["labels"].append({"name": label})
            self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True)[0], label)

    def test_permanent_owner_opt_in_never_waives_requested_review(self):
        repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
        routes[f"{root}/pulls/42"]["requested_reviewers"] = [{"login": "maintainer"}]
        self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True)[0])

    def test_standing_opt_in_requires_solo_mode_and_preserves_full_gate(self):
        for mode in ("eligible", "disabled", "not-solo", "blocked", "review", "missing-evidence", "sensitive"):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            pr = routes[f"{root}/pulls/42"]
            pr["labels"] = []
            pr["user"] = {"login": "habich-web"}
            pr["head"]["ref"] = "agent/issue-192-test"
            if mode == "blocked":
                pr["labels"] = [{"name": "do-not-merge"}]
            elif mode == "review":
                pr["requested_reviewers"] = [{"login": "maintainer"}]
            elif mode == "missing-evidence":
                routes[f"{root}/actions/runs/100/artifacts"]["artifacts"] = []
            elif mode == "sensitive":
                routes[f"{root}/pulls/42/files"][0]["filename"] = "AGENTS.md"
            sha, _ = gate["evaluate"](get, repo, 42, solo=mode != "not-solo",
                                      standing=mode != "disabled")
            self.assertIsNone(sha, mode)

    def test_standing_requires_trusted_current_head_review(self):
        for state, commit, permission, expected in (
                ("APPROVED", "candidate", "write", "candidate"),
                ("APPROVED", "old", "write", None),
                ("APPROVED", "candidate", "read", None),
                ("CHANGES_REQUESTED", "candidate", "write", None)):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            pr = routes[f"{root}/pulls/42"]
            pr["labels"] = []
            pr["user"] = {"login": "habich-web"}
            pr["head"]["ref"] = "agent/review-test"
            routes[f"{root}/pulls/42/reviews"] = [
                {"id": 1, "user": {"login": "reviewer"}, "state": state,
                 "commit_id": commit, "author_association": "COLLABORATOR"}]
            routes[f"{root}/collaborators/reviewer/permission"] = {"permission": permission}
            self.assertEqual(gate["evaluate"](get, repo, 42, solo=True, standing=True)[0],
                             expected, (state, commit, permission))

    def test_standing_review_revocation_and_self_review_fail_closed(self):
        for login, states, expected in (
                ("reviewer", ["APPROVED", "DISMISSED"], None),
                ("reviewer", ["APPROVED", "CHANGES_REQUESTED"], None),
                ("habich-web", ["APPROVED"], None)):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            pr = routes[f"{root}/pulls/42"]
            pr["labels"] = []
            pr["user"] = {"login": "habich-web"}
            pr["head"]["ref"] = "agent/review-test"
            routes[f"{root}/pulls/42/reviews"] = [
                {"id": index + 1, "user": {"login": login}, "state": state,
                 "commit_id": "candidate", "author_association": "COLLABORATOR"}
                for index, state in enumerate(states)]
            routes[f"{root}/collaborators/reviewer/permission"] = {"permission": "write"}
            self.assertEqual(gate["evaluate"](get, repo, 42, solo=True, standing=True)[0],
                             expected, (login, states))

    def test_standing_review_permission_lookup_failure_blocks(self):
        repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
        pr = routes[f"{root}/pulls/42"]
        pr["labels"] = []
        pr["user"] = {"login": "habich-web"}
        pr["head"]["ref"] = "agent/review-test"
        routes[f"{root}/pulls/42/reviews"] = [
            {"id": 1, "user": {"login": "reviewer"}, "state": "APPROVED",
             "commit_id": "candidate", "author_association": "COLLABORATOR"}]
        def failed_permission(url):
            if "/collaborators/" in url:
                raise subprocess.CalledProcessError(403, "permission")
            return get(url)
        self.assertIsNone(gate["evaluate"](failed_permission, repo, 42,
                                           solo=True, standing=True)[0])

    def test_standing_opt_in_rejects_docs_only_and_other_factory(self):
        repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
        routes[f"{root}/pulls/42"]["labels"] = []
        routes[f"{root}/pulls/42"]["user"] = {"login": "habich-web"}
        routes[f"{root}/pulls/42"]["head"]["ref"] = "agent/docs-test"
        routes[f"{root}/pulls/42"]["changed_files"] = 1
        routes[f"{root}/pulls/42/files"] = [
            {"filename": "README.md", "status": "modified", "additions": 1,
             "deletions": 0, "patch": "@@ -0,0 +1 @@\n+Documentation"}]
        self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True, standing=True)[0])
        repo, root, routes, get, _ = self.solo_fixture("RETRO-FPS-FACTORY")
        routes[f"{root}/pulls/42"]["labels"] = []
        self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True, standing=True)[0])

    def test_standing_opt_in_rejects_untrusted_author_or_branch(self):
        for author, branch in (("other-user", "agent/test"), ("habich-web", "random/test")):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            pr = routes[f"{root}/pulls/42"]
            pr["labels"] = []
            pr["user"] = {"login": author}
            pr["head"]["ref"] = branch
            self.assertIsNone(gate["evaluate"](get, repo, 42, solo=True, standing=True)[0])

    def test_standing_opt_in_main_blocks_until_review_verifier_exists(self):
        for mode, expected in (("", 0), ("false", 0), ("TRUE", 0), ("true", 0)):
            repo, root, routes, get, _ = self.solo_fixture("RETRO-PLATFORM-FACTORY")
            pr = routes[f"{root}/pulls/42"]
            pr["labels"] = []
            pr["user"] = {"login": "habich-web"}
            pr["head"]["ref"] = "agent/issue-192-test"
            routes[f"{root}/pulls"] = [pr]
            writes = []
            def mock_api(path, method="GET", fields=()):
                if method == "PUT":
                    writes.append((path, dict(fields)))
                    return {"merged": True}
                return get(path)
            with patch.dict(gate, {"api": mock_api}), patch.dict(os.environ, {
                    "GH_REPO": repo, "SOLO_MAINTAINER_MODE": "true",
                    "STANDING_OWNER_OPT_IN": mode}):
                gate["main"]()
            self.assertEqual(len(writes), expected, mode)
            if expected:
                self.assertEqual(writes[0][1]["sha"], "candidate")

    def test_solo_exact_sha_merge_call_only_after_explicit_mode_and_full_gate(self):
        for mode, expected in (("", 0), ("false", 0), ("TRUE", 0), ("true", 1)):
            repo, root, routes, get, calls = self.solo_fixture()
            writes = []
            routes[f"{root}/pulls"] = [routes[f"{root}/pulls/42"]]
            def mock_api(path, method="GET", fields=()):
                if method == "PUT":
                    writes.append((path, dict(fields)))
                    return {"merged": True}
                return get(path)
            old = gate["api"]
            try:
                gate["api"] = mock_api
                with patch.dict(os.environ, {"GH_REPO": repo, "SOLO_MAINTAINER_MODE": mode}, clear=False):
                    gate["main"]()
            finally:
                gate["api"] = old
            self.assertEqual(len(writes), expected, mode)
            if expected:
                self.assertEqual(writes, [(f"{root}/pulls/42/merge",
                                         {"sha": "candidate", "merge_method": "squash"})])


if __name__ == "__main__":
    unittest.main()
