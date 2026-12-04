import type { PrintZone } from './catalog';

export type SampleSetId = 'atelier-nord' | 'de-vos-koffie' | 'maison-lumiere';

export interface TraceSettings {
    threshold: number; // 20..235
    invert: boolean;
    despeckle: number; // 0..12
    smoothing: number; // 0..3
}

export const DEFAULT_TRACE_SETTINGS: TraceSettings = {
    threshold: 145,
    invert: false,
    despeckle: 2,
    smoothing: 1,
};

export interface OriginalFilePayload {
    name: string;
    mimeType: string;
    bytes: Uint8Array;
}

export interface TraceSourcePayload {
    dataUrl: string;
    fileName: string;
    settings: TraceSettings;
}

export interface ArtworkAsset {
    id: string;
    fileName: string;
    isRaster: boolean;
    mimeType: string;
    naturalWidth: number;
    naturalHeight: number;
    aspectRatio: number;
    image: HTMLImageElement;
    maskCanvas: HTMLCanvasElement;
    isSample: boolean;
    sampleId?: SampleSetId;
    sampleZone?: PrintZone;
    dataUrl?: string;
    originalFile?: OriginalFilePayload;
    traceSource?: TraceSourcePayload;
    pathCount?: number;
}

export interface SampleSetMeta {
    id: SampleSetId;
    label: string;
    tagline: string;
    outsideFileName: string;
    insideFileName: string;
    outsideSvg: string;
    insideSvg: string;
}

export const SAMPLE_SETS: Record<SampleSetId, SampleSetMeta> = {
    'atelier-nord': {
        id: 'atelier-nord',
        label: 'Atelier Nord',
        tagline: 'Botanical Heritage',
        outsideFileName: 'Atelier-Nord-Outside.svg',
        insideFileName: 'Atelier-Nord-Inside.svg',
        outsideSvg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320" width="600" height="320">
  <g fill="#161618">
    <path d="M300 24 C314 46, 330 62, 330 80 C330 96, 316 108, 300 108 C284 108, 270 96, 270 80 C270 62, 286 46, 300 24 Z" fill="none" stroke="#161618" stroke-width="5"/>
    <path d="M300 42 L300 100 M282 68 Q300 79 318 68 M285 84 Q300 93 315 84" fill="none" stroke="#161618" stroke-width="4" stroke-linecap="round"/>
    <circle cx="248" cy="80" r="3.8"/>
    <circle cx="352" cy="80" r="3.8"/>
    <text x="300" y="172" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="56" font-weight="700" letter-spacing="10">ATELIER NORD</text>
    <rect x="132" y="196" width="336" height="3"/>
    <text x="300" y="236" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="8">AMSTERDAM · EST. 1998</text>
    <text x="300" y="278" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="22" letter-spacing="2">Bespoke Botanical Care</text>
  </g>
</svg>`.trim(),
        insideSvg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 220" width="520" height="220">
  <g fill="#161618">
    <circle cx="260" cy="64" r="38" fill="none" stroke="#161618" stroke-width="3.5"/>
    <path d="M260 38 C269 51, 278 60, 278 70 C278 80, 270 88, 260 88 C250 88, 242 80, 242 70 C242 60, 251 51, 260 38 Z" fill="none" stroke="#161618" stroke-width="3.2"/>
    <path d="M260 48 L260 84 M250 66 Q260 73 270 66" fill="none" stroke="#161618" stroke-width="2.6" stroke-linecap="round"/>
    <text x="260" y="144" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="28" letter-spacing="1.5">Handcrafted in Amsterdam</text>
    <rect x="148" y="162" width="224" height="2"/>
    <text x="260" y="190" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" letter-spacing="6">ATELIER NORD</text>
  </g>
</svg>`.trim(),
    },
    'de-vos-koffie': {
        id: 'de-vos-koffie',
        label: 'De Vos Koffie',
        tagline: 'Bold Roastery',
        outsideFileName: 'De-Vos-Koffie-Outside.svg',
        insideFileName: 'De-Vos-Koffie-Inside.svg',
        outsideSvg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 390" width="680" height="390">
  <g fill="#161618">
    <!-- Geometric Origami Fox Crest (centered at x=340) -->
    <polygon points="276,26 313,76 270,96" />
    <polygon points="404,26 367,76 410,96" />
    <polygon points="270,96 313,76 367,76 410,96 340,164" fill="none" stroke="#161618" stroke-width="6" stroke-linejoin="round"/>
    <polygon points="302,96 340,154 378,96" fill="none" stroke="#161618" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="340" cy="161" r="6"/>
    <!-- Bold Clean Sans Wordmark (~520px wide inside 680px viewBox -> ~1.7:1 lockup) -->
    <text x="340" y="242" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="50" font-weight="800" letter-spacing="5">DE VOS KOFFIE</text>
    <rect x="112" y="264" width="456" height="5"/>
    <text x="340" y="308" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="19" font-weight="700" letter-spacing="6">ROTTERDAM · ROASTERY</text>
  </g>
</svg>`.trim(),
        insideSvg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" width="480" height="320">
  <g fill="#161618">
    <!-- ~1.5:1 Roastery Inside Badge -->
    <rect x="30" y="20" width="420" height="280" fill="none" stroke="#161618" stroke-width="5"/>
    <rect x="42" y="32" width="396" height="256" fill="none" stroke="#161618" stroke-width="1.8"/>
    <polygon points="216,58 234,86 212,96" />
    <polygon points="264,58 246,86 268,96" />
    <polygon points="212,96 234,86 246,86 268,96 240,128" fill="none" stroke="#161618" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="240" cy="127" r="4"/>
    <text x="240" y="176" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="800" letter-spacing="3">VERS GEBRAND</text>
    <text x="240" y="208" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700" letter-spacing="4">SINGLE ORIGIN</text>
    <rect x="130" y="226" width="220" height="2.5"/>
    <text x="240" y="258" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="800" letter-spacing="5">DE VOS KOFFIE</text>
  </g>
</svg>`.trim(),
    },
    'maison-lumiere': {
        id: 'maison-lumiere',
        label: 'Maison Lumière',
        tagline: 'Fashion Monogram',
        outsideFileName: 'Maison-Lumiere-Outside.svg',
        insideFileName: 'Maison-Lumiere-Inside.svg',
        outsideSvg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 350" width="560" height="350">
  <g fill="#161618">
    <!-- Interlocking ML Monogram inside fine architectural frame -->
    <circle cx="280" cy="96" r="66" fill="none" stroke="#161618" stroke-width="3.5"/>
    <circle cx="280" cy="96" r="58" fill="none" stroke="#161618" stroke-width="1.4"/>
    <path d="M238 124 L238 68 L266 108 L294 68 L294 124" fill="none" stroke="#161618" stroke-width="5.5" stroke-linecap="square" stroke-linejoin="miter"/>
    <path d="M280 68 L280 124 L322 124" fill="none" stroke="#161618" stroke-width="5.5" stroke-linecap="square" stroke-linejoin="miter"/>
    <text x="280" y="232" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="400" letter-spacing="9">MAISON LUMIÈRE</text>
    <line x1="120" y1="254" x2="440" y2="254" stroke="#161618" stroke-width="1.8"/>
    <text x="280" y="290" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="600" letter-spacing="8">PARIS · ANTWERPEN</text>
  </g>
</svg>`.trim(),
        insideSvg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 180" width="520" height="180">
  <g fill="#161618">
    <text x="260" y="76" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="44" letter-spacing="4">Merci</text>
    <line x1="168" y1="98" x2="352" y2="98" stroke="#161618" stroke-width="1.6"/>
    <text x="260" y="130" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="600" letter-spacing="7">PARIS / ANTWERPEN</text>
  </g>
</svg>`.trim(),
    },
};

export const SAMPLE_SET_LIST: SampleSetMeta[] = [
    SAMPLE_SETS['atelier-nord'],
    SAMPLE_SETS['de-vos-koffie'],
    SAMPLE_SETS['maison-lumiere'],
];

const trimmedSvgCache = new Map<string, { svgText: string; width: number; height: number }>();

export type UploadedFileKind = 'svg' | 'pdf' | 'raster' | 'eps' | 'unsupported';

export function classifyUploadedFile(file: File): UploadedFileKind {
    const name = file.name.toLowerCase();
    const type = (file.type || '').toLowerCase();
    if (name.endsWith('.eps') || type.includes('postscript')) return 'eps';
    if (name.endsWith('.svg') || type === 'image/svg+xml') return 'svg';
    if (name.endsWith('.pdf') || name.endsWith('.ai') || type === 'application/pdf') return 'pdf';
    if (
        name.endsWith('.png') ||
        name.endsWith('.jpg') ||
        name.endsWith('.jpeg') ||
        name.endsWith('.webp') ||
        type === 'image/png' ||
        type === 'image/jpeg' ||
        type === 'image/webp'
    ) {
        return 'raster';
    }
    return 'unsupported';
}

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(err);
        img.src = src;
    });
}

function fileToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(blob);
    });
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return fileToDataUrl(new Blob([copy], { type: mimeType }));
}

function parseSvgBox(svgText: string): {
    vbX: number;
    vbY: number;
    vbW: number;
    vbH: number;
} {
    const vbMatch = svgText.match(
        /viewBox\s*=\s*["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i
    );
    if (vbMatch) {
        const vbX = parseFloat(vbMatch[1]);
        const vbY = parseFloat(vbMatch[2]);
        const vbW = parseFloat(vbMatch[3]);
        const vbH = parseFloat(vbMatch[4]);
        if (
            Number.isFinite(vbX) &&
            Number.isFinite(vbY) &&
            Number.isFinite(vbW) &&
            Number.isFinite(vbH) &&
            vbW > 0 &&
            vbH > 0
        ) {
            return { vbX, vbY, vbW, vbH };
        }
    }
    const wMatch = svgText.match(/<svg[^>]*\bwidth\s*=\s*["']([\d.]+)/i);
    const hMatch = svgText.match(/<svg[^>]*\bheight\s*=\s*["']([\d.]+)/i);
    const vbW = wMatch ? Math.max(1, parseFloat(wMatch[1])) : 600;
    const vbH = hMatch ? Math.max(1, parseFloat(hMatch[1])) : 320;
    return { vbX: 0, vbY: 0, vbW, vbH };
}

function rewriteSvgRootAttrs(
    svgText: string,
    vbX: number,
    vbY: number,
    vbW: number,
    vbH: number
): string {
    const fmt = (n: number) => Number(n.toFixed(2)).toString();
    const viewBoxStr = `${fmt(vbX)} ${fmt(vbY)} ${fmt(vbW)} ${fmt(vbH)}`;
    const widthStr = fmt(vbW);
    const heightStr = fmt(vbH);

    return svgText.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
        let next = attrs;
        if (/\bviewBox\s*=/i.test(next)) {
            next = next.replace(/\bviewBox\s*=\s*["'][^"']*["']/i, `viewBox="${viewBoxStr}"`);
        } else {
            next = `${next} viewBox="${viewBoxStr}"`;
        }
        if (/\bwidth\s*=/i.test(next)) {
            next = next.replace(/\bwidth\s*=\s*["'][^"']*["']/i, `width="${widthStr}"`);
        } else {
            next = `${next} width="${widthStr}"`;
        }
        if (/\bheight\s*=/i.test(next)) {
            next = next.replace(/\bheight\s*=\s*["'][^"']*["']/i, `height="${heightStr}"`);
        } else {
            next = `${next} height="${heightStr}"`;
        }
        return `<svg${next}>`;
    });
}

/**
 * Computes tight non-transparent pixel bounding box on a canvas (0 empty padding).
 */
export function findTightInkBounds(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
): { minX: number; minY: number; maxX: number; maxY: number } | null {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
        const rowOffset = y * w * 4;
        for (let x = 0; x < w; x++) {
            const a = d[rowOffset + x * 4 + 3];
            if (a > 4) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    if (maxX < minX || maxY < minY) return null;
    return { minX, minY, maxX, maxY };
}

/**
 * Renders any SVG onto a 1024px offscreen canvas, finds the exact visible vector ink
 * bounding box, and rewrites viewBox + width + height tightly so aspectRatio and Opstand
 * red mm dimension lines snap directly to the actual visible vector edges.
 */
export async function trimSvgToInkBounds(
    rawSvgText: string
): Promise<{ svgText: string; width: number; height: number }> {
    const { vbX, vbY, vbW, vbH } = parseSvgBox(rawSvgText);
    const aspect = vbW / Math.max(0.01, vbH);
    const probeW = aspect >= 1 ? 1024 : Math.max(128, Math.round(1024 * aspect));
    const probeH = aspect >= 1 ? Math.max(128, Math.round(1024 / aspect)) : 1024;

    const normalizedSvg = rewriteSvgRootAttrs(rawSvgText, vbX, vbY, vbW, vbH);
    const blob = new Blob([normalizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    try {
        const img = await loadImageFromSrc(url);
        const canvas = document.createElement('canvas');
        canvas.width = probeW;
        canvas.height = probeH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
            return { svgText: normalizedSvg, width: vbW, height: vbH };
        }
        ctx.clearRect(0, 0, probeW, probeH);
        ctx.drawImage(img, 0, 0, probeW, probeH);

        const bounds = findTightInkBounds(ctx, probeW, probeH);
        if (!bounds) {
            return { svgText: normalizedSvg, width: vbW, height: vbH };
        }

        const tightX = vbX + (bounds.minX / probeW) * vbW;
        const tightY = vbY + (bounds.minY / probeH) * vbH;
        const tightW = Math.max(1, ((bounds.maxX - bounds.minX + 1) / probeW) * vbW);
        const tightH = Math.max(1, ((bounds.maxY - bounds.minY + 1) / probeH) * vbH);

        const trimmedSvg = rewriteSvgRootAttrs(rawSvgText, tightX, tightY, tightW, tightH);
        return {
            svgText: trimmedSvg,
            width: Math.round(tightW * 100) / 100,
            height: Math.round(tightH * 100) / 100,
        };
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function buildAlphaMask(
    img: HTMLImageElement | HTMLCanvasElement,
    width: number,
    height: number,
    isJpeg = false
): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(4, width);
    canvas.height = Math.max(4, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    let hasTransparency = false;
    if (!isJpeg) {
        for (let i = 3; i < d.length; i += 4) {
            if (d[i] < 245) {
                hasTransparency = true;
                break;
            }
        }
    }

    for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const a = d[i + 3];

        if (hasTransparency) {
            d[i] = 255;
            d[i + 1] = 255;
            d[i + 2] = 255;
            d[i + 3] = a;
        } else {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const inkAlpha = Math.max(0, Math.min(255, Math.round((245 - lum) * 1.45)));
            d[i] = 255;
            d[i + 1] = 255;
            d[i + 2] = 255;
            d[i + 3] = Math.round((inkAlpha * a) / 255);
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

async function buildSvgAssetFromText(opts: {
    id: string;
    fileName: string;
    svgText: string;
    isSample: boolean;
    sampleId?: SampleSetId;
    sampleZone?: PrintZone;
    originalFile?: OriginalFilePayload;
    traceSource?: TraceSourcePayload;
    pathCount?: number;
    skipTrim?: boolean;
}): Promise<ArtworkAsset> {
    const trimmed = opts.skipTrim
        ? {
              svgText: opts.svgText,
              width: parseSvgBox(opts.svgText).vbW,
              height: parseSvgBox(opts.svgText).vbH,
          }
        : await trimSvgToInkBounds(opts.svgText);

    const blob = new Blob([trimmed.svgText], { type: 'image/svg+xml;charset=utf-8' });
    const dataUrl = await fileToDataUrl(blob);
    const img = await loadImageFromSrc(dataUrl);

    const aspect = trimmed.width / Math.max(1, trimmed.height);
    const maskW = 1400;
    const maskH = Math.max(64, Math.round(maskW / aspect));
    const maskCanvas = buildAlphaMask(img, maskW, maskH, false);

    return {
        id: opts.id,
        fileName: opts.fileName,
        isRaster: false,
        mimeType: 'image/svg+xml',
        naturalWidth: Math.round(trimmed.width),
        naturalHeight: Math.round(trimmed.height),
        aspectRatio: aspect,
        image: img,
        maskCanvas,
        isSample: opts.isSample,
        sampleId: opts.sampleId,
        sampleZone: opts.sampleZone,
        dataUrl,
        originalFile: opts.originalFile,
        traceSource: opts.traceSource,
        pathCount: opts.pathCount,
    };
}

export async function createSampleArtwork(
    sampleId: SampleSetId = 'atelier-nord',
    zone: PrintZone = 'outside_lid'
): Promise<ArtworkAsset> {
    const meta = SAMPLE_SETS[sampleId] || SAMPLE_SETS['atelier-nord'];
    const isInside = zone === 'inside_lid';
    const cacheKey = `${meta.id}:${zone}`;
    const rawSvg = isInside ? meta.insideSvg : meta.outsideSvg;
    const fileName = isInside ? meta.insideFileName : meta.outsideFileName;

    let cached = trimmedSvgCache.get(cacheKey);
    if (!cached) {
        cached = await trimSvgToInkBounds(rawSvg);
        trimmedSvgCache.set(cacheKey, cached);
    }

    const bytes = new TextEncoder().encode(cached.svgText);
    return buildSvgAssetFromText({
        id: `sample-${meta.id}-${zone}`,
        fileName,
        svgText: cached.svgText,
        isSample: true,
        sampleId: meta.id,
        sampleZone: zone,
        originalFile: {
            name: fileName,
            mimeType: 'image/svg+xml',
            bytes,
        },
        skipTrim: true,
    });
}

/**
 * Loads a vector `.svg`, `.pdf`, or `.ai` file, stores untouched original bytes for ZIP export,
 * and auto-trims tight non-transparent ink bounds.
 */
export async function loadVectorArtworkFromFile(file: File): Promise<ArtworkAsset> {
    const kind = classifyUploadedFile(file);
    const buffer = await file.arrayBuffer();
    const originalBytes = new Uint8Array(buffer);

    if (kind === 'svg') {
        const text = new TextDecoder().decode(originalBytes);
        return buildSvgAssetFromText({
            id: `svg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName: file.name,
            svgText: text,
            isSample: false,
            originalFile: {
                name: file.name,
                mimeType: 'image/svg+xml',
                bytes: originalBytes,
            },
        });
    }

    if (kind === 'pdf') {
        return renderPdfOrAiToAsset(file.name, file.type || 'application/pdf', originalBytes);
    }

    throw new Error(`Unsupported vector format: ${file.name}`);
}

async function renderPdfOrAiToAsset(
    fileName: string,
    mimeType: string,
    originalBytes: Uint8Array
): Promise<ArtworkAsset> {
    const pdfjs = await import('pdfjs-dist');
    try {
        const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
    } catch {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
        ).toString();
    }

    // Pass a detached copy so originalBytes stays intact for 01_Original_Artwork/
    const loadingTask = pdfjs.getDocument({ data: originalBytes.slice() });
    const pdfDoc = await loadingTask.promise;

    try {
        const page = await pdfDoc.getPage(1);
        const baseViewport = page.getViewport({ scale: 1 });
        const maxBase = Math.max(baseViewport.width, baseViewport.height, 1);
        const targetDim = 2048;
        const scale = targetDim / maxBase;
        const viewport = page.getViewport({ scale });

        const renderCanvas = document.createElement('canvas');
        renderCanvas.width = Math.max(1, Math.round(viewport.width));
        renderCanvas.height = Math.max(1, Math.round(viewport.height));

        await page.render({
            canvas: renderCanvas,
            viewport,
            background: 'rgba(0,0,0,0)',
        }).promise;

        const rCtx = renderCanvas.getContext('2d', { willReadFrequently: true });
        if (!rCtx) throw new Error('Could not acquire 2D canvas context for PDF render.');

        // If PDF/AI rendered an opaque white artboard rectangle, knock out near-white background
        const imgData = rCtx.getImageData(0, 0, renderCanvas.width, renderCanvas.height);
        const d = imgData.data;
        let hasAlpha = false;
        for (let i = 3; i < d.length; i += 4) {
            if (d[i] < 245) {
                hasAlpha = true;
                break;
            }
        }
        if (!hasAlpha) {
            // Check corner pixel whiteness before knocking out opaque white artboard
            const cornerLum = 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2];
            if (cornerLum > 244) {
                for (let i = 0; i < d.length; i += 4) {
                    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                    if (lum > 246) {
                        d[i + 3] = 0;
                    } else if (lum > 224) {
                        d[i + 3] = Math.round(((246 - lum) / 22) * 255);
                    }
                }
                rCtx.putImageData(imgData, 0, 0);
            }
        }

        // Compute tight ink bounds on a 1024px measurement pass or directly on renderCanvas
        const bounds = findTightInkBounds(rCtx, renderCanvas.width, renderCanvas.height);
        const cropX = bounds ? bounds.minX : 0;
        const cropY = bounds ? bounds.minY : 0;
        const cropW = bounds ? Math.max(1, bounds.maxX - bounds.minX + 1) : renderCanvas.width;
        const cropH = bounds ? Math.max(1, bounds.maxY - bounds.minY + 1) : renderCanvas.height;

        const trimmedCanvas = document.createElement('canvas');
        trimmedCanvas.width = cropW;
        trimmedCanvas.height = cropH;
        const tCtx = trimmedCanvas.getContext('2d');
        if (tCtx) {
            tCtx.drawImage(renderCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
        }

        const dataUrl = trimmedCanvas.toDataURL('image/png');
        const img = await loadImageFromSrc(dataUrl);
        const aspect = cropW / Math.max(1, cropH);
        const maskW = Math.min(2048, cropW);
        const maskH = Math.max(32, Math.round(maskW / aspect));
        const maskCanvas = buildAlphaMask(img, maskW, maskH, false);

        return {
            id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fileName,
            isRaster: false,
            mimeType,
            naturalWidth: cropW,
            naturalHeight: cropH,
            aspectRatio: aspect,
            image: img,
            maskCanvas,
            isSample: false,
            dataUrl,
            originalFile: {
                name: fileName,
                mimeType,
                bytes: originalBytes,
            },
        };
    } finally {
        await (pdfDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    }
}

export async function loadRasterPreviewPayload(file: File): Promise<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
    bytes: Uint8Array;
}> {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const mimeType = file.type || (file.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    const dataUrl = await bytesToDataUrl(bytes, mimeType);
    return {
        fileName: file.name,
        mimeType,
        dataUrl,
        bytes,
    };
}

export async function restoreArtworkFromDataUrl(meta: {
    fileName: string;
    isRaster: boolean;
    mimeType: string;
    naturalWidth: number;
    naturalHeight: number;
    dataUrl: string;
    traceSource?: TraceSourcePayload;
    pathCount?: number;
}): Promise<ArtworkAsset> {
    const isSvg = meta.mimeType === 'image/svg+xml' || meta.fileName.toLowerCase().endsWith('.svg');
    const isJpeg =
        meta.mimeType === 'image/jpeg' ||
        meta.fileName.toLowerCase().endsWith('.jpg') ||
        meta.fileName.toLowerCase().endsWith('.jpeg');

    if (isSvg && meta.dataUrl.startsWith('data:image/svg+xml')) {
        try {
            const b64Idx = meta.dataUrl.indexOf('base64,');
            if (b64Idx !== -1) {
                const raw = atob(meta.dataUrl.slice(b64Idx + 7));
                const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
                const svgText = new TextDecoder().decode(bytes);
                return buildSvgAssetFromText({
                    id: `restore-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    fileName: meta.fileName,
                    svgText,
                    isSample: false,
                    traceSource: meta.traceSource,
                    pathCount: meta.pathCount,
                });
            }
        } catch {
            // fall through to image load
        }
    }

    const img = await loadImageFromSrc(meta.dataUrl);
    const naturalWidth = isSvg ? meta.naturalWidth || 600 : img.naturalWidth || meta.naturalWidth || 800;
    const naturalHeight = isSvg ? meta.naturalHeight || 320 : img.naturalHeight || meta.naturalHeight || 600;
    const aspect = naturalWidth / Math.max(1, naturalHeight);
    const maskW = !meta.isRaster ? Math.min(2048, Math.max(1200, naturalWidth)) : Math.min(1400, Math.max(256, naturalWidth));
    const maskH = Math.max(64, Math.round(maskW / aspect));
    const maskCanvas = buildAlphaMask(img, maskW, maskH, isJpeg && meta.isRaster);

    return {
        id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: meta.fileName,
        isRaster: meta.isRaster,
        mimeType: meta.mimeType,
        naturalWidth,
        naturalHeight,
        aspectRatio: aspect,
        image: img,
        maskCanvas,
        isSample: false,
        dataUrl: meta.dataUrl,
        traceSource: meta.traceSource,
        pathCount: meta.pathCount,
    };
}

// ============================================================================
// Pure-TypeScript Raster-to-Vector Contour Tracing Engine
// (Thresholding + Connected-Component Despeckle + Marching Squares +
//  Douglas-Peucker Simplification + Chaikin Smoothing)
// ============================================================================

interface Point2D {
    x: number;
    y: number;
}

function pointKey(p: Point2D): string {
    return `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
}

function despeckleBinaryGrid(grid: Uint8Array, w: number, h: number, minRadiusPx: number): void {
    if (minRadiusPx <= 0) return;
    const minArea = minRadiusPx * minRadiusPx;
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    const comp: number[] = [];

    for (let idx = 0; idx < w * h; idx++) {
        if (grid[idx] === 0 || visited[idx]) continue;

        let head = 0;
        let tail = 0;
        queue[tail++] = idx;
        visited[idx] = 1;
        comp.length = 0;

        while (head < tail) {
            const cur = queue[head++];
            comp.push(cur);
            const cx = cur % w;
            const cy = (cur / w) | 0;

            const neighbors = [
                cx > 0 ? cur - 1 : -1,
                cx < w - 1 ? cur + 1 : -1,
                cy > 0 ? cur - w : -1,
                cy < h - 1 ? cur + w : -1,
            ];
            for (const nb of neighbors) {
                if (nb >= 0 && grid[nb] === 1 && !visited[nb]) {
                    visited[nb] = 1;
                    queue[tail++] = nb;
                }
            }
        }

        if (comp.length <= minArea) {
            for (let i = 0; i < comp.length; i++) {
                grid[comp[i]] = 0;
            }
        }
    }
}

function extractMarchingSquaresContours(grid: Uint8Array, w: number, h: number): Point2D[][] {
    const pw = w + 2;
    const ph = h + 2;
    const padded = new Uint8Array(pw * ph);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            padded[(y + 1) * pw + (x + 1)] = grid[y * w + x];
        }
    }

    // Directed segments keeping foreground on the right (CW outer, CCW holes)
    const adj = new Map<string, Point2D[]>();
    const segStarts: Point2D[] = [];

    const addSeg = (a: Point2D, b: Point2D) => {
        const ka = pointKey(a);
        let list = adj.get(ka);
        if (!list) {
            list = [];
            adj.set(ka, list);
        }
        list.push(b);
        segStarts.push(a);
    };

    for (let y = 0; y < ph - 1; y++) {
        for (let x = 0; x < pw - 1; x++) {
            const tl = padded[y * pw + x];
            const tr = padded[y * pw + x + 1];
            const br = padded[(y + 1) * pw + x + 1];
            const bl = padded[(y + 1) * pw + x];

            const state = (tl << 3) | (tr << 2) | (br << 1) | bl;
            if (state === 0 || state === 15) continue;

            const top: Point2D = { x: x + 0.5, y };
            const right: Point2D = { x: x + 1, y: y + 0.5 };
            const bottom: Point2D = { x: x + 0.5, y: y + 1 };
            const left: Point2D = { x, y: y + 0.5 };

            switch (state) {
                case 1:
                    addSeg(left, bottom);
                    break;
                case 2:
                    addSeg(bottom, right);
                    break;
                case 3:
                    addSeg(left, right);
                    break;
                case 4:
                    addSeg(right, top);
                    break;
                case 5:
                    addSeg(left, top);
                    addSeg(right, bottom);
                    break;
                case 6:
                    addSeg(bottom, top);
                    break;
                case 7:
                    addSeg(left, top);
                    break;
                case 8:
                    addSeg(top, left);
                    break;
                case 9:
                    addSeg(top, bottom);
                    break;
                case 10:
                    addSeg(top, right);
                    addSeg(bottom, left);
                    break;
                case 11:
                    addSeg(top, right);
                    break;
                case 12:
                    addSeg(right, left);
                    break;
                case 13:
                    addSeg(right, bottom);
                    break;
                case 14:
                    addSeg(bottom, left);
                    break;
            }
        }
    }

    const loops: Point2D[][] = [];
    for (const startPt of segStarts) {
        const startKey = pointKey(startPt);
        const startNext = adj.get(startKey);
        if (!startNext || startNext.length === 0) continue;

        const loop: Point2D[] = [startPt];
        let curr = startNext.pop()!;
        let guard = 0;

        while (guard++ < pw * ph * 2) {
            const k = pointKey(curr);
            if (k === startKey) break;
            loop.push(curr);
            const nexts = adj.get(k);
            if (!nexts || nexts.length === 0) break;
            curr = nexts.pop()!;
        }

        if (loop.length >= 3) {
            loops.push(loop);
        }
    }

    return loops;
}

function perpDist(p: Point2D, a: Point2D, b: Point2D): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-8) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function simplifyPolyline(pts: Point2D[], epsilon: number): Point2D[] {
    if (pts.length <= 2) return pts;
    let maxD = 0;
    let maxIdx = 0;
    const last = pts.length - 1;
    for (let i = 1; i < last; i++) {
        const d = perpDist(pts[i], pts[0], pts[last]);
        if (d > maxD) {
            maxD = d;
            maxIdx = i;
        }
    }
    if (maxD > epsilon) {
        const left = simplifyPolyline(pts.slice(0, maxIdx + 1), epsilon);
        const right = simplifyPolyline(pts.slice(maxIdx), epsilon);
        return left.slice(0, -1).concat(right);
    }
    return [pts[0], pts[last]];
}

function simplifyClosedLoop(loop: Point2D[], epsilon: number): Point2D[] {
    if (loop.length <= 4) return loop;
    // Find two farthest anchor points roughly opposite on the loop
    let maxDist = -1;
    let splitIdx = 0;
    const p0 = loop[0];
    for (let i = 1; i < loop.length; i++) {
        const d = (loop[i].x - p0.x) ** 2 + (loop[i].y - p0.y) ** 2;
        if (d > maxDist) {
            maxDist = d;
            splitIdx = i;
        }
    }
    const half1 = simplifyPolyline(loop.slice(0, splitIdx + 1), epsilon);
    const half2 = simplifyPolyline([...loop.slice(splitIdx), loop[0]], epsilon);
    const merged = half1.slice(0, -1).concat(half2.slice(0, -1));
    return merged.length >= 3 ? merged : loop;
}

function chaikinSmoothClosed(loop: Point2D[], passes: number): Point2D[] {
    let curr = loop;
    for (let pass = 0; pass < passes; pass++) {
        if (curr.length < 3 || curr.length > 2500) break;
        const next: Point2D[] = [];
        const n = curr.length;
        for (let i = 0; i < n; i++) {
            const p0 = curr[i];
            const p1 = curr[(i + 1) % n];
            next.push({
                x: 0.75 * p0.x + 0.25 * p1.x,
                y: 0.75 * p0.y + 0.25 * p1.y,
            });
            next.push({
                x: 0.25 * p0.x + 0.75 * p1.x,
                y: 0.25 * p0.y + 0.75 * p1.y,
            });
        }
        curr = next;
    }
    return curr;
}

export async function traceRasterDataUrlToSvg(
    dataUrl: string,
    settings: TraceSettings
): Promise<{ svgText: string; pathCount: number; width: number; height: number }> {
    const img = await loadImageFromSrc(dataUrl);
    const srcW = Math.max(1, img.naturalWidth || 320);
    const srcH = Math.max(1, img.naturalHeight || 320);
    const maxAnalysisDim = 420;
    const scale = Math.min(1, maxAnalysisDim / Math.max(srcW, srcH));
    const w = Math.max(24, Math.round(srcW * scale));
    const h = Math.max(24, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
        throw new Error('Canvas 2D context unavailable for tracing.');
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    let transparentCount = 0;
    let opaqueLumSum = 0;
    let opaqueCount = 0;
    const total = w * h;

    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 240) {
            transparentCount++;
        } else {
            opaqueLumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            opaqueCount++;
        }
    }

    const hasAlpha = transparentCount > total * 0.02;
    const avgOpaqueLum = opaqueCount > 0 ? opaqueLumSum / opaqueCount : 0;
    const isLightLogoOnTransparent = hasAlpha && avgOpaqueLum > 220;

    const grid = new Uint8Array(total);
    const thresh = Math.max(20, Math.min(235, settings.threshold));
    const inv = settings.invert;

    for (let i = 0; i < total; i++) {
        const off = i * 4;
        const r = d[off];
        const g = d[off + 1];
        const b = d[off + 2];
        const a = d[off + 3];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        let fg = false;
        if (hasAlpha) {
            if (isLightLogoOnTransparent) {
                fg = a >= Math.max(20, 255 - thresh);
            } else {
                fg = a >= 96 && lum <= thresh;
            }
            if (inv) {
                fg = a >= 96 ? !fg : true;
            }
        } else {
            fg = inv ? lum >= thresh : lum <= thresh;
        }
        grid[i] = fg ? 1 : 0;
    }

    despeckleBinaryGrid(grid, w, h, Math.max(0, Math.round(settings.despeckle)));

    const rawLoops = extractMarchingSquaresContours(grid, w, h);
    const smoothing = Math.max(0, Math.min(3, Math.round(settings.smoothing)));
    const dpEps = 0.45 + smoothing * 0.3;

    const processedLoops: Point2D[][] = [];
    for (const loop of rawLoops) {
        const simplified = simplifyClosedLoop(loop, dpEps);
        if (simplified.length < 3) continue;
        const smoothed = smoothing > 0 ? chaikinSmoothClosed(simplified, smoothing) : simplified;
        if (smoothed.length >= 3) {
            processedLoops.push(smoothed);
        }
    }

    if (processedLoops.length === 0) {
        const emptySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"></svg>`;
        return { svgText: emptySvg, pathCount: 0, width: 100, height: 100 };
    }

    // Compute exact tight bounds across all vector vertices and normalize to (0,0)
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const loop of processedLoops) {
        for (const p of loop) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
        }
    }

    const outScale = Math.max(1, Math.min(4, 1000 / Math.max(1, maxX - minX, maxY - minY)));
    const outW = Math.max(1, Number(((maxX - minX) * outScale).toFixed(2)));
    const outH = Math.max(1, Number(((maxY - minY) * outScale).toFixed(2)));

    const pathParts: string[] = [];
    for (const loop of processedLoops) {
        const coords = loop.map((p) => {
            const nx = ((p.x - minX) * outScale).toFixed(1);
            const ny = ((p.y - minY) * outScale).toFixed(1);
            return `${nx},${ny}`;
        });
        pathParts.push(`M${coords[0]} L${coords.slice(1).join(' ')} Z`);
    }

    const svgText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}"><path d="${pathParts.join(' ')}" fill="#161618" fill-rule="evenodd"/></svg>`;
    return {
        svgText,
        pathCount: processedLoops.length,
        width: Math.round(outW),
        height: Math.round(outH),
    };
}

export async function createTracedVectorArtwork(opts: {
    fileName: string;
    dataUrl: string;
    settings: TraceSettings;
    originalFile?: OriginalFilePayload;
}): Promise<ArtworkAsset> {
    const traced = await traceRasterDataUrlToSvg(opts.dataUrl, opts.settings);
    const baseName = opts.fileName.replace(/\.[^.]+$/, '');
    const vectorName = `${baseName}-traced.svg`;

    return buildSvgAssetFromText({
        id: `traced-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: vectorName,
        svgText: traced.svgText,
        isSample: false,
        originalFile: opts.originalFile,
        traceSource: {
            dataUrl: opts.dataUrl,
            fileName: opts.fileName,
            settings: { ...opts.settings },
        },
        pathCount: traced.pathCount,
    });
}
