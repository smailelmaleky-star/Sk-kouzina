import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Wand2,
  RotateCcw,
  Layers,
  Grid2x2,
  DoorOpen,
  Package,
  SlidersHorizontal,
  User,
  Search,
  ScanLine,
} from 'lucide-react';
import {
  BlauerLine,
  CaissonCategory,
  CaissonLine,
  CaissonPricingMode,
  DevisDocument,
  DevisTotals,
  DoorLine,
  HingeType,
  TariffCatalog,
} from '../types/devis';
import {
  CAISSON_CATEGORY_LABELS,
  HINGE_TYPE_LABELS,
  formatMAD,
  formatNumber,
  getBlauerUnitAtelierCost,
  getCaissonDevelopedM2,
  getCaissonUnitAtelierCost,
  getDoorUnitAtelierCost,
  recommendedHingesForHeight,
} from '../utils/calculations';
import { ProductImageSlot } from './ProductImageSlot';
import { CaissonScannerModal } from './CaissonScannerModal';

interface SectionCommonProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totals: DevisTotals;
  onUpdate: (updater: (prev: DevisDocument) => DevisDocument) => void;
  onUpdateTariffs?: (updater: (prev: TariffCatalog) => TariffCatalog) => void;
}

/* ============================================================================
 * 1. CLIENT & PROJET
 * ========================================================================== */
export const ClientSection: React.FC<SectionCommonProps> = ({ devis, onUpdate }) => {
  const { client } = devis;
  const setClient = (patch: Partial<typeof client>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      client: { ...prev.client, ...patch },
    }));

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E3DD] pb-4">
        <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
          <User className="w-3.5 h-3.5 text-[#9A6B32]" />
          <span>Informations Client &amp; Dossier</span>
        </div>
        <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
          Coordonnées du projet &amp; conditions
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Nom complet du client / Entreprise
          </label>
          <input
            type="text"
            value={client.name}
            onChange={(e) => setClient({ name: e.target.value })}
            placeholder="Ex: M. Karim Bennani"
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32] focus:ring-1 focus:ring-[#9A6B32]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Téléphone
          </label>
          <input
            type="text"
            value={client.phone}
            onChange={(e) => setClient({ phone: e.target.value })}
            placeholder="06 00 00 00 00"
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32] focus:ring-1 focus:ring-[#9A6B32]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Adresse du chantier / Quartier
          </label>
          <input
            type="text"
            value={client.address}
            onChange={(e) => setClient({ address: e.target.value })}
            placeholder="Ex: Ain Chock, Californie, Casablanca"
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32] focus:ring-1 focus:ring-[#9A6B32]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Type de réalisation
          </label>
          <select
            value={client.projectType}
            onChange={(e) =>
              setClient({
                projectType: e.target.value as typeof client.projectType,
              })
            }
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          >
            <option value="Cuisine sur mesure">Cuisine sur mesure</option>
            <option value="Dressing sur mesure">Dressing sur mesure</option>
            <option value="Cuisine & Dressing">Cuisine &amp; Dressing</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1.5">
              Référence Devis
            </label>
            <input
              type="text"
              value={client.reference}
              onChange={(e) => setClient({ reference: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1.5">
              Date d&apos;édition
            </label>
            <input
              type="date"
              value={client.date}
              onChange={(e) => setClient({ date: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Délai de fabrication &amp; pose
          </label>
          <input
            type="text"
            value={client.deliveryDelay}
            onChange={(e) => setClient({ deliveryDelay: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Validité du devis (jours)
          </label>
          <input
            type="number"
            min={1}
            value={client.validityDays}
            onChange={(e) => setClient({ validityDays: Number(e.target.value) || 15 })}
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Modalités de règlement (affichées sur le devis client)
          </label>
          <input
            type="text"
            value={client.paymentTerms}
            onChange={(e) => setClient({ paymentTerms: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            Observations &amp; descriptif général (affiché sur le devis client)
          </label>
          <textarea
            rows={3}
            value={client.clientNotes}
            onChange={(e) => setClient({ clientNotes: e.target.value })}
            placeholder="Ex: Finitions, coloris retenus, contraintes techniques d'installation..."
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. CAISSONS & STRUCTURES
 * ========================================================================== */
export const CaissonsSection: React.FC<SectionCommonProps> = ({
  devis,
  tariffs,
  totals,
  onUpdate,
  onUpdateTariffs,
}) => {
  const [activeCategory, setActiveCategory] = useState<CaissonCategory | 'all'>('all');
  const [presetSearch, setPresetSearch] = useState<string>('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    tariffs.caissonPresets[0]?.id ?? ''
  );
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);

  const marginFactor = 1 + Math.max(0, devis.logistics.marginPercent) / 100;
  const priceBasis = tariffs.defaultSettings.caissonPriceBasis ?? 'ttc';

  const switchCaissonBasis = (basis: 'ttc' | 'ht') => {
    if (!onUpdateTariffs || basis === priceBasis) return;
    onUpdateTariffs((prev) => ({
      ...prev,
      defaultSettings: {
        ...prev.defaultSettings,
        caissonPriceBasis: basis,
      },
      caissonPresets: prev.caissonPresets.map((p) => {
        if (basis === 'ht' && p.priceHt !== undefined) {
          return { ...p, basePriceAtelier: p.priceHt };
        }
        if (basis === 'ttc' && p.priceTtc !== undefined) {
          return { ...p, basePriceAtelier: p.priceTtc };
        }
        return p;
      }),
    }));
  };

  const filteredPresets = tariffs.caissonPresets.filter((p) => {
    if (activeCategory !== 'all' && p.category !== activeCategory) return false;
    const q = presetSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.label.toLowerCase().includes(q) ||
      `${p.defaultHeightCm}*${p.defaultWidthCm}*${p.defaultDepthCm}`.includes(q)
    );
  });

  const effectivePresetId = filteredPresets.some((p) => p.id === selectedPresetId)
    ? selectedPresetId
    : (filteredPresets[0]?.id ?? '');

  const visibleCaissons =
    activeCategory === 'all'
      ? devis.caissons
      : devis.caissons.filter((c) => c.category === activeCategory);

  const addPresetCaisson = (presetId: string) => {
    const preset = tariffs.caissonPresets.find((p) => p.id === presetId);
    if (!preset) return;
    const newLine: CaissonLine = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      presetId: preset.id,
      label: preset.label,
      category: preset.category,
      materialId: preset.defaultMaterialId,
      widthCm: preset.defaultWidthCm,
      heightCm: preset.defaultHeightCm,
      depthCm: preset.defaultDepthCm,
      quantity: 1,
      pricingMode: preset.pricingMode,
      unitPriceOverride: null,
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: [...prev.caissons, newLine],
    }));
  };

  const addCustomCaisson = () => {
    const cat: CaissonCategory = activeCategory === 'all' ? 'caissons_bas' : activeCategory;
    const newLine: CaissonLine = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: 'Caisson sur mesure',
      category: cat,
      materialId: tariffs.materials[0]?.id ?? 'mat_melamine_std',
      widthCm: 80,
      heightCm: cat === 'dressing' ? 240 : 72,
      depthCm: cat === 'caissons_hauts' ? 35 : 58,
      quantity: 1,
      pricingMode: 'm2',
      unitPriceOverride: null,
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: [...prev.caissons, newLine],
    }));
  };

  const updateCaisson = (id: string, patch: Partial<CaissonLine>) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: prev.caissons.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeCaisson = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: prev.caissons.filter((c) => c.id !== id),
    }));
  };

  const handleImportScanned = (lines: CaissonLine[], replaceExisting: boolean) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: replaceExisting ? lines : [...prev.caissons, ...lines],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <Layers className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>Structures &amp; Menuiserie</span>
            <span aria-hidden="true">·</span>
            <span>{devis.caissons.reduce((s, c) => s + c.quantity, 0)} modules</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            Caissons Cuisine &amp; Dressing
          </h2>
        </div>
        <div className="text-right">
          <div className="text-xs text-[#6E6A61]">Sous-total Client</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]">
            {formatMAD(totals.caissons.clientPrice)}
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeCategory === 'all'
              ? 'bg-white text-[#1C1B18] shadow-xs'
              : 'text-[#57534A] hover:text-[#1C1B18]'
          }`}
        >
          Toutes catégories
        </button>
        {(Object.keys(CAISSON_CATEGORY_LABELS) as CaissonCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === cat
                ? 'bg-white text-[#1C1B18] shadow-xs'
                : 'text-[#57534A] hover:text-[#1C1B18]'
            }`}
          >
            {CAISSON_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Quick Add Toolbar */}
      <div className="bg-[#F4F2EC] p-3 rounded-lg border border-[#E5E3DD] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#78746B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={presetSearch}
              onChange={(e) => setPresetSearch(e.target.value)}
              placeholder="Filtrer Fancy Wood : 600, 800, evier, four, en L..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
          {onUpdateTariffs && (
            <div className="inline-flex items-center gap-1 p-1 bg-[#E7E3D9] rounded-md text-[11px]">
              <span className="px-2 text-[#57534A] font-medium">Base Fancy Wood :</span>
              <button
                type="button"
                onClick={() => switchCaissonBasis('ttc')}
                className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                  priceBasis === 'ttc'
                    ? 'bg-[#141311] text-white'
                    : 'text-[#57534A] hover:text-[#1C1B18]'
                }`}
              >
                T.T.C
              </button>
              <button
                type="button"
                onClick={() => switchCaissonBasis('ht')}
                className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                  priceBasis === 'ht'
                    ? 'bg-[#141311] text-white'
                    : 'text-[#57534A] hover:text-[#1C1B18]'
                }`}
              >
                H.T
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectivePresetId}
            onChange={(e) => setSelectedPresetId(e.target.value)}
            className="w-full sm:flex-1 min-w-0 px-3 py-2.5 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          >
            {filteredPresets.length === 0 ? (
              <option value="">Aucun caisson trouvé</option>
            ) : (
              filteredPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {formatMAD(p.basePriceAtelier, priceBasis === 'ht')} (
                  {priceBasis === 'ht' ? 'H.T' : 'T.T.C'})
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!effectivePresetId}
            onClick={() => addPresetCaisson(effectivePresetId)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter ce caisson
          </button>
          <button
            type="button"
            onClick={addCustomCaisson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Ligne sur mesure (m²)
          </button>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Scanner photo
          </button>
        </div>
      </div>

      {/* Caissons List */}
      {visibleCaissons.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-[#D6D3C9] rounded-lg bg-white">
          <p className="text-sm text-[#57534A]">
            Aucun caisson dans cette catégorie pour le moment.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Scanner une feuille de caissons
            </button>
            <button
              type="button"
              onClick={addCustomCaisson}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter un premier caisson
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleCaissons.map((c) => {
            const unitAtelier = getCaissonUnitAtelierCost(c, tariffs);
            const unitClient = Math.round(unitAtelier * marginFactor);
            const devM2 = getCaissonDevelopedM2(c);
            const presetImg = c.presetId
              ? tariffs.caissonPresets.find((p) => p.id === c.presetId)?.imageUrl
              : undefined;
            const matImg = tariffs.materials.find((m) => m.id === c.materialId)?.imageUrl;
            const effectiveImg = c.imageUrl ?? presetImg ?? matImg;

            return (
              <div
                key={c.id}
                className="bg-white border border-[#E5E3DD] rounded-lg p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <ProductImageSlot
                      imageUrl={effectiveImg}
                      alt={c.label}
                      size="md"
                      onChange={(dataUrl) => updateCaisson(c.id, { imageUrl: dataUrl })}
                    />
                    <input
                      type="text"
                      value={c.label}
                      onChange={(e) => updateCaisson(c.id, { label: e.target.value })}
                      className="w-full min-w-0 font-medium text-sm text-[#1C1B18] bg-transparent border-b border-transparent hover:border-[#DCD9D0] focus:border-[#9A6B32] focus:outline-none py-0.5"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={c.category}
                      onChange={(e) =>
                        updateCaisson(c.id, { category: e.target.value as CaissonCategory })
                      }
                      className="px-2.5 py-1 text-xs bg-[#F8F7F4] border border-[#DCD9D0] rounded-md text-[#57534A]"
                    >
                      {(Object.keys(CAISSON_CATEGORY_LABELS) as CaissonCategory[]).map((k) => (
                        <option key={k} value={k}>
                          {CAISSON_CATEGORY_LABELS[k]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => removeCaisson(c.id)}
                      title="Supprimer ce caisson"
                      className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded-md hover:bg-[#FEF2F2] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
                  <div className="col-span-2 sm:col-span-2">
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      Matériau structure
                    </label>
                    <select
                      value={c.materialId}
                      onChange={(e) => updateCaisson(c.id, { materialId: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      {tariffs.materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.pricePerM2} DH/m²)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">L (cm)</label>
                    <input
                      type="number"
                      min={10}
                      value={c.widthCm}
                      onChange={(e) => updateCaisson(c.id, { widthCm: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">H (cm)</label>
                    <input
                      type="number"
                      min={10}
                      value={c.heightCm}
                      onChange={(e) =>
                        updateCaisson(c.id, { heightCm: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">P (cm)</label>
                    <input
                      type="number"
                      min={10}
                      value={c.depthCm}
                      onChange={(e) => updateCaisson(c.id, { depthCm: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">Mode calcul</label>
                    <select
                      value={c.pricingMode}
                      onChange={(e) =>
                        updateCaisson(c.id, { pricingMode: e.target.value as CaissonPricingMode })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      <option value="unite">Unité</option>
                      <option value="m2">Surface m²</option>
                      <option value="ml">Mètre lin.</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">Qté</label>
                    <input
                      type="number"
                      min={1}
                      value={c.quantity}
                      onChange={(e) =>
                        updateCaisson(c.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      Prix atelier (U)
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={c.unitPriceOverride ?? unitAtelier}
                        onChange={(e) => {
                          const v = e.target.value === '' ? null : Number(e.target.value);
                          updateCaisson(c.id, { unitPriceOverride: v });
                        }}
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                      />
                      {c.unitPriceOverride !== null && (
                        <button
                          type="button"
                          onClick={() => updateCaisson(c.id, { unitPriceOverride: null })}
                          title="Revenir au tarif auto"
                          className="p-1 text-[#9A6B32] hover:text-[#7D5524]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1EFE9] text-xs text-[#6E6A61]">
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span>Développé : {formatNumber(devM2, 2)} m²/u</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Coût atelier : {formatMAD(unitAtelier * c.quantity)}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums font-medium text-[#1C1B18]">
                    Prix client : {formatMAD(unitClient)} × {c.quantity} ={' '}
                    <span className="text-[#9A6B32] font-semibold">
                      {formatMAD(unitClient * c.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CaissonScannerModal
        isOpen={scannerOpen}
        tariffs={tariffs}
        marginPercent={devis.logistics.marginPercent}
        onClose={() => setScannerOpen(false)}
        onImport={handleImportScanned}
      />
    </div>
  );
};

/* ============================================================================
 * 3. CALCULATEUR MARBRE & PLAN DE TRAVAIL
 * ========================================================================== */
export const MarbleSection: React.FC<SectionCommonProps> = ({
  devis,
  tariffs,
  totals,
  onUpdate,
  onUpdateTariffs,
}) => {
  const { marble } = devis;
  const selectedMarble =
    tariffs.marbles.find((m) => m.id === marble.marbleId) ?? tariffs.marbles[0];

  const setMarble = (patch: Partial<typeof marble>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      marble: { ...prev.marble, ...patch },
    }));

  const addSegment = () => {
    setMarble({
      segments: [
        ...marble.segments,
        {
          id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          label: 'Morceau supplémentaire',
          lengthCm: 150,
          widthCm: 62,
          quantity: 1,
        },
      ],
    });
  };

  const updateSegment = (
    id: string,
    patch: Partial<(typeof marble.segments)[number]>
  ) => {
    setMarble({
      segments: marble.segments.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const removeSegment = (id: string) => {
    setMarble({
      segments: marble.segments.filter((s) => s.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <Grid2x2 className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>Plan de travail &amp; Crédence</span>
            <span aria-hidden="true">·</span>
            <span>Calcul automatique m² + chutes</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            Calculateur Marbre, Quartz &amp; Granit
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium text-[#1C1B18]">
            <input
              type="checkbox"
              checked={marble.enabled}
              onChange={(e) => setMarble({ enabled: e.target.checked })}
              className="w-4 h-4 accent-[#9A6B32] rounded"
            />
            Inclure le lot Marbre
          </label>
          <div className="text-right">
            <div className="text-xs text-[#6E6A61]">Sous-total Client</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]">
              {formatMAD(totals.marble.clientPrice)}
            </div>
          </div>
        </div>
      </div>

      {!marble.enabled ? (
        <div className="py-10 text-center border border-dashed border-[#D6D3C9] rounded-lg bg-white">
          <p className="text-sm text-[#57534A]">
            Le lot Marbre / Plan de travail est désactivé pour ce devis (ex: projet Dressing uniquement).
          </p>
          <button
            type="button"
            onClick={() => setMarble({ enabled: true })}
            className="mt-3 px-4 py-2 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md"
          >
            Activer le calculateur Marbre
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Visual Stone Swatch Selector & Waste */}
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#E5E2DA] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C1B18]">
                Sélection visuelle de la pierre / plan de travail
              </span>
              <span className="text-xs text-[#6E6A61] font-mono">
                {selectedMarble?.label}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {tariffs.marbles.map((m) => {
                const isSelected = m.id === marble.marbleId;
                const swatchStyle = (() => {
                  const n = m.label.toLowerCase();
                  if (n.includes('noir') || n.includes('galaxy')) {
                    return 'bg-gradient-to-br from-[#232325] via-[#151517] to-[#2E2D30] border-[#3F3F46]';
                  }
                  if (n.includes('calacatta')) {
                    return 'bg-gradient-to-br from-[#FAF9F5] via-[#EDE9DF] to-[#DFD5C3] border-[#D6CEBC]';
                  }
                  if (n.includes('perlatino') || n.includes('crème')) {
                    return 'bg-gradient-to-br from-[#EFE3CE] via-[#E5D3B3] to-[#D8C19A] border-[#CBB288]';
                  }
                  if (n.includes('dekton')) {
                    return 'bg-gradient-to-br from-[#474643] via-[#353431] to-[#575550] border-[#66635D]';
                  }
                  return 'bg-gradient-to-br from-[#FFFFFF] via-[#F4F3EF] to-[#E9E7E0] border-[#D8D5CC]';
                })();
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setMarble({ marbleId: m.id, customPricePerM2Override: null })
                    }
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      isSelected
                        ? 'border-[#9A6B32] ring-1 ring-[#9A6B32] bg-[#FCF9F3]'
                        : 'border-[#E5E2DA] bg-white hover:border-[#C5BFB3]'
                    }`}
                  >
                    <div className="h-10 w-full rounded-md border mb-2 overflow-hidden relative">
                      {m.imageUrl ? (
                        <img
                          src={m.imageUrl}
                          alt={m.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className={`w-full h-full ${swatchStyle}`} />
                      )}
                    </div>
                    <div className="text-xs font-medium text-[#1C1B18] line-clamp-1">
                      {m.label}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#6E6A61] mt-0.5">
                      {formatMAD(m.pricePerM2)}/m²
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#EFECE5] items-end">
              <div className="flex items-end gap-3">
                {selectedMarble && onUpdateTariffs && (
                  <ProductImageSlot
                    imageUrl={selectedMarble.imageUrl}
                    alt={selectedMarble.label}
                    size="md"
                    onChange={(dataUrl) =>
                      onUpdateTariffs((prev) => ({
                        ...prev,
                        marbles: prev.marbles.map((x) =>
                          x.id === selectedMarble.id ? { ...x, imageUrl: dataUrl } : x
                        ),
                      }))
                    }
                  />
                )}
                <div className="flex-1 min-w-0">
                  <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                    Référence sélectionnée
                  </label>
                  <select
                    value={marble.marbleId}
                    onChange={(e) =>
                      setMarble({ marbleId: e.target.value, customPricePerM2Override: null })
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md"
                  >
                    {tariffs.marbles.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} — {m.origin} ({formatMAD(m.pricePerM2)}/m²)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                  Prix/m² appliqué (DH)
                </label>
                <input
                  type="number"
                  min={0}
                  value={marble.customPricePerM2Override ?? selectedMarble?.pricePerM2 ?? 0}
                  onChange={(e) =>
                    setMarble({
                      customPricePerM2Override:
                        e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                  Chutes / Perte (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={marble.wastePercent}
                  onChange={(e) => setMarble({ wastePercent: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Segments table */}
          <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1B18]">
                  Plans, Îlots, Crédences &amp; Retombées
                </h3>
                <p className="text-xs text-[#6E6A61]">
                  Saisir les longueurs et profondeurs en centimètres (cm)
                </p>
              </div>
              <button
                type="button"
                onClick={addSegment}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter un morceau
              </button>
            </div>

            <div className="divide-y divide-[#EFECE5]">
              {marble.segments.map((seg) => {
                const segM2 = ((seg.lengthCm * seg.widthCm) / 10000) * seg.quantity;
                return (
                  <div
                    key={seg.id}
                    className="grid grid-cols-12 gap-3 items-center px-4 py-3"
                  >
                    <div className="col-span-12 sm:col-span-4">
                      <input
                        type="text"
                        value={seg.label}
                        onChange={(e) => updateSegment(seg.id, { label: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-sm bg-white border border-[#DCD9D0] rounded-md"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[10px] text-[#6E6A61] sm:hidden">Long. cm</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          value={seg.lengthCm}
                          onChange={(e) =>
                            updateSegment(seg.id, { lengthCm: Number(e.target.value) || 0 })
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                        />
                        <span className="text-xs text-[#6E6A61]">cm</span>
                      </div>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[10px] text-[#6E6A61] sm:hidden">Prof. cm</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          value={seg.widthCm}
                          onChange={(e) =>
                            updateSegment(seg.id, { widthCm: Number(e.target.value) || 0 })
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                        />
                        <span className="text-xs text-[#6E6A61]">cm</span>
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] text-[#6E6A61] sm:hidden">Qté</label>
                      <input
                        type="number"
                        min={1}
                        value={seg.quantity}
                        onChange={(e) =>
                          updateSegment(seg.id, {
                            quantity: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                      />
                    </div>
                    <div className="col-span-8 sm:col-span-2 text-right font-mono text-xs font-medium tabular-nums text-[#1C1B18]">
                      {formatNumber(segM2, 2)} m²
                    </div>
                    <div className="col-span-4 sm:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => removeSegment(seg.id)}
                        className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-3 bg-[#FAF9F6] border-t border-[#E5E3DD] flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-4 font-mono tabular-nums text-[#57534A]">
                <span>Surface nette : {formatNumber(totals.marble.netSurfaceM2, 2)} m²</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#1C1B18]">
                  Surface facturée (+{marble.wastePercent}% chutes) :{' '}
                  {formatNumber(totals.marble.billedSurfaceM2, 2)} m²
                </span>
              </div>
            </div>
          </div>

          {/* Façonnage & Découpes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-white p-4 rounded-lg border border-[#E5E3DD]">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                Chant apparent / Poli (ml)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={marble.chantMl}
                onChange={(e) => setMarble({ chantMl: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                Tarif : {formatMAD(selectedMarble?.priceChantMl ?? 0)}/ml
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                Plinthe marbre murale (ml)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={marble.plintheMl}
                onChange={(e) => setMarble({ plintheMl: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                Tarif : {formatMAD(selectedMarble?.pricePlintheMl ?? 0)}/ml
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                Découpe évier (Qté)
              </label>
              <input
                type="number"
                min={0}
                value={marble.decoupeEvierQty}
                onChange={(e) => setMarble({ decoupeEvierQty: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                Tarif : {formatMAD(selectedMarble?.priceDecoupeEvier ?? 0)}/u
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                Découpe plaque cuisson (Qté)
              </label>
              <input
                type="number"
                min={0}
                value={marble.decoupePlaqueQty}
                onChange={(e) => setMarble({ decoupePlaqueQty: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                Tarif : {formatMAD(selectedMarble?.priceDecoupePlaque ?? 0)}/u
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. PORTES & CHARNIÈRES (SAMBLE, DEMI-COUDÉE, COUDÉE)
 * ========================================================================== */
export const DoorsHingesSection: React.FC<SectionCommonProps> = ({
  devis,
  tariffs,
  totals,
  onUpdate,
}) => {
  const doorPresets = tariffs.doorPresets ?? [];
  const [doorSearch, setDoorSearch] = useState<string>('');
  const [selectedDoorPresetId, setSelectedDoorPresetId] = useState<string>(
    doorPresets[0]?.id ?? ''
  );

  const marginFactor = 1 + Math.max(0, devis.logistics.marginPercent) / 100;

  const filteredDoorPresets = doorPresets.filter((p) => {
    const q = doorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.code.toLowerCase().includes(q) ||
      p.label.toLowerCase().includes(q) ||
      `${p.heightCm}*${p.widthCm}`.includes(q) ||
      `${p.widthCm}*${p.heightCm}`.includes(q)
    );
  });

  const effectiveDoorPresetId = filteredDoorPresets.some((p) => p.id === selectedDoorPresetId)
    ? selectedDoorPresetId
    : (filteredDoorPresets[0]?.id ?? '');

  const addPresetDoor = (presetId: string) => {
    const preset = doorPresets.find((p) => p.id === presetId);
    if (!preset) return;
    const sglMat =
      tariffs.materials.find((m) => m.id === 'mat_cmc_sgl') ??
      tariffs.materials.find((m) => m.category === 'facade') ??
      tariffs.materials[0];
    const newDoor: DoorLine = {
      id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      presetId: preset.id,
      code: preset.code,
      label: preset.label,
      materialId: sglMat?.id ?? 'mat_cmc_sgl',
      widthCm: preset.widthCm,
      heightCm: preset.heightCm,
      quantity: 1,
      hingeType: 'samble',
      hingesPerDoor: preset.recommendedHinges,
      pricingMode: 'unite',
      unitPriceM2Override: null,
      unitPriceOverride: null,
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      doors: [...prev.doors, newDoor],
    }));
  };

  const addDoor = () => {
    const facadeMat =
      tariffs.materials.find((m) => m.category === 'facade' && m.id !== 'mat_cmc_sgl') ??
      tariffs.materials.find((m) => m.category === 'facade') ??
      tariffs.materials[0];
    const newDoor: DoorLine = {
      id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      label: 'Nouvelle série de façades',
      materialId: facadeMat?.id ?? 'mat_mdf_laque_mat',
      widthCm: 45,
      heightCm: 72,
      quantity: 2,
      hingeType: 'samble',
      hingesPerDoor: 2,
      pricingMode: 'm2',
      unitPriceM2Override: null,
      unitPriceOverride: null,
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      doors: [...prev.doors, newDoor],
    }));
  };

  const updateDoor = (id: string, patch: Partial<DoorLine>) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      doors: prev.doors.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  };

  const removeDoor = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      doors: prev.doors.filter((d) => d.id !== id),
    }));
  };

  const autoCalcHingesByHeight = () => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      doors: prev.doors.map((d) => ({
        ...d,
        hingesPerDoor: recommendedHingesForHeight(d.heightCm),
      })),
    }));
  };

  const setExtras = (patch: Partial<typeof devis.hingeExtras>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      hingeExtras: { ...prev.hingeExtras, ...patch },
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <DoorOpen className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>Façades &amp; Ferrage</span>
            <span aria-hidden="true">·</span>
            <span>
              {totals.doors.totalDoorsCount} portes ({formatNumber(totals.doors.totalSurfaceM2, 2)}{' '}
              m²)
            </span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            Portes, Façades &amp; Charnières (Samble / Demi-Coudée / Coudée)
          </h2>
        </div>

        <div className="text-right">
          <div className="text-xs text-[#6E6A61]">Sous-total Client (Portes + Ferrage)</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]">
            {formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}
          </div>
        </div>
      </div>

      {/* SGL Catalogue Quick Add Toolbar */}
      <div className="bg-[#F4F2EC] p-3 rounded-lg border border-[#E5E3DD] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#1C1B18]">
            Catalogue SGL — Portes Poignée Intégrée EP 19 CMC ({doorPresets.length} références)
          </div>
          {devis.doors.length > 0 && (
            <button
              type="button"
              onClick={autoCalcHingesByHeight}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#9A6B32]" />
              Ajuster charnières selon hauteur
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#78746B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={doorSearch}
            onChange={(e) => setDoorSearch(e.target.value)}
            placeholder="Filtrer SGL : P_PI_70_40, 60*220, 17.5, 90*30..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectiveDoorPresetId}
            onChange={(e) => setSelectedDoorPresetId(e.target.value)}
            className="w-full sm:flex-1 min-w-0 px-3 py-2.5 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          >
            {filteredDoorPresets.length === 0 ? (
              <option value="">Aucune façade SGL trouvée</option>
            ) : (
              filteredDoorPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.label} — {formatMAD(p.priceUnit)}/u
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!effectiveDoorPresetId}
            onClick={() => addPresetDoor(effectiveDoorPresetId)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter cette façade SGL
          </button>
          <button
            type="button"
            onClick={addDoor}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Série sur mesure (m²)
          </button>
        </div>
      </div>

      {/* Doors list */}
      {devis.doors.length === 0 ? (
        <div className="text-center py-10 border border-dashed border-[#D6D3C9] rounded-lg bg-white">
          <p className="text-sm text-[#57534A]">Aucune façade / porte ajoutée.</p>
          <button
            type="button"
            onClick={addDoor}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#9A6B32] rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter des façades
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {devis.doors.map((d) => {
            const unitAtelier = getDoorUnitAtelierCost(d, tariffs);
            const unitClient = Math.round(unitAtelier * marginFactor);
            const area = (d.widthCm * d.heightCm) / 10000;
            const presetImg = d.presetId
              ? doorPresets.find((p) => p.id === d.presetId)?.imageUrl
              : undefined;
            const matImg = tariffs.materials.find((m) => m.id === d.materialId)?.imageUrl;
            const effectiveDoorImg = d.imageUrl ?? presetImg ?? matImg;
            const isUnitMode = d.pricingMode === 'unite';
            return (
              <div key={d.id} className="bg-white border border-[#E5E3DD] rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <ProductImageSlot
                      imageUrl={effectiveDoorImg}
                      alt={d.label}
                      size="md"
                      onChange={(dataUrl) => updateDoor(d.id, { imageUrl: dataUrl })}
                    />
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      {d.code && (
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-[#F4F2EC] border border-[#DCD9D0] rounded text-[#9A6B32] shrink-0">
                          {d.code}
                        </span>
                      )}
                      <input
                        type="text"
                        value={d.label}
                        onChange={(e) => updateDoor(d.id, { label: e.target.value })}
                        className="w-full min-w-0 text-sm font-medium text-[#1C1B18] bg-transparent border-b border-transparent hover:border-[#DCD9D0] focus:border-[#9A6B32] focus:outline-none py-0.5"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeDoor(d.id)}
                    className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
                  <div className="col-span-2">
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      Finition façade
                    </label>
                    <select
                      value={d.materialId}
                      onChange={(e) => updateDoor(d.id, { materialId: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      {tariffs.materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.pricePerM2} DH/m²)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">Larg. (cm)</label>
                    <input
                      type="number"
                      min={5}
                      step="0.5"
                      value={d.widthCm}
                      onChange={(e) => updateDoor(d.id, { widthCm: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">Haut. (cm)</label>
                    <input
                      type="number"
                      min={5}
                      step="0.5"
                      value={d.heightCm}
                      onChange={(e) => updateDoor(d.id, { heightCm: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">Qté portes</label>
                    <input
                      type="number"
                      min={1}
                      value={d.quantity}
                      onChange={(e) =>
                        updateDoor(d.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">Mode calcul</label>
                    <select
                      value={d.pricingMode ?? 'm2'}
                      onChange={(e) =>
                        updateDoor(d.id, {
                          pricingMode: e.target.value as 'm2' | 'unite',
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      <option value="unite">Unité SGL</option>
                      <option value="m2">Surface m²</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      Type charnière
                    </label>
                    <select
                      value={d.hingeType}
                      onChange={(e) =>
                        updateDoor(d.id, { hingeType: e.target.value as HingeType })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      {(Object.keys(HINGE_TYPE_LABELS) as HingeType[]).map((ht) => (
                        <option key={ht} value={ht}>
                          {HINGE_TYPE_LABELS[ht]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      Charn. / porte
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={d.hingesPerDoor}
                      onChange={(e) =>
                        updateDoor(d.id, { hingesPerDoor: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1EFE9] text-xs text-[#6E6A61]">
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span>
                      Surface : {formatNumber(area * d.quantity, 2)} m² · Total charnières :{' '}
                      {d.quantity * d.hingesPerDoor} ({HINGE_TYPE_LABELS[d.hingeType]})
                    </span>
                    {isUnitMode && (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[#57534A] font-sans">Prix unit. (DH) :</span>
                        <input
                          type="number"
                          min={0}
                          value={d.unitPriceOverride ?? unitAtelier}
                          onChange={(e) => {
                            const v = e.target.value === '' ? null : Number(e.target.value);
                            updateDoor(d.id, { unitPriceOverride: v });
                          }}
                          className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md text-[#1C1B18]"
                        />
                        {d.unitPriceOverride !== null && d.unitPriceOverride !== undefined && (
                          <button
                            type="button"
                            onClick={() => updateDoor(d.id, { unitPriceOverride: null })}
                            title="Revenir au tarif SGL"
                            className="p-1 text-[#9A6B32] hover:text-[#7D5524]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="font-mono tabular-nums font-medium text-[#1C1B18]">
                    Client : {formatMAD(unitClient)} × {d.quantity} ={' '}
                    <span className="text-[#9A6B32] font-semibold">
                      {formatMAD(unitClient * d.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Récapitulatif Charnières & Quincaillerie de ferrage */}
      <div className="bg-white border border-[#E5E3DD] rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-[#EFECE5] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              Récapitulatif Charnières &amp; Ferrage (Samble · Demi-Coudée · Coudée)
            </h3>
            <p className="text-xs text-[#6E6A61]">
              Calculé automatiquement depuis vos portes, avec ajustements manuels (réserves, vérins, coulisses)
            </p>
          </div>
          <div className="text-right font-mono text-sm font-semibold tabular-nums text-[#1C1B18]">
            {formatMAD(totals.hinges.clientPrice)}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* SAMBLE */}
          <div className="p-3.5 bg-[#F8F7F4] rounded-lg border border-[#E5E3DD] flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1C1B18]">
                    Charnière Samble (Droite)
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5">
                    Recouvrement total · Porte en applique
                  </div>
                </div>
                {/* Technical SVG: Full Overlay */}
                <svg
                  width="56"
                  height="36"
                  viewBox="0 0 56 36"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <rect x="6" y="14" width="10" height="20" fill="#D6D0C4" stroke="#57534A" strokeWidth="1.2" />
                  <rect x="6" y="4" width="42" height="8" rx="1" fill="#9A6B32" fillOpacity="0.25" stroke="#9A6B32" strokeWidth="1.2" />
                  <path d="M16 24H25L29 12" stroke="#1C1B18" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E5E3DD] flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-[#57534A]">
                Total : <strong className="text-[#1C1B18]">{totals.hinges.sambleQty} pcs</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#6E6A61]">+ Extra</span>
                <input
                  type="number"
                  min={0}
                  value={devis.hingeExtras.sambleExtraQty}
                  onChange={(e) => setExtras({ sambleExtraQty: Number(e.target.value) || 0 })}
                  className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                />
              </div>
            </div>
          </div>

          {/* DEMI-COUDEE */}
          <div className="p-3.5 bg-[#F8F7F4] rounded-lg border border-[#E5E3DD] flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1C1B18]">
                    Charnière Demi-Coudée
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5">
                    Semi-applique · Montant central mitoyen
                  </div>
                </div>
                {/* Technical SVG: Half Overlay */}
                <svg
                  width="56"
                  height="36"
                  viewBox="0 0 56 36"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <rect x="22" y="14" width="12" height="20" fill="#D6D0C4" stroke="#57534A" strokeWidth="1.2" />
                  <rect x="4" y="4" width="22" height="8" rx="1" fill="#9A6B32" fillOpacity="0.25" stroke="#9A6B32" strokeWidth="1.2" />
                  <rect x="30" y="4" width="22" height="8" rx="1" fill="#9A6B32" fillOpacity="0.25" stroke="#9A6B32" strokeWidth="1.2" />
                  <path d="M34 22H40L42 12" stroke="#1C1B18" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E5E3DD] flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-[#57534A]">
                Total :{' '}
                <strong className="text-[#1C1B18]">{totals.hinges.demiCoudeQty} pcs</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#6E6A61]">+ Extra</span>
                <input
                  type="number"
                  min={0}
                  value={devis.hingeExtras.demiCoudeExtraQty}
                  onChange={(e) => setExtras({ demiCoudeExtraQty: Number(e.target.value) || 0 })}
                  className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                />
              </div>
            </div>
          </div>

          {/* COUDEE */}
          <div className="p-3.5 bg-[#F8F7F4] rounded-lg border border-[#E5E3DD] flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1C1B18]">
                    Charnière Coudée
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5">
                    Encastrée · Porte rentrée dans le caisson
                  </div>
                </div>
                {/* Technical SVG: Inset */}
                <svg
                  width="56"
                  height="36"
                  viewBox="0 0 56 36"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <rect x="6" y="4" width="10" height="30" fill="#D6D0C4" stroke="#57534A" strokeWidth="1.2" />
                  <rect x="19" y="5" width="32" height="8" rx="1" fill="#9A6B32" fillOpacity="0.25" stroke="#9A6B32" strokeWidth="1.2" />
                  <path d="M16 24H28L33 13" stroke="#1C1B18" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E5E3DD] flex items-center justify-between gap-2">
              <span className="text-xs font-mono tabular-nums text-[#57534A]">
                Total : <strong className="text-[#1C1B18]">{totals.hinges.coudeQty} pcs</strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#6E6A61]">+ Extra</span>
                <input
                  type="number"
                  min={0}
                  value={devis.hingeExtras.coudeExtraQty}
                  onChange={(e) => setExtras({ coudeExtraQty: Number(e.target.value) || 0 })}
                  className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Vérins & Coulisses */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="flex items-center justify-between p-3 bg-[#FAF9F6] rounded-md border border-[#E5E3DD]">
            <div>
              <div className="text-xs font-medium text-[#1C1B18]">
                Compas / Vérins abattants hydrauliques
              </div>
              <div className="text-[11px] text-[#6E6A61] font-mono">
                {formatMAD(tariffs.hinges.find((h) => h.type === 'verin')?.priceUnit ?? 145)} / u
                atelier
              </div>
            </div>
            <input
              type="number"
              min={0}
              value={devis.hingeExtras.verinQty}
              onChange={(e) => setExtras({ verinQty: Math.max(0, Number(e.target.value) || 0) })}
              className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
            />
          </div>

          <div className="flex items-center justify-between p-3 bg-[#FAF9F6] rounded-md border border-[#E5E3DD]">
            <div>
              <div className="text-xs font-medium text-[#1C1B18]">
                Paires de coulisses télescopiques Soft-Close
              </div>
              <div className="text-[11px] text-[#6E6A61] font-mono">
                {formatMAD(tariffs.hinges.find((h) => h.type === 'coulisse')?.priceUnit ?? 185)} /
                paire atelier
              </div>
            </div>
            <input
              type="number"
              min={0}
              value={devis.hingeExtras.coulisseQty}
              onChange={(e) =>
                setExtras({ coulisseQty: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. ACCESSOIRES BLAUER
 * ========================================================================== */
export const BlauerSection: React.FC<SectionCommonProps> = ({
  devis,
  tariffs,
  totals,
  onUpdate,
}) => {
  const [catFilter, setCatFilter] = useState<string>('Tous');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const marginFactor = 1 + Math.max(0, devis.logistics.marginPercent) / 100;

  const catalogFiltered = tariffs.blauerAccessories.filter((a) => {
    if (catFilter !== 'Tous' && a.category !== catFilter) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      a.code.toLowerCase().includes(q) ||
      a.label.toLowerCase().includes(q) ||
      (a.dimension?.toLowerCase().includes(q) ?? false) ||
      (a.variants?.some((v) => v.dimension.toLowerCase().includes(q)) ?? false)
    );
  });

  const addBlauerFromCatalog = (accessoryId: string, variantDimension?: string) => {
    const item = tariffs.blauerAccessories.find((a) => a.id === accessoryId);
    if (!item) return;

    const chosenVariant =
      variantDimension && item.variants?.length
        ? item.variants.find((v) => v.dimension === variantDimension)
        : undefined;
    const resolvedDimension = chosenVariant?.dimension ?? item.dimension;
    const resolvedLabel = chosenVariant
      ? `${item.label} (${chosenVariant.dimension})`
      : item.label;

    onUpdate((prev) => {
      const existing = prev.blauer.find(
        (b) =>
          b.accessoryId === accessoryId &&
          (b.dimension ?? '') === (resolvedDimension ?? '')
      );
      if (existing) {
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          blauer: prev.blauer.map((b) =>
            b.id === existing.id ? { ...b, quantity: b.quantity + 1 } : b
          ),
        };
      }
      const line: BlauerLine = {
        id: `bl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        accessoryId: item.id,
        code: item.code,
        label: resolvedLabel,
        unit: item.unit,
        dimension: resolvedDimension,
        quantity: 1,
        unitPriceOverride: null,
      };
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        blauer: [...prev.blauer, line],
      };
    });
  };

  const addCustomBlauer = () => {
    const line: BlauerLine = {
      id: `bl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      accessoryId: 'custom',
      code: 'BL-SPEC',
      label: 'Accessoire BLAUER spécifique',
      unit: 'Unité',
      quantity: 1,
      unitPriceOverride: 450,
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      blauer: [...prev.blauer, line],
    }));
  };

  const updateBlauer = (id: string, patch: Partial<BlauerLine>) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      blauer: prev.blauer.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const removeBlauer = (id: string) => {
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      blauer: prev.blauer.filter((b) => b.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <Package className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>Équipements Intérieurs &amp; Quincaillerie</span>
            <span aria-hidden="true">·</span>
            <span>Gamme BLAUER</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            Accessoires BLAUER Cuisine &amp; Dressing
          </h2>
        </div>

        <div className="text-right">
          <div className="text-xs text-[#6E6A61]">Sous-total Client</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]">
            {formatMAD(totals.blauer.clientPrice)}
          </div>
        </div>
      </div>

      {/* Selected BLAUER Lines */}
      <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
          <h3 className="text-sm font-semibold text-[#1C1B18]">
            Accessoires retenus dans le devis ({devis.blauer.length})
          </h3>
          <button
            type="button"
            onClick={addCustomBlauer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            Accessoire hors catalogue
          </button>
        </div>

        {devis.blauer.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#57534A]">
            Aucun accessoire BLAUER sélectionné. Choisissez ci-dessous dans le catalogue.
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE5]">
            {devis.blauer.map((b) => {
              const unitAtelier = getBlauerUnitAtelierCost(b, tariffs);
              const unitClient = Math.round(unitAtelier * marginFactor);
              const catImg = tariffs.blauerAccessories.find(
                (a) => a.id === b.accessoryId
              )?.imageUrl;
              const effectiveImg = b.imageUrl ?? catImg;
              return (
                <div
                  key={b.id}
                  className="grid grid-cols-12 gap-3 items-center px-4 py-3 text-sm"
                >
                  <div className="col-span-12 md:col-span-5">
                    <div className="flex items-center gap-3">
                      <ProductImageSlot
                        imageUrl={effectiveImg}
                        alt={b.label}
                        size="sm"
                        onChange={(dataUrl) => updateBlauer(b.id, { imageUrl: dataUrl })}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-mono text-[#6E6A61] block">{b.code}</span>
                        <input
                          type="text"
                          value={b.label}
                          onChange={(e) => updateBlauer(b.id, { label: e.target.value })}
                          className="w-full text-sm font-medium text-[#1C1B18] bg-transparent border-b border-transparent hover:border-[#DCD9D0] focus:border-[#9A6B32] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="col-span-4 md:col-span-2">
                    <label className="block text-[10px] text-[#6E6A61]">Qté ({b.unit})</label>
                    <input
                      type="number"
                      min={1}
                      value={b.quantity}
                      onChange={(e) =>
                        updateBlauer(b.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>

                  <div className="col-span-4 md:col-span-2">
                    <label className="block text-[10px] text-[#6E6A61]">Prix atelier (U)</label>
                    <input
                      type="number"
                      min={0}
                      value={b.unitPriceOverride ?? unitAtelier}
                      onChange={(e) =>
                        updateBlauer(b.id, {
                          unitPriceOverride: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>

                  <div className="col-span-3 md:col-span-2 text-right font-mono text-xs tabular-nums">
                    <div className="text-[#6E6A61]">{formatMAD(unitClient)} / u</div>
                    <div className="font-semibold text-[#1C1B18]">
                      {formatMAD(unitClient * b.quantity)}
                    </div>
                  </div>

                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => removeBlauer(b.id)}
                      className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Catalogue rapide BLAUER */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              Catalogue Officiel BLAUER ({catalogFiltered.length} références)
            </h3>
            <p className="text-xs text-[#6E6A61]">
              Cliquez sur une dimension ou sur « + Ajouter » pour intégrer au devis
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#78746B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="BL-28, poubelle, coin..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-lg w-48 sm:w-56 focus:outline-none focus:border-[#9A6B32]"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg overflow-x-auto">
              {['Tous', 'Cuisine', 'Dressing', 'Éclairage & Profilés'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catFilter === cat
                      ? 'bg-white text-[#1C1B18] shadow-xs'
                      : 'text-[#57534A] hover:text-[#1C1B18]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {catalogFiltered.map((item) => {
            const hasVariants = Boolean(item.variants && item.variants.length > 0);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 p-3 bg-white border border-[#E5E3DD] hover:border-[#C5BFB3] rounded-lg transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.label}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-md object-contain bg-white p-0.5 border border-[#DCD8CF] shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-md bg-[#F4F2EC] border border-[#E5E2DA] flex items-center justify-center text-[10px] font-mono text-[#6E6A61] shrink-0">
                        {item.code}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#6E6A61]">
                        <span className="font-semibold text-[#9A6B32]">{item.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                      </div>
                      <div className="text-sm font-medium text-[#1C1B18] truncate">
                        {item.label}
                      </div>
                      {item.dimension && (
                        <div className="text-[11px] text-[#6E6A61] font-mono truncate">
                          {item.dimension}
                        </div>
                      )}
                    </div>
                  </div>

                  {!hasVariants && (
                    <button
                      type="button"
                      onClick={() => addBlauerFromCatalog(item.id)}
                      className="text-right shrink-0 px-3 py-1.5 rounded-md border border-[#E5E2DA] hover:border-[#9A6B32] hover:bg-[#FCF9F3] transition-colors"
                    >
                      <div className="text-xs font-mono font-semibold tabular-nums text-[#1C1B18]">
                        {formatMAD(item.priceUnit)}
                      </div>
                      <div className="text-[11px] text-[#9A6B32] font-medium">+ Ajouter</div>
                    </button>
                  )}
                </div>

                {hasVariants && item.variants && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#F2EFE8]">
                    {item.variants.map((v) => (
                      <button
                        key={v.dimension}
                        type="button"
                        onClick={() => addBlauerFromCatalog(item.id, v.dimension)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono bg-[#FAF9F6] hover:bg-[#FCF9F3] border border-[#E5E2DA] hover:border-[#9A6B32] rounded transition-colors"
                      >
                        <span className="text-[#57534A]">{v.dimension}</span>
                        <span className="font-semibold text-[#1C1B18]">
                          {formatMAD(v.priceUnit)}
                        </span>
                        <span className="text-[#9A6B32] font-bold">+</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. POSE, TRANSPORT, REMISE & MARGE ATELIER
 * ========================================================================== */
export const LogisticsSection: React.FC<SectionCommonProps> = ({
  devis,
  totals,
  onUpdate,
}) => {
  const { logistics } = devis;
  const setLogistics = (patch: Partial<typeof logistics>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      logistics: { ...prev.logistics, ...patch },
    }));

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E3DD] pb-4">
        <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A6B32]" />
          <span>Paramètres Financiers &amp; Logistique</span>
        </div>
        <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
          Pose, Transport, Remise &amp; Marge Atelier
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pose & Transport */}
        <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#1C1B18]">
            Main d&apos;œuvre Pose &amp; Transport
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                Mode de facturation de la pose
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLogistics({ installationMode: 'forfait' })}
                  className={`py-2 px-3 text-xs font-medium rounded-md border ${
                    logistics.installationMode === 'forfait'
                      ? 'bg-[#1C1B18] text-white border-[#1C1B18]'
                      : 'bg-white text-[#57534A] border-[#DCD9D0]'
                  }`}
                >
                  Forfait fixe (DH)
                </button>
                <button
                  type="button"
                  onClick={() => setLogistics({ installationMode: 'pourcentage' })}
                  className={`py-2 px-3 text-xs font-medium rounded-md border ${
                    logistics.installationMode === 'pourcentage'
                      ? 'bg-[#1C1B18] text-white border-[#1C1B18]'
                      : 'bg-white text-[#57534A] border-[#DCD9D0]'
                  }`}
                >
                  Pourcentage (%)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {logistics.installationMode === 'forfait'
                  ? 'Montant Pose & Installation (DH)'
                  : 'Pourcentage Pose (% sur fournitures)'}
              </label>
              <input
                type="number"
                min={0}
                value={logistics.installationValue}
                onChange={(e) => setLogistics({ installationValue: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                Transport &amp; Manutention (Casablanca / Ain Chock)
              </label>
              <input
                type="number"
                min={0}
                value={logistics.transportFee}
                onChange={(e) => setLogistics({ transportFee: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>
          </div>
        </div>

        {/* Marge Atelier (Interne) */}
        <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              Marge Atelier (Usage interne uniquement)
            </h3>
            <span className="text-xs font-mono text-[#9A6B32] font-medium">
              Masquée au client
            </span>
          </div>

          <p className="text-xs text-[#6E6A61] leading-relaxed">
            La marge est intégrée de manière transparente dans les prix unitaires présentés sur le
            Devis Client. Le client ne voit jamais votre coût de revient ni votre taux de marge.
          </p>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#57534A]">Coefficient Marge (%)</label>
              <span className="text-sm font-mono font-semibold tabular-nums text-[#1C1B18]">
                +{logistics.marginPercent}%
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={80}
                step={1}
                value={logistics.marginPercent}
                onChange={(e) => setLogistics({ marginPercent: Number(e.target.value) })}
                className="flex-1 accent-[#9A6B32]"
              />
              <input
                type="number"
                min={0}
                max={200}
                value={logistics.marginPercent}
                onChange={(e) => setLogistics({ marginPercent: Number(e.target.value) || 0 })}
                className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#57534A] cursor-pointer">
            <input
              type="checkbox"
              checked={logistics.applyMarginOnInstallation}
              onChange={(e) => setLogistics({ applyMarginOnInstallation: e.target.checked })}
              className="w-4 h-4 accent-[#9A6B32] rounded"
            />
            Appliquer également la marge sur la main-d&apos;œuvre Pose
          </label>

          <div className="pt-3 border-t border-[#EFECE5] grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[#6E6A61]">Coût de revient atelier</div>
              <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18]">
                {formatMAD(totals.totalAtelierCost)}
              </div>
            </div>
            <div>
              <div className="text-[#6E6A61]">Bénéfice brut estimé</div>
              <div className="text-base font-mono font-semibold tabular-nums text-[#16A34A]">
                {formatMAD(totals.workshopMarginAmount)} ({formatNumber(totals.effectiveMarginPercent, 1)}%)
              </div>
            </div>
          </div>
        </div>

        {/* Remise & TVA */}
        <div className="md:col-span-2 bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#1C1B18]">Remise commerciale &amp; Fiscalité</h3>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                Type de remise
              </label>
              <select
                value={logistics.discountMode}
                onChange={(e) =>
                  setLogistics({
                    discountMode: e.target.value as typeof logistics.discountMode,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md"
              >
                <option value="pourcentage">Pourcentage (%)</option>
                <option value="montant">Montant fixe (DH)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                Valeur remise ({logistics.discountMode === 'pourcentage' ? '%' : 'DH'})
              </label>
              <input
                type="number"
                min={0}
                value={logistics.discountValue}
                onChange={(e) => setLogistics({ discountValue: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                Libellé sur Devis
              </label>
              <input
                type="text"
                value={logistics.discountLabel}
                onChange={(e) => setLogistics({ discountLabel: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">TVA</label>
              <select
                value={logistics.tvaPercent}
                onChange={(e) => setLogistics({ tvaPercent: Number(e.target.value) as 0 | 20 })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md"
              >
                <option value={0}>0% (Net Atelier / Sans TVA)</option>
                <option value={20}>20% (TVA Standard Maroc)</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
