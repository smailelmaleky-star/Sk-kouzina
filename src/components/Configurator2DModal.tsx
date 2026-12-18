import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  CheckCircle2,
  DoorOpen,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
  X,
} from 'lucide-react';
import {
  BackMountMode,
  BlauerLine,
  CaissonLine,
  CaissonShape,
  CornerOrientation,
  CornerShelfMode,
  DebitageCaissonOverride,
  DebitageDoorOverride,
  DebitagePiece,
  DebitageSheetSettings,
  DoorLine,
  DoorSheetMode,
  HingeType,
  TariffCatalog,
  WorkType,
} from '../types/devis';
import { formatMAD, formatNumber } from '../utils/calculations';
import {
  HDF_BACK_MATERIAL,
  PANNEAU_8_BACK_MATERIAL,
  WORK_TYPE_RULES,
  computeBackDeductionMm,
  computeDebitageSummary,
  computeShelfLayoutMm,
  decomposeStructureToPieces,
  findHighGlossMaterial,
  formatChantCode,
  getBackPieceMaterialName,
  getDefaultBackMountMode,
  getPieceChantMl,
} from '../utils/debitage';
import { useLanguage } from '../utils/i18n';
import {
  FURNITURE_FINISH_PRESETS,
  FinishPresetId,
  findMaterialIdForFinish,
  resolveFinishFromMaterial,
} from '../utils/furnitureFinishes';
import {
  Export3DImageMeta,
  Furniture3DViewer,
  Furniture3DViewerHandle,
} from './Furniture3DViewer';
import { NumericInput } from './NumericInput';
import { ShelfHeightsEditor } from './ShelfHeightsEditor';

export type ConfiguratorWorkType = 'niche' | 'dressing' | 'placard' | 'cuisine';
export type ConfiguratorBackType = 'hdf_5mm' | 'panneau_8mm' | 'panneau_18mm' | 'none';
export type ConfiguratorDoorMode = 'none' | 'battante' | 'coulissante';
export type DoorMountType = 'applique' | 'encastree';
export type DoorOpeningDirection = 'left' | 'right' | 'alternating' | 'flap_down';
export type NicheMountType = 'murale' | 'apparente';

export interface ConfiguratorEditTarget {
  caisson: CaissonLine;
  override?: DebitageCaissonOverride;
  workType?: WorkType;
}

export interface Configurator2DPayload {
  workType: ConfiguratorWorkType;
  editingCaissonId?: string;
  caissons: CaissonLine[];
  overrides: Record<string, DebitageCaissonOverride>;
  doors: DoorLine[];
  doorOverrides: Record<string, DebitageDoorOverride>;
  blauerLines: BlauerLine[];
  verinQtyDelta: number;
}

interface ModuleLayoutSpec {
  index: number;
  modW: number;
  modInnerL: number;
  cols: ColumnSpec[];
  colIndices: number[];
  bayWidths: number[];
  dividersCount: number;
  totalShelves: number;
  totalDrawers: number;
  totalRails: number;
}

interface ColumnSpec {
  shelves: number;
  drawers: number;
  rails: number;
  shelfClearancesMm?: number[];
}

interface Configurator2DModalProps {
  isOpen: boolean;
  initialWorkType?: WorkType;
  initialBackType?: ConfiguratorBackType;
  editingItem?: ConfiguratorEditTarget | null;
  isAdmin?: boolean;
  tariffs: TariffCatalog;
  settings: DebitageSheetSettings;
  onClose: () => void;
  onSendToQuoteAndDebitage: (payload: Configurator2DPayload) => void;
}

const PRESET_DEFAULTS: Record<
  ConfiguratorWorkType,
  {
    labelFr: string;
    labelAr: string;
    widthMm: number;
    heightMm: number;
    depthMm: number;
    backType: ConfiguratorBackType;
    hasPlinthe100: boolean;
    columns: ColumnSpec[];
  }
> = {
  niche: {
    labelFr: 'Niche',
    labelAr: 'مكتبة / نيش',
    widthMm: 1200,
    heightMm: 2000,
    depthMm: 300,
    backType: 'none',
    hasPlinthe100: false,
    columns: [
      { shelves: 4, drawers: 0, rails: 0 },
      { shelves: 4, drawers: 0, rails: 0 },
    ],
  },
  dressing: {
    labelFr: 'Dressing',
    labelAr: 'خزانة / دريسينغ',
    widthMm: 1800,
    heightMm: 2400,
    depthMm: 600,
    backType: 'hdf_5mm',
    hasPlinthe100: false,
    columns: [
      { shelves: 4, drawers: 2, rails: 0 },
      { shelves: 1, drawers: 0, rails: 1 },
    ],
  },
  placard: {
    labelFr: 'Placard',
    labelAr: 'بلاكار',
    widthMm: 1200,
    heightMm: 2400,
    depthMm: 600,
    backType: 'hdf_5mm',
    hasPlinthe100: false,
    columns: [
      { shelves: 4, drawers: 0, rails: 0 },
      { shelves: 1, drawers: 0, rails: 1 },
    ],
  },
  cuisine: {
    labelFr: 'Cuisine',
    labelAr: 'مطبخ',
    widthMm: 800,
    heightMm: 700,
    depthMm: 560,
    backType: 'hdf_5mm',
    hasPlinthe100: true,
    columns: [{ shelves: 2, drawers: 0, rails: 0 }],
  },
};

function resolveInitialType(wt?: WorkType): ConfiguratorWorkType {
  if (wt === 'niche' || wt === 'dressing' || wt === 'placard' || wt === 'cuisine') return wt;
  return 'niche';
}

function mapCategoryToWorkType(category: CaissonLine['category'], fallback?: WorkType): ConfiguratorWorkType {
  if (category === 'niche') return 'niche';
  if (category === 'dressing') return 'dressing';
  if (category === 'placard') return 'placard';
  if (category === 'caissons_bas' || category === 'caissons_hauts' || category === 'colonnes') {
    return 'cuisine';
  }
  return resolveInitialType(fallback);
}

function buildColumnsFromCounts(dividers: number, totalShelves: number): ColumnSpec[] {
  const colCount = Math.max(1, Math.min(6, Math.round(dividers || 0) + 1));
  const safeShelves = Math.max(0, Math.round(totalShelves || 0));
  const base = Math.floor(safeShelves / colCount);
  let rem = safeShelves - base * colCount;
  return Array.from({ length: colCount }, () => {
    const extra = rem > 0 ? 1 : 0;
    if (rem > 0) rem -= 1;
    return { shelves: base + extra, drawers: 0, rails: 0 };
  });
}

export const Configurator2DModal: React.FC<Configurator2DModalProps> = ({
  isOpen,
  initialWorkType,
  initialBackType,
  editingItem = null,
  isAdmin = true,
  tariffs,
  settings,
  onClose,
  onSendToQuoteAndDebitage,
}) => {
  const { t } = useLanguage();

  const initialType = resolveInitialType(initialWorkType);
  const initialPreset = PRESET_DEFAULTS[initialType];

  const defaultMaterialId =
    tariffs.materials.find((m) => m.id === 'mat_latte_blanc')?.id ??
    tariffs.materials[0]?.id ??
    'mat_latte_blanc';

  const defaultDoorMaterialId =
    findHighGlossMaterial(tariffs)?.id ??
    tariffs.materials.find((m) => m.category === 'facade')?.id ??
    defaultMaterialId;

  const resolvedInitialBack: ConfiguratorBackType =
    initialBackType ?? initialPreset.backType;

  const [configType, setConfigType] = useState<ConfiguratorWorkType>(initialType);
  const [nicheMount, setNicheMount] = useState<NicheMountType>('murale');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [materialId, setMaterialId] = useState<string>(defaultMaterialId);
  const [widthMm, setWidthMm] = useState<number>(initialPreset.widthMm);
  const [heightMm, setHeightMm] = useState<number>(initialPreset.heightMm);
  const [depthMm, setDepthMm] = useState<number>(initialPreset.depthMm);
  const [thicknessMm, setThicknessMm] = useState<number>(
    settings.panelThicknessMm || 18
  );
  const [backType, setBackType] = useState<ConfiguratorBackType>(resolvedInitialBack);
  const [backMount, setBackMount] = useState<BackMountMode>(
    getDefaultBackMountMode(resolvedInitialBack)
  );
  const [hasPlinthe100, setHasPlinthe100] = useState<boolean>(
    initialPreset.hasPlinthe100
  );
  const [columns, setColumns] = useState<ColumnSpec[]>(initialPreset.columns);
  const [moduleCount, setModuleCount] = useState<number>(1);
  const [caissonShape, setCaissonShape] = useState<CaissonShape>('standard');
  const [cornerWing2Mm, setCornerWing2Mm] = useState<number>(1200);
  const [cornerOrientation, setCornerOrientation] = useState<CornerOrientation>('left');
  const [cornerShelfMode, setCornerShelfMode] = useState<CornerShelfMode>('l_shape');
  const [wing1ShelfCount, setWing1ShelfCount] = useState<number>(3);
  const [wing2ShelfCount, setWing2ShelfCount] = useState<number>(3);
  const [wing1ShelfClearancesMm, setWing1ShelfClearancesMm] = useState<number[] | undefined>(undefined);
  const [wing2ShelfClearancesMm, setWing2ShelfClearancesMm] = useState<number[] | undefined>(undefined);

  useEffect(() => {
    if (!isOpen) return;
    if (editingItem) {
      const { caisson, override, workType: wt } = editingItem;
      const mappedType = mapCategoryToWorkType(caisson.category, wt ?? initialWorkType);
      const nextW = Math.max(
        200,
        Math.round(override?.widthMm ?? (caisson.widthCm || 80) * 10)
      );
      const nextH = Math.max(
        200,
        Math.round(override?.heightMm ?? (caisson.heightCm || 70) * 10)
      );
      const nextP = Math.max(
        100,
        Math.round(override?.depthMm ?? (caisson.depthCm || 56) * 10)
      );
      const resolvedBack: ConfiguratorBackType =
        override?.backType ??
        caisson.backType ??
        (override?.withoutBack ?? caisson.withoutBack
          ? 'none'
          : mappedType === 'niche'
            ? 'none'
            : initialBackType ?? PRESET_DEFAULTS[mappedType].backType);
      const resolvedMount =
        override?.backMount ?? caisson.backMount ?? getDefaultBackMountMode(resolvedBack);
      const resolvedSliding = Boolean(
        override?.hasSlidingDoors ?? caisson.hasSlidingDoors
      );
      const resolvedDividers = override?.dividerCount ?? caisson.dividerCount ?? 0;
      const defaultShelves =
        mappedType === 'cuisine' && nextH < 1000 ? 2 : mappedType === 'niche' ? 4 : 2;
      const resolvedShelves =
        override?.shelfCount ?? caisson.shelfCount ?? defaultShelves;
      const detectedPlinthe =
        override?.hasPlinthe100 ??
        caisson.hasPlinthe100 ??
        Boolean(
          (override?.plintheHeightMm ?? caisson.plintheHeightMm ?? 0) > 0 ||
            override?.customPieces?.some((p) => p.partName.toLowerCase().includes('plinthe')) ||
            caisson.category === 'caissons_bas'
        );
      const matchedMat = tariffs.materials.find((m) => m.id === caisson.materialId);

      setConfigType(mappedType);
      setCustomTitle(caisson.label || '');
      if (matchedMat) setMaterialId(matchedMat.id);
      setWidthMm(nextW);
      setHeightMm(nextH);
      setDepthMm(nextP);
      setThicknessMm(settings.panelThicknessMm || 18);
      setBackType(resolvedBack);
      setBackMount(resolvedMount);
      setHasPlinthe100(mappedType !== 'niche' && detectedPlinthe);
      setModuleCount(Math.max(1, Math.min(4, override?.moduleCount ?? caisson.moduleCount ?? 1)));
      const savedShape: CaissonShape =
        (override?.caissonShape ?? caisson.caissonShape) === 'angle_l' &&
        (mappedType === 'dressing' || mappedType === 'placard')
          ? 'angle_l'
          : 'standard';
      setCaissonShape(savedShape);
      const savedL2 =
        override?.secondWidthMm ??
        (caisson.secondWidthCm && caisson.secondWidthCm > 0
          ? Math.round(caisson.secondWidthCm * 10)
          : nextW);
      setCornerWing2Mm(Math.max(400, savedL2));
      setCornerOrientation(override?.cornerOrientation ?? caisson.cornerOrientation ?? 'left');
      setCornerShelfMode(override?.cornerShelfMode ?? caisson.cornerShelfMode ?? 'l_shape');
      setWing1ShelfCount(override?.wing1ShelfCount ?? caisson.wing1ShelfCount ?? resolvedShelves);
      setWing2ShelfCount(override?.wing2ShelfCount ?? caisson.wing2ShelfCount ?? 3);
      setWing1ShelfClearancesMm(
        override?.wing1ShelfClearancesMm ?? caisson.wing1ShelfClearancesMm
      );
      setWing2ShelfClearancesMm(
        override?.wing2ShelfClearancesMm ?? caisson.wing2ShelfClearancesMm
      );
      const savedLayouts = override?.columnLayouts ?? caisson.columnLayouts;
      if (Array.isArray(savedLayouts) && savedLayouts.length > 0) {
        setColumns(
          savedLayouts.map((l) => ({
            shelves: l.shelves,
            drawers: l.drawers,
            rails: l.rails,
            shelfClearancesMm: l.shelfClearancesMm ? [...l.shelfClearancesMm] : undefined,
          }))
        );
      } else {
        const rebuiltCols = buildColumnsFromCounts(resolvedDividers, resolvedShelves);
        const savedClearances = override?.shelfClearancesMm ?? caisson.shelfClearancesMm;
        if (savedClearances && savedClearances.length > 0 && rebuiltCols.length > 0) {
          rebuiltCols[0] = {
            ...rebuiltCols[0],
            shelfClearancesMm: [...savedClearances],
          };
        }
        setColumns(rebuiltCols);
      }
      if (resolvedSliding) {
        setDoorMode('coulissante');
        setSlidingDoorCount(nextW >= 1800 ? 3 : 2);
      } else if (mappedType === 'niche') {
        setDoorMode('none');
      } else {
        setDoorMode('battante');
        setHingedDoorCount(nextW >= 1100 ? 3 : 2);
      }
      setViewMode('3d');
      setAllOpen3D(false);
      return;
    }

    if (initialBackType) {
      setBackType(initialBackType);
      setBackMount(getDefaultBackMountMode(initialBackType));
    }
  }, [isOpen, editingItem, initialBackType, initialWorkType, settings.panelThicknessMm, tariffs.materials]);

  // Doors configuration state
  const [doorMode, setDoorMode] = useState<ConfiguratorDoorMode>(
    initialType === 'niche' ? 'none' : initialType === 'placard' ? 'battante' : 'coulissante'
  );
  const [doorMount, setDoorMount] = useState<DoorMountType>('applique');
  const [openingDirection, setOpeningDirection] = useState<DoorOpeningDirection>('alternating');
  const [doorSheetMode, setDoorSheetMode] = useState<DoorSheetMode>('high_gloss');
  const [doorMaterialId, setDoorMaterialId] = useState<string>(defaultDoorMaterialId);
  const [hingedDoorCount, setHingedDoorCount] = useState<number>(2);
  const [doorGapMm, setDoorGapMm] = useState<number>(3);
  const [hingeType, setHingeType] = useState<HingeType>('samble');
  const [slidingDoorCount, setSlidingDoorCount] = useState<number>(2);
  const [slidingOverlapMm, setSlidingOverlapMm] = useState<number>(30);
  const [slidingRailPriceMad, setSlidingRailPriceMad] = useState<number>(0);

  // Interactive 2D / 3D & Finish state
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('3d');
  const [allOpen3D, setAllOpen3D] = useState<boolean>(false);
  const [finishScope, setFinishScope] = useState<'both' | 'caisson' | 'doors'>('both');
  const viewer3DRef = useRef<Furniture3DViewerHandle | null>(null);
  const pendingExportRef = useRef<boolean>(false);

  const selectedMaterialObj = tariffs.materials.find((m) => m.id === materialId);
  const selectedMaterialLabel =
    selectedMaterialObj?.label ?? 'Latté Mélaminé 18mm';

  const effectiveDoorMaterialId =
    doorSheetMode === 'same_as_caisson' ? materialId : doorMaterialId;

  const selectedDoorMaterialObj = tariffs.materials.find(
    (m) => m.id === effectiveDoorMaterialId
  );
  const selectedDoorMaterialLabel =
    selectedDoorMaterialObj?.label ?? 'Façade sur mesure';

  const caissonFinish = useMemo(
    () => resolveFinishFromMaterial(materialId, tariffs.materials),
    [materialId, tariffs.materials]
  );

  const doorFinish = useMemo(
    () => resolveFinishFromMaterial(effectiveDoorMaterialId, tariffs.materials),
    [effectiveDoorMaterialId, tariffs.materials]
  );

  const handleSelectFinishSwatch = (presetId: FinishPresetId) => {
    const matchedMatId = findMaterialIdForFinish(presetId, tariffs.materials);
    if (!matchedMatId) return;

    if (finishScope === 'caisson') {
      setMaterialId(matchedMatId);
      return;
    }
    if (finishScope === 'doors') {
      if (doorMode === 'none') {
        setMaterialId(matchedMatId);
      } else {
        setDoorMaterialId(matchedMatId);
      }
      return;
    }

    // Scope 'both': glass vitrine applies cleanly to doors (or open niche shelves if no doors)
    if (presetId === 'verre_fume' && doorMode !== 'none') {
      setDoorMaterialId(matchedMatId);
      return;
    }
    setMaterialId(matchedMatId);
    setDoorMaterialId(matchedMatId);
  };

  const handleSelectBackType = (nextBack: ConfiguratorBackType) => {
    setBackType(nextBack);
    setBackMount(getDefaultBackMountMode(nextBack));
  };

  const handleSelectType = (nextType: ConfiguratorWorkType) => {
    const p = PRESET_DEFAULTS[nextType];
    setConfigType(nextType);
    setWidthMm(p.widthMm);
    setHeightMm(p.heightMm);
    setDepthMm(p.depthMm);
    if (nextType === 'niche' && !initialBackType) {
      setBackType('none');
      setBackMount(getDefaultBackMountMode('none'));
    } else if (backType === 'none' && nextType !== 'niche') {
      const nextB = initialBackType ?? p.backType;
      setBackType(nextB);
      setBackMount(getDefaultBackMountMode(nextB));
    }
    setColumns(p.columns.map((c) => ({ ...c })));
    setModuleCount(1);
    if (nextType !== 'dressing' && nextType !== 'placard') {
      setCaissonShape('standard');
    }
    setHasPlinthe100(p.hasPlinthe100);
    if (nextType === 'niche') {
      setDoorMode('none');
    } else if (nextType === 'placard' || nextType === 'cuisine') {
      setDoorMode('battante');
      setHingedDoorCount(2);
    } else {
      setDoorMode('coulissante');
      setSlidingDoorCount(2);
    }
  };

  const isCornerL =
    (configType === 'dressing' || configType === 'placard') &&
    caissonShape === 'angle_l';

  const handleSelectModuleCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(4, nextCount));
    setModuleCount(clamped);
    if (clamped > 1 && columns.length < clamped) {
      setColumns((prev) => {
        const last = prev[prev.length - 1] ?? { shelves: 3, drawers: 0, rails: 0 };
        const next = [...prev];
        while (next.length < clamped) {
          next.push({ ...last });
        }
        return next;
      });
    }
  };

  const effectiveModuleCount =
    configType === 'niche' || isCornerL
      ? 1
      : Math.max(1, Math.min(4, moduleCount));

  const handleColumnCountDelta = (delta: -1 | 1) => {
    setColumns((prev) => {
      const minCols = effectiveModuleCount;
      const nextCount = Math.max(minCols, Math.min(6, prev.length + delta));
      if (nextCount === prev.length) return prev;
      if (nextCount < prev.length) {
        return prev.slice(0, nextCount);
      }
      const last = prev[prev.length - 1] ?? { shelves: 3, drawers: 0, rails: 0 };
      return [...prev, { ...last }];
    });
  };

  const updateColumn = (index: number, patch: Partial<ColumnSpec>) => {
    setColumns((prev) =>
      prev.map((col, idx) => (idx === index ? { ...col, ...patch } : col))
    );
  };

  const E = Math.max(
    10,
    Math.min(40, Number.isFinite(thicknessMm) ? Math.round(thicknessMm) : 18)
  );
  const safeL = Math.max(200, Math.round(widthMm || 0));
  const safeH = Math.max(200, Math.round(heightMm || 0));
  const safeP = Math.max(100, Math.round(depthMm || 0));
  const colsCount = Math.max(1, columns.length);
  const dividersCount = colsCount - 1;
  const innerL = Math.max(20, safeL - 2 * E);
  const innerH = Math.max(20, safeH - 2 * E);

  // Split total width & columns cleanly across 1 or N independent caissons (modules)
  const moduleSpecs: ModuleLayoutSpec[] = useMemo(() => {
    const count = effectiveModuleCount;
    const baseW = Math.floor(safeL / count);
    const remW = safeL - baseW * count;
    const baseCols = Math.floor(columns.length / count);
    const remCols = columns.length % count;

    const specs: ModuleLayoutSpec[] = [];
    let colCursor = 0;

    for (let m = 0; m < count; m += 1) {
      const modW = Math.max(200, baseW + (m < remW ? 1 : 0));
      const modInnerL = Math.max(20, modW - 2 * E);
      const takeCols = Math.max(1, baseCols + (m < remCols ? 1 : 0));
      const slice: ColumnSpec[] = [];
      const colIndices: number[] = [];

      for (let c = 0; c < takeCols; c += 1) {
        if (colCursor < columns.length) {
          slice.push(columns[colCursor]);
          colIndices.push(colCursor);
          colCursor += 1;
        } else {
          const fallback = columns[columns.length - 1] ?? {
            shelves: 3,
            drawers: 0,
            rails: 0,
          };
          slice.push(fallback);
          colIndices.push(columns.length - 1);
        }
      }

      const totalBaySpace = Math.max(
        slice.length * 40,
        modW - (slice.length + 1) * E
      );
      const baseBay = Math.floor(totalBaySpace / slice.length);
      const remBay = totalBaySpace - baseBay * slice.length;
      const bayWidths = slice.map((_, idx) => baseBay + (idx < remBay ? 1 : 0));

      specs.push({
        index: m,
        modW,
        modInnerL,
        cols: slice,
        colIndices,
        bayWidths,
        dividersCount: Math.max(0, slice.length - 1),
        totalShelves: slice.reduce((s, col) => s + col.shelves, 0),
        totalDrawers: slice.reduce((s, col) => s + col.drawers, 0),
        totalRails: slice.reduce((s, col) => s + col.rails, 0),
      });
    }

    return specs;
  }, [effectiveModuleCount, safeL, E, columns]);

  const bayWidthsMm = useMemo(() => {
    const map: number[] = new Array(columns.length).fill(0);
    moduleSpecs.forEach((mod) => {
      mod.colIndices.forEach((globalIdx, localIdx) => {
        map[globalIdx] = mod.bayWidths[localIdx] ?? 0;
      });
    });
    return map;
  }, [moduleSpecs, columns.length]);

  const effectiveLabel =
    customTitle.trim() ||
    `${PRESET_DEFAULTS[configType].labelFr.toUpperCase()} ${safeH}×${safeL}×${safeP}`;

  const isNicheAssembly = configType === 'niche';

  // Doors & Hardware Geometry
  const doorSpec = useMemo(() => {
    if (doorMode === 'none') {
      return {
        mode: 'none' as const,
        mount: doorMount,
        opening: openingDirection,
        count: 0,
        doorW: 0,
        doorH: 0,
        gapMm: 0,
        overlapMm: 0,
        hingesPerDoor: 0,
        totalHinges: 0,
        totalVerins: 0,
        railCount: 0,
        railLengthMm: 0,
        totalRailMl: 0,
      };
    }
    if (doorMode === 'battante') {
      const count = Math.max(1, Math.min(8, Math.round(hingedDoorCount || 1)));
      const gap = Math.max(0, Math.min(15, Math.round(doorGapMm ?? 3)));
      // Pose encastrée (لداخل): déduit 2×E (montants) + jeu sur largeur et hauteur
      const spanW = doorMount === 'encastree' ? innerL : safeL;
      const spanH = doorMount === 'encastree' ? innerH : safeH;
      const doorW = Math.max(80, Math.round((spanW - count * gap) / count));
      const doorH = Math.max(100, spanH - gap);
      // 3 ou 4 charnières par porte selon la hauteur (ou largeur pour abattant)
      const refDim = openingDirection === 'flap_down' ? doorW : safeH;
      const hingesPerDoor = refDim <= 1600 ? 3 : 4;
      const totalVerins = openingDirection === 'flap_down' ? count * 2 : 0;
      return {
        mode: 'battante' as const,
        mount: doorMount,
        opening: openingDirection,
        count,
        doorW,
        doorH,
        gapMm: gap,
        overlapMm: 0,
        hingesPerDoor,
        totalHinges: count * hingesPerDoor,
        totalVerins,
        railCount: 0,
        railLengthMm: 0,
        totalRailMl: 0,
      };
    }
    // Portes coulissantes (inside frame opening with top/bottom rail clearance 40mm + overlap)
    const count = Math.max(2, Math.min(4, Math.round(slidingDoorCount || 2)));
    const overlap = Math.max(0, Math.min(80, Math.round(slidingOverlapMm ?? 30)));
    const railClearanceMm = 40;
    const doorW = Math.max(
      150,
      Math.round((innerL + (count - 1) * overlap) / count)
    );
    const doorH = Math.max(150, innerH - railClearanceMm);
    const railLengthMm = innerL;
    return {
      mode: 'coulissante' as const,
      mount: 'encastree' as const,
      opening: 'alternating' as const,
      count,
      doorW,
      doorH,
      gapMm: 0,
      overlapMm: overlap,
      hingesPerDoor: 0,
      totalHinges: 0,
      totalVerins: 0,
      railCount: 2,
      railLengthMm,
      totalRailMl: (2 * railLengthMm) / 1000,
    };
  }, [
    doorMode,
    doorMount,
    openingDirection,
    hingedDoorCount,
    doorGapMm,
    slidingDoorCount,
    slidingOverlapMm,
    safeL,
    safeH,
    innerL,
    innerH,
  ]);

  // Decompose full carpentry cutting list per independent module with E=18mm, back & sliding rail deductions
  const {
    modulePieceLists,
    structurePieces,
    previewPieces,
    totalShelves,
    totalDrawers,
    totalRails,
  } = useMemo(() => {
    const prefix = `cfg2d_${configType}`;

    const backThicknessMm = computeBackDeductionMm(backType, backMount, E);
    const slidingDeductionMm = doorMode === 'coulissante' ? 100 : 0;
    // Exterior sides, Fond bas & Plafond ALWAYS keep full depth P;
    // ONLY Montants intermédiaires, Étagères & tiroirs lose sliding rail setback (100mm) + back deduction (18mm).
    const interiorDepth = Math.max(40, safeP - slidingDeductionMm - backThicknessMm);
    const interiorDedSuffix =
      slidingDeductionMm > 0
        ? ` · P - ${slidingDeductionMm}mm rail${backThicknessMm > 0 ? ` - ${backThicknessMm}mm` : ''}`
        : backThicknessMm > 0
          ? ` · P - ${backThicknessMm}mm`
          : '';

    let shelvesAcc = 0;
    let drawersAcc = 0;
    let railsAcc = 0;

    const perModuleLists: DebitagePiece[][] = moduleSpecs.map((mod) => {
      if (isCornerL) {
        const l1 = Math.max(400, safeL);
        const l2 = Math.max(400, Math.round(cornerWing2Mm || safeL));
        const totalLSh =
          cornerShelfMode === 'per_wing'
            ? wing1ShelfCount + wing2ShelfCount
            : mod.cols[0]?.shelves ?? 0;
        shelvesAcc += totalLSh;
        const cornerPieces = decomposeStructureToPieces({
          idPrefix: `${prefix}_angle`,
          sourceLabel: effectiveLabel,
          category: WORK_TYPE_RULES[configType].defaultCategory,
          materialName: selectedMaterialLabel,
          H: safeH,
          L: l1,
          P: safeP,
          quantity: 1,
          panelThicknessMm: E,
          topStyle: 'plafond',
          shelfCount: mod.cols[0]?.shelves ?? 0,
          dividerCount: 0,
          withoutBack: backType === 'none',
          backType,
          backMount,
          hasSlidingDoors: doorMode === 'coulissante',
          moduleCount: 1,
          caissonShape: 'angle_l',
          secondWidthMm: l2,
          cornerOrientation,
          cornerShelfMode,
          wing1ShelfCount,
          wing2ShelfCount,
        });
        if (!isNicheAssembly && hasPlinthe100) {
          cornerPieces.push(
            {
              id: `${prefix}_angle_plinthe_1`,
              sourceType: 'caisson',
              sourceLabel: effectiveLabel,
              partName: 'Plinthe 100mm Coin L — Aile 1',
              materialName: selectedMaterialLabel,
              lengthMm: Math.max(100, l1 - safeP),
              widthMm: 100,
              quantity: 1,
              chantLong: 1,
              chantLarge: 0,
            },
            {
              id: `${prefix}_angle_plinthe_2`,
              sourceType: 'caisson',
              sourceLabel: effectiveLabel,
              partName: 'Plinthe 100mm Coin L — Aile 2',
              materialName: selectedMaterialLabel,
              lengthMm: Math.max(100, l2 - safeP),
              widthMm: 100,
              quantity: 1,
              chantLong: 1,
              chantLarge: 0,
            }
          );
        }
        return cornerPieces;
      }
      const modPieces: DebitagePiece[] = [];
      const modTag =
        effectiveModuleCount > 1 ? `Caisson ${mod.index + 1}/${effectiveModuleCount}` : '';
      const modLabel =
        effectiveModuleCount > 1
          ? `${effectiveLabel} (${modTag} · L=${mod.modW}mm)`
          : effectiveLabel;
      const modPrefix =
        effectiveModuleCount > 1 ? `${prefix}_m${mod.index}` : prefix;

      if (isNicheAssembly) {
        // Assemblage Niche / مكتبة : Traverses haut & bas sur pleine longueur L, montants entre les deux (H - 2*E)
        const nicheTopBottomChantLarge: 0 | 2 = nicheMount === 'apparente' ? 2 : 0;
        modPieces.push({
          id: `${modPrefix}_haut_bas`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName:
            nicheMount === 'apparente'
              ? `2 Traverses Plafond & Fond bas (L=${mod.modW}mm · apparente 1L+2l)`
              : `2 Traverses Plafond & Fond bas (pleine L = ${mod.modW}mm)`,
          materialName: selectedMaterialLabel,
          lengthMm: mod.modW,
          widthMm: safeP,
          quantity: 2,
          chantLong: 1,
          chantLarge: nicheTopBottomChantLarge,
        });

        modPieces.push({
          id: `${modPrefix}_cotes`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName: `2 Montants extérieurs / Côtés (H - 2×${E})`,
          materialName: selectedMaterialLabel,
          lengthMm: innerH,
          widthMm: safeP,
          quantity: 2,
          chantLong: 1,
          chantLarge: 0,
        });
      } else {
        // Assemblage standard (Dressing / Placard) : 2 Montants extérieurs pleine H, traverses (L_caisson - 2*E), pleine P
        modPieces.push({
          id: `${modPrefix}_cotes`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName:
            effectiveModuleCount > 1
              ? `2 Montants extérieurs / Côtés (${modTag} · pleine H)`
              : '2 Montants extérieurs / Côtés (pleine H)',
          materialName: selectedMaterialLabel,
          lengthMm: safeH,
          widthMm: safeP,
          quantity: 2,
          chantLong: 1,
          chantLarge: 0,
        });

        modPieces.push({
          id: `${modPrefix}_haut_bas`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName:
            effectiveModuleCount > 1
              ? `2 Traverses Plafond & Fond bas (${modTag} · L=${mod.modW} - 2×${E})`
              : `2 Traverses Plafond & Fond bas (L - 2×${E})`,
          materialName: selectedMaterialLabel,
          lengthMm: mod.modInnerL,
          widthMm: safeP,
          quantity: 2,
          chantLong: 1,
          chantLarge: 0,
        });
      }

      if (mod.dividersCount > 0) {
        modPieces.push({
          id: `${modPrefix}_montants_int`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName: `${mod.dividersCount} Montant(s) intermédiaire(s) (${modTag ? `${modTag} · ` : ''}H - 2×${E}${interiorDedSuffix})`,
          materialName: selectedMaterialLabel,
          lengthMm: innerH,
          widthMm: interiorDepth,
          quantity: mod.dividersCount,
          chantLong: 1,
          chantLarge: 0,
        });
      }

      // Étagères & Tiroirs par colonne du module (profondeur réduite du rail coulissant et/ou du fond arrière)
      mod.cols.forEach((col, localIdx) => {
        const bayW = mod.bayWidths[localIdx] ?? Math.round(mod.modInnerL / mod.cols.length);
        const globalColNum = (mod.colIndices[localIdx] ?? localIdx) + 1;
        shelvesAcc += col.shelves;
        drawersAcc += col.drawers;
        railsAcc += col.rails;

        if (col.shelves > 0) {
          const shelfL = backType === 'none' ? bayW : Math.max(20, bayW - 2);
          modPieces.push({
            id: `${modPrefix}_etag_col_${localIdx}`,
            sourceType: 'caisson',
            sourceLabel: modLabel,
            partName:
              colsCount > 1
                ? `Étagères Col.${globalColNum} (${bayW}mm${interiorDedSuffix})`
                : slidingDeductionMm > 0 || backThicknessMm > 0
                  ? `Étagères intérieures (${interiorDedSuffix.replace(/^ · /, '')})`
                  : `Étagères intérieures`,
            materialName: selectedMaterialLabel,
            lengthMm: shelfL,
            widthMm: interiorDepth,
            quantity: col.shelves,
            chantLong: 1,
            chantLarge: 0,
          });
        }

        if (col.drawers > 0) {
          const drawerFrontW = Math.max(60, bayW - 4);
          const drawerFrontH = 180;
          const drawerDepth = Math.max(120, Math.min(500, interiorDepth - 40));
          const drawerBoxInnerW = Math.max(40, bayW - 26 - 2 * E);

          modPieces.push({
            id: `${modPrefix}_tir_face_${localIdx}`,
            sourceType: 'caisson',
            sourceLabel: modLabel,
            partName:
              colsCount > 1
                ? `Façades tiroirs Col.${globalColNum}`
                : `Façades tiroirs`,
            materialName: selectedMaterialLabel,
            lengthMm: drawerFrontW,
            widthMm: drawerFrontH,
            quantity: col.drawers,
            chantLong: 2,
            chantLarge: 2,
          });

          modPieces.push({
            id: `${modPrefix}_tir_cotes_${localIdx}`,
            sourceType: 'caisson',
            sourceLabel: modLabel,
            partName:
              colsCount > 1
                ? `Côtés caisses tiroirs Col.${globalColNum}`
                : `Côtés caisses tiroirs`,
            materialName: selectedMaterialLabel,
            lengthMm: drawerDepth,
            widthMm: 140,
            quantity: col.drawers * 2,
            chantLong: 1,
            chantLarge: 0,
          });

          modPieces.push({
            id: `${modPrefix}_tir_dos_${localIdx}`,
            sourceType: 'caisson',
            sourceLabel: modLabel,
            partName:
              colsCount > 1
                ? `Dos & Avant tiroirs Col.${globalColNum}`
                : `Dos & Avant tiroirs`,
            materialName: selectedMaterialLabel,
            lengthMm: drawerBoxInnerW,
            widthMm: 140,
            quantity: col.drawers * 2,
            chantLong: 1,
            chantLarge: 0,
          });

          modPieces.push({
            id: `${modPrefix}_tir_fond_${localIdx}`,
            sourceType: 'caisson',
            sourceLabel: modLabel,
            partName:
              colsCount > 1
                ? `Fonds tiroirs HDF 5mm Col.${globalColNum}`
                : `Fonds tiroirs HDF 5mm`,
            materialName: HDF_BACK_MATERIAL,
            lengthMm: Math.max(40, drawerDepth - 10),
            widthMm: Math.max(40, drawerBoxInnerW + 10),
            quantity: col.drawers,
            chantLong: 0,
            chantLarge: 0,
          });
        }
      });

      // Fond arrière propre à ce module (encastré 18mm = (H - 2*E) x (L_caisson - 2*E))
      if (backType === 'hdf_5mm') {
        modPieces.push({
          id: `${modPrefix}_fond_hdf`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName:
            backMount === 'applique'
              ? `1 Fond arrière HDF 5mm (${modTag ? `${modTag} · ` : ''}en applique · H-4 × L-4)`
              : `1 Fond arrière HDF 5mm (${modTag ? `${modTag} · ` : ''}encastré · H-4 × L-4)`,
          materialName: getBackPieceMaterialName('hdf_5mm', selectedMaterialLabel, E),
          lengthMm: Math.max(40, safeH - 4),
          widthMm: Math.max(40, mod.modW - 4),
          quantity: 1,
          chantLong: 0,
          chantLarge: 0,
        });
      } else if (backType === 'panneau_8mm') {
        const isRainure = backMount === 'rainure';
        modPieces.push({
          id: `${modPrefix}_fond_8mm`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName: isRainure
            ? `1 Fond arrière Panneau 8mm (${modTag ? `${modTag} · ` : ''}en rainure · H-${2 * E - 10} × L-${2 * E - 10})`
            : `1 Fond arrière Panneau 8mm (${modTag ? `${modTag} · ` : ''}en applique · H-4 × L-4)`,
          materialName: getBackPieceMaterialName('panneau_8mm', selectedMaterialLabel, E),
          lengthMm: isRainure ? Math.max(40, innerH + 10) : Math.max(40, safeH - 4),
          widthMm: isRainure ? Math.max(40, mod.modInnerL + 10) : Math.max(40, mod.modW - 4),
          quantity: 1,
          chantLong: 0,
          chantLarge: 0,
        });
      } else if (backType === 'panneau_18mm') {
        modPieces.push({
          id: `${modPrefix}_fond_pan`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName: `1 Fond arrière Panneau ${E}mm (${modTag ? `${modTag} · ` : ''}H-${2 * E} × L-${2 * E})`,
          materialName: getBackPieceMaterialName('panneau_18mm', selectedMaterialLabel, E),
          lengthMm: innerH,
          widthMm: mod.modInnerL,
          quantity: 1,
          chantLong: 0,
          chantLarge: 0,
        });
      }

      if (!isNicheAssembly && hasPlinthe100) {
        modPieces.push({
          id: `${modPrefix}_plinthe_100`,
          sourceType: 'caisson',
          sourceLabel: modLabel,
          partName: `Plinthe 100mm (${modTag ? `${modTag} · ` : ''}façade)`,
          materialName: selectedMaterialLabel,
          lengthMm: mod.modW,
          widthMm: 100,
          quantity: 1,
          chantLong: 1,
          chantLarge: 0,
        });
      }

      return modPieces;
    });

    const flatStructure = perModuleLists.flat();

    const dPieces: DebitagePiece[] = [];
    const hingeLabel =
      hingeType === 'samble'
        ? 'Simple'
        : hingeType === 'demi_coude'
          ? 'Demi-coudée'
          : 'Coudée';
    if (doorSpec.mode === 'battante') {
      const mountTag = doorSpec.mount === 'encastree' ? 'Encastrée' : 'Sur chant';
      const openTag =
        doorSpec.opening === 'flap_down'
          ? ' · Abattant bas'
          : doorSpec.opening === 'left'
            ? ' · Ouv. gauche'
            : doorSpec.opening === 'right'
              ? ' · Ouv. droite'
              : '';
      dPieces.push({
        id: `${prefix}_portes_battantes`,
        sourceType: 'door',
        sourceLabel: effectiveLabel,
        partName: `Portes battantes (${mountTag}${openTag} · jeu ${doorSpec.gapMm}mm · 4 faces Chant)`,
        materialName: selectedDoorMaterialLabel,
        lengthMm: doorSpec.doorH,
        widthMm: doorSpec.doorW,
        quantity: doorSpec.count,
        chantLong: 2,
        chantLarge: 2,
        note:
          doorSpec.totalVerins > 0
            ? `${doorSpec.totalHinges} charn. ${hingeLabel} + ${doorSpec.totalVerins} vérins`
            : `${doorSpec.totalHinges} charnières ${hingeLabel}`,
      });
    } else if (doorSpec.mode === 'coulissante') {
      dPieces.push({
        id: `${prefix}_portes_coulissantes`,
        sourceType: 'door',
        sourceLabel: effectiveLabel,
        partName: `Portes coulissantes (chev. ${doorSpec.overlapMm}mm · 4 faces Chant)`,
        materialName: selectedDoorMaterialLabel,
        lengthMm: doorSpec.doorH,
        widthMm: doorSpec.doorW,
        quantity: doorSpec.count,
        chantLong: 2,
        chantLarge: 2,
        note: `2 rails ${doorSpec.railLengthMm}mm (${formatNumber(doorSpec.totalRailMl, 2)} ml)`,
      });
    }

    return {
      modulePieceLists: perModuleLists,
      structurePieces: flatStructure,
      previewPieces: [...flatStructure, ...dPieces],
      totalShelves: shelvesAcc,
      totalDrawers: drawersAcc,
      totalRails: railsAcc,
    };
  }, [
    configType,
    isNicheAssembly,
    nicheMount,
    effectiveLabel,
    effectiveModuleCount,
    moduleSpecs,
    selectedMaterialLabel,
    selectedDoorMaterialLabel,
    safeL,
    safeH,
    safeP,
    E,
    innerH,
    backType,
    backMount,
    colsCount,
    doorMode,
    doorSpec,
    hingeType,
    isCornerL,
    cornerWing2Mm,
    cornerOrientation,
    cornerShelfMode,
    wing1ShelfCount,
    wing2ShelfCount,
    hasPlinthe100,
  ]);

  const effectiveSettings = useMemo(
    () => ({ ...settings, panelThicknessMm: E }),
    [settings, E]
  );

  const summary = useMemo(
    () => computeDebitageSummary(previewPieces, effectiveSettings),
    [previewPieces, effectiveSettings]
  );

  const hasPrices =
    (settings.panelPriceMad ?? 0) > 0 || (settings.chantPricePerMlMad ?? 0) > 0;

  const buildExportMeta = (): Export3DImageMeta => {
    const finishText =
      doorMode !== 'none' && doorFinish.id !== caissonFinish.id
        ? `Caisson: ${caissonFinish.labelFr} · Façades: ${doorFinish.labelFr}`
        : caissonFinish.labelFr;
    const hwParts: string[] = [];
    if (effectiveModuleCount > 1) {
      hwParts.push(`${effectiveModuleCount} caissons indép.`);
    }
    if (doorSpec.mode === 'battante') {
      hwParts.push(
        `${doorSpec.count} porte(s) battante(s) · ${doorSpec.totalHinges} charn.`
      );
    } else if (doorSpec.mode === 'coulissante') {
      hwParts.push(`${doorSpec.count} portes coulissantes (rail -100mm)`);
    } else {
      hwParts.push('Structure ouverte');
    }
    if (totalDrawers > 0) hwParts.push(`${totalDrawers} tiroir(s)`);
    if (totalRails > 0) hwParts.push(`${totalRails} tringle(s)`);

    return {
      title: effectiveLabel,
      workTypeLabel: isCornerL
        ? `${PRESET_DEFAULTS[configType].labelFr} — Coin L (${cornerOrientation === 'left' ? 'Gauche' : 'Droite'})`
        : PRESET_DEFAULTS[configType].labelFr,
      dimensionsText: isCornerL
        ? `H ${safeH} × L1 ${safeL} × L2 ${cornerWing2Mm} × P ${safeP} mm · Ep. ${E}mm`
        : `H ${safeH} × L ${safeL} × P ${safeP} mm · Ep. ${E}mm`,
      finishText,
      hardwareText: hwParts.join(' · '),
      workshopName: tariffs.workshopName?.trim() || 'ATELIER SUR MESURE',
      workshopSubtitle: tariffs.workshopSubtitle?.trim() || 'Cuisine & Dressing sur mesure',
      workshopPhone: tariffs.workshopPhone || '',
    };
  };

  useEffect(() => {
    if (viewMode === '3d' && pendingExportRef.current) {
      pendingExportRef.current = false;
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          viewer3DRef.current?.exportHighResPng(buildExportMeta());
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }
  });

  const handleExport3DImage = () => {
    if (viewMode === '3d' && viewer3DRef.current) {
      viewer3DRef.current.exportHighResPng(buildExportMeta());
    } else {
      pendingExportRef.current = true;
      setViewMode('3d');
    }
  };

  if (!isOpen) return null;

  const handleConfirmSend = () => {
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const rules = WORK_TYPE_RULES[configType];

    const caissons: CaissonLine[] = [];
    const overrides: Record<string, DebitageCaissonOverride> = {};

    moduleSpecs.forEach((mod, mIdx) => {
      const caissonId =
        effectiveModuleCount > 1
          ? `c_cfg2d_${stamp}_m${mIdx + 1}`
          : `c_cfg2d_${stamp}`;
      const modLabel =
        effectiveModuleCount > 1
          ? `${effectiveLabel} — Caisson ${mIdx + 1}/${effectiveModuleCount} (L=${mod.modW}mm)`
          : effectiveLabel;

      const modPieces = (modulePieceLists[mIdx] ?? []).map((p) => ({
        ...p,
        id: `${caissonId}_${p.id}`,
        sourceId: caissonId,
        sourceLabel: modLabel,
      }));

      const preservedCategory =
        editingItem && mapCategoryToWorkType(editingItem.caisson.category, configType) === configType
          ? editingItem.caisson.category
          : rules.defaultCategory;

      const colLayouts = mod.cols.map((c) => ({
        shelves: c.shelves,
        drawers: c.drawers,
        rails: c.rails,
        ...(c.shelfClearancesMm && c.shelfClearancesMm.length > 0
          ? { shelfClearancesMm: [...c.shelfClearancesMm] }
          : {}),
      }));
      const primaryClearances = colLayouts[0]?.shelfClearancesMm;
      const totalModShelves = isCornerL
        ? cornerShelfMode === 'per_wing'
          ? wing1ShelfCount + wing2ShelfCount
          : colLayouts[0]?.shelves ?? 0
        : mod.totalShelves;

      caissons.push({
        id: caissonId,
        label: modLabel,
        category: preservedCategory,
        materialId,
        widthCm: Math.round((mod.modW / 10) * 10) / 10,
        heightCm: Math.round((safeH / 10) * 10) / 10,
        depthCm: Math.round((safeP / 10) * 10) / 10,
        quantity: editingItem?.caisson.quantity ?? 1,
        pricingMode: editingItem?.caisson.pricingMode ?? 'm2',
        unitPriceOverride: editingItem ? editingItem.caisson.unitPriceOverride : null,
        withoutBack: backType === 'none',
        backType,
        backMount,
        topStyle: isCornerL ? 'plafond' : editingItem?.caisson.topStyle,
        hasSlidingDoors: doorMode === 'coulissante',
        moduleCount: 1,
        caissonShape: isCornerL ? 'angle_l' : 'standard',
        ...(isCornerL
          ? {
              secondWidthCm: Math.round((Math.max(400, cornerWing2Mm) / 10) * 10) / 10,
              cornerOrientation,
              cornerShelfMode,
              wing1ShelfCount,
              wing2ShelfCount,
              wing1ShelfClearancesMm,
              wing2ShelfClearancesMm,
            }
          : {}),
        dividerCount: isCornerL ? 0 : mod.dividersCount,
        shelfCount: totalModShelves,
        shelfClearancesMm: primaryClearances,
        columnLayouts: colLayouts,
        hasPlinthe100: !isNicheAssembly && hasPlinthe100,
        plintheHeightMm: !isNicheAssembly && hasPlinthe100 ? 100 : 0,
      });

      overrides[caissonId] = {
        included: editingItem?.override ? editingItem.override.included : true,
        heightMm: safeH,
        widthMm: mod.modW,
        depthMm: safeP,
        quantity: editingItem?.override?.quantity ?? editingItem?.caisson.quantity ?? 1,
        topStyle: isCornerL ? 'plafond' : (editingItem?.override?.topStyle ?? 'plafond'),
        dividerCount: isCornerL ? 0 : mod.dividersCount,
        shelfCount: totalModShelves,
        shelfClearancesMm: primaryClearances,
        columnLayouts: colLayouts,
        withoutBack: backType === 'none',
        backType,
        backMount,
        hasSlidingDoors: doorMode === 'coulissante',
        moduleCount: 1,
        caissonShape: isCornerL ? 'angle_l' : 'standard',
        ...(isCornerL
          ? {
              secondWidthMm: Math.max(400, cornerWing2Mm),
              cornerOrientation,
              cornerShelfMode,
              wing1ShelfCount,
              wing2ShelfCount,
              wing1ShelfClearancesMm,
              wing2ShelfClearancesMm,
            }
          : {}),
        hasPlinthe100: !isNicheAssembly && hasPlinthe100,
        plintheHeightMm: !isNicheAssembly && hasPlinthe100 ? 100 : 0,
        customPieces: modPieces,
      };
    });

    const doors: DoorLine[] = [];
    const doorOverrides: Record<string, DebitageDoorOverride> = {};
    const blauerLines: BlauerLine[] = [];

    if (doorSpec.mode === 'battante') {
      const doorId = `d_cfg2d_${stamp}`;
      const mountTxt = doorSpec.mount === 'encastree' ? 'Encastrées' : 'Sur chant';
      const openTxt =
        doorSpec.opening === 'flap_down'
          ? 'Abattant bas'
          : doorSpec.opening === 'left'
            ? 'Ouv. gauche'
            : doorSpec.opening === 'right'
              ? 'Ouv. droite'
              : 'Alterné G/D';
      doors.push({
        id: doorId,
        code: doorSpec.mount === 'encastree' ? 'ENCASTREE' : 'BATTANTE',
        label: `Portes ${mountTxt} (${doorSpec.count} vantaux · ${openTxt} · jeu ${doorSpec.gapMm}mm) — ${effectiveLabel}`,
        materialId: effectiveDoorMaterialId,
        widthCm: Math.round((doorSpec.doorW / 10) * 10) / 10,
        heightCm: Math.round((doorSpec.doorH / 10) * 10) / 10,
        quantity: doorSpec.count,
        hingeType,
        hingesPerDoor: doorSpec.hingesPerDoor,
        pricingMode: 'm2',
        unitPriceM2Override: null,
        unitPriceOverride: null,
        doorSheetMode,
        linkedCaissonId: caissons[0]?.id,
      });
      doorOverrides[doorId] = {
        included: true,
        widthMm: doorSpec.doorW,
        heightMm: doorSpec.doorH,
        quantity: doorSpec.count,
        doorSheetMode,
        linkedCaissonId: caissons[0]?.id,
      };
    } else if (doorSpec.mode === 'coulissante') {
      const doorId = `d_cfg2d_${stamp}`;
      doors.push({
        id: doorId,
        code: 'COULISSANTE',
        label: `Portes coulissantes (${doorSpec.count} vantaux · chev. ${doorSpec.overlapMm}mm) — ${effectiveLabel}`,
        materialId: effectiveDoorMaterialId,
        widthCm: Math.round((doorSpec.doorW / 10) * 10) / 10,
        heightCm: Math.round((doorSpec.doorH / 10) * 10) / 10,
        quantity: doorSpec.count,
        hingeType: 'samble',
        hingesPerDoor: 0,
        pricingMode: 'm2',
        unitPriceM2Override: null,
        unitPriceOverride: null,
        doorSheetMode,
        linkedCaissonId: caissons[0]?.id,
      });
      doorOverrides[doorId] = {
        included: true,
        widthMm: doorSpec.doorW,
        heightMm: doorSpec.doorH,
        quantity: doorSpec.count,
        doorSheetMode,
        linkedCaissonId: caissons[0]?.id,
      };
      blauerLines.push({
        id: `bl_rail_cfg2d_${stamp}`,
        accessoryId: 'custom',
        code: 'RAIL-COUL',
        label: `Kit rails coulissants (Haut + Bas · ${doorSpec.count} vantaux) — ${effectiveLabel}`,
        unit: 'Kit (2 rails)',
        dimension: `L=${doorSpec.railLengthMm}mm (${formatNumber(doorSpec.totalRailMl, 2)} ml)`,
        quantity: 1,
        unitPriceOverride: Math.max(0, Number(slidingRailPriceMad) || 0),
      });
    }

    onSendToQuoteAndDebitage({
      workType: configType,
      editingCaissonId: editingItem?.caisson.id,
      caissons,
      overrides,
      doors,
      doorOverrides,
      blauerLines,
      verinQtyDelta: doorSpec.totalVerins,
    });
    onClose();
  };

  // SVG Blueprint Coordinate System (always scaled neatly to fit box)
  const marginLeft = 220;
  const marginRight = 130;
  const marginTop = 180;
  const marginBottom = 200;
  const svgW = safeL + marginLeft + marginRight;
  const svgH = safeH + marginTop + marginBottom;
  const originX = marginLeft;
  const originY = marginTop;
  const dimFontSize = Math.max(48, Math.min(82, Math.round(Math.max(safeL, safeH) * 0.032)));
  const smallFontSize = Math.max(38, Math.round(dimFontSize * 0.78));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="📐 مصمم المقاسات والرسم التلقائي / Configurateur 2D"
    >
      <div className="bg-[#FAF9F6] border border-[#DCD8CF] rounded-xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Obsidian & Gold Header */}
        <div className="bg-[#141311] text-[#F5F3EE] px-5 py-3.5 flex items-center justify-between gap-4 border-b border-[#2A2823]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#24221E] border border-[#D4AF37]/60 flex items-center justify-center text-[#D4AF37]">
              <Ruler className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {'📐 مصمم المقاسات والرسم التلقائي'} ·{' '}
                <span className="text-[#D4AF37]">Configurateur 2D & 3D Interactif</span>
              </h2>
              <p className="text-xs text-[#B5B0A5]">
                {t(
                  'Niche, Dressing, Placard — Dessin technique 2D, aperçu 3D réaliste animé, finitions bois/verre et débitage E=18mm',
                  'نيش، دريسينغ، بلاكار — رسم تقني 2D، معاينة 3D تفاعلية متحركة، ألوان الخشب والزجاج وتفصيل القطع'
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT PANEL: Parametric Controls */}
            <div className="lg:col-span-5 space-y-4">
              {/* Type Selector */}
              <div className="bg-white border border-[#DCD9D0] rounded-xl p-4 space-y-3">
                <div className="text-xs font-semibold text-[#1C1B18]">
                  {t('1. Type d’ouvrage', '1. نوع التصميم')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['niche', 'placard', 'dressing', 'cuisine'] as ConfiguratorWorkType[]).map(
                    (wt) => {
                      const p = PRESET_DEFAULTS[wt];
                      const active = configType === wt;
                      return (
                        <button
                          key={wt}
                          type="button"
                          onClick={() => handleSelectType(wt)}
                          className={`px-2 py-2 text-xs font-semibold rounded-lg border transition-colors text-center ${
                            active
                              ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                              : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                          }`}
                        >
                          <div>{p.labelFr}</div>
                          <div className="text-[11px] opacity-90">{p.labelAr}</div>
                        </button>
                      );
                    }
                  )}
                </div>

                {/* Title & Material */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] text-[#57534A] mb-1">
                      {t('Nom / Repère', 'اسم المشروع')}
                    </label>
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder={`${PRESET_DEFAULTS[configType].labelFr} ${safeH}×${safeL}`}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#57534A] mb-1">
                      {t('Matériau panneau', 'نوع الخشب / اللوح')}
                    </label>
                    <select
                      value={materialId}
                      onChange={(e) => setMaterialId(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                    >
                      {tariffs.materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Dimensions L, H, P, E (mm) & Back Type */}
              <div className="bg-white border border-[#DCD9D0] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#1C1B18]">
                    {t('2. Dimensions exactes (mm)', '2. المقاسات بالملليمتر (mm)')}
                  </div>
                  {(configType === 'dressing' || configType === 'placard') && (
                    <div className="inline-flex rounded-md border border-[#DCD9D0] overflow-hidden text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setCaissonShape('standard')}
                        className={`px-2.5 py-1 transition-colors ${
                          !isCornerL
                            ? 'bg-[#141311] text-[#D4AF37]'
                            : 'bg-[#FAF9F6] text-[#57534A] hover:text-[#141311]'
                        }`}
                      >
                        {t('Standard (Droit)', 'مستقيم')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCaissonShape('angle_l');
                          if (cornerWing2Mm < 400) setCornerWing2Mm(safeL);
                        }}
                        className={`px-2.5 py-1 transition-colors ${
                          isCornerL
                            ? 'bg-[#141311] text-[#D4AF37]'
                            : 'bg-[#FAF9F6] text-[#57534A] hover:text-[#141311]'
                        }`}
                      >
                        {t('Coin L (Angle 90°)', 'زاوية L (90°)')}
                      </button>
                    </div>
                  )}
                </div>

                {isCornerL && (
                  <div className="bg-[#FAF6EC] border border-[#D4AF37]/60 rounded-lg p-2.5 space-y-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-[#6E5322]">
                        {t(
                          'Coin L : 2 panneaux pleins en L (Fond bas + Plafond, sans traverse)',
                          'زاوية L: لوحين كاملين على شكل L (قاعدة + سقف بدون عارضة)'
                        )}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-[#57534A] mb-1">
                          {t('Orientation de l’angle :', 'اتجاه الزاوية :')}
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              ['left', t('Gauche', 'يسار')],
                              ['right', t('Droite', 'يمين')],
                            ] as [CornerOrientation, string][]
                          ).map(([oKey, oLabel]) => (
                            <button
                              key={oKey}
                              type="button"
                              onClick={() => setCornerOrientation(oKey)}
                              className={`px-2 py-1 rounded border font-semibold ${
                                cornerOrientation === oKey
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                                  : 'bg-white text-[#57534A] border-[#DCD9D0]'
                              }`}
                            >
                              {oLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#57534A] mb-1">
                          {t('Étagères Coin L :', 'نوع الرفوف في الزاوية :')}
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              ['l_shape', t('En L', 'على شكل L')],
                              ['per_wing', t('Droites / aile', 'مستقيمة / جناح')],
                            ] as [CornerShelfMode, string][]
                          ).map(([mKey, mLabel]) => (
                            <button
                              key={mKey}
                              type="button"
                              onClick={() => setCornerShelfMode(mKey)}
                              className={`px-2 py-1 rounded border font-semibold ${
                                cornerShelfMode === mKey
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                                  : 'bg-white text-[#57534A] border-[#DCD9D0]'
                              }`}
                            >
                              {mLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div
                  className={`grid gap-2.5 ${
                    isCornerL
                      ? 'grid-cols-2 sm:grid-cols-5'
                      : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  <div>
                    <label className="block text-[11px] text-[#57534A] mb-1">
                      {isCornerL
                        ? t('Aile 1 (L1)', 'الجناح 1 (L1)')
                        : t('Largeur L', 'العرض L')}
                    </label>
                    <NumericInput
                      min={200}
                      minOnBlur={200}
                      fallbackOnBlur={1000}
                      value={widthMm}
                      onChange={setWidthMm}
                      className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold tabular-nums bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                  {isCornerL && (
                    <div>
                      <label className="block text-[11px] text-[#57534A] mb-1">
                        {t('Aile 2 (L2)', 'الجناح 2 (L2)')}
                      </label>
                      <NumericInput
                        min={400}
                        minOnBlur={400}
                        fallbackOnBlur={1200}
                        value={cornerWing2Mm}
                        onChange={setCornerWing2Mm}
                        className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold tabular-nums bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] text-[#57534A] mb-1">
                      {t('Hauteur H', 'الارتفاع H')}
                    </label>
                    <NumericInput
                      min={200}
                      minOnBlur={200}
                      fallbackOnBlur={2000}
                      value={heightMm}
                      onChange={setHeightMm}
                      className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold tabular-nums bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#57534A] mb-1">
                      {t('Profondeur P', 'العمق P')}
                    </label>
                    <NumericInput
                      min={100}
                      minOnBlur={100}
                      fallbackOnBlur={300}
                      value={depthMm}
                      onChange={setDepthMm}
                      className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold tabular-nums bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#57534A] mb-1">
                      {t('Épaisseur E', 'السُمك E')}
                    </label>
                    <NumericInput
                      min={10}
                      minOnBlur={10}
                      fallbackOnBlur={18}
                      value={thicknessMm}
                      onChange={setThicknessMm}
                      className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold tabular-nums bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                </div>

                {/* Niche Pose Option (Chant PVC Plafond & Fond bas) */}
                {isNicheAssembly && (
                  <div className="pt-1 border-t border-[#EFECE5]">
                    <div className="text-[11px] text-[#57534A] mb-1.5">
                      {t(
                        'Pose de la Niche (Chant Plafond & Fond bas) :',
                        'طريقة تثبيت النيش (شريط السقف والقاعدة) :'
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNicheMount('murale')}
                        className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border text-start transition-colors ${
                          nicheMount === 'murale'
                            ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                        }`}
                      >
                        {t('Niche murale (1L façade)', 'نيش حائطية (واجهة 1L)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setNicheMount('apparente')}
                        className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border text-start transition-colors ${
                          nicheMount === 'apparente'
                            ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                        }`}
                      >
                        {t(
                          'Niche apparente / suspendue (1L façade + 2L côtés)',
                          'نيش ظاهرة / معلقة (1L + 2l الجوانب)'
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Division automatique en caissons indépendants (grands Dressings / Placards droits) */}
                {!isNicheAssembly && !isCornerL && (
                  <div className="pt-2 border-t border-[#EFECE5] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#57534A]">
                        {t(
                          'Caissons indépendants (Transport & Chantier) :',
                          'تقسيم لصناديق مستقلة (النقل والتركيب) :'
                        )}
                      </span>
                      {effectiveModuleCount > 1 && (
                        <span className="text-[11px] font-mono text-[#9A6B32]" dir="ltr">
                          {moduleSpecs.map((m) => `${m.modW}mm`).join(' + ')}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => handleSelectModuleCount(cnt)}
                          className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors ${
                            effectiveModuleCount === cnt
                              ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                              : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                          }`}
                        >
                          {cnt === 1 ? '1 (Unique)' : `${cnt} caissons`}
                        </button>
                      ))}
                    </div>
                    {safeL > 1000 && effectiveModuleCount === 1 && (
                      <div className="bg-[#FAF6EC] border border-[#D4AF37]/60 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#6E5322]">
                          {t(
                            `L = ${safeL}mm > 1000mm : diviser en ${Math.min(4, Math.ceil(safeL / 1000))} caissons conseillé`,
                            `العرض ${safeL}مم > 1000مم : يُنصح بالتقسيم إلى ${Math.min(4, Math.ceil(safeL / 1000))} صناديق`
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectModuleCount(Math.min(4, Math.ceil(safeL / 1000)))
                          }
                          className="shrink-0 px-2 py-0.5 rounded bg-[#141311] text-[#D4AF37] font-semibold"
                        >
                          {t(
                            `Diviser en ${Math.min(4, Math.ceil(safeL / 1000))}`,
                            `تقسيم (${Math.min(4, Math.ceil(safeL / 1000))})`
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Fond arrière */}
                <div className="pt-1 space-y-2">
                  <div className="text-[11px] text-[#57534A]">
                    {t('Fond arrière / الداريير :', 'الظهر / الداريير :')}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        ['hdf_5mm', 'HDF 5mm'],
                        ['panneau_8mm', 'Panneau 8mm'],
                        ['panneau_18mm', `Panneau ${E}mm`],
                        ['none', t('Sans fond', 'بدون داريير')],
                      ] as [ConfiguratorBackType, string][]
                    ).map(([bKey, label]) => (
                      <button
                        key={bKey}
                        type="button"
                        onClick={() => handleSelectBackType(bKey)}
                        className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors ${
                          backType === bKey
                            ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {backType === 'hdf_5mm' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBackMount('encastre')}
                        className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                          backMount === 'encastre'
                            ? 'bg-[#24221E] text-[#D4AF37] border-[#D4AF37]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                        }`}
                      >
                        {t('Encastré (-5mm)', 'مدمج (-5مم)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBackMount('applique')}
                        className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                          backMount === 'applique'
                            ? 'bg-[#24221E] text-[#D4AF37] border-[#D4AF37]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                        }`}
                      >
                        {t('En applique (P pleine)', 'خارجي (عمق كامل)')}
                      </button>
                    </div>
                  )}

                  {backType === 'panneau_8mm' && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBackMount('applique')}
                        className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                          backMount === 'applique'
                            ? 'bg-[#24221E] text-[#D4AF37] border-[#D4AF37]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                        }`}
                      >
                        {t('En applique (-8mm)', 'خارجي (-8مم)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBackMount('rainure')}
                        className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                          backMount === 'rainure'
                            ? 'bg-[#24221E] text-[#D4AF37] border-[#D4AF37]'
                            : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                        }`}
                      >
                        {t(`En rainure (-${8 + E}mm)`, `في المجرى (-${8 + E}مم)`)}
                      </button>
                    </div>
                  )}

                  <div className="text-[11px] text-[#57534A]">
                    {(() => {
                      const ded = computeBackDeductionMm(backType, backMount, E);
                      const slidingDed = doorMode === 'coulissante' ? 100 : 0;
                      const intP = Math.max(40, safeP - slidingDed - ded);
                      if (slidingDed > 0) {
                        return t(
                          `Coulissant (-100mm rail) : Côtés, Fond bas & Plafond = pleine P (${safeP} mm) · Montants int. & Étagères = ${intP} mm (P - ${slidingDed + ded}mm)`,
                          `أبواب منزلقة (-100مم سكة): الجوانب، القاعدة والسقف = العمق الكامل (${safeP} مم) · القواطع والرفوف = ${intP} مم (P - ${slidingDed + ded}مم)`
                        );
                      }
                      if (ded === 0) {
                        return t(
                          `Pleine profondeur P (${safeP} mm) conservée sur toutes les pièces intérieures`,
                          `العمق الكامل (${safeP} مم) محفوظ لجميع القطع الداخلية`
                        );
                      }
                      return t(
                        `Montants int. & Étagères : P - ${ded}mm = ${intP} mm (côtés, fond bas & plafond pleine P ${safeP} mm)`,
                        `القواطع والرفوف: P - ${ded}مم = ${intP} مم (الجوانب، القاعدة والسقف بعمق كامل ${safeP} مم)`
                      );
                    })()}
                  </div>

                  {!isNicheAssembly && (
                    <label className="mt-2 flex items-center justify-between gap-2 bg-[#FAF9F6] border border-[#DCD9D0] rounded-md px-2.5 py-1.5 cursor-pointer">
                      <span className="text-[11px] font-semibold text-[#1C1B18]">
                        {t(
                          'Plinthe 100mm (socle en retrait)',
                          'بلامطة 100مم (قاعدة سفلية)'
                        )}
                      </span>
                      <input
                        type="checkbox"
                        checked={hasPlinthe100}
                        onChange={(e) => setHasPlinthe100(e.target.checked)}
                        className="w-4 h-4 accent-[#9A6B32] rounded cursor-pointer"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Portes / Façades & Charnières / Rails */}
              <div className="bg-white border border-[#DCD9D0] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1C1B18]">
                    {'3. الأبواب / Portes (Chant 4 faces)'}
                  </span>
                  {doorSpec.mode !== 'none' && (
                    <span className="text-[11px] font-mono text-[#9A6B32]" dir="ltr">
                      {doorSpec.count} × {doorSpec.doorH}×{doorSpec.doorW} mm
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['none', 'Sans portes', 'بدون أبواب'],
                      ['battante', 'Portes battantes', 'أبواب مفصلية'],
                      ['coulissante', 'Portes coulissantes', 'أبواب منزلقة'],
                    ] as [ConfiguratorDoorMode, string, string][]
                  ).map(([mKey, fr, ar]) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => setDoorMode(mKey)}
                      className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border text-center transition-colors ${
                        doorMode === mKey
                          ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                          : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                      }`}
                    >
                      <div>{fr}</div>
                      <div className="text-[10px] opacity-90">{ar}</div>
                    </button>
                  ))}
                </div>

                {doorMode !== 'none' && (
                  <div className="space-y-2.5 pt-1 border-t border-[#EFECE5]">
                    {/* Door Cutting-Sheet Pool Selector */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-[#57534A]">
                        {t('Feuille de coupe des portes :', 'لوح تقطيع الأبواب :')}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const hg = findHighGlossMaterial(tariffs);
                            setDoorSheetMode('high_gloss');
                            setDoorMaterialId(hg.id);
                          }}
                          className={`px-2 py-1.5 text-[11px] font-semibold rounded-md border text-center transition-colors ${
                            doorSheetMode === 'high_gloss'
                              ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                              : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                          }`}
                        >
                          {t('High Gloss (feuille dédiée)', 'High Gloss (لوح خاص)')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDoorSheetMode('same_as_caisson');
                            setDoorMaterialId(materialId);
                          }}
                          className={`px-2 py-1.5 text-[11px] font-semibold rounded-md border text-center transition-colors ${
                            doorSheetMode === 'same_as_caisson'
                              ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37]'
                              : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                          }`}
                        >
                          {t(
                            'Même panneau que le caisson / Niche',
                            'نفس لوح الصندوق / النيش'
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#57534A] mb-1">
                        {t('Matériau / Couleur des portes', 'مادة / لون الأبواب')}
                      </label>
                      <select
                        value={effectiveDoorMaterialId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setDoorMaterialId(nextId);
                          setDoorSheetMode(
                            nextId === materialId ? 'same_as_caisson' : 'high_gloss'
                          );
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                      >
                        {tariffs.materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {isAdmin ? `${m.label} (${m.pricePerM2} DH/m²)` : m.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {doorMode === 'battante' ? (
                      <div className="space-y-2.5">
                        {/* 1. Pose des portes (Sur chant / Encastrées) */}
                        <div>
                          <div className="text-[11px] text-[#57534A] mb-1">
                            {'وضعية البيبان / Pose des portes :'}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDoorMount('applique');
                                if (hingeType === 'coude') setHingeType('samble');
                              }}
                              className={`px-2 py-1.5 text-[11px] font-medium rounded-md border text-center transition-colors ${
                                doorMount === 'applique'
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                                  : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                              }`}
                            >
                              <div>Sur chant / Extérieur</div>
                              <div className="text-[10px] opacity-90">على برا (تغطية)</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDoorMount('encastree');
                                setHingeType('coude');
                              }}
                              className={`px-2 py-1.5 text-[11px] font-medium rounded-md border text-center transition-colors ${
                                doorMount === 'encastree'
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                                  : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                              }`}
                            >
                              <div>Encastrées / Intérieur</div>
                              <div className="text-[10px] opacity-90">لداخل (-2×{E}mm)</div>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] text-[#57534A] mb-1">
                              {t('Nombre de vantaux', 'عدد الأبواب')}
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setHingedDoorCount((v) => Math.max(1, v - 1))
                                }
                                disabled={hingedDoorCount <= 1}
                                className="w-7 h-7 rounded-md border border-[#DCD9D0] bg-[#FAF9F6] hover:bg-[#EFECE5] disabled:opacity-40 flex items-center justify-center"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono text-sm font-bold w-6 text-center">
                                {doorSpec.count}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setHingedDoorCount((v) => Math.min(8, v + 1))
                                }
                                disabled={hingedDoorCount >= 8}
                                className="w-7 h-7 rounded-md border border-[#141311] bg-[#141311] text-[#D4AF37] disabled:opacity-40 flex items-center justify-center"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] text-[#57534A] mb-1">
                              {t('Jeu entre portes (mm)', 'الفراغ بين الأبواب (mm)')}
                            </label>
                            <NumericInput
                              min={0}
                              max={15}
                              minOnBlur={0}
                              maxOnBlur={15}
                              fallbackOnBlur={3}
                              value={doorGapMm}
                              onChange={setDoorGapMm}
                              className="w-full px-2.5 py-1 text-xs font-mono font-semibold bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                            />
                          </div>
                        </div>

                        {/* 2. Type de charnières (Simple / Demi-coudée / Coudée) */}
                        <div>
                          <div className="text-[11px] text-[#57534A] mb-1">
                            {'نوع المفصلات / Type de charnières :'}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHingeType('samble')}
                              className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md border text-center ${
                                hingeType === 'samble'
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                                  : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                              }`}
                            >
                              <div>Simple / Droite</div>
                              <div className="text-[10px] opacity-90">سامبل</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setHingeType('demi_coude')}
                              className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md border text-center ${
                                hingeType === 'demi_coude'
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                                  : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                              }`}
                            >
                              <div>Demi-coudée</div>
                              <div className="text-[10px] opacity-90">دومي كودي</div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setHingeType('coude')}
                              className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md border text-center ${
                                hingeType === 'coude'
                                  ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                                  : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0]'
                              }`}
                            >
                              <div>Coudée (Int.)</div>
                              <div className="text-[10px] opacity-90">كودي (لداخل)</div>
                            </button>
                          </div>
                        </div>

                        {/* 3. Sens d'ouverture & Position des charnières */}
                        <div>
                          <div className="text-[11px] text-[#57534A] mb-1">
                            {'مكان المفصلات وجهة الفتح / Sens d’ouverture :'}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(
                              [
                                ['left', 'À gauche', 'يسار (في الجنب)'],
                                ['right', 'À droite', 'يمين (في الجنب)'],
                                ['alternating', 'Alterné G / D', 'متقابلين (يمين/يسار)'],
                                ['flap_down', 'Abattant vers le bas', 'أباطون (المفصلات لتحت)'],
                              ] as [DoorOpeningDirection, string, string][]
                            ).map(([oKey, fr, ar]) => (
                              <button
                                key={oKey}
                                type="button"
                                onClick={() => setOpeningDirection(oKey)}
                                className={`px-2 py-1.5 text-[11px] font-medium rounded-md border text-start transition-colors ${
                                  openingDirection === oKey
                                    ? 'bg-[#141311] text-[#D4AF37] border-[#141311]'
                                    : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                                }`}
                              >
                                <div className="font-semibold">{fr}</div>
                                <div className="text-[10px] opacity-90">{ar}</div>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-md px-2.5 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-1">
                          <span className="text-[#57534A]">
                            {t('Ferrage calculé :', 'المفصلات واللوازم :')}
                          </span>
                          <span className="font-mono font-bold text-[#141311]" dir="ltr">
                            {doorSpec.hingesPerDoor}/porte × {doorSpec.count} ={' '}
                            <span className="text-[#9A6B32]">
                              {doorSpec.totalHinges} pcs
                            </span>
                            {doorSpec.totalVerins > 0 && (
                              <span className="text-[#9A6B32]">
                                {' '}
                                + {doorSpec.totalVerins} vérins
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[11px] text-[#57534A] mb-1">
                              {t('Vantaux', 'عدد الأبواب')}
                            </label>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSlidingDoorCount((v) => Math.max(2, v - 1))
                                }
                                disabled={slidingDoorCount <= 2}
                                className="w-6 h-6 rounded border border-[#DCD9D0] bg-[#FAF9F6] disabled:opacity-40 flex items-center justify-center"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-mono text-xs font-bold w-4 text-center">
                                {doorSpec.count}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSlidingDoorCount((v) => Math.min(4, v + 1))
                                }
                                disabled={slidingDoorCount >= 4}
                                className="w-6 h-6 rounded border border-[#141311] bg-[#141311] text-[#D4AF37] disabled:opacity-40 flex items-center justify-center"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] text-[#57534A] mb-1">
                              {t('Chevauch. (mm)', 'التداخل (mm)')}
                            </label>
                            <NumericInput
                              min={0}
                              max={80}
                              minOnBlur={0}
                              maxOnBlur={80}
                              fallbackOnBlur={30}
                              value={slidingOverlapMm}
                              onChange={setSlidingOverlapMm}
                              className="w-full px-2 py-1 text-xs font-mono font-semibold bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                            />
                          </div>

                          {isAdmin && (
                            <div>
                              <label className="block text-[11px] text-[#57534A] mb-1">
                                {t('Prix Kit Rails (DH)', 'ثمن سكة الانزلاق')}
                              </label>
                              <NumericInput
                                min={0}
                                minOnBlur={0}
                                fallbackOnBlur={0}
                                value={slidingRailPriceMad}
                                onChange={setSlidingRailPriceMad}
                                className="w-full px-2 py-1 text-xs font-mono font-semibold bg-[#FAF9F6] border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                          )}
                        </div>

                        <div className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-md px-2.5 py-1.5 text-[11px] flex items-center justify-between">
                          <span className="text-[#57534A]">
                            {t('Rails coulissants (Haut + Bas) :', 'سكك الانزلاق (أعلى + أسفل) :')}
                          </span>
                          <span className="font-mono font-bold text-[#9A6B32]" dir="ltr">
                            2 × {doorSpec.railLengthMm}mm ({formatNumber(doorSpec.totalRailMl, 2)} ml)
                          </span>
                        </div>
                        <div className="bg-[#141311] text-[#E8E4DA] border border-[#D4AF37]/40 rounded-md px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2" dir="ltr">
                          <span className="text-[#D4AF37] font-semibold">Retrait rail (-100 mm) :</span>
                          <span className="font-mono">
                            Côtés/Fond/Plafond {safeP}mm · Sépar./Étagères{' '}
                            {Math.max(40, safeP - 100 - computeBackDeductionMm(backType, backMount, E))}mm
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Columns & Per-Column Interior (+ / -) Controls */}
              <div className="bg-white border border-[#DCD9D0] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1B18]">
                    {t('4. Colonnes & Aménagement intérieur', '4. الأعمدة والتقسيم الداخلي')}
                  </span>

                  {isCornerL ? (
                    <span className="text-[11px] font-mono font-semibold text-[#9A6B32]">
                      {cornerShelfMode === 'per_wing'
                        ? t('Coin L · 2 ailes indépendantes', 'زاوية L · جناحين')
                        : t('Coin L · Étagères en L', 'زاوية L · رفوف L')}
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#57534A]">
                        {t('Colonnes :', 'الأعمدة:')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleColumnCountDelta(-1)}
                        disabled={colsCount <= effectiveModuleCount}
                        className="w-7 h-7 rounded-md border border-[#DCD9D0] bg-[#FAF9F6] hover:bg-[#EFECE5] disabled:opacity-40 flex items-center justify-center"
                        aria-label={t('Retirer une colonne', 'حذف عمود')}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-sm font-bold w-5 text-center">
                        {colsCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleColumnCountDelta(1)}
                        disabled={colsCount >= 6}
                        className="w-7 h-7 rounded-md border border-[#141311] bg-[#141311] text-[#D4AF37] hover:bg-[#2A2823] disabled:opacity-40 flex items-center justify-center"
                        aria-label={t('Ajouter une colonne', 'إضافة عمود')}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {isCornerL ? (
                  cornerShelfMode === 'per_wing' ? (
                    <div className="space-y-3">
                      <div className="p-2.5 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6]">
                        <ShelfHeightsEditor
                          title={t(
                            `Aile 1 (L1 = ${safeL}mm · droite ${Math.max(80, safeL - safeP - E)}mm)`,
                            `الجناح 1 (${safeL} مم)`
                          )}
                          upperHeightMm={innerH}
                          thicknessMm={E}
                          shelfCount={wing1ShelfCount}
                          shelfClearancesMm={wing1ShelfClearancesMm}
                          plintheHeightMm={!isNicheAssembly && hasPlinthe100 ? 100 : 0}
                          onChange={(nextCount, nextClear) => {
                            setWing1ShelfCount(nextCount);
                            setWing1ShelfClearancesMm(nextClear);
                          }}
                        />
                      </div>
                      <div className="p-2.5 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6]">
                        <ShelfHeightsEditor
                          title={t(
                            `Aile 2 (L2 = ${cornerWing2Mm}mm · droite ${Math.max(80, cornerWing2Mm - safeP - E)}mm)`,
                            `الجناح 2 (${cornerWing2Mm} مم)`
                          )}
                          upperHeightMm={innerH}
                          thicknessMm={E}
                          shelfCount={wing2ShelfCount}
                          shelfClearancesMm={wing2ShelfClearancesMm}
                          plintheHeightMm={!isNicheAssembly && hasPlinthe100 ? 100 : 0}
                          onChange={(nextCount, nextClear) => {
                            setWing2ShelfCount(nextCount);
                            setWing2ShelfClearancesMm(nextClear);
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6]">
                      <ShelfHeightsEditor
                        title={t(
                          `Étagères en L (${safeL}×${cornerWing2Mm} · P=${safeP}mm)`,
                          `رفوف على شكل L (${safeL}×${cornerWing2Mm} مم)`
                        )}
                        upperHeightMm={innerH}
                        thicknessMm={E}
                        shelfCount={columns[0]?.shelves ?? 0}
                        shelfClearancesMm={columns[0]?.shelfClearancesMm}
                        plintheHeightMm={!isNicheAssembly && hasPlinthe100 ? 100 : 0}
                        onChange={(nextCount, nextClear) =>
                          updateColumn(0, {
                            shelves: nextCount,
                            shelfClearancesMm: nextClear,
                          })
                        }
                      />
                    </div>
                  )
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pe-1">
                    {columns.map((col, idx) => {
                      const bayW = bayWidthsMm[idx] ?? 0;
                      const ownerMod = moduleSpecs.find((m) => m.colIndices.includes(idx));
                      const drawerZoneH =
                        col.drawers > 0
                          ? Math.min(Math.round(innerH * 0.55), col.drawers * 200)
                          : 0;
                      const colUpperH = Math.max(40, innerH - drawerZoneH);
                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6] space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#1C1B18]">
                              {t(`Colonne ${idx + 1}`, `العمود ${idx + 1}`)}
                              {effectiveModuleCount > 1 && ownerMod ? (
                                <span className="ms-1.5 text-[10px] font-normal text-[#9A6B32]">
                                  (Caisson {ownerMod.index + 1})
                                </span>
                              ) : null}
                            </span>
                            <span className="font-mono text-[11px] text-[#9A6B32]" dir="ltr">
                              L int = {bayW} mm
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-[11px]">
                            {/* Shelves */}
                            <div className="bg-white border border-[#E5E3DD] rounded-md p-1.5 flex flex-col items-center gap-1">
                              <span className="text-[#57534A]">
                                {t('Étagères', 'رفوف')}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateColumn(idx, {
                                      shelves: Math.max(0, col.shelves - 1),
                                      shelfClearancesMm:
                                        col.shelfClearancesMm && col.shelves > 1
                                          ? col.shelfClearancesMm.slice(0, col.shelves - 1)
                                          : undefined,
                                    })
                                  }
                                  className="w-6 h-6 rounded border border-[#DCD9D0] flex items-center justify-center hover:bg-[#F4F2EC]"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="font-mono font-bold w-4 text-center">
                                  {col.shelves}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateColumn(idx, {
                                      shelves: Math.min(12, col.shelves + 1),
                                    })
                                  }
                                  className="w-6 h-6 rounded border border-[#DCD9D0] bg-[#141311] text-[#D4AF37] flex items-center justify-center"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Drawers */}
                            <div className="bg-white border border-[#E5E3DD] rounded-md p-1.5 flex flex-col items-center gap-1">
                              <span className="text-[#57534A]">
                                {t('Tiroirs', 'أدراج')}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateColumn(idx, {
                                      drawers: Math.max(0, col.drawers - 1),
                                    })
                                  }
                                  className="w-6 h-6 rounded border border-[#DCD9D0] flex items-center justify-center hover:bg-[#F4F2EC]"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="font-mono font-bold w-4 text-center">
                                  {col.drawers}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateColumn(idx, {
                                      drawers: Math.min(6, col.drawers + 1),
                                    })
                                  }
                                  className="w-6 h-6 rounded border border-[#DCD9D0] bg-[#141311] text-[#D4AF37] flex items-center justify-center"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Rails */}
                            <div className="bg-white border border-[#E5E3DD] rounded-md p-1.5 flex flex-col items-center gap-1">
                              <span className="text-[#57534A]">
                                {t('Tringles', 'علاّقات')}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateColumn(idx, {
                                      rails: Math.max(0, col.rails - 1),
                                    })
                                  }
                                  className="w-6 h-6 rounded border border-[#DCD9D0] flex items-center justify-center hover:bg-[#F4F2EC]"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="font-mono font-bold w-4 text-center">
                                  {col.rails}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateColumn(idx, {
                                      rails: Math.min(2, col.rails + 1),
                                    })
                                  }
                                  className="w-6 h-6 rounded border border-[#DCD9D0] bg-[#141311] text-[#D4AF37] flex items-center justify-center"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Exact per-shelf height controls (20/25/30/40cm presets + mm/cm + equal spacing) */}
                          <ShelfHeightsEditor
                            upperHeightMm={colUpperH}
                            thicknessMm={E}
                            shelfCount={col.shelves}
                            shelfClearancesMm={col.shelfClearancesMm}
                            plintheHeightMm={!isNicheAssembly && hasPlinthe100 ? 100 : 0}
                            onChange={(nextCount, nextClear) =>
                              updateColumn(idx, {
                                shelves: nextCount,
                                shelfClearancesMm: nextClear,
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT PANEL: Live 2D / Interactive 3D Preview + Finishes + KPIs + Pieces Table */}
            <div className="lg:col-span-7 space-y-4">
              {/* Live 2D & 3D Studio Preview Card */}
              <div className="bg-[#141311] border border-[#2A2823] rounded-xl p-4 space-y-3">
                {/* Top Preview Switcher & HD Export Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('2d')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        viewMode === '2d'
                          ? 'bg-[#D4AF37] text-[#141311] border-[#D4AF37]'
                          : 'bg-[#1E1C18] text-[#E8E4DA] border-[#332F28] hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <Ruler className="w-3.5 h-3.5" />
                      <span>{'رسم 2D / Vue 2D'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewMode('3d')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        viewMode === '3d'
                          ? 'bg-[#D4AF37] text-[#141311] border-[#D4AF37]'
                          : 'bg-[#1E1C18] text-[#E8E4DA] border-[#332F28] hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>{'عرض 3D تفاعلي / Vue 3D'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExport3DImage}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#24221E] text-[#E6C58D] border border-[#D4AF37]/50 hover:bg-[#2F2C26] transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{t('Capturer 3D (PNG)', 'التقاط صورة 3D (PNG)')}</span>
                    </button>
                  </div>

                  <div className="font-mono text-[11px] text-[#E8E4DA]" dir="ltr">
                    {safeH} × {safeL} × {safeP} mm · E={E}mm ·{' '}
                    {effectiveModuleCount > 1
                      ? `${effectiveModuleCount} caissons (${moduleSpecs[0]?.modW}mm)`
                      : isNicheAssembly
                        ? `Niche`
                        : `Standard`}
                    {' · '}
                    {backType === 'none'
                      ? 'Sans fond'
                      : backType === 'panneau_18mm'
                        ? `Fond ${E}mm`
                        : backType === 'panneau_8mm'
                          ? 'Fond 8mm'
                          : 'HDF 5mm'}
                  </div>
                </div>

                {/* Stage: Interactive 3D Viewport OR 2D Technical SVG */}
                {viewMode === '3d' ? (
                  <div className="space-y-2">
                    <div className="bg-[#0C0B0A] border border-[#2A2823] rounded-lg overflow-hidden">
                      <Furniture3DViewer
                        ref={viewer3DRef}
                        widthMm={safeL}
                        heightMm={safeH}
                        depthMm={safeP}
                        thicknessMm={E}
                        isNicheAssembly={isNicheAssembly}
                        backType={backType}
                        backMount={backMount}
                        moduleSpecs={moduleSpecs}
                        doorSpec={doorSpec}
                        caissonFinish={caissonFinish}
                        doorFinish={doorFinish}
                        allOpen={allOpen3D}
                        plintheHeightMm={!isNicheAssembly && hasPlinthe100 ? 100 : 0}
                        caissonShape={isCornerL ? 'angle_l' : 'standard'}
                        secondWidthMm={cornerWing2Mm}
                        cornerOrientation={cornerOrientation}
                        cornerShelfMode={cornerShelfMode}
                        wing1ShelfCount={wing1ShelfCount}
                        wing2ShelfCount={wing2ShelfCount}
                        wing1ShelfClearancesMm={wing1ShelfClearancesMm}
                        wing2ShelfClearancesMm={wing2ShelfClearancesMm}
                        onUserTogglePart={(anyOpen) => setAllOpen3D(anyOpen)}
                      />
                    </div>

                    {/* 3D Interactive Animation & Camera Controls (below canvas, never overlapping) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1A1815] border border-[#2A2823] rounded-lg px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAllOpen3D((v) => !v)}
                          disabled={doorSpec.mode === 'none' && totalDrawers === 0}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold border transition-colors disabled:opacity-40 ${
                            allOpen3D
                              ? 'bg-[#D4AF37] text-[#141311] border-[#D4AF37]'
                              : 'bg-[#24221E] text-[#F5F3EE] border-[#D4AF37]/50 hover:border-[#D4AF37]'
                          }`}
                        >
                          <DoorOpen className="w-3.5 h-3.5" />
                          <span>
                            {allOpen3D
                              ? 'إغلاق البيبان والمجورة / Fermer Portes & Tiroirs'
                              : 'فتح البيبان والمجورة / Ouvrir Portes & Tiroirs'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => viewer3DRef.current?.resetCamera()}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] text-[#CFCAC0] bg-[#24221E] border border-[#332F28] hover:text-white"
                          title={t('Recentrer la vue 3D', 'إعادة ضبط زاوية العرض')}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t('Recentrer', 'توسيط')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleExport3DImage}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#24221E] text-[#E6C58D] border border-[#D4AF37]/60 hover:bg-[#2F2C26] transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{t('Capturer 3D (PNG)', 'التقاط 3D (PNG)')}</span>
                        </button>
                      </div>

                      <span className="text-[10px] text-[#A8A398]">
                        {t(
                          'Glisser : pivoter · Molette : zoom · Cliquer sur porte/tiroir : ouvrir',
                          'اسحب للتدوير · كبّر/صغّر · اضغط على الباب أو الدرج للفتح'
                        )}
                      </span>
                    </div>
                  </div>
                ) : isCornerL ? (
                  <div className="bg-[#0C0B0A] border border-[#2A2823] rounded-lg p-3 flex flex-col items-center justify-center gap-2" dir="ltr">
                    {(() => {
                      const l1 = Math.max(400, safeL);
                      const l2 = Math.max(400, cornerWing2Mm);
                      const maxDim = Math.max(l1, l2);
                      const scale = 210 / maxDim;
                      const w1 = l1 * scale;
                      const w2 = l2 * scale;
                      const pScaled = safeP * scale;
                      const isLeft = cornerOrientation !== 'right';
                      const ox = isLeft ? 70 : 350 - w1;
                      const oy = 52;
                      const pts = isLeft
                        ? `${ox},${oy} ${ox + w1},${oy} ${ox + w1},${oy + pScaled} ${ox + pScaled},${oy + pScaled} ${ox + pScaled},${oy + w2} ${ox},${oy + w2}`
                        : `${ox},${oy} ${ox + w1},${oy} ${ox + w1},${oy + w2} ${ox + w1 - pScaled},${oy + w2} ${ox + w1 - pScaled},${oy + pScaled} ${ox},${oy + pScaled}`;
                      return (
                        <svg viewBox="0 0 420 300" className="w-full max-h-[320px] h-auto" role="img" aria-label="Plan Coin L 2D">
                          <polygon points={pts} fill="#1E1C18" stroke="#D4AF37" strokeWidth="2.5" />
                          {/* Top & Bottom full panels indicator */}
                          <text x="210" y="24" textAnchor="middle" fill="#D4AF37" fontSize="11" fontWeight="700" fontFamily="monospace">
                            {`PLAN COIN L (${isLeft ? 'GAUCHE' : 'DROITE'}) · 2 PANNEAUX PLEINS EN L`}
                          </text>
                          <text x={ox + w1 / 2} y={oy - 8} textAnchor="middle" fill="#F5F3EE" fontSize="11" fontFamily="monospace" fontWeight="700">
                            {`L1 = ${l1} mm`}
                          </text>
                          <text
                            x={isLeft ? ox - 14 : ox + w1 + 14}
                            y={oy + w2 / 2}
                            textAnchor="middle"
                            fill="#F5F3EE"
                            fontSize="11"
                            fontFamily="monospace"
                            fontWeight="700"
                            transform={`rotate(-90 ${isLeft ? ox - 14 : ox + w1 + 14} ${oy + w2 / 2})`}
                          >
                            {`L2 = ${l2} mm`}
                          </text>
                          <text x={ox + (isLeft ? pScaled / 2 : w1 - pScaled / 2)} y={oy + w2 + 18} textAnchor="middle" fill="#C49A5C" fontSize="10" fontFamily="monospace">
                            {`P = ${safeP} mm`}
                          </text>
                          {cornerShelfMode === 'per_wing' && (
                            <>
                              <text x={ox + (isLeft ? pScaled + (w1 - pScaled) / 2 : (w1 - pScaled) / 2)} y={oy + pScaled / 2 + 4} textAnchor="middle" fill="#D4AF37" fontSize="10" fontFamily="monospace">
                                {`Aile 1 : ${wing1ShelfCount} étag.`}
                              </text>
                              <text x={ox + (isLeft ? pScaled / 2 : w1 - pScaled / 2)} y={oy + pScaled + (w2 - pScaled) / 2 + 4} textAnchor="middle" fill="#D4AF37" fontSize="9.5" fontFamily="monospace">
                                {`Aile 2 : ${wing2ShelfCount}`}
                              </text>
                            </>
                          )}
                          {cornerShelfMode === 'l_shape' && (
                            <text x={ox + (isLeft ? pScaled / 2 : w1 - pScaled / 2)} y={oy + pScaled / 2 + 4} textAnchor="middle" fill="#E8E4DA" fontSize="9.5" fontFamily="monospace">
                              {`${columns[0]?.shelves ?? 0} étag. L`}
                            </text>
                          )}
                        </svg>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="bg-[#0C0B0A] border border-[#2A2823] rounded-lg p-3 flex items-center justify-center" dir="ltr">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full max-h-[340px] h-auto"
                      role="img"
                      aria-label="Dessin technique 2D"
                    >
                    <defs>
                      <pattern
                        id="cfgBackPattern"
                        width="40"
                        height="40"
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                      >
                        <line
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="40"
                          stroke="#2B2822"
                          strokeWidth="3"
                        />
                      </pattern>
                    </defs>

                    {/* Independent Module Back Fills, Outer Frames, Columns, Dividers, Shelves, Drawers & Rails */}
                    {(() => {
                      let modOriginX = originX;
                      const elements: React.ReactNode[] = [];

                      moduleSpecs.forEach((mod, mIdx) => {
                        const modX = modOriginX;

                        // Interior Back Fill for this module
                        elements.push(
                          <rect
                            key={`mod_back_${mIdx}`}
                            x={modX + E}
                            y={originY + E}
                            width={mod.modInnerL}
                            height={innerH}
                            fill={
                              backType === 'none'
                                ? '#11100E'
                                : backType === 'panneau_18mm' || backType === 'panneau_8mm'
                                  ? 'url(#cfgBackPattern)'
                                  : '#1C1A16'
                            }
                          />
                        );

                        // Outer Frame Panels for this module
                        if (isNicheAssembly) {
                          elements.push(
                            <g key={`mod_frame_${mIdx}`}>
                              <rect
                                x={modX}
                                y={originY}
                                width={mod.modW}
                                height={E}
                                fill="#F5F3EE"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                              <rect
                                x={modX}
                                y={originY + safeH - E}
                                width={mod.modW}
                                height={E}
                                fill="#F5F3EE"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                              <rect
                                x={modX}
                                y={originY + E}
                                width={E}
                                height={innerH}
                                fill="#FFFFFF"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                              <rect
                                x={modX + mod.modW - E}
                                y={originY + E}
                                width={E}
                                height={innerH}
                                fill="#FFFFFF"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                            </g>
                          );
                        } else {
                          elements.push(
                            <g key={`mod_frame_${mIdx}`}>
                              <rect
                                x={modX}
                                y={originY}
                                width={E}
                                height={safeH}
                                fill="#FFFFFF"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                              <rect
                                x={modX + mod.modW - E}
                                y={originY}
                                width={E}
                                height={safeH}
                                fill="#FFFFFF"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                              <rect
                                x={modX + E}
                                y={originY}
                                width={mod.modInnerL}
                                height={E}
                                fill="#F5F3EE"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                              <rect
                                x={modX + E}
                                y={originY + safeH - E}
                                width={mod.modInnerL}
                                height={E}
                                fill="#F5F3EE"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                            </g>
                          );
                        }

                        // Subtle Gold Seam Marker between joined modules
                        if (effectiveModuleCount > 1 && mIdx > 0) {
                          elements.push(
                            <line
                              key={`mod_seam_${mIdx}`}
                              x1={modX}
                              y1={originY - 30}
                              x2={modX}
                              y2={originY + safeH + 30}
                              stroke="#D4AF37"
                              strokeWidth={3}
                              strokeDasharray="16 12"
                            />
                          );
                        }

                        let cursorX = modX + E;
                        mod.cols.forEach((col, localIdx) => {
                          const bayW = mod.bayWidths[localIdx] ?? 0;
                          const bayX = cursorX;

                          // Drawers at bottom (each ~200mm visual band, capped at 55% of innerH)
                          const drawerZoneH =
                            col.drawers > 0
                              ? Math.min(Math.round(innerH * 0.55), col.drawers * 200)
                              : 0;
                          const drawerStartY = originY + E + innerH - drawerZoneH;

                          if (col.drawers > 0) {
                            const singleDrawerH = drawerZoneH / col.drawers;
                            for (let d = 0; d < col.drawers; d += 1) {
                              const dy = drawerStartY + d * singleDrawerH;
                              elements.push(
                                <g key={`dr_${mIdx}_${localIdx}_${d}`}>
                                  <rect
                                    x={bayX + 6}
                                    y={dy + 4}
                                    width={Math.max(10, bayW - 12)}
                                    height={Math.max(10, singleDrawerH - 8)}
                                    fill="#F8F7F4"
                                    stroke="#141311"
                                    strokeWidth={3}
                                  />
                                  <rect
                                    x={bayX + bayW / 2 - Math.min(60, bayW * 0.22)}
                                    y={dy + singleDrawerH / 2 - 5}
                                    width={Math.min(120, bayW * 0.44)}
                                    height={10}
                                    rx={4}
                                    fill="#D4AF37"
                                  />
                                </g>
                              );
                            }
                          }

                          const upperH = Math.max(40, innerH - drawerZoneH);

                          if (col.rails > 0) {
                            for (let r = 0; r < col.rails; r += 1) {
                              const ry =
                                originY +
                                E +
                                Math.round((r === 0 ? 0.14 : 0.54) * upperH);
                              elements.push(
                                <g key={`rail_${mIdx}_${localIdx}_${r}`}>
                                  <line
                                    x1={bayX + 10}
                                    y1={ry}
                                    x2={bayX + bayW - 10}
                                    y2={ry}
                                    stroke="#D4AF37"
                                    strokeWidth={10}
                                    strokeLinecap="round"
                                  />
                                  <circle cx={bayX + 18} cy={ry} r={10} fill="#D4AF37" />
                                  <circle cx={bayX + bayW - 18} cy={ry} r={10} fill="#D4AF37" />
                                </g>
                              );
                            }
                          }

                          if (col.shelves > 0) {
                            const shelfZoneBottom =
                              drawerZoneH > 0 ? drawerStartY : originY + E + innerH;
                            const availH = shelfZoneBottom - (originY + E);
                            const shLayout = computeShelfLayoutMm(
                              Math.round(availH),
                              col.shelves,
                              E,
                              col.shelfClearancesMm
                            );
                            let prevYBottom = shelfZoneBottom;
                            shLayout.centersFromBottomMm.forEach((cy, sIdx) => {
                              const clampedCy = Math.max(
                                E / 2,
                                Math.min(availH - E / 2, cy)
                              );
                              const sy = shelfZoneBottom - clampedCy - E / 2;
                              elements.push(
                                <g key={`sh_${mIdx}_${localIdx}_${sIdx}`}>
                                  <rect
                                    x={bayX}
                                    y={sy}
                                    width={bayW}
                                    height={E}
                                    fill="#FFFFFF"
                                    stroke="#141311"
                                    strokeWidth={2.5}
                                  />
                                  <text
                                    x={bayX + bayW / 2}
                                    y={(prevYBottom + sy + E) / 2 + smallFontSize * 0.35}
                                    textAnchor="middle"
                                    fill="#D4AF37"
                                    fontSize={Math.max(24, smallFontSize * 0.85)}
                                    fontFamily="monospace"
                                    fontWeight="700"
                                  >
                                    {`${shLayout.clearancesMm[sIdx]}`}
                                  </text>
                                </g>
                              );
                              prevYBottom = sy;
                            });
                            // Show remaining useful height at top
                            if (shLayout.remainingTopMm !== undefined) {
                              elements.push(
                                <text
                                  key={`sh_rem_${mIdx}_${localIdx}`}
                                  x={bayX + bayW / 2}
                                  y={(prevYBottom + originY + E) / 2 + smallFontSize * 0.35}
                                  textAnchor="middle"
                                  fill={shLayout.isOverflow ? '#F87171' : '#86EFAC'}
                                  fontSize={Math.max(22, smallFontSize * 0.8)}
                                  fontFamily="monospace"
                                  fontWeight="700"
                                >
                                  {`${shLayout.remainingTopMm}`}
                                </text>
                              );
                            }
                          }

                          // Bay Interior Width Dimension Callout (Gold)
                          elements.push(
                            <g key={`bay_dim_${mIdx}_${localIdx}`}>
                              <line
                                x1={bayX + 6}
                                y1={originY - 45}
                                x2={bayX + bayW - 6}
                                y2={originY - 45}
                                stroke="#D4AF37"
                                strokeWidth={3}
                              />
                              <text
                                x={bayX + bayW / 2}
                                y={originY - 62}
                                textAnchor="middle"
                                fill="#D4AF37"
                                fontSize={smallFontSize}
                                fontFamily="monospace"
                                fontWeight="700"
                              >
                                {bayW}
                              </text>
                            </g>
                          );

                          cursorX += bayW;

                          if (localIdx < mod.cols.length - 1) {
                            elements.push(
                              <rect
                                key={`div_${mIdx}_${localIdx}`}
                                x={cursorX}
                                y={originY + E}
                                width={E}
                                height={innerH}
                                fill="#FFFFFF"
                                stroke="#141311"
                                strokeWidth={3}
                              />
                            );
                            cursorX += E;
                          }
                        });

                        modOriginX += mod.modW;
                      });

                      return elements;
                    })()}

                    {/* Doors Overlay (Battantes or Coulissantes) in Architectural Translucent White + Gold Handles/Arrows */}
                    {doorSpec.mode === 'battante' && (() => {
                      const nodes: React.ReactNode[] = [];
                      const isInset = doorSpec.mount === 'encastree';
                      const baseOriginX = isInset ? originX + E : originX;
                      const baseOriginY = isInset ? originY + E : originY;
                      const baseSpanW = isInset ? innerL : safeL;
                      const baseSpanH = isInset ? innerH : safeH;
                      const stepW = (baseSpanW - doorSpec.count * doorSpec.gapMm) / doorSpec.count;
                      const dh = Math.max(20, baseSpanH - doorSpec.gapMm);

                      for (let i = 0; i < doorSpec.count; i += 1) {
                        const dx = baseOriginX + doorSpec.gapMm / 2 + i * (stepW + doorSpec.gapMm);
                        const dy = baseOriginY + doorSpec.gapMm / 2;
                        const dw = Math.max(20, stepW);

                        if (doorSpec.opening === 'flap_down') {
                          // Abattant vers le bas : charnières en bas, poignée en haut, triangle vers le bas
                          const handleW = Math.min(260, Math.max(90, dw * 0.28));
                          const handleX = dx + dw / 2 - handleW / 2;
                          const handleY = dy + 24;

                          nodes.push(
                            <g key={`door_bat_${i}`}>
                              <rect
                                x={dx}
                                y={dy}
                                width={dw}
                                height={dh}
                                fill="#FFFFFF"
                                fillOpacity={0.58}
                                stroke="#141311"
                                strokeWidth={4}
                              />
                              {/* Dashed Swing Downward (hinges at bottom) */}
                              <polyline
                                points={`${dx + 16},${dy + 16} ${dx + dw / 2},${dy + dh - 14} ${dx + dw - 16},${dy + 16}`}
                                fill="none"
                                stroke="#D4AF37"
                                strokeWidth={3.5}
                                strokeDasharray="18 14"
                              />
                              {/* Compas / Vérin diagonal stay lines on left & right */}
                              <line
                                x1={dx + 14}
                                y1={dy + dh * 0.35}
                                x2={dx + 46}
                                y2={dy + dh * 0.72}
                                stroke="#C49A5C"
                                strokeWidth={4}
                                strokeLinecap="round"
                              />
                              <line
                                x1={dx + dw - 14}
                                y1={dy + dh * 0.35}
                                x2={dx + dw - 46}
                                y2={dy + dh * 0.72}
                                stroke="#C49A5C"
                                strokeWidth={4}
                                strokeLinecap="round"
                              />
                              {/* Gold Hinge Dots along BOTTOM edge */}
                              {Array.from({ length: doorSpec.hingesPerDoor }).map((_, hIdx) => {
                                const hx =
                                  dx +
                                  70 +
                                  (hIdx * Math.max(40, dw - 140)) /
                                    Math.max(1, doorSpec.hingesPerDoor - 1);
                                return (
                                  <circle
                                    key={`hdot_bot_${i}_${hIdx}`}
                                    cx={hx}
                                    cy={dy + dh - 14}
                                    r={11}
                                    fill="#D4AF37"
                                    stroke="#141311"
                                    strokeWidth={2}
                                  />
                                );
                              })}
                              {/* Horizontal Gold Handle near TOP */}
                              <rect
                                x={handleX}
                                y={handleY}
                                width={handleW}
                                height={16}
                                rx={6}
                                fill="#D4AF37"
                                stroke="#141311"
                                strokeWidth={2}
                              />
                            </g>
                          );
                        } else {
                          const hingeLeft =
                            doorSpec.opening === 'left'
                              ? true
                              : doorSpec.opening === 'right'
                                ? false
                                : doorSpec.count === 1
                                  ? true
                                  : i % 2 === 0;
                          const hingeX = hingeLeft ? dx + 12 : dx + dw - 12;
                          const openX = hingeLeft ? dx + dw - 24 : dx + 24;
                          const handleX = hingeLeft ? dx + dw - 44 : dx + 28;
                          const handleH = Math.min(260, Math.max(90, dh * 0.14));
                          const handleY = dy + dh * 0.45 - handleH / 2;

                          nodes.push(
                            <g key={`door_bat_${i}`}>
                              <rect
                                x={dx}
                                y={dy}
                                width={dw}
                                height={dh}
                                fill="#FFFFFF"
                                fillOpacity={0.58}
                                stroke="#141311"
                                strokeWidth={4}
                              />
                              {/* Dashed European Swing Notation */}
                              <polyline
                                points={`${openX},${dy + 16} ${hingeX},${dy + dh / 2} ${openX},${dy + dh - 16}`}
                                fill="none"
                                stroke="#D4AF37"
                                strokeWidth={3.5}
                                strokeDasharray="18 14"
                              />
                              {/* Hinge Dots along hinge stile (3 or 4 per height) */}
                              {Array.from({ length: doorSpec.hingesPerDoor }).map((_, hIdx) => {
                                const hy =
                                  dy +
                                  90 +
                                  (hIdx * Math.max(60, dh - 180)) /
                                    Math.max(1, doorSpec.hingesPerDoor - 1);
                                return (
                                  <circle
                                    key={`hdot_${i}_${hIdx}`}
                                    cx={hingeLeft ? dx + 14 : dx + dw - 14}
                                    cy={hy}
                                    r={11}
                                    fill="#D4AF37"
                                    stroke="#141311"
                                    strokeWidth={2}
                                  />
                                );
                              })}
                              {/* Gold Handle */}
                              <rect
                                x={handleX}
                                y={handleY}
                                width={16}
                                height={handleH}
                                rx={6}
                                fill="#D4AF37"
                                stroke="#141311"
                                strokeWidth={2}
                              />
                            </g>
                          );
                        }
                      }
                      return nodes;
                    })()}

                    {doorSpec.mode === 'coulissante' && (() => {
                      const nodes: React.ReactNode[] = [];
                      // Top & Bottom Sliding Rails (Gold)
                      nodes.push(
                        <rect
                          key="rail_top"
                          x={originX + E}
                          y={originY + E}
                          width={innerL}
                          height={20}
                          fill="#D4AF37"
                          stroke="#141311"
                          strokeWidth={2}
                        />
                      );
                      nodes.push(
                        <rect
                          key="rail_bot"
                          x={originX + E}
                          y={originY + safeH - E - 20}
                          width={innerL}
                          height={20}
                          fill="#D4AF37"
                          stroke="#141311"
                          strokeWidth={2}
                        />
                      );

                      const dw = doorSpec.doorW;
                      const dh = doorSpec.doorH;
                      const stepX =
                        doorSpec.count > 1
                          ? (innerL - dw) / (doorSpec.count - 1)
                          : 0;
                      const dy = originY + E + 20;

                      for (let i = 0; i < doorSpec.count; i += 1) {
                        const dx = originX + E + i * stepX;
                        const isFrontTrack = i % 2 === 0;
                        const cx = dx + dw / 2;
                        const cy = dy + dh / 2;
                        const arrowSpan = Math.min(130, dw * 0.25);

                        nodes.push(
                          <g key={`door_coul_${i}`}>
                            <rect
                              x={dx}
                              y={dy + (isFrontTrack ? 0 : 8)}
                              width={dw}
                              height={dh - (isFrontTrack ? 0 : 16)}
                              fill={isFrontTrack ? '#FFFFFF' : '#EFECE5'}
                              fillOpacity={isFrontTrack ? 0.64 : 0.52}
                              stroke="#141311"
                              strokeWidth={4}
                            />
                            {/* Sliding direction arrow in Gold */}
                            <line
                              x1={cx - arrowSpan}
                              y1={cy}
                              x2={cx + arrowSpan}
                              y2={cy}
                              stroke="#D4AF37"
                              strokeWidth={6}
                              strokeLinecap="round"
                            />
                            <polyline
                              points={`${cx - arrowSpan + 28},${cy - 22} ${cx - arrowSpan},${cy} ${cx - arrowSpan + 28},${cy + 22}`}
                              fill="none"
                              stroke="#D4AF37"
                              strokeWidth={6}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <polyline
                              points={`${cx + arrowSpan - 28},${cy - 22} ${cx + arrowSpan},${cy} ${cx + arrowSpan - 28},${cy + 22}`}
                              fill="none"
                              stroke="#D4AF37"
                              strokeWidth={6}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            {/* Recessed vertical gold handle */}
                            <rect
                              x={i === doorSpec.count - 1 ? dx + dw - 34 : dx + 18}
                              y={cy - 110}
                              width={14}
                              height={220}
                              rx={5}
                              fill="#D4AF37"
                              stroke="#141311"
                              strokeWidth={2}
                            />
                          </g>
                        );
                      }
                      return nodes;
                    })()}

                    {/* Total Width L Dimension (Bottom, Gold) */}
                    <g>
                      <line
                        x1={originX}
                        y1={originY + safeH + 30}
                        x2={originX}
                        y2={originY + safeH + 95}
                        stroke="#D4AF37"
                        strokeWidth={3}
                      />
                      <line
                        x1={originX + safeL}
                        y1={originY + safeH + 30}
                        x2={originX + safeL}
                        y2={originY + safeH + 95}
                        stroke="#D4AF37"
                        strokeWidth={3}
                      />
                      <line
                        x1={originX}
                        y1={originY + safeH + 70}
                        x2={originX + safeL}
                        y2={originY + safeH + 70}
                        stroke="#D4AF37"
                        strokeWidth={4}
                      />
                      <text
                        x={originX + safeL / 2}
                        y={originY + safeH + 145}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={dimFontSize}
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        L = {safeL} mm
                      </text>
                    </g>

                    {/* Total Height H Dimension (Left, Gold) */}
                    <g>
                      <line
                        x1={originX - 95}
                        y1={originY}
                        x2={originX - 30}
                        y2={originY}
                        stroke="#D4AF37"
                        strokeWidth={3}
                      />
                      <line
                        x1={originX - 95}
                        y1={originY + safeH}
                        x2={originX - 30}
                        y2={originY + safeH}
                        stroke="#D4AF37"
                        strokeWidth={3}
                      />
                      <line
                        x1={originX - 70}
                        y1={originY}
                        x2={originX - 70}
                        y2={originY + safeH}
                        stroke="#D4AF37"
                        strokeWidth={4}
                      />
                      <text
                        x={originX - 110}
                        y={originY + safeH / 2}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={dimFontSize}
                        fontFamily="monospace"
                        fontWeight="700"
                        transform={`rotate(-90 ${originX - 110} ${originY + safeH / 2})`}
                      >
                        H = {safeH} mm
                      </text>
                    </g>
                  </svg>
                </div>
                )}

                {/* Visual Finishes & Realistic Textures Palette (Synced with Devis Tariffs) */}
                <div className="bg-[#1A1815] border border-[#2A2823] rounded-lg p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-[#E6C58D]">
                      {'🎨 لون الخشب والواجهة / Finition & Couleur'}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {doorMode !== 'none' && (
                        <div className="inline-flex rounded-md border border-[#332F28] bg-[#141311] p-0.5 text-[10px]">
                          {(
                            [
                              ['both', 'Tout'],
                              ['caisson', 'Caisson'],
                              ['doors', 'Façades'],
                            ] as ['both' | 'caisson' | 'doors', string][]
                          ).map(([sKey, sLabel]) => (
                            <button
                              key={sKey}
                              type="button"
                              onClick={() => setFinishScope(sKey)}
                              className={`px-2 py-0.5 rounded transition-colors font-medium ${
                                finishScope === sKey
                                  ? 'bg-[#D4AF37] text-[#141311]'
                                  : 'text-[#B5B0A5] hover:text-white'
                              }`}
                            >
                              {sLabel}
                            </button>
                          ))}
                        </div>
                      )}
                      <span className="text-[10px] font-mono text-[#A8A398]" dir="ltr">
                        {selectedMaterialObj?.pricePerM2 ?? 0} DH/m²
                        {doorMode !== 'none' && doorMaterialId !== materialId
                          ? ` · Façade ${selectedDoorMaterialObj?.pricePerM2 ?? 0} DH/m²`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
                    {FURNITURE_FINISH_PRESETS.map((preset) => {
                      const isActive =
                        finishScope === 'caisson'
                          ? caissonFinish.id === preset.id
                          : finishScope === 'doors'
                            ? (doorMode === 'none' ? caissonFinish.id : doorFinish.id) ===
                              preset.id
                            : (preset.id === 'verre_fume' && doorMode !== 'none'
                                ? doorFinish.id === preset.id
                                : caissonFinish.id === preset.id &&
                                  (doorMode === 'none' || doorFinish.id === preset.id));

                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectFinishSwatch(preset.id)}
                          className={`group flex flex-col items-center gap-1 p-1.5 rounded-lg border text-center transition-all ${
                            isActive
                              ? 'bg-[#24221E] border-[#D4AF37] ring-1 ring-[#D4AF37]'
                              : 'bg-[#141311] border-[#2E2B24] hover:border-[#9A6B32]'
                          }`}
                        >
                          <div
                            className="relative w-full h-6 rounded border border-white/15 flex items-center justify-center overflow-hidden"
                            style={{ background: preset.swatchStyle }}
                          >
                            {preset.isGlass && (
                              <div className="absolute inset-0 border-2 border-[#141311] rounded pointer-events-none" />
                            )}
                            {isActive && (
                              <span className="w-4 h-4 rounded-full bg-[#141311]/85 text-[#D4AF37] flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-medium text-[#F5F3EE] leading-tight line-clamp-1">
                            {preset.labelFr.split('/')[0].trim()}
                          </span>
                          <span className="text-[9px] text-[#A8A398] leading-tight line-clamp-1">
                            {preset.labelAr}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Technical Note Below 2D Schema */}
                {(doorMode === 'coulissante' || effectiveModuleCount > 1 || backType === 'panneau_18mm') && (
                  <div className="bg-[#1E1C18] border border-[#D4AF37]/60 rounded-lg px-3 py-2 text-[11px] text-[#E6C58D] space-y-1">
                    {doorMode === 'coulissante' && (
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-2 h-2 rounded-full bg-[#D4AF37] shrink-0" />
                        <span>
                          {(() => {
                            const backDed = computeBackDeductionMm(backType, backMount, E);
                            const intP = Math.max(40, safeP - 100 - backDed);
                            return `Portes coulissantes : Côtés, fond bas & plafond pleine P (${safeP} mm) · retrait automatique de 100 mm sur montants intermédiaires & étagères (${intP} mm${backDed > 0 ? ` dont -${backDed}mm fond` : ''}) pour le rail`;
                          })()}
                        </span>
                      </div>
                    )}
                    {backType === 'panneau_18mm' && (
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-2 h-2 rounded-full bg-[#C49A5C] shrink-0" />
                        <span>
                          {`Fond arrière Panneau ${E}mm encastré : (H - ${2 * E} mm) × (L_caisson - ${2 * E} mm) · retrait -${E}mm sur montants int. & étagères`}
                        </span>
                      </div>
                    )}
                    {effectiveModuleCount > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-2 h-2 rounded-full bg-[#F5F3EE] shrink-0" />
                        <span>
                          {`Division atelier : ${effectiveModuleCount} caissons indépendants (${moduleSpecs.map((m, i) => `C${i + 1}: ${m.modW}mm`).join(' · ')}) avec côtés, fond, plafond et dos séparés`}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Live KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#A8A398]">
                      {t('Surface (+chute)', 'المساحة (+الضياع)')}
                    </div>
                    <div className="font-mono font-bold text-white mt-0.5" dir="ltr">
                      {formatNumber(summary.totalNetSurfaceM2, 2)} m² (
                      {formatNumber(summary.totalGrossSurfaceM2, 2)})
                    </div>
                  </div>
                  <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#D4AF37]">
                      {t('Panneaux estimés', 'الألواح المطلوبة')}
                    </div>
                    <div className="font-mono font-bold text-[#D4AF37] mt-0.5" dir="ltr">
                      {summary.totalSheetsCount} u (
                      {formatNumber(
                        summary.groups.reduce((s, g) => s + g.exactSheetsCount, 0),
                        2
                      )}
                      )
                    </div>
                  </div>
                  <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#A8A398]">
                      {t('Chant PVC 1L', 'البانضة شون 1L')}
                    </div>
                    <div className="font-mono font-bold text-white mt-0.5" dir="ltr">
                      {formatNumber(summary.totalChantMl, 2)} ml
                    </div>
                  </div>
                  <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-2.5">
                    <div className="text-[10px] text-[#A8A398]">
                      {hasPrices
                        ? t('Coût matière', 'تكلفة المواد')
                        : t('Pièces / Quinc.', 'القطع / الإكسسوار')}
                    </div>
                    <div className="font-mono font-bold text-[#E6C58D] mt-0.5" dir="ltr">
                      {hasPrices
                        ? formatMAD(summary.totalMaterialCostMad)
                        : `${summary.totalPiecesCount} pcs`}
                    </div>
                  </div>
                </div>
              </div>

              {/* Automatic Pieces Table (with E=18mm deduction) */}
              <div className="bg-white border border-[#DCD9D0] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F4F2EC] border-b border-[#E5E3DD] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#1C1B18]">
                    <Layers className="w-4 h-4 text-[#9A6B32]" />
                    <span>
                      {t(
                        `Décomposition automatique (déduction E=${E}mm) · ${summary.totalPiecesCount} pièces`,
                        `تفصيل القطع التلقائي (خصم ${E}مم) · ${summary.totalPiecesCount} قطعة`
                      )}
                    </span>
                  </div>
                  {(totalDrawers > 0 || totalRails > 0 || doorSpec.totalHinges > 0 || doorSpec.totalVerins > 0 || doorSpec.railCount > 0) && (
                    <span className="text-[11px] font-mono text-[#9A6B32]" dir="ltr">
                      {doorSpec.mode === 'battante'
                        ? `+ ${doorSpec.totalHinges} charn. ${hingeType === 'samble' ? 'Samble' : hingeType === 'demi_coude' ? 'Demi-coudée' : 'Coudée'} `
                        : ''}
                      {doorSpec.totalVerins > 0
                        ? `+ ${doorSpec.totalVerins} vérin(s) abattant `
                        : ''}
                      {doorSpec.mode === 'coulissante'
                        ? `+ 2 rails coulissants (${formatNumber(doorSpec.totalRailMl, 2)} ml) `
                        : ''}
                      {totalDrawers > 0 ? `+ ${totalDrawers} coulisse(s) tiroir ` : ''}
                      {totalRails > 0 ? `+ ${totalRails} tringle(s)` : ''}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto max-h-56 overflow-y-auto">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E3DD] bg-[#FAF9F6] text-[10px] font-semibold uppercase text-[#57534A]">
                        <th className="py-2 px-3 text-start">{t('Pièce', 'القطعة')}</th>
                        <th className="py-2 px-2 text-start">{t('Matériau', 'المادة')}</th>
                        <th className="py-2 px-2 text-end">L (mm)</th>
                        <th className="py-2 px-2 text-end">l (mm)</th>
                        <th className="py-2 px-2 text-end">{t('Qté', 'الكمية')}</th>
                        <th className="py-2 px-3 text-end">Chant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE5]">
                      {previewPieces.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-1.5 px-3 font-medium text-[#1C1B18]">
                            {p.partName}
                          </td>
                          <td className="py-1.5 px-2 text-[11px] text-[#6E6A61]">
                            {p.id.includes('_fond_') ||
                            p.materialName === HDF_BACK_MATERIAL ||
                            p.materialName === PANNEAU_8_BACK_MATERIAL
                              ? p.materialName
                              : p.sourceType === 'door'
                                ? p.materialName
                                : `Panneau ${E}mm`}
                          </td>
                          <td className="py-1.5 px-2 text-end font-mono tabular-nums" dir="ltr">
                            {p.lengthMm}
                          </td>
                          <td className="py-1.5 px-2 text-end font-mono tabular-nums" dir="ltr">
                            {p.widthMm}
                          </td>
                          <td className="py-1.5 px-2 text-end font-mono font-bold tabular-nums" dir="ltr">
                            {p.quantity}
                          </td>
                          <td className="py-1.5 px-3 text-end font-mono text-[11px] text-[#57534A]" dir="ltr">
                            {formatChantCode(p.chantLong, p.chantLarge)} (
                            {formatNumber(getPieceChantMl(p), 2)}m)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#E5E3DD] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#57534A]">
            {editingItem
              ? t(
                  'Les modifications mettront à jour cet élément, le Débitage (panneaux 18mm regroupés), les chants PVC, le Devis et le Contrat.',
                  'سيتم تحديث هذا العنصر وحساب التقطيع والشريط والدوفي والعقد تلقائياً دون تصفير المشروع.'
                )
              : t(
                  'Le module configuré et toutes ses pièces exactes seront ajoutés au Calculateur et à la Fiche de Débitage.',
                  'سيتم إرسال التصميم وجميع قطعه المفصلة مباشرة إلى الحاسبة وورقة التقطيع.'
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
              onClick={handleConfirmSend}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#141311] bg-[#D4AF37] hover:bg-[#E2BE48] rounded-md transition-colors shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              {editingItem
                ? t('Enregistrer la modification', 'حفظ التعديل')
                : '✅ إرسال للتقطيع والدوفي'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
