export const FALLBACK_PUBLIC_APP_URL = 'https://sk-kouzina-devis.onrender.com/';
export const ADMIN_PUBLIC_URL_STORAGE_KEY = 'sk_admin_public_app_url';

const LEGACY_DEFAULT_URLS = new Set([
  'https://sk-kouzina.onrender.com',
  'https://sk-kouzina.onrender.com/',
  'https://sk-kouzina-site.onrender.com',
  'https://sk-kouzina-site.onrender.com/',
  'https://skkouzina.ma',
  'https://skkouzina.ma/',
  'https://www.skkouzina.ma',
  'https://www.skkouzina.ma/',
  'http://skkouzina.ma',
  'http://skkouzina.ma/',
  'http://www.skkouzina.ma',
  'http://www.skkouzina.ma/',
]);

const BLOCKED_URL_PATTERNS = [
  'aistudio.google.com',
  'ai.studio',
  'ais-dev',
  'ais-pre',
  'run.app',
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

function isLocalhostOrigin(rawUrl: string): boolean {
  const lower = rawUrl.trim().toLowerCase();
  return (
    lower.includes('://localhost') ||
    lower.includes('://127.0.0.1') ||
    lower.includes('://0.0.0.0')
  );
}

function isLegacyDefaultUrl(rawUrl: string): boolean {
  const lower = rawUrl.trim().toLowerCase();
  if (!lower) return false;
  if (LEGACY_DEFAULT_URLS.has(lower)) return true;
  return (
    lower.includes('skkouzina.ma') ||
    lower.includes('://sk-kouzina.onrender.com') ||
    lower.includes('://sk-kouzina-site.onrender.com')
  );
}

export interface SanitizeUrlResult {
  cleanUrl: string;
  wasBlocked: boolean;
}

/**
 * Retourne automatiquement l'URL publique Render statique propre
 * (https://sk-kouzina-devis.onrender.com/) par défaut lorsque le domaine courant
 * est un lien d'aperçu/développement bloqué, localhost ou un ancien domaine.
 */
export function getDefaultPublicAppUrl(): string {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return FALLBACK_PUBLIC_APP_URL;
  }
  const origin = window.location.origin.trim();
  if (
    !/^https?:\/\//i.test(origin) ||
    isBlockedPreviewOrDevUrl(origin) ||
    isLocalhostOrigin(origin) ||
    isLegacyDefaultUrl(origin)
  ) {
    return FALLBACK_PUBLIC_APP_URL;
  }
  return origin.endsWith('/') ? origin : `${origin}/`;
}

export function inspectAndSanitizeAppUrl(
  rawUrl: string,
  fallbackUrl: string = FALLBACK_PUBLIC_APP_URL
): SanitizeUrlResult {
  const safeFallback =
    fallbackUrl &&
    !isBlockedPreviewOrDevUrl(fallbackUrl) &&
    !isLocalhostOrigin(fallbackUrl) &&
    !isLegacyDefaultUrl(fallbackUrl)
      ? fallbackUrl.trim()
      : FALLBACK_PUBLIC_APP_URL;

  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { cleanUrl: safeFallback, wasBlocked: false };
  }

  if (isBlockedPreviewOrDevUrl(trimmed)) {
    return { cleanUrl: safeFallback, wasBlocked: true };
  }

  if (isLegacyDefaultUrl(trimmed)) {
    return { cleanUrl: safeFallback, wasBlocked: false };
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

    if (isLegacyDefaultUrl(parsed.origin)) {
      return { cleanUrl: safeFallback, wasBlocked: false };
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

export function loadStoredPublicAppUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(ADMIN_PUBLIC_URL_STORAGE_KEY);
    if (!stored || !stored.trim()) return null;
    const trimmed = stored.trim();
    if (isLegacyDefaultUrl(trimmed)) {
      window.localStorage.setItem(ADMIN_PUBLIC_URL_STORAGE_KEY, FALLBACK_PUBLIC_APP_URL);
      return FALLBACK_PUBLIC_APP_URL;
    }
    const result = inspectAndSanitizeAppUrl(trimmed, FALLBACK_PUBLIC_APP_URL);
    if (result.wasBlocked || result.cleanUrl !== trimmed) {
      window.localStorage.setItem(ADMIN_PUBLIC_URL_STORAGE_KEY, result.cleanUrl);
    }
    return result.cleanUrl;
  } catch {
    return null;
  }
}

/**
 * Garantit qu'une URL de publication propre (par défaut https://sk-kouzina-devis.onrender.com/)
 * remplace automatiquement tout ancien domaine (skkouzina.ma) ou lien d'aperçu bloqué
 * dans localStorage au chargement de l'application et du panneau Admin.
 */
export function ensureDefaultPublicAppUrlStored(): {
  url: string;
  wasBlocked: boolean;
} {
  const defaultClean = getDefaultPublicAppUrl();
  if (typeof window === 'undefined') {
    return { url: defaultClean, wasBlocked: false };
  }
  try {
    const rawStored = window.localStorage.getItem(ADMIN_PUBLIC_URL_STORAGE_KEY)?.trim() || '';
    if (!rawStored || isLegacyDefaultUrl(rawStored)) {
      const saved = saveStoredPublicAppUrl(defaultClean);
      return { url: saved, wasBlocked: false };
    }
    const checked = inspectAndSanitizeAppUrl(rawStored, defaultClean);
    if (checked.wasBlocked) {
      const saved = saveStoredPublicAppUrl(checked.cleanUrl);
      return { url: saved, wasBlocked: true };
    }
    if (checked.cleanUrl !== rawStored) {
      const saved = saveStoredPublicAppUrl(checked.cleanUrl);
      return { url: saved, wasBlocked: false };
    }
    return { url: checked.cleanUrl, wasBlocked: false };
  } catch {
    return { url: defaultClean, wasBlocked: false };
  }
}
