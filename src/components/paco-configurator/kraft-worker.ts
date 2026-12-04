import type { MaterialSettings } from './kraft-material';

const FULL_SIZE = 2048;
const NOISE_SIZE = 512;
const BASE_TILE_PER_METER = 4.0;

let baseNormalData: Uint8ClampedArray | null = null;
let baseRoughData: Uint8ClampedArray | null = null;
let scratchData: Uint8ClampedArray | null = null;
let smudgeData: Uint8ClampedArray | null = null;

function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

function buildSeamlessNoiseBuffer(size: number): Float32Array {
    const out = new Float32Array(size * size);
    const octaves = [
        { freq: 2, amp: 0.56 },
        { freq: 4, amp: 0.3 },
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

const procNoise = buildSeamlessNoiseBuffer(NOISE_SIZE);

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

function computeBody(
    settings: MaterialSettings,
    baseRoughness: number,
    isDarkSubstrate: boolean,
    S: number
): { nd: Uint8ClampedArray; rd: Uint8ClampedArray; ad: Uint8ClampedArray } {
    const srcS = FULL_SIZE;
    const nd = new Uint8ClampedArray(S * S * 4);
    const rd = new Uint8ClampedArray(S * S * 4);
    const ad = new Uint8ClampedArray(S * S * 4);

    const toFreq = (scale: number) => Math.max(1, Math.round(2 / Math.max(0.25, scale)));
    const baseFreq = toFreq(settings.baseScale);
    const scratchFreq = toFreq(settings.scratchScale);
    const smudgeFreq = toFreq(settings.smudgeScale);
    const procFreq = Math.max(1, Math.round(20 / Math.max(0.25, settings.procScale)));

    const bn = baseNormalData;
    const br = baseRoughData;
    const sc = scratchData;
    const sm = smudgeData;
    const pn = procNoise;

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

            const n2 = nx * nx + ny * ny;
            const nz = Math.sqrt(n2 < 0.96 ? 1 - n2 : 0.04);
            const invLen = 1 / Math.sqrt(n2 + nz * nz);
            nd[idx] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
            nd[idx + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
            nd[idx + 2] = ((nz * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
            nd[idx + 3] = 255;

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
            const rByte = (clamp01(rBase) * 255 + 0.5) | 0;
            rd[idx] = rByte;
            rd[idx + 1] = rByte;
            rd[idx + 2] = rByte;
            rd[idx + 3] = 255;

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
            const aByte = (clamp01(col) * 255 + 0.5) | 0;
            ad[idx] = aByte;
            ad[idx + 1] = aByte;
            ad[idx + 2] = aByte;
            ad[idx + 3] = 255;
        }
    }

    return { nd, rd, ad };
}

function computeLid(params: {
    settings: MaterialSettings;
    widthMm: number;
    depthMm: number;
    baseRoughness: number;
    isDarkSubstrate: boolean;
    S: number;
    bevelStrength: number;
    bevData: Uint8ClampedArray | null;
    bevSize: number;
    maskData: Uint8ClampedArray | null;
    debData: Uint8ClampedArray | null;
}): { nd: Uint8ClampedArray; rd: Uint8ClampedArray; ad: Uint8ClampedArray } {
    const {
        settings,
        widthMm,
        depthMm,
        baseRoughness,
        isDarkSubstrate,
        S,
        bevelStrength,
        bevData,
        bevSize,
        maskData,
        debData,
    } = params;

    const srcS = FULL_SIZE;
    const nd = new Uint8ClampedArray(S * S * 4);
    const rd = new Uint8ClampedArray(S * S * 4);
    const ad = new Uint8ClampedArray(S * S * 4);

    const designScale = clamp01(settings.lidTextureScale);
    const widthM = Math.max(0.05, widthMm / 1000);
    const depthM = Math.max(0.05, depthMm / 1000);

    const toFreq = (scale: number) =>
        Math.max(1, Math.round(2 / Math.max(0.25, scale))) * BASE_TILE_PER_METER;
    const baseFreq = toFreq(settings.baseScale);
    const scratchFreq = toFreq(settings.scratchScale);
    const smudgeFreq = toFreq(settings.smudgeScale);
    const procFreq =
        Math.max(1, Math.round(20 / Math.max(0.25, settings.procScale))) * BASE_TILE_PER_METER;

    const bn = baseNormalData;
    const br = baseRoughData;
    const sc = scratchData;
    const sm = smudgeData;
    const pn = procNoise;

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

    const debStrength = Math.max(0, settings.debossBumpScale);
    const debGradScale = debStrength * 3.5 * (S / 1024);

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

            const artCoverage = maskData ? maskData[di] / 255 : 0;
            const effScale = 1.0 + (designScale - 1.0) * artCoverage;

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
                    const p0 = procGamma === 1.0 ? procVal : Math.pow(procVal, procGamma);
                    const pRVal = sampleFloatWrap(pn, NOISE_SIZE, pU + procDu, pV);
                    const pDVal = sampleFloatWrap(pn, NOISE_SIZE, pU, pV + procDu);
                    const pR = procGamma === 1.0 ? pRVal : Math.pow(pRVal, procGamma);
                    const pD = procGamma === 1.0 ? pDVal : Math.pow(pDVal, procGamma);
                    nx += (p0 - pR) * procBump;
                    ny += (p0 - pD) * procBump;
                }
            }

            nx *= effScale;
            ny *= effScale;

            if (bevData) {
                const bx = Math.min(bevSize - 1, Math.floor(x * invS * bevSize));
                const bi = (by * bevSize + bx) * 4;
                nx += ((bevData[bi] / 255) * 2 - 1) * bevelStrength;
                ny += ((bevData[bi + 1] / 255) * 2 - 1) * bevelStrength;
            }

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
            const rClamped = (rOut * 255 + 0.5) | 0;
            rd[di] = rClamped;
            rd[di + 1] = rClamped;
            rd[di + 2] = rClamped;
            rd[di + 3] = 255;

            let colMul = 1.0;
            if (br && baseColAmt > 0.0005) {
                const bc = baseColGamma === 1.0 ? clamp01(baseRawR) : Math.pow(clamp01(baseRawR), baseColGamma);
                colMul *= clamp01(1.0 + (bc - 0.5) * 2.0 * baseColAmt);
            }
            if (sc && scratchColAmt > 0.0005) {
                const scC = scratchColGamma === 1.0 ? clamp01(scratchVal) : Math.pow(clamp01(scratchVal), scratchColGamma);
                colMul *= clamp01(1.0 + scC * scratchColAmt * 1.4);
            }
            if (sm && smudgeColAmt > 0.0005) {
                const smC = smudgeColGamma === 1.0 ? clamp01(smudgeVal) : Math.pow(clamp01(smudgeVal), smudgeColGamma);
                colMul *= clamp01(1.0 + (smC - 0.5) * 2.0 * smudgeColAmt);
            }
            const aOut = clamp01(1.0 + (colMul - 1.0) * effScale);
            const aClamped = (aOut * 255 + 0.5) | 0;
            ad[di] = aClamped;
            ad[di + 1] = aClamped;
            ad[di + 2] = aClamped;
            ad[di + 3] = 255;
        }
    }

    return { nd, rd, ad };
}

self.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    if (!msg) return;
    if (msg.type === 'init') {
        baseNormalData = msg.baseNormal ? new Uint8ClampedArray(msg.baseNormal) : null;
        baseRoughData = msg.baseRough ? new Uint8ClampedArray(msg.baseRough) : null;
        scratchData = msg.scratch ? new Uint8ClampedArray(msg.scratch) : null;
        smudgeData = msg.smudge ? new Uint8ClampedArray(msg.smudge) : null;
        (self as unknown as Worker).postMessage({ type: 'ready' });
        return;
    }
    if (msg.type === 'rebuildBody') {
        const { nd, rd, ad } = computeBody(
            msg.settings,
            msg.baseRoughness,
            msg.isDarkSubstrate,
            msg.size
        );
        (self as unknown as Worker).postMessage(
            { type: 'bodyDone', jobId: msg.jobId, size: msg.size, nd: nd.buffer, rd: rd.buffer, ad: ad.buffer },
            [nd.buffer, rd.buffer, ad.buffer]
        );
        return;
    }
    if (msg.type === 'rebuildLid') {
        const { nd, rd, ad } = computeLid({
            settings: msg.settings,
            widthMm: msg.widthMm,
            depthMm: msg.depthMm,
            baseRoughness: msg.baseRoughness,
            isDarkSubstrate: msg.isDarkSubstrate,
            S: msg.size,
            bevelStrength: msg.bevelStrength,
            bevData: msg.bevData ? new Uint8ClampedArray(msg.bevData) : null,
            bevSize: msg.bevSize,
            maskData: msg.maskData ? new Uint8ClampedArray(msg.maskData) : null,
            debData: msg.debData ? new Uint8ClampedArray(msg.debData) : null,
        });
        (self as unknown as Worker).postMessage(
            {
                type: 'lidDone',
                jobId: msg.jobId,
                zone: msg.zone,
                size: msg.size,
                nd: nd.buffer,
                rd: rd.buffer,
                ad: ad.buffer,
            },
            [nd.buffer, rd.buffer, ad.buffer]
        );
    }
};
