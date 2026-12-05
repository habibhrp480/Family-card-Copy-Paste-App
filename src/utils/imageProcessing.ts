import {
  CropRect,
  ImageDiagnostics,
  ProcessingSettings,
} from '../types/document';

export const DEFAULT_PROCESSING_SETTINGS: ProcessingSettings = {
  rotation: 0,
  brightness: 0,
  contrast: 6,
  sharpness: 15,
  reduceShadows: false,
  autoEnhance: false,
  crop: null,
};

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

/**
 * Browser Canvas runner: loads an image URL, applies rotation, crop, and pixel enhancement,
 * and returns a processed Data URL + diagnostics.
 */
export async function processImageInCanvas(
  imageUrl: string,
  settings: ProcessingSettings
): Promise<{ processedDataUrl: string; diagnostics: ImageDiagnostics; width: number; height: number }> {
  const img = await loadImageElement(imageUrl);
  const normRot = ((settings.rotation % 360) + 360) % 360;
  const swapAxes = normRot === 90 || normRot === 270;

  const rotWidth = swapAxes ? img.naturalHeight : img.naturalWidth;
  const rotHeight = swapAxes ? img.naturalWidth : img.naturalHeight;

  // Step 1: Draw rotated image
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rotWidth;
  rotCanvas.height = rotHeight;
  const rotCtx = rotCanvas.getContext('2d', { willReadFrequently: true });
  if (!rotCtx) throw new Error('Canvas 2D context unavailable');

  rotCtx.save();
  rotCtx.translate(rotWidth / 2, rotHeight / 2);
  rotCtx.rotate((normRot * Math.PI) / 180);
  rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  rotCtx.restore();

  // Analyze diagnostics on scaled down rotated image for speed
  const diagScale = Math.min(1, 640 / Math.max(rotWidth, rotHeight));
  const diagW = Math.max(16, Math.round(rotWidth * diagScale));
  const diagH = Math.max(16, Math.round(rotHeight * diagScale));
  const diagCanvas = document.createElement('canvas');
  diagCanvas.width = diagW;
  diagCanvas.height = diagH;
  const diagCtx = diagCanvas.getContext('2d', { willReadFrequently: true });
  if (!diagCtx) throw new Error('Canvas 2D context unavailable');
  diagCtx.drawImage(rotCanvas, 0, 0, diagW, diagH);
  const diagPixels = diagCtx.getImageData(0, 0, diagW, diagH).data;
  const diagnostics = analyzeImageDiagnostics(diagPixels, diagW, diagH);

  // Step 2: Apply crop if set
  const crop = settings.crop;
  const sx = crop ? Math.max(0, Math.round(crop.x * rotWidth)) : 0;
  const sy = crop ? Math.max(0, Math.round(crop.y * rotHeight)) : 0;
  const sw = crop ? Math.max(32, Math.round(crop.width * rotWidth)) : rotWidth;
  const sh = crop ? Math.max(32, Math.round(crop.height * rotHeight)) : rotHeight;

  // Cap max OCR processing dimension at 2200px to keep browser memory responsive
  const maxDim = 2200;
  const outScale = Math.min(1, maxDim / Math.max(sw, sh));
  const outW = Math.max(32, Math.round(sw * outScale));
  const outH = Math.max(32, Math.round(sh * outScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) throw new Error('Canvas 2D context unavailable');
  outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

  // Step 3: Apply contrast/brightness/shadow/sharpening
  const imgData = outCtx.getImageData(0, 0, outW, outH);
  const enhanced = enhanceDocumentPixels(imgData.data, outW, outH, settings);
  imgData.data.set(enhanced);
  outCtx.putImageData(imgData, 0, 0);

  return {
    processedDataUrl: outCanvas.toDataURL('image/jpeg', 0.92),
    diagnostics: { ...diagnostics, width: rotWidth, height: rotHeight },
    width: outW,
    height: outH,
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
