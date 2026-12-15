export type CaissonCategory =
  | 'caissons_bas'
  | 'caissons_hauts'
  | 'colonnes'
  | 'dressing';

export type CaissonPricingMode = 'unite' | 'm2' | 'ml';

export type CaissonMaterialId = string;

export interface TariffMaterial {
  id: string;
  label: string;
  category: 'caisson' | 'facade';
  pricePerM2: number;
  description: string;
  imageUrl?: string;
}

export interface TariffCaissonPreset {
  id: string;
  label: string;
  category: CaissonCategory;
  defaultWidthCm: number;
  defaultHeightCm: number;
  defaultDepthCm: number;
  pricingMode: CaissonPricingMode;
  basePriceAtelier: number; // prix atelier de référence selon pricingMode (unité, m², ou ml)
  priceTtc?: number;
  priceHt?: number;
  defaultMaterialId: string;
  imageUrl?: string;
}

export interface TariffMarble {
  id: string;
  label: string;
  origin: string;
  pricePerM2: number;
  priceChantMl: number;
  pricePlintheMl: number;
  priceDecoupeEvier: number;
  priceDecoupePlaque: number;
  imageUrl?: string;
}

export type HingeType = 'samble' | 'demi_coude' | 'coude';

export interface TariffHinge {
  id: string;
  type: HingeType | 'verin' | 'coulisse';
  label: string;
  detail: string;
  priceUnit: number;
  imageUrl?: string;
}

export interface BlauerVariant {
  dimension: string;
  priceUnit: number;
}

export interface TariffBlauerAccessory {
  id: string;
  code: string;
  label: string;
  category: 'Cuisine' | 'Dressing' | 'Éclairage & Profilés';
  unit: string;
  dimension?: string;
  priceUnit: number;
  variants?: BlauerVariant[];
  imageUrl?: string;
}

export interface TariffDoorPreset {
  id: string;
  code: string;
  label: string;
  widthCm: number;
  heightCm: number;
  priceUnit: number;
  baseCost?: number;
  recommendedHinges: number;
  imageUrl?: string;
}

export interface TariffCatalog {
  workshopName: string;
  workshopSubtitle: string;
  workshopAddress: string;
  workshopPhone: string;
  workshopEmail: string;
  workshopIce: string;
  materials: TariffMaterial[];
  caissonPresets: TariffCaissonPreset[];
  doorPresets?: TariffDoorPreset[];
  marbles: TariffMarble[];
  hinges: TariffHinge[];
  blauerAccessories: TariffBlauerAccessory[];
  defaultSettings: {
    installationMode: 'forfait' | 'pourcentage';
    installationValue: number;
    transportCasablanca: number;
    marginPercent: number;
    applyMarginOnInstallation: boolean;
    tvaPercent: 0 | 20;
    marbleWastePercent: number;
    caissonPriceBasis?: 'ttc' | 'ht';
  };
}

export interface CaissonLine {
  id: string;
  presetId?: string;
  label: string;
  category: CaissonCategory;
  materialId: string;
  widthCm: number;
  heightCm: number;
  depthCm: number;
  quantity: number;
  pricingMode: CaissonPricingMode;
  unitPriceOverride: number | null; // null = calcul auto depuis tarif
  imageUrl?: string;
}

export interface MarbleSegment {
  id: string;
  label: string;
  lengthCm: number;
  widthCm: number;
  quantity: number;
}

export interface MarbleConfig {
  enabled: boolean;
  marbleId: string;
  wastePercent: number;
  segments: MarbleSegment[];
  chantMl: number;
  plintheMl: number;
  decoupeEvierQty: number;
  decoupePlaqueQty: number;
  customPricePerM2Override: number | null;
}

export interface DoorLine {
  id: string;
  presetId?: string;
  code?: string;
  label: string;
  materialId: string;
  widthCm: number;
  heightCm: number;
  quantity: number;
  hingeType: HingeType;
  hingesPerDoor: number;
  pricingMode?: 'm2' | 'unite';
  unitPriceM2Override: number | null;
  unitPriceOverride?: number | null;
  imageUrl?: string;
}

export interface HingeAdjustment {
  sambleExtraQty: number;
  demiCoudeExtraQty: number;
  coudeExtraQty: number;
  verinQty: number;
  coulisseQty: number;
}

export interface BlauerLine {
  id: string;
  accessoryId: string;
  code: string;
  label: string;
  unit: string;
  dimension?: string;
  quantity: number;
  unitPriceOverride: number | null;
  imageUrl?: string;
}

export interface QuoteLogistics {
  installationMode: 'forfait' | 'pourcentage';
  installationValue: number; // DH if forfait, % if pourcentage
  transportFee: number;
  marginPercent: number;
  applyMarginOnInstallation: boolean;
  discountMode: 'pourcentage' | 'montant';
  discountValue: number;
  discountLabel: string;
  tvaPercent: 0 | 20;
}

export interface ClientInfo {
  name: string;
  phone: string;
  address: string;
  projectType: 'Cuisine sur mesure' | 'Dressing sur mesure' | 'Cuisine & Dressing';
  reference: string;
  date: string;
  validityDays: number;
  paymentTerms: string;
  deliveryDelay: string;
  clientNotes: string;
}

export interface DevisDocument {
  id: string;
  updatedAt: string;
  client: ClientInfo;
  caissons: CaissonLine[];
  marble: MarbleConfig;
  doors: DoorLine[];
  hingeExtras: HingeAdjustment;
  blauer: BlauerLine[];
  logistics: QuoteLogistics;
}

export interface LineCostSummary {
  atelierCost: number;
  clientPrice: number;
}

export interface DevisTotals {
  caissons: LineCostSummary;
  marble: LineCostSummary & { netSurfaceM2: number; billedSurfaceM2: number };
  doors: LineCostSummary & { totalSurfaceM2: number; totalDoorsCount: number };
  hinges: LineCostSummary & {
    sambleQty: number;
    demiCoudeQty: number;
    coudeQty: number;
    verinQty: number;
    coulisseQty: number;
  };
  blauer: LineCostSummary;
  installation: LineCostSummary;
  transport: LineCostSummary;
  totalAtelierCost: number;
  subtotalClientBrutHT: number;
  discountAmount: number;
  totalClientNetHT: number;
  tvaAmount: number;
  totalClientTTC: number;
  workshopMarginAmount: number;
  effectiveMarginPercent: number;
}
