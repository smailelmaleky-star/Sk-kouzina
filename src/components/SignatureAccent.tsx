import React from 'react';

export interface SignatureColorOption {
  hex: string;
  nameFr: string;
  nameAr: string;
}

export const SUBSCRIBER_PALETTE: readonly SignatureColorOption[] = [
  { hex: '#D4AF37', nameFr: 'Or', nameAr: 'ذهبي' },
  { hex: '#1E40AF', nameFr: 'Bleu Royal', nameAr: 'أزرق ملكي' },
  { hex: '#047857', nameFr: 'Vert Émeraude', nameAr: 'أخضر زمردي' },
  { hex: '#B45309', nameFr: 'Bronze', nameAr: 'برونزي' },
  { hex: '#881337', nameFr: 'Bordeaux', nameAr: 'عنابي' },
  { hex: '#0E7490', nameFr: 'Bleu Pétrole', nameAr: 'أزرق بترولي' },
  { hex: '#4338CA', nameFr: 'Indigo', nameAr: 'نيلي' },
  { hex: '#6D28D9', nameFr: 'Prune', nameAr: 'أرجواني' },
] as const;

export function normalizeSignatureColor(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

export function pickNextSignatureColor(usedColors: Array<string | undefined | null>): string {
  const used = new Set(
    usedColors
      .map((c) => normalizeSignatureColor(c))
      .filter((c): c is string => Boolean(c))
  );
  const available = SUBSCRIBER_PALETTE.find((opt) => !used.has(opt.hex));
  if (available) return available.hex;
  return SUBSCRIBER_PALETTE[usedColors.length % SUBSCRIBER_PALETTE.length].hex;
}

export const SignatureAccentBar: React.FC<{
  color?: string | null;
  className?: string;
}> = ({ color, className = 'w-full h-1 block' }) => {
  const safeColor = normalizeSignatureColor(color);
  if (!safeColor) return null;
  return (
    <svg
      className={className}
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect width="100" height="4" fill={safeColor} />
    </svg>
  );
};

export const SignatureColorDot: React.FC<{
  color?: string | null;
  sizeClass?: string;
}> = ({ color, sizeClass = 'w-2.5 h-2.5' }) => {
  const safeColor = normalizeSignatureColor(color);
  if (!safeColor) return null;
  return (
    <svg
      className={`${sizeClass} shrink-0`}
      viewBox="0 0 12 12"
      aria-hidden="true"
    >
      <circle cx="6" cy="6" r="5" fill={safeColor} />
    </svg>
  );
};
