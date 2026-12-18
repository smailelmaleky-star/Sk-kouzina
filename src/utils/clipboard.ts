export interface RobustCopyResult {
  method: 'clipboard' | 'execCommand' | 'manual_modal';
  copied: boolean;
}

export async function copyTextRobust(
  text: string,
  onManualFallback?: (text: string) => void
): Promise<RobustCopyResult> {
  // Tier 1: Modern Async Clipboard API
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return { method: 'clipboard', copied: true };
    } catch {
      // Proceed to Tier 2
    }
  }

  // Tier 2: Hidden readonly <textarea> + document.execCommand('copy')
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.readOnly = true;
    ta.setAttribute('readonly', '');
    ta.className = 'fixed -top-96 left-0 opacity-0 pointer-events-none';
    document.body.appendChild(ta);

    const selection = document.getSelection();
    const prevRange =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    ta.focus();
    ta.select();
    try {
      ta.setSelectionRange(0, text.length);
    } catch {
      // ignore if unsupported
    }

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }

    ta.remove();

    if (prevRange && selection) {
      try {
        selection.removeAllRanges();
        selection.addRange(prevRange);
      } catch {
        // ignore selection restore errors
      }
    }

    if (ok) {
      return { method: 'execCommand', copied: true };
    }
  }

  // Tier 3: Interactive modal with pre-selected text
  if (onManualFallback) {
    onManualFallback(text);
  }
  return { method: 'manual_modal', copied: false };
}
