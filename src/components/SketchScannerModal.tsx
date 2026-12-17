import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  FileText,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  BackType,
  CaissonLine,
  DebitageCaissonOverride,
  DebitagePiece,
  DebitageSheetSettings,
  TariffCatalog,
  WorkType,
} from '../types/devis';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatMAD, formatNumber } from '../utils/calculations';
import { prepareScanImage } from '../utils/caissonScanner';
import {
  WORK_TYPE_RULES,
  computeDebitageSummary,
  decomposeStructureToPieces,
  detectCaissonShapeAndWing2,
  getDefaultBackMountMode,
  getDefaultShelfCountByHeight,
  getDefaultTopStyleForCaisson,
  getPieceChantMl,
} from '../utils/debitage';
import { useLanguage } from '../utils/i18n';
import { TextParseMode, parseTextCuttingList } from '../utils/textListParser';
import { NumericInput } from './NumericInput';

export interface ScannedStructureDraft {
  id: string;
  label: string;
  workType: WorkType;
  materialId: string;
  heightMm: number;
  widthMm: number;
  depthMm: number;
  quantity: number;
  dividerCount: number;
  shelfCount: number;
  topStyle: 'plafond' | 'traverses';
  withoutBack: boolean;
  backType: BackType;
  hasSlidingDoors: boolean;
  notes?: string;
  customPieces?: DebitagePiece[];
}

interface SketchScannerModalProps {
  isOpen: boolean;
  workType: WorkType;
  tariffs: TariffCatalog;
  settings: DebitageSheetSettings;
  defaultBackType?: BackType;
  onClose: () => void;
  onApplyImport: (payload: {
    workType: WorkType;
    caissons: CaissonLine[];
    overrides: Record<string, DebitageCaissonOverride>;
    manualPieces: DebitagePiece[];
    replaceExisting: boolean;
    scanSessionId?: string;
  }) => void;
}

async function readPdfAsBase64(file: File): Promise<{ base64: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier PDF.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] ?? '';
      if (!base64) {
        reject(new Error('Fichier PDF vide.'));
        return;
      }
      resolve({ base64, name: file.name });
    };
    reader.readAsDataURL(file);
  });
}

export const SketchScannerModal: React.FC<SketchScannerModalProps> = ({
  isOpen,
  workType: initialWorkType,
  tariffs,
  settings,
  defaultBackType,
  onClose,
  onApplyImport,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const userCancelledRef = useRef<boolean>(false);

  const { t } = useLanguage();
  const isOnline = useOnlineStatus();
  const isLocalFile =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  const defaultMaterialId =
    tariffs.materials.find((m) => m.id === 'mat_latte_blanc')?.id ??
    tariffs.materials[0]?.id ??
    'mat_latte_blanc';

  const [inputTab, setInputTab] = useState<'photo' | 'text'>('photo');
  const [pastedText, setPastedText] = useState('');
  const [textParseMode, setTextParseMode] = useState<TextParseMode>('auto');
  const [textGenerated, setTextGenerated] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [compressedInfo, setCompressedInfo] = useState<string | null>(null);
  const [scanElapsedSec, setScanElapsedSec] = useState<number | null>(null);
  const [autoInject, setAutoInject] = useState<boolean>(true);
  const [autoInjected, setAutoInjected] = useState<boolean>(false);
  const scanSessionIdRef = useRef<string>(`${Date.now()}`);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [summaryNote, setSummaryNote] = useState<string>('');
  const [detectedMode, setDetectedMode] = useState<'sketch' | 'cutting_list'>('sketch');
  const [detectedWorkType, setDetectedWorkType] = useState<WorkType>(initialWorkType);
  const [previewDefaultBackType, setPreviewDefaultBackType] = useState<BackType>(
    defaultBackType ?? (initialWorkType === 'niche' ? 'none' : 'hdf_5mm')
  );
  const [structures, setStructures] = useState<ScannedStructureDraft[]>([]);
  const [directPieces, setDirectPieces] = useState<DebitagePiece[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const pendingSyncRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen && defaultBackType) {
      setPreviewDefaultBackType(defaultBackType);
    }
    if (!isOpen && activeAbortRef.current) {
      userCancelledRef.current = true;
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
      setScanning(false);
    }
  }, [isOpen, defaultBackType]);

  useEffect(() => {
    if (!pendingSyncRef.current || !autoInjected) return;
    pendingSyncRef.current = false;
    onApplyImport(
      buildImportPayload(
        structures,
        directPieces,
        detectedWorkType,
        scanSessionIdRef.current
      )
    );
  }, [structures, directPieces, detectedWorkType, autoInjected]);

  const computePiecesForDraft = (draft: ScannedStructureDraft): DebitagePiece[] => {
    if (Array.isArray(draft.customPieces)) return draft.customPieces;
    const matLabel =
      tariffs.materials.find((m) => m.id === draft.materialId)?.label ??
      'Latté Mélaminé 18mm';
    const rules = WORK_TYPE_RULES[draft.workType];
    const resolvedBackType: BackType = draft.withoutBack ? 'none' : draft.backType;
    return decomposeStructureToPieces({
      idPrefix: `scan_preview_${draft.id}`,
      sourceId: draft.id,
      sourceLabel: draft.label,
      category: rules.defaultCategory,
      materialName: matLabel,
      H: draft.heightMm,
      L: draft.widthMm,
      P: draft.depthMm,
      quantity: draft.quantity,
      panelThicknessMm: settings.panelThicknessMm,
      topStyle: draft.topStyle,
      shelfCount: draft.shelfCount,
      dividerCount: draft.dividerCount,
      withoutBack: resolvedBackType === 'none',
      backType: resolvedBackType,
      backMount: getDefaultBackMountMode(resolvedBackType),
      hasSlidingDoors: draft.hasSlidingDoors,
    });
  };

  const previewSummary = useMemo(() => {
    const allPieces: DebitagePiece[] = [];
    for (const s of structures) {
      allPieces.push(...computePiecesForDraft(s));
    }
    allPieces.push(...directPieces);
    return computeDebitageSummary(allPieces, settings);
  }, [structures, directPieces, settings, tariffs.materials]);

  if (!isOpen) return null;

  const hasResult = Boolean(previewUrl || pdfFileName || textGenerated);
  const hasPrices =
    (settings.panelPriceMad ?? 0) > 0 || (settings.chantPricePerMlMad ?? 0) > 0;

  const buildImportPayload = (
    targetStructures: ScannedStructureDraft[],
    targetPieces: DebitagePiece[],
    targetWorkType: WorkType,
    sessionId: string
  ) => {
    const caissons: CaissonLine[] = [];
    const overrides: Record<string, DebitageCaissonOverride> = {};

    targetStructures.forEach((s, idx) => {
      const caissonId = `c_sk_${sessionId}_${idx}`;
      const rules = WORK_TYPE_RULES[s.workType];
      const resolvedBackType: BackType = s.withoutBack ? 'none' : s.backType;
      const resolvedBackMount = getDefaultBackMountMode(resolvedBackType);

      caissons.push({
        id: caissonId,
        label:
          s.label.trim() ||
          `${rules.labelFr} ${s.heightMm}×${s.widthMm}×${s.depthMm}`,
        category: rules.defaultCategory,
        materialId: s.materialId,
        heightCm: Math.round((s.heightMm / 10) * 10) / 10,
        widthCm: Math.round((s.widthMm / 10) * 10) / 10,
        depthCm: Math.round((s.depthMm / 10) * 10) / 10,
        quantity: Math.max(1, Math.round(s.quantity)),
        pricingMode: 'm2',
        unitPriceOverride: null,
        withoutBack: resolvedBackType === 'none',
        backType: resolvedBackType,
        backMount: resolvedBackMount,
        topStyle: s.topStyle,
        hasSlidingDoors: s.hasSlidingDoors,
        dividerCount: s.dividerCount,
        shelfCount: s.shelfCount,
      });

      const customPieces = Array.isArray(s.customPieces)
        ? s.customPieces.map((p) => ({
            ...p,
            sourceId: caissonId,
            sourceLabel: s.label,
          }))
        : undefined;

      overrides[caissonId] = {
        included: true,
        heightMm: s.heightMm,
        widthMm: s.widthMm,
        depthMm: s.depthMm,
        quantity: s.quantity,
        topStyle: s.topStyle,
        shelfCount: s.shelfCount,
        dividerCount: s.dividerCount,
        withoutBack: resolvedBackType === 'none',
        backType: resolvedBackType,
        backMount: resolvedBackMount,
        hasSlidingDoors: s.hasSlidingDoors,
        ...(customPieces ? { customPieces } : {}),
      };
    });

    const normalizedPieces = targetPieces.map((p, idx) => ({
      ...p,
      id: `deb_sk_${sessionId}_${idx}`,
    }));

    return {
      workType: targetWorkType,
      caissons,
      overrides,
      manualPieces: normalizedPieces,
      replaceExisting,
      scanSessionId: sessionId,
    };
  };

  const syncIfAutoInjected = (
    _nextStructures?: ScannedStructureDraft[],
    _nextPieces?: DebitagePiece[],
    _nextWorkType?: WorkType
  ) => {
    if (!autoInjected) return;
    pendingSyncRef.current = true;
  };

  const handleFile = async (file: File) => {
    lastFileRef.current = file;

    if (isLocalFile) {
      setError(
        t(
          'Fichier HTML local : le scanner IA nécessite la version serveur en ligne.',
          'ملف HTML محلي: الماسح بالذكاء الاصطناعي يتطلب النسخة المتصلة بالخادم.'
        )
      );
      return;
    }
    if (!navigator.onLine) {
      setError(
        t(
          'Mode hors ligne : le scanner IA nécessite une connexion internet.',
          'وضع بدون إنترنت: الماسح بالذكاء الاصطناعي يتطلب اتصالاً بالإنترنت.'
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
    setCompressedInfo(null);
    setScanElapsedSec(null);
    setAutoInjected(false);
    setScanning(true);
    setPreviewUrl(null);
    setPdfFileName(null);
    setTextGenerated(false);

    const sessionId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    scanSessionIdRef.current = sessionId;
    const startedMs = performance.now();

    const controller = new AbortController();
    activeAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 26000);

    try {
      let fileBase64 = '';
      let mimeType = file.type || 'image/jpeg';

      if (mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const pdf = await readPdfAsBase64(file);
        fileBase64 = pdf.base64;
        mimeType = 'application/pdf';
        setPdfFileName(pdf.name);
      } else {
        // Ultra-fast client-side resize & compression: max 1000px, JPEG 0.70
        const prepared = await prepareScanImage(file, 1000, 0.7);
        fileBase64 = prepared.base64;
        mimeType = prepared.mimeType;
        setPreviewUrl(prepared.previewDataUrl);
        setCompressedInfo(`JPEG ≤1000px · ${prepared.sizeKb} Ko`);
      }

      if (controller.signal.aborted) {
        return;
      }

      const resp = await fetch('/api/scan-sketch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          fileBase64,
          mimeType,
          workTypeHint: initialWorkType,
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        error?: string;
        detectedMode?: 'sketch' | 'cutting_list';
        workType?: WorkType;
        summaryNote?: string;
        structures?: Array<{
          label: string;
          workType: WorkType;
          heightMm: number;
          widthMm: number;
          depthMm: number;
          quantity: number;
          dividerCount: number;
          shelfCount: number;
          topStyle: 'plafond' | 'traverses';
          withoutBack: boolean;
          backType?: BackType;
          hasSlidingDoors?: boolean;
          notes?: string;
        }>;
        directPieces?: Array<{
          sourceLabel: string;
          partName: string;
          lengthMm: number;
          widthMm: number;
          quantity: number;
          chantLong: number;
          chantLarge: number;
          note?: string;
        }>;
      };

      if (!resp.ok) {
        throw new Error(
          payload.error ||
            t('Erreur lors de l’analyse du document.', 'خطأ أثناء تحليل الوثيقة.')
        );
      }

      const rawStructures = payload.structures ?? [];
      const rawPieces = payload.directPieces ?? [];

      if (rawStructures.length === 0 && rawPieces.length === 0) {
        setStructures([]);
        setDirectPieces([]);
        setSummaryNote('');
        setError(
          t(
            'Aucune cote ou pièce détectée sur cette image/PDF. Essayez une photo plus nette ou mieux éclairée.',
            'لم يتم التعرف على أي مقاسات أو قطع في هذه الصورة. جرّب صورة أوضح وبإضاءة أفضل.'
          )
        );
        return;
      }

      const elapsed = Math.round(((performance.now() - startedMs) / 1000) * 10) / 10;
      setScanElapsedSec(elapsed);

      setDetectedMode(payload.detectedMode === 'cutting_list' ? 'cutting_list' : 'sketch');
      const wt = payload.workType ?? initialWorkType;
      setDetectedWorkType(wt);
      setSummaryNote(payload.summaryNote ?? '');

      const nextStructures: ScannedStructureDraft[] = rawStructures.map((s, idx) => {
        const sWt = s.workType ?? wt;
        const resolvedBackType: BackType =
          s.backType ??
          (s.withoutBack ? 'none' : sWt === 'niche' ? 'none' : previewDefaultBackType);
        return {
          id: `sk_${sessionId}_${idx}`,
          label: s.label,
          workType: sWt,
          materialId: defaultMaterialId,
          heightMm: s.heightMm,
          widthMm: s.widthMm,
          depthMm: s.depthMm,
          quantity: s.quantity,
          dividerCount: s.dividerCount,
          shelfCount: s.shelfCount,
          topStyle: getDefaultTopStyleForCaisson({
            category: WORK_TYPE_RULES[sWt].defaultCategory,
            label: s.label,
            topStyle: s.topStyle,
          }),
          withoutBack: resolvedBackType === 'none',
          backType: resolvedBackType,
          hasSlidingDoors: Boolean(s.hasSlidingDoors),
          notes: s.notes,
        };
      });

      const defaultMatLabel =
        tariffs.materials.find((m) => m.id === defaultMaterialId)?.label ??
        'Latté Mélaminé 18mm';

      const nextPieces: DebitagePiece[] = rawPieces.map((p, idx) => ({
        id: `deb_sk_${sessionId}_${idx}`,
        sourceType: 'manual',
        sourceLabel: p.sourceLabel,
        partName: p.partName,
        materialName: defaultMatLabel,
        lengthMm: p.lengthMm,
        widthMm: p.widthMm,
        quantity: p.quantity,
        chantLong: Math.max(0, Math.min(2, p.chantLong)) as 0 | 1 | 2,
        chantLarge: Math.max(0, Math.min(2, p.chantLarge)) as 0 | 1 | 2,
        note: p.note || undefined,
      }));

      setStructures(nextStructures);
      setDirectPieces(nextPieces);

      if (autoInject) {
        onApplyImport(
          buildImportPayload(nextStructures, nextPieces, wt, sessionId)
        );
        setAutoInjected(true);
      }
    } catch (err: unknown) {
      if (userCancelledRef.current && !timedOut) {
        return;
      }
      const isAbort =
        timedOut || (err instanceof Error && err.name === 'AbortError');
      if (isAbort) {
        setError(
          t(
            'Délai dépassé : connexion lente ou serveur saturé. Cliquez sur « Réessayer / إعادة المحاولة » ou utilisez l’onglet « Coller texte ».',
            'انتهت مهلة الانتظار: الاتصال بطيء أو الخادم مشغول. اضغط على « إعادة المحاولة / Réessayer » أو استعمل تبويب « لصق قائمة نصية ».'
          )
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : t('Erreur inattendue lors du scan.', 'خطأ غير متوقع أثناء المسح.')
        );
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
    if (file) void handleFile(file);
    e.target.value = '';
  };

  const updateStructure = (
    id: string,
    patch: Partial<ScannedStructureDraft>,
    clearCustom = true
  ) => {
    setStructures((prev) => {
      const next = prev.map((s) => {
        if (s.id !== id) return s;
        const updated: ScannedStructureDraft = { ...s, ...patch };
        if (clearCustom) delete updated.customPieces;
        return updated;
      });
      syncIfAutoInjected(next, directPieces);
      return next;
    });
  };

  const mutateStructurePieces = (
    draft: ScannedStructureDraft,
    updater: (pieces: DebitagePiece[]) => DebitagePiece[]
  ) => {
    const current = computePiecesForDraft(draft);
    updateStructure(draft.id, { customPieces: updater(current) }, false);
  };

  const applyPreviewBackTypeToAll = (nextBack: BackType) => {
    setPreviewDefaultBackType(nextBack);
    setStructures((prev) => {
      const next = prev.map((s) => {
        const updated: ScannedStructureDraft = {
          ...s,
          backType: nextBack,
          withoutBack: nextBack === 'none',
        };
        delete updated.customPieces;
        return updated;
      });
      syncIfAutoInjected(next, directPieces);
      return next;
    });
  };

  const addEmptyStructure = () => {
    const rules = WORK_TYPE_RULES[detectedWorkType];
    const nextBackType: BackType =
      detectedWorkType === 'niche' ? 'none' : previewDefaultBackType;
    const defaultLabel = `${rules.labelFr.toUpperCase()} ${rules.defaultHeightMm}×${rules.defaultWidthMm}×${rules.defaultDepthMm}`;
    const defaultShelves = getDefaultShelfCountByHeight(rules.defaultHeightMm, {
      category: rules.defaultCategory,
      label: defaultLabel,
    });
    const defaultTop = getDefaultTopStyleForCaisson({
      category: rules.defaultCategory,
      label: defaultLabel,
    });
    setStructures((prev) => {
      const next: ScannedStructureDraft[] = [
        ...prev,
        {
          id: `sk_add_${Date.now()}`,
          label: defaultLabel,
          workType: detectedWorkType,
          materialId: defaultMaterialId,
          heightMm: rules.defaultHeightMm,
          widthMm: rules.defaultWidthMm,
          depthMm: rules.defaultDepthMm,
          quantity: 1,
          dividerCount: detectedWorkType === 'niche' ? 1 : 0,
          shelfCount: defaultShelves,
          topStyle: defaultTop,
          withoutBack: nextBackType === 'none',
          backType: nextBackType,
          hasSlidingDoors: false,
        },
      ];
      syncIfAutoInjected(next, directPieces);
      return next;
    });
  };

  const handleConfirmImport = () => {
    onApplyImport(
      buildImportPayload(
        structures,
        directPieces,
        detectedWorkType,
        scanSessionIdRef.current
      )
    );
    onClose();
  };

  const handleGenerateFromText = (modeOverride?: TextParseMode) => {
    const modeToUse = modeOverride ?? textParseMode;
    if (modeOverride) {
      setTextParseMode(modeOverride);
    }
    const parsed = parseTextCuttingList(pastedText, {
      mode: modeToUse,
      workTypeHint: initialWorkType,
      defaultBackType: previewDefaultBackType,
    });

    if (parsed.structures.length === 0 && parsed.directPieces.length === 0) {
      setError(
        t(
          'Aucune cote reconnue. Saisissez une ligne par élément, ex : « 70 70 60 58 — 6 pcs » ou « 10 x 80 x 33 ».',
          'لم يتم التعرف على أي مقاسات. اكتب كل سطر بهذا الشكل: « 70 70 60 58 — 6 pcs » أو « 10 x 80 x 33 ».'
        )
      );
      return;
    }

    const sessionId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    scanSessionIdRef.current = sessionId;

    setError(null);
    setPreviewUrl(null);
    setPdfFileName(null);
    setScanElapsedSec(null);
    setAutoInjected(false);
    setTextGenerated(true);
    setDetectedMode(parsed.structures.length > 0 && parsed.directPieces.length === 0 ? 'sketch' : 'cutting_list');
    const nextWt = parsed.structures[0]?.workType ?? initialWorkType;
    setDetectedWorkType(nextWt);
    setSummaryNote(
      t(
        `Liste texte analysée instantanément (${parsed.parsedLinesCount} ligne(s), conversion cm → mm si < 300).`,
        `تم تحليل القائمة النصية فوراً (${parsed.parsedLinesCount} سطر، تحويل السنتيمتر إلى ملم تلقائياً إذا كان < 300).`
      )
    );

    const nextStructures: ScannedStructureDraft[] = parsed.structures.map((s, idx) => ({
      id: `sk_${sessionId}_${idx}`,
      label: s.label,
      workType: s.workType,
      materialId: defaultMaterialId,
      heightMm: s.heightMm,
      widthMm: s.widthMm,
      depthMm: s.depthMm,
      quantity: s.quantity,
      dividerCount: s.dividerCount,
      shelfCount: s.shelfCount,
      topStyle: s.topStyle,
      withoutBack: s.withoutBack,
      backType: s.backType ?? (s.withoutBack ? 'none' : 'hdf_5mm'),
      hasSlidingDoors: Boolean(s.hasSlidingDoors),
      notes: s.notes,
    }));

    const defaultMatLabel =
      tariffs.materials.find((m) => m.id === defaultMaterialId)?.label ??
      'Latté Mélaminé 18mm';

    const nextPieces: DebitagePiece[] = parsed.directPieces.map((p, idx) => ({
      id: `deb_sk_${sessionId}_${idx}`,
      sourceType: 'manual',
      sourceLabel: p.sourceLabel,
      partName: p.partName,
      materialName: defaultMatLabel,
      lengthMm: p.lengthMm,
      widthMm: p.widthMm,
      quantity: p.quantity,
      chantLong: p.chantLong,
      chantLarge: p.chantLarge,
    }));

    setStructures(nextStructures);
    setDirectPieces(nextPieces);

    if (autoInject) {
      onApplyImport(buildImportPayload(nextStructures, nextPieces, nextWt, sessionId));
      setAutoInjected(true);
    }
  };

  const handleReset = () => {
    setPreviewUrl(null);
    setPdfFileName(null);
    setTextGenerated(false);
    setStructures([]);
    setDirectPieces([]);
    setError(null);
    setSummaryNote('');
    setScanElapsedSec(null);
    setAutoInjected(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="📷 سكان كروكي أو ورقة تقطيع"
    >
      <div className="bg-[#FAF9F6] border border-[#DCD8CF] rounded-xl shadow-2xl w-full max-w-6xl max-h-[93vh] flex flex-col overflow-hidden">
        {/* Obsidian & Gold Header */}
        <div className="bg-[#141311] text-[#F5F3EE] px-5 py-4 flex items-center justify-between gap-4 border-b border-[#2A2823]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#24221E] border border-[#C49A5C]/50 flex items-center justify-center text-[#C49A5C]">
              <ScanLine className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {'📷 سكان كروكي أو ورقة تقطيع'} ·{' '}
                <span className="text-[#C49A5C]">
                  {t('Scanner IA Croquis & Débitage', 'الماسح الذكي للكروكي والتقطيع')}
                </span>
              </h2>
              <p className="text-xs text-[#B5B0A5]">
                {t(
                  'Croquis dessiné à la main (Niche, Dressing, Placard, Cuisine) ou feuille/PDF de découpe — décomposition auto E=18mm avant validation',
                  'كروكي مرسوم باليد (نيش، دريسينغ، بلاكار، مطبخ) أو ورقة/PDF تقطيع — تفصيل تلقائي بخصم 18مم قابل للتعديل قبل التأكيد'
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

        {/* Hidden file inputs */}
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
          accept="image/*,application/pdf"
          onChange={handleInputChange}
          className="hidden"
        />

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {(!isOnline || isLocalFile) && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#C49A5C]/50 bg-[#FCF9F3] px-4 py-3 text-xs text-[#57534A]">
              <WifiOff className="w-4 h-4 text-[#9A6B32] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#1C1B18]">
                  {isLocalFile
                    ? t('Mode fichier HTML local :', 'وضع ملف HTML محلي:')
                    : t('Mode hors ligne :', 'وضع بدون إنترنت:')}
                </span>{' '}
                {t(
                  'l’analyse photo/PDF par IA nécessite une connexion internet active sur le serveur.',
                  'التحليل بالذكاء الاصطناعي يتطلب اتصالاً بالإنترنت.'
                )}
              </div>
            </div>
          )}

          {/* Input Method Tabs: Photo/PDF vs Paste Text */}
          {!hasResult && !scanning && (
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
                {t('📷 Photo / PDF (IA)', '📷 صورة أو PDF (سكان IA)')}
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

          {/* Upload / Drop Zone (Photo & PDF Tab) */}
          {!hasResult && !scanning && inputTab === 'photo' && (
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
              <div className="w-14 h-14 rounded-full bg-[#141311] border border-[#C49A5C] flex items-center justify-center mx-auto text-[#C49A5C]">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-[#1C1B18] mt-4">
                {t(
                  'Scanner ultra-rapide : croquis 2D ou liste manuscrite d’atelier',
                  'مسح فائق السرعة: كروكي 2D أو لائحة مكتوبة باليد'
                )}
              </h3>
              <p className="text-xs text-[#6E6A61] max-w-xl mx-auto mt-1.5 leading-relaxed">
                {t(
                  'Comprend les croquis dessinés (Niche, Dressing, Placard) ET les notes rapides (ex: "70 70 60 58 — 6 pcs"), convertit cm → mm automatiquement et injecte directement dans le Débitage et la Calculatrice.',
                  'يفهم الكروكي المرسوم باليد والقوائم السريعة (مثال: "70 70 60 58 — 6 pcs")، يحوّل cm ← mm تلقائياً ويرسل مباشرة إلى التقطيع والحاسبة.'
                )}
              </p>

              <div className="mt-4 flex justify-center">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#DCD9D0] text-xs font-medium text-[#1C1B18] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoInject}
                    onChange={(e) => setAutoInject(e.target.checked)}
                    className="w-4 h-4 accent-[#C49A5C] rounded"
                  />
                  <span>
                    {t(
                      '⚡ Injection & calcul automatique immédiat dès lecture de la photo',
                      '⚡ إدراج وحساب تلقائي فوري بمجرد قراءة الصورة'
                    )}
                  </span>
                </label>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-lg transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  {t('Photo caméra téléphone', 'تصوير بالكاميرا')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] border border-[#DCD9D0] rounded-lg transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  {t('Importer Image ou PDF', 'استيراد صورة أو PDF')}
                </button>
              </div>
            </div>
          )}

          {/* Direct Paste Text Tab (Instant Offline Parsing) */}
          {!hasResult && !scanning && inputTab === 'text' && (
            <div className="bg-white border border-[#DCD9D0] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1C1B18]">
                    {'📋 لصق قائمة نصية / Coller texte brut (sans photo)'}
                  </h3>
                  <p className="text-xs text-[#6E6A61] mt-0.5">
                    {t(
                      'Collez une ligne par élément (ex : "10 x 80 x 33" ou "70 x 80 x 33"). Toute cote < 300 est convertie automatiquement de cm en mm.',
                      'ألصق سطراً لكل قطعة أو صندوق (مثال: "10 x 80 x 33" أو "70 x 80 x 33"). كل قياس أصغر من 300 يتحول تلقائياً من السنتيمتر إلى المليمتر.'
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPastedText(
                      '10 x 80 x 33\n4 x 70 x 56\nPorte 71.5 x 39.7 qte 6\n70 x 80 x 33 caisson'
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-[#9A6B32] bg-[#FCF9F3] hover:bg-[#F4EFE4] border border-[#C49A5C]/40 rounded-md"
                >
                  {t('Insérer exemple', 'إدراج مثال')}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-[#57534A]">
                  {t('Interprétation :', 'طريقة القراءة :')}
                </span>
                {(
                  [
                    ['auto', t('Auto (recommandé)', 'تلقائي ذكي')],
                    ['pieces', t('Pièces directes (Qté × L × l)', 'قطع مباشرة (الكمية × الطول × العرض)')],
                    ['structures', t('Caissons / Ouvrages (H × L × P → Pièces)', 'صناديق كاملة (الارتفاع × الطول × العمق)')],
                  ] as [TextParseMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTextParseMode(m)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                      textParseMode === m
                        ? 'bg-[#141311] text-[#C49A5C] border-[#141311]'
                        : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <textarea
                rows={7}
                dir="ltr"
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={'10 x 80 x 33\n70 x 80 x 33\nPorte 71.5 x 39.7 qte 4\n200 x 200 x 30 niche'}
                className="w-full p-3.5 text-sm font-mono bg-[#FAF9F6] border border-[#DCD9D0] rounded-lg focus:outline-none focus:border-[#9A6B32]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-[#6E6A61]">
                  {t(
                    '100% instantané & hors ligne : ex "10 x 80 x 33" → 10 pcs de 800 × 330 mm.',
                    'فوري 100% وبدون إنترنت: مثال "10 x 80 x 33" ← 10 قطع بمقاس 800 × 330 مم.'
                  )}
                </span>
                <button
                  type="button"
                  disabled={!pastedText.trim()}
                  onClick={() => handleGenerateFromText()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-40 rounded-lg transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  {t('Générer les pièces instantanément', 'توليد القطع فوراً')}
                </button>
              </div>
            </div>
          )}

          {/* Scanning Spinner */}
          {scanning && (
            <div className="bg-white border border-[#E5E3DD] rounded-xl p-8 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#C49A5C] mx-auto" />
              <div className="text-sm font-semibold text-[#1C1B18]">
                {t(
                  'Analyse IA ultra-rapide en cours...',
                  'جاري التحليل السريع بالذكاء الاصطناعي...'
                )}
              </div>
              <p className="text-xs text-[#6E6A61]">
                {t(
                  'Lecture des croquis 2D, listes manuscrites (cm → mm) et règles atelier',
                  'قراءة الكروكي 2D، القوائم المكتوبة باليد (cm ← mm) وقواعد الورشة'
                )}
                {compressedInfo ? (
                  <span className="ms-2 font-mono text-[#9A6B32]" dir="ltr">
                    · {compressedInfo}
                  </span>
                ) : null}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleCancelScan}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#57534A] hover:text-[#1C1B18] bg-[#F4F2EC] border border-[#DCD9D0] rounded-md"
                >
                  {t('Annuler', 'إلغاء')}
                </button>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-medium flex-1 min-w-[220px]">{error}</span>
              <div className="flex flex-wrap items-center gap-2">
                {lastFileRef.current && (
                  <button
                    type="button"
                    onClick={handleRetryLastFile}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {'Réessayer / إعادة المحاولة'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-1.5 font-medium bg-white border border-[#FCA5A5] rounded-md"
                >
                  {t('Reprendre photo', 'إعادة التصوير')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 font-medium bg-white border border-[#FCA5A5] rounded-md"
                >
                  {t('Autre fichier', 'ملف آخر')}
                </button>
              </div>
            </div>
          )}

          {/* Editable Preview Before Validation */}
          {hasResult && !scanning && (
            <div className="space-y-5">
              {/* Top Preview & Summary Bar */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-4 bg-white border border-[#E5E3DD] rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1C1B18]">
                      {t('Document analysé', 'الوثيقة المحلّلة')}
                    </span>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#9A6B32] hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t('Nouveau scan', 'مسح جديد')}
                    </button>
                  </div>

                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={t('Croquis scanné', 'الكروكي الممسوح')}
                      className="w-full max-h-64 object-contain rounded-lg border border-[#EFECE5] bg-[#141311]"
                    />
                  ) : textGenerated ? (
                    <div className="space-y-2.5">
                      <pre
                        dir="ltr"
                        className="p-3 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6] text-[11px] font-mono text-[#1C1B18] max-h-48 overflow-y-auto whitespace-pre-wrap"
                      >
                        {pastedText}
                      </pre>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['auto', t('Auto', 'تلقائي')],
                            ['pieces', t('Pièces', 'قطع')],
                            ['structures', t('Caissons', 'صناديق')],
                          ] as [TextParseMode, string][]
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleGenerateFromText(m)}
                            className={`px-2 py-1 text-[11px] font-medium rounded border ${
                              textParseMode === m
                                ? 'bg-[#141311] text-[#C49A5C] border-[#141311]'
                                : 'bg-white text-[#57534A] border-[#DCD9D0]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6] text-center space-y-1.5">
                      <FileText className="w-8 h-8 text-[#9A6B32] mx-auto" />
                      <div className="text-xs font-medium text-[#1C1B18] break-all">
                        {pdfFileName}
                      </div>
                      <div className="text-[11px] text-[#6E6A61]">PDF</div>
                    </div>
                  )}

                  {summaryNote && (
                    <div className="flex items-start gap-2 text-xs text-[#57534A] bg-[#F4F2EC] p-2.5 rounded-lg">
                      <Sparkles className="w-3.5 h-3.5 text-[#9A6B32] shrink-0 mt-0.5" />
                      <span>{summaryNote}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-[#141311] text-[#C49A5C] font-medium">
                      {detectedMode === 'cutting_list'
                        ? t('Liste rapide / Découpe', 'لائحة سريعة / تقطيع')
                        : t('Croquis d’ouvrage', 'كروكي تصميم')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#EFECE5] text-[#1C1B18] font-medium">
                      {t(
                        WORK_TYPE_RULES[detectedWorkType].labelFr,
                        WORK_TYPE_RULES[detectedWorkType].labelAr
                      )}
                    </span>
                    {scanElapsedSec !== null && (
                      <span className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] font-mono font-semibold" dir="ltr">
                        ⚡ {scanElapsedSec}s
                      </span>
                    )}
                  </div>

                  {autoInjected && (
                    <div className="bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-lg px-3 py-2 text-[11px] font-medium leading-snug">
                      {t(
                        '✅ Injecté et calculé automatiquement dans le Débitage et la Calculatrice. Toute correction ici se met à jour en direct.',
                        '✅ تم الإدراج والحساب تلقائياً في التقطيع والحاسبة. أي تعديل هنا يتحدّث مباشرة.'
                      )}
                    </div>
                  )}
                </div>

                {/* Live Estimation Strip + Controls */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="bg-[#141311] text-[#F5F3EE] rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border border-[#2A2823]">
                    <div>
                      <div className="text-[10px] text-[#A8A398]">
                        {t('Pièces générées', 'القطع المولّدة')}
                      </div>
                      <div className="text-base font-mono font-bold text-white mt-0.5" dir="ltr">
                        {previewSummary.totalPiecesCount} pcs
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#A8A398]">
                        {t('Surface (+chute)', 'المساحة (+الضياع)')}
                      </div>
                      <div className="text-base font-mono font-bold text-white mt-0.5" dir="ltr">
                        {formatNumber(previewSummary.totalGrossSurfaceM2, 2)} m²
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#C49A5C]">
                        {t(
                          `Panneaux (${settings.sheetLengthMm}×${settings.sheetWidthMm})`,
                          `الألواح (${settings.sheetLengthMm}×${settings.sheetWidthMm})`
                        )}
                      </div>
                      <div className="text-base font-mono font-bold text-[#C49A5C] mt-0.5" dir="ltr">
                        {previewSummary.totalSheetsCount} u ({formatNumber(previewSummary.groups.filter((g) => !g.isHdf).reduce((s, g) => s + g.exactSheetsCount, 0), 2)})
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#A8A398]">
                        {t('Chant PVC (1L)', 'البانضة شون (1L)')}
                      </div>
                      <div className="text-base font-mono font-bold text-white mt-0.5" dir="ltr">
                        {formatNumber(previewSummary.totalChantMl, 2)} ml
                      </div>
                      {hasPrices && (
                        <div className="text-[10px] font-mono text-[#E6C58D]" dir="ltr">
                          {formatMAD(previewSummary.totalMaterialCostMad)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Structures (Croquis) Editor & Live Decomposition Preview */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1C1B18] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#9A6B32]" />
                      {t(
                        `Aperçu modifiable avant validation (${structures.length} ouvrage(s))`,
                        `معاينة قابلة للتعديل قبل التأكيد (${structures.length})`
                      )}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#57534A]">
                        {t('Fond / Dos :', 'الداريير :')}
                      </span>
                      {(
                        [
                          ['hdf_5mm', '5mm'],
                          ['panneau_8mm', '8mm'],
                          ['panneau_18mm', `${settings.panelThicknessMm}mm`],
                          ['none', t('Sans fond', 'بدون')],
                        ] as [BackType, string][]
                      ).map(([bKey, bLabel]) => (
                        <button
                          key={bKey}
                          type="button"
                          onClick={() => applyPreviewBackTypeToAll(bKey)}
                          className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                            previewDefaultBackType === bKey
                              ? 'bg-[#141311] text-[#C49A5C] border-[#141311]'
                              : 'bg-white text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                          }`}
                        >
                          {bLabel}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={addEmptyStructure}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#DCD9D0] hover:bg-[#F4F2EC] rounded-md"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('Ajouter ouvrage', 'إضافة عنصر')}
                      </button>
                    </div>
                  </div>

                  {structures.map((s) => {
                    const pieces = computePiecesForDraft(s);
                    const isAngleL =
                      detectCaissonShapeAndWing2(
                        s.label,
                        WORK_TYPE_RULES[s.workType].defaultCategory,
                        s.widthMm
                      ).shape === 'angle_l';
                    return (
                      <div
                        key={s.id}
                        className="bg-white border border-[#DCD9D0] rounded-xl overflow-hidden"
                      >
                        <div className="p-3.5 bg-[#F8F7F4] border-b border-[#E5E3DD] space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <input
                              type="text"
                              value={s.label}
                              onChange={(e) =>
                                updateStructure(s.id, { label: e.target.value })
                              }
                              className="flex-1 min-w-[200px] px-2.5 py-1.5 text-sm font-semibold bg-white border border-[#DCD9D0] rounded-md"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setStructures((prev) =>
                                  prev.filter((item) => item.id !== s.id)
                                );
                                syncIfAutoInjected();
                              }}
                              className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                              aria-label={t('Supprimer', 'حذف')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs items-end">
                            <div className="col-span-2">
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Type d’ouvrage', 'نوع العمل')}
                              </label>
                              <select
                                value={s.workType}
                                onChange={(e) => {
                                  const wt = e.target.value as WorkType;
                                  const r = WORK_TYPE_RULES[wt];
                                  updateStructure(s.id, {
                                    workType: wt,
                                    topStyle: r.defaultTopStyle,
                                    withoutBack: r.defaultWithoutBack,
                                  });
                                }}
                                className="w-full px-2 py-1.5 bg-white border border-[#DCD9D0] rounded"
                              >
                                {(Object.keys(WORK_TYPE_RULES) as WorkType[]).map(
                                  (wt) => (
                                    <option key={wt} value={wt}>
                                      {WORK_TYPE_RULES[wt].labelFr} /{' '}
                                      {WORK_TYPE_RULES[wt].labelAr}
                                    </option>
                                  )
                                )}
                              </select>
                            </div>

                            <div className="col-span-2">
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Matériau', 'المادة')}
                              </label>
                              <select
                                value={s.materialId}
                                onChange={(e) =>
                                  updateStructure(s.id, { materialId: e.target.value })
                                }
                                className="w-full px-2 py-1.5 bg-white border border-[#DCD9D0] rounded"
                              >
                                {tariffs.materials.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                H (mm)
                              </label>
                              <NumericInput
                                min={50}
                                minOnBlur={50}
                                fallbackOnBlur={2000}
                                value={s.heightMm}
                                onChange={(val) =>
                                  updateStructure(s.id, { heightMm: val })
                                }
                                className="w-full px-2 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                L (mm)
                              </label>
                              <NumericInput
                                min={50}
                                minOnBlur={50}
                                fallbackOnBlur={2000}
                                value={s.widthMm}
                                onChange={(val) =>
                                  updateStructure(s.id, { widthMm: val })
                                }
                                className="w-full px-2 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                P (mm)
                              </label>
                              <NumericInput
                                min={50}
                                minOnBlur={50}
                                fallbackOnBlur={300}
                                value={s.depthMm}
                                onChange={(val) =>
                                  updateStructure(s.id, { depthMm: val })
                                }
                                className="w-full px-2 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Qté', 'الكمية')}
                              </label>
                              <NumericInput
                                min={1}
                                minOnBlur={1}
                                fallbackOnBlur={1}
                                value={s.quantity}
                                onChange={(val) =>
                                  updateStructure(s.id, { quantity: val })
                                }
                                className="w-full px-2 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs items-end">
                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Montants int.', 'الفواصل')}
                              </label>
                              <NumericInput
                                min={0}
                                minOnBlur={0}
                                fallbackOnBlur={0}
                                value={s.dividerCount}
                                onChange={(val) =>
                                  updateStructure(s.id, { dividerCount: val })
                                }
                                className="w-full px-2 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Étagères', 'الرفوف')}
                              </label>
                              <NumericInput
                                min={0}
                                minOnBlur={0}
                                fallbackOnBlur={0}
                                value={s.shelfCount}
                                onChange={(val) =>
                                  updateStructure(s.id, { shelfCount: val })
                                }
                                className="w-full px-2 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Mode / Haut', 'النوع / السقف')}
                              </label>
                              <select
                                value={isAngleL ? 'plafond' : s.topStyle}
                                disabled={isAngleL}
                                onChange={(e) => {
                                  const nextTop = e.target.value as 'plafond' | 'traverses';
                                  const nextShelves =
                                    nextTop === 'plafond' && s.shelfCount === 0
                                      ? getDefaultShelfCountByHeight(s.heightMm, {
                                          category: WORK_TYPE_RULES[s.workType].defaultCategory,
                                          label: s.label,
                                        })
                                      : nextTop === 'traverses'
                                        ? 0
                                        : s.shelfCount;
                                  updateStructure(s.id, {
                                    topStyle: nextTop,
                                    shelfCount: nextShelves,
                                  });
                                }}
                                className="w-full px-2 py-1.5 bg-white border border-[#DCD9D0] rounded disabled:opacity-70"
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
                            </div>

                            <div>
                              <label className="block text-[10px] text-[#57534A] mb-1">
                                {t('Fond arrière', 'الداريير')}
                              </label>
                              <select
                                value={s.withoutBack ? 'none' : s.backType}
                                onChange={(e) => {
                                  const bt = e.target.value as BackType;
                                  updateStructure(s.id, {
                                    backType: bt,
                                    withoutBack: bt === 'none',
                                  });
                                }}
                                className="w-full px-2 py-1.5 bg-white border border-[#DCD9D0] rounded"
                              >
                                <option value="hdf_5mm">HDF 5mm (-5mm)</option>
                                <option value="panneau_8mm">Panneau 8mm</option>
                                <option value="panneau_18mm">
                                  Panneau {settings.panelThicknessMm}mm (-{settings.panelThicknessMm}mm)
                                </option>
                                <option value="none">Sans fond</option>
                              </select>
                            </div>

                            <label className="inline-flex items-center gap-1.5 pb-1.5 cursor-pointer text-[11px] font-medium text-[#1C1B18]">
                              <input
                                type="checkbox"
                                checked={s.hasSlidingDoors}
                                onChange={(e) =>
                                  updateStructure(s.id, {
                                    hasSlidingDoors: e.target.checked,
                                  })
                                }
                                className="w-4 h-4 accent-[#C49A5C] rounded"
                              />
                              <span>{'Coulissant (-100mm)'}</span>
                            </label>

                            <div className="flex items-center gap-1 pb-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateStructure(s.id, {
                                    heightMm: Math.min(4500, Math.round(s.heightMm * 10)),
                                    widthMm: Math.min(4500, Math.round(s.widthMm * 10)),
                                    depthMm: Math.min(1500, Math.round(s.depthMm * 10)),
                                  })
                                }
                                className="px-2 py-1 text-[10px] font-mono font-semibold bg-white border border-[#DCD9D0] hover:border-[#9A6B32] rounded"
                                title="Convertir cm → mm (×10)"
                              >
                                ×10 mm
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateStructure(s.id, {
                                    heightMm: Math.max(50, Math.round(s.heightMm / 10)),
                                    widthMm: Math.max(50, Math.round(s.widthMm / 10)),
                                    depthMm: Math.max(50, Math.round(s.depthMm / 10)),
                                  })
                                }
                                className="px-2 py-1 text-[10px] font-mono font-semibold bg-white border border-[#DCD9D0] hover:border-[#9A6B32] rounded"
                                title="Diviser par 10"
                              >
                                ÷10
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Live editable pieces table for this structure */}
                        <div className="overflow-x-auto">
                          <table className="w-full text-start border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-[#E5E3DD] bg-[#FAF9F6] text-[10px] font-semibold uppercase text-[#57534A]">
                                <th className="py-2 px-3 text-start">
                                  {t('Pièce (E=' + settings.panelThicknessMm + 'mm)', 'القطعة')}
                                </th>
                                <th className="py-2 px-2 text-end">L (mm)</th>
                                <th className="py-2 px-2 text-end">l (mm)</th>
                                <th className="py-2 px-2 text-end">{t('Qté', 'الكمية')}</th>
                                <th className="py-2 px-2 text-end">
                                  {t('Chant PVC', 'الشريط')}
                                </th>
                                <th className="py-2 px-2 w-8" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EFECE5]">
                              {pieces.map((p) => (
                                <tr key={p.id}>
                                  <td className="py-1.5 px-3 font-medium text-[#1C1B18]">
                                    {p.partName}
                                  </td>
                                  <td className="py-1.5 px-2 text-end w-20">
                                    <NumericInput
                                      min={10}
                                      minOnBlur={10}
                                      fallbackOnBlur={100}
                                      value={p.lengthMm}
                                      onChange={(val) =>
                                        mutateStructurePieces(s, (list) =>
                                          list.map((it) =>
                                            it.id === p.id ? { ...it, lengthMm: val } : it
                                          )
                                        )
                                      }
                                      className="w-18 px-1.5 py-1 text-end font-mono bg-white border border-[#DCD9D0] rounded"
                                    />
                                  </td>
                                  <td className="py-1.5 px-2 text-end w-20">
                                    <NumericInput
                                      min={10}
                                      minOnBlur={10}
                                      fallbackOnBlur={100}
                                      value={p.widthMm}
                                      onChange={(val) =>
                                        mutateStructurePieces(s, (list) =>
                                          list.map((it) =>
                                            it.id === p.id ? { ...it, widthMm: val } : it
                                          )
                                        )
                                      }
                                      className="w-18 px-1.5 py-1 text-end font-mono bg-white border border-[#DCD9D0] rounded"
                                    />
                                  </td>
                                  <td className="py-1.5 px-2 text-end w-16">
                                    <NumericInput
                                      min={1}
                                      minOnBlur={1}
                                      fallbackOnBlur={1}
                                      value={p.quantity}
                                      onChange={(val) =>
                                        mutateStructurePieces(s, (list) =>
                                          list.map((it) =>
                                            it.id === p.id ? { ...it, quantity: val } : it
                                          )
                                        )
                                      }
                                      className="w-14 px-1.5 py-1 text-end font-mono bg-white border border-[#DCD9D0] rounded"
                                    />
                                  </td>
                                  <td
                                    className="py-1.5 px-2 text-end font-mono text-[#57534A]"
                                    dir="ltr"
                                  >
                                    {formatNumber(getPieceChantMl(p), 2)} ml
                                  </td>
                                  <td className="py-1.5 px-2 text-end">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        mutateStructurePieces(s, (list) =>
                                          list.filter((it) => it.id !== p.id)
                                        )
                                      }
                                      className="p-1 text-[#78746B] hover:text-[#DC2626]"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}

                  {/* Direct Pieces from a scanned Cutting List */}
                  {directPieces.length > 0 && (
                    <div className="bg-white border border-[#DCD9D0] rounded-xl overflow-hidden">
                      <div className="px-3.5 py-2.5 bg-[#F4F2EC] border-b border-[#E5E3DD] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#1C1B18]">
                        <span>
                          {t(
                            `Pièces issues de la liste rapide (${directPieces.length})`,
                            `قطع مستخرجة من ورقة التقطيع (${directPieces.length})`
                          )}
                        </span>
                        <div className="flex items-center gap-1.5 font-normal">
                          <button
                            type="button"
                            onClick={() => {
                              setDirectPieces((prev) => {
                                const next = prev.map((it) => ({
                                  ...it,
                                  lengthMm: Math.min(4500, Math.round(it.lengthMm * 10)),
                                  widthMm: Math.min(4500, Math.round(it.widthMm * 10)),
                                }));
                                syncIfAutoInjected(structures, next);
                                return next;
                              });
                            }}
                            className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-white border border-[#DCD9D0] hover:border-[#9A6B32] rounded"
                          >
                            ×10 cm→mm
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDirectPieces((prev) => {
                                const next = prev.map((it) => ({
                                  ...it,
                                  lengthMm: Math.max(20, Math.round(it.lengthMm / 10)),
                                  widthMm: Math.max(20, Math.round(it.widthMm / 10)),
                                }));
                                syncIfAutoInjected(structures, next);
                                return next;
                              });
                            }}
                            className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-white border border-[#DCD9D0] hover:border-[#9A6B32] rounded"
                          >
                            ÷10
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-start border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-[#E5E3DD] bg-[#FAF9F6] text-[10px] font-semibold uppercase text-[#57534A]">
                              <th className="py-2 px-3 text-start">{t('Pièce', 'القطعة')}</th>
                              <th className="py-2 px-2 text-end">L (mm)</th>
                              <th className="py-2 px-2 text-end">l (mm)</th>
                              <th className="py-2 px-2 text-end">{t('Qté', 'الكمية')}</th>
                              <th className="py-2 px-2 text-end">Chant</th>
                              <th className="py-2 px-2 w-8" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFECE5]">
                            {directPieces.map((p) => (
                              <tr key={p.id}>
                                <td className="py-1.5 px-3">
                                  <input
                                    type="text"
                                    value={p.partName}
                                    onChange={(e) =>
                                      setDirectPieces((prev) => {
                                        const next = prev.map((it) =>
                                          it.id === p.id
                                            ? { ...it, partName: e.target.value }
                                            : it
                                        );
                                        syncIfAutoInjected(structures, next);
                                        return next;
                                      })
                                    }
                                    className="w-full px-2 py-1 bg-white border border-[#DCD9D0] rounded"
                                  />
                                </td>
                                <td className="py-1.5 px-2 text-end w-20">
                                  <NumericInput
                                    min={10}
                                    minOnBlur={10}
                                    fallbackOnBlur={100}
                                    value={p.lengthMm}
                                    onChange={(val) =>
                                      setDirectPieces((prev) => {
                                        const next = prev.map((it) =>
                                          it.id === p.id ? { ...it, lengthMm: val } : it
                                        );
                                        syncIfAutoInjected(structures, next);
                                        return next;
                                      })
                                    }
                                    className="w-18 px-1.5 py-1 text-end font-mono bg-white border border-[#DCD9D0] rounded"
                                  />
                                </td>
                                <td className="py-1.5 px-2 text-end w-20">
                                  <NumericInput
                                    min={10}
                                    minOnBlur={10}
                                    fallbackOnBlur={100}
                                    value={p.widthMm}
                                    onChange={(val) =>
                                      setDirectPieces((prev) => {
                                        const next = prev.map((it) =>
                                          it.id === p.id ? { ...it, widthMm: val } : it
                                        );
                                        syncIfAutoInjected(structures, next);
                                        return next;
                                      })
                                    }
                                    className="w-18 px-1.5 py-1 text-end font-mono bg-white border border-[#DCD9D0] rounded"
                                  />
                                </td>
                                <td className="py-1.5 px-2 text-end w-16">
                                  <NumericInput
                                    min={1}
                                    minOnBlur={1}
                                    fallbackOnBlur={1}
                                    value={p.quantity}
                                    onChange={(val) =>
                                      setDirectPieces((prev) => {
                                        const next = prev.map((it) =>
                                          it.id === p.id ? { ...it, quantity: val } : it
                                        );
                                        syncIfAutoInjected(structures, next);
                                        return next;
                                      })
                                    }
                                    className="w-14 px-1.5 py-1 text-end font-mono bg-white border border-[#DCD9D0] rounded"
                                  />
                                </td>
                                <td
                                  className="py-1.5 px-2 text-end font-mono text-[#57534A]"
                                  dir="ltr"
                                >
                                  {formatNumber(getPieceChantMl(p), 2)} ml
                                </td>
                                <td className="py-1.5 px-2 text-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDirectPieces((prev) => {
                                        const next = prev.filter((it) => it.id !== p.id);
                                        syncIfAutoInjected(structures, next);
                                        return next;
                                      })
                                    }
                                    className="p-1 text-[#78746B] hover:text-[#DC2626]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#E5E3DD] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-[#57534A]">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="w-4 h-4 accent-[#C49A5C] rounded"
            />
            {t(
              'Remplacer les caissons actuels du devis',
              'تعويض الصناديق الحالية في الدوفي'
            )}
          </label>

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
              disabled={
                scanning || (structures.length === 0 && directPieces.length === 0)
              }
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-40 rounded-md transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {autoInjected
                ? t(
                    '✅ Déjà injecté · Appliquer & Voir Calculs',
                    '✅ تم الإدراج · تأكيد وعرض الحسابات'
                  )
                : t(
                    'Valider & Importer dans Débitage + Calculateur',
                    'تأكيد وإدراج في التقطيع والحاسبة'
                  )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
