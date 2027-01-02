import { NavigationType, type Location } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const at = (pathname: string, key: string) => ({ pathname, key }) as Location;

/** The person scrolls. */
function scroll(y: number) {
  window.scrollTo(0, y);
  window.dispatchEvent(new Event('scroll'));
}

describe('scrollToScreen', () => {
  let scrollToScreen: typeof import('@/lib/screen-scroll').scrollToScreen;
  let stop: () => void;
  beforeEach(async () => {
    vi.resetModules();
    const module = await import('@/lib/screen-scroll');
    scrollToScreen = module.scrollToScreen;
    stop = module.trackScroll();
    window.scrollTo(0, 0);
    scrollToScreen(at('/grupos/g1', 'a'), NavigationType.Pop);
  });
  afterEach(() => stop());

  it('a new screen opens at the top, and going back returns to where it was', () => {
    scroll(500);
    expect(scrollToScreen(at('/grupos/g1/gastos/e1', 'b'), NavigationType.Push)).toBe(-500);
    expect(window.scrollY).toBe(0);
    scroll(80);
    expect(scrollToScreen(at('/grupos/g1', 'a'), NavigationType.Pop)).toBe(420);
    expect(window.scrollY).toBe(500);
  });

  it('opening again a screen visited before starts at the top', () => {
    scroll(500);
    scrollToScreen(at('/cuenta', 'b'), NavigationType.Push);
    scrollToScreen(at('/grupos/g1', 'c'), NavigationType.Push);
    expect(window.scrollY).toBe(0);
  });

  it('changing only the search params does not move, and is remembered', () => {
    scroll(300);
    expect(scrollToScreen(at('/grupos/g1', 'b'), NavigationType.Replace)).toBe(0);
    expect(window.scrollY).toBe(300);
    scrollToScreen(at('/cuenta', 'c'), NavigationType.Push);
    scrollToScreen(at('/grupos/g1', 'b'), NavigationType.Pop);
    expect(window.scrollY).toBe(300);
  });
});
