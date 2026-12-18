import React, { useState } from 'react';
import {
  Box,
  Camera,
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
  Ruler,
} from 'lucide-react';
import {
  createDefaultDebitageState,
  createDefaultPayments,
  createDefaultProfitability,
} from '../data/defaults';
import {
  BackType,
  BlauerLine,
  CaissonCategory,
  CaissonLine,
  CaissonPricingMode,
  DevisDocument,
  DevisTotals,
  DoorLine,
  HingeType,
  PaymentTrancheRecord,
  TariffCatalog,
  WorkType,
  WorkshopProfitability,
} from '../types/devis';
import {
  formatMAD,
  formatNumber,
  getBlauerUnitAtelierCost,
  getCaissonDevelopedM2,
  getCaissonUnitAtelierCost,
  getDoorUnitAtelierCost,
  recommendedHingesForHeight,
} from '../utils/calculations';
import {
  WORK_TYPE_RULES,
  applyConfiguratorEditToDevis,
  applySketchImportToDevis,
  detectCaissonShapeAndWing2,
  getDefaultBackMountMode,
  getDefaultShelfCount,
  getDefaultShelfCountByHeight,
  getDefaultTopStyleForCaisson,
  inferWorkTypeFromDevis,
  setWorkTypeOnDevis,
} from '../utils/debitage';
import {
  getBlauerCategoryLabel,
  getCaissonCategoryLabel,
  getHingeTypeLabel,
  useLanguage,
} from '../utils/i18n';
import { ProductImageSlot } from './ProductImageSlot';
import { CaissonScannerModal } from './CaissonScannerModal';
import { SketchScannerModal } from './SketchScannerModal';
import {
  Configurator2DModal,
  Configurator2DPayload,
  ConfiguratorEditTarget,
} from './Configurator2DModal';
import { LogoUploader } from './LogoUploader';
import { NullableNumericInput, NumericInput } from './NumericInput';

interface SectionCommonProps {
  devis: DevisDocument;
  tariffs: TariffCatalog;
  totals: DevisTotals;
  isAdmin?: boolean;
  onUpdate: (updater: (prev: DevisDocument) => DevisDocument) => void;
  onUpdateTariffs?: (updater: (prev: TariffCatalog) => TariffCatalog) => void;
}

/* ============================================================================
 * 1. CLIENT & PROJET
 * ========================================================================== */
export const ClientSection: React.FC<SectionCommonProps> = ({
  devis,
  tariffs,
  onUpdate,
  onUpdateTariffs,
}) => {
  const { t } = useLanguage();
  const { client } = devis;
  const setClient = (patch: Partial<typeof client>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      client: { ...prev.client, ...patch },
    }));

  const updateIdentity = (patch: Partial<TariffCatalog>) => {
    if (!onUpdateTariffs) return;
    onUpdateTariffs((prev) => ({ ...prev, ...patch }));
    if (patch.workshopIce !== undefined || patch.workshopCity !== undefined) {
      onUpdate((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        contract: {
          ...(prev.contract ?? {
            cinClient: '',
            cinArtisan: '',
            ice: '',
            forme: '',
            materiaux: '',
            delai: '',
            lieu: '',
            dismantleOldKitchen: false,
          }),
          ...(patch.workshopIce !== undefined && !prev.contract?.ice?.trim()
            ? { ice: patch.workshopIce }
            : {}),
          ...(patch.workshopCity !== undefined && !prev.contract?.lieu?.trim()
            ? { lieu: patch.workshopCity }
            : {}),
        },
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Real-time Enterprise / Subscriber Identity, Logo & Contract Sync */}
      {onUpdateTariffs && (
        <div className="bg-[#FAF9F6] border border-[#E5E2DA] rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DA] pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1B18]">
                {t(
                  'Identité Atelier / Abonné, Logo & Contrat (Synchronisation en temps réel)',
                  'هوية الورشة / المشترك، الشعار والعقد (تحديث فوري)'
                )}
              </h3>
              <p className="text-[11px] text-[#6E6A61]">
                {t(
                  'Toute modification ici met à jour instantanément l’en-tête, le Devis Client, le Contrat et les exports.',
                  'أي تعديل هنا ينعكس فوراً في الترويسة، الدوفي، العقد وورقة التقطيع.'
                )}
              </p>
            </div>
          </div>

          <LogoUploader
            compact
            logoUrl={tariffs.workshopLogoUrl}
            onChange={(url) => updateIdentity({ workshopLogoUrl: url })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Entreprise / Enseigne', 'اسم الشركة / الورشة')}
              </label>
              <input
                type="text"
                value={tariffs.workshopName}
                onChange={(e) => updateIdentity({ workshopName: e.target.value })}
                placeholder={t('Ex: Menuiserie Atlas', 'مثال: نجارة الأطلس')}
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Prénom & Nom (Gérant / Artisan)', 'الاسم الشخصي والعائلي (المسؤول)')}
              </label>
              <input
                type="text"
                value={tariffs.artisanFullName ?? ''}
                onChange={(e) => updateIdentity({ artisanFullName: e.target.value })}
                placeholder={t('Ex: Mohamed El Amrani', 'مثال: محمد العمراني')}
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Téléphone atelier', 'هاتف الورشة')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={tariffs.workshopPhone}
                onChange={(e) => updateIdentity({ workshopPhone: e.target.value })}
                placeholder="06 00 00 00 00"
                className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Email', 'البريد الإلكتروني')}
              </label>
              <input
                type="email"
                dir="ltr"
                value={tariffs.workshopEmail}
                onChange={(e) => updateIdentity({ workshopEmail: e.target.value })}
                placeholder="contact@atelier.ma"
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Ville', 'المدينة')}
              </label>
              <input
                type="text"
                value={tariffs.workshopCity ?? ''}
                onChange={(e) => updateIdentity({ workshopCity: e.target.value })}
                placeholder={t('Ex: Casablanca, Rabat...', 'مثال: الدار البيضاء، الرباط...')}
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Formule / Abonnement Contrat', 'صيغة الاشتراك / العقد')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={tariffs.subscriptionFormula ?? ''}
                onChange={(e) => updateIdentity({ subscriptionFormula: e.target.value })}
                placeholder="200 DH/mois"
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Adresse complète', 'العنوان الكامل')}
              </label>
              <input
                type="text"
                value={tariffs.workshopAddress}
                onChange={(e) => updateIdentity({ workshopAddress: e.target.value })}
                placeholder={t('Adresse atelier / showroom', 'عنوان الورشة / المعرض')}
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('ICE / RC', 'التعريف الضريبي ICE')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={tariffs.workshopIce}
                onChange={(e) => updateIdentity({ workshopIce: e.target.value })}
                placeholder="ICE : ..."
                className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57534A] mb-1">
                {t('Conditions contrat / mentions', 'شروط العقد الإضافية')}
              </label>
              <input
                type="text"
                value={tariffs.contractConditions ?? ''}
                onChange={(e) => updateIdentity({ contractConditions: e.target.value })}
                placeholder={t('Ex: Garantie 12 mois, pose incluse...', 'مثال: ضمان 12 شهراً...')}
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>
          </div>
        </div>
      )}

      <div className="border-b border-[#E5E3DD] pb-4">
        <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
          <User className="w-3.5 h-3.5 text-[#9A6B32]" />
          <span>{t('Informations Client & Dossier', 'معلومات الزبون والملف')}</span>
        </div>
        <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
          {t('Coordonnées du projet & conditions', 'بيانات المشروع والشروط')}
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            {t('Nom complet du client / Entreprise', 'الاسم الكامل للزبون / الشركة')}
          </label>
          <input
            type="text"
            value={client.name}
            onChange={(e) => setClient({ name: e.target.value })}
            placeholder={t('Ex: M. Karim Bennani', 'مثال: السيد كريم بناني')}
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32] focus:ring-1 focus:ring-[#9A6B32]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            {t('Téléphone', 'الهاتف')}
          </label>
          <input
            type="text"
            dir="ltr"
            value={client.phone}
            onChange={(e) => setClient({ phone: e.target.value })}
            placeholder="06 00 00 00 00"
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32] focus:ring-1 focus:ring-[#9A6B32]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            {t('Adresse du chantier / Quartier', 'عنوان الورش / الحي')}
          </label>
          <input
            type="text"
            value={client.address}
            onChange={(e) => setClient({ address: e.target.value })}
            placeholder={t('Ex: Ain Chock, Californie, Casablanca', 'مثال: عين الشق، كاليفورنيا، الدار البيضاء')}
            className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32] focus:ring-1 focus:ring-[#9A6B32]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            {t('Type de réalisation', 'نوع المشروع')}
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
            <option value="Cuisine sur mesure">{t('Cuisine sur mesure', 'مطبخ حسب القياس')}</option>
            <option value="Dressing sur mesure">{t('Dressing sur mesure', 'دريسينغ حسب القياس')}</option>
            <option value="Placard sur mesure">{t('Placard sur mesure', 'بلاكار حسب القياس')}</option>
            <option value="Niche sur mesure">{t('Niche sur mesure', 'نيش حسب القياس')}</option>
            <option value="Cuisine & Dressing">{t('Cuisine & Dressing', 'مطبخ ودريسينغ')}</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1.5">
              {t('Référence Devis', 'مرجع الفاتورة')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={client.reference}
              onChange={(e) => setClient({ reference: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1.5">
              {t("Date d'édition", 'تاريخ التحرير')}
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
            {t('Délai de fabrication & pose', 'مدة التصنيع والتركيب')}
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
            {t('Validité du devis (jours)', 'صلاحية الفاتورة (بالأيام)')}
          </label>
          <NumericInput
            min={1}
            minOnBlur={1}
            fallbackOnBlur={1}
            value={client.validityDays}
            onChange={(val) => setClient({ validityDays: val })}
            className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#57534A] mb-1.5">
            {t(
              'Modalités de règlement (affichées sur le devis client)',
              'شروط الأداء (تظهر في فاتورة الزبون)'
            )}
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
            {t(
              'Observations & descriptif général (affiché sur le devis client)',
              'ملاحظات ووصف عام (يظهر في فاتورة الزبون)'
            )}
          </label>
          <textarea
            rows={3}
            value={client.clientNotes}
            onChange={(e) => setClient({ clientNotes: e.target.value })}
            placeholder={t(
              "Ex: Finitions, coloris retenus, contraintes techniques d'installation...",
              'مثال: التشطيبات، الألوان المختارة، ملاحظات التركيب...'
            )}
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
  isAdmin = false,
  onUpdate,
  onUpdateTariffs,
}) => {
  const [activeCategory, setActiveCategory] = useState<CaissonCategory | 'all'>('all');
  const [presetSearch, setPresetSearch] = useState<string>('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    tariffs.caissonPresets[0]?.id ?? ''
  );
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
  const [sketchScannerOpen, setSketchScannerOpen] = useState<boolean>(false);
  const [configuratorOpen, setConfiguratorOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<ConfiguratorEditTarget | null>(null);
  const { lang, t } = useLanguage();

  const debitageState = devis.debitage ?? createDefaultDebitageState();
  const workType: WorkType = debitageState.workType ?? inferWorkTypeFromDevis(devis);
  const workRules = WORK_TYPE_RULES[workType];
  const projectDefaultBackType: BackType =
    debitageState.defaultBackType ?? (workType === 'niche' ? 'none' : 'hdf_5mm');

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
    const resolvedBack: BackType =
      preset.category === 'niche' ? 'none' : projectDefaultBackType;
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
      backType: resolvedBack,
      withoutBack: resolvedBack === 'none',
      backMount: getDefaultBackMountMode(resolvedBack),
      topStyle: getDefaultTopStyleForCaisson({
        category: preset.category,
        label: preset.label,
      }),
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: [...prev.caissons, newLine],
    }));
  };

  const addCustomCaisson = () => {
    const cat: CaissonCategory =
      activeCategory === 'all' ? workRules.defaultCategory : activeCategory;
    const ruleForCat =
      cat === 'niche'
        ? WORK_TYPE_RULES.niche
        : cat === 'placard'
          ? WORK_TYPE_RULES.placard
          : cat === 'dressing'
            ? WORK_TYPE_RULES.dressing
            : null;
    const resolvedBack: BackType =
      cat === 'niche' ? 'none' : projectDefaultBackType;
    const newLine: CaissonLine = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label:
        cat === 'niche'
          ? t('Niche sur mesure', 'نيش حسب القياس')
          : cat === 'placard'
            ? t('Placard sur mesure', 'بلاكار حسب القياس')
            : cat === 'dressing'
              ? t('Dressing sur mesure', 'دريسينغ حسب القياس')
              : t('Caisson Normal sur mesure', 'صندوق عادي حسب القياس'),
      category: cat,
      materialId: tariffs.materials[0]?.id ?? 'mat_melamine_std',
      widthCm: ruleForCat ? Math.round(ruleForCat.defaultWidthMm / 10) : 80,
      heightCm: ruleForCat ? Math.round(ruleForCat.defaultHeightMm / 10) : 70,
      depthCm: ruleForCat
        ? Math.round(ruleForCat.defaultDepthMm / 10)
        : cat === 'caissons_hauts'
          ? 33
          : 58,
      quantity: 1,
      pricingMode: 'm2',
      unitPriceOverride: null,
      backType: resolvedBack,
      withoutBack: resolvedBack === 'none',
      backMount: getDefaultBackMountMode(resolvedBack),
      topStyle: 'plafond',
    };
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      caissons: [...prev.caissons, newLine],
    }));
  };

  const updateCaisson = (id: string, patch: Partial<CaissonLine>) => {
    onUpdate((prev) => {
      const nextCaissons = prev.caissons.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      );
      const deb = prev.debitage;
      if (!deb) {
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          caissons: nextCaissons,
        };
      }
      const existingOv = deb.caissonOverrides?.[id];
      const hasStructSync =
        patch.backType !== undefined ||
        patch.withoutBack !== undefined ||
        patch.backMount !== undefined ||
        patch.topStyle !== undefined ||
        patch.shelfCount !== undefined ||
        patch.dividerCount !== undefined ||
        patch.heightCm !== undefined ||
        patch.widthCm !== undefined ||
        patch.depthCm !== undefined ||
        patch.quantity !== undefined;

      if (!hasStructSync || !existingOv) {
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          caissons: nextCaissons,
        };
      }

      const nextOv = { ...existingOv };
      if (patch.backType !== undefined) nextOv.backType = patch.backType;
      if (patch.withoutBack !== undefined) nextOv.withoutBack = patch.withoutBack;
      if (patch.backMount !== undefined) nextOv.backMount = patch.backMount;
      if (patch.topStyle !== undefined) nextOv.topStyle = patch.topStyle;
      if (patch.shelfCount !== undefined) nextOv.shelfCount = patch.shelfCount;
      if (patch.dividerCount !== undefined) nextOv.dividerCount = patch.dividerCount;
      if (patch.heightCm !== undefined) nextOv.heightMm = Math.round(patch.heightCm * 10);
      if (patch.widthCm !== undefined) nextOv.widthMm = Math.round(patch.widthCm * 10);
      if (patch.depthCm !== undefined) nextOv.depthMm = Math.round(patch.depthCm * 10);
      if (patch.quantity !== undefined) nextOv.quantity = patch.quantity;
      delete nextOv.customPieces;

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        caissons: nextCaissons,
        debitage: {
          ...deb,
          caissonOverrides: {
            ...(deb.caissonOverrides ?? {}),
            [id]: nextOv,
          },
        },
      };
    });
  };

  const handleSelectProjectDefaultBack = (nextBack: BackType, applyToAll = false) => {
    onUpdate((prev) => {
      const currentDeb = prev.debitage ?? createDefaultDebitageState();
      const nextOverrides = { ...(currentDeb.caissonOverrides ?? {}) };
      const nextMount = getDefaultBackMountMode(nextBack);
      const nextCaissons = applyToAll
        ? prev.caissons.map((c) => {
            if (nextOverrides[c.id]) {
              const updatedOv = {
                ...nextOverrides[c.id],
                backType: nextBack,
                withoutBack: nextBack === 'none',
                backMount: nextMount,
              };
              delete updatedOv.customPieces;
              nextOverrides[c.id] = updatedOv;
            }
            return {
              ...c,
              backType: nextBack,
              withoutBack: nextBack === 'none',
              backMount: nextMount,
            };
          })
        : prev.caissons;

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        caissons: nextCaissons,
        debitage: {
          ...currentDeb,
          defaultBackType: nextBack,
          caissonOverrides: nextOverrides,
        },
      };
    });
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

  const handleSelectWorkType = (nextType: WorkType) => {
    onUpdate((prev) =>
      setWorkTypeOnDevis(prev, nextType, {
        adaptDoorsForWorkType: true,
        syncProjectType: true,
      })
    );
  };

  const handleImportFromSketch = (payload: Parameters<typeof applySketchImportToDevis>[1]) => {
    onUpdate((prev) => applySketchImportToDevis(prev, payload));
  };

  const handleSendFromConfigurator2D = (payload: Configurator2DPayload) => {
    if (payload.editingCaissonId) {
      onUpdate((prev) =>
        applyConfiguratorEditToDevis(prev, {
          editingCaissonId: payload.editingCaissonId!,
          workType: payload.workType,
          caissons: payload.caissons,
          overrides: payload.overrides,
          doors: payload.doors,
          doorOverrides: payload.doorOverrides,
          blauerLines: payload.blauerLines,
          verinQtyDelta: payload.verinQtyDelta,
        })
      );
      setEditingItem(null);
      return;
    }
    onUpdate((prev) =>
      applySketchImportToDevis(prev, {
        workType: payload.workType,
        caissons: payload.caissons,
        overrides: payload.overrides,
        manualPieces: [],
        doors: payload.doors,
        doorOverrides: payload.doorOverrides,
        blauerLines: payload.blauerLines,
        verinQtyDelta: payload.verinQtyDelta,
        replaceExisting: false,
      })
    );
  };

  const handleOpenEdit3D = (caisson: CaissonLine) => {
    setEditingItem({
      caisson,
      override: debitageState.caissonOverrides?.[caisson.id],
      workType,
    });
    setConfiguratorOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <Layers className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>{t('Structures & Menuiserie', 'الهياكل والنجارة')}</span>
            <span aria-hidden="true">·</span>
            <span>
              {devis.caissons.reduce((s, c) => s + c.quantity, 0)} {t('modules', 'وحدة')}
            </span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            {t(
              'Caissons Cuisine, Dressing, Placard & Niche',
              'صناديق المطبخ، الدريسينغ، البلاكار والنيش'
            )}
          </h2>
        </div>
        <div className="text-end">
          <div className="text-xs text-[#6E6A61]">{t('Sous-total Client', 'مجموع الزبون')}</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
            {formatMAD(totals.caissons.clientPrice)}
          </div>
        </div>
      </div>

      {/* Work Type & Default Back Thickness Selector */}
      <div className="bg-[#141311] text-[#F5F3EE] rounded-lg p-3.5 border border-[#2A2823] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#A8A398]">
              {t("Type d'ouvrage :", 'نوع العمل :')}
            </span>
            {(['cuisine', 'dressing', 'placard', 'niche'] as WorkType[]).map((wt) => {
              const rule = WORK_TYPE_RULES[wt];
              const active = workType === wt;
              return (
                <button
                  key={wt}
                  type="button"
                  onClick={() => handleSelectWorkType(wt)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#C49A5C] text-[#141311] border-[#C49A5C]'
                      : 'bg-[#1E1C18] text-[#E8E4DA] border-[#38352E] hover:border-[#C49A5C]/60'
                  }`}
                >
                  {rule.labelFr} / {rule.labelAr}
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-[#E6C58D]">
            {workType === 'niche'
              ? t(
                  'Règles Niche : P = 300 mm · Sans portes par défaut · Sans fond arrière activable · Chant 1L façade',
                  'قواعد نيش: العمق 300 مم · بدون أبواب افتراضياً · بدون داريير قابل للتفعيل · الشريط 1L للواجهة'
                )
              : workType === 'placard'
                ? t(
                    'Règles Placard : P = 600 mm · Plafond plein · Chant 1L façade',
                    'قواعد بلاكار: العمق 600 مم · سقف كامل · الشريط 1L للواجهة'
                  )
                : workType === 'dressing'
                  ? t(
                      'Règles Dressing : H = 2400 mm · P = 600 mm · Chant 1L façade',
                      'قواعد دريسينغ: الارتفاع 2400 مم · العمق 600 مم · الشريط 1L للواجهة'
                    )
                  : t(
                      'Normal : Haut + Bas + Étagères (2 si H=70cm) · Traverses : Plaque / Évier uniquement · Coin L : Haut + Bas',
                      'عادي: أعلى + أسفل + رفوف (2 لـ 70سم) · العوارض: بلاك / حوض فقط · زاوية L: أعلى + أسفل'
                    )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2A2823]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#A8A398] me-1">
              {t('Fond / Dos projet (الداريير) :', 'داريير المشروع (سمك الظهر) :')}
            </span>
            {(
              [
                ['hdf_5mm', 'HDF 5mm'],
                ['panneau_8mm', 'Panneau 8mm'],
                ['panneau_18mm', `Panneau ${debitageState.settings.panelThicknessMm}mm`],
                ['none', t('Sans fond', 'بدون داريير')],
              ] as [BackType, string][]
            ).map(([bKey, bLabel]) => {
              const active = projectDefaultBackType === bKey;
              return (
                <button
                  key={bKey}
                  type="button"
                  onClick={() => handleSelectProjectDefaultBack(bKey, false)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                    active
                      ? 'bg-[#C49A5C] text-[#141311] border-[#C49A5C] font-semibold'
                      : 'bg-[#1E1C18] text-[#E8E4DA] border-[#38352E] hover:border-[#C49A5C]/60'
                  }`}
                >
                  {bLabel}
                </button>
              );
            })}
          </div>
          {devis.caissons.length > 0 && (
            <button
              type="button"
              onClick={() => handleSelectProjectDefaultBack(projectDefaultBackType, true)}
              className="px-2.5 py-1 text-[11px] font-medium text-[#E6C58D] bg-[#24221E] hover:bg-[#2F2D28] border border-[#C49A5C]/40 rounded transition-colors"
            >
              {t('Appliquer ce fond à tous les caissons', 'تطبيق على جميع الصناديق')}
            </button>
          )}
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
          {t('Toutes catégories', 'جميع الفئات')}
        </button>
        {(
          ['caissons_bas', 'caissons_hauts', 'colonnes', 'dressing', 'placard', 'niche'] as CaissonCategory[]
        ).map((cat) => (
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
            {getCaissonCategoryLabel(cat, lang)}
          </button>
        ))}
      </div>

      {/* Quick Add Toolbar */}
      <div className="bg-[#F4F2EC] p-3 rounded-lg border border-[#E5E3DD] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#78746B] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={presetSearch}
              onChange={(e) => setPresetSearch(e.target.value)}
              placeholder={t(
                'Filtrer SK KOUZINA : 600, 800, evier, four, en L...',
                'ابحث في SK KOUZINA: 600، 800، evier، four، en L...'
              )}
              className="w-full ps-8 pe-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
          {onUpdateTariffs && (
            <div className="inline-flex items-center gap-1 p-1 bg-[#E7E3D9] rounded-md text-[11px]">
              <span className="px-2 text-[#57534A] font-medium">
                {t('Base SK KOUZINA :', 'تعريفة SK KOUZINA:')}
              </span>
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
              <option value="">{t('Aucun caisson trouvé', 'لم يتم العثور على أي صندوق')}</option>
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
            {t('Ajouter ce caisson', 'إضافة هذا الصندوق')}
          </button>
          <button
            type="button"
            onClick={addCustomCaisson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('Ligne sur mesure (m²)', 'سطر حسب القياس (م²)')}
          </button>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <ScanLine className="w-3.5 h-3.5" />
            {t('Scanner photo', 'مسح صورة')}
          </button>
          <button
            type="button"
            onClick={() => setConfiguratorOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#141311] bg-[#D4AF37] hover:bg-[#E2BE48] rounded-md transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Ruler className="w-3.5 h-3.5" />
            {'📐 مصمم المقاسات والرسم التلقائي / Configurateur 2D & 3D'}
          </button>
          <button
            type="button"
            onClick={() => setSketchScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#E6C58D] bg-[#141311] hover:bg-[#24221E] border border-[#C49A5C]/60 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5 text-[#C49A5C]" />
            {'📷 سكان كروكي أو ورقة تقطيع'}
          </button>
        </div>
      </div>

      {/* Caissons List */}
      {visibleCaissons.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-[#D6D3C9] rounded-lg bg-white">
          <p className="text-sm text-[#57534A]">
            {t(
              'Aucun caisson dans cette catégorie pour le moment.',
              'لا يوجد أي صندوق في هذه الفئة حالياً.'
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setConfiguratorOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#D4AF37] hover:bg-[#E2BE48] rounded-md transition-colors"
            >
              <Ruler className="w-3.5 h-3.5" />
              {'📐 مصمم المقاسات والرسم التلقائي / Configurateur 2D & 3D'}
            </button>
            <button
              type="button"
              onClick={() => setSketchScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#E6C58D] bg-[#141311] hover:bg-[#24221E] border border-[#C49A5C] rounded-md transition-colors"
            >
              <Camera className="w-3.5 h-3.5 text-[#C49A5C]" />
              {'📷 سكان كروكي أو ورقة تقطيع'}
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors"
            >
              <ScanLine className="w-3.5 h-3.5" />
              {t('Scanner une feuille de caissons', 'مسح ورقة الصناديق')}
            </button>
            <button
              type="button"
              onClick={addCustomCaisson}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('Ajouter un premier caisson', 'إضافة أول صندوق')}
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

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit3D(c)}
                      title={t(
                        'Modifier dans le configurateur et inspecter en 3D',
                        'تعديل العنصر ومعاينته في ثلاثي الأبعاد 3D'
                      )}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[#141311] text-[#D4AF37] border border-[#D4AF37]/60 hover:bg-[#24221E] rounded-md transition-colors whitespace-nowrap"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>{t('Modifier & 3D', 'تعديل & 3D')}</span>
                    </button>

                    <select
                      value={c.category}
                      onChange={(e) =>
                        updateCaisson(c.id, { category: e.target.value as CaissonCategory })
                      }
                      className="px-2.5 py-1 text-xs bg-[#F8F7F4] border border-[#DCD9D0] rounded-md text-[#57534A]"
                    >
                      {(['caissons_bas', 'caissons_hauts', 'colonnes', 'dressing', 'placard', 'niche'] as CaissonCategory[]).map((k) => (
                        <option key={k} value={k}>
                          {getCaissonCategoryLabel(k, lang)}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => removeCaisson(c.id)}
                      title={t('Supprimer ce caisson', 'حذف هذا الصندوق')}
                      className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded-md hover:bg-[#FEF2F2] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
                  <div className="col-span-2 sm:col-span-2">
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Matériau structure', 'مادة الهيكل')}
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
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('L (cm)', 'الطول (سم)')}
                    </label>
                    <NumericInput
                      min={10}
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={c.widthCm}
                      onChange={(val) => updateCaisson(c.id, { widthCm: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('H (cm)', 'الارتفاع (سم)')}
                    </label>
                    <NumericInput
                      min={10}
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={c.heightCm}
                      onChange={(val) => updateCaisson(c.id, { heightCm: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('P (cm)', 'العمق (سم)')}
                    </label>
                    <NumericInput
                      min={10}
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={c.depthCm}
                      onChange={(val) => updateCaisson(c.id, { depthCm: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Mode calcul', 'طريقة الحساب')}
                    </label>
                    <select
                      value={c.pricingMode}
                      onChange={(e) =>
                        updateCaisson(c.id, { pricingMode: e.target.value as CaissonPricingMode })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      <option value="unite">{t('Unité', 'بالوحدة')}</option>
                      <option value="m2">{t('Surface m²', 'بالمتر المربع m²')}</option>
                      <option value="ml">{t('Mètre lin.', 'بالمتر الطولي ml')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Qté', 'الكمية')}
                    </label>
                    <NumericInput
                      min={1}
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={c.quantity}
                      onChange={(val) => updateCaisson(c.id, { quantity: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Prix atelier (U)', 'ثمن الورشة (للوحدة)')}
                    </label>
                    <div className="flex items-center gap-1">
                      <NullableNumericInput
                        min={0}
                        displayFallback={unitAtelier}
                        value={c.unitPriceOverride}
                        onChange={(val) => updateCaisson(c.id, { unitPriceOverride: val })}
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                      />
                      {c.unitPriceOverride !== null && (
                        <button
                          type="button"
                          onClick={() => updateCaisson(c.id, { unitPriceOverride: null })}
                          title={t('Revenir au tarif auto', 'العودة إلى السعر التلقائي')}
                          className="p-1 text-[#9A6B32] hover:text-[#7D5524]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1EFE9] text-xs text-[#6E6A61]">
                  {(() => {
                    const heightMm = Math.round((c.heightCm || 70) * 10);
                    const widthMm = Math.round((c.widthCm || 80) * 10);
                    const detectedShape =
                      c.caissonShape ??
                      detectCaissonShapeAndWing2(c.label, c.category, widthMm).shape;
                    const isAngleL = detectedShape === 'angle_l';
                    const resolvedBack: BackType =
                      c.backType !== undefined
                        ? c.backType
                        : c.withoutBack !== undefined
                          ? c.withoutBack
                            ? 'none'
                            : projectDefaultBackType === 'none'
                              ? 'hdf_5mm'
                              : projectDefaultBackType
                          : c.category === 'niche'
                            ? 'none'
                            : projectDefaultBackType;
                    const resolvedTop =
                      isAngleL
                        ? 'plafond'
                        : getDefaultTopStyleForCaisson(c, detectedShape);
                    const resolvedShelves = getDefaultShelfCount(c, heightMm);

                    return (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <span className="font-mono tabular-nums">
                          {t('Développé :', 'المساحة المفصلة:')}{' '}
                          <span dir="ltr">{formatNumber(devM2, 2)} m²/u</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {t('Coût atelier :', 'تكلفة الورشة:')}{' '}
                          <span dir="ltr">{formatMAD(unitAtelier * c.quantity)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1C1B18]">
                          <span>{t('Fond :', 'الداريير :')}</span>
                          <select
                            value={resolvedBack}
                            onChange={(e) => {
                              const nextBack = e.target.value as BackType;
                              updateCaisson(c.id, {
                                backType: nextBack,
                                withoutBack: nextBack === 'none',
                                backMount: getDefaultBackMountMode(nextBack),
                              });
                            }}
                            className="px-1.5 py-0.5 text-[11px] bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32]"
                          >
                            <option value="hdf_5mm">HDF 5mm</option>
                            <option value="panneau_8mm">Panneau 8mm</option>
                            <option value="panneau_18mm">
                              Panneau {debitageState.settings.panelThicknessMm}mm
                            </option>
                            <option value="none">{t('Sans fond', 'بدون داريير')}</option>
                          </select>
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1C1B18]">
                          <span>{t('Mode :', 'النوع :')}</span>
                          <select
                            value={resolvedTop}
                            disabled={isAngleL}
                            title={
                              isAngleL
                                ? t(
                                    'Coin L : 2 panneaux complets (Haut + Bas sans traverse)',
                                    'زاوية L: لوحين كاملين أعلى وأسفل بدون عوارض'
                                  )
                                : undefined
                            }
                            onChange={(e) => {
                              const nextTop = e.target.value as 'plafond' | 'traverses';
                              const nextShelves =
                                nextTop === 'plafond' && resolvedShelves === 0
                                  ? getDefaultShelfCountByHeight(heightMm, {
                                      category: c.category,
                                      label: c.label,
                                    })
                                  : nextTop === 'traverses'
                                    ? 0
                                    : resolvedShelves;
                              updateCaisson(c.id, {
                                topStyle: nextTop,
                                shelfCount: nextShelves,
                              });
                            }}
                            className="px-1.5 py-0.5 text-[11px] bg-white border border-[#DCD9D0] rounded focus:outline-none focus:border-[#9A6B32] disabled:opacity-70"
                          >
                            <option value="plafond">
                              {isAngleL
                                ? t('Coin L (Haut + Bas)', 'زاوية L (أعلى + أسفل)')
                                : t('Normal (Haut + Bas)', 'عادي (أعلى + أسفل)')}
                            </option>
                            <option value="traverses">
                              {t('Traverses (Plaque / Évier)', 'عوارض (بلاك / حوض)')}
                            </option>
                          </select>
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-[#57534A]">
                          <span>{t('Étagères :', 'الرفوف :')}</span>
                          <NumericInput
                            min={0}
                            minOnBlur={0}
                            fallbackOnBlur={0}
                            value={resolvedShelves}
                            onChange={(val) => updateCaisson(c.id, { shelfCount: val })}
                            className="w-11 px-1.5 py-0.5 text-center font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-[#57534A]">
                          <span>{t('Montants int. :', 'قواطع :')}</span>
                          <NumericInput
                            min={0}
                            minOnBlur={0}
                            fallbackOnBlur={0}
                            value={c.dividerCount ?? 0}
                            onChange={(val) => updateCaisson(c.id, { dividerCount: val })}
                            className="w-11 px-1.5 py-0.5 text-center font-mono tabular-nums bg-white border border-[#DCD9D0] rounded"
                          />
                        </label>
                      </div>
                    );
                  })()}
                  <div className="font-mono tabular-nums font-medium text-[#1C1B18]">
                    {t('Prix client :', 'سعر الزبون:')}{' '}
                    <span dir="ltr">
                      {formatMAD(unitClient)} × {c.quantity} ={' '}
                      <span className="text-[#9A6B32] font-semibold">
                        {formatMAD(unitClient * c.quantity)}
                      </span>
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
        defaultBackType={projectDefaultBackType}
        isAdmin={isAdmin}
        onClose={() => setScannerOpen(false)}
        onImport={handleImportScanned}
      />

      <SketchScannerModal
        isOpen={sketchScannerOpen}
        workType={workType}
        tariffs={tariffs}
        settings={debitageState.settings}
        defaultBackType={projectDefaultBackType}
        onClose={() => setSketchScannerOpen(false)}
        onApplyImport={handleImportFromSketch}
      />

      <Configurator2DModal
        isOpen={configuratorOpen}
        initialWorkType={workType}
        initialBackType={projectDefaultBackType}
        editingItem={editingItem}
        isAdmin={isAdmin}
        tariffs={tariffs}
        settings={debitageState.settings}
        onClose={() => {
          setConfiguratorOpen(false);
          setEditingItem(null);
        }}
        onSendToQuoteAndDebitage={handleSendFromConfigurator2D}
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
  const { t } = useLanguage();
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
          label: t('Morceau supplémentaire', 'قطعة إضافية'),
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
            <span>{t('Plan de travail & Crédence', 'سطح العمل والواجهة الخلفية')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('Calcul automatique m² + chutes', 'حساب تلقائي بالمتر المربع + الهامش')}</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            {t('Calculateur Marbre, Quartz & Granit', 'حاسبة الرخام والكوارتز والغرانيت')}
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
            {t('Inclure le lot Marbre', 'تضمين قسم الرخام')}
          </label>
          <div className="text-end">
            <div className="text-xs text-[#6E6A61]">{t('Sous-total Client', 'مجموع الزبون')}</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
              {formatMAD(totals.marble.clientPrice)}
            </div>
          </div>
        </div>
      </div>

      {!marble.enabled ? (
        <div className="py-10 text-center border border-dashed border-[#D6D3C9] rounded-lg bg-white">
          <p className="text-sm text-[#57534A]">
            {t(
              'Le lot Marbre / Plan de travail est désactivé pour ce devis (ex: projet Dressing uniquement).',
              'قسم الرخام / سطح العمل معطّل حالياً لهذه الفاتورة (مثلاً: مشروع دريسينغ فقط).'
            )}
          </p>
          <button
            type="button"
            onClick={() => setMarble({ enabled: true })}
            className="mt-3 px-4 py-2 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md"
          >
            {t('Activer le calculateur Marbre', 'تفعيل حاسبة الرخام')}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Visual Stone Swatch Selector & Waste */}
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-[#E5E2DA] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C1B18]">
                {t('Sélection visuelle de la pierre / plan de travail', 'اختيار نوع الحجر / سطح العمل')}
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
                    className={`p-2.5 rounded-lg border text-start transition-all ${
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
                    <div className="text-[11px] font-mono tabular-nums text-[#6E6A61] mt-0.5" dir="ltr">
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
                    {t('Référence sélectionnée', 'النوع المختار')}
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
                  {t('Prix/m² appliqué (DH)', 'ثمن المتر المربع المطبق (درهم)')}
                </label>
                <NullableNumericInput
                  min={0}
                  displayFallback={selectedMarble?.pricePerM2 ?? 0}
                  value={marble.customPricePerM2Override}
                  onChange={(val) => setMarble({ customPricePerM2Override: val })}
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                  {t('Chutes / Perte (%)', 'نسبة الضياع / القطع (%)')}
                </label>
                <NumericInput
                  min={0}
                  max={40}
                  minOnBlur={0}
                  maxOnBlur={40}
                  fallbackOnBlur={0}
                  value={marble.wastePercent}
                  onChange={(val) => setMarble({ wastePercent: val })}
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
                  {t('Plans, Îlots, Crédences & Retombées', 'أسطح العمل والجزيرة والواجهة الخلفية')}
                </h3>
                <p className="text-xs text-[#6E6A61]">
                  {t(
                    'Saisir les longueurs et profondeurs en centimètres (cm)',
                    'أدخل الأطوال والأعماق بالسنتيمتر (سم)'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={addSegment}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('Ajouter un morceau', 'إضافة قطعة')}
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
                      <label className="block text-[10px] text-[#6E6A61] sm:hidden">
                        {t('Long. cm', 'الطول سم')}
                      </label>
                      <div className="flex items-center gap-1">
                        <NumericInput
                          min={1}
                          minOnBlur={1}
                          fallbackOnBlur={1}
                          value={seg.lengthCm}
                          onChange={(val) => updateSegment(seg.id, { lengthCm: val })}
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                        />
                        <span className="text-xs text-[#6E6A61]">{t('cm', 'سم')}</span>
                      </div>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[10px] text-[#6E6A61] sm:hidden">
                        {t('Prof. cm', 'العمق سم')}
                      </label>
                      <div className="flex items-center gap-1">
                        <NumericInput
                          min={1}
                          minOnBlur={1}
                          fallbackOnBlur={1}
                          value={seg.widthCm}
                          onChange={(val) => updateSegment(seg.id, { widthCm: val })}
                          className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                        />
                        <span className="text-xs text-[#6E6A61]">{t('cm', 'سم')}</span>
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] text-[#6E6A61] sm:hidden">
                        {t('Qté', 'الكمية')}
                      </label>
                      <NumericInput
                        min={1}
                        minOnBlur={1}
                        fallbackOnBlur={1}
                        value={seg.quantity}
                        onChange={(val) => updateSegment(seg.id, { quantity: val })}
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                      />
                    </div>
                    <div className="col-span-8 sm:col-span-2 text-end font-mono text-xs font-medium tabular-nums text-[#1C1B18]" dir="ltr">
                      {formatNumber(segM2, 2)} m²
                    </div>
                    <div className="col-span-4 sm:col-span-1 text-end">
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
                <span>
                  {t('Surface nette :', 'المساحة الصافية:')}{' '}
                  <span dir="ltr">{formatNumber(totals.marble.netSurfaceM2, 2)} m²</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#1C1B18]">
                  {t(
                    `Surface facturée (+${marble.wastePercent}% chutes) :`,
                    `المساحة المفوترة (+${marble.wastePercent}% ضياع):`
                  )}{' '}
                  <span dir="ltr">{formatNumber(totals.marble.billedSurfaceM2, 2)} m²</span>
                </span>
              </div>
            </div>
          </div>

          {/* Façonnage & Découpes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-white p-4 rounded-lg border border-[#E5E3DD]">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                {t('Chant apparent / Poli (ml)', 'الحافة الظاهرة / المصقولة (م.ط)')}
              </label>
              <NumericInput
                step="0.1"
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={marble.chantMl}
                onChange={(val) => setMarble({ chantMl: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                {t('Tarif :', 'التعريفة:')}{' '}
                <span dir="ltr">{formatMAD(selectedMarble?.priceChantMl ?? 0)}/ml</span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                {t('Plinthe marbre murale (ml)', 'بلينت الرخام الجدارية (م.ط)')}
              </label>
              <NumericInput
                step="0.1"
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={marble.plintheMl}
                onChange={(val) => setMarble({ plintheMl: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                {t('Tarif :', 'التعريفة:')}{' '}
                <span dir="ltr">{formatMAD(selectedMarble?.pricePlintheMl ?? 0)}/ml</span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                {t('Découpe évier (Qté)', 'فتحة الحوض (العدد)')}
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={marble.decoupeEvierQty}
                onChange={(val) => setMarble({ decoupeEvierQty: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                {t('Tarif :', 'التعريفة:')}{' '}
                <span dir="ltr">{formatMAD(selectedMarble?.priceDecoupeEvier ?? 0)}/u</span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1">
                {t('Découpe plaque cuisson (Qté)', 'فتحة موقد الطبخ (العدد)')}
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={marble.decoupePlaqueQty}
                onChange={(val) => setMarble({ decoupePlaqueQty: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
              <p className="text-[11px] text-[#6E6A61] mt-1 font-mono">
                {t('Tarif :', 'التعريفة:')}{' '}
                <span dir="ltr">{formatMAD(selectedMarble?.priceDecoupePlaque ?? 0)}/u</span>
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
  const { lang, t } = useLanguage();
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
      label: t('Nouvelle série de façades', 'سلسلة واجهات جديدة'),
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

  const hingeTypes: HingeType[] = ['samble', 'demi_coude', 'coude'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <DoorOpen className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>{t('Façades & Ferrage', 'الواجهات والمفصلات')}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t(
                `${totals.doors.totalDoorsCount} portes (${formatNumber(totals.doors.totalSurfaceM2, 2)} m²)`,
                `${totals.doors.totalDoorsCount} باب (${formatNumber(totals.doors.totalSurfaceM2, 2)} م²)`
              )}
            </span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            {t(
              'Portes, Façades & Charnières (Samble / Demi-Coudée / Coudée)',
              'الأبواب والواجهات والمفصلات (عادية / نصف معقوفة / معقوفة)'
            )}
          </h2>
        </div>

        <div className="text-end">
          <div className="text-xs text-[#6E6A61]">
            {t('Sous-total Client (Portes + Ferrage)', 'المجموع الجزئي للزبون (الأبواب + المفصلات)')}
          </div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
            {formatMAD(totals.doors.clientPrice + totals.hinges.clientPrice)}
          </div>
        </div>
      </div>

      {/* SGL Catalogue Quick Add Toolbar */}
      <div className="bg-[#F4F2EC] p-3 rounded-lg border border-[#E5E3DD] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#1C1B18]">
            {t(
              `Catalogue SGL — Portes Poignée Intégrée EP 19 CMC (${doorPresets.length} références)`,
              `كتالوج SGL — أبواب بمقبض مدمج EP 19 CMC (${doorPresets.length} مرجع)`
            )}
          </div>
          {devis.doors.length > 0 && (
            <button
              type="button"
              onClick={autoCalcHingesByHeight}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#9A6B32]" />
              {t('Ajuster charnières selon hauteur', 'ضبط عدد المفصلات حسب الارتفاع')}
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#78746B] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={doorSearch}
            onChange={(e) => setDoorSearch(e.target.value)}
            placeholder={t(
              'Filtrer SGL : P_PI_70_40, 60*220, 17.5, 90*30...',
              'تصفية SGL : P_PI_70_40, 60*220, 17.5, 90*30...'
            )}
            className="w-full ps-8 pe-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectiveDoorPresetId}
            onChange={(e) => setSelectedDoorPresetId(e.target.value)}
            className="w-full sm:flex-1 min-w-0 px-3 py-2.5 text-sm bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
          >
            {filteredDoorPresets.length === 0 ? (
              <option value="">{t('Aucune façade SGL trouvée', 'لم يتم العثور على واجهة SGL')}</option>
            ) : (
              filteredDoorPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.label} — {formatMAD(p.priceUnit)}/{t('u', 'و')}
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
            {t('Ajouter cette façade SGL', 'إضافة واجهة SGL')}
          </button>
          <button
            type="button"
            onClick={addDoor}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('Série sur mesure (m²)', 'سلسلة حسب القياس (م²)')}
          </button>
        </div>
      </div>

      {/* Doors list */}
      {devis.doors.length === 0 ? (
        <div className="text-center py-10 border border-dashed border-[#D6D3C9] rounded-lg bg-white">
          <p className="text-sm text-[#57534A]">
            {t('Aucune façade / porte ajoutée.', 'لم تتم إضافة أي واجهة أو باب.')}
          </p>
          <button
            type="button"
            onClick={addDoor}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#9A6B32] rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('Ajouter des façades', 'إضافة واجهات')}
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
                        <span
                          dir="ltr"
                          className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-[#F4F2EC] border border-[#DCD9D0] rounded text-[#9A6B32] shrink-0"
                        >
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
                    aria-label={t('Supprimer', 'حذف')}
                    className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
                  <div className="col-span-2">
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Finition façade', 'مادة الواجهة')}
                    </label>
                    <select
                      value={d.materialId}
                      onChange={(e) => updateDoor(d.id, { materialId: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      {tariffs.materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.pricePerM2} {t('DH/m²', 'درهم/م²')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Larg. (cm)', 'العرض (سم)')}
                    </label>
                    <NumericInput
                      min={5}
                      step="0.5"
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={d.widthCm}
                      onChange={(val) => updateDoor(d.id, { widthCm: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Haut. (cm)', 'الارتفاع (سم)')}
                    </label>
                    <NumericInput
                      min={5}
                      step="0.5"
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={d.heightCm}
                      onChange={(val) => updateDoor(d.id, { heightCm: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Qté portes', 'عدد الأبواب')}
                    </label>
                    <NumericInput
                      min={1}
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={d.quantity}
                      onChange={(val) => updateDoor(d.id, { quantity: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Mode calcul', 'طريقة الحساب')}
                    </label>
                    <select
                      value={d.pricingMode ?? 'm2'}
                      onChange={(e) =>
                        updateDoor(d.id, {
                          pricingMode: e.target.value as 'm2' | 'unite',
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      <option value="unite">{t('Unité SGL', 'بالوحدة SGL')}</option>
                      <option value="m2">{t('Surface m²', 'بالمساحة م²')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Type charnière', 'نوع المفصلة')}
                    </label>
                    <select
                      value={d.hingeType}
                      onChange={(e) =>
                        updateDoor(d.id, { hingeType: e.target.value as HingeType })
                      }
                      className="w-full px-2 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-md"
                    >
                      {hingeTypes.map((ht) => (
                        <option key={ht} value={ht}>
                          {getHingeTypeLabel(ht, lang)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#6E6A61] mb-1">
                      {t('Charn. / porte', 'مفصلات / باب')}
                    </label>
                    <NumericInput
                      min={0}
                      max={8}
                      minOnBlur={0}
                      maxOnBlur={8}
                      fallbackOnBlur={0}
                      value={d.hingesPerDoor}
                      onChange={(val) => updateDoor(d.id, { hingesPerDoor: val })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1EFE9] text-xs text-[#6E6A61]">
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span>
                      {t('Surface :', 'المساحة :')}{' '}
                      <span dir="ltr">{formatNumber(area * d.quantity, 2)} m²</span> ·{' '}
                      {t('Total charnières :', 'مجموع المفصلات :')}{' '}
                      {d.quantity * d.hingesPerDoor} ({getHingeTypeLabel(d.hingeType, lang)})
                    </span>
                    {isUnitMode && (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[#57534A] font-sans">
                          {t('Prix unit. (DH) :', 'ثمن الوحدة (درهم) :')}
                        </span>
                        <NullableNumericInput
                          min={0}
                          displayFallback={unitAtelier}
                          value={d.unitPriceOverride}
                          onChange={(val) => updateDoor(d.id, { unitPriceOverride: val })}
                          className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md text-[#1C1B18]"
                        />
                        {d.unitPriceOverride !== null && d.unitPriceOverride !== undefined && (
                          <button
                            type="button"
                            onClick={() => updateDoor(d.id, { unitPriceOverride: null })}
                            title={t('Revenir au tarif SGL', 'العودة لتعرفة SGL')}
                            className="p-1 text-[#9A6B32] hover:text-[#7D5524]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="font-mono tabular-nums font-medium text-[#1C1B18]">
                    {t('Client :', 'الزبون :')}{' '}
                    <span dir="ltr">
                      {formatMAD(unitClient)} × {d.quantity} ={' '}
                      <span className="text-[#9A6B32] font-semibold">
                        {formatMAD(unitClient * d.quantity)}
                      </span>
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
              {t(
                'Récapitulatif Charnières & Ferrage (Samble · Demi-Coudée · Coudée)',
                'ملخص المفصلات واللوازم (عادية · نصف معقوفة · معقوفة)'
              )}
            </h3>
            <p className="text-xs text-[#6E6A61]">
              {t(
                'Calculé automatiquement depuis vos portes, avec ajustements manuels (réserves, vérins, coulisses)',
                'يحسب تلقائياً انطلاقاً من الأبواب مع إمكانية التعديل اليدوي (إضافات، مساعدات هيدروليك، مجاري)'
              )}
            </p>
          </div>
          <div className="text-end font-mono text-sm font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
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
                    {t('Charnière Samble (Droite)', 'مفصلة عادية (Samble)')}
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5">
                    {t('Recouvrement total · Porte en applique', 'تغطية كاملة · باب خارجي')}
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
                {t('Total :', 'المجموع :')}{' '}
                <strong className="text-[#1C1B18]" dir="ltr">
                  {totals.hinges.sambleQty} {t('pcs', 'قطعة')}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#6E6A61]">{t('+ Extra', '+ إضافي')}</span>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={devis.hingeExtras.sambleExtraQty}
                  onChange={(val) => setExtras({ sambleExtraQty: val })}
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
                    {t('Charnière Demi-Coudée', 'مفصلة نصف معقوفة')}
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5">
                    {t('Semi-applique · Montant central mitoyen', 'نصف تغطية · عمود وسطي مشترك')}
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
                {t('Total :', 'المجموع :')}{' '}
                <strong className="text-[#1C1B18]" dir="ltr">
                  {totals.hinges.demiCoudeQty} {t('pcs', 'قطعة')}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#6E6A61]">{t('+ Extra', '+ إضافي')}</span>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={devis.hingeExtras.demiCoudeExtraQty}
                  onChange={(val) => setExtras({ demiCoudeExtraQty: val })}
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
                    {t('Charnière Coudée', 'مفصلة معقوفة')}
                  </div>
                  <div className="text-[11px] text-[#6E6A61] mt-0.5">
                    {t('Encastrée · Porte rentrée dans le caisson', 'مدمجة · باب داخل الصندوق')}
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
                {t('Total :', 'المجموع :')}{' '}
                <strong className="text-[#1C1B18]" dir="ltr">
                  {totals.hinges.coudeQty} {t('pcs', 'قطعة')}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#6E6A61]">{t('+ Extra', '+ إضافي')}</span>
                <NumericInput
                  min={0}
                  minOnBlur={0}
                  fallbackOnBlur={0}
                  value={devis.hingeExtras.coudeExtraQty}
                  onChange={(val) => setExtras({ coudeExtraQty: val })}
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
                {t('Compas / Vérins abattants hydrauliques', 'مساعدات هيدروليك للأبواب القلابة')}
              </div>
              <div className="text-[11px] text-[#6E6A61] font-mono">
                <span dir="ltr">
                  {formatMAD(tariffs.hinges.find((h) => h.type === 'verin')?.priceUnit ?? 145)}
                </span>{' '}
                {t('/ u atelier', '/ وحدة ورشة')}
              </div>
            </div>
            <NumericInput
              min={0}
              minOnBlur={0}
              fallbackOnBlur={0}
              value={devis.hingeExtras.verinQty}
              onChange={(val) => setExtras({ verinQty: val })}
              className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
            />
          </div>

          <div className="flex items-center justify-between p-3 bg-[#FAF9F6] rounded-md border border-[#E5E3DD]">
            <div>
              <div className="text-xs font-medium text-[#1C1B18]">
                {t('Paires de coulisses télescopiques Soft-Close', 'أزواج مجاري تلسكوبية Soft-Close')}
              </div>
              <div className="text-[11px] text-[#6E6A61] font-mono">
                <span dir="ltr">
                  {formatMAD(tariffs.hinges.find((h) => h.type === 'coulisse')?.priceUnit ?? 185)}
                </span>{' '}
                {t('/ paire atelier', '/ زوج ورشة')}
              </div>
            </div>
            <NumericInput
              min={0}
              minOnBlur={0}
              fallbackOnBlur={0}
              value={devis.hingeExtras.coulisseQty}
              onChange={(val) => setExtras({ coulisseQty: val })}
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
  const { lang, t } = useLanguage();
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
      label: t('Accessoire BLAUER spécifique', 'إكسسوار BLAUER خاص'),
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

  const formatUnitLabel = (unit: string) => {
    if (unit === 'Unité') return t('Unité', 'وحدة');
    if (unit === 'Paire') return t('Paire', 'زوج');
    return unit;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
            <Package className="w-3.5 h-3.5 text-[#9A6B32]" />
            <span>{t('Équipements Intérieurs & Quincaillerie', 'التجهيزات الداخلية والإكسسوارات')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('Gamme BLAUER', 'سلسلة BLAUER')}</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
            {t('Accessoires BLAUER Cuisine & Dressing', 'إكسسوارات BLAUER للمطبخ والدريسينغ')}
          </h2>
        </div>

        <div className="text-end">
          <div className="text-xs text-[#6E6A61]">{t('Sous-total Client', 'المجموع الجزئي للزبون')}</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
            {formatMAD(totals.blauer.clientPrice)}
          </div>
        </div>
      </div>

      {/* Selected BLAUER Lines */}
      <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-[#F4F2EC] border-b border-[#E5E3DD]">
          <h3 className="text-sm font-semibold text-[#1C1B18]">
            {t(
              `Accessoires retenus dans le devis (${devis.blauer.length})`,
              `الإكسسوارات المختارة في الكلفة (${devis.blauer.length})`
            )}
          </h3>
          <button
            type="button"
            onClick={addCustomBlauer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1B18] bg-white border border-[#DCD9D0] hover:bg-[#FAF9F6] rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('Accessoire hors catalogue', 'إكسسوار خارج الكتالوج')}
          </button>
        </div>

        {devis.blauer.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#57534A]">
            {t(
              'Aucun accessoire BLAUER sélectionné. Choisissez ci-dessous dans le catalogue.',
              'لم يتم اختيار أي إكسسوار BLAUER. اختر من الكتالوج أسفله.'
            )}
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
                        <span className="text-[11px] font-mono text-[#6E6A61] block" dir="ltr">
                          {b.code}
                        </span>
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
                    <label className="block text-[10px] text-[#6E6A61]">
                      {t('Qté', 'الكمية')} ({formatUnitLabel(b.unit)})
                    </label>
                    <NumericInput
                      min={1}
                      minOnBlur={1}
                      fallbackOnBlur={1}
                      value={b.quantity}
                      onChange={(val) => updateBlauer(b.id, { quantity: val })}
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>

                  <div className="col-span-4 md:col-span-2">
                    <label className="block text-[10px] text-[#6E6A61]">
                      {t('Prix atelier (U)', 'ثمن الورشة (و)')}
                    </label>
                    <NullableNumericInput
                      min={0}
                      displayFallback={unitAtelier}
                      value={b.unitPriceOverride}
                      onChange={(val) => updateBlauer(b.id, { unitPriceOverride: val })}
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-[#DCD9D0] rounded"
                    />
                  </div>

                  <div className="col-span-3 md:col-span-2 text-end font-mono text-xs tabular-nums">
                    <div className="text-[#6E6A61]" dir="ltr">
                      {formatMAD(unitClient)} / {t('u', 'و')}
                    </div>
                    <div className="font-semibold text-[#1C1B18]" dir="ltr">
                      {formatMAD(unitClient * b.quantity)}
                    </div>
                  </div>

                  <div className="col-span-1 text-end">
                    <button
                      type="button"
                      onClick={() => removeBlauer(b.id)}
                      aria-label={t('Supprimer', 'حذف')}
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
              {t(
                `Catalogue Officiel BLAUER (${catalogFiltered.length} références)`,
                `الكتالوج الرسمي BLAUER (${catalogFiltered.length} مرجع)`
              )}
            </h3>
            <p className="text-xs text-[#6E6A61]">
              {t(
                'Cliquez sur une dimension ou sur « + Ajouter » pour intégrer au devis',
                'اضغط على القياس أو على « + إضافة » لإدراجه في الكلفة'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#78746B] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('BL-28, poubelle, coin...', 'BL-28، سلة، ركن...')}
                className="ps-8 pe-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-lg w-48 sm:w-56 focus:outline-none focus:border-[#9A6B32]"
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
                  {getBlauerCategoryLabel(cat, lang)}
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
                        <span className="font-semibold text-[#9A6B32]" dir="ltr">
                          {item.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans">{getBlauerCategoryLabel(item.category, lang)}</span>
                      </div>
                      <div className="text-sm font-medium text-[#1C1B18] truncate">
                        {item.label}
                      </div>
                      {item.dimension && (
                        <div className="text-[11px] text-[#6E6A61] font-mono truncate" dir="ltr">
                          {item.dimension}
                        </div>
                      )}
                    </div>
                  </div>

                  {!hasVariants && (
                    <button
                      type="button"
                      onClick={() => addBlauerFromCatalog(item.id)}
                      className="text-end shrink-0 px-3 py-1.5 rounded-md border border-[#E5E2DA] hover:border-[#9A6B32] hover:bg-[#FCF9F3] transition-colors"
                    >
                      <div className="text-xs font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
                        {formatMAD(item.priceUnit)}
                      </div>
                      <div className="text-[11px] text-[#9A6B32] font-medium">
                        {t('+ Ajouter', '+ إضافة')}
                      </div>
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
                        dir="ltr"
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
  isAdmin = false,
  onUpdate,
}) => {
  const { t } = useLanguage();
  const { logistics } = devis;
  const prof = devis.profitability ?? createDefaultProfitability();
  const setLogistics = (patch: Partial<typeof logistics>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      logistics: { ...prev.logistics, ...patch },
    }));

  const setProfitabilityPatch = (patch: Partial<WorkshopProfitability>) =>
    onUpdate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      profitability: {
        ...(prev.profitability ?? createDefaultProfitability()),
        ...patch,
      },
    }));

  const setAdvancePaid = (val: number) => {
    const clean = Math.max(0, Math.round(val));
    onUpdate((prev) => {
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

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E5E3DD] pb-4">
        <div className="flex items-center gap-2 text-xs text-[#6E6A61]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A6B32]" />
          <span>{t('Paramètres Financiers & Logistique', 'الإعدادات المالية واللوجستيك')}</span>
        </div>
        <h2 className="text-xl font-semibold text-[#1C1B18] mt-1">
          {isAdmin
            ? t(
                'Pose, Transport, Remise & Marge Atelier',
                'التركيب، النقل، التخفيض وهامش الورشة'
              )
            : t(
                'Pose, Transport, Paiements & Remise',
                'التركيب، النقل، الدفعات والتخفيض'
              )}
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Pose & Transport */}
        <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#1C1B18]">
            {t("Main d'œuvre Pose & Transport", 'يد العاملة للتركيب والنقل')}
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {t('Mode de facturation de la pose', 'طريقة احتساب التركيب')}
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
                  {t('Forfait fixe (DH)', 'مبلغ ثابت (درهم)')}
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
                  {t('Pourcentage (%)', 'نسبة مئوية (%)')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {logistics.installationMode === 'forfait'
                  ? t('Montant Pose & Installation (DH)', 'مبلغ التركيب والتثبيت (درهم)')
                  : t('Pourcentage Pose (% sur fournitures)', 'نسبة التركيب (% من التجهيزات)')}
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={logistics.installationValue}
                onChange={(val) => setLogistics({ installationValue: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {t(
                  'Transport & Manutention (Casablanca / Ain Chock)',
                  'النقل والشحن (الدار البيضاء / عين الشق)'
                )}
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={logistics.transportFee}
                onChange={(val) => setLogistics({ transportFee: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>
          </div>
        </div>

        {/* Marge Atelier (Admin uniquement) */}
        {isAdmin && (
        <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              {t('Marge Atelier (Usage interne uniquement)', 'هامش ربح الورشة (للاستعمال الداخلي فقط)')}
            </h3>
            <span className="text-xs font-mono text-[#9A6B32] font-medium">
              {t('Masquée au client', 'مخفي عن الزبون')}
            </span>
          </div>

          <p className="text-xs text-[#6E6A61] leading-relaxed">
            {t(
              'La marge est intégrée de manière transparente dans les prix unitaires présentés sur le Devis Client. Le client ne voit jamais votre coût de revient ni votre taux de marge.',
              'يتم دمج هامش الربح تلقائياً داخل أثمنة الوحدات الظاهرة في كلفة الزبون، ولا يظهر للزبون أبداً ثمن الكلفة أو نسبة الربح.'
            )}
          </p>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#57534A]">
                {t('Coefficient Marge (%)', 'نسبة الهامش (%)')}
              </label>
              <span className="text-sm font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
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
              <NumericInput
                min={0}
                max={200}
                minOnBlur={0}
                maxOnBlur={200}
                fallbackOnBlur={0}
                value={logistics.marginPercent}
                onChange={(val) => setLogistics({ marginPercent: val })}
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
            {t(
              "Appliquer également la marge sur la main-d'œuvre Pose",
              'تطبيق الهامش أيضاً على يد العاملة للتركيب'
            )}
          </label>

          <div className="pt-3 border-t border-[#EFECE5] grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[#6E6A61]">{t('Coût de revient atelier', 'تكلفة الورشة')}</div>
              <div className="text-base font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
                {formatMAD(totals.totalAtelierCost)}
              </div>
            </div>
            <div>
              <div className="text-[#6E6A61]">{t('Bénéfice net estimé', 'الربح الصافي المقدر')}</div>
              <div
                className={`text-base font-mono font-semibold tabular-nums ${
                  totals.workshopMarginAmount >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                }`}
                dir="ltr"
              >
                {formatMAD(totals.workshopMarginAmount)} ({formatNumber(totals.effectiveMarginPercent, 1)}%)
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Paiements Client (Visibles sur Devis & Contrat) */}
        <div className="bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              {t('Paiements Client (Devis & Contrat)', 'أداء الزبون (الدوفي والعقد)')}
            </h3>
            <span className="text-[11px] font-medium text-[#16A34A]">
              {t('Visible client', 'ظاهر للزبون')}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534A] mb-1.5">
              {'التسبيق المدفوع / Avance reçue (DH)'}
            </label>
            <NumericInput
              min={0}
              minOnBlur={0}
              fallbackOnBlur={0}
              value={totals.advancePaidMad}
              onChange={setAdvancePaid}
              className="w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>

          <div className="pt-2 border-t border-[#EFECE5] flex items-center justify-between text-xs">
            <span className="font-medium text-[#57534A]">
              {'الباقي بذمة الزبون / Reste à payer'}
            </span>
            <span className="text-base font-mono font-bold tabular-nums text-[#9A6B32]" dir="ltr">
              {formatMAD(totals.remainingToPayMad)}
            </span>
          </div>
        </div>

        {/* Coûts internes Atelier (Admin uniquement) */}
        {isAdmin && (
        <div className="bg-[#FAF9F6] border border-[#DCD9D0] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#1C1B18]">
              {'تكلفة الورشة · Coûts internes Atelier'}
            </h3>
            <span className="text-[11px] font-mono text-[#9A6B32] font-medium">
              {t('Masqués du Devis', 'مخفية عن الزبون')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {"اليد العاملة / Main d'œuvre (DH)"}
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={prof.laborCostMad}
                onChange={(val) => setProfitabilityPatch({ laborCostMad: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {'التنقل والدولي / Transport & Livraison (DH)'}
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={prof.transportMiscCostMad}
                onChange={(val) => setProfitabilityPatch({ transportMiscCostMad: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#6E6A61]">
            {t(
              'Ces deux charges internes s’ajoutent au Coût Atelier et se déduisent automatiquement du Bénéfice Net sans modifier le prix client.',
              'تُضاف هذه التكاليف الداخلية إلى تكلفة الورشة وتُخصم تلقائياً من الربح الصافي دون التأثير على ثمن الزبون.'
            )}
          </p>
        </div>
        )}

        {/* Remise & TVA */}
        <div className="md:col-span-2 bg-white border border-[#E5E3DD] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#1C1B18]">
            {t('Remise commerciale & Fiscalité', 'التخفيض التجاري والضريبة')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {t('Type de remise', 'نوع التخفيض')}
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
                <option value="pourcentage">{t('Pourcentage (%)', 'نسبة مئوية (%)')}</option>
                <option value="montant">{t('Montant fixe (DH)', 'مبلغ ثابت (درهم)')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {t('Valeur remise', 'قيمة التخفيض')} (
                {logistics.discountMode === 'pourcentage' ? '%' : t('DH', 'درهم')})
              </label>
              <NumericInput
                min={0}
                minOnBlur={0}
                fallbackOnBlur={0}
                value={logistics.discountValue}
                onChange={(val) => setLogistics({ discountValue: val })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {t('Libellé sur Devis', 'تسمية التخفيض في الكلفة')}
              </label>
              <input
                type="text"
                value={logistics.discountLabel}
                onChange={(e) => setLogistics({ discountLabel: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DCD9D0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534A] mb-1.5">
                {t('TVA', 'الضريبة على القيمة المضافة (TVA)')}
              </label>
              <select
                value={logistics.tvaPercent}
                onChange={(e) => setLogistics({ tvaPercent: Number(e.target.value) as 0 | 20 })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DCD9D0] rounded-md"
              >
                <option value={0}>{t('0% (Net Atelier / Sans TVA)', '0% (صافي الورشة / بدون TVA)')}</option>
                <option value={20}>{t('20% (TVA Standard Maroc)', '20% (TVA القياسية بالمغرب)')}</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
