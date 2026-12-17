import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  MessageCircle,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import {
  createDefaultDebitageState,
  createDefaultPayments,
  createDefaultProfitability,
} from '../data/defaults';
import {
  DevisDocument,
  DevisTotals,
  PaymentMethod,
  PaymentTrancheRecord,
  ProjectStatus,
  TariffCatalog,
  WorkshopProfitability,
} from '../types/devis';
import { formatMAD, formatNumber } from '../utils/calculations';
import {
  PROJECT_STATUS_META,
  computePaymentSummary,
  computeProjectProfitability,
} from '../utils/profitability';
import { buildClientWhatsAppMessage, buildWhatsAppHref } from '../utils/whatsapp';
import { useLanguage } from '../utils/i18n';
import { NullableNumericInput, NumericInput } from './NumericInput';

interface ProfitabilityViewProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totals: DevisTotals;
  onUpdate: React.Dispatch<React.SetStateAction<DevisDocument>>;
  onGoToDebitage: () => void;
}

const TRANCHE_LABELS: Record<
  PaymentTrancheRecord['id'],
  { fr: string; ar: string }
> = {
  commande: { fr: 'Tranche 1 · 50% à la commande', ar: 'الدفعة 1 · 50% عند الطلب' },
  livraison: { fr: 'Tranche 2 · 30% à la livraison', ar: 'الدفعة 2 · 30% عند التوصيل' },
  pose: { fr: 'Tranche 3 · 20% à la fin de pose', ar: 'الدفعة 3 · 20% عند نهاية التركيب' },
};

export const ProfitabilityView: React.FC<ProfitabilityViewProps> = ({
  devis,
  tariffs,
  totals,
  onUpdate,
  onGoToDebitage,
}) => {
  const { lang, t } = useLanguage();
  const [waMode, setWaMode] = useState<'fr' | 'darija'>(lang === 'ar' ? 'darija' : 'fr');
  const [copiedWa, setCopiedWa] = useState(false);

  const prof = devis.profitability ?? createDefaultProfitability();
  const deb = devis.debitage ?? createDefaultDebitageState();
  const status: ProjectStatus = devis.status ?? 'en_attente';

  const profCalc = useMemo(
    () => computeProjectProfitability(devis, tariffs, totals),
    [devis, tariffs, totals]
  );

  const payCalc = useMemo(
    () => computePaymentSummary(devis, totals.totalClientTTC),
    [devis, totals.totalClientTTC]
  );

  const waMessage = useMemo(
    () => buildClientWhatsAppMessage(devis, totals, tariffs, waMode),
    [devis, totals, tariffs, waMode]
  );
  const waHref = useMemo(
    () => buildWhatsAppHref(waMessage, devis.client.phone),
    [waMessage, devis.client.phone]
  );

  const updateProfitability = (patch: Partial<WorkshopProfitability>) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      profitability: {
        ...(prev.profitability ?? createDefaultProfitability()),
        ...patch,
      },
    }));
  };

  const updateDebitageUnitPrices = (patch: {
    panelPriceMad?: number;
    chantPricePerMlMad?: number;
  }) => {
    onUpdate((prev) => {
      const currentDeb = prev.debitage ?? createDefaultDebitageState();
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        debitage: {
          ...currentDeb,
          settings: {
            ...currentDeb.settings,
            ...patch,
          },
        },
      };
    });
  };

  const updateTranche = (
    index: number,
    patch: Partial<PaymentTrancheRecord>
  ) => {
    onUpdate((prev) => {
      const base = prev.payments?.tranches ?? createDefaultPayments().tranches;
      const next = base.map((item, idx) =>
        idx === index ? { ...item, ...patch } : item
      ) as [PaymentTrancheRecord, PaymentTrancheRecord, PaymentTrancheRecord];
      const totalPaid = next.reduce(
        (s, tr) => s + Math.max(0, Number(tr.paidAmount) || 0),
        0
      );
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        advancePaidMad: totalPaid,
        payments: { tranches: next },
      };
    });
  };

  const handlePrefillFromQuoteEstimates = () => {
    updateProfitability({
      marbleCostMad: Math.round(totals.marble.atelierCost),
      blauerCostMad: Math.round(totals.blauer.atelierCost),
      laborCostMad: Math.round(totals.installation.atelierCost),
      transportMiscCostMad: Math.round(totals.transport.atelierCost),
    });
  };

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const isProfit = profCalc.netProfitMad >= 0;

  return (
    <div className="space-y-6">
      {/* Obsidian Top Summary Header */}
      <section className="no-print bg-[#141311] text-[#F5F3EE] rounded-xl p-5 sm:p-6 border border-[#2A2823] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4AF37] font-medium">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>
                {t(
                  'Confidentiel atelier · Strictement masqué du Devis Client et du Contrat',
                  'خاص بالورشة فقط · لا يظهر أبداً في الدوفي أو العقد'
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#E8E4DA]" dir="ltr">
                {devis.client.reference}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              {t('Rentabilité Atelier & Suivi Paiements', 'الربح والتكاليف وتتبع الدفعات')}
            </h1>
            <p className="text-xs sm:text-sm text-[#B5B0A5] max-w-2xl">
              {t(
                'Comparez le prix de vente client aux coûts réels (bois + chant du Débitage, marbre, BLAUER, pose, transport) et suivez les encaissements 50% / 30% / 20%.',
                'قارن ثمن البيع للزبون مع التكاليف الحقيقية (الخشب والبانضة من التقطيع، الرخام، BLAUER، اليد العاملة والنقل) وتابع الدفعات 50% / 30% / 20%.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-[#1E1C18] border border-[#38352E] rounded-md px-2.5 py-1.5">
              <span className="text-[11px] text-[#A8A398]">{t('Statut :', 'الحالة :')}</span>
              <select
                value={status}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    updatedAt: new Date().toISOString(),
                    status: e.target.value as ProjectStatus,
                  }))
                }
                className="bg-transparent text-xs font-semibold text-[#D4AF37] focus:outline-none cursor-pointer"
              >
                {(['en_attente', 'confirme', 'en_fabrication', 'pose'] as ProjectStatus[]).map(
                  (st) => (
                    <option key={st} value={st} className="bg-[#141311] text-white">
                      {PROJECT_STATUS_META[st].labelAr} / {PROJECT_STATUS_META[st].labelFr}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="inline-flex items-center rounded-md border border-[#38352E] bg-[#1E1C18] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setWaMode('fr')}
                className={`px-2 py-1 rounded ${
                  waMode === 'fr' ? 'bg-[#D4AF37] text-[#141311] font-semibold' : 'text-[#B5B0A5]'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setWaMode('darija')}
                className={`px-2 py-1 rounded ${
                  waMode === 'darija'
                    ? 'bg-[#D4AF37] text-[#141311] font-semibold'
                    : 'text-[#B5B0A5]'
                }`}
              >
                دارجة
              </button>
            </div>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-md transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {'📲 إرسال واتساب للزبون'}
            </a>
          </div>
        </div>

        {/* 4 Live Financial KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#2A2823]">
          <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-3.5">
            <div className="text-[11px] text-[#A8A398]">
              {t('Prix de vente client (Total Devis)', 'ثمن البيع للزبون (مجموع الدوفي)')}
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-white mt-1" dir="ltr">
              {formatMAD(profCalc.clientSaleTotalMad)}
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5">
              {devis.client.name || t('Client non renseigné', 'زبون غير محدد')}
            </div>
          </div>

          <div className="bg-[#1E1C18] border border-[#2A2823] rounded-lg p-3.5">
            <div className="text-[11px] text-[#A8A398]">
              {t('Coût Total Projet (DH)', 'التكلفة الإجمالية للمشروع')}
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-[#E6C58D] mt-1" dir="ltr">
              {formatMAD(profCalc.totalProjectCostMad)}
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5 font-mono" dir="ltr">
              {t('Bois/Chant :', 'الخشب/الشون:')} {formatMAD(profCalc.effectiveWoodAndChantCostMad)}
            </div>
          </div>

          <div
            className={`rounded-lg p-3.5 border ${
              isProfit
                ? 'bg-[#16211A] border-[#22C55E]/50'
                : 'bg-[#2A1515] border-[#EF4444]/60'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className={isProfit ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}>
                {t('Bénéfice Net / الربح الصافي', 'الربح الصافي / Bénéfice Net')}
              </span>
              {isProfit ? (
                <TrendingUp className="w-3.5 h-3.5 text-[#4ADE80]" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5 text-[#F87171]" />
              )}
            </div>
            <div
              className={`text-xl font-mono font-bold tabular-nums mt-1 ${
                isProfit ? 'text-[#4ADE80]' : 'text-[#EF4444]'
              }`}
              dir="ltr"
            >
              {isProfit ? '+' : ''}
              {formatMAD(profCalc.netProfitMad)}
            </div>
            <div className="text-[11px] text-[#B5B0A5] mt-0.5 font-mono" dir="ltr">
              {t('Marge Nette :', 'نسبة الربح :')}{' '}
              <span className={isProfit ? 'text-[#D4AF37] font-semibold' : 'text-[#EF4444] font-semibold'}>
                {formatNumber(profCalc.netMarginPercent, 1)}%
              </span>
            </div>
          </div>

          <div className="bg-[#1E1C18] border border-[#D4AF37]/40 rounded-lg p-3.5">
            <div className="text-[11px] text-[#D4AF37]">
              {t('Encaissé / Reste à payer', 'المقبوض / الباقي')}
            </div>
            <div className="text-xl font-mono font-bold tabular-nums text-white mt-1" dir="ltr">
              {formatMAD(payCalc.totalPaidMad)}
            </div>
            <div className="text-[11px] text-[#E6C58D] mt-0.5 font-mono" dir="ltr">
              {t('Reste :', 'الباقي :')} {formatMAD(payCalc.remainingMad)} ({payCalc.progressPercent}%)
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Real Costs & Profitability Breakdown */}
        <section className="lg:col-span-6 bg-white border border-[#E5E3DD] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#141311] text-[#F5F3EE] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              <Wrench className="w-4 h-4 text-[#D4AF37]" />
              <span>{t('Coûts réels d’achat & production', 'تكاليف الشراء والإنتاج الحقيقية')}</span>
            </div>
            <button
              type="button"
              onClick={handlePrefillFromQuoteEstimates}
              className="text-[11px] font-medium text-[#D4AF37] hover:underline"
            >
              {t('Pré-remplir depuis estimations devis', 'ملء تلقائي من تقديرات الدوفي')}
            </button>
          </div>

          <div className="p-5 space-y-4">
            {/* Auto Wood + Chant Cost Card (Synced from Débitage) */}
            <div className="bg-[#FAF9F6] border border-[#DCD9D0] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1C1B18]">
                    {t('1. Coût matière Bois + Chant PVC (depuis Débitage)', '1. تكلفة الخشب والبانضة شون (من التقطيع)')}
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5 font-mono" dir="ltr">
                    {profCalc.totalSheetsCount} {t('panneau(x)', 'لوح')} ·{' '}
                    {formatNumber(profCalc.totalChantMl, 2)} ml {t('chant', 'شون')} ·{' '}
                    {t('Auto :', 'تلقائي :')} {formatMAD(profCalc.autoWoodAndChantCostMad)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoToDebitage}
                  className="text-xs font-medium text-[#9A6B32] hover:underline"
                >
                  {t('Ouvrir Débitage →', 'فتح التقطيع ←')}
                </button>
              </div>

              {profCalc.autoWoodAndChantCostMad === 0 && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[10px] font-medium text-[#57534A] mb-1">
                      {t('Prix panneau Débitage (DH)', 'ثمن اللوح الواحد (درهم)')}
                    </label>
                    <NumericInput
                      min={0}
                      minOnBlur={0}
                      fallbackOnBlur={0}
                      value={deb.settings.panelPriceMad ?? 0}
                      onChange={(val) => updateDebitageUnitPrices({ panelPriceMad: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#57534A] mb-1">
                      {t('Prix Chant PVC / ml (DH)', 'ثمن البانضة شون / م (درهم)')}
                    </label>
                    <NumericInput
                      min={0}
                      minOnBlur={0}
                      fallbackOnBlur={0}
                      value={deb.settings.chantPricePerMlMad ?? 0}
                      onChange={(val) => updateDebitageUnitPrices({ chantPricePerMlMad: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <div className="flex-1">
                  <label className="block text-[10px] font-medium text-[#57534A] mb-1">
                    {t('Coût Bois & Chant retenu (DH) — vide = auto Débitage', 'تكلفة الخشب والشون المعتمدة (درهم) — فارغ = تلقائي')}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <NullableNumericInput
                      min={0}
                      displayFallback={profCalc.autoWoodAndChantCostMad}
                      value={prof.woodAndChantCostOverride}
                      onChange={(val) => updateProfitability({ woodAndChantCostOverride: val })}
                      className="w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                    />
                    {profCalc.isWoodCostOverridden && (
                      <button
                        type="button"
                        onClick={() => updateProfitability({ woodAndChantCostOverride: null })}
                        title={t('Revenir au coût auto Débitage', 'العودة للحساب التلقائي')}
                        className="p-2 text-[#9A6B32] hover:bg-[#EFECE5] rounded-md"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Editable Supplier / Execution Costs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1B18] mb-1">
                  {t('2. Coût Marbre (DH)', '2. تكلفة الرخام (درهم)')}
                </label>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={prof.marbleCostMad}
                  onChange={(val) => updateProfitability({ marbleCostMad: val })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                />
                <div className="text-[11px] text-[#6E6A61] mt-1 font-mono" dir="ltr">
                  {t('Estimé devis :', 'تقدير الدوفي :')} {formatMAD(totals.marble.atelierCost)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B18] mb-1">
                  {t('3. Coût Accessoires BLAUER (DH)', '3. تكلفة إكسسوارات BLAUER (درهم)')}
                </label>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={prof.blauerCostMad}
                  onChange={(val) => updateProfitability({ blauerCostMad: val })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                />
                <div className="text-[11px] text-[#6E6A61] mt-1 font-mono" dir="ltr">
                  {t('Estimé devis :', 'تقدير الدوفي :')} {formatMAD(totals.blauer.atelierCost)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B18] mb-1">
                  {t("4. اليد العاملة / Main d'œuvre (DH)", "4. اليد العاملة / Main d'œuvre (DH)")}
                </label>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={prof.laborCostMad}
                  onChange={(val) => updateProfitability({ laborCostMad: val })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                />
                <div className="text-[11px] text-[#6E6A61] mt-1 font-mono" dir="ltr">
                  {t('Estimé pose devis :', 'تقدير التركيب بالدوفي :')} {formatMAD(totals.installation.atelierCost)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1B18] mb-1">
                  {t('5. التنقل والدولي / Transport & Livraison (DH)', '5. التنقل والدولي / Transport & Livraison (DH)')}
                </label>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={prof.transportMiscCostMad}
                  onChange={(val) => updateProfitability({ transportMiscCostMad: val })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                />
                <div className="text-[11px] text-[#6E6A61] mt-1 font-mono" dir="ltr">
                  {t('Estimé transport devis :', 'تقدير النقل بالدوفي :')} {formatMAD(totals.transport.atelierCost)}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                {t('Notes internes coûts / fournisseurs', 'ملاحظات داخلية حول التكاليف والموردين')}
              </label>
              <textarea
                rows={2}
                value={prof.notes ?? ''}
                onChange={(e) => updateProfitability({ notes: e.target.value })}
                placeholder={t(
                  'Ex: Facture marbrier, découpe CNC, poseurs...',
                  'مثال: فاتورة الرخام، تقطيع CNC، مصاريف التركيب...'
                )}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            {/* Live Bottom Summary Box */}
            <div className="bg-[#141311] text-[#F5F3EE] rounded-lg p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#B5B0A5]">{t('Prix de vente client', 'ثمن البيع للزبون')}</span>
                <span className="font-mono font-semibold text-white" dir="ltr">
                  {formatMAD(profCalc.clientSaleTotalMad)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#B5B0A5]">{t('Coût Total Projet', 'التكلفة الإجمالية للمشروع')}</span>
                <span className="font-mono font-semibold text-[#E6C58D]" dir="ltr">
                  - {formatMAD(profCalc.totalProjectCostMad)}
                </span>
              </div>
              <div className="border-t border-[#2A2823] pt-2.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm text-white">
                    {t('Bénéfice Net / الربح الصافي', 'الربح الصافي / Bénéfice Net')}
                  </div>
                  <div className="text-[11px] text-[#A8A398]">
                    {t('Marge nette sur chiffre d’affaires', 'نسبة الربح الصافي')}
                  </div>
                </div>
                <div className="text-end" dir="ltr">
                  <div
                    className={`text-lg font-mono font-bold tabular-nums ${
                      isProfit ? 'text-[#4ADE80]' : 'text-[#EF4444]'
                    }`}
                  >
                    {isProfit ? '+' : ''}
                    {formatMAD(profCalc.netProfitMad)}
                  </div>
                  <div
                    className={`text-xs font-mono font-semibold ${
                      isProfit ? 'text-[#D4AF37]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatNumber(profCalc.netMarginPercent, 1)}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: 50% / 30% / 20% Payment Schedule & Tracking */}
        <section className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#E5E3DD] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#141311] text-[#F5F3EE] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                <Wallet className="w-4 h-4 text-[#D4AF37]" />
                <span>
                  {t(
                    'Suivi des Paiements & Échéancier (50% / 30% / 20%)',
                    'تتبع الأداء وجدول الدفعات (50% / 30% / 20%)'
                  )}
                </span>
              </div>
              <span className="text-xs font-mono text-[#D4AF37]" dir="ltr">
                {payCalc.progressPercent}% {t('encaissé', 'مقبوض')}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-[#16A34A] font-mono tabular-nums" dir="ltr">
                    {t('Encaissé :', 'المقبوض :')} {formatMAD(payCalc.totalPaidMad)}
                  </span>
                  <span className="text-[#9A6B32] font-mono tabular-nums font-semibold" dir="ltr">
                    {t('Reste à payer / الباقي :', 'الباقي للأداء :')} {formatMAD(payCalc.remainingMad)}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#EFECE5] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#D4AF37] to-[#16A34A] transition-all duration-300"
                    style={{ width: `${payCalc.progressPercent}%` }}
                  />
                </div>
              </div>

              {/* 3 Official Tranches Cards */}
              <div className="space-y-3">
                {payCalc.tranches.map((tr, idx) => {
                  const labels = TRANCHE_LABELS[tr.record.id];
                  return (
                    <div
                      key={tr.record.id}
                      className={`border rounded-lg p-3.5 space-y-3 transition-colors ${
                        tr.isSettled
                          ? 'bg-[#F6FBF7] border-[#86EFAC]'
                          : 'bg-[#FAF9F6] border-[#E5E3DD]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            {tr.isSettled && (
                              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                            )}
                            <span className="text-xs font-bold text-[#1C1B18]">
                              {lang === 'ar' ? labels.ar : labels.fr}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#57534A] font-mono mt-0.5" dir="ltr">
                            {t('Montant tranche :', 'مبلغ الدفعة :')}{' '}
                            <strong className="text-[#1C1B18]">
                              {formatMAD(tr.expectedAmountMad)}
                            </strong>
                            {tr.remainingTrancheMad > 0 && (
                              <span className="text-[#9A6B32]">
                                {' '}
                                · {t('Reste :', 'الباقي :')} {formatMAD(tr.remainingTrancheMad)}
                              </span>
                            )}
                          </div>
                        </div>

                        {!tr.isSettled && tr.expectedAmountMad > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateTranche(idx, {
                                paidAmount: tr.expectedAmountMad,
                                date:
                                  tr.record.date || new Date().toISOString().slice(0, 10),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#141311] bg-[#D4AF37] hover:bg-[#C49A5C] rounded transition-colors"
                          >
                            <Banknote className="w-3 h-3" />
                            {t('Encaisser 100%', 'تحصيل 100%')}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <label className="block text-[10px] font-medium text-[#57534A] mb-1">
                            {t('Montant encaissé (DH)', 'المبلغ المقبوض (درهم)')}
                          </label>
                          <NumericInput
                            min={0}
                            minOnBlur={0}
                            fallbackOnBlur={0}
                            value={tr.record.paidAmount}
                            onChange={(val) => updateTranche(idx, { paidAmount: val })}
                            className="w-full px-2.5 py-1.5 font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-medium text-[#57534A] mb-1">
                            <Calendar className="w-3 h-3 inline me-1" />
                            {t('Date paiement', 'تاريخ الأداء')}
                          </label>
                          <input
                            type="date"
                            value={tr.record.date}
                            onChange={(e) => updateTranche(idx, { date: e.target.value })}
                            className="w-full px-2.5 py-1.5 font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-medium text-[#57534A] mb-1">
                            <CreditCard className="w-3 h-3 inline me-1" />
                            {t('Mode de paiement', 'طريقة الأداء')}
                          </label>
                          <select
                            value={tr.record.method}
                            onChange={(e) =>
                              updateTranche(idx, {
                                method: e.target.value as PaymentMethod,
                              })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
                          >
                            <option value="Espèces">{t('Espèces', 'نقداً / Espèces')}</option>
                            <option value="Virement">{t('Virement', 'تحويل بنكي / Virement')}</option>
                            <option value="Chèque">{t('Chèque', 'شيك / Chèque')}</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Totals Footer */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#EFECE5]">
                <div className="bg-[#FAF9F6] border border-[#E5E3DD] rounded-lg p-3">
                  <div className="text-[11px] text-[#57534A]">
                    {t('Total encaissé', 'مجموع المقبوضات')}
                  </div>
                  <div className="text-base font-mono font-bold text-[#16A34A] mt-0.5" dir="ltr">
                    {formatMAD(payCalc.totalPaidMad)}
                  </div>
                </div>
                <div className="bg-[#FAF9F6] border border-[#D4AF37]/60 rounded-lg p-3">
                  <div className="text-[11px] text-[#57534A]">
                    {t('Reste à payer / الباقي', 'الباقي للأداء / Reste')}
                  </div>
                  <div className="text-base font-mono font-bold text-[#1C1B18] mt-0.5" dir="ltr">
                    {formatMAD(payCalc.remainingMad)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* WhatsApp Message Preview Card */}
          <div className="bg-white border border-[#E5E3DD] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#1C1B18]">
                {t('Aperçu message WhatsApp Client (50/30/20)', 'معاينة رسالة واتساب للزبون')}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] rounded-md"
                >
                  {copiedWa ? (
                    <>
                      <Check className="w-3 h-3 text-[#16A34A]" />
                      {t('Copié', 'تم النسخ')}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      {t('Copier', 'نسخ')}
                    </>
                  )}
                </button>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-md"
                >
                  <MessageCircle className="w-3 h-3" />
                  {'📲 إرسال واتساب للزبون'}
                </a>
              </div>
            </div>
            <pre className="text-[11px] leading-relaxed text-[#57534A] bg-[#FAF9F6] border border-[#E5E3DD] rounded-lg p-3 whitespace-pre-wrap font-sans max-h-52 overflow-y-auto">
              {waMessage}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
};
