export type CaissonCategory =
  | 'caissons_bas'
  | 'caissons_hauts'
  | 'colonnes'
  | 'dressing'
  | 'placard'
  | 'niche';

export type WorkType = 'cuisine' | 'dressing' | 'placard' | 'niche';

export type BackType = 'hdf_5mm' | 'panneau_8mm' | 'panneau_18mm' | 'none';

export type BackMountMode = 'encastre' | 'applique' | 'rainure';

export type CaissonShape = 'standard' | 'angle_l' | 'coin_ferme';

export type CornerOrientation = 'left' | 'right';

export type CornerShelfMode = 'l_shape' | 'per_wing';

export interface ColumnLayoutConfig {
  shelves: number;
  drawers: number;
  rails: number;
  shelfClearancesMm?: number[];
}

export type CaissonPricingMode = 'unite' | 'm2' | 'ml';

export type DoorSheetMode = 'high_gloss' | 'same_as_caisson';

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
  workshopLogoUrl?: string;
  artisanFullName?: string;
  workshopCity?: string;
  subscriptionFormula?: string;
  contractConditions?: string;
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
  withoutBack?: boolean;
  backType?: BackType;
  backMount?: BackMountMode;
  topStyle?: 'traverses' | 'plafond';
  hasSlidingDoors?: boolean;
  moduleCount?: number;
  caissonShape?: CaissonShape;
  secondWidthCm?: number;
  cornerOrientation?: CornerOrientation;
  cornerShelfMode?: CornerShelfMode;
  dividerCount?: number;
  shelfCount?: number;
  shelfClearancesMm?: number[];
  wing1ShelfCount?: number;
  wing2ShelfCount?: number;
  wing1ShelfClearancesMm?: number[];
  wing2ShelfClearancesMm?: number[];
  columnLayouts?: ColumnLayoutConfig[];
  hasPlinthe100?: boolean;
  plintheHeightMm?: number;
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
  doorSheetMode?: DoorSheetMode;
  linkedCaissonId?: string;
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
  projectType:
    | 'Cuisine sur mesure'
    | 'Dressing sur mesure'
    | 'Placard sur mesure'
    | 'Niche sur mesure'
    | 'Cuisine & Dressing';
  reference: string;
  date: string;
  validityDays: number;
  paymentTerms: string;
  deliveryDelay: string;
  clientNotes: string;
}

export type ContractForme = '' | 'L' | 'U' | 'droite' | 'dressing';

export interface ContractDetails {
  cinClient: string;
  cinArtisan: string;
  ice: string;
  forme: ContractForme;
  materiaux: string;
  materiauxEdited?: boolean;
  delai: string;
  lieu: string;
  dismantleOldKitchen: boolean;
}

export interface DebitagePiece {
  id: string;
  sourceType: 'caisson' | 'door' | 'manual';
  sourceId?: string;
  sourceLabel: string;
  partName: string;
  materialName: string;
  lengthMm: number;
  widthMm: number;
  quantity: number;
  chantLong: 0 | 1 | 2;
  chantLarge: 0 | 1 | 2;
  note?: string;
}

export interface DebitageSheetSettings {
  sheetLengthMm: number;
  sheetWidthMm: number;
  wastePercent: number;
  panelThicknessMm: number;
  panelPriceMad?: number;
  chantPricePerMlMad?: number;
}

export interface DebitageCaissonOverride {
  included: boolean;
  heightMm?: number;
  widthMm?: number;
  depthMm?: number;
  quantity?: number;
  topStyle?: 'traverses' | 'plafond';
  shelfCount?: number;
  dividerCount?: number;
  withoutBack?: boolean;
  backType?: BackType;
  backMount?: BackMountMode;
  hasSlidingDoors?: boolean;
  moduleCount?: number;
  caissonShape?: CaissonShape;
  secondWidthMm?: number;
  cornerOrientation?: CornerOrientation;
  cornerShelfMode?: CornerShelfMode;
  shelfClearancesMm?: number[];
  wing1ShelfCount?: number;
  wing2ShelfCount?: number;
  wing1ShelfClearancesMm?: number[];
  wing2ShelfClearancesMm?: number[];
  columnLayouts?: ColumnLayoutConfig[];
  hasPlinthe100?: boolean;
  plintheHeightMm?: number;
  customPieces?: DebitagePiece[];
}

export interface DebitageDoorOverride {
  included: boolean;
  heightMm?: number;
  widthMm?: number;
  quantity?: number;
  doorSheetMode?: DoorSheetMode;
  linkedCaissonId?: string;
}

export interface DebitageState {
  workType?: WorkType;
  defaultBackType?: BackType;
  defaultDoorSheetMode?: DoorSheetMode;
  customized?: boolean;
  pieces: DebitagePiece[];
  settings: DebitageSheetSettings;
  caissonOverrides?: Record<string, DebitageCaissonOverride>;
  doorOverrides?: Record<string, DebitageDoorOverride>;
}

export type ProjectStatus = 'en_attente' | 'confirme' | 'en_fabrication' | 'pose';

export type PaymentMethod = 'Espèces' | 'Virement' | 'Chèque';

export interface PaymentTrancheRecord {
  id: 'commande' | 'livraison' | 'pose';
  percent: 50 | 30 | 20;
  paidAmount: number;
  date: string;
  method: PaymentMethod;
  note?: string;
}

export interface ProjectPayments {
  tranches: [PaymentTrancheRecord, PaymentTrancheRecord, PaymentTrancheRecord];
}

export interface WorkshopProfitability {
  woodAndChantCostOverride: number | null;
  marbleCostMad: number;
  blauerCostMad: number;
  laborCostMad: number;
  transportMiscCostMad: number;
  notes?: string;
}

export interface DevisDocument {
  id: string;
  updatedAt: string;
  status?: ProjectStatus;
  client: ClientInfo;
  caissons: CaissonLine[];
  marble: MarbleConfig;
  doors: DoorLine[];
  hingeExtras: HingeAdjustment;
  blauer: BlauerLine[];
  logistics: QuoteLogistics;
  contract?: ContractDetails;
  debitage?: DebitageState;
  profitability?: WorkshopProfitability;
  payments?: ProjectPayments;
  advancePaidMad?: number;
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
  internalLaborCost: number;
  internalTransportCost: number;
  totalAtelierCost: number;
  subtotalClientBrutHT: number;
  discountAmount: number;
  totalClientNetHT: number;
  tvaAmount: number;
  totalClientTTC: number;
  advancePaidMad: number;
  remainingToPayMad: number;
  workshopMarginAmount: number;
  effectiveMarginPercent: number;
}
