import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Trash2, X } from 'lucide-react';
import { CameraCapture } from './components/CameraCapture';
import { DocumentSelector } from './components/DocumentSelector';
import { ExtractedFields } from './components/ExtractedFields';
import { ImagePreview } from './components/ImagePreview';
import { ImageProcessor } from './components/ImageProcessor';
import { ImageUploader } from './components/ImageUploader';
import { OCRProcessor } from './components/OCRProcessor';
import { PrivacyNotice } from './components/PrivacyNotice';
import {
  AppError,
  CropRect,
  DocumentImageSlot,
  DocumentSide,
  DocumentType,
  ExtractedField,
  ExtractionEngine,
  ExtractionResult,
  FIELD_ORDER,
  FieldKey,
  OCRProgressState,
  ProcessingSettings,
} from './types/document';
import { runGeminiVisionExtraction } from './utils/aiVisionClient';
import { extractBirthCertificateFields } from './utils/birthCertificateExtractor';
import { copyTextToClipboard, formatFieldsForCopy } from './utils/clipboard';
import {
  DEFAULT_PROCESSING_SETTINGS,
  loadImageElement,
  processImageInCanvas,
} from './utils/imageProcessing';
import { extractNIDFields, OCRLine } from './utils/nidExtractor';
import { runLocalOCR, terminateOCRWorker } from './utils/ocrEngine';

const DEFAULT_CROP: CropRect = { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };

const INITIAL_OCR_PROGRESS: OCRProgressState = {
  phase: 'idle',
  progress: 0,
  statusTextBn: '',
};

export default function App() {
  const [documentType, setDocumentType] = useState<DocumentType>('nid');
  const [engine, setEngine] = useState<ExtractionEngine>('gemini_lens');
  const [activeSide, setActiveSide] = useState<DocumentSide>('front');
  const [slots, setSlots] = useState<Partial<Record<DocumentSide, DocumentImageSlot>>>({});
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [manualCropMode, setManualCropMode] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRect>(DEFAULT_CROP);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OCRProgressState>(INITIAL_OCR_PROGRESS);
  const [extractionResult, setExtractionResult] = useState<ExtractionResult | null>(null);
  const [activeFieldKey, setActiveFieldKey] = useState<FieldKey | null>(null);
  const [appError, setAppError] = useState<AppError | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [clearBanner, setClearBanner] = useState<string | null>(null);

  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  // Cleanup all object URLs and OCR worker on unmount
  useEffect(() => {
    return () => {
      const current = slotsRef.current;
      if (current.front?.objectUrl) URL.revokeObjectURL(current.front.objectUrl);
      if (current.back?.objectUrl) URL.revokeObjectURL(current.back.objectUrl);
      void terminateOCRWorker();
    };
  }, []);

  const currentSlot = slots[activeSide] ?? null;
  const hasAnyImage = Boolean(slots.front || slots.back);
  const hasAnyData = hasAnyImage || extractionResult !== null;
  const isScanning =
    ocrProgress.phase === 'loading_language' ||
    ocrProgress.phase === 'initializing' ||
    ocrProgress.phase === 'recognizing' ||
    ocrProgress.phase === 'extracting';

  const executeExtraction = useCallback(
    async (
      targetSlots: Partial<Record<DocumentSide, DocumentImageSlot>>,
      targetDocType: DocumentType,
      targetEngine: ExtractionEngine
    ) => {
      const sidesToScan: DocumentSide[] =
        targetDocType === 'nid'
          ? (['front', 'back'] as DocumentSide[]).filter((s) => Boolean(targetSlots[s]))
          : (['front'] as DocumentSide[]).filter((s) => Boolean(targetSlots[s]));

      if (sidesToScan.length === 0) return;

      setAppError(null);
      setCopiedNotice(null);

      try {
        if (targetEngine === 'gemini_lens') {
          const imagesToSend = sidesToScan.map((side) => {
            const slot = targetSlots[side]!;
            return {
              side,
              dataUrl: slot.processedDataUrl || slot.objectUrl,
            };
          });

          const extracted = await runGeminiVisionExtraction(
            targetDocType,
            imagesToSend,
            (state) => setOcrProgress(state)
          );

          setExtractionResult(extracted);
          setOcrProgress({
            phase: 'completed',
            progress: 100,
            statusTextBn: 'Google Lens AI Vision তথ্য সংগ্রহ সম্পন্ন হয়েছে',
          });
          return;
        }

        // Local browser Tesseract OCR fallback
        let combinedRaw = '';
        const combinedLines: OCRLine[] = [];
        let totalConf = 0;

        for (const side of sidesToScan) {
          const slot = targetSlots[side];
          if (!slot) continue;
          const sourceUrl = slot.processedDataUrl || slot.objectUrl;
          const ocrRes = await runLocalOCR(sourceUrl, (state) => {
            setOcrProgress({ ...state, activeSide: side });
          });

          if (combinedRaw) combinedRaw += '\n\n';
          combinedRaw += ocrRes.text;
          combinedLines.push(...ocrRes.lines);
          totalConf += ocrRes.confidence;
        }

        setOcrProgress({
          phase: 'extracting',
          progress: 96,
          statusTextBn: 'শনাক্তকৃত লেখা থেকে তথ্য সাজানো হচ্ছে...',
        });

        const extracted =
          targetDocType === 'nid'
            ? extractNIDFields(combinedRaw, combinedLines)
            : extractBirthCertificateFields(combinedRaw, combinedLines);

        extracted.overallConfidence = Math.round(totalConf / sidesToScan.length);

        setExtractionResult(extracted);
        setOcrProgress({
          phase: 'completed',
          progress: 100,
          statusTextBn: 'লোকাল OCR ও তথ্য সংগ্রহ সম্পন্ন হয়েছে',
        });
      } catch (err) {
        const errWithCode = err as Error & { code?: string };
        const code = errWithCode?.code || errWithCode?.message || '';
        setOcrProgress(INITIAL_OCR_PROGRESS);

        if (code === 'OCR_LANGUAGE_FAILED') {
          setAppError({
            code: 'OCR_LANGUAGE_FAILED',
            titleBn: 'OCR ভাষা মডেল লোড করা যায়নি',
            messageBn: 'বাংলা বা ইংরেজি Tesseract ভাষা ডেটা ডাউনলোড করতে সমস্যা হয়েছে।',
            recoveryBn: 'ইন্টারনেট সংযোগ পরীক্ষা করে পুনরায় চেষ্টা করুন অথবা AI Vision মোড ব্যবহার করুন।',
          });
        } else if (targetEngine === 'gemini_lens') {
          setAppError({
            code: 'AI_VISION_FAILED',
            titleBn: 'AI Vision বিশ্লেষণে সমস্যা হয়েছে',
            messageBn:
              err instanceof Error && err.message
                ? err.message
                : 'ছবি থেকে তথ্য সংগ্রহ করা সম্ভব হয়নি।',
            recoveryBn: 'পুনরায় স্ক্যান করুন অথবা নিচ থেকে "লোকাল OCR (Tesseract.js)" মোডে সুইচ করুন।',
          });
        } else {
          setAppError({
            code: 'OCR_FAILED',
            titleBn: 'OCR প্রক্রিয়ায় ত্রুটি হয়েছে',
            messageBn: 'ছবি থেকে টেক্সট পড়া সম্ভব হয়নি।',
            recoveryBn: 'ছবিটি সোজা ও ক্রপ করে অথবা "AI Vision (Google Lens মোড)" ব্যবহার করুন।',
          });
        }
      }
    },
    []
  );

  const reprocessSlot = useCallback(
    async (side: DocumentSide, objectUrl: string, nextSettings: ProcessingSettings) => {
      setIsProcessingImage(true);
      try {
        const processed = await processImageInCanvas(objectUrl, nextSettings);
        setSlots((prev) => {
          const existing = prev[side];
          if (!existing || existing.objectUrl !== objectUrl) return prev;
          return {
            ...prev,
            [side]: {
              ...existing,
              settings: nextSettings,
              processedDataUrl: processed.processedDataUrl,
              diagnostics: processed.diagnostics,
            },
          };
        });
      } catch {
        setAppError({
          code: 'IMAGE_LOAD_FAILED',
          titleBn: 'ছবি প্রক্রিয়াকরণ ব্যর্থ হয়েছে',
          messageBn: 'আপলোড করা ছবিটি পড়া বা প্রসেস করা সম্ভব হয়নি।',
          recoveryBn: 'দয়া করে অন্য একটি বৈধ JPG বা PNG ছবি দিয়ে চেষ্টা করুন।',
        });
      } finally {
        setIsProcessingImage(false);
      }
    },
    []
  );

  const handleFileSelected = useCallback(
    async (file: File, side: DocumentSide) => {
      setAppError(null);
      setClearBanner(null);
      setManualCropMode(false);
      setShowOriginal(false);
      setActiveFieldKey(null);

      const objectUrl = URL.createObjectURL(file);

      try {
        const img = await loadImageElement(objectUrl);
        const initialSettings: ProcessingSettings = { ...DEFAULT_PROCESSING_SETTINGS };

        const oldSlot = slotsRef.current[side];
        if (oldSlot?.objectUrl) {
          URL.revokeObjectURL(oldSlot.objectUrl);
        }

        setIsProcessingImage(true);
        const firstPass = await processImageInCanvas(objectUrl, initialSettings);

        let finalSettings = initialSettings;
        let finalProcessed = firstPass;

        if (firstPass.diagnostics.skewAngle === 90 || firstPass.diagnostics.suggestedCrop) {
          finalSettings = {
            ...initialSettings,
            rotation: firstPass.diagnostics.skewAngle === 90 ? 90 : 0,
            crop: firstPass.diagnostics.suggestedCrop ?? null,
          };
          finalProcessed = await processImageInCanvas(objectUrl, finalSettings);
        }

        const newSlot: DocumentImageSlot = {
          side,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'image/png',
          objectUrl,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          processedDataUrl: finalProcessed.processedDataUrl,
          settings: finalSettings,
          diagnostics: finalProcessed.diagnostics,
        };

        const nextSlots: Partial<Record<DocumentSide, DocumentImageSlot>> = {
          ...slotsRef.current,
          [side]: newSlot,
        };

        setSlots(nextSlots);
        setDraftCrop(finalSettings.crop ?? DEFAULT_CROP);
        setIsProcessingImage(false);

        // Auto-extract immediately upon upload like Google Lens
        void executeExtraction(nextSlots, documentType, engine);
      } catch {
        URL.revokeObjectURL(objectUrl);
        setIsProcessingImage(false);
        setAppError({
          code: 'IMAGE_LOAD_FAILED',
          titleBn: 'ছবি লোড করা যায়নি',
          messageBn: 'নির্বাচিত ফাইলটি সঠিক ইমেজ হিসেবে খোলা যায়নি।',
          recoveryBn: 'ফাইলটি নষ্ট কি না দেখুন অথবা নতুন করে ছবি তুলে আপলোড করুন।',
        });
      }
    },
    [documentType, engine, executeExtraction]
  );

  const handleDocumentTypeChange = (nextType: DocumentType) => {
    setDocumentType(nextType);
    if (nextType === 'birth_certificate') {
      setActiveSide('front');
    }
    if (hasAnyImage) {
      void executeExtraction(slotsRef.current, nextType, engine);
    } else if (extractionResult?.rawText) {
      const updated =
        nextType === 'nid'
          ? extractNIDFields(extractionResult.rawText)
          : extractBirthCertificateFields(extractionResult.rawText);
      setExtractionResult(updated);
    }
  };

  const handleEngineChange = (nextEngine: ExtractionEngine) => {
    setEngine(nextEngine);
    if (hasAnyImage) {
      void executeExtraction(slotsRef.current, documentType, nextEngine);
    }
  };

  const handleUpdateSettings = (partial: Partial<ProcessingSettings>) => {
    if (!currentSlot) return;
    const nextSettings = { ...currentSlot.settings, ...partial };
    void reprocessSlot(activeSide, currentSlot.objectUrl, nextSettings);
  };

  const handleRotate = (delta: number) => {
    if (!currentSlot) return;
    const nextRot = ((currentSlot.settings.rotation + delta) % 360 + 360) % 360;
    handleUpdateSettings({ rotation: nextRot, crop: null });
  };

  const handleAutoCrop = () => {
    if (!currentSlot) return;
    const suggested = currentSlot.diagnostics?.suggestedCrop;
    if (!suggested) {
      setAppError({
        code: 'NO_DOCUMENT_BOUNDARY',
        titleBn: 'স্বয়ংক্রিয়ভাবে সীমানা পাওয়া যায়নি',
        messageBn: 'ছবিতে ডকুমেন্টের চারপাশের স্পষ্ট কিনারা আলাদা করা যায়নি।',
        recoveryBn: 'উপরে "ম্যানুয়াল ক্রপ" বোতামে ক্লিক করে নিজে সীমানা ঠিক করে নিন।',
      });
      setManualCropMode(true);
      setDraftCrop(currentSlot.settings.crop ?? DEFAULT_CROP);
      return;
    }
    setAppError(null);
    setDraftCrop(suggested);
    handleUpdateSettings({ crop: suggested });
  };

  const handleApplyManualCrop = () => {
    if (!currentSlot) return;
    setManualCropMode(false);
    handleUpdateSettings({ crop: draftCrop });
  };

  const handleResetImage = () => {
    if (!currentSlot) return;
    setManualCropMode(false);
    setShowOriginal(false);
    setDraftCrop(DEFAULT_CROP);
    void reprocessSlot(activeSide, currentSlot.objectUrl, { ...DEFAULT_PROCESSING_SETTINGS });
  };

  const handleRemoveImage = () => {
    if (!currentSlot) return;
    URL.revokeObjectURL(currentSlot.objectUrl);
    setManualCropMode(false);
    setSlots((prev) => {
      const copy = { ...prev };
      delete copy[activeSide];
      return copy;
    });
  };

  const handleSelectLensField = (key: FieldKey) => {
    setActiveFieldKey(key);
    const input = document.getElementById(`field-input-${key}`) as HTMLInputElement | null;
    if (input) {
      input.focus();
      input.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleFieldChange = (key: FieldKey, value: string) => {
    setExtractionResult((prev) => {
      if (!prev) return prev;
      const existing = prev.fields[key];
      return {
        ...prev,
        fields: {
          ...prev.fields,
          [key]: {
            ...existing,
            value,
            isEdited: value !== existing.originalExtractedValue,
          },
        },
      };
    });
  };

  const handleToggleFieldSelect = (key: FieldKey, selected: boolean) => {
    setExtractionResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fields: {
          ...prev.fields,
          [key]: { ...prev.fields[key], selected },
        },
      };
    });
  };

  const handleResetField = (key: FieldKey) => {
    setExtractionResult((prev) => {
      if (!prev) return prev;
      const existing = prev.fields[key];
      return {
        ...prev,
        fields: {
          ...prev.fields,
          [key]: {
            ...existing,
            value: existing.originalExtractedValue,
            isEdited: false,
          },
        },
      };
    });
  };

  const handleResetAllEdits = () => {
    setExtractionResult((prev) => {
      if (!prev) return prev;
      const nextFields = { ...prev.fields };
      for (const key of FIELD_ORDER) {
        nextFields[key] = {
          ...nextFields[key],
          value: nextFields[key].originalExtractedValue,
          isEdited: false,
        };
      }
      return { ...prev, fields: nextFields };
    });
  };

  const handleCopyField = async (field: ExtractedField): Promise<boolean> => {
    const res = await copyTextToClipboard(field.value.trim());
    if (!res.ok) {
      setAppError({
        code: 'CLIPBOARD_FAILED',
        titleBn: 'ক্লিপবোর্ডে কপি করা যায়নি',
        messageBn: res.error ?? 'ব্রাউজার ক্লিপবোর্ড অ্যাক্সেস অনুমোদিত নয়।',
        recoveryBn: 'ইনপুট ঘর থেকে টেক্সট সিলেক্ট করে Ctrl+C / Copy ব্যবহার করুন।',
      });
      return false;
    }
    setCopiedNotice(`"${field.labelBn}" ক্লিপবোর্ডে কপি হয়েছে`);
    return true;
  };

  const handleCopyAll = async () => {
    if (!extractionResult) return;
    const text = formatFieldsForCopy(extractionResult.fields, FIELD_ORDER);
    const res = await copyTextToClipboard(text);
    if (!res.ok) {
      setAppError({
        code: 'CLIPBOARD_FAILED',
        titleBn: 'সব তথ্য কপি করা যায়নি',
        messageBn: res.error ?? 'ক্লিপবোর্ড অনুমতি পাওয়া যায়নি।',
        recoveryBn: 'প্রতিটি ঘরের পাশ থেকে ম্যানুয়ালি কপি করুন।',
      });
      return;
    }
    setCopiedNotice('সবগুলো নির্ধারিত তথ্য একসাথে কপি করা হয়েছে (প্রতি লাইনে একটি মান)।');
  };

  const handleCopySelected = async () => {
    if (!extractionResult) return;
    const selectedKeys = FIELD_ORDER.filter((k) => extractionResult.fields[k].selected);
    const text = formatFieldsForCopy(extractionResult.fields, selectedKeys);
    const res = await copyTextToClipboard(text);
    if (!res.ok) {
      setAppError({
        code: 'CLIPBOARD_FAILED',
        titleBn: 'নির্বাচিত তথ্য কপি করা যায়নি',
        messageBn: res.error ?? 'ক্লিপবোর্ড অনুমতি পাওয়া যায়নি।',
        recoveryBn: 'ইনপুট ঘর থেকে ম্যানুয়ালি কপি করুন।',
      });
      return;
    }
    setCopiedNotice('নির্বাচিত ক্ষেত্রগুলোর তথ্য ক্লিপবোর্ডে কপি করা হয়েছে।');
  };

  const handleToggleSelectAll = () => {
    if (!extractionResult) return;
    const allSelected = FIELD_ORDER.every((k) => extractionResult.fields[k].selected);
    setExtractionResult((prev) => {
      if (!prev) return prev;
      const nextFields = { ...prev.fields };
      for (const k of FIELD_ORDER) {
        nextFields[k] = { ...nextFields[k], selected: !allSelected };
      }
      return { ...prev, fields: nextFields };
    });
  };

  const handleClearAll = () => {
    if (slotsRef.current.front?.objectUrl) URL.revokeObjectURL(slotsRef.current.front.objectUrl);
    if (slotsRef.current.back?.objectUrl) URL.revokeObjectURL(slotsRef.current.back.objectUrl);
    setSlots({});
    setExtractionResult(null);
    setOcrProgress(INITIAL_OCR_PROGRESS);
    setActiveFieldKey(null);
    setAppError(null);
    setCopiedNotice(null);
    setManualCropMode(false);
    setShowOriginal(false);
    setCameraOpen(false);
    setActiveSide('front');
    void terminateOCRWorker();
    setClearBanner('সকল ছবি, OCR টেক্সট এবং ব্যক্তিগত তথ্য মেমোরি থেকে সম্পূর্ণ মুছে ফেলা হয়েছে।');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 clean zones (Brand, single-line nav links, 1 primary action) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            Smart ID Scanner
          </a>

          <nav
            aria-label="প্রধান নেভিগেশন"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#document-mode"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              ডকুমেন্ট নির্বাচন
            </a>
            <a
              href="#image-ocr"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              ছবি ও স্ক্যান
            </a>
            <a
              href="#extracted-results"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              সংগৃহীত তথ্য
            </a>
            <a
              href="#privacy"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              গোপনীয়তা
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={!hasAnyData}
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              সব মুছে ফেলুন
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Hero / Workspace Intro Banner */}
        <section className="rounded-xl border border-slate-200 bg-white px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                Smart ID Scanner
              </h1>
              <p className="text-sm font-medium text-blue-800">
                AI-Powered Document Information Extractor · Google Lens-Style Vision + Local OCR
              </p>
              <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
                জাতীয় পরিচয়পত্র (NID) বা জন্ম নিবন্ধন সনদের ছবি আপলোড করার সাথে সাথেই বাংলা ও ইংরেজি তথ্যগুলো স্বয়ংক্রিয়ভাবে আলাদা হয়ে প্রতিটি ঘরে বসে যাবে—এক ক্লিকেই কপি করুন।
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 shrink-0">
              <span>অটো-এক্সট্র্যাকশন</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>ইন্টারেক্টিভ Lens হাইলাইট</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>ইতিহাস সংরক্ষণ নেই</span>
            </div>
          </div>
        </section>

        {/* Global Error or Clear Confirmation Feedback */}
        {appError && (
          <div
            role="alert"
            className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm">
              <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">{appError.titleBn}</p>
                <p className="text-xs text-rose-900">{appError.messageBn}</p>
                <p className="text-xs text-rose-800 font-medium">সমাধান: {appError.recoveryBn}</p>
                {appError.code === 'AI_VISION_FAILED' && hasAnyImage && (
                  <button
                    type="button"
                    onClick={() => handleEngineChange('local_ocr')}
                    className="mt-1 inline-flex items-center px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
                  >
                    লোকাল OCR (Tesseract.js) দিয়ে এখনই স্ক্যান করুন
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label="ত্রুটি বার্তা বন্ধ করুন"
              onClick={() => setAppError(null)}
              className="p-1.5 rounded-md text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {clearBanner && (
          <div
            role="status"
            className="p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 flex items-center justify-between gap-3 text-xs font-medium"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{clearBanner}</span>
            </div>
            <button
              type="button"
              aria-label="বার্তা বন্ধ করুন"
              onClick={() => setClearBanner(null)}
              className="p-1 rounded-md text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Primary 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Document Selection, Upload/Camera, Preview/Processing, OCR */}
          <div className="lg:col-span-6 space-y-6">
            <div id="document-mode" className="rounded-xl border border-slate-200 bg-white p-5">
              <DocumentSelector
                value={documentType}
                onChange={handleDocumentTypeChange}
                disabled={isScanning}
              />
            </div>

            <section
              id="image-ocr"
              aria-label="ছবি আপলোড এবং প্রসেসিং"
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-5"
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  ২. ছবি আপলোড ও প্রিভিউ
                </h2>
                <p className="text-xs text-slate-600">
                  ছবি দিলে স্বয়ংক্রিয়ভাবে স্ক্যান শুরু হবে; প্রয়োজনে ঘোরানো বা ক্রপ করে পুনরায় স্ক্যান করতে পারবেন
                </p>
              </div>

              <ImageUploader
                documentType={documentType}
                activeSide={activeSide}
                onSideChange={(side) => {
                  setActiveSide(side);
                  setManualCropMode(false);
                }}
                hasFront={Boolean(slots.front)}
                hasBack={Boolean(slots.back)}
                onFileSelected={(file, side) => void handleFileSelected(file, side)}
                onOpenCamera={() => {
                  setAppError(null);
                  setCameraOpen(true);
                }}
                onError={(err) => setAppError(err)}
                compact={Boolean(currentSlot)}
              />

              {currentSlot && (
                <>
                  <ImagePreview
                    slot={currentSlot}
                    showOriginal={showOriginal}
                    onToggleOriginal={setShowOriginal}
                    manualCropMode={manualCropMode}
                    onToggleManualCrop={() => {
                      if (!manualCropMode) {
                        setDraftCrop(currentSlot.settings.crop ?? DEFAULT_CROP);
                      }
                      setManualCropMode((prev) => !prev);
                    }}
                    draftCrop={draftCrop}
                    onDraftCropChange={setDraftCrop}
                    onApplyManualCrop={handleApplyManualCrop}
                    onRotateLeft={() => handleRotate(-90)}
                    onRotateRight={() => handleRotate(90)}
                    onResetImage={handleResetImage}
                    onRemoveImage={handleRemoveImage}
                    extractedFields={extractionResult?.fields ?? null}
                    activeFieldKey={activeFieldKey}
                    onSelectLensField={handleSelectLensField}
                  />

                  <ImageProcessor
                    settings={currentSlot.settings}
                    diagnostics={currentSlot.diagnostics}
                    isProcessing={isProcessingImage}
                    onUpdateSettings={handleUpdateSettings}
                    onAutoCrop={handleAutoCrop}
                    onResetProcessing={handleResetImage}
                  />
                </>
              )}

              <div className="pt-2 border-t border-slate-200">
                <OCRProcessor
                  engine={engine}
                  onEngineChange={handleEngineChange}
                  hasImages={hasAnyImage}
                  isRunning={isScanning}
                  progressState={ocrProgress}
                  rawText={extractionResult?.rawText ?? ''}
                  overallConfidence={extractionResult?.overallConfidence ?? null}
                  onRunOCR={() => void executeExtraction(slotsRef.current, documentType, engine)}
                />
              </div>
            </section>
          </div>

          {/* Right Column: Structured Extracted Fields & Copy Controls */}
          <div
            id="extracted-results"
            className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5"
          >
            <ExtractedFields
              documentType={documentType}
              result={extractionResult}
              isScanning={isScanning}
              copiedNotice={copiedNotice}
              activeFieldKey={activeFieldKey}
              onFocusField={setActiveFieldKey}
              onFieldChange={handleFieldChange}
              onToggleFieldSelect={handleToggleFieldSelect}
              onResetField={handleResetField}
              onCopyField={handleCopyField}
              onCopyAll={() => void handleCopyAll()}
              onCopySelected={() => void handleCopySelected()}
              onToggleSelectAll={handleToggleSelectAll}
              onResetAllEdits={handleResetAllEdits}
            />
          </div>
        </div>

        {/* Privacy Notice */}
        <PrivacyNotice hasAnyData={hasAnyData} onClearAll={handleClearAll} />
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6 text-center text-xs text-slate-500">
        Smart ID Scanner · Google Lens-Style Vision ও লোকাল OCR ভিত্তিক ডকুমেন্ট তথ্য সংগ্রহকারী টুল
      </footer>

      <CameraCapture
        isOpen={cameraOpen}
        activeSide={activeSide}
        onCapture={(file, side) => void handleFileSelected(file, side)}
        onClose={() => setCameraOpen(false)}
        onError={(err) => setAppError(err)}
      />
    </div>
  );
}
