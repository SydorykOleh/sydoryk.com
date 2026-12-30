import * as THREE from 'three/webgpu';

export type KraftTextureMode = 'live' | 'baked';

export interface MaterialSettings {
    // Global Surface & Deboss
    paperSheen: number;
    lidTextureScale: number;
    debossBumpScale: number;
    debossBlurPx: number;
    // Layer 1 — Base1: Paper Grain
    baseAmount: number;
    baseScale: number;
    baseMaskGamma: number;
    baseNormalAmount: number;
    baseRoughAmount: number;
    baseRoughGamma: number;
    baseRoughGain: number;
    baseRoughLift: number;
    baseColorAmount: number;
    baseColorGamma: number;
    baseColorGain: number;
    baseColorLift: number;
    // Layer 2 — Imperfection1: Scratches
    scratchAmount: number;
    scratchScale: number;
    scratchMaskGamma: number;
    scratchBumpAmount: number;
    scratchRoughAmount: number;
    scratchRoughGamma: number;
    scratchRoughGain: number;
    scratchRoughLift: number;
    scratchColorAmount: number;
    scratchColorGamma: number;
    scratchColorGain: number;
    scratchColorLift: number;
    // Layer 3 — Imperfection2: Smudges
    smudgeAmount: number;
    smudgeScale: number;
    smudgeMaskGamma: number;
    smudgeBumpAmount: number;
    smudgeRoughAmount: number;
    smudgeRoughGamma: number;
    smudgeRoughGain: number;
    smudgeRoughLift: number;
    smudgeColorAmount: number;
    smudgeColorGamma: number;
    smudgeColorGain: number;
    smudgeColorLift: number;
    // Layer 4 — Procedural: Board Warp (GPU zero-tiling)
    procAmount: number;
    procScale: number;
    procMaskGamma: number;
    procBumpAmount: number;
    procRoughAmount: number;
    procRoughGamma: number;
    procRoughGain: number;
    procRoughLift: number;
    procColorAmount: number;
    procColorGamma: number;
    procColorGain: number;
    procColorLift: number;
}

export const DEFAULT_MATERIAL_SETTINGS: MaterialSettings = {
    paperSheen: 0.38,
    lidTextureScale: 0.25,
    debossBumpScale: 4.0,
    debossBlurPx: 2.5,
    // Paper Grain
    baseAmount: 1.0,
    baseScale: 1.0,
    baseMaskGamma: 0.3,
    baseNormalAmount: 0.5,
    baseRoughAmount: 1.0,
    baseRoughGamma: 1.0,
    baseRoughGain: 0.9,
    baseRoughLift: 0.0,
    baseColorAmount: 0.0,
    baseColorGamma: 1.0,
    baseColorGain: 1.0,
    baseColorLift: 0.0,
    // Scratches
    scratchAmount: 0.0,
    scratchScale: 1.5,
    scratchMaskGamma: 1.0,
    scratchBumpAmount: -0.04,
    scratchRoughAmount: 0.0,
    scratchRoughGamma: 1.4,
    scratchRoughGain: 1.0,
    scratchRoughLift: 0.0,
    scratchColorAmount: 1.0,
    scratchColorGamma: 1.0,
    scratchColorGain: 0.9,
    scratchColorLift: 0.0,
    // Smudges
    smudgeAmount: 1.0,
    smudgeScale: 1.0,
    smudgeMaskGamma: 0.5,
    smudgeBumpAmount: -0.1,
    smudgeRoughAmount: 1.0,
    smudgeRoughGamma: 1.0,
    smudgeRoughGain: 0.96,
    smudgeRoughLift: 0.0,
    smudgeColorAmount: 1.0,
    smudgeColorGamma: 1.1,
    smudgeColorGain: 1.0,
    smudgeColorLift: 0.0,
    // Board Warp
    procAmount: 1.0,
    procScale: 0.01,
    procMaskGamma: 1.0,
    procBumpAmount: 0.02,
    procRoughAmount: 0.0,
    procRoughGamma: 1.0,
    procRoughGain: 1.04,
    procRoughLift: 0.0,
    procColorAmount: 0.0,
    procColorGamma: 1.02,
    procColorGain: 1.0,
    procColorLift: 0.0,
};

const FULL_SIZE = 2048;
const LID_FULL_SIZE = 2048;
const NOISE_SIZE = 512;
const PREVIEW_SIZE = 256;
const BASE_TILE_PER_METER = 4.0; // 25cm x 25cm tile at 2048px = 8.2 px/mm (matches lid sharpness)

function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Generates a seamless tileable 2D value-noise FBM buffer in [0..1] for macro cardboard warp.
 */
function buildSeamlessNoiseBuffer(size: number): Float32Array {
    const out = new Float32Array(size * size);
    const octaves = [
        { freq: 2, amp: 0.56 },
        { freq: 4, amp: 0.30 },
        { freq: 8, amp: 0.14 },
    ];
    let seed = 42071;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    for (const oct of octaves) {
        const g = oct.freq;
        const grid = new Float32Array(g * g);
        for (let i = 0; i < grid.length; i++) grid[i] = rand();

        for (let y = 0; y < size; y++) {
            const fy = (y / size) * g;
            const y0 = Math.floor(fy) % g;
            const y1 = (y0 + 1) % g;
            const ty = fy - Math.floor(fy);
            const sy = ty * ty * (3 - 2 * ty);
            const row = y * size;
            for (let x = 0; x < size; x++) {
                const fx = (x / size) * g;
                const x0 = Math.floor(fx) % g;
                const x1 = (x0 + 1) % g;
                const tx = fx - Math.floor(fx);
                const sx = tx * tx * (3 - 2 * tx);

                const v00 = grid[y0 * g + x0];
                const v10 = grid[y0 * g + x1];
                const v01 = grid[y1 * g + x0];
                const v11 = grid[y1 * g + x1];
                const v0 = v00 + (v10 - v00) * sx;
                const v1 = v01 + (v11 - v01) * sx;
                out[row + x] += (v0 + (v1 - v0) * sy) * oct.amp;
            }
        }
    }
    return out;
}

function loadImagePixels(url: string, size: number): Promise<Uint8ClampedArray | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const c = document.createElement('canvas');
                c.width = size;
                c.height = size;
                const ctx = c.getContext('2d', { willReadFrequently: true });
                if (!ctx) {
                    resolve(null);
                    return;
                }
                ctx.drawImage(img, 0, 0, size, size);
                resolve(ctx.getImageData(0, 0, size, size).data);
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

function sampleGrayBilinearWrap(buf: Uint8ClampedArray, size: number, u: number, v: number): number {
    const mask = size - 1;
    const fu = ((u % 1) + 1) % 1;
    const fv = ((v % 1) + 1) % 1;
    const x = fu * size;
    const y = fv * size;
    const x0 = (x | 0) & mask;
    const y0 = (y | 0) & mask;
    const x1 = (x0 + 1) & mask;
    const y1 = (y0 + 1) & mask;
    const tx = x - (x | 0);
    const ty = y - (y | 0);
    const r0 = y0 * size;
    const r1 = y1 * size;
    const v00 = buf[(r0 + x0) * 4];
    const v10 = buf[(r0 + x1) * 4];
    const v01 = buf[(r1 + x0) * 4];
    const v11 = buf[(r1 + x1) * 4];
    const v0 = v00 + (v10 - v00) * tx;
    const v1 = v01 + (v11 - v01) * tx;
    return (v0 + (v1 - v0) * ty) / 255;
}

function sampleNormalBilinearWrap(
    buf: Uint8ClampedArray,
    size: number,
    u: number,
    v: number,
    out: [number, number]
): void {
    const mask = size - 1;
    const fu = ((u % 1) + 1) % 1;
    const fv = ((v % 1) + 1) % 1;
    const x = fu * size;
    const y = fv * size;
    const x0 = (x | 0) & mask;
    const y0 = (y | 0) & mask;
    const x1 = (x0 + 1) & mask;
    const y1 = (y0 + 1) & mask;
    const tx = x - (x | 0);
    const ty = y - (y | 0);
    const i00 = (y0 * size + x0) * 4;
    const i10 = (y0 * size + x1) * 4;
    const i01 = (y1 * size + x0) * 4;
    const i11 = (y1 * size + x1) * 4;
    const r0 = buf[i00] + (buf[i10] - buf[i00]) * tx;
    const r1 = buf[i01] + (buf[i11] - buf[i01]) * tx;
    const g0 = buf[i00 + 1] + (buf[i10 + 1] - buf[i00 + 1]) * tx;
    const g1 = buf[i01 + 1] + (buf[i11 + 1] - buf[i01 + 1]) * tx;
    out[0] = ((r0 + (r1 - r0) * ty) / 255) * 2 - 1;
    out[1] = ((g0 + (g1 - g0) * ty) / 255) * 2 - 1;
}

function sampleFloatWrap(buf: Float32Array, size: number, u: number, v: number): number {
    const fu = ((u % 1) + 1) % 1;
    const fv = ((v % 1) + 1) % 1;
    const x = fu * size;
    const y = fv * size;
    const x0 = Math.floor(x) % size;
    const y0 = Math.floor(y) % size;
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const tx = x - Math.floor(x);
    const ty = y - Math.floor(y);
    const v00 = buf[y0 * size + x0];
    const v10 = buf[y0 * size + x1];
    const v01 = buf[y1 * size + x0];
    const v11 = buf[y1 * size + x1];
    const v0 = v00 + (v10 - v00) * tx;
    const v1 = v01 + (v11 - v01) * tx;
    return v0 + (v1 - v0) * ty;
}

/**
 * Composites the 4 Houdini-mirrored Kraft cardstock layers (Base1 Cellulose,
 * Imperfection1 Scratches, Imperfection2 Smudges, Procedural Board Warp) into
 * reusable tileable CanvasTextures mapped onto locked rest-frame meter UVs.
 */
export class KraftSurfaceComposer {
    private baseNormalData: Uint8ClampedArray | null = null;
    private baseRoughData: Uint8ClampedArray | null = null;
    private scratchData: Uint8ClampedArray | null = null;
    private smudgeData: Uint8ClampedArray | null = null;
    private procNoise: Float32Array | null = null;
    loaded = false;
    private lastIsDarkSubstrate = false;
    private worker: Worker | null = null;
    private workerReady = false;
    private nextJobId = 1;
    private pendingJobs = new Map<number, (msg: any) => void>();

    private normalCanvas: HTMLCanvasElement;
    private roughCanvas: HTMLCanvasElement;
    private albedoCanvas: HTMLCanvasElement;

    private previewNormalCanvas: HTMLCanvasElement;
    private previewRoughCanvas: HTMLCanvasElement;
    private previewAlbedoCanvas: HTMLCanvasElement;
    private previewLidNormalCanvas: HTMLCanvasElement;
    private previewLidRoughCanvas: HTMLCanvasElement;
    private previewLidAlbedoCanvas: HTMLCanvasElement;

    private lidNormalCanvas: HTMLCanvasElement;
    private lidRoughCanvas: HTMLCanvasElement;
    private lidAlbedoCanvas: HTMLCanvasElement;
    private lidInsideNormalCanvas: HTMLCanvasElement;
    private lidInsideRoughCanvas: HTMLCanvasElement;
    private lidInsideAlbedoCanvas: HTMLCanvasElement;

    private bakedNormalCanvas: HTMLCanvasElement;
    private bakedRoughCanvas: HTMLCanvasElement;
    private bakedAlbedoCanvas: HTMLCanvasElement;
    public hasBakedTextures = false;

    public normalTex: THREE.CanvasTexture;
    public roughnessTex: THREE.CanvasTexture;
    public albedoModTex: THREE.CanvasTexture;

    /** Shared-canvas normal wrappers bound to TEXCOORD_1 (channel=1) for seamless fiber bleed on Design Overlay */
    public designNormalTex: THREE.CanvasTexture;
    public designBakedNormalTex: THREE.CanvasTexture;

    public bakedNormalTex: THREE.CanvasTexture;
    public bakedRoughnessTex: THREE.CanvasTexture;
    public bakedAlbedoModTex: THREE.CanvasTexture;

    public lidNormalTex: THREE.CanvasTexture;
    public lidRoughnessTex: THREE.CanvasTexture;
    public lidAlbedoModTex: THREE.CanvasTexture;
    public lidInsideNormalTex: THREE.CanvasTexture;
    public lidInsideRoughnessTex: THREE.CanvasTexture;
    public lidInsideAlbedoModTex: THREE.CanvasTexture;

    constructor(anisotropy = 8) {
        const makeCanvas = (sz: number) => {
            const c = document.createElement('canvas');
            c.width = sz;
            c.height = sz;
            return c;
        };

        // Start non-active canvases at 1x1 (~4 bytes) and allocate full 2K buffers lazily on first use
        // so default Baked mode avoids ~144 MB of unused startup canvas RAM/VRAM.
        this.normalCanvas = makeCanvas(1);
        this.roughCanvas = makeCanvas(1);
        this.albedoCanvas = makeCanvas(1);
        this.previewNormalCanvas = makeCanvas(1);
        this.previewRoughCanvas = makeCanvas(1);
        this.previewAlbedoCanvas = makeCanvas(1);
        this.previewLidNormalCanvas = makeCanvas(1);
        this.previewLidRoughCanvas = makeCanvas(1);
        this.previewLidAlbedoCanvas = makeCanvas(1);
        this.lidNormalCanvas = makeCanvas(1);
        this.lidRoughCanvas = makeCanvas(1);
        this.lidAlbedoCanvas = makeCanvas(1);
        this.lidInsideNormalCanvas = makeCanvas(1);
        this.lidInsideRoughCanvas = makeCanvas(1);
        this.lidInsideAlbedoCanvas = makeCanvas(1);
        this.bakedNormalCanvas = makeCanvas(1);
        this.bakedRoughCanvas = makeCanvas(1);
        this.bakedAlbedoCanvas = makeCanvas(1);

        const fillNeutral = (c: HTMLCanvasElement, style: string) => {
            const ctx = c.getContext('2d');
            if (ctx) {
                ctx.fillStyle = style;
                ctx.fillRect(0, 0, c.width, c.height);
            }
        };
        fillNeutral(this.normalCanvas, 'rgb(128,128,255)');
        fillNeutral(this.bakedNormalCanvas, 'rgb(128,128,255)');
        fillNeutral(this.roughCanvas, 'rgb(204,204,204)');
        fillNeutral(this.bakedRoughCanvas, 'rgb(204,204,204)');
        // Linear 0.5-centered albedo modulation (0.5 = 1.0x neutral, <0.5 darkens, >0.5 brightens up to 2x)
        fillNeutral(this.albedoCanvas, 'rgb(128,128,128)');
        fillNeutral(this.bakedAlbedoCanvas, 'rgb(128,128,128)');

        const makeTex = (canvas: HTMLCanvasElement, isSRGB: boolean, repeatMeters: boolean) => {
            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.wrapS = repeatMeters ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
            tex.wrapT = repeatMeters ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
            if (repeatMeters) {
                tex.repeat.set(BASE_TILE_PER_METER, BASE_TILE_PER_METER);
            }
            tex.generateMipmaps = true;
            tex.anisotropy = anisotropy;
            return tex;
        };

        this.normalTex = makeTex(this.normalCanvas, false, true);
        this.roughnessTex = makeTex(this.roughCanvas, false, true);
        this.albedoModTex = makeTex(this.albedoCanvas, false, true);

        this.designNormalTex = makeTex(this.normalCanvas, false, true);
        (this.designNormalTex as any).channel = 1;
        this.designBakedNormalTex = makeTex(this.bakedNormalCanvas, false, true);
        (this.designBakedNormalTex as any).channel = 1;

        this.bakedNormalTex = makeTex(this.bakedNormalCanvas, false, true);
        this.bakedRoughnessTex = makeTex(this.bakedRoughCanvas, false, true);
        this.bakedAlbedoModTex = makeTex(this.bakedAlbedoCanvas, false, true);

        this.lidNormalTex = makeTex(this.lidNormalCanvas, false, false);
        this.lidRoughnessTex = makeTex(this.lidRoughCanvas, false, false);
        this.lidAlbedoModTex = makeTex(this.lidAlbedoCanvas, true, false);
        this.lidInsideNormalTex = makeTex(this.lidInsideNormalCanvas, false, false);
        this.lidInsideRoughnessTex = makeTex(this.lidInsideRoughCanvas, false, false);
        this.lidInsideAlbedoModTex = makeTex(this.lidInsideAlbedoCanvas, true, false);
    }

    async loadTextures(onReady?: () => void): Promise<void> {
        if (this.loaded) return;
        const [bn, br, sc, sm] = await Promise.all([
            loadImagePixels('/demos/packaging/kraft_base_normal.webp', FULL_SIZE),
            loadImagePixels('/demos/packaging/kraft_base_rough.webp', FULL_SIZE),
            loadImagePixels('/demos/packaging/kraft_scratches.webp', FULL_SIZE),
            loadImagePixels('/demos/packaging/kraft_smudges.webp', FULL_SIZE),
        ]);
        this.baseNormalData = bn;
        this.baseRoughData = br;
        this.scratchData = sc;
        this.smudgeData = sm;
        this.loaded = true;
        this.initWorker();
        onReady?.();
    }

    private ensureCanvasSize(c: HTMLCanvasElement, sz: number): void {
        if (c.width !== sz || c.height !== sz) {
            c.width = sz;
            c.height = sz;
        }
    }

    private getProcNoise(): Float32Array {
        if (!this.procNoise) {
            this.procNoise = buildSeamlessNoiseBuffer(NOISE_SIZE);
        }
        return this.procNoise;
    }

    setAnisotropy(anisotropy: number): void {
        const clamped = Math.max(1, Math.min(16, Math.round(anisotropy)));
        const allTex = [
            this.normalTex,
            this.designNormalTex,
            this.roughnessTex,
            this.albedoModTex,
            this.bakedNormalTex,
            this.designBakedNormalTex,
            this.bakedRoughnessTex,
            this.bakedAlbedoModTex,
            this.lidNormalTex,
            this.lidRoughnessTex,
            this.lidAlbedoModTex,
            this.lidInsideNormalTex,
            this.lidInsideRoughnessTex,
            this.lidInsideAlbedoModTex,
        ];
        for (const tex of allTex) {
            if (tex.anisotropy !== clamped) {
                tex.anisotropy = clamped;
                tex.needsUpdate = true;
            }
        }
    }

    async loadBakedTexturesFromDisk(targetSize = FULL_SIZE): Promise<boolean> {
        const S = Math.max(512, Math.min(FULL_SIZE, targetSize));
        const loadImg = (url: string): Promise<HTMLImageElement | null> =>
            new Promise((resolve) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => resolve(img);
                img.onerror = () => resolve(null);
                img.src = url;
            });
        const [nImg, rImg, aImg] = await Promise.all([
            loadImg('/demos/packaging/kraft_baked_normal.webp'),
            loadImg('/demos/packaging/kraft_baked_rough.webp'),
            loadImg('/demos/packaging/kraft_baked_albedo.webp'),
        ]);
        if (!nImg || !rImg || !aImg) return false;
        this.ensureCanvasSize(this.bakedNormalCanvas, S);
        this.ensureCanvasSize(this.bakedRoughCanvas, S);
        this.ensureCanvasSize(this.bakedAlbedoCanvas, S);
        this.bakedNormalCanvas.getContext('2d')!.drawImage(nImg, 0, 0, S, S);
        this.bakedRoughCanvas.getContext('2d')!.drawImage(rImg, 0, 0, S, S);
        this.bakedAlbedoCanvas.getContext('2d')!.drawImage(aImg, 0, 0, S, S);
        this.bakedNormalTex.needsUpdate = true;
        this.designBakedNormalTex.needsUpdate = true;
        if ((this.designBakedNormalTex as any).source) {
            (this.designBakedNormalTex as any).source.needsUpdate = true;
        }
        this.bakedRoughnessTex.needsUpdate = true;
        this.bakedAlbedoModTex.needsUpdate = true;
        this.hasBakedTextures = true;
        return true;
    }

    /**
     * Bakes the current 4-layer material look into a universal 2K tile set
     * centered at reference roughness 0.80 (zero clamp01 loss!) so Live and Baked
     * match 1:1 while each product scales roughness via mat.roughness = baseRough / 0.80.
     */
    async bakeUniversalLook(settings: MaterialSettings, isDarkSubstrate = false): Promise<boolean> {
        await this.rebuildAsync(settings, 0.8, isDarkSubstrate, true, FULL_SIZE);
        this.ensureCanvasSize(this.bakedNormalCanvas, FULL_SIZE);
        this.ensureCanvasSize(this.bakedRoughCanvas, FULL_SIZE);
        this.ensureCanvasSize(this.bakedAlbedoCanvas, FULL_SIZE);
        this.bakedNormalCanvas.getContext('2d')!.drawImage(this.normalCanvas, 0, 0, FULL_SIZE, FULL_SIZE);
        this.bakedRoughCanvas.getContext('2d')!.drawImage(this.roughCanvas, 0, 0, FULL_SIZE, FULL_SIZE);
        this.bakedAlbedoCanvas.getContext('2d')!.drawImage(this.albedoCanvas, 0, 0, FULL_SIZE, FULL_SIZE);
        this.bakedNormalTex.needsUpdate = true;
        this.designBakedNormalTex.needsUpdate = true;
        this.bakedRoughnessTex.needsUpdate = true;
        this.bakedAlbedoModTex.needsUpdate = true;
        this.hasBakedTextures = true;
        return true;
    }

    async downloadBakedWebPs(): Promise<void> {
        if (!this.hasBakedTextures) return;
        const files: Array<[string, HTMLCanvasElement]> = [
            ['kraft_baked_normal.webp', this.bakedNormalCanvas],
            ['kraft_baked_rough.webp', this.bakedRoughCanvas],
            ['kraft_baked_albedo.webp', this.bakedAlbedoCanvas],
        ];
        for (const [filename, canvas] of files) {
            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob((b) => resolve(b), 'image/webp', 0.94)
            );
            if (!blob) continue;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            await new Promise((r) => setTimeout(r, 180));
        }
    }

    private initWorker(): void {
        // Standalone showcase uses pre-baked 2K WebP kraft maps directly (no Web Worker needed).
        this.worker = null;
        this.workerReady = false;
    }

    async rebuildAsync(
        settings: MaterialSettings,
        baseRoughness: number,
        isDarkSubstrate: boolean,
        highRes = true,
        targetSize?: number
    ): Promise<boolean> {
        this.lastIsDarkSubstrate = isDarkSubstrate;
        const size = targetSize ?? (highRes ? FULL_SIZE : PREVIEW_SIZE);
        if (!this.worker || !this.workerReady) {
            this.rebuild(settings, baseRoughness, isDarkSubstrate, size >= FULL_SIZE);
            return true;
        }
        const jobId = this.nextJobId++;
        const res = await new Promise<any>((resolve) => {
            this.pendingJobs.set(jobId, resolve);
            this.worker!.postMessage({
                type: 'rebuildBody',
                jobId,
                settings,
                baseRoughness,
                isDarkSubstrate,
                size,
            });
        });
        if (!res) {
            this.rebuild(settings, baseRoughness, isDarkSubstrate, size >= FULL_SIZE);
            return true;
        }
        const S = res.size as number;
        this.ensureCanvasSize(this.normalCanvas, FULL_SIZE);
        this.ensureCanvasSize(this.roughCanvas, FULL_SIZE);
        this.ensureCanvasSize(this.albedoCanvas, FULL_SIZE);
        if (S === FULL_SIZE) {
            this.normalCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(res.nd), S, S), 0, 0);
            this.roughCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(res.rd), S, S), 0, 0);
            this.albedoCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(res.ad), S, S), 0, 0);
        } else {
            const tmp = document.createElement('canvas');
            tmp.width = tmp.height = S;
            const tctx = tmp.getContext('2d')!;
            tctx.putImageData(new ImageData(new Uint8ClampedArray(res.nd), S, S), 0, 0);
            this.normalCanvas.getContext('2d')!.drawImage(tmp, 0, 0, FULL_SIZE, FULL_SIZE);
            tctx.putImageData(new ImageData(new Uint8ClampedArray(res.rd), S, S), 0, 0);
            this.roughCanvas.getContext('2d')!.drawImage(tmp, 0, 0, FULL_SIZE, FULL_SIZE);
            tctx.putImageData(new ImageData(new Uint8ClampedArray(res.ad), S, S), 0, 0);
            this.albedoCanvas.getContext('2d')!.drawImage(tmp, 0, 0, FULL_SIZE, FULL_SIZE);
        }
        this.normalTex.needsUpdate = true;
        this.designNormalTex.needsUpdate = true;
        if ((this.designNormalTex as any).source) {
            (this.designNormalTex as any).source.needsUpdate = true;
        }
        this.roughnessTex.needsUpdate = true;
        this.albedoModTex.needsUpdate = true;
        return true;
    }

    async rebuildLidZoneAsync(
        zone: 'outside_lid' | 'inside_lid',
        settings: MaterialSettings,
        widthMm: number,
        depthMm: number,
        baseRoughness: number,
        bevelNormalTex: THREE.CanvasTexture | null,
        bevelStrength: number,
        artworkMaskCanvas: HTMLCanvasElement | null,
        highRes = true,
        debossHeightCanvas: HTMLCanvasElement | null = null,
        targetSize?: number
    ): Promise<boolean> {
        const S = targetSize ?? (highRes ? LID_FULL_SIZE : PREVIEW_SIZE);
        if (!this.worker || !this.workerReady) {
            this.rebuildLidZone(
                zone,
                settings,
                widthMm,
                depthMm,
                baseRoughness,
                bevelNormalTex,
                bevelStrength,
                artworkMaskCanvas,
                S >= LID_FULL_SIZE,
                debossHeightCanvas
            );
            return true;
        }
        let maskBuf: ArrayBuffer | null = null;
        if (artworkMaskCanvas) {
            const mc = document.createElement('canvas');
            mc.width = S;
            mc.height = S;
            const mctx = mc.getContext('2d');
            if (mctx) {
                mctx.drawImage(artworkMaskCanvas, 0, 0, S, S);
                maskBuf = mctx.getImageData(0, 0, S, S).data.buffer;
            }
        }
        let bevBuf: ArrayBuffer | null = null;
        let bevSize = S;
        if (bevelNormalTex?.image && bevelStrength > 0.001) {
            const bevCanvas = bevelNormalTex.image as HTMLCanvasElement;
            bevSize = bevCanvas.width || S;
            const bCtx = bevCanvas.getContext('2d');
            if (bCtx) {
                bevBuf = bCtx.getImageData(0, 0, bevSize, bevSize).data.buffer;
            }
        }
        let debBuf: ArrayBuffer | null = null;
        const debStrength = Math.max(0, settings.debossBumpScale);
        if (debossHeightCanvas && debStrength > 0.001) {
            const dc = document.createElement('canvas');
            dc.width = S;
            dc.height = S;
            const dctx = dc.getContext('2d');
            if (dctx) {
                dctx.drawImage(debossHeightCanvas, 0, 0, S, S);
                debBuf = dctx.getImageData(0, 0, S, S).data.buffer;
            }
        }
        const transfer: Transferable[] = [];
        if (maskBuf) transfer.push(maskBuf);
        if (bevBuf) transfer.push(bevBuf);
        if (debBuf) transfer.push(debBuf);

        const jobId = this.nextJobId++;
        const res = await new Promise<any>((resolve) => {
            this.pendingJobs.set(jobId, resolve);
            this.worker!.postMessage(
                {
                    type: 'rebuildLid',
                    jobId,
                    zone,
                    settings,
                    widthMm,
                    depthMm,
                    baseRoughness,
                    isDarkSubstrate: this.lastIsDarkSubstrate,
                    size: S,
                    bevelStrength,
                    bevData: bevBuf,
                    bevSize,
                    maskData: maskBuf,
                    debData: debBuf,
                },
                transfer
            );
        });
        if (!res) {
            this.rebuildLidZone(
                zone,
                settings,
                widthMm,
                depthMm,
                baseRoughness,
                bevelNormalTex,
                bevelStrength,
                artworkMaskCanvas,
                highRes,
                debossHeightCanvas
            );
            return true;
        }
        const targetNormalCanvas = zone === 'outside_lid' ? this.lidNormalCanvas : this.lidInsideNormalCanvas;
        const targetRoughCanvas = zone === 'outside_lid' ? this.lidRoughCanvas : this.lidInsideRoughCanvas;
        const targetAlbedoCanvas = zone === 'outside_lid' ? this.lidAlbedoCanvas : this.lidInsideAlbedoCanvas;
        const targetNormalTex = zone === 'outside_lid' ? this.lidNormalTex : this.lidInsideNormalTex;
        const targetRoughTex = zone === 'outside_lid' ? this.lidRoughnessTex : this.lidInsideRoughnessTex;
        const targetAlbedoTex = zone === 'outside_lid' ? this.lidAlbedoModTex : this.lidInsideAlbedoModTex;

        this.ensureCanvasSize(targetNormalCanvas, LID_FULL_SIZE);
        this.ensureCanvasSize(targetRoughCanvas, LID_FULL_SIZE);
        this.ensureCanvasSize(targetAlbedoCanvas, LID_FULL_SIZE);
        if (S === LID_FULL_SIZE) {
            targetNormalCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(res.nd), S, S), 0, 0);
            targetRoughCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(res.rd), S, S), 0, 0);
            targetAlbedoCanvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(res.ad), S, S), 0, 0);
        } else {
            const tmp = document.createElement('canvas');
            tmp.width = tmp.height = S;
            const tctx = tmp.getContext('2d')!;
            tctx.putImageData(new ImageData(new Uint8ClampedArray(res.nd), S, S), 0, 0);
            targetNormalCanvas.getContext('2d')!.drawImage(tmp, 0, 0, LID_FULL_SIZE, LID_FULL_SIZE);
            tctx.putImageData(new ImageData(new Uint8ClampedArray(res.rd), S, S), 0, 0);
            targetRoughCanvas.getContext('2d')!.drawImage(tmp, 0, 0, LID_FULL_SIZE, LID_FULL_SIZE);
            tctx.putImageData(new ImageData(new Uint8ClampedArray(res.ad), S, S), 0, 0);
            targetAlbedoCanvas.getContext('2d')!.drawImage(tmp, 0, 0, LID_FULL_SIZE, LID_FULL_SIZE);
        }
        targetNormalTex.needsUpdate = true;
        targetRoughTex.needsUpdate = true;
        targetAlbedoTex.needsUpdate = true;
        return true;
    }

    rebuild(
        settings: MaterialSettings,
        baseRoughness: number,
        isDarkSubstrate: boolean,
        highRes = true
    ): void {
        this.lastIsDarkSubstrate = isDarkSubstrate;
        const S = highRes ? FULL_SIZE : PREVIEW_SIZE;
        const srcS = FULL_SIZE;
        this.ensureCanvasSize(this.normalCanvas, FULL_SIZE);
        this.ensureCanvasSize(this.roughCanvas, FULL_SIZE);
        this.ensureCanvasSize(this.albedoCanvas, FULL_SIZE);
        if (!highRes) {
            this.ensureCanvasSize(this.previewNormalCanvas, PREVIEW_SIZE);
            this.ensureCanvasSize(this.previewRoughCanvas, PREVIEW_SIZE);
            this.ensureCanvasSize(this.previewAlbedoCanvas, PREVIEW_SIZE);
        }
        const dstN = highRes ? this.normalCanvas : this.previewNormalCanvas;
        const dstR = highRes ? this.roughCanvas : this.previewRoughCanvas;
        const dstA = highRes ? this.albedoCanvas : this.previewAlbedoCanvas;

        const nCtx = dstN.getContext('2d')!;
        const rCtx = dstR.getContext('2d')!;
        const aCtx = dstA.getContext('2d')!;

        const nImg = nCtx.createImageData(S, S);
        const rImg = rCtx.createImageData(S, S);
        const aImg = aCtx.createImageData(S, S);
        const nd = nImg.data;
        const rd = rImg.data;
        const ad = aImg.data;

        // Integer tiles per 25cm base tile (4 base tiles/m = 8.2 px/mm), inverted so higher scale = bigger pattern
        const toFreq = (scale: number) => Math.max(1, Math.round(2 / Math.max(0.25, scale)));

        const baseFreq = toFreq(settings.baseScale);
        const scratchFreq = toFreq(settings.scratchScale);
        const smudgeFreq = toFreq(settings.smudgeScale);
        const procFreq = Math.max(1, Math.round(20 / Math.max(0.25, settings.procScale)));

        const bn = this.baseNormalData;
        const br = this.baseRoughData;
        const sc = this.scratchData;
        const sm = this.smudgeData;
        const pn = this.getProcNoise();

        const baseAmt = clamp01(settings.baseAmount);
        const scratchAmt = clamp01(settings.scratchAmount);
        const smudgeAmt = clamp01(settings.smudgeAmount);
        const procAmt = clamp01(settings.procAmount);

        const baseMaskInvG = 1.0 / Math.max(0.05, settings.baseMaskGamma ?? 1.0);
        const baseNormAmt = settings.baseNormalAmount * baseAmt;
        const baseRoughAmt = clamp01((settings.baseRoughAmount ?? 1.0) * baseAmt);
        const baseRoughInvG = 1.0 / Math.max(0.05, settings.baseRoughGamma ?? 1.0);
        const baseRoughGain = settings.baseRoughGain ?? 1.0;
        const baseRoughLift = settings.baseRoughLift ?? 0.0;
        const baseColAmt = clamp01(settings.baseColorAmount * baseAmt);
        const baseColInvG = 1.0 / Math.max(0.05, settings.baseColorGamma ?? 1.0);
        const baseColGain = settings.baseColorGain ?? 1.0;
        const baseColLift = settings.baseColorLift ?? 0.0;

        const scratchMaskInvG = 1.0 / Math.max(0.05, settings.scratchMaskGamma ?? 1.0);
        const scratchBump = settings.scratchBumpAmount * 1.45 * scratchAmt;
        const scratchRoughAmt = clamp01(settings.scratchRoughAmount * scratchAmt);
        const scratchRoughInvG = 1.0 / Math.max(0.05, settings.scratchRoughGamma ?? 1.0);
        const scratchRoughGain = settings.scratchRoughGain ?? 1.0;
        const scratchRoughLift = settings.scratchRoughLift ?? 0.0;
        const scratchColAmt = clamp01(settings.scratchColorAmount * scratchAmt);
        const scratchColInvG = 1.0 / Math.max(0.05, settings.scratchColorGamma ?? 1.0);
        const scratchColGain = settings.scratchColorGain ?? 1.0;
        const scratchColLift = settings.scratchColorLift ?? 0.0;

        const smudgeMaskInvG = 1.0 / Math.max(0.05, settings.smudgeMaskGamma ?? 1.0);
        const smudgeBump = (settings.smudgeBumpAmount ?? 0.0) * 1.45 * smudgeAmt;
        const smudgeRoughAmt = clamp01(settings.smudgeRoughAmount * smudgeAmt);
        const smudgeRoughInvG = 1.0 / Math.max(0.05, settings.smudgeRoughGamma ?? 1.0);
        const smudgeRoughGain = settings.smudgeRoughGain ?? 1.0;
        const smudgeRoughLift = settings.smudgeRoughLift ?? 0.0;
        const smudgeColAmt = clamp01(settings.smudgeColorAmount * smudgeAmt);
        const smudgeColInvG = 1.0 / Math.max(0.05, settings.smudgeColorGamma ?? 1.0);
        const smudgeColGain = settings.smudgeColorGain ?? 1.0;
        const smudgeColLift = settings.smudgeColorLift ?? 0.0;

        const applyCC = (val: number, invG: number, gain: number, lift: number, mask: number) => {
            if (mask <= 0.0005) return val;
            const gVal = invG === 1.0 ? val : Math.pow(Math.max(0.001, val), invG);
            const corr = clamp01(gVal * gain + lift);
            return val + (corr - val) * mask;
        };

        const invS = 1 / S;
        const step = srcS / S;
        const baseStride = step * baseFreq;
        const halfBaseStride = Math.max(1, (baseStride * 0.5) | 0);
        const maskSrc = srcS - 1;

        for (let y = 0; y < S; y++) {
            const v = y * invS;
            const row = y * S;
            const by0 = ((y * baseStride) | 0) & maskSrc;
            const by1 = (by0 + halfBaseStride) & maskSrc;
            const rowB0 = by0 * srcS;
            const rowB1 = by1 * srcS;
            for (let x = 0; x < S; x++) {
                const u = x * invS;
                const idx = (row + x) * 4;
                const bx0 = ((x * baseStride) | 0) & maskSrc;
                const bx1 = (bx0 + halfBaseStride) & maskSrc;

                // 1. Base1 Normal (Eggshell Cellulose) — 2x2 box-filtered to prevent moire aliasing at high scale
                let nx = 0;
                let ny = 0;
                if (bn && baseNormAmt > 0.0005) {
                    const i00 = (rowB0 + bx0) * 4;
                    const i10 = (rowB0 + bx1) * 4;
                    const i01 = (rowB1 + bx0) * 4;
                    const i11 = (rowB1 + bx1) * 4;
                    const avgR = (bn[i00] + bn[i10] + bn[i01] + bn[i11]) * 0.25;
                    const avgG = (bn[i00 + 1] + bn[i10 + 1] + bn[i01 + 1] + bn[i11 + 1]) * 0.25;
                    nx += ((avgR / 255) * 2 - 1) * baseNormAmt;
                    ny += ((avgG / 255) * 2 - 1) * baseNormAmt;
                }

                // 2. Imperfection1 Scratches (mask-gamma shaped finite-difference bump)
                let scratchMask = 0;
                if (sc && (Math.abs(scratchBump) > 0.0005 || scratchRoughAmt > 0.0005 || scratchColAmt > 0.0005)) {
                    const su = u * scratchFreq;
                    const sv = v * scratchFreq;
                    const sRaw = sampleGrayBilinearWrap(sc, srcS, su, sv);
                    scratchMask = scratchMaskInvG === 1.0 ? sRaw : Math.pow(Math.max(0.001, sRaw), scratchMaskInvG);
                    if (Math.abs(scratchBump) > 0.0005) {
                        const sxR = sampleGrayBilinearWrap(sc, srcS, su + invS * scratchFreq, sv);
                        const syD = sampleGrayBilinearWrap(sc, srcS, su, sv + invS * scratchFreq);
                        const mR = scratchMaskInvG === 1.0 ? sxR : Math.pow(Math.max(0.001, sxR), scratchMaskInvG);
                        const mD = scratchMaskInvG === 1.0 ? syD : Math.pow(Math.max(0.001, syD), scratchMaskInvG);
                        nx += (scratchMask - mR) * scratchBump;
                        ny += (scratchMask - mD) * scratchBump;
                    }
                }

                // 3. Imperfection2 Smudges (mask-gamma shaped optional bump)
                let smudgeMask = 0;
                if (sm && (Math.abs(smudgeBump) > 0.0005 || smudgeRoughAmt > 0.0005 || smudgeColAmt > 0.0005)) {
                    const mu = u * smudgeFreq;
                    const mv = v * smudgeFreq;
                    const mRaw = sampleGrayBilinearWrap(sm, srcS, mu, mv);
                    smudgeMask = smudgeMaskInvG === 1.0 ? mRaw : Math.pow(Math.max(0.001, mRaw), smudgeMaskInvG);
                    if (Math.abs(smudgeBump) > 0.0005) {
                        const mxR = sampleGrayBilinearWrap(sm, srcS, mu + invS * smudgeFreq, mv);
                        const myD = sampleGrayBilinearWrap(sm, srcS, mu, mv + invS * smudgeFreq);
                        const rR = smudgeMaskInvG === 1.0 ? mxR : Math.pow(Math.max(0.001, mxR), smudgeMaskInvG);
                        const rD = smudgeMaskInvG === 1.0 ? myD : Math.pow(Math.max(0.001, myD), smudgeMaskInvG);
                        nx += (smudgeMask - rR) * smudgeBump;
                        ny += (smudgeMask - rD) * smudgeBump;
                    }
                }

                // Normalize tangent-space normal
                const n2 = nx * nx + ny * ny;
                const nz = Math.sqrt(n2 < 0.96 ? 1 - n2 : 0.04);
                const invLen = 1 / Math.sqrt(n2 + nz * nz);
                nd[idx] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[idx + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[idx + 2] = ((nz * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[idx + 3] = 255;

                // 4. Unified Sequential Roughness ColorCorrect + Mask Mix (Layers 1 -> 2 -> 3)
                let rBase = baseRoughness;
                let baseMask = 0;
                if (br && (baseRoughAmt > 0.0005 || baseColAmt > 0.0005)) {
                    const i00 = (rowB0 + bx0) * 4;
                    const i10 = (rowB0 + bx1) * 4;
                    const i01 = (rowB1 + bx0) * 4;
                    const i11 = (rowB1 + bx1) * 4;
                    const bRaw = (br[i00] + br[i10] + br[i01] + br[i11]) * (0.25 / 255);
                    baseMask = baseMaskInvG === 1.0 ? bRaw : Math.pow(Math.max(0.001, bRaw), baseMaskInvG);
                }
                if (br && baseRoughAmt > 0.0005) {
                    rBase = applyCC(rBase, baseRoughInvG, baseRoughGain, baseRoughLift, clamp01(baseMask * baseRoughAmt));
                }
                if (sc && scratchRoughAmt > 0.0005) {
                    rBase = applyCC(rBase, scratchRoughInvG, scratchRoughGain, scratchRoughLift, clamp01(scratchMask * scratchRoughAmt));
                }
                if (sm && smudgeRoughAmt > 0.0005) {
                    rBase = applyCC(rBase, smudgeRoughInvG, smudgeRoughGain, smudgeRoughLift, clamp01(smudgeMask * smudgeRoughAmt));
                }

                const rByte = Math.round(clamp01(rBase) * 255);
                rd[idx] = rByte;
                rd[idx + 1] = rByte;
                rd[idx + 2] = rByte;
                rd[idx + 3] = 255;

                // 5. Unified Sequential Albedo ColorCorrect + Mask Mix (Layers 1 -> 2 -> 3)
                // Encoded around 0.5 linear (= 1.0x multiplier in shader) so gamma > 1 / gain > 1 genuinely brighten up to 2x.
                let col = 0.5;
                if (br && baseColAmt > 0.0005) {
                    col = applyCC(col, baseColInvG, baseColGain, baseColLift, clamp01(baseMask * baseColAmt));
                }
                if (sc && scratchColAmt > 0.0005) {
                    col = applyCC(col, scratchColInvG, scratchColGain, scratchColLift, clamp01(scratchMask * scratchColAmt));
                }
                if (sm && smudgeColAmt > 0.0005) {
                    col = applyCC(col, smudgeColInvG, smudgeColGain, smudgeColLift, clamp01(smudgeMask * smudgeColAmt));
                }
                const aByte = Math.round(clamp01(col) * 255);
                ad[idx] = aByte;
                ad[idx + 1] = aByte;
                ad[idx + 2] = aByte;
                ad[idx + 3] = 255;
            }
        }

        nCtx.putImageData(nImg, 0, 0);
        rCtx.putImageData(rImg, 0, 0);
        aCtx.putImageData(aImg, 0, 0);

        if (!highRes) {
            // Blit fast 512px preview onto fixed 2048px GPU textures (WebGPU-safe, zero resize)
            this.normalCanvas.getContext('2d')!.drawImage(dstN, 0, 0, FULL_SIZE, FULL_SIZE);
            this.roughCanvas.getContext('2d')!.drawImage(dstR, 0, 0, FULL_SIZE, FULL_SIZE);
            this.albedoCanvas.getContext('2d')!.drawImage(dstA, 0, 0, FULL_SIZE, FULL_SIZE);
        }

        this.normalTex.needsUpdate = true;
        this.designNormalTex.needsUpdate = true;
        if ((this.designNormalTex as any).source) {
            (this.designNormalTex as any).source.needsUpdate = true;
        }
        this.roughnessTex.needsUpdate = true;
        this.albedoModTex.needsUpdate = true;
    }

    /**
     * Builds lid-space [0..1] normal, roughness, and albedo-modulation maps tiled at
     * exact physical meter scale (widthMm x depthMm). Bare kraft areas keep 100%
     * surface intensity (matching the rest of the box); ONLY pixels covered by the
     * zone's artwork mask are attenuated to settings.lidTextureScale (default 50%).
     */
    rebuildLidZone(
        zone: 'outside_lid' | 'inside_lid',
        settings: MaterialSettings,
        widthMm: number,
        depthMm: number,
        baseRoughness: number,
        bevelNormalTex: THREE.CanvasTexture | null,
        bevelStrength: number,
        artworkMaskCanvas: HTMLCanvasElement | null,
        highRes = true,
        debossHeightCanvas: HTMLCanvasElement | null = null
    ): void {
        const S = highRes ? LID_FULL_SIZE : PREVIEW_SIZE;
        const srcS = FULL_SIZE;

        const targetNormalCanvas = zone === 'outside_lid' ? this.lidNormalCanvas : this.lidInsideNormalCanvas;
        const targetRoughCanvas = zone === 'outside_lid' ? this.lidRoughCanvas : this.lidInsideRoughCanvas;
        const targetAlbedoCanvas = zone === 'outside_lid' ? this.lidAlbedoCanvas : this.lidInsideAlbedoCanvas;
        const targetNormalTex = zone === 'outside_lid' ? this.lidNormalTex : this.lidInsideNormalTex;
        const targetRoughTex = zone === 'outside_lid' ? this.lidRoughnessTex : this.lidInsideRoughnessTex;
        const targetAlbedoTex = zone === 'outside_lid' ? this.lidAlbedoModTex : this.lidInsideAlbedoModTex;

        const designScale = clamp01(settings.lidTextureScale);
        const widthM = Math.max(0.05, widthMm / 1000);
        const depthM = Math.max(0.05, depthMm / 1000);

        // Exact physical meter-scale layer parameters (identical to rebuild() * BASE_TILE_PER_METER)
        const toFreq = (scale: number) =>
            Math.max(1, Math.round(2 / Math.max(0.25, scale))) * BASE_TILE_PER_METER;
        const baseFreq = toFreq(settings.baseScale);
        const scratchFreq = toFreq(settings.scratchScale);
        const smudgeFreq = toFreq(settings.smudgeScale);
        const procFreq = Math.max(1, Math.round(20 / Math.max(0.25, settings.procScale)));

        const bn = this.baseNormalData;
        const br = this.baseRoughData;
        const sc = this.scratchData;
        const sm = this.smudgeData;
        const pn = this.getProcNoise();

        const baseAmt = clamp01(settings.baseAmount);
        const scratchAmt = clamp01(settings.scratchAmount);
        const smudgeAmt = clamp01(settings.smudgeAmount);
        const procAmt = clamp01(settings.procAmount);
        const colScaleFactor = this.lastIsDarkSubstrate ? 0.16 : 0.09;

        const baseNormAmt = settings.baseNormalAmount * baseAmt;
        const baseColAmt = settings.baseColorAmount * baseAmt * colScaleFactor;
        const baseColGamma = Math.max(0.2, settings.baseColorGamma);

        const scratchBump = settings.scratchBumpAmount * 1.45 * scratchAmt;
        const scratchRough = settings.scratchRoughAmount * scratchAmt;
        const scratchColAmt = settings.scratchColorAmount * scratchAmt * colScaleFactor;
        const scratchColGamma = Math.max(0.2, settings.scratchColorGamma);

        const smudgeRough = settings.smudgeRoughAmount * smudgeAmt;
        const smudgeColAmt = settings.smudgeColorAmount * smudgeAmt * colScaleFactor;
        const smudgeColGamma = Math.max(0.2, settings.smudgeColorGamma);

        const procBump = settings.procBumpAmount * 6.5 * procAmt;
        const procGamma = Math.max(0.2, settings.procMaskGamma);
        const procRough = settings.procRoughAmount * procAmt;
        const procColAmt = settings.procColorAmount * procAmt * colScaleFactor;
        const procColGamma = Math.max(0.2, settings.procColorGamma);

        const roughGamma = Math.max(0.2, settings.baseRoughGamma);
        const roughLift = settings.baseRoughLift;
        const roughGain = settings.baseRoughGain;

        let maskData: Uint8ClampedArray | null = null;
        if (artworkMaskCanvas) {
            const mc = document.createElement('canvas');
            mc.width = S;
            mc.height = S;
            const mctx = mc.getContext('2d');
            if (mctx) {
                mctx.drawImage(artworkMaskCanvas, 0, 0, S, S);
                maskData = mctx.getImageData(0, 0, S, S).data;
            }
        }

        let bevData: Uint8ClampedArray | null = null;
        let bevSize = S;
        if (bevelNormalTex?.image && bevelStrength > 0.001) {
            const bevCanvas = bevelNormalTex.image as HTMLCanvasElement;
            bevSize = bevCanvas.width || S;
            const bCtx = bevCanvas.getContext('2d');
            if (bCtx) {
                bevData = bCtx.getImageData(0, 0, bevSize, bevSize).data;
            }
        }

        // Optional physical deboss height map -> converted directly into tangent-space normals
        // (Avoids Three.js ignoring bumpMap whenever normalMap is active)
        let debData: Uint8ClampedArray | null = null;
        const debStrength = Math.max(0, settings.debossBumpScale);
        const debGradScale = debStrength * 3.5 * (S / 1024);
        if (debossHeightCanvas && debStrength > 0.001) {
            const dc = document.createElement('canvas');
            dc.width = S;
            dc.height = S;
            const dctx = dc.getContext('2d');
            if (dctx) {
                dctx.drawImage(debossHeightCanvas, 0, 0, S, S);
                debData = dctx.getImageData(0, 0, S, S).data;
            }
        }

        this.ensureCanvasSize(targetNormalCanvas, LID_FULL_SIZE);
        this.ensureCanvasSize(targetRoughCanvas, LID_FULL_SIZE);
        this.ensureCanvasSize(targetAlbedoCanvas, LID_FULL_SIZE);
        if (!highRes) {
            this.ensureCanvasSize(this.previewLidNormalCanvas, PREVIEW_SIZE);
            this.ensureCanvasSize(this.previewLidRoughCanvas, PREVIEW_SIZE);
            this.ensureCanvasSize(this.previewLidAlbedoCanvas, PREVIEW_SIZE);
        }
        const outN = highRes ? targetNormalCanvas : this.previewLidNormalCanvas;
        const outR = highRes ? targetRoughCanvas : this.previewLidRoughCanvas;
        const outA = highRes ? targetAlbedoCanvas : this.previewLidAlbedoCanvas;

        const nCtx = outN.getContext('2d')!;
        const rCtx = outR.getContext('2d')!;
        const aCtx = outA.getContext('2d')!;

        const nImg = nCtx.createImageData(S, S);
        const rImg = rCtx.createImageData(S, S);
        const aImg = aCtx.createImageData(S, S);
        const nd = nImg.data;
        const rd = rImg.data;
        const ad = aImg.data;

        const invS = 1 / S;
        const scratchDu = (1 / FULL_SIZE) * scratchFreq;
        const procDu = (2 / FULL_SIZE) * procFreq;
        const tmpNorm: [number, number] = [0, 0];

        const useBaseNorm = Boolean(bn && baseNormAmt > 0.0005);
        const useBaseRough = Boolean(br && baseAmt > 0.0005);
        const useScratch = Boolean(
            sc && (Math.abs(scratchBump) > 0.0005 || scratchRough > 0.0005 || scratchColAmt > 0.0005)
        );
        const useScratchBump = Boolean(sc && Math.abs(scratchBump) > 0.0005);
        const useSmudge = Boolean(sm && (smudgeRough > 0.0005 || smudgeColAmt > 0.0005));
        const useProc = Math.abs(procBump) > 0.0005 || procRough > 0.0005 || procColAmt > 0.0005;
        const useProcBump = Math.abs(procBump) > 0.0005;

        for (let y = 0; y < S; y++) {
            const vM = y * invS * depthM;
            const by = bevData ? Math.min(bevSize - 1, Math.floor(y * invS * bevSize)) : 0;
            const row = y * S;
            const bV = vM * baseFreq;
            const sV = vM * scratchFreq;
            const mV = vM * smudgeFreq;
            const pV = vM * procFreq;

            for (let x = 0; x < S; x++) {
                const uM = x * invS * widthM;
                const di = (row + x) * 4;

                // Bare kraft = 1.0 (100% match with rest of box); design area = designScale (default 50%)
                const artCoverage = maskData ? maskData[di] / 255 : 0;
                const effScale = 1.0 + (designScale - 1.0) * artCoverage;

                // Direct 2K bilinear sampling of raw GSG source maps (zero upscaling pixelation!)
                let nx = 0;
                let ny = 0;
                if (useBaseNorm) {
                    sampleNormalBilinearWrap(bn!, srcS, uM * baseFreq, bV, tmpNorm);
                    nx += tmpNorm[0] * baseNormAmt;
                    ny += tmpNorm[1] * baseNormAmt;
                }

                let scratchVal = 0;
                if (useScratch) {
                    const sU = uM * scratchFreq;
                    scratchVal = sampleGrayBilinearWrap(sc!, srcS, sU, sV);
                    if (useScratchBump) {
                        const sxR = sampleGrayBilinearWrap(sc!, srcS, sU + scratchDu, sV);
                        const syD = sampleGrayBilinearWrap(sc!, srcS, sU, sV + scratchDu);
                        nx += (scratchVal - sxR) * scratchBump;
                        ny += (scratchVal - syD) * scratchBump;
                    }
                }

                let procVal = 0.5;
                if (useProc) {
                    const pU = uM * procFreq;
                    procVal = sampleFloatWrap(pn, NOISE_SIZE, pU, pV);
                    if (useProcBump) {
                        const p0 = Math.pow(procVal, procGamma);
                        const pR = Math.pow(sampleFloatWrap(pn, NOISE_SIZE, pU + procDu, pV), procGamma);
                        const pD = Math.pow(sampleFloatWrap(pn, NOISE_SIZE, pU, pV + procDu), procGamma);
                        nx += (p0 - pR) * procBump;
                        ny += (p0 - pD) * procBump;
                    }
                }

                // Attenuate kraft normal under printed design artwork only
                nx *= effScale;
                ny *= effScale;

                if (bevData) {
                    const bx = Math.min(bevSize - 1, Math.floor(x * invS * bevSize));
                    const bi = (by * bevSize + bx) * 4;
                    nx += ((bevData[bi] / 255) * 2 - 1) * bevelStrength;
                    ny += ((bevData[bi + 1] / 255) * 2 - 1) * bevelStrength;
                }

                // Real physical deboss wall normals: 3x3 Sobel filter (eliminates 8-bit stair-stepping
                // and diagonal aliasing) + soft-knee slope clamp (prevents grazing-angle normal inversion)
                if (debData) {
                    const xm = x > 0 ? x - 1 : 0;
                    const xp = x < S - 1 ? x + 1 : S - 1;
                    const ym = y > 0 ? y - 1 : 0;
                    const yp = y < S - 1 ? y + 1 : S - 1;
                    const rU = ym * S;
                    const rD = yp * S;
                    const hTL = debData[(rU + xm) * 4];
                    const hT = debData[(rU + x) * 4];
                    const hTR = debData[(rU + xp) * 4];
                    const hL = debData[(row + xm) * 4];
                    const hR = debData[(row + xp) * 4];
                    const hBL = debData[(rD + xm) * 4];
                    const hB = debData[(rD + x) * 4];
                    const hBR = debData[(rD + xp) * 4];
                    let gx = ((hTL + 2 * hL + hBL) - (hTR + 2 * hR + hBR)) * (0.25 / 255) * debGradScale;
                    let gy = ((hBL + 2 * hB + hBR) - (hTL + 2 * hT + hTR)) * (0.25 / 255) * debGradScale;
                    const gLen = Math.sqrt(gx * gx + gy * gy);
                    if (gLen > 0.0001) {
                        // Physical 0.25mm paper deboss shoulder (~16 deg max tilt) prevents dot(N,V) < 0 at grazing angles
                        const maxSlope = 0.28;
                        const clamped = (maxSlope * gLen) / (maxSlope + gLen);
                        const s = clamped / gLen;
                        gx *= s;
                        gy *= s;
                    }
                    nx += gx;
                    ny += gy;
                }

                const n2 = nx * nx + ny * ny;
                const nz = Math.sqrt(n2 < 0.96 ? 1 - n2 : 0.04);
                const invLen = 1 / Math.sqrt(n2 + nz * nz);
                nd[di] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[di + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[di + 2] = ((nz * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[di + 3] = 255;

                // Roughness composite
                let rBase = baseRoughness;
                let baseRawR = 0.5;
                if (useBaseRough) {
                    baseRawR = sampleGrayBilinearWrap(br!, srcS, uM * baseFreq, bV);
                    const rPow = roughGamma === 1.0 ? baseRawR : Math.pow(baseRawR, roughGamma);
                    const ccR = clamp01(rPow * roughGain + roughLift);
                    const texturedR = clamp01(baseRoughness * (0.72 + ccR * 0.42));
                    rBase = baseRoughness + (texturedR - baseRoughness) * baseAmt;
                }

                let smudgeVal = 0.5;
                if (useSmudge) {
                    smudgeVal = sampleGrayBilinearWrap(sm!, srcS, uM * smudgeFreq, mV);
                    if (smudgeRough > 0.0005) {
                        rBase = clamp01(rBase + (smudgeVal - 0.5) * smudgeRough * 0.45);
                    }
                }
                if (scratchVal > 0.05 && scratchRough > 0.0005) {
                    rBase = clamp01(rBase + scratchVal * scratchRough * 0.35);
                }
                if (procRough > 0.0005) {
                    rBase = clamp01(rBase + (procVal - 0.5) * procRough * 0.45);
                }

                const rOut = clamp01(baseRoughness + (rBase - baseRoughness) * effScale);
                const rClamped = Math.round(rOut * 255);
                rd[di] = rClamped;
                rd[di + 1] = rClamped;
                rd[di + 2] = rClamped;
                rd[di + 3] = 255;

                // Albedo modulation composite
                let colMul = 1.0;
                if (br && baseColAmt > 0.0005) {
                    const bc = Math.pow(clamp01(baseRawR), baseColGamma);
                    colMul *= clamp01(1.0 + (bc - 0.5) * 2.0 * baseColAmt);
                }
                if (sc && scratchColAmt > 0.0005) {
                    const scC = Math.pow(clamp01(scratchVal), scratchColGamma);
                    colMul *= clamp01(1.0 + scC * scratchColAmt * 1.4);
                }
                if (sm && smudgeColAmt > 0.0005) {
                    const smC = Math.pow(clamp01(smudgeVal), smudgeColGamma);
                    colMul *= clamp01(1.0 + (smC - 0.5) * 2.0 * smudgeColAmt);
                }
                if (procColAmt > 0.0005) {
                    const pc = Math.pow(clamp01(procVal), procColGamma);
                    colMul *= clamp01(1.0 + (pc - 0.5) * 2.0 * procColAmt);
                }
                const aOut = clamp01(1.0 + (colMul - 1.0) * effScale);
                const aClamped = Math.round(aOut * 255);
                ad[di] = aClamped;
                ad[di + 1] = aClamped;
                ad[di + 2] = aClamped;
                ad[di + 3] = 255;
            }
        }

        nCtx.putImageData(nImg, 0, 0);
        rCtx.putImageData(rImg, 0, 0);
        aCtx.putImageData(aImg, 0, 0);

        if (!highRes) {
            targetNormalCanvas.getContext('2d')!.drawImage(outN, 0, 0, LID_FULL_SIZE, LID_FULL_SIZE);
            targetRoughCanvas.getContext('2d')!.drawImage(outR, 0, 0, LID_FULL_SIZE, LID_FULL_SIZE);
            targetAlbedoCanvas.getContext('2d')!.drawImage(outA, 0, 0, LID_FULL_SIZE, LID_FULL_SIZE);
        }

        targetNormalTex.needsUpdate = true;
        targetRoughTex.needsUpdate = true;
        targetAlbedoTex.needsUpdate = true;
    }

    /**
     * Composites the lid zone's kraft albedo/roughness breakup onto a printed
     * LidTextureSet canvas without mutating the source artwork canvas.
     * On bare kraft areas (artworkMask == 0), roughness is 100% identical to the
     * rest of the box; on printed areas (artworkMask == 1), artwork roughness
     * (foil/ink/deboss) is preserved.
     */
    compositePrintedCanvas(
        zone: 'outside_lid' | 'inside_lid',
        sourceCanvas: HTMLCanvasElement,
        mode: 'albedo' | 'roughness',
        existingTarget?: HTMLCanvasElement | null,
        artworkMaskCanvas?: HTMLCanvasElement | null
    ): HTMLCanvasElement {
        const w = sourceCanvas.width;
        const h = sourceCanvas.height;
        const target = existingTarget ?? document.createElement('canvas');
        if (target.width !== w || target.height !== h) {
            target.width = w;
            target.height = h;
        }
        const ctx = target.getContext('2d')!;
        const albedoOverlay = zone === 'outside_lid' ? this.lidAlbedoCanvas : this.lidInsideAlbedoCanvas;
        const roughOverlay = zone === 'outside_lid' ? this.lidRoughCanvas : this.lidInsideRoughCanvas;

        if (mode === 'albedo') {
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1.0;
            ctx.drawImage(sourceCanvas, 0, 0, w, h);
            ctx.globalCompositeOperation = 'multiply';
            ctx.drawImage(albedoOverlay, 0, 0, w, h);
        } else if (artworkMaskCanvas) {
            // Bare kraft = 100% direct kraft roughness (exact match with box body/flaps)
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1.0;
            ctx.drawImage(roughOverlay, 0, 0, w, h);

            // Mask artwork roughness strictly onto printed design pixels
            const maskedArt = document.createElement('canvas');
            maskedArt.width = w;
            maskedArt.height = h;
            const mctx = maskedArt.getContext('2d')!;
            mctx.drawImage(artworkMaskCanvas, 0, 0, w, h);
            mctx.globalCompositeOperation = 'source-in';
            mctx.drawImage(sourceCanvas, 0, 0, w, h);

            ctx.drawImage(maskedArt, 0, 0, w, h);
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1.0;
            ctx.drawImage(roughOverlay, 0, 0, w, h);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1.0;
        return target;
    }

    /**
     * Builds a dedicated deboss normal + soft shoulder alpha map from a blurred height canvas
     * for the separate transparent Design Overlay material (never touches box kraft material).
     */
    buildDebossOverlay(
        bumpCanvas: HTMLCanvasElement,
        debossBumpScale: number,
        existingNormal?: HTMLCanvasElement | null,
        existingAlpha?: HTMLCanvasElement | null,
        targetSize = 2048
    ): { normalCanvas: HTMLCanvasElement; alphaCanvas: HTMLCanvasElement } {
        const S = Math.max(512, Math.min(2048, targetSize));
        const nCanvas = existingNormal ?? document.createElement('canvas');
        const aCanvas = existingAlpha ?? document.createElement('canvas');
        if (nCanvas.width !== S || nCanvas.height !== S) {
            nCanvas.width = nCanvas.height = S;
        }
        if (aCanvas.width !== S || aCanvas.height !== S) {
            aCanvas.width = aCanvas.height = S;
        }
        const srcC = document.createElement('canvas');
        srcC.width = srcC.height = S;
        const sctx = srcC.getContext('2d')!;
        sctx.drawImage(bumpCanvas, 0, 0, S, S);
        const debData = sctx.getImageData(0, 0, S, S).data;

        const nCtx = nCanvas.getContext('2d')!;
        const aCtx = aCanvas.getContext('2d')!;
        const nImg = nCtx.createImageData(S, S);
        const aImg = aCtx.createImageData(S, S);
        const nd = nImg.data;
        const ad = aImg.data;
        const debGradScale = Math.max(0, debossBumpScale) * 3.5 * (S / 1024);

        for (let y = 0; y < S; y++) {
            const ym = y > 0 ? y - 1 : 0;
            const yp = y < S - 1 ? y + 1 : S - 1;
            const row = y * S;
            const rU = ym * S;
            const rD = yp * S;
            for (let x = 0; x < S; x++) {
                const xm = x > 0 ? x - 1 : 0;
                const xp = x < S - 1 ? x + 1 : S - 1;
                const di = (row + x) * 4;
                const hC = debData[di] / 255;

                // Soft alpha covers the entire deboss shoulder & interior, 0 on flat untouched kraft
                const alphaVal = clamp01((1.0 - hC) * 4.5);
                const aByte = (alphaVal * 255 + 0.5) | 0;
                ad[di] = aByte;
                ad[di + 1] = aByte;
                ad[di + 2] = aByte;
                ad[di + 3] = 255;

                if (alphaVal < 0.004 || debGradScale < 0.001) {
                    nd[di] = 128;
                    nd[di + 1] = 128;
                    nd[di + 2] = 255;
                    nd[di + 3] = 255;
                    continue;
                }

                const hTL = debData[(rU + xm) * 4];
                const hT = debData[(rU + x) * 4];
                const hTR = debData[(rU + xp) * 4];
                const hL = debData[(row + xm) * 4];
                const hR = debData[(row + xp) * 4];
                const hBL = debData[(rD + xm) * 4];
                const hB = debData[(rD + x) * 4];
                const hBR = debData[(rD + xp) * 4];

                let gx = ((hTL + 2 * hL + hBL) - (hTR + 2 * hR + hBR)) * (0.25 / 255) * debGradScale;
                let gy = ((hBL + 2 * hB + hBR) - (hTL + 2 * hT + hTR)) * (0.25 / 255) * debGradScale;
                const gLen = Math.sqrt(gx * gx + gy * gy);
                if (gLen > 0.0001) {
                    const maxSlope = 0.28;
                    const clamped = (maxSlope * gLen) / (maxSlope + gLen);
                    const s = clamped / gLen;
                    gx *= s;
                    gy *= s;
                }
                const n2 = gx * gx + gy * gy;
                const nz = Math.sqrt(n2 < 0.96 ? 1 - n2 : 0.04);
                const invLen = 1 / Math.sqrt(n2 + nz * nz);
                nd[di] = ((gx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[di + 1] = ((gy * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[di + 2] = ((nz * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
                nd[di + 3] = 255;
            }
        }
        nCtx.putImageData(nImg, 0, 0);
        aCtx.putImageData(aImg, 0, 0);
        return { normalCanvas: nCanvas, alphaCanvas: aCanvas };
    }

    dispose(): void {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
            this.workerReady = false;
        }
        this.pendingJobs.clear();
        this.normalTex.dispose();
        this.designNormalTex.dispose();
        this.roughnessTex.dispose();
        this.albedoModTex.dispose();
        this.bakedNormalTex.dispose();
        this.designBakedNormalTex.dispose();
        this.bakedRoughnessTex.dispose();
        this.bakedAlbedoModTex.dispose();
        this.lidNormalTex.dispose();
        this.lidRoughnessTex.dispose();
        this.lidAlbedoModTex.dispose();
        this.lidInsideNormalTex.dispose();
        this.lidInsideRoughnessTex.dispose();
        this.lidInsideAlbedoModTex.dispose();
    }
}
