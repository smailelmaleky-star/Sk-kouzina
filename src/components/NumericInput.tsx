import React, { useState } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onChange: (value: number) => void;
  /** Value restored on blur when empty or below minOnBlur */
  fallbackOnBlur?: number;
  /** Minimum allowed value when leaving the field (default: 0) */
  minOnBlur?: number;
  /** Maximum allowed value when leaving the field */
  maxOnBlur?: number;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  fallbackOnBlur,
  minOnBlur,
  maxOnBlur,
  min,
  max,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>('');

  const safeValue = Number.isFinite(value) ? value : 0;
  const displayedValue = isFocused ? draft : String(safeValue);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    setDraft(String(safeValue));
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      onChange(0);
      return;
    }

    const parsed = Number(trimmed);
    onChange(Number.isFinite(parsed) ? parsed : 0);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    const trimmed = draft.trim();
    const parsed = Number(trimmed);

    const numericMin = typeof min === 'number' ? min : undefined;
    const numericMax = typeof max === 'number' ? max : undefined;
    const effectiveMin = minOnBlur ?? (fallbackOnBlur !== undefined ? fallbackOnBlur : numericMin ?? 0);
    const effectiveMax = maxOnBlur ?? numericMax;
    const fallback = fallbackOnBlur ?? effectiveMin;

    if (trimmed === '' || !Number.isFinite(parsed) || parsed < effectiveMin) {
      onChange(fallback);
    } else if (effectiveMax !== undefined && parsed > effectiveMax) {
      onChange(effectiveMax);
    } else {
      onChange(parsed);
    }

    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={displayedValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
};

export interface NullableNumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | null | undefined;
  displayFallback: number;
  onChange: (value: number | null) => void;
  minOnBlur?: number;
}

export const NullableNumericInput: React.FC<NullableNumericInputProps> = ({
  value,
  displayFallback,
  onChange,
  minOnBlur = 0,
  min,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>('');

  const resolved = value !== null && value !== undefined && Number.isFinite(value) ? value : displayFallback;
  const displayedValue = isFocused ? draft : String(Number.isFinite(resolved) ? resolved : 0);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    setDraft(String(Number.isFinite(resolved) ? resolved : 0));
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      onChange(0);
      return;
    }

    const parsed = Number(trimmed);
    onChange(Number.isFinite(parsed) ? Math.max(minOnBlur, parsed) : 0);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    const trimmed = draft.trim();
    if (trimmed === '') {
      onChange(null);
    } else {
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        onChange(null);
      } else {
        onChange(Math.max(minOnBlur, parsed));
      }
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      min={min}
      value={displayedValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
};
