import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_IMAGES = 2;
const MAX_BASE64_LENGTH = 16 * 1024 * 1024; // ~12 MB decoded

const app = express();
app.use(express.json({ limit: '24mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const bboxSchema = {
  type: Type.ARRAY,
  items: { type: Type.INTEGER },
  description:
    'Optional 4-integer bounding box [ymin, xmin, ymax, xmax] on 0..1000 scale around the value on the image, or empty array [] if unavailable.',
};

const fastFieldItemSchema = {
  type: Type.OBJECT,
  properties: {
    value: {
      type: Type.STRING,
      description: 'Extracted value strictly as printed on the document, or empty string if absent/unreadable.',
    },
    confidence: {
      type: Type.STRING,
      description: 'One of: high, medium, low, not_found',
    },
  },
  required: ['value', 'confidence'],
};

const fastExtractionResponseSchema = {
  type: Type.OBJECT,
  properties: {
    documentDetected: {
      type: Type.BOOLEAN,
      description: 'True if a readable NID card or Birth Registration Certificate is visible in the image.',
    },
    fields: {
      type: Type.OBJECT,
      properties: {
        nameBn: fastFieldItemSchema,
        nameEn: fastFieldItemSchema,
        idNumber: fastFieldItemSchema,
        dob: fastFieldItemSchema,
        fatherNameBn: fastFieldItemSchema,
        fatherNameEn: fastFieldItemSchema,
        motherNameBn: fastFieldItemSchema,
        motherNameEn: fastFieldItemSchema,
      },
      required: [
        'nameBn',
        'nameEn',
        'idNumber',
        'dob',
        'fatherNameBn',
        'fatherNameEn',
        'motherNameBn',
        'motherNameEn',
      ],
    },
  },
  required: ['documentDetected', 'fields'],
};

const lensFieldItemSchema = {
  type: Type.OBJECT,
  properties: {
    value: {
      type: Type.STRING,
      description: 'Extracted value strictly as printed on the document, or empty string if absent/unreadable.',
    },
    confidence: {
      type: Type.STRING,
      description: 'One of: high, medium, low, not_found',
    },
    side: {
      type: Type.STRING,
      description: 'Which uploaded image side contained this field: front or back',
    },
    bbox: bboxSchema,
  },
  required: ['value', 'confidence'],
};

const lensExtractionResponseSchema = {
  type: Type.OBJECT,
  properties: {
    documentDetected: {
      type: Type.BOOLEAN,
      description: 'True if a readable NID card or Birth Registration Certificate is visible in the image.',
    },
    rawText: {
      type: Type.STRING,
      description: 'Complete transcribed text visible on the document(s), preserving Bengali and English lines.',
    },
    fields: {
      type: Type.OBJECT,
      properties: {
        nameBn: lensFieldItemSchema,
        nameEn: lensFieldItemSchema,
        idNumber: lensFieldItemSchema,
        dob: lensFieldItemSchema,
        fatherNameBn: lensFieldItemSchema,
        fatherNameEn: lensFieldItemSchema,
        motherNameBn: lensFieldItemSchema,
        motherNameEn: lensFieldItemSchema,
      },
      required: [
        'nameBn',
        'nameEn',
        'idNumber',
        'dob',
        'fatherNameBn',
        'fatherNameEn',
        'motherNameBn',
        'motherNameEn',
      ],
    },
  },
  required: ['documentDetected', 'rawText', 'fields'],
};

function buildPrompt(documentType: string, sides: string[], scanMode: 'fast' | 'lens'): string {
  const docName =
    documentType === 'nid'
      ? 'Bangladeshi National ID (NID) Card (Smart NID or Old Laminated NID)'
      : 'Bangladeshi Birth Registration Certificate (জন্ম ও মৃত্যু নিবন্ধন সনদ)';

  const baseLines = [
    `Extract ONLY these 8 separated fields from the ${docName} (side(s): ${sides.join(', ')}):`,
    '1. nameBn: Full name in Bengali Unicode (নাম) exactly as printed.',
    '2. nameEn: Full name in English exactly as printed, or "" ("not_found") if absent.',
    documentType === 'nid'
      ? '3. idNumber: NID Number in English digits (0-9) only, preserving all 10/13/17 digits.'
      : '3. idNumber: Birth Registration Number in English digits (0-9) only, preserving all digits.',
    '4. dob: Date of Birth as printed (or DD/MM/YYYY).',
    '5. fatherNameBn: Father name in Bengali Unicode (পিতা / পিতার নাম) as printed.',
    '6. fatherNameEn: Father name in English ONLY if printed in English; else "" ("not_found").',
    '7. motherNameBn: Mother name in Bengali Unicode (মাতা / মাতার নাম) as printed.',
    '8. motherNameEn: Mother name in English ONLY if printed in English; else "" ("not_found").',
    'Rules: Read Bengali Unicode accurately (ঃ, মোঃ, য়, ড়, ঢ়, যুক্তবর্ণ). Strip field labels (নাম:, Name:, পিতা:, Date of Birth:). Never invent or translate missing fields.',
  ];

  if (scanMode === 'lens') {
    baseLines.push(
      'Also return tight normalized bounding box [ymin, xmin, ymax, xmax] (0..1000) and side ("front"|"back") for each found field, plus full visible text in rawText.'
    );
  }

  return baseLines.join('\n');
}

app.post('/api/extract-document', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(500).json({
      errorCode: 'GEMINI_KEY_MISSING',
      message: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে লোকাল OCR মোড ব্যবহার করুন অথবা API key সেট করুন।',
    });
  }

  const body = req.body as {
    documentType?: unknown;
    scanMode?: unknown;
    images?: Array<{ side?: unknown; mimeType?: unknown; base64Data?: unknown }>;
  };

  if (body?.documentType !== 'nid' && body?.documentType !== 'birth_certificate') {
    return res.status(400).json({
      errorCode: 'INVALID_REQUEST',
      message: 'অবৈধ ডকুমেন্টের ধরন।',
    });
  }

  if (
    body?.scanMode !== undefined &&
    body.scanMode !== 'fast' &&
    body.scanMode !== 'lens'
  ) {
    return res.status(400).json({
      errorCode: 'INVALID_REQUEST',
      message: 'অবৈধ স্ক্যান মোড।',
    });
  }

  const scanMode: 'fast' | 'lens' = body?.scanMode === 'lens' ? 'lens' : 'fast';

  if (!Array.isArray(body.images) || body.images.length === 0 || body.images.length > MAX_IMAGES) {
    return res.status(400).json({
      errorCode: 'INVALID_REQUEST',
      message: 'সর্বনিম্ন ১টি এবং সর্বোচ্চ ২টি ছবি পাঠানো যাবে।',
    });
  }

  const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
  const sides: string[] = [];

  for (const img of body.images) {
    const mimeType = typeof img.mimeType === 'string' ? img.mimeType.toLowerCase() : '';
    const base64Data = typeof img.base64Data === 'string' ? img.base64Data : '';
    const side = img.side === 'back' ? 'back' : 'front';

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return res.status(400).json({
        errorCode: 'INVALID_IMAGE',
        message: 'অসমর্থিত ছবির ফরম্যাট।',
      });
    }
    if (!base64Data || base64Data.length > MAX_BASE64_LENGTH) {
      return res.status(400).json({
        errorCode: 'IMAGE_TOO_LARGE',
        message: 'ছবির আকার অনুমোদিত সীমার চেয়ে বড়।',
      });
    }

    sides.push(side);
    parts.push({
      inlineData: {
        mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
        data: base64Data,
      },
    });
  }

  parts.push({ text: buildPrompt(body.documentType, sides, scanMode) });

  try {
    const isFast = scanMode === 'fast';
    const response = await ai.models.generateContent({
      model: isFast ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: isFast ? fastExtractionResponseSchema : lensExtractionResponseSchema,
        thinkingConfig: {
          thinkingLevel: isFast ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
        },
      },
    });

    const jsonText = (response.text ?? '').trim();
    if (!jsonText) {
      return res.status(502).json({
        errorCode: 'EMPTY_RESPONSE',
        message: 'AI Vision কোনো তথ্য ফেরত দেয়নি। অনুগ্রহ করে ছবি স্পষ্ট করে আবার চেষ্টা করুন।',
      });
    }

    const parsed = JSON.parse(jsonText);
    return res.json(parsed);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[extract-document] upstream error:', errMsg.slice(0, 240));
    if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(errMsg)) {
      return res.status(403).json({
        errorCode: 'GEMINI_AUTH_ERROR',
        message: 'Gemini API কী অনুমোদিত নয়। Settings > Secrets থেকে API key যাচাই করুন।',
      });
    }
    if (/429|RESOURCE_EXHAUSTED/i.test(errMsg)) {
      return res.status(429).json({
        errorCode: 'RATE_LIMITED',
        message: 'অনুরোধের সীমা অতিক্রম করেছে। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা লোকাল OCR ব্যবহার করুন।',
      });
    }
    return res.status(500).json({
      errorCode: 'VISION_EXTRACTION_FAILED',
      message: 'ডকুমেন্ট বিশ্লেষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart ID Scanner server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
