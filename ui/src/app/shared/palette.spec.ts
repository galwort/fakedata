import { thingTabTitle, topicTitle, topicHeading, topicLabel } from './palette';

describe('Thing labels', () => {
  it('uses sentence spelling in the tab while keeping the standalone heading', () => {
    expect(thingTabTitle('opera')).toBe('data on opera');
    expect(thingTabTitle('black-holes', 'black holes')).toBe('data on black holes');
    expect(topicHeading('black-holes', 'Black holes')).toBe('Black holes');
    expect(thingTabTitle('microsoft')).toBe('data on Microsoft');
    expect(thingTabTitle('nfl')).toBe('data on NFL');
    expect(thingTabTitle('children-s-welfare')).toBe('data on children’s welfare');
    expect(thingTabTitle('history-of-rome', 'history of Rome')).toBe('data on history of Rome');
    expect(thingTabTitle('history-of-rome')).toBe('data on history of Rome');
  });

  it('capitalizes only the opening letter of saved Thing headings', () => {
    expect(topicHeading('quantum-computing', 'quantum computing')).toBe('Quantum computing');
    expect(topicHeading('us-history', ' history of the US ')).toBe('History of the US');
    expect(topicHeading('children-s-welfare', 'children’s welfare')).toBe('Children’s welfare');
    expect(topicHeading('ebay', 'eBay')).toBe('eBay');
    expect(topicLabel('quantum-computing', 'quantum computing')).toBe('quantum computing');
    expect(thingTabTitle('quantum-computing', 'quantum computing')).toBe('data on quantum computing');
  });

  it('preserves brand names and repairs historical slugs', () => {
    expect(topicHeading('children-s-welfare')).toBe('Children’s welfare');
    expect(topicHeading('women-s-soccer')).toBe('Women’s soccer');
    expect(topicHeading('us-china-relations')).toBe('US–China relations');
    expect(topicTitle('british-monarchy')).toBe('British monarchy');
    expect(topicHeading('us-politics', ' ')).toBe('US politics');
    expect(topicHeading('iphone-sales', 'iPhone sales')).toBe('iPhone sales');
    expect(topicTitle('uk-workers-rights', 'UK workers’ rights')).toBe('UK workers’ rights');
  });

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
