import {
  ArrowDownRight,
  ArrowUpRight,
  BookMarked,
  Brain,
  KeyRound,
  Leaf,
  Sparkles,
} from 'lucide-react';
import type { Remedy } from '../../data/remedies';
import { CollapseBody, CollapseToggle, Collapsible } from '../../components/ui/Collapsible';

function Section({
  icon: Icon,
  title,
  items,
  accent = 'text-brand-600',
  dot = 'bg-slate-500',
}: {
  icon: typeof Leaf;
  title: string;
  items: string[];
  accent?: string;
  /** literal bg-* class, so Tailwind generates it (a built class name would not be) */
  dot?: string;
}) {
  return (
    <Collapsible className="card p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon className={`h-4 w-4 ${accent}`} />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink/70">
          <CollapseToggle>{title}</CollapseToggle>
        </h3>
      </div>
      <CollapseBody>
        <ul className="space-y-2">
          {items.map((item, i) => (
            <li key={i} className="flex gap-2 text-sm text-slate-700">
              <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CollapseBody>
    </Collapsible>
  );
}

/** Full presentational view of a single remedy. */
export function RemedyDetail({ remedy }: { remedy: Remedy }) {
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="card overflow-hidden">
        <div className="bg-gradient-to-r from-art-pine to-art-sea px-6 py-6 text-white">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/80">Study card</p>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-serif text-3xl font-bold">{remedy.name}</h1>
            <span className="rounded-md bg-white/20 px-2 py-1 text-sm font-medium">
              {remedy.abbr}
            </span>
          </div>
          <p className="mt-1 text-sm text-white/80">
            {remedy.commonName} · {remedy.source}
          </p>
          <p className="mt-3 max-w-2xl font-serif text-subhead italic leading-relaxed text-white/95">
            “{remedy.essence}”
          </p>
        </div>
      </div>

      {/* Keynotes — highlighted */}
      <Collapsible data-tour="materia-medica-keynotes" className="card border-brand-200 bg-brand-50/50 p-5">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-brand-700" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-800">
            <CollapseToggle>Keynotes</CollapseToggle>
          </h2>
        </div>
        <CollapseBody>
          <ul className="grid gap-2 sm:grid-cols-2">
            {remedy.keynotes.map((k, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-800">
                <Sparkles className="mt-1 h-4 w-4 shrink-0 text-brand-500" />
                <span>{k}</span>
              </li>
            ))}
          </ul>
        </CollapseBody>
      </Collapsible>

      <div className="grid gap-4 md:grid-cols-2">
        <Section icon={Brain} title="Mind & Emotions" items={remedy.mind} accent="text-grade-3" dot="bg-grade-3" />
        <Section icon={Leaf} title="Physical Generals" items={remedy.generals} accent="text-brand-600" dot="bg-brand-600" />
        <Section
          icon={ArrowDownRight}
          title="Worse from (aggravation)"
          items={remedy.worse}
          accent="text-grade-4"
          dot="bg-grade-4"
        />
        <Section
          icon={ArrowUpRight}
          title="Better from (amelioration)"
          items={remedy.better}
          accent="text-grade-2"
          dot="bg-grade-2"
        />
      </div>

      <Section
        icon={BookMarked}
        title="Representative rubrics"
        items={remedy.keyRubrics}
        accent="text-slate-500"
        dot="bg-slate-500"
      />
    </div>
  );
}
