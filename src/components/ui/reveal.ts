// Folded sections (Collapsible.tsx) listen for this event and unfold.
export const REVEAL = 'collapsible:reveal';

/** Unfold every folded section around `el`; resolves once it shows (React renders it within a few frames). */
export function reveal(el: Element | null | undefined): Promise<void> {
  const folded = () => el?.parentElement?.closest('[data-collapsed]');
  for (let f = folded(); f; f = f.parentElement?.closest('[data-collapsed]')) f.dispatchEvent(new Event(REVEAL));
  return new Promise((done) => {
    let frames = 0;
    const wait = () => (folded() && ++frames < 10 ? requestAnimationFrame(wait) : done());
    wait();
  });
}

/** reveal(el), then scroll it into view. */
export function revealAndScroll(el: Element | null | undefined, options?: ScrollIntoViewOptions) {
  if (el) void reveal(el).then(() => el.scrollIntoView(options));
}
