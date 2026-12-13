import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { book } from '../../test/books';
import { BOOKS } from './booksIndex';

// Materia Medica lists remedies from public/book-names.json (scripts/build-names.mjs).
describe('the remedy names file', () => {
  it('holds every chapter of every book, in book order', () => {
    execFileSync('node', ['scripts/build-names.mjs']);
    const names: Record<string, [string, string, string | null][]> = JSON.parse(fs.readFileSync('public/book-names.json', 'utf8'));
    for (const b of BOOKS) {
      const full = book(b.id).remedies;
      expect(names[b.id], b.id).toEqual(full.map((r) => [r.slug, r.name, r.commonName ?? null]));
    }
    expect(fs.statSync('public/book-names.json').size).toBeLessThan(300_000);
  });
});
