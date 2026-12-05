import { ExtractedField, FIELD_ORDER, FieldKey } from '../types/document';

export function formatFieldsForCopy(
  fields: Record<FieldKey, ExtractedField>,
  keys: FieldKey[] = FIELD_ORDER
): string {
  return keys
    .map((key) => fields[key]?.value?.trim() ?? '')
    .filter((val) => val.length > 0)
    .join('\n');
}

export async function copyTextToClipboard(text: string): Promise<{ ok: boolean; error?: string }> {
  if (!text) {
    return { ok: false, error: 'কপি করার মতো কোনো তথ্য নেই।' };
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copied) {
        return { ok: true };
      }
    }
  } catch {
    // Handled below
  }

  return {
    ok: false,
    error: 'ব্রাউজারের ক্লিপবোর্ড অনুমতি পাওয়া যায়নি। অনুগ্রহ করে ইনপুট বক্স থেকে ম্যানুয়ালি কপি করুন।',
  };
}
