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
  Download,
  Loader2,
} from 'lucide-react';
import {
  DEFAULT_TARIFFS,
  createDefaultPayments,
  createDefaultProfitability,
  createEmptyDevis,
  createSampleDevis,
  mergeDefaultTariffImages,
  migrateLegacyDevisBlauer,
} from './data/defaults';
import { DevisDocument, PaymentTrancheRecord, ProjectStatus, TariffCatalog } from './types/devis';
import { NumericInput } from './components/NumericInput';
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
import { ContractView } from './components/ContractView';
import { DebitageView } from './components/DebitageView';
import { ProfitabilityView } from './components/ProfitabilityView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { getProjectTypeLabel, useLanguage } from './utils/i18n';
import { PROJECT_STATUS_META } from './utils/profitability';
import { buildClientWhatsAppMessage, buildWhatsAppHref } from './utils/whatsapp';

type AppView =
  | 'calculator'
  | 'debitage'
  | 'profitability'
  | 'tariffs'
  | 'history'
  | 'devis'
  | 'contract';
type CalcTab = 'client' | 'caissons' | 'marble' | 'doors' | 'blauer' | 'logistics';

function normalizeDevisDocument(doc: DevisDocument, tariffs: TariffCatalog): DevisDocument {
  const migrated = migrateLegacyDevisBlauer(doc, tariffs);
  const payments = migrated.payments ?? createDefaultPayments();
  const tranchesSum = (payments.tranches ?? []).reduce(
    (s, tr) => s + Math.max(0, Number(tr.paidAmount) || 0),
    0
  );
  return {
    ...migrated,
    status: migrated.status ?? 'en_attente',
    profitability: migrated.profitability ?? createDefaultProfitability(),
    payments,
    advancePaidMad:
      migrated.advancePaidMad !== undefined ? migrated.advancePaidMad : tranchesSum,
  };
}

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
    normalizeDevisDocument(
      loadFromStorage<DevisDocument>(STORAGE_KEYS.CURRENT_DEVIS, createSampleDevis(tariffs)),
      tariffs
    )
  );

  const [savedQuotes, setSavedQuotes] = useState<DevisDocument[]>(() =>
    loadFromStorage<DevisDocument[]>(STORAGE_KEYS.SAVED_DEVIS, []).map((q) =>
      normalizeDevisDocument(q, tariffs)
    )
  );

  const [view, setView] = useState<AppView>('calculator');
  const [calcTab, setCalcTab] = useState<CalcTab>('caissons');
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const { lang, setLang, t } = useLanguage();
  const [exportingAppHtml, setExportingAppHtml] = useState(false);
  const isLocalFile =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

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

  // Debounced auto-save to CRM Historique whenever the project has meaningful content or is already saved
  useEffect(() => {
    const hasMeaningfulContent =
      Boolean(devis.client.name.trim()) ||
      Boolean(devis.client.phone.trim()) ||
      devis.caissons.length > 0 ||
      devis.doors.length > 0 ||
      devis.blauer.length > 0 ||
      devis.marble.enabled ||
      (devis.payments?.tranches ?? []).some((tr) => tr.paidAmount > 0);

    const timer = window.setTimeout(() => {
      setSavedQuotes((prev) => {
        const exists = prev.some((q) => q.id === devis.id);
        if (!exists && !hasMeaningfulContent) {
          return prev;
        }
        const stamped: DevisDocument = {
          ...devis,
          updatedAt: new Date().toISOString(),
        };
        if (exists) {
          return prev.map((q) => (q.id === stamped.id ? stamped : q));
        }
        return [stamped, ...prev];
      });
    }, 700);

    return () => window.clearTimeout(timer);
  }, [devis]);

  const totals = useMemo(() => calculateDevisTotals(devis, tariffs), [devis, tariffs]);
  const quickClientWaHref = useMemo(
    () =>
      buildWhatsAppHref(
        buildClientWhatsAppMessage(devis, totals, tariffs, lang === 'ar' ? 'darija' : 'fr'),
        devis.client.phone
      ),
    [devis, totals, tariffs, lang]
  );

  const activeMedia = useMemo(() => {
    if (calcTab === 'marble') {
      return {
        ...SHOWROOM_MEDIA.marble,
        caption: t(
          SHOWROOM_MEDIA.marble.caption,
          'الرخام والتفصيل · تقطيع 45° وبروفيلات النحاس'
        ),
      };
    }
    if (
      devis.client.projectType === 'Dressing sur mesure' ||
      devis.client.projectType === 'Placard sur mesure' ||
      devis.client.projectType === 'Niche sur mesure'
    ) {
      return {
        ...SHOWROOM_MEDIA.dressing,
        caption: t(
          devis.client.projectType === 'Niche sur mesure'
            ? 'Niche & Rangements Sur Mesure · Noyer, Étagères & Finitions'
            : devis.client.projectType === 'Placard sur mesure'
              ? 'Placard Architectural Sur Mesure · Noyer & Finitions Atelier'
              : SHOWROOM_MEDIA.dressing.caption,
          devis.client.projectType === 'Niche sur mesure'
            ? 'نيش ورفوف حسب القياس · فينيسيون دقيق وتقطيع الورشة'
            : devis.client.projectType === 'Placard sur mesure'
              ? 'بلاكار عصري حسب القياس · خشب طبيعي وفينيسيون الورشة'
              : 'دريسينغ عصري · خشب الجوز، زجاج مدخن وإضاءة BLAUER'
        ),
      };
    }
    return {
      ...SHOWROOM_MEDIA.kitchen,
      caption: t(
        SHOWROOM_MEDIA.kitchen.caption,
        'مطبخ حسب القياس · فينيسيون مطفي وجزيرة رخام كالاكاتا'
      ),
    };
  }, [calcTab, devis.client.projectType, lang]);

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
    setDevis(normalizeDevisDocument(q, tariffs));
    setView('calculator');
  };

  const handleDuplicateQuote = (q: DevisDocument) => {
    const copy: DevisDocument = {
      ...normalizeDevisDocument(q, tariffs),
      id: `devis_${Date.now()}`,
      updatedAt: new Date().toISOString(),
      status: 'en_attente',
      advancePaidMad: 0,
      payments: createDefaultPayments(),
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

  const handleUpdateAdvancePaid = (val: number) => {
    const clean = Math.max(0, Math.round(val));
    setDevis((prev) => {
      const base = prev.payments?.tranches ?? createDefaultPayments().tranches;
      const otherPaid =
        Math.max(0, Number(base[1]?.paidAmount) || 0) +
        Math.max(0, Number(base[2]?.paidAmount) || 0);
      let nextTranches: [PaymentTrancheRecord, PaymentTrancheRecord, PaymentTrancheRecord];
      if (clean >= otherPaid) {
        nextTranches = [
          { ...base[0], paidAmount: clean - otherPaid },
          base[1],
          base[2],
        ];
      } else {
        nextTranches = [
          { ...base[0], paidAmount: clean },
          { ...base[1], paidAmount: 0 },
          { ...base[2], paidAmount: 0 },
        ];
      }
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        advancePaidMad: clean,
        payments: { tranches: nextTranches },
      };
    });
  };

  const handleDeleteQuote = (id: string) => {
    setSavedQuotes((prev) => prev.filter((q) => q.id !== id));
  };

  const handleUpdateQuoteStatus = (id: string, status: ProjectStatus) => {
    const now = new Date().toISOString();
    setSavedQuotes((prev) =>
      prev.map((q) => (q.id === id ? { ...q, status, updatedAt: now } : q))
    );
    if (devis.id === id) {
      setDevis((prev) => ({ ...prev, status }));
    }
  };

  const handleDownloadOfflineAppHtml = async () => {
    if (exportingAppHtml || isLocalFile) return;
    setExportingAppHtml(true);
    try {
      const resp = await fetch('/api/export-app-html');
      if (!resp.ok) {
        throw new Error('Export HTML indisponible');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SK_KOUZINA_App_Hors_Ligne.html';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // Silently ignore if offline
    } finally {
      setExportingAppHtml(false);
    }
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
          <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-xs lg:text-sm font-medium">
            {(
              [
                ['calculator', t('Calculateur', 'الحاسبة')],
                ['debitage', t('Débitage', 'التقطيع')],
                ['profitability', t('Rentabilité Atelier', 'الربح والتكاليف')],
                ['tariffs', t('Tarifs', 'التعريفات')],
                ['history', t('Historique', 'السجل')],
                ['devis', t('Devis Client', 'الاعتماد / الدوفي')],
                ['contract', 'عقد اتفاق / Contrat'],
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

          {/* Zone 3: Language Switcher + Install + Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center rounded-md border border-[#38352E] bg-[#1E1C18] p-0.5 text-[11px] font-semibold"
              role="group"
              aria-label="Langue / اللغة"
            >
              <button
                type="button"
                onClick={() => setLang('fr')}
                className={`px-2 py-1 rounded transition-colors ${
                  lang === 'fr'
                    ? 'bg-[#C49A5C] text-[#141311]'
                    : 'text-[#B5B0A5] hover:text-white'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`px-2 py-1 rounded transition-colors ${
                  lang === 'ar'
                    ? 'bg-[#C49A5C] text-[#141311]'
                    : 'text-[#B5B0A5] hover:text-white'
                }`}
              >
                العربية
              </button>
            </div>
            <PWAInstallButton />
            {view === 'devis' || view === 'contract' || view === 'debitage' ? (
              <button
                type="button"
                onClick={() => {
                  if (view === 'debitage') {
                    const prevTitle = document.title;
                    const safeRef = (devis.client.reference || 'SK_KOUZINA').replace(
                      /[^A-Za-z0-9_-]+/g,
                      '_'
                    );
                    document.title = `Fiche_Debitage_${safeRef}`;
                    window.print();
                    window.setTimeout(() => {
                      document.title = prevTitle;
                    }, 800);
                    return;
                  }
                  window.print();
                }}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {view === 'contract'
                    ? t('Imprimer Contrat', 'طباعة العقد')
                    : view === 'debitage'
                      ? t('Exporter PDF / Imprimer', 'تصدير PDF / طباعة')
                      : t('Imprimer Devis', 'طباعة الدوفي')}
                </span>
                <span className="sm:hidden">{t('Imprimer', 'طباعة')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('devis')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('Aperçu Devis', 'معاينة الدوفي')}</span>
                <span className="sm:hidden">{t('Devis', 'الدوفي')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-[#26241F] px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto bg-[#1A1916]">
          {(
            [
              ['calculator', t('Calculateur', 'الحاسبة')],
              ['debitage', t('Débitage', 'التقطيع')],
              ['profitability', t('Rentabilité Atelier', 'الربح والتكاليف')],
              ['tariffs', t('Tarifs', 'التعريفات')],
              ['history', t('Historique', 'السجل')],
              ['devis', t('Devis Client', 'دوفي الزبون')],
              ['contract', 'عقد اتفاق / Contrat'],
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
                    <select
                      value={devis.status ?? 'en_attente'}
                      onChange={(e) =>
                        handleUpdateQuoteStatus(devis.id, e.target.value as ProjectStatus)
                      }
                      aria-label={t('Statut projet', 'حالة المشروع')}
                      className="ms-1 px-2 py-0.5 text-[11px] font-semibold bg-[#24221E] text-[#E6C58D] border border-[#38352E] rounded focus:outline-none focus:border-[#C49A5C]"
                    >
                      {(Object.keys(PROJECT_STATUS_META) as ProjectStatus[]).map((st) => (
                        <option key={st} value={st} className="bg-[#141311] text-[#F5F3EE]">
                          {PROJECT_STATUS_META[st].labelAr} / {PROJECT_STATUS_META[st].labelFr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance text-white">
                    {devis.client.name
                      ? t(`Projet ${devis.client.name}`, `مشروع ${devis.client.name}`)
                      : t('Studio de Chiffrage Sur Mesure', 'ستوديو حساب المطابخ والدريسينغ')}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#B5B0A5] max-w-xl">
                    {getProjectTypeLabel(devis.client.projectType, lang)} —{' '}
                    {t(
                      'Configurez vos caissons, plan de marbre, façades, charnières et accessoires BLAUER avec calcul instantané des marges.',
                      'اضبط الصناديق، الرخام، الأبواب، المفصلات وإكسسوارات BLAUER مع حساب فوري للتكلفة وهامش الربح.'
                    )}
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
                          {t('Enregistré', 'تم الحفظ')}
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          {t('Enregistrer', 'حفظ')}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateNew}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#F5F3EE] bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      <FilePlus className="w-3.5 h-3.5" />
                      {t('Nouveau Devis', 'دوفي جديد')}
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="px-3 py-2 text-xs font-medium text-[#B5B0A5] hover:text-white bg-transparent border border-[#38352E] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                    >
                      {t('Exemple Cuisine', 'مثال مطبخ')}
                    </button>
                    {!isLocalFile && (
                      <button
                        type="button"
                        onClick={handleDownloadOfflineAppHtml}
                        disabled={exportingAppHtml}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#E6C58D] hover:text-white bg-[#24221E] hover:bg-[#2F2D28] border border-[#C49A5C]/40 rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] disabled:opacity-60"
                        title={t(
                          "Télécharger toute l'application en un seul fichier HTML utilisable sans internet",
                          'تحميل التطبيق كامل فملف HTML واحد يشتغل بلا أنترنيت'
                        )}
                      >
                        {exportingAppHtml ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        {exportingAppHtml
                          ? t('Préparation...', 'جاري التحضير...')
                          : t('Fichier HTML', 'ملف HTML')}
                      </button>
                    )}
                  </div>

                  <div className="hidden sm:block text-end">
                    <div className="text-[11px] text-[#A8A398]">
                      {t('Total Client Estimé', 'المجموع التقديري للزبون')}
                    </div>
                    <div className="text-xl font-mono font-bold tabular-nums text-[#C49A5C]" dir="ltr">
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
                      {t('Showroom & Atelier · Casablanca', 'المعرض والورشة · الدار البيضاء')}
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
                className={`text-start p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'caissons'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">{t('01 · Caissons', '01 · الصناديق')}</div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1" dir="ltr">
                  {formatMAD(totals.caissons.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {devis.caissons.reduce((s, c) => s + c.quantity, 0)} {t('modules', 'صندوق')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCalcTab('marble')}
                className={`text-start p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'marble'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">
                  {t('02 · Marbre & Plan', '02 · الرخام والسطح')}
                </div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1" dir="ltr">
                  {formatMAD(totals.marble.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {formatNumber(totals.marble.billedSurfaceM2, 2)} m² {t('facturés', 'محتسبة')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCalcTab('doors')}
                className={`text-start p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'doors'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">
                  {t('03 · Portes & Charnières', '03 · الأبواب والمفصلات')}
                </div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1" dir="ltr">
                  {formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {totals.doors.totalDoorsCount} {t('portes', 'باب')} ·{' '}
                  {totals.hinges.sambleQty +
                    totals.hinges.demiCoudeQty +
                    totals.hinges.coudeQty}{' '}
                  {t('charn.', 'مفصلة')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCalcTab('blauer')}
                className={`text-start p-3.5 rounded-xl border transition-all bg-white ${
                  calcTab === 'blauer'
                    ? 'border-[#9A6B32] ring-1 ring-[#9A6B32]'
                    : 'border-[#E5E2DA] hover:border-[#C5BFB3]'
                }`}
              >
                <div className="text-[11px] text-[#6E6A61]">
                  {t('04 · Accessoires BLAUER', '04 · إكسسوارات BLAUER')}
                </div>
                <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18] mt-1" dir="ltr">
                  {formatMAD(totals.blauer.clientPrice)}
                </div>
                <div className="text-[11px] text-[#57534A] mt-0.5 font-mono">
                  {devis.blauer.reduce((s, b) => s + b.quantity, 0)} {t('équipements', 'قطعة')}
                </div>
              </button>
            </section>

            {/* Calculator Section Tabs (horizontally scrollable on mobile) */}
            <div className="flex items-center gap-1.5 p-1.5 bg-[#EAE6DC] rounded-xl overflow-x-auto">
              {(
                [
                  ['client', t('Client & Projet', 'الزبون والمشروع'), User],
                  ['caissons', t('Caissons', 'الصناديق'), Layers],
                  ['marble', t('Marbre & Plan', 'الرخام'), Grid2x2],
                  ['doors', t('Portes & Charnières', 'الأبواب والمفصلات'), DoorOpen],
                  ['blauer', 'BLAUER', Package],
                  ['logistics', t('Pose & Marges', 'التركيب والربح'), SlidersHorizontal],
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
                    {t('Synthèse Chiffrage Atelier', 'ملخص حساب الورشة')}
                  </div>
                  <div className="text-2xl font-mono font-bold tabular-nums text-white mt-1" dir="ltr">
                    {formatMAD(totals.totalClientTTC)}
                  </div>
                  <div className="text-xs text-[#A8A398]">
                    {t('Net à payer client', 'الصافي للأداء من الزبون')} (
                    {devis.logistics.tvaPercent > 0 ? 'TTC' : t('Net', 'صافي')})
                  </div>
                </div>

                {/* Lots Breakdown */}
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>
                      {t('Caissons', 'الصناديق')} ({devis.caissons.reduce((s, c) => s + c.quantity, 0)})
                    </span>
                    <span className="font-mono tabular-nums font-medium text-white" dir="ltr">
                      {formatMAD(totals.caissons.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>
                      {t('Marbre', 'الرخام')} ({formatNumber(totals.marble.billedSurfaceM2, 2)} m²)
                    </span>
                    <span className="font-mono tabular-nums font-medium text-white" dir="ltr">
                      {formatMAD(totals.marble.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>
                      {t('Portes & Façades', 'الأبواب والواجهات')} ({totals.doors.totalDoorsCount})
                    </span>
                    <span className="font-mono tabular-nums font-medium text-white" dir="ltr">
                      {formatMAD(totals.doors.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>
                      {t('Charnières & Ferrage', 'المفصلات والحديد')} (
                      {totals.hinges.sambleQty +
                        totals.hinges.demiCoudeQty +
                        totals.hinges.coudeQty}
                      )
                    </span>
                    <span className="font-mono tabular-nums font-medium text-white" dir="ltr">
                      {formatMAD(totals.hinges.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>{t('Accessoires BLAUER', 'إكسسوارات BLAUER')}</span>
                    <span className="font-mono tabular-nums font-medium text-white" dir="ltr">
                      {formatMAD(totals.blauer.clientPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#B5B0A5]">
                    <span>{t('Pose & Transport', 'التركيب والنقل')}</span>
                    <span className="font-mono tabular-nums font-medium text-white" dir="ltr">
                      {formatMAD(totals.installation.clientPrice + totals.transport.clientPrice)}
                    </span>
                  </div>
                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-[#E6C58D]">
                      <span>{t('Remise', 'تخفيض')}</span>
                      <span className="font-mono tabular-nums" dir="ltr">
                        - {formatMAD(totals.discountAmount)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Client Advance Payment & Remaining Balance */}
                <div className="pt-3.5 border-t border-[#2A2823] space-y-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-medium text-[#E6C58D] mb-1">
                      {'التسبيق المدفوع / Avance reçue (DH)'}
                    </label>
                    <NumericInput
                      min={0}
                      minOnBlur={0}
                      fallbackOnBlur={0}
                      value={totals.advancePaidMad}
                      onChange={handleUpdateAdvancePaid}
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold tabular-nums bg-[#1E1C18] text-white border border-[#38352E] rounded-md focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div className="flex items-center justify-between bg-[#1E1C18] px-3 py-2 rounded-lg border border-[#D4AF37]/40">
                    <span className="text-[11px] text-[#E6C58D]">
                      {'الباقي بذمة الزبون / Reste à payer'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#D4AF37]" dir="ltr">
                      {formatMAD(totals.remainingToPayMad)}
                    </span>
                  </div>
                </div>

                {/* Quick Margin Slider & Internal Atelier Costs */}
                <div className="pt-3.5 border-t border-[#2A2823] space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#B5B0A5]">{t('Marge Atelier', 'هامش الربح')}</span>
                      <span className="font-mono font-semibold text-[#C49A5C]" dir="ltr">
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

                  {/* تكلفة الورشة الداخلية (مخفية على الزبون) */}
                  <div className="bg-[#1E1C18] p-3 rounded-lg border border-[#2A2823] space-y-2">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#C49A5C] font-semibold">
                      <span>{'تكلفة الورشة (داخلي)'}</span>
                      <span>{t('Masqué client', 'مخفي')}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-[#A8A398] mb-0.5 truncate">
                          {"اليد العاملة / Main d'œuvre"}
                        </label>
                        <NumericInput
                          min={0}
                          minOnBlur={0}
                          fallbackOnBlur={0}
                          value={devis.profitability?.laborCostMad ?? 0}
                          onChange={(val) =>
                            setDevis((prev) => ({
                              ...prev,
                              updatedAt: new Date().toISOString(),
                              profitability: {
                                ...(prev.profitability ?? createDefaultProfitability()),
                                laborCostMad: val,
                              },
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#141311] text-white border border-[#38352E] rounded focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#A8A398] mb-0.5 truncate">
                          {'التنقل والدولي / Transport'}
                        </label>
                        <NumericInput
                          min={0}
                          minOnBlur={0}
                          fallbackOnBlur={0}
                          value={devis.profitability?.transportMiscCostMad ?? 0}
                          onChange={(val) =>
                            setDevis((prev) => ({
                              ...prev,
                              updatedAt: new Date().toISOString(),
                              profitability: {
                                ...(prev.profitability ?? createDefaultProfitability()),
                                transportMiscCostMad: val,
                              },
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#141311] text-white border border-[#38352E] rounded focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-[#2A2823]">
                      <div>
                        <div className="text-[11px] text-[#A8A398]">{t('Coût Atelier', 'تكلفة الورشة')}</div>
                        <div className="font-mono font-semibold tabular-nums text-white mt-0.5" dir="ltr">
                          {formatMAD(totals.totalAtelierCost)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#A8A398]">{t('Bénéfice Net', 'الربح الصافي')}</div>
                        <div
                          className={`font-mono font-semibold tabular-nums mt-0.5 ${
                            totals.workshopMarginAmount >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'
                          }`}
                          dir="ltr"
                        >
                          {formatMAD(totals.workshopMarginAmount)}
                        </div>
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
                  {t('Générer le Devis Client (Imprimable)', 'إصدار الدوفي للزبون (للطباعة)')}
                </button>

                <a
                  href={quickClientWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-lg transition-colors"
                >
                  {'📲 إرسال واتساب للزبون'}
                </a>
              </aside>
            </div>
          </div>
        )}

        {view === 'debitage' && (
          <DebitageView
            devis={devis}
            tariffs={tariffs}
            onUpdate={setDevis}
          />
        )}

        {view === 'profitability' && (
          <ProfitabilityView
            devis={devis}
            tariffs={tariffs}
            totals={totals}
            onUpdate={setDevis}
            onGoToDebitage={() => setView('debitage')}
          />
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
            onUpdateQuoteStatus={handleUpdateQuoteStatus}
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

        {view === 'contract' && (
          <ContractView
            devis={devis}
            tariffs={tariffs}
            totalClientNetToPay={totals.totalClientTTC}
            advancePaidMad={totals.advancePaidMad}
            remainingToPayMad={totals.remainingToPayMad}
            onUpdate={setDevis}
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
          <div className="flex flex-wrap items-center gap-3">
            {!isLocalFile && (
              <button
                type="button"
                onClick={handleDownloadOfflineAppHtml}
                disabled={exportingAppHtml}
                className="inline-flex items-center gap-1.5 font-medium text-[#9A6B32] hover:text-[#1C1B18] transition-colors disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingAppHtml
                  ? t('Génération HTML...', 'جاري تجهيز HTML...')
                  : t('Télécharger l’app complète (.html)', 'تحميل التطبيق كامل (.html)')}
              </button>
            )}
            <span>
              {t(
                'Données enregistrées localement dans votre navigateur',
                'البيانات محفوظة محلياً على جهازك'
              )}
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Action Bar (within 15% sticky height cap) */}
      {view === 'calculator' && (
        <div className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#141311] text-white border-t border-[#2A2823] px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-[#A8A398] truncate">
              {t('Net Client', 'الصافي للزبون')} (
              {devis.logistics.tvaPercent > 0 ? 'TTC' : t('Net', 'صافي')})
            </div>
            <div className="text-base font-mono font-bold tabular-nums text-[#C49A5C]" dir="ltr">
              {formatMAD(totals.totalClientTTC)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setView('devis')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <FileText className="w-4 h-4" />
            {t('Voir Devis', 'عرض الدوفي')}
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
