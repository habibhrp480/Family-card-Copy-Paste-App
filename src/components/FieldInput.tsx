import { useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, HelpCircle, RotateCcw } from 'lucide-react';
import { ConfidenceLevel, ExtractedField, FieldKey } from '../types/document';

interface FieldInputProps {
  field: ExtractedField;
  isHighlighted?: boolean;
  onFocusField?: (key: FieldKey) => void;
  onChange: (key: FieldKey, value: string) => void;
  onToggleSelect: (key: FieldKey, selected: boolean) => void;
  onResetField: (key: FieldKey) => void;
  onCopyField: (field: ExtractedField) => Promise<boolean>;
}

const CONFIDENCE_META: Record<
  ConfidenceLevel,
  { label: string; textClass: string; icon: typeof CheckCircle2 }
> = {
  high: {
    label: 'উচ্চ (High)',
    textClass: 'text-emerald-700',
    icon: CheckCircle2,
  },
  medium: {
    label: 'মাঝারি (Medium)',
    textClass: 'text-amber-700',
    icon: AlertCircle,
  },
  low: {
    label: 'নিম্ন (Low)',
    textClass: 'text-rose-700',
    icon: AlertCircle,
  },
  not_found: {
    label: 'পাওয়া যায়নি',
    textClass: 'text-slate-500',
    icon: HelpCircle,
  },
};

export function FieldInput({
  field,
  isHighlighted = false,
  onFocusField,
  onChange,
  onToggleSelect,
  onResetField,
  onCopyField,
}: FieldInputProps) {
  const [copied, setCopied] = useState(false);
  const meta = CONFIDENCE_META[field.confidence];
  const StatusIcon = meta.icon;
  const isMono = field.key === 'idNumber' || field.key === 'dob';
  const inputId = `field-input-${field.key}`;

  const handleCopy = async () => {
    const ok = await onCopyField(field);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      onMouseEnter={() => onFocusField?.(field.key)}
      className={`p-3 rounded-lg border transition-colors ${
        isHighlighted
          ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/30'
          : field.needsReview && field.value
          ? 'border-amber-300 bg-amber-50/35'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="checkbox"
            checked={field.selected}
            aria-label={`${field.labelBn} কপির জন্য নির্বাচন করুন`}
            onChange={(e) => onToggleSelect(field.key, e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
          />
          <label htmlFor={inputId} className="text-xs font-semibold text-slate-900 truncate">
            {field.labelBn}
            {field.labelEn !== field.labelBn && (
              <span className="font-normal text-slate-500"> · {field.labelEn}</span>
            )}
          </label>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {field.isTransliteration && (
            <span className="text-amber-800 font-medium">অনুবাদ প্রস্তাবনা (যাচাইকৃত নয়)</span>
          )}
          {field.isTransliteration && <span aria-hidden="true" className="text-slate-300">·</span>}
          <span className={`inline-flex items-center gap-1 font-medium ${meta.textClass}`}>
            <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {meta.label}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          id={inputId}
          type="text"
          value={field.value}
          placeholder="পাওয়া যায়নি — প্রয়োজনে হাতে লিখুন"
          onFocus={() => onFocusField?.(field.key)}
          onChange={(e) => onChange(field.key, e.target.value)}
          className={`flex-1 min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none ${
            isMono ? 'font-mono tabular-nums' : ''
          }`}
        />

        {field.isEdited && (
          <button
            type="button"
            onClick={() => onResetField(field.key)}
            aria-label={`${field.labelBn} রিসেট করুন`}
            title="মূল OCR মানে ফিরে যান"
            className="p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          disabled={!field.value.trim()}
          onClick={() => void handleCopy()}
          aria-label={`${field.labelBn} কপি করুন`}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            copied
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800'
          }`}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              কপি হয়েছে
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              কপি
            </>
          )}
        </button>
      </div>

      {field.needsReview && field.reviewReason && (
        <p className="mt-1.5 text-xs text-amber-800">{field.reviewReason}</p>
      )}
    </div>
  );
}
