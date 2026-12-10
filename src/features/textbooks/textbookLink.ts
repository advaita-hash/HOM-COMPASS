/** æ/œ spelled out, single spaces, no punctuation around it; capitals kept. */
export const tidyTerm = (s: string) =>
  s
    .replace(/æ/g, 'ae').replace(/Æ/g, 'Ae').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe')
    .replace(/[’]/g, "'").replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '').replace(/\s+/g, ' ');

/** A term in lower case, tidied: how the cross-index script compares words. */
export const termKey = (s: string) => tidyTerm(s).toLowerCase();

/**
 * The form a term is looked up by in public/textbook-terms.json: a single word
 * in lower case, a phrase of several words exactly as written (capitals count).
 */
export const indexKey = (s: string) => {
  const t = tidyTerm(s);
  return t.includes(' ') ? t : t.toLowerCase();
};

/** The cross-index of reference-book terms the textbooks cover (scripts/textbook/crosslink.ts). */
export interface TextbookTerms {
  /** Textbook ids; a term's value is an index into this list. */
  books: string[];
  /** indexKey(term) → the book that covers it best. */
  terms: Record<string, number>;
}

/** The Textbooks screen for a selected term, when the cross-index has it. */
export function linkFromIndex(index: TextbookTerms | undefined, topic: string): string | null {
  const book = index?.books[index.terms[indexKey(topic)] ?? -1];
  return book ? `/textbooks?${new URLSearchParams({ book, q: topic })}` : null;
}

/** Words selected in a book, as a textbook search: a word or short term, not a passage. */
export function topicOf(quote: string | undefined): string | null {
  const q = (quote ?? '').replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '').replace(/\s+/g, ' ');
  return q.length >= 3 && q.length <= 60 && q.split(' ').length <= 5 ? q : null;
}
