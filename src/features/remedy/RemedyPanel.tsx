import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { BookOpen, Loader2, X } from 'lucide-react';
import { BOOKS, cleanRemedy, useBook, useBookNames } from '../books/booksIndex';
import { parseSections } from '../books/sections';
import type { BookData } from '../books/types';
import { findChapterFor, remedyKeyLabel } from '../notepad/remedyKey';
import { CollapseBody, CollapseToggle, Collapsible } from '../../components/ui/Collapsible';
import { MentionText } from './RemedyMentions';
import { remedyPagePath, useRemedyPanel } from './remedyPanel';

/**
 * The remedy a mention was clicked on, beside the page: its chapter from the
 * book being read (else the first book that has it), with a switch to the
 * other books and a link to its Materia Medica page. Wide screens: a column
 * on the right, the page beside it. Phones: the lower part of the screen.
 */
export function RemedyPanel() {
  const name = useRemedyPanel((s) => s.name);
  const close = useRemedyPanel((s) => s.close);
  if (!name) return null;
  return (
    <aside
      aria-labelledby="remedy-panel-title"
      data-remedy-panel
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        // only the panel closes, not a sheet or drawer that also listens for Escape
        e.stopPropagation();
        close();
      }}
      // under the drawer (z-40/50), sheets (z-50), dialogs and the tour, above the page
      className="fixed inset-x-0 bottom-0 z-[35] flex h-[60vh] flex-col border-t border-ink/10 bg-elevated shadow-float lg:inset-y-0 lg:left-auto lg:h-auto lg:w-[28rem] lg:border-l lg:border-t-0"
    >
      <PanelBody key={name} name={name} onClose={close} />
    </aside>
  );
}

function PanelBody({ name, onClose }: { name: string; onClose: () => void }) {
  const reading = useMatch('/books/:bookId/*')?.params.bookId;
  const names = useBookNames();
  // the books with a chapter on this remedy, found from the chapter names alone
  const books = useMemo(
    () =>
      BOOKS.flatMap((meta) => {
        const remedies = names.data?.[meta.id];
        const hit = remedies && findChapterFor({ id: meta.id, remedies } as BookData, name);
        return hit ? [{ meta, slug: hit.slug }] : [];
      }),
    [names.data, name],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const shown = books.find((b) => b.meta.id === picked) ?? books.find((b) => b.meta.id === reading) ?? books[0];
  const book = useBook(shown?.meta.id);
  const chapter = useMemo(() => {
    const r = book.data?.remedies.find((x) => x.slug === shown?.slug);
    return r ? cleanRemedy(r) : undefined;
  }, [book.data, shown?.slug]);

  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), []);

  return (
    <>
      <header className="border-b border-ink/10 px-4 py-3">
        <div className="flex items-start gap-2">
          <h2 id="remedy-panel-title" ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 font-serif text-xl font-semibold text-ink/90 focus:outline-none">
            {remedyKeyLabel(name)}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close the remedy beside the page" className="tap -mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink/70 hover:bg-ink/[0.06]">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Link to={remedyPagePath(name)} onClick={onClose} className="btn-secondary">
            Open in Materia Medica
          </Link>
          {shown && (
            <Link to={`/books/${shown.meta.id}/${shown.slug}?view=full`} className="btn-secondary">
              <BookOpen className="h-4 w-4" aria-hidden /> Full chapter
            </Link>
          )}
        </div>
        {books.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Book">
            {books.map((b) => (
              <button
                key={b.meta.id}
                type="button"
                aria-pressed={b === shown}
                onClick={() => setPicked(b.meta.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${b === shown ? 'bg-brand-600 text-white' : 'bg-ink/[0.06] text-ink/80 hover:bg-ink/10'}`}
              >
                {b.meta.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="paper min-h-0 flex-1 overflow-auto px-4 py-4">
        {names.isLoading || book.isLoading ? (
          <p className="flex items-center gap-2 text-sm text-ink/70">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Opening the books…
          </p>
        ) : names.isError || book.isError ? (
          <p className="text-sm text-ink/70">The books couldn’t be loaded. Check your connection and try again.</p>
        ) : !chapter ? (
          <p className="text-sm text-ink/70">None of the reference books has a chapter on this remedy. Its Materia Medica page has what the app knows.</p>
        ) : (
          <div className="space-y-4 font-serif text-[15px] leading-relaxed text-black">
            <p className="font-sans text-xs text-ink/70">
              {shown!.meta.label} — {chapter.name}
            </p>
            {parseSections(chapter.text).map(({ heading, items }, i) => {
              const body = items.map((it, j) => (
                <p key={j}>
                  {it.bullet && <span aria-hidden>• </span>}
                  {it.label && <strong className="font-sans font-semibold">{it.label}: </strong>}
                  <MentionText text={it.text} />
                </p>
              ));
              return heading ? (
                <Collapsible key={`${shown!.meta.id}:${i}`} as="section">
                  <h3 className="mb-2 font-sans text-xs font-semibold uppercase tracking-wide text-brand-600">
                    <CollapseToggle>{heading}</CollapseToggle>
                  </h3>
                  <CollapseBody className="space-y-2">{body}</CollapseBody>
                </Collapsible>
              ) : (
                <div key={`${shown!.meta.id}:${i}`} className="space-y-2">
                  {body}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
