import {
  CropRect,
  ImageDiagnostics,
  ProcessingSettings,
} from '../types/document';

export const DEFAULT_PROCESSING_SETTINGS: ProcessingSettings = {
  rotation: 0,
  brightness: 0,
  contrast: 0,
  sharpness: 0,
  reduceShadows: false,
  autoEnhance: false,
  crop: null,
};

export const AI_MAX_DIMENSION = 1440;
export const AI_JPEG_QUALITY = 0.85;

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDim: number
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 32, height: 32 };
  const scale = Math.min(1, maxDim / Math.max(width, height));
  return {
    width: Math.max(32, Math.round(width * scale)),
    height: Math.max(32, Math.round(height * scale)),
  };
}

function clampByte(val: number): number {
  return val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
}

/**
 * Computes luminance (0..255) array from RGBA pixel buffer.
 */
export function computeLuminance(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const lum = new Float32Array(width * height);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }
  return lum;
}

/**
 * Pure pixel-level diagnostics:
 * - Laplacian variance for blur detection
 * - Specular saturation ratio for glare detection
 * - Mean luminance for low-light warning
 * - Sobel edge boundary projection for automatic document crop
 */
export function analyzeImageDiagnostics(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): ImageDiagnostics {
  const lum = computeLuminance(rgba, width, height);
  const totalPixels = width * height;

  let sumLum = 0;
  let clippedWhitePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const v = lum[i];
    sumLum += v;
    if (v >= 253) clippedWhitePixels++;
  }

  const meanBrightness = totalPixels > 0 ? sumLum / totalPixels : 128;
  const glareRatio = totalPixels > 0 ? clippedWhitePixels / totalPixels : 0;

  // Laplacian variance on interior pixels
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap =
        lum[idx - width] +
        lum[idx + width] +
        lum[idx - 1] +
        lum[idx + 1] -
        4 * lum[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const blurScore = lapCount > 0 ? lapSqSum / lapCount - lapMean * lapMean : 0;

  const suggestedCrop = detectDocumentBoundsFromLum(lum, width, height);
  const skewAngle = estimateSkewFromLum(lum, width, height);

  // Genuine specular glare occurs when image is heavily overexposed (>72% clipped white)
  // or has localized bright clipped spots (>12%) alongside low-contrast/blurry regions.
  const hasGlare = glareRatio > 0.72 || (glareRatio > 0.12 && blurScore < 85);

  return {
    width,
    height,
    blurScore: Math.round(blurScore * 10) / 10,
    isBlurry: blurScore < 65,
    glareRatio: Math.round(glareRatio * 1000) / 1000,
    hasGlare,
    meanBrightness: Math.round(meanBrightness),
    isLowLight: meanBrightness < 70,
    documentDetected: suggestedCrop !== null,
    suggestedCrop,
    skewAngle,
  };
}

/**
 * Sobel edge projection to locate document bounding box against surrounding desk/background.
 */
export function detectDocumentBoundsFromLum(
  lum: Float32Array,
  width: number,
  height: number
): CropRect | null {
  if (width < 32 || height < 32) return null;

  const rowEnergy = new Float32Array(height);
  const colEnergy = new Float32Array(width);

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const gx =
        -lum[row - width + x - 1] +
        lum[row - width + x + 1] -
        2 * lum[row + x - 1] +
        2 * lum[row + x + 1] -
        lum[row + width + x - 1] +
        lum[row + width + x + 1];
      const gy =
        -lum[row - width + x - 1] -
        2 * lum[row - width + x] -
        lum[row - width + x + 1] +
        lum[row + width + x - 1] +
        2 * lum[row + width + x] +
        lum[row + width + x + 1];
      const mag = Math.abs(gx) + Math.abs(gy);
      if (mag > 90) {
        rowEnergy[y] += mag;
        colEnergy[x] += mag;
      }
    }
  }

  let maxRow = 0;
  let maxCol = 0;
  for (let y = 0; y < height; y++) if (rowEnergy[y] > maxRow) maxRow = rowEnergy[y];
  for (let x = 0; x < width; x++) if (colEnergy[x] > maxCol) maxCol = colEnergy[x];

  if (maxRow === 0 || maxCol === 0) return null;

  const rowThresh = maxRow * 0.14;
  const colThresh = maxCol * 0.14;

  let top = 0;
  while (top < height - 1 && rowEnergy[top] < rowThresh) top++;
  let bottom = height - 1;
  while (bottom > top && rowEnergy[bottom] < rowThresh) bottom--;

  let left = 0;
  while (left < width - 1 && colEnergy[left] < colThresh) left++;
  let right = width - 1;
  while (right > left && colEnergy[right] < colThresh) right--;

  const padX = Math.round(width * 0.015);
  const padY = Math.round(height * 0.015);
  left = Math.max(0, left - padX);
  top = Math.max(0, top - padY);
  right = Math.min(width - 1, right + padX);
  bottom = Math.min(height - 1, bottom + padY);

  const cropW = (right - left) / width;
  const cropH = (bottom - top) / height;

  // Reject degenerate tiny boxes or full-frame no-op crops
  if (cropW < 0.22 || cropH < 0.22) return null;
  if (cropW > 0.97 && cropH > 0.97) return null;

  return {
    x: Number((left / width).toFixed(3)),
    y: Number((top / height).toFixed(3)),
    width: Number(cropW.toFixed(3)),
    height: Number(cropH.toFixed(3)),
  };
}

function estimateSkewFromLum(lum: Float32Array, width: number, height: number): number {
  let horizScore = 0;
  let vertScore = 0;
  for (let y = 1; y < height - 1; y += 2) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 2) {
      const gx = Math.abs(lum[row + x + 1] - lum[row + x - 1]);
      const gy = Math.abs(lum[row + width + x] - lum[row - width + x]);
      horizScore += gy;
      vertScore += gx;
    }
  }
  if (vertScore > horizScore * 1.45) {
    return 90;
  }
  return 0;
}

/**
 * Enhances document legibility in-place on a copy of pixel data:
 * - Shadow/illumination flattening
 * - Brightness & contrast stretch
 * - Unsharp mask sharpening
 */
export function enhanceDocumentPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  settings: Pick<ProcessingSettings, 'brightness' | 'contrast' | 'sharpness' | 'reduceShadows' | 'autoEnhance'>
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(source.length);
  const total = width * height;

  // Compute local coarse illumination map if shadow reduction is enabled
  let coarseBg: Float32Array | null = null;
  if (settings.reduceShadows) {
    const block = Math.max(8, Math.floor(Math.min(width, height) / 14));
    const gridW = Math.ceil(width / block);
    const gridH = Math.ceil(height / block);
    const gridMax = new Float32Array(gridW * gridH);

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        let localMax = 100;
        const yEnd = Math.min(height, (gy + 1) * block);
        const xEnd = Math.min(width, (gx + 1) * block);
        for (let y = gy * block; y < yEnd; y += 2) {
          for (let x = gx * block; x < xEnd; x += 2) {
            const idx = (y * width + x) * 4;
            const l = 0.299 * source[idx] + 0.587 * source[idx + 1] + 0.114 * source[idx + 2];
            if (l > localMax) localMax = l;
          }
        }
        gridMax[gy * gridW + gx] = localMax;
      }
    }

    coarseBg = new Float32Array(total);
    for (let y = 0; y < height; y++) {
      const gy = Math.min(gridH - 1, Math.floor(y / block));
      for (let x = 0; x < width; x++) {
        const gx = Math.min(gridW - 1, Math.floor(x / block));
        coarseBg[y * width + x] = gridMax[gy * gridW + gx];
      }
    }
  }

  const contrastVal = settings.autoEnhance ? settings.contrast + 12 : settings.contrast;
  const contrastFactor = (259 * (contrastVal + 255)) / (255 * (259 - Math.min(250, contrastVal)));
  const brightnessOffset = settings.brightness * 1.4;

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    let r = source[p];
    let g = source[p + 1];
    let b = source[p + 2];

    if (coarseBg) {
      const bg = Math.max(90, coarseBg[i]);
      const scale = Math.min(1.65, 240 / bg);
      r = r * (0.45 + 0.55 * scale);
      g = g * (0.45 + 0.55 * scale);
      b = b * (0.45 + 0.55 * scale);
    }

    r = contrastFactor * (r - 128) + 128 + brightnessOffset;
    g = contrastFactor * (g - 128) + 128 + brightnessOffset;
    b = contrastFactor * (b - 128) + 128 + brightnessOffset;

    out[p] = clampByte(r);
    out[p + 1] = clampByte(g);
    out[p + 2] = clampByte(b);
    out[p + 3] = source[p + 3];
  }

  // Unsharp mask sharpening
  const sharpAmount = (settings.sharpness / 100) * 0.85;
  if (sharpAmount > 0.05 && width > 4 && height > 4) {
    const copy = new Uint8ClampedArray(out);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const avgNeighbor =
            (copy[idx - 4 + c] +
              copy[idx + 4 + c] +
              copy[idx - width * 4 + c] +
              copy[idx + width * 4 + c]) *
            0.25;
          out[idx + c] = clampByte(center + sharpAmount * (center - avgNeighbor));
        }
      }
    }
  }

  return out;
}

function drawRotated(
  img: HTMLImageElement,
  rotationDeg: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const normRot = ((rotationDeg % 360) + 360) % 360;
  const swapAxes = normRot === 90 || normRot === 270;
  const width = swapAxes ? img.naturalHeight : img.naturalWidth;
  const height = swapAxes ? img.naturalWidth : img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((normRot * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();

  return { canvas, width, height };
}

function measureCanvasDiagnostics(
  sourceCanvas: HTMLCanvasElement,
  naturalW: number,
  naturalH: number
): ImageDiagnostics {
  const diagDims = computeScaledDimensions(naturalW, naturalH, 640);
  const diagCanvas = document.createElement('canvas');
  diagCanvas.width = diagDims.width;
  diagCanvas.height = diagDims.height;
  const diagCtx = diagCanvas.getContext('2d', { willReadFrequently: true });
  if (!diagCtx) throw new Error('Canvas 2D context unavailable');
  diagCtx.drawImage(sourceCanvas, 0, 0, diagDims.width, diagDims.height);
  const diagPixels = diagCtx.getImageData(0, 0, diagDims.width, diagDims.height).data;
  const diag = analyzeImageDiagnostics(diagPixels, diagDims.width, diagDims.height);
  return { ...diag, width: naturalW, height: naturalH };
}

/**
 * Browser Canvas runner: loads an image URL, optionally auto-detects skew/crop in a single pass,
 * generates a high-clarity preview/OCR Data URL plus an <=1440px JPEG Data URL optimized for AI.
 */
export async function processImageInCanvas(
  imageUrl: string,
  settings: ProcessingSettings,
  options?: { autoDetectLayout?: boolean }
): Promise<{
  processedDataUrl: string;
  aiOptimizedDataUrl: string;
  diagnostics: ImageDiagnostics;
  appliedSettings: ProcessingSettings;
  width: number;
  height: number;
}> {
  const img = await loadImageElement(imageUrl);
  let appliedSettings: ProcessingSettings = { ...settings };

  let rotated = drawRotated(img, appliedSettings.rotation);
  let diagnostics = measureCanvasDiagnostics(rotated.canvas, rotated.width, rotated.height);

  if (options?.autoDetectLayout) {
    if (diagnostics.skewAngle === 90) {
      appliedSettings = {
        ...appliedSettings,
        rotation: ((appliedSettings.rotation + 90) % 360 + 360) % 360,
      };
      rotated = drawRotated(img, appliedSettings.rotation);
      diagnostics = measureCanvasDiagnostics(rotated.canvas, rotated.width, rotated.height);
    }
    if (diagnostics.suggestedCrop) {
      appliedSettings = {
        ...appliedSettings,
        crop: diagnostics.suggestedCrop,
      };
    }
  }

  const crop = appliedSettings.crop;
  const sx = crop ? Math.max(0, Math.round(crop.x * rotated.width)) : 0;
  const sy = crop ? Math.max(0, Math.round(crop.y * rotated.height)) : 0;
  const sw = crop ? Math.max(32, Math.round(crop.width * rotated.width)) : rotated.width;
  const sh = crop ? Math.max(32, Math.round(crop.height * rotated.height)) : rotated.height;

  const outDims = computeScaledDimensions(sw, sh, 2200);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outDims.width;
  outCanvas.height = outDims.height;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) throw new Error('Canvas 2D context unavailable');
  outCtx.drawImage(rotated.canvas, sx, sy, sw, sh, 0, 0, outDims.width, outDims.height);

  const needsPixelEnhancement =
    appliedSettings.brightness !== 0 ||
    appliedSettings.contrast !== 0 ||
    appliedSettings.sharpness !== 0 ||
    appliedSettings.reduceShadows ||
    appliedSettings.autoEnhance;

  if (needsPixelEnhancement) {
    const imgData = outCtx.getImageData(0, 0, outDims.width, outDims.height);
    const enhanced = enhanceDocumentPixels(
      imgData.data,
      outDims.width,
      outDims.height,
      appliedSettings
    );
    imgData.data.set(enhanced);
    outCtx.putImageData(imgData, 0, 0);
  }

  const processedDataUrl = outCanvas.toDataURL('image/jpeg', 0.9);

  // Produce a lightweight <=1440px JPEG for fast AI Vision / Flash-Lite uploads
  const aiDims = computeScaledDimensions(outDims.width, outDims.height, AI_MAX_DIMENSION);
  let aiOptimizedDataUrl = processedDataUrl;
  if (aiDims.width !== outDims.width || aiDims.height !== outDims.height || !needsPixelEnhancement) {
    const aiCanvas = document.createElement('canvas');
    aiCanvas.width = aiDims.width;
    aiCanvas.height = aiDims.height;
    const aiCtx = aiCanvas.getContext('2d');
    if (aiCtx) {
      aiCtx.drawImage(outCanvas, 0, 0, aiDims.width, aiDims.height);
      aiOptimizedDataUrl = aiCanvas.toDataURL('image/jpeg', AI_JPEG_QUALITY);
    }
  }

  return {
    processedDataUrl,
    aiOptimizedDataUrl,
    diagnostics,
    appliedSettings,
    width: outDims.width,
    height: outDims.height,
  };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
    img.src = src;
  });
}
