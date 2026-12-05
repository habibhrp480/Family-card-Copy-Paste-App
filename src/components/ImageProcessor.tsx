import { Crop, SlidersHorizontal, Sparkles } from 'lucide-react';
import { ImageDiagnostics, ProcessingSettings } from '../types/document';

interface ImageProcessorProps {
  settings: ProcessingSettings;
  diagnostics: ImageDiagnostics | null;
  isProcessing: boolean;
  onUpdateSettings: (partial: Partial<ProcessingSettings>) => void;
  onAutoCrop: () => void;
  onResetProcessing: () => void;
}

export function ImageProcessor({
  settings,
  diagnostics,
  isProcessing,
  onUpdateSettings,
  onAutoCrop,
  onResetProcessing,
}: ImageProcessorProps) {
  return (
    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-slate-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">ইমেজ প্রসেসিং ও মান উন্নয়ন</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onAutoCrop}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Crop className="w-3.5 h-3.5" aria-hidden="true" />
            অটো ক্রপ
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onUpdateSettings({
                autoEnhance: !settings.autoEnhance,
                reduceShadows: true,
                contrast: !settings.autoEnhance ? 18 : 0,
                sharpness: !settings.autoEnhance ? 35 : 10,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
              settings.autoEnhance
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            অটো এনহ্যান্স {settings.autoEnhance ? '(চালু)' : ''}
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onResetProcessing}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            ডিফল্ট
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <label className="space-y-1.5">
          <div className="flex justify-between text-slate-700">
            <span>উজ্জ্বলতা (Brightness)</span>
            <span className="font-mono tabular-nums">{settings.brightness}</span>
          </div>
          <input
            type="range"
            min={-40}
            max={40}
            value={settings.brightness}
            onChange={(e) => onUpdateSettings({ brightness: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between text-slate-700">
            <span>কনট্রাস্ট (Contrast)</span>
            <span className="font-mono tabular-nums">{settings.contrast}</span>
          </div>
          <input
            type="range"
            min={-20}
            max={60}
            value={settings.contrast}
            onChange={(e) => onUpdateSettings({ contrast: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between text-slate-700">
            <span>শার্পনেস (Sharpness)</span>
            <span className="font-mono tabular-nums">{settings.sharpness}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.sharpness}
            onChange={(e) => onUpdateSettings({ sharpness: Number(e.target.value) })}
            className="w-full accent-blue-700"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600">
        <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
          <input
            type="checkbox"
            checked={settings.reduceShadows}
            onChange={(e) => onUpdateSettings({ reduceShadows: e.target.checked })}
            className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          ছায়া কমানো (Shadow Reduction)
        </label>

        {diagnostics && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>সীমানা শনাক্ত: {diagnostics.documentDetected ? 'পাওয়া গেছে' : 'স্বয়ংক্রিয়ভাবে পাওয়া যায়নি'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">গড় আলো: {diagnostics.meanBrightness}/255</span>
          </div>
        )}
      </div>
    </div>
  );
}
