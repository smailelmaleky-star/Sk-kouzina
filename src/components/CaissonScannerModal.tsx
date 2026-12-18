import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { BackType, CaissonLine, TariffCatalog } from '../types/devis';
import { formatMAD } from '../utils/calculations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  ScannedCaissonItem,
  ScannedReviewRow,
  buildReviewRowsFromScan,
  convertReviewRowsToCaissonLines,
  groupDuplicateReviewRows,
  prepareScanImage,
  previewRowAtelierCost,
} from '../utils/caissonScanner';
import { detectCaissonShapeAndWing2, getDefaultTopStyleForCaisson } from '../utils/debitage';
import { useLanguage } from '../utils/i18n';
import { parseTextToCaissonItems } from '../utils/textListParser';
import { NumericInput } from './NumericInput';

interface CaissonScannerModalProps {
  isOpen: boolean;
  tariffs: TariffCatalog;
  marginPercent: number;
  defaultBackType?: BackType;
  isAdmin?: boolean;
  onClose: () => void;
  onImport: (lines: CaissonLine[], replaceExisting: boolean) => void;
}

export const CaissonScannerModal: React.FC<CaissonScannerModalProps> = ({
  isOpen,
  tariffs,
  marginPercent,
  defaultBackType,
  isAdmin = false,
  onClose,
  onImport,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const userCancelledRef = useRef<boolean>(false);

  const [inputTab, setInputTab] = useState<'photo' | 'text'>('photo');
  const [pastedText, setPastedText] = useState('');
  const [textSourceActive, setTextSourceActive] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryNote, setSummaryNote] = useState<string>('');
  const [selectedBackType, setSelectedBackType] = useState<BackType>(
    defaultBackType ?? 'hdf_5mm'
  );
  const [rows, setRows] = useState<ScannedReviewRow[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const isOnline = useOnlineStatus();
  const isLocalFile =
    typeof window !== 'undefined' && window.location.protocol === 'file:';
  const { lang, t } = useLanguage();

  useEffect(() => {
    if (isOpen && defaultBackType) {
      setSelectedBackType(defaultBackType);
    }
    if (!isOpen && activeAbortRef.current) {
      userCancelledRef.current = true;
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
      setScanning(false);
    }
  }, [isOpen, defaultBackType]);

  if (!isOpen) return null;

  const marginFactor = 1 + Math.max(0, marginPercent) / 100;

  const handleFile = async (file: File) => {
    lastFileRef.current = file;
    if (isLocalFile) {
      setError(
        t(
          'Fichier HTML local : le scan photo par IA nécessite la version serveur en ligne. Ajoutez vos caissons manuellement avec « + Ligne ».',
          'ملف HTML محلي: مسح الصور بالذكاء الاصطناعي يتطلب النسخة المتصلة بالخادم. أضف الصناديق يدوياً عبر زر « + سطر ».'
        )
      );
      return;
    }
    if (!navigator.onLine) {
      setError(
        t(
          'Mode hors ligne : le scan photo par IA nécessite une connexion internet. Vous pouvez ajouter vos caissons manuellement avec « + Ligne ».',
          'وضع بدون إنترنت: مسح الصور بالذكاء الاصطناعي يتطلب اتصالاً بالإنترنت. يمكنك إضافة الصناديق يدوياً عبر زر « + سطر ».'
        )
      );
      return;
    }
    if (activeAbortRef.current) {
      userCancelledRef.current = true;
      activeAbortRef.current.abort();
    }
    userCancelledRef.current = false;
    setError(null);
    setTextSourceActive(false);
    setScanning(true);

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 28000);

    try {
      const prepared = await prepareScanImage(file, 960, 0.7);
      setPreviewUrl(prepared.previewDataUrl);

      if (controller.signal.aborted) return;

      const response = await fetch('/api/scan-caissons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        summaryNote?: string;
        items?: ScannedCaissonItem[];
      };

      if (!response.ok) {
        throw new Error(
          payload.error || t('Erreur lors de la lecture de la photo.', 'حدث خطأ أثناء قراءة الصورة.')
        );
      }

      const detected = payload.items ?? [];
      if (detected.length === 0) {
        setRows([]);
        setSummaryNote('');
        setError(
          t(
            'Aucune dimension de caisson détectée sur cette photo. Essayez une prise de vue plus nette ou mieux éclairée.',
            'لم يتم التعرف على أي مقاسات صناديق في هذه الصورة. جرّب التقاط صورة أوضح وبإضاءة أفضل.'
          )
        );
        return;
      }

      setSummaryNote(payload.summaryNote ?? '');
      setRows(buildReviewRowsFromScan(detected, tariffs, selectedBackType));
    } catch (err: unknown) {
      if (userCancelledRef.current && !timedOut) return;
      const isAbort = timedOut || (err instanceof Error && err.name === 'AbortError');
      if (isAbort) {
        setError(
          t(
            'Délai dépassé : connexion lente. Appuyez sur « Réessayer / إعادة المحاولة » ou utilisez l’onglet « Coller texte ».',
            'انتهت مهلة الانتظار: الاتصال بطيء. اضغط على « إعادة المحاولة / Réessayer » أو استعمل تبويب « لصق قائمة نصية ».'
          )
        );
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : t('Erreur inattendue lors du scan.', 'حدث خطأ غير متوقع أثناء المسح.');
        setError(msg);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setScanning(false);
    }
  };

  const handleRetryLastFile = () => {
    if (lastFileRef.current) {
      void handleFile(lastFileRef.current);
    }
  };

  const handleCancelScan = () => {
    userCancelledRef.current = true;
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    setScanning(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const updateRow = (rowId: string, patch: Partial<ScannedReviewRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const assignPreset = (rowId: string, presetId: string) => {
    if (!presetId) {
      updateRow(rowId, { presetId: null });
      return;
    }
    const preset = tariffs.caissonPresets.find((p) => p.id === presetId);
    if (!preset) return;
    updateRow(rowId, {
      presetId: preset.id,
      label: preset.label,
      category: preset.category,
      materialId: preset.defaultMaterialId,
      widthCm: preset.defaultWidthCm,
      heightCm: preset.defaultHeightCm,
      depthCm: preset.defaultDepthCm,
      topStyle: getDefaultTopStyleForCaisson({
        category: preset.category,
        label: preset.label,
      }),
    });
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const applyBatchBackType = (nextBack: BackType) => {
    setSelectedBackType(nextBack);
    setRows((prev) => prev.map((r) => ({ ...r, backType: nextBack })));
  };

  const addEmptyRow = () => {
    const firstPreset = tariffs.caissonPresets[0];
    const label = firstPreset?.label ?? 'CAISSON SUR MESURE';
    const category = firstPreset?.category ?? 'caissons_hauts';
    setRows((prev) => [
      ...prev,
      {
        rowId: `scan_manual_${Date.now()}`,
        rawText: t('Ajout manuel', 'إضافة يدوية'),
        presetId: firstPreset?.id ?? null,
        label,
        category,
        materialId: firstPreset?.defaultMaterialId ?? 'mat_latte_blanc',
        widthCm: firstPreset?.defaultWidthCm ?? 60,
        heightCm: firstPreset?.defaultHeightCm ?? 70,
        depthCm: firstPreset?.defaultDepthCm ?? 33,
        quantity: 1,
        variantHint: 'standard',
        backType: selectedBackType,
        topStyle: getDefaultTopStyleForCaisson({ category, label }),
      },
    ]);
  };

  const totalModules = rows.reduce((s, r) => s + Math.max(0, r.quantity), 0);
  const totalAtelier = rows.reduce(
    (s, r) => s + previewRowAtelierCost(r, tariffs) * Math.max(0, r.quantity),
    0
  );
  const totalClient = rows.reduce(
    (s, r) =>
      s +
      Math.round(previewRowAtelierCost(r, tariffs) * marginFactor) *
        Math.max(0, r.quantity),
    0
  );

  const handleConfirmImport = () => {
    if (rows.length === 0) return;
    const lines = convertReviewRowsToCaissonLines(rows);
    onImport(lines, replaceExisting);
    onClose();
  };

  const handleGenerateFromText = () => {
    const items = parseTextToCaissonItems(pastedText);
    if (items.length === 0) {
      setError(
        t(
          'Aucune ligne reconnue. Format attendu ex : « 70 x 80 x 33 » ou « 70 63 . 33 . coin L ».',
          'لم يتم التعرف على أي سطر. مثال مقبول: « 70 x 80 x 33 » أو « 70 63 . 33 . coin L ».'
        )
      );
      return;
    }
    setError(null);
    setPreviewUrl(null);
    setTextSourceActive(true);
    setSummaryNote(
      t(
        `${items.length} caisson(s) extraits instantanément depuis votre texte collé.`,
        `تم استخراج ${items.length} صندوق(صناديق) فوراً من النص الملصوق.`
      )
    );
    setRows(buildReviewRowsFromScan(items, tariffs, selectedBackType));
  };

  const handleReset = () => {
    setPreviewUrl(null);
    setTextSourceActive(false);
    setRows([]);
    setError(null);
    setSummaryNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={t('Scanner une liste de caissons', 'مسح قائمة الصناديق')}
    >
      <div className="bg-[#FAF9F6] border border-[#DCD8CF] rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#141311] text-[#F5F3EE] px-5 py-4 flex items-center justify-between gap-4 border-b border-[#2A2823]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#24221E] border border-[#38352E] flex items-center justify-center text-[#C49A5C]">
              <ScanLine className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {t('Scanner carnet / liste de caissons', 'مسح الدفتر / قائمة الصناديق')}
              </h2>
              <p className="text-xs text-[#B5B0A5]">
                {t(
                  'Prenez en photo vos cotes manuscrites — correspondance automatique avec le tarif SK KOUZINA',
                  'صوّر المقاسات المكتوبة بخط اليد — مطابقة تلقائية مع تعريفة SK KOUZINA'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-[#B5B0A5] hover:text-white hover:bg-[#24221E]"
            aria-label={t('Fermer', 'إغلاق')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {(!isOnline || isLocalFile) && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#C49A5C]/50 bg-[#FCF9F3] px-4 py-3 text-xs text-[#57534A]">
              <WifiOff className="w-4 h-4 text-[#9A6B32] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#1C1B18]">
                  {isLocalFile
                    ? t('Mode fichier HTML local :', 'وضع ملف HTML محلي:')
                    : t('Mode hors ligne actif :', 'الوضع بدون إنترنت مفعل:')}
                </span>{' '}
                {t(
                  "l'analyse automatique de photo par IA requiert la version en ligne. Tous les calculs, tarifs et devis restent utilisables hors connexion.",
                  'التحليل التلقائي للصور بالذكاء الاصطناعي يتطلب النسخة المتصلة بالإنترنت. جميع الحسابات والتعريفات والفواتير تبقى شغالة بدون إنترنت.'
                )}
              </div>
            </div>
          )}

          {/* Input Method Tabs */}
          {!previewUrl && !textSourceActive && !scanning && (
            <div className="flex flex-wrap items-center gap-2 bg-[#EFECE5] p-1 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => {
                  setInputTab('photo');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                  inputTab === 'photo'
                    ? 'bg-[#141311] text-[#C49A5C]'
                    : 'text-[#57534A] hover:text-[#1C1B18]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                {t('📷 Photo (IA)', '📷 صورة (سكان IA)')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputTab('text');
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                  inputTab === 'text'
                    ? 'bg-[#141311] text-[#C49A5C]'
                    : 'text-[#57534A] hover:text-[#1C1B18]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                {'📋 لصق قائمة نصية / Coller texte'}
              </button>
            </div>
          )}

          {/* Capture / Upload Zone */}
          {!previewUrl && !textSourceActive && !scanning && inputTab === 'photo' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              className={`border-2 border-dashed rounded-xl p-8 sm:p-10 text-center transition-colors ${
                dragActive
                  ? 'border-[#9A6B32] bg-[#FCF9F3]'
                  : 'border-[#D6D3C9] bg-white'
              }`}
            >
              <div className="w-12 h-12 rounded-full bg-[#F4F2EC] border border-[#E5E2DA] flex items-center justify-center mx-auto text-[#9A6B32]">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-[#1C1B18] mt-4">
                {t(
                  'Photographiez ou importez votre feuille de mesures',
                  'صوّر أو استورد ورقة المقاسات'
                )}
              </h3>
              <p className="text-xs text-[#6E6A61] max-w-md mx-auto mt-1.5 leading-relaxed">
                {t('Exemple accepté :', 'أمثلة مقبولة:')}{' '}
                <span className="font-mono text-[#1C1B18]" dir="ltr">
                  70 . 80 . 33
                </span>
                ,{' '}
                <span className="font-mono text-[#1C1B18]" dir="ltr">
                  70 63 . 33 . coin. L
                </span>
                ,{' '}
                <span className="font-mono text-[#1C1B18]" dir="ltr">
                  70 60 58 evier
                </span>
                .{' '}
                {t(
                  'Les caissons sont détectés ligne par ligne et chiffrés automatiquement.',
                  'يتم التعرف على الصناديق سطراً بسطر وحساب أثمنتها تلقائياً.'
                )}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-lg transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  {t('Prendre une photo (Caméra)', 'التقاط صورة (الكاميرا)')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] border border-[#DCD9D0] rounded-lg transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  {t('Importer une image', 'استيراد صورة')}
                </button>
              </div>
            </div>
          )}

          {/* Direct Paste Text Zone */}
          {!previewUrl && !textSourceActive && !scanning && inputTab === 'text' && (
            <div className="bg-white border border-[#DCD9D0] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1C1B18]">
                    {'📋 لصق قائمة نصية / Coller texte (sans photo)'}
                  </h3>
                  <p className="text-xs text-[#6E6A61] mt-0.5">
                    {t(
                      'Collez vos lignes H × L × P (ex : "70 x 80 x 33" ou "70 63 . 33 . coin L"). Correspondance automatique avec SK KOUZINA.',
                      'ألصق أسطر الصناديق (مثال: "70 x 80 x 33" أو "70 63 . 33 . coin L") للمطابقة الفورية مع تعريفة SK KOUZINA.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPastedText(
                      '70 x 80 x 33\n70 x 63 x 33 coin L\n70 x 60 x 58 evier\n2x 70 x 40 x 33'
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-[#9A6B32] bg-[#FCF9F3] hover:bg-[#F4EFE4] border border-[#C49A5C]/40 rounded-md"
                >
                  {t('Insérer exemple', 'إدراج مثال')}
                </button>
              </div>

              <textarea
                rows={6}
                dir="ltr"
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={'70 x 80 x 33\n70 63 . 33 . coin. L\n70 60 58 evier'}
                className="w-full p-3.5 text-sm font-mono bg-[#FAF9F6] border border-[#DCD9D0] rounded-lg focus:outline-none focus:border-[#9A6B32]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!pastedText.trim()}
                  onClick={handleGenerateFromText}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-40 rounded-lg transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  {t('Générer les caissons instantanément', 'توليد الصناديق فوراً')}
                </button>
              </div>
            </div>
          )}

          {/* Scanning Progress */}
          {scanning && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-[#E5E3DD] rounded-xl p-5">
              {previewUrl && (
                <div className="md:col-span-4">
                  <img
                    src={previewUrl}
                    alt={t('Aperçu en cours de lecture', 'معاينة قيد القراءة')}
                    className="w-full max-h-52 object-contain rounded-lg border border-[#EFECE5] bg-[#141311]"
                  />
                </div>
              )}
              <div className={`${previewUrl ? 'md:col-span-8' : 'md:col-span-12'} text-center space-y-2.5 py-4`}>
                <Loader2 className="w-7 h-7 animate-spin text-[#9A6B32] mx-auto" />
                <div className="text-sm font-semibold text-[#1C1B18]">
                  {t('Lecture IA ultra-rapide en cours...', 'قراءة سريعة بالذكاء الاصطناعي...')}
                </div>
                <p className="text-xs text-[#6E6A61]">
                  {t(
                    'Extraction automatique des mesures et calcul sur le tarif SK KOUZINA',
                    'استخراج تلقائي للمقاسات وحساب حسب تعريفة SK KOUZINA'
                  )}
                </p>
                <button
                  type="button"
                  onClick={handleCancelScan}
                  className="px-3 py-1 text-xs font-medium text-[#57534A] bg-[#F4F2EC] border border-[#DCD9D0] rounded-md"
                >
                  {t('Annuler', 'إلغاء')}
                </button>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-medium flex-1 min-w-[200px]">{error}</span>
              <div className="flex flex-wrap items-center gap-2">
                {lastFileRef.current && (
                  <button
                    type="button"
                    onClick={handleRetryLastFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {'Réessayer / إعادة المحاولة'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-1.5 font-medium bg-white border border-[#FCA5A5] rounded-md hover:bg-[#FEE2E2]"
                >
                  {t('Reprendre photo', 'إعادة التصوير')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 font-medium bg-white border border-[#FCA5A5] rounded-md hover:bg-[#FEE2E2]"
                >
                  {t('Autre image', 'صورة أخرى')}
                </button>
              </div>
            </div>
          )}

          {/* Results Review */}
          {(previewUrl || textSourceActive) && !scanning && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Thumbnail or Pasted Text Box */}
              <div className="lg:col-span-4 bg-white border border-[#E5E3DD] rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1B18]">
                    {previewUrl
                      ? t('Photo analysée', 'الصورة المحلّلة')
                      : t('Liste texte collée', 'القائمة النصية الملصوقة')}
                  </span>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-[#9A6B32] hover:underline"
                  >
                    {t('Nouveau scan', 'مسح جديد')}
                  </button>
                </div>
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={t('Feuille scannée', 'الورقة الممسوحة')}
                    className="w-full max-h-80 object-contain rounded-lg border border-[#EFECE5] bg-[#141311]"
                  />
                ) : (
                  <pre
                    dir="ltr"
                    className="p-3 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6] text-xs font-mono text-[#1C1B18] max-h-60 overflow-y-auto whitespace-pre-wrap"
                  >
                    {pastedText}
                  </pre>
                )}
                {summaryNote && (
                  <div className="flex items-start gap-2 text-xs text-[#57534A] bg-[#F4F2EC] p-2.5 rounded-lg">
                    <Sparkles className="w-3.5 h-3.5 text-[#9A6B32] shrink-0 mt-0.5" />
                    <span>{summaryNote}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] rounded-md"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {t('Reprendre', 'إعادة')}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] rounded-md"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {t('Changer', 'تغيير')}
                  </button>
                </div>
              </div>

              {/* Right Detected Table */}
              <div className="lg:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E5E3DD] rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1B18]">
                    <Layers className="w-4 h-4 text-[#9A6B32]" />
                    <span>
                      {lang === 'ar'
                        ? `${rows.length} سطر · ${totalModules} صندوق`
                        : `${rows.length} ligne${rows.length > 1 ? 's' : ''} · ${totalModules} caisson${totalModules > 1 ? 's' : ''}`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 bg-[#F4F2EC] p-0.5 border border-[#DCD9D0] rounded-md">
                      <span className="px-1.5 text-[10px] font-semibold text-[#57534A]">
                        {t('Fond :', 'الداريير :')}
                      </span>
                      {(
                        [
                          ['hdf_5mm', '5mm'],
                          ['panneau_8mm', '8mm'],
                          ['panneau_18mm', '18mm'],
                          ['none', t('Sans', 'بدون')],
                        ] as [BackType, string][]
                      ).map(([bKey, bLabel]) => (
                        <button
                          key={bKey}
                          type="button"
                          onClick={() => applyBatchBackType(bKey)}
                          className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                            selectedBackType === bKey
                              ? 'bg-[#141311] text-[#C49A5C] font-semibold'
                              : 'text-[#57534A] hover:text-[#1C1B18]'
                          }`}
                        >
                          {bLabel}
                        </button>
                      ))}
                    </div>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => groupDuplicateReviewRows(prev))}
                        className="px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] border border-[#DCD9D0] rounded-md"
                      >
                        {t('Regrouper les identiques', 'دمج المتشابهة')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addEmptyRow}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t('Ligne', 'سطر')}
                    </button>
                  </div>
                </div>

                {rows.length === 0 ? (
                  <div className="bg-white border border-dashed border-[#D6D3C9] rounded-xl p-8 text-center text-xs text-[#6E6A61]">
                    {t('Aucune ligne à importer pour le moment.', 'لا توجد أي أسطر للاستيراد حالياً.')}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {rows.map((r) => {
                      const unitAtelier = previewRowAtelierCost(r, tariffs);
                      const unitClient = Math.round(unitAtelier * marginFactor);
                      const matched = Boolean(r.presetId);
                      return (
                        <div
                          key={r.rowId}
                          className="bg-white border border-[#E5E3DD] rounded-xl p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                                  matched
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {matched ? 'SK KOUZINA' : t('Sur mesure (m²)', 'تفصيل (م²)')}
                              </span>
                              <span className="text-xs font-mono text-[#6E6A61] truncate">
                                {t('Lu :', 'المقروء:')} « <span dir="ltr">{r.rawText}</span> »
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeRow(r.rowId)}
                              className="p-1 text-[#78746B] hover:text-[#DC2626] rounded"
                              title={t('Supprimer cette ligne', 'حذف هذا السطر')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-12 gap-2 items-end">
                            <div className="col-span-12 sm:col-span-5">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">
                                {t('Correspondance Tarif SK KOUZINA', 'المطابقة مع تعريفة SK KOUZINA')}
                              </label>
                              <select
                                value={r.presetId ?? ''}
                                onChange={(e) => assignPreset(r.rowId, e.target.value)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                              >
                                <option value="">{t('Calcul sur mesure (m²)', 'حساب حسب القياس (م²)')}</option>
                                {tariffs.caissonPresets.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.label} ({formatMAD(p.basePriceAtelier)})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">
                                {t('H', 'ع')}
                              </label>
                              <NumericInput
                                min={10}
                                minOnBlur={1}
                                fallbackOnBlur={1}
                                value={r.heightCm}
                                onChange={(val) => updateRow(r.rowId, { heightCm: val })}
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">
                                {t('L', 'ط')}
                              </label>
                              <NumericInput
                                min={10}
                                minOnBlur={1}
                                fallbackOnBlur={1}
                                value={r.widthCm}
                                onChange={(val) => updateRow(r.rowId, { widthCm: val })}
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">
                                {t('P', 'عمق')}
                              </label>
                              <NumericInput
                                min={10}
                                minOnBlur={1}
                                fallbackOnBlur={1}
                                value={r.depthCm}
                                onChange={(val) => updateRow(r.rowId, { depthCm: val })}
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">
                                {t('Qté', 'الكمية')}
                              </label>
                              <NumericInput
                                min={1}
                                minOnBlur={1}
                                fallbackOnBlur={1}
                                value={r.quantity}
                                onChange={(val) => updateRow(r.rowId, { quantity: val })}
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>

                            <div className="col-span-12 sm:col-span-3 text-end font-mono tabular-nums">
                              <div className="text-[10px] text-[#6E6A61]">
                                {t('Atelier :', 'الورشة:')}{' '}
                                <span dir="ltr">{formatMAD(unitAtelier * r.quantity)}</span>
                              </div>
                              <div className="text-xs font-semibold text-[#9A6B32]">
                                {t('Client :', 'الزبون:')}{' '}
                                <span dir="ltr">{formatMAD(unitClient * r.quantity)}</span>
                              </div>
                            </div>
                          </div>

                          {(() => {
                            const isAngleL =
                              detectCaissonShapeAndWing2(
                                r.label,
                                r.category,
                                Math.round(r.widthCm * 10)
                              ).shape === 'angle_l';
                            return (
                              <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-[#F1EFE9] text-[11px] text-[#57534A]">
                                <label className="inline-flex items-center gap-1.5">
                                  <span className="font-medium">{t('Fond (الداريير) :', 'الداريير :')}</span>
                                  <select
                                    value={r.backType}
                                    onChange={(e) =>
                                      updateRow(r.rowId, {
                                        backType: e.target.value as BackType,
                                      })
                                    }
                                    className="px-2 py-0.5 bg-[#FAF9F6] border border-[#DCD9D0] rounded"
                                  >
                                    <option value="hdf_5mm">HDF 5mm</option>
                                    <option value="panneau_8mm">Panneau 8mm</option>
                                    <option value="panneau_18mm">Panneau 18mm</option>
                                    <option value="none">{t('Sans fond', 'بدون داريير')}</option>
                                  </select>
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <span className="font-medium">{t('Mode :', 'النوع :')}</span>
                                  <select
                                    value={isAngleL ? 'plafond' : r.topStyle}
                                    disabled={isAngleL}
                                    onChange={(e) =>
                                      updateRow(r.rowId, {
                                        topStyle: e.target.value as 'plafond' | 'traverses',
                                      })
                                    }
                                    className="px-2 py-0.5 bg-[#FAF9F6] border border-[#DCD9D0] rounded disabled:opacity-70"
                                  >
                                    <option value="plafond">
                                      {isAngleL
                                        ? t('Coin L (Haut + Bas)', 'زاوية L (أعلى + أسفل)')
                                        : t('Normal (Haut + Bas)', 'عادي (أعلى + أسفل)')}
                                    </option>
                                    <option value="traverses">
                                      {t('Traverses (Plaque / Évier)', 'عوارض (بلاك / حوض)')}
                                    </option>
                                  </select>
                                </label>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#E5E3DD] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#57534A]">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="w-4 h-4 accent-[#9A6B32] rounded"
              />
              {t('Remplacer les caissons actuels du devis', 'تعويض الصناديق الحالية في الفاتورة')}
            </label>
            {rows.length > 0 && (
              <div className="font-mono tabular-nums text-[#1C1B18]">
                {isAdmin && (
                  <>
                    {t('Atelier :', 'الورشة:')}{' '}
                    <strong dir="ltr">{formatMAD(totalAtelier)}</strong> ·{' '}
                  </>
                )}
                {t('Client :', 'الزبون:')}{' '}
                <strong className="text-[#9A6B32]" dir="ltr">
                  {formatMAD(totalClient)}
                </strong>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ms-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#57534A] hover:text-[#1C1B18] border border-[#DCD9D0] rounded-md"
            >
              {t('Annuler', 'إلغاء')}
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || scanning}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-40 rounded-md transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {lang === 'ar'
                ? totalModules > 0
                  ? `إضافة ${totalModules} صندوق إلى الفاتورة`
                  : 'إضافة إلى الفاتورة'
                : `Ajouter ${totalModules > 0 ? `${totalModules} caisson${totalModules > 1 ? 's' : ''}` : ''} au devis`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
