import React, { useState } from 'react';
import { Plus, Trash2, Equal, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { computeShelfLayoutMm } from '../utils/debitage';
import { NumericInput } from './NumericInput';

const QUICK_PRESETS_MM = [200, 250, 300, 400] as const;

interface ShelfHeightsEditorProps {
  title?: string;
  upperHeightMm: number;
  thicknessMm: number;
  shelfCount: number;
  shelfClearancesMm?: number[];
  plintheHeightMm?: number;
  onChange: (nextCount: number, nextClearancesMm: number[] | undefined) => void;
}

export const ShelfHeightsEditor: React.FC<ShelfHeightsEditorProps> = ({
  title,
  upperHeightMm,
  thicknessMm,
  shelfCount,
  shelfClearancesMm,
  plintheHeightMm = 0,
  onChange,
}) => {
  const { t } = useLanguage();
  const [unit, setUnit] = useState<'mm' | 'cm'>('mm');

  const safeUpper = Math.max(0, Math.round(upperHeightMm));
  const safeE = Math.max(10, Math.round(thicknessMm));
  const layout = computeShelfLayoutMm(
    safeUpper,
    shelfCount,
    safeE,
    shelfClearancesMm
  );

  const handleSetGap = (idx: number, nextMm: number) => {
    const cleanMm = Math.max(0, Math.round(nextMm));
    const next = [...layout.clearancesMm];
    next[idx] = cleanMm;
    onChange(shelfCount, next);
  };

  const handleAddShelf = () => {
    if (shelfCount >= 12) return;
    const nextCount = shelfCount + 1;
    if (shelfClearancesMm && shelfClearancesMm.length > 0) {
      const suggested = Math.max(150, Math.min(350, Math.floor((layout.remainingTopMm - safeE) / 2)));
      onChange(nextCount, [...layout.clearancesMm, suggested]);
    } else {
      onChange(nextCount, undefined);
    }
  };

  const handleRemoveShelf = (idx: number) => {
    if (shelfCount <= 0) return;
    const nextCount = shelfCount - 1;
    if (nextCount === 0) {
      onChange(0, undefined);
      return;
    }
    if (shelfClearancesMm && shelfClearancesMm.length > 0) {
      const next = layout.clearancesMm.filter((_, i) => i !== idx);
      onChange(nextCount, next);
    } else {
      onChange(nextCount, undefined);
    }
  };

  const handleEqualize = () => {
    if (shelfCount === 0) {
      onChange(0, undefined);
      return;
    }
    const equalList = new Array(shelfCount).fill(layout.equalGapMm);
    onChange(shelfCount, equalList);
  };

  const toDisplay = (mm: number) =>
    unit === 'cm' ? Math.round((mm / 10) * 10) / 10 : mm;
  const fromDisplay = (val: number) =>
    unit === 'cm' ? Math.round(val * 10) : Math.round(val);

  return (
    <div className="pt-2 border-t border-[#E5E3DD] space-y-2">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="text-[10.5px] font-semibold text-[#1C1B18]">
          {title ?? t("Hauteurs d'étagères (الطجيرات)", 'ارتفاعات الرفوف (الطجيرات)')}
        </div>
        <div className="flex items-center gap-1">
          <div className="inline-flex rounded border border-[#DCD9D0] overflow-hidden text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => setUnit('mm')}
              className={`px-1.5 py-0.5 ${
                unit === 'mm'
                  ? 'bg-[#141311] text-[#D4AF37]'
                  : 'bg-white text-[#57534A]'
              }`}
            >
              mm
            </button>
            <button
              type="button"
              onClick={() => setUnit('cm')}
              className={`px-1.5 py-0.5 ${
                unit === 'cm'
                  ? 'bg-[#141311] text-[#D4AF37]'
                  : 'bg-white text-[#57534A]'
              }`}
            >
              cm
            </button>
          </div>
          <button
            type="button"
            onClick={handleEqualize}
            disabled={shelfCount === 0}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border border-[#C49A5C]/60 bg-[#FAF6EC] text-[#7D5624] hover:bg-[#F3EBD8] disabled:opacity-40"
          >
            <Equal className="w-3 h-3" />
            <span>{t('Répartition égale', 'توزيع متساوي')}</span>
          </button>
          <button
            type="button"
            onClick={handleAddShelf}
            disabled={shelfCount >= 12}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded border border-[#141311] bg-[#141311] text-[#D4AF37] disabled:opacity-40"
            title={t('Ajouter une étagère', 'إضافة رف')}
          >
            <Plus className="w-3 h-3" />
            <span>{t('Étagère', 'رف')}</span>
          </button>
        </div>
      </div>

      {/* Budget & remaining height indicator */}
      <div
        className={`flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded text-[10px] border ${
          layout.isOverflow
            ? 'bg-red-50 border-red-300 text-red-800'
            : 'bg-white border-[#E5E3DD] text-[#57534A]'
        }`}
      >
        <span dir="ltr" className="font-mono">
          {t('Utile :', 'المتاح:')} <strong>{safeUpper} mm</strong>
          {plintheHeightMm > 0 ? ` · ${t('plinthe', 'بلامطة')} ${plintheHeightMm}` : ''} · 2×{safeE}mm
        </span>
        <span
          dir="ltr"
          className={`font-mono font-bold inline-flex items-center gap-1 ${
            layout.isOverflow ? 'text-red-700' : 'text-emerald-700'
          }`}
        >
          {layout.isOverflow && <AlertTriangle className="w-3 h-3" />}
          {layout.isOverflow
            ? `${t('Dépassement :', 'تجاوز:')} ${layout.remainingTopMm} mm`
            : `${t('Reste haut :', 'المتبقي فوق:')} ${layout.remainingTopMm} mm (${Math.round(layout.remainingTopMm / 10)} cm)`}
        </span>
      </div>

      {/* Shelf rows */}
      {shelfCount === 0 ? (
        <div className="text-[10px] text-[#847E73] italic px-1">
          {t(
            'Aucune étagère — cliquez sur « + Étagère » pour définir des hauteurs.',
            'بدون رفوف — اضغط على « + رف » لتحديد الارتفاعات.'
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          {layout.clearancesMm.map((gapMm, sIdx) => (
            <div
              key={sIdx}
              className="flex flex-wrap items-center gap-1.5 bg-white border border-[#E5E3DD] rounded-md px-2 py-1"
            >
              <span className="text-[10px] font-bold text-[#1C1B18] min-w-[54px]">
                {t(`Étag. ${sIdx + 1}`, `طجيرة ${sIdx + 1}`)}
              </span>

              {/* Quick presets: 20 / 25 / 30 / 40 cm */}
              <div className="flex items-center gap-1">
                {QUICK_PRESETS_MM.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSetGap(sIdx, preset)}
                    className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors ${
                      gapMm === preset
                        ? 'bg-[#141311] text-[#D4AF37] border-[#D4AF37] font-bold'
                        : 'bg-[#FAF9F6] text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
                    }`}
                  >
                    {preset / 10}cm
                  </button>
                ))}
              </div>

              {/* Free numeric input in mm or cm */}
              <div className="flex items-center gap-1 ms-auto">
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={toDisplay(layout.equalGapMm)}
                  value={toDisplay(gapMm)}
                  onChange={(val) => handleSetGap(sIdx, fromDisplay(val))}
                  className="w-16 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-end bg-[#FAF9F6] border border-[#DCD9D0] rounded"
                />
                <span className="text-[10px] text-[#6E6A61] w-5">{unit}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveShelf(sIdx)}
                  className="p-0.5 text-[#847E73] hover:text-red-600 rounded"
                  title={t('Supprimer cette étagère', 'حذف هذا الرف')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
