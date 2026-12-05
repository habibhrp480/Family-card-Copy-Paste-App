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
import { cleanTextLine, OCRLine } from './nidExtractor';
import { transliterateBengaliName } from './transliteration';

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

function scoreToConfidence(score: number): ConfidenceLevel {
  if (score >= 82) return 'high';
  if (score >= 60) return 'medium';
  return 'low';
}

function hasBengaliChars(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function hasLatinLetters(text: string): boolean {
  return /[A-Za-z]{2,}/.test(text);
}

function stripBengaliValue(text: string): string {
  // On bilingual birth certificates, Bengali and English values sometimes sit on the same row.
  // Keep Bengali portion if Latin name label follows.
  const beforeLatinLabel = text.split(/\b(?:Name|Father|Mother|Date|Sex|Nationality)\b/i)[0];
  return beforeLatinLabel.replace(/^[:\-.\s]+/, '').replace(/[:\-.\s]+$/, '').trim();
}

function stripEnglishValue(text: string): string {
  return text
    .replace(/^[:\-.\s]+/, '')
    .replace(/[:\-.\s]+$/, '')
    .replace(/[^A-Za-z\s.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAfterLabel(line: string, pattern: RegExp): string | null {
  const match = line.match(pattern);
  if (!match) return null;
  const idx = (match.index ?? 0) + match[0].length;
  return line.slice(idx).replace(/^[\s:：\-–—.]+/, '').trim();
}

export function extractBirthCertificateFields(
  rawText: string,
  ocrLines: OCRLine[] = []
): ExtractionResult {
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
    idNumber: makeField('idNumber', 'জন্ম নিবন্ধন নম্বর', 'Birth Registration Number'),
    dob: makeField('dob', 'জন্ম তারিখ', 'Date of Birth'),
    fatherNameBn: makeField('fatherNameBn', 'পিতার নাম (বাংলা)', "Father's Name (Bengali)"),
    fatherNameEn: makeField('fatherNameEn', "Father's Name (English)", "Father's Name (English)"),
    motherNameBn: makeField('motherNameBn', 'মাতার নাম (বাংলা)', "Mother's Name (Bengali)"),
    motherNameEn: makeField('motherNameEn', "Mother's Name (English)", "Mother's Name (English)"),
  };

  for (let i = 0; i < normalizedLines.length; i++) {
    const { text, confidence } = normalizedLines[i];

    // 1. Birth Registration Number (17 digits standard, but accept historical lengths with warning)
    if (!fields.idNumber.value) {
      const afterReg = extractAfterLabel(
        text,
        /(?:Birth\s*Registration\s*(?:Number|No\.?)|Registration\s*No\.?|জন্ম\s*নিবন্ধন\s*(?:নম্বর|নং)|নিবন্ধন\s*(?:নম্বর|নং))\s*[:：\-]?/i
      );
      if (afterReg !== null) {
        const digits = extractEnglishDigits(afterReg);
        if (digits.length >= 8) {
          const isStandard = digits.length === 17;
          fields.idNumber = makeField('idNumber', 'জন্ম নিবন্ধন নম্বর', 'Birth Registration Number', {
            value: digits,
            originalExtractedValue: digits,
            confidence: isStandard ? scoreToConfidence(confidence) : 'medium',
            needsReview: !isStandard || confidence < 75,
            reviewReason: !isStandard
              ? `নিবন্ধন নম্বরে ${digits.length}টি অঙ্ক পাওয়া গেছে (আধুনিক সনদে ১৭ অঙ্ক থাকে) — যাচাই করুন`
              : confidence < 75
              ? 'নিবন্ধন নম্বরের অঙ্কগুলো মিলিয়ে দেখুন'
              : undefined,
          });
        }
      }
    }

    // 2. Child / Person Name (Bangla)
    if (!fields.nameBn.value && !/পিতা|মাতা|Father|Mother/i.test(text)) {
      const afterNameBn = extractAfterLabel(text, /(?:নিবন্ধিত\s*ব্যক্তির\s*নাম|নাম)\s*(?:\(?বাংলায়?\)?)?\s*[:：\-]?/i);
      if (afterNameBn !== null) {
        const candidate = stripBengaliValue(afterNameBn);
        if (candidate && hasBengaliChars(candidate)) {
          fields.nameBn = makeField('nameBn', 'নাম (বাংলা)', 'Name (Bengali)', {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
          });
        }
      }
    }

    // 3. Child / Person Name (English)
    if (!fields.nameEn.value && !/Father|Mother/i.test(text)) {
      const afterNameEn = extractAfterLabel(text, /\b(?:Child'?s\s*)?Name\b(?:\s*\(?in\s*English\)?)?\s*[:：\-]?/i);
      if (afterNameEn !== null && hasLatinLetters(afterNameEn)) {
        const candidate = stripEnglishValue(afterNameEn);
        if (candidate) {
          fields.nameEn = makeField('nameEn', 'Name (English)', 'Name (English)', {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
          });
        }
      }
    }

    // 4. Date of Birth
    if (!fields.dob.value) {
      const afterDob = extractAfterLabel(text, /(?:Date\s*of\s*Birth|জন্ম\s*তারিখ)\s*[:：\-]?/i);
      if (afterDob !== null) {
        const res = normalizeDateToDDMMYYYY(afterDob);
        if (res.isValid) {
          fields.dob = makeField('dob', 'জন্ম তারিখ', 'Date of Birth', {
            value: res.formatted,
            originalExtractedValue: res.formatted,
            confidence: res.isAmbiguous ? 'medium' : scoreToConfidence(confidence),
            needsReview: res.isAmbiguous || confidence < 70,
            reviewReason: res.reason,
          });
        }
      }
    }

    // 5. Father's Name (Bangla)
    if (!fields.fatherNameBn.value) {
      const afterFatherBn = extractAfterLabel(text, /(?:পিতার\s*নাম|পিতা)\s*[:：\-]?/i);
      if (afterFatherBn !== null) {
        const candidate = stripBengaliValue(afterFatherBn);
        if (candidate && hasBengaliChars(candidate)) {
          fields.fatherNameBn = makeField('fatherNameBn', 'পিতার নাম (বাংলা)', "Father's Name (Bengali)", {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
          });
        }
      }
    }

    // 6. Father's Name (English)
    if (!fields.fatherNameEn.value) {
      const afterFatherEn = extractAfterLabel(text, /\bFather(?:'?s)?\s*Name\b\s*[:：\-]?/i);
      if (afterFatherEn !== null && hasLatinLetters(afterFatherEn)) {
        const candidate = stripEnglishValue(afterFatherEn);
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

    // 7. Mother's Name (Bangla)
    if (!fields.motherNameBn.value) {
      const afterMotherBn = extractAfterLabel(text, /(?:মাতার\s*নাম|মাতা)\s*[:：\-]?/i);
      if (afterMotherBn !== null) {
        const candidate = stripBengaliValue(afterMotherBn);
        if (candidate && hasBengaliChars(candidate)) {
          fields.motherNameBn = makeField('motherNameBn', 'মাতার নাম (বাংলা)', "Mother's Name (Bengali)", {
            value: candidate,
            originalExtractedValue: candidate,
            confidence: scoreToConfidence(confidence),
            needsReview: confidence < 70,
          });
        }
      }
    }

    // 8. Mother's Name (English)
    if (!fields.motherNameEn.value) {
      const afterMotherEn = extractAfterLabel(text, /\bMother(?:'?s)?\s*Name\b\s*[:：\-]?/i);
      if (afterMotherEn !== null && hasLatinLetters(afterMotherEn)) {
        const candidate = stripEnglishValue(afterMotherEn);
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
  }

  // Fallback for 17-digit Birth Registration Number
  if (!fields.idNumber.value) {
    const normalizedText = bengaliToEnglishDigits(rawText);
    const match17 = normalizedText.match(/\b\d(?:[\s-]?\d){16}\b/);
    if (match17) {
      const digits = match17[0].replace(/\D/g, '');
      fields.idNumber = makeField('idNumber', 'জন্ম নিবন্ধন নম্বর', 'Birth Registration Number', {
        value: digits,
        originalExtractedValue: digits,
        confidence: 'medium',
        needsReview: true,
        reviewReason: '১৭ অঙ্কের সংখ্যা স্বয়ংক্রিয়ভাবে শনাক্ত — সনদের সাথে মিলিয়ে দেখুন',
      });
    }
  }

  // Fallback Date of Birth
  if (!fields.dob.value) {
    for (const line of normalizedLines) {
      if (/নিবন্ধনের\s*তারিখ|ইস্যু|Registration\s*Date|Issue/i.test(line.text)) continue;
      const res = normalizeDateToDDMMYYYY(line.text);
      if (res.isValid) {
        fields.dob = makeField('dob', 'জন্ম তারিখ', 'Date of Birth', {
          value: res.formatted,
          originalExtractedValue: res.formatted,
          confidence: res.isAmbiguous ? 'low' : 'medium',
          needsReview: true,
          reviewReason: res.reason ?? 'জন্ম তারিখ হিসেবে শনাক্ত — সনদের সাথে মিলিয়ে দেখুন',
        });
        break;
      }
    }
  }

  // Unverified transliteration fallbacks ONLY when English name is absent
  if (!fields.nameEn.value && fields.nameBn.value) {
    const suggestion = transliterateBengaliName(fields.nameBn.value);
    if (suggestion) {
      fields.nameEn = makeField('nameEn', 'Name (English)', 'Name (English)', {
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত নয়)',
      });
    }
  }

  if (!fields.fatherNameEn.value && fields.fatherNameBn.value) {
    const suggestion = transliterateBengaliName(fields.fatherNameBn.value);
    if (suggestion) {
      fields.fatherNameEn = makeField('fatherNameEn', "Father's Name (English)", "Father's Name (English)", {
        value: suggestion,
        originalExtractedValue: suggestion,
        confidence: 'low',
        needsReview: true,
        isTransliteration: true,
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত নয়)',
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
        reviewReason: 'বাংলা নাম থেকে প্রস্তাবিত প্রতিবর্ণীকরণ (যাচাইকৃত নয়)',
      });
    }
  }

  const foundFields = FIELD_ORDER.filter((k) => fields[k].confidence !== 'not_found');
  if (foundFields.length === 0) {
    warnings.push(
      'জন্ম নিবন্ধন সনদ থেকে কোনো তথ্য শনাক্ত করা যায়নি। ছবি পরিষ্কার, সোজা এবং সঠিকভাবে ক্রপ করে পুনরায় চেষ্টা করুন।'
    );
  }

  const avgConfidence =
    normalizedLines.length > 0
      ? Math.round(normalizedLines.reduce((acc, l) => acc + l.confidence, 0) / normalizedLines.length)
      : 0;

  return {
    documentType: 'birth_certificate',
    engine: 'local_ocr',
    fields,
    rawText,
    overallConfidence: avgConfidence,
    warnings,
  };
}
