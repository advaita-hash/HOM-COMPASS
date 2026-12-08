import { findTopic } from './search';
import type { Textbook } from './types';

/** Words selected in a book, as a textbook search: a word or short term, not a passage. */
export function topicOf(quote: string | undefined): string | null {
  const q = (quote ?? '').replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '').replace(/\s+/g, ' ');
  return q.length >= 3 && q.length <= 60 && q.split(' ').length <= 5 ? q : null;
}

/**
 * The Textbooks screen searching the topic in the book that covers it best
 * (a definition counts most, then a section about it, then a mention), or null
 * when no textbook mentions it.
 */
export function textbookLink(books: (Textbook | undefined)[], topic: string): string | null {
  let best: { id: string; score: number } | null = null;
  for (const book of books) {
    if (!book) continue;
    const r = findTopic(book, topic);
    const score = r.defined.length * 100 + r.sections.length * 10 + Math.min(9, r.mentions.length);
    if (score > 0 && (!best || score > best.score)) best = { id: book.id, score };
  }
  return best && `/textbooks?${new URLSearchParams({ book: best.id, q: topic })}`;
}
