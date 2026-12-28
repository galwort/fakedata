// Only production SVGs go into the web root. New daily additions carry their
// own SVG in Firestore, so the build never needs a model key or database access.
import { themedIcon } from '../src/app/shared/dusk.mjs';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assets = resolve(base, 'src/assets');
const target = resolve(assets, 'icons');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const manifest = json(resolve(base, 'icons/index.json'));
const pending = {
  people: new Set(json(resolve(assets, 'people/registry.json')).people.map(p => p.id)),
  places: new Set(json(resolve(assets, 'places/scores.json')).places.map(p => p.id)),
  things: new Set(manifest.things),
};

const files = new Map();
for (const part of manifest.parts) {
  const match = /^(people|places|things)-\d+\.json\.gz$/.exec(part.file);
  if (!match) throw Error('Unexpected icon archive');
  const kind = match[1];
  const bytes = gunzipSync(readFileSync(resolve(base, 'icons', part.file)));
  const entries = Object.entries(JSON.parse(bytes.toString('utf8')));
  if (createHash('sha256').update(bytes).digest('hex') !== part.sha256 || entries.length !== part.count)
    throw Error('Corrupt icon archive ' + part.file);
  for (const [id, svg] of entries) {
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || !pending[kind].delete(id)
        || !svg.startsWith('<svg ') || !svg.trimEnd().endsWith('</svg>'))
      throw Error('Invalid or duplicate icon ' + kind + '/' + id);
    const themed = themedIcon(svg, kind);
    if (!themed.includes('fd-dusk')) throw Error('Unknown icon format ' + kind + '/' + id);
    files.set(resolve(target, kind, id + '.svg'), themed);
  }
}
for (const [kind, ids] of Object.entries(pending)) {
  if (ids.size) throw Error('Missing ' + ids.size + ' ' + kind + ' icons');
}
rmSync(target, { recursive: true, force: true });
for (const kind of Object.keys(pending)) mkdirSync(resolve(target, kind), { recursive: true });
for (const [path, svg] of files) writeFileSync(path, svg);
console.log('Extracted ' + files.size + ' ' + manifest.model + ' icons.');
