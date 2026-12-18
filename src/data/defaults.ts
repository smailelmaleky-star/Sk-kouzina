import {
  ContractDetails,
  DebitageState,
  DevisDocument,
  ProjectPayments,
  TariffCatalog,
  WorkshopProfitability,
} from '../types/devis';

export const SAMPLE_PRODUCT_IMAGES = {
  caisson: '/src/assets/images/sample_caisson_cabinet_1797317001620.jpg',
  facade: '/src/assets/images/sample_facade_finishes_1797317000748.jpg',
  dressing: '/src/assets/images/dressing_walnut_led_1797316141686.jpg',
  marbleSlabs: '/src/assets/images/sample_marble_slabs_1797317000991.jpg',
  marbleDetail: '/src/assets/images/marble_quartz_detail_1797316142556.jpg',
  hinges: '/src/assets/images/sample_hinges_hardware_1797317000938.jpg',
  blauerKitchen: '/src/assets/images/sample_blauer_kitchen_1797317001665.jpg',
  blauerDressing: '/src/assets/images/sample_blauer_dressing_1797317002351.jpg',
} as const;

export const DEFAULT_TARIFFS: TariffCatalog = {
  workshopName: 'SK KOUZINA',
  workshopSubtitle: 'Cuisine & Dressing sur mesure',
  workshopAddress: 'Quartier Ain Chock, Casablanca',
  workshopPhone: '0672251994',
  workshopEmail: 'contact@skkouzina.ma',
  workshopIce: 'ICE : 002948512000047',
  workshopLogoUrl: '',
  artisanFullName: 'إسماعيل المالكي MALEKY EL SMAIL',
  workshopCity: 'Casablanca',
  subscriptionFormula: 'Atelier Propriétaire',
  contractConditions: '',
  materials: [
    {
      id: 'mat_latte_blanc',
      label: 'Latté Mélaminé Blanc 18mm (SK KOUZINA)',
      category: 'caisson',
      pricePerM2: 480,
      description: 'Panneau latté mélaminé blanc prêt-à-poser (Base tarif SK KOUZINA)',
      imageUrl: SAMPLE_PRODUCT_IMAGES.caisson,
    },
    {
      id: 'mat_melamine_std',
      label: 'Mélaminé 18mm Standard (Egger/Kronospan)',
      category: 'caisson',
      pricePerM2: 420,
      description: 'Panneau aggloméré mélaminé haute densité, chant ABS 1mm',
      imageUrl: SAMPLE_PRODUCT_IMAGES.caisson,
    },
    {
      id: 'mat_melamine_hydro',
      label: 'Mélaminé Hydrofuge 18mm (Vert)',
      category: 'caisson',
      pricePerM2: 520,
      description: 'Recommandé sous-évier et zones humides cuisine',
      imageUrl: SAMPLE_PRODUCT_IMAGES.caisson,
    },
    {
      id: 'mat_mdf_laque_mat',
      label: 'MDF Laqué Mat / Satiné (Polyuréthane)',
      category: 'facade',
      pricePerM2: 780,
      description: 'Finition cabine peinture polyuréthane double face',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_mdf_acrylique',
      label: 'Acrylique High Gloss / Anti-traces',
      category: 'facade',
      pricePerM2: 860,
      description: 'Façade contemporaine brillante ou ultra-mate',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_placage_chene',
      label: 'Placage Chêne / Noyer Naturel Verni',
      category: 'facade',
      pricePerM2: 980,
      description: 'Essence bois noble vernis mat architectural',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_alu_verre',
      label: 'Cadre Aluminium Noir + Verre Fumé',
      category: 'facade',
      pricePerM2: 1150,
      description: 'Vitrine cuisine ou porte dressing vitrée profil fin',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_cmc_sgl',
      label: 'CMC Poignée Intégrée Ep. 19mm (SGL)',
      category: 'facade',
      pricePerM2: 650,
      description: 'Porte poignée intégrée épaisseur 19mm finition CMC (Catalogue SGL)',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_chene_naturel',
      label: 'Chêne Naturel 18mm (Effet Bois)',
      category: 'caisson',
      pricePerM2: 560,
      description: 'Panneau décor Chêne Naturel structuré, chant PVC assorti',
      imageUrl: SAMPLE_PRODUCT_IMAGES.dressing,
    },
    {
      id: 'mat_noyer_fonce',
      label: 'Noyer Foncé 18mm (Bois Noble)',
      category: 'caisson',
      pricePerM2: 620,
      description: 'Panneau décor Noyer Foncé architectural pour dressing et niche',
      imageUrl: SAMPLE_PRODUCT_IMAGES.dressing,
    },
    {
      id: 'mat_gris_anthracite',
      label: 'Gris Anthracite Mat 18mm',
      category: 'caisson',
      pricePerM2: 540,
      description: 'Mélaminé / Laqué Gris Anthracite contemporain anti-traces',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_noir_mat',
      label: 'Noir Mat / Super Mat 18mm',
      category: 'facade',
      pricePerM2: 640,
      description: 'Panneau Noir Super Mat velouté pour façades et caissons design',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
    {
      id: 'mat_cachemire',
      label: 'Cachemire Mat 18mm (Beige Doux)',
      category: 'facade',
      pricePerM2: 590,
      description: 'Finition Cachemire mat chaleureuse très demandée en cuisine & dressing',
      imageUrl: SAMPLE_PRODUCT_IMAGES.facade,
    },
  ],
  caissonPresets: [
    // --- SK KOUZINA : CAISSONS BAS LATTE MELANINE BLANC (Page 1) ---
    { id: 'fw_bas_1000_evier', label: 'CAISSON BAS 700*1000*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 100, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 649, priceTtc: 649, priceHt: 540.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_1000', label: 'CAISSON BAS 700*1000*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 100, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1162, priceTtc: 1162, priceHt: 968.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_1100', label: 'CAISSON BAS 700*1100*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 110, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1304, priceTtc: 1304, priceHt: 1086.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_1100_evier', label: 'CAISSON BAS 700*1100*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 110, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 729, priceTtc: 729, priceHt: 607.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_1200', label: 'CAISSON BAS 700*1200*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 120, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1350, priceTtc: 1350, priceHt: 1125, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_1200_evier', label: 'CAISSON BAS 700*1200*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 120, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 752, priceTtc: 752, priceHt: 626.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_200', label: 'CAISSON BAS 700*200*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 20, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 651, priceTtc: 651, priceHt: 542.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_300', label: 'CAISSON BAS 700*300*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 30, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 651, priceTtc: 651, priceHt: 542.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_350', label: 'CAISSON BAS 700*350*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 35, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 655, priceTtc: 655, priceHt: 545.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_400', label: 'CAISSON BAS 700*400*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 40, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 678, priceTtc: 678, priceHt: 565, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_450', label: 'CAISSON BAS 700*450*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 45, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 698, priceTtc: 698, priceHt: 581.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_450_evier', label: 'CAISSON BAS 700*450*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 45, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 558, priceTtc: 558, priceHt: 465, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_500', label: 'CAISSON BAS 700*500*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 50, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 727, priceTtc: 727, priceHt: 605.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_500_evier', label: 'CAISSON BAS 700*500*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 50, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 558, priceTtc: 558, priceHt: 465, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_600', label: 'CAISSON BAS 700*600*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 60, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 840, priceTtc: 840, priceHt: 700, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_600_evier', label: 'CAISSON BAS 700*600*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 60, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 558, priceTtc: 558, priceHt: 465, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_600_four', label: 'CAISSON BAS 700*600*580 LATTE BLANC FOUR', category: 'caissons_bas', defaultWidthCm: 60, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 558, priceTtc: 558, priceHt: 465, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_600_plaque', label: 'CAISSON BAS 700*600*580 LATTE BLANC PLAQUE', category: 'caissons_bas', defaultWidthCm: 60, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 558, priceTtc: 558, priceHt: 465, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_700', label: 'CAISSON BAS 700*700*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 70, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 922, priceTtc: 922, priceHt: 768.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_700_evier', label: 'CAISSON BAS 700*700*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 70, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 600, priceTtc: 600, priceHt: 500, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_800', label: 'CAISSON BAS 700*800*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 80, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1000, priceTtc: 1000, priceHt: 833.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_800_evier', label: 'CAISSON BAS 700*800*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 80, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 624, priceTtc: 624, priceHt: 520, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_900', label: 'CAISSON BAS 700*900*580 LATTE BLANC', category: 'caissons_bas', defaultWidthCm: 90, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1083, priceTtc: 1083, priceHt: 902.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_900_evier', label: 'CAISSON BAS 700*900*580 LATTE BLANC EVIER', category: 'caissons_bas', defaultWidthCm: 90, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 655, priceTtc: 655, priceHt: 545.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_900_four', label: 'CAISSON BAS 700*900*580 LATTE BLANC FOUR', category: 'caissons_bas', defaultWidthCm: 90, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 655, priceTtc: 655, priceHt: 545.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_900_plaque', label: 'CAISSON BAS 700*900*580 LATTE BLANC PLAQUE', category: 'caissons_bas', defaultWidthCm: 90, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 655, priceTtc: 655, priceHt: 545.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_angle_c', label: 'CAISSON BAS 700*930*930*580 LATTE BLANC EN C', category: 'caissons_bas', defaultWidthCm: 93, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1577, priceTtc: 1577, priceHt: 1314.17, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_angle_l', label: 'CAISSON BAS 700*930*930*580 LATTE BLANC EN L', category: 'caissons_bas', defaultWidthCm: 93, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1660, priceTtc: 1660, priceHt: 1383.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_bas_coin_ferme', label: 'CAISSON BAS COIN FERME / كوان مسدود 700*1000*580', category: 'caissons_bas', defaultWidthCm: 100, defaultHeightCm: 70, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1450, priceTtc: 1450, priceHt: 1208.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    // --- SK KOUZINA : COLONNES & SEMI-COLONNES LATTE MELANINE BLANC (Page 1) ---
    { id: 'fw_col_2200', label: 'CAISSON COLONNE 2200*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 220, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 2900, priceTtc: 2900, priceHt: 2416.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_col_four_2000', label: 'CAISSON COLONNE FOUR 2000*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 200, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1733, priceTtc: 1733, priceHt: 1444.17, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_col_four_2200', label: 'CAISSON COLONNE FOUR 2200*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 220, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 2800, priceTtc: 2800, priceHt: 2333.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_col_four_mo_2000', label: 'CAISSON COLONNE FOUR MICRO ONDE 2000*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 200, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1970, priceTtc: 1970, priceHt: 1641.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_col_four_mo_2200', label: 'CAISSON COLONNE FOUR MICRO ONDE 2200*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 220, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 2800, priceTtc: 2800, priceHt: 2333.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_semi_col_1300', label: 'CAISSON SEMI COLONNE 1300*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 130, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 1383, priceTtc: 1383, priceHt: 1152.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_col_2000', label: 'CAISSON COLONNE 2000*600*580 LATTE BLANC', category: 'colonnes', defaultWidthCm: 60, defaultHeightCm: 200, defaultDepthCm: 58, pricingMode: 'unite', basePriceAtelier: 2438, priceTtc: 2438, priceHt: 2031.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    // --- SK KOUZINA : CAISSONS HAUTS LATTE MELANINE BLANC (Page 2) ---
    { id: 'fw_haut_350_900', label: 'CAISSON HAUT 350*900*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 90, defaultHeightCm: 35, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 402, priceTtc: 402, priceHt: 335, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_400_600', label: 'CAISSON HAUT 400*600*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 60, defaultHeightCm: 40, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 327, priceTtc: 327, priceHt: 272.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_400_900', label: 'CAISSON HAUT 400*900*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 90, defaultHeightCm: 40, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 402, priceTtc: 402, priceHt: 335, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_1000', label: 'CAISSON HAUT 700*1000*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 100, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 838, priceTtc: 838, priceHt: 698.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_1200', label: 'CAISSON HAUT 700*1200*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 120, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 1000, priceTtc: 1000, priceHt: 833.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_300', label: 'CAISSON HAUT 700*300*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 30, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 398, priceTtc: 398, priceHt: 331.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_350', label: 'CAISSON HAUT 700*350*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 35, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 428, priceTtc: 428, priceHt: 356.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_400', label: 'CAISSON HAUT 700*400*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 40, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 464, priceTtc: 464, priceHt: 386.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_450', label: 'CAISSON HAUT 700*450*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 45, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 489, priceTtc: 489, priceHt: 407.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_500', label: 'CAISSON HAUT 700*500*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 50, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 534, priceTtc: 534, priceHt: 445, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_600', label: 'CAISSON HAUT 700*600*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 60, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 589, priceTtc: 589, priceHt: 490.83, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_630_c', label: 'CAISSON HAUT 700*630*330 LATTE BLANC EN C', category: 'caissons_hauts', defaultWidthCm: 63, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 1025, priceTtc: 1025, priceHt: 854.17, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_630_l', label: 'CAISSON HAUT 700*630*630*330 LATTE BLANC EN L', category: 'caissons_hauts', defaultWidthCm: 63, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 1055, priceTtc: 1055, priceHt: 879.17, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_coin_ferme', label: 'CAISSON HAUT COIN FERME / كوان مسدود 700*800*330', category: 'caissons_hauts', defaultWidthCm: 80, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 980, priceTtc: 980, priceHt: 816.67, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_700', label: 'CAISSON HAUT 700*700*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 70, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 699, priceTtc: 699, priceHt: 582.5, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_800', label: 'CAISSON HAUT 700*800*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 80, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 718, priceTtc: 718, priceHt: 598.33, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    { id: 'fw_haut_700_900', label: 'CAISSON HAUT 700*900*330 LATTE BLANC', category: 'caissons_hauts', defaultWidthCm: 90, defaultHeightCm: 70, defaultDepthCm: 33, pricingMode: 'unite', basePriceAtelier: 785, priceTtc: 785, priceHt: 654.17, defaultMaterialId: 'mat_latte_blanc', imageUrl: SAMPLE_PRODUCT_IMAGES.caisson },
    // --- DRESSING ---
    {
      id: 'pre_dress_penderie',
      label: 'Module dressing penderie double',
      category: 'dressing',
      defaultWidthCm: 100,
      defaultHeightCm: 240,
      defaultDepthCm: 60,
      pricingMode: 'unite',
      basePriceAtelier: 2100,
      defaultMaterialId: 'mat_melamine_std',
      imageUrl: SAMPLE_PRODUCT_IMAGES.dressing,
    },
    {
      id: 'pre_dress_etageres',
      label: 'Module dressing étagères + 3 tiroirs',
      category: 'dressing',
      defaultWidthCm: 90,
      defaultHeightCm: 240,
      defaultDepthCm: 60,
      pricingMode: 'unite',
      basePriceAtelier: 2650,
      defaultMaterialId: 'mat_melamine_std',
      imageUrl: SAMPLE_PRODUCT_IMAGES.dressing,
    },
  ],
  doorPresets: [
    { id: 'sgl_p_pi_10_60', code: 'P_PI_10_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 10*60', widthCm: 60, heightCm: 10, priceUnit: 120, baseCost: 103.95, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_40', code: 'P_PI_17_40', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*40', widthCm: 40, heightCm: 17.5, priceUnit: 120, baseCost: 103.95, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_45', code: 'P_PI_17_45', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*45', widthCm: 45, heightCm: 17.5, priceUnit: 120, baseCost: 110.25, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_50', code: 'P_PI_17_50', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*50', widthCm: 50, heightCm: 17.5, priceUnit: 130, baseCost: 115.5, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_60', code: 'P_PI_17_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*60', widthCm: 60, heightCm: 17.5, priceUnit: 130, baseCost: 120.75, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_70', code: 'P_PI_17_70', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*70', widthCm: 70, heightCm: 17.5, priceUnit: 135, baseCost: 127.05, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_80', code: 'P_PI_17_80', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*80', widthCm: 80, heightCm: 17.5, priceUnit: 140, baseCost: 132.83, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_17_90', code: 'P_PI_17_90', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 17.5*90', widthCm: 90, heightCm: 17.5, priceUnit: 145, baseCost: 136.5, recommendedHinges: 0, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_30_200', code: 'P_PI_30_200', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 30*200', widthCm: 30, heightCm: 200, priceUnit: 450, baseCost: 427.35, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_30_220', code: 'P_PI_30_220', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 30*220', widthCm: 30, heightCm: 220, priceUnit: 450, baseCost: 467.25, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_35_50', code: 'P_PI_35_50', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 35*50', widthCm: 50, heightCm: 35, priceUnit: 140, baseCost: 138.6, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_35_60', code: 'P_PI_35_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 35*60', widthCm: 60, heightCm: 35, priceUnit: 200, baseCost: 184.8, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_35_70', code: 'P_PI_35_70', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 35*70', widthCm: 70, heightCm: 35, priceUnit: 160, baseCost: 155.4, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_35_80', code: 'P_PI_35_80', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 35*80', widthCm: 80, heightCm: 35, priceUnit: 250, baseCost: 207.9, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_35_90', code: 'P_PI_35_90', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 35*90', widthCm: 90, heightCm: 35, priceUnit: 230, baseCost: 219.45, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_40_100', code: 'P_PI_40_100', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 40*100', widthCm: 40, heightCm: 100, priceUnit: 330, baseCost: 294, recommendedHinges: 3, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_40_200', code: 'P_PI_40_200', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 40*200', widthCm: 40, heightCm: 200, priceUnit: 600, baseCost: 559.65, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_40_220', code: 'P_PI_40_220', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 40*220', widthCm: 40, heightCm: 220, priceUnit: 650, baseCost: 502.95, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_40_60', code: 'P_PI_40_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 40*60', widthCm: 40, heightCm: 60, priceUnit: 200, baseCost: 191.1, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_40_70', code: 'P_PI_40_70', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 40*70', widthCm: 40, heightCm: 70, priceUnit: 230, baseCost: 196.35, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_50_200', code: 'P_PI_50_200', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 50*200', widthCm: 50, heightCm: 200, priceUnit: 700, baseCost: 687.75, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_50_220', code: 'P_PI_50_220', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 50*220', widthCm: 50, heightCm: 220, priceUnit: 580, baseCost: 572.25, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_60_100', code: 'P_PI_60_100', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 60*100', widthCm: 60, heightCm: 100, priceUnit: 395, baseCost: 393.75, recommendedHinges: 3, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_60_130', code: 'P_PI_60_130', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 60*130', widthCm: 60, heightCm: 130, priceUnit: 600, baseCost: 548.1, recommendedHinges: 3, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_60_200', code: 'P_PI_60_200', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 60*200', widthCm: 60, heightCm: 200, priceUnit: 820, baseCost: 820.05, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_60_220', code: 'P_PI_60_220', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 60*220', widthCm: 60, heightCm: 220, priceUnit: 870, baseCost: 866.25, recommendedHinges: 4, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_60_60', code: 'P_PI_60_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 60*60', widthCm: 60, heightCm: 60, priceUnit: 220, baseCost: 213.15, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_20', code: 'P_PI_70_20', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*20', widthCm: 20, heightCm: 70, priceUnit: 170, baseCost: 138.6, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_30', code: 'P_PI_70_30', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*30', widthCm: 30, heightCm: 70, priceUnit: 170, baseCost: 161.7, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_35', code: 'P_PI_70_35', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*35', widthCm: 35, heightCm: 70, priceUnit: 180, baseCost: 178.5, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_40', code: 'P_PI_70_40', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*40', widthCm: 40, heightCm: 70, priceUnit: 190, baseCost: 184.8, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_45', code: 'P_PI_70_45', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*45', widthCm: 45, heightCm: 70, priceUnit: 195, baseCost: 191.1, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_50', code: 'P_PI_70_50', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*50', widthCm: 50, heightCm: 70, priceUnit: 220, baseCost: 201.6, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_60', code: 'P_PI_70_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*60', widthCm: 60, heightCm: 70, priceUnit: 270, baseCost: 264.6, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_70_70', code: 'P_PI_70_70', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 70*70', widthCm: 70, heightCm: 70, priceUnit: 380, baseCost: 367.5, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_30', code: 'P_PI_90_30', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*30', widthCm: 30, heightCm: 90, priceUnit: 220, baseCost: 202.65, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_35', code: 'P_PI_90_35', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*35', widthCm: 35, heightCm: 90, priceUnit: 220, baseCost: 207.9, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_40', code: 'P_PI_90_40', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*40', widthCm: 40, heightCm: 90, priceUnit: 250, baseCost: 214.2, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_45', code: 'P_PI_90_45', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*45', widthCm: 45, heightCm: 90, priceUnit: 230, baseCost: 219.45, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_50', code: 'P_PI_90_50', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*50', widthCm: 50, heightCm: 90, priceUnit: 230, baseCost: 225.75, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_60', code: 'P_PI_90_60', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*60', widthCm: 60, heightCm: 90, priceUnit: 230, baseCost: 231, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
    { id: 'sgl_p_pi_90_70', code: 'P_PI_90_70', label: 'PORTE POIGNEE INTEGREE EP 19 CMC 90*70', widthCm: 70, heightCm: 90, priceUnit: 450, baseCost: 430.5, recommendedHinges: 2, imageUrl: SAMPLE_PRODUCT_IMAGES.facade },
  ],
  marbles: [
    {
      id: 'mrb_quartz_blanc',
      label: 'Quartz Blanc Zeuss / Silestone',
      origin: 'Quartz reconstitué 20mm',
      pricePerM2: 1850,
      priceChantMl: 180,
      pricePlintheMl: 140,
      priceDecoupeEvier: 350,
      priceDecoupePlaque: 250,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleSlabs,
    },
    {
      id: 'mrb_quartz_calacatta',
      label: 'Quartz Calacatta Veinage Doré',
      origin: 'Quartz premium 20mm',
      pricePerM2: 2450,
      priceChantMl: 220,
      pricePlintheMl: 170,
      priceDecoupeEvier: 400,
      priceDecoupePlaque: 280,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleDetail,
    },
    {
      id: 'mrb_granit_noir',
      label: 'Granit Noir Zimbabwé (Poli / Flammé)',
      origin: 'Pierre naturelle 20mm',
      pricePerM2: 1600,
      priceChantMl: 160,
      pricePlintheMl: 130,
      priceDecoupeEvier: 320,
      priceDecoupePlaque: 240,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleSlabs,
    },
    {
      id: 'mrb_granit_galaxy',
      label: 'Granit Star Galaxy',
      origin: 'Pierre naturelle 20mm',
      pricePerM2: 1950,
      priceChantMl: 180,
      pricePlintheMl: 145,
      priceDecoupeEvier: 350,
      priceDecoupePlaque: 250,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleSlabs,
    },
    {
      id: 'mrb_perlatino',
      label: 'Marbre Perlatino / Crème Marfil',
      origin: 'Marbre classique 20mm',
      pricePerM2: 1250,
      priceChantMl: 140,
      pricePlintheMl: 110,
      priceDecoupeEvier: 280,
      priceDecoupePlaque: 200,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleDetail,
    },
    {
      id: 'mrb_dekton',
      label: 'Céramique / Dekton Grand Format',
      origin: 'Ultra-compact 12/20mm',
      pricePerM2: 2800,
      priceChantMl: 260,
      pricePlintheMl: 190,
      priceDecoupeEvier: 480,
      priceDecoupePlaque: 350,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleDetail,
    },
  ],
  hinges: [
    {
      id: 'hng_samble',
      type: 'samble',
      label: 'Charnière Samble (Droite)',
      detail: 'Recouvrement total sur chant du caisson · Amortisseur intégré',
      priceUnit: 35,
      imageUrl: SAMPLE_PRODUCT_IMAGES.hinges,
    },
    {
      id: 'hng_demi_coude',
      type: 'demi_coude',
      label: 'Charnière Demi-Coudée',
      detail: 'Semi-applique pour deux portes sur montant mitoyen',
      priceUnit: 38,
      imageUrl: SAMPLE_PRODUCT_IMAGES.hinges,
    },
    {
      id: 'hng_coude',
      type: 'coude',
      label: 'Charnière Coudée (Encastrée)',
      detail: 'Porte rentrée affleurante à l’intérieur du caisson',
      priceUnit: 42,
      imageUrl: SAMPLE_PRODUCT_IMAGES.hinges,
    },
    {
      id: 'hng_verin',
      type: 'verin',
      label: 'Compas / Vérin abattant hydraulique',
      detail: 'Pour caissons hauts à ouverture relevable',
      priceUnit: 145,
      imageUrl: SAMPLE_PRODUCT_IMAGES.hinges,
    },
    {
      id: 'hng_coulisse',
      type: 'coulisse',
      label: 'Paire de coulisses télescopiques Soft-Close',
      detail: 'Sortie totale avec frein amortisseur (450/500mm)',
      priceUnit: 185,
      imageUrl: SAMPLE_PRODUCT_IMAGES.hinges,
    },
  ],
  blauerAccessories: [
    // Page 1 — Dressing (BL-1 à BL-9)
    {
      id: 'bl_1',
      code: 'BL-1',
      label: 'PORTE PANTALONS V',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 500MM',
      priceUnit: 450,
      imageUrl: '/src/assets/images/blauer/bl-01.jpg',
    },
    {
      id: 'bl_2',
      code: 'BL-2',
      label: 'PORTE PANTALONS DOUBLE',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 700MM',
      priceUnit: 500,
      imageUrl: '/src/assets/images/blauer/bl-02.jpg',
    },
    {
      id: 'bl_3',
      code: 'BL-3',
      label: 'PORTE VETEMENTS',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 500MM',
      priceUnit: 300,
      imageUrl: '/src/assets/images/blauer/bl-03.jpg',
    },
    {
      id: 'bl_4',
      code: 'BL-4',
      label: 'PENDERIE',
      category: 'Dressing',
      unit: 'Ensemble',
      dimension: '550-700 / 650-900 / 850-1250MM',
      priceUnit: 400,
      imageUrl: '/src/assets/images/blauer/bl-04.jpg',
    },
    {
      id: 'bl_5',
      code: 'BL-5',
      label: 'PORTE CHAUSSURE 6P',
      category: 'Dressing',
      unit: 'Ensemble',
      dimension: '≥ 800MM',
      priceUnit: 1900,
      imageUrl: '/src/assets/images/blauer/bl-05.jpg',
    },
    {
      id: 'bl_6',
      code: 'BL-6',
      label: 'PORTE PANTALON LATERAL',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 800MM',
      priceUnit: 400,
      imageUrl: '/src/assets/images/blauer/bl-06.jpg',
    },
    {
      id: 'bl_7',
      code: 'BL-7',
      label: 'PANIER VERRE',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 950,
      imageUrl: '/src/assets/images/blauer/bl-07.jpg',
    },
    {
      id: 'bl_8',
      code: 'BL-8',
      label: 'PANIER ROTIN',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 850,
      imageUrl: '/src/assets/images/blauer/bl-08.jpg',
    },
    {
      id: 'bl_9',
      code: 'BL-9',
      label: 'PORTE BIJOUX',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 850,
      imageUrl: '/src/assets/images/blauer/bl-09.jpg',
    },
    // Page 2 — Dressing (BL-10 à BL-18)
    {
      id: 'bl_10',
      code: 'BL-10',
      label: 'PANIER CUIR',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 950,
      imageUrl: '/src/assets/images/blauer/bl-10.jpg',
    },
    {
      id: 'bl_11',
      code: 'BL-11',
      label: 'PANIER METAL',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 750,
      imageUrl: '/src/assets/images/blauer/bl-11.jpg',
    },
    {
      id: 'bl_12',
      code: 'BL-12',
      label: 'PANIER CHAUSSURE',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 750,
      imageUrl: '/src/assets/images/blauer/bl-12.jpg',
    },
    {
      id: 'bl_13',
      code: 'BL-13',
      label: 'PORTE PANTALON-BIJOUX',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 750,
      imageUrl: '/src/assets/images/blauer/bl-13.jpg',
    },
    {
      id: 'bl_14',
      code: 'BL-14',
      label: 'PORTE BIJOUX',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 900,
      imageUrl: '/src/assets/images/blauer/bl-14.jpg',
    },
    {
      id: 'bl_15',
      code: 'BL-15',
      label: 'COFFRE FORT EMPREINTE',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '500MM / 600MM',
      priceUnit: 2050,
      variants: [
        { dimension: '500MM', priceUnit: 2050 },
        { dimension: '600MM', priceUnit: 2350 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-15.jpg',
    },
    {
      id: 'bl_16',
      code: 'BL-16',
      label: 'COFFRE FORT',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '500MM / 600MM',
      priceUnit: 1550,
      variants: [
        { dimension: '500MM', priceUnit: 1550 },
        { dimension: '600MM', priceUnit: 1750 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-16.jpg',
    },
    {
      id: 'bl_17',
      code: 'BL-17',
      label: 'PLANCHE A REPASSER',
      category: 'Dressing',
      unit: 'Unité',
      dimension: 'Standard',
      priceUnit: 690,
      imageUrl: '/src/assets/images/blauer/bl-17.jpg',
    },
    {
      id: 'bl_18',
      code: 'BL-18',
      label: 'MIROIR ROTATIF',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '1000*350 / 1200*350MM',
      priceUnit: 440,
      variants: [
        { dimension: '1000*350MM', priceUnit: 440 },
        { dimension: '1200*350MM', priceUnit: 490 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-18.jpg',
    },
    // Page 3 — Dressing (BL-19 à BL-24) & Cuisine/Quincaillerie (BL-25 à BL-27)
    {
      id: 'bl_19',
      code: 'BL-19',
      label: 'PORTE BIJOUX CUIR',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '800MM / 900MM',
      priceUnit: 950,
      imageUrl: '/src/assets/images/blauer/bl-19.jpg',
    },
    {
      id: 'bl_20',
      code: 'BL-20',
      label: 'PORTE VETEMENT COIN',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 500MM',
      priceUnit: 450,
      imageUrl: '/src/assets/images/blauer/bl-20.jpg',
    },
    {
      id: 'bl_21',
      code: 'BL-21',
      label: 'PORTE PANTALON COIN',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 500MM',
      priceUnit: 450,
      imageUrl: '/src/assets/images/blauer/bl-21.jpg',
    },
    {
      id: 'bl_22',
      code: 'BL-22',
      label: 'BOITE BIJOUX',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '≥ 500MM',
      priceUnit: 700,
      imageUrl: '/src/assets/images/blauer/bl-22.jpg',
    },
    {
      id: 'bl_23',
      code: 'BL-23',
      label: 'COLONNE COIN 3 PLATEAUX',
      category: 'Dressing',
      unit: 'Ensemble',
      dimension: 'Standard',
      priceUnit: 1800,
      imageUrl: '/src/assets/images/blauer/bl-23.jpg',
    },
    {
      id: 'bl_24',
      code: 'BL-24',
      label: 'PANIER LINGE',
      category: 'Dressing',
      unit: 'Unité',
      dimension: '38*52*60',
      priceUnit: 900,
      imageUrl: '/src/assets/images/blauer/bl-24.jpg',
    },
    {
      id: 'bl_25',
      code: 'BL-25',
      label: 'TANDEMBOX GRIS ANTHRACITE',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '300/350/400/450/500/550',
      priceUnit: 130,
      imageUrl: '/src/assets/images/blauer/bl-25.jpg',
    },
    {
      id: 'bl_26',
      code: 'BL-26',
      label: 'SLIMBOX GRIS ANTHRACITE',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '84MM / 165MM',
      priceUnit: 160,
      variants: [
        { dimension: '84MM', priceUnit: 160 },
        { dimension: '165MM', priceUnit: 230 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-26.jpg',
    },
    {
      id: 'bl_27',
      code: 'BL-27',
      label: 'CHARNIERE 3D',
      category: 'Cuisine',
      unit: 'Pièce',
      dimension: 'Invisible',
      priceUnit: 8,
      imageUrl: '/src/assets/images/blauer/bl-27.jpg',
    },
    // Page 4 — Cuisine (BL-28 à BL-35)
    {
      id: 'bl_28',
      code: 'BL-28',
      label: 'RANGE COUVERT BLAUER ABS',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '350*490 à 850*490MM',
      priceUnit: 65,
      variants: [
        { dimension: '350*490MM', priceUnit: 65 },
        { dimension: '400*490MM', priceUnit: 70 },
        { dimension: '450*490MM', priceUnit: 80 },
        { dimension: '550*490MM', priceUnit: 90 },
        { dimension: '650*490MM', priceUnit: 110 },
        { dimension: '750*490MM', priceUnit: 120 },
        { dimension: '850*490MM', priceUnit: 130 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-28.jpg',
    },
    {
      id: 'bl_29',
      code: 'BL-29',
      label: 'POUBELLE DOUBLE',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '335*480*320/420/520MM',
      priceUnit: 500,
      variants: [
        { dimension: '335*480*320MM', priceUnit: 500 },
        { dimension: '335*480*420MM', priceUnit: 600 },
        { dimension: '335*480*520MM', priceUnit: 750 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-29.jpg',
    },
    {
      id: 'bl_30',
      code: 'BL-30',
      label: 'ELEVATEUR CUISINE',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '600 / 700 / 800 / 900MM',
      priceUnit: 1300,
      variants: [
        { dimension: '600MM', priceUnit: 1300 },
        { dimension: '700MM', priceUnit: 1400 },
        { dimension: '800MM', priceUnit: 1500 },
        { dimension: '900MM', priceUnit: 1600 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-30.jpg',
    },
    {
      id: 'bl_31',
      code: 'BL-31',
      label: 'PORTE BOUTEILLE PLATEAU',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '150 / 200 / 300 / 350 / 400MM',
      priceUnit: 500,
      variants: [
        { dimension: '150MM', priceUnit: 500 },
        { dimension: '200MM', priceUnit: 600 },
        { dimension: '300MM', priceUnit: 650 },
        { dimension: '350MM', priceUnit: 675 },
        { dimension: '400MM', priceUnit: 700 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-31.jpg',
    },
    {
      id: 'bl_32',
      code: 'BL-32',
      label: 'COIN MAGIQUE',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '900MM',
      priceUnit: 1900,
      imageUrl: '/src/assets/images/blauer/bl-32.jpg',
    },
    {
      id: 'bl_33',
      code: 'BL-33',
      label: 'COIN DAUPHIN',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '900MM',
      priceUnit: 1400,
      imageUrl: '/src/assets/images/blauer/bl-33.jpg',
    },
    {
      id: 'bl_34',
      code: 'BL-34',
      label: 'COLONNE CUISINE',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '200 / 300 / 400MM',
      priceUnit: 2100,
      variants: [
        { dimension: '200MM', priceUnit: 2100 },
        { dimension: '300MM', priceUnit: 2200 },
        { dimension: '400MM', priceUnit: 2700 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-34.jpg',
    },
    {
      id: 'bl_35',
      code: 'BL-35',
      label: 'TOURNIQUET',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '710MM',
      priceUnit: 650,
      imageUrl: '/src/assets/images/blauer/bl-35.jpg',
    },
    // Page 5 — Cuisine (BL-36 à BL-43)
    {
      id: 'bl_36',
      code: 'BL-36',
      label: 'PORTE BOUTEILLE TIGE',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '150 / 200 / 300 / 400 / 500MM',
      priceUnit: 350,
      variants: [
        { dimension: '150MM', priceUnit: 350 },
        { dimension: '200MM', priceUnit: 370 },
        { dimension: '300MM', priceUnit: 400 },
        { dimension: '400MM', priceUnit: 480 },
        { dimension: '500MM', priceUnit: 600 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-36.jpg',
    },
    {
      id: 'bl_37',
      code: 'BL-37',
      label: 'PANIER TIGE',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '600MM / 900MM',
      priceUnit: 450,
      variants: [
        { dimension: '600MM', priceUnit: 450 },
        { dimension: '900MM', priceUnit: 500 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-37.jpg',
    },
    {
      id: 'bl_38',
      code: 'BL-38',
      label: 'PANIER PLATEAU',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '400 / 500 / 600 / 800 / 900MM',
      priceUnit: 480,
      variants: [
        { dimension: '400MM', priceUnit: 480 },
        { dimension: '500MM', priceUnit: 500 },
        { dimension: '600MM', priceUnit: 550 },
        { dimension: '800MM', priceUnit: 650 },
        { dimension: '900MM', priceUnit: 750 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-38.jpg',
    },
    {
      id: 'bl_39',
      code: 'BL-39',
      label: 'PANIER VERRE',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '400 / 500 / 600MM',
      priceUnit: 450,
      variants: [
        { dimension: '400MM', priceUnit: 450 },
        { dimension: '500MM', priceUnit: 500 },
        { dimension: '600MM', priceUnit: 550 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-39.jpg',
    },
    {
      id: 'bl_40',
      code: 'BL-40',
      label: 'SOUS EVIER',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '900MM / 1000MM',
      priceUnit: 700,
      variants: [
        { dimension: '900MM', priceUnit: 700 },
        { dimension: '1000MM', priceUnit: 750 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-40.jpg',
    },
    {
      id: 'bl_41',
      code: 'BL-41',
      label: 'COLONNE RANGEMENT',
      category: 'Cuisine',
      unit: 'Ensemble',
      dimension: '450MM / 900MM',
      priceUnit: 2600,
      variants: [
        { dimension: '450MM', priceUnit: 2600 },
        { dimension: '900MM', priceUnit: 2800 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-41.jpg',
    },
    {
      id: 'bl_42',
      code: 'BL-42',
      label: 'RANGE ASSIETTE',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '600MM / 900MM',
      priceUnit: 110,
      variants: [
        { dimension: '600MM', priceUnit: 110 },
        { dimension: '900MM', priceUnit: 160 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-42.jpg',
    },
    {
      id: 'bl_43',
      code: 'BL-43',
      label: 'RANGE EPICE',
      category: 'Cuisine',
      unit: 'Unité',
      dimension: '400 / 500 / 600MM',
      priceUnit: 85,
      variants: [
        { dimension: '400MM', priceUnit: 85 },
        { dimension: '500MM', priceUnit: 95 },
        { dimension: '600MM', priceUnit: 110 },
      ],
      imageUrl: '/src/assets/images/blauer/bl-43.jpg',
    },
    // Éclairage & Profilés complémentaires
    {
      id: 'bl_kit_led',
      code: 'BL-LED3',
      label: 'Kit profilé LED encastré + transfo & détecteur BLAUER',
      category: 'Éclairage & Profilés',
      unit: 'Mètre linéaire',
      dimension: 'Sur mesure',
      priceUnit: 190,
      imageUrl: SAMPLE_PRODUCT_IMAGES.dressing,
    },
    {
      id: 'bl_gola_profil',
      code: 'BL-GOLA',
      label: 'Profilé poignée Gola Aluminium Noir/Champagne',
      category: 'Éclairage & Profilés',
      unit: 'Barre 3m',
      dimension: '3000MM',
      priceUnit: 260,
      imageUrl: SAMPLE_PRODUCT_IMAGES.marbleDetail,
    },
  ],
  defaultSettings: {
    installationMode: 'forfait',
    installationValue: 2500,
    transportCasablanca: 600,
    marginPercent: 28,
    applyMarginOnInstallation: false,
    tvaPercent: 0,
    marbleWastePercent: 10,
    caissonPriceBasis: 'ttc',
  },
};

const LEGACY_CAISSON_PLACEHOLDER_IDS = new Set([
  'pre_bas_std',
  'pre_bas_evier',
  'pre_bas_casserolier',
  'pre_bas_four',
  'pre_bas_angle',
  'pre_haut_std',
  'pre_haut_grand',
  'pre_haut_hotte',
  'pre_col_four',
  'pre_col_frigo',
]);

const LEGACY_BLAUER_PLACEHOLDER_IDS = new Set([
  'bl_egouttoir_80',
  'bl_egouttoir_90',
  'bl_epices_20',
  'bl_epices_30',
  'bl_angle_magique',
  'bl_colonne_garde',
  'bl_poubelle_tri',
  'bl_range_couverts',
  'bl_porte_pantalons',
  'bl_elevateur_penderie',
  'bl_porte_cravates',
]);

export function replaceLegacyBrandText(text: string): string {
  return text
    .replace(/\(\s*Fancy\s+Wood\s*\)/gi, '(SK KOUZINA)')
    .replace(/Fancy\s+Wood/gi, 'SK KOUZINA');
}

export function mergeDefaultTariffImages(saved: TariffCatalog): TariffCatalog {
  const mergeList = <T extends { id: string; imageUrl?: string }>(
    list: T[],
    defaults: T[]
  ): T[] =>
    list.map((item) => {
      if (item.imageUrl) return item;
      const def = defaults.find((d) => d.id === item.id);
      return def?.imageUrl ? { ...item, imageUrl: def.imageUrl } : item;
    });

  // Materials: ensure core & configurator finish materials exist without overwriting edited prices
  const savedMaterials = (saved.materials ?? []).map((m) => ({
    ...m,
    label: replaceLegacyBrandText(m.label),
    description: m.description ? replaceLegacyBrandText(m.description) : m.description,
  }));
  const existingIds = new Set(savedMaterials.map((m) => m.id));
  const missingDefaults = DEFAULT_TARIFFS.materials.filter(
    (m) => !existingIds.has(m.id)
  );
  const combinedMaterials = [...savedMaterials, ...missingDefaults];
  const mergedMaterials = mergeList(combinedMaterials, DEFAULT_TARIFFS.materials);

  // Caissons: upgrade legacy mock presets to the 51 official SK KOUZINA presets
  const savedCaissons = saved.caissonPresets ?? [];
  const hasCatalogPresets = savedCaissons.some((p) => p.id.startsWith('fw_'));
  let mergedCaissons: TariffCatalog['caissonPresets'];
  if (!hasCatalogPresets) {
    const customOrDressing = savedCaissons.filter(
      (p) =>
        !LEGACY_CAISSON_PLACEHOLDER_IDS.has(p.id) &&
        p.id !== 'pre_dress_penderie' &&
        p.id !== 'pre_dress_etageres'
    );
    const savedDressPenderie = savedCaissons.find((p) => p.id === 'pre_dress_penderie');
    const savedDressEtageres = savedCaissons.find((p) => p.id === 'pre_dress_etageres');
    mergedCaissons = [
      ...DEFAULT_TARIFFS.caissonPresets.map((def) => {
        if (def.id === 'pre_dress_penderie' && savedDressPenderie) {
          return { ...def, ...savedDressPenderie, imageUrl: savedDressPenderie.imageUrl ?? def.imageUrl };
        }
        if (def.id === 'pre_dress_etageres' && savedDressEtageres) {
          return { ...def, ...savedDressEtageres, imageUrl: savedDressEtageres.imageUrl ?? def.imageUrl };
        }
        return def;
      }),
      ...customOrDressing,
    ];
  } else {
    mergedCaissons = savedCaissons.map((item) => {
      const def = DEFAULT_TARIFFS.caissonPresets.find((d) => d.id === item.id);
      if (!def) return item;
      return {
        ...item,
        priceTtc: item.priceTtc ?? def.priceTtc,
        priceHt: item.priceHt ?? def.priceHt,
        imageUrl: item.imageUrl || def.imageUrl,
      };
    });
    for (const cornerDefId of ['fw_bas_coin_ferme', 'fw_haut_coin_ferme']) {
      if (!mergedCaissons.some((c) => c.id === cornerDefId)) {
        const cornerDef = DEFAULT_TARIFFS.caissonPresets.find((d) => d.id === cornerDefId);
        if (cornerDef) mergedCaissons.push(cornerDef);
      }
    }
  }

  // BLAUER: upgrade legacy mock BLAUER entries to the full 43-item official PDF catalog
  const savedBlauer = saved.blauerAccessories ?? [];
  const hasOfficialPdfItems = savedBlauer.some((b) => b.id === 'bl_1' || b.id === 'bl_28');

  let mergedBlauer: TariffCatalog['blauerAccessories'];
  if (!hasOfficialPdfItems) {
    const customOrExtra = savedBlauer.filter(
      (b) =>
        !LEGACY_BLAUER_PLACEHOLDER_IDS.has(b.id) &&
        b.id !== 'bl_kit_led' &&
        b.id !== 'bl_gola_profil'
    );
    const savedLed = savedBlauer.find((b) => b.id === 'bl_kit_led');
    const savedGola = savedBlauer.find((b) => b.id === 'bl_gola_profil');
    mergedBlauer = [
      ...DEFAULT_TARIFFS.blauerAccessories.map((def) => {
        if (def.id === 'bl_kit_led' && savedLed) return { ...def, ...savedLed, imageUrl: savedLed.imageUrl ?? def.imageUrl };
        if (def.id === 'bl_gola_profil' && savedGola) return { ...def, ...savedGola, imageUrl: savedGola.imageUrl ?? def.imageUrl };
        return def;
      }),
      ...customOrExtra,
    ];
  } else {
    mergedBlauer = savedBlauer.map((item) => {
      const def = DEFAULT_TARIFFS.blauerAccessories.find((d) => d.id === item.id);
      if (!def) return item;
      return {
        ...item,
        dimension: item.dimension ?? def.dimension,
        variants: item.variants ?? def.variants,
        imageUrl: item.imageUrl || def.imageUrl,
      };
    });
  }

  const defaultDoorPresets = DEFAULT_TARIFFS.doorPresets ?? [];
  const savedDoorPresets = saved.doorPresets ?? [];
  const mergedDoorPresets =
    savedDoorPresets.length === 0
      ? defaultDoorPresets
      : savedDoorPresets.map((item) => {
          const def = defaultDoorPresets.find((d) => d.id === item.id);
          if (!def) return item;
          return {
            ...item,
            baseCost: item.baseCost ?? def.baseCost,
            imageUrl: item.imageUrl || def.imageUrl,
          };
        });

  return {
    ...saved,
    materials: mergedMaterials,
    caissonPresets: mergedCaissons,
    doorPresets: mergedDoorPresets,
    marbles: mergeList(saved.marbles ?? [], DEFAULT_TARIFFS.marbles),
    hinges: mergeList(saved.hinges ?? [], DEFAULT_TARIFFS.hinges),
    blauerAccessories: mergedBlauer,
    defaultSettings: {
      ...DEFAULT_TARIFFS.defaultSettings,
      ...saved.defaultSettings,
    },
  };
}

const LEGACY_DEVIS_CAISSON_MAP: Record<string, string> = {
  pre_bas_std: 'fw_bas_800',
  pre_bas_evier: 'fw_bas_900_evier',
  pre_bas_casserolier: 'fw_bas_800',
  pre_bas_four: 'fw_bas_600_four',
  pre_bas_angle: 'fw_bas_angle_l',
  pre_haut_std: 'fw_haut_700_800',
  pre_haut_grand: 'fw_haut_700_800',
  pre_haut_hotte: 'fw_haut_700_600',
  pre_col_four: 'fw_col_four_mo_2200',
  pre_col_frigo: 'fw_col_2200',
};

const LEGACY_DEVIS_BLAUER_MAP: Record<string, { accessoryId: string; dimension?: string }> = {
  bl_egouttoir_80: { accessoryId: 'bl_42', dimension: '600MM' },
  bl_egouttoir_90: { accessoryId: 'bl_42', dimension: '900MM' },
  bl_epices_20: { accessoryId: 'bl_31', dimension: '200MM' },
  bl_epices_30: { accessoryId: 'bl_31', dimension: '300MM' },
  bl_angle_magique: { accessoryId: 'bl_32', dimension: '900MM' },
  bl_colonne_garde: { accessoryId: 'bl_34', dimension: '400MM' },
  bl_poubelle_tri: { accessoryId: 'bl_29', dimension: '335*480*320MM' },
  bl_range_couverts: { accessoryId: 'bl_28', dimension: '750*490MM' },
  bl_porte_pantalons: { accessoryId: 'bl_1', dimension: '≥ 500MM' },
  bl_elevateur_penderie: { accessoryId: 'bl_4' },
  bl_porte_cravates: { accessoryId: 'bl_6', dimension: '≥ 800MM' },
};

export function migrateLegacyDevisBlauer(
  devis: DevisDocument,
  tariffs: TariffCatalog
): DevisDocument {
  let changed = false;

  const migratedCaissons = (devis.caissons ?? []).map((c) => {
    if (!c.presetId) return c;
    const mappedPresetId = LEGACY_DEVIS_CAISSON_MAP[c.presetId];
    if (!mappedPresetId) return c;
    const target = tariffs.caissonPresets.find((p) => p.id === mappedPresetId);
    if (!target) return c;
    changed = true;
    return {
      ...c,
      presetId: target.id,
      label: target.label,
      category: target.category,
      materialId: target.defaultMaterialId,
      widthCm: target.defaultWidthCm,
      heightCm: target.defaultHeightCm,
      depthCm: target.defaultDepthCm,
      pricingMode: target.pricingMode,
    };
  });

  const migratedBlauer = (devis.blauer ?? []).map((line) => {
    const mapped = LEGACY_DEVIS_BLAUER_MAP[line.accessoryId];
    if (!mapped) return line;
    const target = tariffs.blauerAccessories.find((a) => a.id === mapped.accessoryId);
    if (!target) return line;
    changed = true;
    return {
      ...line,
      accessoryId: target.id,
      code: target.code,
      label: mapped.dimension ? `${target.label} (${mapped.dimension})` : target.label,
      dimension: mapped.dimension ?? target.dimension,
      unit: target.unit,
    };
  });

  return changed ? { ...devis, caissons: migratedCaissons, blauer: migratedBlauer } : devis;
}

export function createEmptyContract(): ContractDetails {
  return {
    cinClient: '',
    cinArtisan: '',
    ice: '',
    forme: '',
    materiaux: '',
    materiauxEdited: false,
    delai: '',
    lieu: '',
    dismantleOldKitchen: false,
  };
}

export function createDefaultDebitageState(): DebitageState {
  return {
    workType: 'cuisine',
    customized: false,
    pieces: [],
    settings: {
      sheetLengthMm: 2800,
      sheetWidthMm: 1220,
      wastePercent: 10,
      panelThicknessMm: 18,
      panelPriceMad: 0,
      chantPricePerMlMad: 0,
    },
    caissonOverrides: {},
    doorOverrides: {},
  };
}

export function createDefaultProfitability(): WorkshopProfitability {
  return {
    woodAndChantCostOverride: null,
    marbleCostMad: 0,
    blauerCostMad: 0,
    laborCostMad: 0,
    transportMiscCostMad: 0,
    notes: '',
  };
}

export function createDefaultPayments(): ProjectPayments {
  return {
    tranches: [
      { id: 'commande', percent: 50, paidAmount: 0, date: '', method: 'Espèces', note: '' },
      { id: 'livraison', percent: 30, paidAmount: 0, date: '', method: 'Espèces', note: '' },
      { id: 'pose', percent: 20, paidAmount: 0, date: '', method: 'Espèces', note: '' },
    ],
  };
}

export function createSampleDevis(tariffs: TariffCatalog = DEFAULT_TARIFFS): DevisDocument {
  const today = new Date().toISOString().slice(0, 10);
  const seq = String(Math.floor(100 + Math.random() * 899));
  return {
    id: `devis_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    status: 'en_attente',
    client: {
      name: 'M. Karim Bennani',
      phone: '06 61 45 82 10',
      address: 'Résidence Al Manar, Ain Chock, Casablanca',
      projectType: 'Cuisine sur mesure',
      reference: `DEV-${new Date().getFullYear()}-${seq}`,
      date: today,
      validityDays: 15,
      paymentTerms: '50% à la commande · 30% à la livraison · 20% à la fin de pose',
      deliveryDelay: '20 à 25 jours ouvrables après validation des mesures',
      clientNotes: 'Cuisine en L avec îlot central, caissons Latté Mélaminé Blanc SK KOUZINA, façades laqué mat et quartz blanc.',
    },
    caissons: [
      {
        id: 'c_1',
        presetId: 'fw_bas_800',
        label: 'CAISSON BAS 700*800*580 LATTE BLANC',
        category: 'caissons_bas',
        materialId: 'mat_latte_blanc',
        widthCm: 80,
        heightCm: 70,
        depthCm: 58,
        quantity: 3,
        pricingMode: 'unite',
        unitPriceOverride: null,
      },
      {
        id: 'c_2',
        presetId: 'fw_bas_900_evier',
        label: 'CAISSON BAS 700*900*580 LATTE BLANC EVIER',
        category: 'caissons_bas',
        materialId: 'mat_latte_blanc',
        widthCm: 90,
        heightCm: 70,
        depthCm: 58,
        quantity: 1,
        pricingMode: 'unite',
        unitPriceOverride: null,
      },
      {
        id: 'c_3',
        presetId: 'fw_bas_600_four',
        label: 'CAISSON BAS 700*600*580 LATTE BLANC FOUR',
        category: 'caissons_bas',
        materialId: 'mat_latte_blanc',
        widthCm: 60,
        heightCm: 70,
        depthCm: 58,
        quantity: 1,
        pricingMode: 'unite',
        unitPriceOverride: null,
      },
      {
        id: 'c_4',
        presetId: 'fw_haut_700_800',
        label: 'CAISSON HAUT 700*800*330 LATTE BLANC',
        category: 'caissons_hauts',
        materialId: 'mat_latte_blanc',
        widthCm: 80,
        heightCm: 70,
        depthCm: 33,
        quantity: 3,
        pricingMode: 'unite',
        unitPriceOverride: null,
      },
      {
        id: 'c_5',
        presetId: 'fw_col_four_mo_2200',
        label: 'CAISSON COLONNE FOUR MICRO ONDE 2200*600*580 LATTE BLANC',
        category: 'colonnes',
        materialId: 'mat_latte_blanc',
        widthCm: 60,
        heightCm: 220,
        depthCm: 58,
        quantity: 1,
        pricingMode: 'unite',
        unitPriceOverride: null,
      },
    ],
    marble: {
      enabled: true,
      marbleId: 'mrb_quartz_blanc',
      wastePercent: tariffs.defaultSettings.marbleWastePercent,
      segments: [
        { id: 'ms_1', label: 'Plan de travail principal', lengthCm: 340, widthCm: 62, quantity: 1 },
        { id: 'ms_2', label: 'Retour en L (côté cuisson)', lengthCm: 185, widthCm: 62, quantity: 1 },
        { id: 'ms_3', label: 'Îlot central', lengthCm: 160, widthCm: 90, quantity: 1 },
      ],
      chantMl: 6.8,
      plintheMl: 5.2,
      decoupeEvierQty: 1,
      decoupePlaqueQty: 1,
      customPricePerM2Override: null,
    },
    doors: [
      {
        id: 'd_1',
        label: 'Façades caissons bas (laqué mat)',
        materialId: 'mat_mdf_laque_mat',
        widthCm: 40,
        heightCm: 72,
        quantity: 8,
        hingeType: 'samble',
        hingesPerDoor: 2,
        unitPriceM2Override: null,
      },
      {
        id: 'd_2',
        label: 'Façades caissons hauts mitoyennes',
        materialId: 'mat_mdf_laque_mat',
        widthCm: 40,
        heightCm: 70,
        quantity: 6,
        hingeType: 'demi_coude',
        hingesPerDoor: 2,
        unitPriceM2Override: null,
      },
      {
        id: 'd_3',
        label: 'Portes colonne encastrées',
        materialId: 'mat_mdf_laque_mat',
        widthCm: 60,
        heightCm: 110,
        quantity: 2,
        hingeType: 'coude',
        hingesPerDoor: 3,
        unitPriceM2Override: null,
      },
    ],
    hingeExtras: {
      sambleExtraQty: 0,
      demiCoudeExtraQty: 0,
      coudeExtraQty: 0,
      verinQty: 2,
      coulisseQty: 6,
    },
    blauer: [
      {
        id: 'b_1',
        accessoryId: 'bl_31',
        code: 'BL-31',
        label: 'PORTE BOUTEILLE PLATEAU (200MM)',
        unit: 'Ensemble',
        dimension: '200MM',
        quantity: 1,
        unitPriceOverride: null,
      },
      {
        id: 'b_2',
        accessoryId: 'bl_29',
        code: 'BL-29',
        label: 'POUBELLE DOUBLE (335*480*320MM)',
        unit: 'Unité',
        dimension: '335*480*320MM',
        quantity: 1,
        unitPriceOverride: null,
      },
      {
        id: 'b_3',
        accessoryId: 'bl_28',
        code: 'BL-28',
        label: 'RANGE COUVERT BLAUER ABS (750*490MM)',
        unit: 'Unité',
        dimension: '750*490MM',
        quantity: 1,
        unitPriceOverride: null,
      },
      {
        id: 'b_4',
        accessoryId: 'bl_42',
        code: 'BL-42',
        label: 'RANGE ASSIETTE (600MM)',
        unit: 'Unité',
        dimension: '600MM',
        quantity: 1,
        unitPriceOverride: null,
      },
      {
        id: 'b_5',
        accessoryId: 'bl_kit_led',
        code: 'BL-LED3',
        label: 'Kit profilé LED encastré + transfo & détecteur BLAUER',
        unit: 'Mètre linéaire',
        quantity: 3,
        unitPriceOverride: null,
      },
    ],
    logistics: {
      installationMode: tariffs.defaultSettings.installationMode,
      installationValue: tariffs.defaultSettings.installationValue,
      transportFee: tariffs.defaultSettings.transportCasablanca,
      marginPercent: tariffs.defaultSettings.marginPercent,
      applyMarginOnInstallation: tariffs.defaultSettings.applyMarginOnInstallation,
      discountMode: 'pourcentage',
      discountValue: 0,
      discountLabel: 'Remise commerciale',
      tvaPercent: tariffs.defaultSettings.tvaPercent,
    },
    contract: createEmptyContract(),
    debitage: createDefaultDebitageState(),
    profitability: createDefaultProfitability(),
    payments: createDefaultPayments(),
    advancePaidMad: 0,
  };
}

export function createEmptyDevis(tariffs: TariffCatalog = DEFAULT_TARIFFS): DevisDocument {
  const today = new Date().toISOString().slice(0, 10);
  const seq = String(Math.floor(100 + Math.random() * 899));
  return {
    id: `devis_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    status: 'en_attente',
    client: {
      name: '',
      phone: '',
      address: 'Casablanca',
      projectType: 'Cuisine sur mesure',
      reference: `DEV-${new Date().getFullYear()}-${seq}`,
      date: today,
      validityDays: 15,
      paymentTerms: '50% à la commande · 30% à la livraison · 20% à la fin de pose',
      deliveryDelay: '20 à 25 jours ouvrables',
      clientNotes: '',
    },
    caissons: [],
    marble: {
      enabled: false,
      marbleId: tariffs.marbles[0]?.id ?? 'mrb_quartz_blanc',
      wastePercent: tariffs.defaultSettings.marbleWastePercent,
      segments: [
        { id: `ms_${Date.now()}`, label: 'Plan de travail principal', lengthCm: 280, widthCm: 62, quantity: 1 },
      ],
      chantMl: 2.8,
      plintheMl: 2.8,
      decoupeEvierQty: 1,
      decoupePlaqueQty: 1,
      customPricePerM2Override: null,
    },
    doors: [],
    hingeExtras: {
      sambleExtraQty: 0,
      demiCoudeExtraQty: 0,
      coudeExtraQty: 0,
      verinQty: 0,
      coulisseQty: 0,
    },
    blauer: [],
    logistics: {
      installationMode: tariffs.defaultSettings.installationMode,
      installationValue: tariffs.defaultSettings.installationValue,
      transportFee: tariffs.defaultSettings.transportCasablanca,
      marginPercent: tariffs.defaultSettings.marginPercent,
      applyMarginOnInstallation: tariffs.defaultSettings.applyMarginOnInstallation,
      discountMode: 'pourcentage',
      discountValue: 0,
      discountLabel: 'Remise commerciale',
      tvaPercent: tariffs.defaultSettings.tvaPercent,
    },
    contract: createEmptyContract(),
    debitage: createDefaultDebitageState(),
    profitability: createDefaultProfitability(),
    payments: createDefaultPayments(),
    advancePaidMad: 0,
  };
}

export function createBlankSubscriberTariffs(
  base: TariffCatalog = DEFAULT_TARIFFS
): TariffCatalog {
  return {
    ...base,
    workshopName: '',
    workshopSubtitle: '',
    workshopAddress: '',
    workshopPhone: '',
    workshopEmail: '',
    workshopIce: '',
    workshopLogoUrl: '',
    artisanFullName: '',
    workshopCity: '',
    subscriptionFormula: '200 DH/mois',
    contractConditions: '',
  };
}

export function createBlankSubscriberDevis(tariffs: TariffCatalog): DevisDocument {
  const empty = createEmptyDevis(tariffs);
  return {
    ...empty,
    client: {
      ...empty.client,
      name: '',
      phone: '',
      address: '',
      reference: empty.client.reference,
      paymentTerms: '50% تسبيق عند الطلب و50% عند التسليم',
      deliveryDelay: '',
      clientNotes: '',
    },
    contract: createEmptyContract(),
  };
}

