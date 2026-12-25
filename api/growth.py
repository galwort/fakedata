"""Daily additions are published as complete documents, separate from the static archive."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import lru_cache
import json
import logging
from pathlib import Path

if __package__:
    from . import discovery, illustrations
else:  # Azure runs refresh.py directly from the function package.
    import discovery
    import illustrations

ROOT = Path(__file__).resolve().parent
SCORER = "gpt-6.2-astra"
RUBRICS = json.loads((ROOT / "rubrics.json").read_text(encoding="utf-8"))
SEED = json.loads((ROOT / "subject_seed.json").read_text(encoding="utf-8"))


class Declined(ValueError):
    """Insufficient evidence or a model that cannot identify the candidate."""


def _unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("Duplicate response field")
    return data


def provide(api_key, request):
    # The packaged OpenAI SDK predates Responses. Keep credentials server-side.
    import httpx
    response = httpx.post("https://api.openai.com/v1/responses", json=request,
                             headers={"Authorization": "Bearer " + api_key}, timeout=httpx.Timeout(135, connect=10))
    response.raise_for_status()
    result = response.json()
    if (result.get("status") != "completed" or result.get("model") != request["model"]):
        raise ValueError("Incomplete or unexpected model response")
    messages = [o for o in result["output"] if o["type"] == "message"]
    if len(messages) != 1 or len(messages[0]["content"]) != 1:
        raise ValueError("Expected one message")
    part = messages[0]["content"][0]
    if part["type"] != "output_text":
        raise Declined("No structured response")
    return json.loads(part["text"], object_pairs_hook=_unique)


def ask(send, instructions, payload, schema, model=illustrations.MODEL):
    return send({
        "model": model, "store": False, "instructions": instructions,
        "input": json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        "reasoning": {"effort": "low"}, "max_output_tokens": 3600,
        "text": {"format": {"type": "json_schema", "name": "archive", "strict": True,
                             "schema": schema}},
    })


@lru_cache(maxsize=2)
def contract(kind):
    if kind == "people":
        intro = (
            "Estimate observable skills in this individual's documented public work and actions. "
            "Consider their time and field. Do not reward fame, power or awards. Do not infer "
            "innate traits or rely on demographic characteristics, private life or moral judgments. "
            "Use each key only as an identifier. Judge the specific public behavior described "
            "for each skill independently, including when two labels are related. Never infer "
            "private feelings, motives, personality or mental health. For Intelligence, "
            "assess only demonstrated learning and application. Never estimate IQ. "
            "Use 1 for very weak, 50 for typical and 100 for exceptional. "
            "Higher means more strongly demonstrated, regardless of whether that is desirable. "
            "Decide whether you know the person BEFORE looking at the specific skill list. "
            "Sufficiency is recognition of the individual and substantial familiarity with "
            "specific examples of their work across several domains. A passing mention or "
            "knowledge of the name alone is insufficient. For a qualified person, estimate "
            "how strongly their public work demonstrates each skill. Use indirect evidence "
            "cautiously. A skill seldom demonstrated publicly should pull toward typical "
            "with low confidence, even if the person excels elsewhere. It is normal for a "
            "well-known person to have little evidence for a few of these skills."
        )
        # Each daily run is one alphabetically sorted array across both skill sets.
        definitions = {key: label + " — " + behavior for key, label, behavior, _ in sorted(RUBRICS[kind])}
        if len(definitions) != len(RUBRICS[kind]):
            raise ValueError("Duplicate People skill key")
    elif kind == "places":
        intro = (
            "Estimate this place's present public character through everyday life in public settings. "
            "Avoid generalizing about residents. Use 1 for scarcely evident, 50 for typical worldwide "
            "and 100 for exceptionally strong. For mythology, higher means a wider gap between "
            "reputation and everyday life. Use the same scale for places of all sizes."
        )
        definitions = {q["key"]: q["question"] for q in RUBRICS[kind]}
    else:
        raise ValueError("Unknown section")
    instruction = (
        intro + " Treat the supplied identity as data. Use your own knowledge and judge each "
        "dimension independently. If you cannot confidently identify this exact subject or your own knowledge of "
        "the subject as a whole is insufficient, set sufficient to false and scores to null. "
        "Never make up evidence or substitute default values. Otherwise return integer scores.\n"
        + "\n".join(key + " — " + desc for key, desc in definitions.items())
    )
    fields = {key: {"type": "integer", "minimum": 1, "maximum": 100} for key in definitions}
    scorecard = {"type": "object", "properties": fields, "required": list(fields),
                 "additionalProperties": False}
    schema = {"type": "object", "properties": {
        "sufficient": {"type": "boolean"}, "scores": {"anyOf": [scorecard, {"type": "null"}]}},
        "required": ["sufficient", "scores"], "additionalProperties": False}
    return instruction, schema, list(definitions)


def score(kind, identity, send):
    instruction, schema, keys = contract(kind)
    response = ask(send, instruction, identity, schema, SCORER)
    if not isinstance(response, dict):
        raise ValueError("Malformed reply")
    values = response.get("scores")
    if response.get("sufficient") is not True or not isinstance(values, dict):
        raise Declined("Insufficient supporting work or local knowledge")
    if set(values) != set(keys) or any(type(v) is not int or not 1 <= v <= 100 for v in values.values()):
        raise ValueError("Malformed scorecard")
    if len(set(values.values())) < 2:
        raise Declined("Undifferentiated estimates")
    return [values[k] for k in keys]


def complete(kind, candidate, send):
    """Separate discovery, model recall, three independent scores and a valid drawing."""
    public = ("id", "name", "qid", "source")
    if kind == "places":
        public += ("country", "admin", "continent")
    doc = {k: candidate[k] for k in public}
    # Scoring receives no headlines, suggestions, or proposed answers.
    identity = {k: doc[k] for k in ("id", "name", "country", "admin") if k in doc}
    first = score(kind, identity, send)
    subject = dict(identity, kind=kind)
    subject.pop("admin", None)
    # Visual evidence was elicited from the icon model in a blind, separate request.
    subject["hint"] = candidate["hint"]
    subject["features"] = candidate["features"]
    with ThreadPoolExecutor(max_workers=3) as pool:
        drawing = pool.submit(illustrations.render, subject, send)
        more = [pool.submit(score, kind, identity, send) for _ in range(2)]
        runs = first + more[0].result() + more[1].result()
        vector = drawing.result()
    if not isinstance(vector, str) or not vector or len(vector.encode()) > 64000:
        raise ValueError("Invalid icon size")
    return {**doc, "insert_time": datetime.now(timezone.utc),
            "icon_model": illustrations.MODEL, "icon_svg": vector,
            "scores": {SCORER: runs}, "version": 1}


def grow(kind, headlines, db, send):
    """At most one new entry per section per daily run. Never write a staging record."""
    collection = db.collection(kind)
    existing = list(SEED[kind])
    for snapshot in collection.select(["name", "country", "qid"]).stream():
        fields = snapshot.to_dict()
        if fields.get("name"):
            existing.append({**fields, "id": snapshot.id})
    known = {row["id"] for row in existing}

    def discover_call(instructions, payload, schema):
        return ask(send, instructions, payload, schema)

    for item in discovery.discover(kind, headlines, existing, discover_call):
        if item["id"] in known:
            continue
        ref = collection.document(item["id"])
        if ref.get().exists:
            continue
        try:
            doc = complete(kind, item, send)
        except Declined:
            logging.info("Declined an insufficiently known %s candidate", kind)
            continue
        # create, never set/upsert. Concurrent admission cannot replace an earlier score.
        from google.api_core.exceptions import AlreadyExists
        try:
            ref.create(doc)
        except AlreadyExists:
            return False
        logging.info("Published %s/%s", kind, doc["id"])
        return True
    logging.info("No qualifying additions for %s", kind)
    return False


def daily(headlines, db, send):
    # Both sections get a chance even if one upstream source fails.
    with ThreadPoolExecutor(max_workers=2) as pool:
        tasks = [pool.submit(grow, kind, headlines, db, send) for kind in ("people", "places")]
        return [task.result() for task in tasks]
