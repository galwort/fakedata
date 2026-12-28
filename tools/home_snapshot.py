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


def snapshot(topics, relevance, bundled):
    # Match seriesFor: first available estimate in document-ID order per year.
    series = defaultdict(dict)
    for _, run in sorted(relevance):
        scores = series[run['topic']]
        for key, value in run.items():
            if key.isdigit():
                scores.setdefault(key, float(value))
    for key, topic in sorted(topics):
        if not int(topic.get('runs', 0)) or key == 'ai-in-news-media':
            continue
        scores = series[key]
        if '2011' not in scores and '20111' in scores:
            scores['2011'] = scores['20111']
        values = [scores[str(year)] for year in range(1980, 2021)]
        if not all(0 <= v <= 1 for v in values):
            raise ValueError(f'Invalid scores for {key}')
        modified = datetime.fromisoformat(topic['modified_time'].replace('Z', '+00:00'))
        row = dict(id=key, modifiedMs=int(modified.timestamp() * 1000), values=values)
        for field in ('displayName', 'inlineName', 'comparisonId'):
            if topic.get(field):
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
