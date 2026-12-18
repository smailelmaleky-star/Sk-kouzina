import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { forceUpdatePWAVersion } from '../utils/pwaUpdate';
import { AdminPinModal } from './AdminPinModal';

export interface AuthSession {
  token: string;
  role: 'admin' | 'subscriber';
  subscriberId?: string;
  subLabel?: string;
  accentColor?: string;
  logoUrl?: string;
  createdAt?: number;
}

export interface SubscriberDisplayMeta {
  subLabel: string;
  accentColor: string;
}

interface AccessGateViewProps {
  adminConfigured: boolean;
  hasSubscriberAccess: boolean;
  revocationNotice?: string | null;
  onAuthenticated: (
    session: AuthSession,
    options?: { openAdminDashboard?: boolean }
  ) => void;
  onAdminConfigured?: () => void;
}

export const AccessGateView: React.FC<AccessGateViewProps> = ({
  adminConfigured,
  revocationNotice = null,
  onAuthenticated,
  onAdminConfigured,
}) => {
  const { lang, setLang, t } = useLanguage();
  const [accessCode, setAccessCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateOfflineMsg, setUpdateOfflineMsg] = useState<string | null>(null);
  const [adminPinModalOpen, setAdminPinModalOpen] = useState(false);
  const logoTapTimestampsRef = useRef<number[]>([]);

  // Hidden method 1B: private URL parameter opens Admin PIN verification without leaving trace in URL bar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const hasHiddenPortalParam =
      params.has('sk_admin') ||
      params.has('owner') ||
      params.get('portal') === 'admin' ||
      params.get('portal') === 'owner';

    if (hasHiddenPortalParam) {
      params.delete('sk_admin');
      params.delete('owner');
      if (params.get('portal') === 'admin' || params.get('portal') === 'owner') {
        params.delete('portal');
      }
      const remaining = params.toString();
      const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      setAdminPinModalOpen(true);
    }
  }, []);

  // Hidden method 2: 5 rapid taps/clicks on the "SK KOUZINA" logo/title opens Admin PIN modal
  const handleLogoTap = () => {
    const now = Date.now();
    const recent = logoTapTimestampsRef.current.filter((ts) => now - ts < 2500);
    recent.push(now);
    if (recent.length >= 5) {
      logoTapTimestampsRef.current = [];
      setError(null);
      setAdminPinModalOpen(true);
    } else {
      logoTapTimestampsRef.current = recent;
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = accessCode.trim();
    if (!cleanCode || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const resp = await fetch('/api/auth/subscriber/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanCode }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        token?: string;
        role?: 'subscriber';
        subscriberId?: string;
        subLabel?: string;
        accentColor?: string;
        logoUrl?: string;
        adminPortalChallenge?: boolean;
      };

      // Hidden method 1A: secret master code entered in the login field opens Admin PIN verification
      if (resp.ok && data.adminPortalChallenge) {
        setAccessCode('');
        setError(null);
        setAdminPinModalOpen(true);
        return;
      }

      if (!resp.ok || !data.token) {
        setError(
          data.error ||
            t(
              "Code d'accès invalide ou révoqué.",
              'رمز الدخول غير صحيح أو موقوف.'
            )
        );
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'subscriber',
        subscriberId: data.subscriberId,
        subLabel: data.subLabel,
        accentColor: data.accentColor,
        logoUrl: data.logoUrl,
        createdAt: Date.now(),
      });
    } catch {
      setError(t('Erreur réseau. Veuillez réessayer.', 'خطأ في الاتصال. حاول مرة أخرى.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#141311] text-[#F5F3EE] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto my-auto bg-[#1C1B18] border border-[#2F2D27] rounded-2xl shadow-2xl overflow-hidden">
        {/* Clean neutral header with hidden 5-tap trigger on SK KOUZINA logo/title */}
        <div className="px-6 py-5 border-b border-[#2A2823] flex items-center justify-between gap-3 bg-[#171613]">
          <div
            onClick={handleLogoTap}
            className="flex items-center gap-2.5 select-none"
          >
            <div className="w-9 h-9 rounded-lg bg-[#C49A5C]/15 border border-[#C49A5C]/40 flex items-center justify-center text-[#C49A5C]">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wider text-white">
                SK KOUZINA
              </h1>
              <p className="text-[11px] text-[#A8A398]">
                {t(
                  'Studio de Chiffrage, Débitage & Contrats',
                  'ستوديو حساب الكوزينات، التقطيع والعقود'
                )}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center rounded-md border border-[#38352E] bg-[#141311] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setLang('fr')}
              className={`px-2 py-1 rounded ${
                lang === 'fr' ? 'bg-[#C49A5C] text-[#141311]' : 'text-[#A8A398]'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLang('ar')}
              className={`px-2 py-1 rounded ${
                lang === 'ar' ? 'bg-[#C49A5C] text-[#141311]' : 'text-[#A8A398]'
              }`}
            >
              عربية
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {revocationNotice && (
            <div className="bg-[#78350F]/45 border border-[#F59E0B]/60 text-[#FEF3C7] text-xs rounded-lg px-3.5 py-3 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
              <div className="space-y-1 leading-relaxed">
                <div className="font-semibold text-[#FDE68A]">
                  {t('Session interrompue par sécurité', 'تم إيقاف الجلسة للحماية')}
                </div>
                <div>{revocationNotice}</div>
              </div>
            </div>
          )}

          {error && (
            <div className="bg-[#7F1D1D]/40 border border-[#EF4444]/50 text-[#FECACA] text-xs rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleCodeSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#D6D3C9] mb-1.5">
                {t("Code d'accès / Clé d'activation", 'رمز الدخول / مفتاح التفعيل')}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#9A958A] absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder={t("Entrez votre code d'accès...", 'أدخل رمز الدخول...')}
                  autoFocus
                  className="w-full ps-9 pe-3 py-2.5 text-sm font-mono bg-[#141311] text-white border border-[#38352E] rounded-lg focus:outline-none focus:border-[#C49A5C]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !accessCode.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-50 rounded-lg transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('Accéder à mon espace', 'الدخول إلى فضائي')}
            </button>
          </form>
        </div>
      </div>

      <div className="text-center text-[11px] text-[#78746B] mt-6 flex flex-col items-center gap-2">
        <span>
          {t(
            'Authentification vérifiée côté serveur · Données locales isolées',
            'تحقق أمني من الخادم · بيانات محلية محفوظة'
          )}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={updatingApp}
            onClick={async () => {
              setUpdateOfflineMsg(null);
              setUpdatingApp(true);
              const res = await forceUpdatePWAVersion();
              if (res.status === 'offline') {
                setUpdatingApp(false);
                setUpdateOfflineMsg(
                  t(
                    'Hors ligne : connectez-vous pour charger la dernière version.',
                    'غير متصل بالإنترنت: اتصل لتحديث النسخة.'
                  )
                );
              } else if (res.status === 'unsupported') {
                setUpdatingApp(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#B5B0A5] hover:text-white bg-[#1C1B18] border border-[#2F2D27] rounded-md transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${updatingApp ? 'animate-spin' : ''}`} />
            {updatingApp ? t('Mise à jour...', 'جاري التحديث...') : 'تحديث النسخة الآن'}
          </button>
        </div>
        {updateOfflineMsg && (
          <span className="text-[11px] text-[#FBBF24]">{updateOfflineMsg}</span>
        )}
      </div>

      <AdminPinModal
        isOpen={adminPinModalOpen}
        adminConfigured={adminConfigured}
        onClose={() => setAdminPinModalOpen(false)}
        onAuthenticated={onAuthenticated}
        onAdminConfigured={onAdminConfigured}
      />
    </div>
  );
};
