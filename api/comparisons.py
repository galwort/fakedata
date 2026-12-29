"""Optional homepage pair selection. Scoring and publication never depend on it."""
from functools import lru_cache
import json
import logging
from pathlib import Path
import re
from statistics import mean, median

if __package__:
    from .topic_catalog import WITHDRAWN_TOPICS
else:
    from topic_catalog import WITHDRAWN_TOPICS


# Require a field of public work in common. Don't match on nationality, birth
# dates, awards or generic description words such as "former" and "player".
OCCUPATIONS = {
    word: group.split()[0]
    for group in (
        "actor actress", "director filmmaker", "singer songwriter vocalist",
        "musician guitarist pianist drummer", "composer", "rapper", "comedian",
        "dancer", "painter", "sculptor", "architect", "photographer",
        "writer novelist author", "poet", "playwright", "screenwriter", "journalist",
        "politician statesman stateswoman", "president", "diplomat", "activist",
        "pope", "king queen monarch", "emperor empress", "revolutionary", "general",
        "economist", "entrepreneur businessman businesswoman", "lawyer", "inventor",
        "physicist astrophysicist", "mathematician", "astronomer", "chemist",
        "biologist microbiologist", "biochemist", "geneticist", "immunologist",
        "physician doctor", "neuroscientist", "psychologist", "philosopher",
        "historian", "engineer", "astronaut", "footballer soccer", "basketball",
        "tennis", "baseball", "cricketer cricket", "boxer", "wrestler",
    )
    for word in group.split()
}


def occupation(description):
    # Use the first recognized occupation, so a retired athlete who later
    # started a business is compared to another athlete, not a random CEO.
    for word in re.findall('[a-z]+', description.lower()):
        if word in OCCUPATIONS:
            return OCCUPATIONS[word]
    return None


@lru_cache(maxsize=1)
def profiles():
    return json.loads(Path(__file__).with_name('comparison_seed.json').read_text(encoding='utf-8'))


def profile_partner(kind, candidate, keys, runs):
    """Compare the six displayed axes using all three runs from each model."""
    group = (candidate['country'] if kind == 'places'
             else occupation(candidate.get('description', '')) or occupation(candidate.get('hint', '')))
    if not group:
        return None
    archive = profiles()[kind]
    width = len(keys)
    values = [mean(runs[keys.index(axis)::width]) for axis in archive['axes']]
    best, partner = 0, None
    for other_id, scores in archive['groups'].get(group, {}).items():
        if candidate['id'] == other_id:
            continue
        gaps = [a - b for a, b in zip(values, scores)]
        # Similar on half of the chart, but each leads on a different axis.
        # Cap the boost from extremes so a single outlier doesn't always win.
        small, large = sorted((max(gaps), -min(gaps)))
        closest = sorted(map(abs, gaps))[:3]
        if small < 12 or large < 23 or closest[-1] > 8:
            continue
        strength = min(small, 25) + min(large, 30) - sum(closest)
        if strength > best:
            best, partner = strength, other_id
    return partner


def trend_strength(a, b):
    """Look for sustained reversals and gaps opening or closing over time."""
    gaps = [100 * (x - y) for x, y in zip(a, b)]
    # Five-year medians stop a one-year spike or a string of tiny crossings
    # from looking like a reversal. Values below are percentage points.
    windows = [median(gaps[i:i + 5]) for i in range(len(gaps) - 4)]
    high, low = max(windows), min(windows)
    if high >= 8 and low <= -8 and high - low >= 24:
        return high - low
    near, far = sorted((abs(windows[0]), abs(windows[-1])))
    if near <= 7 and far - near >= 20:
        return far - near
    return 0


@lru_cache(maxsize=1)
def thing_series():
    """Historical means come from the same model runs as the homepage."""
    path = Path(__file__).with_name('thing_comparison_seed.json')
    return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {}


def thing_partner(db, topic, series, candidates):
    """Compare the published means of up to five embedding neighbors."""
    if not isinstance(candidates, list):
        return None
    ids = list(dict.fromkeys(key for key in candidates if isinstance(key, str)
                            and key != topic and key not in WITHDRAWN_TOPICS
                            and re.fullmatch('[a-z0-9-]+', key)))[:5]
    if not ids:
        return None
    seed = thing_series()
    peers = {key: seed[key] for key in ids if key in seed}
    missing = [key for key in ids if key not in seed]
    if missing:
        # New Things store their six-run mean on the topic itself. An optional
        # live read must never replace a historical mean with a legacy score.
        refs = [db.collection('topics').document(key) for key in missing]
        try:
            for snapshot in db.get_all(refs, field_paths=['homeSeries'], retry=None, timeout=3):
                if snapshot.id in missing:
                    peers[snapshot.id] = (snapshot.to_dict() or {}).get('homeSeries')
        except Exception as error:
            logging.warning('Skipped live Thing comparisons (%s)', type(error).__name__)

    ranked = []
    for index, key in enumerate(ids):
        other = peers.get(key)
        if (not isinstance(other, list) or len(other) != 41
                or not all(type(x) in (float, int) and 0 <= x <= 1 for x in other)):
            continue
        strength = trend_strength(series, other)
        if strength:
            ranked.append((strength, -index, key))
    return max(ranked)[2] if ranked else None


def attach(document, choose, *args):
    """A missing seed or timed-out read must not hold up an otherwise good entry."""
    try:
        partner = choose(*args)
        if partner:
            document['comparisonId'] = partner
    except Exception as error:
        logging.warning('Skipped homepage comparison (%s)', type(error).__name__)
