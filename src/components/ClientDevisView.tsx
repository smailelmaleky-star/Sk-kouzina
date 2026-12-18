import React, { useRef, useState } from 'react';
import { ArrowLeft, Download, Printer, ShieldCheck } from 'lucide-react';
import { DevisDocument, DevisTotals, TariffCatalog } from '../types/devis';
import {
  formatMAD,
  formatNumber,
  getBlauerUnitAtelierCost,
  getCaissonUnitAtelierCost,
  getDoorUnitAtelierCost,
} from '../utils/calculations';
import { getProjectTypeLabel, useLanguage } from '../utils/i18n';
import { buildClientWhatsAppMessage, buildWhatsAppHref } from '../utils/whatsapp';
import { SignatureAccentBar, SignatureColorDot } from './SignatureAccent';

interface ClientDevisViewProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totals: DevisTotals;
  canExportHtml?: boolean;
  subscriberAccentColor?: string;
  subscriberLabel?: string;
  onVerifyBeforeSensitiveAction?: () => Promise<boolean>;
  onBackToCalculator: () => void;
}

export const ClientDevisView: React.FC<ClientDevisViewProps> = ({
  devis,
  tariffs,
  totals,
  canExportHtml = false,
  subscriberAccentColor,
  subscriberLabel,
  onVerifyBeforeSensitiveAction,
  onBackToCalculator,
}) => {
  const [detailLevel, setDetailLevel] = useState<'detail' | 'lots'>('detail');
  const [showPhotos, setShowPhotos] = useState<boolean>(true);
  const [exportingHtml, setExportingHtml] = useState<boolean>(false);
  const articleRef = useRef<HTMLElement>(null);
  const { lang, t } = useLanguage();
  const [waMode, setWaMode] = useState<'fr' | 'darija'>(() =>
    lang === 'ar' ? 'darija' : 'fr'
  );

  const clientWaHref = buildWhatsAppHref(
    buildClientWhatsAppMessage(devis, totals, tariffs, waMode),
    devis.client.phone
  );

  const marginFactor = 1 + Math.max(0, devis.logistics.marginPercent) / 100;
  const selectedMarble =
    tariffs.marbles.find((m) => m.id === devis.marble.marbleId) ?? tariffs.marbles[0];

  const getHingeClientUnit = (type: string, fallback: number) => {
    const base = tariffs.hinges.find((h) => h.type === type)?.priceUnit ?? fallback;
    return Math.round(base * marginFactor);
  };

  const validUntilDate = (() => {
    const d = new Date(devis.client.date || Date.now());
    d.setDate(d.getDate() + (devis.client.validityDays || 15));
    return d.toLocaleDateString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-MA');
  })();

  const formattedDate = (() => {
    const d = new Date(devis.client.date || Date.now());
    return d.toLocaleDateString(lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-MA');
  })();

  const handleDownloadHtml = async () => {
    if (onVerifyBeforeSensitiveAction && !(await onVerifyBeforeSensitiveAction())) {
      return;
    }
    const articleEl = articleRef.current;
    if (!articleEl || exportingHtml) return;
    setExportingHtml(true);
    try {
      const clone = articleEl.cloneNode(true) as HTMLElement;

      // Embed images as inline data URLs so the exported HTML works completely offline
      const imgs = Array.from(clone.querySelectorAll('img'));
      await Promise.all(
        imgs.map(async (img) => {
          const src = img.getAttribute('src');
          if (!src || src.startsWith('data:')) return;
          try {
            const resp = await fetch(src);
            if (!resp.ok) return;
            const blob = await resp.blob();
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(new Error('read error'));
              reader.readAsDataURL(blob);
            });
            img.setAttribute('src', dataUrl);
          } catch {
            // Keep original src if fetch fails
          }
        })
      );

      // Collect compiled styles from active stylesheets
      const cssParts: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const rules = Array.from(sheet.cssRules || []);
          cssParts.push(rules.map((r) => r.cssText).join('\n'));
        } catch {
          // Skip external cross-origin stylesheets (e.g. Google Fonts)
        }
      }

      const safeRef = (devis.client.reference || 'Devis_SK_KOUZINA').replace(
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
        `${tariffs.workshopName} — ${devis.client.reference || 'Devis'}`
      );

      const htmlDoc = `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitle}</title>
  <style>
${cssParts.join('\n')}
    body { background: #F5F3EE; padding: 20px; font-family: ${
      lang === 'ar'
        ? "'Cairo', 'Segoe UI', Tahoma, sans-serif"
        : "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
    }; }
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
      link.download = `${safeRef}.html`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExportingHtml(false);
    }
  };

  return (
    <div className="space-y-4">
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
                'Vue Client sécurisée · Marge et coûts atelier masqués',
                'عرض الزبون آمن · هامش الربح وتكلفة الورشة مخفية'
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

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#57534A] cursor-pointer">
            <input
              type="checkbox"
              checked={showPhotos}
              onChange={(e) => setShowPhotos(e.target.checked)}
              className="w-4 h-4 accent-[#9A6B32] rounded"
            />
            {t('Photos produits', 'صور المنتجات')}
          </label>

          <div className="flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg">
            <button
              type="button"
              onClick={() => setDetailLevel('detail')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                detailLevel === 'detail'
                  ? 'bg-white text-[#1C1B18] shadow-xs'
                  : 'text-[#57534A] hover:text-[#1C1B18]'
              }`}
            >
              {t('Devis détaillé', 'عقد مفصّل')}
            </button>
            <button
              type="button"
              onClick={() => setDetailLevel('lots')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                detailLevel === 'lots'
                  ? 'bg-white text-[#1C1B18] shadow-xs'
                  : 'text-[#57534A] hover:text-[#1C1B18]'
              }`}
            >
              {t('Synthèse par lots', 'ملخص حسب الأقسام')}
            </button>
          </div>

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

          <div className="inline-flex items-center gap-1 bg-[#EFECE5] p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setWaMode('fr')}
              className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors ${
                waMode === 'fr'
                  ? 'bg-white text-[#1C1B18] shadow-xs'
                  : 'text-[#57534A] hover:text-[#1C1B18]'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setWaMode('darija')}
              className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors ${
                waMode === 'darija'
                  ? 'bg-white text-[#1C1B18] shadow-xs'
                  : 'text-[#57534A] hover:text-[#1C1B18]'
              }`}
            >
              دارجة
            </button>
            <a
              href={clientWaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {'📲 إرسال واتساب للزبون'}
            </a>
          </div>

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

      {/* Printable A4 Devis Document */}
      <article
        ref={articleRef}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="print-only-container bg-white border border-[#E5E3DD] rounded-lg max-w-[920px] mx-auto p-5 sm:p-10 text-[#1C1B18]"
      >
        {/* Header / Letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#1C1B18] pb-6">
          <div className="flex items-start gap-4">
            {tariffs.workshopLogoUrl && (
              <img
                src={tariffs.workshopLogoUrl}
                alt={tariffs.workshopName || 'Logo'}
                className="w-16 h-16 object-contain rounded-md border border-[#E5E3DD] bg-white p-1 shrink-0"
              />
            )}
            <div>
              <div className="font-display text-2xl font-bold tracking-tight text-[#1C1B18]">
                {tariffs.workshopName || tariffs.artisanFullName || t('Atelier Sur Mesure', 'ورشة النجارة')}
              </div>
              {(tariffs.workshopSubtitle || tariffs.artisanFullName) && (
                <div className="text-sm font-medium text-[#9A6B32] mt-0.5">
                  {tariffs.workshopSubtitle || tariffs.artisanFullName}
                </div>
              )}
              <div className="text-xs text-[#57534A] mt-2 space-y-0.5">
                {(tariffs.workshopAddress || tariffs.workshopCity) && (
                  <div>
                    {[tariffs.workshopAddress, tariffs.workshopCity]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
                {(tariffs.workshopPhone || tariffs.workshopEmail) && (
                  <div className="font-mono" dir="ltr">
                    {[
                      tariffs.workshopPhone ? `${t('Tél', 'الهاتف')} : ${tariffs.workshopPhone}` : '',
                      tariffs.workshopEmail,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
                {tariffs.workshopIce && (
                  <div className="font-mono text-[#6E6A61]">{tariffs.workshopIce}</div>
                )}
              </div>
            </div>
          </div>

          <div className="text-start sm:text-end">
            <div className="text-xs uppercase tracking-widest text-[#6E6A61] font-medium">
              {t('Devis Estimatif', 'بيان تقديري (Devis)')}
            </div>
            <div className="text-xl font-mono font-semibold text-[#1C1B18] mt-1">
              {devis.client.reference}
            </div>
            <div className="text-xs text-[#57534A] mt-2 space-y-0.5 font-mono">
              <div>
                {t('Date', 'التاريخ')} : {formattedDate}
              </div>
              <div>
                {t("Validité : jusqu'au", 'صالح إلى غاية')} {validUntilDate}
              </div>
            </div>
          </div>
        </header>

        {/* Client Info & Project Box */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-[#E5E3DD]">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6A61]">
              {t('Client / Destinataire', 'الزبون / المرسل إليه')}
            </div>
            <div className="text-base font-semibold text-[#1C1B18] mt-1">
              {devis.client.name || t('Client Particulier', 'زبون خاص')}
            </div>
            {devis.client.phone && (
              <div className="text-xs font-mono text-[#57534A] mt-0.5" dir="ltr">
                {devis.client.phone}
              </div>
            )}
            {devis.client.address && (
              <div className="text-xs text-[#57534A] mt-0.5">{devis.client.address}</div>
            )}
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6A61]">
              {t('Objet du projet', 'موضوع المشروع')}
            </div>
            <div className="text-sm font-semibold text-[#1C1B18] mt-1">
              {getProjectTypeLabel(devis.client.projectType, lang)}
            </div>
            {devis.client.clientNotes && (
              <p className="text-xs text-[#57534A] mt-1 leading-relaxed">
                {devis.client.clientNotes}
              </p>
            )}
          </div>
        </section>

        {/* Line Items Table */}
        <section className="py-6 overflow-x-auto">
          {detailLevel === 'detail' ? (
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1C1B18] text-[11px] font-semibold uppercase tracking-wider text-[#57534A]">
                  <th className="py-2.5 pe-3 text-start">{t('Désignation & Spécifications', 'البيان والمواصفات')}</th>
                  <th className="py-2.5 px-3 text-end">{t('Qté / Unité', 'الكمية / الوحدة')}</th>
                  <th className="py-2.5 px-3 text-end">{t('P.U.', 'ثمن الوحدة')}</th>
                  <th className="py-2.5 ps-3 text-end">{t('Total', 'المجموع')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-xs">
                {/* LOT 1: CAISSONS */}
                {devis.caissons.length > 0 && (
                  <>
                    <tr className="bg-[#F8F7F4]">
                      <td
                        colSpan={4}
                        className="py-2 px-2 font-semibold text-[#1C1B18] text-xs"
                      >
                        {t('01. Caissons & Structures Menuiserie', '01. الصناديق وهياكل النجارة')}
                      </td>
                    </tr>
                    {devis.caissons.map((c) => {
                      const mat = tariffs.materials.find((m) => m.id === c.materialId);
                      const presetImg = c.presetId
                        ? tariffs.caissonPresets.find((p) => p.id === c.presetId)?.imageUrl
                        : undefined;
                      const imgSrc = c.imageUrl ?? presetImg ?? mat?.imageUrl;
                      const unitClient = Math.round(
                        getCaissonUnitAtelierCost(c, tariffs) * marginFactor
                      );
                      return (
                        <tr key={c.id}>
                          <td className="py-2.5 pe-3">
                            <div className="flex items-center gap-2.5">
                              {showPhotos && imgSrc && (
                                <img
                                  src={imgSrc}
                                  alt={c.label}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded object-cover border border-[#DCD8CF] shrink-0"
                                />
                              )}
                              <div>
                                <div className="font-medium text-[#1C1B18]">{c.label}</div>
                                <div className="text-[11px] text-[#6E6A61]">
                                  {mat?.label ?? t('Mélaminé 18mm', 'ميلامين 18 ملم')} ·{' '}
                                  <span dir="ltr">
                                    {c.widthCm} × {c.heightCm} × {c.depthCm} cm
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap" dir="ltr">
                            {c.quantity} u
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap" dir="ltr">
                            {formatMAD(unitClient)}
                          </td>
                          <td className="py-2.5 ps-3 text-end font-mono font-medium tabular-nums whitespace-nowrap" dir="ltr">
                            {formatMAD(unitClient * c.quantity)}
                          </td>
                        </tr>
                      );
                    })}
                  </>
                )}

                {/* LOT 2: MARBRE */}
                {devis.marble.enabled && totals.marble.clientPrice > 0 && (
                  <>
                    <tr className="bg-[#F8F7F4]">
                      <td
                        colSpan={4}
                        className="py-2 px-2 font-semibold text-[#1C1B18] text-xs"
                      >
                        {t('02. Plan de travail & Marbrerie', '02. سطح العمل والرخام')}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pe-3">
                        <div className="flex items-center gap-2.5">
                          {showPhotos && selectedMarble?.imageUrl && (
                            <img
                              src={selectedMarble.imageUrl}
                              alt={selectedMarble.label}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded object-cover border border-[#DCD8CF] shrink-0"
                            />
                          )}
                          <div>
                            <div className="font-medium text-[#1C1B18]">
                              {selectedMarble?.label ?? t('Plan de travail pierre', 'سطح عمل رخام/كوارتز')} (
                              {selectedMarble?.origin})
                            </div>
                            <div className="text-[11px] text-[#6E6A61]">
                              {t('Surface totale facturée :', 'المساحة الإجمالية المفوترة:')}{' '}
                              <span dir="ltr">{formatNumber(totals.marble.billedSurfaceM2, 2)} m²</span> ·{' '}
                              {t('Chant poli :', 'الحافة المصقولة:')}{' '}
                              <span dir="ltr">{devis.marble.chantMl} ml</span> · {t('Plinthe :', 'البلينت:')}{' '}
                              <span dir="ltr">{devis.marble.plintheMl} ml</span> ·{' '}
                              {t('Découpes :', 'الفتحات:')} {devis.marble.decoupeEvierQty} {t('évier', 'حوض')},{' '}
                              {devis.marble.decoupePlaqueQty} {t('plaque', 'بلاك')}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                        {t('1 Ens.', '1 مجموعة')}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap" dir="ltr">
                        {formatMAD(totals.marble.clientPrice)}
                      </td>
                      <td className="py-2.5 ps-3 text-end font-mono font-medium tabular-nums whitespace-nowrap" dir="ltr">
                        {formatMAD(totals.marble.clientPrice)}
                      </td>
                    </tr>
                  </>
                )}

                {/* LOT 3: FAÇADES & CHARNIÈRES */}
                {(devis.doors.length > 0 || totals.hinges.clientPrice > 0) && (
                  <>
                    <tr className="bg-[#F8F7F4]">
                      <td
                        colSpan={4}
                        className="py-2 px-2 font-semibold text-[#1C1B18] text-xs"
                      >
                        {t(
                          '03. Façades, Portes & Quincaillerie de ferrage',
                          '03. الواجهات والأبواب ومفصلات التثبيت'
                        )}
                      </td>
                    </tr>
                    {devis.doors.map((d) => {
                      const mat = tariffs.materials.find((m) => m.id === d.materialId);
                      const presetImg = d.presetId
                        ? tariffs.doorPresets?.find((p) => p.id === d.presetId)?.imageUrl
                        : undefined;
                      const imgSrc = d.imageUrl ?? presetImg ?? mat?.imageUrl;
                      const unitClient = Math.round(
                        getDoorUnitAtelierCost(d, tariffs) * marginFactor
                      );
                      return (
                        <tr key={d.id}>
                          <td className="py-2.5 pe-3">
                            <div className="flex items-center gap-2.5">
                              {showPhotos && imgSrc && (
                                <img
                                  src={imgSrc}
                                  alt={d.label}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded object-cover border border-[#DCD8CF] shrink-0"
                                />
                              )}
                              <div>
                                <div className="font-medium text-[#1C1B18]">{d.label}</div>
                                <div className="text-[11px] text-[#6E6A61]">
                                  {d.code ? `${t('Réf.', 'مرجع')} ${d.code} · ` : ''}
                                  {mat?.label} ·{' '}
                                  <span dir="ltr">
                                    {d.widthCm} × {d.heightCm} cm
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap" dir="ltr">
                            {d.quantity} u
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap" dir="ltr">
                            {formatMAD(unitClient)}
                          </td>
                          <td className="py-2.5 ps-3 text-end font-mono font-medium tabular-nums whitespace-nowrap" dir="ltr">
                            {formatMAD(unitClient * d.quantity)}
                          </td>
                        </tr>
                      );
                    })}

                    {totals.hinges.sambleQty > 0 && (
                      <tr>
                        <td className="py-2 pe-3">
                          <div className="font-medium text-[#1C1B18]">
                            {t(
                              'Charnières hydrauliques Samble (Droite · amorties)',
                              'مفصلات هيدروليك سامبل (مستقيمة بفرملة)'
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {totals.hinges.sambleQty} pcs
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(getHingeClientUnit('samble', 35))}
                        </td>
                        <td className="py-2 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(
                            totals.hinges.sambleQty * getHingeClientUnit('samble', 35)
                          )}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.demiCoudeQty > 0 && (
                      <tr>
                        <td className="py-2 pe-3">
                          <div className="font-medium text-[#1C1B18]">
                            {t(
                              'Charnières hydrauliques Demi-Coudées (amorties)',
                              'مفصلات هيدروليك نصف معوجة (بفرملة)'
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {totals.hinges.demiCoudeQty} pcs
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(getHingeClientUnit('demi_coude', 38))}
                        </td>
                        <td className="py-2 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(
                            totals.hinges.demiCoudeQty * getHingeClientUnit('demi_coude', 38)
                          )}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.coudeQty > 0 && (
                      <tr>
                        <td className="py-2 pe-3">
                          <div className="font-medium text-[#1C1B18]">
                            {t(
                              'Charnières hydrauliques Coudées (Encastrées · amorties)',
                              'مفصلات هيدروليك معوجة داخلة (بفرملة)'
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {totals.hinges.coudeQty} pcs
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(getHingeClientUnit('coude', 42))}
                        </td>
                        <td className="py-2 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(totals.hinges.coudeQty * getHingeClientUnit('coude', 42))}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.verinQty > 0 && (
                      <tr>
                        <td className="py-2 pe-3">
                          <div className="font-medium text-[#1C1B18]">
                            {t(
                              'Compas / Vérins hydrauliques pour portes abattantes',
                              'جاك هيدروليك للأبواب القلابة'
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {totals.hinges.verinQty} pcs
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(getHingeClientUnit('verin', 145))}
                        </td>
                        <td className="py-2 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(totals.hinges.verinQty * getHingeClientUnit('verin', 145))}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.coulisseQty > 0 && (
                      <tr>
                        <td className="py-2 pe-3">
                          <div className="font-medium text-[#1C1B18]">
                            {t(
                              'Coulisses télescopiques Soft-Close (sortie totale)',
                              'سكك تيليسكوب Soft-Close للأدراج (فتح كامل)'
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums">
                          {totals.hinges.coulisseQty} {t('paires', 'زوج')}
                        </td>
                        <td className="py-2 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(getHingeClientUnit('coulisse', 185))}
                        </td>
                        <td className="py-2 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(
                            totals.hinges.coulisseQty * getHingeClientUnit('coulisse', 185)
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                )}

                {/* LOT 4: ACCESSOIRES BLAUER */}
                {devis.blauer.length > 0 && (
                  <>
                    <tr className="bg-[#F8F7F4]">
                      <td
                        colSpan={4}
                        className="py-2 px-2 font-semibold text-[#1C1B18] text-xs"
                      >
                        {t('04. Accessoires & Équipements BLAUER', '04. إكسسوارات ومعدات BLAUER')}
                      </td>
                    </tr>
                    {devis.blauer.map((b) => {
                      const accImg = tariffs.blauerAccessories.find(
                        (a) => a.id === b.accessoryId
                      )?.imageUrl;
                      const imgSrc = b.imageUrl ?? accImg;
                      const unitClient = Math.round(
                        getBlauerUnitAtelierCost(b, tariffs) * marginFactor
                      );
                      return (
                        <tr key={b.id}>
                          <td className="py-2.5 pe-3">
                            <div className="flex items-center gap-2.5">
                              {showPhotos && imgSrc && (
                                <img
                                  src={imgSrc}
                                  alt={b.label}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded object-cover border border-[#DCD8CF] shrink-0"
                                />
                              )}
                              <div>
                                <div className="font-medium text-[#1C1B18]">{b.label}</div>
                                <div className="text-[11px] font-mono text-[#6E6A61]">
                                  {t('Réf.', 'مرجع')} {b.code}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                            {b.quantity} {b.unit}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap" dir="ltr">
                            {formatMAD(unitClient)}
                          </td>
                          <td className="py-2.5 ps-3 text-end font-mono font-medium tabular-nums whitespace-nowrap" dir="ltr">
                            {formatMAD(unitClient * b.quantity)}
                          </td>
                        </tr>
                      );
                    })}
                  </>
                )}

                {/* LOT 5: POSE & TRANSPORT */}
                {(totals.installation.clientPrice > 0 || totals.transport.clientPrice > 0) && (
                  <>
                    <tr className="bg-[#F8F7F4]">
                      <td
                        colSpan={4}
                        className="py-2 px-2 font-semibold text-[#1C1B18] text-xs"
                      >
                        {t('05. Installation, Pose & Livraison', '05. التركيب والتثبيت والتوصيل')}
                      </td>
                    </tr>
                    {totals.installation.clientPrice > 0 && (
                      <tr>
                        <td className="py-2.5 pe-3 font-medium text-[#1C1B18]">
                          {t(
                            'Pose, réglage des façades et mise en service sur chantier',
                            'التركيب وضبط الأبواب والتشغيل في عين المكان'
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono">
                          {t('1 Forfait', '1 باقة')}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(totals.installation.clientPrice)}
                        </td>
                        <td className="py-2.5 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(totals.installation.clientPrice)}
                        </td>
                      </tr>
                    )}
                    {totals.transport.clientPrice > 0 && (
                      <tr>
                        <td className="py-2.5 pe-3 font-medium text-[#1C1B18]">
                          {t('Transport & manutention', 'النقل والشحن')}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono">
                          {t('1 Forfait', '1 باقة')}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums" dir="ltr">
                          {formatMAD(totals.transport.clientPrice)}
                        </td>
                        <td className="py-2.5 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                          {formatMAD(totals.transport.clientPrice)}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          ) : (
            /* VUE SYNTHÈSE PAR LOTS */
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1C1B18] text-[11px] font-semibold uppercase tracking-wider text-[#57534A]">
                  <th className="py-2.5 pe-3 text-start">{t('Lot / Prestation', 'القسم / الخدمة')}</th>
                  <th className="py-2.5 px-3 text-start">{t('Consistance', 'التفاصيل')}</th>
                  <th className="py-2.5 ps-3 text-end">{t('Montant', 'المبلغ')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-xs">
                {totals.caissons.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pe-3 font-semibold text-[#1C1B18]">
                      {t('01. Caissons & Structures sur mesure', '01. الصناديق والهياكل حسب القياس')}
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {devis.caissons.reduce((s, c) => s + c.quantity, 0)}{' '}
                      {t('modules fabriqués en atelier', 'وحدة مصنّعة في الورشة')}
                    </td>
                    <td className="py-3 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                      {formatMAD(totals.caissons.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.marble.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pe-3 font-semibold text-[#1C1B18]">
                      {t('02. Plan de travail & Marbrerie', '02. سطح العمل والرخام')}
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {selectedMarble?.label} ·{' '}
                      <span dir="ltr">{formatNumber(totals.marble.billedSurfaceM2, 2)} m²</span>{' '}
                      {t('avec façonnage & découpes', 'مع الصقل والفتحات')}
                    </td>
                    <td className="py-3 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                      {formatMAD(totals.marble.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.doors.clientPrice + totals.hinges.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pe-3 font-semibold text-[#1C1B18]">
                      {t('03. Façades, Portes & Quincaillerie', '03. الواجهات والأبواب والمفصلات')}
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {totals.doors.totalDoorsCount} {t('portes', 'باب')} (
                      <span dir="ltr">{formatNumber(totals.doors.totalSurfaceM2, 2)} m²</span>){' '}
                      {t('+ charnières amorties & coulisses', '+ مفصلات بفرملة وسكك')}
                    </td>
                    <td className="py-3 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                      {formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.blauer.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pe-3 font-semibold text-[#1C1B18]">
                      {t('04. Équipements & Accessoires BLAUER', '04. تجهيزات وإكسسوارات BLAUER')}
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {devis.blauer.reduce((s, b) => s + b.quantity, 0)}{' '}
                      {t("accessoires d'aménagement BLAUER", 'إكسسوار تجهيز BLAUER')}
                    </td>
                    <td className="py-3 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                      {formatMAD(totals.blauer.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.installation.clientPrice + totals.transport.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pe-3 font-semibold text-[#1C1B18]">
                      {t('05. Livraison & Pose sur chantier', '05. التوصيل والتركيب في الورش')}
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {t('Transport, montage et ajustements finaux', 'النقل والتركيب والضبط النهائي')}
                    </td>
                    <td className="py-3 ps-3 text-end font-mono font-medium tabular-nums" dir="ltr">
                      {formatMAD(totals.installation.clientPrice + totals.transport.clientPrice)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </section>

        {/* Financial Summary & Conditions */}
        <section className="print-break-inside-avoid pt-4 border-t border-[#1C1B18] grid grid-cols-1 sm:grid-cols-2 gap-8">
          <div className="space-y-2 text-xs text-[#57534A]">
            <div>
              <span className="font-semibold text-[#1C1B18]">
                {t('Délai de réalisation :', 'مدة الإنجاز:')}{' '}
              </span>
              {devis.client.deliveryDelay}
            </div>
            <div>
              <span className="font-semibold text-[#1C1B18]">
                {t('Conditions de paiement :', 'شروط الأداء:')}{' '}
              </span>
              {devis.client.paymentTerms}
            </div>
            <p className="text-[11px] text-[#6E6A61] pt-2 leading-relaxed">
              {t(
                `Ce devis est établi sur la base des dimensions préliminaires. Les cotes définitives seront relevées par notre technicien ${tariffs.workshopName ? `${tariffs.workshopName} ` : ''}avant lancement en fabrication.`,
                `تم إعداد هذا البيان التقديري بناءً على المقاسات الأولية. سيتم أخذ المقاسات النهائية من طرف التقني ${tariffs.workshopName ? `(${tariffs.workshopName}) ` : ''}قبل الشروع في التصنيع.`
              )}
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-[#57534A]">
              <span>
                {devis.logistics.tvaPercent > 0
                  ? t('Total Brut HT', 'المجموع الخام (HT)')
                  : t('Sous-total', 'المجموع الفرعي')}
              </span>
              <span className="font-mono tabular-nums" dir="ltr">
                {formatMAD(totals.subtotalClientBrutHT)}
              </span>
            </div>

            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-[#9A6B32]">
                <span>
                  {devis.logistics.discountLabel || t('Remise commerciale', 'تخفيض تجاري')}
                </span>
                <span className="font-mono tabular-nums" dir="ltr">
                  - {formatMAD(totals.discountAmount)}
                </span>
              </div>
            )}

            {devis.logistics.tvaPercent > 0 && (
              <>
                <div className="flex justify-between text-[#57534A] pt-1 border-t border-[#EFECE5]">
                  <span>{t('Total Net HT', 'الصافي بدون ضريبة (HT)')}</span>
                  <span className="font-mono tabular-nums" dir="ltr">
                    {formatMAD(totals.totalClientNetHT)}
                  </span>
                </div>
                <div className="flex justify-between text-[#57534A]">
                  <span>
                    {t('TVA', 'الضريبة')} ({devis.logistics.tvaPercent}%)
                  </span>
                  <span className="font-mono tabular-nums" dir="ltr">
                    {formatMAD(totals.tvaAmount)}
                  </span>
                </div>
              </>
            )}

            <div className="flex justify-between items-baseline pt-3 border-t-2 border-[#1C1B18] text-base font-bold text-[#1C1B18]">
              <span>
                {devis.logistics.tvaPercent > 0
                  ? t('TOTAL CLIENT TTC', 'المجموع الإجمالي (TTC)')
                  : t('TOTAL CLIENT NET', 'المجموع الإجمالي للزبون')}
              </span>
              <span className="text-xl font-mono tabular-nums text-[#1C1B18]" dir="ltr">
                {formatMAD(totals.totalClientTTC)}
              </span>
            </div>

            <div className="mt-2 pt-2.5 border-t border-[#E5E3DD] space-y-1.5 text-sm">
              <div className="flex justify-between text-[#16A34A]">
                <span className="font-medium">
                  {t('Avance reçue / التسبيق المدفوع', 'التسبيق المدفوع / Avance reçue')}
                </span>
                <span className="font-mono font-semibold tabular-nums" dir="ltr">
                  - {formatMAD(totals.advancePaidMad)}
                </span>
              </div>
              <div className="flex justify-between items-baseline bg-[#FAF9F6] border border-[#D4AF37]/60 rounded-md px-3 py-2 text-[#1C1B18] font-bold">
                <span>
                  {t('Reste à payer / الباقي بذمة الزبون', 'الباقي بذمة الزبون / Reste à payer')}
                </span>
                <span className="text-lg font-mono tabular-nums text-[#9A6B32]" dir="ltr">
                  {formatMAD(totals.remainingToPayMad)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Signatures */}
        <footer className="print-break-inside-avoid mt-12 pt-6 border-t border-[#E5E3DD] grid grid-cols-2 gap-8 text-xs">
          <div>
            <div className="font-semibold text-[#1C1B18]">
              {t('Bon pour accord — Le Client', 'موافقة الزبون')}
            </div>
            <div className="text-[11px] text-[#6E6A61] mt-0.5">
              {t(
                'Date et signature précédée de la mention « Lu et approuvé »',
                'التاريخ والتوقيع مسبوقاً بعبارة « قُرئ وصودق عليه »'
              )}
            </div>
            <div className="h-20 mt-3 border border-dashed border-[#D6D3C9] rounded" />
          </div>
          <div className="text-end">
            <div className="font-semibold text-[#1C1B18]">
              {t('Pour', 'عن')} {tariffs.workshopName || tariffs.artisanFullName || t('l’Atelier', 'الورشة')}
            </div>
            <div className="text-[11px] text-[#6E6A61] mt-0.5">
              {tariffs.workshopCity || tariffs.workshopAddress
                ? `${t('Direction & Atelier', 'الإدارة والورشة')} · ${tariffs.workshopCity || tariffs.workshopAddress}`
                : t('Direction & Atelier', 'الإدارة والورشة')}
            </div>
            <div className="h-20 mt-3 border border-dashed border-[#D6D3C9] rounded" />
          </div>
        </footer>
      </article>
    </div>
  );
};
