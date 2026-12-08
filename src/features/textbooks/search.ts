import { matchesAll, relatedOf, startsWords, termsOf } from '../materia-medica/textSearch';
import type { Textbook } from './types';

// ---------------------------------------------------------------------------
// Where a textbook explains a topic. Every paragraph that mentions the words
// is found (same matching as the remedy books: other spellings, old and
// modern names). On top of that, four signals pick out the explanation:
//   - the topic is a heading: that section is about it;
//   - the paragraph words a definition ("X is defined as…", "X refers to…");
//   - the paragraph opens its section, or opens with the term in bold;
//   - the book's own index sends the reader to that page for the topic.
// ---------------------------------------------------------------------------

export interface SectionHit {
  /** The matching heading and the headings above it. */
  path: string[];
  /** First paragraph of the section (index into blocks) and how many it has. */
  first: number;
  count: number;
}

export interface TopicResult {
  /** Paragraphs that define the topic, best first (indexes into blocks). */
  defined: number[];
  /** Sections about the topic, closest heading first. */
  sections: SectionHit[];
  /** Every other paragraph that mentions it, in book order. */
  mentions: number[];
  /** Set when the book has no section under the typed word and a related name was used ("dropsy" → oedema). */
  via?: string;
}

const STRONG = /\b(?:is|are|was|were|be) (?:defined|termed|known|called|described|referred to) as\b|\bis the term\b|\brefers? to\b|\bmeans\b|\bdenotes?\b|\bdefinition\b/;
const WEAK = /\b(?:is|are) (?:an?|the|one of)\b/;
/** "1. ", "A. ", "ii) " before a heading. */
const NUMBERING = /^(?:\d+|[ivx]+|[a-z])[.)]\s+/i;
const wordsIn = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * How well each heading path matches. `depth` and `extra` are of its closest
 * heading (fewest extra words, then outermost: "OEDEMA" over "PATHOGENESIS OF
 * OEDEMA" below it), which names the section. `score` is higher when the
 * paragraph's own heading is the topic than when a heading further up is.
 */
function headingMatches(book: Textbook, terms: string[], queryWords: number) {
  return book.paths.map((path) => {
    let best: { depth: number; extra: number; score: number } | null = null;
    path.forEach((heading, d) => {
      const h = heading.replace(NUMBERING, '');
      if (!startsWords(h, terms)) return;
      const extra = Math.max(0, wordsIn(h) - queryWords);
      const score = (d === path.length - 1 ? 4 : 2) - Math.min(2, extra);
      if (!best) best = { depth: d, extra, score };
      else best = { depth: extra < best.extra ? d : best.depth, extra: Math.min(extra, best.extra), score: Math.max(score, best.score) };
    });
    return best as { depth: number; extra: number; score: number } | null;
  });
}

/**
 * Pages the book's index gives for the topic, with a weight: the first page of
 * a range ("66-77") is where it is mainly covered, as is an entry's only page;
 * "definition of" says so.
 */
function indexPages(book: Textbook, terms: string[], queryWords: number): Map<number, number> {
  const pages = new Map<number, number>();
  const add = (p: number, w: number) => pages.set(p, Math.max(pages.get(p) ?? 0, w));
  for (const [label, list] of book.index) {
    const [main, sub] = label.split(': ');
    if (sub && !/^definition/.test(sub)) continue;
    if (!startsWords(main, terms) || wordsIn(main.replace(/\(.*?\)/g, '')) - queryWords > 1) continue;
    const parts = list.split(',');
    for (const part of parts) {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part); // "55t" and "52f" are tables and figures
      if (!m) continue;
      const from = +m[1];
      // "604-9" ends at 609, "800-01" at 801
      const to = m[2] ? +(m[1].slice(0, m[1].length - m[2].length) + m[2]) : from;
      add(from, sub ? 6 : m[2] || parts.length === 1 ? 4 : 2);
      for (let p = from + 1; p <= to && p < from + 60; p++) add(p, 1);
    }
  }
  return pages;
}

export function findTopic(book: Textbook, query: string): TopicResult {
  const terms = termsOf(query);
  const found = rank(book, terms, wordsIn(query));
  if (found.defined.length || found.sections.length || terms.length !== 1) return found;
  // the book never heads a section with the typed word: try its other names ("dropsy" → oedema),
  // preferring one the book heads a section with ("phthisis" → tuberculosis, not consumption)
  let best: (TopicResult & { via: string }) | null = null;
  for (const name of relatedOf(terms)) {
    const other = rank(book, termsOf(name), wordsIn(name));
    const rank2 = (r: TopicResult) => (r.sections.length ? 2 : 0) + (r.defined.length ? 1 : 0);
    if (rank2(other) > (best ? rank2(best) : 0)) best = { ...other, via: name };
  }
  return best ? { ...best, mentions: found.mentions.filter((i) => !best.defined.includes(i)) } : found;
}

function rank(book: Textbook, terms: string[], queryWords: number): TopicResult {
  const empty: TopicResult = { defined: [], sections: [], mentions: [] };
  if (!terms.some((t) => t.length >= 3)) return empty;
  const heads = headingMatches(book, terms, queryWords);
  const indexed = indexPages(book, terms, queryWords);
  const sections = new Map<string, SectionHit & { extra: number; depth: number }>();
  const scored: { i: number; score: number }[] = [];
  const mentions: number[] = [];

  book.blocks.forEach((b, i) => {
    const hm = heads[b.h];
    if (hm) {
      const path = book.paths[b.h].slice(0, hm.depth + 1);
      const key = `${b.c}>${path.join('>')}`;
      const s = sections.get(key);
      if (s) s.count++;
      else sections.set(key, { path, first: i, count: 1, extra: hm.extra, depth: hm.depth });
    }
    const opening = `${b.l ?? ''} ${b.t.slice(0, 220)}`;
    const inOpening = startsWords(opening, terms);
    const inText = inOpening || matchesAll(b.t, terms);
    if (!inText && !hm) return;
    if (inText) mentions.push(i);

    const low = b.t.slice(0, 260).toLowerCase();
    const opensSection = i === 0 || book.blocks[i - 1].h !== b.h;
    let score = 0;
    if (inOpening && STRONG.test(low)) score += 6;
    else if (inOpening && WEAK.test(low.slice(0, 140))) score += 3;
    if (hm) score += hm.score;
    if (hm && /^definition/i.test(book.paths[b.h][book.paths[b.h].length - 1])) score += 3;
    // the bold term that opens the paragraph is the topic itself ("Brown induration" …)
    if (b.l && startsWords(b.l, terms)) score += wordsIn(b.l.replace(NUMBERING, '')) - queryWords <= 1 ? 4 : 2;
    if (opensSection && hm) score += 2;
    if (inText) score += indexed.get(parseInt(b.p)) ?? 0;
    if (b.k) score -= 2; // a summary box repeats the text
    if (score >= 4 && (inText || opensSection)) scored.push({ i, score });
  });

  // a chapter's title is the outermost heading ("Heart" → The Heart)
  for (const ch of book.chapters) {
    const title = ch.title.replace(/^the\s+/i, '');
    if (!startsWords(title, terms)) continue;
    const first = book.blocks.findIndex((b) => b.c === ch.n);
    if (first < 0) continue;
    sections.set(`chapter ${ch.n}`, { path: [ch.title], first, count: book.blocks.filter((b) => b.c === ch.n).length, extra: Math.max(0, wordsIn(title) - queryWords), depth: -1 });
  }

  const defined = scored.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 3).map((s) => s.i);
  return {
    defined,
    sections: [...sections.values()].sort((a, b) => a.extra - b.extra || b.count - a.count || a.depth - b.depth).slice(0, 6),
    mentions: mentions.filter((i) => !defined.includes(i)),
  };
}
