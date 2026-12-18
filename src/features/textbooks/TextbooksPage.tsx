import { type ReactNode, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, GraduationCap, Loader2, Search } from 'lucide-react';
import { CollapseBody, CollapseToggle, Collapsible } from '../../components/ui/Collapsible';
import { revealAndScroll } from '../../components/ui/reveal';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Marked } from '../materia-medica/TextSearchResults';
import { relatedOf, termRanges, termsOf } from '../materia-medica/textSearch';
import CommonRoomSignIn from '../notes/CommonRoomSignIn';
import { useCommonRoomSession } from '../notes/useCommonRoom';
import { findTopic } from './search';
import type { Textbook } from './types';
import { TEXTBOOKS, useTextbook, useTextbookAccess } from './useTextbook';

/** Mentions listed at most; the heading above them gives the full count. */
const SHOWN = 60;
/** Paragraphs a section view renders at most. */
const SECTION_MAX = 300;

/** "Ch 4 · Derangements of Homeostasis › OEDEMA › DEFINITION AND TYPES" */
function Where({ book, i, upTo }: { book: Textbook; i: number; upTo?: number }) {
  const b = book.blocks[i];
  const chapter = book.chapters.find((c) => c.n === b.c)?.title ?? '';
  const path = book.paths[b.h].slice(0, upTo);
  return (
    <p className="text-xs text-ink/70">
      Ch {b.c} · {[chapter, ...path].join(' › ')}
    </p>
  );
}

/** The text around the first match, for a one-glance mention. */
function snippet(text: string, terms: string[]): string {
  const at = termRanges(text, terms)[0]?.[0] ?? 0;
  const from = Math.max(0, at - 110);
  const start = from ? text.indexOf(' ', from) + 1 : 0;
  const end = Math.min(text.length, at + 190);
  return (start ? '… ' : '') + text.slice(start, end) + (end < text.length ? ' …' : '');
}

function Results({ book, query, open }: { book: Textbook; query: string; open: (i: number, depth: number) => string }) {
  const terms = useMemo(() => termsOf(query), [query]);
  const result = useMemo(() => findTopic(book, query), [book, query]);
  const related = relatedOf(terms);
  const total = result.defined.length + result.mentions.length;
  if (!terms.some((t) => t.length >= 3)) {
    return <p className="text-sm text-ink/70">Type a topic to find where the book defines it, discusses it and mentions it.</p>;
  }
  if (!total && !result.sections.length) return <p className="text-sm text-ink/70">Nothing in this book mentions that.</p>;
  const para = (i: number) => (
    <>
      {book.blocks[i].l && <strong className="font-semibold text-ink/90">{book.blocks[i].l} </strong>}
      <Marked text={book.blocks[i].t} terms={terms} />
    </>
  );
  // a paragraph opens inside its parent section, so the reader can read on
  const parentDepth = (i: number) => Math.max(1, book.paths[book.blocks[i].h].length - 1);
  return (
    <div className="space-y-6">
      {result.via && (
        <p className="text-sm text-ink/70">
          No section of this book is headed “{query.trim()}”. Showing where it covers {result.via}.
        </p>
      )}
      {related.length > 0 && (
        <p className="text-sm text-ink/70">
          Also finding related terms: {related.join(', ')}. Put a word in quotes to find only that word.
        </p>
      )}
      {result.defined.length > 0 && (
        <Collapsible as="section" aria-labelledby="tb-defined">
          <h2 id="tb-defined" className="mb-2 text-base font-semibold text-ink/90">
            <CollapseToggle>Defined here</CollapseToggle>
          </h2>
          <CollapseBody>
            <ul className="space-y-3">
              {result.defined.map((i) => (
                <li key={i} className="card p-4">
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <Where book={book} i={i} />
                    <span className="shrink-0 text-xs tabular-nums text-ink/70">p. {book.blocks[i].p}</span>
                  </div>
                  <p className="font-serif text-subhead leading-relaxed text-ink/80">{para(i)}</p>
                  <Link to={open(i, parentDepth(i))} className="mt-2 inline-flex min-h-[44px] items-center text-sm font-medium text-brand-700 hover:underline">
                    Read this section
                  </Link>
                </li>
              ))}
            </ul>
          </CollapseBody>
        </Collapsible>
      )}
      {result.sections.length > 0 && (
        <Collapsible as="section" aria-labelledby="tb-sections">
          <h2 id="tb-sections" className="mb-2 text-base font-semibold text-ink/90">
            <CollapseToggle>Main discussion</CollapseToggle>
          </h2>
          <CollapseBody>
            <ul className="card divide-y divide-ink/10">
              {result.sections.map((s) => (
                <li key={s.first}>
                  <Link to={open(s.first, s.path.length === 1 && s.path[0] === book.chapters.find((c) => c.n === book.blocks[s.first].c)?.title ? 0 : s.path.length)} className="block min-h-[44px] px-4 py-3 hover:bg-accent/[0.06]">
                    <span className="block font-medium text-ink/90">{s.path[s.path.length - 1]}</span>
                    <span className="block text-xs text-ink/70">
                      Ch {book.blocks[s.first].c} · from p. {book.blocks[s.first].p} · {s.count} {s.count === 1 ? 'paragraph' : 'paragraphs'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CollapseBody>
        </Collapsible>
      )}
      {result.mentions.length > 0 && (
        <Collapsible as="section" aria-labelledby="tb-mentions">
          <h2 id="tb-mentions" className="mb-2 text-base font-semibold text-ink/90">
            <CollapseToggle>Also mentioned ({result.mentions.length.toLocaleString()})</CollapseToggle>
          </h2>
          <CollapseBody>
            {result.mentions.length > SHOWN && <p className="mb-2 text-sm text-ink/70">Showing the first {SHOWN}, in book order. Add a word to narrow.</p>}
            <ul className="card divide-y divide-ink/10">
              {result.mentions.slice(0, SHOWN).map((i) => (
                <li key={i}>
                  <Link to={open(i, parentDepth(i))} className="block min-h-[44px] px-4 py-3 hover:bg-accent/[0.06]">
                    <span className="flex items-start justify-between gap-3">
                      <Where book={book} i={i} />
                      <span className="shrink-0 text-xs tabular-nums text-ink/70">p. {book.blocks[i].p}</span>
                    </span>
                    <span className="mt-1 block font-serif text-subhead leading-relaxed text-ink/80">
                      <Marked text={snippet(`${book.blocks[i].l ? book.blocks[i].l + ' ' : ''}${book.blocks[i].t}`, terms)} terms={terms} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CollapseBody>
        </Collapsible>
      )}
    </div>
  );
}

/** One section of the book: the paragraphs under the first `depth` headings of paragraph `at`. */
function SectionView({ book, at, depth, query, back }: { book: Textbook; at: number; depth: number; query: string; back: string }) {
  const terms = useMemo(() => termsOf(query), [query]);
  const target = useRef<HTMLDivElement>(null);
  const start = book.blocks[at];
  const prefix = book.paths[start.h].slice(0, depth);
  const inside = (i: number) => {
    const b = book.blocks[i];
    return !!b && b.c === start.c && prefix.every((h, d) => book.paths[b.h][d] === h);
  };
  let first = at;
  while (first > 0 && at - first < SECTION_MAX / 2 && inside(first - 1)) first--;
  let last = at;
  while (last - first < SECTION_MAX && inside(last + 1)) last++;
  useEffect(() => {
    revealAndScroll(target.current, { block: 'center' });
  }, [at]);
  const chapter = book.chapters.find((c) => c.n === start.c)?.title ?? '';
  // each heading folds what follows it, down to the next heading of its level or above
  type Fold = { d: number; title?: string; key: string; rows: (ReactNode | Fold)[] };
  const isFold = (r: ReactNode | Fold): r is Fold => typeof r === 'object' && r !== null && 'rows' in r;
  const root: Fold = { d: -1, key: 'root', rows: [] };
  const open: Fold[] = [root];
  const push = (row: ReactNode | Fold) => open[open.length - 1].rows.push(row);
  const asNode = (f: Fold): ReactNode => (
    <Collapsible key={f.key} as="section">
      <h3 className={`mt-6 font-semibold text-ink/90 ${f.d === 0 ? 'text-lg' : f.d === 1 ? 'text-base' : 'text-sm'}`}>
        <CollapseToggle>{f.title}</CollapseToggle>
      </h3>
      <CollapseBody>{f.rows.map((r) => (isFold(r) ? asNode(r) : r))}</CollapseBody>
    </Collapsible>
  );
  for (let i = first; i <= last; i++) {
    const b = book.blocks[i];
    const path = book.paths[b.h];
    const prev = i > first ? book.paths[book.blocks[i - 1].h] : prefix.slice(0, -1);
    // print each heading once, where it first differs from the paragraph before
    let d = 0;
    while (d < path.length && path[d] === prev[d]) d++;
    for (; d < path.length; d++) {
      while (open[open.length - 1].d >= d) open.pop();
      const fold: Fold = { d, title: path[d], key: `h${i}-${d}`, rows: [] };
      push(fold);
      open.push(fold);
    }
    // a paragraph under a shallower heading than the one before leaves the deeper sections
    while (open[open.length - 1].d >= path.length) open.pop();
    if (i === first || book.blocks[i - 1].p !== b.p) push(<p key={`p${i}`} className="mt-3 text-right text-2xs tabular-nums text-ink/70">p. {b.p}</p>);
    push(
      <div
        key={i}
        ref={i === at ? target : undefined}
        className={`mt-2 font-serif text-subhead leading-relaxed text-ink/80 ${b.k ? 'rounded-lg border border-ink/10 bg-accent/[0.06] p-3' : ''} ${i === at && query ? 'rounded-lg ring-2 ring-accent/40 ring-offset-4 ring-offset-canvas' : ''}`}
      >
        {b.l && <strong className="font-semibold text-ink/90">{b.l} </strong>}
        <Marked text={b.t} terms={terms} />
      </div>,
    );
  }
  return (
    <article>
      <Link to={back} className="mb-4 inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to results
      </Link>
      <p className="text-xs text-ink/70">
        {book.title} · Ch {start.c} · {chapter}
      </p>
      {root.rows.map((r) => (isFold(r) ? asNode(r) : r))}
      {inside(last + 1) && <p className="mt-6 text-sm text-ink/70">This section continues in the book.</p>}
    </article>
  );
}

/** Search the course textbooks: where a topic is defined, discussed and mentioned. Members of the 2nd and 3rd year groups only. */
export default function TextbooksPage() {
  const session = useCommonRoomSession();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const deferred = useDeferredValue(query);
  const meta = TEXTBOOKS.find((b) => b.id === params.get('book')) ?? TEXTBOOKS[0];
  const access = useTextbookAccess(session?.user.id);
  const book = useTextbook(meta.id, access.data === true);
  const at = params.get('at');
  const keep = { ...(meta !== TEXTBOOKS[0] ? { book: meta.id } : {}), ...(query ? { q: query } : {}) };
  const link = (extra: Record<string, string>) => `/textbooks?${new URLSearchParams({ ...keep, ...extra })}`;

  return (
    <div className="mx-auto max-w-3xl p-6 md:p-8">
      <header className="mb-6 flex items-center gap-3">
        <GraduationCap className="mt-1 h-6 w-6 shrink-0 self-start text-brand-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-slate-800">Textbooks</h1>
          <p className="text-sm text-ink/70">Find where a topic is defined, discussed and mentioned.</p>
        </div>
      </header>

      {session === undefined ? (
        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
      ) : !session ? (
        <CommonRoomSignIn intro="The textbooks are for students in the 2nd and 3rd year groups. Sign in with your Common Room account to search them." />
      ) : access.isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
      ) : access.data === false ? (
        <p role="status" className="text-sm text-ink/80">
          The textbooks are for students in the 2nd and 3rd year groups. Join your year’s group in Common Room (ask your class for its code), then open this page again.
        </p>
      ) : access.data !== true ? (
        // the check failed or is waiting for a connection: never show a book cached for another account
        <p role="alert" className="text-sm text-red-600">
          Couldn’t check your access to the textbooks. Check your connection and try again.
        </p>
      ) : book.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-ink/70">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading {meta.title}…
        </p>
      ) : book.isError || !book.data ? (
        <p role="alert" className="text-sm text-red-600">
          The textbook couldn’t be loaded. Check your connection and try again.
        </p>
      ) : at !== null && book.data.blocks[+at] ? (
        <SectionView book={book.data} at={+at} depth={+(params.get('d') ?? 1)} query={query} back={link({})} />
      ) : (
        <>
          <SegmentedControl
            className="mb-2"
            ariaLabel="Textbook"
            value={meta.id}
            // the search carries over to the other book
            onChange={(id) => setParams({ ...(id !== TEXTBOOKS[0].id ? { book: id } : {}), ...(query ? { q: query } : {}) }, { replace: true })}
            options={TEXTBOOKS.map((b) => ({ value: b.id, label: b.label }))}
          />
          <p className="mb-3 text-xs text-ink/70">
            {meta.title}, {meta.author}
          </p>
          <div className="relative mb-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              value={query}
              onChange={(e) => setParams({ ...(meta !== TEXTBOOKS[0] ? { book: meta.id } : {}), ...(e.target.value ? { q: e.target.value } : {}) }, { replace: true })}
              type="search"
              aria-label="Search the textbook"
              placeholder="A topic, e.g. oedema, thrombosis…"
              className="w-full rounded-lg border border-slate-200 bg-surface py-3 pl-10 pr-3 text-sm focus:outline-none"
            />
          </div>
          <Results book={book.data} query={deferred} open={(i, d) => link({ at: String(i), d: String(d) })} />
        </>
      )}
    </div>
  );
}
