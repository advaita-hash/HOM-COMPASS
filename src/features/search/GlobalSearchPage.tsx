import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookText, FlaskConical, Loader2, Search, StickyNote } from 'lucide-react';
import { REMEDIES } from '../../data/remedies';
import { useQueries } from '@tanstack/react-query';
import { BOOKS, bookQueryOptions } from '../books/booksIndex';
import { useRepertory } from '../repertory/repertoryData';
import { canonicalName } from '../../lib/remedyName';
import { spellings } from '../../lib/medicalTerms';
import { useNotepad, type PadNote } from '../notepad/notepadStore';
import { bookLabel, noteHref, noteTitle } from '../notepad/links';
import { placeLabel } from '../notepad/places';
import { toneOf } from '../notepad/noteColors';
import { usePageTour } from '../tour/usePageTour';
import { TourButton } from '../tour/TourButton';

/** The first place any of the spellings occurs: [index, length], or [-1, 0]. */
function firstOf(text: string, alts: string[]): [number, number] {
  const low = text.toLowerCase();
  let best: [number, number] = [-1, 0];
  for (const s of alts) {
    const i = low.indexOf(s);
    if (i >= 0 && (best[0] < 0 || i < best[0])) best = [i, s.length];
  }
  return best;
}
const hasAny = (text: string, alts: string[]) => firstOf(text, alts)[0] >= 0;

function snippet(text: string, alts: string[], len = 140): string {
  if (text.length <= len) return text;
  const [i] = firstOf(text, alts);
  // centre the match, but never leave the window short at the end
  const start = i < 0 ? 0 : Math.max(0, Math.min(i - len / 2, text.length - len));
  return (start > 0 ? '…' : '') + text.slice(start, start + len).trim() + (start + len < text.length ? '…' : '');
}

function Highlight({ text, alts }: { text: string; alts: string[] }) {
  const [i, n] = firstOf(text, alts);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-brand-100 text-brand-800">{text.slice(i, i + n)}</mark>
      {text.slice(i + n)}
    </>
  );
}

export default function GlobalSearchPage() {
  usePageTour('search');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const active = q.length >= 2;
  // every spelling the query may be printed in ("diarrhoea" also finds "diarrhea", "hemorrhoid" "hæmorrhoid")
  const alts = useMemo(() => spellings(q), [q]);

  const books = useQueries({
    queries: BOOKS.map((b) => ({ ...bookQueryOptions(b.id), enabled: active })),
  });
  const { data: rep } = useRepertory();
  const loading = active && books.some((b) => b.isLoading);
  const notes = useNotepad((s) => s.notes);

  // The practitioner's own notes: their words, or the passage a note is pinned to.
  // Every match is counted; only the newest 20 are shown.
  const noteHits = useMemo(() => {
    const out: { note: PadNote; snip: string; inQuote: boolean }[] = [];
    if (!active) return { shown: out, total: 0 };
    let total = 0;
    for (const n of [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      const body = n.body.replace(/\s+/g, ' ').trim();
      const quote = n.place?.quote;
      let hit: (typeof out)[number];
      if (hasAny(body, alts)) hit = { note: n, snip: snippet(body, alts), inQuote: false };
      else if (quote && hasAny(quote, alts)) hit = { note: n, snip: `“${snippet(quote, alts)}”`, inQuote: true };
      else continue;
      total++;
      if (out.length < 20) out.push(hit);
    }
    return { shown: out, total };
  }, [alts, active, notes]);

  const curated = useMemo(() => {
    if (!active) return [];
    return REMEDIES.filter(
      (r) =>
        hasAny(r.name, alts) || hasAny(r.commonName, alts) || r.keynotes.some((k) => hasAny(k, alts)),
    ).slice(0, 8);
  }, [alts, active]);

  const bookHits = useMemo(() => {
    if (!active) return [];
    // Up to 20 hits per book, interleaved so every book shows near the top.
    // Chapters named after the query come first, so "belladonna" opens with
    // Belladonna's own chapters, and the cap never drops them.
    type Hit = { book: string; id: string; slug: string; name: string; snip: string };
    const perBook = BOOKS.map((meta, i) => {
      const named: Hit[] = [];
      const mentions: Hit[] = [];
      for (const r of books[i].data?.remedies ?? []) {
        const inName = hasAny(r.name, alts);
        if (!inName && (mentions.length >= 20 || !hasAny(r.text, alts))) continue;
        const flat = r.text.replace(/\s*•\s*/g, ' ');
        (inName ? named : mentions).push({ book: meta.label, id: meta.id, slug: r.slug, name: r.name, snip: snippet(flat, alts) });
      }
      return [...named, ...mentions].slice(0, 20);
    });
    const out: Hit[] = [];
    for (let k = 0; k < 20; k++) for (const hits of perBook) if (hits[k]) out.push(hits[k]);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alts, active, books.map((b) => b.dataUpdatedAt).join()]);

  const rubricHits = useMemo(() => {
    if (!active || !rep) return [];
    const out = [];
    for (const r of rep.rubrics) {
      if (hasAny(r.rubric, alts)) {
        out.push(r);
        if (out.length >= 20) break; // early-break over large repertories
      }
    }
    return out;
  }, [alts, active, rep]);

  // in-page jump links, in on-screen order; only sections with results
  const jumps = [
    { id: 'sr-notes', label: 'Notes', n: noteHits.total },
    { id: 'sr-mm', label: 'Materia Medica', n: curated.length },
    { id: 'sr-rubrics', label: 'Rubrics', n: rubricHits.length },
    { id: 'sr-books', label: 'Books', n: bookHits.length },
  ].filter((j) => j.n > 0);

  return (
    <div className="mx-auto max-w-4xl p-6 md:p-8">
      <header className="mb-4 flex items-center gap-3">
        <Search className="mt-1 h-6 w-6 shrink-0 self-start text-brand-600" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-slate-800">Search</h1>
          <p className="text-sm text-ink/70">
            Across your notes, materia medica, reference books and the repertory.
          </p>
        </div>
        <TourButton tour="search" />
      </header>

      <div className="relative mb-6">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          autoFocus
          type="search"
          aria-label="Search"
          data-tour="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search remedies, symptoms, rubrics…"
          className="w-full rounded-lg border border-slate-200 bg-surface py-3 pl-10 pr-3 text-sm focus:outline-none"
        />
      </div>

      {active && !loading && jumps.length >= 2 && (
        <nav aria-label="Jump to results" className="mb-4 flex flex-wrap gap-2">
          {jumps.map((j) => (
            <a key={j.id} href={`#${j.id}`} className="btn-secondary tap">
              {j.label} ({j.n})
            </a>
          ))}
        </nav>
      )}

      {active && noteHits.total > 0 && (
        <section id="sr-notes" className="mb-6 scroll-mt-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/70">
            Your notes ({noteHits.total}
            {noteHits.total > noteHits.shown.length && `, showing ${noteHits.shown.length}`})
          </h2>
          <div className="space-y-2">
            {noteHits.shown.map(({ note, snip, inQuote }, i) => (
              <Link
                key={note.id}
                to={noteHref(note)}
                data-tour={i === 0 ? 'search-note-result' : undefined}
                className="card block p-3 pressable"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <StickyNote className={`h-4 w-4 shrink-0 ${toneOf(note).icon}`} aria-hidden />
                  <span className="min-w-0 truncate">{noteTitle(note)}</span>
                  {note.place && (
                    <span className="shrink-0 text-2xs uppercase tracking-wide text-ink/70">
                      {bookLabel(note.place.book)}
                    </span>
                  )}
                </div>
                {note.place && (
                  // the matched quote is shown below, so don't repeat it here
                  <p className="mt-1 truncate text-xs text-ink/70">
                    Pinned · {inQuote ? (note.place.section ?? 'Passage') : placeLabel(note.place)}
                  </p>
                )}
                <p className="mt-1 break-words text-xs text-ink/70">
                  <Highlight text={snip} alts={alts} />
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!active && (
        <p className="text-sm text-ink/70">Type at least two characters to search.</p>
      )}
      {loading && (
        <div className="flex items-center gap-2 text-sm text-ink/70">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Searching the books…
        </div>
      )}

      {active && !loading && (
        <div className="space-y-6">
          {curated.length > 0 && (
            <section id="sr-mm" className="scroll-mt-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/70">
                Materia Medica ({curated.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {curated.map((r, i) => (
                  <Link
                    key={r.id}
                    to={`/materia-medica/${r.id}`}
                    data-tour={i === 0 ? 'search-remedy-result' : undefined}
                    className="card p-3 pressable"
                  >
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <FlaskConical className="h-4 w-4 text-brand-500" />
                      <Highlight text={canonicalName(r.name)} alts={alts} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-ink/70">{r.essence}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {rubricHits.length > 0 && (
            <section id="sr-rubrics" className="scroll-mt-4">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/70">
                Repertory rubrics ({rubricHits.length})
              </h2>
              <div className="card overflow-hidden">
                {rubricHits.map((r, i) => (
                  <Link
                    key={r.id}
                    to={`/repertory?q=${encodeURIComponent(r.rubric)}&chapter=${encodeURIComponent(r.chapter)}`}
                    data-tour={i === 0 ? 'search-rubric-result' : undefined}
                    className="block min-h-[44px] border-b border-slate-100 px-3 py-2 text-sm last:border-0 hover:bg-slate-50"
                  >
                    <span className="text-2xs uppercase tracking-wide text-ink/70">
                      {r.chapter}
                    </span>{' '}
                    <Highlight text={r.rubric} alts={alts} />
                    <span className="ml-1 text-xs text-ink/70">
                      ({r.remedies.length})
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section id="sr-books" className="scroll-mt-4">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/70">
              Reference Books ({bookHits.length})
            </h2>
            <div className="space-y-2">
              {bookHits.slice(0, 30).map((h, i) => (
                <Link
                  key={`${h.id}-${h.slug}-${i}`}
                  to={`/books/${h.id}/${h.slug}`}
                  data-tour={i === 0 ? 'search-book-result' : undefined}
                  className="card block p-3 pressable"
                >
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <BookText className="h-4 w-4 text-brand-500" />
                    {canonicalName(h.name)}
                    <span className="text-2xs uppercase tracking-wide text-ink/70">
                      {h.book}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink/70">
                    <Highlight text={h.snip} alts={alts} />
                  </p>
                </Link>
              ))}
              {bookHits.length === 0 && (
                <p className="text-sm text-ink/70">No book matches.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
