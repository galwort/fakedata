"""Build the daily Thing comparison pool from the public three-model archive."""
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'ui/src/assets/thing-frontier.json'
DESTINATION = ROOT / 'api/thing_comparison_seed.json'
YEARS = 41


def build(archive):
    if archive['firstYear'] != 1980 or archive['models'] != ['gpt-6.2-astra', 'claude-fable-5-2']:
        raise ValueError('Unexpected Thing comparison models or years')
    if archive['scores'].keys() != archive['legacyMean'].keys():
        raise ValueError('Missing GPT-4o or frontier scores')

    result = {}
    for topic, models in archive['scores'].items():
        legacy = archive['legacyMean'][topic]
        if (len(legacy) != YEARS or any(type(n) not in (float, int) or not 0 <= n <= 100 for n in legacy)
                or len(models) != 2 or any(len(row) != YEARS * 3 for row in models)
                or any(type(n) is not int or not 0 <= n <= 100 for row in models for n in row)):
            raise ValueError(f'Invalid Thing comparison scores for {topic}')
        # Same three equal votes as the homepage. Every frontier row contains
        # three consecutive 41-year runs. GPT-4o already has one mean per year.
        values = []
        for year, previous in enumerate(legacy):
            total = previous + sum(sum(row[year::YEARS]) / 3 for row in models)
            values.append(round(total / 300, 12))
        result[topic] = values
    return result


if __name__ == '__main__':
    seed = build(json.loads(SOURCE.read_text(encoding='utf-8')))
    if len(seed) != 373:
        raise SystemExit('Expected the complete 373-Thing archive. No seed written.')
    DESTINATION.write_text(json.dumps(seed, sort_keys=True, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'Wrote {len(seed)} Thing comparisons to {DESTINATION.name}')
