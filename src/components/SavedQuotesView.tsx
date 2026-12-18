import React, { useMemo, useState } from 'react';
import { Copy, FolderOpen, Phone, Plus, Search, Trash2 } from 'lucide-react';
import { DevisDocument, ProjectStatus, TariffCatalog } from '../types/devis';
import { calculateDevisTotals, formatMAD } from '../utils/calculations';
import { getProjectTypeLabel, useLanguage } from '../utils/i18n';
import {
  PROJECT_STATUS_META,
  computePaymentSummary,
  computeProjectProfitability,
} from '../utils/profitability';

interface SavedQuotesViewProps {
  savedQuotes: DevisDocument[];
  currentQuoteId: string;
  tariffs: TariffCatalog;
  isAdmin?: boolean;
  onLoadQuote: (quote: DevisDocument) => void;
  onDuplicateQuote: (quote: DevisDocument) => void;
  onDeleteQuote: (id: string) => void;
  onUpdateQuoteStatus: (id: string, status: ProjectStatus) => void;
  onCreateNew: () => void;
}

const STATUS_ORDER: ProjectStatus[] = [
  'en_attente',
  'confirme',
  'en_fabrication',
  'pose',
];

export const SavedQuotesView: React.FC<SavedQuotesViewProps> = ({
  savedQuotes,
  currentQuoteId,
  tariffs,
  isAdmin = false,
  onLoadQuote,
  onDuplicateQuote,
  onDeleteQuote,
  onUpdateQuoteStatus,
  onCreateNew,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const { lang, t } = useLanguage();

  const statusCounts = useMemo(() => {
    const counts: Record<ProjectStatus | 'all', number> = {
      all: savedQuotes.length,
      en_attente: 0,
      confirme: 0,
      en_fabrication: 0,
      pose: 0,
    };
    for (const item of savedQuotes) {
      const st: ProjectStatus = item.status ?? 'en_attente';
      counts[st] = (counts[st] ?? 0) + 1;
    }
    return counts;
  }, [savedQuotes]);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return savedQuotes.filter((item) => {
      const st: ProjectStatus = item.status ?? 'en_attente';
      if (statusFilter !== 'all' && st !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.client.name.toLowerCase().includes(q) ||
        item.client.phone.toLowerCase().includes(q) ||
        item.client.reference.toLowerCase().includes(q) ||
        item.client.address.toLowerCase().includes(q) ||
        item.client.projectType.toLowerCase().includes(q)
      );
    });
  }, [savedQuotes, statusFilter, q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="text-xs text-[#6E6A61]">
            {t(
              `CRM Projets · Sauvegarde automatique locale · ${savedQuotes.length} dossier(s)`,
              `إدارة مشاريع الزبائن (CRM) · حفظ تلقائي محلي · ${savedQuotes.length} ملف(ات)`
            )}
          </div>
          <h1 className="text-2xl font-semibold text-[#1C1B18] mt-1">
            {tariffs.workshopName
              ? t(
                  `Historique & CRM Projets · ${tariffs.workshopName}`,
                  `السجل وإدارة مشاريع الزبائن — ${tariffs.workshopName}`
                )
              : t('Historique & CRM Projets', 'السجل وإدارة مشاريع الزبائن')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#78746B] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Client, tél, réf ou adresse...', 'الاسم، الهاتف، المرجع أو العنوان...')}
              className="w-full ps-8 pe-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('Nouveau devis vierge', 'دوفي جديد فارغ')}
          </button>
        </div>
      </div>

      {/* CRM Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
            statusFilter === 'all'
              ? 'bg-[#141311] text-[#C49A5C] border-[#141311]'
              : 'bg-white text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
          }`}
        >
          <span>{t('Tous', 'الكل')}</span>
          <span className="font-mono text-[11px] opacity-80">({statusCounts.all})</span>
        </button>

        {STATUS_ORDER.map((st) => {
          const meta = PROJECT_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                active
                  ? 'bg-[#141311] text-[#C49A5C] border-[#141311]'
                  : 'bg-white text-[#57534A] border-[#DCD9D0] hover:border-[#9A6B32]'
              }`}
            >
              <span>{`${meta.labelAr} / ${meta.labelFr}`}</span>
              <span className="font-mono text-[11px] opacity-80">({statusCounts[st]})</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-[#D6D3C9] rounded-lg py-16 text-center">
          <p className="text-sm text-[#57534A]">
            {savedQuotes.length === 0
              ? t(
                  "Aucun projet enregistré dans l'historique pour le moment.",
                  'لا يوجد أي مشروع محفوظ في السجل حالياً.'
                )
              : t(
                  'Aucun dossier ne correspond à votre recherche ou filtre de statut.',
                  'لا توجد نتائج مطابقة للبحث أو لحالة المشروع المحددة.'
                )}
          </p>
          <p className="text-xs text-[#78746B] mt-1">
            {t(
              'Tous vos projets modifiés (devis, débitage, rentabilité et paiements) sont sauvegardés automatiquement ici.',
              'يتم حفظ كل مشاريعك (الدوفي، التقطيع، الأرباح والدفعات) تلقائياً هنا.'
            )}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="bg-[#F4F2EC] border-b border-[#E5E3DD] text-xs font-medium text-[#57534A]">
                  <th className="py-3 px-4">{t('Référence', 'المرجع')}</th>
                  <th className="py-3 px-4">{t('Client & Contact', 'الزبون والهاتف')}</th>
                  <th className="py-3 px-4">{t('Projet & Date', 'المشروع والتاريخ')}</th>
                  <th className="py-3 px-4">{t('Statut CRM', 'حالة المشروع')}</th>
                  <th className="py-3 px-4 text-end">{t('Total & Encaissé', 'المجموع والمدفوع')}</th>
                  {isAdmin && (
                    <th className="py-3 px-4 text-end">{t('Bénéfice Net', 'الربح الصافي')}</th>
                  )}
                  <th className="py-3 px-4 text-end">{t('Actions', 'إجراءات')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-sm">
                {filtered.map((item) => {
                  const tTotals = calculateDevisTotals(item, tariffs);
                  const paySummary = computePaymentSummary(item, tTotals.totalClientTTC);
                  const prof = computeProjectProfitability(item, tariffs, tTotals);
                  const isActive = item.id === currentQuoteId;
                  const status: ProjectStatus = item.status ?? 'en_attente';
                  const statusMeta = PROJECT_STATUS_META[status];
                  const isProfitPositive = prof.netProfitMad >= 0;

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-[#FAF9F6] transition-colors ${
                        isActive ? 'bg-[#FDFBF7]' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono text-xs text-[#1C1B18] whitespace-nowrap align-top">
                        <div className="font-semibold">{item.client.reference}</div>
                        {isActive && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-sans bg-[#141311] text-[#C49A5C] rounded font-medium">
                            {t('Ouvert', 'مفتوح حالياً')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-[#1C1B18]">
                          {item.client.name || t('Client sans nom', 'زبون بدون اسم')}
                        </div>
                        {item.client.phone && (
                          <div className="inline-flex items-center gap-1 text-xs font-mono text-[#9A6B32] mt-0.5" dir="ltr">
                            <Phone className="w-3 h-3" />
                            <span>{item.client.phone}</span>
                          </div>
                        )}
                        {item.client.address && (
                          <div className="text-xs text-[#6E6A61] mt-0.5">{item.client.address}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-xs text-[#57534A] align-top">
                        <div className="font-medium text-[#1C1B18]">
                          {getProjectTypeLabel(item.client.projectType, lang)}
                        </div>
                        <div className="font-mono text-[11px] text-[#78746B] mt-0.5">
                          {item.client.date}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <select
                          value={status}
                          onChange={(e) =>
                            onUpdateQuoteStatus(item.id, e.target.value as ProjectStatus)
                          }
                          aria-label={t('Statut du projet', 'حالة المشروع')}
                          className={`text-xs font-semibold px-2.5 py-1.5 rounded-md border focus:outline-none cursor-pointer ${statusMeta.badgeClass}`}
                        >
                          {STATUS_ORDER.map((st) => (
                            <option key={st} value={st} className="bg-white text-[#1C1B18]">
                              {PROJECT_STATUS_META[st].labelAr} / {PROJECT_STATUS_META[st].labelFr}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4 text-end align-top whitespace-nowrap">
                        <div className="font-mono font-semibold tabular-nums text-[#1C1B18]" dir="ltr">
                          {formatMAD(tTotals.totalClientTTC)}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums mt-0.5" dir="ltr">
                          <span className="text-[#15803D]">
                            {t('Payé:', 'مدفوع:')} {formatMAD(paySummary.totalPaidMad)}
                          </span>
                          {' · '}
                          <span className={paySummary.remainingMad > 0 ? 'text-[#9A6B32]' : 'text-[#6E6A61]'}>
                            {t('Reste:', 'باقي:')} {formatMAD(paySummary.remainingMad)}
                          </span>
                        </div>
                      </td>

                      {isAdmin && (
                      <td className="py-3 px-4 text-end align-top whitespace-nowrap">
                        <div
                          className={`font-mono text-xs font-bold tabular-nums ${
                            isProfitPositive ? 'text-[#15803D]' : 'text-[#DC2626]'
                          }`}
                          dir="ltr"
                        >
                          {formatMAD(prof.netProfitMad)}
                        </div>
                        <div className="text-[11px] font-mono text-[#6E6A61]" dir="ltr">
                          {prof.netMarginPercent.toFixed(1)}%
                        </div>
                      </td>
                      )}

                      <td className="py-3 px-4 text-end whitespace-nowrap align-top">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteQuote(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-xs font-medium text-white bg-[#DC2626] rounded"
                            >
                              {t('Supprimer', 'حذف')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-[#57534A]"
                            >
                              {t('Annuler', 'إلغاء')}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onLoadQuote(item)}
                              title={t('Charger / فتح', 'فتح في الحاسبة')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] rounded"
                            >
                              <FolderOpen className="w-3.5 h-3.5 text-[#9A6B32]" />
                              {t('Charger', 'فتح')}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateQuote(item)}
                              title={t('Dupliquer / نسخ', 'نسخ')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#57534A] hover:text-[#1C1B18] hover:bg-[#F4F2EC] rounded"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">{t('Dupliquer', 'نسخ')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title={t('Supprimer', 'حذف')}
                              className="p-1.5 text-[#78746B] hover:text-[#DC2626] rounded"
                            >
                              <Trash2 className="w-3.5 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
