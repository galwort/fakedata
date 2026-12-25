import { FIRST_YEAR, pearson, seriesFor } from './trends';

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
