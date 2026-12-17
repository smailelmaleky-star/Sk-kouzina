import React, { createContext, useContext, useEffect, useState } from 'react';
import { CaissonCategory, HingeType } from '../types/devis';

export type AppLang = 'fr' | 'ar';

const LANG_STORAGE_KEY = 'sk_kouzina_lang_v1';

interface LanguageContextValue {
  lang: AppLang;
  isRtl: boolean;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  t: (fr: string, ar: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'fr',
  isRtl: false,
  setLang: () => {},
  toggleLang: () => {},
  t: (fr) => fr,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'ar' ? 'ar' : 'fr';
    } catch {
      return 'fr';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    }
  }, [lang]);

  const setLang = (next: AppLang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'fr' ? 'ar' : 'fr'));
  const t = (fr: string, ar: string) => (lang === 'ar' ? ar : fr);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        isRtl: lang === 'ar',
        setLang,
        toggleLang,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage() {
  return useContext(LanguageContext);
}

const CAISSON_CATEGORY_AR: Record<CaissonCategory, string> = {
  caissons_bas: 'صناديق سفلية',
  caissons_hauts: 'صناديق علوية',
  colonnes: 'أعمدة (كولون)',
  dressing: 'دريسينغ',
  placard: 'بلاكار',
  niche: 'نيش / رفوف',
};

const CAISSON_CATEGORY_FR: Record<CaissonCategory, string> = {
  caissons_bas: 'Caissons bas',
  caissons_hauts: 'Caissons hauts',
  colonnes: 'Colonnes',
  dressing: 'Dressing',
  placard: 'Placard',
  niche: 'Niche',
};

export function getCaissonCategoryLabel(cat: CaissonCategory, lang: AppLang): string {
  return lang === 'ar' ? CAISSON_CATEGORY_AR[cat] : CAISSON_CATEGORY_FR[cat];
}

const HINGE_TYPE_AR: Record<HingeType | 'verin' | 'coulisse', string> = {
  samble: 'سامبل (مستقيمة)',
  demi_coude: 'نصف معوجة (Demi-coudée)',
  coude: 'معوجة داخلة (Coudée)',
  verin: 'جاك هيدروليك (Vérin)',
  coulisse: 'سكة تيليسكوب (Coulisse)',
};

const HINGE_TYPE_FR: Record<HingeType | 'verin' | 'coulisse', string> = {
  samble: 'Samble (Droite)',
  demi_coude: 'Demi-Coudée',
  coude: 'Coudée (Encastrée)',
  verin: 'Compas / Vérin',
  coulisse: 'Coulisse tiroir',
};

export function getHingeTypeLabel(type: HingeType | 'verin' | 'coulisse', lang: AppLang): string {
  return lang === 'ar' ? HINGE_TYPE_AR[type] : HINGE_TYPE_FR[type];
}

export function getProjectTypeLabel(projectType: string, lang: AppLang): string {
  if (lang === 'fr') return projectType;
  if (projectType === 'Cuisine sur mesure') return 'مطبخ حسب القياس';
  if (projectType === 'Dressing sur mesure') return 'دريسينغ حسب القياس';
  if (projectType === 'Placard sur mesure') return 'بلاكار حسب القياس';
  if (projectType === 'Niche sur mesure') return 'نيش حسب القياس';
  if (projectType === 'Cuisine & Dressing') return 'مطبخ ودريسينغ';
  return projectType;
}

export function getBlauerCategoryLabel(cat: string, lang: AppLang): string {
  if (lang === 'fr') return cat;
  if (cat === 'Tous') return 'الكل';
  if (cat === 'Cuisine') return 'المطبخ';
  if (cat === 'Dressing') return 'الدريسينغ';
  if (cat === 'Éclairage & Profilés') return 'الإضاءة والبروفيلات';
  return cat;
}
