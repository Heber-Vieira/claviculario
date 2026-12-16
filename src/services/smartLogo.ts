import { useEffect, useState } from 'react';

export interface SmartLogoResult {
  src: string;
  isDarkLogo: boolean;
}

const processedCache = new Map<string, SmartLogoResult>();

function isNearWhite(r: number, g: number, b: number, a: number): boolean {
  if (a < 16) return true;
  return r >= 232 && g >= 232 && b >= 232;
}

function isSoftWhiteEdge(r: number, g: number, b: number): boolean {
  return r >= 210 && g >= 210 && b >= 210;
}

export async function processSmartLogo(rawSrc: string): Promise<SmartLogoResult> {
  const cached = processedCache.get(rawSrc);
  if (cached) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve({ src: rawSrc, isDarkLogo: false });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        // Check if borders are predominantly near-white opaque pixels
        let borderSamples = 0;
        let whiteBorderSamples = 0;
        for (let x = 0; x < width; x++) {
          for (const y of [0, height - 1]) {
            const idx = (y * width + x) * 4;
            borderSamples++;
            if (isNearWhite(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
              whiteBorderSamples++;
            }
          }
        }
        for (let y = 0; y < height; y++) {
          for (const x of [0, width - 1]) {
            const idx = (y * width + x) * 4;
            borderSamples++;
            if (isNearWhite(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
              whiteBorderSamples++;
            }
          }
        }

        const shouldStripWhiteBorder =
          borderSamples > 0 && whiteBorderSamples / borderSamples >= 0.45;

        if (shouldStripWhiteBorder) {
          const visited = new Uint8Array(width * height);
          const queue = new Int32Array(width * height);
          let head = 0;
          let tail = 0;

          const enqueueIfWhite = (x: number, y: number) => {
            if (x < 0 || x >= width || y < 0 || y >= height) return;
            const p = y * width + x;
            if (visited[p]) return;
            const idx = p * 4;
            if (isNearWhite(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
              visited[p] = 1;
              queue[tail++] = p;
            }
          };

          for (let x = 0; x < width; x++) {
            enqueueIfWhite(x, 0);
            enqueueIfWhite(x, height - 1);
          }
          for (let y = 0; y < height; y++) {
            enqueueIfWhite(0, y);
            enqueueIfWhite(width - 1, y);
          }

          while (head < tail) {
            const p = queue[head++];
            const idx = p * 4;
            data[idx + 3] = 0;
            const x = p % width;
            const y = (p - x) / width;

            const neighbors = [
              [x + 1, y],
              [x - 1, y],
              [x, y + 1],
              [x, y - 1],
            ];
            for (const [nx, ny] of neighbors) {
              if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
              const np = ny * width + nx;
              if (visited[np]) continue;
              const nIdx = np * 4;
              if (isNearWhite(data[nIdx], data[nIdx + 1], data[nIdx + 2], data[nIdx + 3])) {
                visited[np] = 1;
                queue[tail++] = np;
              } else if (isSoftWhiteEdge(data[nIdx], data[nIdx + 1], data[nIdx + 2])) {
                visited[np] = 1;
                data[nIdx + 3] = Math.min(data[nIdx + 3], 95);
              }
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        // Compute tight bounding box & luminance of visible pixels
        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;
        let lumSum = 0;
        let visibleCount = 0;

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const a = data[idx + 3];
            if (a > 16) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              const r = data[idx] / 255;
              const g = data[idx + 1] / 255;
              const b = data[idx + 2] / 255;
              lumSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
              visibleCount++;
            }
          }
        }

        if (maxX < minX || maxY < minY || visibleCount === 0) {
          resolve({ src: rawSrc, isDarkLogo: false });
          return;
        }

        const cropW = maxX - minX + 1;
        const cropH = maxY - minY + 1;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = cropW;
        outCanvas.height = cropH;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          resolve({ src: rawSrc, isDarkLogo: false });
          return;
        }
        outCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);

        const avgLum = lumSum / visibleCount;
        const result: SmartLogoResult = {
          src: outCanvas.toDataURL('image/png'),
          isDarkLogo: avgLum < 0.34,
        };
        processedCache.set(rawSrc, result);
        resolve(result);
      } catch {
        resolve({ src: rawSrc, isDarkLogo: false });
      }
    };
    img.onerror = () => resolve({ src: rawSrc, isDarkLogo: false });
    img.src = rawSrc;
  });
}

export function useSmartLogo(rawSrc?: string | null): SmartLogoResult | null {
  const [result, setResult] = useState<SmartLogoResult | null>(() =>
    rawSrc ? processedCache.get(rawSrc) ?? { src: rawSrc, isDarkLogo: false } : null,
  );

  useEffect(() => {
    if (!rawSrc) {
      setResult(null);
      return;
    }
    let active = true;
    void processSmartLogo(rawSrc).then((processed) => {
      if (active) setResult(processed);
    });
    return () => {
      active = false;
    };
  }, [rawSrc]);

  return result;
}
