import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bengaliToEnglishDigits,
  extractEnglishDigits,
  normalizeDateToDDMMYYYY,
} from './digitsAndDates';
import { transliterateBengaliName } from './transliteration';
import { extractNIDFields } from './nidExtractor';
import { extractBirthCertificateFields } from './birthCertificateExtractor';
import { formatFieldsForCopy } from './clipboard';
import {
  AI_MAX_DIMENSION,
  analyzeImageDiagnostics,
  computeScaledDimensions,
  enhanceDocumentPixels,
} from './imageProcessing';
import { normalizeAIVisionResult } from './aiDocumentParser';

test('normalizeAIVisionResult supports fast_scan without rawText or bboxes and normalizes fields', () => {
  const fastResult = normalizeAIVisionResult(
    'nid',
    {
      documentDetected: true,
      rawText: 'SHOULD_BE_OMITTED_IN_FAST_SCAN',
      fields: {
        nameBn: { value: 'মোঃ করিম উদ্দিন', confidence: 'high' },
        nameEn: { value: 'MD. KARIM UDDIN', confidence: 'high' },
        idNumber: { value: '৫৫১২ ৩৪৫৬ ৭৮', confidence: 'high' },
        dob: { value: '15 Aug 1972', confidence: 'high' },
        fatherNameBn: { value: 'আব্দুল রহিম', confidence: 'high' },
        fatherNameEn: { value: '', confidence: 'not_found' },
        motherNameBn: { value: 'ফাতেমা বেগম', confidence: 'high' },
        motherNameEn: { value: '', confidence: 'not_found' },
      },
    },
    'fast_scan'
  );

  assert.equal(fastResult.engine, 'fast_scan');
  assert.equal(fastResult.rawText, '');
  assert.equal(fastResult.fields.nameBn.bbox, null);
  assert.equal(fastResult.fields.idNumber.value, '5512345678');
  assert.equal(fastResult.fields.dob.value, '15/08/1972');
  assert.equal(fastResult.fields.fatherNameEn.value, 'Abdul Rahim');
  assert.equal(fastResult.fields.fatherNameEn.isTransliteration, true);
});

test('computeScaledDimensions caps large phone images to <= 1440px while preserving aspect ratio', () => {
  const scaled = computeScaledDimensions(4000, 3000, AI_MAX_DIMENSION);
  assert.equal(scaled.width, 1440);
  assert.equal(scaled.height, 1080);

  const small = computeScaledDimensions(960, 600, AI_MAX_DIMENSION);
  assert.equal(small.width, 960);
  assert.equal(small.height, 600);
});

test('normalizeAIVisionResult normalizes NID digits, dates, bboxes, and unverified parent transliteration', () => {
  const aiResult = normalizeAIVisionResult('nid', {
    documentDetected: true,
    rawText: 'নাম: মোঃ রাশেদুল ইসলাম\nName: MD. RASHEDUL ISLAM\nID NO: ৫৫১২ ৩৪৫৬ ৭৮',
    fields: {
      nameBn: {
        value: 'মোঃ রাশেদুল ইসলাম',
        confidence: 'high',
        side: 'front',
        bbox: { ymin: 220, xmin: 340, ymax: 270, xmax: 780 },
      },
      nameEn: {
        value: 'MD. RASHEDUL ISLAM',
        confidence: 'high',
        side: 'front',
        bbox: { ymin: 280, xmin: 340, ymax: 330, xmax: 780 },
      },
      idNumber: { value: '৫৫১২ ৩৪৫৬ ৭৮', confidence: 'high', side: 'front' },
      dob: { value: '১৫ আগস্ট ১৯৭২', confidence: 'high', side: 'front' },
      fatherNameBn: { value: 'আব্দুল করিম', confidence: 'high', side: 'front' },
      fatherNameEn: { value: '', confidence: 'not_found', side: 'front' },
      motherNameBn: { value: 'রোকেয়া বেগম', confidence: 'high', side: 'front' },
      motherNameEn: { value: '', confidence: 'not_found', side: 'front' },
    },
  });

  assert.equal(aiResult.engine, 'gemini_lens');
  assert.equal(aiResult.fields.nameBn.value, 'মোঃ রাশেদুল ইসলাম');
  assert.equal(aiResult.fields.nameEn.value, 'MD. RASHEDUL ISLAM');
  assert.equal(aiResult.fields.idNumber.value, '5512345678');
  assert.equal(aiResult.fields.dob.value, '15/08/1972');
  assert.equal(aiResult.fields.fatherNameEn.value, 'Abdul Karim');
  assert.equal(aiResult.fields.fatherNameEn.isTransliteration, true);
  assert.deepEqual(aiResult.fields.nameBn.bbox, { ymin: 220, xmin: 340, ymax: 270, xmax: 780 });
});

test('bengaliToEnglishDigits and extractEnglishDigits convert Bengali numerals accurately', () => {
  assert.equal(bengaliToEnglishDigits('১৯৭২-০৮-১৫'), '1972-08-15');
  assert.equal(extractEnglishDigits('NID: ৫৫১২ ৩৪৫৬ ৭৮'), '5512345678');
});

test('normalizeDateToDDMMYYYY handles named months, separators, Bengali digits, and calendar validation', () => {
  const r1 = normalizeDateToDDMMYYYY('15 Aug 1972');
  assert.equal(r1.isValid, true);
  assert.equal(r1.formatted, '15/08/1972');
  assert.equal(r1.isAmbiguous, false);

  const r2 = normalizeDateToDDMMYYYY('১৫ আগস্ট ১৯৭২');
  assert.equal(r2.isValid, true);
  assert.equal(r2.formatted, '15/08/1972');

  const r3 = normalizeDateToDDMMYYYY('15-08-1972');
  assert.equal(r3.isValid, true);
  assert.equal(r3.formatted, '15/08/1972');

  const r4 = normalizeDateToDDMMYYYY('29/02/2000');
  assert.equal(r4.isValid, true);
  assert.equal(r4.formatted, '29/02/2000');

  const rInvalidLeap = normalizeDateToDDMMYYYY('29/02/1999');
  assert.equal(rInvalidLeap.isValid, false);

  const rInvalidDay = normalizeDateToDDMMYYYY('31/04/1995');
  assert.equal(rInvalidDay.isValid, false);

  const rAmbiguous = normalizeDateToDDMMYYYY('05/06/1990');
  assert.equal(rAmbiguous.isValid, true);
  assert.equal(rAmbiguous.formatted, '05/06/1990');
  assert.equal(rAmbiguous.isAmbiguous, true);
});

test('transliterateBengaliName produces readable Title Case English suggestions', () => {
  assert.equal(transliterateBengaliName('মোঃ করিম উদ্দিন'), 'Md. Karim Uddin');
  assert.equal(transliterateBengaliName('ফাতেমা বেগম'), 'Fatema Begum');
  assert.equal(transliterateBengaliName('শেখ হাবিবুর রহমান'), 'Sheikh Habibur Rahman');
});

test('extractNIDFields extracts Smart NID and Old NID fields without altering exact printed English name', () => {
  const sampleNID = [
    'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার',
    'National ID Card / জাতীয় পরিচয় পত্র',
    'নাম: মোঃ রাশেদুল ইসলাম',
    'Name: MD. RASHEDUL ISLAM',
    'পিতা: আব্দুল করিম',
    'মাতা: রোকেয়া বেগম',
    'Date of Birth: 15 Aug 1972',
    'ID NO: ৫৫১২৩৪৫৬৭৮',
  ].join('\n');

  const res = extractNIDFields(sampleNID);
  assert.equal(res.fields.nameBn.value, 'মোঃ রাশেদুল ইসলাম');
  assert.equal(res.fields.nameEn.value, 'MD. RASHEDUL ISLAM');
  assert.equal(res.fields.idNumber.value, '5512345678');
  assert.equal(res.fields.idNumber.needsReview, false);
  assert.equal(res.fields.dob.value, '15/08/1972');
  assert.equal(res.fields.fatherNameBn.value, 'আব্দুল করিম');
  assert.equal(res.fields.motherNameBn.value, 'রোকেয়া বেগম');

  // Parent English names not on card -> transliteration suggestion flagged for review
  assert.equal(res.fields.fatherNameEn.value, 'Abdul Karim');
  assert.equal(res.fields.fatherNameEn.isTransliteration, true);
  assert.equal(res.fields.fatherNameEn.needsReview, true);

  // Copy All order
  const copied = formatFieldsForCopy(res.fields);
  const lines = copied.split('\n');
  assert.equal(lines[0], 'মোঃ রাশেদুল ইসলাম');
  assert.equal(lines[1], 'MD. RASHEDUL ISLAM');
  assert.equal(lines[2], '5512345678');
  assert.equal(lines[3], '15/08/1972');
});

test('extractNIDFields flags unusual NID digit lengths for review instead of rejecting', () => {
  const weirdNid = 'Name: TEST USER\nID NO: 12345678\nDate of Birth: 01/01/1990';
  const res = extractNIDFields(weirdNid);
  assert.equal(res.fields.idNumber.value, '12345678');
  assert.equal(res.fields.idNumber.needsReview, true);
});

test('extractBirthCertificateFields extracts 17-digit number, exact English names, and normalizes Bengali dates', () => {
  const sampleBC = [
    'Birth and Death Registration',
    'জন্ম নিবন্ধন নম্বর: ২০০৫২৬৯৫৪১২০০০৮৯১',
    'নাম: তানজিম আহমেদ',
    'Name: TANZIM AHMED',
    'জন্ম তারিখ: ১৫/০৮/২০০৫',
    'পিতার নাম: মোঃ আনোয়ার হোসেন',
    "Father's Name: MD. ANOWAR HOSSAIN",
    'মাতার নাম: সালমা খাতুন',
  ].join('\n');

  const res = extractBirthCertificateFields(sampleBC);
  assert.equal(res.fields.idNumber.value, '20052695412000891');
  assert.equal(res.fields.idNumber.needsReview, false);
  assert.equal(res.fields.nameBn.value, 'তানজিম আহমেদ');
  assert.equal(res.fields.nameEn.value, 'TANZIM AHMED');
  assert.equal(res.fields.dob.value, '15/08/2005');
  assert.equal(res.fields.fatherNameEn.value, 'MD. ANOWAR HOSSAIN');
  assert.equal(res.fields.fatherNameEn.isTransliteration, false);
  assert.equal(res.fields.motherNameBn.value, 'সালমা খাতুন');
  assert.equal(res.fields.motherNameEn.isTransliteration, true);
  assert.equal(res.fields.motherNameEn.value, 'Salma Khatun');
});

test('imageProcessing detects blur/glare/document bounds and enhances pixels deterministically', () => {
  const w = 64;
  const h = 64;
  // Flat gray image -> low Laplacian variance -> isBlurry = true
  const flat = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < flat.length; i += 4) {
    flat[i] = 120;
    flat[i + 1] = 120;
    flat[i + 2] = 120;
    flat[i + 3] = 255;
  }
  const flatDiag = analyzeImageDiagnostics(flat, w, h);
  assert.equal(flatDiag.isBlurry, true);
  assert.equal(flatDiag.hasGlare, false);

  // High-contrast rectangular document inside dark border -> sharp & bounds detected
  const card = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inCard = x >= 10 && x <= 53 && y >= 14 && y <= 49;
      const isTextStroke = inCard && y % 6 === 0 && x >= 16 && x <= 46;
      const val = isTextStroke ? 20 : inCard ? 225 : 30;
      card[idx] = val;
      card[idx + 1] = val;
      card[idx + 2] = val;
      card[idx + 3] = 255;
    }
  }
  const cardDiag = analyzeImageDiagnostics(card, w, h);
  assert.equal(cardDiag.isBlurry, false);
  assert.equal(cardDiag.documentDetected, true);
  assert.ok(cardDiag.suggestedCrop !== null);

  const enhanced = enhanceDocumentPixels(card, w, h, {
    brightness: 5,
    contrast: 15,
    sharpness: 30,
    reduceShadows: true,
    autoEnhance: true,
  });
  assert.equal(enhanced.length, card.length);
});
