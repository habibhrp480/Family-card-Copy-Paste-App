import { Info } from 'lucide-react';
import { ExtractionResult, FIELD_ORDER } from '../types/document';

interface BirthCertificateExtractorProps {
  result: ExtractionResult | null;
}

export function BirthCertificateExtractor({ result }: BirthCertificateExtractorProps) {
  const foundCount = result
    ? FIELD_ORDER.filter((k) => result.fields[k].confidence !== 'not_found').length
    : 0;
  const reviewCount = result
    ? FIELD_ORDER.filter((k) => result.fields[k].needsReview).length
    : 0;

  return (
    <div className="p-3.5 rounded-lg bg-slate-50 text-xs text-slate-700 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
          <Info className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          জন্ম নিবন্ধন সনদ এক্সট্র্যাকশন নিয়মাবলি
        </div>
        {result && (
          <div className="flex items-center gap-2 text-slate-600 tabular-nums">
            <span>শনাক্তকৃত ক্ষেত্র: {foundCount}/8</span>
            {reviewCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-800 font-medium">যাচাই প্রয়োজন: {reviewCount}</span>
              </>
            )}
          </div>
        )}
      </div>
      <p className="text-slate-600 leading-relaxed">
        ১৭-অঙ্কের জন্ম নিবন্ধন নম্বরসহ পূর্বের অন্যান্য দৈর্ঘ্যের নম্বরও ইংরেজি অঙ্কে গ্রহণ করা হয়। সনদে ইংরেজি নাম থাকলে তা হুবহু রাখা হয়; না থাকলে বাংলা নাম থেকে অ-যাচাইকৃত প্রতিবর্ণীকরণ প্রস্তাব করা হয়।
      </p>
    </div>
  );
}
