"""Smoke-test the real local browser entrypoint using installed headless Chrome.

Unlike the Node DOM mocks, this executes index.html and generator.js in an
actual browser engine. The captured PNG is evidence, not a visual-quality pass.
"""
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "browser-evidence"
OUT.mkdir(exist_ok=True)
URL = (ROOT / "index.html").as_uri()

browser = next((path for name in (
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
) if (path := shutil.which(name))), None)
if not browser:
    sys.exit("FAIL: no Google Chrome or Chromium available for actual-browser smoke")

COMMON = [
    browser, "--headless=new", "--disable-gpu", "--no-sandbox",
    "--hide-scrollbars", "--window-size=1280,720", "--virtual-time-budget=1500",
    "--disable-dev-shm-usage", "--no-first-run",
]

def run(args):
    result = subprocess.run(
        [*COMMON, *args, URL], text=True, capture_output=True,
        encoding="utf-8", errors="replace", timeout=50, check=False,
    )
    if result.returncode:
        print(result.stderr[-2000:])
        sys.exit(f"FAIL: Chrome exited with {result.returncode}")
    return result

dom = run(["--dump-dom"]).stdout
if not re.search(r"WORLD 1/3.*Sentinel", dom, flags=re.DOTALL):
    (OUT / "browser-smoke-dom.html").write_text(dom, encoding="utf-8")
    sys.exit("FAIL: browser JS did not replace initial status with a seeded gameplay status")
if "<canvas" not in dom or "prototype 0.7" not in dom:
    sys.exit("FAIL: canvas or version header missing from browser DOM")

screenshot = OUT / "platform-v07.png"
run([f"--screenshot={screenshot}"])
if not screenshot.is_file() or screenshot.stat().st_size < 12000:
    sys.exit("FAIL: browser screenshot missing or unusually small")
if screenshot.read_bytes()[:8] != b"\x89PNG\r\n\x1a\n":
    sys.exit("FAIL: screenshot is not a PNG image")
(OUT / "browser-smoke.txt").write_text(
    f"PASS: Chrome browser started with {URL}; gameplay DOM initialized; "
    f"PNG screenshot {screenshot.stat().st_size} bytes\n"
    "This is browser smoke evidence, not a full playthrough or an expert visual review.\n",
    encoding="utf-8"
)
print("PASS: actual Chrome DOM smoke and generated browser screenshot", screenshot)
