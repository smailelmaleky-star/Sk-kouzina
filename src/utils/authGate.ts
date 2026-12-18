import { STORAGE_KEYS } from './calculations';

export type UserRole = 'admin' | 'subscriber';

export interface SubscriberRecord {
  id: string;
  name: string;
  code: string;
  expiresAt?: string; // YYYY-MM-DD
  suspended?: boolean;
  signatureColor?: string;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
}

export interface SubscriberPermissions {
  allowDebitage: boolean;
  allowProfitCosts: boolean;
  allowProfit: boolean;
  allowTarifs: boolean;
}

export type SubscriberPermissionKey =
  | 'allowDebitage'
  | 'allowProfitCosts'
  | 'allowTarifs';

export interface AuthSession {
  token: string;
  role: UserRole;
  subscriberId?: string; // 'ADMIN' pour l'administrateur, ou id unique de l'abonné
  subLabel?: string;
  accentColor?: string;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
  createdAt?: number;
}

export interface UiPermissions {
  canAccessAdminPanel: boolean;
  canManageSubscribers: boolean;
  canEditCleanPublishUrl: boolean;
  canImportExportSubscribersJson: boolean;
  canViewAtelierProfitability: boolean;
  canViewPoseAndMarges: boolean;
  canEditMasterTarifs: boolean;
  canViewDebitages: boolean;
  canExportRawHtml: boolean;
  canAccessClientDevis: boolean;
  canAccessContract: boolean;
}

/**
 * Droits indépendants d'un abonné (tous désactivés par défaut sauf activation Admin ciblée).
 */
export function getSubscriberPermissions(
  subscriber?: {
    allowDebitage?: boolean;
    allowProfitCosts?: boolean;
    allowTarifs?: boolean;
  } | null
): SubscriberPermissions {
  const allowProfitCosts = subscriber?.allowProfitCosts === true;
  return {
    allowDebitage: subscriber?.allowDebitage === true,
    allowProfitCosts,
    allowProfit: allowProfitCosts,
    allowTarifs: subscriber?.allowTarifs === true,
  };
}

/**
 * Mise à jour ciblée d'une permission indépendante pour un seul abonné identifié par subscriberId.
 */
export function toggleSubscriberPermission<
  T extends {
    id: string;
    allowDebitage?: boolean;
    allowProfitCosts?: boolean;
    allowTarifs?: boolean;
  },
>(
  subscribers: T[],
  subscriberId: string,
  key: SubscriberPermissionKey,
  enabled: boolean
): T[] {
  return subscribers.map((sub) =>
    sub.id === subscriberId ? { ...sub, [key]: Boolean(enabled) } : sub
  );
}

/**
 * Mise à jour ciblée du droit Débitage d'un seul abonné identifié par subscriberId.
 */
export function toggleSubscriberDebitage<T extends { id: string; allowDebitage?: boolean }>(
  subscribers: T[],
  subscriberId: string,
  enabled: boolean
): T[] {
  return subscribers.map((sub) =>
    sub.id === subscriberId ? { ...sub, allowDebitage: Boolean(enabled) } : sub
  );
}

/**
 * Autorise l'accès à l'onglet Débitage :
 * - toujours true en mode Admin
 * - sinon true uniquement si subscriber.allowDebitage === true
 */
export function canAccessDebitage(
  isAdmin: boolean,
  subscriber?: { allowDebitage?: boolean } | null
): boolean {
  if (isAdmin) return true;
  return subscriber?.allowDebitage === true;
}

/**
 * Autorise l'accès à l'onglet الربح والتكاليف (Rentabilité Atelier) :
 * - toujours true en mode Admin
 * - sinon true uniquement si subscriber.allowProfitCosts === true
 */
export function canAccessProfitCosts(
  isAdmin: boolean,
  subscriber?: { allowProfitCosts?: boolean } | null
): boolean {
  if (isAdmin) return true;
  return subscriber?.allowProfitCosts === true;
}

/**
 * Autorise l'accès à l'onglet التعريفات (Tarifs) :
 * - toujours true en mode Admin
 * - sinon true uniquement si subscriber.allowTarifs === true
 */
export function canAccessTarifs(
  isAdmin: boolean,
  subscriber?: { allowTarifs?: boolean } | null
): boolean {
  if (isAdmin) return true;
  return subscriber?.allowTarifs === true;
}

export function sanitizeStorageSegment(value: string | undefined, fallback: string): string {
  const cleaned = (value || '').trim().replace(/[^A-Za-z0-9_-]+/g, '_');
  return cleaned || fallback;
}

export function getWorkspaceKeyId(session: Pick<AuthSession, 'role' | 'subscriberId'>): string {
  const subId =
    session.role === 'admin'
      ? 'ADMIN'
      : sanitizeStorageSegment(session.subscriberId, 'default_subscriber');
  return `${session.role}:${subId}`;
}

/**
 * Clé de stockage isolée par rôle et identifiant unique d'abonné
 * (empêche tout mélange entre SK KOUZINA Admin et les abonnés, ou entre deux abonnés).
 */
export function getScopedStorageKey(
  session: Pick<AuthSession, 'role' | 'subscriberId'>,
  keyName: string
): string {
  const safeSubId =
    session.role === 'admin'
      ? 'ADMIN'
      : sanitizeStorageSegment(session.subscriberId, 'default_subscriber');
  const safeKey = sanitizeStorageSegment(keyName, 'data');
  return `sk_kouzina_data_${session.role}_${safeSubId}_${safeKey}`;
}

/**
 * Retourne les clés localStorage du workspace actif.
 * - Mode Admin : conserve les clés historiques SK KOUZINA pour ne perdre aucune donnée existante.
 * - Mode Abonné : isole strictement les données par subscriberId.
 */
export function getWorkspaceStorageKeys(session: Pick<AuthSession, 'role' | 'subscriberId'>) {
  if (session.role === 'admin') {
    return STORAGE_KEYS;
  }
  return {
    TARIFFS: getScopedStorageKey(session, 'tariffs'),
    CURRENT_DEVIS: getScopedStorageKey(session, 'current_devis'),
    SAVED_DEVIS: getScopedStorageKey(session, 'saved_devis'),
  } as const;
}

/**
 * Droits d'interface selon le rôle de la session active et les 3 interrupteurs indépendants.
 */
export function getUiPermissions(
  session:
    | Pick<AuthSession, 'role' | 'allowDebitage' | 'allowProfitCosts' | 'allowTarifs'>
    | null
    | undefined
): UiPermissions {
  const isAdmin = session?.role === 'admin';
  return {
    canAccessAdminPanel: isAdmin,
    canManageSubscribers: isAdmin,
    canEditCleanPublishUrl: isAdmin,
    canImportExportSubscribersJson: isAdmin,
    canViewAtelierProfitability: canAccessProfitCosts(isAdmin, session),
    canViewPoseAndMarges: isAdmin,
    canEditMasterTarifs: canAccessTarifs(isAdmin, session),
    canViewDebitages: canAccessDebitage(isAdmin, session),
    canExportRawHtml: isAdmin,
    canAccessClientDevis: true,
    canAccessContract: true,
  };
}
