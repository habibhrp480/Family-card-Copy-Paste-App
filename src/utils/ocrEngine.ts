import { createWorker, OEM, PSM, Worker } from 'tesseract.js';
import { OCRProgressState } from '../types/document';
import { OCRLine } from './nidExtractor';

let activeWorker: Worker | null = null;
let loadedLangKey: string | null = null;

export interface OCRRunResult {
  text: string;
  lines: OCRLine[];
  confidence: number;
}

export async function runLocalOCR(
  imageSource: string,
  onProgress: (state: OCRProgressState) => void,
  langs: string[] = ['ben', 'eng']
): Promise<OCRRunResult> {
  const langKey = langs.join('+');

  try {
    if (!activeWorker || loadedLangKey !== langKey) {
      if (activeWorker) {
        await activeWorker.terminate();
        activeWorker = null;
      }

      onProgress({
        phase: 'loading_language',
        progress: 5,
        statusTextBn: 'বাংলা ও ইংরেজি OCR ভাষা মডেল ডাউনলোড হচ্ছে (প্রথমবার কিছু সময় লাগতে পারে)...',
      });

      activeWorker = await createWorker(langs, OEM.LSTM_ONLY, {
        cacheMethod: 'write',
        logger: (msg) => {
          const pct = Math.min(100, Math.max(0, Math.round((msg.progress ?? 0) * 100)));
          const status = msg.status?.toLowerCase() ?? '';
          if (status.includes('loading') || status.includes('fetch')) {
            onProgress({
              phase: 'loading_language',
              progress: Math.max(5, pct),
              statusTextBn: 'বাংলা ও ইংরেজি OCR ভাষা ফাইল লোড হচ্ছে...',
            });
          } else if (status.includes('initializing')) {
            onProgress({
              phase: 'initializing',
              progress: Math.max(25, pct),
              statusTextBn: 'OCR ইঞ্জিন প্রস্তুত করা হচ্ছে...',
            });
          } else if (status.includes('recognizing')) {
            onProgress({
              phase: 'recognizing',
              progress: pct,
              statusTextBn: `ডকুমেন্ট থেকে লেখা পড়া হচ্ছে (${pct}%)...`,
            });
          }
        },
        errorHandler: () => {
          // Handled in catch block without leaking personal data
        },
      });

      await activeWorker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        preserve_interword_spaces: '1',
      });

      loadedLangKey = langKey;
    }

    onProgress({
      phase: 'recognizing',
      progress: 15,
      statusTextBn: 'ডকুমেন্ট বিশ্লেষণ শুরু হচ্ছে...',
    });

    const result = await activeWorker.recognize(
      imageSource,
      { rotateAuto: true },
      { text: true, blocks: true }
    );

    const lines: OCRLine[] = [];
    if (result.data.blocks) {
      for (const block of result.data.blocks) {
        for (const para of block.paragraphs) {
          for (const line of para.lines) {
            const trimmed = line.text.trim();
            if (trimmed) {
              lines.push({
                text: trimmed,
                confidence: Math.round(line.confidence ?? result.data.confidence ?? 0),
              });
            }
          }
        }
      }
    }

    return {
      text: result.data.text ?? '',
      lines,
      confidence: Math.round(result.data.confidence ?? 0),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/network|fetch|traineddata|load/i.test(message)) {
      throw new Error('OCR_LANGUAGE_FAILED');
    }
    throw new Error('OCR_FAILED');
  }
}

export async function terminateOCRWorker(): Promise<void> {
  if (activeWorker) {
    try {
      await activeWorker.terminate();
    } catch {
      // Ignore cleanup errors
    } finally {
      activeWorker = null;
      loadedLangKey = null;
    }
  }
}
