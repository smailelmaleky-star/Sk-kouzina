import {
  BlauerLine,
  CaissonCategory,
  CaissonLine,
  DevisDocument,
  DevisTotals,
  DoorLine,
  HingeType,
  TariffCatalog,
} from '../types/devis';

export const STORAGE_KEYS = {
  TARIFFS: 'sk_kouzina_tariffs_v1',
  CURRENT_DEVIS: 'sk_kouzina_current_devis_v1',
  SAVED_DEVIS: 'sk_kouzina_saved_devis_v1',
} as const;

export const SUBSCRIBER_STORAGE_KEYS = {
  TARIFFS: 'sk_sub_tariffs_v1',
  CURRENT_DEVIS: 'sk_sub_current_devis_v1',
  SAVED_DEVIS: 'sk_sub_saved_devis_v1',
} as const;

export const CAISSON_CATEGORY_LABELS: Record<CaissonCategory, string> = {
  caissons_bas: 'Caissons Bas (Cuisine)',
  caissons_hauts: 'Caissons Hauts (Cuisine)',
  colonnes: 'Colonnes & Rangements',
  dressing: 'Dressing',
  placard: 'Placards',
  niche: 'Niches & Étagères',
};

export const HINGE_TYPE_LABELS: Record<HingeType, string> = {
  samble: 'Samble (Droite)',
  demi_coude: 'Demi-Coudée',
  coude: 'Coudée (Encastrée)',
};

export function formatMAD(value: number, showDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.round(safe * (showDecimals ? 100 : 1)) / (showDecimals ? 100 : 1)) + ' DH';
}

export function formatNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function getCaissonDevelopedM2(c: Pick<CaissonLine, 'widthCm' | 'heightCm' | 'depthCm'>): number {
  const w = c.widthCm / 100;
  const h = c.heightCm / 100;
  const d = c.depthCm / 100;
  // 2 côtés (H*P) + bas & haut (2*L*P) + fond/dos (L*H)
  return 2 * h * d + 2 * w * d + w * h;
}

export function getCaissonUnitAtelierCost(line: CaissonLine, tariffs: TariffCatalog): number {
  if (line.unitPriceOverride !== null && Number.isFinite(line.unitPriceOverride)) {
    return Math.max(0, line.unitPriceOverride);
  }
  const mat = tariffs.materials.find((m) => m.id === line.materialId);
  const matPriceM2 = mat?.pricePerM2 ?? 420;
  const preset = line.presetId
    ? tariffs.caissonPresets.find((p) => p.id === line.presetId)
    : undefined;

  if (line.pricingMode === 'unite') {
    if (preset) {
      const defMat = tariffs.materials.find((m) => m.id === preset.defaultMaterialId);
      const defPriceM2 = defMat?.pricePerM2 ?? matPriceM2;
      const dimRatio =
        (line.widthCm * line.heightCm) /
        Math.max(1, preset.defaultWidthCm * preset.defaultHeightCm);
      // Adjust smoothly if dimensions or material changed from preset
      const matRatio = defPriceM2 > 0 ? matPriceM2 / defPriceM2 : 1;
      const adjusted = preset.basePriceAtelier * (0.45 + 0.55 * dimRatio) * matRatio;
      return Math.round(adjusted);
    }
    return Math.round(getCaissonDevelopedM2(line) * matPriceM2);
  }

  if (line.pricingMode === 'm2') {
    return Math.round(getCaissonDevelopedM2(line) * matPriceM2);
  }

  // 'ml' (mètre linéaire sur largeur)
  const ml = line.widthCm / 100;
  const ratePerMl = preset ? preset.basePriceAtelier / Math.max(0.4, preset.defaultWidthCm / 100) : matPriceM2 * 2.4;
  return Math.round(ml * ratePerMl);
}

export function getDoorUnitAtelierCost(door: DoorLine, tariffs: TariffCatalog): number {
  if (door.pricingMode === 'unite') {
    if (
      door.unitPriceOverride !== null &&
      door.unitPriceOverride !== undefined &&
      Number.isFinite(door.unitPriceOverride)
    ) {
      return Math.max(0, door.unitPriceOverride);
    }
    const preset = door.presetId
      ? tariffs.doorPresets?.find((p) => p.id === door.presetId)
      : undefined;
    return preset?.priceUnit ?? 0;
  }
  const areaM2 = (door.widthCm * door.heightCm) / 10000;
  const mat = tariffs.materials.find((m) => m.id === door.materialId);
  const priceM2 =
    door.unitPriceM2Override !== null && Number.isFinite(door.unitPriceM2Override)
      ? Math.max(0, door.unitPriceM2Override)
      : (mat?.pricePerM2 ?? 780);
  return Math.round(areaM2 * priceM2);
}

export function getBlauerUnitAtelierCost(line: BlauerLine, tariffs: TariffCatalog): number {
  if (line.unitPriceOverride !== null && Number.isFinite(line.unitPriceOverride)) {
    return Math.max(0, line.unitPriceOverride);
  }
  const item = tariffs.blauerAccessories.find((a) => a.id === line.accessoryId);
  if (!item) return 0;
  if (line.dimension && item.variants?.length) {
    const matched = item.variants.find((v) => v.dimension === line.dimension);
    if (matched) return matched.priceUnit;
  }
  return item.priceUnit ?? 0;
}

export function recommendedHingesForHeight(heightCm: number): number {
  if (heightCm <= 90) return 2;
  if (heightCm <= 155) return 3;
  if (heightCm <= 210) return 4;
  return 5;
}

export function calculateDevisTotals(devis: DevisDocument, tariffs: TariffCatalog): DevisTotals {
  const marginFactor = 1 + Math.max(0, devis.logistics.marginPercent) / 100;

  // 1. Caissons
  let caissonsAtelier = 0;
  let caissonsClient = 0;
  for (const c of devis.caissons) {
    const unitAtelier = getCaissonUnitAtelierCost(c, tariffs);
    const qty = Math.max(0, c.quantity);
    caissonsAtelier += unitAtelier * qty;
    caissonsClient += Math.round(unitAtelier * marginFactor) * qty;
  }

  // 2. Marbre
  const selectedMarble =
    tariffs.marbles.find((m) => m.id === devis.marble.marbleId) ?? tariffs.marbles[0];
  let netSurfaceM2 = 0;
  for (const seg of devis.marble.segments) {
    netSurfaceM2 += ((seg.lengthCm * seg.widthCm) / 10000) * Math.max(0, seg.quantity);
  }
  const billedSurfaceM2 = devis.marble.enabled
    ? netSurfaceM2 * (1 + Math.max(0, devis.marble.wastePercent) / 100)
    : 0;

  let marbleAtelier = 0;
  if (devis.marble.enabled && selectedMarble) {
    const m2Price =
      devis.marble.customPricePerM2Override !== null &&
      Number.isFinite(devis.marble.customPricePerM2Override)
        ? Math.max(0, devis.marble.customPricePerM2Override)
        : selectedMarble.pricePerM2;

    marbleAtelier =
      billedSurfaceM2 * m2Price +
      Math.max(0, devis.marble.chantMl) * selectedMarble.priceChantMl +
      Math.max(0, devis.marble.plintheMl) * selectedMarble.pricePlintheMl +
      Math.max(0, devis.marble.decoupeEvierQty) * selectedMarble.priceDecoupeEvier +
      Math.max(0, devis.marble.decoupePlaqueQty) * selectedMarble.priceDecoupePlaque;
  }
  marbleAtelier = Math.round(marbleAtelier);
  const marbleClient = Math.round(marbleAtelier * marginFactor);

  // 3. Portes & Façades + Charnières
  let doorsAtelier = 0;
  let doorsClient = 0;
  let totalDoorSurfaceM2 = 0;
  let totalDoorsCount = 0;
  let sambleFromDoors = 0;
  let demiCoudeFromDoors = 0;
  let coudeFromDoors = 0;

  for (const d of devis.doors) {
    const qty = Math.max(0, d.quantity);
    const unitAtelier = getDoorUnitAtelierCost(d, tariffs);
    doorsAtelier += unitAtelier * qty;
    doorsClient += Math.round(unitAtelier * marginFactor) * qty;
    totalDoorSurfaceM2 += ((d.widthCm * d.heightCm) / 10000) * qty;
    totalDoorsCount += qty;

    const hCount = qty * Math.max(0, d.hingesPerDoor);
    if (d.hingeType === 'samble') sambleFromDoors += hCount;
    else if (d.hingeType === 'demi_coude') demiCoudeFromDoors += hCount;
    else if (d.hingeType === 'coude') coudeFromDoors += hCount;
  }

  const sambleQty = sambleFromDoors + Math.max(0, devis.hingeExtras.sambleExtraQty);
  const demiCoudeQty = demiCoudeFromDoors + Math.max(0, devis.hingeExtras.demiCoudeExtraQty);
  const coudeQty = coudeFromDoors + Math.max(0, devis.hingeExtras.coudeExtraQty);
  const verinQty = Math.max(0, devis.hingeExtras.verinQty);
  const coulisseQty = Math.max(0, devis.hingeExtras.coulisseQty);

  const getHingePrice = (type: string, fallback: number) =>
    tariffs.hinges.find((h) => h.type === type)?.priceUnit ?? fallback;

  const pSamble = getHingePrice('samble', 35);
  const pDemiCoude = getHingePrice('demi_coude', 38);
  const pCoude = getHingePrice('coude', 42);
  const pVerin = getHingePrice('verin', 145);
  const pCoulisse = getHingePrice('coulisse', 185);

  const hingesAtelier =
    sambleQty * pSamble +
    demiCoudeQty * pDemiCoude +
    coudeQty * pCoude +
    verinQty * pVerin +
    coulisseQty * pCoulisse;

  const hingesClient =
    sambleQty * Math.round(pSamble * marginFactor) +
    demiCoudeQty * Math.round(pDemiCoude * marginFactor) +
    coudeQty * Math.round(pCoude * marginFactor) +
    verinQty * Math.round(pVerin * marginFactor) +
    coulisseQty * Math.round(pCoulisse * marginFactor);

  // 4. Accessoires BLAUER
  let blauerAtelier = 0;
  let blauerClient = 0;
  for (const b of devis.blauer) {
    const qty = Math.max(0, b.quantity);
    const unitAtelier = getBlauerUnitAtelierCost(b, tariffs);
    blauerAtelier += unitAtelier * qty;
    blauerClient += Math.round(unitAtelier * marginFactor) * qty;
  }

  // 5. Fournitures subtotals
  const suppliesAtelier =
    caissonsAtelier + marbleAtelier + doorsAtelier + hingesAtelier + blauerAtelier;
  const suppliesClient =
    caissonsClient + marbleClient + doorsClient + hingesClient + blauerClient;

  // 6. Pose & Installation + Transport
  const installationAtelier =
    devis.logistics.installationMode === 'forfait'
      ? Math.max(0, devis.logistics.installationValue)
      : Math.round(suppliesAtelier * (Math.max(0, devis.logistics.installationValue) / 100));

  const installationClient = devis.logistics.applyMarginOnInstallation
    ? Math.round(installationAtelier * marginFactor)
    : devis.logistics.installationMode === 'forfait'
      ? Math.max(0, devis.logistics.installationValue)
      : Math.round(suppliesClient * (Math.max(0, devis.logistics.installationValue) / 100));

  const transportAtelier = Math.max(0, devis.logistics.transportFee);
  const transportClient = Math.max(0, devis.logistics.transportFee);

  // 7. Remise, TVA, Totaux
  const subtotalClientBrutHT = suppliesClient + installationClient + transportClient;
  const discountAmount =
    devis.logistics.discountMode === 'pourcentage'
      ? Math.round(subtotalClientBrutHT * (Math.max(0, Math.min(100, devis.logistics.discountValue)) / 100))
      : Math.round(Math.min(subtotalClientBrutHT, Math.max(0, devis.logistics.discountValue)));

  const totalClientNetHT = Math.max(0, subtotalClientBrutHT - discountAmount);
  const tvaAmount = Math.round(totalClientNetHT * (devis.logistics.tvaPercent / 100));
  const totalClientTTC = totalClientNetHT + tvaAmount;

  const internalLaborCost = Math.max(0, Number(devis.profitability?.laborCostMad) || 0);
  const internalTransportCost = Math.max(
    0,
    Number(devis.profitability?.transportMiscCostMad) || 0
  );

  const totalAtelierCost =
    suppliesAtelier +
    installationAtelier +
    transportAtelier +
    internalLaborCost +
    internalTransportCost;
  const workshopMarginAmount = totalClientNetHT - totalAtelierCost;
  const effectiveMarginPercent =
    totalAtelierCost > 0 ? (workshopMarginAmount / totalAtelierCost) * 100 : 0;

  const tranchesPaidSum = (devis.payments?.tranches ?? []).reduce(
    (sum, tr) => sum + Math.max(0, Number(tr.paidAmount) || 0),
    0
  );
  const advancePaidMad = Math.max(
    0,
    Math.round(
      devis.advancePaidMad !== undefined && Number.isFinite(devis.advancePaidMad)
        ? devis.advancePaidMad
        : tranchesPaidSum
    )
  );
  const remainingToPayMad = Math.max(0, totalClientTTC - advancePaidMad);

  return {
    caissons: { atelierCost: caissonsAtelier, clientPrice: caissonsClient },
    marble: {
      atelierCost: marbleAtelier,
      clientPrice: marbleClient,
      netSurfaceM2,
      billedSurfaceM2,
    },
    doors: {
      atelierCost: doorsAtelier,
      clientPrice: doorsClient,
      totalSurfaceM2: totalDoorSurfaceM2,
      totalDoorsCount,
    },
    hinges: {
      atelierCost: hingesAtelier,
      clientPrice: hingesClient,
      sambleQty,
      demiCoudeQty,
      coudeQty,
      verinQty,
      coulisseQty,
    },
    blauer: { atelierCost: blauerAtelier, clientPrice: blauerClient },
    installation: { atelierCost: installationAtelier, clientPrice: installationClient },
    transport: { atelierCost: transportAtelier, clientPrice: transportClient },
    internalLaborCost,
    internalTransportCost,
    totalAtelierCost,
    subtotalClientBrutHT,
    discountAmount,
    totalClientNetHT,
    tvaAmount,
    totalClientTTC,
    advancePaidMad,
    remainingToPayMad,
    workshopMarginAmount,
    effectiveMarginPercent,
  };
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function compressImageToDataUrl(
  file: File,
  maxDimension = 360,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture image impossible'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image invalide'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

