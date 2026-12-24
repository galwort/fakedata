"""Pack a validated Terra export into deterministic, deployable icon archives.

Use with a roster keyed by kind-id and one matching Responses export per key
containing model and output_text. Never commit API responses or keys.
"""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "api"))
from illustrations import MODEL, svg


def pack(roster, accepted, output):
    groups = {"people": {}, "places": {}, "things": {}}
    for key, subject in sorted(roster.items()):
        kind, uid = subject["kind"], subject["id"]
        if (kind not in groups or not re.fullmatch(r"[A-Za-z0-9_-]+", uid)
                or key != kind + "-" + uid):
            raise ValueError("Unexpected subject key")
        record = json.loads((accepted / (key + ".json")).read_bytes())
        if record["model"] != MODEL:
            raise ValueError("Incorrect model for " + key)
        groups[kind][uid] = svg(subject, json.loads(record["output_text"]))

    output.mkdir(parents=True, exist_ok=True)
    manifest = {"model": MODEL, "things": list(groups["things"]), "parts": []}
    for kind, icons in groups.items():
        items = list(icons.items())
        for offset in range(0, len(items), 450):
            part = dict(items[offset:offset+450])
            raw = json.dumps(part, ensure_ascii=False, separators=(",", ":")).encode()
            filename = f"{kind}-{offset//450}.json.gz"
            (output / filename).write_bytes(gzip.compress(raw, mtime=0))
            manifest["parts"].append(dict(file=filename, count=len(part), sha256=sha256(raw).hexdigest()))
        print(kind, len(icons))
    (output / "index.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roster", type=Path)
    parser.add_argument("accepted", type=Path)
    args = parser.parse_args()
    pack(json.loads(args.roster.read_bytes()), args.accepted, ROOT / "ui" / "icons")
