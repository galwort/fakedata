#!/usr/bin/env python3
"""Rebuild public, minimal laureate profiles from the official Nobel Prize API."""
import argparse
import json
from datetime import date
from pathlib import Path
from urllib.parse import urlencode, urlparse
from subprocess import check_output

BASE = "https://api.nobelprize.org/2.1/laureates"

def registry():
    records, seen, offset = [], set(), 0
    expected = None
    while expected is None or offset < expected:
        url = BASE + "?" + urlencode({"limit": 1000, "offset": offset})
        page = json.loads(check_output(["curl", "-fsSL", "--max-time", "30", url]))
        expected = page["meta"]["count"] if expected is None else expected
        if page["meta"]["count"] != expected or page["meta"]["offset"] != offset:
            raise ValueError("Source dataset shifted during download. Retry.")
        batch = page["laureates"]
        if not batch:
            raise ValueError("Unexpected empty page.")
        for item in batch:
            ident = item["id"]
            if ident in seen:
                raise ValueError(f"Duplicate source ID: {ident}")
            seen.add(ident)
            name = (item.get("knownName") or {}).get("en")
            if not name or "orgName" in item:
                continue
            awards = []
            for prize in item.get("nobelPrizes", []):
                facts = next((link.get("href") for link in prize.get("links", [])
                              if "laureate facts" in link.get("class", [])), "")
                url = facts or f"https://www.nobelprize.org/laureate/{ident}"
                if urlparse(url).netloc != "www.nobelprize.org" or urlparse(url).scheme != "https":
                    raise ValueError(f"Unexpected source link for {ident}")
                awards.append({
                    "year": int(prize["awardYear"]),
                    "field": prize["category"]["en"],
                    "portion": (prize.get("portion") or None),
                    "source": url,
                })
            if awards:
                records.append({"id": ident, "name": name, "awards": sorted(awards, key=lambda value: (value["year"], value["field"]))})
        offset += len(batch)
    if offset != expected:
        raise ValueError("Did not reconcile upstream total.")
    return {"source": BASE, "retrieved": date.today().isoformat(), "registryEntries": offset,
            "people": sorted(records, key=lambda r: (r["name"].casefold(), r["id"]))}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    payload = registry()
    temp = args.output.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temp.replace(args.output)
    print(f'{len(payload["people"])} people of {payload["registryEntries"]} entries; '
          f'{sum(len(row["awards"]) for row in payload["people"])} award records.')
