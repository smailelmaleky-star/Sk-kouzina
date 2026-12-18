import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

interface LogoUploaderProps {
  logoUrl?: string;
  onChange: (nextLogoUrl: string) => void;
  compact?: boolean;
}

function sanitizeSvgToBase64DataUrl(svgRaw: string): string | null {
  const trimmed = svgRaw.trim();
  if (!/<svg[\s>]/i.test(trimmed)) return null;
  const cleaned = trimmed
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
  const bytes = new TextEncoder().encode(cleaned);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

async function resizeRasterLogoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const maxSide = 420;
        let w = img.naturalWidth || maxSide;
        let h = img.naturalHeight || maxSide;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const pngData = canvas.toDataURL('image/png');
        if (pngData.length <= 450 * 1024) {
          resolve(pngData);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const LogoUploader: React.FC<LogoUploaderProps> = ({
  logoUrl,
  onChange,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLanguage();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (file.size > 3 * 1024 * 1024) {
      setError(t('Logo trop volumineux (max 3 Mo).', 'حجم الشعار كبير جداً (الأقصى 3 ميجابايت).'));
      return;
    }

    const mime = file.type.toLowerCase();
    const name = file.name.toLowerCase();
    const isSvg = mime === 'image/svg+xml' || name.endsWith('.svg');
    const isRaster =
      mime === 'image/png' ||
      mime === 'image/jpeg' ||
      mime === 'image/webp' ||
      /\.(png|jpe?g|webp)$/i.test(name);

    try {
      if (isSvg) {
        const text = await file.text();
        const dataUrl = sanitizeSvgToBase64DataUrl(text);
        if (!dataUrl) {
          setError(t('Fichier SVG invalide.', 'ملف SVG غير صالح.'));
          return;
        }
        onChange(dataUrl);
      } else if (isRaster) {
        const dataUrl = await resizeRasterLogoToDataUrl(file);
        onChange(dataUrl);
      } else {
        setError(
          t(
            'Format accepté : PNG, JPG, JPEG ou SVG.',
            'الصيغ المقبولة: PNG أو JPG أو JPEG أو SVG.'
          )
        );
      }
    } catch {
      setError(t('Impossible de charger ce logo.', 'تعذر تحميل هذا الشعار.'));
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/svg+xml,.png,.jpg,.jpeg,.svg"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      <div
        className={`flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E3DD] bg-[#FAF9F6] ${
          compact ? 'p-2.5' : 'p-3.5'
        }`}
      >
        <div
          className={`${
            compact ? 'w-12 h-12' : 'w-16 h-16'
          } rounded-lg border border-[#DCD9D0] bg-white flex items-center justify-center overflow-hidden shrink-0`}
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={t('Logo entreprise', 'شعار الشركة')}
              className="w-full h-full object-contain p-1"
            />
          ) : (
            <ImagePlus className="w-5 h-5 text-[#A8A398]" />
          )}
        </div>

        <div className="flex-1 min-w-[160px] space-y-1.5">
          <div className="text-xs font-medium text-[#1C1B18]">
            {logoUrl
              ? t('Logo enregistré localement', 'تم حفظ الشعار محلياً')
              : t('Aucun logo importé (PNG, JPG, SVG)', 'لم يتم استيراد شعار (PNG, JPG, SVG)')}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#141311] bg-[#C49A5C] hover:bg-[#D4AD70] rounded-md transition-colors"
            >
              {logoUrl ? <RefreshCw className="w-3.5 h-3.5" /> : <ImagePlus className="w-3.5 h-3.5" />}
              {logoUrl
                ? t('Remplacer le logo', 'تغيير الشعار')
                : t('Importer un logo', 'استيراد شعار')}
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onChange('');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] bg-white hover:bg-[#FEF2F2] border border-[#FECACA] rounded-md transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t('Supprimer', 'حذف')}
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#B91C1C] font-medium">{error}</p>
      )}
    </div>
  );
};
