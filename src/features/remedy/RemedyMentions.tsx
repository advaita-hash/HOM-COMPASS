import { Fragment, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { findRemedyMentions } from '../../lib/remedyResolve';
import { remedyPagePath, useRemedyPanel } from './remedyPanel';

// ---------------------------------------------------------------------------
// Remedy names in book text and notes ("Nux-v.", "Nux vomica") become links.
// A click opens that remedy in the side panel (RemedyPanel), beside what is
// being read; a modified click (new tab) or the panel's own link goes to the
// remedy's Materia Medica page, /remedy/:name.
// ---------------------------------------------------------------------------

/** One remedy name as written, linked to its Materia Medica page and opening the side panel on a plain click. */
export function RemedyLink({ name, children }: { name: string; children: ReactNode }) {
  const open = useRemedyPanel((s) => s.open);
  const pending = useRef<number>();
  useEffect(() => () => window.clearTimeout(pending.current), []);
  return (
    <Link
      to={remedyPagePath(name)}
      // a drag that starts on the name still selects text (for pinning notes)
      draggable={false}
      title={`${name}: open beside this page`}
      onClick={(e) => {
        // new tab or window: the browser's own way
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey) return;
        // in a sheet or dialog the panel would sit behind it: go to the Materia Medica page instead
        if (e.currentTarget.closest('[aria-modal="true"]')) return;
        e.preventDefault();
        // shift extends a selection; a double click selects the word: neither opens the panel
        if (e.shiftKey || e.detail > 1) return window.clearTimeout(pending.current);
        const link = e.currentTarget;
        // wait out a double click, and leave a selection that ends on the name alone
        pending.current = window.setTimeout(() => {
          if (window.getSelection()?.isCollapsed !== false) open(name, link);
        }, 250);
      }}
      className="text-inherit underline decoration-brand-500/50 decoration-dotted underline-offset-2 hover:decoration-solid"
    >
      {children}
    </Link>
  );
}

/** Plain text with every remedy it names linked. */
export function MentionText({ text }: { text: string }) {
  const parts = useMemo(() => {
    const out: ReactNode[] = [];
    let at = 0;
    for (const m of findRemedyMentions(text)) {
      if (m.start > at) out.push(text.slice(at, m.start));
      out.push(<RemedyLink name={m.name}>{text.slice(m.start, m.end)}</RemedyLink>);
      at = m.end;
    }
    out.push(text.slice(at));
    return out;
  }, [text]);
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </>
  );
}
