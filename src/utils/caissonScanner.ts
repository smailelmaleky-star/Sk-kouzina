import {
  BackType,
  CaissonCategory,
  CaissonLine,
  TariffCaissonPreset,
  TariffCatalog,
} from '../types/devis';
import { getCaissonUnitAtelierCost } from './calculations';
import { getDefaultBackMountMode, getDefaultTopStyleForCaisson } from './debitage';

export type ScanVariantHint =
  | 'standard'
  | 'evier'
  | 'four'
  | 'plaque'
  | 'coin_l'
  | 'coin_c'
  | 'colonne_four'
  | 'colonne_four_mo'
  | 'semi_colonne';

export interface ScannedCaissonItem {
  rawText: string;
  heightCm: number;
  widthCm: number;
  depthCm: number;
  quantity: number;
  variantHint: ScanVariantHint;
  categoryHint: CaissonCategory;
}

export interface ScannedReviewRow {
  rowId: string;
  rawText: string;
  presetId: string | null;
  label: string;
  category: CaissonCategory;
  materialId: string;
  widthCm: number;
  heightCm: number;
  depthCm: number;
  quantity: number;
  variantHint: ScanVariantHint;
  backType: BackType;
  topStyle: 'traverses' | 'plafond';
}

export async function prepareScanImage(
  file: File,
  maxDim = 1000,
  quality = 0.7
): Promise<{ base64: string; mimeType: string; previewDataUrl: string; sizeKb: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('Format image non pris en charge.'));
    };

    img.onload = () => {
      try {
        const safeMax = Math.max(200, maxDim);
        const scale = Math.min(1, safeMax / img.width, safeMax / img.height);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error("Impossible d'initialiser le canvas de compression."));
          return;
        }

        // White background ensures transparent PNGs flatten cleanly into JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] ?? '';
        const sizeKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));
        cleanup();
        resolve({
          base64,
          mimeType: 'image/jpeg',
          previewDataUrl: dataUrl,
          sizeKb,
        });
      } catch (err) {
        cleanup();
        reject(
          err instanceof Error ? err : new Error("Erreur lors de la compression de l'image.")
        );
      }
    };

    img.src = objectUrl;
  });
}

function presetVariantScore(label: string, variant: ScanVariantHint): number {
  const upper = label.toUpperCase();
  const isEvier = upper.includes('EVIER');
  const isFourMo = upper.includes('MICRO ONDE');
  const isFour = upper.includes('FOUR') && !isFourMo;
  const isPlaque = upper.includes('PLAQUE');
  const isEnL = upper.includes('EN L');
  const isEnC = upper.includes('EN C');
  const isSemiCol = upper.includes('SEMI COLONNE');

  switch (variant) {
    case 'coin_l':
      return isEnL ? 50 : -20;
    case 'coin_c':
      return isEnC ? 50 : -20;
    case 'evier':
      return isEvier ? 50 : -15;
    case 'four':
      return isFour ? 50 : -15;
    case 'plaque':
      return isPlaque ? 50 : -15;
    case 'colonne_four_mo':
      return isFourMo ? 50 : -15;
    case 'colonne_four':
      return isFour ? 50 : -15;
    case 'semi_colonne':
      return isSemiCol ? 50 : -15;
    case 'standard':
    default:
      return !isEvier && !isFour && !isFourMo && !isPlaque && !isEnL && !isEnC && !isSemiCol
        ? 30
        : -10;
  }
}

export function matchScannedItemToPreset(
  item: ScannedCaissonItem,
  presets: TariffCaissonPreset[]
): TariffCaissonPreset | undefined {
  let best: TariffCaissonPreset | undefined;
  let bestScore = -Infinity;

  for (const p of presets) {
    const dh = Math.abs(p.defaultHeightCm - item.heightCm);
    const dw = Math.abs(p.defaultWidthCm - item.widthCm);
    const dd = Math.abs(p.defaultDepthCm - item.depthCm);

    // Must be close in all 3 dimensions (or within 3 cm tolerance for depth like 33 vs 35, 58 vs 60)
    if (dh > 2 || dw > 2 || dd > 4) continue;

    let score = 100 - dh * 10 - dw * 10 - dd * 4;
    if (p.category === item.categoryHint) score += 20;
    score += presetVariantScore(p.label, item.variantHint);

    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  // Only accept strong matches
  return bestScore >= 90 ? best : undefined;
}

export function buildReviewRowsFromScan(
  items: ScannedCaissonItem[],
  tariffs: TariffCatalog,
  defaultBackType?: BackType
): ScannedReviewRow[] {
  const defaultMaterial =
    tariffs.materials.find((m) => m.id === 'mat_latte_blanc')?.id ??
    tariffs.materials[0]?.id ??
    'mat_latte_blanc';

  return items.map((item, idx) => {
    const matched = matchScannedItemToPreset(item, tariffs.caissonPresets);
    if (matched) {
      const rowBackType: BackType =
        defaultBackType ?? (matched.category === 'niche' ? 'none' : 'hdf_5mm');
      return {
        rowId: `scan_${Date.now()}_${idx}`,
        rawText: item.rawText || `${item.heightCm} × ${item.widthCm} × ${item.depthCm}`,
        presetId: matched.id,
        label: matched.label,
        category: matched.category,
        materialId: matched.defaultMaterialId || defaultMaterial,
        widthCm: matched.defaultWidthCm,
        heightCm: matched.defaultHeightCm,
        depthCm: matched.defaultDepthCm,
        quantity: item.quantity,
        variantHint: item.variantHint,
        backType: rowBackType,
        topStyle: getDefaultTopStyleForCaisson({
          category: matched.category,
          label: matched.label,
        }),
      };
    }

    const catLabel =
      item.categoryHint === 'caissons_hauts'
        ? 'CAISSON HAUT'
        : item.categoryHint === 'colonnes'
          ? 'CAISSON COLONNE'
          : item.categoryHint === 'dressing'
            ? 'MODULE DRESSING'
            : 'CAISSON BAS';
    const suffix =
      item.variantHint === 'coin_l'
        ? ' EN L'
        : item.variantHint === 'coin_c'
          ? ' EN C'
          : item.variantHint === 'evier'
            ? ' EVIER'
            : item.variantHint === 'four'
              ? ' FOUR'
              : item.variantHint === 'plaque'
                ? ' PLAQUE'
                : '';

    const fullLabel = `${catLabel} ${Math.round(item.heightCm * 10)}*${Math.round(item.widthCm * 10)}*${Math.round(item.depthCm * 10)}${suffix} (Sur mesure)`;
    const rowBackType: BackType =
      defaultBackType ?? (item.categoryHint === 'niche' ? 'none' : 'hdf_5mm');

    return {
      rowId: `scan_${Date.now()}_${idx}`,
      rawText: item.rawText || `${item.heightCm} × ${item.widthCm} × ${item.depthCm}`,
      presetId: null,
      label: fullLabel,
      category: item.categoryHint,
      materialId: defaultMaterial,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      depthCm: item.depthCm,
      quantity: item.quantity,
      variantHint: item.variantHint,
      backType: rowBackType,
      topStyle: getDefaultTopStyleForCaisson({
        category: item.categoryHint,
        label: fullLabel,
      }),
    };
  });
}

export function groupDuplicateReviewRows(rows: ScannedReviewRow[]): ScannedReviewRow[] {
  const map = new Map<string, ScannedReviewRow>();
  for (const row of rows) {
    const key = [
      row.presetId ?? 'custom',
      row.category,
      row.heightCm,
      row.widthCm,
      row.depthCm,
      row.variantHint,
    ].join('|');
    const existing = map.get(key);
    if (existing) {
      existing.quantity += row.quantity;
    } else {
      map.set(key, { ...row });
    }
  }
  return Array.from(map.values());
}

export function previewRowAtelierCost(row: ScannedReviewRow, tariffs: TariffCatalog): number {
  const tempLine: CaissonLine = {
    id: row.rowId,
    presetId: row.presetId ?? undefined,
    label: row.label,
    category: row.category,
    materialId: row.materialId,
    widthCm: row.widthCm,
    heightCm: row.heightCm,
    depthCm: row.depthCm,
    quantity: row.quantity,
    pricingMode: row.presetId ? 'unite' : 'm2',
    unitPriceOverride: null,
  };
  return getCaissonUnitAtelierCost(tempLine, tariffs);
}

export function convertReviewRowsToCaissonLines(rows: ScannedReviewRow[]): CaissonLine[] {
  return rows.map((row, idx) => ({
    id: `c_scan_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    presetId: row.presetId ?? undefined,
    label: row.label,
    category: row.category,
    materialId: row.materialId,
    widthCm: row.widthCm,
    heightCm: row.heightCm,
    depthCm: row.depthCm,
    quantity: Math.max(1, row.quantity),
    pricingMode: row.presetId ? 'unite' : 'm2',
    unitPriceOverride: null,
    backType: row.backType,
    withoutBack: row.backType === 'none',
    backMount: getDefaultBackMountMode(row.backType),
    topStyle: row.topStyle,
  }));
}
