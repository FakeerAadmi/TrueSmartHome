function rgbToHue(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return { h: Math.round(h), s, l };
}

export async function extractPaletteFromThumbnail(
  thumbnailUrl: string,
): Promise<{ seedHue: number; accentHue: number; seedChroma: number }> {
  const fallback = { seedHue: 268, accentHue: 332, seedChroma: 0.19 };
  if (!thumbnailUrl) return fallback;

  try {
    const proxied = `/api/ytm/thumb?url=${encodeURIComponent(thumbnailUrl)}`;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = proxied;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext('2d');
    if (!ctx) return fallback;

    ctx.drawImage(img, 0, 0, 24, 24);
    const { data } = ctx.getImageData(0, 0, 24, 24);

    // Bucket hues by 15-degree sectors weighted by saturation
    const buckets = new Float32Array(24);
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const { h, s, l } = rgbToHue(r, g, b);
      if (l < 0.08 || l > 0.92 || s < 0.14) continue;
      const bucket = Math.floor((h % 360) / 15);
      buckets[bucket] += s * (1 - Math.abs(l - 0.5));
    }

    let bestBucket = 18;
    let bestScore = -1;
    let secondBucket = 22;
    let secondScore = -1;

    for (let b = 0; b < 24; b++) {
      if (buckets[b] > bestScore) {
        secondScore = bestScore;
        secondBucket = bestBucket;
        bestScore = buckets[b];
        bestBucket = b;
      } else if (buckets[b] > secondScore && Math.abs(b - bestBucket) > 2) {
        secondScore = buckets[b];
        secondBucket = b;
      }
    }

    if (bestScore <= 0) return fallback;

    const seedHue = bestBucket * 15 + 7;
    const accentHue = secondScore > 0 ? secondBucket * 15 + 7 : (seedHue + 52) % 360;
    return { seedHue, accentHue, seedChroma: 0.2 };
  } catch {
    return fallback;
  }
}
