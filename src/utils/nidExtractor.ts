import {
  ConfidenceLevel,
  ExtractedField,
  ExtractionResult,
  FIELD_ORDER,
  FieldKey,
} from '../types/document';
import {
  bengaliToEnglishDigits,
  extractEnglishDigits,
  normalizeDateToDDMMYYYY,
} from './digitsAndDates';
import { transliterateBengaliName } from './transliteration';

export interface OCRLine {
  text: string;
  confidence: number; // 0..100
}

function makeField(
  key: FieldKey,
  labelBn: string,
  labelEn: string,
  partial?: Partial<ExtractedField>
): ExtractedField {
  return {
    key,
    labelBn,
    labelEn,
    value: '',
    originalExtractedValue: '',
    confidence: 'not_found',
    needsReview: false,
    selected: true,
    ...partial,
  };
}

export function cleanTextLine(line: string): string {
  return line
    .replace(/[|¦~`^*_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasBengaliChars(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function hasLatinLetters(text: string): boolean {
  return /[A-Za-z]{2,}/.test(text);
}

function stripBengaliNoise(text: string): string {
  return text
    .replace(/^[:\-.\s]+/, '')
    .replace(/[:\-.\s]+$/, '')
    .trim();
}

function stripLatinNoise(text: string): string {
  return text
    .replace(/^[:\-.\s]+/, '')
    .replace(/[:\-.\s]+$/, '')
    .replace(/[^A-Za-z\s.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreToConfidence(score: number): ConfidenceLevel {
  if (score >= 82) return 'high';
  if (score >= 60) return 'medium';
  return 'low';
}

function extractValueAfterLabel(line: string, labelPattern: RegExp): string | null {
  const match = line.match(labelPattern);
  if (!match) return null;
  const idx = (match.index ?? 0) + match[0].length;
  return line.slice(idx).replace(/^[\s:：\-–—.]+/, '').trim();
}

function findNextNonEmptyLine(lines: OCRLine[], startIndex: number): OCRLine | null {
  for (let i = startIndex + 1; i < Math.min(lines.length, startIndex + 3); i++) {
    const cleaned = cleanTextLine(lines[i].text);
    if (cleaned.length >= 2) {
      return { text: cleaned, confidence: lines[i].confidence };
    }
  }
  return null;
}

const NID_LABEL_LINE_RE =
  /^(?:নাম|name|পিতা|পিতার\s*নাম|father|মাতা|মাতার\s*নাম|mother|date\s*of\s*birth|জন্ম\s*তারিখ|id\s*no|nid|জাতীয়|জাতীয়|blood|ঠিকানা|address)/i;

export function extractNIDFields(rawText: string, ocrLines: OCRLine[] = []): ExtractionResult {
  const warnings: string[] = [];
  const normalizedLines: OCRLine[] =
    ocrLines.length > 0
      ? ocrLines.map((l) => ({ text: cleanTextLine(l.text), confidence: l.confidence })).filter((l) => l.text)
      : rawText
          .split(/\r?\n/)
          .map((l) => ({ text: cleanTextLine(l), confidence: 75 }))
          .filter((l) => l.text);

  const fields: Record<FieldKey, ExtractedField> = {
    nameBn: makeField('nameBn', 'নাম (বাংলা)', 'Name (Bengali)'),
    nameEn: makeField('nameEn', 'Name (English)', 'Name (English)'),
    idNumber: makeField('idNumber', 'NID Number', 'NID Number'),
    dob: makeField('dob', 'Date of Birth', 'Date of Birth'),
    fatherNameBn: makeField('fatherNameBn', 'পিতার নাম (বাংলা)', "Father's Name (Bengali)"),
    fatherNameEn: makeField('fatherNameEn', "Father's Name (English)", "Father's Name (English)"),
    motherNameBn: makeField('motherNameBn', 'মাতার নাম (বাংলা)', "Mother's Name (Bengali)"),
    motherNameEn: makeField('motherNameEn', "Mother's Name (English)", "Mother's Name (English)"),
  };

  // Pass 1: Label-anchored extraction
  for (let i = 0; i < normalizedLines.length; i++) {
    const { text, confidence } = normalizedLines[i];

    // 1. Bengali Name: নাম: ...
    if (!fields.nameBn.value) {
      const afterNameBn = extractValueAfterLabel(text, /(?:^|\s)নাম(?:\s*\(?বাংলা\)?)?\s*[:：\-]?/i);
      if (afterNameBn !== null && !/পিতার|মাতার/i.test(text)) {
        let candidate = stripBengaliNoise(afterNameBn);
        if (!candidate || !hasBengaliChars(candidate)) {
          const next = findNextNonEmptyLine(normalizedLines, i);
          if (next && hasBengaliChars(next.text) && !NID_LABEL_LINE_RE.test(next.text)) {
            candidate = stripBengaliNoise(next.text);
          }
        }
        if (candidate && hasBengaliChars(candidate)) {
          fields.nameBn = makeField('nameBn', 'নাম (বাংলা)', 'Name (English)', {
            labelEn: 'Name (Bengali)',
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
            reviewReason: confidence < 70 ? 'OCR আত্মবিশ্বাস তুলনামূলক কম — বানান যাচাই করুন' : undefined,
          });
        }
      }
    }

    // 2. English Name: Name: ...
    if (!fields.nameEn.value) {
      const afterNameEn = extractValueAfterLabel(text, /\bName\b\s*[:：\-]?/i);
      if (afterNameEn !== null && !/Father|Mother/i.test(text)) {
        let candidate = stripLatinNoise(afterNameEn);
        if (!candidate || !hasLatinLetters(candidate)) {
          const next = findNextNonEmptyLine(normalizedLines, i);
          if (next && hasLatinLetters(next.text) && !NID_LABEL_LINE_RE.test(next.text)) {
            candidate = stripLatinNoise(next.text);
          }
        }
        if (candidate && hasLatinLetters(candidate)) {
          fields.nameEn = makeField('nameEn', 'Name (English)', 'Name (English)', {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
            reviewReason: confidence < 70 ? 'ইংরেজি নামের বানান যাচাই করুন' : undefined,
          });
        }
      }
    }

    // 3. Father's Name (Bangla)
    if (!fields.fatherNameBn.value) {
      const afterFatherBn = extractValueAfterLabel(text, /(?:পিতার\s*নাম|পিতা)\s*[:：\-]?/i);
      if (afterFatherBn !== null) {
        let candidate = stripBengaliNoise(afterFatherBn);
        if (!candidate || !hasBengaliChars(candidate)) {
          const next = findNextNonEmptyLine(normalizedLines, i);
          if (next && hasBengaliChars(next.text) && !NID_LABEL_LINE_RE.test(next.text)) {
            candidate = stripBengaliNoise(next.text);
          }
        }
        if (candidate && hasBengaliChars(candidate)) {
          fields.fatherNameBn = makeField('fatherNameBn', 'পিতার নাম (বাংলা)', "Father's Name (Bengali)", {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
            reviewReason: confidence < 70 ? 'পিতার নামের বানান যাচাই করুন' : undefined,
          });
        }
      }
    }

    // 4. Father's Name (English - if printed on card)
    if (!fields.fatherNameEn.value) {
      const afterFatherEn = extractValueAfterLabel(text, /\bFather(?:'?s)?\s*(?:Name)?\b\s*[:：\-]?/i);
      if (afterFatherEn !== null && hasLatinLetters(afterFatherEn)) {
        const candidate = stripLatinNoise(afterFatherEn);
        if (candidate) {
          fields.fatherNameEn = makeField('fatherNameEn', "Father's Name (English)", "Father's Name (English)", {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
            isTransliteration: false,
          });
        }
      }
    }

    // 5. Mother's Name (Bangla)
    if (!fields.motherNameBn.value) {
      const afterMotherBn = extractValueAfterLabel(text, /(?:মাতার\s*নাম|মাতা)\s*[:：\-]?/i);
      if (afterMotherBn !== null) {
        let candidate = stripBengaliNoise(afterMotherBn);
        if (!candidate || !hasBengaliChars(candidate)) {
          const next = findNextNonEmptyLine(normalizedLines, i);
          if (next && hasBengaliChars(next.text) && !NID_LABEL_LINE_RE.test(next.text)) {
            candidate = stripBengaliNoise(next.text);
          }
        }
        if (candidate && hasBengaliChars(candidate)) {
          fields.motherNameBn = makeField('motherNameBn', 'মাতার নাম (বাংলা)', "Mother's Name (Bengali)", {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
            reviewReason: confidence < 70 ? 'মাতার নামের বানান যাচাই করুন' : undefined,
          });
        }
      }
    }

    // 6. Mother's Name (English - if printed on card)
    if (!fields.motherNameEn.value) {
      const afterMotherEn = extractValueAfterLabel(text, /\bMother(?:'?s)?\s*(?:Name)?\b\s*[:：\-]?/i);
      if (afterMotherEn !== null && hasLatinLetters(afterMotherEn)) {
        const candidate = stripLatinNoise(afterMotherEn);
        if (candidate) {
          fields.motherNameEn = makeField('motherNameEn', "Mother's Name (English)", "Mother's Name (English)", {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
            isTransliteration: false,
          });
        }
      }
    }

    // 7. Date of Birth
    if (!fields.dob.value) {
      const afterDob = extractValueAfterLabel(text, /(?:Date\s*of\s*Birth|DOB|জন্ম\s*তারিখ)\s*[:：\-]?/i);
      const dateCandidate = afterDob ?? text;
      const dateResult = normalizeDateToDDMMYYYY(dateCandidate);
      if (dateResult.isValid && (afterDob !== null || /\b(?:Date|Birth|জন্ম)\b/i.test(text))) {
        fields.dob = makeField('dob', 'Date of Birth', 'Date of Birth', {
          value: dateResult.formatted,
          originalExtractedValue: dateResult.formatted,
          confidence: dateResult.isAmbiguous ? 'medium' : scoreToConfidence(confidence),
          needsReview: dateResult.isAmbiguous || confidence < 70,
          reviewReason: dateResult.reason,
        });
      }
    }

    // 8. NID Number (label-anchored)
    if (!fields.idNumber.value) {
      const afterNid = extractValueAfterLabel(
        text,
        /(?:NID\s*No\.?|ID\s*NO\.?|National\s*ID(?:\s*No\.?)?|জাতীয়\s*পরিচয়\s*(?:পত্র)?\s*(?:নং|নম্বর)?|পরিচয়\s*নং)\s*[:：\-]?/i
      );
      if (afterNid !== null) {
        const digits = extractEnglishDigits(afterNid);
        if (digits.length >= 6) {
          const isStandardLength = digits.length === 10 || digits.length === 13 || digits.length === 17;
          fields.idNumber = makeField('idNumber', 'NID Number', 'NID Number', {
            value: digits,
            originalExtractedValue: digits,
            confidence: isStandardLength ? scoreToConfidence(confidence) : 'medium',
            needsReview: !isStandardLength || confidence < 75,
            reviewReason: !isStandardLength
              ? `NID নম্বরে ${digits.length}টি অঙ্ক পাওয়া গেছে (সাধারণত ১০, ১৩ বা ১৭ অঙ্কের হয়) — যাচাই করুন`
              : confidence < 75
              ? 'সংখ্যাগুলো সঠিক কি না মিলিয়ে দেখুন'
              : undefined,
          });
        }
      }
    }
  }

  // Pass 2: Fallback heuristics for unlabelled lines (e.g., Smart NID or noisy OCR)
  const fullNormalizedText = bengaliToEnglishDigits(rawText);

  // Fallback Date of Birth search across lines
  if (!fields.dob.value) {
    for (const line of normalizedLines) {
      const res = normalizeDateToDDMMYYYY(line.text);
      if (res.isValid) {
        fields.dob = makeField('dob', 'Date of Birth', 'Date of Birth', {
          value: res.formatted,
          originalExtractedValue: res.formatted,
          confidence: res.isAmbiguous ? 'low' : 'medium',
          needsReview: true,
          reviewReason: res.reason ?? 'লেবেল ছাড়াই তারিখ পাওয়া গেছে — যাচাই করুন',
        });
        break;
      }
    }
  }

  // Fallback NID number search: look for 10, 13, or 17 digit sequences (allowing space-grouped Smart NID like "123 456 7890")
  if (!fields.idNumber.value) {
    const groupedDigitMatches = fullNormalizedText.match(/\b\d(?:[\s-]?\d){9,16}\b/g);
    if (groupedDigitMatches) {
      for (const candidate of groupedDigitMatches) {
        const digits = candidate.replace(/\D/g, '');
        if (digits.length === 10 || digits.length === 13 || digits.length === 17) {
          fields.idNumber = makeField('idNumber', 'NID Number', 'NID Number', {
            value: digits,
            originalExtractedValue: digits,
            confidence: 'medium',
            needsReview: true,
            reviewReason: 'স্বয়ংক্রিয়ভাবে শনাক্তকৃত নম্বর — কার্ডের নম্বরের সাথে মিলিয়ে দেখুন',
          });
          break;
        }
      }
    }
  }

  // Pass 3: Suggest transliteration ONLY if English parent name is absent and Bengali parent name exists
  if (!fields.fatherNameEn.value && fields.fatherNameBn.value) {
    const suggestion = transliterateBengaliName(fields.fatherNameBn.value);
    if (suggestion) {
      fields.fatherNameEn = makeField('fatherNameEn', "Father's Name (English)", "Father's Name (English)", {
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত অফিশিয়াল বানান নয়)',
      });
    }
  }

  if (!fields.motherNameEn.value && fields.motherNameBn.value) {
    const suggestion = transliterateBengaliName(fields.motherNameBn.value);
    if (suggestion) {
      fields.motherNameEn = makeField('motherNameEn', "Mother's Name (English)", "Mother's Name (English)", {
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত অফিশিয়াল বানান নয়)',
      });
    }
  }

  // Fix labelBn for nameBn
  fields.nameBn.labelEn = 'Name (Bengali)';

  const foundFields = FIELD_ORDER.filter((k) => fields[k].confidence !== 'not_found');
  if (foundFields.length === 0) {
    warnings.push('ছবি থেকে কোনো সুনির্দিষ্ট NID তথ্য শনাক্ত করা যায়নি। ছবিটি সোজা, পরিষ্কার ও ক্রপ করে আবার চেষ্টা করুন।');
  }

  const avgConfidence =
    normalizedLines.length > 0
      ? Math.round(normalizedLines.reduce((acc, l) => acc + l.confidence, 0) / normalizedLines.length)
      : 0;

  return {
    documentType: 'nid',
    engine: 'local_ocr',
    fields,
    rawText,
    overallConfidence: avgConfidence,
    warnings,
  };
}
