"""Fail closed when proposed topics cannot be reviewed against the catalog."""
import math
import re
from difflib import SequenceMatcher

if __package__ == "topics":  # Isolated Azure worker
    import activity
    from topic_catalog import WITHDRAWN_TOPICS
else:
    from api import activity
    from api.topic_catalog import WITHDRAWN_TOPICS


NEIGHBORS = 5
JUDGE_BATCH = 8

# Existing IDs also identify prior score runs. Use the corrected spelling
# for prompts and comparisons without renaming any Firestore documents.
LABEL_ALIASES = {"sportsrivalries": "sports-rivalries", "wellbeing": "well-being"}

# Exact names from the three confirmed November 27 cleanup decisions.
# Absent topics have no embedding in the live catalog, so the similarity
# review alone cannot prevent them from being generated again. Do not
# populate this set from proposals, holds or a catalog diff.
RETIRED_SLUGS = frozenset({
    "ancient-migration-pathways",
    "ancient-philosophical-schools-in-modern-contexts",
    "artificial-intelligence",
    "celebrations",
    "cognitive-dissonance-in-modern-societies",
    "conflicts",
    "cultural-technology-integration",
    "economic-policies",
    "election",
    "environmental-crises",
    "geopolitical-conflicts",
    "global-conflicts",
    "healthcare-innovations",
    "humanity-and-morality",
    "innovations",
    "intergalactic-travel-feasibility",
    "leadership-transitions",
    "legal-reforms",
    "multidimensional-sustainability",
    "multidisciplinary-health-approaches",
    "multigenerational-knowledge-transference",
    "multiverse-theory-explorations",
    "negotiations",
    "philosophical-musings-on-time-and-space",
    "publichealth",
    "quantum-mind-theories",
    "regulations",
    "reunions",
    "scientific-discovery",
    "time-perception-in-cultural-contexts",
    "universal-theory-of-cooperation",
})


def normalized_slug(value):
    """Normalize only generated labels. Never rewrite an existing catalog ID."""
    if not isinstance(value, str):
        return ""
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def candidate_slug(value):
    slug = normalized_slug(value)
    return "" if slug in RETIRED_SLUGS else LABEL_ALIASES.get(slug, slug)


def surface(value):
    return LABEL_ALIASES.get(value, value).replace("-", " ")

def indexed_embeddings(items, count):
    """Bind provider vectors to their actual inputs, not response order."""
    by_index = {}
    for item in items:
        index = item.index
        if type(index) is not int or not 0 <= index < count or index in by_index:
            raise ValueError("Incorrect or duplicate embedding index")
        by_index[index] = item.embedding
    if len(by_index) != count:
        raise ValueError("Topic embedding response incomplete")
    return [by_index[i] for i in range(count)]


def valid_vectors(texts, vectors):
    if len(texts) != len(vectors) or not vectors or not vectors[0]:
        raise ValueError("Topic embedding response incomplete")
    dims = len(vectors[0])
    unit = {}
    for slug, values in zip(texts, vectors):
        if len(values) != dims or not all(
            type(x) in (int, float) and math.isfinite(x) for x in values
        ):
            raise ValueError("Invalid topic embedding")
        magnitude = math.hypot(*values)
        if not magnitude or not math.isfinite(magnitude):
            raise ValueError("Invalid topic embedding magnitude")
        unit[slug] = tuple(x / magnitude for x in values)
    return unit

def initials(slug):
    words = surface(slug).split()
    if 2 <= len(words) <= 6 and all(w.isascii() and w.isalpha() for w in words):
        return "".join(w[0].lower() for w in words)
    return None

def shortlist(topic, refs, unit):
    target = unit[topic]
    ranked = sorted(refs, key=lambda r: (-sum(x*y for x,y in zip(target, unit[r])), r))
    lexical = sorted(refs, key=lambda r: (-SequenceMatcher(None, surface(topic), surface(r)).ratio(), r))
    # Don't let dense catalogs hide obvious abbreviation candidates. Candidate
    # aliases are suggestions to the judge, not automatic equivalences.
    abbreviation = initials(topic)
    acronyms = ([abbreviation] if abbreviation in refs else [])
    if 2 <= len(topic) <= 6 and topic.isascii() and topic.isalpha():
        expansions = [r for r in ranked if initials(r) == topic.lower()]
        acronyms.extend(expansions[:3])
    return list(dict.fromkeys(acronyms + ranked[:NEIGHBORS] + lexical[:2]))

def review_topics(pools, existing, embed, judge, limit=3, *, comparison_peers=None):
    """Review both sources in order; exact catalog hits never reach the judge."""
    base = list(dict.fromkeys(existing))
    catalog = {surface(slug) for slug in base}
    seen = set()
    sources = {0: "catalog", 1: "news"}
    candidates = []
    for source, pool in enumerate(pools):
        for topic in pool:
            if not topic:
                continue
            label = surface(topic)
            if label in catalog or label in seen:
                reason = "already_cataloged" if label in catalog else "duplicate_proposal"
                activity.record("things", "rejected", topic, reason, source=sources.get(source, ""))
                continue
            seen.add(label)
            candidates.append((source, topic))
    accepted = [[] for _ in pools]
    if not candidates:
        return accepted
    try:
        verdicts, norms, jobs = _review_candidates(base, candidates, embed, judge)
    except Exception:
        # A malformed batch invalidates the entire review, including earlier batches.
        for source, topic in candidates:
            activity.record("things", "skipped", topic, "review_failed", source=sources.get(source, ""))
        raise
    for idx, (source, topic) in enumerate(candidates):
        if verdicts[idx] != "distinct":
            activity.record("things", "rejected", topic, verdicts[idx], source=sources.get(source, ""))
        elif len(accepted[source]) >= limit:
            activity.record("things", "skipped", topic, "source_limit", source=sources.get(source, ""))
        else:
            accepted[source].append(topic)
            if comparison_peers is not None:
                # Reuse the admission vectors. Lexical or acronym neighbors
                # alone don't qualify, and pending proposals aren't partners.
                similarities = [
                    (sum(x*y for x, y in zip(norms[topic], norms[key])), key)
                    for key in jobs[idx]['neighbors']
                    if key in base and key not in WITHDRAWN_TOPICS
                ]
                comparison_peers[topic] = [
                    key for similarity, key in sorted(similarities, reverse=True)
                    if similarity >= 0.4
                ][:NEIGHBORS]
    return accepted


def _review_candidates(base, candidates, embed, judge):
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
            if not isinstance(verdict,dict) or set(verdict) != {"index", "verdict", "match"}:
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
    return verdicts, norms, jobs
