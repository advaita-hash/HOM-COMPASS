import { type ElementType, type ReactNode, createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { REVEAL } from './reveal';

// ---------------------------------------------------------------------------
// A heading that folds its section away, keeping the heading a heading
// (the disclosure pattern: <h2><button aria-expanded>…</button></h2>).
//
//   <Collapsible as="section" className="card p-4">
//     <h2 className="…"><CollapseToggle>Notes</CollapseToggle></h2>
//     <CollapseBody>…</CollapseBody>
//   </Collapsible>
//
// Sections start open. Folded content stays mounted (hidden), so code that
// looks something up inside still finds it; reveal (or revealAndScroll)
// shows such an element first.
// ---------------------------------------------------------------------------

const Ctx = createContext<{ open: boolean; toggle: () => void; show: () => void; id: string } | null>(null);

export function Collapsible({
  as: Tag = 'div',
  className,
  children,
  ...rest
}: { as?: ElementType; className?: string; children: ReactNode } & Record<string, unknown>) {
  const [open, setOpen] = useState(true);
  const id = useId();
  const show = useCallback(() => setOpen(true), []);
  return (
    <Ctx.Provider value={{ open, toggle: () => setOpen((o) => !o), show, id }}>
      <Tag className={className} {...rest}>
        {children}
      </Tag>
    </Ctx.Provider>
  );
}

/** The button inside the heading: the heading's words, then a chevron that turns down when open. */
export function CollapseToggle({ children, className = '' }: { children: ReactNode; className?: string }) {
  const c = useContext(Ctx)!;
  return (
    <button
      type="button"
      aria-expanded={c.open}
      aria-controls={c.id}
      onClick={c.toggle}
      className={`inline-flex max-w-full items-center gap-1 rounded text-left ${className}`}
    >
      <span className="min-w-0">{children}</span>
      <ChevronRight
        aria-hidden
        strokeWidth={2.5}
        className={`h-[1em] w-[1em] shrink-0 opacity-60 transition-transform duration-300 ease-spring ${c.open ? 'rotate-90' : ''}`}
      />
    </button>
  );
}

/** What the heading folds away. `className` applies while open; folded, it is hidden. */
export function CollapseBody({ children, className = '' }: { children: ReactNode; className?: string }) {
  const c = useContext(Ctx)!;
  const ref = useRef<HTMLDivElement>(null);
  const { show } = c;
  useEffect(() => {
    const el = ref.current;
    el?.addEventListener(REVEAL, show);
    return () => el?.removeEventListener(REVEAL, show);
  }, [show]);
  return (
    // folded, drop the classes: a display class ("grid", "flex") would override the hidden attribute
    <div ref={ref} id={c.id} hidden={!c.open} data-collapsed={c.open ? undefined : ''} className={c.open ? className : undefined}>
      {children}
    </div>
  );
}
