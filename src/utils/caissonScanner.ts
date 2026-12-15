import {
  CaissonCategory,
  CaissonLine,
  TariffCaissonPreset,
  TariffCatalog,
} from '../types/devis';
import { getCaissonUnitAtelierCost } from './calculations';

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
}

export async function prepareScanImage(
  file: File,
  maxDimension = 1024,
  quality = 0.72
): Promise<{ base64: string; mimeType: string; previewDataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non pris en charge.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const fallbackUrl = String(reader.result);
          const base64 = fallbackUrl.split(',')[1] ?? '';
          resolve({
            base64,
            mimeType: file.type || 'image/jpeg',
            previewDataUrl: fallbackUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({
          base64,
          mimeType: 'image/jpeg',
          previewDataUrl: dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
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
  tariffs: TariffCatalog
): ScannedReviewRow[] {
  const defaultMaterial =
    tariffs.materials.find((m) => m.id === 'mat_latte_blanc')?.id ??
    tariffs.materials[0]?.id ??
    'mat_latte_blanc';

  return items.map((item, idx) => {
    const matched = matchScannedItemToPreset(item, tariffs.caissonPresets);
    if (matched) {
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

    return {
      rowId: `scan_${Date.now()}_${idx}`,
      rawText: item.rawText || `${item.heightCm} × ${item.widthCm} × ${item.depthCm}`,
      presetId: null,
      label: `${catLabel} ${Math.round(item.heightCm * 10)}*${Math.round(item.widthCm * 10)}*${Math.round(item.depthCm * 10)}${suffix} (Sur mesure)`,
      category: item.categoryHint,
      materialId: defaultMaterial,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      depthCm: item.depthCm,
      quantity: item.quantity,
      variantHint: item.variantHint,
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
  }));
}
