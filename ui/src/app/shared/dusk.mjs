// Both the archive unpacker and the live Firestore renderer use this palette.
// Columns: original accent, Dusk wash, subject, shadow, highlight.
const palette = [
  ['#008fd5', '#183347', '#6dc5ec', '#3188bd', '#c6e9f5'],
  ['#fc4f30', '#432827', '#fb816c', '#cd594b', '#ffd3be'],
  ['#e5ae38', '#3c3021', '#f4be62', '#c58b43', '#f6ddad'],
  ['#6d904f', '#26372b', '#9dcc85', '#609751', '#d3e8b8'],
  ['#810f7c', '#38263e', '#da91d8', '#9f5baa', '#f1cee5'],
];
const ink = '#13161b';

function mix(a, b, weight) {
  return '#' + [1, 3, 5].map(i => {
    const x = parseInt(a.slice(i, i + 2), 16);
    const y = parseInt(b.slice(i, i + 2), 16);
    return Math.round(weight * x + (1 - weight) * y).toString(16).padStart(2, '0');
  }).join('');
}

// An SVG loaded as an image inherits its host's color-scheme. Both variants
// travel together, avoiding a second request or a flash on theme changes.
// Only transform the project's vector format. Keep other artwork untouched.
export function themedIcon(svg, kind) {
  const start = svg.indexOf('<g transform=');
  const washTag = svg.match(/<path fill="#[a-f0-9]{6}" opacity="[^"]+" filter="[^"]+" d="[^"]+"\/>/)?.[0];
  if (!washTag || start < 0 || svg.includes('fd-dusk')) return svg;
  const shape = svg.slice(start, svg.lastIndexOf('</svg>'));
  const colors = palette.find(([base]) => shape.includes('fill="' + base + '"'));
  if (!colors) return svg;
  const [accent, wash, color, shade, light] = colors;
  const face = mix('#f1e9dc', light, .61);
  const opening = mix(ink, wash, .28);
  const edge = mix(color, wash, .78);
  const outline = mix(shade, wash, .25);
  const tint = mix(color, light, .44);
  const background = washTag.replace(/fill="[^"]+" opacity="[^"]+" filter="[^"]+"/, 'fill="' + wash + '"');

  // A narrow underlay shows exposed ink such as hair or steam against the
  // wash. Drawing the fills over it keeps enclosed details like eyes dark.
  const rim = shape.replace(/<path [^>]*>/g, path => {
    if (!/fill="(none|#1a1a1a|#ffffff)"/.test(path)) return '';
    const width = Number(path.match(/stroke-width="([.0-9]+)"/)?.[1] ?? 0);
    const d = path.match(/ d="([MmLlHhVvQqTtCcSsAaZz0-9.,+\-\s]+)"/)?.[1];
    return d ? '<path fill="none" stroke="' + edge + '" stroke-width="' +
      (width + 1.85).toFixed(3) + '" d="' + d + '"/>' : '';
  });
  const artwork = shape.replace(/<path [^>]*>/g, path => {
    const original = path.match(/fill="([^"]+)"/)?.[1];
    let fill;
    if (original === accent) fill = color;
    else if (original === '#ffffff') {
      // Portraits retain warm paper. Windows and other cutouts use dark
      // negative space, while outlined white elements keep their highlight.
      fill = kind === 'people' ? face : path.includes('stroke=') ? light : opening;
    } else if (original === '#1a1a1a') fill = ink;
    else if (original === 'none') fill = 'none';
    else fill = original === mix(accent, '#ffffff', .36) ? tint : shade;
    return path.replace(/fill="[^"]*"/, 'fill="' + fill + '"')
      .replace('stroke="#1a1a1a"', 'stroke="' + (original === accent ? outline : ink) + '"');
  });

  const styles = '<style>.fd-dusk{display:none}@media(prefers-color-scheme:dark){' +
    '.fd-day{display:none}.fd-dusk{display:inline}}</style>';
  const night = '<g class="fd-dusk">' + background +
    '<g transform="translate(32 32) scale(1.235) translate(-32 -34)">' + rim + artwork + '</g></g>';
  return svg.slice(0, svg.indexOf(washTag)) + styles + '<g class="fd-day">' +
    washTag + shape + '</g>' + night + '</svg>';
}
