// Preserve stored IDs for filtering. Display the same names on lists and profiles.
const labels = new Map([
  ['gpt-6.2-astra', 'GPT-6.2 Astra'],
  ['claude-fable-5-2', 'Claude Fable 5.2'],
  ['gemini-4-carbon', 'Gemini 4 Carbon'],
  ['gpt-4o', 'GPT-4o'],
]);

export function modelLabel(id: string): string {
  return labels.get(id) ?? id;
}

export function mean(values: readonly (number | null | undefined)[]): number | undefined {
  let total = 0;
  let count = 0;
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value;
      count++;
    }
  }
  return count ? total / count : undefined;
}
