"""Build the homepage's baseline from the same public Things and series as /things.

Only changed documents are read in the browser. Run this again to compact the
live tail periodically. New entries appear without having to run this script.
"""
from collections import defaultdict
from datetime import datetime
import json
from pathlib import Path
from urllib.request import Request, urlopen


UI = Path(__file__).resolve().parents[1] / 'ui'
WITHDRAWN_TOPICS = frozenset(json.loads((UI.parent / 'api/withdrawn_topics.json').read_text(encoding='utf-8')))
URL = 'https://firestore.googleapis.com/v1/projects/galwort-fakedata/databases/(default)/documents:runQuery'


def documents(collection):
    payload = {'structuredQuery': {'from': [{'collectionId': collection}]}}
    request = Request(URL, data=json.dumps(payload).encode(), headers={'Content-Type': 'application/json'})
    with urlopen(request, timeout=90) as response:
        for row in json.load(response):
            if 'document' in row:
                doc = row['document']
                fields = {k: next(iter(v.values())) for k, v in doc['fields'].items()}
                yield doc['name'].split('/')[-1], fields


def series_for(runs):
    # The browser overlays the static backfill by ID. Daily scores already
    # in Firestore use equal model weights, even with extra legacy runs.
    grouped = defaultdict(list)
    for run in runs:
        grouped[run.get('model', '').strip()].append(run)
    if not {'gpt-6.2-astra', 'claude-fable-5-2'}.intersection(grouped):
        scores = {}
        for run in runs:
            for key, value in run.items():
                if key.isdigit():
                    scores.setdefault(key, float(value))
        if '2011' not in scores and '20111' in scores:
            scores['2011'] = scores['20111']
        return [scores[str(year)] for year in range(1980, 2021)]

    values = []
    for year in range(1980, 2021):
        models = []
        for group in grouped.values():
            scores = [run.get(str(year), run.get('20111') if year == 2011 else None) for run in group]
            scores = [float(value) for value in scores if value is not None]
            if scores:
                models.append(sum(scores) / len(scores))
        if not models:
            raise ValueError(f'Incomplete relevance history in {year}')
        values.append(round(sum(models) / len(models), 12))
    return values


def snapshot(topics, relevance, bundled):
    series = defaultdict(list)
    for _, run in sorted(relevance):
        series[run['topic']].append(run)
    for key, topic in sorted(topics):
        if not int(topic.get('runs', 0)) or key in WITHDRAWN_TOPICS:
            continue
        values = series_for(series[key])
        if not all(0 <= v <= 1 for v in values):
            raise ValueError(f'Invalid scores for {key}')
        modified = datetime.fromisoformat(topic['modified_time'].replace('Z', '+00:00'))
        row = dict(id=key, modifiedMs=int(modified.timestamp() * 1000), values=values)
        for field in ('displayName', 'inlineName', 'comparisonId'):
            if topic.get(field) and (field != 'comparisonId' or topic[field] not in WITHDRAWN_TOPICS):
                row[field] = topic[field]
        if key not in bundled:
            row['icon'] = topic['icon_svg']
        yield row


if __name__ == '__main__':
    icons = json.loads((UI / 'icons/index.json').read_text())['things']
    topics = list(documents('topics'))
    items = list(snapshot(topics, documents('relevance'), icons))
    if len(items) < len(icons):
        raise ValueError('Incomplete Things archive')
    lines = [json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in items]
    (UI / 'src/assets/home-things.json').write_text('[\n' + ',\n'.join(lines) + '\n]\n', encoding='utf8')
    print(f'Wrote {len(items)} Things')
