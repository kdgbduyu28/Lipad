import { useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * False while the browser takes over a pre-built page, true from then on (and always
 * true on a screen opened inside the app). Pre-built HTML knows no search parameters,
 * no dark mode and only the date it was built on; rendering any of those in the first
 * pass would not match it, and React would throw the page away and report error #418.
 */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false);
