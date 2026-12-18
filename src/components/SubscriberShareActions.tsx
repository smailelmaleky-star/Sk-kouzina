import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, MessageCircle, X } from 'lucide-react';
import {
  FALLBACK_PUBLIC_APP_URL,
  inspectAndSanitizeAppUrl,
} from '../utils/appUrl';
import { copyTextRobust } from '../utils/clipboard';
import { useLanguage } from '../utils/i18n';

interface SubscriberShareActionsProps {
  subscriberLabel: string;
  accessCode?: string;
  rawAppUrl: string;
  fallbackPublicUrl?: string;
  onBlockedUrlReplaced?: () => void;
  onMissingAccessCode?: () => void;
}

export function buildSubscriberWhatsAppInvite(
  subscriberLabel: string,
  cleanUrl: string,
  accessCode: string
): string {
  return [
    `مرحباً *${subscriberLabel}*،`,
    `هذا هو رابط الدخول الخاص بك إلى تطبيق *SK KOUZINA Quote Builder*:`,
    `🔗 الرابط: ${cleanUrl}`,
    `🔑 رمز الدخول: ${accessCode}`,
    ``,
    `للدخول: افتح الرابط، وأدخل رمزك الخاص.`,
  ].join('\n');
}

export const SubscriberShareActions: React.FC<SubscriberShareActionsProps> = ({
  subscriberLabel,
  accessCode,
  rawAppUrl,
  fallbackPublicUrl = FALLBACK_PUBLIC_APP_URL,
  onBlockedUrlReplaced,
  onMissingAccessCode,
}) => {
  const { t } = useLanguage();
  const [copiedKind, setCopiedKind] = useState<'link' | 'whatsapp' | 'wa_open' | null>(
    null
  );
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const [manualCopyTitle, setManualCopyTitle] = useState<string>('');
  const manualTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const sanitized = inspectAndSanitizeAppUrl(rawAppUrl, fallbackPublicUrl);
  const cleanUrl = sanitized.cleanUrl;
  const cleanCode = accessCode?.trim() || '';

  useEffect(() => {
    if (manualCopyText && manualTextareaRef.current) {
      manualTextareaRef.current.focus();
      manualTextareaRef.current.select();
    }
  }, [manualCopyText]);

  const flashCopied = (kind: 'link' | 'whatsapp' | 'wa_open') => {
    setCopiedKind(kind);
    window.setTimeout(() => {
      setCopiedKind((prev) => (prev === kind ? null : prev));
    }, 2200);
  };

  const openManualModal = (title: string, content: string) => {
    setManualCopyTitle(title);
    setManualCopyText(content);
  };

  const handleCopyLink = async () => {
    const check = inspectAndSanitizeAppUrl(rawAppUrl, fallbackPublicUrl);
    if (check.wasBlocked) {
      onBlockedUrlReplaced?.();
    }
    const res = await copyTextRobust(check.cleanUrl, (fallbackText) =>
      openManualModal(t('Copie manuelle du lien', 'نسخ الرابط يدوياً'), fallbackText)
    );
    if (res.copied) {
      flashCopied('link');
    }
  };

  const handleCopyWhatsAppInvite = async () => {
    if (!cleanCode) {
      onMissingAccessCode?.();
      return;
    }
    const check = inspectAndSanitizeAppUrl(rawAppUrl, fallbackPublicUrl);
    if (check.wasBlocked) {
      onBlockedUrlReplaced?.();
    }
    const inviteMsg = buildSubscriberWhatsAppInvite(
      subscriberLabel,
      check.cleanUrl,
      cleanCode
    );
    const res = await copyTextRobust(inviteMsg, (fallbackText) =>
      openManualModal(
        t("Copie manuelle de l'invitation WhatsApp", 'نسخ دعوة واتساب يدوياً'),
        fallbackText
      )
    );
    if (res.copied) {
      flashCopied('whatsapp');
    }
  };

  const inviteMsgForWa = cleanCode
    ? buildSubscriberWhatsAppInvite(subscriberLabel, cleanUrl, cleanCode)
    : '';
  const waHref = cleanCode
    ? `https://wa.me/?text=${encodeURIComponent(inviteMsgForWa)}`
    : '';

  const handleDirectWaClick = () => {
    if (sanitized.wasBlocked) {
      onBlockedUrlReplaced?.();
    }
    if (inviteMsgForWa) {
      void copyTextRobust(inviteMsgForWa);
    }
    flashCopied('wa_open');
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
            copiedKind === 'link'
              ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
              : 'bg-[#FAF9F6] hover:bg-[#EFECE5] text-[#1C1B18] border-[#DCD9D0]'
          }`}
        >
          {copiedKind === 'link' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Link2 className="w-3.5 h-3.5 text-[#9A6B32]" />
          )}
          {copiedKind === 'link' ? 'تم النسخ ✓' : 'نسخ الرابط'}
        </button>

        <button
          type="button"
          onClick={() => void handleCopyWhatsAppInvite()}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
            copiedKind === 'whatsapp'
              ? 'bg-[#16A34A] text-white border-[#15803D]'
              : 'bg-[#141311] hover:bg-[#24221E] text-[#E6C58D] border-[#2A2823]'
          }`}
        >
          {copiedKind === 'whatsapp' ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <MessageCircle className="w-3.5 h-3.5 text-[#4ADE80]" />
          )}
          {copiedKind === 'whatsapp' ? 'تم النسخ ✓' : 'نسخ دعوة واتساب'}
        </button>

        {cleanCode ? (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleDirectWaClick}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
              copiedKind === 'wa_open'
                ? 'bg-[#15803D] text-white border-[#166534]'
                : 'bg-[#16A34A] hover:bg-[#15803D] text-white border-[#15803D]'
            }`}
          >
            {copiedKind === 'wa_open' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <ExternalLink className="w-3.5 h-3.5" />
            )}
            {copiedKind === 'wa_open' ? 'تم النسخ ✓' : 'واتساب ↗'}
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onMissingAccessCode?.()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border bg-[#16A34A]/80 hover:bg-[#16A34A] text-white border-[#15803D]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>واتساب ↗</span>
          </button>
        )}
      </div>

      {/* Tier 3 Fallback Modal: Pre-selected readonly textarea for manual copy */}
      {manualCopyText !== null && (
        <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCD9D0] rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="bg-[#141311] text-white px-4 py-3 flex items-center justify-between border-b border-[#2A2823]">
              <span className="text-xs font-bold text-[#E6C58D]">
                {manualCopyTitle || t('Copie manuelle', 'نسخ يدوي')}
              </span>
              <button
                type="button"
                onClick={() => setManualCopyText(null)}
                className="p-1 text-[#A8A398] hover:text-white rounded"
                aria-label={t('Fermer', 'إغلاق')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-[#57534A]">
                {t(
                  'Le presse-papiers automatique est restreint. Le texte ci-dessous est présélectionné : appuyez sur Ctrl+C (ou Copier).',
                  'النسخ التلقائي مقيد في هذا المتصفح. النص محدّد جاهز أسفله: اضغط نسخ (Ctrl+C).'
                )}
              </p>
              <textarea
                ref={manualTextareaRef}
                readOnly
                rows={6}
                value={manualCopyText}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="w-full p-2.5 text-xs font-mono bg-[#FAF9F6] text-[#1C1B18] border border-[#DCD9D0] rounded-lg focus:outline-none focus:border-[#9A6B32]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (manualTextareaRef.current) {
                      manualTextareaRef.current.focus();
                      manualTextareaRef.current.select();
                      try {
                        if (document.execCommand('copy')) {
                          setManualCopyText(null);
                        }
                      } catch {
                        // keep modal open for manual Ctrl+C
                      }
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#C49A5C] hover:bg-[#D4AD70] text-[#141311] rounded-md"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {t('Sélectionner & Copier', 'تحديد ونسخ')}
                </button>
                <button
                  type="button"
                  onClick={() => setManualCopyText(null)}
                  className="px-3 py-1.5 text-xs font-medium bg-[#1C1B18] text-white rounded-md"
                >
                  {t('Fermer', 'إغلاق')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
