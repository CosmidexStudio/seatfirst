import { useState } from 'react';

const reducedQuery = '(prefers-reduced-motion: reduce)';

/** True when the visitor asked their system for less motion. */
export function useReducedMotion(): boolean {
  const [reduced] = useState(() => typeof window !== 'undefined' && window.matchMedia(reducedQuery).matches);
  return reduced;
}
