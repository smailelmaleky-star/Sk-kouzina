import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileText,
  Layers,
  Grid2x2,
  DoorOpen,
  Package,
  SlidersHorizontal,
  User,
  Save,
  FilePlus,
  Printer,
} from 'lucide-react';
import {
  DEFAULT_TARIFFS,
  createEmptyDevis,
  createSampleDevis,
  mergeDefaultTariffImages,
  migrateLegacyDevisBlauer,
} from './data/defaults';
import { DevisDocument, TariffCatalog } from './types/devis';
import {
  STORAGE_KEYS,
  calculateDevisTotals,
  formatMAD,
  formatNumber,
  loadFromStorage,
  saveToStorage,
} from './utils/calculations';
import {
  BlauerSection,
  CaissonsSection,
  ClientSection,
  DoorsHingesSection,
  LogisticsSection,
  MarbleSection,
} from './components/CalculatorSections';
import { TariffsEditor } from './components/TariffsEditor';
import { SavedQuotesView } from './components/SavedQuotesView';
import { ClientDevisView } from './components/ClientDevisView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type AppView = 'calculator' | 'tariffs' | 'history' | 'devis';
type CalcTab = 'client' | 'caissons' | 'marble' | 'doors' | 'blauer' | 'logistics';

const SHOWROOM_MEDIA = {
  kitchen: {
    src: '/src/assets/images/hero_kitchen_showroom_1797316142043.jpg',
    alt: 'Cuisine contemporaine sur mesure SK KOUZINA en laqué mat cachemire et îlot marbre Calacatta',
    caption: 'Cuisine Sur Mesure · Laqué Mat & Îlot Calacatta',
  },
  dressing: {
    src: '/src/assets/images/dressing_walnut_led_1797316141686.jpg',
    alt: 'Dressing architectural en noyer naturel et vitrines aluminium fumé avec éclairage LED intégré',
    caption: 'Dressing Architectural · Noyer, Verre Fumé & LED BLAUER',
  },
  marble: {
    src: '/src/assets/images/marble_quartz_detail_1797316142556.jpg',
    alt: 'Détail plan de travail quartz Calacatta avec assemblage onglet 45° et profilé laiton brossé',
    caption: 'Marbrerie & Façonnage · Onglet 45° & Profilés Laiton',
  },
} as const;

export default function App() {
  const [tariffs, setTariffs] = useState<TariffCatalog>(() =>
    mergeDefaultTariffImages(
      loadFromStorage<TariffCatalog>(STORAGE_KEYS.TARIFFS, DEFAULT_TARIFFS)
    )
  );

  const [devis, setDevis] = useState<DevisDocument>(() =>
    migrateLegacyDevisBlauer(
      loadFromStorage<DevisDocument>(STORAGE_KEYS.CURRENT_DEVIS, createSampleDevis(tariffs)),
      tariffs
    )
  );

  const [savedQuotes, setSavedQuotes] = useState<DevisDocument[]>(() =>
    loadFromStorage<DevisDocument[]>(STORAGE_KEYS.SAVED_DEVIS, [])
  );

  const [view, setView] = useState<AppView>('calculator');
  const [calcTab, setCalcTab] = useState<CalcTab>('caissons');
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Sync to localStorage automatically
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.TARIFFS, tariffs);
  }, [tariffs]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.CURRENT_DEVIS, devis);
  }, [devis]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.SAVED_DEVIS, savedQuotes);
  }, [savedQuotes]);

  const totals = useMemo(() => calculateDevisTotals(devis, tariffs), [devis, tariffs]);

  const activeMedia = useMemo(() => {
    if (calcTab === 'marble') return SHOWROOM_MEDIA.marble;
    if (devis.client.projectType === 'Dressing sur mesure') return SHOWROOM_MEDIA.dressing;
    return SHOWROOM_MEDIA.kitchen;
  }, [calcTab, devis.client.projectType]);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [activeMedia.src]);

  const handleSaveToHistory = () => {
    const stamped: DevisDocument = {
      ...devis,
      updatedAt: new Date().toISOString(),
    };
    setSavedQuotes((prev) => {
      const exists = prev.some((q) => q.id === stamped.id);
      if (exists) {
        return prev.map((q) => (q.id === stamped.id ? stamped : q));
      }
      return [stamped, ...prev];
    });
    setSaveFeedback(true);
    window.setTimeout(() => setSaveFeedback(false), 2200);
  };

  const handleCreateNew = () => {
    setDevis(createEmptyDevis(tariffs));
    setCalcTab('client');
    setView('calculator');
  };

  const handleLoadSample = () => {
    setDevis(createSampleDevis(tariffs));
    setCalcTab('caissons');
    setView('calculator');
  };

  const handleLoadQuote = (q: DevisDocument) => {
    setDevis(migrateLegacyDevisBlauer(q, tariffs));
    setView('calculator');
  };

  const handleDuplicateQuote = (q: DevisDocument) => {
    const copy: DevisDocument = {
      ...q,
      id: `devis_${Date.now()}`,
      updatedAt: new Date().toISOString(),
      client: {
        ...q.client,
        reference: `${q.client.reference}-COPIE`,
        date: new Date().toISOString().slice(0, 10),
      },
    };
    setSavedQuotes((prev) => [copy, ...prev]);
    setDevis(copy);
    setView('calculator');
  };

  const handleDeleteQuote = (id: string) => {
    setSavedQuotes((prev) => prev.filter((q) => q.id !== id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F3EE] text-[#1C1B18]">
      {/* Strict 3-Zone Obsidian Studio Top Bar */}
      <header className="no-print md:sticky md:top-0 z-30 bg-[#141311] text-[#F5F3EE] border-b border-[#2A2823]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setView('calculator')}
            className="font-display text-lg font-bold tracking-wider text-[#F5F3EE] whitespace-nowrap shrink-0 text-left"
          >
            {tariffs.workshopName}
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['calculator', 'Calculateur'],
                ['tariffs', 'Tarifs'],
                ['history', 'Historique'],
                ['devis', 'Devis Client'],
              ] as [AppView, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  view === id
                    ? 'border-[#C49A5C] text-[#F5F3EE]'
                    : 'border-transparent text-[#A8A398] hover:text-[#F5F3EE]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Install + Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            {view === 'devis' ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimer Devis
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('devis')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <FileText className="w-3.5 h-3.5" />
                Aperçu Devis
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-[#26241F] px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto bg-[#1A1916]">
          {(
            [
              ['calculator', 'Calculateur'],
              ['tariffs', 'Tarifs'],
              ['history', 'Historique'],
              ['devis', 'Devis Client'],
            ] as [AppView, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 min-h-[38px] ${
                view === id ? 'bg-[#C49A5C] text-[#141311] font-semibold' : 'text-[#B5B0A5] bg-[#24221E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-8">
        {view === 'calculator' && (
          <div className="space-y-6">
            {/* Architectural Showroom Split Header (2-column items-stretch) */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left Studio Dossier Panel */}
              <div className="lg:col-span-7 bg-[#141311] text-[#F5F3EE] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5 border border-[#2A2823]">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#B5B0A5]">
                    <span className="text-[#C49A5C] font-medium">{tariffs.workshopSubtitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tariffs.workshopAddress}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#E8E4DA]">{devis.client.reference}</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance text-white">
                    {devis.client.name
                      ? `Projet ${devis.client.name}`
                      : 'Studio de Chiffrage Sur Mesure'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#B5B0A5] max-w-xl">
                    {devis.client.projectType} — Configurez vos caissons, plan de marbre, façades,
                    charnières et accessoires BLAUER avec calcul instantané des marges.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#2A2823]">
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleSaveToHistory}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] flex-1 sm:flex-initial"
                    >
                      {saveFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Enregistré
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          Enregistrer
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateNew}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#F5F3EE] bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      <FilePlus className="w-3.5 h-3.5" />
                      Nouveau Devis
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="px-3 py-2 text-xs font-medium text-[#B5B0A5] hover:text-white bg-transparent border border-[#38352E] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      Exemple Cuisine
                    </button>
                  </div>

                  <div className="hidden sm:block text-right">
                    <div className="text-[11px] text-[#A8A398]">Total Client Estimé</div>
                    <div className="text-xl font-mono font-bold tabular-nums text-[#C49A5C]">
                      {formatMAD(totals.totalClientTTC)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Showroom Visual Frame */}
              <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-[#DCD8CF] bg-[#1E1C18] min-h-[180px] lg:min-h-0">
                {!heroImgFailed ? (
                  <img
                    src={activeMedia.src}
                    alt={activeMedia.alt}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-48 sm:h-56 lg:h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-48 lg:h-full bg-gradient-to-br from-[#23201B] via-[#1A1814] to-[#2E271E] flex items-center justify-center p-6 text-center">
                    <div>
                      <div className="text-sm font-semibold text-[#C49A5C]">
                        {tariffs.workshopName}
                      </div>
                      <div className="text-xs text-[#B5B0A5] mt-1">{activeMedia.caption}</div>
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none" />
                <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2 text-white">
                  <div>
                    <div className="text-[11px] text-[#E6C58D] font-medium">
                      Showroom &amp; Atelier · Casablanca
                    </div>
                    <div className="text-xs sm:text-sm font-medium text-white">
                      {activeMedia.caption}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 4-Column Quick KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setCalcTab('caissons')}
                className={`text-left p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'caissons'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">01 · Caissons</div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1">
                  {formatMAD(totals.caissons.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {devis.caissons.reduce((s, c) => s + c.quantity, 0)} modules
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCalcTab('marble')}
                className={`text-left p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'marble'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">02 · Marbre &amp; Plan</div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1">
                  {formatMAD(totals.marble.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {formatNumber(totals.marble.billedSurfaceM2, 2)} m² facturés
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCalcTab('doors')}
                className={`text-left p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'doors'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">03 · Portes &amp; Charnières</div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1">
                  {formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {totals.doors.totalDoorsCount} portes ·{' '}
                  {totals.hinges.sambleQty +
                    totals.hinges.demiCoudeQty +
                    totals.hinges.coudeQty}{' '}
                  charn.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCalcTab('blauer')}
                className={`text-left p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'blauer'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">04 · Accessoires BLAUER</div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1">
                  {formatMAD(totals.blauer.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {devis.blauer.reduce((s, b) => s + b.quantity, 0)} équipements
                </div>
              </button>
            </section>

            {/* Calculator Section Tabs (horizontally scrollable on mobile) */}
            <div className="flex items-center gap-1.5 p-1.5 bg-[#EAE6DC] rounded-xl overflow-x-auto">
              {(
                [
                  ['client', 'Client & Projet', User],
                  ['caissons', 'Caissons', Layers],
                  ['marble', 'Marbre & Plan', Grid2x2],
                  ['doors', 'Portes & Charnières', DoorOpen],
                  ['blauer', 'BLAUER', Package],
                  ['logistics', 'Pose & Marges', SlidersHorizontal],
                ] as [CalcTab, string, typeof User][]
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCalcTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    calcTab === id
                      ? 'bg-[#141311] text-white shadow-xs'
                      : 'text-[#57534A] hover:text-[#1C1B18]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      calcTab === id ? 'text-[#C49A5C]' : 'text-[#9A6B32]'
                    }`}
                  />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* 2-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
              {/* Left Editor Viewport */}
              <section className="min-w-0">
                {calcTab === 'client' && (
                  <ClientSection
                    devis={devis}
                    tariffs={tariffs}
                    totals={totals}
                    onUpdate={setDevis}
                  />
                )}
                {calcTab === 'caissons' && (
                  <CaissonsSection
                    devis={devis}
                    tariffs={tariffs}
                    totals={totals}
                    onUpdate={setDevis}
                    onUpdateTariffs={setTariffs}
                  />
                )}
                {calcTab === 'marble' && (
                  <MarbleSection
                    devis={devis}
                    tariffs={tariffs}
                    totals={totals}
                    onUpdate={setDevis}
                    onUpdateTariffs={setTariffs}
                  />
                )}
                {calcTab === 'doors' && (
                  <DoorsHingesSection
                    devis={devis}
                    tariffs={tariffs}
                    totals={totals}
                    onUpdate={setDevis}
                  />
                )}
                {calcTab === 'blauer' && (
                  <BlauerSection
                    devis={devis}
                    tariffs={tariffs}
                    totals={totals}
                    onUpdate={setDevis}
                  />
                )}
                {calcTab === 'logistics' && (
                  <LogisticsSection
                    devis={devis}
                    tariffs={tariffs}
                    totals={totals}
                    onUpdate={setDevis}
                  />
                )}
              </section>

              {/* Right Sticky Obsidian Atelier Summary Sidebar */}
              <aside className="lg:sticky lg:top-22 bg-[#141311] text-[#F5F3EE] border border-[#2A2823] rounded-xl p-5 space-y-4">
                <div className="border-b border-[#2A2823] pb-3.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[#C49A5C]">
                    Synthèse Chiffrage Atelier
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-white mt-1">
                    {formatMAD(totals.totalClientTTC)}
                  </div>
                  <div className="text-xs text-[#A8A398]">
                    Net à payer client ({devis.logistics.tvaPercent > 0 ? 'TTC' : 'Net'})
                  </div>
                </div>

                {/* Lots Breakdown */}
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>Caissons ({devis.caissons.reduce((s, c) => s + c.quantity, 0)})</span>
                    <span className="font-mono tabular-nums font-medium text-white">
                      {formatMAD(totals.caissons.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>
                      Marbre ({formatNumber(totals.marble.billedSurfaceM2, 2)} m²)
                    </span>
                    <span className="font-mono tabular-nums font-medium text-white">
                      {formatMAD(totals.marble.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>Portes &amp; Façades ({totals.doors.totalDoorsCount})</span>
                    <span className="font-mono tabular-nums font-medium text-white">
                      {formatMAD(totals.doors.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>
                      Charnières &amp; Ferrage (
                      {totals.hinges.sambleQty +
                        totals.hinges.demiCoudeQty +
                        totals.hinges.coudeQty}
                      )
                    </span>
                    <span className="font-mono tabular-nums font-medium text-white">
                      {formatMAD(totals.hinges.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>Accessoires BLAUER</span>
                    <span className="font-mono tabular-nums font-medium text-white">
                      {formatMAD(totals.blauer.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>Pose &amp; Transport</span>
                    <span className="font-mono tabular-nums font-medium text-white">
                      {formatMAD(totals.installation.clientPrice + totals.transport.clientPrice)}
                    </span>
                  </div>
                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-[#E6C58D]">
                      <span>Remise</span>
                      <span className="font-mono tabular-nums">
                        - {formatMAD(totals.discountAmount)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Quick Margin Slider */}
                <div className="pt-3.5 border-t border-[#2A2823] space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#B5B0A5]">Marge Atelier</span>
                      <span className="font-mono font-semibold text-[#C49A5C]">
                        +{devis.logistics.marginPercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={70}
                      value={devis.logistics.marginPercent}
                      onChange={(e) =>
                        setDevis((prev) => ({
                          ...prev,
                          logistics: { ...prev.logistics, marginPercent: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-[#C49A5C]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#1E1C18] p-3 rounded-lg border border-[#2A2823]">
                    <div>
                      <div className="text-[11px] text-[#A8A398]">Coût Atelier</div>
                      <div className="font-mono font-semibold tabular-nums text-white mt-0.5">
                        {formatMAD(totals.totalAtelierCost)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#A8A398]">Bénéfice Net</div>
                      <div className="font-mono font-semibold tabular-nums text-[#4ADE80] mt-0.5">
                        {formatMAD(totals.workshopMarginAmount)}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setView('devis')}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-lg transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  Générer le Devis Client (Imprimable)
                </button>
              </aside>
            </div>
          </div>
        )}

        {view === 'tariffs' && (
          <TariffsEditor
            tariffs={tariffs}
            onChange={setTariffs}
            onResetDefaults={() => setTariffs(DEFAULT_TARIFFS)}
          />
        )}

        {view === 'history' && (
          <SavedQuotesView
            savedQuotes={savedQuotes}
            currentQuoteId={devis.id}
            tariffs={tariffs}
            onLoadQuote={handleLoadQuote}
            onDuplicateQuote={handleDuplicateQuote}
            onDeleteQuote={handleDeleteQuote}
            onCreateNew={handleCreateNew}
          />
        )}

        {view === 'devis' && (
          <ClientDevisView
            devis={devis}
            tariffs={tariffs}
            totals={totals}
            onBackToCalculator={() => setView('calculator')}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="no-print border-t border-[#E5E2DA] bg-white py-4 mt-12">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6A61]">
          <span>
            {tariffs.workshopName} · {tariffs.workshopSubtitle} · {tariffs.workshopAddress}
          </span>
          <span>Données enregistrées localement dans votre navigateur</span>
        </div>
      </footer>

      {/* Mobile Bottom Action Bar (within 15% sticky height cap) */}
      {view === 'calculator' && (
        <div className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#141311] text-white border-t border-[#2A2823] px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-[#A8A398] truncate">
              Net Client ({devis.logistics.tvaPercent > 0 ? 'TTC' : 'Net'})
            </div>
            <div className="text-base font-mono font-bold tabular-nums text-[#C49A5C]">
              {formatMAD(totals.totalClientTTC)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setView('devis')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <FileText className="w-4 h-4" />
            Voir Devis
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
