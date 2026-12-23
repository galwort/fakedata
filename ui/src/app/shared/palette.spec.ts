import { topicTitle } from './palette';

describe('Thing labels', () => {
  it('repairs legacy word boundaries and preserves ordinary compounds', () => {
    expect(topicTitle('sportsrivalries')).toBe('sports rivalries');
    expect(topicTitle('sports-rivalries')).toBe('sports rivalries');
    expect(topicTitle('sportsmanship')).toBe('sportsmanship');
    expect(topicTitle('renewable_energy-technologies')).toBe('renewable energy technologies');
    expect(topicTitle('self-driving-cars')).toBe('self-driving cars');
    expect(topicTitle('wellbeing')).toBe('well-being');
  });

  it('preserves acronyms and proper names even in the middle of a sentence', () => {
    expect(topicTitle('ai')).toBe('AI');
    expect(topicTitle('tv')).toBe('TV');
    expect(topicTitle('lgbtq_rights')).toBe('LGBTQ rights');
    expect(topicTitle('super-bowl')).toBe('Super Bowl');
    expect(topicTitle('american-football')).toBe('American football');
    expect(topicTitle('germany')).toBe('Germany');
  });
});
