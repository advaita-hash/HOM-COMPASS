// Every reference book's chapter names in one small file, so Materia Medica can list
// the remedies without downloading every book (about 5 MB gzipped, most of it Clarke).
// Runs before every dev/build; the output is generated, not committed.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(root, 'public/books');
const names = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const book = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  names[book.id] = book.remedies.map((r) => [r.slug, r.name, r.commonName ?? null]);
}
const out = path.join(root, 'public/book-names.json');
fs.writeFileSync(out, JSON.stringify(names));
const n = Object.values(names).reduce((s, b) => s + b.length, 0);
console.log(`names: ${n} chapters of ${Object.keys(names).length} books -> public/book-names.json (${Math.round(fs.statSync(out).size / 1024)} KB)`);
