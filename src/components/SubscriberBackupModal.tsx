import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileJson,
  KeyRound,
  Loader2,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { FALLBACK_PUBLIC_APP_URL, saveStoredPublicAppUrl } from '../utils/appUrl';
import { copyTextRobust } from '../utils/clipboard';
import { useLanguage } from '../utils/i18n';
import {
  SubscriberBackupPayload,
  validateSubscriberBackupJson,
} from '../utils/subscriberBackup';

export interface SubscriberCodeExportItem {
  id: string;
  label: string;
  createdAt: string;
  active: boolean;
  accentColor?: string;
  accessCode?: string;
  expiresAt?: string | null;
}

interface SubscriberBackupModalProps {
  isOpen: boolean;
  adminToken: string;
  currentAppUrl: string;
  onClose: () => void;
  onImported: (result: {
    appUrl: string;
    codes: SubscriberCodeExportItem[];
    importedCount: number;
    urlWasCleaned: boolean;
  }) => void;
}

export const SubscriberBackupModal: React.FC<SubscriberBackupModalProps> = ({
  isOpen,
  adminToken,
  currentAppUrl,
  onClose,
  onImported,
}) => {
  const { t } = useLanguage();
  const [pin, setPin] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [rawJsonText, setRawJsonText] = useState('');
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedJsonTick, setCopiedJsonTick] = useState(false);

  const clientValidation = useMemo(() => {
    if (!rawJsonText.trim()) return null;
    return validateSubscriberBackupJson(
      rawJsonText,
      currentAppUrl || FALLBACK_PUBLIC_APP_URL
    );
  }, [rawJsonText, currentAppUrl]);

  if (!isOpen) return null;

  const triggerJsonDownload = (payload: SubscriberBackupPayload) => {
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.download = `SK_KOUZINA_Abonnes_${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (copyOnly: boolean) => {
    if (!pin.trim()) {
      setError(
        t(
          'Veuillez saisir votre PIN Admin pour autoriser l’export.',
          'يرجى إدخال رمز PIN للإدارة لتأكيد التصدير.'
        )
      );
      return;
    }
    setError(null);
    setSuccess(null);
    setExporting(true);
    try {
      const resp = await fetch('/api/auth/admin/export-subscribers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        payload?: SubscriberBackupPayload;
      };
      if (!resp.ok || !data.payload) {
        setError(
          data.error || t('Vérification PIN refusée ou export impossible.', 'رمز PIN غير صحيح أو تعذر التصدير.')
        );
        return;
      }

      if (copyOnly) {
        const res = await copyTextRobust(JSON.stringify(data.payload, null, 2));
        if (res.copied) {
          setCopiedJsonTick(true);
          window.setTimeout(() => setCopiedJsonTick(false), 2000);
        }
        setSuccess(
          t(
            `Sauvegarde JSON copiée (${data.payload.subscribers.length} abonnés, sans PIN Admin ni HTML).`,
            `تم نسخ ملف النسخ الاحتياطي (${data.payload.subscribers.length} مشترك، بدون PIN الإدارة).`
          )
        );
      } else {
        triggerJsonDownload(data.payload);
        setSuccess(
          t(
            `Fichier JSON exporté (${data.payload.subscribers.length} abonnés, URL nettoyée).`,
            `تم تصدير ملف المشتركين بنجاح (${data.payload.subscribers.length} مشترك).`
          )
        );
      }
    } catch {
      setError(t('Erreur réseau.', 'خطأ في الاتصال.'));
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJsonText(reader.result);
      }
    };
    reader.onerror = () => {
      setError(t('Impossible de lire ce fichier.', 'تعذر قراءة هذا الملف.'));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImport = async () => {
    if (!pin.trim()) {
      setError(
        t(
          'Veuillez saisir votre PIN Admin pour autoriser l’import.',
          'يرجى إدخال رمز PIN للإدارة لتأكيد الاستيراد.'
        )
      );
      return;
    }
    if (!clientValidation || !clientValidation.ok || !clientValidation.payload) {
      setError(
        t(
          'Veuillez fournir un JSON valide respectant strictement le schéma.',
          'يرجى تقديم ملف JSON صالح مطابق للمخطط.'
        )
      );
      return;
    }

    setError(null);
    setSuccess(null);
    setImporting(true);
    try {
      const resp = await fetch('/api/auth/admin/import-subscribers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          pin: pin.trim(),
          mode,
          payload: clientValidation.payload,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        details?: string[];
        importedCount?: number;
        appUrl?: string;
        urlWasCleaned?: boolean;
        codes?: SubscriberCodeExportItem[];
      };
      if (!resp.ok || !data.codes) {
        const msg =
          data.details && data.details.length > 0
            ? `${data.error || 'Schéma invalide'} : ${data.details[0]}`
            : data.error || t('Import impossible.', 'تعذر الاستيراد.');
        setError(msg);
        return;
      }

      const savedUrl = saveStoredPublicAppUrl(
        data.appUrl || clientValidation.payload.appUrl
      );
      setRawJsonText('');
      setSuccess(
        t(
          `Import réussi : ${data.importedCount ?? data.codes.length} abonné(s) et URL de production restaurés.`,
          `تم الاستيراد بنجاح: ${data.importedCount ?? data.codes.length} مشترك مع تحديث رابط النشر.`
        )
      );
      onImported({
        appUrl: savedUrl,
        codes: data.codes,
        importedCount: data.importedCount ?? data.codes.length,
        urlWasCleaned: Boolean(data.urlWasCleaned || clientValidation.urlWasCleaned),
      });
    } catch {
      setError(t('Erreur réseau.', 'خطأ في الاتصال.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#DCD9D0] rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto">
        <div className="bg-[#141311] text-white px-5 py-4 flex items-center justify-between border-b border-[#2A2823]">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-5 h-5 text-[#C49A5C]" />
            <div>
              <h3 className="text-sm font-bold">
                {'تصدير / استيراد المشتركين (JSON)'}
              </h3>
              <p className="text-[11px] text-[#A8A398]">
                {t(
                  'Sauvegarde & restauration sécurisées par PIN (sans PIN Admin ni HTML brut)',
                  'نسخ احتياطي واسترجاع محمي برمز PIN (بدون تصدير PIN الإدارة أو HTML)'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#A8A398] hover:text-white hover:bg-[#24221E]"
            aria-label={t('Fermer', 'إغلاق')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Mandatory PIN Authorization */}
          <div className="bg-[#141311] text-white border border-[#C49A5C]/40 rounded-xl p-4 space-y-2">
            <label className="text-xs font-semibold text-[#E6C58D] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#C49A5C]" />
              {t(
                'Confirmation par PIN Admin requise',
                'تأكيد الرمز السري للإدارة (PIN) مطلوب قبل التصدير أو الاستيراد'
              )}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#9A958A] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                dir="ltr"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={t('Entrez votre PIN Admin...', 'أدخل رمز PIN للإدارة...')}
                autoFocus
                className="w-full ps-9 pe-3 py-2 text-xs font-mono bg-[#1E1C18] text-white border border-[#38352E] rounded-lg focus:outline-none focus:border-[#C49A5C]"
              />
            </div>
          </div>

          {error && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg px-3.5 py-2.5 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-xs rounded-lg px-3.5 py-2.5 flex items-center gap-2">
              <Check className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Export Section */}
          <section className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-[#1C1B18]">
                  {t('1. Exporter la liste JSON', '1. تصدير قائمة المشتركين (JSON)')}
                </h4>
                <p className="text-[11px] text-[#6E6A61]">
                  {t(
                    'Inclut uniquement les abonnés (codes, statuts, couleurs, dates YYYY-MM-DD) et l’URL de production nettoyée.',
                    'يشمل المشتركين (الرموز، الحالة، الألوان، تواريخ الانتهاء YYYY-MM-DD) ورابط النشر النظيف فقط.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exporting || !pin.trim()}
                  onClick={() => void handleExport(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-50 rounded-lg"
                >
                  {exporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {t('Télécharger .json', 'تحميل ملف JSON')}
                </button>
                <button
                  type="button"
                  disabled={exporting || !pin.trim()}
                  onClick={() => void handleExport(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1B18] bg-white hover:bg-[#EFECE5] border border-[#DCD9D0] disabled:opacity-50 rounded-lg"
                >
                  {copiedJsonTick ? 'تم النسخ ✓' : t('Copier JSON', 'نسخ JSON')}
                </button>
              </div>
            </div>
          </section>

          {/* Import Section */}
          <section className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-[#1C1B18]">
                  {t('2. Importer & Restaurer (Validation stricte)', '2. استيراد واسترجاع القائمة (فحص صارم)')}
                </h4>
                <p className="text-[11px] text-[#6E6A61]">
                  {t(
                    'Vérifie les codes d’accès, statuts actif/suspendu, dates YYYY-MM-DD et nettoie l’URL via sanitizeCleanAppUrl.',
                    'يتحقق من الرموز، الحالة مفعّل/موقوف، تواريخ YYYY-MM-DD وتنظيف الرابط تلقائياً.'
                  )}
                </p>
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1C1B18] hover:bg-[#2F2D27] rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#C49A5C]" />
                <span>{t('Choisir un fichier .json', 'اختيار ملف JSON')}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              dir="ltr"
              rows={5}
              value={rawJsonText}
              onChange={(e) => {
                setRawJsonText(e.target.value);
                setError(null);
                setSuccess(null);
              }}
              placeholder='{"schemaVersion":"sk-kouzina-subscribers-v1","appUrl":"https://sk-kouzina.onrender.com/","subscribers":[...]}'
              className="w-full p-2.5 text-[11px] font-mono bg-white border border-[#DCD9D0] rounded-lg focus:outline-none focus:border-[#9A6B32]"
            />

            {clientValidation && !clientValidation.ok && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3 space-y-1 text-[11px] text-[#991B1B]">
                <div className="font-bold">
                  {t('Erreurs de validation du schéma :', 'أخطاء في بنية ملف الاستيراد:')}
                </div>
                <ul className="list-disc ps-4 space-y-0.5">
                  {clientValidation.errors.slice(0, 6).map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              </div>
            )}

            {clientValidation && clientValidation.ok && clientValidation.payload && (
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 space-y-1 text-[11px] text-[#166534]">
                <div className="font-bold flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  {t(
                    `Schéma valide : ${clientValidation.payload.subscribers.length} abonné(s) prêts à importer`,
                    `الملف مطابق للشروط: ${clientValidation.payload.subscribers.length} مشترك جاهز للاستيراد`
                  )}
                </div>
                <div className="font-mono text-[10px]" dir="ltr">
                  URL : {clientValidation.payload.appUrl}
                </div>
                {clientValidation.urlWasCleaned && (
                  <div className="text-[#92400E] font-medium">
                    تم استبدال رابط المعاينة/التطوير تلقائياً برابط النشر النظيف قبل النسخ أو الإرسال.
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3 text-xs text-[#1C1B18]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={mode === 'merge'}
                    onChange={() => setMode('merge')}
                    className="accent-[#9A6B32]"
                  />
                  <span>{t('Fusionner / Mettre à jour', 'دمج وتحديث')}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    checked={mode === 'replace'}
                    onChange={() => setMode('replace')}
                    className="accent-[#9A6B32]"
                  />
                  <span>{t('Remplacer toute la liste', 'تعويض القائمة كاملة')}</span>
                </label>
              </div>

              <button
                type="button"
                disabled={
                  importing ||
                  !pin.trim() ||
                  !clientValidation ||
                  !clientValidation.ok
                }
                onClick={() => void handleImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#141311] hover:bg-[#24221E] disabled:opacity-40 rounded-lg"
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#C49A5C]" />
                )}
                {t('Confirmer l’import', 'تأكيد الاستيراد')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
