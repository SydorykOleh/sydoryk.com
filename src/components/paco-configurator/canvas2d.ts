import type { ArtworkAsset } from './artwork-processor';
import { FOIL_PRESETS, PRINT_METHODS, type PrintZone } from './catalog';
import type { ConfiguratorStore } from './state';

export interface LidTextureSet {
    colorCanvas: HTMLCanvasElement;
    metalnessCanvas: HTMLCanvasElement;
    roughnessCanvas: HTMLCanvasElement;
    bumpCanvas: HTMLCanvasElement;
    artworkMaskCanvas: HTMLCanvasElement;
    widthPx: number;
    heightPx: number;
}

interface LidDrawRect {
    x: number;
    y: number;
    w: number;
    h: number;
    pxPerMm: number;
}

function createOffscreen(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const clean = hex.replace('#', '');
    const full =
        clean.length === 3
            ? clean
                  .split('')
                  .map((ch) => ch + ch)
                  .join('')
            : clean;
    const n = parseInt(full, 16);
    return {
        r: (n >> 16) & 255,
        g: (n >> 8) & 255,
        b: n & 255,
    };
}

function adjustColor(hex: string, delta: number): string {
    const { r, g, b } = hexToRgb(hex);
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)})`;
}

function createFoilFill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    foilId: keyof typeof FOIL_PRESETS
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

const styledArtworkCache = new Map<string, HTMLCanvasElement>();

function getCachedStyledCanvas(
    key: string,
    build: () => HTMLCanvasElement
): HTMLCanvasElement {
    const hit = styledArtworkCache.get(key);
    if (hit) {
        // Refresh LRU order
        styledArtworkCache.delete(key);
        styledArtworkCache.set(key, hit);
        return hit;
    }
    const built = build();
    styledArtworkCache.set(key, built);
    if (styledArtworkCache.size > 16) {
        const oldestKey = styledArtworkCache.keys().next().value;
        if (oldestKey !== undefined) styledArtworkCache.delete(oldestKey);
    }
    return built;
}

/**
 * Draws the artwork onto a target 2D context inside [artX, artY, artW, artH]
 * respecting Paco's print method visual simulation (foil gradient, blind deboss bevel,
 * PMS screen ink, or muted Mimaki UV ink) at zoom-compensated resolution.
 */
function drawStyledArtwork(
    ctx: CanvasRenderingContext2D,
    store: ConfiguratorStore,
    zoneId: PrintZone,
    artwork: ArtworkAsset,
    artX: number,
    artY: number,
    artW: number,
    artH: number,
    substrateHex: string,
    displayScale = 1
): void {
    const zone = store.getZoneDesign(zoneId);
    const method = zone.printMethod;

    if (method === 'digitale_druk') {
        ctx.save();
        // Mimaki LH-100 UV muted ink appearance simulation
        ctx.filter = 'saturate(0.84) contrast(0.94)';
        ctx.drawImage(artwork.image, artX, artY, artW, artH);
        ctx.restore();
        return;
    }

    if (method === 'zeefdruk' && zone.zeefdrukKeepOriginal) {
        ctx.save();
        ctx.drawImage(artwork.image, artX, artY, artW, artH);
        ctx.restore();
        return;
    }

    // Zoom-compensated resolution, cleanly bucketed to 256px steps to avoid redundant redraws
    const rawTargetW = Math.ceil(artW * Math.max(1, displayScale) * 1.25);
    const clampedW = Math.min(4096, Math.max(512, rawTargetW));
    const tw = Math.min(4096, Math.ceil(clampedW / 256) * 256);
    const aspect = artW / Math.max(1, artH);
    const th = Math.max(16, Math.round(tw / Math.max(0.05, aspect)));

    const finishKey =
        method === 'foliedruk'
            ? zone.foilPrimary
            : method === 'zeefdruk'
              ? zone.zeefdrukCustomHex || '#FFFFFF'
              : `deboss:${substrateHex}`;
    const cacheKey = `${artwork.id}|${method}|${finishKey}|${tw}x${th}`;

    const styledCanvas = getCachedStyledCanvas(cacheKey, () => {
        const maskSource: CanvasImageSource = !artwork.isRaster
            ? artwork.image
            : artwork.maskCanvas;

        if (method === 'foliedruk' || method === 'zeefdruk') {
            const out = createOffscreen(tw, th);
            const tctx = out.getContext('2d');
            if (!tctx) return out;
            tctx.drawImage(maskSource, 0, 0, tw, th);
            tctx.globalCompositeOperation = 'source-in';
            tctx.fillStyle =
                method === 'foliedruk'
                    ? createFoilFill(tctx, 0, 0, tw, th, zone.foilPrimary)
                    : zone.zeefdrukCustomHex || '#FFFFFF';
            tctx.fillRect(0, 0, tw, th);
            return out;
        }

        // Diepdruk (Blind Debossing): darkened recess on box substrate + subtle bevel rim
        const { r, g, b } = hexToRgb(substrateHex);
        const isDark = 0.299 * r + 0.587 * g + 0.114 * b < 90;
        const recessColor = isDark
            ? adjustColor(substrateHex, -13)
            : adjustColor(substrateHex, -26);
        const bevelHighlight = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.55)';
        const bevelShadow = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(0,0,0,0.28)';

        const pad = Math.max(6, Math.round(tw * 0.008));
        const out = createOffscreen(tw + pad * 2, th + pad * 2);
        const octx = out.getContext('2d');
        if (!octx) return out;

        const paintMask = (fill: string) => {
            const c = createOffscreen(tw, th);
            const cctx = c.getContext('2d');
            if (!cctx) return c;
            cctx.drawImage(maskSource, 0, 0, tw, th);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = fill;
            cctx.fillRect(0, 0, tw, th);
            return c;
        };

        // Top-left studio light angle for blind deboss bevel rim
        const lightAngleRad = (60 * Math.PI) / 180;
        const bevelOffset = Math.max(1.8, tw * 0.0026);
        const dx = Math.cos(lightAngleRad) * bevelOffset;
        const dy = Math.sin(lightAngleRad) * bevelOffset;

        octx.drawImage(paintMask(bevelHighlight), pad + dx, pad + dy, tw, th);
        octx.drawImage(paintMask(bevelShadow), pad - dx * 0.85, pad - dy * 0.85, tw, th);
        octx.drawImage(paintMask(recessColor), pad, pad, tw, th);
        return out;
    });

    if (method === 'diepdruk') {
        const padPx = Math.max(6, Math.round(tw * 0.008));
        const padWorld = (padPx / tw) * artW;
        ctx.drawImage(
            styledCanvas,
            artX - padWorld,
            artY - padWorld,
            artW + padWorld * 2,
            artH + padWorld * 2
        );
    } else {
        ctx.drawImage(styledCanvas, artX, artY, artW, artH);
    }
}

/**
 * Generates synchronized 1:1 PBR canvas textures (Color, Metalness, Roughness, Bump)
 * for a specific 3D product rig lid print zone (`outside_lid` or `inside_lid`).
 */
export interface LidTextureOptions {
    debossBlurPx?: number;
}

export function generateLidTextures(
    store: ConfiguratorStore,
    zoneId: PrintZone,
    existing?: LidTextureSet,
    options?: LidTextureOptions
): LidTextureSet {
    const product = store.product;
    const aspect = product.widthMm / product.depthMm;
    const widthPx = 2048;
    const heightPx = Math.max(512, Math.round(widthPx / aspect));

    const colorCanvas =
        existing && existing.widthPx === widthPx && existing.heightPx === heightPx
            ? existing.colorCanvas
            : createOffscreen(widthPx, heightPx);
    const metalnessCanvas =
        existing && existing.widthPx === widthPx && existing.heightPx === heightPx
            ? existing.metalnessCanvas
            : createOffscreen(widthPx, heightPx);
    const roughnessCanvas =
        existing && existing.widthPx === widthPx && existing.heightPx === heightPx
            ? existing.roughnessCanvas
            : createOffscreen(widthPx, heightPx);
    const bumpCanvas =
        existing && existing.widthPx === widthPx && existing.heightPx === heightPx
            ? existing.bumpCanvas
            : createOffscreen(widthPx, heightPx);
    const artworkMaskCanvas =
        existing && existing.widthPx === widthPx && existing.heightPx === heightPx
            ? existing.artworkMaskCanvas
            : createOffscreen(widthPx, heightPx);

    const substrateHex = product.surfaceHex;

    // 1. Color Map
    const cCtx = colorCanvas.getContext('2d', { colorSpace: 'srgb' })!;
    cCtx.fillStyle = substrateHex;
    cCtx.fillRect(0, 0, widthPx, heightPx);

    // Subtle Kraft paper micro-fiber grain
    cCtx.save();
    for (let i = 0; i < 1800; i++) {
        const gx = (((i * 733) % 997) / 997) * widthPx;
        const gy = (((i * 359) % 991) / 991) * heightPx;
        cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
        cCtx.fillRect(gx, gy, 2, 1.5);
    }
    cCtx.restore();

    // 2. Metalness Map (base kraft = 0)
    const mCtx = metalnessCanvas.getContext('2d')!;
    mCtx.fillStyle = '#000000';
    mCtx.fillRect(0, 0, widthPx, heightPx);

    // 3. Roughness Map (base kraft paper = 0.76 light / 0.66 dark)
    const baseRoughByte = Math.round((product.isDarkSubstrate ? 0.66 : 0.76) * 255);
    const rCtx = roughnessCanvas.getContext('2d')!;
    rCtx.fillStyle = `rgb(${baseRoughByte},${baseRoughByte},${baseRoughByte})`;
    rCtx.fillRect(0, 0, widthPx, heightPx);

    // 4. Bump Map (clean neutral surface = rgb(230) so debossing bump has pure physical relief)
    const bCtx = bumpCanvas.getContext('2d')!;
    bCtx.fillStyle = 'rgb(230,230,230)';
    bCtx.fillRect(0, 0, widthPx, heightPx);

    // 5. Artwork Coverage Mask (black = bare kraft 100%, white = printed design area)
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

        const paintChannel = (targetCtx: CanvasRenderingContext2D, fillColor: string, blurPx = 0) => {
            const tmp = createOffscreen(tw, th);
            const tctx = tmp.getContext('2d');
            if (!tctx) return;
            tctx.drawImage(artwork.maskCanvas, 0, 0, tw, th);
            tctx.globalCompositeOperation = 'source-in';
            tctx.fillStyle = fillColor;
            tctx.fillRect(0, 0, tw, th);
            targetCtx.save();
            targetCtx.translate(cx, cy);
            if (rotRad !== 0) targetCtx.rotate(rotRad);
            if (blurPx > 0) targetCtx.filter = `blur(${blurPx}px)`;
            targetCtx.drawImage(tmp, -artW / 2, -artH / 2, artW, artH);
            targetCtx.restore();
        };

        paintChannel(maskCtx, '#ffffff');

        if (method === 'diepdruk') {
            // Physically-based blind debossing: NO fake 2D highlight/shadow in albedo;
            // only subtle compressed-fiber cavity darkening + real multi-pass blurred bump map.
            paintChannel(cCtx, product.isDarkSubstrate ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.055)', 2.0);
        } else {
            cCtx.save();
            cCtx.translate(cx, cy);
            if (rotRad !== 0) cCtx.rotate(rotRad);
            drawStyledArtwork(cCtx, store, zoneId, artwork, -artW / 2, -artH / 2, artW, artH, substrateHex);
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
            // Multi-pass blurred height ramp (matching Houdini Blur Texture) for smooth sloped die walls
            const blurBase = Math.max(0.5, options?.debossBlurPx ?? 5.0);
            paintChannel(rCtx, 'rgb(218,218,218)', 1.2);
            paintChannel(bCtx, 'rgb(145,145,145)', blurBase * 1.5);
            paintChannel(bCtx, 'rgb(78,78,78)', blurBase * 0.9);
            paintChannel(bCtx, 'rgb(24,24,24)', blurBase * 0.55);
        } else if (method === 'zeefdruk') {
            paintChannel(rCtx, 'rgb(122,122,122)');
            paintChannel(bCtx, 'rgb(245,245,245)', 0.5);
        } else {
            // Digitale Druk (Mimaki UV ink slight gloss)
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

/**
 * Interactive 2D Drukproef / Opstand Canvas Controller.
 * - Live mode: Clean interactive 2D box lid & magnetic flap blueprint with safe-margin
 *   guide, placed artwork, selection handles, and toggleable red mm callouts.
 * - Export mode: Official Paco Verpakkingen Drukproef PNG (single or dual side-by-side
 *   Outside + Inside views, header logo, info table, RGB/CMYK & FSC® disclaimer).
 */
export class DrukproefCanvas2D {
    private canvas: HTMLCanvasElement;
    private store: ConfiguratorStore;
    private lidRect: LidDrawRect = { x: 0, y: 0, w: 0, h: 0, pxPerMm: 1 };
    private isDragging = false;
    private isPanning = false;
    private dragStartWorld = { x: 0, y: 0 };
    private dragStartOffset = { x: 0, y: 0 };
    private panStartPointer = { x: 0, y: 0 };
    private panStartOffset = { x: 0, y: 0 };
    private isHoveringArtwork = false;
    private dpr = 1;
    private cssW = 560;
    private cssH = 620;
    private viewZoom = 1;
    private viewPan = { x: 0, y: 0 };
    private zoomChangeCb: ((zoom: number) => void) | null = null;
    private pacoLogoImg: HTMLImageElement | null = null;
    private pacoLogoReady = false;
    private resizeObserver: ResizeObserver | null = null;
    private readOnly = false;
    private pipMode = false;

    constructor(canvas: HTMLCanvasElement, store: ConfiguratorStore) {
        this.canvas = canvas;
        this.store = store;
        this.loadPacoLogo();
        this.bindPointerEvents();
        this.observeResize();
    }

    setReadOnly(ro: boolean): void {
        if (this.readOnly === ro) return;
        this.readOnly = ro;
        this.isDragging = false;
        this.isHoveringArtwork = false;
        if (ro) {
            this.store.setSelectedDesign(false);
        }
        this.canvas.style.cursor = this.pipMode
            ? 'pointer'
            : ro
              ? 'grab'
              : 'default';
        this.render();
    }

    isReadOnly(): boolean {
        return this.readOnly;
    }

    setPipMode(pip: boolean): void {
        if (this.pipMode === pip) return;
        this.pipMode = pip;
        this.isDragging = false;
        this.isPanning = false;
        this.isHoveringArtwork = false;
        if (pip) {
            this.viewZoom = 1;
            this.viewPan = { x: 0, y: 0 };
            this.zoomChangeCb?.(this.viewZoom);
        }
        this.canvas.style.cursor = pip
            ? 'pointer'
            : this.readOnly
              ? 'grab'
              : 'default';
        this.render();
    }

    private observeResize(): void {
        if (typeof ResizeObserver === 'undefined') return;
        const target = this.canvas.parentElement || this.canvas;
        this.resizeObserver = new ResizeObserver(() => {
            this.render();
        });
        this.resizeObserver.observe(target);
    }

    dispose(): void {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
    }

    private loadPacoLogo(): void {
        const img = new Image();
        img.onload = () => {
            this.pacoLogoImg = img;
            this.pacoLogoReady = img.naturalWidth > 0 && img.naturalHeight > 0;
            this.render();
        };
        img.onerror = () => {
            this.pacoLogoReady = false;
        };
        img.src = '/images/paco/paco-logo.png';
    }

    onViewChange(cb: (zoom: number) => void): void {
        this.zoomChangeCb = cb;
    }

    getZoom(): number {
        return this.viewZoom;
    }

    setZoom(nextZoom: number, anchorScreen?: { x: number; y: number }): void {
        const clamped = Math.max(0.5, Math.min(4.0, Math.round(nextZoom * 100) / 100));
        if (Math.abs(clamped - this.viewZoom) < 0.001) return;

        const ax = anchorScreen?.x ?? this.cssW / 2;
        const ay = anchorScreen?.y ?? this.cssH / 2;
        const worldPt = this.screenToWorld(ax, ay);

        this.viewZoom = clamped;
        this.viewPan.x = ax - this.cssW / 2 - (worldPt.x - this.cssW / 2) * this.viewZoom;
        this.viewPan.y = ay - this.cssH / 2 - (worldPt.y - this.cssH / 2) * this.viewZoom;

        if (Math.abs(this.viewZoom - 1) < 0.02 && !anchorScreen) {
            this.viewPan = { x: 0, y: 0 };
        }
        this.zoomChangeCb?.(this.viewZoom);
        this.render();
    }

    stepZoom(delta: number): void {
        this.setZoom(this.viewZoom + delta);
    }

    resetView(): void {
        this.viewZoom = 1;
        this.viewPan = { x: 0, y: 0 };
        this.zoomChangeCb?.(this.viewZoom);
        this.render();
    }

    private screenToWorld(sx: number, sy: number): { x: number; y: number } {
        return {
            x: (sx - this.cssW / 2 - this.viewPan.x) / this.viewZoom + this.cssW / 2,
            y: (sy - this.cssH / 2 - this.viewPan.y) / this.viewZoom + this.cssH / 2,
        };
    }

    private bindPointerEvents(): void {
        const toCanvasLocal = (ev: PointerEvent | WheelEvent) => {
            const rect = this.canvas.getBoundingClientRect();
            return {
                x: ev.clientX - rect.left,
                y: ev.clientY - rect.top,
            };
        };

        this.canvas.addEventListener(
            'wheel',
            (ev: WheelEvent) => {
                if (this.pipMode) return;
                ev.preventDefault();
                const pt = toCanvasLocal(ev);
                const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
                this.setZoom(this.viewZoom * factor, pt);
            },
            { passive: false }
        );

        this.canvas.addEventListener('pointerdown', (ev: PointerEvent) => {
            if (this.pipMode) return;
            const pt = toCanvasLocal(ev);
            const worldPt = this.screenToWorld(pt.x, pt.y);
            const zone = this.store.activeZone;

            // Read-only review mode: left-click anywhere drags to pan (no artwork selection/dragging)
            if (this.readOnly) {
                ev.preventDefault();
                this.isPanning = true;
                this.panStartPointer = pt;
                this.panStartOffset = { ...this.viewPan };
                this.canvas.setPointerCapture(ev.pointerId);
                this.canvas.style.cursor = 'grabbing';
                return;
            }

            // Middle mouse button, right-click hold, or Alt+click always pans
            if (ev.button === 1 || ev.button === 2 || ev.altKey) {
                ev.preventDefault();
                this.isPanning = true;
                this.panStartPointer = pt;
                this.panStartOffset = { ...this.viewPan };
                this.canvas.setPointerCapture(ev.pointerId);
                this.canvas.style.cursor = 'move';
                return;
            }

            if (zone.enabled && zone.artwork && this.isPointInArtwork(worldPt.x, worldPt.y)) {
                this.store.setSelectedDesign(true);
                this.isDragging = true;
                this.dragStartWorld = worldPt;
                this.dragStartOffset = {
                    x: zone.offsetXMm,
                    y: zone.offsetYMm,
                };
                this.canvas.setPointerCapture(ev.pointerId);
                this.canvas.style.cursor = 'grabbing';
            } else {
                this.store.setSelectedDesign(false);
                if (this.viewZoom > 1.01) {
                    this.isPanning = true;
                    this.panStartPointer = pt;
                    this.panStartOffset = { ...this.viewPan };
                    this.canvas.setPointerCapture(ev.pointerId);
                    this.canvas.style.cursor = 'move';
                }
            }
        });

        this.canvas.addEventListener('pointermove', (ev: PointerEvent) => {
            if (this.pipMode) return;
            const pt = toCanvasLocal(ev);
            if (this.isPanning) {
                this.viewPan.x = this.panStartOffset.x + (pt.x - this.panStartPointer.x);
                this.viewPan.y = this.panStartOffset.y + (pt.y - this.panStartPointer.y);
                this.render();
                return;
            }

            if (this.readOnly) {
                this.canvas.style.cursor = 'grab';
                return;
            }

            const worldPt = this.screenToWorld(pt.x, pt.y);
            if (this.isDragging && this.lidRect.pxPerMm > 0) {
                const dxMm = (worldPt.x - this.dragStartWorld.x) / this.lidRect.pxPerMm;
                const dyMm = (worldPt.y - this.dragStartWorld.y) / this.lidRect.pxPerMm;
                let nextX = this.dragStartOffset.x + dxMm;
                let nextY = this.dragStartOffset.y + dyMm;

                // Subtle magnetic center snap within ±1.8 mm
                if (Math.abs(nextX) < 1.8) nextX = 0;
                if (Math.abs(nextY) < 1.8) nextY = 0;

                this.store.setArtworkOffset(nextX, nextY, false);
                return;
            }

            const over = this.isPointInArtwork(worldPt.x, worldPt.y);
            if (over !== this.isHoveringArtwork) {
                this.isHoveringArtwork = over;
                this.canvas.style.cursor = over
                    ? 'grab'
                    : this.viewZoom > 1.01
                      ? 'move'
                      : 'default';
                this.render();
            }
        });

        const endDrag = (ev: PointerEvent) => {
            if (!this.isDragging && !this.isPanning) return;
            const wasDragging = this.isDragging;
            this.isDragging = false;
            this.isPanning = false;
            try {
                this.canvas.releasePointerCapture(ev.pointerId);
            } catch {
                // ignore
            }
            this.canvas.style.cursor = this.pipMode
                ? 'pointer'
                : this.readOnly
                  ? 'grab'
                  : this.isHoveringArtwork
                    ? 'grab'
                    : this.viewZoom > 1.01
                      ? 'move'
                      : 'default';
            if (wasDragging && !this.readOnly) {
                const zone = this.store.activeZone;
                if (zone.enabled && zone.artwork) {
                    this.store.setArtworkOffset(zone.offsetXMm, zone.offsetYMm, true);
                }
            }
            this.render();
        };

        this.canvas.addEventListener('pointerup', endDrag);
        this.canvas.addEventListener('pointercancel', endDrag);
        this.canvas.addEventListener('contextmenu', (ev: MouseEvent) => {
            if (!this.pipMode) ev.preventDefault();
        });
    }

    private isPointInArtwork(worldX: number, worldY: number): boolean {
        const zone = this.store.activeZone;
        if (!zone.enabled || !zone.artwork) return false;
        const art = zone.artwork;
        const { x, y, w, h, pxPerMm } = this.lidRect;
        const artW = zone.artworkWidthMm * pxPerMm;
        const artH = (zone.artworkWidthMm / art.aspectRatio) * pxPerMm;
        const artCx = x + w / 2 + zone.offsetXMm * pxPerMm;
        const artCy = y + h / 2 + zone.offsetYMm * pxPerMm;
        const padHit = 8 / Math.max(0.5, this.viewZoom);

        const dx = worldX - artCx;
        const dy = worldY - artCy;
        const negRad = -((zone.rotationDeg || 0) * Math.PI) / 180;
        const lx = dx * Math.cos(negRad) - dy * Math.sin(negRad);
        const ly = dx * Math.sin(negRad) + dy * Math.cos(negRad);
        return Math.abs(lx) <= artW / 2 + padHit && Math.abs(ly) <= artH / 2 + padHit;
    }

    render(): void {
        const host = this.canvas.parentElement || this.canvas;
        const rect = host.getBoundingClientRect();
        this.cssW = Math.max(120, Math.round(rect.width || 560));
        this.cssH = Math.max(120, Math.round(rect.height || 620));
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        const targetW = Math.round(this.cssW * this.dpr);
        const targetH = Math.round(this.cssH * this.dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }

        const ctx = this.canvas.getContext('2d', { colorSpace: 'srgb' });
        if (!ctx) return;

        ctx.save();
        ctx.scale(this.dpr, this.dpr);
        this.drawLiveWorkspace(ctx, this.cssW, this.cssH);
        ctx.restore();
    }

    /** Exports a crisp high-res PNG data URL of the full official Paco Drukproef sheet */
    exportSnapshotDataUrl(): string {
        const hasOutside = this.store.hasActiveDesign('outside_lid');
        const hasInside = this.store.hasActiveDesign('inside_lid');
        const isDual = hasOutside && hasInside;
        const singleZone: PrintZone = hasOutside
            ? 'outside_lid'
            : hasInside
              ? 'inside_lid'
              : this.store.data.printZone;

        const exportW = isDual ? 1600 : 1200;
        const exportH = isDual ? 1140 : Math.round(exportW * 1.24);
        const out = createOffscreen(exportW, exportH);
        const ctx = out.getContext('2d');
        if (ctx) {
            this.drawExportProofSheet(ctx, exportW, exportH, isDual, singleZone);
        }
        return out.toDataURL('image/png');
    }

    private drawLiveWorkspace(ctx: CanvasRenderingContext2D, w: number, h: number): void {
        const backdropHex = '#ECF2F9';

        // Studio backdrop fill
        ctx.fillStyle = backdropHex;
        ctx.fillRect(0, 0, w, h);

        // Compute consistent layout rect BEFORE drawing grid so Outside & Inside lids
        // always share the exact same physical pxPerMm scale regardless of whether a zone has artwork.
        const isCompactPip = this.pipMode || w < 380 || h < 320;
        const topPad = isCompactPip
            ? 12
            : Math.max(122, Math.round(h * 0.125));
        const bottomPad = isCompactPip ? 12 : Math.max(66, Math.round(h * 0.09));
        const rightPad = isCompactPip ? 12 : Math.max(22, Math.round(w * 0.035));
        // Keep the 2D box cleanly clear of the top-left 332px placement panel in Editor mode
        const leftPad = isCompactPip
            ? 12
            : !this.readOnly && w >= 760
              ? Math.min(352, Math.round(w * 0.32))
              : rightPad;

        const viewRect = {
            x: leftPad,
            y: topPad,
            w: Math.max(80, w - leftPad - rightPad),
            h: Math.max(80, h - topPad - bottomPad),
        };
        const scaleRefW = Math.min(w, 860);
        const product = this.store.product;
        const dimReserveTop = Math.round(scaleRefW * 0.036);
        const dimReserveBottom = Math.round(scaleRefW * 0.042);
        const dimReserveRight = Math.round(scaleRefW * 0.075);
        const dimReserveLeft = Math.round(scaleRefW * 0.068);
        const availW = Math.max(80, viewRect.w - dimReserveLeft - dimReserveRight);
        const availH = Math.max(80, viewRect.h - dimReserveTop - dimReserveBottom);
        // Reserve symmetric flap clearance above & below so the main lid stays dead-centered
        // vertically (both on grid origin and when toggling Outside <-> Inside Lid)
        const sharedPxPerMm = Math.min(
            availW / product.widthMm,
            availH / (product.depthMm + product.flapDropMm * 2)
        );

        ctx.save();
        ctx.translate(w / 2 + this.viewPan.x, h / 2 + this.viewPan.y);
        ctx.scale(this.viewZoom, this.viewZoom);
        ctx.translate(-w / 2, -h / 2);

        // True millimeter-locked architectural grid (10 mm minor / 50 mm major) + intersection dots
        const topLeftWorld = this.screenToWorld(0, 0);
        const botRightWorld = this.screenToWorld(w, h);
        const gridOriginX = viewRect.x + dimReserveLeft + availW / 2;
        const gridOriginY = viewRect.y + dimReserveTop + availH / 2;
        const minorMm = 10;
        const majorEvery = 5; // 50 mm major grid
        const minorStep = Math.max(6, minorMm * sharedPxPerMm);

        ctx.save();
        const lineW = 1 / Math.max(this.viewZoom, 0.25);

        const gxIdxStart = Math.floor((topLeftWorld.x - gridOriginX) / minorStep);
        const gxIdxEnd = Math.ceil((botRightWorld.x - gridOriginX) / minorStep);
        const gyIdxStart = Math.floor((topLeftWorld.y - gridOriginY) / minorStep);
        const gyIdxEnd = Math.ceil((botRightWorld.y - gridOriginY) / minorStep);

        // Minor grid lines (10 mm)
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(30, 58, 138, 0.055)';
        ctx.lineWidth = lineW;
        for (let ix = gxIdxStart; ix <= gxIdxEnd; ix++) {
            if (ix % majorEvery === 0) continue;
            const x = gridOriginX + ix * minorStep;
            ctx.moveTo(x, topLeftWorld.y);
            ctx.lineTo(x, botRightWorld.y);
        }
        for (let iy = gyIdxStart; iy <= gyIdxEnd; iy++) {
            if (iy % majorEvery === 0) continue;
            const y = gridOriginY + iy * minorStep;
            ctx.moveTo(topLeftWorld.x, y);
            ctx.lineTo(botRightWorld.x, y);
        }
        ctx.stroke();

        // Major grid lines (50 mm)
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(30, 58, 138, 0.12)';
        ctx.lineWidth = lineW;
        for (let ix = gxIdxStart; ix <= gxIdxEnd; ix++) {
            if (ix % majorEvery !== 0) continue;
            const x = gridOriginX + ix * minorStep;
            ctx.moveTo(x, topLeftWorld.y);
            ctx.lineTo(x, botRightWorld.y);
        }
        for (let iy = gyIdxStart; iy <= gyIdxEnd; iy++) {
            if (iy % majorEvery !== 0) continue;
            const y = gridOriginY + iy * minorStep;
            ctx.moveTo(topLeftWorld.x, y);
            ctx.lineTo(botRightWorld.x, y);
        }
        ctx.stroke();

        // Crisp drafting dots at grid intersections
        const minorDot = 1.2 / Math.max(this.viewZoom, 0.4);
        const majorDot = 2.2 / Math.max(this.viewZoom, 0.4);
        ctx.fillStyle = 'rgba(30, 58, 138, 0.14)';
        for (let ix = gxIdxStart; ix <= gxIdxEnd; ix++) {
            const x = gridOriginX + ix * minorStep;
            for (let iy = gyIdxStart; iy <= gyIdxEnd; iy++) {
                if (ix % majorEvery === 0 && iy % majorEvery === 0) continue;
                const y = gridOriginY + iy * minorStep;
                ctx.fillRect(x - minorDot / 2, y - minorDot / 2, minorDot, minorDot);
            }
        }
        ctx.fillStyle = 'rgba(30, 58, 138, 0.27)';
        for (let ix = gxIdxStart; ix <= gxIdxEnd; ix++) {
            if (ix % majorEvery !== 0) continue;
            const x = gridOriginX + ix * minorStep;
            for (let iy = gyIdxStart; iy <= gyIdxEnd; iy++) {
                if (iy % majorEvery !== 0) continue;
                const y = gridOriginY + iy * minorStep;
                ctx.fillRect(x - majorDot / 2, y - majorDot / 2, majorDot, majorDot);
            }
        }
        ctx.restore();

        this.drawBoxView(ctx, {
            zoneId: this.store.data.printZone,
            rect: viewRect,
            isExport: false,
            showBorderMargins: isCompactPip ? false : this.store.data.showBorderMargins,
            showArtworkSize: isCompactPip ? false : this.store.data.showArtworkSize,
            scaleRefW,
            backdropColor: backdropHex,
            viewLabel: null,
            forcedPxPerMm: sharedPxPerMm,
        });

        ctx.restore();

        // Map-style dynamic scale bar (screen-space, bottom-center)
        if (!isCompactPip && w >= 520) {
            this.drawMapScaleBar(ctx, w, h, sharedPxPerMm * this.viewZoom, minorMm);
        }
    }

    private drawMapScaleBar(
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        screenPxPerMm: number,
        gridMinorMm: number
    ): void {
        if (screenPxPerMm <= 0) return;

        // Pick a clean round millimeter bar length whose pixel width sits nicely in [84..165] px
        const candidates = [5, 10, 20, 25, 50, 100, 150, 200, 250, 500];
        let barMm = 50;
        let bestScore = Infinity;
        for (const mm of candidates) {
            const px = mm * screenPxPerMm;
            if (px >= 76 && px <= 175) {
                const score = Math.abs(px - 118);
                if (score < bestScore) {
                    bestScore = score;
                    barMm = mm;
                }
            }
        }
        if (bestScore === Infinity) {
            barMm = screenPxPerMm * 50 < 76 ? 200 : 10;
        }

        const barW = Math.round(barMm * screenPxPerMm);
        const barH = 6;
        const segments = barMm % 5 === 0 ? 5 : 4;
        const segW = barW / segments;
        const padX = 12;
        const legendText = `Grid ${gridMinorMm} mm`;

        ctx.save();
        ctx.font = "700 12px 'Inconsolata', monospace";
        const legendW = ctx.measureText(legendText).width;
        const pillW = Math.ceil(padX * 2 + barW + 16 + legendW);
        const pillH = 34;
        // Position cleanly at bottom-right just above the zoom controls (zero collision with bottom-left hint)
        const pillX = Math.round(w - 14 - pillW);
        const pillY = Math.round(h - 58 - pillH);

        // Frosted white scale card
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.rect(pillX, pillY, pillW, pillH);
        ctx.fill();
        ctx.stroke();

        const barX = pillX + padX;
        const barY = pillY + 20;

        // Alternating black & white cartographic scale segments
        for (let i = 0; i < segments; i++) {
            const sx = barX + i * segW;
            ctx.fillStyle = i % 2 === 0 ? '#18181A' : '#FFFFFF';
            ctx.fillRect(sx, barY, segW, barH);
        }
        ctx.strokeStyle = '#18181A';
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barW, barH);

        // End ticks + crisp labels above bar
        ctx.fillStyle = '#18181A';
        ctx.textBaseline = 'bottom';
        ctx.textAlign = 'left';
        ctx.fillText('0', barX, barY - 3);
        ctx.textAlign = 'right';
        ctx.fillText(`${barMm} mm`, barX + barW, barY - 3);

        // Subtle vertical divider + grid unit readout
        const divX = barX + barW + 8;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.beginPath();
        ctx.moveTo(divX, pillY + 7);
        ctx.lineTo(divX, pillY + pillH - 7);
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(legendText, divX + 8, pillY + pillH / 2 + 0.5);

        ctx.restore();
    }

    private drawExportProofSheet(
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        isDual: boolean,
        singleZone: PrintZone
    ): void {
        const pad = Math.round(w * 0.048);

        // White Proof Sheet background
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);

        // Subtle outer hairline border
        ctx.strokeStyle = '#E4E2DC';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

        // --- TOP HEADER ---
        const headerY = pad;
        const headerScaleW = isDual ? 1280 : w;

        // Left Official Paco Verpakkingen logo
        if (this.pacoLogoReady && this.pacoLogoImg) {
            const logoAspect = this.pacoLogoImg.naturalWidth / this.pacoLogoImg.naturalHeight;
            let logoH = Math.round(headerScaleW * 0.028);
            let logoW = logoH * logoAspect;
            const maxLogoW = w * 0.34;
            if (logoW > maxLogoW) {
                logoW = maxLogoW;
                logoH = logoW / logoAspect;
            }
            ctx.drawImage(this.pacoLogoImg, pad, headerY + 2, logoW, logoH);
        } else {
            ctx.fillStyle = '#18181A';
            ctx.font = `800 ${Math.round(headerScaleW * 0.028)}px 'Albert Sans', sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('PACO VERPAKKINGEN', pad, headerY);
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#71717A';
        ctx.font = `600 ${Math.round(headerScaleW * 0.0165)}px Inconsolata, monospace`;
        const zoneHeaderText = isDual
            ? 'ZONES: BUITENKANT & BINNENKANT DEKSEL / OUTSIDE & INSIDE LID'
            : singleZone === 'outside_lid'
              ? 'ZONE: BUITENKANT DEKSEL / OUTSIDE LID'
              : 'ZONE: BINNENKANT DEKSEL / INSIDE LID';
        ctx.fillText(zoneHeaderText, pad, headerY + Math.round(headerScaleW * 0.04));

        // Right-aligned bilingual proof chrome
        const today = new Date();
        const dateStr = `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(2, '0')}-${today.getFullYear()}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#18181A';
        ctx.font = `800 ${Math.round(headerScaleW * 0.023)}px 'Albert Sans', sans-serif`;
        ctx.fillText('DIGITALE DRUKPROEF / DIGITAL PROOF', w - pad, headerY);

        ctx.fillStyle = '#52525B';
        ctx.font = `600 ${Math.round(headerScaleW * 0.0175)}px Inconsolata, monospace`;
        ctx.fillText(dateStr, w - pad, headerY + Math.round(headerScaleW * 0.029));
        ctx.fillText(
            `VERSIE ${this.store.data.version} / VERSION ${this.store.data.version}`,
            w - pad,
            headerY + Math.round(headerScaleW * 0.05)
        );

        // Divider rule
        const dividerY = headerY + Math.round(headerScaleW * 0.082);
        ctx.strokeStyle = '#D4D4D8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, dividerY);
        ctx.lineTo(w - pad, dividerY);
        ctx.stroke();

        // --- PRODUCT FLAT DRAWING AREA ---
        const rowH = Math.round(headerScaleW * 0.03);
        const tableH = 5 * rowH + 14;
        const footerH = tableH + Math.round(headerScaleW * 0.082);
        const drawingTop = dividerY + Math.round(h * 0.028);
        const drawingBottom = h - footerH - Math.round(h * 0.024);
        const areaH = Math.max(240, drawingBottom - drawingTop);

        if (isDual) {
            const colGap = Math.round(w * 0.04);
            const colW = (w - pad * 2 - colGap) / 2;

            // Subtle vertical divider between Outside and Inside views
            ctx.save();
            ctx.strokeStyle = '#E4E4E7';
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(w / 2, drawingTop + 6);
            ctx.lineTo(w / 2, drawingBottom - 6);
            ctx.stroke();
            ctx.restore();

            // Compute shared pxPerMm so Outside and Inside render at exact 1:1 scale
            const product = this.store.product;
            const totalDrawMmW = product.widthMm;
            const totalDrawMmH = product.depthMm + product.flapDropMm;
            const colAvailW = colW - Math.round(colW * 0.16);
            const colAvailH = areaH - Math.round(areaH * 0.22);
            const sharedPxPerMm = Math.min(colAvailW / totalDrawMmW, colAvailH / totalDrawMmH);

            this.drawBoxView(ctx, {
                zoneId: 'outside_lid',
                rect: { x: pad, y: drawingTop, w: colW, h: areaH },
                isExport: true,
                showBorderMargins: true,
                showArtworkSize: true,
                scaleRefW: 820,
                backdropColor: '#FFFFFF',
                viewLabel: 'OUTSIDE / BUITENKANT DEKSEL',
                forcedPxPerMm: sharedPxPerMm,
            });

            this.drawBoxView(ctx, {
                zoneId: 'inside_lid',
                rect: { x: pad + colW + colGap, y: drawingTop, w: colW, h: areaH },
                isExport: true,
                showBorderMargins: true,
                showArtworkSize: true,
                scaleRefW: 820,
                backdropColor: '#FFFFFF',
                viewLabel: 'INSIDE / BINNENKANT DEKSEL',
                forcedPxPerMm: sharedPxPerMm,
            });
        } else {
            const label =
                singleZone === 'outside_lid'
                    ? 'OUTSIDE / BUITENKANT DEKSEL'
                    : 'INSIDE / BINNENKANT DEKSEL';
            this.drawBoxView(ctx, {
                zoneId: singleZone,
                rect: { x: pad, y: drawingTop, w: w - pad * 2, h: areaH },
                isExport: true,
                showBorderMargins: true,
                showArtworkSize: true,
                scaleRefW: w,
                backdropColor: '#FFFFFF',
                viewLabel: label,
            });
        }

        // --- NORMALIZED INFO TABLE + EXPORT-ONLY FSC DISCLAIMER ---
        this.drawFooterInfoAndDisclaimer(ctx, w, h, pad, footerH, tableH, rowH, true);
    }

    private drawBoxView(
        ctx: CanvasRenderingContext2D,
        opts: {
            zoneId: PrintZone;
            rect: { x: number; y: number; w: number; h: number };
            isExport: boolean;
            showBorderMargins: boolean;
            showArtworkSize: boolean;
            scaleRefW: number;
            backdropColor: string;
            viewLabel: string | null;
            forcedPxPerMm?: number;
        }
    ): void {
        const { zoneId, rect, isExport, showBorderMargins, showArtworkSize, scaleRefW, backdropColor, viewLabel } = opts;
        const product = this.store.product;
        const zone = this.store.getZoneDesign(zoneId);
        const preflight = this.store.getPreflightForZone(zoneId);
        const methodSpec = PRINT_METHODS[zone.printMethod];
        const lang = this.store.data.language;
        const isOutside = zoneId === 'outside_lid';

        // Optional view heading label (used in export single/dual views)
        let labelReserveTop = 0;
        if (viewLabel) {
            const lblSize = Math.max(12, Math.round(scaleRefW * 0.0175));
            ctx.save();
            ctx.fillStyle = '#18181A';
            ctx.font = `800 ${lblSize}px Inconsolata, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(viewLabel, rect.x + rect.w / 2, rect.y);
            ctx.restore();
            labelReserveTop = lblSize + 14;
        }

        // Reserve inner margins for dimension bars (top/bottom width bars + left/right height bars)
        const dimReserveTop = Math.round(scaleRefW * 0.036);
        const dimReserveBottom = Math.round(scaleRefW * 0.042);
        const dimReserveRight = Math.round(scaleRefW * 0.075);
        const dimReserveLeft = Math.round(scaleRefW * 0.068);

        const availW = Math.max(80, rect.w - dimReserveLeft - dimReserveRight);
        const availH = Math.max(80, rect.h - labelReserveTop - dimReserveTop - dimReserveBottom);

        const totalDrawMmW = product.widthMm;
        const totalDrawMmH = product.depthMm + product.flapDropMm;
        const pxPerMm =
            opts.forcedPxPerMm ?? Math.min(availW / totalDrawMmW, availH / totalDrawMmH);

        const lidPxW = product.widthMm * pxPerMm;
        const lidPxH = product.depthMm * pxPerMm;
        const flapPxH = product.flapDropMm * pxPerMm;

        const totalPxH = lidPxH + flapPxH;
        const contentAreaX = rect.x + dimReserveLeft;
        const contentAreaY = rect.y + labelReserveTop + dimReserveTop;
        const lidX = contentAreaX + (availW - lidPxW) / 2;

        // In live workspace, center vertically on the MAIN LID (matching 3D world origin & preventing
        // vertical jump when flipping Outside <-> Inside). In PDF export, center the full lid + flap.
        let lidY: number;
        let flapY: number;
        let startY: number;
        if (!isExport) {
            lidY = contentAreaY + (availH - lidPxH) / 2;
            flapY = isOutside ? lidY + lidPxH : lidY - flapPxH;
            startY = Math.min(lidY, flapY);
        } else {
            startY = contentAreaY + (availH - totalPxH) / 2;
            lidY = isOutside ? startY : startY + flapPxH;
            flapY = isOutside ? lidY + lidPxH : startY;
        }

        if (!isExport) {
            this.lidRect = { x: lidX, y: lidY, w: lidPxW, h: lidPxH, pxPerMm };
        }

        const substrateHex = product.surfaceHex2d ?? (isOutside ? product.surfaceHex : product.interiorHex);

        // Subtle shadow behind box blueprint in live workspace
        if (!isExport) {
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.12)';
            ctx.shadowBlur = 22;
            ctx.shadowOffsetY = 6;
            ctx.fillStyle = substrateHex;
            ctx.fillRect(lidX, startY, lidPxW, totalPxH);
            ctx.restore();
        }

        // Draw magnetic front flap (klep)
        ctx.save();
        ctx.fillStyle = substrateHex;
        ctx.strokeStyle = product.isDarkSubstrate ? '#44444A' : '#A19C91';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.rect(lidX, flapY, lidPxW, flapPxH);
        ctx.fill();
        ctx.stroke();

        // Subtle label on Klep
        ctx.fillStyle = product.isDarkSubstrate ? 'rgba(255,255,255,0.4)' : 'rgba(24,24,27,0.45)';
        ctx.font = `600 ${Math.max(9, Math.round(scaleRefW * 0.0145))}px Inconsolata, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('MAGNEETKLEP / MAGNETIC FLAP', lidX + lidPxW / 2, flapY + flapPxH / 2);
        ctx.restore();

        // Draw main Lid rectangle
        ctx.save();
        ctx.fillStyle = substrateHex;
        ctx.strokeStyle = product.isDarkSubstrate ? '#52525B' : '#8A857A';
        ctx.lineWidth = 1.4;
        ctx.fillRect(lidX, lidY, lidPxW, lidPxH);
        ctx.strokeRect(lidX, lidY, lidPxW, lidPxH);

        // Crease / Hinge dashed line between Lid and Flap
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = product.isDarkSubstrate ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1.1;
        const creaseY = isOutside ? lidY + lidPxH : lidY;
        ctx.beginPath();
        ctx.moveTo(lidX, creaseY);
        ctx.lineTo(lidX + lidPxW, creaseY);
        ctx.stroke();
        ctx.restore();

        // Subtle live center crosshair axes on lid
        if (!isExport) {
            ctx.save();
            ctx.strokeStyle = product.isDarkSubstrate
                ? 'rgba(255, 255, 255, 0.09)'
                : 'rgba(24, 24, 27, 0.08)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(lidX + lidPxW / 2, lidY + 6);
            ctx.lineTo(lidX + lidPxW / 2, lidY + lidPxH - 6);
            ctx.moveTo(lidX + 6, lidY + lidPxH / 2);
            ctx.lineTo(lidX + lidPxW - 6, lidY + lidPxH / 2);
            ctx.stroke();
            ctx.restore();
        }

        // Draw Safe-Margin dashed guide inside lid
        const safePx = methodSpec.safeMarginMm * pxPerMm;
        const safeBroken = preflight ? !preflight.metrics.isSafeMarginOk : false;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = safeBroken
            ? '#ED1C24'
            : product.isDarkSubstrate
              ? 'rgba(130, 200, 255, 0.45)'
              : 'rgba(0, 114, 188, 0.45)';
        ctx.lineWidth = safeBroken ? 1.4 : 1;
        ctx.strokeRect(
            lidX + safePx,
            lidY + safePx,
            Math.max(4, lidPxW - safePx * 2),
            Math.max(4, lidPxH - safePx * 2)
        );
        ctx.setLineDash([]);
        ctx.fillStyle = safeBroken
            ? '#ED1C24'
            : product.isDarkSubstrate
              ? 'rgba(160, 215, 255, 0.7)'
              : 'rgba(0, 100, 170, 0.75)';
        ctx.font = `600 ${Math.max(9, Math.round(scaleRefW * 0.0135))}px Inconsolata, monospace`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`SAFE ${methodSpec.safeMarginMm} mm`, lidX + safePx + 4, lidY + safePx + 3);
        ctx.restore();

        // Draw Artwork for zone (if enabled & present)
        const artwork = zone.enabled ? zone.artwork : null;
        if (artwork) {
            const artW = zone.artworkWidthMm * pxPerMm;
            const artH = (zone.artworkWidthMm / artwork.aspectRatio) * pxPerMm;
            const artCx = lidX + lidPxW / 2 + zone.offsetXMm * pxPerMm;
            const artCy = lidY + lidPxH / 2 + zone.offsetYMm * pxPerMm;
            const rotRad = ((zone.rotationDeg || 0) * Math.PI) / 180;

            const displayScale = isExport ? 1 : this.viewZoom * this.dpr;
            ctx.save();
            ctx.beginPath();
            ctx.rect(lidX, lidY, lidPxW, lidPxH);
            ctx.clip();
            ctx.translate(artCx, artCy);
            if (rotRad !== 0) ctx.rotate(rotRad);
            drawStyledArtwork(
                ctx,
                this.store,
                zoneId,
                artwork,
                -artW / 2,
                -artH / 2,
                artW,
                artH,
                substrateHex,
                displayScale
            );
            ctx.restore();

            // Crisp selection bounding box or subtle hover outline (never on exported PNG or read-only review)
            if (!isExport && !this.readOnly) {
                ctx.save();
                ctx.translate(artCx, artCy);
                if (rotRad !== 0) ctx.rotate(rotRad);
                if (this.store.data.selectedDesign) {
                    const bx = -artW / 2 - 3;
                    const by = -artH / 2 - 3;
                    const bw = artW + 6;
                    const bh = artH + 6;
                    ctx.strokeStyle = '#0EA5E9';
                    ctx.lineWidth = 1.5;
                    ctx.setLineDash([]);
                    ctx.strokeRect(bx, by, bw, bh);

                    // Subtle corner handles
                    const hs = 6;
                    const corners: Array<[number, number]> = [
                        [bx, by],
                        [bx + bw, by],
                        [bx, by + bh],
                        [bx + bw, by + bh],
                    ];
                    ctx.fillStyle = '#FFFFFF';
                    ctx.strokeStyle = '#0EA5E9';
                    ctx.lineWidth = 1.4;
                    for (const [hx, hy] of corners) {
                        ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
                        ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
                    }
                } else if (this.isHoveringArtwork || this.isDragging) {
                    ctx.strokeStyle = '#38BDF8';
                    ctx.lineWidth = 1.2;
                    ctx.setLineDash([4, 3]);
                    ctx.strokeRect(-artW / 2 - 2, -artH / 2 - 2, artW + 4, artH + 4);
                }
                ctx.restore();
            }

            // --- RED OPSTAND-STYLE MM CALLOUTS (using rotated outer bounding box) ---
            if ((showBorderMargins || showArtworkSize) && preflight) {
                const rotArtW = preflight.metrics.rotatedWidthMm * pxPerMm;
                const rotArtH = preflight.metrics.rotatedHeightMm * pxPerMm;
                const rotArtX = artCx - rotArtW / 2;
                const rotArtY = artCy - rotArtH / 2;
                this.drawOpstandCallouts(
                    ctx,
                    lidX,
                    lidY,
                    lidPxW,
                    lidPxH,
                    rotArtX,
                    rotArtY,
                    rotArtW,
                    rotArtH,
                    preflight.metrics,
                    scaleRefW,
                    isOutside,
                    backdropColor,
                    showBorderMargins,
                    showArtworkSize
                );
            }
        } else {
            // Empty zone placeholder hint inside lid
            ctx.save();
            ctx.fillStyle = product.isDarkSubstrate
                ? 'rgba(255, 255, 255, 0.45)'
                : 'rgba(24, 24, 27, 0.45)';
            const isCompact = this.pipMode || scaleRefW < 380;
            ctx.font = `600 ${Math.max(isCompact ? 9 : 11, Math.round(scaleRefW * 0.0185))}px 'Albert Sans', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const emptyMsg =
                lang === 'en'
                    ? 'No design placed on this zone'
                    : 'Geen ontwerp geplaatst op deze zone';
            if (this.readOnly || isCompact) {
                ctx.fillText(emptyMsg, lidX + lidPxW / 2, lidY + lidPxH / 2);
            } else {
                const subMsg =
                    lang === 'en'
                        ? 'Upload artwork or add the sample design in section 04'
                        : 'Upload een logo of voeg een ontwerp toe in stap 04';
                ctx.fillText(emptyMsg, lidX + lidPxW / 2, lidY + lidPxH / 2 - 10);
                ctx.font = `400 ${Math.max(9.5, Math.round(scaleRefW * 0.0145))}px 'Albert Sans', sans-serif`;
                ctx.fillText(subMsg, lidX + lidPxW / 2, lidY + lidPxH / 2 + 10);
            }
            ctx.restore();
        }

        // Outer lid width dimension annotation
        const isDarkBackdrop = backdropColor === '#0F2744';
        const outerDimColor = isDarkBackdrop ? '#BAE6FD' : '#52525B';
        const outerDimY = isOutside
            ? flapY + flapPxH + Math.round(scaleRefW * 0.022)
            : startY - Math.round(scaleRefW * 0.02);
        this.drawOuterDimensionBar(
            ctx,
            lidX,
            outerDimY,
            lidPxW,
            `${product.widthMm} mm`,
            outerDimColor,
            scaleRefW,
            backdropColor
        );

        // Outer lid depth & magnetic flap height annotations on left side
        const outerDimX = lidX - Math.round(scaleRefW * 0.024);
        this.drawVerticalOuterDimensionBar(
            ctx,
            outerDimX,
            lidY,
            lidPxH,
            `${product.depthMm} mm`,
            outerDimColor,
            scaleRefW,
            backdropColor
        );
        this.drawVerticalOuterDimensionBar(
            ctx,
            outerDimX,
            flapY,
            flapPxH,
            `${Math.round(product.flapDropMm)} mm`,
            outerDimColor,
            scaleRefW,
            backdropColor
        );
    }

    private drawOuterDimensionBar(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        width: number,
        label: string,
        color: string,
        sheetW: number,
        backdropColor = '#FFFFFF'
    ): void {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 0.9;
        ctx.font = `600 ${Math.max(9, Math.round(sheetW * 0.0155))}px Inconsolata, monospace`;
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x, y + 4);
        ctx.moveTo(x + width, y - 4);
        ctx.lineTo(x + width, y + 4);
        ctx.moveTo(x, y);
        ctx.lineTo(x + width, y);
        ctx.stroke();

        const tw = ctx.measureText(label).width + 10;
        ctx.fillStyle = backdropColor;
        ctx.fillRect(x + width / 2 - tw / 2, y - 7, tw, 14);
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + width / 2, y);
        ctx.restore();
    }

    private drawVerticalOuterDimensionBar(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        height: number,
        label: string,
        color: string,
        sheetW: number,
        backdropColor = '#FFFFFF'
    ): void {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 0.9;
        ctx.font = `600 ${Math.max(9, Math.round(sheetW * 0.0155))}px Inconsolata, monospace`;
        ctx.beginPath();
        ctx.moveTo(x - 4, y);
        ctx.lineTo(x + 4, y);
        ctx.moveTo(x - 4, y + height);
        ctx.lineTo(x + 4, y + height);
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + height);
        ctx.stroke();

        const tw = ctx.measureText(label).width + 10;
        ctx.translate(x, y + height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = backdropColor;
        ctx.fillRect(-tw / 2, -7, tw, 14);
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 0);
        ctx.restore();
    }

    private drawOpstandCallouts(
        ctx: CanvasRenderingContext2D,
        lidX: number,
        lidY: number,
        lidW: number,
        lidH: number,
        artX: number,
        artY: number,
        artW: number,
        artH: number,
        metrics: NonNullable<ConfiguratorStore['preflight']>['metrics'],
        sheetW: number,
        isOutside: boolean,
        backdropColor = '#FFFFFF',
        showBorderMargins = true,
        showArtworkSize = true
    ): void {
        const RED = backdropColor === '#0F2744' ? '#FF6B7A' : '#ED1C24';
        const fontSize = Math.max(9, Math.round(sheetW * 0.015));
        ctx.save();
        ctx.strokeStyle = RED;
        ctx.fillStyle = RED;
        ctx.lineWidth = 1;
        ctx.font = `700 ${fontSize}px Inconsolata, monospace`;

        const drawMarginSegment = (
            x1: number,
            y1: number,
            x2: number,
            y2: number,
            label: string,
            isHoriz: boolean
        ) => {
            if (Math.hypot(x2 - x1, y2 - y1) < 3) return;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            if (isHoriz) {
                ctx.moveTo(x1, y1 - 3.5);
                ctx.lineTo(x1, y1 + 3.5);
                ctx.moveTo(x2, y2 - 3.5);
                ctx.lineTo(x2, y2 + 3.5);
            } else {
                ctx.moveTo(x1 - 3.5, y1);
                ctx.lineTo(x1 + 3.5, y1);
                ctx.moveTo(x2 - 3.5, y2);
                ctx.lineTo(x2 + 3.5, y2);
            }
            ctx.stroke();

            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            const textW = ctx.measureText(label).width + 6;
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.fillRect(mx - textW / 2, my - 7, textW, 14);
            ctx.fillStyle = RED;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, mx, my);
        };

        // 4 margin callouts from artwork bounding box to lid edges (omit when <= 0.1 mm / overhanging)
        if (showBorderMargins) {
            const midX = artX + artW / 2;
            const midY = artY + artH / 2;
            if (metrics.leftMarginMm > 0.1) {
                drawMarginSegment(lidX, midY, artX, midY, `${metrics.leftMarginMm.toFixed(1)}`, true);
            }
            if (metrics.rightMarginMm > 0.1) {
                drawMarginSegment(
                    artX + artW,
                    midY,
                    lidX + lidW,
                    midY,
                    `${metrics.rightMarginMm.toFixed(1)}`,
                    true
                );
            }
            if (metrics.topMarginMm > 0.1) {
                drawMarginSegment(midX, lidY, midX, artY, `${metrics.topMarginMm.toFixed(1)}`, false);
            }
            if (metrics.bottomMarginMm > 0.1) {
                drawMarginSegment(
                    midX,
                    artY + artH,
                    midX,
                    lidY + lidH,
                    `${metrics.bottomMarginMm.toFixed(1)}`,
                    false
                );
            }
        }

        // Outer Artwork W x H mm dimension ticks outside lid (away from magnetic flap)
        if (showArtworkSize) {
            const dimY = isOutside
                ? lidY - Math.round(sheetW * 0.022)
                : lidY + lidH + Math.round(sheetW * 0.022);
            const anchorY = isOutside ? artY : artY + artH;
            const tickEndY = isOutside ? dimY - 4 : dimY + 4;
            ctx.strokeStyle = RED;
            ctx.beginPath();
            ctx.moveTo(artX, anchorY);
            ctx.lineTo(artX, tickEndY);
            ctx.moveTo(artX + artW, anchorY);
            ctx.lineTo(artX + artW, tickEndY);
            ctx.moveTo(artX, dimY);
            ctx.lineTo(artX + artW, dimY);
            ctx.stroke();

            const wLabel = `${metrics.rotatedWidthMm.toFixed(1)} mm`;
            const wTw = ctx.measureText(wLabel).width + 8;
            ctx.fillStyle = backdropColor;
            ctx.fillRect(artX + artW / 2 - wTw / 2, dimY - 7, wTw, 14);
            ctx.fillStyle = RED;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(wLabel, artX + artW / 2, dimY);

            // Right-side Artwork Height bar
            const dimX = lidX + lidW + Math.round(sheetW * 0.022);
            ctx.beginPath();
            ctx.moveTo(artX + artW, artY);
            ctx.lineTo(dimX + 4, artY);
            ctx.moveTo(artX + artW, artY + artH);
            ctx.lineTo(dimX + 4, artY + artH);
            ctx.moveTo(dimX, artY);
            ctx.lineTo(dimX, artY + artH);
            ctx.stroke();

            const hLabel = `${metrics.rotatedHeightMm.toFixed(1)} mm`;
            ctx.save();
            ctx.translate(dimX + 10, artY + artH / 2);
            ctx.rotate(-Math.PI / 2);
            const hTw = ctx.measureText(hLabel).width + 8;
            ctx.fillStyle = backdropColor;
            ctx.fillRect(-hTw / 2, -7, hTw, 14);
            ctx.fillStyle = RED;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(hLabel, 0, 0);
            ctx.restore();
        }

        ctx.restore();
    }

    private drawFooterInfoAndDisclaimer(
        ctx: CanvasRenderingContext2D,
        w: number,
        h: number,
        pad: number,
        footerH: number,
        tableH: number,
        rowH: number,
        includeDisclaimer: boolean
    ): void {
        const product = this.store.product;
        const topY = h - footerH;
        const boxW = w - pad * 2;
        const rows = [
            ['Ref. nummer:', product.ref],
            ['Formaat:', product.formatMm],
            ['Materiaal:', `${product.materialBoard} · ${product.colorName} (${product.paperWeight})`],
            ['Opdruk kleur:', this.store.getOpdrukKleurLabel()],
            ['Druktechniek:', this.store.getDruktechniekLabel()],
        ];

        // Grey background box matching Paco DRUKPROEF standard
        ctx.fillStyle = '#F2F2F0';
        ctx.fillRect(pad, topY, boxW, tableH);
        ctx.strokeStyle = '#E0DFDB';
        ctx.lineWidth = 1;
        ctx.strokeRect(pad, topY, boxW, tableH);

        const labelX = pad + 12;
        const valX = pad + Math.round(boxW * 0.28);
        const fontSz = Math.max(9.5, Math.round(w * 0.0175));

        rows.forEach(([k, v], idx) => {
            const ry = topY + 10 + idx * rowH;
            ctx.fillStyle = '#52525B';
            ctx.font = `700 ${fontSz}px 'Albert Sans', sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(k, labelX, ry);

            ctx.fillStyle = '#18181A';
            ctx.font = `600 ${fontSz}px 'Albert Sans', sans-serif`;
            ctx.fillText(v, valX, ry, boxW - (valX - pad) - 10);
        });

        if (!includeDisclaimer) return;

        // Export-only Disclaimer with colored RGB / CMYK letters + Bold FSC® disclosure
        const discY = topY + tableH + 10;
        const discFont = Math.max(8, Math.round(w * 0.0138));
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `400 ${discFont}px 'Albert Sans', sans-serif`;
        ctx.fillStyle = '#52525B';

        const prefix = 'Let op: kleuren op uw beeldscherm (';
        ctx.fillText(prefix, pad, discY);
        let cx = pad + ctx.measureText(prefix).width;

        const rgbLetters: Array<[string, string]> = [
            ['R', '#ED1C24'],
            ['G', '#00A651'],
            ['B', '#0072BC'],
        ];
        for (const [ch, col] of rgbLetters) {
            ctx.fillStyle = col;
            ctx.font = `700 ${discFont}px 'Albert Sans', sans-serif`;
            ctx.fillText(ch, cx, discY);
            cx += ctx.measureText(ch).width;
        }

        ctx.fillStyle = '#52525B';
        ctx.font = `400 ${discFont}px 'Albert Sans', sans-serif`;
        const midTxt = ') kunnen afwijken van de werkelijke drukkleuren (';
        ctx.fillText(midTxt, cx, discY);
        cx += ctx.measureText(midTxt).width;

        const cmykLetters: Array<[string, string]> = [
            ['C', '#00AEEF'],
            ['M', '#EC008C'],
            ['Y', '#D4A800'],
            ['K', '#18181A'],
        ];
        for (const [ch, col] of cmykLetters) {
            ctx.fillStyle = col;
            ctx.font = `700 ${discFont}px 'Albert Sans', sans-serif`;
            ctx.fillText(ch, cx, discY);
            cx += ctx.measureText(ch).width;
        }

        ctx.fillStyle = '#52525B';
        ctx.font = `400 ${discFont}px 'Albert Sans', sans-serif`;
        ctx.fillText('). Tolerantie positie ± 2 mm.', cx, discY);

        // Bold FSC® disclosure line
        ctx.fillStyle = '#18181A';
        ctx.font = `700 ${discFont}px 'Albert Sans', sans-serif`;
        ctx.fillText(
            `*Een ${product.fscStatus} FSC® certificering is alleen geldig indien dit vermeld staat op de factuur.`,
            pad,
            discY + Math.round(discFont * 1.45),
            boxW
        );
    }
}
