/**
 * The form a term is looked up by in public/textbook-terms.json: lower case,
 * æ/œ spelled out, single spaces, no punctuation around it.
 */
export const termKey = (s: string) =>
  s.toLowerCase().replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/[’]/g, "'").replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '').replace(/\s+/g, ' ');

/** The cross-index of reference-book terms the textbooks cover (scripts/textbook/crosslink.ts). */
export interface TextbookTerms {
  /** Textbook ids; a term's value is an index into this list. */
  books: string[];
  /** termKey(term) → the book that covers it best. */
  terms: Record<string, number>;
}

/** The Textbooks screen for a selected term, when the cross-index has it. */
export function linkFromIndex(index: TextbookTerms | undefined, topic: string): string | null {
  const book = index?.books[index.terms[termKey(topic)] ?? -1];
  return book ? `/textbooks?${new URLSearchParams({ book, q: topic })}` : null;
}

/** Words selected in a book, as a textbook search: a word or short term, not a passage. */
export function topicOf(quote: string | undefined): string | null {
  const q = (quote ?? '').replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '').replace(/\s+/g, ' ');
  return q.length >= 3 && q.length <= 60 && q.split(' ').length <= 5 ? q : null;
}
