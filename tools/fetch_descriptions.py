"""Fetch the original English Wikidata descriptions by ID, without scoring or generation."""
import json
from pathlib import Path
import re
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'ui/src/assets/people/descriptions.json'
HEADERS = {'User-Agent': 'FakeDataArchive/1.0 (https://github.com/galwort/fakedata; public descriptions)'}
DATABASE = 'https://firestore.googleapis.com/v1/projects/galwort-fakedata/databases/(default)/documents:runQuery'


def read(url, body=None):
    data = json.dumps(body).encode() if body else None
    headers = {**HEADERS, 'Content-Type': 'application/json'} if data else HEADERS
    with urlopen(Request(url, data=data, headers=headers), timeout=35) as response:
        return json.load(response)


def people():
    seed = json.loads((ROOT / 'api/subject_seed.json').read_text(encoding='utf-8'))
    ids = {p['id']: p['qid'] for p in seed['people']}
    for row in read(DATABASE, {'structuredQuery': {
            'from': [{'collectionId': 'people'}], 'select': {'fields': [{'fieldPath': 'qid'}]}}}):
        if 'document' in row:
            d = row['document']
            key = d['name'].split('/')[-1]
            if key == d['fields']['qid']['stringValue']:
                ids[key] = key
    if not all(re.fullmatch(r'Q[1-9]\d*', qid) for qid in ids.values()):
        raise ValueError('Invalid Wikidata ID')
    return ids


def fetch(batch):
    values = ' '.join('wd:' + qid for qid in batch)
    query = ('SELECT ?id ?description WHERE { VALUES ?id { ' + values + ' } '
             '?id schema:description ?description. FILTER(LANG(?description)="en") }')
    response = read('https://query.wikidata.org/sparql?' + urlencode({'format': 'json', 'query': query}))
    return {row['id']['value'].split('/')[-1]: row['description']['value']
            for row in response['results']['bindings']}


def by_id(ids):
    # The entity API also handles recently merged or redirected records.
    params = dict(action='wbgetentities', format='json', ids='|'.join(ids),
                  props='descriptions', languages='en', redirects='yes')
    data = read('https://www.wikidata.org/w/api.php?' + urlencode(params))
    return {key: item['descriptions']['en']['value'] for key, item in data['entities'].items()
            if 'en' in item.get('descriptions', {})}


def main():
    ids = people()
    descriptions = {}
    todo = sorted(set(ids.values()))
    for start in range(0, len(todo), 300):
        try:
            descriptions.update(fetch(todo[start:start + 300]))
        except (OSError, ValueError, KeyError) as exc:
            print('Query incomplete', type(exc).__name__, getattr(exc, 'code', None))
            break
        time.sleep(1)
    missing = sorted(set(todo) - descriptions.keys())
    for start in range(0, len(missing), 45):
        time.sleep(1)
        descriptions.update(by_id(missing[start:start + 45]))
    result = {key: descriptions[qid].strip() for key, qid in ids.items() if descriptions.get(qid)}
    if OUTPUT.exists():
        previous = json.loads(OUTPUT.read_text(encoding='utf-8'))
        result = {**{k: v for k, v in previous.items() if k in ids}, **result}
    if len(result) < .98 * len(ids):
        raise ValueError('Incomplete Wikidata response, leaving existing data intact')
    print('Descriptions', len(result), 'of', len(ids), 'missing:', sorted(set(ids)-result.keys()))
    OUTPUT.write_text(json.dumps(result, indent=2, sort_keys=True, ensure_ascii=False) + '\n',
                      encoding='utf-8')


if __name__ == '__main__':
    main()
