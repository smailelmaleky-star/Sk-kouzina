import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, Printer, RefreshCw, ShieldCheck } from 'lucide-react';
import { createEmptyContract } from '../data/defaults';
import {
  ContractDetails,
  ContractForme,
  DevisDocument,
  TariffCatalog,
} from '../types/devis';
import { useLanguage } from '../utils/i18n';

interface ContractViewProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totalClientNetToPay: number;
  advancePaidMad?: number;
  remainingToPayMad?: number;
  onUpdate: React.Dispatch<React.SetStateAction<DevisDocument>>;
  onBackToCalculator: () => void;
}

const BLANK_MARKER = '................';

const FORME_AR_LABELS: Record<Exclude<ContractForme, ''>, string> = {
  L: 'مطبخ على شكل L',
  U: 'مطبخ على شكل U',
  droite: 'مطبخ مستقيم',
  dressing: 'خزانة ملابس (Dressing)',
};

function translateStageToArabic(rawStage: string): string {
  const stage = rawStage.trim();
  if (!stage) return '';
  if (/[\u0600-\u06FF]/.test(stage)) {
    return stage;
  }
  const lower = stage.toLowerCase();
  if (/commande|acompte/.test(lower)) return 'عند الطلب';
  if (/livraison/.test(lower)) return 'عند التسليم';
  if (/fin\s+(de\s+)?(la\s+)?pose|fin\s+des\s+travaux|réception|reception/.test(lower)) {
    return 'عند نهاية التركيب';
  }
  if (/pose|installation/.test(lower)) return 'عند التركيب';
  if (/validation|mesure/.test(lower)) return 'عند تأكيد المقاسات';
  if (/signature/.test(lower)) return 'عند التوقيع';
  return stage;
}

function formatAmountNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatArabicPaymentModalities(
  paymentTerms: string,
  totalAmount: number
): string {
  const clean = (paymentTerms || '').trim();
  if (!clean) return '';

  const segments = clean
    .split(/\s*[·+;/|]\s*|\s+-\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed: Array<{ pct: number; pctLabel: string; stageAr: string }> = [];
  for (const seg of segments) {
    const match = seg.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (!match) {
      return clean;
    }
    const pct = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(pct) || pct < 0) {
      return clean;
    }
    const stageRaw = seg.replace(match[0], '').replace(/^[:\s-]+/, '').trim();
    parsed.push({
      pct,
      pctLabel: match[1].replace('.', ','),
      stageAr: translateStageToArabic(stageRaw),
    });
  }

  if (parsed.length === 0) return clean;

  const roundedTotal = Math.max(0, Math.round(Number.isFinite(totalAmount) ? totalAmount : 0));
  const sumPct = parsed.reduce((acc, p) => acc + p.pct, 0);
  const amounts = parsed.map((p) => Math.round((roundedTotal * p.pct) / 100));

  if (Math.abs(sumPct - 100) < 0.05 && amounts.length > 0) {
    const sumAmounts = amounts.reduce((a, b) => a + b, 0);
    const diff = roundedTotal - sumAmounts;
    amounts[amounts.length - 1] = Math.max(0, amounts[amounts.length - 1] + diff);
  }

  return parsed
    .map((item, idx) => {
      const stagePart = item.stageAr ? ` ${item.stageAr}` : '';
      return `${item.pctLabel}%${stagePart} (${formatAmountNumber(amounts[idx])} درهم)`;
    })
    .join('، و');
}

export function buildMaterialsSummaryFromDevis(
  devis: DevisDocument,
  tariffs: TariffCatalog
): string {
  const parts: string[] = [];

  if (devis.caissons.length > 0) {
    const caissonMats = Array.from(
      new Set(
        devis.caissons
          .map((c) => tariffs.materials.find((m) => m.id === c.materialId)?.label)
          .filter((v): v is string => Boolean(v))
      )
    );
    if (caissonMats.length > 0) {
      parts.push(`الهياكل (${caissonMats.join(' / ')})`);
    }
  }

  if (devis.doors.length > 0) {
    const doorMats = Array.from(
      new Set(
        devis.doors
          .map((d) => tariffs.materials.find((m) => m.id === d.materialId)?.label)
          .filter((v): v is string => Boolean(v))
      )
    );
    if (doorMats.length > 0) {
      parts.push(`الواجهات والأبواب (${doorMats.join(' / ')})`);
    }
  }

  if (devis.marble.enabled) {
    const marble = tariffs.marbles.find((m) => m.id === devis.marble.marbleId);
    if (marble) {
      parts.push(`سطح العمل (${marble.label})`);
    }
  }

  const hasHinges =
    devis.doors.some((d) => d.hingesPerDoor > 0) ||
    devis.hingeExtras.sambleExtraQty > 0 ||
    devis.hingeExtras.demiCoudeExtraQty > 0 ||
    devis.hingeExtras.coudeExtraQty > 0 ||
    devis.hingeExtras.verinQty > 0 ||
    devis.hingeExtras.coulisseQty > 0;

  if (hasHinges) {
    const hw: string[] = ['مفصلات هيدروليك'];
    if (devis.hingeExtras.verinQty > 0) hw.push('جاك هيدروليك');
    if (devis.hingeExtras.coulisseQty > 0) hw.push('سكك تيليسكوب');
    parts.push(`التثبيت (${hw.join('، ')})`);
  }

  if (devis.blauer.length > 0) {
    const blauerNames = Array.from(new Set(devis.blauer.map((b) => b.label).filter(Boolean)));
    if (blauerNames.length > 0) {
      parts.push(`إكسسوارات BLAUER (${blauerNames.join('، ')})`);
    }
  }

  return parts.join(' - ');
}

export const ContractView: React.FC<ContractViewProps> = ({
  devis,
  tariffs,
  totalClientNetToPay,
  advancePaidMad,
  remainingToPayMad,
  onUpdate,
  onBackToCalculator,
}) => {
  const { t } = useLanguage();
  const articleRef = useRef<HTMLElement>(null);
  const [exportingHtml, setExportingHtml] = useState(false);

  const contract: ContractDetails = devis.contract ?? createEmptyContract();

  const updateContract = (patch: Partial<ContractDetails>) => {
    onUpdate((prev) => ({
      ...prev,
      contract: {
        ...(prev.contract ?? createEmptyContract()),
        ...patch,
      },
    }));
  };

  const autoMateriaux = useMemo(
    () => buildMaterialsSummaryFromDevis(devis, tariffs),
    [devis, tariffs]
  );

  const displayedMateriaux = contract.materiauxEdited
    ? contract.materiaux
    : autoMateriaux;

  const formattedDate = useMemo(() => {
    if (!devis.client.date) return '';
    const d = new Date(devis.client.date);
    if (Number.isNaN(d.getTime())) return devis.client.date;
    return d.toLocaleDateString('fr-MA');
  }, [devis.client.date]);

  const formattedTotal = useMemo(
    () => formatAmountNumber(totalClientNetToPay),
    [totalClientNetToPay]
  );

  const resolvedAdvance = useMemo(() => {
    if (advancePaidMad !== undefined) return Math.max(0, Math.round(advancePaidMad));
    if (devis.advancePaidMad !== undefined) return Math.max(0, Math.round(devis.advancePaidMad));
    const trSum = (devis.payments?.tranches ?? []).reduce(
      (s, tr) => s + Math.max(0, Number(tr.paidAmount) || 0),
      0
    );
    return Math.round(trSum);
  }, [advancePaidMad, devis.advancePaidMad, devis.payments?.tranches]);

  const resolvedRemaining = useMemo(() => {
    if (remainingToPayMad !== undefined) return Math.max(0, Math.round(remainingToPayMad));
    return Math.max(0, Math.round(totalClientNetToPay) - resolvedAdvance);
  }, [remainingToPayMad, totalClientNetToPay, resolvedAdvance]);

  const formattedAdvance = useMemo(
    () => formatAmountNumber(resolvedAdvance),
    [resolvedAdvance]
  );

  const formattedRemaining = useMemo(
    () => formatAmountNumber(resolvedRemaining),
    [resolvedRemaining]
  );

  const formattedModalites = useMemo(
    () => formatArabicPaymentModalities(devis.client.paymentTerms, totalClientNetToPay),
    [devis.client.paymentTerms, totalClientNetToPay]
  );

  const formeLabelAr = contract.forme ? FORME_AR_LABELS[contract.forme] : '';

  const renderField = (value: string, isLtr = false) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return (
        <span className="inline-block min-w-[72px] border-b border-dotted border-[#8C877C] px-1 text-center text-[#8C877C]">
          {BLANK_MARKER}
        </span>
      );
    }
    return (
      <span
        dir={isLtr ? 'ltr' : undefined}
        className="font-semibold text-[#1C1B18] inline-block"
      >
        {trimmed}
      </span>
    );
  };

  const handleDownloadHtml = async () => {
    const articleEl = articleRef.current;
    if (!articleEl || exportingHtml) return;
    setExportingHtml(true);
    try {
      const clone = articleEl.cloneNode(true) as HTMLElement;
      const cssParts: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const rules = Array.from(sheet.cssRules || []);
          cssParts.push(rules.map((r) => r.cssText).join('\n'));
        } catch {
          // Skip external cross-origin stylesheets
        }
      }

      const safeRef = (devis.client.reference || 'Contrat_SK_KOUZINA').replace(
        /[^A-Za-z0-9_-]+/g,
        '_'
      );
      const escapeTitle = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const docTitle = escapeTitle(
        `عقد اتفاق — ${devis.client.reference || 'SK KOUZINA'}`
      );

      const htmlDoc = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
${cssParts.join('\n')}
    body { background: #F5F3EE; padding: 20px; font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif; }
    @media print { body { background: #FFFFFF; padding: 0; } }
  </style>
</head>
<body>
${clone.outerHTML}
</body>
</html>`;

      const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Contrat_${safeRef}.html`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExportingHtml(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Screen-only toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 bg-white border border-[#E5E3DD] rounded-lg px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToCalculator}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] rounded-md"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            {t('Retour au calculateur', 'العودة إلى الحاسبة')}
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#16A34A]">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {t(
                'Contrat client · Coût atelier et marge masqués',
                'عقد الزبون · تكلفة الورشة وهامش الربح مخفية'
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={exportingHtml}
            onClick={() => void handleDownloadHtml()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] border border-[#DCD9D0] disabled:opacity-50 rounded-md whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#9A6B32]" />
            {exportingHtml ? t('Export...', 'جاري التحميل...') : t('Télécharger HTML', 'تحميل HTML')}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#9A6B32] hover:bg-[#7D5524] rounded-md whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            {t('Imprimer / PDF', 'طباعة / PDF')}
          </button>
        </div>
      </div>

      {/* Screen-only contract form inputs (saved with the devis) */}
      <section className="no-print bg-white border border-[#E5E3DD] rounded-lg p-5 max-w-[920px] mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE5] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1C1B18]">
              {t('Informations complémentaires du contrat', 'معلومات إضافية خاصة بالعقد')}
            </h2>
            <p className="text-xs text-[#6E6A61] mt-0.5">
              {t(
                'Ces champs sont enregistrés avec le devis actuel. Le client, le téléphone, l’adresse, la référence, la date, le total et les tranches se mettent à jour automatiquement.',
                'تُحفظ هذه المعطيات مع الدوفي الحالي. الاسم، الهاتف، العنوان، المرجع، التاريخ، المجموع والدفعات تتحدث تلقائياً من الدوفي.'
              )}
            </p>
          </div>
        </div>

        {/* Auto-filled summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-[#FAF9F6] border border-[#E5E2DA] rounded-md p-3 text-xs">
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Client', 'الزبون')}</div>
            <div className="font-medium text-[#1C1B18] truncate mt-0.5">
              {devis.client.name || '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Référence & Date', 'المرجع والتاريخ')}</div>
            <div className="font-mono text-[#1C1B18] truncate mt-0.5" dir="ltr">
              {devis.client.reference || '—'} · {formattedDate || '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Total TTC', 'المجموع الإجمالي')}</div>
            <div className="font-mono font-semibold text-[#1C1B18] mt-0.5" dir="ltr">
              {formattedTotal} DH
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Avance reçue', 'التسبيق المدفوع')}</div>
            <div className="font-mono font-semibold text-[#16A34A] mt-0.5" dir="ltr">
              {formattedAdvance} DH
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Reste à payer', 'الباقي بذمة الزبون')}</div>
            <div className="font-mono font-bold text-[#9A6B32] mt-0.5" dir="ltr">
              {formattedRemaining} DH
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1">
              {t('Forme / Type ({forme})', 'الشكل / النوع ({forme})')}
            </label>
            <select
              value={contract.forme}
              onChange={(e) =>
                updateContract({ forme: e.target.value as ContractForme })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            >
              <option value="">{t('-- Sélectionner --', '-- اختر الشكل --')}</option>
              <option value="L">{t('L — مطبخ على شكل L', 'مطبخ على شكل L')}</option>
              <option value="U">{t('U — مطبخ على شكل U', 'مطبخ على شكل U')}</option>
              <option value="droite">{t('Droite — مطبخ مستقيم', 'مطبخ مستقيم')}</option>
              <option value="dressing">{t('Dressing — خزانة ملابس', 'خزانة ملابس (Dressing)')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1">
              {t('CIN Client ({cin_client})', 'ب.ت.و الزبون ({cin_client})')}
            </label>
            <input
              type="text"
              value={contract.cinClient}
              onChange={(e) => updateContract({ cinClient: e.target.value })}
              dir="ltr"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1">
              {t('CIN Artisan ({cin_artisan})', 'ب.ت.و الصانع ({cin_artisan})')}
            </label>
            <input
              type="text"
              value={contract.cinArtisan}
              onChange={(e) => updateContract({ cinArtisan: e.target.value })}
              dir="ltr"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1">
              {t('ICE ({ice})', 'التعريف الموحد للمقاولة ICE ({ice})')}
            </label>
            <input
              type="text"
              value={contract.ice}
              onChange={(e) => updateContract({ ice: e.target.value })}
              dir="ltr"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1">
              {t('Délai de livraison et pose ({delai})', 'أجل التسليم والتركيب ({delai})')}
            </label>
            <input
              type="text"
              value={contract.delai}
              onChange={(e) => updateContract({ delai: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1">
              {t('Lieu de signature ({lieu})', 'مكان التحرير ({lieu})')}
            </label>
            <input
              type="text"
              value={contract.lieu}
              onChange={(e) => updateContract({ lieu: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="text-xs font-medium text-[#57534A]">
                {t('Matériaux ({materiaux})', 'المواد المستعملة ({materiaux})')}
              </label>
              {contract.materiauxEdited && (
                <button
                  type="button"
                  onClick={() => updateContract({ materiaux: '', materiauxEdited: false })}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9A6B32] hover:text-[#7D5524]"
                >
                  <RefreshCw className="w-3 h-3" />
                  {t('Synchroniser depuis le devis', 'تحديث تلقائي من الدوفي')}
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={displayedMateriaux}
              onChange={(e) =>
                updateContract({ materiaux: e.target.value, materiauxEdited: true })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 pt-1">
            <label className="inline-flex items-center gap-2.5 text-sm text-[#1C1B18] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={contract.dismantleOldKitchen}
                onChange={(e) =>
                  updateContract({ dismantleOldKitchen: e.target.checked })
                }
                className="w-4 h-4 accent-[#9A6B32] rounded"
              />
              <span className="font-medium">
                {t(
                  "Démontage de l'ancienne cuisine (تفكيك المطبخ القديم وإزالته)",
                  'تفكيك المطبخ القديم وإزالته مع المحافظة على سلامة العقار'
                )}
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* Printable A4 Arabic RTL Contract Document */}
      <article
        ref={articleRef}
        dir="rtl"
        lang="ar"
        className="print-only-container bg-white border border-[#E5E3DD] rounded-lg max-w-[920px] mx-auto p-6 sm:p-10 text-[#1C1B18] leading-relaxed"
      >
        {/* Document Header */}
        <header className="border-b-2 border-[#1C1B18] pb-5 text-center space-y-2">
          <div className="text-xs font-semibold tracking-wider text-[#9A6B32]">
            SK KOUZINA
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1C1B18]">
            عقد اتفاق لتصنيع وتركيب {renderField(formeLabelAr)}
          </h1>
          <div className="text-xs sm:text-sm text-[#57534A]">
            المرجع: {renderField(devis.client.reference, true)} - التاريخ:{' '}
            {renderField(formattedDate, true)}
          </div>
        </header>

        {/* Parties */}
        <section className="py-5 border-b border-[#E5E3DD] space-y-2.5 text-sm">
          <p>
            <span className="font-bold text-[#1C1B18]">الطرف الأول (صاحب المشروع):</span>{' '}
            {renderField(devis.client.name)}، ب.ت.و: {renderField(contract.cinClient, true)}،
            الهاتف: {renderField(devis.client.phone, true)}، العنوان:{' '}
            {renderField(devis.client.address)}
          </p>
          <p>
            <span className="font-bold text-[#1C1B18]">الطرف الثاني (الصانع والمركب):</span>{' '}
            <span className="font-semibold">
              إسماعيل المالكي <span dir="ltr">MALEKY EL SMAIL</span>
            </span>
            ، ب.ت.و: {renderField(contract.cinArtisan, true)}،{' '}
            <span dir="ltr" className="font-semibold">
              SK KOUZINA
            </span>
            ، <span dir="ltr">ICE:</span> {renderField(contract.ice, true)}، الهاتف:{' '}
            <span dir="ltr" className="font-mono font-semibold">
              0672251994
            </span>
          </p>
        </section>

        {/* Articles */}
        <section className="py-5 space-y-3 text-sm text-[#1C1B18]">
          <p>
            <span className="font-bold">المادة 1:</span> أطراف العقد هما المذكوران أعلاه.
          </p>

          <p>
            <span className="font-bold">المادة 2:</span> يلتزم الطرف الثاني بتصنيع وتجهيز
            وتركيب {renderField(formeLabelAr)} حسب المقاسات المعتمدة في عين المكان والتصميم
            المرفق بالملحق 1. المواد: {renderField(displayedMateriaux)}.
            {contract.dismantleOldKitchen && (
              <span>
                {' '}
                ويشمل تفكيك المطبخ القديم وإزالته مع المحافظة على سلامة العقار.
              </span>
            )}
          </p>

          <p>
            <span className="font-bold">المادة 3:</span> الثمن الإجمالي والجزافي{' '}
            {renderField(formattedTotal, true)} درهم، يشمل التصنيع واليد العاملة والنقل
            والتركيب ولوازمه. لا يطالب بأي زيادة إلا باتفاق كتابي موقع قبل التنفيذ.
          </p>

          <p>
            <span className="font-bold">المادة 4:</span> طريقة الأداء:{' '}
            {renderField(formattedModalites)}. لا تعتبر الأشغال مقبولة نهائيا إلا بعد تركيب
            سليم ومعالجة الملاحظات الجوهرية.
          </p>

          <p>
            <span className="font-bold">المادة 5:</span> أجل التسليم والتركيب:{' '}
            {renderField(contract.delai)}. كل تأخير غير مبرر يخول للطرف الأول المطالبة بتسوية
            الوضع فورا أو اتخاذ الإجراءات المناسبة، بما فيها التعويض عند الاقتضاء.
          </p>

          <p>
            <span className="font-bold">المادة 6:</span> يلتزم الطرف الثاني بقواعد المهنة
            واحترام المقاسات، وباستعمال مواد وإكسسوارات مناسبة، وضمان استقامة الأبواب وسلامة
            الفتح والإغلاق وثبات العناصر، وحماية مكان العمل وتركه نظيفا.
          </p>

          <p>
            <span className="font-bold">المادة 7:</span> أي تعديل في التصميم أو المقاسات أو
            المواد أو اللون أو الإكسسوارات يتطلب اتفاقا كتابيا مسبقا يحدد أثره على الثمن
            والأجل.
          </p>

          <p>
            <span className="font-bold">المادة 8:</span> يعاين الطرفان الأشغال عند نهاية
            التركيب، وتصلح العيوب الظاهرة داخل أجل معقول قبل الدفعة النهائية. القبول لا يسقط
            الحق بخصوص العيوب الخفية أو عيوب الصناعة.
          </p>

          <p>
            <span className="font-bold">المادة 9:</span> الضمان 12 شهرا من القبول النهائي ضد
            عيوب الصناعة والتركيب، ولا يشمل سوء الاستعمال والكسر وتعديلات الغير وتسربات المياه
            غير المرتبطة بالأشغال والقوة القاهرة.
          </p>

          <p>
            <span className="font-bold">المادة 10:</span> يحل النزاع وديا، وإلا يعرض على
            القضاء المغربي المختص.
          </p>

          <p>
            <span className="font-bold">المادة 11:</span> حرر في نسختين أصليتين بـ{' '}
            {renderField(contract.lieu)}.
          </p>
        </section>

        {/* Financial Summary Box (Total TTC, Avance reçue, Reste à payer) */}
        <section className="print-break-inside-avoid my-4 border border-[#1C1B18] rounded-md bg-[#FAF9F6] p-4">
          <div className="text-xs font-bold text-[#9A6B32] mb-2.5 border-b border-[#E5E3DD] pb-1.5">
            ملخص الحساب والأداء / Récapitulatif Financier
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="bg-white border border-[#E5E3DD] rounded px-3 py-2 flex items-center justify-between">
              <span className="text-xs text-[#57534A]">الثمن الإجمالي (Total TTC):</span>
              <span className="font-mono font-bold text-[#1C1B18]" dir="ltr">
                {formattedTotal} DH
              </span>
            </div>
            <div className="bg-white border border-[#E5E3DD] rounded px-3 py-2 flex items-center justify-between">
              <span className="text-xs text-[#57534A]">التسبيق المدفوع (Avance reçue):</span>
              <span className="font-mono font-bold text-[#16A34A]" dir="ltr">
                {formattedAdvance} DH
              </span>
            </div>
            <div className="bg-white border border-[#9A6B32] rounded px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1C1B18]">الباقي بذمة الزبون (Reste):</span>
              <span className="font-mono font-bold text-[#9A6B32]" dir="ltr">
                {formattedRemaining} DH
              </span>
            </div>
          </div>
        </section>

        {/* Signatures */}
        <footer className="print-break-inside-avoid mt-6 pt-6 border-t border-[#E5E3DD] space-y-4">
          <div className="text-center text-sm font-semibold text-[#1C1B18]">
            توقيع الطرفين مع عبارة « قرئ وصودق عليه ».
          </div>
          <div className="grid grid-cols-2 gap-8 text-xs">
            <div>
              <div className="font-bold text-[#1C1B18]">الطرف الأول (صاحب المشروع)</div>
              <div className="text-[11px] text-[#6E6A61] mt-0.5">
                {devis.client.name || '................................'}
              </div>
              <div className="text-[11px] text-[#6E6A61] mt-1">« قرئ وصودق عليه »</div>
              <div className="h-24 mt-2 border border-dashed border-[#D6D3C9] rounded" />
            </div>
            <div>
              <div className="font-bold text-[#1C1B18]">الطرف الثاني (الصانع والمركب)</div>
              <div className="text-[11px] text-[#6E6A61] mt-0.5">
                إسماعيل المالكي <span dir="ltr">MALEKY EL SMAIL</span> — SK KOUZINA
              </div>
              <div className="text-[11px] text-[#6E6A61] mt-1">« قرئ وصودق عليه »</div>
              <div className="h-24 mt-2 border border-dashed border-[#D6D3C9] rounded" />
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
};
