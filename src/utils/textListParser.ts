import { BackType, CaissonCategory, DebitagePiece, WorkType } from '../types/devis';
import {
  WORK_TYPE_RULES,
  getDefaultShelfCountByHeight,
  getDefaultTopStyleForCaisson,
} from './debitage';
import { ScannedCaissonItem, ScanVariantHint } from './caissonScanner';

export type TextParseMode = 'auto' | 'pieces' | 'structures';

export interface ParsedStructureDraftInput {
  label: string;
  workType: WorkType;
  heightMm: number;
  widthMm: number;
  depthMm: number;
  quantity: number;
  dividerCount: number;
  shelfCount: number;
  topStyle: 'plafond' | 'traverses';
  withoutBack: boolean;
  backType?: BackType;
  hasSlidingDoors?: boolean;
  notes?: string;
}

export interface ParsedTextResult {
  structures: ParsedStructureDraftInput[];
  directPieces: Omit<DebitagePiece, 'id' | 'materialName' | 'sourceType'>[];
  parsedLinesCount: number;
}

/**
 * Converts a dimension to millimeters.
 * Rule: if no explicit unit is provided and value < 300, treat as centimeters (* 10).
 */
export function convertValueToMm(value: number, explicitUnit?: string): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const unit = explicitUnit?.toLowerCase();
  if (unit === 'mm') return Math.round(value);
  if (unit === 'cm') return Math.round(value * 10);
  if (unit === 'm') return Math.round(value * 1000);
  return value < 300 ? Math.round(value * 10) : Math.round(value);
}

/**
 * Converts a dimension to centimeters (for the Caisson Calculator).
 * Values >= 300 are treated as millimeters (/ 10).
 */
export function convertValueToCm(value: number, explicitUnit?: string): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const unit = explicitUnit?.toLowerCase();
  if (unit === 'mm') return Math.round((value / 10) * 10) / 10;
  if (unit === 'cm') return Math.round(value * 10) / 10;
  if (unit === 'm') return Math.round(value * 100 * 10) / 10;
  return value >= 300 ? Math.round((value / 10) * 10) / 10 : Math.round(value * 10) / 10;
}

function normalizeNumericLine(line: string): string {
  return (
    line
      // Replace decimal commas like 33,5 with 33.5
      .replace(/(\d),(\d)/g, '$1.$2')
      // Replace multi-dot dimension chains like 70.80.33 or 70. 80. 33 with spaces
      .replace(/(\d+)\.(\d+)\.(\d+)/g, '$1 $2 $3')
      .replace(/(\d+)\s+\.\s+(\d+)/g, '$1 $2')
  );
}

interface NumberToken {
  value: number;
  unit?: string;
}

function extractNumberTokens(text: string): NumberToken[] {
  const tokens: NumberToken[] = [];
  const regex = /(\d+(?:\.\d+)?)\s*(mm|cm|m(?![a-zA-Z]))?/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0) {
      tokens.push({
        value: val,
        unit: match[2]?.toLowerCase(),
      });
    }
  }
  return tokens;
}

function detectWorkTypeInLine(lineLower: string, fallback: WorkType): WorkType {
  if (/(niche|نيش)/i.test(lineLower)) return 'niche';
  if (/(dressing|دريسينغ)/i.test(lineLower)) return 'dressing';
  if (/(placard|بلاكار)/i.test(lineLower)) return 'placard';
  if (/(cuisine|caisson|haut|bas|colonne|مطبخ|صندوق|سفلي|علوي)/i.test(lineLower)) {
    return 'cuisine';
  }
  return fallback;
}

function detectVariantHint(lineLower: string): ScanVariantHint {
  if (/coin[\s._-]*c|en[\s._-]*c/i.test(lineLower)) return 'coin_c';
  if (/coin[\s._-]*l?|en[\s._-]*l/i.test(lineLower)) return 'coin_l';
  if (/micro[\s._-]*onde|four[\s._-]*mo/i.test(lineLower)) return 'colonne_four_mo';
  if (/colonne[\s._-]*four/i.test(lineLower)) return 'colonne_four';
  if (/semi[\s._-]*col/i.test(lineLower)) return 'semi_colonne';
  if (/\bnormal\b|عادي/i.test(lineLower)) return 'standard';
  if (/evier|évier|حوض/i.test(lineLower)) return 'evier';
  if (/plaque|بلاك/i.test(lineLower)) return 'plaque';
  if (/four|فرن/i.test(lineLower)) return 'four';
  return 'standard';
}

function cleanTextLabel(line: string): string {
  return line
    .replace(/(?:qt[eé]?|qty|quantit[eé]|الكمية)\s*[:=]?\s*\d+/gi, ' ')
    .replace(/[—–-]\s*\d+\s*(?:pcs|pc|pi[eè]ces?|u\b|قطعة|قطع)?\s*$/gi, ' ')
    .replace(/\d+(?:\.\d+)?\s*(?:mm|cm|m(?![a-zA-Z]))?/gi, ' ')
    .replace(/[×xX*•·|/:=(),—–]+/g, ' ')
    .replace(/\s-\s/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseTextCuttingList(
  rawText: string,
  options: {
    mode: TextParseMode;
    workTypeHint: WorkType;
    defaultBackType?: BackType;
  }
): ParsedTextResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const structures: ParsedStructureDraftInput[] = [];
  const directPieces: Omit<DebitagePiece, 'id' | 'materialName' | 'sourceType'>[] = [];
  let parsedLinesCount = 0;

  lines.forEach((origLine, idx) => {
    const normalized = normalizeNumericLine(origLine);
    const lower = normalized.toLowerCase();

    // Extract explicit quantity if written e.g. "qte: 4", "6 pcs", "— 6 pcs", "x6", "— 6" at end
    let explicitQty: number | null = null;
    let workingLine = normalized;

    const explicitPrefix = workingLine.match(
      /(?:qt[eé]?|qty|quantit[eé]|الكمية)\s*[:=]?\s*(\d+)/i
    );
    if (explicitPrefix) {
      explicitQty = Math.max(1, Math.min(500, Math.round(Number(explicitPrefix[1]))));
      workingLine = workingLine.replace(explicitPrefix[0], ' ');
    } else {
      const unitQtyMatch = workingLine.match(/(\d+)\s*(?:pcs|pc|pi[eè]ces?|u\b|قطعة|قطع)/i);
      if (unitQtyMatch) {
        explicitQty = Math.max(1, Math.min(500, Math.round(Number(unitQtyMatch[1]))));
        workingLine = workingLine.replace(unitQtyMatch[0], ' ');
      } else {
        const trailingDashQty = workingLine.match(/[—–=]\s*(\d+)\s*$/);
        const trailingXQty = workingLine.match(/\s[xX*]\s*(\d+)\s*$/);
        if (trailingDashQty) {
          explicitQty = Math.max(1, Math.min(500, Math.round(Number(trailingDashQty[1]))));
          workingLine = workingLine.slice(0, trailingDashQty.index).trim();
        } else if (trailingXQty) {
          explicitQty = Math.max(1, Math.min(500, Math.round(Number(trailingXQty[1]))));
          workingLine = workingLine.slice(0, trailingXQty.index).trim();
        }
      }
    }

    const tokens = extractNumberTokens(workingLine);
    if (tokens.length < 2) {
      return;
    }

    parsedLinesCount += 1;

    const wt = detectWorkTypeInLine(lower, options.workTypeHint);
    const rules = WORK_TYPE_RULES[wt];
    const hasStructureKeyword =
      /(caisson|normal|عادي|niche|dressing|placard|colonne|coin|evier|évier|four|plaque|cuisine|couliss|منزلق|سكة|صندوق|نيش|دريسينغ|بلاكار|عمود)/i.test(
        lower
      );
    const hasPieceKeyword =
      /(porte|fa[çc]ade|etag[eè]re|étag[eè]re|tablet|montant|c[oô]t[eé]|fond|traverse|plinthe|fileur|tiroir|باب|رف|قطعة|واجهة)/i.test(
        lower
      );

    let effectiveMode: 'pieces' | 'structures';
    if (options.mode === 'pieces') {
      effectiveMode = 'pieces';
    } else if (options.mode === 'structures') {
      effectiveMode = 'structures';
    } else {
      // Auto mode:
      // - 2 numbers => direct piece (L x l)
      // - structure keywords => structure (H x L x P)
      // - piece keywords => direct piece
      // - 3 numbers where first <= 29 (e.g. "10 x 80 x 33") => direct piece (Qty x L x l)
      // - 3 or 4 numbers where first >= 30 (e.g. "70 60 58" or "70 70 60 58") => structure (H x L x P)
      if (hasStructureKeyword) {
        effectiveMode = 'structures';
      } else if (hasPieceKeyword || tokens.length === 2) {
        effectiveMode = 'pieces';
      } else if (tokens.length >= 3 && !tokens[0].unit && tokens[0].value <= 29) {
        effectiveMode = 'pieces';
      } else {
        effectiveMode = 'structures';
      }
    }

    const textLabel = cleanTextLabel(origLine);

    if (effectiveMode === 'pieces') {
      let qty = explicitQty ?? 1;
      let lengthMm = 0;
      let widthMm = 0;

      if (tokens.length >= 3 && explicitQty === null) {
        const [t1, t2, t3] = tokens;
        // Prefer Qty x L x l (e.g. "10 x 80 x 33") unless last token looks like small qty and first is big dim
        if (t1.value > 50 && !t3.unit && t3.value <= 30) {
          lengthMm = convertValueToMm(t1.value, t1.unit);
          widthMm = convertValueToMm(t2.value, t2.unit);
          qty = Math.max(1, Math.min(500, Math.round(t3.value)));
        } else {
          qty = Math.max(1, Math.min(500, Math.round(t1.value)));
          lengthMm = convertValueToMm(t2.value, t2.unit);
          widthMm = convertValueToMm(t3.value, t3.unit);
        }
      } else {
        const [t1, t2] = tokens;
        lengthMm = convertValueToMm(t1.value, t1.unit);
        widthMm = convertValueToMm(t2.value, t2.unit);
      }

      if (lengthMm > 0 && widthMm > 0) {
        directPieces.push({
          sourceLabel: textLabel || 'Liste rapide',
          partName: textLabel || `Pièce ${idx + 1} (${lengthMm}×${widthMm})`,
          lengthMm: Math.max(20, Math.min(4500, lengthMm)),
          widthMm: Math.max(20, Math.min(4500, widthMm)),
          quantity: qty,
          chantLong: 1,
          chantLarge: 0,
        });
      }
      return;
    }

    // Structure mode (H x L x P -> decomposed into pieces with E=18mm & workshop rules)
    let qty = explicitQty ?? 1;
    let hTok = tokens[0];
    let lTok = tokens[1];
    let pTok = tokens.length >= 3 ? tokens[2] : undefined;

    if (tokens.length >= 4) {
      if (explicitQty === null && !tokens[3].unit && tokens[3].value <= 25) {
        qty = Math.max(1, Math.min(100, Math.round(tokens[3].value)));
      } else if (tokens[0].value === tokens[1].value) {
        // Carpenter double-dimension shorthand like "70 70 60 58 — 6 pcs" -> H=70, L=60, P=58
        hTok = tokens[0];
        lTok = tokens[2];
        pTok = tokens[3];
      } else {
        pTok = tokens[tokens.length - 1];
      }
    }

    const heightMm = convertValueToMm(hTok.value, hTok.unit);
    const widthMm = convertValueToMm(lTok.value, lTok.unit);
    const depthMm = pTok ? convertValueToMm(pTok.value, pTok.unit) : rules.defaultDepthMm;

    let backType: BackType =
      options.defaultBackType ?? (wt === 'niche' ? 'none' : 'hdf_5mm');
    if (/(sans\s*fond|sans\s*dar|بدون\s*داري|مفتوح)/i.test(lower)) {
      backType = 'none';
    } else if (/(18\s*mm|fond\s*18|panneau\s*18|داريير\s*18)/i.test(lower)) {
      backType = 'panneau_18mm';
    } else if (/(8\s*mm|fond\s*8|panneau\s*8|داريير\s*8)/i.test(lower)) {
      backType = 'panneau_8mm';
    } else if (/(5\s*mm|hdf|fond\s*5|داريير\s*5)/i.test(lower)) {
      backType = 'hdf_5mm';
    }

    const withoutBack = backType === 'none';
    const hasSlidingDoors = /(couliss|سكة|منزلق|sikka)/i.test(lower);

    const dividerMatch = lower.match(/(\d+)\s*(?:montant|div|s[ée]par|فاصل|فواصل)/i);
    const shelfMatch = lower.match(/(\d+)\s*(?:[ée]tag|tablet|رف|رفوف)/i);

    const dividerCount = dividerMatch
      ? Math.min(20, Math.max(0, Number(dividerMatch[1])))
      : wt === 'niche' && widthMm >= 1400
        ? 1
        : 0;
    const shelfCount = shelfMatch
      ? Math.min(40, Math.max(0, Number(shelfMatch[1])))
      : getDefaultShelfCountByHeight(heightMm, {
          category: rules.defaultCategory,
          label: origLine,
        });

    const topStyle: 'plafond' | 'traverses' = getDefaultTopStyleForCaisson({
      category: rules.defaultCategory,
      label: origLine,
    });

    structures.push({
      label:
        textLabel
          ? `${textLabel.toUpperCase()} (${heightMm}×${widthMm}×${depthMm})`
          : `${rules.labelFr.toUpperCase()} ${heightMm}×${widthMm}×${depthMm}`,
      workType: wt,
      heightMm: Math.max(50, Math.min(4500, heightMm)),
      widthMm: Math.max(50, Math.min(4500, widthMm)),
      depthMm: Math.max(80, Math.min(1500, depthMm)),
      quantity: qty,
      dividerCount,
      shelfCount,
      topStyle,
      withoutBack,
      backType,
      hasSlidingDoors,
    });
  });

  return { structures, directPieces, parsedLinesCount };
}

export function parseTextToCaissonItems(rawText: string): ScannedCaissonItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ScannedCaissonItem[] = [];

  for (const origLine of lines) {
    const normalized = normalizeNumericLine(origLine);
    const lower = normalized.toLowerCase();

    let qty = 1;
    let working = normalized;

    const prefixQty = working.match(/^\s*(\d+)\s*[xX*]\s+(?=\d)/);
    if (prefixQty) {
      qty = Math.max(1, Math.min(100, Math.round(Number(prefixQty[1]))));
      working = working.slice(prefixQty[0].length);
    } else {
      const explicitQty = working.match(
        /(?:qt[eé]?|qty|الكمية)\s*[:=]?\s*(\d+)/i
      );
      if (explicitQty) {
        qty = Math.max(1, Math.min(100, Math.round(Number(explicitQty[1]))));
        working = working.replace(explicitQty[0], ' ');
      }
    }

    const tokens = extractNumberTokens(working);
    if (tokens.length < 2) continue;

    const heightCm = Math.max(10, Math.min(300, convertValueToCm(tokens[0].value, tokens[0].unit)));
    const widthCm = Math.max(10, Math.min(300, convertValueToCm(tokens[1].value, tokens[1].unit)));
    const depthCm =
      tokens.length >= 3
        ? Math.max(10, Math.min(150, convertValueToCm(tokens[2].value, tokens[2].unit)))
        : heightCm >= 120
          ? 58
          : 33;

    const variantHint = detectVariantHint(lower);

    let categoryHint: CaissonCategory = 'caissons_bas';
    if (/(dressing|دريسينغ|placard|بلاكار)/i.test(lower)) {
      categoryHint = 'dressing';
    } else if (
      /(colonne|semi[\s._-]*col|عمود)/i.test(lower) ||
      heightCm >= 120
    ) {
      categoryHint = 'colonnes';
    } else if (/(haut|علوي)/i.test(lower) || depthCm <= 42 || heightCm <= 45) {
      categoryHint = 'caissons_hauts';
    }

    items.push({
      rawText: origLine.slice(0, 140),
      heightCm,
      widthCm,
      depthCm,
      quantity: qty,
      variantHint,
      categoryHint,
    });
  }

  return items;
}
