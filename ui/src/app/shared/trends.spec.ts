import { FIRST_YEAR, seriesFor } from './trends';

describe('Historical scores', () => {
  it('uses a mistyped year only when no record has a 2011 score', () => {
    const legacy = { '20111': 0.7 };
    const index = 2011 - FIRST_YEAR;
    expect(seriesFor([legacy])[index]).toBe(0.7);
    expect(seriesFor([legacy, { '2011': 0 }])[index]).toBe(0);
    expect(seriesFor([legacy])[index + 1]).toBe(0);
  });
});
