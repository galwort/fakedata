export type SubjectKind = 'people' | 'places' | 'things';

export function iconSvg(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const svg = value.trim().replace(/^<\?xml\s[^>]*\?>\s*/i, '');
  // Unpaired surrogates would throw in encodeURIComponent.
  if (!/^<svg[\s>]/.test(svg) || !svg.endsWith('</svg>') || /[\uD800-\uDFFF]/u.test(svg)) return undefined;
  return svg;
}

// Reuse SVGs already fetched with topics on similar-trend cards.
const topicIcons = new Map<string, string>();
export function topicIcon(id: string, svg?: unknown): string | undefined {
  const icon = iconSvg(svg);
  if (icon) topicIcons.set(id, icon);
  return topicIcons.get(id);
}
