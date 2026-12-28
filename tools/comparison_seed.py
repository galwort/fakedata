"""Build the daily comparison index from the same scores and axes as the UI."""
from base64 import b64decode
import json
from pathlib import Path
import re
from statistics import mean
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from api.comparisons import occupation

UI = ROOT / 'ui/src'


def asset(path):
    return json.loads((UI / 'assets' / path).read_text(encoding='utf-8'))


def profile_index(kind):
    traits = UI / 'app/pages' / kind / (kind + '-traits.ts')
    defaults = traits.read_text(encoding='utf-8').split('_DEFAULTS:', 1)[1].split('];', 1)[0]
    axes = re.findall(r"'([a-z_]+)'", defaults)
    if len(set(axes)) != 6:
        raise ValueError('Expected six default axes for ' + kind)
    return {'axes': axes, 'groups': {}}


def build():
    people = profile_index('people')
    descriptions = asset('people/descriptions.json')
    rows = {}
    for source in ('people/scores.json', 'people/everyday.json'):
        data = asset(source)
        width = len(data['traits'])
        for key, *blocks in data['rows']:
            models = [b64decode(block, validate=True) for block in blocks]
            for i, trait in enumerate(data['traits']):
                if trait in people['axes']:
                    value = mean(mean(model[i::width]) for model in models)
                    rows.setdefault(key, {})[trait] = round(value, 2)

    for person in asset('people/registry.json')['people']:
        key = person['id']
        role = occupation(descriptions.get(key, ''))
        if role:
            people['groups'].setdefault(role, {})[key] = [rows[key][axis] for axis in people['axes']]

    places = profile_index('places')
    data = asset('places/scores.json')
    keys = [question['key'] for question in data['questions']]
    for place in data['places']:
        key = place['id']
        models = [model['scores'][key] for model in data['models']]
        values = [round(mean(mean(run[keys.index(axis)] for run in model) for model in models), 2)
                  for axis in places['axes']]
        places['groups'].setdefault(place['country'], {})[key] = values
    return {'people': people, 'places': places}


if __name__ == '__main__':
    seed = json.dumps(build(), ensure_ascii=False, separators=(',', ':'))
    (ROOT / 'api/comparison_seed.json').write_text(seed + '\n', encoding='utf-8')
