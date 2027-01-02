import { NavigationType, type Location } from 'react-router';

// Where each screen is scrolled to (docs/claude/web/sensacion-de-app.md → "Scroll"). Not React
// Router's <ScrollRestoration>: it also acts when only the search params change, and would send
// Filters to the top with every letter typed.

/** Scroll position of each history entry visited since the app opened. */
const positions = new Map<string, number>();
let current: { key: string; path: string } | null = null;

/** Saves the scroll position while the screen is open. Returns the cleanup. */
export function trackScroll() {
  window.history.scrollRestoration = 'manual';
  const save = () => {
    if (current) positions.set(current.key, window.scrollY);
  };
  window.addEventListener('scroll', save, { passive: true });
  return () => window.removeEventListener('scroll', save);
}

/**
 * To call in the commit that shows `location`. Another screen (another path) opens at the top or,
 * going back (or forward) in the history, where it was left. Changing only the search params
 * doesn't move anything. Returns how much the scroll moved, so the transition can keep the old
 * screen where it was (index.css, `--screen-scroll-shift`).
 */
export function scrollToScreen(location: Location, navType: NavigationType): number {
  const previous = current;
  current = { key: location.key, path: location.pathname };
  if (!previous || previous.path === location.pathname) {
    positions.set(location.key, window.scrollY);
    return 0;
  }
  // The saved one, not `window.scrollY`: a shorter new screen may have already cut it.
  const before = positions.get(previous.key) ?? 0;
  window.scrollTo(0, navType === NavigationType.Pop ? (positions.get(location.key) ?? 0) : 0);
  positions.set(location.key, window.scrollY);
  return window.scrollY - before;
}
