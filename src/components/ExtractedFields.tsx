import { FileSearch } from 'lucide-react';
import {
  DocumentType,
  ExtractedField,
  ExtractionResult,
  FIELD_ORDER,
  FieldKey,
} from '../types/document';
import { BirthCertificateExtractor } from './BirthCertificateExtractor';
import { CopyControls } from './CopyControls';
import { FieldInput } from './FieldInput';
import { NIDExtractor } from './NIDExtractor';

interface ExtractedFieldsProps {
  documentType: DocumentType;
  result: ExtractionResult | null;
  isScanning: boolean;
  copiedNotice: string | null;
  activeFieldKey?: FieldKey | null;
  onFocusField?: (key: FieldKey) => void;
  onFieldChange: (key: FieldKey, value: string) => void;
  onToggleFieldSelect: (key: FieldKey, selected: boolean) => void;
  onResetField: (key: FieldKey) => void;
  onCopyField: (field: ExtractedField) => Promise<boolean>;
  onCopyAll: () => void;
  onCopySelected: () => void;
  onToggleSelectAll: () => void;
  onResetAllEdits: () => void;
}

export function ExtractedFields({
  documentType,
  result,
  isScanning,
  copiedNotice,
  activeFieldKey,
  onFocusField,
  onFieldChange,
  onToggleFieldSelect,
  onResetField,
  onCopyField,
  onCopyAll,
  onCopySelected,
  onToggleSelectAll,
  onResetAllEdits,
}: ExtractedFieldsProps) {
  const fieldsList = result ? FIELD_ORDER.map((k) => result.fields[k]) : [];
  const totalWithValues = fieldsList.filter((f) => f.value.trim().length > 0).length;
  const selectedWithValues = fieldsList.filter(
    (f) => f.selected && f.value.trim().length > 0
  ).length;
  const allSelected = fieldsList.length > 0 && fieldsList.every((f) => f.selected);
  const hasEdits = fieldsList.some((f) => Boolean(f.isEdited));

  return (
    <section aria-label="সংগৃহীত তথ্য ও কপি" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            ৪. সংগৃহীত তথ্য ও সম্পাদনা (Extracted Information)
          </h2>
          <p className="text-xs text-slate-600">
            কপি করার আগে যেকোনো ঘর সম্পাদনা করতে পারবেন এবং হলুদ চিহ্নিত তথ্যগুলো যাচাই করে নিন
          </p>
        </div>
      </div>

      {documentType === 'nid' ? (
        <NIDExtractor result={result} />
      ) : (
        <BirthCertificateExtractor result={result} />
      )}

      {isScanning ? (
        <div className="space-y-3" aria-busy="true" aria-label="তথ্য সংগ্রহ চলছে">
          {FIELD_ORDER.map((key) => (
            <div
              key={key}
              className="h-20 rounded-lg border border-slate-200 bg-slate-100/70 animate-pulse"
            />
          ))}
        </div>
      ) : !result ? (
        <div className="p-8 rounded-xl border border-slate-200 bg-white text-center space-y-2.5">
          <div className="w-11 h-11 mx-auto rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            <FileSearch className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">এখনো কোনো ডকুমেন্ট স্ক্যান করা হয়নি</h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            বাম পাশ থেকে {documentType === 'nid' ? 'NID কার্ডের' : 'জন্ম নিবন্ধন সনদের'} ছবি আপলোড করলেই স্বয়ংক্রিয়ভাবে এখানে ৮টি নির্ধারিত ক্ষেত্র আলাদাভাবে পূর্ণ হবে।
          </p>
        </div>
      ) : (
        <>
          {result.warnings.length > 0 && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-950 space-y-1"
            >
              {result.warnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          )}

          <CopyControls
            totalWithValues={totalWithValues}
            selectedWithValues={selectedWithValues}
            allSelected={allSelected}
            hasEdits={hasEdits}
            copiedNotice={copiedNotice}
            onCopyAll={onCopyAll}
            onCopySelected={onCopySelected}
            onToggleSelectAll={onToggleSelectAll}
            onResetAllEdits={onResetAllEdits}
          />

          <div className="space-y-2.5">
            {fieldsList.map((field) => (
              <FieldInput
                key={field.key}
                field={field}
                isHighlighted={activeFieldKey === field.key}
                onFocusField={onFocusField}
                onChange={onFieldChange}
                onToggleSelect={onToggleFieldSelect}
                onResetField={onResetField}
                onCopyField={onCopyField}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
