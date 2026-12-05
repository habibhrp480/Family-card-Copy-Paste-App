import { Check, CheckSquare, Copy, RotateCcw, Square } from 'lucide-react';

interface CopyControlsProps {
  totalWithValues: number;
  selectedWithValues: number;
  allSelected: boolean;
  hasEdits: boolean;
  copiedNotice: string | null;
  onCopyAll: () => void;
  onCopySelected: () => void;
  onToggleSelectAll: () => void;
  onResetAllEdits: () => void;
}

export function CopyControls({
  totalWithValues,
  selectedWithValues,
  allSelected,
  hasEdits,
  copiedNotice,
  onCopyAll,
  onCopySelected,
  onToggleSelectAll,
  onResetAllEdits,
}: CopyControlsProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={totalWithValues === 0}
            onClick={onCopyAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            সব কপি করুন (Copy All · {totalWithValues})
          </button>

          <button
            type="button"
            disabled={selectedWithValues === 0}
            onClick={onCopySelected}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 border border-slate-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            নির্বাচিত কপি করুন ({selectedWithValues})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleSelectAll}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors whitespace-nowrap cursor-pointer"
          >
            {allSelected ? (
              <CheckSquare className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
            ) : (
              <Square className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            )}
            {allSelected ? 'সব নির্বাচন বাদ দিন' : 'সব নির্বাচন করুন'}
          </button>

          {hasEdits && (
            <button
              type="button"
              onClick={onResetAllEdits}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              সম্পাদনা রিসেট
            </button>
          )}
        </div>
      </div>

      {copiedNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-900"
        >
          <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{copiedNotice}</span>
        </div>
      )}
    </div>
  );
}
