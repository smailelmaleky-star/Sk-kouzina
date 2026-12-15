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

interface ClientDevisViewProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totals: DevisTotals;
  onBackToCalculator: () => void;
}

export const ClientDevisView: React.FC<ClientDevisViewProps> = ({
  devis,
  tariffs,
  totals,
  onBackToCalculator,
}) => {
  const [detailLevel, setDetailLevel] = useState<'detail' | 'lots'>('detail');
  const [showPhotos, setShowPhotos] = useState<boolean>(true);
  const [exportingHtml, setExportingHtml] = useState<boolean>(false);
  const articleRef = useRef<HTMLElement>(null);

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
    return d.toLocaleDateString('fr-MA');
  })();

  const formattedDate = (() => {
    const d = new Date(devis.client.date || Date.now());
    return d.toLocaleDateString('fr-MA');
  })();

  const handleDownloadHtml = async () => {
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
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitle}</title>
  <style>
${cssParts.join('\n')}
    body { background: #F5F3EE; padding: 20px; font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; }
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
      <div className="no-print flex flex-wrap items-center justify-between gap-4 bg-white border border-[#E5E3DD] rounded-lg px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToCalculator}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] rounded-md"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour au calculateur
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#16A34A]">
            <ShieldCheck className="w-4 h-4" />
            <span>Vue Client sécurisée · Marge et coûts atelier masqués</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#57534A] cursor-pointer">
            <input
              type="checkbox"
              checked={showPhotos}
              onChange={(e) => setShowPhotos(e.target.checked)}
              className="w-4 h-4 accent-[#9A6B32] rounded"
            />
            Photos produits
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
              Devis détaillé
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
              Synthèse par lots
            </button>
          </div>

          <button
            type="button"
            disabled={exportingHtml}
            onClick={() => void handleDownloadHtml()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] border border-[#DCD9D0] disabled:opacity-50 rounded-md whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#9A6B32]" />
            {exportingHtml ? 'Export...' : 'Télécharger HTML'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#9A6B32] hover:bg-[#7D5524] rounded-md whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimer / PDF
          </button>
        </div>
      </div>

      {/* Printable A4 Devis Document */}
      <article
        ref={articleRef}
        className="print-only-container bg-white border border-[#E5E3DD] rounded-lg max-w-[920px] mx-auto p-5 sm:p-10 text-[#1C1B18]"
      >
        {/* Header / Letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-[#1C1B18] pb-6">
          <div>
            <div className="font-display text-2xl font-bold tracking-tight text-[#1C1B18]">
              {tariffs.workshopName}
            </div>
            <div className="text-sm font-medium text-[#9A6B32] mt-0.5">
              {tariffs.workshopSubtitle}
            </div>
            <div className="text-xs text-[#57534A] mt-2 space-y-0.5">
              <div>{tariffs.workshopAddress}</div>
              <div className="font-mono">
                Tél : {tariffs.workshopPhone} · {tariffs.workshopEmail}
              </div>
              <div className="font-mono text-[#6E6A61]">{tariffs.workshopIce}</div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs uppercase tracking-widest text-[#6E6A61] font-medium">
              Devis Estimatif
            </div>
            <div className="text-xl font-mono font-semibold text-[#1C1B18] mt-1">
              {devis.client.reference}
            </div>
            <div className="text-xs text-[#57534A] mt-2 space-y-0.5 font-mono">
              <div>Date : {formattedDate}</div>
              <div>Validité : jusqu&apos;au {validUntilDate}</div>
            </div>
          </div>
        </header>

        {/* Client Info & Project Box */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-[#E5E3DD]">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6A61]">
              Client / Destinataire
            </div>
            <div className="text-base font-semibold text-[#1C1B18] mt-1">
              {devis.client.name || 'Client Particulier'}
            </div>
            {devis.client.phone && (
              <div className="text-xs font-mono text-[#57534A] mt-0.5">{devis.client.phone}</div>
            )}
            {devis.client.address && (
              <div className="text-xs text-[#57534A] mt-0.5">{devis.client.address}</div>
            )}
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6A61]">
              Objet du projet
            </div>
            <div className="text-sm font-semibold text-[#1C1B18] mt-1">
              {devis.client.projectType}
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
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1C1B18] text-[11px] font-semibold uppercase tracking-wider text-[#57534A]">
                  <th className="py-2.5 pr-3">Désignation &amp; Spécifications</th>
                  <th className="py-2.5 px-3 text-right">Qté / Unité</th>
                  <th className="py-2.5 px-3 text-right">P.U.</th>
                  <th className="py-2.5 pl-3 text-right">Total</th>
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
                        01. Caissons &amp; Structures Menuiserie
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
                          <td className="py-2.5 pr-3">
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
                                  {mat?.label ?? 'Mélaminé 18mm'} · {c.widthCm} × {c.heightCm} ×{' '}
                                  {c.depthCm} cm
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {c.quantity} u
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatMAD(unitClient)}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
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
                        02. Plan de travail &amp; Marbrerie
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3">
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
                              {selectedMarble?.label ?? 'Plan de travail pierre'} (
                              {selectedMarble?.origin})
                            </div>
                            <div className="text-[11px] text-[#6E6A61]">
                              Surface totale facturée :{' '}
                              {formatNumber(totals.marble.billedSurfaceM2, 2)} m² · Chant poli :{' '}
                              {devis.marble.chantMl} ml · Plinthe : {devis.marble.plintheMl} ml ·
                              Découpes : {devis.marble.decoupeEvierQty} évier,{' '}
                              {devis.marble.decoupePlaqueQty} plaque
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        1 Ens.
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatMAD(totals.marble.clientPrice)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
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
                        03. Façades, Portes &amp; Quincaillerie de ferrage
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
                          <td className="py-2.5 pr-3">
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
                                  {d.code ? `Réf. ${d.code} · ` : ''}
                                  {mat?.label} · {d.widthCm} × {d.heightCm} cm
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {d.quantity} u
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatMAD(unitClient)}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
                            {formatMAD(unitClient * d.quantity)}
                          </td>
                        </tr>
                      );
                    })}

                    {totals.hinges.sambleQty > 0 && (
                      <tr>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-[#1C1B18]">
                            Charnières hydrauliques Samble (Droite · amorties)
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totals.hinges.sambleQty} pcs
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatMAD(getHingeClientUnit('samble', 35))}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono font-medium tabular-nums">
                          {formatMAD(
                            totals.hinges.sambleQty * getHingeClientUnit('samble', 35)
                          )}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.demiCoudeQty > 0 && (
                      <tr>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-[#1C1B18]">
                            Charnières hydrauliques Demi-Coudées (amorties)
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totals.hinges.demiCoudeQty} pcs
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatMAD(getHingeClientUnit('demi_coude', 38))}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono font-medium tabular-nums">
                          {formatMAD(
                            totals.hinges.demiCoudeQty * getHingeClientUnit('demi_coude', 38)
                          )}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.coudeQty > 0 && (
                      <tr>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-[#1C1B18]">
                            Charnières hydrauliques Coudées (Encastrées · amorties)
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totals.hinges.coudeQty} pcs
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatMAD(getHingeClientUnit('coude', 42))}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono font-medium tabular-nums">
                          {formatMAD(totals.hinges.coudeQty * getHingeClientUnit('coude', 42))}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.verinQty > 0 && (
                      <tr>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-[#1C1B18]">
                            Compas / Vérins hydrauliques pour portes abattantes
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totals.hinges.verinQty} pcs
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatMAD(getHingeClientUnit('verin', 145))}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono font-medium tabular-nums">
                          {formatMAD(totals.hinges.verinQty * getHingeClientUnit('verin', 145))}
                        </td>
                      </tr>
                    )}

                    {totals.hinges.coulisseQty > 0 && (
                      <tr>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-[#1C1B18]">
                            Coulisses télescopiques Soft-Close (sortie totale)
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {totals.hinges.coulisseQty} paires
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatMAD(getHingeClientUnit('coulisse', 185))}
                        </td>
                        <td className="py-2 pl-3 text-right font-mono font-medium tabular-nums">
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
                        04. Accessoires &amp; Équipements BLAUER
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
                          <td className="py-2.5 pr-3">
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
                                  Réf. {b.code}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {b.quantity} {b.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatMAD(unitClient)}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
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
                        05. Installation, Pose &amp; Livraison
                      </td>
                    </tr>
                    {totals.installation.clientPrice > 0 && (
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-[#1C1B18]">
                          Pose, réglage des façades et mise en service sur chantier
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">1 Forfait</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatMAD(totals.installation.clientPrice)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums">
                          {formatMAD(totals.installation.clientPrice)}
                        </td>
                      </tr>
                    )}
                    {totals.transport.clientPrice > 0 && (
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-[#1C1B18]">
                          Transport &amp; manutention
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">1 Forfait</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatMAD(totals.transport.clientPrice)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono font-medium tabular-nums">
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
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1C1B18] text-[11px] font-semibold uppercase tracking-wider text-[#57534A]">
                  <th className="py-2.5 pr-3">Lot / Prestation</th>
                  <th className="py-2.5 px-3">Consistance</th>
                  <th className="py-2.5 pl-3 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-xs">
                {totals.caissons.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#1C1B18]">
                      01. Caissons &amp; Structures sur mesure
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {devis.caissons.reduce((s, c) => s + c.quantity, 0)} modules fabriqués en
                      atelier
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium tabular-nums">
                      {formatMAD(totals.caissons.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.marble.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#1C1B18]">
                      02. Plan de travail &amp; Marbrerie
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {selectedMarble?.label} · {formatNumber(totals.marble.billedSurfaceM2, 2)} m²
                      avec façonnage &amp; découpes
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium tabular-nums">
                      {formatMAD(totals.marble.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.doors.clientPrice + totals.hinges.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#1C1B18]">
                      03. Façades, Portes &amp; Quincaillerie
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {totals.doors.totalDoorsCount} portes (
                      {formatNumber(totals.doors.totalSurfaceM2, 2)} m²) + charnières amorties &amp;
                      coulisses
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium tabular-nums">
                      {formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.blauer.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#1C1B18]">
                      04. Équipements &amp; Accessoires BLAUER
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      {devis.blauer.reduce((s, b) => s + b.quantity, 0)} accessoires d&apos;aménagement
                      BLAUER
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium tabular-nums">
                      {formatMAD(totals.blauer.clientPrice)}
                    </td>
                  </tr>
                )}
                {totals.installation.clientPrice + totals.transport.clientPrice > 0 && (
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-[#1C1B18]">
                      05. Livraison &amp; Pose sur chantier
                    </td>
                    <td className="py-3 px-3 text-[#57534A]">
                      Transport, montage et ajustements finaux
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-medium tabular-nums">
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
              <span className="font-semibold text-[#1C1B18]">Délai de réalisation : </span>
              {devis.client.deliveryDelay}
            </div>
            <div>
              <span className="font-semibold text-[#1C1B18]">Conditions de paiement : </span>
              {devis.client.paymentTerms}
            </div>
            <p className="text-[11px] text-[#6E6A61] pt-2 leading-relaxed">
              Ce devis est établi sur la base des dimensions préliminaires. Les cotes définitives
              seront relevées par notre technicien SK KOUZINA avant lancement en fabrication.
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-[#57534A]">
              <span>{devis.logistics.tvaPercent > 0 ? 'Total Brut HT' : 'Sous-total'}</span>
              <span className="font-mono tabular-nums">
                {formatMAD(totals.subtotalClientBrutHT)}
              </span>
            </div>

            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-[#9A6B32]">
                <span>{devis.logistics.discountLabel || 'Remise commerciale'}</span>
                <span className="font-mono tabular-nums">
                  - {formatMAD(totals.discountAmount)}
                </span>
              </div>
            )}

            {devis.logistics.tvaPercent > 0 && (
              <>
                <div className="flex justify-between text-[#57534A] pt-1 border-t border-[#EFECE5]">
                  <span>Total Net HT</span>
                  <span className="font-mono tabular-nums">
                    {formatMAD(totals.totalClientNetHT)}
                  </span>
                </div>
                <div className="flex justify-between text-[#57534A]">
                  <span>TVA ({devis.logistics.tvaPercent}%)</span>
                  <span className="font-mono tabular-nums">{formatMAD(totals.tvaAmount)}</span>
                </div>
              </>
            )}

            <div className="flex justify-between items-baseline pt-3 border-t-2 border-[#1C1B18] text-base font-bold text-[#1C1B18]">
              <span>
                {devis.logistics.tvaPercent > 0 ? 'NET À PAYER TTC' : 'NET À PAYER'}
              </span>
              <span className="text-xl font-mono tabular-nums text-[#1C1B18]">
                {formatMAD(totals.totalClientTTC)}
              </span>
            </div>
          </div>
        </section>

        {/* Signatures */}
        <footer className="print-break-inside-avoid mt-12 pt-6 border-t border-[#E5E3DD] grid grid-cols-2 gap-8 text-xs">
          <div>
            <div className="font-semibold text-[#1C1B18]">Bon pour accord — Le Client</div>
            <div className="text-[11px] text-[#6E6A61] mt-0.5">
              Date et signature précédée de la mention « Lu et approuvé »
            </div>
            <div className="h-20 mt-3 border border-dashed border-[#D6D3C9] rounded" />
          </div>
          <div className="text-right">
            <div className="font-semibold text-[#1C1B18]">Pour {tariffs.workshopName}</div>
            <div className="text-[11px] text-[#6E6A61] mt-0.5">
              Direction &amp; Atelier · Ain Chock, Casablanca
            </div>
            <div className="h-20 mt-3 border border-dashed border-[#D6D3C9] rounded" />
          </div>
        </footer>
      </article>
    </div>
  );
};
