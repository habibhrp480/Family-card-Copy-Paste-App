export type DocumentType = 'nid' | 'birth_certificate';

export type DocumentSide = 'front' | 'back';

export type ExtractionEngine = 'fast_scan' | 'gemini_lens' | 'local_ocr';

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'not_found';

export type FieldKey =
  | 'nameBn'
  | 'nameEn'
  | 'idNumber'
  | 'dob'
  | 'fatherNameBn'
  | 'fatherNameEn'
  | 'motherNameBn'
  | 'motherNameEn';

export interface BoundingBox {
  ymin: number; // 0..1000
  xmin: number; // 0..1000
  ymax: number; // 0..1000
  xmax: number; // 0..1000
}

export interface ExtractedField {
  key: FieldKey;
  labelBn: string;
  labelEn: string;
  value: string;
  originalExtractedValue: string;
  confidence: ConfidenceLevel;
  needsReview: boolean;
  reviewReason?: string;
  isTransliteration?: boolean;
  isEdited?: boolean;
  selected: boolean;
  bbox?: BoundingBox | null;
  side?: DocumentSide;
}

export interface ExtractionResult {
  documentType: DocumentType;
  engine: ExtractionEngine;
  fields: Record<FieldKey, ExtractedField>;
  rawText: string;
  overallConfidence: number;
  warnings: string[];
}

export interface CropRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

export interface ProcessingSettings {
  rotation: number; // degrees: 0, 90, 180, 270
  brightness: number; // -50..50
  contrast: number; // -50..80
  sharpness: number; // 0..100
  reduceShadows: boolean;
  autoEnhance: boolean;
  crop: CropRect | null;
}

export interface ImageDiagnostics {
  width: number;
  height: number;
  blurScore: number; // Laplacian variance
  isBlurry: boolean;
  glareRatio: number; // 0..1
  hasGlare: boolean;
  meanBrightness: number; // 0..255
  isLowLight: boolean;
  documentDetected: boolean;
  suggestedCrop: CropRect | null;
  skewAngle: number;
}

export interface DocumentImageSlot {
  side: DocumentSide;
  fileName: string;
  fileSize: number;
  mimeType: string;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  processedDataUrl: string | null;
  aiOptimizedDataUrl?: string | null;
  settings: ProcessingSettings;
  diagnostics: ImageDiagnostics | null;
}

export type OCRPhase =
  | 'idle'
  | 'loading_language'
  | 'initializing'
  | 'recognizing'
  | 'extracting'
  | 'completed'
  | 'error';

export interface OCRProgressState {
  phase: OCRPhase;
  progress: number; // 0..100
  statusTextBn: string;
  activeSide?: DocumentSide;
}

export interface AppError {
  code:
    | 'INVALID_FILE_TYPE'
    | 'FILE_TOO_LARGE'
    | 'IMAGE_LOAD_FAILED'
    | 'CAMERA_UNAVAILABLE'
    | 'CAMERA_PERMISSION_DENIED'
    | 'OCR_LANGUAGE_FAILED'
    | 'OCR_FAILED'
    | 'AI_VISION_FAILED'
    | 'CLIPBOARD_FAILED'
    | 'NO_DOCUMENT_BOUNDARY';
  titleBn: string;
  messageBn: string;
  recoveryBn: string;
}

export const FIELD_ORDER: FieldKey[] = [
  'nameBn',
  'nameEn',
  'idNumber',
  'dob',
  'fatherNameBn',
  'fatherNameEn',
  'motherNameBn',
  'motherNameEn',
];
