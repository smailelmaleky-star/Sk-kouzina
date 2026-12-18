import { normalizeSignatureColor, pickNextSignatureColor } from '../components/SignatureAccent';
import {
  FALLBACK_PUBLIC_APP_URL,
  inspectAndSanitizeAppUrl,
  loadStoredPublicAppUrl,
  saveStoredPublicAppUrl,
} from './appUrl';
import {
  SUBSCRIBER_BACKUP_SCHEMA_VERSION,
  SubscriberBackupEntry,
  SubscriberBackupPayload,
  isValidIsoDateYyyyMmDd,
} from './subscriberBackup';
import {
  SubscriberPermissionKey,
  toggleSubscriberDebitage,
  toggleSubscriberPermission,
} from './authGate';

export const DEFAULT_ADMIN_PIN = 'SK-ADMIN-2026';

export const LOCAL_ADMIN_PIN_KEY = 'sk_kouzina_admin_pin_v1';
export const LOCAL_ADMIN_MASTER_CODE_KEY = 'sk_kouzina_admin_master_code_v1';
export const LOCAL_SUBSCRIBERS_KEY = 'sk_kouzina_subscribers_v1';
export const LOCAL_SESSION_KEY = 'sk_kouzina_session_v1';

export interface LocalSubscriberRecord {
  id: string;
  label: string;
  accessCode: string;
  active: boolean;
  accentColor: string;
  expiresAt?: string | null;
  allowDebitage: boolean;
  allowProfitCosts: boolean;
  allowTarifs: boolean;
  createdAt: string;
}

export interface LocalAuthSession {
  token: string;
  role: 'admin' | 'subscriber';
  subscriberId: string;
  subLabel?: string;
  accentColor?: string;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
  codeStamp?: string;
  createdAt: number;
}

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function computeSimpleStamp(value: string): string {
  const normalized = value.trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function generateLocalId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(6)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      : Math.random().toString(16).slice(2, 14).padEnd(12, '0');
  return `sub_${rand}`;
}

export function generateReadableLocalCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const length = 8;
  const values = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(values);
  } else {
    for (let i = 0; i < length; i += 1) {
      values[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = 'SK-';
  for (let i = 0; i < length; i += 1) {
    if (i === 4) out += '-';
    out += alphabet[values[i] % alphabet.length];
  }
  return out;
}

export function isSubscriberExpired(expiresAt?: string | null): boolean {
  if (!expiresAt || !isValidIsoDateYyyyMmDd(expiresAt)) return false;
  const today = new Date().toISOString().slice(0, 10);
  return today > expiresAt;
}

export function getLocalAdminPin(): string {
  if (!canUseStorage()) return DEFAULT_ADMIN_PIN;
  try {
    const stored = window.localStorage.getItem(LOCAL_ADMIN_PIN_KEY);
    const trimmed = stored?.trim() || '';
    return trimmed.length >= 4 ? trimmed : DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

export function isLocalAdminConfigured(): boolean {
  return true;
}

export function verifyLocalAdminPin(pinInput: string): boolean {
  const clean = pinInput.trim();
  if (!clean) return false;
  const expected = getLocalAdminPin();
  return clean.toLowerCase() === expected.trim().toLowerCase();
}

export function changeLocalAdminPin(
  currentPin: string,
  newPin: string
): { ok: true } | { ok: false; error: string } {
  if (!verifyLocalAdminPin(currentPin)) {
    return { ok: false, error: 'Code PIN actuel incorrect. / الرمز السري الحالي غير صحيح.' };
  }
  const cleanNext = newPin.trim();
  if (cleanNext.length < 4 || cleanNext.length > 32) {
    return {
      ok: false,
      error:
        'Le nouveau code PIN doit contenir entre 4 et 32 caractères. / يجب أن يحتوي الرمز الجديد على 4 إلى 32 حرفاً.',
    };
  }
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(LOCAL_ADMIN_PIN_KEY, cleanNext);
    } catch {
      return {
        ok: false,
        error: 'Impossible de sauvegarder le PIN dans le navigateur.',
      };
    }
  }
  return { ok: true };
}

export function getLocalAdminMasterCode(): string {
  if (!canUseStorage()) return '';
  try {
    return window.localStorage.getItem(LOCAL_ADMIN_MASTER_CODE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function setLocalAdminMasterCode(
  rawCode: string
): { ok: true; adminMasterCode: string } | { ok: false; error: string } {
  const clean = rawCode.trim();
  if (!clean) {
    if (canUseStorage()) {
      try {
        window.localStorage.removeItem(LOCAL_ADMIN_MASTER_CODE_KEY);
      } catch {
        // ignore storage errors
      }
    }
    return { ok: true, adminMasterCode: '' };
  }
  if (clean.length < 4 || clean.length > 64) {
    return {
      ok: false,
      error:
        'Le code maître doit contenir entre 4 et 64 caractères. / يجب أن يحتوي الرمز الرئيسي على 4 إلى 64 حرفاً.',
    };
  }
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(LOCAL_ADMIN_MASTER_CODE_KEY, clean);
    } catch {
      return {
        ok: false,
        error: 'Impossible de sauvegarder le code maître dans le navigateur.',
      };
    }
  }
  return { ok: true, adminMasterCode: clean };
}

function normalizeStoredSubscriber(raw: unknown, index: number): LocalSubscriberRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const accessCode =
    typeof obj.accessCode === 'string'
      ? obj.accessCode.trim()
      : typeof obj.code === 'string'
        ? obj.code.trim()
        : '';
  if (!accessCode) return null;

  const label =
    typeof obj.label === 'string' && obj.label.trim()
      ? obj.label.trim().slice(0, 60)
      : typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 60)
        : `Abonné #${index + 1}`;

  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : generateLocalId();

  const active =
    typeof obj.active === 'boolean'
      ? obj.active
      : typeof obj.suspended === 'boolean'
        ? !obj.suspended
        : true;

  const accentColor =
    normalizeSignatureColor(
      typeof obj.accentColor === 'string'
        ? obj.accentColor
        : typeof obj.signatureColor === 'string'
          ? obj.signatureColor
          : undefined
    ) ?? '#D4AF37';

  const expiresRaw = typeof obj.expiresAt === 'string' ? obj.expiresAt.trim() : '';
  const expiresAt = expiresRaw && isValidIsoDateYyyyMmDd(expiresRaw) ? expiresRaw : null;

  const createdAt =
    typeof obj.createdAt === 'string' && !Number.isNaN(Date.parse(obj.createdAt))
      ? obj.createdAt
      : new Date().toISOString();

  const allowDebitage = Boolean(obj.allowDebitage);
  const allowProfitCosts = Boolean(obj.allowProfitCosts);
  const allowTarifs = Boolean(obj.allowTarifs);

  return {
    id,
    label,
    accessCode,
    active,
    accentColor,
    expiresAt,
    allowDebitage,
    allowProfitCosts,
    allowTarifs,
    createdAt,
  };
}

export function listLocalSubscribers(): LocalSubscriberRecord[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_SUBSCRIBERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx) => normalizeStoredSubscriber(item, idx))
      .filter((item): item is LocalSubscriberRecord => Boolean(item));
  } catch {
    return [];
  }
}

export function saveLocalSubscribers(list: LocalSubscriberRecord[]): boolean {
  if (!canUseStorage()) return false;
  try {
    window.localStorage.setItem(LOCAL_SUBSCRIBERS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function hasAnyActiveLocalSubscriber(): boolean {
  return listLocalSubscribers().some(
    (item) => item.active && !isSubscriberExpired(item.expiresAt)
  );
}

export function createLocalSubscriber(input: {
  label?: string;
  code?: string;
  autoGenerate?: boolean;
  accentColor?: string;
  expiresAt?: string | null;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
}):
  | { ok: true; code: LocalSubscriberRecord; plainCodeOnce: string }
  | { ok: false; error: string } {
  const existing = listLocalSubscribers();
  const label =
    typeof input.label === 'string' && input.label.trim()
      ? input.label.trim().slice(0, 60)
      : `Abonné ${new Date().toLocaleDateString('fr-MA')}`;

  let plainCode = input.autoGenerate
    ? generateReadableLocalCode()
    : (input.code || '').trim();

  if (input.autoGenerate) {
    let attempts = 0;
    while (
      attempts < 10 &&
      existing.some(
        (c) => c.accessCode.trim().toLowerCase() === plainCode.trim().toLowerCase()
      )
    ) {
      plainCode = generateReadableLocalCode();
      attempts += 1;
    }
  }

  if (plainCode.length < 4 || plainCode.length > 64) {
    return {
      ok: false,
      error:
        "Le code d'accès abonné doit contenir entre 4 et 64 caractères. / يجب أن يحتوي رمز المشترك على 4 إلى 64 حرفاً.",
    };
  }

  const duplicate = existing.find(
    (c) => c.accessCode.trim().toLowerCase() === plainCode.toLowerCase()
  );
  if (duplicate) {
    return {
      ok: false,
      error: `Ce code d'accès est déjà utilisé par « ${duplicate.label} ». / هذا الرمز مستعمل بالفعل من طرف « ${duplicate.label} ».`,
    };
  }

  let expiresAt: string | null = null;
  if (input.expiresAt && input.expiresAt.trim()) {
    const expStr = input.expiresAt.trim();
    if (!isValidIsoDateYyyyMmDd(expStr)) {
      return {
        ok: false,
        error:
          "Date d'expiration invalide (format YYYY-MM-DD attendu). / تاريخ الانتهاء غير صالح (YYYY-MM-DD).",
      };
    }
    expiresAt = expStr;
  }

  const accentColor =
    normalizeSignatureColor(input.accentColor) ??
    pickNextSignatureColor(existing.map((c) => c.accentColor));

  const created: LocalSubscriberRecord = {
    id: generateLocalId(),
    label,
    accessCode: plainCode,
    active: true,
    accentColor,
    expiresAt,
    allowDebitage: Boolean(input.allowDebitage),
    allowProfitCosts: Boolean(input.allowProfitCosts),
    allowTarifs: Boolean(input.allowTarifs),
    createdAt: new Date().toISOString(),
  };

  if (!saveLocalSubscribers([created, ...existing])) {
    return {
      ok: false,
      error:
        "Impossible d'enregistrer l'abonné dans le stockage local du navigateur. / تعذر حفظ المشترك محلياً.",
    };
  }

  return { ok: true, code: created, plainCodeOnce: created.accessCode };
}

export function updateLocalSubscriber(
  id: string,
  patch: {
    active?: boolean;
    label?: string;
    newCode?: string;
    accentColor?: string;
    expiresAt?: string | null;
    allowDebitage?: boolean;
    allowProfitCosts?: boolean;
    allowTarifs?: boolean;
  }
): { ok: true; code: LocalSubscriberRecord } | { ok: false; error: string } {
  const existing = listLocalSubscribers();
  const idx = existing.findIndex((c) => c.id === id);
  if (idx === -1) {
    return { ok: false, error: 'Abonné introuvable. / المشترك غير موجود.' };
  }

  const target = { ...existing[idx] };

  if (typeof patch.active === 'boolean') {
    target.active = patch.active;
  }
  if (typeof patch.allowDebitage === 'boolean') {
    target.allowDebitage = patch.allowDebitage;
  }
  if (typeof patch.allowProfitCosts === 'boolean') {
    target.allowProfitCosts = patch.allowProfitCosts;
  }
  if (typeof patch.allowTarifs === 'boolean') {
    target.allowTarifs = patch.allowTarifs;
  }
  if (typeof patch.label === 'string' && patch.label.trim()) {
    target.label = patch.label.trim().slice(0, 60);
  }
  if (patch.accentColor !== undefined) {
    const normalized = normalizeSignatureColor(patch.accentColor);
    if (!normalized) {
      return { ok: false, error: 'Couleur signature hexadécimale invalide.' };
    }
    target.accentColor = normalized;
  }
  if (patch.expiresAt !== undefined) {
    if (patch.expiresAt === null || patch.expiresAt === '') {
      target.expiresAt = null;
    } else {
      const expStr = patch.expiresAt.trim();
      if (!isValidIsoDateYyyyMmDd(expStr)) {
        return {
          ok: false,
          error: "Date d'expiration invalide (format YYYY-MM-DD attendu).",
        };
      }
      target.expiresAt = expStr;
    }
  }
  if (typeof patch.newCode === 'string' && patch.newCode.trim()) {
    const nc = patch.newCode.trim();
    if (nc.length < 4 || nc.length > 64) {
      return {
        ok: false,
        error: 'Le nouveau code doit contenir entre 4 et 64 caractères.',
      };
    }
    const conflict = existing.find(
      (c) => c.id !== id && c.accessCode.trim().toLowerCase() === nc.toLowerCase()
    );
    if (conflict) {
      return {
        ok: false,
        error: `Ce code est déjà utilisé par « ${conflict.label} ». / هذا الرمز مستعمل بالفعل من طرف « ${conflict.label} ».`,
      };
    }
    target.accessCode = nc;
  }

  existing[idx] = target;
  if (!saveLocalSubscribers(existing)) {
    return { ok: false, error: 'Impossible de mettre à jour le stockage local.' };
  }
  return { ok: true, code: target };
}

export function setLocalSubscriberPermission(
  subscriberId: string,
  key: SubscriberPermissionKey,
  enabled: boolean
):
  | { ok: true; subscribers: LocalSubscriberRecord[]; updated: LocalSubscriberRecord }
  | { ok: false; error: string } {
  const existing = listLocalSubscribers();
  const found = existing.find((c) => c.id === subscriberId);
  if (!found) {
    return { ok: false, error: 'Abonné introuvable. / المشترك غير موجود.' };
  }
  const nextList = toggleSubscriberPermission(existing, subscriberId, key, enabled);
  if (!saveLocalSubscribers(nextList)) {
    return {
      ok: false,
      error: "Impossible de sauvegarder l'autorisation dans le navigateur.",
    };
  }
  const updated = nextList.find((c) => c.id === subscriberId)!;
  return { ok: true, subscribers: nextList, updated };
}

export function setLocalSubscriberDebitage(
  subscriberId: string,
  enabled: boolean
):
  | { ok: true; subscribers: LocalSubscriberRecord[]; updated: LocalSubscriberRecord }
  | { ok: false; error: string } {
  const existing = listLocalSubscribers();
  const found = existing.find((c) => c.id === subscriberId);
  if (!found) {
    return { ok: false, error: 'Abonné introuvable. / المشترك غير موجود.' };
  }
  const nextList = toggleSubscriberDebitage(existing, subscriberId, enabled);
  if (!saveLocalSubscribers(nextList)) {
    return {
      ok: false,
      error: "Impossible de sauvegarder l'autorisation Débitage dans le navigateur.",
    };
  }
  const updated = nextList.find((c) => c.id === subscriberId)!;
  return { ok: true, subscribers: nextList, updated };
}

export function deleteLocalSubscriber(id: string): boolean {
  const existing = listLocalSubscribers();
  const next = existing.filter((c) => c.id !== id);
  if (next.length === existing.length) return false;
  return saveLocalSubscribers(next);
}

export function loginLocalAdmin(
  pinInput: string
): { ok: true; session: LocalAuthSession } | { ok: false; error: string } {
  const clean = pinInput.trim();
  if (!clean) {
    return { ok: false, error: 'Code PIN requis. / المرجو إدخال الرمز السري.' };
  }
  if (!verifyLocalAdminPin(clean)) {
    return { ok: false, error: 'Code PIN Admin incorrect. / الرمز السري للإدارة غير صحيح.' };
  }
  return {
    ok: true,
    session: {
      token: `local_admin_${Date.now()}`,
      role: 'admin',
      subscriberId: 'ADMIN',
      createdAt: Date.now(),
    },
  };
}

export function loginLocalWithCode(rawCode: string):
  | { ok: true; adminPortalChallenge: true }
  | { ok: true; adminPortalChallenge?: false; session: LocalAuthSession }
  | { ok: false; reason?: 'suspended' | 'expired' | 'invalid'; error: string } {
  const code = rawCode.trim();
  if (!code) {
    return {
      ok: false,
      reason: 'invalid',
      error: "Code d'accès requis. / المرجو إدخال رمز الدخول.",
    };
  }

  // Hidden owner trigger: master code (if configured) OR admin PIN opens Admin PIN modal
  const masterCode = getLocalAdminMasterCode();
  const matchesMaster =
    (masterCode && code.toLowerCase() === masterCode.toLowerCase()) ||
    verifyLocalAdminPin(code);

  if (matchesMaster) {
    return { ok: true, adminPortalChallenge: true };
  }

  // Subscriber lookup in localStorage (trimmed + case-insensitive)
  const lowerCode = code.toLowerCase();
  const matched = listLocalSubscribers().find(
    (entry) => entry.accessCode.trim().toLowerCase() === lowerCode
  );

  if (!matched) {
    return {
      ok: false,
      reason: 'invalid',
      error:
        "Code d'accès invalide, modifié ou révoqué. / رمز الدخول غير صحيح أو تم تغييره أو إلغاؤه.",
    };
  }

  if (!matched.active) {
    return {
      ok: false,
      reason: 'suspended',
      error:
        "Votre accès abonné est suspendu par l'administrateur. Vos brouillons locaux sont conservés. / تم تعليق اشتراكك من طرف الإدارة. مسوداتك المحلية محفوظة.",
    };
  }

  if (isSubscriberExpired(matched.expiresAt)) {
    return {
      ok: false,
      reason: 'expired',
      error: `Votre abonnement a expiré le ${matched.expiresAt}. Vos brouillons locaux sont conservés. / انتهت صلاحية اشتراكك بتاريخ ${matched.expiresAt}.`,
    };
  }

  return {
    ok: true,
    session: {
      token: `local_sub_${matched.id}`,
      role: 'subscriber',
      subscriberId: matched.id,
      subLabel: matched.label,
      accentColor: matched.accentColor,
      allowDebitage: matched.allowDebitage === true,
      allowProfitCosts: matched.allowProfitCosts === true,
      allowTarifs: matched.allowTarifs === true,
      codeStamp: computeSimpleStamp(matched.accessCode),
      createdAt: Date.now(),
    },
  };
}

export function verifyLocalSession(session: {
  role: 'admin' | 'subscriber';
  subscriberId?: string;
  token?: string;
  subLabel?: string;
  accentColor?: string;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
  codeStamp?: string;
}):
  | {
      valid: true;
      subLabel?: string;
      accentColor?: string;
      allowDebitage?: boolean;
      allowProfitCosts?: boolean;
      allowTarifs?: boolean;
    }
  | {
      valid: false;
      reason: 'suspended' | 'revoked' | 'code_changed' | 'expired';
      error: string;
    } {
  if (session.role === 'admin') {
    return { valid: true, allowDebitage: true, allowProfitCosts: true, allowTarifs: true };
  }
  const subId = session.subscriberId;
  if (!subId) {
    return {
      valid: false,
      reason: 'expired',
      error:
        'Session expirée. Veuillez vous reconnecter. / انتهت الجلسة، يرجى إعادة الدخول.',
    };
  }
  const entry = listLocalSubscribers().find((c) => c.id === subId);
  if (!entry) {
    return {
      valid: false,
      reason: 'revoked',
      error:
        "Votre accès abonné a été révoqué. Vos brouillons locaux sont conservés. / تم إلغاء اشتراكك. مسوداتك المحلية محفوظة.",
    };
  }
  if (!entry.active) {
    return {
      valid: false,
      reason: 'suspended',
      error:
        "Votre abonnement est suspendu. Vos brouillons locaux sont conservés. / تم تعليق اشتراكك. مسوداتك المحلية محفوظة.",
    };
  }
  if (
    session.codeStamp &&
    computeSimpleStamp(entry.accessCode) !== session.codeStamp
  ) {
    return {
      valid: false,
      reason: 'code_changed',
      error:
        "Votre code d'accès a été modifié. Reconnectez-vous avec le nouveau code. / تم تغيير رمز الدخول.",
    };
  }
  if (isSubscriberExpired(entry.expiresAt)) {
    return {
      valid: false,
      reason: 'expired',
      error: `Votre abonnement a expiré le ${entry.expiresAt}. / انتهت صلاحية اشتراكك بتاريخ ${entry.expiresAt}.`,
    };
  }
  return {
    valid: true,
    subLabel: entry.label,
    accentColor: entry.accentColor,
    allowDebitage: entry.allowDebitage === true,
    allowProfitCosts: entry.allowProfitCosts === true,
    allowTarifs: entry.allowTarifs === true,
  };
}

export function buildLocalSubscribersExportPayload(
  pin: string,
  fallbackUrl: string = FALLBACK_PUBLIC_APP_URL
): { ok: true; payload: SubscriberBackupPayload } | { ok: false; error: string } {
  if (!verifyLocalAdminPin(pin)) {
    return {
      ok: false,
      error:
        'Code PIN Admin incorrect. Export refusé. / رمز PIN غير صحيح، تم رفض التصدير.',
    };
  }
  const storedUrl = loadStoredPublicAppUrl();
  const cleanUrl = inspectAndSanitizeAppUrl(
    storedUrl || fallbackUrl,
    FALLBACK_PUBLIC_APP_URL
  ).cleanUrl;

  const subscribers: SubscriberBackupEntry[] = listLocalSubscribers().map((c) => ({
    id: c.id,
    label: c.label,
    accessCode: c.accessCode,
    active: c.active,
    status: c.active ? 'active' : 'suspended',
    accentColor: c.accentColor,
    expiresAt: c.expiresAt || null,
    allowDebitage: c.allowDebitage === true,
    allowProfitCosts: c.allowProfitCosts === true,
    allowTarifs: c.allowTarifs === true,
    createdAt: c.createdAt,
  }));

  return {
    ok: true,
    payload: {
      schemaVersion: SUBSCRIBER_BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      appUrl: cleanUrl,
      subscribers,
    },
  };
}

export function importLocalSubscribersPayload(
  pin: string,
  mode: 'merge' | 'replace',
  payload: SubscriberBackupPayload
):
  | {
      ok: true;
      appUrl: string;
      codes: LocalSubscriberRecord[];
      importedCount: number;
      urlWasCleaned: boolean;
    }
  | { ok: false; error: string } {
  if (!verifyLocalAdminPin(pin)) {
    return {
      ok: false,
      error:
        'Code PIN Admin incorrect. Import refusé. / رمز PIN غير صحيح، تم رفض الاستيراد.',
    };
  }

  const urlCheck = inspectAndSanitizeAppUrl(payload.appUrl, FALLBACK_PUBLIC_APP_URL);
  const savedAppUrl = saveStoredPublicAppUrl(urlCheck.cleanUrl);

  const existing = mode === 'replace' ? [] : listLocalSubscribers();
  const byCodeLower = new Map<string, LocalSubscriberRecord>();
  existing.forEach((c) => byCodeLower.set(c.accessCode.trim().toLowerCase(), c));

  let importedCount = 0;
  for (const item of payload.subscribers) {
    const codeKey = item.accessCode.trim().toLowerCase();
    const prev = byCodeLower.get(codeKey);
    const nextRec: LocalSubscriberRecord = {
      id: prev?.id || (item.id && item.id.startsWith('sub_') ? item.id : generateLocalId()),
      label: item.label.trim().slice(0, 60),
      accessCode: item.accessCode.trim(),
      active: Boolean(item.active),
      accentColor:
        normalizeSignatureColor(item.accentColor) ??
        prev?.accentColor ??
        pickNextSignatureColor(Array.from(byCodeLower.values()).map((c) => c.accentColor)),
      expiresAt: item.expiresAt || null,
      allowDebitage:
        typeof item.allowDebitage === 'boolean'
          ? item.allowDebitage
          : Boolean(prev?.allowDebitage),
      allowProfitCosts:
        typeof item.allowProfitCosts === 'boolean'
          ? item.allowProfitCosts
          : Boolean(prev?.allowProfitCosts),
      allowTarifs:
        typeof item.allowTarifs === 'boolean'
          ? item.allowTarifs
          : Boolean(prev?.allowTarifs),
      createdAt: item.createdAt || prev?.createdAt || new Date().toISOString(),
    };
    byCodeLower.set(codeKey, nextRec);
    importedCount += 1;
  }

  const merged = Array.from(byCodeLower.values());
  if (!saveLocalSubscribers(merged)) {
    return {
      ok: false,
      error: 'Impossible de sauvegarder la liste importée dans le navigateur.',
    };
  }

  return {
    ok: true,
    appUrl: savedAppUrl,
    codes: merged,
    importedCount,
    urlWasCleaned: urlCheck.wasBlocked || urlCheck.cleanUrl !== payload.appUrl,
  };
}
