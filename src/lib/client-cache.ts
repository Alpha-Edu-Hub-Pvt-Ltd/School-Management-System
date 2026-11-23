/**
 * In-Memory Client Navigation Session Cache.
 * 
 * Non-functional Performance Optimization:
 * - When navigating between tabs in the institutional app (Single-Page App navigation),
 *   previously fetched data is served instantaneously in 0ms without re-querying the server.
 * - When the user reloads the browser tab (F5 / Ctrl+R / window.location.reload()),
 *   the JavaScript memory context resets completely, causing fresh data to be retrieved from the database.
 * - All cache entries are tenant-isolated using the institution ID in the key.
 * - Mutations and explicit refresh actions can invalidate entries immediately.
 */

declare global {
  // eslint-disable-next-line no-var
  var __clientNavSessionCache: Map<string, any> | undefined;
}

function getStore(): Map<string, any> {
  if (typeof window === 'undefined') {
    return new Map<string, any>();
  }
  if (!window.__clientNavSessionCache) {
    window.__clientNavSessionCache = new Map<string, any>();
  }
  return window.__clientNavSessionCache;
}

export function getClientNavCache<T>(key: string): T | null {
  const store = getStore();
  return (store.get(key) as T) ?? null;
}

export function setClientNavCache<T>(key: string, data: T): void {
  const store = getStore();
  store.set(key, data);
}

export function hasClientNavCache(key: string): boolean {
  const store = getStore();
  return store.has(key);
}

export function invalidateClientNavCache(keyOrPrefix?: string): void {
  const store = getStore();
  if (!keyOrPrefix) {
    store.clear();
    return;
  }
  Array.from(store.keys()).forEach((k) => {
    if (k === keyOrPrefix || k.startsWith(keyOrPrefix)) {
      store.delete(k);
    }
  });
}
