import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../utils/i18n';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { t } = useLanguage();

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F5F3EE] bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        title={t(
          "Installer l'application pour une utilisation hors ligne",
          'تثبيت التطبيق للعمل بدون أنترنيت'
        )}
      >
        <Download className="w-3.5 h-3.5 text-[#C49A5C]" />
        <span className="hidden sm:inline">{t("Installer l'app", 'تثبيت التطبيق')}</span>
        <span className="sm:hidden">{t('Installer', 'تثبيت')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F5F3EE] bg-[#24221E] hover:bg-[#2F2D28] border border-[#38352E] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Download className="w-3.5 h-3.5 text-[#C49A5C]" />
          <span>{t('Installer', 'تثبيت')}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label={t('Installer sur iPhone ou iPad', 'التثبيت على iPhone أو iPad')}
          >
            <div className="w-full max-w-sm rounded-xl bg-[#FAF9F6] border border-[#DCD8CF] p-5 shadow-2xl text-[#1C1B18]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold text-[#1C1B18]">
                  {t('Installer SK KOUZINA sur iPhone / iPad', 'تثبيت SK KOUZINA على الآيفون')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-[#6E6A61] hover:text-[#1C1B18] rounded-md"
                  aria-label={t('Fermer', 'إغلاق')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-2.5 text-xs text-[#57534A] leading-relaxed">
                {t(
                  "Installez l'application sur votre écran d'accueil pour ouvrir vos chiffrages, tarifs et devis même sans connexion internet :",
                  'ثبّت التطبيق فالشاشة الرئيسية باش تحسب وتخدم بالدوفيات والتعريفات حتى بلا أنترنيت:'
                )}
              </p>
              <ol className="mt-3 space-y-2 text-xs text-[#1C1B18] bg-white border border-[#E5E2DA] rounded-lg p-3.5">
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#141311] text-[#C49A5C] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    {t('Appuyez sur', 'اضغط على')}{' '}
                    <strong className="inline-flex items-center gap-1">
                      {t('Partager', 'مشاركة (Partager)')} <Share className="w-3.5 h-3.5 inline" />
                    </strong>{' '}
                    {t('dans Safari.', 'في متصفح Safari.')}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#141311] text-[#C49A5C] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    {t('Faites défiler et choisissez', 'انزل للأسفل واختر')}{' '}
                    <strong>{t("Sur l'écran d'accueil", 'إضافة إلى الشاشة الرئيسية')}</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-lg transition-colors"
              >
                {t('Compris', 'مفهوم')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
