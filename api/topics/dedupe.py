"""Fail closed when proposed topics cannot be reviewed against the catalog."""
import math
from difflib import SequenceMatcher


NEIGHBORS = 5
JUDGE_BATCH = 8

def surface(value):
    return value.replace("-", " ")

def valid_vectors(texts, vectors):
    if len(texts) != len(vectors) or not vectors or not vectors[0]:
        raise ValueError("Topic embedding response incomplete")
    dims = len(vectors[0])
    unit = {}
    for slug, values in zip(texts, vectors):
        if len(values) != dims or not all(math.isfinite(x) for x in values):
            raise ValueError("Invalid topic embedding")
        magnitude = math.sqrt(sum(x * x for x in values))
        if not magnitude:
            raise ValueError("Zero topic embedding")
        unit[slug] = tuple(x / magnitude for x in values)
    return unit

def shortlist(topic, refs, unit):
    target = unit[topic]
    ranked = sorted(refs, key=lambda r: (-sum(x*y for x,y in zip(target, unit[r])), r))
    lexical = sorted(refs, key=lambda r: (-SequenceMatcher(None, surface(topic), surface(r)).ratio(), r))
    return list(dict.fromkeys(ranked[:NEIGHBORS] + lexical[:2]))

def review_topics(pools, existing, embed, judge, limit=3):
    """Review both sources in order; exact catalog hits never reach the judge."""
    base = list(dict.fromkeys(existing))
    seen = set(base)
    candidates = []
    for source, pool in enumerate(pools):
        for topic in pool:
            if topic and topic not in seen:
                seen.add(topic)
                candidates.append((source, topic))
    accepted = [[] for _ in pools]
    if not candidates:
        return accepted
    all_topics = base + [slug for _, slug in candidates]
    norms = valid_vectors(all_topics, embed([surface(x) for x in all_topics]))
    refs = list(base)
    jobs = []
    for i, (_, topic) in enumerate(candidates):
        jobs.append(dict(index=i, topic=topic, neighbors=shortlist(topic, refs, norms)))
        refs.append(topic)
    verdicts = {}
    for start in range(0, len(jobs), JUDGE_BATCH):
        batch = jobs[start:start+JUDGE_BATCH]
        response = judge(batch)
        requested = {x["index"]:x for x in batch}
        if not isinstance(response,list) or len(response) != len(batch):
            raise ValueError("Topic review incomplete")
        for verdict in response:
            if not isinstance(verdict,dict):
                raise ValueError("Invalid topic verdict")
            idx = verdict.get("index")
            result = verdict.get("verdict")
            match = verdict.get("match")
            if type(idx) is not int or idx not in requested or idx in verdicts:
                raise ValueError("Incorrect topic review index")
            if result == "duplicate":
                if match not in requested[idx]["neighbors"]:
                    raise ValueError("Duplicate match outside the shortlist")
            elif result not in ("distinct", "unsuitable", "uncertain") or match is not None:
                raise ValueError("Invalid topic review decision")
            verdicts[idx] = result
    for idx, (source, topic) in enumerate(candidates):
        if verdicts[idx] == "distinct" and len(accepted[source]) < limit:
            accepted[source].append(topic)
    return accepted
