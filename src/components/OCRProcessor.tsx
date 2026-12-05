import { useState } from 'react';
import { ChevronDown, ChevronUp, Cpu, Loader2, RefreshCw, ScanText, Sparkles, Zap } from 'lucide-react';
import { ExtractionEngine, OCRProgressState } from '../types/document';

interface OCRProcessorProps {
  engine: ExtractionEngine;
  onEngineChange: (engine: ExtractionEngine) => void;
  hasImages: boolean;
  hasResult: boolean;
  isRunning: boolean;
  progressState: OCRProgressState;
  rawText: string;
  overallConfidence: number | null;
  onRunOCR: () => void;
}

export function OCRProcessor({
  engine,
  onEngineChange,
  hasImages,
  hasResult,
  isRunning,
  progressState,
  rawText,
  overallConfidence,
  onRunOCR,
}: OCRProcessorProps) {
  const [showRawText, setShowRawText] = useState(false);

  return (
    <div className="space-y-3.5">
      {/* Engine Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-slate-900">৩. তথ্য এক্সট্র্যাকশন ইঞ্জিন</h3>
          <p className="text-xs text-slate-600">
            ছবি আপলোডের সাথে সাথেই দ্রুত স্ক্যান মোডে তথ্য আলাদা হয়ে যাবে
          </p>
        </div>

        <button
          type="button"
          disabled={!hasImages || isRunning}
          onClick={onRunOCR}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              বিশ্লেষণ চলছে...
            </>
          ) : hasResult ? (
            <>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              পুনরায় স্ক্যান করুন
            </>
          ) : (
            <>
              <ScanText className="w-4 h-4" aria-hidden="true" />
              তথ্য স্ক্যান করুন
            </>
          )}
        </button>
      </div>

      {/* Mode toggle: Fast Scan (Flash-Lite) vs Google Lens AI Vision vs Offline Tesseract */}
      <div
        role="radiogroup"
        aria-label="স্ক্যানিং ইঞ্জিন নির্বাচন"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-slate-100 border border-slate-200 rounded-lg"
      >
        <button
          type="button"
          role="radio"
          aria-checked={engine === 'fast_scan'}
          disabled={isRunning}
          onClick={() => onEngineChange('fast_scan')}
          className={`flex items-center gap-2 px-3 py-2 rounded-md text-left text-xs transition-colors cursor-pointer disabled:opacity-60 ${
            engine === 'fast_scan'
              ? 'bg-white text-slate-950 font-semibold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Zap className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="truncate">দ্রুত স্ক্যান (Fast)</div>
            <div className="text-[11px] font-normal text-slate-500 truncate">
              Flash-Lite · তাৎক্ষণিক ৮টি তথ্য
            </div>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={engine === 'gemini_lens'}
          disabled={isRunning}
          onClick={() => onEngineChange('gemini_lens')}
          className={`flex items-center gap-2 px-3 py-2 rounded-md text-left text-xs transition-colors cursor-pointer disabled:opacity-60 ${
            engine === 'gemini_lens'
              ? 'bg-white text-slate-950 font-semibold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="truncate">AI Vision (Lens)</div>
            <div className="text-[11px] font-normal text-slate-500 truncate">
              ছবিতে হাইলাইট ও Raw Text
            </div>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={engine === 'local_ocr'}
          disabled={isRunning}
          onClick={() => onEngineChange('local_ocr')}
          className={`flex items-center gap-2 px-3 py-2 rounded-md text-left text-xs transition-colors cursor-pointer disabled:opacity-60 ${
            engine === 'local_ocr'
              ? 'bg-white text-slate-950 font-semibold shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Cpu className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="truncate">লোকাল OCR</div>
            <div className="text-[11px] font-normal text-slate-500 truncate">
              অফলাইন ব্রাউজার প্রসেসিং
            </div>
          </div>
        </button>
      </div>

      {/* Progress Bar */}
      {(isRunning || progressState.phase === 'completed') && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-800">{progressState.statusTextBn}</span>
            <span className="font-mono tabular-nums text-slate-600">
              {progressState.progress}%
              {overallConfidence !== null && progressState.phase === 'completed'
                ? ` · মান ${overallConfidence}%`
                : ''}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                progressState.phase === 'completed' ? 'bg-emerald-600' : 'bg-blue-700'
              }`}
              style={{ width: `${Math.max(4, progressState.progress)}%` }}
            />
          </div>
        </div>
      )}

      {/* Expandable Raw OCR Diagnostic Text */}
      {rawText && (
        <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <button
            type="button"
            aria-expanded={showRawText}
            onClick={() => setShowRawText((prev) => !prev)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span>ডকুমেন্ট থেকে পড়া সম্পূর্ণ টেক্সট দেখুন (Raw Text)</span>
            {showRawText ? (
              <ChevronUp className="w-4 h-4 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
            )}
          </button>

          {showRawText && (
            <div className="border-t border-slate-200 bg-slate-50 p-3">
              <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap break-words max-h-56 overflow-y-auto leading-relaxed">
                {rawText}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
