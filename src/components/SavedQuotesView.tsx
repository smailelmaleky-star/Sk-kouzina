import React, { useState } from 'react';
import { Copy, FolderOpen, Plus, Search, Trash2 } from 'lucide-react';
import { DevisDocument, TariffCatalog } from '../types/devis';
import { calculateDevisTotals, formatMAD } from '../utils/calculations';

interface SavedQuotesViewProps {
  savedQuotes: DevisDocument[];
  currentQuoteId: string;
  tariffs: TariffCatalog;
  onLoadQuote: (quote: DevisDocument) => void;
  onDuplicateQuote: (quote: DevisDocument) => void;
  onDeleteQuote: (id: string) => void;
  onCreateNew: () => void;
}

export const SavedQuotesView: React.FC<SavedQuotesViewProps> = ({
  savedQuotes,
  currentQuoteId,
  tariffs,
  onLoadQuote,
  onDuplicateQuote,
  onDeleteQuote,
  onCreateNew,
}) => {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = savedQuotes.filter(
    (item) =>
      !q ||
      item.client.name.toLowerCase().includes(q) ||
      item.client.reference.toLowerCase().includes(q) ||
      item.client.address.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
        <div>
          <div className="text-xs text-[#6E6A61]">
            Stockage local navigateur · {savedQuotes.length} dossier(s) enregistré(s)
          </div>
          <h1 className="text-2xl font-semibold text-[#1C1B18] mt-1">
            Historique des Devis SK KOUZINA
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-[#78746B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un client ou réf..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#DCD9D0] rounded-md focus:outline-none focus:border-[#9A6B32]"
            />
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1C1B18] hover:bg-[#33312C] rounded-md whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau devis vierge
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-[#D6D3C9] rounded-lg py-16 text-center">
          <p className="text-sm text-[#57534A]">
            {savedQuotes.length === 0
              ? "Aucun devis enregistré dans l'historique pour le moment."
              : 'Aucun devis ne correspond à votre recherche.'}
          </p>
          <p className="text-xs text-[#78746B] mt-1">
            Utilisez le bouton « Enregistrer ce devis » dans le calculateur pour archiver vos projets.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E3DD] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F2EC] border-b border-[#E5E3DD] text-xs font-medium text-[#57534A]">
                  <th className="py-3 px-4">Référence</th>
                  <th className="py-3 px-4">Client &amp; Quartier</th>
                  <th className="py-3 px-4">Projet</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Coût Atelier</th>
                  <th className="py-3 px-4 text-right">Total Client</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-sm">
                {filtered.map((item) => {
                  const t = calculateDevisTotals(item, tariffs);
                  const isActive = item.id === currentQuoteId;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-[#FAF9F6] transition-colors ${
                        isActive ? 'bg-[#FDFBF7]' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono text-xs text-[#1C1B18] whitespace-nowrap">
                        {item.client.reference}
                        {isActive && (
                          <span className="ml-2 text-[11px] font-sans text-[#9A6B32] font-medium">
                            · En cours
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#1C1B18]">
                          {item.client.name || 'Client sans nom'}
                        </div>
                        <div className="text-xs text-[#6E6A61]">{item.client.address}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#57534A]">
                        {item.client.projectType}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#57534A] whitespace-nowrap">
                        {item.client.date}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#6E6A61] whitespace-nowrap">
                        {formatMAD(t.totalAtelierCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#1C1B18] whitespace-nowrap">
                        {formatMAD(t.totalClientTTC)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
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
                              Supprimer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-[#57534A]"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onLoadQuote(item)}
                              title="Ouvrir dans le calculateur"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1C1B18] bg-[#F4F2EC] hover:bg-[#E8E4DA] rounded"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              Ouvrir
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateQuote(item)}
                              title="Dupliquer"
                              className="p-1.5 text-[#57534A] hover:text-[#1C1B18] rounded"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Supprimer"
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
