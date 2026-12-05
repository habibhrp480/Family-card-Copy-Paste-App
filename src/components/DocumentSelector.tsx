import { CreditCard, FileText } from 'lucide-react';
import { DocumentType } from '../types/document';

interface DocumentSelectorProps {
  value: DocumentType;
  onChange: (type: DocumentType) => void;
  disabled?: boolean;
}

export function DocumentSelector({ value, onChange, disabled = false }: DocumentSelectorProps) {
  return (
    <section aria-label="ডকুমেন্টের ধরন নির্বাচন" className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">১. ডকুমেন্টের ধরন নির্বাচন করুন</h2>
          <p className="text-xs text-slate-600">
            সঠিক তথ্য বিন্যাসের জন্য NID কার্ড অথবা জন্ম নিবন্ধন সনদ বেছে নিন
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Document Type"
        className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-slate-100 border border-slate-200 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={value === 'nid'}
          disabled={disabled}
          onClick={() => onChange('nid')}
          className={`flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-lg text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer disabled:opacity-60 ${
            value === 'nid'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-transparent text-slate-700 hover:bg-white/70 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-5 h-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-sm font-semibold whitespace-nowrap">জাতীয় পরিচয়পত্র (NID কার্ড)</div>
            <div
              className={`text-xs truncate ${
                value === 'nid' ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              স্মার্ট ও পুরাতন NID কার্ড
            </div>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={value === 'birth_certificate'}
          disabled={disabled}
          onClick={() => onChange('birth_certificate')}
          className={`flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-lg text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer disabled:opacity-60 ${
            value === 'birth_certificate'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-transparent text-slate-700 hover:bg-white/70 hover:text-slate-900'
          }`}
        >
          <FileText className="w-5 h-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-sm font-semibold whitespace-nowrap">জন্ম নিবন্ধন সনদ</div>
            <div
              className={`text-xs truncate ${
                value === 'birth_certificate' ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              Birth Certificate · বাংলা ও দ্বিভাষিক সনদ
            </div>
          </div>
        </button>
      </div>
    </section>
  );
}
