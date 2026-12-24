"""Build original, self-contained project icons from Terra vector primitives."""
import base64
from functools import lru_cache
import json
from pathlib import Path

from .vectors import PAINTS, accent, svg

ROOT = Path(__file__).resolve().parent
MODEL = "gpt-6.1-terra"
SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["layers"],
    "properties": {"layers": {"type": "array", "items": {
        "type": "object", "additionalProperties": False, "required": ["paint", "d"],
        "properties": {"paint": {"type": "string", "enum": list(PAINTS)}, "d": {"type": "string"}}
    }}}
}


@lru_cache(maxsize=1)
def reference():
    strip = (ROOT / "references/references.png").read_bytes()
    return "data:image/png;base64," + base64.b64encode(strip).decode("ascii")


def request(item, ceiling=7400):
    brief = (ROOT / "brief.txt").read_text(encoding="utf-8")
    if item["kind"] == "things":
        things = (ROOT / "things.txt").read_text(encoding="utf-8")
        brief = brief.replace("Geometry contract", things + "\nGeometry contract")
    data = json.dumps({**item, "accent": accent(item["id"])}, sort_keys=True,
                      ensure_ascii=False, separators=(",", ":"))
    return {
        "model": MODEL, "store": False, "reasoning": {"effort": "high"},
        "max_output_tokens": ceiling, "instructions": brief,
        "input": [{"role": "user", "content": [
            {"type": "input_image", "image_url": reference()},
            {"type": "input_text", "text": data}
        ]}],
        "text": {"format": {"type": "json_schema", "name": "glyph", "strict": True, "schema": SCHEMA}},
    }


def render(item, send):
    # Never trust model-authored XML, markup, external assets or paint strings.
    return svg(item, send(request(item)))
