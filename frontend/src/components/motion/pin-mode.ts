/** Pinning is reliable on a tall window. Short laptop heights stack the sections instead. */
export const PIN_MIN_HEIGHT = 720;

export function pinsAllowed() {
  if (typeof window === "undefined") return true;
  if (window.innerHeight < PIN_MIN_HEIGHT) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
