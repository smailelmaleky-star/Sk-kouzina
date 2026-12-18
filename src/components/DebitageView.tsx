import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Camera,
  Check,
  CheckSquare,
  Download,
  LayoutGrid,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scissors,
  Square,
  Trash2,
} from 'lucide-react';
import { createDefaultDebitageState } from '../data/defaults';
import {
  BackMountMode,
  BackType,
  CaissonCategory,
  CaissonLine,
  CaissonShape,
  DebitageCaissonOverride,
  DebitageDoorOverride,
  DebitagePiece,
  DebitageSheetSettings,
  DevisDocument,
  DoorSheetMode,
  TariffCatalog,
  WorkType,
} from '../types/devis';
import { formatMAD, formatNumber } from '../utils/calculations';
import {
  HDF_BACK_MATERIAL,
  PANNEAU_8_BACK_MATERIAL,
  WORK_TYPE_RULES,
  applyConfiguratorEditToDevis,
  applySketchImportToDevis,
  buildCaissonDebitageCards,
  buildCuttingLayouts,
  buildDebitageCsv,
  buildDoorDebitageCards,
  computeBackDeductionMm,
  computeDebitageSummary,
  findHighGlossMaterial,
  formatChantCode,
  getDefaultBackMountMode,
  getPieceChantMl,
  getPieceSurfaceM2,
  inferWorkTypeFromDevis,
  resolveDoorMaterialForDebitage,
  setWorkTypeOnDevis,
} from '../utils/debitage';
import { useLanguage } from '../utils/i18n';
import {
  buildWhatsAppHref,
  buildWorkshopCuttingWhatsAppMessage,
} from '../utils/whatsapp';
import { NumericInput } from './NumericInput';
import { SketchScannerModal } from './SketchScannerModal';
import {
  Configurator2DModal,
  Configurator2DPayload,
  ConfiguratorEditTarget,
} from './Configurator2DModal';
import { SignatureAccentBar, SignatureColorDot } from './SignatureAccent';

interface DebitageViewProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  isAdmin?: boolean;
  subscriberAccentColor?: string;
  subscriberLabel?: string;
  onVerifyBeforeSensitiveAction?: () => Promise<boolean>;
  onUpdate: React.Dispatch<React.SetStateAction<DevisDocument>>;
}

const SHEET_PRESETS = [
  { label: '2800 × 1220 mm', lengthMm: 2800, widthMm: 1220 },
  { label: '2800 × 2100 mm', lengthMm: 2800, widthMm: 2100 },
  { label: '2440 × 1220 mm', lengthMm: 2440, widthMm: 1220 },
] as const;

export const DebitageView: React.FC<DebitageViewProps> = ({
  devis,
  tariffs,
  isAdmin = true,
  subscriberAccentColor,
  subscriberLabel,
  onVerifyBeforeSensitiveAction,
  onUpdate,
}) => {
  const { lang, t } = useLanguage();
  const [showAddForm, setShowAddForm] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState(false);
  const [sketchScannerOpen, setSketchScannerOpen] = useState(false);
  const [configuratorOpen, setConfiguratorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ConfiguratorEditTarget | null>(null);

  const debitageState = devis.debitage ?? createDefaultDebitageState();
  const workType: WorkType = debitageState.workType ?? inferWorkTypeFromDevis(devis);
  const workRules = WORK_TYPE_RULES[workType];
  const settings = debitageState.settings;
  const caissonOverrides = debitageState.caissonOverrides ?? {};
  const doorOverrides = debitageState.doorOverrides ?? {};

  const panelPriceMad = isAdmin ? Math.max(0, settings.panelPriceMad ?? 0) : 0;
  const chantPricePerMlMad = isAdmin ? Math.max(0, settings.chantPricePerMlMad ?? 0) : 0;
  const hasMaterialPrices = isAdmin && (panelPriceMad > 0 || chantPricePerMlMad > 0);

  // Always derive cards live from devis.caissons & devis.doors
  const caissonCards = useMemo(
    () => buildCaissonDebitageCards(devis, tariffs, settings, caissonOverrides),
    [devis, tariffs, settings, caissonOverrides]
  );

  const doorCards = useMemo(
    () => buildDoorDebitageCards(devis, tariffs, settings, doorOverrides),
    [devis, tariffs, settings, doorOverrides]
  );

  const manualPieces = useMemo(
    () => (debitageState.pieces ?? []).filter((p) => p.sourceType === 'manual'),
    [debitageState.pieces]
  );

  // Only included caissons + included doors + manual pieces count toward totals, CSV, PDF & cutting diagram
  const includedPieces = useMemo(() => {
    const list: DebitagePiece[] = [];
    for (const card of caissonCards) {
      if (card.included) {
        list.push(...card.pieces);
      }
    }
    for (const dCard of doorCards) {
      if (dCard.included) {
        list.push(dCard.piece);
      }
    }
    list.push(...manualPieces);
    return list;
  }, [caissonCards, doorCards, manualPieces]);

  const summary = useMemo(
    () => computeDebitageSummary(includedPieces, settings),
    [includedPieces, settings]
  );

  const cuttingLayouts = useMemo(
    () => buildCuttingLayouts(summary.groups, settings),
    [summary.groups, settings]
  );

  const workshopWaHref = useMemo(
    () =>
      buildWhatsAppHref(
        buildWorkshopCuttingWhatsAppMessage(devis, summary, settings)
      ),
    [devis, summary, settings]
  );

  const includedCaissonsCount = useMemo(
    () => caissonCards.filter((c) => c.included).length,
    [caissonCards]
  );

  const hasOverrides =
    Object.keys(caissonOverrides).length > 0 ||
    Object.keys(doorOverrides).length > 0;

  const materialOptions = useMemo(() => {
    const names = new Set<string>();
    for (const m of tariffs.materials) {
      names.add(m.label);
    }
    names.add(HDF_BACK_MATERIAL);
    names.add(PANNEAU_8_BACK_MATERIAL);
    for (const p of includedPieces) {
      if (p.materialName.trim()) names.add(p.materialName.trim());
    }
    return Array.from(names);
  }, [tariffs.materials, includedPieces]);

  const [newPiece, setNewPiece] = useState<{
    materialName: string;
    sourceLabel: string;
    partName: string;
    lengthMm: number;
    widthMm: number;
    quantity: number;
    chantLong: 0 | 1 | 2;
    chantLarge: 0 | 1 | 2;
    note: string;
  }>(() => ({
    materialName:
      tariffs.materials[0]?.label ?? 'Latté Mélaminé Blanc 18mm (SK KOUZINA)',
    sourceLabel: 'Ajout manuel atelier',
    partName: 'Fileur / Joue de finition',
    lengthMm: 700,
    widthMm: 100,
    quantity: 1,
    chantLong: 1,
    chantLarge: 0,
    note: '',
  }));

  const updateSettings = (patch: Partial<DebitageSheetSettings>) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      return {
        ...prev,
        debitage: {
          ...current,
          settings: {
            ...current.settings,
            ...patch,
          },
        },
      };
    });
  };

  const updateCaissonOverride = (
    caissonId: string,
    patch: Partial<DebitageCaissonOverride>,
    clearCustomPieces = false
  ) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const prevMap = current.caissonOverrides ?? {};
      const existing: DebitageCaissonOverride = prevMap[caissonId] ?? {
        included: true,
      };
      const nextEntry: DebitageCaissonOverride = {
        ...existing,
        ...patch,
      };
      if (clearCustomPieces) {
        delete nextEntry.customPieces;
      }
      return {
        ...prev,
        debitage: {
          ...current,
          caissonOverrides: {
            ...prevMap,
            [caissonId]: nextEntry,
          },
        },
      };
    });
  };

  const toggleAllCaissons = (included: boolean) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const prevMap = current.caissonOverrides ?? {};
      const nextMap: Record<string, DebitageCaissonOverride> = { ...prevMap };
      for (const c of prev.caissons) {
        nextMap[c.id] = {
          ...(prevMap[c.id] ?? { included: true }),
          included,
        };
      }
      return {
        ...prev,
        debitage: {
          ...current,
          caissonOverrides: nextMap,
        },
      };
    });
  };

  const mutateCaissonPieces = (
    caissonId: string,
    basePieces: DebitagePiece[],
    updater: (pieces: DebitagePiece[]) => DebitagePiece[]
  ) => {
    const nextPieces = updater(basePieces);
    updateCaissonOverride(caissonId, { customPieces: nextPieces });
  };

  const updateDoorOverride = (
    doorId: string,
    patch: Partial<DebitageDoorOverride>
  ) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const prevMap = current.doorOverrides ?? {};
      const existing: DebitageDoorOverride = prevMap[doorId] ?? {
        included: true,
      };
      return {
        ...prev,
        debitage: {
          ...current,
          doorOverrides: {
            ...prevMap,
            [doorId]: {
              ...existing,
              ...patch,
            },
          },
        },
      };
    });
  };

  const handleSetDoorSheetMode = (doorId: string, mode: DoorSheetMode) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const prevMap = current.doorOverrides ?? {};
      const existing: DebitageDoorOverride = prevMap[doorId] ?? {
        included: true,
      };
      const hg = findHighGlossMaterial(tariffs);
      const nextDoors = prev.doors.map((d) => {
        if (d.id !== doorId) return d;
        const resolved = resolveDoorMaterialForDebitage(
          { ...d, doorSheetMode: mode },
          { ...existing, doorSheetMode: mode },
          prev,
          tariffs
        );
        return {
          ...d,
          doorSheetMode: mode,
          materialId: mode === 'high_gloss' ? hg.id : resolved.materialId,
        };
      });
      return {
        ...prev,
        doors: nextDoors,
        debitage: {
          ...current,
          doorOverrides: {
            ...prevMap,
            [doorId]: {
              ...existing,
              doorSheetMode: mode,
            },
          },
        },
      };
    });
  };

  const handleSetAllDoorsSheetMode = (mode: DoorSheetMode) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const prevMap = current.doorOverrides ?? {};
      const nextMap: Record<string, DebitageDoorOverride> = { ...prevMap };
      const hg = findHighGlossMaterial(tariffs);
      const nextDoors = prev.doors.map((d) => {
        const existing: DebitageDoorOverride = prevMap[d.id] ?? {
          included: true,
        };
        nextMap[d.id] = {
          ...existing,
          doorSheetMode: mode,
        };
        const resolved = resolveDoorMaterialForDebitage(
          { ...d, doorSheetMode: mode },
          { ...existing, doorSheetMode: mode },
          prev,
          tariffs
        );
        return {
          ...d,
          doorSheetMode: mode,
          materialId: mode === 'high_gloss' ? hg.id : resolved.materialId,
        };
      });
      return {
        ...prev,
        doors: nextDoors,
        debitage: {
          ...current,
          defaultDoorSheetMode: mode,
          doorOverrides: nextMap,
        },
      };
    });
  };

  const handleSelectWorkType = (nextType: WorkType) => {
    onUpdate((prev) =>
      setWorkTypeOnDevis(prev, nextType, {
        adaptDoorsForWorkType: true,
        syncProjectType: true,
      })
    );
  };

  const handleSetAllBackType = (backType: BackType) => {
    const defaultMount = getDefaultBackMountMode(backType);
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const prevMap = current.caissonOverrides ?? {};
      const nextMap: Record<string, DebitageCaissonOverride> = { ...prevMap };
      const nextCaissons = prev.caissons.map((c) => ({
        ...c,
        backType,
        backMount: defaultMount,
        withoutBack: backType === 'none',
      }));
      for (const c of prev.caissons) {
        const nextEntry: DebitageCaissonOverride = {
          ...(prevMap[c.id] ?? { included: true }),
          backType,
          backMount: defaultMount,
          withoutBack: backType === 'none',
        };
        delete nextEntry.customPieces;
        nextMap[c.id] = nextEntry;
      }
      return {
        ...prev,
        caissons: nextCaissons,
        debitage: {
          ...current,
          defaultBackType: backType,
          caissonOverrides: nextMap,
        },
      };
    });
  };

  const handleImportFromSketch = (payload: Parameters<typeof applySketchImportToDevis>[1]) => {
    onUpdate((prev) => applySketchImportToDevis(prev, payload));
  };

  const handleSendFromConfigurator2D = (payload: Configurator2DPayload) => {
    if (payload.editingCaissonId) {
      onUpdate((prev) =>
        applyConfiguratorEditToDevis(prev, {
          editingCaissonId: payload.editingCaissonId!,
          workType: payload.workType,
          caissons: payload.caissons,
          overrides: payload.overrides,
          doors: payload.doors,
          doorOverrides: payload.doorOverrides,
          blauerLines: payload.blauerLines,
          verinQtyDelta: payload.verinQtyDelta,
        })
      );
      setEditingItem(null);
      return;
    }
    onUpdate((prev) =>
      applySketchImportToDevis(prev, {
        workType: payload.workType,
        caissons: payload.caissons,
        overrides: payload.overrides,
        manualPieces: [],
        doors: payload.doors,
        doorOverrides: payload.doorOverrides,
        blauerLines: payload.blauerLines,
        verinQtyDelta: payload.verinQtyDelta,
        replaceExisting: false,
      })
    );
  };

  const handleOpenEdit3D = (caisson: CaissonLine) => {
    setEditingItem({
      caisson,
      override: caissonOverrides[caisson.id],
      workType,
    });
    setConfiguratorOpen(true);
  };

  const handleSyncFromDevis = () => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const keptManual = (current.pieces ?? []).filter(
        (p) => p.sourceType === 'manual'
      );
      return {
        ...prev,
        debitage: {
          ...current,
          customized: false,
          pieces: keptManual,
          caissonOverrides: {},
          doorOverrides: {},
        },
      };
    });
    setSyncFeedback(true);
    window.setTimeout(() => setSyncFeedback(false), 1800);
  };

  const handleAddManualPiece = (e: React.FormEvent) => {
    e.preventDefault();
    const created: DebitagePiece = {
      id: `deb_man_${Date.now()}`,
      sourceType: 'manual',
      sourceLabel: newPiece.sourceLabel.trim() || 'Ajout manuel atelier',
      partName: newPiece.partName.trim() || 'Pièce sur mesure',
      materialName:
        newPiece.materialName.trim() || materialOptions[0] || 'Panneau 18mm',
      lengthMm: Math.max(10, Math.round(newPiece.lengthMm || 0)),
      widthMm: Math.max(10, Math.round(newPiece.widthMm || 0)),
      quantity: Math.max(1, Math.round(newPiece.quantity || 1)),
      chantLong: newPiece.chantLong,
      chantLarge: newPiece.chantLarge,
      note: newPiece.note.trim() || undefined,
    };
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const keptManual = (current.pieces ?? []).filter(
        (p) => p.sourceType === 'manual'
      );
      return {
        ...prev,
        debitage: {
          ...current,
          pieces: [...keptManual, created],
        },
      };
    });
    setShowAddForm(false);
  };

  const handleUpdateManualPiece = (
    id: string,
    patch: Partial<DebitagePiece>
  ) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const keptManual = (current.pieces ?? []).filter(
        (p) => p.sourceType === 'manual'
      );
      return {
        ...prev,
        debitage: {
          ...current,
          pieces: keptManual.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        },
      };
    });
  };

  const handleDeleteManualPiece = (id: string) => {
    onUpdate((prev) => {
      const current = prev.debitage ?? createDefaultDebitageState();
      const keptManual = (current.pieces ?? []).filter(
        (p) => p.sourceType === 'manual' && p.id !== id
      );
      return {
        ...prev,
        debitage: {
          ...current,
          pieces: keptManual,
        },
      };
    });
  };

  const handleExportCsv = async () => {
    if (onVerifyBeforeSensitiveAction && !(await onVerifyBeforeSensitiveAction())) {
      return;
    }
    const csvSettings = isAdmin
      ? settings
      : { ...settings, panelPriceMad: 0, chantPricePerMlMad: 0 };
    const csv = buildDebitageCsv(devis, summary, csvSettings, tariffs.workshopName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const safeRef = (devis.client.reference || tariffs.workshopName || 'ATELIER').replace(
      /[^A-Za-z0-9_-]+/g,
      '_'
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `Debitage_${safeRef}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportPdfPrint = async () => {
    if (onVerifyBeforeSensitiveAction && !(await onVerifyBeforeSensitiveAction())) {
      return;
    }
    const prevTitle = document.title;
    const safeRef = (devis.client.reference || tariffs.workshopName || 'ATELIER').replace(
      /[^A-Za-z0-9_-]+/g,
      '_'
    );
    document.title = `Fiche_Debitage_${safeRef}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 800);
  };

  const getCategoryLabel = (cat: CaissonCategory): string => {
    if (cat === 'caissons_bas') return t('Caisson Bas', 'صندوق سفلي');
    if (cat === 'caissons_hauts') return t('Caisson Haut', 'صندوق علوي');
    if (cat === 'colonnes') return t('Colonne', 'عمود');
    if (cat === 'placard') return t('Placard', 'بلاكار');
    if (cat === 'niche') return t('Niche', 'نيش');
    return t('Dressing', 'دريسينغ');
  };

  const formattedDate = useMemo(() => {
    if (!devis.client.date) return '—';
    const d = new Date(devis.client.date);
    if (Number.isNaN(d.getTime())) return devis.client.date;
    return d.toLocaleDateString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-MA');
  }, [devis.client.date, lang]);

  return (
    <div className="space-y-6">
      {/* Screen-only Obsidian Workshop Header */}
      <section className="no-print bg-[#141311] text-[#F5F3EE] rounded-xl border border-[#2A2823] overflow-hidden">
        {subscriberAccentColor && (
          <SignatureAccentBar color={subscriberAccentColor} className="w-full h-1 block" />
        )}
        <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#C49A5C] font-medium">
              <Scissors className="w-3.5 h-3.5" />
              <span>
                {t(
                  'Usage interne atelier · Masqué du Devis Client et du Contrat',
                  'استعمال داخلي للورشة · غير ظاهر في الدوفي أو العقد'
                )}
              </span>
              {subscriberAccentColor && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-semibold rounded bg-[#1E1C18] border border-[#38352E] text-[#E8E4DA]">
                    <SignatureColorDot color={subscriberAccentColor} sizeClass="w-2 h-2" />
                    {subscriberLabel || t('Espace Abonné', 'فضاء المشترك')}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#E8E4DA]" dir="ltr">
                {devis.client.reference}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#E6C58D]" dir="ltr">
                {includedCaissonsCount}/{caissonCards.length}{' '}
                {t('caissons inclus', 'صناديق مفعّلة')}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              {t('Fiche de Débitage Atelier', 'ورقة التقطيع للورشة (Débitage)')}
            </h1>
            <p className="text-xs sm:text-sm text-[#B5B0A5] max-w-2xl">
              {t(
                'Consommation exacte par caisson (m² net/brut, fraction de panneau, Chant PVC 1L par défaut en façade avant, coût matière optionnel) et schéma de découpe 2D prêt pour export PDF.',
                'استهلاك دقيق لكل صندوق (المساحة الصافية ومع الضياع، جزء اللوح، الشريط اللاصق 1L افتراضياً للواجهة الأمامية، وتكلفة المادة الاختيارية) مع مخطط تقطيع 2D جاهز للتصدير PDF.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfiguratorOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141311] bg-[#D4AF37] hover:bg-[#E2BE48] rounded-md transition-colors whitespace-nowrap"
            >
              <Ruler className="w-3.5 h-3.5" />
              {'📐 مصمم المقاسات والرسم التلقائي / Configurateur 2D & 3D'}
            </button>

            <button
              type="button"
              onClick={() => setSketchScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141311] bg-[#E6C58D] hover:bg-[#F0D4A2] border border-[#C49A5C] rounded-md transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              {'📷 سكان كروكي أو ورقة تقطيع'}
            </button>

            <button
              type="button"
              onClick={handleSyncFromDevis}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#F5F3EE] bg-[#24221E] hover:bg-[#2F2D28] border border-[#C49A5C]/50 rounded-md transition-colors whitespace-nowrap"
            >
              {syncFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                  {t('Synchronisé', 'تم التحديث')}
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[#C49A5C]" />
                  {'تحديث من الدوفي / Synchroniser'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#E6C58D] bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('Ajouter pièce manuelle', 'إضافة قطعة يدوية')}
            </button>

            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F5F3EE] bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#C49A5C]" />
              {t('Exporter CSV / Excel', 'تصدير CSV / Excel')}
            </button>

            <a
              href={workshopWaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-md transition-colors whitespace-nowrap"
            >
              {'📲 إرسال التقطيع للورشة'}
            </a>

            <button
              type="button"
              onClick={() => void handleExportPdfPrint()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              {t('Exporter Fiche Débitage PDF / Imprimer', 'تصدير PDF / طباعة التقطيع')}
            </button>
          </div>
        </div>

        {/* Work Type Selector (Cuisine / Dressing / Placard / Niche) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#2A2823]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[#A8A398]">
              {t("Type d'ouvrage :", 'نوع العمل :')}
            </span>
            {(['cuisine', 'dressing', 'placard', 'niche'] as WorkType[]).map((wt) => {
              const rule = WORK_TYPE_RULES[wt];
              const active = workType === wt;
              return (
                <button
                  key={wt}
                  type="button"
                  onClick={() => handleSelectWorkType(wt)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#C49A5C] text-[#141311] border-[#C49A5C]'
                      : 'bg-[#1E1C18] text-[#E8E4DA] border-[#38352E] hover:border-[#C49A5C]/60'
                  }`}
                >
                  {rule.labelFr} / {rule.labelAr}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-[#B5B0A5]">
              {workType === 'niche'
                ? t(
                    'Niche : P = 300 mm · Sans portes par défaut · Sans fond arrière activable · Chant 1L façade',
                    'نيش: العمق 300 مم · بدون أبواب افتراضياً · بدون داريير قابل للتفعيل · الشريط 1L للواجهة'
                  )
                : workType === 'placard'
                  ? t(
                      'Placard : P = 600 mm · Plafond plein · Chant 1L façade',
                      'بلاكار: العمق 600 مم · سقف كامل · الشريط 1L للواجهة'
                    )
                  : workType === 'dressing'
                    ? t(
                        'Dressing : H = 2400 / P = 600 mm · Plafond plein · Chant 1L façade',
                        'دريسينغ: الارتفاع 2400 / العمق 600 مم · سقف كامل · الشريط 1L للواجهة'
                      )
                    : t(
                        'Cuisine : Normal = Haut + Bas + Étagères (2 si H=70cm) · Traverses = Plaque / Évier · Coin L = Haut + Bas · Fond libre (5/8/18mm)',
                        'مطبخ: عادي = أعلى + أسفل + رفوف (2 لـ 70سم) · العوارض = بلاك / حوض · زاوية L = أعلى + أسفل · الداريير حر (5/8/18مم)'
                      )}
            </span>

            {caissonCards.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetAllBackType('hdf_5mm')}
                  className="px-2 py-1 text-[11px] bg-[#24221E] hover:bg-[#2F2D28] text-[#B5B0A5] border border-[#38352E] rounded transition-colors"
                >
                  {t('Tout HDF 5mm', 'الكل HDF 5مم')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllBackType('panneau_8mm')}
                  className="px-2 py-1 text-[11px] bg-[#24221E] hover:bg-[#2F2D28] text-[#E6C58D] border border-[#38352E] rounded transition-colors"
                >
                  {t('Tout Panneau 8mm', 'الكل لوح 8مم')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllBackType('panneau_18mm')}
                  className="px-2 py-1 text-[11px] bg-[#24221E] hover:bg-[#2F2D28] text-[#E6C58D] border border-[#38352E] rounded transition-colors"
                >
                  {t(
                    `Tout Fond ${settings.panelThicknessMm}mm`,
                    `الكل داريير ${settings.panelThicknessMm}مم`
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllBackType('none')}
                  className="px-2 py-1 text-[11px] bg-[#24221E] hover:bg-[#2F2D28] text-[#E6C58D] border border-[#38352E] rounded transition-colors"
                >
                  {t('Sans fond (tout)', 'بدون داريير (الكل)')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Quick KPI Strip (4 or 5 columns depending on optional material prices) */}
        <div
          className={`grid grid-cols-2 ${
            hasMaterialPrices ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-3 pt-2 border-t border-[#2A2823]`}
        >
          <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-3.5">
            <div className="text-[11px] text-[#A8A398]">
              {t('Total pièces incluses', 'مجموع القطع المفعّلة')}
            </div>
            <div
              className="text-lg font-mono font-bold tabular-nums text-white mt-0.5"
              dir="ltr"
            >
              {summary.totalPiecesCount} pcs
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5">
              {summary.groups.length} {t('matériau(x)', 'مادة')}
            </div>
          </div>

          <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-3.5">
            <div className="text-[11px] text-[#A8A398]">
              {t('Surface nette totale', 'المساحة الصافية')}
            </div>
            <div
              className="text-lg font-mono font-bold tabular-nums text-white mt-0.5"
              dir="ltr"
            >
              {formatNumber(summary.totalNetSurfaceM2, 2)} m²
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5" dir="ltr">
              +{settings.wastePercent}% ={' '}
              {formatNumber(summary.totalGrossSurfaceM2, 2)} m²
            </div>
          </div>

          <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-3.5">
            <div className="text-[11px] text-[#A8A398]">
              {t('Panneaux standards estimés', 'عدد الألواح التقديري')}
            </div>
            <div
              className="text-lg font-mono font-bold tabular-nums text-[#C49A5C] mt-0.5"
              dir="ltr"
            >
              {summary.totalSheetsCount} {t('plaques', 'لوح')}
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5 font-mono" dir="ltr">
              {settings.sheetLengthMm} × {settings.sheetWidthMm} mm
            </div>
          </div>

          <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-3.5">
            <div className="text-[11px] text-[#A8A398]">
              {t('Bande de chant (Chant PVC)', 'البانضة شون (Chant PVC)')}
            </div>
            <div
              className="text-lg font-mono font-bold tabular-nums text-white mt-0.5"
              dir="ltr"
            >
              {formatNumber(summary.totalChantMl, 2)} ml
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5">
              {t('Façade avant 1L par défaut', 'الواجهة الأمامية 1L افتراضياً')}
            </div>
          </div>

          {hasMaterialPrices && (
            <div className="col-span-2 lg:col-span-1 bg-[#1E1C18] border border-[#C49A5C]/50 rounded-lg p-3.5">
              <div className="text-[11px] text-[#E6C58D] font-medium">
                {t('Coût matière atelier', 'تكلفة المواد (الورشة)')}
              </div>
              <div
                className="text-lg font-mono font-bold tabular-nums text-[#C49A5C] mt-0.5"
                dir="ltr"
              >
                {formatMAD(summary.totalMaterialCostMad)}
              </div>
              <div className="text-[11px] text-[#B5B0A5] mt-0.5 font-mono" dir="ltr">
                {formatNumber(summary.totalPanelCostMad, 0)} pan. +{' '}
                {formatNumber(summary.totalChantCostMad, 0)} chant
              </div>
            </div>
          )}
        </div>
        </div>
      </section>

      {/* Screen-only Sheet Dimensions, Thickness & Optional Material Prices */}
      <section className="no-print bg-white border border-[#E5E3DD] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#1C1B18]">
              {t('Formats plaques rapides :', 'مقاسات الألواح الجاهزة:')}
            </span>
            {SHEET_PRESETS.map((preset) => {
              const active =
                settings.sheetLengthMm === preset.lengthMm &&
                settings.sheetWidthMm === preset.widthMm;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    updateSettings({
                      sheetLengthMm: preset.lengthMm,
                      sheetWidthMm: preset.widthMm,
                    })
                  }
                  className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors ${
                    active
                      ? 'bg-[#141311] text-[#C49A5C] border-[#141311] font-semibold'
                      : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                  }`}
                  dir="ltr"
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {hasOverrides && (
            <button
              type="button"
              onClick={handleSyncFromDevis}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A6B32] hover:text-[#7D5524] underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t(
                'Réinitialiser les dimensions modifiées depuis le devis',
                'إرجاع المقاسات الأصلية من الدوفي'
              )}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#57534A] mb-1">
              {t('Longueur plaque (mm)', 'طول اللوح (مم)')}
            </label>
            <NumericInput
              min={100}
              minOnBlur={100}
              fallbackOnBlur={2800}
              value={settings.sheetLengthMm}
              onChange={(val) => updateSettings({ sheetLengthMm: val })}
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#57534A] mb-1">
              {t('Largeur plaque (mm)', 'عرض اللوح (مم)')}
            </label>
            <NumericInput
              min={100}
              minOnBlur={100}
              fallbackOnBlur={1220}
              value={settings.sheetWidthMm}
              onChange={(val) => updateSettings({ sheetWidthMm: val })}
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#57534A] mb-1">
              {t('Perte / Chute (%)', 'نسبة الضياع (%)')}
            </label>
            <NumericInput
              min={0}
              minOnBlur={0}
              fallbackOnBlur={10}
              value={settings.wastePercent}
              onChange={(val) => updateSettings({ wastePercent: val })}
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#57534A] mb-1">
              {t('Épaisseur E caisson (mm)', 'سُمك اللوح E (مم)')}
            </label>
            <NumericInput
              min={10}
              minOnBlur={10}
              fallbackOnBlur={18}
              value={settings.panelThicknessMm}
              onChange={(val) => updateSettings({ panelThicknessMm: val })}
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          {isAdmin && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-[#9A6B32] mb-1">
                  {t('Prix du panneau (DH)', 'ثمن اللوح (درهم)')}
                </label>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={settings.panelPriceMad ?? 0}
                  onChange={(val) => updateSettings({ panelPriceMad: val })}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#C49A5C]/60 rounded-md focus:outline-none focus:border-[#9A6B32]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#9A6B32] mb-1">
                  {t('Prix Chant PVC / ml (DH)', 'ثمن البانضة شون / م (درهم)')}
                </label>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={settings.chantPricePerMlMad ?? 0}
                  onChange={(val) => updateSettings({ chantPricePerMlMad: val })}
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#C49A5C]/60 rounded-md focus:outline-none focus:border-[#9A6B32]"
                />
              </div>
            </>
          )}
        </div>

        {isAdmin && (
          <p className="text-[11px] text-[#6E6A61]">
            {t(
              'Optionnel : renseignez le prix d’un panneau (DH) et du Chant PVC (DH/ml) pour estimer le coût matière par caisson et du projet (strictement interne atelier, jamais affiché sur le Devis Client ni le Contrat).',
              'اختياري: أدخل ثمن اللوح الواحد (درهم) وثمن البانضة شون للمتر (درهم/م) لحساب تكلفة المواد لكل صندوق وللمشروع بالكامل (خاص بالورشة فقط، لا يظهر أبداً في الدوفي أو العقد).'
            )}
          </p>
        )}
      </section>

      {/* Screen-only Add Manual Piece Panel */}
      {showAddForm && (
        <form
          onSubmit={handleAddManualPiece}
          className="no-print bg-[#FAF9F6] border border-[#C49A5C] rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E5E2DA] pb-2.5">
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              {t('Ajouter une pièce manuelle', 'إضافة قطعة يدوية')}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-[#6E6A61] hover:text-[#1C1B18]"
            >
              {t('Fermer', 'إغلاق')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="lg:col-span-2">
              <label className="block text-[11px] text-[#57534A] mb-1">
                {t('Matériau', 'المادة')}
              </label>
              <input
                type="text"
                list="debitage-materials-list"
                value={newPiece.materialName}
                onChange={(e) =>
                  setNewPiece((prev) => ({
                    ...prev,
                    materialName: e.target.value,
                  }))
                }
                className="w-full px-3 py-1.5 bg-white border border-[#DCD9D0] rounded-md"
              />
              <datalist id="debitage-materials-list">
                {materialOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] text-[#57534A] mb-1">
                {t('Origine / Élément', 'المصدر / العنصر')}
              </label>
              <input
                type="text"
                value={newPiece.sourceLabel}
                onChange={(e) =>
                  setNewPiece((prev) => ({ ...prev, sourceLabel: e.target.value }))
                }
                className="w-full px-3 py-1.5 bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#57534A] mb-1">
                {t('Désignation pièce', 'اسم القطعة')}
              </label>
              <input
                type="text"
                value={newPiece.partName}
                onChange={(e) =>
                  setNewPiece((prev) => ({ ...prev, partName: e.target.value }))
                }
                className="w-full px-3 py-1.5 bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#57534A] mb-1">
                {t('Longueur (mm)', 'الطول (مم)')}
              </label>
              <NumericInput
                min={10}
                minOnBlur={10}
                fallbackOnBlur={700}
                value={newPiece.lengthMm}
                onChange={(val) =>
                  setNewPiece((prev) => ({ ...prev, lengthMm: val }))
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#57534A] mb-1">
                {t('Largeur (mm)', 'العرض (مم)')}
              </label>
              <NumericInput
                min={10}
                minOnBlur={10}
                fallbackOnBlur={100}
                value={newPiece.widthMm}
                onChange={(val) =>
                  setNewPiece((prev) => ({ ...prev, widthMm: val }))
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#57534A] mb-1">
                {t('Quantité', 'الكمية')}
              </label>
              <NumericInput
                min={1}
                minOnBlur={1}
                fallbackOnBlur={1}
                value={newPiece.quantity}
                onChange={(val) =>
                  setNewPiece((prev) => ({ ...prev, quantity: val }))
                }
                className="w-full px-3 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#57534A] mb-1">
                  {t('Chant L', 'حافة الطول')}
                </label>
                <select
                  value={newPiece.chantLong}
                  onChange={(e) =>
                    setNewPiece((prev) => ({
                      ...prev,
                      chantLong: Number(e.target.value) as 0 | 1 | 2,
                    }))
                  }
                  className="w-full px-2 py-1.5 bg-white border border-[#DCD9D0] rounded-md"
                >
                  <option value={0}>0L</option>
                  <option value={1}>1L</option>
                  <option value={2}>2L</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#57534A] mb-1">
                  {t('Chant l', 'حافة العرض')}
                </label>
                <select
                  value={newPiece.chantLarge}
                  onChange={(e) =>
                    setNewPiece((prev) => ({
                      ...prev,
                      chantLarge: Number(e.target.value) as 0 | 1 | 2,
                    }))
                  }
                  className="w-full px-2 py-1.5 bg-white border border-[#DCD9D0] rounded-md"
                >
                  <option value={0}>0l</option>
                  <option value={1}>1l</option>
                  <option value={2}>2l</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs text-[#57534A] hover:text-[#1C1B18]"
            >
              {t('Annuler', 'إلغاء')}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('Ajouter à la fiche', 'إضافة للورقة')}
            </button>
          </div>
        </form>
      )}

      {/* PRINTABLE WORKSHOP SHEET CONTAINER (Also exported to PDF) */}
      <article className="print-only-container space-y-6">
        {/* Print-only Header */}
        <header className="hidden print:flex items-start justify-between border-b-2 border-[#1C1B18] pb-4">
          <div className="flex items-start gap-3">
            {tariffs.workshopLogoUrl && (
              <img
                src={tariffs.workshopLogoUrl}
                alt={tariffs.workshopName || 'Logo'}
                className="w-12 h-12 object-contain shrink-0"
              />
            )}
            <div>
              <div className="font-display text-xl font-bold text-[#1C1B18]">
                {tariffs.workshopName ? `${tariffs.workshopName} — ` : ''}FICHE DE DÉBITAGE ATELIER
              </div>
              <div className="text-xs text-[#57534A] mt-1">
                Document interne atelier & fournisseur de découpe · Dimensions en millimètres (mm)
              </div>
            <div className="text-xs text-[#1C1B18] mt-1.5 font-medium" dir="ltr">
              Ouvrage : {workRules.labelFr} · Plaque : {settings.sheetLengthMm} × {settings.sheetWidthMm} mm · Chute : +
              {settings.wastePercent}% · Épaisseur E : {settings.panelThicknessMm} mm
              {panelPriceMad > 0 ? ` · Prix panneau : ${formatMAD(panelPriceMad)}` : ''}
              {chantPricePerMlMad > 0 ? ` · Chant PVC : ${formatMAD(chantPricePerMlMad)}/ml` : ''}
            </div>
            </div>
          </div>
          <div className="text-end text-xs">
            <div className="font-mono font-bold text-sm text-[#1C1B18]">
              {devis.client.reference}
            </div>
            <div className="text-[#57534A] mt-0.5">
              Client : {devis.client.name || '—'}
            </div>
            <div className="text-[#57534A] font-mono">Date : {formattedDate}</div>
          </div>
        </header>

        {/* Material Summary Table (Visible on Screen & Printed PDF) */}
        <section className="bg-white border border-[#E5E3DD] rounded-xl overflow-hidden print:rounded-none print:border-[#1C1B18]">
          <div className="px-4 py-3 bg-[#141311] text-[#F5F3EE] flex flex-wrap items-center justify-between gap-2 print:bg-[#EFECE5] print:text-[#1C1B18] print:border-b print:border-[#1C1B18]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              <Layers className="w-4 h-4 text-[#C49A5C] print:text-[#1C1B18]" />
              <span>
                {t(
                  'Récapitulatif global par matériau (Plaques & Chant PVC)',
                  'الملخص العام حسب المادة (الألواح والشريط اللاصق PVC)'
                )}
              </span>
            </div>
            <span
              className="text-[11px] font-mono text-[#C49A5C] print:text-[#1C1B18]"
              dir="ltr"
            >
              {settings.sheetLengthMm} × {settings.sheetWidthMm} mm (+{settings.wastePercent}%) · E=
              {settings.panelThicknessMm}mm
            </span>
          </div>

          {summary.groups.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6E6A61]">
              {t(
                'Aucune pièce sélectionnée. Cochez au moins un caisson ou ajoutez un module dans le Calculateur.',
                'لا توجد قطع مفعّلة حالياً. قم بتفعيل صندوق واحد على الأقل أو أضف صناديق في الحاسبة.'
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E3DD] bg-[#F8F7F4] text-[11px] font-semibold uppercase tracking-wider text-[#57534A]">
                    <th className="py-2.5 px-4 text-start">{t('Matériau', 'المادة')}</th>
                    <th className="py-2.5 px-3 text-end">{t('Pièces', 'القطع')}</th>
                    <th className="py-2.5 px-3 text-end">
                      {t('Surface nette', 'المساحة الصافية')}
                    </th>
                    <th className="py-2.5 px-3 text-end">
                      {t(
                        `Avec perte +${settings.wastePercent}%`,
                        `مع الضياع +${settings.wastePercent}%`
                      )}
                    </th>
                    <th className="py-2.5 px-3 text-end">
                      {t('Panneaux estimés', 'الألواح المطلوبة')}
                    </th>
                    <th className="py-2.5 px-4 text-end">
                      {t('Chant PVC', 'الشريط PVC')}
                    </th>
                    {hasMaterialPrices && (
                      <th className="py-2.5 px-4 text-end">
                        {t('Coût matière', 'تكلفة المواد')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE5]">
                  {summary.groups.map((g) => (
                    <tr key={g.materialName} className="hover:bg-[#FAF9F6]">
                      <td className="py-2.5 px-4 font-semibold text-[#1C1B18]">
                        {g.materialName}
                      </td>
                      <td
                        className="py-2.5 px-3 text-end font-mono tabular-nums"
                        dir="ltr"
                      >
                        {g.totalPiecesCount}
                      </td>
                      <td
                        className="py-2.5 px-3 text-end font-mono tabular-nums"
                        dir="ltr"
                      >
                        {formatNumber(g.netSurfaceM2, 2)} m²
                      </td>
                      <td
                        className="py-2.5 px-3 text-end font-mono tabular-nums text-[#57534A]"
                        dir="ltr"
                      >
                        {formatNumber(g.grossSurfaceM2, 2)} m²
                      </td>
                      <td
                        className="py-2.5 px-3 text-end font-mono tabular-nums"
                        dir="ltr"
                      >
                        <span className="font-bold text-[#9A6B32] print:text-[#1C1B18]">
                          {g.estimatedSheetsCount} u
                        </span>{' '}
                        <span className="text-[11px] text-[#6E6A61]">
                          ({formatNumber(g.exactSheetsCount, 2)})
                        </span>
                      </td>
                      <td
                        className="py-2.5 px-4 text-end font-mono font-semibold tabular-nums"
                        dir="ltr"
                      >
                        {formatNumber(g.chantLinearMeters, 2)} ml
                      </td>
                      {hasMaterialPrices && (
                        <td
                          className="py-2.5 px-4 text-end font-mono font-semibold tabular-nums text-[#9A6B32] print:text-[#1C1B18]"
                          dir="ltr"
                        >
                          {formatMAD(g.totalMaterialCostMad)}
                        </td>
                      )}
                    </tr>
                  ))}
                  <tr className="bg-[#FAF9F6] border-t-2 border-[#1C1B18] font-bold text-[#1C1B18]">
                    <td className="py-2.5 px-4">
                      {t('TOTAL GÉNÉRAL', 'المجموع العام')}
                    </td>
                    <td
                      className="py-2.5 px-3 text-end font-mono tabular-nums"
                      dir="ltr"
                    >
                      {summary.totalPiecesCount}
                    </td>
                    <td
                      className="py-2.5 px-3 text-end font-mono tabular-nums"
                      dir="ltr"
                    >
                      {formatNumber(summary.totalNetSurfaceM2, 2)} m²
                    </td>
                    <td
                      className="py-2.5 px-3 text-end font-mono tabular-nums"
                      dir="ltr"
                    >
                      {formatNumber(summary.totalGrossSurfaceM2, 2)} m²
                    </td>
                    <td
                      className="py-2.5 px-3 text-end font-mono tabular-nums text-[#9A6B32] print:text-[#1C1B18]"
                      dir="ltr"
                    >
                      {summary.totalSheetsCount} u
                    </td>
                    <td
                      className="py-2.5 px-4 text-end font-mono tabular-nums"
                      dir="ltr"
                    >
                      {formatNumber(summary.totalChantMl, 2)} ml
                    </td>
                    {hasMaterialPrices && (
                      <td
                        className="py-2.5 px-4 text-end font-mono tabular-nums text-[#9A6B32] print:text-[#1C1B18]"
                        dir="ltr"
                      >
                        {formatMAD(summary.totalMaterialCostMad)}
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Caissons Section Header & Bulk Toggle */}
        <section className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#1C1B18]">
                {t(
                  `Débitage détaillé par caisson (${caissonCards.length})`,
                  `تفصيل التقطيع حسب كل صندوق (${caissonCards.length})`
                )}
              </h2>
              <p className="text-xs text-[#6E6A61]">
                {t(
                  'Chaque carte indique la consommation exacte du caisson (m², fraction de panneau, Chant PVC en ml et coût matière optionnel).',
                  'توضح كل بطاقة استهلاك الصندوق بدقة (المساحة بالمتر مربع، جزء اللوح، الشريط اللاصق بالمتر وتكلفة المواد الاختيارية).'
                )}
              </p>
            </div>

            {caissonCards.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleAllCaissons(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] bg-white hover:bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#9A6B32]" />
                  {t('Tout inclure', 'تفعيل الكل')}
                </button>
                <button
                  type="button"
                  onClick={() => toggleAllCaissons(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#57534A] bg-white hover:bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                >
                  <Square className="w-3.5 h-3.5" />
                  {t('Tout exclure', 'إلغاء الكل')}
                </button>
              </div>
            )}
          </div>

          {caissonCards.length === 0 ? (
            <div className="bg-white border border-dashed border-[#DCD9D0] rounded-xl p-8 text-center text-sm text-[#6E6A61]">
              {t(
                'Aucun caisson présent dans le Calculateur. Ajoutez des caissons dans l’onglet Calculateur pour générer automatiquement leurs fiches de débitage.',
                'لا توجد صناديق في الحاسبة بعد. أضف صناديق في تبويب الحاسبة ليتم توليد قطع التقطيع تلقائياً.'
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {caissonCards.map((card, idx) => (
                <section
                  key={card.caisson.id}
                  className={`bg-white border rounded-xl overflow-hidden transition-opacity print:rounded-none print-break-inside-avoid ${
                    card.included
                      ? 'border-[#DCD9D0] print:border-[#1C1B18]'
                      : 'no-print border-[#E5E3DD] opacity-60'
                  }`}
                >
                  {/* Caisson Card Header + Per-Caisson Consumption Badges */}
                  <div
                    className={`px-4 py-3.5 border-b space-y-3 ${
                      card.included
                        ? 'bg-[#141311] text-[#F5F3EE] border-[#2A2823] print:bg-[#EFECE5] print:text-[#1C1B18] print:border-[#1C1B18]'
                        : 'bg-[#F4F2EC] text-[#57534A] border-[#E5E3DD]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <label className="no-print inline-flex items-center pt-0.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={card.included}
                            onChange={(e) =>
                              updateCaissonOverride(card.caisson.id, {
                                included: e.target.checked,
                              })
                            }
                            aria-label={t(
                              `Inclure ${card.caisson.label}`,
                              `تضمين ${card.caisson.label}`
                            )}
                            className="w-4 h-4 accent-[#C49A5C] rounded cursor-pointer"
                          />
                        </label>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                                card.included
                                  ? 'bg-[#C49A5C]/20 text-[#E6C58D] print:bg-white print:text-[#1C1B18] print:border print:border-[#1C1B18]'
                                  : 'bg-[#E5E3DD] text-[#57534A]'
                              }`}
                              dir="ltr"
                            >
                              #{idx + 1} · {getCategoryLabel(card.caisson.category)}
                            </span>
                            <h3 className="text-sm font-bold">
                              {card.caisson.label}
                            </h3>
                            {!card.included && (
                              <span className="no-print text-[11px] px-2 py-0.5 rounded bg-[#E5E3DD] text-[#57534A] font-medium">
                                {t('Exclu du calcul', 'مستثنى من الحساب')}
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[11px] mt-1 font-mono flex flex-wrap items-center gap-x-2 ${
                              card.included
                                ? 'text-[#B5B0A5] print:text-[#57534A]'
                                : 'text-[#6E6A61]'
                            }`}
                            dir="ltr"
                          >
                            <span>{card.materialName}</span>
                            <span>·</span>
                            <span>
                              {card.caissonShape === 'angle_l'
                                ? `H${card.heightMm} × L1:${card.widthMm} × L2:${card.secondWidthMm} × P${card.depthMm} mm`
                                : `H${card.heightMm} × L${card.widthMm} × P${card.depthMm} mm`}
                            </span>
                            <span>·</span>
                            <span>Qté: {card.quantity}</span>
                            {card.caissonShape !== 'standard' && (
                              <>
                                <span>·</span>
                                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] print:bg-white print:text-[#1C1B18] print:border print:border-[#1C1B18]">
                                  {card.caissonShape === 'angle_l'
                                    ? 'Coin L / EN C'
                                    : 'Coin fermé'}
                                </span>
                              </>
                            )}
                            {card.dividerCount > 0 && (
                              <>
                                <span>·</span>
                                <span>{card.dividerCount} montant(s) int.</span>
                              </>
                            )}
                            {(card.backType === 'none' ||
                              card.backType === 'panneau_18mm' ||
                              card.backType === 'panneau_8mm') && (
                              <>
                                <span>·</span>
                                <span className="px-1.5 py-0.5 rounded bg-[#2F2A20] text-[#E6C58D] print:bg-white print:text-[#1C1B18] print:border print:border-[#1C1B18]">
                                  {card.backType === 'none'
                                    ? 'Sans fond arrière'
                                    : card.backType === 'panneau_8mm'
                                      ? `Fond 8mm (${card.backMount === 'rainure' ? `rainure -${8 + settings.panelThicknessMm}` : 'applique -8'})`
                                      : `Fond ${settings.panelThicknessMm}mm (int. P-${settings.panelThicknessMm})`}
                                </span>
                              </>
                            )}
                            {card.hasSlidingDoors && (
                              <>
                                <span>·</span>
                                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] print:bg-white print:text-[#1C1B18] print:border print:border-[#1C1B18]">
                                  Coulissantes (-100mm rail)
                                </span>
                              </>
                            )}
                            {card.moduleCount > 1 && (
                              <>
                                <span>·</span>
                                <span className="px-1.5 py-0.5 rounded bg-[#24221E] border border-[#D4AF37]/50 text-[#E6C58D] print:bg-white print:text-[#1C1B18] print:border print:border-[#1C1B18]">
                                  {card.moduleCount} caissons indép.
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>{card.totalPiecesCount} pcs</span>
                          </div>
                        </div>
                      </div>

                      <div className="no-print flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit3D(card.caisson)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#141311] bg-[#D4AF37] hover:bg-[#E2BE48] rounded transition-colors"
                          title={t(
                            'Modifier cet élément et inspecter en 3D',
                            'تعديل العنصر ومعاينته في ثلاثي الأبعاد 3D'
                          )}
                        >
                          <Box className="w-3.5 h-3.5" />
                          <span>{t('Modifier & 3D', 'تعديل & 3D')}</span>
                        </button>
                        {card.hasCustomPieces && (
                          <button
                            type="button"
                            onClick={() =>
                              updateCaissonOverride(card.caisson.id, {}, true)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#E6C58D] bg-[#24221E] hover:bg-[#2F2D28] border border-[#C49A5C]/40 rounded"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {t('Réinitialiser formules', 'إعادة ضبط القطع')}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Clear Per-Caisson Consumption Badges (Visible on Screen & Print PDF) */}
                    <div className="flex flex-wrap items-stretch gap-2 pt-1">
                      {/* Badge A: Net & Gross Surface m² */}
                      <div
                        className={`px-2.5 py-1.5 rounded-md border text-[11px] flex flex-col justify-center ${
                          card.included
                            ? 'bg-[#1E1C18] border-[#38352E] text-[#F5F3EE] print:bg-white print:border-[#1C1B18] print:text-[#1C1B18]'
                            : 'bg-white border-[#DCD9D0] text-[#57534A]'
                        }`}
                      >
                        <span
                          className={`text-[10px] uppercase tracking-wide ${
                            card.included
                              ? 'text-[#A8A398] print:text-[#57534A]'
                              : 'text-[#6E6A61]'
                          }`}
                        >
                          {t('Surface panneau', 'مساحة الخشب')}
                        </span>
                        <span className="font-mono font-semibold tabular-nums" dir="ltr">
                          {formatNumber(card.panelNetSurfaceM2, 2)} m² net ·{' '}
                          <span className="text-[#E6C58D] print:text-[#1C1B18]">
                            +{settings.wastePercent}%: {formatNumber(card.panelGrossSurfaceM2, 2)} m²
                          </span>
                          {card.hdfNetSurfaceM2 > 0 && (
                            <span className="text-[10px] text-[#A8A398] print:text-[#57534A]">
                              {' '}
                              (+HDF {formatNumber(card.hdfNetSurfaceM2, 2)} m²)
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Badge B: Exact Fraction of Standard Sheet */}
                      <div
                        className={`px-2.5 py-1.5 rounded-md border text-[11px] flex flex-col justify-center ${
                          card.included
                            ? 'bg-[#1E1C18] border-[#C49A5C]/60 text-[#F5F3EE] print:bg-white print:border-[#1C1B18] print:text-[#1C1B18]'
                            : 'bg-white border-[#DCD9D0] text-[#57534A]'
                        }`}
                      >
                        <span
                          className={`text-[10px] uppercase tracking-wide ${
                            card.included
                              ? 'text-[#C49A5C] print:text-[#57534A]'
                              : 'text-[#6E6A61]'
                          }`}
                        >
                          {t(
                            `Part panneau (${settings.sheetLengthMm}×${settings.sheetWidthMm})`,
                            `نسبة اللوح (${settings.sheetLengthMm}×${settings.sheetWidthMm})`
                          )}
                        </span>
                        <span
                          className="font-mono font-bold tabular-nums text-[#C49A5C] print:text-[#1C1B18]"
                          dir="ltr"
                        >
                          {formatNumber(card.panelSheetFraction, 2)}{' '}
                          {t('panneau', 'لوح')}
                          {card.quantity > 1 && (
                            <span className="text-[10px] font-normal text-[#B5B0A5] print:text-[#57534A]">
                              {' '}
                              ({formatNumber(card.panelSheetFraction / card.quantity, 2)} / u.)
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Badge C: Linear Meters of Chant PVC */}
                      <div
                        className={`px-2.5 py-1.5 rounded-md border text-[11px] flex flex-col justify-center ${
                          card.included
                            ? 'bg-[#1E1C18] border-[#38352E] text-[#F5F3EE] print:bg-white print:border-[#1C1B18] print:text-[#1C1B18]'
                            : 'bg-white border-[#DCD9D0] text-[#57534A]'
                        }`}
                      >
                        <span
                          className={`text-[10px] uppercase tracking-wide ${
                            card.included
                              ? 'text-[#A8A398] print:text-[#57534A]'
                              : 'text-[#6E6A61]'
                          }`}
                        >
                          {t('Chant PVC (البانضة شون)', 'البانضة شون (Chant PVC)')}
                        </span>
                        <span className="font-mono font-bold tabular-nums" dir="ltr">
                          {formatNumber(card.chantMl, 2)} ml
                          {card.quantity > 1 && (
                            <span className="text-[10px] font-normal text-[#B5B0A5] print:text-[#57534A]">
                              {' '}
                              ({formatNumber(card.chantMl / card.quantity, 2)} ml / u.)
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Badge D: Optional Exact Material Cost for This Caisson */}
                      {hasMaterialPrices && (
                        <div
                          className={`px-2.5 py-1.5 rounded-md border text-[11px] flex flex-col justify-center ${
                            card.included
                              ? 'bg-[#262118] border-[#C49A5C] text-[#F5F3EE] print:bg-[#F8F7F4] print:border-[#1C1B18] print:text-[#1C1B18]'
                              : 'bg-white border-[#DCD9D0] text-[#57534A]'
                          }`}
                        >
                          <span
                            className={`text-[10px] uppercase tracking-wide ${
                              card.included
                                ? 'text-[#E6C58D] print:text-[#57534A]'
                                : 'text-[#6E6A61]'
                            }`}
                          >
                            {t('Coût matière caisson', 'تكلفة مواد الصندوق')}
                          </span>
                          <span
                            className="font-mono font-bold tabular-nums text-[#E6C58D] print:text-[#1C1B18]"
                            dir="ltr"
                          >
                            {formatMAD(card.totalMaterialCostMad)}
                            {panelPriceMad > 0 && chantPricePerMlMad > 0 && (
                              <span className="text-[10px] font-normal text-[#B5B0A5] print:text-[#57534A]">
                                {' '}
                                ({formatNumber(card.panelCostMad, 0)} +{' '}
                                {formatNumber(card.chantCostMad, 0)})
                              </span>
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Caisson H / L / P / Qté / Traverses vs Plafond / Montants int. / Étagères / Sans fond */}
                  <div className="no-print px-4 py-3 bg-[#FAF9F6] border-b border-[#E5E3DD] space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
                      <div>
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('H Hauteur (mm)', 'الارتفاع H (مم)')}
                        </label>
                        <NumericInput
                          min={50}
                          minOnBlur={50}
                          fallbackOnBlur={card.heightMm || 700}
                          value={card.heightMm}
                          onChange={(val) =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { heightMm: val },
                              true
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('L Largeur (mm)', 'العرض L (مم)')}
                        </label>
                        <NumericInput
                          min={50}
                          minOnBlur={50}
                          fallbackOnBlur={card.widthMm || 600}
                          value={card.widthMm}
                          onChange={(val) =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { widthMm: val },
                              true
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('P Profondeur (mm)', 'العمق P (مم)')}
                        </label>
                        <NumericInput
                          min={50}
                          minOnBlur={50}
                          fallbackOnBlur={card.depthMm || 560}
                          value={card.depthMm}
                          onChange={(val) =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { depthMm: val },
                              true
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('Qté caissons', 'عدد الصناديق')}
                        </label>
                        <NumericInput
                          min={1}
                          minOnBlur={1}
                          fallbackOnBlur={1}
                          value={card.quantity}
                          onChange={(val) =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { quantity: val },
                              true
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                        />
                      </div>

                      <div className="col-span-2 lg:col-span-2">
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('Fermeture haute', 'الغطاء العلوي')}
                        </label>
                        {card.caissonShape === 'angle_l' ? (
                          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#141311] bg-[#F4EFE4] border border-[#C49A5C]/50 rounded">
                            {t(
                              'Coin L : 2 panneaux (Haut + Bas sans traverse)',
                              'زاوية L: لوحين كاملين (أعلى + أسفل بدون عوارض)'
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1 bg-white p-0.5 border border-[#DCD9D0] rounded">
                            <button
                              type="button"
                              onClick={() =>
                                updateCaissonOverride(
                                  card.caisson.id,
                                  { topStyle: 'traverses' },
                                  true
                                )
                              }
                              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                                card.topStyle === 'traverses'
                                  ? 'bg-[#141311] text-[#C49A5C] font-semibold'
                                  : 'text-[#57534A] hover:text-[#1C1B18]'
                              }`}
                            >
                              {t('Traverses (Plaque / Évier)', 'عوارض (بلاك / حوض)')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateCaissonOverride(
                                  card.caisson.id,
                                  { topStyle: 'plafond' },
                                  true
                                )
                              }
                              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                                card.topStyle === 'plafond'
                                  ? 'bg-[#141311] text-[#C49A5C] font-semibold'
                                  : 'text-[#57534A] hover:text-[#1C1B18]'
                              }`}
                            >
                              {t('Normal (Haut + Bas)', 'عادي (أعلى + أسفل)')}
                            </button>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('Montants int.', 'قواطع عمودية')}
                        </label>
                        <NumericInput
                          min={0}
                          minOnBlur={0}
                          fallbackOnBlur={0}
                          value={card.dividerCount}
                          onChange={(val) =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { dividerCount: val },
                              true
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#57534A] mb-1">
                          {t('Étagères / caisson', 'الرفوف / صندوق')}
                        </label>
                        <NumericInput
                          min={0}
                          minOnBlur={0}
                          fallbackOnBlur={0}
                          value={card.shelfCount}
                          onChange={(val) =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { shelfCount: val },
                              true
                            )
                          }
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#EFECE5]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#57534A]">
                          {t('Forme :', 'الشكل :')}
                        </span>
                        <div className="inline-flex items-center gap-1 bg-white p-0.5 border border-[#DCD9D0] rounded">
                          {(
                            [
                              ['standard', t('Standard', 'عادي')],
                              ['angle_l', t('Coin L / EN C', 'زاوية L / EN C')],
                              ['coin_ferme', t('Coin fermé', 'كوان مسدود')],
                            ] as [CaissonShape, string][]
                          ).map(([sKey, sLabel]) => (
                            <button
                              key={sKey}
                              type="button"
                              onClick={() =>
                                updateCaissonOverride(
                                  card.caisson.id,
                                  { caissonShape: sKey },
                                  true
                                )
                              }
                              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                                card.caissonShape === sKey
                                  ? 'bg-[#141311] text-[#C49A5C] font-semibold'
                                  : 'text-[#57534A] hover:text-[#1C1B18]'
                              }`}
                            >
                              {sLabel}
                            </button>
                          ))}
                        </div>

                        {card.caissonShape === 'angle_l' && (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[11px] text-[#57534A]">L2 (mm) :</span>
                            <NumericInput
                              min={200}
                              minOnBlur={200}
                              fallbackOnBlur={card.widthMm || 930}
                              value={card.secondWidthMm}
                              onChange={(val) =>
                                updateCaissonOverride(
                                  card.caisson.id,
                                  { secondWidthMm: val },
                                  true
                                )
                              }
                              className="w-20 px-2 py-1 text-[11px] font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                            />
                          </div>
                        )}
                      </div>

                      {card.caissonShape === 'standard' &&
                        (card.caisson.category === 'dressing' ||
                          card.caisson.category === 'placard' ||
                          card.widthMm > 1000) && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-[#57534A]">
                              {t('Caissons indépendants :', 'تقسيم لصناديق مستقلة :')}
                            </span>
                            <div className="inline-flex items-center gap-1 bg-white p-0.5 border border-[#DCD9D0] rounded">
                              {[1, 2, 3, 4].map((cnt) => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() =>
                                    updateCaissonOverride(
                                      card.caisson.id,
                                      { moduleCount: cnt },
                                      true
                                    )
                                  }
                                  className={`px-2 py-0.5 text-[11px] rounded transition-colors ${
                                    card.moduleCount === cnt
                                      ? 'bg-[#141311] text-[#D4AF37] font-semibold'
                                      : 'text-[#57534A] hover:text-[#1C1B18]'
                                  }`}
                                >
                                  {cnt === 1 ? '1 (Unique)' : `${cnt} caissons`}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#EFECE5]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[#57534A]">
                          {t('Fond arrière :', 'الداريير :')}
                        </span>
                        <div className="inline-flex flex-wrap items-center gap-1 bg-white p-0.5 border border-[#DCD9D0] rounded">
                          {(
                            [
                              ['hdf_5mm', 'HDF 5mm'],
                              ['panneau_8mm', 'Panneau 8mm'],
                              ['panneau_18mm', `Panneau ${settings.panelThicknessMm}mm`],
                              ['none', t('Sans fond', 'بدون داريير')],
                            ] as [BackType, string][]
                          ).map(([bKey, bLabel]) => (
                            <button
                              key={bKey}
                              type="button"
                              onClick={() =>
                                updateCaissonOverride(
                                  card.caisson.id,
                                  {
                                    backType: bKey,
                                    backMount: getDefaultBackMountMode(bKey),
                                    withoutBack: bKey === 'none',
                                  },
                                  true
                                )
                              }
                              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                                card.backType === bKey
                                  ? 'bg-[#141311] text-[#C49A5C] font-semibold'
                                  : 'text-[#57534A] hover:text-[#1C1B18]'
                              }`}
                            >
                              {bLabel}
                            </button>
                          ))}
                        </div>

                        {card.backType === 'hdf_5mm' && (
                          <div className="inline-flex items-center gap-1 bg-white p-0.5 border border-[#DCD9D0] rounded">
                            {(
                              [
                                ['encastre', t('Encastré (-5mm)', 'مدمج (-5مم)')],
                                ['applique', t('Applique (P pleine)', 'خارجي (عمق كامل)')],
                              ] as [BackMountMode, string][]
                            ).map(([mKey, mLabel]) => (
                              <button
                                key={mKey}
                                type="button"
                                onClick={() =>
                                  updateCaissonOverride(
                                    card.caisson.id,
                                    { backMount: mKey },
                                    true
                                  )
                                }
                                className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                                  card.backMount === mKey
                                    ? 'bg-[#24221E] text-[#D4AF37] font-semibold'
                                    : 'text-[#57534A] hover:text-[#1C1B18]'
                                }`}
                              >
                                {mLabel}
                              </button>
                            ))}
                          </div>
                        )}

                        {card.backType === 'panneau_8mm' && (
                          <div className="inline-flex items-center gap-1 bg-white p-0.5 border border-[#DCD9D0] rounded">
                            {(
                              [
                                ['applique', t('Applique (-8mm)', 'خارجي (-8مم)')],
                                [
                                  'rainure',
                                  t(
                                    `Rainure (-${8 + settings.panelThicknessMm}mm)`,
                                    `مجرى (-${8 + settings.panelThicknessMm}مم)`
                                  ),
                                ],
                              ] as [BackMountMode, string][]
                            ).map(([mKey, mLabel]) => (
                              <button
                                key={mKey}
                                type="button"
                                onClick={() =>
                                  updateCaissonOverride(
                                    card.caisson.id,
                                    { backMount: mKey },
                                    true
                                  )
                                }
                                className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
                                  card.backMount === mKey
                                    ? 'bg-[#24221E] text-[#D4AF37] font-semibold'
                                    : 'text-[#57534A] hover:text-[#1C1B18]'
                                }`}
                              >
                                {mLabel}
                              </button>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateCaissonOverride(
                              card.caisson.id,
                              { hasSlidingDoors: !card.hasSlidingDoors },
                              true
                            )
                          }
                          className={`px-2.5 py-1 text-[11px] rounded border transition-colors ${
                            card.hasSlidingDoors
                              ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37] font-semibold'
                              : 'bg-white text-[#57534A] border-[#DCD9D0] hover:text-[#1C1B18]'
                          }`}
                        >
                          {t(
                            'Portes coulissantes (-100mm rail)',
                            'أبواب منزلقة (-100مم سكة)'
                          )}
                        </button>
                      </div>
                      <span className="text-[11px] text-[#6E6A61]" dir="ltr">
                        {(() => {
                          const bDed = computeBackDeductionMm(
                            card.backType,
                            card.backMount,
                            settings.panelThicknessMm
                          );
                          const slidingDed = card.hasSlidingDoors ? 100 : 0;
                          const intP = Math.max(40, card.depthMm - slidingDed - bDed);
                          if (card.hasSlidingDoors) {
                            return t(
                              `Côtés, Fond & Plafond = ${card.depthMm} mm · Montants int. & Étagères = ${intP} mm (-${slidingDed + bDed}mm)`,
                              `الجوانب، القاعدة والسقف = ${card.depthMm} مم · القواطع والرفوف = ${intP} مم (-${slidingDed + bDed}مم)`
                            );
                          }
                          return t(
                            `P int. (montants/étagères) = ${intP} mm · Chant 1L`,
                            `عمق الداخل (قواطع/رفوف) = ${intP} مم · Chant 1L`
                          );
                        })()}
                      </span>
                    </div>
                  </div>

                  {/* Pieces Table inside Caisson Card */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E3DD] text-[11px] font-semibold uppercase tracking-wider text-[#57534A] bg-[#F8F7F4]">
                          <th className="py-2 px-3 text-start">
                            {t('Pièce', 'القطعة')}
                          </th>
                          <th className="py-2 px-3 text-start">
                            {t('Matériau', 'المادة')}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {t('Long. (mm)', 'الطول (مم)')}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {t('Larg. (mm)', 'العرض (مم)')}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {t('Qté', 'الكمية')}
                          </th>
                          <th className="py-2 px-2 text-start">
                            {t('Chant PVC', 'الشريط PVC')}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {t('Surface', 'المساحة')}
                          </th>
                          <th className="no-print py-2 px-2 text-end w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE5]">
                        {card.pieces.map((p) => {
                          const surfM2 = getPieceSurfaceM2(p);
                          const chantMl = getPieceChantMl(p);
                          return (
                            <tr key={p.id} className="hover:bg-[#FAF9F6]">
                              <td className="py-2 px-3 min-w-[190px]">
                                <input
                                  type="text"
                                  value={p.partName}
                                  onChange={(e) =>
                                    mutateCaissonPieces(
                                      card.caisson.id,
                                      card.pieces,
                                      (list) =>
                                        list.map((item) =>
                                          item.id === p.id
                                            ? { ...item, partName: e.target.value }
                                            : item
                                        )
                                    )
                                  }
                                  className="print:hidden w-full px-2 py-1 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                                />
                                <span className="hidden print:inline font-medium text-[#1C1B18]">
                                  {p.partName}
                                </span>
                                {p.note && (
                                  <span className="block text-[10px] text-[#9A6B32] mt-0.5">
                                    {p.note}
                                  </span>
                                )}
                              </td>

                              <td className="py-2 px-3 text-[#57534A] min-w-[150px]">
                                {p.materialName}
                              </td>

                              <td className="py-2 px-2 text-end w-24">
                                <NumericInput
                                  min={10}
                                  minOnBlur={10}
                                  fallbackOnBlur={100}
                                  value={p.lengthMm}
                                  onChange={(val) =>
                                    mutateCaissonPieces(
                                      card.caisson.id,
                                      card.pieces,
                                      (list) =>
                                        list.map((item) =>
                                          item.id === p.id
                                            ? { ...item, lengthMm: val }
                                            : item
                                        )
                                    )
                                  }
                                  className="print:hidden w-20 px-2 py-1 text-end font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                                />
                                <span
                                  className="hidden print:inline font-mono tabular-nums"
                                  dir="ltr"
                                >
                                  {p.lengthMm}
                                </span>
                              </td>

                              <td className="py-2 px-2 text-end w-24">
                                <NumericInput
                                  min={10}
                                  minOnBlur={10}
                                  fallbackOnBlur={100}
                                  value={p.widthMm}
                                  onChange={(val) =>
                                    mutateCaissonPieces(
                                      card.caisson.id,
                                      card.pieces,
                                      (list) =>
                                        list.map((item) =>
                                          item.id === p.id
                                            ? { ...item, widthMm: val }
                                            : item
                                        )
                                    )
                                  }
                                  className="print:hidden w-20 px-2 py-1 text-end font-mono tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                                />
                                <span
                                  className="hidden print:inline font-mono tabular-nums"
                                  dir="ltr"
                                >
                                  {p.widthMm}
                                </span>
                              </td>

                              <td className="py-2 px-2 text-end w-20">
                                <NumericInput
                                  min={1}
                                  minOnBlur={1}
                                  fallbackOnBlur={1}
                                  value={p.quantity}
                                  onChange={(val) =>
                                    mutateCaissonPieces(
                                      card.caisson.id,
                                      card.pieces,
                                      (list) =>
                                        list.map((item) =>
                                          item.id === p.id
                                            ? { ...item, quantity: val }
                                            : item
                                        )
                                    )
                                  }
                                  className="print:hidden w-16 px-2 py-1 text-end font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                                />
                                <span
                                  className="hidden print:inline font-mono font-semibold tabular-nums"
                                  dir="ltr"
                                >
                                  {p.quantity}
                                </span>
                              </td>

                              <td className="py-2 px-2 min-w-[140px]">
                                <div className="print:hidden flex items-center gap-1">
                                  <select
                                    value={p.chantLong}
                                    onChange={(e) =>
                                      mutateCaissonPieces(
                                        card.caisson.id,
                                        card.pieces,
                                        (list) =>
                                          list.map((item) =>
                                            item.id === p.id
                                              ? {
                                                  ...item,
                                                  chantLong: Number(
                                                    e.target.value
                                                  ) as 0 | 1 | 2,
                                                }
                                              : item
                                          )
                                      )
                                    }
                                    className="px-1.5 py-1 text-[11px] bg-white border border-[#DCD9D0] rounded"
                                  >
                                    <option value={0}>0L</option>
                                    <option value={1}>1L</option>
                                    <option value={2}>2L</option>
                                  </select>
                                  <select
                                    value={p.chantLarge}
                                    onChange={(e) =>
                                      mutateCaissonPieces(
                                        card.caisson.id,
                                        card.pieces,
                                        (list) =>
                                          list.map((item) =>
                                            item.id === p.id
                                              ? {
                                                  ...item,
                                                  chantLarge: Number(
                                                    e.target.value
                                                  ) as 0 | 1 | 2,
                                                }
                                              : item
                                          )
                                      )
                                    }
                                    className="px-1.5 py-1 text-[11px] bg-white border border-[#DCD9D0] rounded"
                                  >
                                    <option value={0}>0l</option>
                                    <option value={1}>1l</option>
                                    <option value={2}>2l</option>
                                  </select>
                                  <span
                                    className="text-[11px] font-mono text-[#6E6A61] whitespace-nowrap"
                                    dir="ltr"
                                  >
                                    {formatNumber(chantMl, 2)}ml
                                  </span>
                                </div>
                                <span
                                  className="hidden print:inline font-mono text-[11px]"
                                  dir="ltr"
                                >
                                  {formatChantCode(p.chantLong, p.chantLarge)} (
                                  {formatNumber(chantMl, 2)} ml)
                                </span>
                              </td>

                              <td
                                className="py-2 px-2 text-end font-mono tabular-nums whitespace-nowrap text-[#57534A]"
                                dir="ltr"
                              >
                                {formatNumber(surfM2, 2)} m²
                              </td>

                              <td className="no-print py-2 px-2 text-end">
                                <button
                                  type="button"
                                  onClick={() =>
                                    mutateCaissonPieces(
                                      card.caisson.id,
                                      card.pieces,
                                      (list) =>
                                        list.filter((item) => item.id !== p.id)
                                    )
                                  }
                                  aria-label={t('Supprimer', 'حذف')}
                                  className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          )}
        </section>

        {/* Doors / Façades Section */}
        {doorCards.length > 0 && (
          <section className="bg-white border border-[#E5E3DD] rounded-xl overflow-hidden print:rounded-none print:border-[#1C1B18] print-break-inside-avoid">
            <div className="px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD] flex flex-wrap items-center justify-between gap-2 print:border-[#1C1B18]">
              <h3 className="text-sm font-bold text-[#1C1B18]">
                {t(
                  `Façades & Portes du devis (${doorCards.filter((d) => d.included).length}/${doorCards.length})`,
                  `الأبواب والواجهات من الدوفي (${doorCards.filter((d) => d.included).length}/${doorCards.length})`
                )}
              </h3>

              {/* Global Door Cutting-Sheet Selector */}
              <div className="no-print flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[#57534A] font-medium me-1">
                  {t('Feuille portes (global) :', 'لوح الأبواب (للجميع) :')}
                </span>
                <button
                  type="button"
                  onClick={() => handleSetAllDoorsSheetMode('high_gloss')}
                  className={`px-2.5 py-1 rounded-md border font-semibold transition-colors ${
                    debitageState.defaultDoorSheetMode === 'high_gloss'
                      ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                      : 'bg-white text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                  }`}
                >
                  {t('High Gloss (feuille dédiée)', 'High Gloss (لوح خاص)')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllDoorsSheetMode('same_as_caisson')}
                  className={`px-2.5 py-1 rounded-md border font-semibold transition-colors ${
                    debitageState.defaultDoorSheetMode === 'same_as_caisson'
                      ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                      : 'bg-white text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                  }`}
                >
                  {t(
                    'Même panneau que le caisson / Niche',
                    'نفس لوح الصندوق / النيش'
                  )}
                </button>
              </div>

              {workType === 'niche' && (
                <span className="no-print text-[11px] font-medium px-2.5 py-0.5 rounded bg-[#FAF9F6] border border-[#C49A5C] text-[#9A6B32]">
                  {t(
                    'Mode Niche : sans portes par défaut (cochez pour inclure)',
                    'وضع نيش: بدون أبواب افتراضياً (فعّلها يدوياً إذا لزم)'
                  )}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E3DD] text-[11px] font-semibold uppercase tracking-wider text-[#57534A] bg-[#FAF9F6]">
                    <th className="no-print py-2 px-3 w-10 text-center">
                      {t('Incl.', 'تضمين')}
                    </th>
                    <th className="py-2 px-3 text-start">
                      {t('Façade / Porte', 'الباب / الواجهة')}
                    </th>
                    <th className="py-2 px-3 text-start">
                      {t('Matériau', 'المادة')}
                    </th>
                    <th className="py-2 px-2 text-end">
                      {t('Haut. (mm)', 'الارتفاع (مم)')}
                    </th>
                    <th className="py-2 px-2 text-end">
                      {t('Larg. (mm)', 'العرض (مم)')}
                    </th>
                    <th className="py-2 px-2 text-end">{t('Qté', 'الكمية')}</th>
                    <th className="py-2 px-2 text-end">
                      {t('Surface', 'المساحة')}
                    </th>
                    <th className="py-2 px-2 text-end">
                      {t('Part pan.', 'نسبة اللوح')}
                    </th>
                    <th className="py-2 px-3 text-end">
                      {t('Chant 4 côtés', 'شريط 4 جهات')}
                    </th>
                    {hasMaterialPrices && (
                      <th className="py-2 px-3 text-end">
                        {t('Coût mat.', 'التكلفة')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE5]">
                  {doorCards.map((d) => (
                    <tr
                      key={d.door.id}
                      className={
                        d.included
                          ? 'hover:bg-[#FAF9F6]'
                          : 'no-print opacity-50 bg-[#F8F7F4]'
                      }
                    >
                      <td className="no-print py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={d.included}
                          onChange={(e) =>
                            updateDoorOverride(d.door.id, {
                              included: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#C49A5C] rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3 font-medium text-[#1C1B18]">
                        {d.door.label}
                      </td>
                      <td className="py-2 px-3 text-[#57534A]">
                        <div className="no-print space-y-1">
                          <select
                            value={
                              doorOverrides[d.door.id]?.doorSheetMode ??
                              d.door.doorSheetMode ??
                              debitageState.defaultDoorSheetMode ??
                              (/high\s*gloss|acrylique/i.test(d.materialName)
                                ? 'high_gloss'
                                : 'same_as_caisson')
                            }
                            onChange={(e) =>
                              handleSetDoorSheetMode(
                                d.door.id,
                                e.target.value as DoorSheetMode
                              )
                            }
                            className="w-full max-w-[220px] px-2 py-1 text-[11px] font-medium bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                          >
                            <option value="high_gloss">
                              {t(
                                'High Gloss (feuille dédiée)',
                                'High Gloss (لوح خاص)'
                              )}
                            </option>
                            <option value="same_as_caisson">
                              {t(
                                'Même panneau que le caisson / Niche',
                                'نفس لوح الصندوق / النيش'
                              )}
                            </option>
                          </select>
                          <div className="text-[10px] text-[#6E6A61] truncate max-w-[220px]">
                            {d.materialName}
                          </div>
                        </div>
                        <span className="hidden print:inline">{d.materialName}</span>
                      </td>
                      <td className="py-2 px-2 text-end w-24">
                        <NumericInput
                          min={20}
                          minOnBlur={20}
                          fallbackOnBlur={700}
                          value={d.heightMm}
                          onChange={(val) =>
                            updateDoorOverride(d.door.id, { heightMm: val })
                          }
                          className="print:hidden w-20 px-2 py-1 text-end font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                        />
                        <span
                          className="hidden print:inline font-mono tabular-nums"
                          dir="ltr"
                        >
                          {d.heightMm}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-end w-24">
                        <NumericInput
                          min={20}
                          minOnBlur={20}
                          fallbackOnBlur={400}
                          value={d.widthMm}
                          onChange={(val) =>
                            updateDoorOverride(d.door.id, { widthMm: val })
                          }
                          className="print:hidden w-20 px-2 py-1 text-end font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                        />
                        <span
                          className="hidden print:inline font-mono tabular-nums"
                          dir="ltr"
                        >
                          {d.widthMm}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-end w-20">
                        <NumericInput
                          min={1}
                          minOnBlur={1}
                          fallbackOnBlur={1}
                          value={d.quantity}
                          onChange={(val) =>
                            updateDoorOverride(d.door.id, { quantity: val })
                          }
                          className="print:hidden w-16 px-2 py-1 text-end font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded"
                        />
                        <span
                          className="hidden print:inline font-mono font-semibold tabular-nums"
                          dir="ltr"
                        >
                          {d.quantity}
                        </span>
                      </td>
                      <td
                        className="py-2 px-2 text-end font-mono tabular-nums text-[#57534A]"
                        dir="ltr"
                      >
                        {formatNumber(d.netSurfaceM2, 2)} m²
                      </td>
                      <td
                        className="py-2 px-2 text-end font-mono tabular-nums text-[#9A6B32] print:text-[#1C1B18]"
                        dir="ltr"
                      >
                        {formatNumber(d.sheetFraction, 2)} pl.
                      </td>
                      <td
                        className="py-2 px-3 text-end font-mono tabular-nums text-[#57534A]"
                        dir="ltr"
                      >
                        {formatNumber(d.chantMl, 2)} ml
                      </td>
                      {hasMaterialPrices && (
                        <td
                          className="py-2 px-3 text-end font-mono font-semibold tabular-nums text-[#9A6B32] print:text-[#1C1B18]"
                          dir="ltr"
                        >
                          {formatMAD(d.totalMaterialCostMad)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Standalone Manual Pieces */}
        {manualPieces.length > 0 && (
          <section className="bg-white border border-[#E5E3DD] rounded-xl overflow-hidden print:rounded-none print:border-[#1C1B18] print-break-inside-avoid">
            <div className="px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD] flex items-center justify-between print:border-[#1C1B18]">
              <h3 className="text-sm font-bold text-[#1C1B18]">
                {t(
                  `Pièces manuelles atelier (${manualPieces.length})`,
                  `قطع مضافة يدوياً (${manualPieces.length})`
                )}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E3DD] text-[11px] font-semibold uppercase tracking-wider text-[#57534A] bg-[#FAF9F6]">
                    <th className="py-2 px-3 text-start">
                      {t('Origine', 'المصدر')}
                    </th>
                    <th className="py-2 px-3 text-start">
                      {t('Pièce', 'القطعة')}
                    </th>
                    <th className="py-2 px-3 text-start">
                      {t('Matériau', 'المادة')}
                    </th>
                    <th className="py-2 px-2 text-end">
                      {t('Long. (mm)', 'الطول (مم)')}
                    </th>
                    <th className="py-2 px-2 text-end">
                      {t('Larg. (mm)', 'العرض (مم)')}
                    </th>
                    <th className="py-2 px-2 text-end">{t('Qté', 'الكمية')}</th>
                    <th className="py-2 px-2 text-end">
                      {t('Chant PVC', 'الشريط PVC')}
                    </th>
                    <th className="no-print py-2 px-2 text-end w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE5]">
                  {manualPieces.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-2 px-3 text-[#57534A]">{p.sourceLabel}</td>
                      <td className="py-2 px-3 font-medium text-[#1C1B18]">
                        {p.partName}
                      </td>
                      <td className="py-2 px-3 text-[#57534A]">
                        {p.materialName}
                      </td>
                      <td className="py-2 px-2 text-end w-24">
                        <NumericInput
                          min={10}
                          minOnBlur={10}
                          fallbackOnBlur={100}
                          value={p.lengthMm}
                          onChange={(val) =>
                            handleUpdateManualPiece(p.id, { lengthMm: val })
                          }
                          className="print:hidden w-20 px-2 py-1 text-end font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                        />
                        <span className="hidden print:inline font-mono" dir="ltr">
                          {p.lengthMm}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-end w-24">
                        <NumericInput
                          min={10}
                          minOnBlur={10}
                          fallbackOnBlur={100}
                          value={p.widthMm}
                          onChange={(val) =>
                            handleUpdateManualPiece(p.id, { widthMm: val })
                          }
                          className="print:hidden w-20 px-2 py-1 text-end font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                        />
                        <span className="hidden print:inline font-mono" dir="ltr">
                          {p.widthMm}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-end w-20">
                        <NumericInput
                          min={1}
                          minOnBlur={1}
                          fallbackOnBlur={1}
                          value={p.quantity}
                          onChange={(val) =>
                            handleUpdateManualPiece(p.id, { quantity: val })
                          }
                          className="print:hidden w-16 px-2 py-1 text-end font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded"
                        />
                        <span className="hidden print:inline font-mono" dir="ltr">
                          {p.quantity}
                        </span>
                      </td>
                      <td
                        className="py-2 px-2 text-end font-mono tabular-nums text-[#57534A]"
                        dir="ltr"
                      >
                        {formatNumber(getPieceChantMl(p), 2)} ml
                      </td>
                      <td className="no-print py-2 px-2 text-end">
                        <button
                          type="button"
                          onClick={() => handleDeleteManualPiece(p.id)}
                          aria-label={t('Supprimer', 'حذف')}
                          className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 2D Cutting Diagram / Schéma de Découpe (Visible on Screen & Exported PDF) */}
        {cuttingLayouts.length > 0 && (
          <section className="space-y-4">
            <div className="px-4 py-3 bg-[#141311] text-[#F5F3EE] rounded-xl flex flex-wrap items-center justify-between gap-2 print:rounded-none print:bg-[#EFECE5] print:text-[#1C1B18] print:border print:border-[#1C1B18]">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                <LayoutGrid className="w-4 h-4 text-[#C49A5C] print:text-[#1C1B18]" />
                <span>
                  {t(
                    `Schéma de découpe 2D (${cuttingLayouts.length} plaque(s) optimisée(s))`,
                    `مخطط تقطيع الألواح 2D (${cuttingLayouts.length} لوح)`
                  )}
                </span>
              </div>
              <span
                className="text-[11px] font-mono text-[#C49A5C] print:text-[#1C1B18]"
                dir="ltr"
              >
                {settings.sheetLengthMm} × {settings.sheetWidthMm} mm · Trait de scie 4 mm
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {cuttingLayouts.map((sheet) => (
                <div
                  key={`${sheet.materialName}_${sheet.sheetIndex}`}
                  className="bg-white border border-[#DCD9D0] rounded-xl overflow-hidden print:rounded-none print:border-[#1C1B18] print-break-inside-avoid"
                >
                  <div className="px-3.5 py-2.5 bg-[#F8F7F4] border-b border-[#E5E3DD] flex flex-wrap items-center justify-between gap-2 text-xs print:border-[#1C1B18]">
                    <div>
                      <div className="font-bold text-[#1C1B18]">
                        {sheet.materialName} — {t('Plaque', 'لوح')} #{sheet.sheetIndex}
                      </div>
                      <div
                        className="text-[11px] font-mono text-[#57534A]"
                        dir="ltr"
                      >
                        {sheet.placements.length} pcs ·{' '}
                        {formatNumber(sheet.usedAreaM2, 2)} m² utilisés · Chute réelle :{' '}
                        {formatNumber(sheet.wastePercentReal, 1)}%
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#141311] text-[#C49A5C] print:bg-white print:text-[#1C1B18] print:border print:border-[#1C1B18]"
                      dir="ltr"
                    >
                      {sheet.sheetLengthMm} × {sheet.sheetWidthMm}
                    </span>
                  </div>

                  {sheet.oversizedPieces.length > 0 && (
                    <div className="px-3.5 py-2 bg-[#FEF2F2] border-b border-[#FECACA] text-[11px] text-[#991B1B] flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {t(
                          `${sheet.oversizedPieces.length} pièce(s) dépassent le format de plaque sélectionné (${sheet.sheetLengthMm}×${sheet.sheetWidthMm} mm).`,
                          `${sheet.oversizedPieces.length} قطعة أكبر من مقاس اللوح المحدد.`
                        )}
                      </span>
                    </div>
                  )}

                  <div className="p-3 bg-[#FAF9F6]" dir="ltr">
                    <svg
                      viewBox={`0 0 ${sheet.sheetLengthMm} ${sheet.sheetWidthMm}`}
                      className="w-full h-auto border border-[#141311] bg-[#EFECE5]"
                      role="img"
                      aria-label={`${sheet.materialName} Plaque ${sheet.sheetIndex}`}
                    >
                      {/* Sheet background */}
                      <rect
                        x={0}
                        y={0}
                        width={sheet.sheetLengthMm}
                        height={sheet.sheetWidthMm}
                        fill="#F4F1EA"
                      />

                      {sheet.placements.map((piece) => {
                        const canShowDims = piece.wMm >= 210 && piece.hMm >= 95;
                        const canShowName = piece.wMm >= 260 && piece.hMm >= 170;
                        const fontSize = Math.max(
                          28,
                          Math.min(46, Math.round(Math.min(piece.wMm, piece.hMm) * 0.22))
                        );
                        const shortPart = piece.partName
                          .replace(/\s*\([^)]*\)/g, '')
                          .slice(0, 18);

                        return (
                          <g key={piece.id}>
                            <title>
                              {`${piece.sourceLabel} — ${piece.partName} (${piece.origLengthMm}×${piece.origWidthMm} mm)${
                                piece.rotated ? ' [Pivotée 90°]' : ''
                              }`}
                            </title>
                            <rect
                              x={piece.xMm}
                              y={piece.yMm}
                              width={piece.wMm}
                              height={piece.hMm}
                              fill="#FFFFFF"
                              stroke="#141311"
                              strokeWidth={5}
                            />
                            {/* Gold front edge marker */}
                            <rect
                              x={piece.xMm}
                              y={piece.yMm}
                              width={piece.wMm}
                              height={Math.min(14, piece.hMm * 0.15)}
                              fill="#C49A5C"
                            />
                            {canShowDims && (
                              <text
                                x={piece.xMm + piece.wMm / 2}
                                y={
                                  piece.yMm +
                                  piece.hMm / 2 +
                                  (canShowName ? fontSize * 0.75 : fontSize * 0.32)
                                }
                                textAnchor="middle"
                                fill="#141311"
                                fontSize={fontSize}
                                fontFamily="monospace"
                                fontWeight="700"
                              >
                                {piece.origLengthMm}×{piece.origWidthMm}
                              </text>
                            )}
                            {canShowName && (
                              <text
                                x={piece.xMm + piece.wMm / 2}
                                y={piece.yMm + piece.hMm / 2 - fontSize * 0.45}
                                textAnchor="middle"
                                fill="#6E6A61"
                                fontSize={Math.max(24, Math.round(fontSize * 0.78))}
                                fontFamily="sans-serif"
                                fontWeight="600"
                              >
                                {shortPart}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </article>

      <SketchScannerModal
        isOpen={sketchScannerOpen}
        workType={workType}
        tariffs={tariffs}
        settings={settings}
        defaultBackType={debitageState.defaultBackType}
        onClose={() => setSketchScannerOpen(false)}
        onApplyImport={handleImportFromSketch}
      />

      <Configurator2DModal
        isOpen={configuratorOpen}
        initialWorkType={workType}
        initialBackType={debitageState.defaultBackType}
        editingItem={editingItem}
        isAdmin={isAdmin}
        tariffs={tariffs}
        settings={settings}
        onClose={() => {
          setConfiguratorOpen(false);
          setEditingItem(null);
        }}
        onSendToQuoteAndDebitage={handleSendFromConfigurator2D}
      />
    </div>
  );
};
