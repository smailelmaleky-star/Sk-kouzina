export type PWAUpdateResult =
  | { status: 'reloading' }
  | { status: 'offline' }
  | { status: 'unsupported' };

/**
 * Forces Service Worker update check, activates any waiting worker,
 * clears stale CacheStorage entries, and reloads to load the newest version.
 * Strictly NEVER touches localStorage or sessionStorage so local drafts and
 * subscriber signature accent colors remain 100% intact.
 */
export async function forceUpdatePWAVersion(): Promise<PWAUpdateResult> {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    return { status: 'unsupported' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline' };
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
          } catch {
            // Ignore transient SW update errors
          }

          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            return;
          }

          if (reg.installing) {
            const installing = reg.installing;
            await new Promise<void>((resolve) => {
              let settled = false;
              const done = () => {
                if (settled) return;
                settled = true;
                resolve();
              };
              const timer = window.setTimeout(done, 1500);
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed') {
                  window.clearTimeout(timer);
                  reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
                  done();
                }
              });
            });
          }
        })
      );
    }

    if ('caches' in window) {
      const cacheKeys = await window.caches.keys();
      await Promise.all(cacheKeys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Fallback cleanly to standard reload below
  }

  window.setTimeout(() => {
    window.location.reload();
  }, 150);

  return { status: 'reloading' };
}
