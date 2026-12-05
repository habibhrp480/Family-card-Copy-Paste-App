import React, { useState } from 'react';
import {
  AlertTriangle,
  Crop,
  Eye,
  RotateCcw,
  RotateCw,
  ScanEye,
  Trash2,
} from 'lucide-react';
import {
  CropRect,
  DocumentImageSlot,
  ExtractedField,
  FIELD_ORDER,
  FieldKey,
} from '../types/document';

interface ImagePreviewProps {
  slot: DocumentImageSlot;
  showOriginal: boolean;
  onToggleOriginal: (showOriginal: boolean) => void;
  manualCropMode: boolean;
  onToggleManualCrop: () => void;
  draftCrop: CropRect;
  onDraftCropChange: (crop: CropRect) => void;
  onApplyManualCrop: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onResetImage: () => void;
  onRemoveImage: () => void;
  extractedFields?: Record<FieldKey, ExtractedField> | null;
  activeFieldKey?: FieldKey | null;
  onSelectLensField?: (key: FieldKey) => void;
}

export function ImagePreview({
  slot,
  showOriginal,
  onToggleOriginal,
  manualCropMode,
  onToggleManualCrop,
  draftCrop,
  onDraftCropChange,
  onApplyManualCrop,
  onRotateLeft,
  onRotateRight,
  onResetImage,
  onRemoveImage,
  extractedFields,
  activeFieldKey,
  onSelectLensField,
}: ImagePreviewProps) {
  const [draggingEdge, setDraggingEdge] = useState<'move' | 'tl' | 'br' | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number; rect: CropRect } | null>(null);
  const [showLensOverlay, setShowLensOverlay] = useState(true);

  const previewSrc =
    showOriginal || manualCropMode || !slot.processedDataUrl
      ? slot.objectUrl
      : slot.processedDataUrl;

  const diag = slot.diagnostics;

  const lensBoxes =
    !manualCropMode && !showOriginal && showLensOverlay && extractedFields
      ? FIELD_ORDER.map((key) => extractedFields[key]).filter(
          (f) => f && f.bbox && f.value && (f.side ?? 'front') === slot.side
        )
      : [];

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: 'move' | 'tl' | 'br'
  ) => {
    if (!manualCropMode) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingEdge(mode);
    setDragStart({ x: e.clientX, y: e.clientY, rect: draftCrop });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!manualCropMode || !draggingEdge || !dragStart) return;
    const container = e.currentTarget.closest('[data-crop-stage]') as HTMLElement | null;
    if (!container) return;
    const bounds = container.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const dx = (e.clientX - dragStart.x) / bounds.width;
    const dy = (e.clientY - dragStart.y) / bounds.height;
    const r = dragStart.rect;

    if (draggingEdge === 'move') {
      const nx = Math.min(Math.max(0, r.x + dx), 1 - r.width);
      const ny = Math.min(Math.max(0, r.y + dy), 1 - r.height);
      onDraftCropChange({ ...r, x: nx, y: ny });
    } else if (draggingEdge === 'tl') {
      const maxRight = r.x + r.width - 0.15;
      const maxBottom = r.y + r.height - 0.15;
      const nx = Math.min(Math.max(0, r.x + dx), maxRight);
      const ny = Math.min(Math.max(0, r.y + dy), maxBottom);
      onDraftCropChange({
        x: nx,
        y: ny,
        width: r.x + r.width - nx,
        height: r.y + r.height - ny,
      });
    } else if (draggingEdge === 'br') {
      const nw = Math.min(Math.max(0.15, r.width + dx), 1 - r.x);
      const nh = Math.min(Math.max(0.15, r.height + dy), 1 - r.y);
      onDraftCropChange({ ...r, width: nw, height: nh });
    }
  };

  const handlePointerUp = () => {
    setDraggingEdge(null);
    setDragStart(null);
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
          <span className="font-medium text-slate-800 truncate max-w-[180px]">{slot.fileName}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums whitespace-nowrap">
            {slot.naturalWidth}×{slot.naturalHeight}px
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums whitespace-nowrap">
            {(slot.fileSize / 1024).toFixed(0)} KB
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {extractedFields && FIELD_ORDER.some((k) => Boolean(extractedFields[k]?.bbox)) && (
            <button
              type="button"
              onClick={() => setShowLensOverlay((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
                showLensOverlay
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <ScanEye className="w-3.5 h-3.5" aria-hidden="true" />
              Lens হাইলাইট
            </button>
          )}
          <button
            type="button"
            onClick={onRotateLeft}
            aria-label="বামে ৯০ ডিগ্রি ঘোরান"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            বামে ঘোরান
          </button>
          <button
            type="button"
            onClick={onRotateRight}
            aria-label="ডানে ৯০ ডিগ্রি ঘোরান"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            ডানে ঘোরান
          </button>
          <button
            type="button"
            onClick={onToggleManualCrop}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
              manualCropMode
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Crop className="w-3.5 h-3.5" aria-hidden="true" />
            ম্যানুয়াল ক্রপ
          </button>
          <button
            type="button"
            onClick={() => onToggleOriginal(!showOriginal)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
              showOriginal
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            {showOriginal ? 'প্রসেসড ছবি' : 'আসল ছবি'}
          </button>
          <button
            type="button"
            onClick={onResetImage}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
          >
            রিসেট
          </button>
          <button
            type="button"
            onClick={onRemoveImage}
            aria-label="ছবি সরান"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-xs font-medium text-rose-700 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            সরান
          </button>
        </div>
      </div>

      {/* Image Canvas Preview */}
      <div className="relative rounded-xl border border-slate-200 bg-slate-900/5 overflow-hidden flex items-center justify-center min-h-[240px] max-h-[420px]">
        <div
          data-crop-stage
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="relative inline-block max-w-full max-h-[400px] select-none"
        >
          <img
            src={previewSrc}
            alt="আপলোডকৃত ডকুমেন্টের প্রিভিউ"
            referrerPolicy="no-referrer"
            className="block max-w-full max-h-[400px] object-contain"
          />

          {/* Google Lens-style interactive text boxes */}
          {lensBoxes.map((field) => {
            if (!field.bbox) return null;
            const { ymin, xmin, ymax, xmax } = field.bbox;
            const isActive = activeFieldKey === field.key;
            return (
              <button
                key={field.key}
                type="button"
                title={`${field.labelBn}: ${field.value}`}
                aria-label={`ছবিতে শনাক্তকৃত ${field.labelBn}: ${field.value}`}
                onClick={() => onSelectLensField?.(field.key)}
                style={{
                  top: `${ymin / 10}%`,
                  left: `${xmin / 10}%`,
                  height: `${Math.max(2, (ymax - ymin) / 10)}%`,
                  width: `${Math.max(2, (xmax - xmin) / 10)}%`,
                }}
                className={`absolute rounded-xs border transition-colors cursor-pointer ${
                  isActive
                    ? 'border-blue-600 bg-blue-500/25 ring-2 ring-blue-600/40'
                    : 'border-blue-500/75 bg-blue-400/12 hover:bg-blue-500/22'
                }`}
              />
            );
          })}

          {manualCropMode && (
            <div
              onPointerDown={(e) => handlePointerDown(e, 'move')}
              style={{
                left: `${draftCrop.x * 100}%`,
                top: `${draftCrop.y * 100}%`,
                width: `${draftCrop.width * 100}%`,
                height: `${draftCrop.height * 100}%`,
              }}
              className="absolute border-2 border-blue-600 bg-blue-500/15 cursor-move"
            >
              <div
                onPointerDown={(e) => handlePointerDown(e, 'tl')}
                title="উপরের বাম কোণা টানুন"
                className="absolute -left-2 -top-2 w-4 h-4 bg-blue-700 border-2 border-white rounded-sm cursor-nwse-resize"
              />
              <div
                onPointerDown={(e) => handlePointerDown(e, 'br')}
                title="নিচের ডান কোণা টানুন"
                className="absolute -right-2 -bottom-2 w-4 h-4 bg-blue-700 border-2 border-white rounded-sm cursor-nwse-resize"
              />
            </div>
          )}
        </div>
      </div>

      {/* Manual Crop Adjustment Controls */}
      {manualCropMode && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-blue-950">
              বক্সটি টেনে বা নিচের স্লাইডার দিয়ে ডকুমেন্টের সীমানা ঠিক করুন:
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleManualCrop}
                className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={onApplyManualCrop}
                className="px-3 py-1.5 rounded-md bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 cursor-pointer"
              >
                ক্রপ প্রয়োগ করুন
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="block text-slate-700">বাম ({Math.round(draftCrop.x * 100)}%)</span>
              <input
                type="range"
                min={0}
                max={60}
                value={Math.round(draftCrop.x * 100)}
                onChange={(e) => {
                  const nx = Number(e.target.value) / 100;
                  onDraftCropChange({
                    ...draftCrop,
                    x: nx,
                    width: Math.min(draftCrop.width, 1 - nx),
                  });
                }}
                className="w-full accent-blue-700"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-slate-700">উপর ({Math.round(draftCrop.y * 100)}%)</span>
              <input
                type="range"
                min={0}
                max={60}
                value={Math.round(draftCrop.y * 100)}
                onChange={(e) => {
                  const ny = Number(e.target.value) / 100;
                  onDraftCropChange({
                    ...draftCrop,
                    y: ny,
                    height: Math.min(draftCrop.height, 1 - ny),
                  });
                }}
                className="w-full accent-blue-700"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-slate-700">প্রস্থ ({Math.round(draftCrop.width * 100)}%)</span>
              <input
                type="range"
                min={20}
                max={100}
                value={Math.round(draftCrop.width * 100)}
                onChange={(e) => {
                  const nw = Math.min(Number(e.target.value) / 100, 1 - draftCrop.x);
                  onDraftCropChange({ ...draftCrop, width: Math.max(0.15, nw) });
                }}
                className="w-full accent-blue-700"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-slate-700">উচ্চতা ({Math.round(draftCrop.height * 100)}%)</span>
              <input
                type="range"
                min={20}
                max={100}
                value={Math.round(draftCrop.height * 100)}
                onChange={(e) => {
                  const nh = Math.min(Number(e.target.value) / 100, 1 - draftCrop.y);
                  onDraftCropChange({ ...draftCrop, height: Math.max(0.15, nh) });
                }}
                className="w-full accent-blue-700"
              />
            </label>
          </div>
        </div>
      )}

      {/* Diagnostics Warnings */}
      {diag && (diag.isBlurry || diag.hasGlare || diag.isLowLight || diag.skewAngle === 90) && (
        <div
          role="status"
          className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            ছবির মান সংক্রান্ত সতর্কতা
          </div>
          <ul className="list-disc list-inside space-y-0.5 text-amber-900">
            {diag.isBlurry && (
              <li>
                ছবিটি কিছুটা ঝাপসা (Blur score: {diag.blurScore})। স্পষ্ট ও ফোকাসড ছবি দিলে নির্ভুলতা বাড়বে।
              </li>
            )}
            {diag.hasGlare && (
              <li>
                ছবিতে অতিরিক্ত আলোর ঝলক/প্রতিফলন (Glare {(diag.glareRatio * 100).toFixed(1)}%) দেখা যাচ্ছে।
              </li>
            )}
            {diag.isLowLight && (
              <li>ছবিটি তুলনামূলক অন্ধকার। উজ্জ্বলতা বা Contrast বাড়িয়ে আবার স্ক্যান করতে পারেন।</li>
            )}
            {diag.skewAngle === 90 && (
              <li>ডকুমেন্টটি কাত অবস্থায় থাকতে পারে — প্রয়োজনে বামে/ডানে ঘোরান বাটন ব্যবহার করুন।</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
