import * as THREE from 'three';
import { TariffMaterial } from '../types/devis';

export type FinishPresetId =
  | 'blanc_mat'
  | 'chene_naturel'
  | 'noyer_fonce'
  | 'gris_anthracite'
  | 'noir_mat'
  | 'cachemire'
  | 'verre_fume';

export interface FurnitureFinishPreset {
  id: FinishPresetId;
  labelFr: string;
  labelAr: string;
  hex: string;
  edgeHex: string;
  swatchStyle: string;
  isWood: boolean;
  woodKind?: 'oak' | 'walnut';
  isGlass: boolean;
  roughness: number;
  metalness: number;
  canonicalMaterialId: string;
}

export const FURNITURE_FINISH_PRESETS: FurnitureFinishPreset[] = [
  {
    id: 'blanc_mat',
    labelFr: 'Blanc Mat / Latté Blanc',
    labelAr: 'أبيض مطفي / لاتي',
    hex: '#F8FAFC',
    edgeHex: '#CBD5E1',
    swatchStyle: 'linear-gradient(135deg, #FFFFFF 0%, #F1F5F9 100%)',
    isWood: false,
    isGlass: false,
    roughness: 0.52,
    metalness: 0.02,
    canonicalMaterialId: 'mat_latte_blanc',
  },
  {
    id: 'chene_naturel',
    labelFr: 'Chêne Naturel',
    labelAr: 'الخشب البلوطي',
    hex: '#C69760',
    edgeHex: '#A87842',
    swatchStyle:
      'repeating-linear-gradient(90deg, #C99C64 0px, #BC8B52 6px, #CFA46E 11px, #B9874D 17px)',
    isWood: true,
    woodKind: 'oak',
    isGlass: false,
    roughness: 0.64,
    metalness: 0.02,
    canonicalMaterialId: 'mat_chene_naturel',
  },
  {
    id: 'noyer_fonce',
    labelFr: 'Noyer Foncé',
    labelAr: 'الجوز الداكن',
    hex: '#4A3222',
    edgeHex: '#332115',
    swatchStyle:
      'repeating-linear-gradient(90deg, #543927 0px, #3E281B 7px, #5C3F2C 13px, #372216 19px)',
    isWood: true,
    woodKind: 'walnut',
    isGlass: false,
    roughness: 0.58,
    metalness: 0.03,
    canonicalMaterialId: 'mat_noyer_fonce',
  },
  {
    id: 'gris_anthracite',
    labelFr: 'Gris Anthracite',
    labelAr: 'رمادي داكن',
    hex: '#334155',
    edgeHex: '#1E293B',
    swatchStyle: 'linear-gradient(135deg, #475569 0%, #334155 60%, #1E293B 100%)',
    isWood: false,
    isGlass: false,
    roughness: 0.48,
    metalness: 0.06,
    canonicalMaterialId: 'mat_gris_anthracite',
  },
  {
    id: 'noir_mat',
    labelFr: 'Noir Mat',
    labelAr: 'أسود مطفي',
    hex: '#18181B',
    edgeHex: '#09090B',
    swatchStyle: 'linear-gradient(135deg, #27272A 0%, #18181B 65%, #09090B 100%)',
    isWood: false,
    isGlass: false,
    roughness: 0.62,
    metalness: 0.04,
    canonicalMaterialId: 'mat_noir_mat',
  },
  {
    id: 'cachemire',
    labelFr: 'Cachemire',
    labelAr: 'بيج كشمير',
    hex: '#D6CCC2',
    edgeHex: '#B8ADA1',
    swatchStyle: 'linear-gradient(135deg, #E3DAD1 0%, #D6CCC2 65%, #C4B8AC 100%)',
    isWood: false,
    isGlass: false,
    roughness: 0.54,
    metalness: 0.02,
    canonicalMaterialId: 'mat_cachemire',
  },
  {
    id: 'verre_fume',
    labelFr: 'Vitrine Verre Fumé',
    labelAr: 'زجاج فيمي + إطار أسود',
    hex: '#1F242B',
    edgeHex: '#141311',
    swatchStyle:
      'linear-gradient(135deg, rgba(45,54,68,0.88) 0%, rgba(18,21,26,0.96) 50%, rgba(92,106,125,0.65) 100%)',
    isWood: false,
    isGlass: true,
    roughness: 0.08,
    metalness: 0.05,
    canonicalMaterialId: 'mat_alu_verre',
  },
];

export function getFinishPresetById(id: FinishPresetId): FurnitureFinishPreset {
  return (
    FURNITURE_FINISH_PRESETS.find((p) => p.id === id) ??
    FURNITURE_FINISH_PRESETS[0]
  );
}

export function resolveFinishFromMaterial(
  materialId: string,
  materials: TariffMaterial[]
): FurnitureFinishPreset {
  const direct = FURNITURE_FINISH_PRESETS.find(
    (p) => p.canonicalMaterialId === materialId
  );
  if (direct) return direct;

  const mat = materials.find((m) => m.id === materialId);
  const label = (mat?.label ?? '').toLowerCase();

  if (/verre|fumé|fume|vitrine|alu/.test(label)) {
    return getFinishPresetById('verre_fume');
  }
  if (/noyer|walnut|dark wood/.test(label)) {
    return getFinishPresetById('noyer_fonce');
  }
  if (/chêne|chene|oak|bois/.test(label)) {
    return getFinishPresetById('chene_naturel');
  }
  if (/anthracite|gris/.test(label)) {
    return getFinishPresetById('gris_anthracite');
  }
  if (/noir|black/.test(label)) {
    return getFinishPresetById('noir_mat');
  }
  if (/cachemire|beige|sable|taupe|cmc/.test(label)) {
    return getFinishPresetById('cachemire');
  }

  return getFinishPresetById('blanc_mat');
}

export function findMaterialIdForFinish(
  finishId: FinishPresetId,
  materials: TariffMaterial[]
): string | null {
  const preset = getFinishPresetById(finishId);
  const exact = materials.find((m) => m.id === preset.canonicalMaterialId);
  if (exact) return exact.id;

  const kwMap: Record<FinishPresetId, RegExp> = {
    blanc_mat: /blanc|latté|latte|melamin/i,
    chene_naturel: /chêne|chene|oak/i,
    noyer_fonce: /noyer|walnut/i,
    gris_anthracite: /anthracite|gris/i,
    noir_mat: /noir/i,
    cachemire: /cachemire|beige|laqué/i,
    verre_fume: /verre|fumé|alu/i,
  };
  const found = materials.find((m) => kwMap[finishId].test(m.label));
  return found?.id ?? materials[0]?.id ?? null;
}

/**
 * Deterministic PRNG for clean procedural woodgrain without runtime fetches.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWoodTextures(
  kind: 'oak' | 'walnut',
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;

  const rand = mulberry32(kind === 'oak' ? 104729 : 881923);

  // Base wood tone
  const baseColor = kind === 'oak' ? '#C79862' : '#4B3222';
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  rctx.fillStyle = kind === 'oak' ? '#A4A4A4' : '#909090';
  rctx.fillRect(0, 0, w, h);

  // Broad subtle plank tone bands
  for (let x = 0; x < w; x += 4) {
    const wave = Math.sin(x * 0.032) * 0.5 + 0.5;
    const alpha = 0.04 + wave * 0.06;
    ctx.fillStyle =
      kind === 'oak'
        ? `rgba(148, 98, 46, ${alpha.toFixed(3)})`
        : `rgba(28, 16, 9, ${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 4, h);
  }

  // Cathedral / wavy wood grain fibers (vertical grain)
  const fiberCount = 260;
  for (let i = 0; i < fiberCount; i += 1) {
    const xBase = rand() * w;
    const amp = 3 + rand() * 8;
    const freq = 0.008 + rand() * 0.015;
    const phase = rand() * Math.PI * 2;
    const dark = rand() > 0.35;
    const lineW = 0.7 + rand() * 1.8;

    ctx.beginPath();
    rctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      const dx = Math.sin(y * freq + phase) * amp;
      const px = xBase + dx;
      if (y === 0) {
        ctx.moveTo(px, y);
        rctx.moveTo(px, y);
      } else {
        ctx.lineTo(px, y);
        rctx.lineTo(px, y);
      }
    }

    if (kind === 'oak') {
      ctx.strokeStyle = dark
        ? `rgba(128, 82, 34, ${(0.08 + rand() * 0.14).toFixed(3)})`
        : `rgba(224, 184, 130, ${(0.07 + rand() * 0.1).toFixed(3)})`;
    } else {
      ctx.strokeStyle = dark
        ? `rgba(24, 14, 8, ${(0.14 + rand() * 0.22).toFixed(3)})`
        : `rgba(112, 78, 54, ${(0.08 + rand() * 0.12).toFixed(3)})`;
    }
    ctx.lineWidth = lineW;
    ctx.stroke();

    rctx.strokeStyle = dark ? 'rgba(215, 215, 215, 0.22)' : 'rgba(115, 115, 115, 0.18)';
    rctx.lineWidth = lineW;
    rctx.stroke();
  }

  // Fine short pore flecks
  for (let p = 0; p < 900; p += 1) {
    const px = rand() * w;
    const py = rand() * h;
    const len = 4 + rand() * 14;
    ctx.fillStyle =
      kind === 'oak'
        ? `rgba(98, 58, 22, ${(0.08 + rand() * 0.14).toFixed(3)})`
        : `rgba(20, 11, 6, ${(0.12 + rand() * 0.18).toFixed(3)})`;
    ctx.fillRect(px, py, 1, len);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.2, 1.8);
  map.anisotropy = Math.min(8, maxAnisotropy);
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1.2, 1.8);
  roughnessMap.anisotropy = Math.min(8, maxAnisotropy);
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}
