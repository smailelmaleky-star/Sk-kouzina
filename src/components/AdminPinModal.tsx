import React, { useEffect, useState } from 'react';
import { Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import type { AuthSession } from './AccessGateView';

interface AdminPinModalProps {
  isOpen: boolean;
  adminConfigured: boolean;
  onClose: () => void;
  onAuthenticated: (
    session: AuthSession,
    options?: { openAdminDashboard?: boolean }
  ) => void;
  onAdminConfigured?: () => void;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({
  isOpen,
  adminConfigured,
  onClose,
  onAuthenticated,
  onAdminConfigured,
}) => {
  const { t } = useLanguage();
  const [localConfigured, setLocalConfigured] = useState(adminConfigured);
  const [adminPin, setAdminPin] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupPinConfirm, setSetupPinConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocalConfigured(adminConfigured);
  }, [adminConfigured]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setAdminPin('');
      setSetupPin('');
      setSetupPinConfirm('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const verifyPinAndEnter = async (pinToCheck: string): Promise<boolean> => {
    const cleanPin = pinToCheck.trim();
    if (!cleanPin) {
      setError(t('Veuillez saisir le code PIN.', 'المرجو إدخال الرمز السري.'));
      return false;
    }
    const resp = await fetch('/api/auth/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: cleanPin }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      error?: string;
      token?: string;
      subscriberId?: string;
    };
    if (!resp.ok || !data.token) {
      setError(data.error || t('Code PIN incorrect.', 'الرمز السري غير صحيح.'));
      return false;
    }
    onAuthenticated(
      {
        token: data.token,
        role: 'admin',
        subscriberId: data.subscriberId || 'ADMIN',
        createdAt: Date.now(),
      },
      { openAdminDashboard: true }
    );
    onClose();
    return true;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await verifyPinAndEnter(adminPin);
    } catch {
      setError(t('Erreur réseau. Veuillez réessayer.', 'خطأ في الاتصال. حاول مرة أخرى.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const pin = setupPin.trim();
    if (pin.length < 4) {
      setError(
        t(
          'Le code PIN doit contenir au moins 4 caractères.',
          'يجب أن يحتوي الرمز السري على 4 أحرف على الأقل.'
        )
      );
      return;
    }
    if (pin !== setupPinConfirm.trim()) {
      setError(
        t(
          'Confirmez le même code PIN dans les deux champs.',
          'يرجى تأكيد نفس الرمز السري في الخانتين.'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/auth/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        token?: string;
        subscriberId?: string;
      };

      if (resp.status === 409) {
        setLocalConfigured(true);
        onAdminConfigured?.();
        const ok = await verifyPinAndEnter(pin);
        if (!ok) {
          setAdminPin('');
        }
        return;
      }

      if (!resp.ok || !data.token) {
        setError(data.error || t('Impossible de configurer le PIN.', 'تعذر إعداد الرمز السري.'));
        return;
      }
      setLocalConfigured(true);
      onAdminConfigured?.();
      onAuthenticated(
        {
          token: data.token,
          role: 'admin',
          subscriberId: data.subscriberId || 'ADMIN',
          createdAt: Date.now(),
        },
        { openAdminDashboard: true }
      );
      onClose();
    } catch {
      setError(t('Erreur réseau. Veuillez réessayer.', 'خطأ في الاتصال. حاول مرة أخرى.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('Vérification Propriétaire', 'التحقق من المالك')}
    >
      <div className="max-w-sm w-full bg-[#1C1B18] text-[#F5F3EE] border border-[#38352E] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2A2823] bg-[#141311] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#C49A5C]" />
            <h2 className="text-xs font-bold tracking-wide text-white">
              {localConfigured
                ? t('Vérification PIN Propriétaire', 'التحقق من الرمز السري للمالك')
                : t('Configuration PIN Propriétaire', 'إعداد الرمز السري للمالك')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#A8A398] hover:text-white rounded-md"
            aria-label={t('Fermer', 'إغلاق')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="bg-[#7F1D1D]/45 border border-[#EF4444]/50 text-[#FECACA] text-xs rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {localConfigured ? (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3C9] mb-1.5">
                  {t('Code PIN', 'الرمز السري')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#9A958A] absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    placeholder="••••••"
                    autoFocus
                    className="w-full ps-9 pe-3 py-2.5 text-sm font-mono bg-[#141311] text-white border border-[#38352E] rounded-lg focus:outline-none focus:border-[#C49A5C]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting || !adminPin.trim()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-50 rounded-lg transition-colors"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('Valider et ouvrir', 'تأكيد والدخول')}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#D6D3C9] mb-1">
                  {t('Nouveau PIN (min 4 caractères)', 'الرمز السري الجديد (4 أحرف على الأقل)')}
                </label>
                <input
                  type="password"
                  value={setupPin}
                  onChange={(e) => setSetupPin(e.target.value)}
                  placeholder="••••••"
                  autoFocus
                  className="w-full px-3 py-2 text-sm font-mono bg-[#141311] text-white border border-[#38352E] rounded-lg focus:outline-none focus:border-[#C49A5C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D6D3C9] mb-1">
                  {t('Confirmer le PIN', 'تأكيد الرمز السري')}
                </label>
                <input
                  type="password"
                  value={setupPinConfirm}
                  onChange={(e) => setSetupPinConfirm(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#141311] text-white border border-[#38352E] rounded-lg focus:outline-none focus:border-[#C49A5C]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] disabled:opacity-50 rounded-lg transition-colors"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('Enregistrer et entrer', 'حفظ والدخول')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
