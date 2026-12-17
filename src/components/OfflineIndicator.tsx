import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLanguage } from '../utils/i18n';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-16 lg:bottom-4 start-4 z-40 flex items-center gap-2 rounded-lg bg-[#141311] border border-[#C49A5C]/60 px-3.5 py-2 text-xs font-medium text-[#F5F3EE] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#C49A5C] shrink-0" />
      <span>
        {t(
          'Mode hors ligne — Calculs, tarifs et devis disponibles',
          'وضع بدون أنترنيت — الحسابات والتعريفات والدوفيات شغالة'
        )}
      </span>
    </div>
  );
};
