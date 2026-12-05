import {
  BoundingBox,
  ConfidenceLevel,
  DocumentSide,
  DocumentType,
  ExtractedField,
  ExtractionResult,
  FIELD_ORDER,
  FieldKey,
} from '../types/document';
import { extractEnglishDigits, normalizeDateToDDMMYYYY } from './digitsAndDates';
import { transliterateBengaliName } from './transliteration';

export interface AIVisionFieldRaw {
  value?: string;
  confidence?: string;
  side?: string;
  bbox?:
    | number[]
    | {
        ymin?: number;
        xmin?: number;
        ymax?: number;
        xmax?: number;
      }
    | null;
}

export interface AIVisionPayload {
  documentDetected?: boolean;
  rawText?: string;
  fields?: Partial<Record<FieldKey, AIVisionFieldRaw>>;
}

function normalizeConfidence(raw: string | undefined, hasValue: boolean): ConfidenceLevel {
  if (!hasValue) return 'not_found';
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return 'medium';
}

function normalizeBbox(raw: AIVisionFieldRaw['bbox']): BoundingBox | null {
  if (!raw) return null;
  let ymin: number | undefined;
  let xmin: number | undefined;
  let ymax: number | undefined;
  let xmax: number | undefined;

  if (Array.isArray(raw)) {
    if (raw.length !== 4) return null;
    [ymin, xmin, ymax, xmax] = raw;
  } else {
    ({ ymin, xmin, ymax, xmax } = raw);
  }

  if (
    typeof ymin !== 'number' ||
    typeof xmin !== 'number' ||
    typeof ymax !== 'number' ||
    typeof xmax !== 'number'
  ) {
    return null;
  }
  const cymin = Math.max(0, Math.min(1000, ymin));
  const cxmin = Math.max(0, Math.min(1000, xmin));
  const cymax = Math.max(0, Math.min(1000, ymax));
  const cxmax = Math.max(0, Math.min(1000, xmax));
  if (cymax <= cymin || cxmax <= cxmin) return null;
  return { ymin: cymin, xmin: cxmin, ymax: cymax, xmax: cxmax };
}

function getFieldLabels(documentType: DocumentType, key: FieldKey): { bn: string; en: string } {
  if (documentType === 'birth_certificate') {
    const map: Record<FieldKey, { bn: string; en: string }> = {
      nameBn: { bn: 'নাম (বাংলা)', en: 'Name (Bengali)' },
      nameEn: { bn: 'Name (English)', en: 'Name (English)' },
      idNumber: { bn: 'জন্ম নিবন্ধন নম্বর', en: 'Birth Registration Number' },
      dob: { bn: 'জন্ম তারিখ', en: 'Date of Birth' },
      fatherNameBn: { bn: 'পিতার নাম (বাংলা)', en: "Father's Name (Bengali)" },
      fatherNameEn: { bn: "Father's Name (English)", en: "Father's Name (English)" },
      motherNameBn: { bn: 'মাতার নাম (বাংলা)', en: "Mother's Name (Bengali)" },
      motherNameEn: { bn: "Mother's Name (English)", en: "Mother's Name (English)" },
    };
    return map[key];
  }

  const nidMap: Record<FieldKey, { bn: string; en: string }> = {
    nameBn: { bn: 'নাম (বাংলা)', en: 'Name (Bengali)' },
    nameEn: { bn: 'Name (English)', en: 'Name (English)' },
    idNumber: { bn: 'NID Number', en: 'NID Number' },
    dob: { bn: 'Date of Birth', en: 'Date of Birth' },
    fatherNameBn: { bn: 'পিতার নাম (বাংলা)', en: "Father's Name (Bengali)" },
    fatherNameEn: { bn: "Father's Name (English)", en: "Father's Name (English)" },
    motherNameBn: { bn: 'মাতার নাম (বাংলা)', en: "Mother's Name (Bengali)" },
    motherNameEn: { bn: "Mother's Name (English)", en: "Mother's Name (English)" },
  };
  return nidMap[key];
}

export function normalizeAIVisionResult(
  documentType: DocumentType,
  payload: AIVisionPayload,
  engine: 'fast_scan' | 'gemini_lens' = 'gemini_lens'
): ExtractionResult {
  const warnings: string[] = [];
  const rawFields = payload.fields ?? {};
  const fields = {} as Record<FieldKey, ExtractedField>;

  for (const key of FIELD_ORDER) {
    const labels = getFieldLabels(documentType, key);
    const entry = rawFields[key];
    const rawVal = (entry?.value ?? '').trim();
    const side: DocumentSide = entry?.side === 'back' ? 'back' : 'front';
    const bbox = normalizeBbox(entry?.bbox);

    if (key === 'idNumber') {
      const digits = extractEnglishDigits(rawVal);
      if (!digits) {
        fields[key] = {
          key,
          labelBn: labels.bn,
          labelEn: labels.en,
          value: '',
          originalExtractedValue: '',
          confidence: 'not_found',
          needsReview: false,
          selected: true,
          bbox: null,
          side,
        };
      } else {
        const isStandard =
          documentType === 'nid'
            ? digits.length === 10 || digits.length === 13 || digits.length === 17
            : digits.length === 17;
        const conf = normalizeConfidence(entry?.confidence, true);
        fields[key] = {
          key,
          labelBn: labels.bn,
          labelEn: labels.en,
          value: digits,
          originalExtractedValue: digits,
          confidence: isStandard ? conf : 'medium',
          needsReview: !isStandard || conf === 'low',
          reviewReason: !isStandard
            ? documentType === 'nid'
              ? `NID নম্বরে ${digits.length}টি অঙ্ক পাওয়া গেছে (সাধারণত ১০, ১৩ বা ১৭ অঙ্ক) — যাচাই করুন`
              : `নিবন্ধন নম্বরে ${digits.length}টি অঙ্ক পাওয়া গেছে (আধুনিক সনদে ১৭ অঙ্ক) — যাচাই করুন`
            : undefined,
          selected: true,
          bbox,
          side,
        };
      }
      continue;
    }

    if (key === 'dob') {
      if (!rawVal) {
        fields[key] = {
          key,
          labelBn: labels.bn,
          labelEn: labels.en,
          value: '',
          originalExtractedValue: '',
          confidence: 'not_found',
          needsReview: false,
          selected: true,
          bbox: null,
          side,
        };
      } else {
        const dateRes = normalizeDateToDDMMYYYY(rawVal);
        const conf = normalizeConfidence(entry?.confidence, true);
        fields[key] = {
          key,
          labelBn: labels.bn,
          labelEn: labels.en,
          value: dateRes.isValid ? dateRes.formatted : rawVal,
          originalExtractedValue: dateRes.isValid ? dateRes.formatted : rawVal,
          confidence: dateRes.isValid ? (dateRes.isAmbiguous ? 'medium' : conf) : 'low',
          needsReview: !dateRes.isValid || dateRes.isAmbiguous || conf === 'low',
          reviewReason: dateRes.reason,
          selected: true,
          bbox,
          side,
        };
      }
      continue;
    }

    const conf = normalizeConfidence(entry?.confidence, rawVal.length > 0);
    fields[key] = {
      key,
      labelBn: labels.bn,
      labelEn: labels.en,
      value: rawVal,
      originalExtractedValue: rawVal,
      confidence: conf,
      needsReview: conf === 'low',
      reviewReason: conf === 'low' ? 'বানান যাচাই করুন' : undefined,
      isTransliteration: false,
      selected: true,
      bbox: rawVal ? bbox : null,
      side,
    };
  }

  // Provide unverified transliteration suggestions when English names are absent
  if (documentType === 'birth_certificate' && !fields.nameEn.value && fields.nameBn.value) {
    const suggestion = transliterateBengaliName(fields.nameBn.value);
    if (suggestion) {
      fields.nameEn = {
        ...fields.nameEn,
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত নয়)',
      };
    }
  }

  if (!fields.fatherNameEn.value && fields.fatherNameBn.value) {
    const suggestion = transliterateBengaliName(fields.fatherNameBn.value);
    if (suggestion) {
      fields.fatherNameEn = {
        ...fields.fatherNameEn,
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত অফিশিয়াল বানান নয়)',
      };
    }
  }

  if (!fields.motherNameEn.value && fields.motherNameBn.value) {
    const suggestion = transliterateBengaliName(fields.motherNameBn.value);
    if (suggestion) {
      fields.motherNameEn = {
        ...fields.motherNameEn,
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত অফিশিয়াল বানান নয়)',
      };
    }
  }

  const foundCount = FIELD_ORDER.filter((k) => fields[k].confidence !== 'not_found').length;
  if (payload.documentDetected === false || foundCount === 0) {
    warnings.push(
      'ছবি থেকে ডকুমেন্টের নির্ধারিত তথ্য স্পষ্টভাবে শনাক্ত করা যায়নি। পরিষ্কার ও সোজা ছবি দিয়ে আবার চেষ্টা করুন।'
    );
  }

  const confidenceScores: Record<ConfidenceLevel, number> = {
    high: 95,
    medium: 75,
    low: 50,
    not_found: 0,
  };
  const foundFields = FIELD_ORDER.filter((k) => fields[k].confidence !== 'not_found');
  const overallConfidence =
    foundFields.length > 0
      ? Math.round(
          foundFields.reduce((sum, k) => sum + confidenceScores[fields[k].confidence], 0) /
            foundFields.length
        )
      : 0;

  return {
    documentType,
    engine,
    fields,
    rawText: engine === 'fast_scan' ? '' : (payload.rawText ?? '').trim(),
    overallConfidence,
    warnings,
  };
}
