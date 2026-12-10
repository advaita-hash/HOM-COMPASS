import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Check, Loader2, Plus, Search } from 'lucide-react';
import { CloudOff, SearchX, TextSearch } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { REPERTORIES, useRepertory, useRepertorySelection } from './repertoryData';
import { RepertorySelect } from './RepertorySelect';
import { RemedySupportModal } from './RemedySupportModal';
import { useBindWorksheet, useWorksheet } from './worksheetStore';
import { canonicalName } from '../../lib/remedyName';
import { spellings } from '../../lib/medicalTerms';
import { usePageTour } from '../tour/usePageTour';
import { TourButton } from '../tour/TourButton';
import type { Grade, Rubric } from './types';

const GRADE_CLASS: Record<Grade, string> = {
  1: 'text-grade-1',
  2: 'text-grade-2 font-medium italic',
  3: 'text-grade-3 font-semibold',
  4: 'text-grade-4 font-bold',
};

function RemedyChips({
  rubric,
  onRemedy,
}: {
  rubric: Rubric;
  onRemedy: (name: string) => void;
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-sm">
      {rubric.remedies.map((r, i) => (
        <button
          // position + name: unique even if a source lists a remedy twice
          key={`${i}:${r.name}`}
          onClick={() => onRemedy(r.name)}
          data-tour={i === 0 ? 'repertory-remedy' : undefined}
          className={`${GRADE_CLASS[r.grade as Grade]} hover:underline`}
          title={`grade ${r.grade} — Materia Medica support`}
        >
          {canonicalName(r.name)}
        </button>
      ))}
    </div>
  );
}

function RubricRow({ rubric, onRemedy }: { rubric: Rubric; onRemedy: (name: string) => void }) {
  const has = useWorksheet((s) => s.has(rubric.id));
  const toggle = useWorksheet((s) => s.toggle);
  return (
    <div className="flex items-start gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
      <button
        onClick={() => toggle(rubric.id)}
        data-tour="repertory-add"
        className={`tap mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-[background-color,border-color,color,transform] duration-300 ease-spring active:scale-[0.96] ${
          has
            ? 'border-accent bg-accent text-on-accent'
            : 'border-ink/45 text-ink/70 hover:border-accent hover:text-brand-600'
        }`}
        aria-label={has ? 'Remove from case' : 'Add to case'}
        title={has ? 'Remove from case' : 'Add to case'}
      >
        {has ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="text-sm">
          {/* skip the tag when the rubric text already starts with its chapter */}
          {!rubric.rubric.toLowerCase().startsWith(rubric.chapter.toLowerCase()) && (
            <>
              <span className="text-2xs font-medium uppercase tracking-wide text-ink/70">
                {rubric.chapter}
              </span>{' '}
            </>
          )}
          <span className="font-medium text-ink/90">{rubric.rubric}</span>
          <span className="ml-2 text-xs text-ink/70">
            {rubric.remedies.length} {rubric.remedies.length === 1 ? 'remedy' : 'remedies'}
          </span>
        </div>
        <RemedyChips rubric={rubric} onRemedy={onRemedy} />
      </div>
    </div>
  );
}

export default function RepertoryPage() {
  usePageTour('repertory');
  const { data: rep, isLoading, isError, refetch, isFetching } = useRepertory();
  const repId = useRepertorySelection((s) => s.id);
  const repMeta = REPERTORIES.find((r) => r.id === repId);
  useBindWorksheet(repId); // rubrics only ever from the chosen repertory
  // Deep links from Search (/repertory?q=…&chapter=…) land on that rubric.
  const [params] = useSearchParams();
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [chapter, setChapter] = useState<string>(() => params.get('chapter') ?? 'All');
  const [support, setSupport] = useState<{ name: string; rubric: Rubric } | null>(null);
  const count = useWorksheet((s) => s.items.length);

  const LIMIT = 200;
  const q = query.trim().toLowerCase();
  const { shown, total } = useMemo(() => {
    let rs = rep?.rubrics ?? [];
    if (chapter !== 'All') rs = rs.filter((r) => r.chapter === chapter);
    // rubric-text search only (fast over tens of thousands of rubrics), in every spelling ("diarrhoea" finds "diarrhea")
    const alts = q ? spellings(q) : [];
    if (q) rs = rs.filter((r) => {
      const low = r.rubric.toLowerCase();
      return alts.some((s) => low.includes(s));
    });
    return { shown: rs.slice(0, LIMIT), total: rs.length };
  }, [rep, chapter, q]);
  const filtered = shown;
  // With tens of thousands of rubrics, require a search or chapter first.
  const needsFilter = !q && chapter === 'All' && (rep?.rubrics.length ?? 0) > LIMIT;

  return (
    <div className="mx-auto max-w-4xl p-6 md:p-8">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-auto items-center gap-3">
          <BookOpen className="h-6 w-6 shrink-0 text-brand-600" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-slate-800">Repertory</h1>
            <p className="text-sm text-slate-500">
              {rep
                ? `${rep.rubricCount.toLocaleString()} rubrics · ${repMeta?.label ?? rep.title}`
                : isError
                  ? 'Not loaded'
                  : 'Loading…'}
            </p>
          </div>
          <TourButton tour="repertory" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RepertorySelect />
          <Link to="/rubrics-from-text" className="btn-secondary">
            From old text
          </Link>
          <Link to="/analysis" data-tour="repertory-worksheet" className="btn-primary">
            Open case
            {count > 0 && (
              <span className="ml-1 rounded-full bg-white/25 px-2 text-xs">{count}</span>
            )}
          </Link>
        </div>
      </header>

      {repMeta && (
        <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {repMeta.blurb}
        </p>
      )}

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            data-tour="repertory-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search rubrics"
            placeholder="Search rubrics, e.g. thirst…"
            className="w-full rounded-lg border border-slate-200 bg-surface py-3 pl-10 pr-3 text-sm focus:outline-none"
          />
        </div>
        <select
          data-tour="repertory-chapter"
          value={chapter}
          onChange={(e) => setChapter(e.target.value)}
          aria-label="Chapter"
          className="rounded-lg border border-slate-200 bg-surface px-3 py-3 text-sm text-slate-600"
        >
          <option value="All">All chapters</option>
          {rep?.chapters.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 p-8 text-sm text-ink/70">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading repertory…
        </div>
      )}
      {isError && (
        <div className="card">
          <EmptyState
            icon={CloudOff}
            title="The repertory couldn’t load"
            description="Check your connection and try again, or pick another repertory above."
            action={
              <button className="btn-primary" onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? 'Trying…' : 'Try again'}
              </button>
            }
          />
        </div>
      )}

      {rep && needsFilter && (
        <div className="card">
          <EmptyState
            headingLevel="h2"
            icon={TextSearch}
            title={`Search ${rep.rubricCount.toLocaleString()} rubrics`}
            description="Type a symptom above or pick a chapter to browse the repertory in Chapter → Rubric → Sub-rubric order."
            action={
              <button
                data-tour="repertory-browse"
                className="btn-primary"
                onClick={() => setChapter(rep.chapters[0])}
              >
                Browse {rep.chapters[0]}
              </button>
            }
          />
        </div>
      )}

      {rep && !needsFilter && (
        <>
          {/* Grade key right above the results, where the eye already is.
              w-fit: the tour's spotlight hugs the key instead of the full row */}
          <div
            data-tour="repertory-grades"
            className="mb-2 flex w-fit flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/70"
          >
            <span>Grade:</span>
            <span className="text-grade-3 font-semibold">3 bold</span>
            <span className="text-grade-2 font-medium italic">2 italic</span>
            <span className="text-grade-1">1 plain</span>
          </div>
          {total > filtered.length && (
            <p className="mb-2 text-xs text-slate-400">
              Showing {filtered.length} of {total.toLocaleString()} matches — refine your
              search to narrow.
            </p>
          )}
          <div className="card overflow-hidden">
            {filtered.map((r) => (
              <RubricRow
                key={r.id}
                rubric={r}
                onRemedy={(name) => setSupport({ name, rubric: r })}
              />
            ))}
            {filtered.length === 0 && (
              <EmptyState
                icon={SearchX}
                title="No rubrics match"
                description={
                  <>
                    Nothing in {chapter === 'All' ? 'the repertory' : chapter} contains “{query.trim()}”.
                  </>
                }
                action={
                  <button className="btn-secondary" onClick={() => setQuery('')}>
                    Clear search
                  </button>
                }
              />
            )}
          </div>
        </>
      )}

      {support && (
        <RemedySupportModal
          remedyName={support.name}
          rubrics={[support.rubric]}
          onClose={() => setSupport(null)}
        />
      )}
    </div>
  );
}
