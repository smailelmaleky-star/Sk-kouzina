import {
  BackMountMode,
  BackType,
  BlauerLine,
  CaissonCategory,
  CaissonLine,
  CaissonShape,
  CornerOrientation,
  CornerShelfMode,
  DebitageCaissonOverride,
  DebitageDoorOverride,
  DebitagePiece,
  DebitageSheetSettings,
  DevisDocument,
  DoorLine,
  DoorSheetMode,
  TariffCatalog,
  TariffMaterial,
  WorkType,
} from '../types/devis';

export const HDF_BACK_MATERIAL = 'HDF 5mm (Fond arrière)';
export const PANNEAU_8_BACK_MATERIAL = 'Fond arrière Panneau 8mm';

export function isThinBackMaterial(materialName: string): boolean {
  const m = (materialName || '').trim();
  return m === HDF_BACK_MATERIAL || m === PANNEAU_8_BACK_MATERIAL;
}

/**
 * Détecte un ancien libellé "Fond arrière Panneau 18mm" (épaisseur >= 10mm)
 * pour le fusionner automatiquement dans le même pool de découpe que le caisson/Niche.
 */
export function isThickBackMaterialLabel(materialName: string): boolean {
  const m = (materialName || '').trim();
  return /^Fond arri[èe]re Panneau\s+(?:1\d|[2-4]\d)mm$/i.test(m);
}

/**
 * Calcule la position exacte des étagères (en mm depuis le bas de la zone utile `upperH`)
 * ainsi que la hauteur libre restante en haut (négative en cas de dépassement).
 */
export function computeShelfLayoutMm(
  upperH: number,
  shelfCount: number,
  E: number,
  customClearancesMm?: number[]
): {
  clearancesMm: number[];
  centersFromBottomMm: number[];
  remainingTopMm: number;
  equalGapMm: number;
  isOverflow: boolean;
} {
  const count = Math.max(0, Math.round(shelfCount));
  const safeUpper = Math.max(0, Math.round(upperH));
  const safeE = Math.max(10, Math.round(E));
  const totalThickness = count * safeE;
  const freeSpace = safeUpper - totalThickness;
  const equalGapMm =
    count >= 0 ? Math.max(0, Math.round(freeSpace / (count + 1))) : 0;

  if (count === 0) {
    return {
      clearancesMm: [],
      centersFromBottomMm: [],
      remainingTopMm: safeUpper,
      equalGapMm: safeUpper,
      isOverflow: false,
    };
  }

  const hasCustom =
    Array.isArray(customClearancesMm) && customClearancesMm.length > 0;
  const clearancesMm: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const raw = hasCustom ? customClearancesMm![i] : undefined;
    const gap =
      raw !== undefined && Number.isFinite(raw) && raw >= 0
        ? Math.round(raw)
        : equalGapMm;
    clearancesMm.push(gap);
  }

  const centersFromBottomMm: number[] = [];
  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    cursor += clearancesMm[i];
    centersFromBottomMm.push(cursor + safeE / 2);
    cursor += safeE;
  }

  const remainingTopMm = safeUpper - cursor;
  return {
    clearancesMm,
    centersFromBottomMm,
    remainingTopMm,
    equalGapMm,
    isOverflow: remainingTopMm < 0,
  };
}

/**
 * Retourne le matériau High Gloss dédié pour les portes / façades.
 */
export function findHighGlossMaterial(tariffs: TariffCatalog): TariffMaterial {
  const exact = tariffs.materials.find((m) => m.id === 'mat_mdf_acrylique');
  if (exact) return exact;
  const byName = tariffs.materials.find((m) => /high\s*gloss|acrylique/i.test(m.label));
  if (byName) return byName;
  const facade = tariffs.materials.find((m) => m.category === 'facade');
  if (facade) return facade;
  return (
    tariffs.materials[0] ?? {
      id: 'mat_mdf_acrylique',
      label: 'Acrylique High Gloss / Anti-traces',
      category: 'facade',
      pricePerM2: 860,
      description: 'Feuille dédiée High Gloss',
    }
  );
}

/**
 * Résout le matériau / pool de feuille de coupe pour une porte selon le mode choisi :
 * - 'high_gloss' : feuille dédiée High Gloss
 * - 'same_as_caisson' : même panneau que le caisson / Niche lié (ou premier caisson du projet)
 */
export function resolveDoorMaterialForDebitage(
  door: DoorLine,
  override: DebitageDoorOverride | undefined,
  devis: DevisDocument,
  tariffs: TariffCatalog
): { materialId: string; materialName: string; mode: DoorSheetMode | 'custom' } {
  const effectiveMode =
    override?.doorSheetMode ??
    door.doorSheetMode ??
    devis.debitage?.defaultDoorSheetMode;

  if (effectiveMode === 'same_as_caisson') {
    const linkedId = override?.linkedCaissonId ?? door.linkedCaissonId;
    let targetCaisson = linkedId
      ? devis.caissons.find((c) => c.id === linkedId)
      : undefined;
    if (!targetCaisson && door.label.includes('—')) {
      const suffix = door.label.split('—').pop()?.trim().toLowerCase() || '';
      if (suffix) {
        targetCaisson = devis.caissons.find(
          (c) =>
            c.label.trim().toLowerCase() === suffix ||
            suffix.includes(c.label.trim().toLowerCase()) ||
            c.label.trim().toLowerCase().includes(suffix)
        );
      }
    }
    if (!targetCaisson) {
      targetCaisson = devis.caissons[0];
    }
    if (targetCaisson) {
      const mat = tariffs.materials.find((m) => m.id === targetCaisson!.materialId);
      return {
        materialId: targetCaisson.materialId,
        materialName: mat?.label ?? 'Latté Mélaminé 18mm',
        mode: 'same_as_caisson',
      };
    }
  }

  if (effectiveMode === 'high_gloss') {
    const hg = findHighGlossMaterial(tariffs);
    return {
      materialId: hg.id,
      materialName: hg.label,
      mode: 'high_gloss',
    };
  }

  const currentMat = tariffs.materials.find((m) => m.id === door.materialId);
  const label = currentMat?.label ?? 'Façade sur mesure';
  const inferredMode: DoorSheetMode | 'custom' = /high\s*gloss|acrylique/i.test(label)
    ? 'high_gloss'
    : devis.caissons.some((c) => c.materialId === door.materialId)
      ? 'same_as_caisson'
      : 'custom';
  return {
    materialId: door.materialId,
    materialName: label,
    mode: inferredMode,
  };
}

export function getDefaultBackMountMode(backType: BackType): BackMountMode {
  if (backType === 'panneau_8mm') return 'applique';
  if (backType === 'hdf_5mm') return 'encastre';
  return 'encastre';
}

export function computeBackDeductionMm(
  backType: BackType,
  backMount: BackMountMode | undefined,
  panelThicknessMm: number
): number {
  const E = Math.max(10, Math.min(40, Number.isFinite(panelThicknessMm) ? panelThicknessMm : 18));
  if (backType === 'none') return 0;
  if (backType === 'panneau_18mm') return E;
  if (backType === 'panneau_8mm') {
    return backMount === 'rainure' ? 8 + E : 8;
  }
  // hdf_5mm: encastre (-5mm) by default, applique (0mm) keeps full P
  return backMount === 'applique' ? 0 : 5;
}

export function getBackPieceMaterialName(
  backType: BackType,
  caissonMaterialName: string,
  panelThicknessMm: number
): string {
  const E = Math.max(10, Math.min(40, Number.isFinite(panelThicknessMm) ? panelThicknessMm : 18));
  if (backType === 'hdf_5mm') return HDF_BACK_MATERIAL;
  if (backType === 'panneau_8mm') return PANNEAU_8_BACK_MATERIAL;
  if (backType === 'panneau_18mm') {
    const baseMat = (caissonMaterialName || '').trim();
    return baseMat || `Panneau ${E}mm`;
  }
  return '';
}

export function detectCaissonShapeAndWing2(
  label: string,
  category: CaissonCategory,
  widthMm: number,
  depthMm?: number
): { shape: CaissonShape; secondWidthMm: number } {
  const upper = (label || '').toUpperCase();
  const quadMatch = (label || '').match(
    /(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)/
  );
  if (
    upper.includes('COIN FERM') ||
    upper.includes('COIN_FERM') ||
    upper.includes('FERME') ||
    upper.includes('FERMÉ') ||
    label.includes('كوان مسدود')
  ) {
    return { shape: 'coin_ferme', secondWidthMm: widthMm };
  }
  const isCorner63 =
    Math.round(widthMm) === 630 &&
    (category === 'caissons_hauts' || (depthMm !== undefined && depthMm <= 400));
  if (
    upper.includes('EN C') ||
    upper.includes('EN L') ||
    upper.includes('COIN L') ||
    upper.includes('COIN_L') ||
    upper.includes('ANGLE') ||
    label.includes('كوان') ||
    isCorner63 ||
    Boolean(quadMatch)
  ) {
    const rawL2 = quadMatch ? rawDimToMm(Number(quadMatch[3].replace(',', '.'))) : 0;
    const fallbackL2 = category === 'caissons_hauts' || isCorner63 ? Math.min(widthMm, 630) : widthMm;
    return {
      shape: 'angle_l',
      secondWidthMm: rawL2 > 0 ? rawL2 : fallbackL2,
    };
  }
  return { shape: 'standard', secondWidthMm: widthMm };
}

export interface WorkTypeRules {
  id: WorkType;
  labelFr: string;
  labelAr: string;
  defaultCategory: CaissonCategory;
  defaultHeightMm: number;
  defaultWidthMm: number;
  defaultDepthMm: number;
  defaultTopStyle: 'traverses' | 'plafond';
  defaultWithoutBack: boolean;
  hasDoorsDefault: boolean;
}

export const WORK_TYPE_RULES: Record<WorkType, WorkTypeRules> = {
  cuisine: {
    id: 'cuisine',
    labelFr: 'Cuisine',
    labelAr: 'مطبخ',
    defaultCategory: 'caissons_bas',
    defaultHeightMm: 700,
    defaultWidthMm: 800,
    defaultDepthMm: 560,
    defaultTopStyle: 'plafond',
    defaultWithoutBack: false,
    hasDoorsDefault: true,
  },
  dressing: {
    id: 'dressing',
    labelFr: 'Dressing',
    labelAr: 'دريسينغ',
    defaultCategory: 'dressing',
    defaultHeightMm: 2400,
    defaultWidthMm: 1000,
    defaultDepthMm: 600,
    defaultTopStyle: 'plafond',
    defaultWithoutBack: false,
    hasDoorsDefault: true,
  },
  placard: {
    id: 'placard',
    labelFr: 'Placard',
    labelAr: 'بلاكار',
    defaultCategory: 'placard',
    defaultHeightMm: 2400,
    defaultWidthMm: 1200,
    defaultDepthMm: 600,
    defaultTopStyle: 'plafond',
    defaultWithoutBack: false,
    hasDoorsDefault: true,
  },
  niche: {
    id: 'niche',
    labelFr: 'Niche',
    labelAr: 'نيش',
    defaultCategory: 'niche',
    defaultHeightMm: 2000,
    defaultWidthMm: 1000,
    defaultDepthMm: 300,
    defaultTopStyle: 'plafond',
    defaultWithoutBack: true,
    hasDoorsDefault: false,
  },
};

export function inferWorkTypeFromDevis(devis: DevisDocument): WorkType {
  if (devis.debitage?.workType) return devis.debitage.workType;
  if (devis.client.projectType === 'Dressing sur mesure') return 'dressing';
  if (devis.client.projectType === 'Placard sur mesure') return 'placard';
  if (devis.client.projectType === 'Niche sur mesure') return 'niche';
  return 'cuisine';
}

export interface CaissonDebitageCard {
  caisson: CaissonLine;
  included: boolean;
  heightMm: number;
  widthMm: number;
  depthMm: number;
  quantity: number;
  topStyle: 'traverses' | 'plafond';
  shelfCount: number;
  dividerCount: number;
  withoutBack: boolean;
  backType: BackType;
  backMount: BackMountMode;
  hasSlidingDoors: boolean;
  moduleCount: number;
  caissonShape: CaissonShape;
  secondWidthMm: number;
  cornerOrientation?: CornerOrientation;
  cornerShelfMode?: CornerShelfMode;
  materialName: string;
  pieces: DebitagePiece[];
  hasCustomPieces: boolean;
  totalPiecesCount: number;
  panelNetSurfaceM2: number;
  panelGrossSurfaceM2: number;
  panelSheetFraction: number;
  hdfNetSurfaceM2: number;
  hdfGrossSurfaceM2: number;
  hdfSheetFraction: number;
  netSurfaceM2: number;
  grossSurfaceM2: number;
  chantMl: number;
  panelCostMad: number;
  chantCostMad: number;
  totalMaterialCostMad: number;
}

export interface DoorDebitageCard {
  door: DoorLine;
  included: boolean;
  heightMm: number;
  widthMm: number;
  quantity: number;
  materialName: string;
  piece: DebitagePiece;
  netSurfaceM2: number;
  grossSurfaceM2: number;
  sheetFraction: number;
  chantMl: number;
  panelCostMad: number;
  chantCostMad: number;
  totalMaterialCostMad: number;
}

export interface MaterialGroupSummary {
  materialName: string;
  isHdf: boolean;
  pieces: DebitagePiece[];
  totalPiecesCount: number;
  netSurfaceM2: number;
  grossSurfaceM2: number;
  exactSheetsCount: number;
  estimatedSheetsCount: number;
  chantLinearMeters: number;
  panelCostMad: number;
  chantCostMad: number;
  totalMaterialCostMad: number;
}

export interface DebitageSummaryTotals {
  groups: MaterialGroupSummary[];
  totalPiecesCount: number;
  totalNetSurfaceM2: number;
  totalGrossSurfaceM2: number;
  totalSheetsCount: number;
  totalChantMl: number;
  sheetAreaM2: number;
  totalPanelCostMad: number;
  totalChantCostMad: number;
  totalMaterialCostMad: number;
}

export interface PlacedCutPiece {
  id: string;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  rotated: boolean;
  partName: string;
  sourceLabel: string;
  origLengthMm: number;
  origWidthMm: number;
}

export interface CuttingSheetLayout {
  sheetIndex: number;
  materialName: string;
  sheetLengthMm: number;
  sheetWidthMm: number;
  placements: PlacedCutPiece[];
  usedAreaM2: number;
  wastePercentReal: number;
  oversizedPieces: Array<{
    partName: string;
    sourceLabel: string;
    lengthMm: number;
    widthMm: number;
  }>;
}

export function getPieceSurfaceM2(
  piece: Pick<DebitagePiece, 'lengthMm' | 'widthMm' | 'quantity'>
): number {
  const l = Math.max(0, Number.isFinite(piece.lengthMm) ? piece.lengthMm : 0);
  const w = Math.max(0, Number.isFinite(piece.widthMm) ? piece.widthMm : 0);
  const q = Math.max(0, Number.isFinite(piece.quantity) ? piece.quantity : 0);
  return (l / 1000) * (w / 1000) * q;
}

export function getPieceChantMl(
  piece: Pick<
    DebitagePiece,
    'lengthMm' | 'widthMm' | 'quantity' | 'chantLong' | 'chantLarge'
  >
): number {
  const l = Math.max(0, Number.isFinite(piece.lengthMm) ? piece.lengthMm : 0);
  const w = Math.max(0, Number.isFinite(piece.widthMm) ? piece.widthMm : 0);
  const q = Math.max(0, Number.isFinite(piece.quantity) ? piece.quantity : 0);
  const cL = Math.max(0, Math.min(2, piece.chantLong || 0));
  const cW = Math.max(0, Math.min(2, piece.chantLarge || 0));
  return ((cL * l + cW * w) / 1000) * q;
}

export function formatChantCode(chantLong: number, chantLarge: number): string {
  if (chantLong === 0 && chantLarge === 0) return 'Aucun';
  if (chantLong === 2 && chantLarge === 2) return '4 côtés (2L + 2l)';
  const parts: string[] = [];
  if (chantLong > 0) parts.push(`${chantLong}L`);
  if (chantLarge > 0) parts.push(`${chantLarge}l`);
  return parts.join(' + ');
}

function getCategoryDefaultDimsMm(category: CaissonCategory): {
  H: number;
  L: number;
  P: number;
} {
  if (category === 'caissons_hauts') return { H: 700, L: 800, P: 320 };
  if (category === 'colonnes') return { H: 2100, L: 600, P: 560 };
  if (category === 'dressing') return { H: 2400, L: 1000, P: 600 };
  if (category === 'placard') return { H: 2400, L: 1200, P: 600 };
  if (category === 'niche') return { H: 2000, L: 1000, P: 300 };
  return { H: 700, L: 800, P: 560 };
}

function rawDimToMm(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw >= 250 ? Math.round(raw) : Math.round(raw * 10);
}

export function parseDimensionsFromLabel(
  label: string,
  category: CaissonCategory
): { H: number; L: number; P: number } {
  const defaults = getCategoryDefaultDimsMm(category);
  const cleaned = (label || '')
    .replace(/\b(?:1[0-9]|2[0-5]|[1-9])\s*mm\b/gi, ' ')
    .trim();

  // 1. Named dimensions e.g. "L600 H700 P560" or "H:70 L:80 P:58"
  const hNamed = cleaned.match(/\bH\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  const lNamed = cleaned.match(/\bL\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  const pNamed = cleaned.match(/\bP\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
  if (hNamed || lNamed || pNamed) {
    return {
      H: hNamed ? rawDimToMm(Number(hNamed[1].replace(',', '.'))) || defaults.H : defaults.H,
      L: lNamed ? rawDimToMm(Number(lNamed[1].replace(',', '.'))) || defaults.L : defaults.L,
      P: pNamed ? rawDimToMm(Number(pNamed[1].replace(',', '.'))) || defaults.P : defaults.P,
    };
  }

  // 2a. Quad dimensions e.g. "700*930*930*580" (H*L1*L2*P) or "700*630*630*330"
  const quadMatch = cleaned.match(
    /(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)/
  );
  if (quadMatch) {
    const d1 = rawDimToMm(Number(quadMatch[1].replace(',', '.')));
    const d2 = rawDimToMm(Number(quadMatch[2].replace(',', '.')));
    const d4 = rawDimToMm(Number(quadMatch[4].replace(',', '.')));
    if (d1 > 0 && d2 > 0 && d4 > 0) {
      return { H: d1, L: d2, P: d4 };
    }
  }

  // 2b. Triple dimensions e.g. "700*800*580" (H*L*P) or "80x70x56"
  const tripleMatch = cleaned.match(
    /(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)/
  );
  if (tripleMatch) {
    const d1 = rawDimToMm(Number(tripleMatch[1].replace(',', '.')));
    const d2 = rawDimToMm(Number(tripleMatch[2].replace(',', '.')));
    const d3 = rawDimToMm(Number(tripleMatch[3].replace(',', '.')));
    if (d1 > 0 && d2 > 0 && d3 > 0) {
      return { H: d1, L: d2, P: d3 };
    }
  }

  // 3. Pair dimensions e.g. "80x70" -> L x H with category default P
  const pairMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*[xX×*]\s*(\d+(?:[.,]\d+)?)/);
  if (pairMatch) {
    const d1 = rawDimToMm(Number(pairMatch[1].replace(',', '.')));
    const d2 = rawDimToMm(Number(pairMatch[2].replace(',', '.')));
    if (d1 > 0 && d2 > 0) {
      return { H: d2, L: d1, P: defaults.P };
    }
  }

  // 4. Single width number e.g. "Caisson 60" or "60" -> L=600mm, defaults for H/P
  const singleMatch = cleaned.match(/\b(\d{2,4})\b/);
  if (singleMatch) {
    const lMm = rawDimToMm(Number(singleMatch[1]));
    if (lMm >= 150 && lMm <= 3000) {
      return { H: defaults.H, L: lMm, P: defaults.P };
    }
  }

  return defaults;
}

export function getDefaultShelfCountByHeight(
  heightMm: number,
  options?: {
    category?: CaissonCategory;
    label?: string;
  }
): number {
  const label = options?.label || '';
  const upper = label.toUpperCase();
  const isNormal = /\bNORMAL\b/i.test(upper) || label.includes('عادي');
  const isEvier =
    !isNormal &&
    (upper.includes('EVIER') ||
      upper.includes('ÉVIER') ||
      label.includes('حوض') ||
      label.includes('ليفي'));
  const isPlaque =
    !isNormal && (upper.includes('PLAQUE') || label.includes('بلاك'));
  const isFour = !isNormal && upper.includes('FOUR');

  if (isEvier || isPlaque) return 0;
  if (isFour) {
    return options?.category === 'colonnes' ? 3 : 0;
  }

  const h = Number.isFinite(heightMm) ? heightMm : 700;
  if (h < 300) return 0;
  if (h < 550) return 1;
  if (h < 1000) return 2; // 700 mm (70 cm / السبعين) = 2 étagères
  if (h < 1500) return 3;
  if (h < 2150) return 4;
  return 5;
}

export function getDefaultTopStyleForCaisson(
  c: Pick<CaissonLine, 'category' | 'label' | 'topStyle' | 'caissonShape'>,
  shapeOverride?: CaissonShape
): 'traverses' | 'plafond' {
  const label = c.label || '';
  const upper = label.toUpperCase();
  const shape = shapeOverride ?? c.caissonShape;
  const isAngleKeyword =
    shape === 'angle_l' ||
    upper.includes('EN L') ||
    upper.includes('COIN L') ||
    upper.includes('EN C') ||
    (label.includes('كوان') && !label.includes('كوان مسدود'));

  // Coin L garde toujours ses 2 panneaux complets fond bas + fond haut sans traverse
  if (isAngleKeyword) return 'plafond';

  const isNormal = /\bNORMAL\b/i.test(upper) || label.includes('عادي');
  if (isNormal) return 'plafond';

  if (c.topStyle === 'traverses' || c.topStyle === 'plafond') {
    return c.topStyle;
  }

  const isEvier =
    upper.includes('EVIER') ||
    upper.includes('ÉVIER') ||
    label.includes('حوض') ||
    label.includes('ليفي');
  const isPlaque = upper.includes('PLAQUE') || label.includes('بلاك');

  // Traverses réservées exclusivement aux types Plaque et Évier
  return isEvier || isPlaque ? 'traverses' : 'plafond';
}

export function getDefaultShelfCount(
  c: Pick<CaissonLine, 'category' | 'label' | 'shelfCount'>,
  heightMm: number
): number {
  if (c.shelfCount !== undefined && Number.isFinite(c.shelfCount)) {
    return Math.max(0, Math.round(c.shelfCount));
  }
  return getDefaultShelfCountByHeight(heightMm, {
    category: c.category,
    label: c.label,
  });
}

export function resolveCaissonDimensionsMm(
  c: CaissonLine,
  override?: DebitageCaissonOverride
): { H: number; L: number; P: number; quantity: number } {
  const parsed = parseDimensionsFromLabel(c.label, c.category);
  const baseH =
    Number.isFinite(c.heightCm) && c.heightCm > 0
      ? Math.round(c.heightCm * 10)
      : parsed.H;
  const baseL =
    Number.isFinite(c.widthCm) && c.widthCm > 0
      ? Math.round(c.widthCm * 10)
      : parsed.L;
  const baseP =
    Number.isFinite(c.depthCm) && c.depthCm > 0
      ? Math.round(c.depthCm * 10)
      : parsed.P;
  const baseQ =
    Number.isFinite(c.quantity) && c.quantity >= 0 ? Math.round(c.quantity) : 1;

  return {
    H: override?.heightMm !== undefined ? override.heightMm : baseH,
    L: override?.widthMm !== undefined ? override.widthMm : baseL,
    P: override?.depthMm !== undefined ? override.depthMm : baseP,
    quantity: override?.quantity !== undefined ? override.quantity : baseQ,
  };
}

export interface StructureDecompositionInput {
  idPrefix: string;
  sourceId?: string;
  sourceLabel: string;
  category: CaissonCategory;
  materialName: string;
  H: number;
  L: number;
  P: number;
  quantity: number;
  panelThicknessMm: number;
  topStyle: 'traverses' | 'plafond';
  shelfCount: number;
  dividerCount: number;
  withoutBack: boolean;
  backType?: BackType;
  backMount?: BackMountMode;
  hasSlidingDoors?: boolean;
  moduleCount?: number;
  caissonShape?: CaissonShape;
  secondWidthMm?: number;
  cornerOrientation?: CornerOrientation;
  cornerShelfMode?: CornerShelfMode;
  wing1ShelfCount?: number;
  wing2ShelfCount?: number;
}

function buildStandardBackPieces(params: {
  idPrefix: string;
  sourceId?: string;
  sourceLabel: string;
  materialName: string;
  resolvedBackType: BackType;
  backMount: BackMountMode;
  safeH: number;
  safeL: number;
  innerH: number;
  innerL: number;
  E: number;
  safeQty: number;
  isEvier: boolean;
}): DebitagePiece[] {
  const {
    idPrefix,
    sourceId,
    sourceLabel,
    materialName,
    resolvedBackType,
    backMount,
    safeH,
    safeL,
    innerH,
    innerL,
    E,
    safeQty,
    isEvier,
  } = params;

  if (resolvedBackType === 'none' || safeQty <= 0) return [];
  const backMat = getBackPieceMaterialName(resolvedBackType, materialName, E);
  const note = isEvier ? 'Découpe plomberie' : undefined;

  if (resolvedBackType === 'hdf_5mm') {
    return [
      {
        id: `${idPrefix}_hdf`,
        sourceType: 'caisson',
        sourceId,
        sourceLabel,
        partName:
          backMount === 'applique'
            ? '1 Fond arrière HDF 5mm (en applique · H-4 × L-4)'
            : '1 Fond arrière HDF 5mm (encastré · H-4 × L-4)',
        materialName: backMat,
        lengthMm: Math.max(10, safeH - 4),
        widthMm: Math.max(10, safeL - 4),
        quantity: 1 * safeQty,
        chantLong: 0,
        chantLarge: 0,
        note,
      },
    ];
  }

  if (resolvedBackType === 'panneau_8mm') {
    const isRainure = backMount === 'rainure';
    return [
      {
        id: `${idPrefix}_fond_8mm`,
        sourceType: 'caisson',
        sourceId,
        sourceLabel,
        partName: isRainure
          ? `1 Fond arrière Panneau 8mm (en rainure · H-${2 * E - 10} × L-${2 * E - 10})`
          : '1 Fond arrière Panneau 8mm (en applique · H-4 × L-4)',
        materialName: backMat,
        lengthMm: isRainure ? Math.max(10, innerH + 10) : Math.max(10, safeH - 4),
        widthMm: isRainure ? Math.max(10, innerL + 10) : Math.max(10, safeL - 4),
        quantity: 1 * safeQty,
        chantLong: 0,
        chantLarge: 0,
        note,
      },
    ];
  }

  return [
    {
      id: `${idPrefix}_fond_pan`,
      sourceType: 'caisson',
      sourceId,
      sourceLabel,
      partName: `1 Fond arrière Panneau ${E}mm (H-2×${E} × L-2×${E})`,
      materialName: backMat,
      lengthMm: innerH,
      widthMm: innerL,
      quantity: 1 * safeQty,
      chantLong: 0,
      chantLarge: 0,
      note,
    },
  ];
}

export function decomposeStructureToPieces(
  input: StructureDecompositionInput
): DebitagePiece[] {
  const E = Math.max(
    10,
    Math.min(40, Number.isFinite(input.panelThicknessMm) ? input.panelThicknessMm : 18)
  );
  const safeH = Math.max(10, Math.round(input.H));
  const safeL = Math.max(10, Math.round(input.L));
  const safeP = Math.max(10, Math.round(input.P));
  const safeQty = Math.max(0, Math.round(input.quantity));
  const safeDividers = Math.max(0, Math.round(input.dividerCount));
  const safeShelves = Math.max(0, Math.round(input.shelfCount));

  const innerL = Math.max(10, safeL - 2 * E);
  const innerH = Math.max(10, safeH - 2 * E);

  const resolvedBackType: BackType =
    input.backType ?? (input.withoutBack ? 'none' : 'hdf_5mm');
  const resolvedBackMount: BackMountMode =
    input.backMount ?? getDefaultBackMountMode(resolvedBackType);
  const backThicknessMm = computeBackDeductionMm(
    resolvedBackType,
    resolvedBackMount,
    E
  );
  const slidingDeductionMm = input.hasSlidingDoors ? 100 : 0;
  // Exterior sides, Fond bas & Plafond keep full depth P;
  // ONLY interior dividers & shelves subtract sliding rail setback (100mm) + back deduction (e.g. 18mm).
  const interiorDepth = Math.max(40, safeP - slidingDeductionMm - backThicknessMm);
  const safeModules = Math.max(1, Math.min(6, Math.round(input.moduleCount ?? 1)));

  const upper = (input.sourceLabel || '').toUpperCase();
  const isEvier =
    upper.includes('EVIER') ||
    upper.includes('ÉVIER') ||
    (input.sourceLabel || '').includes('حوض') ||
    (input.sourceLabel || '').includes('ليفي');
  const isFour = upper.includes('FOUR');

  const detected = detectCaissonShapeAndWing2(
    input.sourceLabel,
    input.category,
    safeL,
    safeP
  );
  const shape: CaissonShape = input.caissonShape ?? detected.shape;
  const L1 = safeL;
  const L2 = Math.max(200, Math.round(input.secondWidthMm ?? detected.secondWidthMm));

  // === 1. CAISSON D'ANGLE "COIN L / EN C" ===
  if (shape === 'angle_l') {
    const pieces: DebitagePiece[] = [
      {
        id: `${input.idPrefix}_angle_fond_bas`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `1 Fond bas en L (${L1}×${L2} · retour P=${safeP}mm)`,
        materialName: input.materialName,
        lengthMm: L1,
        widthMm: L2,
        quantity: 1 * safeQty,
        chantLong: 2,
        chantLarge: 0,
        note: `Découpe en L · retour ${safeP}mm`,
      },
      {
        id: `${input.idPrefix}_angle_plafond`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `1 Plafond / Fond haut en L (${L1}×${L2} · retour P=${safeP}mm)`,
        materialName: input.materialName,
        lengthMm: L1,
        widthMm: L2,
        quantity: 1 * safeQty,
        chantLong: 2,
        chantLarge: 0,
        note: `Découpe en L · sans traverse · retour ${safeP}mm`,
      },
    ];

    pieces.push(
      {
        id: `${input.idPrefix}_angle_cotes`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `2 Montants extérieurs (H-${2 * E} × P)`,
        materialName: input.materialName,
        lengthMm: innerH,
        widthMm: safeP,
        quantity: 2 * safeQty,
        chantLong: 1,
        chantLarge: 0,
      },
      {
        id: `${input.idPrefix}_angle_jonction`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `2 Montants arrière de jonction (H-${2 * E})`,
        materialName: input.materialName,
        lengthMm: innerH,
        widthMm: 100,
        quantity: 2 * safeQty,
        chantLong: 0,
        chantLarge: 0,
        note: 'Jonction angle arrière 90°',
      }
    );

    const cornerShelfMode: CornerShelfMode = input.cornerShelfMode ?? 'l_shape';
    if (cornerShelfMode === 'per_wing') {
      const w1Count = Math.max(0, Math.round(input.wing1ShelfCount ?? safeShelves));
      const w2Count = Math.max(0, Math.round(input.wing2ShelfCount ?? 0));
      const wing1ShelfLen = Math.max(80, L1 - safeP - E);
      const wing2ShelfLen = Math.max(80, L2 - safeP - E);
      if (w1Count > 0) {
        pieces.push({
          id: `${input.idPrefix}_angle_etag_aile1`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName:
            backThicknessMm > 0
              ? `Étagère(s) droites Aile 1 (${wing1ShelfLen}×${interiorDepth} · -${backThicknessMm}mm fond)`
              : `Étagère(s) droites Aile 1 (${wing1ShelfLen}×${interiorDepth})`,
          materialName: input.materialName,
          lengthMm: wing1ShelfLen,
          widthMm: interiorDepth,
          quantity: w1Count * safeQty,
          chantLong: 1,
          chantLarge: 0,
        });
      }
      if (w2Count > 0) {
        pieces.push({
          id: `${input.idPrefix}_angle_etag_aile2`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName:
            backThicknessMm > 0
              ? `Étagère(s) droites Aile 2 (${wing2ShelfLen}×${interiorDepth} · -${backThicknessMm}mm fond)`
              : `Étagère(s) droites Aile 2 (${wing2ShelfLen}×${interiorDepth})`,
          materialName: input.materialName,
          lengthMm: wing2ShelfLen,
          widthMm: interiorDepth,
          quantity: w2Count * safeQty,
          chantLong: 1,
          chantLarge: 0,
        });
      }
    } else if (safeShelves > 0) {
      const shelfL1 = Math.max(80, L1 - backThicknessMm);
      const shelfL2 = Math.max(80, L2 - backThicknessMm);
      pieces.push({
        id: `${input.idPrefix}_angle_etageres`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName:
          backThicknessMm > 0
            ? `Étagère(s) en L (Chant 2L · -${backThicknessMm}mm fond)`
            : 'Étagère(s) en L (Chant 2L)',
        materialName: input.materialName,
        lengthMm: shelfL1,
        widthMm: shelfL2,
        quantity: safeShelves * safeQty,
        chantLong: 2,
        chantLarge: 0,
        note: `Découpe en L · retour ${Math.max(80, safeP - backThicknessMm)}mm`,
      });
    }

    if (resolvedBackType !== 'none') {
      const backMat = getBackPieceMaterialName(resolvedBackType, input.materialName, E);
      const wing1W =
        resolvedBackType === 'panneau_18mm'
          ? Math.max(80, L1 - E)
          : Math.max(80, L1 - 4);
      const wing2W =
        resolvedBackType === 'panneau_18mm'
          ? Math.max(80, L2 - E)
          : Math.max(80, L2 - 4);
      const backH =
        resolvedBackType === 'panneau_18mm'
          ? innerH
          : Math.max(80, safeH - 4);

      if (wing1W === wing2W) {
        pieces.push({
          id: `${input.idPrefix}_angle_fond_arriere`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName: `2 Fonds arrière angle L (${backMat})`,
          materialName: backMat,
          lengthMm: backH,
          widthMm: wing1W,
          quantity: 2 * safeQty,
          chantLong: 0,
          chantLarge: 0,
        });
      } else {
        pieces.push(
          {
            id: `${input.idPrefix}_angle_fond_arriere_1`,
            sourceType: 'caisson',
            sourceId: input.sourceId,
            sourceLabel: input.sourceLabel,
            partName: `1 Fond arrière angle L côté 1 (${backMat})`,
            materialName: backMat,
            lengthMm: backH,
            widthMm: wing1W,
            quantity: 1 * safeQty,
            chantLong: 0,
            chantLarge: 0,
          },
          {
            id: `${input.idPrefix}_angle_fond_arriere_2`,
            sourceType: 'caisson',
            sourceId: input.sourceId,
            sourceLabel: input.sourceLabel,
            partName: `1 Fond arrière angle L côté 2 (${backMat})`,
            materialName: backMat,
            lengthMm: backH,
            widthMm: wing2W,
            quantity: 1 * safeQty,
            chantLong: 0,
            chantLarge: 0,
          }
        );
      }
    }

    return pieces;
  }

  // === 2. CAISSON D'ANGLE "COIN FERMÉ / كوان مسدود" ===
  if (shape === 'coin_ferme') {
    const porteW = Math.max(300, Math.min(600, Math.round(safeL * 0.45)));
    const fixedPanelW = Math.max(150, safeL - porteW - 4);

    const pieces: DebitagePiece[] = [
      {
        id: `${input.idPrefix}_cf_bas`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `1 Fond bas (L - 2×${E})`,
        materialName: input.materialName,
        lengthMm: innerL,
        widthMm: safeP,
        quantity: 1 * safeQty,
        chantLong: 1,
        chantLarge: 0,
      },
      {
        id: `${input.idPrefix}_cf_cotes`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: '2 Montants extérieurs',
        materialName: input.materialName,
        lengthMm: safeH,
        widthMm: safeP,
        quantity: 2 * safeQty,
        chantLong: 1,
        chantLarge: 0,
      },
      input.topStyle === 'traverses'
        ? {
            id: `${input.idPrefix}_cf_traverses`,
            sourceType: 'caisson',
            sourceId: input.sourceId,
            sourceLabel: input.sourceLabel,
            partName: '2 Traverses hautes (100mm)',
            materialName: input.materialName,
            lengthMm: innerL,
            widthMm: 100,
            quantity: 2 * safeQty,
            chantLong: 1,
            chantLarge: 0,
          }
        : {
            id: `${input.idPrefix}_cf_plafond`,
            sourceType: 'caisson',
            sourceId: input.sourceId,
            sourceLabel: input.sourceLabel,
            partName: `1 Plafond (L - 2×${E})`,
            materialName: input.materialName,
            lengthMm: innerL,
            widthMm: safeP,
            quantity: 1 * safeQty,
            chantLong: 1,
            chantLarge: 0,
          },
      {
        id: `${input.idPrefix}_cf_fixe_frontal`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: '1 Panneau fixe frontal (Coin fermé)',
        materialName: input.materialName,
        lengthMm: innerH,
        widthMm: fixedPanelW,
        quantity: 1 * safeQty,
        chantLong: 1,
        chantLarge: 0,
      },
      {
        id: `${input.idPrefix}_cf_battement`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: '1 Montant de battement 80mm',
        materialName: input.materialName,
        lengthMm: innerH,
        widthMm: 80,
        quantity: 1 * safeQty,
        chantLong: 1,
        chantLarge: 0,
      },
    ];

    if (safeShelves > 0) {
      const cfDepthNote =
        slidingDeductionMm > 0
          ? `P - ${slidingDeductionMm}mm rail${backThicknessMm > 0 ? ` - ${backThicknessMm}mm` : ''}`
          : backThicknessMm > 0
            ? `P - ${backThicknessMm}mm`
            : 'pleine P';
      pieces.push({
        id: `${input.idPrefix}_cf_etagere`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `Étagère intérieure (${cfDepthNote})`,
        materialName: input.materialName,
        lengthMm: Math.max(40, innerL - 2),
        widthMm: interiorDepth,
        quantity: safeShelves * safeQty,
        chantLong: 1,
        chantLarge: 0,
      });
    }

    pieces.push(
      ...buildStandardBackPieces({
        idPrefix: input.idPrefix,
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        materialName: input.materialName,
        resolvedBackType,
        backMount: resolvedBackMount,
        safeH,
        safeL,
        innerH,
        innerL,
        E,
        safeQty,
        isEvier,
      })
    );

    pieces.push({
      id: `${input.idPrefix}_cf_porte`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: '1 Porte Coin fermé (Chant 4L)',
      materialName: input.materialName,
      lengthMm: Math.max(100, safeH - 4),
      widthMm: porteW,
      quantity: 1 * safeQty,
      chantLong: 2,
      chantLarge: 2,
      note: 'Chant 4 côtés (2L + 2l)',
    });

    return pieces;
  }

  // === 3. CAISSON STANDARD (supports 1 monobloc or N independent modules) ===
  // Default rule: Chant PVC applied on front visible edge only (1L)
  const interiorDedSuffix =
    slidingDeductionMm > 0
      ? ` · P - ${slidingDeductionMm}mm rail${backThicknessMm > 0 ? ` - ${backThicknessMm}mm` : ''}`
      : backThicknessMm > 0
        ? ` · P - ${backThicknessMm}mm`
        : '';

  if (safeModules > 1) {
    const baseModL = Math.floor(safeL / safeModules);
    const remModL = safeL - baseModL * safeModules;
    const baseDiv = Math.floor(safeDividers / safeModules);
    const remDiv = safeDividers % safeModules;
    const baseShelf = Math.floor(safeShelves / safeModules);
    const remShelf = safeShelves % safeModules;

    interface ModGroup {
      modL: number;
      modDivs: number;
      modShelves: number;
      count: number;
      indices: number[];
    }
    const groups: ModGroup[] = [];
    for (let m = 0; m < safeModules; m += 1) {
      const modL = Math.max(100, baseModL + (m < remModL ? 1 : 0));
      const modDivs = baseDiv + (m < remDiv ? 1 : 0);
      const modShelves = baseShelf + (m < remShelf ? 1 : 0);
      const found = groups.find(
        (g) => g.modL === modL && g.modDivs === modDivs && g.modShelves === modShelves
      );
      if (found) {
        found.count += 1;
        found.indices.push(m + 1);
      } else {
        groups.push({ modL, modDivs, modShelves, count: 1, indices: [m + 1] });
      }
    }

    const pieces: DebitagePiece[] = [];
    groups.forEach((g, gIdx) => {
      const modInnerL = Math.max(10, g.modL - 2 * E);
      const mult = g.count * safeQty;
      const modTag =
        groups.length === 1
          ? `${safeModules} caissons × L=${g.modL}mm`
          : `Caisson(s) ${g.indices.join(',')} · L=${g.modL}mm`;

      pieces.push({
        id: `${input.idPrefix}_m${gIdx}_cotes`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `${2 * g.count} Montants extérieurs / Côtés (${modTag})`,
        materialName: input.materialName,
        lengthMm: safeH,
        widthMm: safeP,
        quantity: 2 * mult,
        chantLong: 1,
        chantLarge: 0,
      });

      pieces.push({
        id: `${input.idPrefix}_m${gIdx}_bas`,
        sourceType: 'caisson',
        sourceId: input.sourceId,
        sourceLabel: input.sourceLabel,
        partName: `${g.count} Traverse(s) basse(s) / Fond bas (${modTag} · L - 2×${E})`,
        materialName: input.materialName,
        lengthMm: modInnerL,
        widthMm: safeP,
        quantity: 1 * mult,
        chantLong: 1,
        chantLarge: 0,
      });

      if (input.topStyle === 'traverses') {
        pieces.push({
          id: `${input.idPrefix}_m${gIdx}_traverses`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName: `${2 * g.count} Traverses hautes (100mm · ${modTag})`,
          materialName: input.materialName,
          lengthMm: modInnerL,
          widthMm: 100,
          quantity: 2 * mult,
          chantLong: 1,
          chantLarge: 0,
        });
      } else {
        pieces.push({
          id: `${input.idPrefix}_m${gIdx}_plafond`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName: `${g.count} Traverse(s) haute(s) / Plafond (${modTag} · L - 2×${E})`,
          materialName: input.materialName,
          lengthMm: modInnerL,
          widthMm: safeP,
          quantity: 1 * mult,
          chantLong: 1,
          chantLarge: 0,
        });
      }

      if (g.modDivs > 0) {
        pieces.push({
          id: `${input.idPrefix}_m${gIdx}_montants_int`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName: `${g.modDivs * g.count} Montant(s) intermédiaire(s) (${modTag} · H - 2×${E}${interiorDedSuffix})`,
          materialName: input.materialName,
          lengthMm: innerH,
          widthMm: interiorDepth,
          quantity: g.modDivs * mult,
          chantLong: 1,
          chantLarge: 0,
        });
      }

      if (g.modShelves > 0) {
        const bays = g.modDivs + 1;
        const totalBayInnerL = Math.max(10, g.modL - 2 * E - g.modDivs * E);
        const singleBayShelfL =
          g.modDivs > 0
            ? Math.max(10, Math.round(totalBayInnerL / bays))
            : Math.max(10, totalBayInnerL - (input.category === 'niche' ? 0 : 2));

        pieces.push({
          id: `${input.idPrefix}_m${gIdx}_etageres`,
          sourceType: 'caisson',
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          partName:
            g.modDivs > 0
              ? `Étagères intérieures (${modTag} · ${bays} compart.${interiorDedSuffix})`
              : `Étagère(s) (${modTag}${interiorDedSuffix})`,
          materialName: input.materialName,
          lengthMm: singleBayShelfL,
          widthMm: interiorDepth,
          quantity: g.modShelves * mult,
          chantLong: 1,
          chantLarge: 0,
        });
      }

      pieces.push(
        ...buildStandardBackPieces({
          idPrefix: `${input.idPrefix}_m${gIdx}`,
          sourceId: input.sourceId,
          sourceLabel: input.sourceLabel,
          materialName: input.materialName,
          resolvedBackType,
          backMount: resolvedBackMount,
          safeH,
          safeL: g.modL,
          innerH,
          innerL: modInnerL,
          E,
          safeQty: mult,
          isEvier,
        })
      );
    });

    return pieces;
  }

  const pieces: DebitagePiece[] = [
    {
      id: `${input.idPrefix}_cotes`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: '2 Montants extérieurs / Côtés',
      materialName: input.materialName,
      lengthMm: safeH,
      widthMm: safeP,
      quantity: 2 * safeQty,
      chantLong: 1,
      chantLarge: 0,
    },
    {
      id: `${input.idPrefix}_bas`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: `1 Traverse basse / Fond bas (L - 2×${E})`,
      materialName: input.materialName,
      lengthMm: innerL,
      widthMm: safeP,
      quantity: 1 * safeQty,
      chantLong: 1,
      chantLarge: 0,
    },
  ];

  if (input.topStyle === 'traverses') {
    pieces.push({
      id: `${input.idPrefix}_traverses`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: '2 Traverses hautes (100mm)',
      materialName: input.materialName,
      lengthMm: innerL,
      widthMm: 100,
      quantity: 2 * safeQty,
      chantLong: 1,
      chantLarge: 0,
    });
  } else {
    pieces.push({
      id: `${input.idPrefix}_plafond`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: `1 Traverse haute / Plafond (L - 2×${E})`,
      materialName: input.materialName,
      lengthMm: innerL,
      widthMm: safeP,
      quantity: 1 * safeQty,
      chantLong: 1,
      chantLarge: 0,
    });
  }

  if (safeDividers > 0) {
    pieces.push({
      id: `${input.idPrefix}_montants_int`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: `${safeDividers} Montant(s) intermédiaire(s) (H - 2×E${interiorDedSuffix})`,
      materialName: input.materialName,
      lengthMm: innerH,
      widthMm: interiorDepth,
      quantity: safeDividers * safeQty,
      chantLong: 1,
      chantLarge: 0,
    });
  }

  if (safeShelves > 0) {
    const bays = safeDividers + 1;
    const totalBayInnerL = Math.max(10, safeL - 2 * E - safeDividers * E);
    const singleBayShelfL =
      safeDividers > 0
        ? Math.max(10, Math.round(totalBayInnerL / bays))
        : Math.max(10, totalBayInnerL - (input.category === 'niche' ? 0 : 2));
    const shelfDepth = interiorDepth;

    pieces.push({
      id: `${input.idPrefix}_etageres`,
      sourceType: 'caisson',
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      partName: isFour
        ? 'Étagère / Tablette four'
        : safeDividers > 0
          ? `Étagères intérieures (${bays} compartiments${interiorDedSuffix})`
          : slidingDeductionMm > 0 || backThicknessMm > 0
            ? `Étagère(s) (${interiorDedSuffix.replace(/^ · /, '')})`
            : 'Étagère(s) intérieures (L - 2×E)',
      materialName: input.materialName,
      lengthMm: singleBayShelfL,
      widthMm: shelfDepth,
      quantity: safeShelves * safeQty,
      chantLong: 1,
      chantLarge: 0,
    });
  }

  pieces.push(
    ...buildStandardBackPieces({
      idPrefix: input.idPrefix,
      sourceId: input.sourceId,
      sourceLabel: input.sourceLabel,
      materialName: input.materialName,
      resolvedBackType,
      backMount: resolvedBackMount,
      safeH,
      safeL,
      innerH,
      innerL,
      E,
      safeQty,
      isEvier,
    })
  );

  return pieces;
}

export function generatePiecesForSingleCaisson(
  c: CaissonLine,
  tariffs: TariffCatalog,
  settings: DebitageSheetSettings,
  override?: DebitageCaissonOverride,
  inferredSlidingDoors?: boolean,
  projectDefaultBackType?: BackType
): {
  H: number;
  L: number;
  P: number;
  quantity: number;
  topStyle: 'traverses' | 'plafond';
  shelfCount: number;
  dividerCount: number;
  withoutBack: boolean;
  backType: BackType;
  backMount: BackMountMode;
  hasSlidingDoors: boolean;
  moduleCount: number;
  caissonShape: CaissonShape;
  secondWidthMm: number;
  cornerOrientation: CornerOrientation;
  cornerShelfMode: CornerShelfMode;
  materialName: string;
  pieces: DebitagePiece[];
} {
  const { H, L, P, quantity } = resolveCaissonDimensionsMm(c, override);
  const safeH = Math.max(0, H);
  const safeL = Math.max(0, L);
  const safeP = Math.max(0, P);
  const safeQty = Math.max(0, quantity);

  const matLabel =
    tariffs.materials.find((m) => m.id === c.materialId)?.label ??
    'Latté Mélaminé 18mm';

  const detected = detectCaissonShapeAndWing2(c.label, c.category, safeL, safeP);
  const caissonShape: CaissonShape =
    override?.caissonShape ?? c.caissonShape ?? detected.shape;

  const topStyle: 'traverses' | 'plafond' =
    caissonShape === 'angle_l'
      ? 'plafond'
      : (override?.topStyle ?? getDefaultTopStyleForCaisson(c, caissonShape));

  const defaultShelves = getDefaultShelfCount(c, safeH);
  const shelfCount =
    override?.shelfCount !== undefined
      ? Math.max(0, override.shelfCount)
      : defaultShelves;

  const dividerCount =
    override?.dividerCount !== undefined
      ? Math.max(0, Math.round(override.dividerCount))
      : Math.max(0, Math.round(c.dividerCount ?? 0));

  const defaultBack =
    c.category === 'niche' ? 'none' : (projectDefaultBackType ?? 'hdf_5mm');
  const fallbackWithoutBack = c.withoutBack ?? c.category === 'niche';
  const backType: BackType =
    override?.backType !== undefined
      ? override.backType
      : override?.withoutBack !== undefined
        ? override.withoutBack
          ? 'none'
          : c.backType && c.backType !== 'none'
            ? c.backType
            : defaultBack === 'none'
              ? 'hdf_5mm'
              : defaultBack
        : c.backType !== undefined
          ? c.backType
          : c.withoutBack !== undefined
            ? fallbackWithoutBack
              ? 'none'
              : defaultBack === 'none'
                ? 'hdf_5mm'
                : defaultBack
            : defaultBack;
  const withoutBack = backType === 'none';

  const backMount: BackMountMode =
    override?.backMount ?? c.backMount ?? getDefaultBackMountMode(backType);
  const labelHasSliding =
    (c.label || '').toUpperCase().includes('COULISSANT') ||
    (c.label || '').includes('منزلقة');
  const hasSlidingDoors =
    override?.hasSlidingDoors ??
    c.hasSlidingDoors ??
    Boolean(inferredSlidingDoors || labelHasSliding);

  const moduleCount = Math.max(
    1,
    Math.min(6, Math.round(override?.moduleCount ?? c.moduleCount ?? 1))
  );

  const secondWidthMm =
    override?.secondWidthMm !== undefined
      ? override.secondWidthMm
      : c.secondWidthCm !== undefined && c.secondWidthCm > 0
        ? Math.round(c.secondWidthCm * 10)
        : detected.secondWidthMm;

  const cornerOrientation: CornerOrientation =
    override?.cornerOrientation ?? c.cornerOrientation ?? 'left';
  const cornerShelfMode: CornerShelfMode =
    override?.cornerShelfMode ?? c.cornerShelfMode ?? 'l_shape';
  const wing1ShelfCount = override?.wing1ShelfCount ?? c.wing1ShelfCount;
  const wing2ShelfCount = override?.wing2ShelfCount ?? c.wing2ShelfCount;

  const pieces = decomposeStructureToPieces({
    idPrefix: `deb_${c.id}`,
    sourceId: c.id,
    sourceLabel: c.label,
    category: c.category,
    materialName: matLabel,
    H: safeH,
    L: safeL,
    P: safeP,
    quantity: safeQty,
    panelThicknessMm: settings.panelThicknessMm,
    topStyle,
    shelfCount,
    dividerCount,
    withoutBack,
    backType,
    backMount,
    hasSlidingDoors,
    moduleCount,
    caissonShape,
    secondWidthMm,
    cornerOrientation,
    cornerShelfMode,
    wing1ShelfCount,
    wing2ShelfCount,
  });

  return {
    H: safeH,
    L: safeL,
    P: safeP,
    quantity: safeQty,
    topStyle,
    shelfCount,
    dividerCount,
    withoutBack,
    backType,
    backMount,
    hasSlidingDoors,
    moduleCount,
    caissonShape,
    secondWidthMm,
    cornerOrientation,
    cornerShelfMode,
    materialName: matLabel,
    pieces,
  };
}

function getSheetMetrics(settings: DebitageSheetSettings): {
  sheetAreaM2: number;
  wasteFactor: number;
  panelPriceMad: number;
  chantPricePerMlMad: number;
} {
  const sheetL = Math.max(
    100,
    Number.isFinite(settings.sheetLengthMm) ? settings.sheetLengthMm : 2800
  );
  const sheetW = Math.max(
    100,
    Number.isFinite(settings.sheetWidthMm) ? settings.sheetWidthMm : 1220
  );
  const sheetAreaM2 = (sheetL / 1000) * (sheetW / 1000);
  const wasteFactor =
    1 + Math.max(0, Number.isFinite(settings.wastePercent) ? settings.wastePercent : 0) / 100;
  const panelPriceMad = Math.max(
    0,
    Number.isFinite(settings.panelPriceMad) ? (settings.panelPriceMad as number) : 0
  );
  const chantPricePerMlMad = Math.max(
    0,
    Number.isFinite(settings.chantPricePerMlMad) ? (settings.chantPricePerMlMad as number) : 0
  );
  return { sheetAreaM2, wasteFactor, panelPriceMad, chantPricePerMlMad };
}

export function buildCaissonDebitageCards(
  devis: DevisDocument,
  tariffs: TariffCatalog,
  settings: DebitageSheetSettings,
  caissonOverrides: Record<string, DebitageCaissonOverride> = {}
): CaissonDebitageCard[] {
  const { sheetAreaM2, wasteFactor, panelPriceMad, chantPricePerMlMad } =
    getSheetMetrics(settings);

  return devis.caissons.map((caisson) => {
    const override = caissonOverrides[caisson.id];
    const included = override?.included ?? true;
    const slidingDoorMatched = devis.doors.some(
      (d) =>
        (d.code === 'COULISSANTE' ||
          (d.label || '').toUpperCase().includes('COULISSANT') ||
          (d.label || '').includes('منزلقة')) &&
        ((caisson.label && (d.label || '').includes(caisson.label)) ||
          (devis.caissons.length === 1 &&
            (caisson.category === 'dressing' || caisson.category === 'placard')))
    );
    const generated = generatePiecesForSingleCaisson(
      caisson,
      tariffs,
      settings,
      override,
      slidingDoorMatched,
      devis.debitage?.defaultBackType
    );
    const hasCustomPieces = Array.isArray(override?.customPieces);
    const rawPieces = hasCustomPieces ? override!.customPieces! : generated.pieces;
    // Normalize any legacy "Fond arrière Panneau 18mm" piece so it ALWAYS shares the caisson/Niche pool
    const pieces = rawPieces.map((p) => {
      if (isThickBackMaterialLabel(p.materialName)) {
        return { ...p, materialName: generated.materialName };
      }
      return p;
    });

    let totalPiecesCount = 0;
    let panelNetSurfaceM2 = 0;
    let hdfNetSurfaceM2 = 0;
    let chantMl = 0;

    for (const p of pieces) {
      totalPiecesCount += Math.max(0, Number.isFinite(p.quantity) ? p.quantity : 0);
      const surf = getPieceSurfaceM2(p);
      if (isThinBackMaterial(p.materialName)) {
        hdfNetSurfaceM2 += surf;
      } else {
        panelNetSurfaceM2 += surf;
      }
      chantMl += getPieceChantMl(p);
    }

    const panelGrossSurfaceM2 = panelNetSurfaceM2 * wasteFactor;
    const hdfGrossSurfaceM2 = hdfNetSurfaceM2 * wasteFactor;
    const panelSheetFraction = sheetAreaM2 > 0 ? panelGrossSurfaceM2 / sheetAreaM2 : 0;
    const hdfSheetFraction = sheetAreaM2 > 0 ? hdfGrossSurfaceM2 / sheetAreaM2 : 0;
    const netSurfaceM2 = panelNetSurfaceM2 + hdfNetSurfaceM2;
    const grossSurfaceM2 = panelGrossSurfaceM2 + hdfGrossSurfaceM2;

    const panelCostMad = panelSheetFraction * panelPriceMad;
    const chantCostMad = chantMl * chantPricePerMlMad;
    const totalMaterialCostMad = panelCostMad + chantCostMad;

    return {
      caisson,
      included,
      heightMm: generated.H,
      widthMm: generated.L,
      depthMm: generated.P,
      quantity: generated.quantity,
      topStyle: generated.topStyle,
      shelfCount: generated.shelfCount,
      dividerCount: generated.dividerCount,
      withoutBack: generated.withoutBack,
      backType: generated.backType,
      backMount: generated.backMount,
      hasSlidingDoors: generated.hasSlidingDoors,
      moduleCount: generated.moduleCount,
      caissonShape: generated.caissonShape,
      secondWidthMm: generated.secondWidthMm,
      cornerOrientation: generated.cornerOrientation,
      cornerShelfMode: generated.cornerShelfMode,
      materialName: generated.materialName,
      pieces,
      hasCustomPieces,
      totalPiecesCount,
      panelNetSurfaceM2,
      panelGrossSurfaceM2,
      panelSheetFraction,
      hdfNetSurfaceM2,
      hdfGrossSurfaceM2,
      hdfSheetFraction,
      netSurfaceM2,
      grossSurfaceM2,
      chantMl,
      panelCostMad,
      chantCostMad,
      totalMaterialCostMad,
    };
  });
}

export function buildDoorDebitageCards(
  devis: DevisDocument,
  tariffs: TariffCatalog,
  settings: DebitageSheetSettings,
  doorOverrides: Record<string, DebitageDoorOverride> = {}
): DoorDebitageCard[] {
  const { sheetAreaM2, wasteFactor, panelPriceMad, chantPricePerMlMad } =
    getSheetMetrics(settings);

  return devis.doors.map((door) => {
    const override = doorOverrides[door.id];
    const included = override?.included ?? true;
    const H =
      override?.heightMm !== undefined
        ? override.heightMm
        : Math.max(20, Math.round((Number.isFinite(door.heightCm) ? door.heightCm : 0) * 10));
    const W =
      override?.widthMm !== undefined
        ? override.widthMm
        : Math.max(20, Math.round((Number.isFinite(door.widthCm) ? door.widthCm : 0) * 10));
    const quantity =
      override?.quantity !== undefined
        ? override.quantity
        : Math.max(0, Math.round(Number.isFinite(door.quantity) ? door.quantity : 0));

    const resolvedMat = resolveDoorMaterialForDebitage(door, override, devis, tariffs);
    const materialName = resolvedMat.materialName;

    const piece: DebitagePiece = {
      id: `deb_${door.id}_door`,
      sourceType: 'door',
      sourceId: door.id,
      sourceLabel: door.label,
      partName: 'Façade / Porte',
      materialName,
      lengthMm: Math.max(0, H),
      widthMm: Math.max(0, W),
      quantity: Math.max(0, quantity),
      chantLong: 2,
      chantLarge: 2,
      note: door.code ? `Réf. ${door.code}` : undefined,
    };

    const netSurfaceM2 = getPieceSurfaceM2(piece);
    const grossSurfaceM2 = netSurfaceM2 * wasteFactor;
    const sheetFraction = sheetAreaM2 > 0 ? grossSurfaceM2 / sheetAreaM2 : 0;
    const chantMl = getPieceChantMl(piece);
    const panelCostMad = sheetFraction * panelPriceMad;
    const chantCostMad = chantMl * chantPricePerMlMad;

    return {
      door,
      included,
      heightMm: H,
      widthMm: W,
      quantity,
      materialName,
      piece,
      netSurfaceM2,
      grossSurfaceM2,
      sheetFraction,
      chantMl,
      panelCostMad,
      chantCostMad,
      totalMaterialCostMad: panelCostMad + chantCostMad,
    };
  });
}

export function computeDebitageSummary(
  pieces: DebitagePiece[],
  settings: DebitageSheetSettings
): DebitageSummaryTotals {
  const { sheetAreaM2, wasteFactor, panelPriceMad, chantPricePerMlMad } =
    getSheetMetrics(settings);

  // Identify primary non-thin caisson/panel material so any orphaned "Fond arrière Panneau 18mm" joins the same pool
  const primaryPanelMaterial =
    pieces.find(
      (p) =>
        p.sourceType === 'caisson' &&
        !isThinBackMaterial(p.materialName) &&
        !isThickBackMaterialLabel(p.materialName) &&
        (p.materialName || '').trim().length > 0
    )?.materialName?.trim() || '';

  const map = new Map<string, DebitagePiece[]>();
  for (const p of pieces) {
    const rawKey = (p.materialName || '').trim() || 'Matériau non défini';
    const key =
      isThickBackMaterialLabel(rawKey) && primaryPanelMaterial
        ? primaryPanelMaterial
        : rawKey;
    const normalizedPiece = key === rawKey ? p : { ...p, materialName: key };
    const existing = map.get(key);
    if (existing) {
      existing.push(normalizedPiece);
    } else {
      map.set(key, [normalizedPiece]);
    }
  }

  const groups: MaterialGroupSummary[] = Array.from(map.entries()).map(
    ([materialName, groupPieces]) => {
      let totalPiecesCount = 0;
      let netSurfaceM2 = 0;
      let chantLinearMeters = 0;

      for (const p of groupPieces) {
        totalPiecesCount += Math.max(0, Number.isFinite(p.quantity) ? p.quantity : 0);
        netSurfaceM2 += getPieceSurfaceM2(p);
        chantLinearMeters += getPieceChantMl(p);
      }

      const isHdf = isThinBackMaterial(materialName);
      const grossSurfaceM2 = netSurfaceM2 * wasteFactor;
      const exactSheetsCount = sheetAreaM2 > 0 ? grossSurfaceM2 / sheetAreaM2 : 0;
      const estimatedSheetsCount = netSurfaceM2 > 0 ? Math.ceil(exactSheetsCount) : 0;

      const panelCostMad = isHdf ? 0 : exactSheetsCount * panelPriceMad;
      const chantCostMad = chantLinearMeters * chantPricePerMlMad;

      return {
        materialName,
        isHdf,
        pieces: groupPieces,
        totalPiecesCount,
        netSurfaceM2,
        grossSurfaceM2,
        exactSheetsCount,
        estimatedSheetsCount,
        chantLinearMeters,
        panelCostMad,
        chantCostMad,
        totalMaterialCostMad: panelCostMad + chantCostMad,
      };
    }
  );

  groups.sort((a, b) => {
    const aIsThin = a.isHdf || a.materialName.toLowerCase().includes('hdf') ? 1 : 0;
    const bIsThin = b.isHdf || b.materialName.toLowerCase().includes('hdf') ? 1 : 0;
    return aIsThin - bIsThin;
  });

  return {
    groups,
    totalPiecesCount: groups.reduce((s, g) => s + g.totalPiecesCount, 0),
    totalNetSurfaceM2: groups.reduce((s, g) => s + g.netSurfaceM2, 0),
    totalGrossSurfaceM2: groups.reduce((s, g) => s + g.grossSurfaceM2, 0),
    totalSheetsCount: groups.reduce((s, g) => s + g.estimatedSheetsCount, 0),
    totalChantMl: groups.reduce((s, g) => s + g.chantLinearMeters, 0),
    sheetAreaM2,
    totalPanelCostMad: groups.reduce((s, g) => s + g.panelCostMad, 0),
    totalChantCostMad: groups.reduce((s, g) => s + g.chantCostMad, 0),
    totalMaterialCostMad: groups.reduce((s, g) => s + g.totalMaterialCostMad, 0),
  };
}

interface RawPackItem {
  id: string;
  lengthMm: number;
  widthMm: number;
  partName: string;
  sourceLabel: string;
}

interface ShelfState {
  yMm: number;
  heightMm: number;
  cursorXMm: number;
}

interface SheetBin {
  shelves: ShelfState[];
  placements: PlacedCutPiece[];
  usedAreaMm2: number;
}

export function buildCuttingLayouts(
  groups: MaterialGroupSummary[],
  settings: DebitageSheetSettings
): CuttingSheetLayout[] {
  const sheetL = Math.max(
    100,
    Number.isFinite(settings.sheetLengthMm) ? settings.sheetLengthMm : 2800
  );
  const sheetW = Math.max(
    100,
    Number.isFinite(settings.sheetWidthMm) ? settings.sheetWidthMm : 1220
  );
  const sheetAreaMm2 = sheetL * sheetW;
  const kerf = 4;
  const layouts: CuttingSheetLayout[] = [];

  for (const group of groups) {
    const instances: RawPackItem[] = [];
    for (const piece of group.pieces) {
      const qty = Math.max(0, Math.round(piece.quantity || 0));
      const l = Math.max(10, Math.round(piece.lengthMm || 0));
      const w = Math.max(10, Math.round(piece.widthMm || 0));
      for (let i = 0; i < qty; i++) {
        if (instances.length >= 250) break;
        instances.push({
          id: `${piece.id}_${i}`,
          lengthMm: l,
          widthMm: w,
          partName: piece.partName,
          sourceLabel: piece.sourceLabel,
        });
      }
      if (instances.length >= 250) break;
    }

    if (instances.length === 0) continue;

    // Sort descending by height/max dimension then area for crisp shelf utilization
    instances.sort((a, b) => {
      const maxA = Math.max(a.lengthMm, a.widthMm);
      const maxB = Math.max(b.lengthMm, b.widthMm);
      if (maxB !== maxA) return maxB - maxA;
      return b.lengthMm * b.widthMm - a.lengthMm * a.widthMm;
    });

    const bins: SheetBin[] = [];
    const oversized: CuttingSheetLayout['oversizedPieces'] = [];

    for (const item of instances) {
      const candA = { w: item.lengthMm, h: item.widthMm, rotated: false };
      const candB = { w: item.widthMm, h: item.lengthMm, rotated: true };
      const fitsA = candA.w <= sheetL && candA.h <= sheetW;
      const fitsB = candB.w <= sheetL && candB.h <= sheetW;

      if (!fitsA && !fitsB) {
        oversized.push({
          partName: item.partName,
          sourceLabel: item.sourceLabel,
          lengthMm: item.lengthMm,
          widthMm: item.widthMm,
        });
        continue;
      }

      const candidates = [fitsA ? candA : null, fitsB ? candB : null].filter(
        (c): c is { w: number; h: number; rotated: boolean } => c !== null
      );

      let placed = false;

      // 1. Try existing shelves on existing bins
      for (const bin of bins) {
        for (const shelf of bin.shelves) {
          for (const cand of candidates) {
            const neededX = shelf.cursorXMm > 0 ? shelf.cursorXMm + kerf : 0;
            if (neededX + cand.w <= sheetL && cand.h <= shelf.heightMm) {
              bin.placements.push({
                id: item.id,
                xMm: neededX,
                yMm: shelf.yMm,
                wMm: cand.w,
                hMm: cand.h,
                rotated: cand.rotated,
                partName: item.partName,
                sourceLabel: item.sourceLabel,
                origLengthMm: item.lengthMm,
                origWidthMm: item.widthMm,
              });
              shelf.cursorXMm = neededX + cand.w;
              bin.usedAreaMm2 += cand.w * cand.h;
              placed = true;
              break;
            }
          }
          if (placed) break;
        }
        if (placed) break;

        // 2. Try opening a new shelf on this bin
        const usedY =
          bin.shelves.length === 0
            ? 0
            : bin.shelves[bin.shelves.length - 1].yMm +
              bin.shelves[bin.shelves.length - 1].heightMm +
              kerf;
        const sortedForShelf = [...candidates].sort((a, b) => a.h - b.h);
        for (const cand of sortedForShelf) {
          if (usedY + cand.h <= sheetW && cand.w <= sheetL) {
            bin.shelves.push({
              yMm: usedY,
              heightMm: cand.h,
              cursorXMm: cand.w,
            });
            bin.placements.push({
              id: item.id,
              xMm: 0,
              yMm: usedY,
              wMm: cand.w,
              hMm: cand.h,
              rotated: cand.rotated,
              partName: item.partName,
              sourceLabel: item.sourceLabel,
              origLengthMm: item.lengthMm,
              origWidthMm: item.widthMm,
            });
            bin.usedAreaMm2 += cand.w * cand.h;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }

      // 3. Create new bin
      if (!placed) {
        const sortedForShelf = [...candidates].sort((a, b) => a.h - b.h);
        const chosen = sortedForShelf[0];
        const newBin: SheetBin = {
          shelves: [
            {
              yMm: 0,
              heightMm: chosen.h,
              cursorXMm: chosen.w,
            },
          ],
          placements: [
            {
              id: item.id,
              xMm: 0,
              yMm: 0,
              wMm: chosen.w,
              hMm: chosen.h,
              rotated: chosen.rotated,
              partName: item.partName,
              sourceLabel: item.sourceLabel,
              origLengthMm: item.lengthMm,
              origWidthMm: item.widthMm,
            },
          ],
          usedAreaMm2: chosen.w * chosen.h,
        };
        bins.push(newBin);
      }
    }

    bins.forEach((bin, idx) => {
      const usedAreaM2 = bin.usedAreaMm2 / 1_000_000;
      const wastePercentReal = Math.max(
        0,
        ((sheetAreaMm2 - bin.usedAreaMm2) / sheetAreaMm2) * 100
      );
      layouts.push({
        sheetIndex: idx + 1,
        materialName: group.materialName,
        sheetLengthMm: sheetL,
        sheetWidthMm: sheetW,
        placements: bin.placements,
        usedAreaM2,
        wastePercentReal,
        oversizedPieces: idx === 0 ? oversized : [],
      });
    });

    if (bins.length === 0 && oversized.length > 0) {
      layouts.push({
        sheetIndex: 1,
        materialName: group.materialName,
        sheetLengthMm: sheetL,
        sheetWidthMm: sheetW,
        placements: [],
        usedAreaM2: 0,
        wastePercentReal: 100,
        oversizedPieces: oversized,
      });
    }
  }

  return layouts;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildDebitageCsv(
  devis: DevisDocument,
  summary: DebitageSummaryTotals,
  settings: DebitageSheetSettings,
  workshopName?: string
): string {
  const panelPrice = Math.max(0, settings.panelPriceMad ?? 0);
  const chantPrice = Math.max(0, settings.chantPricePerMlMad ?? 0);
  const hasPrices = panelPrice > 0 || chantPrice > 0;
  const brandHeader = (workshopName || '').trim() || 'ATELIER MENUISERIE';

  const lines: string[] = [];
  const addRow = (cells: Array<string | number>) => {
    lines.push(cells.map(escapeCsvCell).join(';'));
  };

  addRow([`${brandHeader} — FICHE DE DÉBITAGE ATELIER`]);
  addRow([
    'Référence Devis',
    devis.client.reference || '-',
    'Client',
    devis.client.name || '-',
    'Date',
    devis.client.date || '-',
  ]);
  addRow([
    'Format Panneau Standard (mm)',
    `${settings.sheetLengthMm} x ${settings.sheetWidthMm}`,
    'Perte / Chute (%)',
    settings.wastePercent,
    'Épaisseur Caisson E (mm)',
    settings.panelThicknessMm,
  ]);
  if (hasPrices) {
    addRow([
      'Prix du panneau (DH)',
      panelPrice,
      'Prix Chant PVC / ml (DH)',
      chantPrice,
      'Coût Matière Total (DH)',
      summary.totalMaterialCostMad.toFixed(2).replace('.', ','),
    ]);
  }
  addRow([]);
  addRow(['SYNTHÈSE PAR MATÉRIAU']);
  addRow([
    'Matériau',
    'Nb Pièces',
    'Surface Nette (m²)',
    `Surface Brute +${settings.wastePercent}% (m²)`,
    'Fraction Panneau',
    'Panneaux Estimés (u)',
    'Chant PVC Total (ml)',
    ...(hasPrices ? ['Coût Panneaux (DH)', 'Coût Chant (DH)', 'Coût Matière (DH)'] : []),
  ]);
  for (const g of summary.groups) {
    addRow([
      g.materialName,
      g.totalPiecesCount,
      g.netSurfaceM2.toFixed(2).replace('.', ','),
      g.grossSurfaceM2.toFixed(2).replace('.', ','),
      g.exactSheetsCount.toFixed(2).replace('.', ','),
      g.estimatedSheetsCount,
      g.chantLinearMeters.toFixed(2).replace('.', ','),
      ...(hasPrices
        ? [
            g.panelCostMad.toFixed(2).replace('.', ','),
            g.chantCostMad.toFixed(2).replace('.', ','),
            g.totalMaterialCostMad.toFixed(2).replace('.', ','),
          ]
        : []),
    ]);
  }
  addRow([
    'TOTAL GÉNÉRAL',
    summary.totalPiecesCount,
    summary.totalNetSurfaceM2.toFixed(2).replace('.', ','),
    summary.totalGrossSurfaceM2.toFixed(2).replace('.', ','),
    '',
    summary.totalSheetsCount,
    summary.totalChantMl.toFixed(2).replace('.', ','),
    ...(hasPrices
      ? [
          summary.totalPanelCostMad.toFixed(2).replace('.', ','),
          summary.totalChantCostMad.toFixed(2).replace('.', ','),
          summary.totalMaterialCostMad.toFixed(2).replace('.', ','),
        ]
      : []),
  ]);

  addRow([]);
  addRow(['LISTE DÉTAILLÉE DES PIÈCES À DÉCOUPER']);
  addRow([
    'Matériau',
    'Caisson / Origine',
    'Désignation Pièce',
    'Longueur (mm)',
    'Largeur (mm)',
    'Quantité',
    'Chant L',
    'Chant l',
    'Chant PVC (ml)',
    'Surface Nette (m²)',
    'Remarque',
  ]);

  for (const g of summary.groups) {
    for (const p of g.pieces) {
      addRow([
        p.materialName,
        p.sourceLabel,
        p.partName,
        p.lengthMm,
        p.widthMm,
        p.quantity,
        p.chantLong,
        p.chantLarge,
        getPieceChantMl(p).toFixed(2).replace('.', ','),
        getPieceSurfaceM2(p).toFixed(3).replace('.', ','),
        p.note ?? '',
      ]);
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

const DEFAULT_SETTINGS_FALLBACK: DebitageSheetSettings = {
  sheetLengthMm: 2800,
  sheetWidthMm: 1220,
  wastePercent: 10,
  panelThicknessMm: 18,
  panelPriceMad: 0,
  chantPricePerMlMad: 0,
};

function workTypeToProjectType(
  workType: WorkType
): DevisDocument['client']['projectType'] {
  if (workType === 'dressing') return 'Dressing sur mesure';
  if (workType === 'placard') return 'Placard sur mesure';
  if (workType === 'niche') return 'Niche sur mesure';
  return 'Cuisine sur mesure';
}

export function setWorkTypeOnDevis(
  prev: DevisDocument,
  nextWorkType: WorkType,
  options?: { adaptDoorsForWorkType?: boolean; syncProjectType?: boolean }
): DevisDocument {
  const current = prev.debitage ?? {
    workType: nextWorkType,
    customized: false,
    settings: DEFAULT_SETTINGS_FALLBACK,
    pieces: [],
    caissonOverrides: {},
    doorOverrides: {},
  };

  const adaptDoors = options?.adaptDoorsForWorkType ?? true;
  const nextDoorOverrides: Record<string, DebitageDoorOverride> = {
    ...(current.doorOverrides ?? {}),
  };

  if (adaptDoors) {
    const shouldIncludeDoors = WORK_TYPE_RULES[nextWorkType].hasDoorsDefault;
    for (const d of prev.doors) {
      nextDoorOverrides[d.id] = {
        ...(nextDoorOverrides[d.id] ?? { included: shouldIncludeDoors }),
        included: shouldIncludeDoors,
      };
    }
  }

  return {
    ...prev,
    updatedAt: new Date().toISOString(),
    client: options?.syncProjectType
      ? {
          ...prev.client,
          projectType: workTypeToProjectType(nextWorkType),
        }
      : prev.client,
    debitage: {
      ...current,
      workType: nextWorkType,
      doorOverrides: nextDoorOverrides,
    },
  };
}

export function applySketchImportToDevis(
  prev: DevisDocument,
  payload: {
    workType: WorkType;
    caissons: CaissonLine[];
    overrides: Record<string, DebitageCaissonOverride>;
    manualPieces: DebitagePiece[];
    doors?: DoorLine[];
    doorOverrides?: Record<string, DebitageDoorOverride>;
    blauerLines?: BlauerLine[];
    verinQtyDelta?: number;
    replaceExisting: boolean;
    scanSessionId?: string;
  }
): DevisDocument {
  const current = prev.debitage ?? {
    workType: payload.workType,
    customized: false,
    settings: DEFAULT_SETTINGS_FALLBACK,
    pieces: [],
    caissonOverrides: {},
    doorOverrides: {},
  };

  const sessionCaissonPrefix = payload.scanSessionId
    ? `c_sk_${payload.scanSessionId}_`
    : null;
  const sessionPiecePrefix = payload.scanSessionId
    ? `deb_sk_${payload.scanSessionId}_`
    : null;

  const existingManual = (current.pieces ?? []).filter(
    (p) =>
      p.sourceType === 'manual' &&
      (!sessionPiecePrefix || !p.id.startsWith(sessionPiecePrefix))
  );
  const nextManualPieces = payload.replaceExisting
    ? payload.manualPieces
    : [...existingManual, ...payload.manualPieces];

  const baseOverrides: Record<string, DebitageCaissonOverride> = {};
  if (!payload.replaceExisting) {
    for (const [k, v] of Object.entries(current.caissonOverrides ?? {})) {
      if (!sessionCaissonPrefix || !k.startsWith(sessionCaissonPrefix)) {
        baseOverrides[k] = v;
      }
    }
  }
  const nextCaissonOverrides = {
    ...baseOverrides,
    ...payload.overrides,
  };

  const nextDoorOverrides: Record<string, DebitageDoorOverride> = {
    ...(current.doorOverrides ?? {}),
  };
  if (!WORK_TYPE_RULES[payload.workType].hasDoorsDefault) {
    for (const d of prev.doors) {
      nextDoorOverrides[d.id] = {
        ...(nextDoorOverrides[d.id] ?? { included: false }),
        included: false,
      };
    }
  }
  if (payload.doorOverrides) {
    for (const [doorId, ov] of Object.entries(payload.doorOverrides)) {
      nextDoorOverrides[doorId] = ov;
    }
  }

  const nextDoors = payload.doors?.length
    ? payload.replaceExisting
      ? payload.doors
      : [...prev.doors, ...payload.doors]
    : prev.doors;

  const nextBlauer = payload.blauerLines?.length
    ? payload.replaceExisting
      ? payload.blauerLines
      : [...prev.blauer, ...payload.blauerLines]
    : prev.blauer;

  const verinDelta = Math.max(0, Math.round(payload.verinQtyDelta ?? 0));
  const nextHingeExtras =
    verinDelta > 0
      ? {
          ...prev.hingeExtras,
          verinQty: Math.max(0, (prev.hingeExtras?.verinQty ?? 0) + verinDelta),
        }
      : prev.hingeExtras;

  const existingCaissons = payload.replaceExisting
    ? []
    : prev.caissons.filter(
        (c) => !sessionCaissonPrefix || !c.id.startsWith(sessionCaissonPrefix)
      );

  return {
    ...prev,
    updatedAt: new Date().toISOString(),
    client: payload.replaceExisting
      ? {
          ...prev.client,
          projectType: workTypeToProjectType(payload.workType),
        }
      : prev.client,
    caissons: [...existingCaissons, ...payload.caissons],
    doors: nextDoors,
    hingeExtras: nextHingeExtras,
    blauer: nextBlauer,
    debitage: {
      ...current,
      workType: payload.workType,
      pieces: nextManualPieces,
      caissonOverrides: nextCaissonOverrides,
      doorOverrides: nextDoorOverrides,
    },
  };
}

/**
 * Met à jour en place un caisson existant édité depuis le Configurateur 2D/3D,
 * sans réinitialiser les autres éléments, les pièces manuelles ni les totaux du projet.
 */
export function applyConfiguratorEditToDevis(
  prev: DevisDocument,
  payload: {
    editingCaissonId: string;
    workType: WorkType;
    caissons: CaissonLine[];
    overrides: Record<string, DebitageCaissonOverride>;
    doors?: DoorLine[];
    doorOverrides?: Record<string, DebitageDoorOverride>;
    blauerLines?: BlauerLine[];
    verinQtyDelta?: number;
  }
): DevisDocument {
  const current = prev.debitage ?? {
    workType: payload.workType,
    customized: false,
    settings: DEFAULT_SETTINGS_FALLBACK,
    pieces: [],
    caissonOverrides: {},
    doorOverrides: {},
  };

  const targetId = payload.editingCaissonId;
  const primary = payload.caissons[0];
  if (!primary) return prev;

  const extraCaissons = payload.caissons.slice(1);
  const existingIndex = prev.caissons.findIndex((c) => c.id === targetId);

  let nextCaissons: CaissonLine[];
  if (existingIndex === -1) {
    nextCaissons = [...prev.caissons, ...payload.caissons];
  } else {
    const oldItem = prev.caissons[existingIndex];
    const updatedPrimary: CaissonLine = {
      ...oldItem,
      ...primary,
      id: targetId,
      // Preserve pricing overrides, quantity, presetId & image unless changed
      quantity: oldItem.quantity || primary.quantity || 1,
      pricingMode: oldItem.pricingMode || primary.pricingMode,
      unitPriceOverride: oldItem.unitPriceOverride,
      presetId: oldItem.presetId,
      imageUrl: oldItem.imageUrl,
    };
    nextCaissons = [...prev.caissons];
    nextCaissons.splice(existingIndex, 1, updatedPrimary, ...extraCaissons);
  }

  const nextCaissonOverrides: Record<string, DebitageCaissonOverride> = {
    ...(current.caissonOverrides ?? {}),
  };

  const incomingPrimaryOv = payload.overrides[primary.id];
  if (incomingPrimaryOv) {
    const oldOv = nextCaissonOverrides[targetId];
    const remappedPieces = incomingPrimaryOv.customPieces?.map((p) => ({
      ...p,
      sourceId: targetId,
      sourceLabel: primary.label,
    }));
    nextCaissonOverrides[targetId] = {
      ...(oldOv ?? { included: true }),
      ...incomingPrimaryOv,
      included: oldOv ? oldOv.included : true,
      quantity: oldOv?.quantity ?? prev.caissons[existingIndex]?.quantity ?? 1,
      customPieces: remappedPieces,
    };
  }

  for (const extra of extraCaissons) {
    if (payload.overrides[extra.id]) {
      nextCaissonOverrides[extra.id] = payload.overrides[extra.id];
    }
  }

  // Only append newly configured doors if none already share the exact same label suffix
  const existingDoorLabels = new Set(prev.doors.map((d) => d.label.trim().toLowerCase()));
  const doorsToAdd = (payload.doors ?? []).filter(
    (d) => !existingDoorLabels.has(d.label.trim().toLowerCase())
  );
  const nextDoors = doorsToAdd.length > 0 ? [...prev.doors, ...doorsToAdd] : prev.doors;

  const nextDoorOverrides: Record<string, DebitageDoorOverride> = {
    ...(current.doorOverrides ?? {}),
  };
  for (const d of doorsToAdd) {
    if (payload.doorOverrides?.[d.id]) {
      nextDoorOverrides[d.id] = payload.doorOverrides[d.id];
    }
  }

  const existingBlauerLabels = new Set(prev.blauer.map((b) => b.label.trim().toLowerCase()));
  const blauerToAdd = (payload.blauerLines ?? []).filter(
    (b) => !existingBlauerLabels.has(b.label.trim().toLowerCase())
  );
  const nextBlauer = blauerToAdd.length > 0 ? [...prev.blauer, ...blauerToAdd] : prev.blauer;

  return {
    ...prev,
    updatedAt: new Date().toISOString(),
    caissons: nextCaissons,
    doors: nextDoors,
    blauer: nextBlauer,
    debitage: {
      ...current,
      caissonOverrides: nextCaissonOverrides,
      doorOverrides: nextDoorOverrides,
    },
  };
}
