import {
  DebitageSheetSettings,
  DevisDocument,
  DevisTotals,
  TariffCatalog,
} from '../types/devis';
import { formatMAD, formatNumber } from './calculations';
import { DebitageSummaryTotals, WORK_TYPE_RULES, formatChantCode, inferWorkTypeFromDevis } from './debitage';

export function formatMoroccanPhoneForWa(rawPhone?: string): string {
  if (!rawPhone) return '';
  let digits = rawPhone.replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `212${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppHref(message: string, rawPhone?: string): string {
  const cleanPhone = formatMoroccanPhoneForWa(rawPhone);
  const encoded = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildClientWhatsAppMessage(
  devis: DevisDocument,
  totals: DevisTotals,
  tariffs: TariffCatalog,
  mode: 'fr' | 'darija'
): string {
  const total = Math.round(totals.totalClientTTC);
  const t1 = Math.round(total * 0.5);
  const t2 = Math.round(total * 0.3);
  const t3 = Math.max(0, total - t1 - t2);

  const clientName = devis.client.name?.trim() || (mode === 'darija' ? 'سيدي/سيدتي' : 'Cher(e) Client(e)');
  const ref = devis.client.reference || 'DEVIS';
  const delay = devis.client.deliveryDelay || '20 à 25 jours ouvrables';
  const workshopName = tariffs.workshopName?.trim() || 'Atelier Menuiserie';
  const workshopPhone = tariffs.workshopPhone?.trim() || '';

  const lotsLines: string[] = [];
  if (totals.caissons.clientPrice > 0) {
    lotsLines.push(
      mode === 'darija'
        ? `• الصناديق والهياكل: ${formatMAD(totals.caissons.clientPrice)}`
        : `• Caissons & structures : ${formatMAD(totals.caissons.clientPrice)}`
    );
  }
  if (devis.marble.enabled && totals.marble.clientPrice > 0) {
    lotsLines.push(
      mode === 'darija'
        ? `• الرخام وسطح العمل: ${formatMAD(totals.marble.clientPrice)}`
        : `• Plan de travail Marbre : ${formatMAD(totals.marble.clientPrice)}`
    );
  }
  if (totals.doors.clientPrice + totals.hinges.clientPrice > 0) {
    lotsLines.push(
      mode === 'darija'
        ? `• الأبواب والمفصلات: ${formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}`
        : `• Façades, portes & charnières : ${formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}`
    );
  }
  if (totals.blauer.clientPrice > 0) {
    lotsLines.push(
      mode === 'darija'
        ? `• إكسسوارات BLAUER: ${formatMAD(totals.blauer.clientPrice)}`
        : `• Accessoires BLAUER : ${formatMAD(totals.blauer.clientPrice)}`
    );
  }
  if (totals.installation.clientPrice + totals.transport.clientPrice > 0) {
    lotsLines.push(
      mode === 'darija'
        ? `• النقل والتركيب: ${formatMAD(totals.installation.clientPrice + totals.transport.clientPrice)}`
        : `• Transport & pose sur site : ${formatMAD(totals.installation.clientPrice + totals.transport.clientPrice)}`
    );
  }

  if (mode === 'darija') {
    return [
      `السلام عليكم ${clientName} 👋`,
      `معكم ورشة *${workshopName}* بخصوص مشروع *${devis.client.projectType}* (المرجع: *${ref}*).`,
      '',
      lotsLines.length > 0 ? '*تفاصيل العرض:*' : '',
      ...lotsLines,
      totals.discountAmount > 0 ? `• تخفيض خاص: - ${formatMAD(totals.discountAmount)}` : '',
      '',
      `💰 *المجموع الإجمالي: ${formatMAD(total)}*`,
      '',
      '📋 *شروط الأداء المعتمدة (50% / 30% / 20%):*',
      `1️⃣ 50% عند تأكيد الطلب: *${formatMAD(t1)}*`,
      `2️⃣ 30% عند التوصيل: *${formatMAD(t2)}*`,
      `3️⃣ 20% عند انتهاء التركيب: *${formatMAD(t3)}*`,
      '',
      `⏱️ *أجل التصنيع والتركيب:* ${delay}`,
      workshopPhone ? `📞 للتواصل أو تأكيد الطلب: ${workshopPhone}` : '',
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');
  }

  return [
    `Bonjour ${clientName} 👋`,
    `Voici le récapitulatif de votre devis *${workshopName}* pour votre projet *${devis.client.projectType}* (Réf : *${ref}*).`,
    '',
    lotsLines.length > 0 ? '*Détail des lots :*' : '',
    ...lotsLines,
    totals.discountAmount > 0 ? `• Remise accordée : - ${formatMAD(totals.discountAmount)}` : '',
    '',
    `💰 *Total Net à payer : ${formatMAD(total)}*`,
    '',
    '📋 *Modalités de règlement (50% / 30% / 20%) :*',
    `• 50% à la commande : *${formatMAD(t1)}*`,
    `• 30% à la livraison : *${formatMAD(t2)}*`,
    `• 20% à la fin de pose : *${formatMAD(t3)}*`,
    '',
    `⏱️ *Délai estimé :* ${delay}`,
    workshopPhone ? `📞 ${workshopName} — ${workshopPhone}` : `📞 ${workshopName}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildWorkshopCuttingWhatsAppMessage(
  devis: DevisDocument,
  summary: DebitageSummaryTotals,
  settings: DebitageSheetSettings
): string {
  const workType = devis.debitage?.workType ?? inferWorkTypeFromDevis(devis);
  const workRule = WORK_TYPE_RULES[workType];
  const ref = devis.client.reference || 'DEVIS';
  const clientName = devis.client.name?.trim() || 'Client';

  const lines: string[] = [
    `🪚 *FICHE DE DÉBITAGE ATELIER — ${ref}*`,
    `👤 Client : ${clientName} · Ouvrage : ${workRule.labelFr} / ${workRule.labelAr}`,
    `📐 Format plaque : ${settings.sheetLengthMm} × ${settings.sheetWidthMm} mm (+${settings.wastePercent}% chute) · E = ${settings.panelThicknessMm} mm`,
    '',
    `*📊 RÉCAPITULATIF PANNEAUX & CHANT (${summary.totalPiecesCount} pcs) :*`,
  ];

  for (const g of summary.groups) {
    lines.push(
      `• *${g.materialName}* : *${g.estimatedSheetsCount} plaque(s)* (${formatNumber(g.grossSurfaceM2, 2)} m²) · Chant : *${formatNumber(g.chantLinearMeters, 2)} ml*`
    );
  }

  lines.push('');
  lines.push(`*📏 LISTE DE DÉCOUPE (mm) :*`);

  for (const g of summary.groups) {
    lines.push(`— *${g.materialName}* —`);
    for (const p of g.pieces) {
      const chant = formatChantCode(p.chantLong, p.chantLarge);
      const chantTag = chant === 'Aucun' ? '' : ` · Chant ${chant}`;
      const noteTag = p.note ? ` (${p.note})` : '';
      lines.push(
        `• [${p.sourceLabel}] ${p.partName} : *${p.lengthMm} × ${p.widthMm} mm* × *${p.quantity}*${chantTag}${noteTag}`
      );
    }
  }

  return lines.join('\n');
}
