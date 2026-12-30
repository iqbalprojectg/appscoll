import { FIELD_LIMITS } from '../types';

export interface GeoStampInfo {
  coordsText: string; // e.g. "-6.208763, 106.845599"
  addressText: string; // street name / resolved address
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  errorMessage?: string;
}

export interface StampMetadata {
  capturedAtText: string;
  methodLabel: string;
  coordsText: string;
  addressText: string;
  billRef: string;
}

export function formatStampTimestamp(date = new Date()): string {
  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace(/\./g, ':');

  // Detect Indonesian timezone label neatly if applicable
  const offsetMin = -date.getTimezoneOffset();
  let tz = '';
  if (offsetMin === 420) tz = ' WIB';
  else if (offsetMin === 480) tz = ' WITA';
  else if (offsetMin === 540) tz = ' WIT';

  return `${datePart} · ${timePart}${tz}`;
}

async function reverseGeocodeNominatim(lat: number, lng: number): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lng))}&zoom=18&addressdetails=1&accept-language=id`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return '';
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        pedestrian?: string;
        house_number?: string;
        neighbourhood?: string;
        suburb?: string;
        village?: string;
        city_district?: string;
        city?: string;
        town?: string;
        county?: string;
        state?: string;
      };
    };

    const addr = data.address;
    if (addr) {
      const street = [addr.road || addr.pedestrian, addr.house_number ? `No. ${addr.house_number}` : '']
        .filter(Boolean)
        .join(' ');
      const localArea = addr.neighbourhood || addr.suburb || addr.village || addr.city_district || '';
      const city = addr.city || addr.town || addr.county || '';
      const parts = [street, localArea, city, addr.state].filter(Boolean);
      if (parts.length > 0) {
        return parts.join(', ').slice(0, FIELD_LIMITS.photoAddress);
      }
    }
    if (data.display_name) {
      return data.display_name.slice(0, FIELD_LIMITS.photoAddress);
    }
    return '';
  } catch {
    return '';
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchCurrentGeoStamp(): Promise<GeoStampInfo> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      coordsText: '',
      addressText: '',
      lat: null,
      lng: null,
      accuracyMeters: null,
      status: 'error',
      errorMessage: 'Browser perangkat tidak mendukung GPS.',
    };
  }

  return new Promise<GeoStampInfo>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const coordsText = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        const accuracyMeters = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;
        const addressText = await reverseGeocodeNominatim(lat, lng);
        resolve({
          coordsText,
          addressText,
          lat,
          lng,
          accuracyMeters,
          status: 'ready',
        });
      },
      (err) => {
        let errorMessage = 'Tidak dapat mengambil lokasi GPS saat ini.';
        if (err.code === err.PERMISSION_DENIED) {
          errorMessage = 'Izin lokasi ditolak. Anda tetap bisa melampirkan foto atau isi nama jalan manual.';
        } else if (err.code === err.TIMEOUT) {
          errorMessage = 'Sinyal GPS terlalu lama merespons. Coba muat ulang lokasi.';
        }
        resolve({
          coordsText: '',
          addressText: '',
          lat: null,
          lng: null,
          accuracyMeters: null,
          status: 'error',
          errorMessage,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(`${clipped}...`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped !== rest ? `${clipped}...` : rest);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawStampedCanvas(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  meta: StampMetadata,
  maxDim: number
): HTMLCanvasElement {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(1, maxDim / Math.max(safeW, safeH));
  const targetW = Math.max(320, Math.round(safeW * scale));
  const targetH = Math.max(240, Math.round(safeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(source, 0, 0, targetW, targetH);

  // Typography sized proportionally to image width
  const padX = Math.round(targetW * 0.032);
  const padY = Math.round(targetH * 0.025);
  const titleSize = Math.max(14, Math.round(targetW * 0.028));
  const bodySize = Math.max(12, Math.round(targetW * 0.022));
  const lineGap = Math.round(bodySize * 1.38);
  const textMaxW = targetW - padX * 2;

  ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const addressLines = meta.addressText
    ? wrapCanvasText(ctx, meta.addressText, textMaxW, 2)
    : ['Lokasi jalan tidak tersedia'];

  const detailLines: string[] = [];
  if (meta.coordsText) detailLines.push(`GPS: ${meta.coordsText}`);
  if (meta.billRef) detailLines.push(meta.billRef);

  const barHeight =
    padY * 2 +
    Math.round(titleSize * 1.4) +
    addressLines.length * lineGap +
    (detailLines.length > 0 ? Math.round(lineGap * 0.95) : 0);

  // Dark legible gradient footer overlay
  const grad = ctx.createLinearGradient(0, targetH - barHeight - 24, 0, targetH);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  grad.addColorStop(0.28, 'rgba(15, 23, 42, 0.72)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, targetH - barHeight - 24, targetW, barHeight + 24);

  // Thin crisp teal indicator line above metadata text
  const accentTop = targetH - barHeight + Math.round(padY * 0.45);
  ctx.fillStyle = '#2dd4bf';
  ctx.fillRect(padX, accentTop, Math.min(36, targetW * 0.06), 3);

  let cursorY = accentTop + titleSize + 6;

  // Date & Time + Visit Method
  ctx.font = `700 ${titleSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(meta.capturedAtText, padX, cursorY);

  const methodWidth = ctx.measureText(meta.methodLabel).width;
  if (methodWidth + ctx.measureText(meta.capturedAtText).width + padX * 3 < targetW) {
    ctx.font = `600 ${bodySize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#99f6e4';
    const badgeW = ctx.measureText(meta.methodLabel).width;
    ctx.fillText(meta.methodLabel, targetW - padX - badgeW, cursorY);
  }

  cursorY += lineGap;

  // Street address lines
  ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillStyle = '#f1f5f9';
  for (const line of addressLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += lineGap;
  }

  // GPS coordinates & bill reference
  if (detailLines.length > 0) {
    ctx.font = `400 ${Math.max(11, Math.round(bodySize * 0.9))}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = '#cbd5e1';
    const joined = detailLines.join('  ·  ');
    const [single] = wrapCanvasText(ctx, joined, textMaxW, 1);
    if (single) ctx.fillText(single, padX, cursorY);
  }

  return canvas;
}

function encodeWithinLimit(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  meta: StampMetadata
): string {
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1024, quality: 0.72 },
    { maxDim: 960, quality: 0.58 },
    { maxDim: 800, quality: 0.5 },
    { maxDim: 640, quality: 0.45 },
  ];

  for (const attempt of attempts) {
    const canvas = drawStampedCanvas(source, srcWidth, srcHeight, meta, attempt.maxDim);
    const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
    if (dataUrl.length <= FIELD_LIMITS.photoDataUrl - 5000) {
      return dataUrl;
    }
  }
  const fallback = drawStampedCanvas(source, srcWidth, srcHeight, meta, 560);
  return fallback.toDataURL('image/jpeg', 0.4);
}

export function captureStampedFromVideo(video: HTMLVideoElement, meta: StampMetadata): string {
  const w = video.videoWidth || 1280;
  const h = video.videoHeight || 720;
  return encodeWithinLimit(video, w, h, meta);
}

export async function stampImageFile(file: File, meta: StampMetadata): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });
    return encodeWithinLimit(img, img.naturalWidth || img.width, img.naturalHeight || img.height, meta);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
