export const FALLBACK_PUBLIC_APP_URL = 'https://sk-kouzina.onrender.com/';
export const ADMIN_PUBLIC_URL_STORAGE_KEY = 'sk_admin_public_app_url';

const BLOCKED_URL_PATTERNS = [
  'aistudio.google.com',
  'ais-dev-',
  '/apps/',
  'smailelmaleky-star.github.io',
] as const;

const SUSPICIOUS_QUERY_KEYS = new Set([
  'sk_admin',
  'owner',
  'admin',
  'pin',
  'debug',
  'mode',
]);

export function isBlockedPreviewOrDevUrl(rawUrl: string): boolean {
  const lower = rawUrl.trim().toLowerCase();
  if (!lower) return false;
  return BLOCKED_URL_PATTERNS.some((pattern) => lower.includes(pattern));
}

export interface SanitizeUrlResult {
  cleanUrl: string;
  wasBlocked: boolean;
}

/**
 * Retourne automatiquement window.location.origin (ex: URL Render ou domaine .com)
 * lorsque le domaine n'est pas un domaine de développement/aperçu bloqué.
 */
export function getDefaultPublicAppUrl(): string {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return FALLBACK_PUBLIC_APP_URL;
  }
  const origin = window.location.origin.trim();
  if (!/^https?:\/\//i.test(origin) || isBlockedPreviewOrDevUrl(origin)) {
    return FALLBACK_PUBLIC_APP_URL;
  }
  return origin.endsWith('/') ? origin : `${origin}/`;
}

export function inspectAndSanitizeAppUrl(
  rawUrl: string,
  fallbackUrl: string = FALLBACK_PUBLIC_APP_URL
): SanitizeUrlResult {
  const safeFallback =
    fallbackUrl && !isBlockedPreviewOrDevUrl(fallbackUrl)
      ? fallbackUrl.trim()
      : FALLBACK_PUBLIC_APP_URL;

  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { cleanUrl: safeFallback, wasBlocked: false };
  }

  if (isBlockedPreviewOrDevUrl(trimmed)) {
    return { cleanUrl: safeFallback, wasBlocked: true };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { cleanUrl: safeFallback, wasBlocked: false };
    }

    if (
      isBlockedPreviewOrDevUrl(parsed.hostname) ||
      isBlockedPreviewOrDevUrl(parsed.pathname) ||
      isBlockedPreviewOrDevUrl(parsed.href)
    ) {
      return { cleanUrl: safeFallback, wasBlocked: true };
    }

    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SUSPICIOUS_QUERY_KEYS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }

    if (
      parsed.hash &&
      /(sk_admin|owner|admin|pin|debug|mode|token|secret)/i.test(parsed.hash)
    ) {
      parsed.hash = '';
    }
    if (parsed.hash === '#') {
      parsed.hash = '';
    }

    const cleanSearch = parsed.searchParams.toString();
    const searchPart = cleanSearch ? `?${cleanSearch}` : '';
    const pathPart = parsed.pathname || '/';
    const cleanUrl = `${parsed.origin}${pathPart}${searchPart}${parsed.hash}`;

    return { cleanUrl, wasBlocked: false };
  } catch {
    return { cleanUrl: safeFallback, wasBlocked: false };
  }
}

export function sanitizeCleanAppUrl(
  rawUrl: string,
  fallbackUrl: string = FALLBACK_PUBLIC_APP_URL
): string {
  return inspectAndSanitizeAppUrl(rawUrl, fallbackUrl).cleanUrl;
}

export function loadStoredPublicAppUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(ADMIN_PUBLIC_URL_STORAGE_KEY);
    if (!stored || !stored.trim()) return null;
    const result = inspectAndSanitizeAppUrl(stored, FALLBACK_PUBLIC_APP_URL);
    return result.wasBlocked ? null : result.cleanUrl;
  } catch {
    return null;
  }
}

export function saveStoredPublicAppUrl(url: string): string {
  const cleanUrl = sanitizeCleanAppUrl(url, FALLBACK_PUBLIC_APP_URL);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ADMIN_PUBLIC_URL_STORAGE_KEY, cleanUrl);
    } catch {
      // ignore storage errors
    }
  }
  return cleanUrl;
}
