import { ShieldCheck, Trash2 } from 'lucide-react';

interface PrivacyNoticeProps {
  hasAnyData: boolean;
  onClearAll: () => void;
}

export function PrivacyNotice({ hasAnyData, onClearAll }: PrivacyNoticeProps) {
  return (
    <section
      id="privacy"
      aria-label="গোপনীয়তা ও ডেটা সুরক্ষা"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold">গোপনীয়তা ও শূন্য-সংরক্ষণ নীতি (Zero-Storage Policy)</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            আপনার আপলোড করা জাতীয় পরিচয়পত্র বা জন্ম নিবন্ধন সনদের কোনো ছবি, টেক্সট বা ব্যক্তিগত তথ্য ডাটাবেজ, সার্ভার ডিস্ক,{' '}
            <span className="font-mono text-slate-800">localStorage</span> বা{' '}
            <span className="font-mono text-slate-800">IndexedDB</span>-তে সংরক্ষণ করা হয় না। কোনো স্ক্যান ইতিহাস রাখা হয় না।
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            <strong>AI Vision (Google Lens মোড):</strong> সর্বোচ্চ নির্ভুলতার জন্য ছবি কেবল তাৎক্ষণিক তথ্য বিশ্লেষণের উদ্দেশ্যে এনক্রিপ্টেড সার্ভার রুট হয়ে Gemini Vision API-তে পাঠানো হয় এবং কোনো ছবি সংরক্ষিত থাকে না। সম্পূর্ণ অফলাইন ব্রাউজার প্রসেসিং চাইলে যেকোনো সময় <strong>লোকাল OCR (Tesseract.js)</strong> মোড বেছে নিতে পারেন।
          </p>
        </div>

        <div className="shrink-0">
          <button
            type="button"
            disabled={!hasAnyData}
            onClick={onClearAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            সব মুছে ফেলুন (Clear All)
          </button>
        </div>
      </div>
    </section>
  );
}
