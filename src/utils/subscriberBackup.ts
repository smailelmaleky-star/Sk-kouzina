import {
  FALLBACK_PUBLIC_APP_URL,
  inspectAndSanitizeAppUrl,
  sanitizeCleanAppUrl,
} from './appUrl';
import { normalizeSignatureColor } from '../components/SignatureAccent';

export const SUBSCRIBER_BACKUP_SCHEMA_VERSION = 'sk-kouzina-subscribers-v1';

export interface SubscriberBackupEntry {
  id?: string;
  label: string;
  accessCode: string;
  active: boolean;
  status: 'active' | 'suspended';
  accentColor?: string;
  expiresAt?: string | null;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
  createdAt?: string;
}

export interface SubscriberBackupPayload {
  schemaVersion: typeof SUBSCRIBER_BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  appUrl: string;
  subscribers: SubscriberBackupEntry[];
}

export function isValidIsoDateYyyyMmDd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function hasForbiddenProtoKeys(obj: Record<string, unknown>): boolean {
  return (
    Object.prototype.hasOwnProperty.call(obj, '__proto__') ||
    Object.prototype.hasOwnProperty.call(obj, 'constructor') ||
    Object.prototype.hasOwnProperty.call(obj, 'prototype')
  );
}

export interface ClientImportValidationResult {
  ok: boolean;
  errors: string[];
  urlWasCleaned: boolean;
  payload?: SubscriberBackupPayload;
}

export function validateSubscriberBackupJson(
  rawJsonText: string,
  fallbackUrl: string = FALLBACK_PUBLIC_APP_URL
): ClientImportValidationResult {
  const trimmed = rawJsonText.trim();
  if (!trimmed) {
    return {
      ok: false,
      errors: ['Fichier ou texte JSON vide. / ملف JSON فارغ.'],
      urlWasCleaned: false,
    };
  }
  if (trimmed.length > 512 * 1024) {
    return {
      ok: false,
      errors: ['Fichier JSON trop volumineux (max 512 Ko).'],
      urlWasCleaned: false,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      errors: ['Syntaxe JSON invalide. / صيغة JSON غير صالحة.'],
      urlWasCleaned: false,
    };
  }

  if (!isPlainObject(parsed) || hasForbiddenProtoKeys(parsed)) {
    return {
      ok: false,
      errors: ['Structure racine JSON invalide (objet attendu).'],
      urlWasCleaned: false,
    };
  }

  const errors: string[] = [];

  if (
    parsed.schemaVersion !== undefined &&
    parsed.schemaVersion !== SUBSCRIBER_BACKUP_SCHEMA_VERSION
  ) {
    errors.push(
      `schemaVersion invalide (attendu "${SUBSCRIBER_BACKUP_SCHEMA_VERSION}").`
    );
  }

  let cleanedAppUrl = sanitizeCleanAppUrl(fallbackUrl, FALLBACK_PUBLIC_APP_URL);
  let urlWasCleaned = false;
  if (parsed.appUrl !== undefined && parsed.appUrl !== null) {
    if (typeof parsed.appUrl !== 'string') {
      errors.push('Champ "appUrl" invalide : chaîne de caractères attendue.');
    } else if (parsed.appUrl.trim().length > 300) {
      errors.push('Champ "appUrl" trop long (max 300 caractères).');
    } else if (parsed.appUrl.trim()) {
      const trimmedUrl = parsed.appUrl.trim();
      if (!/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
        errors.push('Champ "appUrl" invalide : doit commencer par http:// ou https://.');
      } else {
        const evalRes = inspectAndSanitizeAppUrl(trimmedUrl, FALLBACK_PUBLIC_APP_URL);
        cleanedAppUrl = evalRes.cleanUrl;
        urlWasCleaned = evalRes.wasBlocked || evalRes.cleanUrl !== trimmedUrl;
      }
    }
  }

  if (!Array.isArray(parsed.subscribers)) {
    errors.push('Champ "subscribers" manquant ou invalide (tableau attendu).');
    return { ok: false, errors, urlWasCleaned };
  }

  if (parsed.subscribers.length > 200) {
    errors.push('Maximum 200 abonnés autorisés par import.');
    return { ok: false, errors, urlWasCleaned };
  }

  const normalizedSubscribers: SubscriberBackupEntry[] = [];
  const seenCodes = new Set<string>();

  parsed.subscribers.forEach((rawItem, idx) => {
    const rowNum = idx + 1;
    if (!isPlainObject(rawItem) || hasForbiddenProtoKeys(rawItem)) {
      errors.push(`Ligne #${rowNum} : objet abonné invalide.`);
      return;
    }

    const label = typeof rawItem.label === 'string' ? rawItem.label.trim() : '';
    if (!label || label.length > 60) {
      errors.push(
        `Ligne #${rowNum} : "label" requis (1 à 60 caractères).`
      );
    }

    const accessCode =
      typeof rawItem.accessCode === 'string' ? rawItem.accessCode.trim() : '';
    if (
      accessCode.length < 4 ||
      accessCode.length > 64 ||
      /[\r\n\t]/.test(accessCode)
    ) {
      errors.push(
        `Ligne #${rowNum} (${label || 'sans nom'}) : "accessCode" requis (4 à 64 caractères sans retour à la ligne).`
      );
    } else if (seenCodes.has(accessCode)) {
      errors.push(
        `Ligne #${rowNum} (${label || accessCode}) : code d'accès en double dans le fichier.`
      );
    } else {
      seenCodes.add(accessCode);
    }

    let resolvedActive: boolean | null = null;
    if (typeof rawItem.active === 'boolean') {
      resolvedActive = rawItem.active;
    }

    if (rawItem.status !== undefined) {
      if (typeof rawItem.status !== 'string') {
        errors.push(`Ligne #${rowNum} : "status" doit être "active" ou "suspended".`);
      } else {
        const stLower = rawItem.status.trim().toLowerCase();
        if (stLower === 'active' || stLower === 'actif') {
          if (resolvedActive === false) {
            errors.push(
              `Ligne #${rowNum} : incohérence entre active=false et status="${rawItem.status}".`
            );
          } else {
            resolvedActive = true;
          }
        } else if (stLower === 'suspended' || stLower === 'suspendu') {
          if (resolvedActive === true) {
            errors.push(
              `Ligne #${rowNum} : incohérence entre active=true et status="${rawItem.status}".`
            );
          } else {
            resolvedActive = false;
          }
        } else {
          errors.push(
            `Ligne #${rowNum} : statut "${rawItem.status}" invalide ("active" ou "suspended" attendu).`
          );
        }
      }
    }

    if (resolvedActive === null) {
      errors.push(
        `Ligne #${rowNum} : statut actif/suspendu manquant ("active" booléen ou "status").`
      );
    }

    let resolvedExpiresAt: string | null = null;
    if (
      rawItem.expiresAt !== undefined &&
      rawItem.expiresAt !== null &&
      rawItem.expiresAt !== ''
    ) {
      if (typeof rawItem.expiresAt !== 'string') {
        errors.push(
          `Ligne #${rowNum} : "expiresAt" doit être une chaîne YYYY-MM-DD ou null.`
        );
      } else {
        const expTrimmed = rawItem.expiresAt.trim();
        if (!isValidIsoDateYyyyMmDd(expTrimmed)) {
          errors.push(
            `Ligne #${rowNum} (${label || rowNum}) : date d'expiration "${expTrimmed}" invalide (format YYYY-MM-DD réel attendu).`
          );
        } else {
          resolvedExpiresAt = expTrimmed;
        }
      }
    }

    let resolvedColor: string | undefined;
    if (
      rawItem.accentColor !== undefined &&
      rawItem.accentColor !== null &&
      rawItem.accentColor !== ''
    ) {
      const normalized =
        typeof rawItem.accentColor === 'string'
          ? normalizeSignatureColor(rawItem.accentColor)
          : undefined;
      if (!normalized) {
        errors.push(
          `Ligne #${rowNum} : couleur hexadécimale "${String(rawItem.accentColor)}" invalide (#RRGGBB attendu).`
        );
      } else {
        resolvedColor = normalized;
      }
    }

    let resolvedId: string | undefined;
    if (rawItem.id !== undefined && rawItem.id !== null && rawItem.id !== '') {
      if (
        typeof rawItem.id !== 'string' ||
        !/^sub_[A-Za-z0-9_-]{4,40}$/.test(rawItem.id.trim())
      ) {
        errors.push(`Ligne #${rowNum} : identifiant "id" invalide.`);
      } else {
        resolvedId = rawItem.id.trim();
      }
    }

    let resolvedCreatedAt: string | undefined;
    if (rawItem.createdAt !== undefined && rawItem.createdAt !== null && rawItem.createdAt !== '') {
      if (
        typeof rawItem.createdAt !== 'string' ||
        Number.isNaN(Date.parse(rawItem.createdAt))
      ) {
        errors.push(`Ligne #${rowNum} : date "createdAt" invalide.`);
      } else {
        resolvedCreatedAt = new Date(rawItem.createdAt).toISOString();
      }
    }

    const allowDebitage =
      typeof rawItem.allowDebitage === 'boolean' ? rawItem.allowDebitage : false;
    const allowProfitCosts =
      typeof rawItem.allowProfitCosts === 'boolean' ? rawItem.allowProfitCosts : false;
    const allowTarifs =
      typeof rawItem.allowTarifs === 'boolean' ? rawItem.allowTarifs : false;

    if (resolvedActive !== null) {
      normalizedSubscribers.push({
        ...(resolvedId ? { id: resolvedId } : {}),
        label: label.slice(0, 60),
        accessCode,
        active: resolvedActive,
        status: resolvedActive ? 'active' : 'suspended',
        ...(resolvedColor ? { accentColor: resolvedColor } : {}),
        expiresAt: resolvedExpiresAt,
        allowDebitage,
        allowProfitCosts,
        allowTarifs,
        ...(resolvedCreatedAt ? { createdAt: resolvedCreatedAt } : {}),
      });
    }
  });

  if (errors.length > 0) {
    return { ok: false, errors, urlWasCleaned };
  }

  return {
    ok: true,
    errors: [],
    urlWasCleaned,
    payload: {
      schemaVersion: SUBSCRIBER_BACKUP_SCHEMA_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'string' && !Number.isNaN(Date.parse(parsed.exportedAt))
          ? parsed.exportedAt
          : new Date().toISOString(),
      appUrl: cleanedAppUrl,
      subscribers: normalizedSubscribers,
    },
  };
}
