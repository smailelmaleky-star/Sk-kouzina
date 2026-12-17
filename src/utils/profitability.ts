import {
  createDefaultDebitageState,
  createDefaultPayments,
  createDefaultProfitability,
} from '../data/defaults';
import {
  DevisDocument,
  DevisTotals,
  PaymentTrancheRecord,
  ProjectStatus,
  TariffCatalog,
} from '../types/devis';
import {
  buildCaissonDebitageCards,
  buildDoorDebitageCards,
  computeDebitageSummary,
} from './debitage';

export interface ComputedProfitability {
  clientSaleTotalMad: number;
  autoWoodAndChantCostMad: number;
  isWoodCostOverridden: boolean;
  effectiveWoodAndChantCostMad: number;
  marbleCostMad: number;
  blauerCostMad: number;
  laborCostMad: number;
  transportMiscCostMad: number;
  totalProjectCostMad: number;
  netProfitMad: number;
  netMarginPercent: number;
  totalSheetsCount: number;
  totalChantMl: number;
}

export interface ComputedPaymentSummary {
  totalDueMad: number;
  tranches: Array<{
    record: PaymentTrancheRecord;
    expectedAmountMad: number;
    remainingTrancheMad: number;
    isSettled: boolean;
  }>;
  totalPaidMad: number;
  remainingMad: number;
  progressPercent: number;
}

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { labelFr: string; labelAr: string; badgeClass: string }
> = {
  en_attente: {
    labelFr: 'En attente',
    labelAr: 'قيد الدراسة',
    badgeClass: 'bg-[#F4F2EC] text-[#57534A] border-[#DCD9D0]',
  },
  confirme: {
    labelFr: 'Confirmé 50%',
    labelAr: 'مؤكد 50%',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  },
  en_fabrication: {
    labelFr: 'En fabrication',
    labelAr: 'في الورشة',
    badgeClass: 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]',
  },
  pose: {
    labelFr: 'Posé',
    labelAr: 'تم التركيب',
    badgeClass: 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]',
  },
};

export function computeProjectProfitability(
  devis: DevisDocument,
  tariffs: TariffCatalog,
  totals: DevisTotals
): ComputedProfitability {
  const deb = devis.debitage ?? createDefaultDebitageState();
  const settings = deb.settings;
  const caissonCards = buildCaissonDebitageCards(
    devis,
    tariffs,
    settings,
    deb.caissonOverrides ?? {}
  );
  const doorCards = buildDoorDebitageCards(
    devis,
    tariffs,
    settings,
    deb.doorOverrides ?? {}
  );
  const manualPieces = (deb.pieces ?? []).filter((p) => p.sourceType === 'manual');
  const includedPieces = [
    ...caissonCards.filter((c) => c.included).flatMap((c) => c.pieces),
    ...doorCards.filter((d) => d.included).map((d) => d.piece),
    ...manualPieces,
  ];
  const summary = computeDebitageSummary(includedPieces, settings);

  const prof = devis.profitability ?? createDefaultProfitability();
  const autoWoodAndChantCostMad = Math.round(summary.totalMaterialCostMad * 100) / 100;
  const isWoodCostOverridden =
    prof.woodAndChantCostOverride !== null &&
    prof.woodAndChantCostOverride !== undefined &&
    Number.isFinite(prof.woodAndChantCostOverride);
  const effectiveWoodAndChantCostMad = isWoodCostOverridden
    ? Math.max(0, Number(prof.woodAndChantCostOverride))
    : autoWoodAndChantCostMad;

  const marbleCostMad = Math.max(0, Number(prof.marbleCostMad) || 0);
  const blauerCostMad = Math.max(0, Number(prof.blauerCostMad) || 0);
  const laborCostMad = Math.max(0, Number(prof.laborCostMad) || 0);
  const transportMiscCostMad = Math.max(0, Number(prof.transportMiscCostMad) || 0);

  const totalProjectCostMad =
    effectiveWoodAndChantCostMad +
    marbleCostMad +
    blauerCostMad +
    laborCostMad +
    transportMiscCostMad;

  const clientSaleTotalMad = Math.round(totals.totalClientTTC);
  const netProfitMad = clientSaleTotalMad - totalProjectCostMad;
  const netMarginPercent =
    clientSaleTotalMad > 0 ? (netProfitMad / clientSaleTotalMad) * 100 : 0;

  return {
    clientSaleTotalMad,
    autoWoodAndChantCostMad,
    isWoodCostOverridden,
    effectiveWoodAndChantCostMad,
    marbleCostMad,
    blauerCostMad,
    laborCostMad,
    transportMiscCostMad,
    totalProjectCostMad,
    netProfitMad,
    netMarginPercent,
    totalSheetsCount: summary.totalSheetsCount,
    totalChantMl: summary.totalChantMl,
  };
}

export function computePaymentSummary(
  devis: DevisDocument,
  totalClientTTC: number
): ComputedPaymentSummary {
  const totalDueMad = Math.max(0, Math.round(totalClientTTC));
  const defaults = createDefaultPayments().tranches;
  const rawTranches = devis.payments?.tranches ?? defaults;

  const t1Expected = Math.round(totalDueMad * 0.5);
  const t2Expected = Math.round(totalDueMad * 0.3);
  const t3Expected = Math.max(0, totalDueMad - t1Expected - t2Expected);
  const expectedByIndex = [t1Expected, t2Expected, t3Expected];

  const rawTranchesSum = rawTranches.reduce(
    (s, r) => s + Math.max(0, Number(r?.paidAmount) || 0),
    0
  );
  const fallbackAdvance = Math.max(0, Number(devis.advancePaidMad) || 0);

  const tranches = defaults.map((def, idx) => {
    const rec: PaymentTrancheRecord = rawTranches[idx]
      ? { ...def, ...rawTranches[idx] }
      : def;
    const effectivePaid =
      idx === 0 && rawTranchesSum === 0 && fallbackAdvance > 0
        ? fallbackAdvance
        : Math.max(0, Number(rec.paidAmount) || 0);
    const expectedAmountMad = expectedByIndex[idx] ?? 0;
    const remainingTrancheMad = Math.max(0, expectedAmountMad - effectivePaid);
    return {
      record: { ...rec, paidAmount: effectivePaid },
      expectedAmountMad,
      remainingTrancheMad,
      isSettled: expectedAmountMad > 0 ? effectivePaid >= expectedAmountMad : effectivePaid > 0,
    };
  });

  const totalPaidMad = tranches.reduce(
    (s, t) => s + Math.max(0, Number(t.record.paidAmount) || 0),
    0
  );
  const remainingMad = Math.max(0, totalDueMad - totalPaidMad);
  const progressPercent =
    totalDueMad > 0 ? Math.min(100, Math.round((totalPaidMad / totalDueMad) * 100)) : 0;

  return {
    totalDueMad,
    tranches,
    totalPaidMad,
    remainingMad,
    progressPercent,
  };
}
