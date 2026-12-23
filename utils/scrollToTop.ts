/** Scroll to top — works on public pages (window) and dashboard layouts (scrollable main). */
export function scrollPageToTop(behavior: ScrollBehavior = 'smooth'): void {
  if (typeof window === 'undefined') return;

  const main = document.querySelector('main');
  if (main instanceof HTMLElement) {
    main.scrollTo({ top: 0, behavior });
  }

  window.scrollTo({ top: 0, behavior });
  document.documentElement.scrollTo({ top: 0, behavior });
}
