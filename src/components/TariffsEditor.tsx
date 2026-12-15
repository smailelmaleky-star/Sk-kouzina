import React, { useState } from 'react';
import { Plus, RotateCcw, Search, Trash2, Check } from 'lucide-react';
import { CaissonCategory, TariffCatalog } from '../types/devis';
import { CAISSON_CATEGORY_LABELS, formatMAD } from '../utils/calculations';
import { ProductImageSlot } from './ProductImageSlot';

interface TariffsEditorProps {
  tariffs: TariffCatalog;
  onChange: (next: TariffCatalog) => void;
  onResetDefaults: () => void;
}

type TariffTab = 'materials' | 'caissons' | 'doors' | 'marbles' | 'hinges' | 'blauer' | 'company';

export const TariffsEditor: React.FC<TariffsEditorProps> = ({
  tariffs,
  onChange,
  onResetDefaults,
}) => {
  const [tab, setTab] = useState<TariffTab>('materials');
  const [search, setSearch] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const q = search.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="text-xs text-[#6E6A61]">
            Base tarifaire Atelier · Sauvegarde automatique locale
          </div>
          <h1 className="text-2xl font-semibold text-[#1C1B18] mt-1">
            Tarifs éditables SK KOUZINA
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {confirmReset ? (
            <div className="flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] px-3 py-1.5 rounded-md">
              <span className="text-xs text-[#991B1B]">Rétablir les tarifs d&apos;usine ?</span>
              <button
                type="button"
                onClick={() => {
                  onResetDefaults();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 text-xs font-medium text-white bg-[#DC2626] rounded"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs text-[#57534A] hover:text-[#1C1B18]"
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534A] bg-white border border-[#DCD9D0] hover:text-[#1C1B18] rounded-md"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser tarifs par défaut
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE5] rounded-lg">
          {(
            [
              ['materials', 'Matériaux (m²)'],
              ['caissons', 'Caissons types'],
              ['doors', 'Façades SGL'],
              ['marbles', 'Marbres & Découpes'],
              ['hinges', 'Charnières & Ferrage'],
              ['blauer', 'Accessoires BLAUER'],
              ['company', 'Atelier & Défauts'],
            ] as [TariffTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-white text-[#1C1B18] shadow-xs'
                  : 'text-[#57534A] hover:text-[#1C1B18]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab !== 'company' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#78746B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer les tarifs..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
        )}
      </div>

      {/* TAB 1: MATERIALS */}
      {tab === 'materials' && (
        <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
            <span className="text-sm font-semibold text-[#1C1B18]">
              Panneaux &amp; Finitions (Prix atelier au m²)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...tariffs,
                  materials: [
                    ...tariffs.materials,
                    {
                      id: `mat_${Date.now()}`,
                      label: 'Nouvelle finition panneau',
                      category: 'facade',
                      pricePerM2: 650,
                      description: 'Description technique',
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter un matériau
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5]">
            {tariffs.materials
              .filter((m) => !q || m.label.toLowerCase().includes(q))
              .map((m) => (
                <div
                  key={m.id}
                  className="grid grid-cols-12 gap-3 items-center px-4 py-3 text-sm"
                >
                  <div className="col-span-12 md:col-span-4 flex items-center gap-3">
                    <ProductImageSlot
                      imageUrl={m.imageUrl}
                      alt={m.label}
                      size="sm"
                      onChange={(dataUrl) =>
                        onChange({
                          ...tariffs,
                          materials: tariffs.materials.map((item) =>
                            item.id === m.id ? { ...item, imageUrl: dataUrl } : item
                          ),
                        })
                      }
                    />
                    <input
                      type="text"
                      value={m.label}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          materials: tariffs.materials.map((item) =>
                            item.id === m.id ? { ...item, label: e.target.value } : item
                          ),
                        })
                      }
                      className="w-full px-2 py-1 text-sm font-medium border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-6 md:col-span-2">
                    <select
                      value={m.category}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          materials: tariffs.materials.map((item) =>
                            item.id === m.id
                              ? { ...item, category: e.target.value as 'caisson' | 'facade' }
                              : item
                          ),
                        })
                      }
                      className="w-full px-2 py-1 text-xs border border-[#DCD9D0] rounded bg-white"
                    >
                      <option value="caisson">Structure Caisson</option>
                      <option value="facade">Façade / Porte</option>
                    </select>
                  </div>
                  <div className="col-span-6 md:col-span-3">
                    <input
                      type="text"
                      value={m.description}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          materials: tariffs.materials.map((item) =>
                            item.id === m.id ? { ...item, description: e.target.value } : item
                          ),
                        })
                      }
                      className="w-full px-2 py-1 text-xs text-[#57534A] border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-9 md:col-span-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={m.pricePerM2}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            materials: tariffs.materials.map((item) =>
                              item.id === m.id
                                ? { ...item, pricePerM2: Number(e.target.value) || 0 }
                                : item
                            ),
                          })
                        }
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded"
                      />
                      <span className="text-[11px] text-[#6E6A61] whitespace-nowrap">DH/m²</span>
                    </div>
                  </div>
                  <div className="col-span-3 md:col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...tariffs,
                          materials: tariffs.materials.filter((item) => item.id !== m.id),
                        })
                      }
                      className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 2: CAISSON PRESETS */}
      {tab === 'caissons' && (
        <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
            <div>
              <span className="text-sm font-semibold text-[#1C1B18]">
                Tarifs Caissons Fancy Wood &amp; Dressing ({tariffs.caissonPresets.length})
              </span>
              <span className="block text-[11px] text-[#6E6A61]">
                Latté Mélaminé Blanc 18mm · Dimensions L × H × P (cm)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-[#E7E3D9] rounded-md text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...tariffs,
                      defaultSettings: { ...tariffs.defaultSettings, caissonPriceBasis: 'ttc' },
                      caissonPresets: tariffs.caissonPresets.map((p) =>
                        p.priceTtc !== undefined ? { ...p, basePriceAtelier: p.priceTtc } : p
                      ),
                    })
                  }
                  className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                    (tariffs.defaultSettings.caissonPriceBasis ?? 'ttc') === 'ttc'
                      ? 'bg-[#141311] text-white'
                      : 'text-[#57534A]'
                  }`}
                >
                  Base T.T.C
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...tariffs,
                      defaultSettings: { ...tariffs.defaultSettings, caissonPriceBasis: 'ht' },
                      caissonPresets: tariffs.caissonPresets.map((p) =>
                        p.priceHt !== undefined ? { ...p, basePriceAtelier: p.priceHt } : p
                      ),
                    })
                  }
                  className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                    tariffs.defaultSettings.caissonPriceBasis === 'ht'
                      ? 'bg-[#141311] text-white'
                      : 'text-[#57534A]'
                  }`}
                >
                  Base H.T
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...tariffs,
                    caissonPresets: [
                      ...tariffs.caissonPresets,
                      {
                        id: `pre_${Date.now()}`,
                        label: 'Nouveau caisson type',
                        category: 'caissons_bas',
                        defaultWidthCm: 80,
                        defaultHeightCm: 70,
                        defaultDepthCm: 58,
                        pricingMode: 'unite',
                        basePriceAtelier: 900,
                        defaultMaterialId: tariffs.materials[0]?.id ?? 'mat_latte_blanc',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter un caisson type
              </button>
            </div>
          </div>
          <div className="divide-y divide-[#EFECE5]">
            {tariffs.caissonPresets
              .filter((p) => !q || p.label.toLowerCase().includes(q))
              .map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-12 gap-2.5 items-center px-4 py-3 text-xs"
                >
                  <div className="col-span-12 lg:col-span-4 flex items-center gap-3">
                    <ProductImageSlot
                      imageUrl={p.imageUrl}
                      alt={p.label}
                      size="sm"
                      onChange={(dataUrl) =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.map((item) =>
                            item.id === p.id ? { ...item, imageUrl: dataUrl } : item
                          ),
                        })
                      }
                    />
                    <input
                      type="text"
                      value={p.label}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.map((item) =>
                            item.id === p.id ? { ...item, label: e.target.value } : item
                          ),
                        })
                      }
                      className="w-full px-2 py-1 text-sm font-medium border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-6 lg:col-span-2">
                    <select
                      value={p.category}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.map((item) =>
                            item.id === p.id
                              ? { ...item, category: e.target.value as CaissonCategory }
                              : item
                          ),
                        })
                      }
                      className="w-full px-2 py-1 border border-[#DCD9D0] rounded bg-white"
                    >
                      {(Object.keys(CAISSON_CATEGORY_LABELS) as CaissonCategory[]).map((c) => (
                        <option key={c} value={c}>
                          {CAISSON_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 lg:col-span-1">
                    <input
                      type="number"
                      value={p.defaultWidthCm}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.map((item) =>
                            item.id === p.id
                              ? { ...item, defaultWidthCm: Number(e.target.value) || 0 }
                              : item
                          ),
                        })
                      }
                      title="Largeur cm"
                      className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-2 lg:col-span-1">
                    <input
                      type="number"
                      value={p.defaultHeightCm}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.map((item) =>
                            item.id === p.id
                              ? { ...item, defaultHeightCm: Number(e.target.value) || 0 }
                              : item
                          ),
                        })
                      }
                      title="Hauteur cm"
                      className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-2 lg:col-span-1">
                    <input
                      type="number"
                      value={p.defaultDepthCm}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.map((item) =>
                            item.id === p.id
                              ? { ...item, defaultDepthCm: Number(e.target.value) || 0 }
                              : item
                          ),
                        })
                      }
                      title="Profondeur cm"
                      className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-9 lg:col-span-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.01"
                        value={p.basePriceAtelier}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            caissonPresets: tariffs.caissonPresets.map((item) =>
                              item.id === p.id
                                ? { ...item, basePriceAtelier: Number(e.target.value) || 0 }
                                : item
                            ),
                          })
                        }
                        className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                      />
                      <span className="text-[#6E6A61]">DH</span>
                    </div>
                    {p.priceTtc !== undefined && p.priceHt !== undefined && (
                      <div className="text-[10px] font-mono text-[#6E6A61] mt-0.5">
                        TTC {p.priceTtc} · HT {p.priceHt}
                      </div>
                    )}
                  </div>
                  <div className="col-span-3 lg:col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...tariffs,
                          caissonPresets: tariffs.caissonPresets.filter((item) => item.id !== p.id),
                        })
                      }
                      className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 2B: DOOR PRESETS SGL */}
      {tab === 'doors' && (
        <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
            <div>
              <span className="text-sm font-semibold text-[#1C1B18]">
                Catalogue SGL — Portes Poignée Intégrée EP 19 CMC ({(tariffs.doorPresets ?? []).length})
              </span>
              <span className="block text-[11px] text-[#6E6A61]">
                Tarif unitaire T.T.C · Dimensions Largeur × Hauteur (cm)
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...tariffs,
                  doorPresets: [
                    ...(tariffs.doorPresets ?? []),
                    {
                      id: `sgl_${Date.now()}`,
                      code: 'P_PI_NEW',
                      label: 'PORTE POIGNEE INTEGREE EP 19 CMC',
                      widthCm: 40,
                      heightCm: 70,
                      priceUnit: 200,
                      recommendedHinges: 2,
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter une façade SGL
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5]">
            {(tariffs.doorPresets ?? [])
              .filter(
                (dp) =>
                  !q ||
                  dp.code.toLowerCase().includes(q) ||
                  dp.label.toLowerCase().includes(q)
              )
              .map((dp) => (
                <div
                  key={dp.id}
                  className="grid grid-cols-12 gap-2.5 items-center px-4 py-3 text-xs"
                >
                  <div className="col-span-12 lg:col-span-2 flex items-center gap-2.5">
                    <ProductImageSlot
                      imageUrl={dp.imageUrl}
                      alt={dp.label}
                      size="sm"
                      onChange={(dataUrl) =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                            x.id === dp.id ? { ...x, imageUrl: dataUrl } : x
                          ),
                        })
                      }
                    />
                    <input
                      type="text"
                      value={dp.code}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                            x.id === dp.id ? { ...x, code: e.target.value } : x
                          ),
                        })
                      }
                      className="w-full px-2 py-1 font-mono border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-12 lg:col-span-4">
                    <input
                      type="text"
                      value={dp.label}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                            x.id === dp.id ? { ...x, label: e.target.value } : x
                          ),
                        })
                      }
                      className="w-full px-2 py-1 text-sm font-medium border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-4 lg:col-span-1">
                    <input
                      type="number"
                      step="0.5"
                      value={dp.widthCm}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                            x.id === dp.id ? { ...x, widthCm: Number(e.target.value) || 0 } : x
                          ),
                        })
                      }
                      title="Largeur cm"
                      className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-4 lg:col-span-1">
                    <input
                      type="number"
                      step="0.5"
                      value={dp.heightCm}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                            x.id === dp.id ? { ...x, heightCm: Number(e.target.value) || 0 } : x
                          ),
                        })
                      }
                      title="Hauteur cm"
                      className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-4 lg:col-span-1">
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={dp.recommendedHinges}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                            x.id === dp.id
                              ? { ...x, recommendedHinges: Math.max(0, Number(e.target.value) || 0) }
                              : x
                          ),
                        })
                      }
                      title="Charnières conseillées"
                      className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <div className="col-span-9 lg:col-span-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={dp.priceUnit}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            doorPresets: (tariffs.doorPresets ?? []).map((x) =>
                              x.id === dp.id ? { ...x, priceUnit: Number(e.target.value) || 0 } : x
                            ),
                          })
                        }
                        className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                      />
                      <span className="text-[#6E6A61]">DH</span>
                    </div>
                    {dp.baseCost !== undefined && (
                      <div className="text-[10px] font-mono text-[#6E6A61] mt-0.5">
                        Coût brut : {formatMAD(dp.baseCost, true)}
                      </div>
                    )}
                  </div>
                  <div className="col-span-3 lg:col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...tariffs,
                          doorPresets: (tariffs.doorPresets ?? []).filter((x) => x.id !== dp.id),
                        })
                      }
                      className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 3: MARBLES */}
      {tab === 'marbles' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...tariffs,
                  marbles: [
                    ...tariffs.marbles,
                    {
                      id: `mrb_${Date.now()}`,
                      label: 'Nouveau Marbre / Quartz',
                      origin: '20mm poli',
                      pricePerM2: 1700,
                      priceChantMl: 160,
                      pricePlintheMl: 130,
                      priceDecoupeEvier: 350,
                      priceDecoupePlaque: 250,
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter une pierre
            </button>
          </div>
          {tariffs.marbles
            .filter((m) => !q || m.label.toLowerCase().includes(q))
            .map((m) => (
              <div key={m.id} className="bg-white border border-[#E5E3DD] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <ProductImageSlot
                    imageUrl={m.imageUrl}
                    alt={m.label}
                    size="md"
                    onChange={(dataUrl) =>
                      onChange({
                        ...tariffs,
                        marbles: tariffs.marbles.map((x) =>
                          x.id === m.id ? { ...x, imageUrl: dataUrl } : x
                        ),
                      })
                    }
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                    <input
                      type="text"
                      value={m.label}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          marbles: tariffs.marbles.map((x) =>
                            x.id === m.id ? { ...x, label: e.target.value } : x
                          ),
                        })
                      }
                      className="px-2.5 py-1.5 text-sm font-medium border border-[#DCD9D0] rounded"
                    />
                    <input
                      type="text"
                      value={m.origin}
                      onChange={(e) =>
                        onChange({
                          ...tariffs,
                          marbles: tariffs.marbles.map((x) =>
                            x.id === m.id ? { ...x, origin: e.target.value } : x
                          ),
                        })
                      }
                      className="px-2.5 py-1.5 text-xs text-[#57534A] border border-[#DCD9D0] rounded"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...tariffs,
                        marbles: tariffs.marbles.filter((x) => x.id !== m.id),
                      })
                    }
                    className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  {(
                    [
                      ['pricePerM2', 'Prix m² (DH)'],
                      ['priceChantMl', 'Chant ml (DH)'],
                      ['pricePlintheMl', 'Plinthe ml (DH)'],
                      ['priceDecoupeEvier', 'Découpe évier'],
                      ['priceDecoupePlaque', 'Découpe plaque'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="block text-[11px] text-[#6E6A61] mb-1">{label}</label>
                      <input
                        type="number"
                        min={0}
                        value={m[field]}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            marbles: tariffs.marbles.map((x) =>
                              x.id === m.id ? { ...x, [field]: Number(e.target.value) || 0 } : x
                            ),
                          })
                        }
                        className="w-full px-2.5 py-1.5 font-mono tabular-nums border border-[#DCD9D0] rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* TAB 4: HINGES */}
      {tab === 'hinges' && (
        <div className="bg-white border border-[#E5E3DD] rounded-lg divide-y divide-[#EFECE5]">
          {tariffs.hinges
            .filter((h) => !q || h.label.toLowerCase().includes(q))
            .map((h) => (
              <div
                key={h.id}
                className="grid grid-cols-12 gap-3 items-center px-4 py-3 text-sm"
              >
                <div className="col-span-12 md:col-span-4 flex items-center gap-3 font-medium text-[#1C1B18]">
                  <ProductImageSlot
                    imageUrl={h.imageUrl}
                    alt={h.label}
                    size="sm"
                    onChange={(dataUrl) =>
                      onChange({
                        ...tariffs,
                        hinges: tariffs.hinges.map((x) =>
                          x.id === h.id ? { ...x, imageUrl: dataUrl } : x
                        ),
                      })
                    }
                  />
                  <input
                    type="text"
                    value={h.label}
                    onChange={(e) =>
                      onChange({
                        ...tariffs,
                        hinges: tariffs.hinges.map((x) =>
                          x.id === h.id ? { ...x, label: e.target.value } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 border border-[#DCD9D0] rounded"
                  />
                </div>
                <div className="col-span-12 md:col-span-5 text-xs text-[#6E6A61]">
                  <input
                    type="text"
                    value={h.detail}
                    onChange={(e) =>
                      onChange({
                        ...tariffs,
                        hinges: tariffs.hinges.map((x) =>
                          x.id === h.id ? { ...x, detail: e.target.value } : x
                        ),
                      })
                    }
                    className="w-full px-2 py-1 border border-[#DCD9D0] rounded"
                  />
                </div>
                <div className="col-span-12 md:col-span-3 flex items-center gap-2 justify-end">
                  <input
                    type="number"
                    min={0}
                    value={h.priceUnit}
                    onChange={(e) =>
                      onChange({
                        ...tariffs,
                        hinges: tariffs.hinges.map((x) =>
                          x.id === h.id ? { ...x, priceUnit: Number(e.target.value) || 0 } : x
                        ),
                      })
                    }
                    className="w-24 px-2 py-1 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded"
                  />
                  <span className="text-xs text-[#6E6A61]">DH / u</span>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* TAB 5: BLAUER */}
      {tab === 'blauer' && (
        <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
            <span className="text-sm font-semibold text-[#1C1B18]">
              Catalogue BLAUER (Prix atelier unitaire)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...tariffs,
                  blauerAccessories: [
                    ...tariffs.blauerAccessories,
                    {
                      id: `bl_${Date.now()}`,
                      code: 'BL-NEW',
                      label: 'Nouvel accessoire BLAUER',
                      category: 'Cuisine',
                      unit: 'Unité',
                      priceUnit: 350,
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter référence BLAUER
            </button>
          </div>
          <div className="divide-y divide-[#EFECE5]">
            {tariffs.blauerAccessories
              .filter(
                (a) =>
                  !q ||
                  a.label.toLowerCase().includes(q) ||
                  a.code.toLowerCase().includes(q) ||
                  (a.dimension?.toLowerCase().includes(q) ?? false)
              )
              .map((a) => (
                <div key={a.id} className="px-4 py-3 text-xs space-y-2">
                  <div className="grid grid-cols-12 gap-2.5 items-center">
                    <div className="col-span-12 md:col-span-2 flex items-center gap-2.5">
                      <ProductImageSlot
                        imageUrl={a.imageUrl}
                        alt={a.label}
                        size="sm"
                        onChange={(dataUrl) =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.map((x) =>
                              x.id === a.id ? { ...x, imageUrl: dataUrl } : x
                            ),
                          })
                        }
                      />
                      <input
                        type="text"
                        value={a.code}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.map((x) =>
                              x.id === a.id ? { ...x, code: e.target.value } : x
                            ),
                          })
                        }
                        className="w-full px-2 py-1 font-mono border border-[#DCD9D0] rounded"
                      />
                    </div>
                    <div className="col-span-12 md:col-span-3">
                      <input
                        type="text"
                        value={a.label}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.map((x) =>
                              x.id === a.id ? { ...x, label: e.target.value } : x
                            ),
                          })
                        }
                        className="w-full px-2 py-1 text-sm border border-[#DCD9D0] rounded"
                      />
                    </div>
                    <div className="col-span-12 md:col-span-2">
                      <input
                        type="text"
                        value={a.dimension ?? ''}
                        placeholder="Dimension"
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.map((x) =>
                              x.id === a.id ? { ...x, dimension: e.target.value } : x
                            ),
                          })
                        }
                        className="w-full px-2 py-1 font-mono text-[11px] border border-[#DCD9D0] rounded"
                      />
                    </div>
                    <div className="col-span-5 md:col-span-2">
                      <select
                        value={a.category}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.map((x) =>
                              x.id === a.id
                                ? { ...x, category: e.target.value as typeof a.category }
                                : x
                            ),
                          })
                        }
                        className="w-full px-2 py-1 border border-[#DCD9D0] rounded bg-white"
                      >
                        <option value="Cuisine">Cuisine</option>
                        <option value="Dressing">Dressing</option>
                        <option value="Éclairage & Profilés">Éclairage &amp; Profilés</option>
                      </select>
                    </div>
                    <div className="col-span-5 md:col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={a.priceUnit}
                        onChange={(e) =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.map((x) =>
                              x.id === a.id
                                ? { ...x, priceUnit: Number(e.target.value) || 0 }
                                : x
                            ),
                          })
                        }
                        className="w-full px-2 py-1 font-mono tabular-nums border border-[#DCD9D0] rounded"
                      />
                      <span className="text-[#6E6A61]">DH</span>
                    </div>
                    <div className="col-span-2 md:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...tariffs,
                            blauerAccessories: tariffs.blauerAccessories.filter(
                              (x) => x.id !== a.id
                            ),
                          })
                        }
                        className="p-1.5 text-[#78746B] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {a.variants && a.variants.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pl-0 md:pl-12 pt-1">
                      <span className="text-[11px] text-[#6E6A61]">Dimensions :</span>
                      {a.variants.map((v, vIdx) => (
                        <div
                          key={v.dimension}
                          className="inline-flex items-center gap-1.5 px-2 py-1 bg-[#FAF9F6] border border-[#E5E2DA] rounded"
                        >
                          <span className="font-mono text-[11px] text-[#57534A]">
                            {v.dimension}
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={v.priceUnit}
                            onChange={(e) => {
                              const nextPrice = Number(e.target.value) || 0;
                              onChange({
                                ...tariffs,
                                blauerAccessories: tariffs.blauerAccessories.map((x) =>
                                  x.id === a.id && x.variants
                                    ? {
                                        ...x,
                                        variants: x.variants.map((vv, idx) =>
                                          idx === vIdx ? { ...vv, priceUnit: nextPrice } : vv
                                        ),
                                      }
                                    : x
                                ),
                              });
                            }}
                            className="w-16 px-1.5 py-0.5 font-mono text-[11px] tabular-nums bg-white border border-[#DCD9D0] rounded"
                          />
                          <span className="text-[10px] text-[#6E6A61]">DH</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 6: COMPANY & DEFAULTS */}
      {tab === 'company' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              Identité Atelier (En-tête Devis Client)
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#57534A] mb-1">Raison sociale / Enseigne</label>
                <input
                  type="text"
                  value={tariffs.workshopName}
                  onChange={(e) => onChange({ ...tariffs, workshopName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534A] mb-1">Activité</label>
                <input
                  type="text"
                  value={tariffs.workshopSubtitle}
                  onChange={(e) => onChange({ ...tariffs, workshopSubtitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534A] mb-1">Adresse</label>
                <input
                  type="text"
                  value={tariffs.workshopAddress}
                  onChange={(e) => onChange({ ...tariffs, workshopAddress: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#57534A] mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={tariffs.workshopPhone}
                    onChange={(e) => onChange({ ...tariffs, workshopPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#DCD9D0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#57534A] mb-1">Email</label>
                  <input
                    type="text"
                    value={tariffs.workshopEmail}
                    onChange={(e) => onChange({ ...tariffs, workshopEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#DCD9D0] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#57534A] mb-1">ICE / Identifiant fiscal</label>
                <input
                  type="text"
                  value={tariffs.workshopIce}
                  onChange={(e) => onChange({ ...tariffs, workshopIce: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#DCD9D0] rounded-md"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              Paramètres par défaut des nouveaux devis
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#57534A] mb-1">Marge Atelier (%)</label>
                <input
                  type="number"
                  value={tariffs.defaultSettings.marginPercent}
                  onChange={(e) =>
                    onChange({
                      ...tariffs,
                      defaultSettings: {
                        ...tariffs.defaultSettings,
                        marginPercent: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534A] mb-1">
                  Pose forfait défaut (DH)
                </label>
                <input
                  type="number"
                  value={tariffs.defaultSettings.installationValue}
                  onChange={(e) =>
                    onChange({
                      ...tariffs,
                      defaultSettings: {
                        ...tariffs.defaultSettings,
                        installationValue: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534A] mb-1">
                  Transport Casablanca (DH)
                </label>
                <input
                  type="number"
                  value={tariffs.defaultSettings.transportCasablanca}
                  onChange={(e) =>
                    onChange({
                      ...tariffs,
                      defaultSettings: {
                        ...tariffs.defaultSettings,
                        transportCasablanca: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534A] mb-1">
                  Chute marbre par défaut (%)
                </label>
                <input
                  type="number"
                  value={tariffs.defaultSettings.marbleWastePercent}
                  onChange={(e) =>
                    onChange({
                      ...tariffs,
                      defaultSettings: {
                        ...tariffs.defaultSettings,
                        marbleWastePercent: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#DCD9D0] rounded-md"
                />
              </div>
            </div>
            <div className="pt-2 flex items-center gap-2 text-xs text-[#16A34A]">
              <Check className="w-4 h-4" />
              <span>Toutes vos modifications tarifaires sont enregistrées instantanément.</span>
            </div>
          </div>
        </div>
      )}

      {/* Quiet reminder of active count */}
      <div className="text-xs text-[#6E6A61] flex flex-wrap items-center gap-3">
        <span>{tariffs.materials.length} matériaux</span>
        <span aria-hidden="true">·</span>
        <span>{tariffs.caissonPresets.length} caissons types</span>
        <span aria-hidden="true">·</span>
        <span>{(tariffs.doorPresets ?? []).length} façades SGL</span>
        <span aria-hidden="true">·</span>
        <span>{tariffs.marbles.length} pierres &amp; marbres</span>
        <span aria-hidden="true">·</span>
        <span>{tariffs.blauerAccessories.length} références BLAUER</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono">
          Transport défaut : {formatMAD(tariffs.defaultSettings.transportCasablanca)}
        </span>
      </div>
    </div>
  );
};
