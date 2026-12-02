/**
 * A release replaces the site, and the old build's files go with it. A page
 * still running the old build (a tab left open, or HTML kept in the cache)
 * then cannot load a file it had not loaded yet, and says "Failed to fetch
 * dynamically imported module". Reloading once fetches the new build.
 */
const STALE = /dynamically imported module|Importing a module script failed|error loading dynamically/i;
const KEY = 'bbx-stale-reload';

/** Reloads the page, once a minute at most, when `err` is a file that no longer exists. Returns whether it did. */
export function reloadIfStale(err: unknown): boolean {
  if (!STALE.test(String((err as Error)?.message ?? err))) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false; // just reloaded: show the error rather than loop
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

// Vite reports a failed file load here, for the ones it loads ahead of time.
addEventListener('vite:preloadError', (e) => {
  if (reloadIfStale((e as Event & { payload?: unknown }).payload)) e.preventDefault();
});
