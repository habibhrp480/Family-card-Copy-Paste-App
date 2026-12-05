import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, Upload } from 'lucide-react';
import { AppError, DocumentSide, DocumentType } from '../types/document';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

interface ImageUploaderProps {
  documentType: DocumentType;
  activeSide: DocumentSide;
  onSideChange: (side: DocumentSide) => void;
  hasFront: boolean;
  hasBack: boolean;
  onFileSelected: (file: File, side: DocumentSide) => void;
  onOpenCamera: () => void;
  onError: (err: AppError) => void;
  compact?: boolean;
}

export function validateImageFile(file: File): AppError | null {
  const mime = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

  if (!ALLOWED_TYPES.includes(mime) && !validExt) {
    return {
      code: 'INVALID_FILE_TYPE',
      titleBn: 'অসমর্থিত ফাইল ফরম্যাট',
      messageBn: 'শুধুমাত্র JPG, JPEG, PNG অথবা WEBP ছবি আপলোড করা যাবে।',
      recoveryBn: 'দয়া করে আপনার ডকুমেন্টের একটি বৈধ ছবি নির্বাচন করুন।',
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      code: 'FILE_TOO_LARGE',
      titleBn: 'ফাইলের আকার অনেক বড়',
      messageBn: `ছবির আকার ১৫ মেগাবাইটের কম হতে হবে (বর্তমান আকার ${(file.size / (1024 * 1024)).toFixed(1)} MB)।`,
      recoveryBn: 'ছবিটি সামান্য রিসাইজ বা কম্প্রেস করে আবার আপলোড করুন।',
    };
  }

  return null;
}

export function ImageUploader({
  documentType,
  activeSide,
  onSideChange,
  hasFront,
  hasBack,
  onFileSelected,
  onOpenCamera,
  onError,
  compact = false,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const validationErr = validateImageFile(file);
    if (validationErr) {
      onError(validationErr);
      return;
    }
    onFileSelected(file, activeSide);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-3">
      {documentType === 'nid' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <span className="text-xs font-medium text-slate-600">NID কার্ডের অংশ নির্বাচন:</span>
          <div className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-lg" role="group" aria-label="NID অংশ">
            <button
              type="button"
              onClick={() => onSideChange('front')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeSide === 'front'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সামনের দিক (Front) {hasFront ? '✓' : ''}
            </button>
            <button
              type="button"
              onClick={() => onSideChange('back')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeSide === 'back'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              পেছনের দিক (Back · ঐচ্ছিক) {hasBack ? '✓' : ''}
            </button>
          </div>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed transition-colors ${
          isDragging
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
        } ${compact ? 'p-4' : 'p-6 sm:p-8'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          aria-label="ডকুমেন্টের ছবি আপলোড করুন"
          className="sr-only"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {compact ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-700">
              {documentType === 'nid'
                ? activeSide === 'front'
                  ? 'সামনের দিকের ছবি লোড করা আছে · পরিবর্তন করতে পারেন'
                  : 'পেছনের দিকের ছবি লোড করা আছে · পরিবর্তন করতে পারেন'
                : 'জন্ম নিবন্ধন সনদের ছবি লোড করা আছে'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                ছবি পরিবর্তন করুন
              </button>
              <button
                type="button"
                onClick={onOpenCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                ক্যামেরা
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <ImagePlus className="w-5 h-5" aria-hidden="true" />
            </div>

            <div className="space-y-1 max-w-md">
              <p className="text-sm font-semibold text-slate-900">
                {documentType === 'nid'
                  ? activeSide === 'front'
                    ? 'NID কার্ডের সামনের দিকের ছবি আপলোড করুন'
                    : 'NID কার্ডের পেছনের দিকের ছবি আপলোড করুন (ঐচ্ছিক)'
                  : 'জন্ম নিবন্ধন সনদের ছবি আপলোড করুন'}
              </p>
              <p className="text-xs text-slate-600">
                ছবি এখানে টেনে আনুন (Drag &amp; Drop) অথবা ডিভাইস/ক্যামেরা থেকে নির্বাচন করুন · JPG, PNG, WEBP (সর্বোচ্চ ১৫ MB)
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                ছবি নির্বাচন করুন
              </button>

              <button
                type="button"
                onClick={onOpenCamera}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                ক্যামেরা দিয়ে তুলুন
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
