"""Offline smoke fixture for the shared AGQE music API; not generated gameplay evidence."""
import argparse
import types
import json
from pathlib import Path
import subprocess

PIN = "de999306e29bf83ec22f89e9e66b98bcb4384035"

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("agqe_checkout", type=Path)
    parser.add_argument("--evidence", type=Path, help="External music evidence JSON; playback remains unverified")
    parser.add_argument("--generated", action="store_true", help="Measure actual seeded generator output, not playback")
    args = parser.parse_args()
    if args.generated and args.evidence is not None:
        parser.error("--generated and --evidence are mutually exclusive")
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
    revision = subprocess.check_output(["git", "-C", str(Path(__file__).resolve().parents[1]), "rev-parse", "HEAD"], text=True).strip()
    evidence = {"factory": "platform", "revision": revision, "seed": 1, "fixture": fixture}
    kind = "synthetic_smoke"
    if args.generated:
        factory_root = Path(__file__).resolve().parents[1]
        motifs = json.loads(subprocess.check_output(
            ["node", "-e", "const g=require('./generator.js'); console.log(JSON.stringify(['explore','boss'].map(m=>g.generateMusicMotif(1,m))))"],
            cwd=factory_root, text=True))
        fixture["melodies"] = [[n["midi"] for n in m["notes"]] for m in motifs]
        fixture["rhythms"] = [[n["ticks"] for n in m["notes"]] for m in motifs]
        fixture["instrument_manifest"]["instruments"] = [m["instrument"] for m in motifs]
        alignment = module.measure_music_pair_alignment(fixture["melodies"], fixture["rhythms"])
        if not alignment["all_aligned"]:
            raise SystemExit("Generated music note/duration mismatch")
        kind = "generated_motifs_and_instruments"
    if args.evidence is not None:
        evidence = json.loads(args.evidence.read_text(encoding="utf-8"))
        if not isinstance(evidence, dict) or evidence.get("factory") != "platform" or evidence.get("revision") != revision:
            raise SystemExit("NOT_VERIFIED: evidence factory or revision mismatch")
        kind = "external_unverified"
    report = module.measure_music_evidence(evidence)
    if report["runtime_quality"] != "NOT_VERIFIED" or report["promotion_authorized"] is not False:
        raise SystemExit("Unexpected evidence promotion")
    print(json.dumps({"agqe_revision": head, "evidence_kind": kind,
                      "runtime_quality": "NOT_VERIFIED", "report": report}, sort_keys=True))

if __name__ == "__main__":
    main()
