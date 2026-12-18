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
import { SignatureAccentBar, SignatureColorDot } from './SignatureAccent';

interface ContractViewProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totalClientNetToPay: number;
  advancePaidMad?: number;
  remainingToPayMad?: number;
  canExportHtml?: boolean;
  subscriberAccentColor?: string;
  subscriberLabel?: string;
  onVerifyBeforeSensitiveAction?: () => Promise<boolean>;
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

const PROJECT_TYPE_AR_LABELS: Record<string, string> = {
  'Cuisine sur mesure': 'مطبخ حسب القياس',
  'Dressing sur mesure': 'دريسينغ حسب القياس',
  'Placard sur mesure': 'بلاكار حسب القياس',
  'Niche sur mesure': 'نيش حسب القياس',
  'Cuisine & Dressing': 'مطبخ ودريسينغ حسب القياس',
};

const DEFAULT_ARTICLE4_AR = '50% تسبيق عند الطلب و50% عند التسليم';

export function cleanMaterialsText(input: string): string {
  if (!input) return '';
  let out = input
    .replace(
      /(الهياكل|الواجهات والأبواب|سطح العمل|التثبيت|إكسسوارات BLAUER)\s*\(([^]*?)\)(?=\s*(?:-\s|$))/g,
      '$1: $2'
    )
    .replace(/\(\(+/g, '(');

  let depth = 0;
  let balanced = '';
  for (const ch of out) {
    if (ch === '(') {
      depth += 1;
      balanced += ch;
    } else if (ch === ')') {
      if (depth > 0) {
        depth -= 1;
        balanced += ch;
      }
    } else {
      balanced += ch;
    }
  }
  if (depth > 0) {
    balanced += ')'.repeat(depth);
  }

  out = balanced.trim().replace(/^\(([^()]*\([^()]+\)[^()]*)\)$/, '$1');
  return out.trim();
}

function renderBidiSafeText(text: string): React.ReactNode {
  if (!text) return null;
  const tokenRegex =
    /([A-Za-z0-9\u00C0-\u024F]+(?:[A-Za-z0-9\u00C0-\u024F\s.,:/+%'-]*(?:\([^()]*\))?[A-Za-z0-9\u00C0-\u024F%)]*)?)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    const start = match.index;
    const rawMatch = match[0];
    const trimmed = rawMatch.trim();
    if (!trimmed) continue;

    const leadingSpaces = rawMatch.slice(0, rawMatch.indexOf(trimmed));
    const trailingSpaces = rawMatch.slice(rawMatch.indexOf(trimmed) + trimmed.length);

    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    if (leadingSpaces) {
      parts.push(leadingSpaces);
    }
    parts.push(
      <bdi key={`ltr_${keyIdx++}`} dir="ltr" className="inline-block">
        {trimmed}
      </bdi>
    );
    if (trailingSpaces) {
      parts.push(trailingSpaces);
    }
    lastIndex = start + rawMatch.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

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

interface ParsedPaymentSegment {
  pctLabel: string;
  stageAr: string;
  amount: number;
}

function parseArabicPaymentModalities(
  paymentTerms: string,
  totalAmount: number
): ParsedPaymentSegment[] | null {
  const clean = (paymentTerms || '').trim() || DEFAULT_ARTICLE4_AR;

  const segments = clean
    .split(/\s*[·+;/|،]\s*|\s+-\s+|\s+و(?=\d)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed: Array<{ pct: number; pctLabel: string; stageAr: string }> = [];
  for (const seg of segments) {
    const match = seg.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (!match) {
      return null;
    }
    const pct = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(pct) || pct < 0) {
      return null;
    }
    const stageRaw = seg.replace(match[0], '').replace(/^[:\s-]+/, '').trim();
    parsed.push({
      pct,
      pctLabel: match[1].replace('.', ','),
      stageAr: translateStageToArabic(stageRaw),
    });
  }

  if (parsed.length === 0) return null;

  const roundedTotal = Math.max(0, Math.round(Number.isFinite(totalAmount) ? totalAmount : 0));
  const sumPct = parsed.reduce((acc, p) => acc + p.pct, 0);
  const amounts = parsed.map((p) => Math.round((roundedTotal * p.pct) / 100));

  if (Math.abs(sumPct - 100) < 0.05 && amounts.length > 0) {
    const sumAmounts = amounts.reduce((a, b) => a + b, 0);
    const diff = roundedTotal - sumAmounts;
    amounts[amounts.length - 1] = Math.max(0, amounts[amounts.length - 1] + diff);
  }

  return parsed.map((item, idx) => ({
    pctLabel: item.pctLabel,
    stageAr: item.stageAr,
    amount: amounts[idx],
  }));
}

export function formatArabicPaymentModalities(
  paymentTerms: string,
  totalAmount: number
): string {
  const clean = (paymentTerms || '').trim() || DEFAULT_ARTICLE4_AR;
  const parsed = parseArabicPaymentModalities(clean, totalAmount);
  if (!parsed) return clean;
  const hasTotal = Number.isFinite(totalAmount) && Math.round(totalAmount) > 0;
  return parsed
    .map((item) => {
      const stagePart = item.stageAr ? ` ${item.stageAr}` : '';
      return hasTotal
        ? `${item.pctLabel}%${stagePart} (${formatAmountNumber(item.amount)} درهم)`
        : `${item.pctLabel}%${stagePart}`;
    })
    .join(' و');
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
          .map((c) => cleanMaterialsText(tariffs.materials.find((m) => m.id === c.materialId)?.label ?? ''))
          .filter((v): v is string => Boolean(v))
      )
    );
    if (caissonMats.length > 0) {
      parts.push(`الهياكل: ${caissonMats.join(' / ')}`);
    }
  }

  if (devis.doors.length > 0) {
    const doorMats = Array.from(
      new Set(
        devis.doors
          .map((d) => cleanMaterialsText(tariffs.materials.find((m) => m.id === d.materialId)?.label ?? ''))
          .filter((v): v is string => Boolean(v))
      )
    );
    if (doorMats.length > 0) {
      parts.push(`الواجهات والأبواب: ${doorMats.join(' / ')}`);
    }
  }

  if (devis.marble.enabled) {
    const marble = tariffs.marbles.find((m) => m.id === devis.marble.marbleId);
    if (marble) {
      parts.push(`سطح العمل: ${cleanMaterialsText(marble.label)}`);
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
    parts.push(`التثبيت: ${hw.join('، ')}`);
  }

  if (devis.blauer.length > 0) {
    const blauerNames = Array.from(new Set(devis.blauer.map((b) => b.label).filter(Boolean)));
    if (blauerNames.length > 0) {
      parts.push(`إكسسوارات BLAUER: ${blauerNames.join('، ')}`);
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
  canExportHtml = false,
  subscriberAccentColor,
  subscriberLabel,
  onVerifyBeforeSensitiveAction,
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

  const displayedMateriaux = cleanMaterialsText(
    contract.materiauxEdited ? contract.materiaux : autoMateriaux
  );

  const formattedDate = useMemo(() => {
    const raw = devis.client.date || new Date().toISOString().slice(0, 10);
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('fr-MA');
  }, [devis.client.date]);

  const resolvedReference = useMemo(() => {
    const existing = (devis.client.reference || '').trim();
    if (existing) return existing;
    const digits = String(devis.id || '').replace(/\D/g, '').slice(-3) || '001';
    return `DEV-${new Date().getFullYear()}-${digits}`;
  }, [devis.client.reference, devis.id]);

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

  const effectivePaymentTerms = (devis.client.paymentTerms || '').trim() || DEFAULT_ARTICLE4_AR;

  const parsedModalites = useMemo(
    () => parseArabicPaymentModalities(effectivePaymentTerms, totalClientNetToPay),
    [effectivePaymentTerms, totalClientNetToPay]
  );

  const formeLabelAr = useMemo(() => {
    if (contract.forme) return FORME_AR_LABELS[contract.forme];
    return PROJECT_TYPE_AR_LABELS[devis.client.projectType] || 'مطبخ حسب القياس';
  }, [contract.forme, devis.client.projectType]);

  const resolvedDelai = (contract.delai || '').trim() || (devis.client.deliveryDelay || '').trim();

  const party2Identity = useMemo(
    () =>
      [tariffs.artisanFullName?.trim(), tariffs.workshopName?.trim()]
        .filter(Boolean)
        .join(' — '),
    [tariffs.artisanFullName, tariffs.workshopName]
  );

  const cleanIce = useMemo(
    () =>
      (contract.ice || tariffs.workshopIce || '')
        .replace(/^\s*ICE\s*:?\s*/i, '')
        .trim(),
    [contract.ice, tariffs.workshopIce]
  );

  const renderField = (value: string, isLtr = false, autoBidi = false) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return (
        <span className="inline-block min-w-[72px] border-b border-dotted border-[#8C877C] px-1 text-center text-[#8C877C]">
          {BLANK_MARKER}
        </span>
      );
    }
    if (isLtr) {
      return (
        <bdi dir="ltr" className="font-semibold text-[#1C1B18] inline-block">
          {trimmed}
        </bdi>
      );
    }
    return (
      <bdi
        dir={autoBidi ? 'auto' : undefined}
        className="font-semibold text-[#1C1B18]"
      >
        {renderBidiSafeText(trimmed)}
      </bdi>
    );
  };

  const handleDownloadHtml = async () => {
    if (onVerifyBeforeSensitiveAction && !(await onVerifyBeforeSensitiveAction())) {
      return;
    }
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
        `عقد اتفاق — ${devis.client.reference || tariffs.workshopName || 'Contrat'}`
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
      <div className="no-print bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
        {subscriberAccentColor && (
          <SignatureAccentBar color={subscriberAccentColor} className="w-full h-1 block" />
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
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
          {subscriberAccentColor && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded bg-[#FAF9F6] border border-[#E5E3DD] text-[#1C1B18]">
              <SignatureColorDot color={subscriberAccentColor} sizeClass="w-2 h-2" />
              {subscriberLabel || t('Espace Abonné', 'فضاء المشترك')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canExportHtml && (
            <button
              type="button"
              disabled={exportingHtml}
              onClick={() => void handleDownloadHtml()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] border border-[#DCD9D0] disabled:opacity-50 rounded-md whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#9A6B32]" />
              {exportingHtml ? t('Export...', 'جاري التحميل...') : t('Télécharger HTML', 'تحميل HTML')}
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              if (onVerifyBeforeSensitiveAction && !(await onVerifyBeforeSensitiveAction())) {
                return;
              }
              window.print();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#9A6B32] hover:bg-[#7D5524] rounded-md whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            {t('Imprimer / PDF', 'طباعة / PDF')}
          </button>
        </div>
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
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 bg-[#FAF9F6] border border-[#E5E2DA] rounded-md p-3 text-xs">
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Client (الطرف الأول)', 'الزبون (الطرف الأول)')}</div>
            <div className="font-medium text-[#1C1B18] truncate mt-0.5">
              {devis.client.name || '—'}
            </div>
            {devis.client.phone && (
              <div className="text-[11px] font-mono text-[#57534A] truncate" dir="ltr">
                {devis.client.phone}
              </div>
            )}
          </div>
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Adresse', 'العنوان')}</div>
            <div className="font-medium text-[#1C1B18] truncate mt-0.5">
              {devis.client.address || '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6E6A61]">{t('Référence & Date', 'المرجع والتاريخ')}</div>
            <div className="font-mono text-[#1C1B18] truncate mt-0.5" dir="ltr">
              {resolvedReference} · {formattedDate || '—'}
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
              <option value="">
                {t(`Auto (${formeLabelAr})`, `تلقائي (${formeLabelAr})`)}
              </option>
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
              placeholder={devis.client.deliveryDelay || t('Ex: 20 à 25 jours', 'مثال: 20 إلى 25 يوماً')}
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
          {tariffs.workshopLogoUrl && (
            <div className="flex justify-center">
              <img
                src={tariffs.workshopLogoUrl}
                alt={tariffs.workshopName || 'Logo'}
                className="h-14 w-auto object-contain"
              />
            </div>
          )}
          <div className="text-xs font-semibold tracking-wider text-[#9A6B32]" dir="auto">
            {tariffs.workshopName || tariffs.artisanFullName || '................'}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1C1B18]">
            عقد اتفاق لتصنيع وتركيب {renderField(formeLabelAr)}
          </h1>
          <div className="text-xs sm:text-sm text-[#57534A]">
            المرجع: {renderField(resolvedReference, true)} - التاريخ:{' '}
            {renderField(formattedDate, true)}
            {tariffs.subscriptionFormula ? (
              <span>
                {' '}
                · الصيغة: {renderField(tariffs.subscriptionFormula, true)}
              </span>
            ) : null}
          </div>
        </header>

        {/* Parties */}
        <section className="py-5 border-b border-[#E5E3DD] space-y-2.5 text-sm">
          <p>
            <span className="font-bold text-[#1C1B18]">الطرف الأول (صاحب المشروع):</span>{' '}
            {renderField(devis.client.name, false, true)}
            <span className="mx-1.5 text-[#8C877C]">|</span>
            ب.ت.و: {renderField(contract.cinClient, true)}
            <span className="mx-1.5 text-[#8C877C]">|</span>
            الهاتف: {renderField(devis.client.phone, true)}
            <span className="mx-1.5 text-[#8C877C]">|</span>
            العنوان: {renderField(devis.client.address, false, true)}
          </p>
          <p>
            <span className="font-bold text-[#1C1B18]">الطرف الثاني (الصانع والمركب):</span>{' '}
            {party2Identity ? (
              <bdi dir="auto" className="font-semibold text-[#1C1B18]">
                {party2Identity}
              </bdi>
            ) : (
              renderField('')
            )}
            <span className="mx-1.5 text-[#8C877C]">|</span>
            ب.ت.و: {renderField(contract.cinArtisan, true)}
            <span className="mx-1.5 text-[#8C877C]">|</span>
            <span dir="ltr" className="inline-block font-semibold text-[#1C1B18]">
              ICE:{' '}
              {cleanIce ? (
                cleanIce
              ) : (
                <span className="inline-block min-w-[72px] border-b border-dotted border-[#8C877C] px-1 text-center font-normal text-[#8C877C]">
                  {BLANK_MARKER}
                </span>
              )}
            </span>
            <span className="mx-1.5 text-[#8C877C]">|</span>
            الهاتف: {renderField(tariffs.workshopPhone, true)}
            {tariffs.workshopEmail?.trim() ? (
              <>
                <span className="mx-1.5 text-[#8C877C]">|</span>
                البريد: {renderField(tariffs.workshopEmail, true)}
              </>
            ) : null}
          </p>
        </section>

        {/* Articles */}
        <section className="py-5 space-y-3 text-sm text-[#1C1B18]">
          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">1</span>:
            </span>{' '}
            أطراف العقد هما المذكوران أعلاه.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">2</span>:
            </span>{' '}
            يلتزم الطرف الثاني بتصنيع وتجهيز وتركيب {renderField(formeLabelAr)} حسب المقاسات
            المعتمدة في عين المكان والتصميم المرفق بالملحق{' '}
            <span dir="ltr" className="inline-block">1</span>. المواد:{' '}
            {renderField(displayedMateriaux, false, true)}.
            {contract.dismantleOldKitchen && (
              <span>
                {' '}
                ويشمل تفكيك المطبخ القديم وإزالته مع المحافظة على سلامة العقار.
              </span>
            )}
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">3</span>:
            </span>{' '}
            الثمن الإجمالي والجزافي {renderField(formattedTotal, true)} درهم، يشمل التصنيع
            واليد العاملة والنقل والتركيب ولوازمه. لا يطالب بأي زيادة إلا باتفاق كتابي موقع
            قبل التنفيذ.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">4</span>:
            </span>{' '}
            طريقة الأداء:{' '}
            {parsedModalites ? (
              <span className="font-semibold text-[#1C1B18]">
                {parsedModalites.map((item, idx) => (
                  <React.Fragment key={`pay_seg_${idx}`}>
                    {idx > 0 ? ' و' : ''}
                    <span dir="ltr" className="inline-block font-semibold">
                      {item.pctLabel}%
                    </span>
                    {item.stageAr ? ` ${item.stageAr}` : ''}
                    {totalClientNetToPay > 0 && (
                      <>
                        {' '}
                        (
                        <span dir="ltr" className="inline-block font-semibold">
                          {formatAmountNumber(item.amount)}
                        </span>{' '}
                        درهم)
                      </>
                    )}
                  </React.Fragment>
                ))}
              </span>
            ) : (
              renderField(effectivePaymentTerms, false, true)
            )}
            . لا تعتبر الأشغال مقبولة نهائيا إلا بعد تركيب سليم ومعالجة الملاحظات الجوهرية.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">5</span>:
            </span>{' '}
            أجل التسليم والتركيب: {renderField(resolvedDelai, false, true)}. كل تأخير غير مبرر
            يخول للطرف الأول المطالبة بتسوية الوضع فورا أو اتخاذ الإجراءات المناسبة، بما فيها
            التعويض عند الاقتضاء.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">6</span>:
            </span>{' '}
            يلتزم الطرف الثاني بقواعد المهنة واحترام المقاسات، وباستعمال مواد وإكسسوارات
            مناسبة، وضمان استقامة الأبواب وسلامة الفتح والإغلاق وثبات العناصر، وحماية مكان
            العمل وتركه نظيفا.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">7</span>:
            </span>{' '}
            أي تعديل في التصميم أو المقاسات أو المواد أو اللون أو الإكسسوارات يتطلب اتفاقا
            كتابيا مسبقا يحدد أثره على الثمن والأجل.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">8</span>:
            </span>{' '}
            يعاين الطرفان الأشغال عند نهاية التركيب، وتصلح العيوب الظاهرة داخل أجل معقول قبل
            الدفعة النهائية. القبول لا يسقط الحق بخصوص العيوب الخفية أو عيوب الصناعة.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">9</span>:
            </span>{' '}
            الضمان <span dir="ltr" className="inline-block font-semibold">12</span> شهرا من
            القبول النهائي ضد عيوب الصناعة والتركيب، ولا يشمل سوء الاستعمال والكسر وتعديلات
            الغير وتسربات المياه غير المرتبطة بالأشغال والقوة القاهرة.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">10</span>:
            </span>{' '}
            يحل النزاع وديا، وإلا يعرض على القضاء المغربي المختص.
          </p>

          <p>
            <span className="font-bold">
              المادة <span dir="ltr" className="inline-block">11</span>:
            </span>{' '}
            حرر في نسختين أصليتين بـ{' '}
            {renderField(contract.lieu || tariffs.workshopCity || '', false, true)}.
          </p>
          {tariffs.contractConditions?.trim() && (
            <p>
              <span className="font-bold">شروط خاصة إضافية:</span>{' '}
              {renderBidiSafeText(tariffs.contractConditions.trim())}
            </p>
          )}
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
              <div className="text-[11px] text-[#6E6A61] mt-0.5" dir="auto">
                {party2Identity || '................................'}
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
