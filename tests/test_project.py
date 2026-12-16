from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ProjectSmokeTests(unittest.TestCase):
    def test_entrypoint_exists(self):
        self.assertTrue((ROOT / "index.html").is_file())

    def test_game_loop_and_generator(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for token in ("function makeWorld(", "function reset(", "function update(", "function draw(", "requestAnimationFrame(tick)", "function overlap("):
            with self.subTest(token=token):
                self.assertIn(token, html)

    def test_no_external_runtime_dependencies(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertNotIn("<script src=", html)
        self.assertNotIn("https://", html)

if __name__ == "__main__":
    unittest.main()
