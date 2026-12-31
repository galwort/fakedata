// Helpers for turning relevance records into series and sparklines.

export const FIRST_YEAR = 1980;
export const LAST_YEAR = 2020;
export const MIN_MATCH = 0.5;
export const FRONTIER_MODELS = ['gpt-6.2-astra', 'claude-fable-5-2'];

export type Relevance = Record<string, unknown>;

export function modelId(record: Relevance): string {
  const model = record['model'];
  return typeof model === 'string' ? model.trim() : '';
}

// Preserve Firestore order. All also includes legacy estimates with no named model.
export function selectedRuns(records: Relevance[], models: string[]): Relevance[] {
  return models.length ? records.filter(record => models.includes(modelId(record))) : records;
}

// Filter after checking coverage: selecting just GPT-4o on a rescored Thing
// must still average all its runs. Older, unrescored Things keep their history.
export function seriesFor(records: Relevance[], models: string[] = []): number[] {
  const runs = selectedRuns(records, models);
  if (!records.some(record => FRONTIER_MODELS.includes(modelId(record)))) return legacySeries(runs);

  // Each model gets one vote, including where GPT-4o ran more than three times.
  const groups = new Map<string, Relevance[]>();
  for (const run of runs) {
    const model = modelId(run);
    const group = groups.get(model) ?? [];
    group.push(run);
    groups.set(model, group);
  }

  const series: number[] = [];
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
    let sum = 0;
    let count = 0;
    for (const group of groups.values()) {
      let total = 0;
      let n = 0;
      for (const run of group) {
        const value = run[year] ?? (year === 2011 ? run['20111'] : undefined);
        if (typeof value === 'number' && Number.isFinite(value)) {
          total += value;
          n++;
        }
      }
      if (n) {
        sum += total / n;
        count++;
      }
    }
    // Round away floating-point noise so equal peaks keep the earliest year.
    series.push(count ? +(sum / count).toFixed(12) : 0);
  }
  return series;
}

// Legacy records can each cover a subset of years. The first value wins.
function legacySeries(records: Relevance[]): number[] {
  const series: number[] = [];
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
    const record = records.find((r) => r[year] !== undefined);
    // Three historical runs stored 2011 as "20111". Prefer a correctly
    // keyed estimate whenever one is available.
    const legacy = year === 2011 && !record
      ? records.find((r) => r['20111'] !== undefined)?.['20111']
      : undefined;
    series.push(Number(record ? record[year] : legacy ?? 0));
  }
  return series;
}

// Population standard deviation of the annual changes. Their mean is the
// slope between the endpoints, so a steady climb is as smooth as a flat line.
export function volatility(series: readonly number[]): number {
  const years = series.length - 1;
  if (years < 2) return 0;
  const slope = (series[years] - series[0]) / years;
  let sum = 0;
  for (let i = 1; i <= years; i++) {
    const change = series[i] - series[i - 1];
    sum += (change - slope) ** 2;
  }
  return Math.sqrt(sum / years);
}

// Map a 0–1 series onto a small polyline for inline SVG sparklines.
export function sparkline(series: number[]) {
  const w = 120;
  const h = 36;
  const pad = 3;
  const step = (w - pad * 2) / (series.length - 1);
  const coords = series.map((v, i) => {
    const x = pad + i * step;
    const y = pad + (1 - Math.max(0, Math.min(1, v))) * (h - pad * 2);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });
  const [endX, endY] = coords[coords.length - 1];
  return {
    points: coords.map(([x, y]) => `${x},${y}`).join(' '),
    endX,
    endY,
  };
}

// Pearson correlation between two equal-length series, or null when either
// side is flat (zero variance) and the statistic is undefined.
export function pearson(a: number[], b: number[]): number | null {
  const n = a.length;
  if (n < 2 || b.length !== n || a.every(v => v === a[0]) || b.every(v => v === b[0])) return null;
  const meanA = a.reduce((s, v) => s + v, 0) / n;
  const meanB = b.reduce((s, v) => s + v, 0) / n;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  const r = cov / Math.sqrt(varA * varB);
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : null;
}
