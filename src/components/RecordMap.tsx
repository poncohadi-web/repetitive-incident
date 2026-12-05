import { useEffect, useState } from 'react';

const RAW_MAP_PATH = '/assets/aistudio/Untitled_Design__1__2bc827bc.png';

interface MapLayers {
  baseSrc: string;
  glowSrcs: Array<{ src: string; color: string; delay: string }>;
}

const ISLAND_GLOW_META = [
  { color: '#ff6a2b', delay: '0s' },    // Sumatra (Oranye)
  { color: '#22c55e', delay: '-4.8s' }, // Jawa - Bali - Nusra (Hijau)
  { color: '#38bdf8', delay: '-3.6s' }, // Kalimantan (Biru)
  { color: '#f43f8e', delay: '-2.4s' }, // Sulawesi (Merah muda)
  { color: '#22d3ee', delay: '-1.2s' }, // Maluku - Papua (Cyan)
];

const MAP_POINTS = [
  { left: '17.74%', top: '27.00%', color: '#ff7a3d', delay: '0s' },    // Sumatra (Oranye)
  { left: '32.61%', top: '58.26%', color: '#22c55e', delay: '-4.8s' }, // Jawa - Bali (Hijau)
  { left: '36.78%', top: '31.27%', color: '#38bdf8', delay: '-3.6s' }, // Kalimantan (Biru)
  { left: '57.30%', top: '30.99%', color: '#f43f8e', delay: '-2.4s' }, // Sulawesi (Merah muda)
  { left: '77.39%', top: '36.09%', color: '#22d3ee', delay: '-1.2s' }, // Maluku - Papua (Cyan)
];

function classifyIsland(r: number, g: number, b: number, x: number): number {
  if (b > r + 30 && b >= g - 10) {
    return x < 340 ? 2 : 4;
  }

  const centroids: Array<[number, [number, number, number]]> = [
    [0, [251, 87, 28]],
    [1, [21, 156, 88]],
    [3, [214, 29, 98]],
  ];

  let bestIdx = 0;
  let bestDist = Infinity;
  for (const [idx, [cr, cg, cb]] of centroids) {
    const dist = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

export function RecordMap() {
  const [layers, setLayers] = useState<MapLayers | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();

    const processImage = () => {
      if (cancelled) return;
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return;

      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = w;
      baseCanvas.height = h;
      const baseCtx = baseCanvas.getContext('2d');
      if (!baseCtx) return;

      baseCtx.drawImage(img, 0, 0);
      const baseImg = baseCtx.getImageData(0, 0, w, h);
      const data = baseImg.data;

      const islandBuffers = Array.from({ length: 5 }, () => new Uint8ClampedArray(data.length));

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const mn = Math.min(r, g, b);
          const mx = Math.max(r, g, b);
          const sat = mx - mn;
          const lum = (r + g + b) / 3;

          if ((lum >= 222 && sat < 24) || mn >= 235) {
            data[i + 3] = 0;
            continue;
          }

          let outR = r;
          let outG = g;
          let outB = b;
          let outA = 255;

          if (mn > 150) {
            const t = Math.min(1, Math.max(0, (232 - mn) / 82));
            if (t <= 0.04) {
              data[i + 3] = 0;
              continue;
            }
            outR = Math.min(255, Math.max(0, Math.round((r - 255 * (1 - t)) / t)));
            outG = Math.min(255, Math.max(0, Math.round((g - 255 * (1 - t)) / t)));
            outB = Math.min(255, Math.max(0, Math.round((b - 255 * (1 - t)) / t)));
            outA = Math.round(t * 255);
          }

          data[i] = outR;
          data[i + 1] = outG;
          data[i + 2] = outB;
          data[i + 3] = outA;

          const idx = classifyIsland(outR, outG, outB, x);
          const target = islandBuffers[idx];
          target[i] = outR;
          target[i + 1] = outG;
          target[i + 2] = outB;
          target[i + 3] = outA;
        }
      }

      baseCtx.putImageData(baseImg, 0, 0);
      const baseSrc = baseCanvas.toDataURL('image/png');

      const glowSrcs = islandBuffers.map((buf, idx) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const cCtx = c.getContext('2d');
        if (cCtx) {
          cCtx.putImageData(new ImageData(buf, w, h), 0, 0);
        }
        return {
          src: c.toDataURL('image/png'),
          color: ISLAND_GLOW_META[idx].color,
          delay: ISLAND_GLOW_META[idx].delay,
        };
      });

      setLayers({ baseSrc, glowSrcs });
    };

    img.onload = processImage;
    img.src = RAW_MAP_PATH;
    if (img.complete && img.naturalWidth > 0) {
      processImage();
    }

    return () => {
      cancelled = true;
    };
  }, []);

  if (!layers) return null;

  return (
    <div className="record-map" aria-hidden="true">
      <div className="record-map-stage">
        <img
          className="record-map-base"
          src={layers.baseSrc}
          alt="Peta Sebaran Area Indonesia"
          referrerPolicy="no-referrer"
        />
        {layers.glowSrcs.map((layer, idx) => (
          <img
            key={idx}
            className="record-map-glow"
            src={layer.src}
            alt=""
            referrerPolicy="no-referrer"
            style={{
              ['--glow-color' as string]: layer.color,
              animationDelay: layer.delay,
            }}
          />
        ))}
        {MAP_POINTS.map((pt, idx) => (
          <span
            key={idx}
            className="map-point"
            style={{
              left: pt.left,
              top: pt.top,
              color: pt.color,
              animationDelay: pt.delay,
            }}
          />
        ))}
      </div>
    </div>
  );
}
