/** Scroll position in chapters (0 = hero). Mutable on purpose: the render loop reads it every frame. */
export const scroll = { chapter: 0 };

export function trackScroll(onChapter: (index: number) => void): () => void {
  const read = () => {
    const sections = document.querySelectorAll<HTMLElement>('[data-chapter]');
    const middle = window.innerHeight / 2;
    let value = 0;
    sections.forEach((el, i) => {
      const next = sections[i + 1];
      const center = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      const here = center(el);
      if (here > middle) return;
      value = next ? i + Math.min(1, (middle - here) / (center(next) - here)) : i;
    });
    /* The text of a chapter shows only around its own place, so it never slides over the drawing of another. */
    sections.forEach((el, i) => {
      const [gone, over] = el.classList.contains('wide') ? [value < i ? 0.2 : 0.26, 0.08] : [0.5, 0.22];
      el.style.setProperty('--near', String(Math.min(1, Math.max(0, (gone - Math.abs(value - i)) / over))));
    });
    scroll.chapter = value;
    document.documentElement.style.setProperty('--progress', String(value / Math.max(1, sections.length - 1)));
    onChapter(Math.round(value));
  };
  read();
  window.addEventListener('scroll', read, { passive: true });
  window.addEventListener('resize', read);
  return () => { window.removeEventListener('scroll', read); window.removeEventListener('resize', read); };
}
