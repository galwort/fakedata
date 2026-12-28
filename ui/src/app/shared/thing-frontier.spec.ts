import { archivedThingRuns, mergeThingRuns } from './thing-frontier';
import { FIRST_YEAR, modelId, seriesFor } from './trends';

describe('Thing model scores', () => {
  const astra = 'gpt-6.2-astra';
  const fable = 'claude-fable-5-2';
  const legacy = 'gpt-4o';
  const packed = (a: number, b: number, c: number) =>
    [a, b, c].reduce<number[]>((all, n) => all.concat(Array(41).fill(n)), []);
  const fixture = {
    firstYear: FIRST_YEAR, models: [astra, fable],
    scores: { sample: [packed(15, 30, 45), packed(60, 90, 90)] },
    legacyMean: { sample: Array(41).fill(10) },
  };
  const historical = [0, 0, 0, 0, 0, .6].map(score => ({
    topic: 'sample', model: legacy, 1980: score, 2020: score, 20111: score,
  }));

  it('gives one vote per model and includes every GPT-4o run when filtering', () => {
    const runs = mergeThingRuns('sample', historical, fixture);
    expect(runs.length).toBe(12);
    expect(runs.filter(r => modelId(r) === legacy)).toEqual(historical);
    expect(seriesFor(runs, [legacy])[0]).toBeCloseTo(.1);
    expect(seriesFor(runs, [astra])).toEqual(Array(41).fill(.3));
    expect(seriesFor(runs, [fable])).toEqual(Array(41).fill(.8));
    expect(seriesFor(runs, [astra, fable])).toEqual(Array(41).fill(.55));
    expect(seriesFor(runs)[0]).toBeCloseTo(.4);
    expect(seriesFor(runs)[2011 - FIRST_YEAR]).toBeCloseTo(.4);
    expect(seriesFor(runs)[40]).toBeCloseTo(.4);
    expect(seriesFor(runs)[1]).toBeCloseTo(.55);
    expect(seriesFor(archivedThingRuns('sample', fixture))).toEqual(Array(41).fill(.4));
  });

  it('uses complete live model sets once, and replaces partial copies with intact bundled runs', () => {
    const runs = mergeThingRuns('sample', historical.slice(0, 4), fixture);
    const partial = runs.filter(r => modelId(r) !== fable).concat(runs[9]);
    expect(mergeThingRuns('sample', partial, fixture)).toEqual(runs);
    expect(mergeThingRuns('sample', runs, fixture)).toEqual(runs);
    const incomplete = [...runs.slice(0, -1), { model: fable, 1980: .05 }];
    expect(mergeThingRuns('sample', incomplete, fixture)).toEqual(runs);
    const updated = [...runs.slice(0, -1), { ...runs[runs.length - 1], 1980: .05 }];
    expect(mergeThingRuns('sample', updated, fixture)).toEqual(updated);
    expect(runs.length).toBe(10);
  });

  it('leaves older pages alone until rescored and supports purely live additions', () => {
    expect(mergeThingRuns('post-snapshot', historical, fixture)).toBe(historical);
    expect(seriesFor(historical)[0]).toBe(0);
    const daily = [{ model: astra, 1980: .2 }, { model: astra, 1980: .6 }, { model: fable, 1980: 1 }];
    expect(seriesFor(mergeThingRuns('daily', daily, fixture))[0]).toBeCloseTo(.7);
    expect(archivedThingRuns('daily', fixture)).toEqual([]);
  });
});
