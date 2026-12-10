// ---------------------------------------------------------------------------
// The cross-index between the reference books and the course textbooks: every
// word and two-word term of Allen, Boericke, Farrington and Tyler that is a
// topic of a textbook (a heading, an index entry or an opening term, directly or
// by an old or modern name), with the textbook that covers it best. The book reader
// looks a selection up in it to offer "In textbooks" at once.
//
//   npx esbuild scripts/textbook/crosslink.ts --bundle --platform=node --format=esm --outfile=/tmp/crosslink.mjs
//   node /tmp/crosslink.mjs <packed textbook.json>... > public/textbook-terms.json
//
// It holds terms and book ids only, no textbook text, so it ships with the app.
// Re-run it when a textbook or a reference book changes.
// ---------------------------------------------------------------------------
import fs from 'node:fs';
import { relatedTerms, spellings } from '../../src/lib/medicalTerms';
import { findTopic } from '../../src/features/textbooks/search';
import { type TextbookTerms, indexKey, termKey, tidyTerm } from '../../src/features/textbooks/textbookLink';
import type { Textbook } from '../../src/features/textbooks/types';
import type { BookData } from '../../src/features/books/types';

/** Everyday words that are never a topic on their own. */
const STOP = new Set(
  `the and for are was were has had not but its may can all any one two his her him she who how why our out off
  per via yet nor few its etc
  about above after again against along also among another before being below between both cannot could
  does doing down during each either else even every from further have having here into itself just least less
  like made make many more most much must near neither never next none only other ought over own part same
  several shall should since some such than that their them then there these they this those through thus
  under until upon very well were what when where which while whole will with within without would your
  great much often sometimes always especially generally usually also often very slight slightly little
  left right side sides same time times worse better much more less first second third least`.split(/\s+/),
);
const WORD = /[a-zæœ][a-zæœ'-]*[a-zæœ]/g;
/** A word with its capitals, for phrases. */
const CASED_WORD = /[A-Za-zÆŒæœ][A-Za-zÆŒæœ'-]*[A-Za-zÆŒæœ]/g;

const books: Textbook[] = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
if (!books.length) throw new Error('usage: crosslink.mjs <packed textbook.json>...');
// every reference book in the app
const reference: BookData[] = fs
  .readdirSync('public/books')
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(`public/books/${f}`, 'utf8')));

// what the textbooks contain, to skip candidates that cannot match; and their topics:
// whole headings, chapter titles, index entries (each comma item of one too) and opening
// terms. Never a part of a longer one: a phrase of several words is a topic only whole.
// Headings' capitals are typesetting ("Typhoid fever", "PITUITARY GLAND"), so phrases are
// compared without them here; the index keeps each phrase as the reference book prints it.
const vocab = new Set<string>();
const pairs = new Set<string>();
const topics = new Set<string>(); // single words, lower case
const phraseTopics = new Set<string>(); // several words, lower case
const collect = (t: string, into: Set<string>, alsoPairs?: Set<string>) => {
  const w = termKey(t).match(WORD) ?? [];
  w.forEach((x, i) => {
    into.add(x);
    if (i) (alsoPairs ?? into).add(`${w[i - 1]} ${x}`);
  });
};
for (const b of books) {
  for (const x of b.blocks) collect(`${x.l ?? ''} ${x.t}`, vocab, pairs);
  for (const t of [...b.paths.flat(), ...b.chapters.map((c) => c.title), ...b.index.map((e) => e[0]), ...b.blocks.flatMap((x) => (x.l ? [x.l] : []))]) {
    collect(t, vocab, pairs);
    const whole = indexKey(t.replace(/^(?:\d+|[ivx]+|[a-z])[.)]\s+/i, '').replace(/\(.*?\)/g, ''));
    for (const part of [whole, ...whole.split(/[,:]/).map(indexKey)]) {
      if (part) (part.includes(' ') ? phraseTopics : topics).add(termKey(part));
    }
  }
}
const inVocab = (w: string) => vocab.has(w) || vocab.has(w.replace(/(?:es|s)$/, '')) || vocab.has(`${w}s`);
const namesOf = (term: string) => [...spellings(term), ...relatedTerms(term).flatMap(spellings)];
const mayMatch = (term: string) =>
  term.includes(' ') ? spellings(termKey(term)).some((s) => pairs.has(s)) : namesOf(term).some((s) => (s.includes(' ') ? pairs.has(s) : inVocab(s)));
// everyday words that happen to be headings ("normally", "total"), listed by hand
const NOT_TOPICS = new Set(
  fs.readFileSync('scripts/textbook/not-topics.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')),
);
// and the words named by hand that only appear inside longer headings ("gout")
const ALSO_TOPICS = new Set(
  fs.readFileSync('scripts/textbook/also-topics.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')),
);
const isTopic = (term: string) =>
  ALSO_TOPICS.has(term) ||
  (term.includes(' ')
    ? !NOT_TOPICS.has(termKey(term)) && spellings(termKey(term)).some((s) => phraseTopics.has(s)) // the whole phrase
    : !NOT_TOPICS.has(term) && namesOf(term).some((s) => topics.has(s) || topics.has(s.replace(/(?:es|s)$/, ''))));

// every word (lower case) and two-word term (as printed) in the reference books
const candidates = new Set<string>();
for (const book of reference) {
  for (const r of book.remedies) {
    for (const sentence of tidyTerm(r.text).split(/[.;:,!?()[\]—–]+/)) {
      const w = sentence.match(CASED_WORD) ?? [];
      w.forEach((x, i) => {
        const low = x.toLowerCase();
        if (low.length >= 4 && !STOP.has(low)) candidates.add(low);
        const prev = w[i - 1];
        if (prev && prev.length >= 3 && x.length >= 3 && !STOP.has(prev.toLowerCase()) && !STOP.has(low)) candidates.add(`${prev} ${x}`);
      });
    }
  }
}

const index: TextbookTerms = { books: books.map((b) => b.id), terms: {} };
let tried = 0;
const started = Date.now();
for (const term of [...candidates].sort()) {
  if (!mayMatch(term)) continue;
  tried++;
  let best = -1;
  let bestScore = 0;
  if (!isTopic(term)) continue; // mentioned in passing ("extremely", "albeit") is not covered
  books.forEach((b, i) => {
    const r = findTopic(b, term);
    // as in textbookLink: a definition counts most, then a section about it, then a mention
    const score = r.defined.length * 100 + r.sections.length * 10 + Math.min(9, r.mentions.length);
    if (score > bestScore) [best, bestScore] = [i, score];
  });
  if (best >= 0) index.terms[term] = best;
}
process.stdout.write(JSON.stringify(index));
process.stderr.write(`${candidates.size} candidate terms, ${tried} searched, ${Object.keys(index.terms).length} covered, ${Math.round((Date.now() - started) / 1000)} s\n`);
