import { useEffect, useState } from 'react';

const RAW_LOGO_PATH = '/assets/aistudio/Logo_Infranexia_cf28bfa6.png';

interface GlyphSlice {
  src: string;
  left: string;
  top: string;
  width: string;
  height: string;
  delay: string;
}

export function InfranexiaLogo() {
  const [glyphs, setGlyphs] = useState<GlyphSlice[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();

    const processImage = () => {
      if (cancelled) return;
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return;

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;
      const orig = new Uint8ClampedArray(data);

      const lumAt = (px: number, py: number) => {
        const idx = (py * w + px) * 4;
        return (orig[idx] + orig[idx + 1] + orig[idx + 2]) / 3;
      };

      // 1. Cleanly remove white background & convert dark lettering to crisp white
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = orig[i];
          const g = orig[i + 1];
          const b = orig[i + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          const sat = mx - mn;
          const lum = (r + g + b) / 3;

          if (mn >= 245 && sat < 16) {
            data[i + 3] = 0;
            continue;
          }

          if (sat >= 18) {
            const t = mn > 165 ? Math.min(1, (255 - mn) / 90) : 1;
            data[i] = t > 0.05 ? Math.min(255, Math.round((r - 255 * (1 - t)) / t)) : r;
            data[i + 1] = t > 0.05 ? Math.min(255, Math.round((g - 255 * (1 - t)) / t)) : g;
            data[i + 2] = t > 0.05 ? Math.min(255, Math.round((b - 255 * (1 - t)) / t)) : b;
            data[i + 3] = Math.round(t * 255);
            continue;
          }

          if (lum <= 140) {
            data[i] = 241;
            data[i + 1] = 246;
            data[i + 2] = 255;
            data[i + 3] = 255;
            continue;
          }

          let nearDark = false;
          for (let dy = -2; dy <= 2 && !nearDark; dy++) {
            for (let dx = -2; dx <= 2 && !nearDark; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && lumAt(nx, ny) < 100) {
                nearDark = true;
              }
            }
          }

          if (nearDark) {
            const alpha = Math.min(255, Math.max(0, Math.round((255 - lum) * 1.15)));
            data[i] = 241;
            data[i + 1] = 246;
            data[i + 2] = 255;
            data[i + 3] = alpha;
          } else {
            const alpha =
              lum > 205 ? Math.min(255, Math.max(0, Math.round(((255 - lum) / 50) * 255))) : 255;
            data[i] = Math.min(255, Math.round(r * 1.06));
            data[i + 1] = Math.min(255, Math.round(g * 1.06));
            data[i + 2] = Math.min(255, Math.round(b * 1.08));
            data[i + 3] = alpha;
          }
        }
      }

      // 2. Find 8-connected opaque glyph components so tilted characters don't clip each other
      const compId = new Int32Array(w * h);
      interface CompMeta {
        id: number;
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        pixels: number[];
      }
      const comps: CompMeta[] = [];
      let nextId = 1;

      const hasInk = (p: number) => data[p * 4 + 3] > 20;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const start = y * w + x;
          if (compId[start] === 0 && hasInk(start)) {
            const id = nextId++;
            const stack = [start];
            compId[start] = id;
            const pixels: number[] = [];
            let minX = x;
            let maxX = x;
            let minY = y;
            let maxY = y;

            while (stack.length) {
              const cur = stack.pop()!;
              pixels.push(cur);
              const cx = cur % w;
              const cy = (cur / w) | 0;
              if (cx < minX) minX = cx;
              if (cx > maxX) maxX = cx;
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;

              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  const nx = cx + dx;
                  const ny = cy + dy;
                  if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                    const ni = ny * w + nx;
                    if (compId[ni] === 0 && hasInk(ni)) {
                      compId[ni] = id;
                      stack.push(ni);
                    }
                  }
                }
              }
            }

            if (pixels.length > 15) {
              comps.push({ id, minX, maxX, minY, maxY, pixels });
            }
          }
        }
      }

      // Sort left-to-right and merge vertically stacked parts (e.g. dot + stem of "i")
      comps.sort((a, b) => a.minX - b.minX);
      const merged: CompMeta[] = [];
      for (const comp of comps) {
        const prev = merged[merged.length - 1];
        if (
          prev &&
          Math.abs(prev.minX - comp.minX) <= 6 &&
          Math.abs(prev.maxX - comp.maxX) <= 6
        ) {
          prev.minX = Math.min(prev.minX, comp.minX);
          prev.maxX = Math.max(prev.maxX, comp.maxX);
          prev.minY = Math.min(prev.minY, comp.minY);
          prev.maxY = Math.max(prev.maxY, comp.maxY);
          for (const p of comp.pixels) prev.pixels.push(p);
        } else {
          merged.push({ ...comp, pixels: [...comp.pixels] });
        }
      }

      // 3. Render each isolated glyph into its own cropped PNG slice
      const slices: GlyphSlice[] = merged.map((comp, idx) => {
        const gw = comp.maxX - comp.minX + 1;
        const gh = comp.maxY - comp.minY + 1;
        const gCanvas = document.createElement('canvas');
        gCanvas.width = gw;
        gCanvas.height = gh;
        const gCtx = gCanvas.getContext('2d');
        if (gCtx) {
          const out = gCtx.createImageData(gw, gh);
          for (const p of comp.pixels) {
            const px = p % w;
            const py = (p / w) | 0;
            const srcIdx = p * 4;
            const dstIdx = ((py - comp.minY) * gw + (px - comp.minX)) * 4;
            out.data[dstIdx] = data[srcIdx];
            out.data[dstIdx + 1] = data[srcIdx + 1];
            out.data[dstIdx + 2] = data[srcIdx + 2];
            out.data[dstIdx + 3] = data[srcIdx + 3];
          }
          gCtx.putImageData(out, 0, 0);
        }

        return {
          src: gCanvas.toDataURL('image/png'),
          left: `${(comp.minX / w) * 100}%`,
          top: `${(comp.minY / h) * 100}%`,
          width: `${(gw / w) * 100}%`,
          height: `${(gh / h) * 100}%`,
          delay: `${(idx * 0.14).toFixed(2)}s`,
        };
      });

      setGlyphs(slices);
    };

    img.onload = processImage;
    img.src = RAW_LOGO_PATH;
    if (img.complete && img.naturalWidth > 0) {
      processImage();
    }

    return () => {
      cancelled = true;
    };
  }, []);

  if (!glyphs) {
    return (
      <img
        id="infranexia-logo"
        className="brand-wordmark"
        src={RAW_LOGO_PATH}
        alt="Logo Infranexia"
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <div id="infranexia-logo" className="brand-wordmark brand-wordmark-stage" role="img" aria-label="Logo Infranexia">
      {glyphs.map((glyph, idx) => (
        <img
          key={idx}
          className="brand-char"
          src={glyph.src}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          style={{
            left: glyph.left,
            top: glyph.top,
            width: glyph.width,
            height: glyph.height,
            animationDelay: glyph.delay,
          }}
        />
      ))}
    </div>
  );
}
