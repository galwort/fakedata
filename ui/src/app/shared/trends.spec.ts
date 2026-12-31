import { FIRST_YEAR, pearson, seriesFor, volatility } from './trends';

describe('Annual volatility', () => {
  it('gives flat, steadily rising and steadily falling lines zero volatility', () => {
    expect(volatility([.5, .5, .5])).toBe(0);
    expect(volatility([.1, .3, .5, .7])).toBeCloseTo(0, 12);
    expect(volatility([1, .75, .5, .25, 0])).toBe(0);
  });

  it('measures the spread of yearly changes around the trend', () => {
    // +30 and −10 percentage points deviate from the mean change by 20 each.
    expect(volatility([.2, .5, .4])).toBeCloseTo(.2, 12);
    expect(volatility([.2, .4, .2])).toBeCloseTo(.2, 12);
  });
});

describe('Historical scores', () => {
  it('uses a mistyped year only when no record has a 2011 score', () => {
    const legacy = { '20111': 0.7 };
    const index = 2011 - FIRST_YEAR;
    expect(seriesFor([legacy])[index]).toBe(0.7);
    expect(seriesFor([legacy, { '2011': 0 }])[index]).toBe(0);
    expect(seriesFor([legacy])[index + 1]).toBe(0);
  });
});

describe('Pearson correlation', () => {
  it('measures the pattern independently of offset or positive scale', () => {
    expect(pearson([2, 3, 5], [15, 17, 21])).toBeCloseTo(1, 12);
    expect(pearson([2, 3, 5], [90, 80, 60])).toBeCloseTo(-1, 12);
  });

  it('rejects undefined correlations', () => {
    expect(pearson([], [])).toBeNull();
    expect(pearson([1, 2], [2, 3, 4])).toBeNull();
    expect(pearson([1, 2, 3], [0.1, 0.1, 0.1])).toBeNull();
    expect(pearson([1, NaN, 2], [1, 3, 2])).toBeNull();
  });
});
