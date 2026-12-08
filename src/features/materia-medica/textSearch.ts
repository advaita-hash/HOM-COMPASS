import type { BookRemedy } from '../books/types';
import { blocksOf } from '../notepad/places';
import { relatedTerms, spellings } from '../../lib/medicalTerms';

// ---------------------------------------------------------------------------
// Line search across the books' text. A "line" is one sentence or one
// semicolon-separated symptom within a paragraph or keynote (Boericke runs
// many symptoms together with ";"). A line matches when it contains every
// word typed, in any order. A word also matches its other spellings
// ("hemorrhage" finds "hæmorrhage") and its old or modern names ("dropsy"
// finds "œdema"); text in "quotes" must appear as written.
// ---------------------------------------------------------------------------

export interface Line {
  /** Block key ("i.j", as in the reader's data-block) and offsets in its text. */
  block: string;
  start: number;
  end: number;
  text: string;
}

/** Lines of a chapter, with their place in the reader's blocks. */
export function linesOf(remedy: BookRemedy): Line[] {
  const out: Line[] = [];
  for (const b of blocksOf(remedy.text)) {
    const re = /[^.;!?]+(?:[.;!?]+["”’)]?|$)/g;
    for (let m = re.exec(b.text); m; m = re.exec(b.text)) {
      const raw = m[0];
      // drop the dash or colon left from a label ("Modalities. — Worse, …")
      const lead = raw.length - raw.replace(/^[\s—–:-]+/, '').length;
      const text = raw.slice(lead).trimEnd();
      if (text.length < 3) continue;
      const start = m.index + lead;
      out.push({ block: b.key, start, end: start + text.length, text });
    }
  }
  return out;
}

/** Marks a term typed in "quotes": matched as written, nothing added. */
const EXACT = '"';

/**
 * The query's terms: quoted phrases kept whole (and exact), other words split.
 * A whole query that is one known name ("whooping cough") stays one term.
 */
export function termsOf(query: string): string[] {
  const whole = query.trim().toLowerCase();
  if (/\s/.test(whole) && !/["“”]/.test(whole) && relatedTerms(whole).length) return [whole];
  const out: string[] = [];
  const re = /"([^"]+)"|“([^”]+)”|(\S+)/g;
  for (let m = re.exec(query); m; m = re.exec(query)) {
    const t = (m[1] ?? m[2] ?? m[3]).trim().toLowerCase();
    if (t) out.push(m[3] ? t : EXACT + t);
  }
  return out;
}

// a space in a name also matches a hyphen ("whooping-cough")
// …and a straight apostrophe a curly one ("pott’s disease")
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+').replace(/'/g, "['’]");

// Matchers run on lower-cased text: a case-insensitive regex is 20× slower here.
/** A plural's singular ("diseases" → "disease"), so either form finds both; else the word. */
const singular = (w: string) =>
  w.length < 5 ? w : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(?:ch|sh|x|z)es$/.test(w) ? w.slice(0, -2) : /[^siu]s$/.test(w) ? w.slice(0, -1) : w;

interface Matcher {
  /** The term in its spellings, anywhere in a word; a term of 3 letters or fewer, at the start of one. */
  typed: RegExp;
  /** Its related names, at the start of a word ("boil" must not match "parboil"). */
  related: RegExp | null;
  /** The term in its spellings, at the start of a word ("DIC" must not match "jaundice"). */
  start: RegExp;
}
const matchers = new Map<string, Matcher>();
function matcher(term: string): Matcher {
  let m = matchers.get(term);
  if (!m) {
    const exact = term.startsWith(EXACT);
    const word = exact ? term.slice(1) : term;
    const related = exact ? [] : relatedTerms(word).flatMap(spellings);
    const typed = (exact ? [word] : [...new Set(spellings(word).flatMap((s) => [s, singular(s)]))]).map(esc).join('|');
    m = {
      // group 1 is the character before the word, as in `related`
      typed: new RegExp(word.length <= 3 && !exact ? `(^|[^a-z0-9æœ])(?:${typed})` : `()(?:${typed})`, 'g'),
      start: new RegExp(`(?:^|[^a-z0-9æœ])(?:${typed})`),
      related: related.length
        ? new RegExp(`(^|[^a-z0-9æœ])(?:${related.map(esc).join('|')})`, 'g')
        : null,
    };
    matchers.set(term, m);
  }
  m.typed.lastIndex = 0;
  if (m.related) m.related.lastIndex = 0;
  return m;
}

/** The related names search adds for these terms, to tell the reader. */
export function relatedOf(terms: string[]): string[] {
  return [...new Set(terms.flatMap((t) => (t.startsWith(EXACT) ? [] : relatedTerms(t))))];
}

/** True when the text contains every term (in any spelling, or by a related name). */
export function matchesAll(text: string, terms: string[]): boolean {
  const low = text.toLowerCase();
  return terms.every((t) => {
    const m = matcher(t);
    return m.typed.test(low) || !!m.related?.test(low);
  });
}

/** True when every term starts a word of the text: the text is about the term, not just near it. */
export function startsWords(text: string, terms: string[]): boolean {
  const low = text.toLowerCase();
  return terms.every((t) => matcher(t).start.test(low));
}

/** Where each term occurs in the text, merged, for highlighting. */
export function termRanges(text: string, terms: string[]): [number, number][] {
  const low = text.toLowerCase();
  const found: [number, number][] = [];
  for (const t of terms) {
    const m = matcher(t);
    for (const hit of low.matchAll(m.typed)) found.push([hit.index + hit[1].length, hit.index + hit[0].length]);
    if (m.related) for (const hit of low.matchAll(m.related)) found.push([hit.index + hit[1].length, hit.index + hit[0].length]);
  }
  found.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of found) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
}
