import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Layers,
  Loader2,
  Plus,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { CaissonLine, TariffCatalog } from '../types/devis';
import { formatMAD } from '../utils/calculations';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  ScannedCaissonItem,
  ScannedReviewRow,
  buildReviewRowsFromScan,
  convertReviewRowsToCaissonLines,
  groupDuplicateReviewRows,
  prepareScanImage,
  previewRowAtelierCost,
} from '../utils/caissonScanner';

interface CaissonScannerModalProps {
  isOpen: boolean;
  tariffs: TariffCatalog;
  marginPercent: number;
  onClose: () => void;
  onImport: (lines: CaissonLine[], replaceExisting: boolean) => void;
}

export const CaissonScannerModal: React.FC<CaissonScannerModalProps> = ({
  isOpen,
  tariffs,
  marginPercent,
  onClose,
  onImport,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryNote, setSummaryNote] = useState<string>('');
  const [rows, setRows] = useState<ScannedReviewRow[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const isOnline = useOnlineStatus();

  if (!isOpen) return null;

  const marginFactor = 1 + Math.max(0, marginPercent) / 100;

  const handleFile = async (file: File) => {
    if (!navigator.onLine) {
      setError(
        'Mode hors ligne : le scan photo par IA nécessite une connexion internet. Vous pouvez ajouter vos caissons manuellement avec « + Ligne ».'
      );
      return;
    }
    setError(null);
    setScanning(true);
    try {
      const prepared = await prepareScanImage(file);
      setPreviewUrl(prepared.previewDataUrl);

      const response = await fetch('/api/scan-caissons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        summaryNote?: string;
        items?: ScannedCaissonItem[];
      };

      if (!response.ok) {
        throw new Error(payload.error || 'Erreur lors de la lecture de la photo.');
      }

      const detected = payload.items ?? [];
      if (detected.length === 0) {
        setRows([]);
        setSummaryNote('');
        setError(
          'Aucune dimension de caisson détectée sur cette photo. Essayez une prise de vue plus nette ou mieux éclairée.'
        );
        return;
      }

      setSummaryNote(payload.summaryNote ?? '');
      setRows(buildReviewRowsFromScan(detected, tariffs));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur inattendue lors du scan.';
      setError(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const updateRow = (rowId: string, patch: Partial<ScannedReviewRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const assignPreset = (rowId: string, presetId: string) => {
    if (!presetId) {
      updateRow(rowId, { presetId: null });
      return;
    }
    const preset = tariffs.caissonPresets.find((p) => p.id === presetId);
    if (!preset) return;
    updateRow(rowId, {
      presetId: preset.id,
      label: preset.label,
      category: preset.category,
      materialId: preset.defaultMaterialId,
      widthCm: preset.defaultWidthCm,
      heightCm: preset.defaultHeightCm,
      depthCm: preset.defaultDepthCm,
    });
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const addEmptyRow = () => {
    const firstPreset = tariffs.caissonPresets[0];
    setRows((prev) => [
      ...prev,
      {
        rowId: `scan_manual_${Date.now()}`,
        rawText: 'Ajout manuel',
        presetId: firstPreset?.id ?? null,
        label: firstPreset?.label ?? 'CAISSON SUR MESURE',
        category: firstPreset?.category ?? 'caissons_hauts',
        materialId: firstPreset?.defaultMaterialId ?? 'mat_latte_blanc',
        widthCm: firstPreset?.defaultWidthCm ?? 60,
        heightCm: firstPreset?.defaultHeightCm ?? 70,
        depthCm: firstPreset?.defaultDepthCm ?? 33,
        quantity: 1,
        variantHint: 'standard',
      },
    ]);
  };

  const totalModules = rows.reduce((s, r) => s + Math.max(1, r.quantity), 0);
  const totalAtelier = rows.reduce(
    (s, r) => s + previewRowAtelierCost(r, tariffs) * Math.max(1, r.quantity),
    0
  );
  const totalClient = rows.reduce(
    (s, r) =>
      s +
      Math.round(previewRowAtelierCost(r, tariffs) * marginFactor) *
        Math.max(1, r.quantity),
    0
  );

  const handleConfirmImport = () => {
    if (rows.length === 0) return;
    const lines = convertReviewRowsToCaissonLines(rows);
    onImport(lines, replaceExisting);
    onClose();
  };

  const handleReset = () => {
    setPreviewUrl(null);
    setRows([]);
    setError(null);
    setSummaryNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Scanner une liste de caissons"
    >
      <div className="bg-[#FAF9F6] border border-[#DCD8CF] rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#141311] text-[#F5F3EE] px-5 py-4 flex items-center justify-between gap-4 border-b border-[#2A2823]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#24221E] border border-[#38352E] flex items-center justify-center text-[#C49A5C]">
              <ScanLine className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Scanner carnet / liste de caissons
              </h2>
              <p className="text-xs text-[#B5B0A5]">
                Prenez en photo vos cotes manuscrites — correspondance automatique avec le tarif Fancy Wood
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-[#B5B0A5] hover:text-white hover:bg-[#24221E]"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {!isOnline && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#C49A5C]/50 bg-[#FCF9F3] px-4 py-3 text-xs text-[#57534A]">
              <WifiOff className="w-4 h-4 text-[#9A6B32] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#1C1B18]">Mode hors ligne actif :</span>{' '}
                l&apos;analyse automatique de photo par IA requiert une connexion internet. Tous
                les calculs, tarifs et devis restent utilisables hors connexion.
              </div>
            </div>
          )}

          {/* Capture / Upload Zone */}
          {!previewUrl && !scanning && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              className={`border-2 border-dashed rounded-xl p-8 sm:p-10 text-center transition-colors ${
                dragActive
                  ? 'border-[#9A6B32] bg-[#FCF9F3]'
                  : 'border-[#D6D3C9] bg-white'
              }`}
            >
              <div className="w-12 h-12 rounded-full bg-[#F4F2EC] border border-[#E5E2DA] flex items-center justify-center mx-auto text-[#9A6B32]">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-[#1C1B18] mt-4">
                Photographiez ou importez votre feuille de mesures
              </h3>
              <p className="text-xs text-[#6E6A61] max-w-md mx-auto mt-1.5 leading-relaxed">
                Exemple accepté : <span className="font-mono text-[#1C1B18]">70 . 80 . 33</span>,{' '}
                <span className="font-mono text-[#1C1B18]">70 63 . 33 . coin. L</span>,{' '}
                <span className="font-mono text-[#1C1B18]">70 60 58 evier</span>. Les caissons
                sont détectés ligne par ligne et chiffrés automatiquement.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-lg transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Prendre une photo (Caméra)
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] border border-[#DCD9D0] rounded-lg transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Importer une image
                </button>
              </div>
            </div>
          )}

          {/* Scanning Progress */}
          {scanning && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-[#E5E3DD] rounded-xl p-5">
              {previewUrl && (
                <div className="md:col-span-4">
                  <img
                    src={previewUrl}
                    alt="Aperçu en cours de lecture"
                    className="w-full max-h-52 object-contain rounded-lg border border-[#EFECE5] bg-[#141311]"
                  />
                </div>
              )}
              <div className={`${previewUrl ? 'md:col-span-8' : 'md:col-span-12'} text-center space-y-2.5 py-4`}>
                <Loader2 className="w-7 h-7 animate-spin text-[#9A6B32] mx-auto" />
                <div className="text-sm font-semibold text-[#1C1B18]">
                  Lecture rapide des dimensions...
                </div>
                <p className="text-xs text-[#6E6A61]">
                  Extraction automatique des mesures et calcul sur le tarif Fancy Wood
                </p>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>{error}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-1.5 font-medium bg-white border border-[#FCA5A5] rounded-md hover:bg-[#FEE2E2]"
                >
                  Reprendre photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 font-medium bg-white border border-[#FCA5A5] rounded-md hover:bg-[#FEE2E2]"
                >
                  Autre image
                </button>
              </div>
            </div>
          )}

          {/* Results Review */}
          {previewUrl && !scanning && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Thumbnail */}
              <div className="lg:col-span-4 bg-white border border-[#E5E3DD] rounded-xl p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1B18]">Photo analysée</span>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-[#9A6B32] hover:underline"
                  >
                    Nouveau scan
                  </button>
                </div>
                <img
                  src={previewUrl}
                  alt="Feuille scannée"
                  className="w-full max-h-80 object-contain rounded-lg border border-[#EFECE5] bg-[#141311]"
                />
                {summaryNote && (
                  <div className="flex items-start gap-2 text-xs text-[#57534A] bg-[#F4F2EC] p-2.5 rounded-lg">
                    <Sparkles className="w-3.5 h-3.5 text-[#9A6B32] shrink-0 mt-0.5" />
                    <span>{summaryNote}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] rounded-md"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Reprendre
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] rounded-md"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Changer
                  </button>
                </div>
              </div>

              {/* Right Detected Table */}
              <div className="lg:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#E5E3DD] rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1B18]">
                    <Layers className="w-4 h-4 text-[#9A6B32]" />
                    <span>
                      {rows.length} ligne{rows.length > 1 ? 's' : ''} · {totalModules} caisson
                      {totalModules > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => groupDuplicateReviewRows(prev))}
                        className="px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#EAE6DC] border border-[#DCD9D0] rounded-md"
                      >
                        Regrouper les identiques
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addEmptyRow}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ligne
                    </button>
                  </div>
                </div>

                {rows.length === 0 ? (
                  <div className="bg-white border border-dashed border-[#D6D3C9] rounded-xl p-8 text-center text-xs text-[#6E6A61]">
                    Aucune ligne à importer pour le moment.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {rows.map((r) => {
                      const unitAtelier = previewRowAtelierCost(r, tariffs);
                      const unitClient = Math.round(unitAtelier * marginFactor);
                      const matched = Boolean(r.presetId);
                      return (
                        <div
                          key={r.rowId}
                          className="bg-white border border-[#E5E3DD] rounded-xl p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                                  matched
                                    ? 'bg-[#DCFCE7] text-[#166534]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {matched ? 'Fancy Wood' : 'Sur mesure (m²)'}
                              </span>
                              <span className="text-xs font-mono text-[#6E6A61] truncate">
                                Lu : &laquo; {r.rawText} &raquo;
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeRow(r.rowId)}
                              className="p-1 text-[#78746B] hover:text-[#DC2626] rounded"
                              title="Supprimer cette ligne"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-12 gap-2 items-end">
                            <div className="col-span-12 sm:col-span-5">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">
                                Correspondance Tarif Fancy Wood
                              </label>
                              <select
                                value={r.presetId ?? ''}
                                onChange={(e) => assignPreset(r.rowId, e.target.value)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                              >
                                <option value="">Calcul sur mesure (m²)</option>
                                {tariffs.caissonPresets.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.label} ({formatMAD(p.basePriceAtelier)})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">H</label>
                              <input
                                type="number"
                                min={10}
                                value={r.heightCm}
                                onChange={(e) =>
                                  updateRow(r.rowId, { heightCm: Number(e.target.value) || 0 })
                                }
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">L</label>
                              <input
                                type="number"
                                min={10}
                                value={r.widthCm}
                                onChange={(e) =>
                                  updateRow(r.rowId, { widthCm: Number(e.target.value) || 0 })
                                }
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">P</label>
                              <input
                                type="number"
                                min={10}
                                value={r.depthCm}
                                onChange={(e) =>
                                  updateRow(r.rowId, { depthCm: Number(e.target.value) || 0 })
                                }
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>
                            <div className="col-span-3 sm:col-span-1">
                              <label className="block text-[10px] text-[#6E6A61] mb-1">Qté</label>
                              <input
                                type="number"
                                min={1}
                                value={r.quantity}
                                onChange={(e) =>
                                  updateRow(r.rowId, {
                                    quantity: Math.max(1, Number(e.target.value) || 1),
                                  })
                                }
                                className="w-full px-1.5 py-1.5 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                              />
                            </div>

                            <div className="col-span-12 sm:col-span-3 text-right font-mono tabular-nums">
                              <div className="text-[10px] text-[#6E6A61]">
                                Atelier : {formatMAD(unitAtelier * r.quantity)}
                              </div>
                              <div className="text-xs font-semibold text-[#9A6B32]">
                                Client : {formatMAD(unitClient * r.quantity)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#E5E3DD] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#57534A]">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="w-4 h-4 accent-[#9A6B32] rounded"
              />
              Remplacer les caissons actuels du devis
            </label>
            {rows.length > 0 && (
              <div className="font-mono tabular-nums text-[#1C1B18]">
                Atelier : <strong>{formatMAD(totalAtelier)}</strong> · Client :{' '}
                <strong className="text-[#9A6B32]">{formatMAD(totalClient)}</strong>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#57534A] hover:text-[#1C1B18] border border-[#DCD9D0] rounded-md"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || scanning}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-40 rounded-md transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Ajouter {totalModules > 0 ? `${totalModules} caisson${totalModules > 1 ? 's' : ''}` : ''} au devis
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
