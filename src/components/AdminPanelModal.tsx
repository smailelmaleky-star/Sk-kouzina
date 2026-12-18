import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileJson,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  FALLBACK_PUBLIC_APP_URL,
  ensureDefaultPublicAppUrlStored,
  getDefaultPublicAppUrl,
  inspectAndSanitizeAppUrl,
  saveStoredPublicAppUrl,
} from '../utils/appUrl';
import { copyTextRobust } from '../utils/clipboard';
import { useLanguage } from '../utils/i18n';
import {
  changeLocalAdminPin,
  createLocalSubscriber,
  deleteLocalSubscriber,
  getLocalAdminMasterCode,
  listLocalSubscribers,
  setLocalAdminMasterCode,
  setLocalSubscriberPermission,
  updateLocalSubscriber,
} from '../utils/localAuthStore';
import type { SubscriberPermissionKey } from '../utils/authGate';
import { forceUpdatePWAVersion } from '../utils/pwaUpdate';
import { isValidIsoDateYyyyMmDd } from '../utils/subscriberBackup';
import { SubscriberBackupModal } from './SubscriberBackupModal';
import { SubscriberShareActions } from './SubscriberShareActions';
import {
  SUBSCRIBER_PALETTE,
  SignatureAccentBar,
  SignatureColorDot,
  normalizeSignatureColor,
  pickNextSignatureColor,
} from './SignatureAccent';

interface SubscriberCodeMeta {
  id: string;
  label: string;
  createdAt: string;
  active: boolean;
  accentColor?: string;
  expiresAt?: string | null;
  accessCode?: string;
  allowDebitage?: boolean;
  allowProfitCosts?: boolean;
  allowTarifs?: boolean;
}

interface AdminPanelModalProps {
  isOpen: boolean;
  adminToken: string;
  onClose: () => void;
  onResetSubscriberWorkspace: () => void;
  onOpenSubscriberGate: () => void;
}

function resolveInitialAdminAppUrl(): { url: string; wasBlocked: boolean } {
  return ensureDefaultPublicAppUrlStored();
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  adminToken,
  onClose,
  onResetSubscriberWorkspace,
  onOpenSubscriberGate,
}) => {
  const { t } = useLanguage();
  const [codes, setCodes] = useState<SubscriberCodeMeta[]>([]);
  const [hasEnvSubCode, setHasEnvSubCode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // App URL state (persisted in localStorage + Admin settings)
  const [appUrl, setAppUrl] = useState<string>(() => resolveInitialAdminAppUrl().url);
  const [blockedUrlNotice, setBlockedUrlNotice] = useState<boolean>(
    () => resolveInitialAdminAppUrl().wasBlocked
  );
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlSavedTick, setUrlSavedTick] = useState(false);

  // Create subscriber form state
  const [newLabel, setNewLabel] = useState('');
  const [newCodeInput, setNewCodeInput] = useState('');
  const [newExpiresAt, setNewExpiresAt] = useState('');
  const [newAllowDebitage, setNewAllowDebitage] = useState(false);
  const [newAllowProfitCosts, setNewAllowProfitCosts] = useState(false);
  const [newAllowTarifs, setNewAllowTarifs] = useState(false);
  const [newColorOverride, setNewColorOverride] = useState<string | null>(null);
  const [createdPlainCode, setCreatedPlainCode] = useState<string | null>(null);
  const [copiedBannerCode, setCopiedBannerCode] = useState(false);

  // Per-subscriber card UI state
  const [editingCodeId, setEditingCodeId] = useState<string | null>(null);
  const [editNewCodeValue, setEditNewCodeValue] = useState('');
  const [editingExpiresId, setEditingExpiresId] = useState<string | null>(null);
  const [editExpiresValue, setEditExpiresValue] = useState('');
  const [revealedCodeIds, setRevealedCodeIds] = useState<Record<string, boolean>>({});
  const [colorPickerOpenId, setColorPickerOpenId] = useState<string | null>(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  // Admin PIN & hidden master code state
  const [currentPin, setCurrentPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [changingPin, setChangingPin] = useState(false);
  const [masterCodeInput, setMasterCodeInput] = useState('');
  const [storedMasterCode, setStoredMasterCode] = useState('');
  const [showMasterCode, setShowMasterCode] = useState(false);
  const [savingMasterCode, setSavingMasterCode] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [updatingVersion, setUpdatingVersion] = useState(false);

  const suggestedAutoColor = useMemo(
    () => pickNextSignatureColor(codes.map((c) => c.accentColor)),
    [codes]
  );

  const effectiveNewColor = newColorOverride ?? suggestedAutoColor;

  const defaultOriginUrl = useMemo(() => getDefaultPublicAppUrl(), []);
  const cleanUrlEvaluation = useMemo(
    () => inspectAndSanitizeAppUrl(appUrl, defaultOriginUrl),
    [appUrl, defaultOriginUrl]
  );
  const cleanAppUrl = cleanUrlEvaluation.cleanUrl;

  const fetchCodes = () => {
    setLoading(true);
    setError(null);
    try {
      const localList = listLocalSubscribers();
      setCodes(localList);
      setHasEnvSubCode(false);
      setStoredMasterCode(getLocalAdminMasterCode());

      const initial = ensureDefaultPublicAppUrlStored();
      setAppUrl(initial.url);
      if (initial.wasBlocked) {
        setBlockedUrlNotice(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setCreatedPlainCode(null);
      setSuccessMsg(null);
      setResetDone(false);
      setNewColorOverride(null);
      const initial = resolveInitialAdminAppUrl();
      setAppUrl(initial.url);
      setBlockedUrlNotice(initial.wasBlocked);
      fetchCodes();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveAppUrl = (overrideUrl?: string) => {
    const rawCandidate = overrideUrl ?? appUrl;
    const evaluation = inspectAndSanitizeAppUrl(
      rawCandidate,
      defaultOriginUrl
    );
    const targetUrl = saveStoredPublicAppUrl(evaluation.cleanUrl);
    setAppUrl(targetUrl);
    setBlockedUrlNotice(evaluation.wasBlocked);

    setSavingUrl(true);
    setError(null);
    setUrlSavedTick(true);
    window.setTimeout(() => setUrlSavedTick(false), 2200);
    setSavingUrl(false);
  };

  const handleCreateCode = (autoGenerate: boolean) => {
    if (!autoGenerate && newCodeInput.trim().length < 4) {
      setError(
        t(
          "Entrez un code d'au moins 4 caractères ou cliquez sur Générer.",
          'أدخل رمزاً من 4 أحرف على الأقل أو اضغط على توليد.'
        )
      );
      return;
    }
    const cleanExp = newExpiresAt.trim();
    if (cleanExp && !isValidIsoDateYyyyMmDd(cleanExp)) {
      setError(
        t(
          "Date d'expiration invalide (format YYYY-MM-DD attendu).",
          'تاريخ الانتهاء غير صالح (الصيغة المطلوبة: YYYY-MM-DD).'
        )
      );
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setCreatedPlainCode(null);
    setLoading(true);
    try {
      const result = createLocalSubscriber({
        label: newLabel.trim() || undefined,
        autoGenerate,
        accentColor: effectiveNewColor,
        expiresAt: cleanExp || null,
        allowDebitage: newAllowDebitage,
        allowProfitCosts: newAllowProfitCosts,
        allowTarifs: newAllowTarifs,
        code: !autoGenerate ? newCodeInput.trim() : undefined,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCodes((prev) => [result.code, ...prev.filter((c) => c.id !== result.code.id)]);
      setNewLabel('');
      setNewCodeInput('');
      setNewExpiresAt('');
      setNewAllowDebitage(false);
      setNewAllowProfitCosts(false);
      setNewAllowTarifs(false);
      setNewColorOverride(null);
      setCreatedPlainCode(result.plainCodeOnce);
      setSuccessMsg(
        t(
          'Abonné enregistré avec succès dans ce navigateur ! Vous pouvez copier le lien ou l’invitation WhatsApp.',
          'تم حفظ المشترك بنجاح في المتصفح! يمكنك الآن نسخ الرابط أو دعوة واتساب أو الدخول بالرمز فوراً.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = (item: SubscriberCodeMeta) => {
    setError(null);
    const result = updateLocalSubscriber(item.id, { active: !item.active });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCodes((prev) => prev.map((c) => (c.id === item.id ? result.code : c)));
  };

  const handleTogglePermission = (
    item: SubscriberCodeMeta,
    key: SubscriberPermissionKey
  ) => {
    setError(null);
    setSuccessMsg(null);
    const currentValue = item[key] === true;
    const nextEnabled = !currentValue;
    const result = setLocalSubscriberPermission(item.id, key, nextEnabled);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCodes(result.subscribers);
    const labels: Record<SubscriberPermissionKey, { fr: string; ar: string }> = {
      allowDebitage: { fr: 'Débitage', ar: 'التقطيع (Débitage)' },
      allowProfitCosts: { fr: 'الربح والتكاليف', ar: 'الربح والتكاليف' },
      allowTarifs: { fr: 'التعريفات', ar: 'التعريفات' },
    };
    const meta = labels[key];
    setSuccessMsg(
      nextEnabled
        ? t(
            `« ${meta.fr} » activé pour « ${item.label} ».`,
            `تم تفعيل « ${meta.ar} » لـ « ${item.label} » فقط.`
          )
        : t(
            `« ${meta.fr} » masqué pour « ${item.label} ».`,
            `تم إخفاء « ${meta.ar} » لـ « ${item.label} ».`
          )
    );
  };

  const handleUpdateColor = (item: SubscriberCodeMeta, hexColor: string) => {
    const cleanHex = normalizeSignatureColor(hexColor);
    if (!cleanHex) return;
    setError(null);
    const result = updateLocalSubscriber(item.id, { accentColor: cleanHex });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCodes((prev) => prev.map((c) => (c.id === item.id ? result.code : c)));
    setSuccessMsg(
      t(
        `Couleur signature mise à jour pour « ${item.label} ».`,
        `تم تحديث لون التوقيع الخاص بـ « ${item.label} ».`
      )
    );
  };

  const handleUpdateCodeSecret = (id: string) => {
    if (editNewCodeValue.trim().length < 4) {
      setError(
        t(
          'Le code doit contenir au moins 4 caractères.',
          'يجب أن يحتوي الرمز على 4 أحرف على الأقل.'
        )
      );
      return;
    }
    setError(null);
    const nextCode = editNewCodeValue.trim();
    const result = updateLocalSubscriber(id, { newCode: nextCode });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCodes((prev) => prev.map((c) => (c.id === id ? result.code : c)));
    setCreatedPlainCode(nextCode);
    setEditingCodeId(null);
    setEditNewCodeValue('');
    setSuccessMsg(
      t(
        'Code modifié avec succès (couleur et données conservées).',
        'تم تغيير الرمز بنجاح مع الحفاظ على اللون والبيانات.'
      )
    );
  };

  const handleUpdateExpiresAt = (id: string, nextDate: string) => {
    const cleanExp = nextDate.trim();
    if (cleanExp && !isValidIsoDateYyyyMmDd(cleanExp)) {
      setError(
        t(
          "Date d'expiration invalide (format YYYY-MM-DD attendu).",
          'تاريخ الانتهاء غير صالح (YYYY-MM-DD).'
        )
      );
      return;
    }
    setError(null);
    const result = updateLocalSubscriber(id, { expiresAt: cleanExp || null });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCodes((prev) => prev.map((c) => (c.id === id ? result.code : c)));
    setEditingExpiresId(null);
    setEditExpiresValue('');
  };

  const handleDeleteCode = (id: string) => {
    setError(null);
    if (!deleteLocalSubscriber(id)) {
      setError(t('Suppression impossible.', 'تعذر الحذف.'));
      return;
    }
    setCodes((prev) => prev.filter((c) => c.id !== id));
  };

  const handleChangeAdminPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (nextPin.trim().length < 4 || changingPin) {
      setError(t('Nouveau PIN : minimum 4 caractères.', 'الرمز الجديد: 4 أحرف على الأقل.'));
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setChangingPin(true);
    try {
      const result = changeLocalAdminPin(currentPin.trim(), nextPin.trim());
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCurrentPin('');
      setNextPin('');
      setSuccessMsg(t('Code PIN Admin mis à jour.', 'تم تحديث الرمز السري للإدارة بنجاح.'));
    } finally {
      setChangingPin(false);
    }
  };

  const handleCopyBannerPlainCode = async () => {
    if (!createdPlainCode) return;
    const res = await copyTextRobust(createdPlainCode);
    if (res.copied) {
      setCopiedBannerCode(true);
      window.setTimeout(() => setCopiedBannerCode(false), 1800);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-[#DCD9D0] rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden my-auto">
        <div className="bg-[#141311] text-white px-5 py-4 flex items-center justify-between border-b border-[#2A2823]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#C49A5C]" />
            <div>
              <h2 className="text-sm font-bold">
                {t('Espace Propriétaire / Admin — Gestion des Abonnés', 'فضاء الإدارة — تسيير المشتركين')}
              </h2>
              <p className="text-[11px] text-[#A8A398]">
                {t(
                  "Lien d'application, couleur signature fixe, codes d'accès et invitations WhatsApp",
                  'رابط التطبيق، لون التوقيع الثابت، رموز الدخول ودعوات الواتساب'
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-lg transition-colors whitespace-nowrap"
              title={t(
                'Exporter ou importer la liste des abonnés (JSON protégé par PIN)',
                'تصدير أو استيراد قائمة المشتركين (JSON محمي برمز PIN)'
              )}
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>تصدير / استيراد المشتركين (JSON)</span>
            </button>
            <button
              type="button"
              disabled={updatingVersion}
              onClick={async () => {
                setError(null);
                setUpdatingVersion(true);
                const res = await forceUpdatePWAVersion();
                if (res.status === 'offline') {
                  setUpdatingVersion(false);
                  setError(
                    t(
                      'Hors ligne : connectez-vous à internet pour mettre à jour la version.',
                      'غير متصل بالإنترنت: يرجى الاتصال لتحديث النسخة الآن.'
                    )
                  );
                } else if (res.status === 'unsupported') {
                  setUpdatingVersion(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#E6C58D] hover:text-white bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
              title={t(
                'Forcer la mise à jour du Service Worker et recharger la dernière version',
                'تحديث نسخة التطبيق فوراً مع الحفاظ على البيانات'
              )}
            >
              <RefreshCw className={`w-3 h-3 ${updatingVersion ? 'animate-spin' : ''}`} />
              <span>{updatingVersion ? t('Mise à jour...', 'جاري التحديث...') : 'تحديث النسخة الآن'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#B5B0A5] hover:text-white hover:bg-[#24221E]"
              aria-label={t('Fermer', 'إغلاق')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[84vh] overflow-y-auto">
          {error && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-xs rounded-lg px-3.5 py-2.5">
              {successMsg}
            </div>
          )}

          {/* 1. App URL Management */}
          <section className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#1C1B18] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#9A6B32]" />
                {t("رابط التطبيق (URL) / URL de production", 'رابط النشر النظيف (URL)')}
              </label>
              <button
                type="button"
                onClick={() => {
                  void handleSaveAppUrl(defaultOriginUrl || FALLBACK_PUBLIC_APP_URL);
                }}
                className="text-[11px] font-medium text-[#9A6B32] hover:text-[#7D5524] underline"
              >
                {t('Réinitialiser lien public par défaut', 'استعمال رابط النشر الافتراضي')}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                dir="ltr"
                value={appUrl}
                onChange={(e) => setAppUrl(e.target.value)}
                onBlur={() => void handleSaveAppUrl()}
                placeholder={defaultOriginUrl}
                className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-[#DCD9D0] rounded-lg focus:outline-none focus:border-[#9A6B32]"
              />
              <button
                type="button"
                disabled={savingUrl}
                onClick={() => void handleSaveAppUrl()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1B18] hover:bg-[#2F2D27] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
              >
                {savingUrl ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : urlSavedTick ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-[#C49A5C]" />
                )}
                {urlSavedTick
                  ? t('تم الحفظ ✓', 'Enregistré ✓')
                  : t('حفظ الرابط / Enregistrer', 'حفظ الرابط')}
              </button>
            </div>
            {(blockedUrlNotice || cleanUrlEvaluation.wasBlocked) && (
              <div className="bg-[#FEF3C7] border border-[#F59E0B]/50 text-[#92400E] text-[11px] font-medium rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                <span>
                  تم استبدال رابط المعاينة/التطوير تلقائياً برابط النشر النظيف قبل النسخ أو الإرسال.
                </span>
              </div>
            )}
            <p className="text-[11px] text-[#6E6A61]">
              {t(
                'URL publique propre enregistrée dans le navigateur et utilisée pour « نسخ الرابط », « نسخ دعوة واتساب » et « واتساب ↗ » (paramètres sensibles supprimés automatiquement).',
                'يُحفظ هذا الرابط النظيف محلياً ويُستعمل في « نسخ الرابط » و« نسخ دعوة واتساب » و« واتساب ↗ » مع إزالة أي معلمات حساسة.'
              )}
            </p>
          </section>

          {createdPlainCode && (
            <div className="bg-[#141311] text-white border border-[#C49A5C] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-[#E6C58D] uppercase tracking-wider font-semibold">
                  {t('Code prêt à partager', 'الرمز جاهز للإرسال')}
                </div>
                <div className="text-lg font-mono font-bold text-white mt-0.5" dir="ltr">
                  {createdPlainCode}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyBannerPlainCode()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#C49A5C] hover:bg-[#D4AD70] text-[#141311] rounded-lg"
              >
                {copiedBannerCode ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedBannerCode ? 'تم النسخ ✓' : t('Copier le code', 'نسخ الرمز')}
              </button>
            </div>
          )}

          {/* 2. Create new subscriber access code + signature color */}
          <section className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1C1B18] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#9A6B32]" />
              {t("Créer un nouveau code d'accès abonné", 'إنشاء رمز دخول جديد لمشترك')}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#57534A] mb-1">
                  {t("Nom de l'abonné / atelier (repère)", 'اسم المشترك أو الورشة (للمتابعة)')}
                </label>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={t('Ex: Khadija casa / SK CONCEPT', 'مثال: Khadija casa / SK CONCEPT')}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#57534A] mb-1">
                  {t(
                    'Code personnalisé (ou laisser vide pour générer)',
                    'رمز مخصص (أو اتركه فارغاً للتوليد التلقائي)'
                  )}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newCodeInput}
                  onChange={(e) => setNewCodeInput(e.target.value)}
                  placeholder="Ex: ATELIER-2026"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#57534A] mb-1">
                  {t("Date d'expiration (optionnel)", 'تاريخ الانتهاء (اختياري)')}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  value={newExpiresAt}
                  onChange={(e) => setNewExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md"
                />
              </div>
            </div>

            {/* Signature Color Picker for New Subscriber */}
            <div className="bg-white border border-[#E5E3DD] rounded-lg p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#1C1B18] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[#9A6B32]" />
                  {t('Couleur signature unique (auto ou manuelle)', 'لون التوقيع الثابت للمشترك (تلقائي أو يدوي)')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#57534A] bg-[#FAF9F6] border border-[#E5E3DD] px-2 py-0.5 rounded" dir="ltr">
                  <SignatureColorDot color={effectiveNewColor} />
                  {effectiveNewColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {SUBSCRIBER_PALETTE.map((opt) => {
                  const active = effectiveNewColor === opt.hex;
                  return (
                    <button
                      key={opt.hex}
                      type="button"
                      onClick={() => setNewColorOverride(opt.hex)}
                      title={`${opt.nameFr} / ${opt.nameAr} (${opt.hex})`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
                        active
                          ? 'bg-[#141311] text-white border-[#141311] font-semibold'
                          : 'bg-[#FAF9F6] text-[#1C1B18] border-[#DCD9D0] hover:border-[#9A6B32]'
                      }`}
                    >
                      <SignatureColorDot color={opt.hex} />
                      <span>{t(opt.nameFr, opt.nameAr)}</span>
                    </button>
                  );
                })}
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] bg-[#FAF9F6] border border-[#DCD9D0] cursor-pointer hover:border-[#9A6B32]">
                  <input
                    type="color"
                    value={effectiveNewColor}
                    onChange={(e) => setNewColorOverride(e.target.value.toUpperCase())}
                    className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                    aria-label={t('Choisir une couleur personnalisée', 'اختيار لون مخصص')}
                  />
                  <span>{t('Autre', 'لون آخر')}</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex items-center justify-between gap-2 bg-white border border-[#E5E3DD] rounded-lg px-3 py-2 cursor-pointer">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1B18]">
                  <Scissors className="w-3.5 h-3.5 text-[#9A6B32]" />
                  <span>Débitage</span>
                </span>
                <input
                  type="checkbox"
                  checked={newAllowDebitage}
                  onChange={(e) => setNewAllowDebitage(e.target.checked)}
                  className="w-4 h-4 accent-[#9A6B32] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2 bg-white border border-[#E5E3DD] rounded-lg px-3 py-2 cursor-pointer">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1B18]">
                  <TrendingUp className="w-3.5 h-3.5 text-[#9A6B32]" />
                  <span>الربح والتكاليف</span>
                </span>
                <input
                  type="checkbox"
                  checked={newAllowProfitCosts}
                  onChange={(e) => setNewAllowProfitCosts(e.target.checked)}
                  className="w-4 h-4 accent-[#9A6B32] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-2 bg-white border border-[#E5E3DD] rounded-lg px-3 py-2 cursor-pointer">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1B18]">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A6B32]" />
                  <span>التعريفات</span>
                </span>
                <input
                  type="checkbox"
                  checked={newAllowTarifs}
                  onChange={(e) => setNewAllowTarifs(e.target.checked)}
                  className="w-4 h-4 accent-[#9A6B32] rounded cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleCreateCode(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('Générer un code sécurisé', 'توليد رمز آمن تلقائياً')}
              </button>
              {newCodeInput.trim() && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCreateCode(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1B18] hover:bg-[#2F2D27] rounded-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('Enregistrer ce code', 'حفظ هذا الرمز')}
                </button>
              )}
            </div>
          </section>

          {/* 3. List of Subscriber Cards with signature colors + instant copy buttons */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1C1B18]">
                {t(
                  `Codes Abonnés actifs & révoqués (${codes.length})`,
                  `رموز المشتركين (${codes.length})`
                )}
              </h3>
              {hasEnvSubCode && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-[#EFECE5] text-[#57534A]">
                  + SUBSCRIBER_ACCESS_CODE (env)
                </span>
              )}
            </div>

            {loading && codes.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6E6A61] flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('Chargement...', 'جاري التحميل...')}
              </div>
            ) : codes.length === 0 ? (
              <div className="p-5 border border-dashed border-[#DCD9D0] rounded-lg text-center text-xs text-[#6E6A61]">
                {t(
                  'Aucun code créé via le panneau. Générez-en un ci-dessus pour autoriser un abonné.',
                  'لم يتم إنشاء أي رمز بعد. قم بتوليد رمز أعلاه لمنح الدخول لمشترك.'
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {codes.map((item) => {
                  const sigColor =
                    normalizeSignatureColor(item.accentColor) ?? '#D4AF37';
                  const isRevealed = Boolean(revealedCodeIds[item.id]);
                  const paletteMeta = SUBSCRIBER_PALETTE.find(
                    (p) => p.hex === sigColor
                  );

                  return (
                    <div
                      key={item.id}
                      className="bg-white border border-[#DCD9D0] rounded-xl overflow-hidden shadow-xs"
                    >
                      <SignatureAccentBar color={sigColor} className="w-full h-1.5 block" />

                      <div className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <SignatureColorDot color={sigColor} sizeClass="w-3 h-3" />
                              <span className="text-sm font-bold text-[#1C1B18]">
                                {item.label}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                  item.active
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : 'bg-[#FEE2E2] text-[#991B1B]'
                                }`}
                              >
                                {item.active ? t('Actif', 'مفعّل') : t('Suspendu', 'موقوف')}
                              </span>
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E5E3DD] text-[#57534A]"
                                dir="ltr"
                              >
                                <SignatureColorDot color={sigColor} sizeClass="w-2 h-2" />
                                {paletteMeta
                                  ? `${t(paletteMeta.nameFr, paletteMeta.nameAr)} (${sigColor})`
                                  : sigColor}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E6A61]">
                              <span className="font-mono" dir="ltr">
                                {new Date(item.createdAt).toLocaleDateString('fr-MA')}
                              </span>
                              {item.expiresAt && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] border ${
                                    new Date().toISOString().slice(0, 10) > item.expiresAt
                                      ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]'
                                      : 'bg-[#FAF9F6] text-[#57534A] border-[#E5E3DD]'
                                  }`}
                                  dir="ltr"
                                >
                                  <Calendar className="w-3 h-3" />
                                  {t('Exp:', 'ينتهي:')} {item.expiresAt}
                                </span>
                              )}
                              {item.accessCode && (
                                <span className="inline-flex items-center gap-1.5 bg-[#FAF9F6] border border-[#E5E3DD] rounded px-2 py-0.5 font-mono text-[#1C1B18]" dir="ltr">
                                  <span>
                                    {isRevealed ? item.accessCode : '••••••••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedCodeIds((prev) => ({
                                        ...prev,
                                        [item.id]: !prev[item.id],
                                      }))
                                    }
                                    className="text-[#6E6A61] hover:text-[#1C1B18]"
                                    title={t('Afficher / Masquer le code', 'إظهار / إخفاء الرمز')}
                                  >
                                    {isRevealed ? (
                                      <EyeOff className="w-3 h-3" />
                                    ) : (
                                      <Eye className="w-3 h-3" />
                                    )}
                                  </button>
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Quick Share Actions (Admin Only: Copy Link, Copy WA Invite, Direct WA ↗) */}
                          <SubscriberShareActions
                            subscriberLabel={item.label}
                            accessCode={item.accessCode}
                            rawAppUrl={appUrl || cleanAppUrl}
                            fallbackPublicUrl={defaultOriginUrl}
                            onBlockedUrlReplaced={() => setBlockedUrlNotice(true)}
                            onMissingAccessCode={() => {
                              setEditingCodeId(item.id);
                              setEditNewCodeValue('');
                              setError(
                                t(
                                  "Ce compte ancien n'a pas encore de code mémorisé pour WhatsApp. Saisissez ou redéfinissez son code ci-dessous puis réessayez.",
                                  'هذا الحساب القديم لا يحتوي على رمز محفوظ للنسخ. المرجو إعادة تعيين الرمز أدناه أولاً.'
                                )
                              );
                            }}
                          />
                        </div>

                        {/* Per-Subscriber 3 Independent Permission Switches (saved by subscriberId) */}
                        <div className="pt-2.5 border-t border-[#F0EDE6] grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {(
                            [
                              {
                                key: 'allowDebitage' as const,
                                label: 'Débitage',
                                icon: Scissors,
                                enabled: item.allowDebitage === true,
                              },
                              {
                                key: 'allowProfitCosts' as const,
                                label: 'الربح والتكاليف',
                                icon: TrendingUp,
                                enabled: item.allowProfitCosts === true,
                              },
                              {
                                key: 'allowTarifs' as const,
                                label: 'التعريفات',
                                icon: SlidersHorizontal,
                                enabled: item.allowTarifs === true,
                              },
                            ] as const
                          ).map((perm) => {
                            const Icon = perm.icon;
                            return (
                              <button
                                key={perm.key}
                                type="button"
                                role="switch"
                                aria-checked={perm.enabled}
                                onClick={() => handleTogglePermission(item, perm.key)}
                                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                                  perm.enabled
                                    ? 'bg-[#F0FDF4] border-[#86EFAC] text-[#166534]'
                                    : 'bg-[#FAF9F6] border-[#E5E3DD] text-[#57534A] hover:border-[#9A6B32]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      perm.enabled ? 'text-[#16A34A]' : 'text-[#9A958A]'
                                    }`}
                                  />
                                  <span className="truncate">{perm.label}</span>
                                </span>
                                <span
                                  dir="ltr"
                                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                    perm.enabled ? 'bg-[#16A34A]' : 'bg-[#D6D3C9]'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                      perm.enabled ? 'translate-x-4.5' : 'translate-x-1'
                                    }`}
                                  />
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Secondary Management Row: Color selector + Change Code + Suspend + Delete */}
                        <div className="pt-2.5 border-t border-[#F0EDE6] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setColorPickerOpenId((cur) =>
                                  cur === item.id ? null : item.id
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-[#FAF9F6] hover:bg-[#EFECE5] border border-[#DCD9D0] rounded"
                            >
                              <SignatureColorDot color={sigColor} sizeClass="w-2.5 h-2.5" />
                              {t('Couleur', 'تغيير اللون')}
                            </button>

                            {colorPickerOpenId === item.id && (
                              <div className="flex flex-wrap items-center gap-1 bg-[#FAF9F6] border border-[#DCD9D0] rounded px-2 py-1">
                                {SUBSCRIBER_PALETTE.map((opt) => (
                                  <button
                                    key={opt.hex}
                                    type="button"
                                    onClick={() => void handleUpdateColor(item, opt.hex)}
                                    title={`${opt.nameFr} / ${opt.nameAr}`}
                                    className={`p-1 rounded border ${
                                      sigColor === opt.hex
                                        ? 'border-[#141311] bg-white'
                                        : 'border-transparent hover:border-[#DCD9D0]'
                                    }`}
                                  >
                                    <SignatureColorDot color={opt.hex} sizeClass="w-3 h-3" />
                                  </button>
                                ))}
                                <input
                                  type="color"
                                  value={sigColor}
                                  onChange={(e) =>
                                    void handleUpdateColor(item, e.target.value)
                                  }
                                  className="w-5 h-5 border-0 bg-transparent cursor-pointer p-0"
                                  aria-label={t('Couleur personnalisée', 'لون مخصص')}
                                />
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {editingCodeId === item.id ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={editNewCodeValue}
                                  onChange={(e) => setEditNewCodeValue(e.target.value)}
                                  placeholder={t('Nouveau code...', 'رمز جديد...')}
                                  className="w-36 px-2 py-1 text-xs font-mono border border-[#DCD9D0] rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateCodeSecret(item.id)}
                                  className="px-2.5 py-1 text-xs font-semibold bg-[#1C1B18] text-white rounded"
                                >
                                  OK
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCodeId(null);
                                    setEditNewCodeValue('');
                                  }}
                                  className="px-2 py-1 text-xs text-[#57534A]"
                                >
                                  {t('Annuler', 'إلغاء')}
                                </button>
                              </div>
                            ) : editingExpiresId === item.id ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="date"
                                  dir="ltr"
                                  value={editExpiresValue}
                                  onChange={(e) => setEditExpiresValue(e.target.value)}
                                  className="px-2 py-1 text-xs font-mono border border-[#DCD9D0] rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateExpiresAt(item.id, editExpiresValue)
                                  }
                                  className="px-2.5 py-1 text-xs font-semibold bg-[#1C1B18] text-white rounded"
                                >
                                  OK
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateExpiresAt(item.id, '')}
                                  className="px-2 py-1 text-xs text-[#B91C1C]"
                                >
                                  {t('Illimité', 'إزالة')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpiresId(null);
                                    setEditExpiresValue('');
                                  }}
                                  className="px-2 py-1 text-xs text-[#57534A]"
                                >
                                  {t('Annuler', 'إلغاء')}
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpiresId(item.id);
                                    setEditExpiresValue(item.expiresAt || '');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#DCD9D0] rounded hover:bg-[#FAF9F6]"
                                >
                                  <Calendar className="w-3 h-3 text-[#9A6B32]" />
                                  {t('Expiration', 'تاريخ الانتهاء')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCodeId(item.id);
                                    setEditNewCodeValue('');
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-medium border border-[#DCD9D0] rounded hover:bg-[#FAF9F6]"
                                >
                                  {t('Changer code', 'تغيير الرمز')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleActive(item)}
                                  className="px-2.5 py-1 text-[11px] font-medium border border-[#DCD9D0] rounded hover:bg-[#FAF9F6]"
                                >
                                  {item.active
                                    ? t('Suspendre', 'إيقاف')
                                    : t('Réactiver', 'إعادة التفعيل')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCode(item.id)}
                                  className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded"
                                  title={t('Révoquer / Supprimer', 'حذف نهائي')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Subscriber workspace test & Admin PIN rotation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E5E3DD]">
            <div className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1C1B18]">
                {t('Mode Abonné (Démarrage vierge)', 'فضاء المشترك (بداية فارغة)')}
              </h3>
              <p className="text-[11px] text-[#6E6A61] leading-relaxed">
                {t(
                  "Réinitialisez l'espace abonné local à zéro ou basculez vers l'écran de connexion pour tester avec un code abonné.",
                  'يمكنك تصفير فضاء المشترك المحلي أو التبديل لبوابة الدخول لتجربة رمز اشتراك.'
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetSubscriberWorkspace();
                    setResetDone(true);
                    window.setTimeout(() => setResetDone(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#DCD9D0] hover:bg-[#F4F2EC] rounded-md"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#9A6B32]" />
                  {resetDone
                    ? t('Espace abonné vidé !', 'تم تصفير فضاء المشترك!')
                    : t('Vider espace abonné', 'تصفير فضاء المشترك')}
                </button>
                <button
                  type="button"
                  onClick={onOpenSubscriberGate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#141311] text-white hover:bg-[#24221E] rounded-md"
                >
                  {t('Tester écran Abonné', 'تجربة شاشة المشترك')}
                </button>
              </div>
            </div>

            <div className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-xl p-4 space-y-3">
              <form onSubmit={(e) => void handleChangeAdminPin(e)} className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1C1B18]">
                  {t('Modifier le Code PIN Admin', 'تغيير الرمز السري للإدارة')}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="password"
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value)}
                    placeholder={t('PIN actuel', 'الرمز الحالي')}
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md"
                  />
                  <input
                    type="password"
                    value={nextPin}
                    onChange={(e) => setNextPin(e.target.value)}
                    placeholder={t('Nouveau PIN', 'الرمز الجديد')}
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  disabled={changingPin}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md"
                >
                  {changingPin && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {t('Mettre à jour le PIN', 'تحديث الرمز السري')}
                </button>
              </form>

              <div className="pt-3 border-t border-[#E5E3DD] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#1C1B18]">
                    {t('Code Maître secret (accès caché)', 'الرمز الرئيسي السري (للوصول المخفي)')}
                  </span>
                  {storedMasterCode && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono bg-white border border-[#DCD9D0] px-2 py-0.5 rounded" dir="ltr">
                      <span>{showMasterCode ? storedMasterCode : '••••••••'}</span>
                      <button
                        type="button"
                        onClick={() => setShowMasterCode((v) => !v)}
                        className="text-[#6E6A61] hover:text-[#1C1B18]"
                        aria-label={t('Afficher / Masquer', 'إظهار / إخفاء')}
                      >
                        {showMasterCode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={masterCodeInput}
                    onChange={(e) => setMasterCodeInput(e.target.value)}
                    placeholder={t('Nouveau code maître...', 'رمز رئيسي جديد...')}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md"
                  />
                  <button
                    type="button"
                    disabled={savingMasterCode || !masterCodeInput.trim()}
                    onClick={() => {
                      if (masterCodeInput.trim().length < 4) {
                        setError(t('Minimum 4 caractères.', '4 أحرف على الأقل.'));
                        return;
                      }
                      setError(null);
                      setSuccessMsg(null);
                      setSavingMasterCode(true);
                      try {
                        const result = setLocalAdminMasterCode(masterCodeInput.trim());
                        if (!result.ok) {
                          setError(result.error);
                          return;
                        }
                        setStoredMasterCode(result.adminMasterCode);
                        setMasterCodeInput('');
                        setSuccessMsg(
                          t(
                            'Code maître secret enregistré.',
                            'تم حفظ الرمز الرئيسي السري بنجاح.'
                          )
                        );
                      } finally {
                        setSavingMasterCode(false);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#1C1B18] text-white hover:bg-[#2F2D27] disabled:opacity-50 rounded-md"
                  >
                    {savingMasterCode ? '...' : t('Enregistrer', 'حفظ')}
                  </button>
                </div>
                <p className="text-[10px] text-[#6E6A61] leading-relaxed">
                  {t(
                    'Accès propriétaire discret : 5 clics rapides sur « SK KOUZINA », paramètre URL « ?sk_admin=1 » ou saisie du code maître.',
                    'الدخول المخفي للمالك: 5 ضغطات متتالية على « SK KOUZINA »، أو رابط « ?sk_admin=1 »، أو إدخال الرمز الرئيسي.'
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <SubscriberBackupModal
        isOpen={backupModalOpen}
        adminToken={adminToken}
        currentAppUrl={cleanAppUrl}
        onClose={() => setBackupModalOpen(false)}
        onImported={(res) => {
          setCodes(res.codes);
          setAppUrl(res.appUrl);
          if (res.urlWasCleaned) {
            setBlockedUrlNotice(true);
          }
          setSuccessMsg(
            t(
              `Liste abonnés (${res.codes.length}) et URL de production restaurées avec succès.`,
              `تم استرجاع قائمة المشتركين (${res.codes.length}) ورابط النشر النظيف بنجاح.`
            )
          );
        }}
      />
    </div>
  );
};
