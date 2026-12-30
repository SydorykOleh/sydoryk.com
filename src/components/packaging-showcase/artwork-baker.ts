import {
    FOIL_PRESETS,
    SHOWCASE_SVGS,
    type ArtworkAsset,
    type FoilPresetId,
    type PrintZone,
    type ShowcaseStore,
} from './types';

export interface LidTextureSet {
    colorCanvas: HTMLCanvasElement;
    metalnessCanvas: HTMLCanvasElement;
    roughnessCanvas: HTMLCanvasElement;
    bumpCanvas: HTMLCanvasElement;
    artworkMaskCanvas: HTMLCanvasElement;
    widthPx: number;
    heightPx: number;
}

export interface LidTextureOptions {
    debossBlurPx?: number;
    widthPx?: number;
}

function createOffscreen(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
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

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(blob);
    });
}

function parseSvgBox(svgText: string): { vbX: number; vbY: number; vbW: number; vbH: number } {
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

function findTightInkBounds(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
): { minX: number; minY: number; maxX: number; maxY: number } | null {
    const d = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
        const rowOffset = y * w * 4;
        for (let x = 0; x < w; x++) {
            if (d[rowOffset + x * 4 + 3] > 4) {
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

async function trimSvgToInkBounds(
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
        const canvas = createOffscreen(probeW, probeH);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return { svgText: normalizedSvg, width: vbW, height: vbH };

        ctx.clearRect(0, 0, probeW, probeH);
        ctx.drawImage(img, 0, 0, probeW, probeH);
        const bounds = findTightInkBounds(ctx, probeW, probeH);
        if (!bounds) return { svgText: normalizedSvg, width: vbW, height: vbH };

        const tightX = vbX + (bounds.minX / probeW) * vbW;
        const tightY = vbY + (bounds.minY / probeH) * vbH;
        const tightW = Math.max(1, ((bounds.maxX - bounds.minX + 1) / probeW) * vbW);
        const tightH = Math.max(1, ((bounds.maxY - bounds.minY + 1) / probeH) * vbH);

        return {
            svgText: rewriteSvgRootAttrs(rawSvgText, tightX, tightY, tightW, tightH),
            width: Math.round(tightW * 100) / 100,
            height: Math.round(tightH * 100) / 100,
        };
    } finally {
        URL.revokeObjectURL(url);
    }
}

function buildAlphaMask(img: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
    const canvas = createOffscreen(Math.max(4, width), Math.max(4, height));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

export async function createShowcaseArtwork(zone: PrintZone): Promise<ArtworkAsset> {
    const entry = SHOWCASE_SVGS[zone];
    const trimmed = await trimSvgToInkBounds(entry.svg);
    const blob = new Blob([trimmed.svgText], { type: 'image/svg+xml;charset=utf-8' });
    const dataUrl = await blobToDataUrl(blob);
    const img = await loadImageFromSrc(dataUrl);

    const aspect = trimmed.width / Math.max(1, trimmed.height);
    const maskW = 1400;
    const maskH = Math.max(64, Math.round(maskW / aspect));
    const maskCanvas = buildAlphaMask(img, maskW, maskH);

    return {
        id: `showcase-atelier-nord-${zone}`,
        fileName: entry.fileName,
        isRaster: false,
        mimeType: 'image/svg+xml',
        naturalWidth: Math.round(trimmed.width),
        naturalHeight: Math.round(trimmed.height),
        aspectRatio: aspect,
        image: img,
        maskCanvas,
        svgText: trimmed.svgText,
    };
}

function createFoilFill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    foilId: FoilPresetId
): CanvasGradient | string {
    const preset = FOIL_PRESETS[foilId];
    if (preset.type === 'solid') return preset.flatHex;

    const angleRad = (preset.angleDeg * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const len = Math.hypot(w, h) * 0.55;
    const dx = Math.cos(angleRad) * len;
    const dy = Math.sin(angleRad) * len;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    for (const stop of preset.stops) {
        grad.addColorStop(stop.pos / 100, stop.color);
    }
    return grad;
}

function drawStyledArtwork(
    ctx: CanvasRenderingContext2D,
    store: ShowcaseStore,
    zoneId: PrintZone,
    artwork: ArtworkAsset,
    artX: number,
    artY: number,
    artW: number,
    artH: number
): void {
    const zone = store.getZoneDesign(zoneId);
    const method = zone.printMethod;

    if (method === 'digitale_druk') {
        ctx.save();
        ctx.filter = 'saturate(0.84) contrast(0.94)';
        ctx.drawImage(artwork.image, artX, artY, artW, artH);
        ctx.restore();
        return;
    }

    const rawTargetW = Math.ceil(artW * 1.25);
    const clampedW = Math.min(4096, Math.max(512, rawTargetW));
    const tw = Math.min(4096, Math.ceil(clampedW / 256) * 256);
    const aspect = artW / Math.max(1, artH);
    const th = Math.max(16, Math.round(tw / Math.max(0.05, aspect)));

    const out = createOffscreen(tw, th);
    const tctx = out.getContext('2d');
    if (tctx) {
        tctx.drawImage(artwork.image, 0, 0, tw, th);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle =
            method === 'foliedruk'
                ? createFoilFill(tctx, 0, 0, tw, th, zone.foilPrimary)
                : zone.zeefdrukCustomHex || '#FFFFFF';
        tctx.fillRect(0, 0, tw, th);
    }
    ctx.drawImage(out, artX, artY, artW, artH);
}

/**
 * Generates synchronized 1:1 PBR canvas textures (Color, Metalness, Roughness, Bump, Mask)
 * for each 3D lid print zone (`outside_lid` or `inside_lid`).
 */
export function generateLidTextures(
    store: ShowcaseStore,
    zoneId: PrintZone,
    existing?: LidTextureSet,
    options?: LidTextureOptions
): LidTextureSet {
    const product = store.product;
    const aspect = product.widthMm / product.depthMm;
    const widthPx = Math.max(512, Math.min(2048, Math.round(options?.widthPx ?? 2048)));
    const heightPx = Math.max(256, Math.round(widthPx / aspect));

    const reuse = Boolean(existing && existing.widthPx === widthPx && existing.heightPx === heightPx);
    const colorCanvas = reuse ? existing!.colorCanvas : createOffscreen(widthPx, heightPx);
    const metalnessCanvas = reuse ? existing!.metalnessCanvas : createOffscreen(widthPx, heightPx);
    const roughnessCanvas = reuse ? existing!.roughnessCanvas : createOffscreen(widthPx, heightPx);
    const bumpCanvas = reuse ? existing!.bumpCanvas : createOffscreen(widthPx, heightPx);
    const artworkMaskCanvas = reuse ? existing!.artworkMaskCanvas : createOffscreen(widthPx, heightPx);

    const substrateHex = product.surfaceHex;

    // 1. Color Map
    const cCtx = colorCanvas.getContext('2d', { colorSpace: 'srgb' })!;
    cCtx.fillStyle = substrateHex;
    cCtx.fillRect(0, 0, widthPx, heightPx);

    cCtx.save();
    for (let i = 0; i < 1800; i++) {
        const gx = (((i * 733) % 997) / 997) * widthPx;
        const gy = (((i * 359) % 991) / 991) * heightPx;
        cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
        cCtx.fillRect(gx, gy, 2, 1.5);
    }
    cCtx.restore();

    // 2. Metalness Map
    const mCtx = metalnessCanvas.getContext('2d')!;
    mCtx.fillStyle = '#000000';
    mCtx.fillRect(0, 0, widthPx, heightPx);

    // 3. Roughness Map
    const baseRoughByte = Math.round((product.isDarkSubstrate ? 0.66 : 0.76) * 255);
    const rCtx = roughnessCanvas.getContext('2d')!;
    rCtx.fillStyle = `rgb(${baseRoughByte},${baseRoughByte},${baseRoughByte})`;
    rCtx.fillRect(0, 0, widthPx, heightPx);

    // 4. Bump Map
    const bCtx = bumpCanvas.getContext('2d')!;
    bCtx.fillStyle = 'rgb(230,230,230)';
    bCtx.fillRect(0, 0, widthPx, heightPx);

    // 5. Artwork Coverage Mask
    const maskCtx = artworkMaskCanvas.getContext('2d')!;
    maskCtx.fillStyle = '#000000';
    maskCtx.fillRect(0, 0, widthPx, heightPx);

    const zone = store.data.zones[zoneId];
    const artwork = zone.enabled ? zone.artwork : null;
    if (artwork) {
        const pxPerMm = widthPx / product.widthMm;
        const artW = zone.artworkWidthMm * pxPerMm;
        const artH = (zone.artworkWidthMm / artwork.aspectRatio) * pxPerMm;
        const cx = (product.widthMm / 2 + zone.offsetXMm) * pxPerMm;
        const cy = (product.depthMm / 2 + zone.offsetYMm) * pxPerMm;
        const rotRad = ((zone.rotationDeg || 0) * Math.PI) / 180;

        const tw = Math.max(4, Math.round(artW));
        const th = Math.max(4, Math.round(artH));
        const method = zone.printMethod;
        const scratchCanvas = createOffscreen(tw, th);
        const scratchCtx = scratchCanvas.getContext('2d');

        const paintChannel = (targetCtx: CanvasRenderingContext2D, fillColor: string, blurPx = 0) => {
            if (!scratchCtx) return;
            scratchCtx.globalCompositeOperation = 'source-over';
            scratchCtx.clearRect(0, 0, tw, th);
            scratchCtx.drawImage(artwork.maskCanvas, 0, 0, tw, th);
            scratchCtx.globalCompositeOperation = 'source-in';
            scratchCtx.fillStyle = fillColor;
            scratchCtx.fillRect(0, 0, tw, th);
            targetCtx.save();
            targetCtx.translate(cx, cy);
            if (rotRad !== 0) targetCtx.rotate(rotRad);
            if (blurPx > 0) targetCtx.filter = `blur(${blurPx}px)`;
            targetCtx.drawImage(scratchCanvas, -artW / 2, -artH / 2, artW, artH);
            targetCtx.restore();
        };

        paintChannel(maskCtx, '#ffffff');

        if (method === 'diepdruk') {
            paintChannel(cCtx, product.isDarkSubstrate ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.055)', 2.0);
        } else {
            cCtx.save();
            cCtx.translate(cx, cy);
            if (rotRad !== 0) cCtx.rotate(rotRad);
            drawStyledArtwork(cCtx, store, zoneId, artwork, -artW / 2, -artH / 2, artW, artH);
            cCtx.restore();
        }

        if (method === 'foliedruk') {
            const foil = FOIL_PRESETS[zone.foilPrimary];
            const metalByte = Math.round(foil.pbrMetalness * 255);
            const effectiveRough =
                foil.pbrMetalness > 0.5 ? Math.min(foil.pbrRoughness, 0.16) : foil.pbrRoughness;
            const roughByte = Math.round(effectiveRough * 255);
            paintChannel(mCtx, `rgb(${metalByte},${metalByte},${metalByte})`);
            paintChannel(rCtx, `rgb(${roughByte},${roughByte},${roughByte})`);
            paintChannel(bCtx, 'rgb(140,140,140)', 1);
        } else if (method === 'diepdruk') {
            const blurBase = Math.max(0.5, options?.debossBlurPx ?? 5.0);
            paintChannel(rCtx, 'rgb(218,218,218)', 1.2);
            paintChannel(bCtx, 'rgb(145,145,145)', blurBase * 1.5);
            paintChannel(bCtx, 'rgb(78,78,78)', blurBase * 0.9);
            paintChannel(bCtx, 'rgb(24,24,24)', blurBase * 0.55);
        } else if (method === 'zeefdruk') {
            paintChannel(rCtx, 'rgb(122,122,122)');
            paintChannel(bCtx, 'rgb(245,245,245)', 0.5);
        } else {
            paintChannel(rCtx, 'rgb(102,102,102)');
            paintChannel(bCtx, 'rgb(232,232,232)', 0.4);
        }
    }

    return {
        colorCanvas,
        metalnessCanvas,
        roughnessCanvas,
        bumpCanvas,
        artworkMaskCanvas,
        widthPx,
        heightPx,
    };
}
