import React, { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { compressImageToDataUrl } from '../utils/calculations';

interface ProductImageSlotProps {
  imageUrl?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  onChange: (dataUrl: string | undefined) => void;
}

export const ProductImageSlot: React.FC<ProductImageSlotProps> = ({
  imageUrl,
  alt,
  size = 'md',
  onChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [imgError, setImgError] = useState(false);
  const [busy, setBusy] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-11 h-11'
      : size === 'lg'
        ? 'w-16 h-16'
        : 'w-13 h-13';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImgError(false);
      onChange(compressed);
    } catch {
      // Ignore failed reads silently
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={`relative shrink-0 ${dims}`}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label={`Photo ${alt}`}
      />

      {imageUrl && !imgError ? (
        <div className="group relative w-full h-full rounded-lg overflow-hidden border border-[#DCD8CF] bg-[#F4F2EC]">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            title="Changer la photo"
            className="w-full h-full block focus:outline-none"
          >
            <img
              src={imageUrl}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange(undefined);
            }}
            title="Supprimer la photo"
            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          title="Ajouter une photo produit"
          className="w-full h-full rounded-lg border border-dashed border-[#CFC9BC] bg-[#FAF9F6] hover:border-[#9A6B32] hover:bg-[#FCF9F3] text-[#78746B] hover:text-[#9A6B32] flex flex-col items-center justify-center gap-0.5 transition-colors"
        >
          <ImagePlus className="w-4 h-4" />
          {size !== 'sm' && <span className="text-[9px] font-medium">Photo</span>}
        </button>
      )}
    </div>
  );
};
