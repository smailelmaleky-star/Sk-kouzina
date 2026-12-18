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
}

export interface SubscriberPermissions {
  allowDebitage: boolean;
  allowTarifs: false;
  allowProfit: false;
}

export interface AuthSession {
  token: string;
  role: UserRole;
  subscriberId?: string; // 'ADMIN' pour l'administrateur, ou id unique de l'abonné
  subLabel?: string;
  accentColor?: string;
  allowDebitage?: boolean;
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
 * Droits d'un abonné : seul Débitage dépend du réglage par subscriberId.
 * Tarifs et Rentabilité/Profits restent strictement fermés aux abonnés.
 */
export function getSubscriberPermissions(
  subscriber?: { allowDebitage?: boolean } | null
): SubscriberPermissions {
  return {
    allowDebitage: subscriber?.allowDebitage === true,
    allowTarifs: false,
    allowProfit: false,
  };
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
 * Droits d'interface selon le rôle de la session active.
 * Seul l'onglet Débitage peut être activé par abonné via allowDebitage.
 */
export function getUiPermissions(
  session: Pick<AuthSession, 'role' | 'allowDebitage'> | null | undefined
): UiPermissions {
  const isAdmin = session?.role === 'admin';
  const subPerms = getSubscriberPermissions(session);
  return {
    canAccessAdminPanel: isAdmin,
    canManageSubscribers: isAdmin,
    canEditCleanPublishUrl: isAdmin,
    canImportExportSubscribersJson: isAdmin,
    canViewAtelierProfitability: isAdmin || subPerms.allowProfit,
    canViewPoseAndMarges: isAdmin,
    canEditMasterTarifs: isAdmin || subPerms.allowTarifs,
    canViewDebitages: canAccessDebitage(isAdmin, session),
    canExportRawHtml: isAdmin,
    canAccessClientDevis: true,
    canAccessContract: true,
  };
}
