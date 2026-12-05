import {
  DocumentSide,
  DocumentType,
  ExtractionResult,
  OCRProgressState,
} from '../types/document';
import { AIVisionPayload, normalizeAIVisionResult } from './aiDocumentParser';

export interface VisionImageInput {
  side: DocumentSide;
  dataUrl: string;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64Data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('INVALID_IMAGE_DATA');
  }
  return { mimeType: match[1], base64Data: match[2] };
}

export async function runGeminiVisionExtraction(
  documentType: DocumentType,
  images: VisionImageInput[],
  onProgress: (state: OCRProgressState) => void,
  engine: 'fast_scan' | 'gemini_lens' = 'fast_scan'
): Promise<ExtractionResult> {
  const isFast = engine === 'fast_scan';
  onProgress({
    phase: 'recognizing',
    progress: 35,
    statusTextBn: isFast
      ? 'দ্রুত স্ক্যান (Flash-Lite) দিয়ে তথ্য আলাদা করা হচ্ছে...'
      : 'Google Lens AI Vision দিয়ে বাংলা ও ইংরেজি তথ্য বিশ্লেষণ চলছে...',
  });

  const payloadImages = images.map((img) => {
    const { mimeType, base64Data } = parseDataUrl(img.dataUrl);
    return {
      side: img.side,
      mimeType,
      base64Data,
    };
  });

  const response = await fetch('/api/extract-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentType,
      scanMode: isFast ? 'fast' : 'lens',
      images: payloadImages,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as AIVisionPayload & {
    errorCode?: string;
    message?: string;
  };

  if (!response.ok) {
    const err = new Error(data.message || 'AI Vision দিয়ে তথ্য সংগ্রহ ব্যর্থ হয়েছে।');
    (err as Error & { code?: string }).code = data.errorCode || 'AI_VISION_FAILED';
    throw err;
  }

  onProgress({
    phase: 'extracting',
    progress: 90,
    statusTextBn: 'আলাদা আলাদা ক্ষেত্রে তথ্য সাজানো হচ্ছে...',
  });

  return normalizeAIVisionResult(documentType, data, engine);
}
