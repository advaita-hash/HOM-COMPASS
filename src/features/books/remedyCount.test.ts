import { describe, expect, it } from 'vitest';
import { book } from '../../test/books';
import { BOOKS } from './booksIndex';

// The dashboard shows "800+ remedies" and each book card its own count; keep both true.
describe('remedy counts shown in the app', () => {
  it('match the bundled books', () => {
    for (const b of BOOKS) expect(b.approxRemedies, b.id).toBe(book(b.id).remedies.length);
  });

  it('count at least 800 distinct remedies across the books', () => {
    const slugs = new Set(BOOKS.flatMap((b) => book(b.id).remedies.map((r) => r.slug)));
    expect(slugs.size).toBeGreaterThanOrEqual(800);
  });
});
