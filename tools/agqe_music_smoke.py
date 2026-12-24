"""Offline smoke fixture for the shared AGQE music API; not generated gameplay evidence."""
import argparse
import types
import json
from pathlib import Path
import subprocess

PIN = "9920f1476770ecc8782d9728f7e2c09af5640520"

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("agqe_checkout", type=Path)
    args = parser.parse_args()
    root = args.agqe_checkout.resolve()
    head = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
    if head != PIN or subprocess.check_output(["git", "-C", str(root), "status", "--porcelain"], text=True).strip():
        raise SystemExit("NOT_VERIFIED: expected clean pinned AGQE checkout")
    source = subprocess.check_output(["git", "-C", str(root), "show", PIN + ":audio_quality.py"])
    module = types.ModuleType("agqe_audio_quality")
    exec(compile(source, "pinned:audio_quality.py", "exec"), module.__dict__)
    fixture = {"melodies": [[60, 62, 64, 65]], "rhythms": [[1, 2]],
               "instrument_manifest": {"schema_version": 1, "seed": 1,
                   "instruments": [{"id": "smoke", "provenance": "original-procedural",
                       "oscillator": "sine", "frequency_hz": 440, "gain": 0.5,
                       "envelope": {"attack_s": 0.1, "decay_s": 0.2,
                                    "sustain": 0.5, "release_s": 0.3}}]}}
    report = module.measure_music_fixture(fixture)
    print(json.dumps({"agqe_revision": head, "evidence_kind": "synthetic_smoke",
                      "runtime_quality": "NOT_VERIFIED", "report": report}, sort_keys=True))

if __name__ == "__main__":
    main()
