import * as THREE from 'three/webgpu';
import {
    clamp,
    float,
    lights,
    materialColor,
    materialNormal,
    materialRoughness,
    max,
    mix,
    mrt,
    mx_fractal_noise_float,
    normalViewGeometry,
    normalize,
    output,
    pass,
    pow,
    select,
    smoothstep,
    TBNViewMatrix,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { denoise } from 'three/examples/jsm/tsl/display/DenoiseNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { smaa } from 'three/examples/jsm/tsl/display/SMAANode.js';
import { film } from 'three/examples/jsm/tsl/display/FilmNode.js';
import { chromaticAberration } from 'three/examples/jsm/tsl/display/ChromaticAberrationNode.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { generateLidTextures, type LidTextureSet } from './artwork-baker';
import type { ShowcaseStore as ConfiguratorStore, MagneticBoxProduct, PrintZone } from './types';
import {
    KraftSurfaceComposer,
    DEFAULT_MATERIAL_SETTINGS,
    type KraftTextureMode,
    type MaterialSettings,
} from './kraft-material';

export { DEFAULT_MATERIAL_SETTINGS, type KraftTextureMode, type MaterialSettings };

const MM_TO_SCENE = 0.001; // True meter scale: 180 mm = 0.18 m (matches Houdini GLBs)
const STUDIO_BG_HEX = '#d4d6d9';
const FLOOR_DISC_RADIUS = 24.0;
const FLOOR_GRID_TILE_M = 0.05; // 50 mm drafting grid (matches 2D canvas 1:1)
const FLOOR_GRID_REPEATS = Math.round((FLOOR_DISC_RADIUS * 2) / FLOOR_GRID_TILE_M); // 960
const FLOOR_FOG_NEAR = 2.8;
const FLOOR_FOG_FAR = 9.5;
const CAMERA_FAR = 60;
const GTAO_FADE_START = 2.2;
const GTAO_FADE_END = 4.5;

export type QualityTier = 'high' | 'balanced' | 'low';
export type QualityPreference = 'auto' | QualityTier;

export interface QualityProfile {
    tier: QualityTier;
    label: string;
    maxDpr: number;
    interactiveDprScale: number;
    keyShadowSize: number;
    rimCastShadow: boolean;
    maxAnisotropy: number;
    gtaoEnabled: boolean;
    gtaoSamples: number;
    gtaoScale: number;
    gtaoDenoiseSamples: number;
    webglMsaaSamples: number;
    bloomEnabled: boolean;
    smaaEnabled: boolean;
    lidTexWidth: number;
    bakedTexSize: number;
    procWarpEnabled: boolean;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
    high: {
        tier: 'high',
        label: 'High',
        maxDpr: 2.0,
        interactiveDprScale: 1.0,
        keyShadowSize: 4096,
        rimCastShadow: true,
        maxAnisotropy: 16,
        gtaoEnabled: true,
        gtaoSamples: 24,
        gtaoScale: 1.0,
        gtaoDenoiseSamples: 16,
        webglMsaaSamples: 4,
        bloomEnabled: true,
        smaaEnabled: true,
        lidTexWidth: 2048,
        bakedTexSize: 2048,
        procWarpEnabled: true,
    },
    balanced: {
        tier: 'balanced',
        label: 'Balanced',
        maxDpr: 1.5,
        interactiveDprScale: 0.85,
        keyShadowSize: 2048,
        rimCastShadow: false,
        maxAnisotropy: 8,
        gtaoEnabled: true,
        gtaoSamples: 12,
        gtaoScale: 0.5,
        gtaoDenoiseSamples: 8,
        webglMsaaSamples: 2,
        bloomEnabled: false,
        smaaEnabled: true,
        lidTexWidth: 1536,
        bakedTexSize: 2048,
        procWarpEnabled: true,
    },
    low: {
        tier: 'low',
        label: 'Low',
        maxDpr: 1.0,
        interactiveDprScale: 0.75,
        keyShadowSize: 1024,
        rimCastShadow: false,
        maxAnisotropy: 4,
        gtaoEnabled: false,
        gtaoSamples: 0,
        gtaoScale: 0.5,
        gtaoDenoiseSamples: 0,
        webglMsaaSamples: 0,
        bloomEnabled: false,
        smaaEnabled: false,
        lidTexWidth: 1024,
        bakedTexSize: 1024,
        procWarpEnabled: false,
    },
};

const QUALITY_STORAGE_KEY = 'packaging_showcase_3d_quality';

export interface ViewportStatus {
    backend: 'WebGPU' | 'WebGL2' | 'Initializing';
    rigMode: 'placeholder' | 'glb';
    rigLabel: string;
    postProcessingActive?: boolean;
    qualityTier?: QualityTier;
    qualityPreference?: QualityPreference;
    gpuLabel?: string;
}

export type GtaoPresetId = 'subtle' | 'balanced' | 'deep';

export interface GtaoPresetSpec {
    id: GtaoPresetId;
    label: string;
    radius: number;
    thickness: number;
    distanceExponent: number;
    samples: number;
    denoiseRadius: number;
    intensityMul: number;
}

export const GTAO_PRESETS: Record<GtaoPresetId, GtaoPresetSpec> = {
    subtle: {
        id: 'subtle',
        label: 'Tight Crevice',
        radius: 0.018,
        thickness: 0.045,
        distanceExponent: 1.6,
        samples: 20,
        denoiseRadius: 3,
        intensityMul: 0.65,
    },
    balanced: {
        id: 'balanced',
        label: 'Studio Balanced',
        radius: 0.032,
        thickness: 0.08,
        distanceExponent: 1.35,
        samples: 24,
        denoiseRadius: 4,
        intensityMul: 0.9,
    },
    deep: {
        id: 'deep',
        label: 'Deep Cavity',
        radius: 0.058,
        thickness: 0.14,
        distanceExponent: 1.15,
        samples: 24,
        denoiseRadius: 5,
        intensityMul: 1.15,
    },
};

export interface PostProcessingSettings {
    gtaoEnabled: boolean;
    gtaoPreset: GtaoPresetId;
    smaaEnabled: boolean;
    bloomEnabled: boolean;
    bloomStrength: number;
    bloomThreshold: number;
    grainEnabled: boolean;
    grainStrength: number;
    caEnabled: boolean;
    caStrength: number;
}

export const DEFAULT_POST_PROCESSING_SETTINGS: PostProcessingSettings = {
    gtaoEnabled: true,
    gtaoPreset: 'balanced',
    smaaEnabled: true,
    bloomEnabled: true,
    bloomStrength: 0.03,
    bloomThreshold: 0.92,
    grainEnabled: false,
    grainStrength: 0.0,
    caEnabled: false,
    caStrength: 0.0,
};

export interface LoadProgressState {
    visible: boolean;
    progress: number;
    ref: string;
    cached?: boolean;
}

export type LightingPresetId = 'ecommerce' | 'editorial' | 'foil' | 'daylight';

export type FloorStyle = 'studio' | 'grid_2d' | 'dots_2d' | 'grid_light' | 'grid_dark';

export interface LightingSettings {
    preset: LightingPresetId;
    keyAngleDeg: number;
    keyIntensity: number;
    fillAmbient: number;
    envIntensity: number;
    rimIntensity: number;
    exposure: number;
    shadowSoftness: number;
    shadowOpacity: number;
    aoStrength: number;
    backdropHex: string;
    floorStyle?: FloorStyle;
    edgeBevelStrength: number;
    edgeBevelRadiusMm: number;
}

interface LightingPresetSpec {
    id: LightingPresetId;
    labelNl: string;
    labelEn: string;
    bgHex: string;
    floorTintHex: string;
    hemiSkyHex: string;
    hemiGroundHex: string;
    keyHex: string;
    fillHex: string;
    rimHex: string;
    defaults: Omit<LightingSettings, 'preset'>;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetSpec> = {
    ecommerce: {
        id: 'ecommerce',
        labelNl: 'E-Commerce Studio',
        labelEn: 'E-Commerce Studio',
        bgHex: '#d4d6d9',
        floorTintHex: '#e2e4e7',
        hemiSkyHex: '#fafafa',
        hemiGroundHex: '#c8cacf',
        keyHex: '#fff9f2',
        fillHex: '#f1f3f5',
        rimHex: '#f6f7f9',
        defaults: {
            keyAngleDeg: 318,
            keyIntensity: 1.56,
            fillAmbient: 0.325,
            envIntensity: 0.56,
            rimIntensity: 0.54,
            exposure: 1.03,
            shadowSoftness: 3.4,
            shadowOpacity: 0.55,
            aoStrength: 1.0,
            backdropHex: '#e4e6ea',
            floorStyle: 'studio',
            edgeBevelStrength: 0.45,
            edgeBevelRadiusMm: 0.8,
        },
    },
    editorial: {
        id: 'editorial',
        labelNl: 'Warm Editorial',
        labelEn: 'Warm Editorial',
        bgHex: '#ddd8cf',
        floorTintHex: '#eae6de',
        hemiSkyHex: '#fffaf2',
        hemiGroundHex: '#cfc7ba',
        keyHex: '#ffe6c4',
        fillHex: '#f4ede2',
        rimHex: '#fff3df',
        defaults: {
            keyAngleDeg: 298,
            keyIntensity: 1.54,
            fillAmbient: 0.30,
            envIntensity: 0.38,
            rimIntensity: 0.36,
            exposure: 0.92,
            shadowSoftness: 3.8,
            shadowOpacity: 0.24,
            aoStrength: 1.08,
            backdropHex: '#ddd8cf',
            edgeBevelStrength: 0.45,
            edgeBevelRadiusMm: 0.8,
        },
    },
    foil: {
        id: 'foil',
        labelNl: 'Folie Showcase',
        labelEn: 'Foil Showcase',
        bgHex: '#c4c7cc',
        floorTintHex: '#d5d8dc',
        hemiSkyHex: '#f2f3f5',
        hemiGroundHex: '#9ea2a8',
        keyHex: '#ffffff',
        fillHex: '#e6e8ec',
        rimHex: '#f7f8fa',
        defaults: {
            keyAngleDeg: 266,
            keyIntensity: 1.76,
            fillAmbient: 0.24,
            envIntensity: 0.68,
            rimIntensity: 0.95,
            exposure: 0.98,
            shadowSoftness: 1.8,
            shadowOpacity: 0.36,
            aoStrength: 1.18,
            backdropHex: '#c4c7cc',
            edgeBevelStrength: 0.45,
            edgeBevelRadiusMm: 0.8,
        },
    },
    daylight: {
        id: 'daylight',
        labelNl: 'Zacht Daglicht',
        labelEn: 'Soft Daylight',
        bgHex: '#dfe1e4',
        floorTintHex: '#eceef0',
        hemiSkyHex: '#ffffff',
        hemiGroundHex: '#cfd2d6',
        keyHex: '#fafafa',
        fillHex: '#f2f3f5',
        rimHex: '#f8f9fa',
        defaults: {
            keyAngleDeg: 344,
            keyIntensity: 1.14,
            fillAmbient: 0.52,
            envIntensity: 0.40,
            rimIntensity: 0.28,
            exposure: 0.96,
            shadowSoftness: 4.8,
            shadowOpacity: 0.19,
            aoStrength: 0.85,
            backdropHex: '#dfe1e4',
            edgeBevelStrength: 0.45,
            edgeBevelRadiusMm: 0.8,
        },
    },
};

interface ZoneTextureHolder {
    set: LidTextureSet | null;
    color: THREE.CanvasTexture | null;
    metal: THREE.CanvasTexture | null;
    rough: THREE.CanvasTexture | null;
    bump: THREE.CanvasTexture | null;
    mask?: THREE.CanvasTexture | null;
    debossNormal?: THREE.CanvasTexture | null;
    debossAlpha?: THREE.CanvasTexture | null;
    debossNormalCanvas?: HTMLCanvasElement | null;
    debossAlphaCanvas?: HTMLCanvasElement | null;
    compositedColor?: HTMLCanvasElement | null;
    compositedRough?: HTMLCanvasElement | null;
}

function createEmptyTextureHolder(): ZoneTextureHolder {
    return {
        set: null,
        color: null,
        metal: null,
        rough: null,
        bump: null,
        mask: null,
        debossNormal: null,
        debossAlpha: null,
        debossNormalCanvas: null,
        debossAlphaCanvas: null,
    };
}

/**
 * Custom procedural studio softbox rig for PMREM environment reflections.
 * Gives metallic Foliedruk authentic catchlights and crisp plane separation on matte Kraft.
 */
function createStudioEnvironmentScene(): THREE.Scene {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#6c7480');

    // Balanced studio overhead diffuser panel + specular catchlight strip & dark flag for realistic metallic foil
    const topPanel = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.2, 5.2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.60, 0.59, 0.58) })
    );
    topPanel.position.set(-0.6, 5.4, 0.8);
    envScene.add(topPanel);

    // Bright crisp overhead specular strip for crisp metallic foil glint
    const topStrip = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.16, 1.3),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.40, 1.32) })
    );
    topStrip.position.set(-1.2, 5.25, -1.6);
    envScene.add(topStrip);

    // Overhead dark studio baffle adjacent to specular strip so metallic foil shows rich gold/silver contrast
    const topBaffle = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 0.16, 1.6),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.07, 0.09) })
    );
    topBaffle.position.set(1.4, 5.25, -3.2);
    envScene.add(topBaffle);

    // Warm-white front-left key softbox
    const keyPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 4.8, 5.6),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.72, 0.68) })
    );
    keyPanel.position.set(-4.8, 2.5, 4.0);
    keyPanel.rotation.y = Math.PI * 0.22;
    envScene.add(keyPanel);

    // Cool-white back-right rim strip light (foil catchlights & edge separation)
    const rimPanel = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 1.4, 0.25),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.64, 0.68, 0.74) })
    );
    rimPanel.position.set(3.2, 3.1, -5.0);
    rimPanel.rotation.y = -Math.PI * 0.16;
    envScene.add(rimPanel);

    // Subtle right-front fill panel
    const fillPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 4.0, 5.2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.46, 0.48, 0.52) })
    );
    fillPanel.position.set(5.2, 1.8, 2.6);
    envScene.add(fillPanel);

    // Subtle neutral studio floor bounce
    const floorPanel = new THREE.Mesh(
        new THREE.BoxGeometry(12, 0.2, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.44, 0.46, 0.48) })
    );
    floorPanel.position.set(0, -3.5, 0);
    envScene.add(floorPanel);

    // Studio dark negative-fill flags for crisp plane separation on White Kraft & metallic foil contrast
    const negFillMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.07, 0.09) });
    const negLeft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.4, 3.8), negFillMat);
    negLeft.position.set(-5.4, 1.4, -2.6);
    negLeft.rotation.y = -Math.PI * 0.14;
    envScene.add(negLeft);

    const negRight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 3.2), negFillMat);
    negRight.position.set(5.4, 1.2, -2.2);
    negRight.rotation.y = Math.PI * 0.18;
    envScene.add(negRight);

    // Back-left foil reflection corridor (aligned with default 3/4 camera reflection off horizontal lid)
    // Pairs a dark studio baffle right beside a warm-white specular softbox for rich metallic foil gradient
    const foilDarkCard = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.4, 0.2), negFillMat);
    foilDarkCard.position.set(-4.8, 3.3, -5.2);
    foilDarkCard.lookAt(0, 0, 0);
    envScene.add(foilDarkCard);

    const foilHighlightCard = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 3.2, 0.2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 1.56, 1.42) })
    );
    foilHighlightCard.position.set(-1.3, 3.9, -6.2);
    foilHighlightCard.lookAt(0, 0, 0);
    envScene.add(foilHighlightCard);

    return envScene;
}

const FLOOR_STYLE_BG: Record<Exclude<FloorStyle, 'studio'>, string> = {
    grid_2d: '#ecf2f9',
    dots_2d: '#ecf2f9',
    grid_light: '#e6e8ec',
    grid_dark: '#23262d',
};

/**
 * Generates a razor-sharp 1024x1024 tileable 50x50 mm drafting floor texture
 * (10 mm minor / 50 mm major lines + intersection dots) matching the 2D canvas 1:1.
 * Tiled at FLOOR_GRID_REPEATS (960) repeats across the 48.0 m diameter floor disc -> 48.0 m / 960 = 50 mm exact!
 */
function createFloorGridTexture(
    style: Exclude<FloorStyle, 'studio'>,
    maxAnisotropy: number
): THREE.CanvasTexture {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const palette =
        style === 'grid_2d' || style === 'dots_2d'
            ? {
                  bg: '#ECF2F9',
                  minorLine: 'rgba(71, 92, 122, 0.08)',
                  majorLine: 'rgba(71, 92, 122, 0.17)',
                  minorDot: 'rgba(71, 92, 122, 0.20)',
                  majorDot: 'rgba(71, 92, 122, 0.34)',
              }
            : style === 'grid_light'
              ? {
                    bg: '#E6E8EC',
                    minorLine: 'rgba(15, 23, 42, 0.11)',
                    majorLine: 'rgba(15, 23, 42, 0.24)',
                    minorDot: 'rgba(15, 23, 42, 0.30)',
                    majorDot: 'rgba(15, 23, 42, 0.48)',
                }
              : {
                    bg: '#23262D',
                    minorLine: 'rgba(148, 163, 184, 0.14)',
                    majorLine: 'rgba(148, 163, 184, 0.30)',
                    minorDot: 'rgba(148, 163, 184, 0.36)',
                    majorDot: 'rgba(148, 163, 184, 0.58)',
                };

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, size, size);

    const step = size / 5; // 5 x 10mm = 50mm major cell
    const drawLines = style !== 'dots_2d';

    if (drawLines) {
        // Minor 10mm lines
        ctx.strokeStyle = palette.minorLine;
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i = 1; i < 5; i++) {
            const p = i * step;
            ctx.moveTo(p, 0);
            ctx.lineTo(p, size);
            ctx.moveTo(0, p);
            ctx.lineTo(size, p);
        }
        ctx.stroke();

        // Major 50mm border lines (drawn symmetrically on both edges for seamless wrapping)
        ctx.strokeStyle = palette.majorLine;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(size, 0);
        ctx.moveTo(0, size);
        ctx.lineTo(size, size);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, size);
        ctx.moveTo(size, 0);
        ctx.lineTo(size, size);
        ctx.stroke();
    }

    // Crisp drafting intersection dots (10mm minor & 50mm major)
    for (let ix = 0; ix < 5; ix++) {
        for (let iy = 0; iy < 5; iy++) {
            const isMajor = ix === 0 && iy === 0;
            const r = isMajor ? 14.5 : 8.5;
            ctx.fillStyle = isMajor ? palette.majorDot : palette.minorDot;
            const px = ix * step;
            const py = iy * step;
            // Draw wrapped at edges when ix===0 or iy===0 so dots never clip at tile boundary
            const xs = ix === 0 ? [0, size] : [px];
            const ys = iy === 0 ? [0, size] : [py];
            for (const cx of xs) {
                for (const cy of ys) {
                    ctx.beginPath();
                    ctx.arc(cx, cy, r, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(FLOOR_GRID_REPEATS, FLOOR_GRID_REPEATS); // 48.0 m disc diameter / 960 = 0.05 m (50 mm exact)
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(16, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
}

/**
 * Neutral radial studio floor texture (white alpha falloff tinted dynamically by floorMat.color)
 * so any neutral gray / dark studio backdrop blends seamlessly with zero blue tint.
 */
function createCycloramaFloorTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(256, 256, 16, 256, 256, 252);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.48)');
    grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function computeFloorTintFromBackdrop(bgHex: string): THREE.Color {
    const bg = new THREE.Color(bgHex);
    // Subtle studio pool highlight slightly brighter than backdrop
    return bg.clone().lerp(new THREE.Color('#ffffff'), 0.28);
}

/**
 * Soft radial contact AO shadow texture to ground White, Black, and Royal Blue boxes.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 34, 128, 128, 124);
    grad.addColorStop(0, 'rgba(15, 23, 42, 1)');
    grad.addColorStop(0.45, 'rgba(15, 23, 42, 0.55)');
    grad.addColorStop(0.76, 'rgba(15, 23, 42, 0.16)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
}

/**
 * Subtle tileable Kraft paper micro-grain bump texture so matte board never looks flat/plastic.
 */
function createPaperGrainBumpTexture(anisotropy: number): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    let seed = 1337;
    const nextRand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    for (let i = 0; i < data.length; i += 4) {
        const grain = 112 + Math.round((nextRand() - 0.5) * 44);
        data[i] = grain;
        data[i + 1] = grain;
        data[i + 2] = grain;
        data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.generateMipmaps = true;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
}

function createEdgeBevelNormalTexture(
    widthMm: number,
    depthMm: number,
    radiusMm: number,
    strength: number,
    anisotropy = 8,
    existing?: THREE.CanvasTexture | null
): THREE.CanvasTexture {
    const size = 512;
    const canvas =
        (existing?.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas');
    if (canvas.width !== size || canvas.height !== size) {
        canvas.width = size;
        canvas.height = size;
    }
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;

    const bx = Math.min(0.25, Math.max(0, radiusMm) / Math.max(10, widthMm));
    const by = Math.min(0.25, Math.max(0, radiusMm) / Math.max(10, depthMm));
    const active = bx > 0.0005 && by > 0.0005 && strength > 0.0005;

    for (let py = 0; py < size; py++) {
        const vy = (py + 0.5) / size;
        let sy = 0;
        if (active) {
            if (vy < by) sy = (by - vy) / by;
            else if (vy > 1 - by) sy = -(vy - (1 - by)) / by;
        }
        const rowOffset = py * size * 4;
        for (let px = 0; px < size; px++) {
            const idx = rowOffset + px * 4;
            if (!active) {
                data[idx] = 128;
                data[idx + 1] = 128;
                data[idx + 2] = 255;
                data[idx + 3] = 255;
                continue;
            }
            const u = (px + 0.5) / size;
            let sx = 0;
            if (u < bx) sx = -(bx - u) / bx;
            else if (u > 1 - bx) sx = (u - (1 - bx)) / bx;

            if (sx === 0 && sy === 0) {
                data[idx] = 128;
                data[idx + 1] = 128;
                data[idx + 2] = 255;
                data[idx + 3] = 255;
                continue;
            }

            const len = Math.hypot(sx, sy);
            const r = Math.min(1, len);
            // Smoothstep easing across bevel transition + quarter-circle normal tilt
            const smooth = r * r * (3 - 2 * r);
            const theta = smooth * (Math.PI * 0.42);
            const sinT = Math.sin(theta);
            const cosT = Math.cos(theta);
            const nx = (sx / len) * sinT;
            const ny = (sy / len) * sinT;
            const nz = cosT;

            data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
            data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(img, 0, 0);
    if (existing) {
        existing.anisotropy = anisotropy;
        existing.needsUpdate = true;
        return existing;
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
}

function getSubstrateRoughness(product: MagneticBoxProduct): number {
    return product.isDarkSubstrate ? 0.66 : 0.76;
}

export class Viewport3D {
    private container: HTMLElement;
    private store: ConfiguratorStore;
    private onStatusChange: (status: ViewportStatus) => void;
    private onLoadProgress?: (state: LoadProgressState) => void;

    private renderer: any = null;
    private scene: THREE.Scene;
    private camera: THREE.PerspectiveCamera;
    private controls: OrbitControls | null = null;
    private resizeObserver: ResizeObserver | null = null;
    private envTexture: any = null;
    private paperBumpTex: THREE.CanvasTexture | null = null;
    private kraftSurface: KraftSurfaceComposer | null = null;
    private textureMode: KraftTextureMode = 'baked';
    private materialSettings: MaterialSettings = { ...DEFAULT_MATERIAL_SETTINGS };
    private materialHighResTimer: number | null = null;
    private materialPreviewRaf: number | null = null;
    private materialSettleSeq = 0;
    private perfFrames = 0;
    private perfLastReportTs = 0;
    private perfFrameMsSum = 0;
    private perfLastOp = { label: 'Idle', ms: 0 };
    private perfBadgeEl: HTMLElement | null = null;
    private needsRender = true;
    private renderGraceFrames = 6;
    private isIdleRendered = false;
    private isViewportVisible = true;
    private lidTexturesDirtyWhileHidden = false;
    private qualityPreference: QualityPreference = 'auto';
    private activeQualityTier: QualityTier = 'high';
    private detectedGpuLabel = '';
    private currentAppliedDpr = 1;
    private isInteracting = false;
    private interactionSettleTimer: number | null = null;
    private initCompletedTs = 0;
    private consecutiveSlowWindows = 0;
    private lidBevelNormalTex: THREE.CanvasTexture | null = null;
    private bodyBevelNormalTex: THREE.CanvasTexture | null = null;
    private lastBevelKey = '';

    private hemiLight: THREE.HemisphereLight | null = null;
    private keyLight: THREE.DirectionalLight | null = null;
    private fillLight: THREE.DirectionalLight | null = null;
    private rimLight: THREE.DirectionalLight | null = null;
    private floorMat: THREE.MeshBasicMaterial | null = null;
    private floorGridTextures = new Map<Exclude<FloorStyle, 'studio'>, THREE.CanvasTexture>();
    private contactShadowMat: THREE.MeshBasicMaterial | null = null;
    private shadowPlaneMat: THREE.ShadowMaterial | null = null;

    private lighting: LightingSettings = {
        preset: 'ecommerce',
        ...LIGHTING_PRESETS.ecommerce.defaults,
    };

    private fx: PostProcessingSettings = { ...DEFAULT_POST_PROCESSING_SETTINGS };
    private postProcessing: THREE.PostProcessing | null = null;
    private webglComposer: any = null;
    private webglGtaoPass: any = null;
    private scenePass: any = null;
    private aoPass: any = null;
    private denoisePass: any = null;
    private bloomPass: any = null;
    private uGtaoMix = uniform(0.72);
    private uGrainStrength = uniform(0.0);
    private uCaStrength = uniform(0.0);
    // GPU zero-tiling procedural Board Warp uniforms (evaluated in rest-frame meters)
    private uProcFreq = uniform(100.0);
    private uProcMaskGamma = uniform(3.0);
    private uProcBump = uniform(0.013);
    private uProcRoughAmt = uniform(0.0);
    private uProcRoughGamma = uniform(1.0);
    private uProcRoughGain = uniform(1.0);
    private uProcRoughLift = uniform(0.0);
    private uProcColorAmt = uniform(0.5);
    private uProcColorGamma = uniform(0.3);
    private uProcColorGain = uniform(1.0);
    private uProcColorLift = uniform(0.0);

    private boxRoot: THREE.Group = new THREE.Group();
    private currentRigRoot: THREE.Group | null = null;
    private skinnedMeshes: any[] = [];
    private syncedChildMeshes: Array<{ parent: THREE.Object3D; mesh: THREE.Mesh }> = [];
    private aoMeshes: any[] = [];
    private lidPivot: THREE.Group | null = null;
    private flapPivot: THREE.Group | null = null;
    private outsideLidMat: THREE.MeshPhysicalMaterial | null = null;
    private insideLidMat: THREE.MeshPhysicalMaterial | null = null;
    private outsideLidOverlayMesh: THREE.Mesh | null = null;
    private insideLidOverlayMesh: THREE.Mesh | null = null;
    private baseSubstrateMat: THREE.MeshPhysicalMaterial | null = null;
    private interiorSubstrateMat: THREE.MeshPhysicalMaterial | null = null;
    private contactShadowMesh: THREE.Mesh | null = null;
    private shadowPlaneMesh: THREE.Mesh | null = null;

    private mixer: THREE.AnimationMixer | null = null;
    private lidAction: any = null;
    private lidDuration = 1;

    private glbBufferCache: Map<string, ArrayBuffer> = new Map();
    private loadTicket = 0;

    private zoneTextures: Record<PrintZone, ZoneTextureHolder> = {
        outside_lid: createEmptyTextureHolder(),
        inside_lid: createEmptyTextureHolder(),
    };

    private rafId = 0;
    private disposed = false;
    private isCapturing = false;
    private currentLoadedRef: string | null = null;
    private status: ViewportStatus = {
        backend: 'Initializing',
        rigMode: 'placeholder',
        rigLabel: 'Loading 3D rig...',
    };

    constructor(
        container: HTMLElement,
        store: ConfiguratorStore,
        onStatusChange: (status: ViewportStatus) => void,
        onLoadProgress?: (state: LoadProgressState) => void
    ) {
        this.container = container;
        this.store = store;
        this.onStatusChange = onStatusChange;
        this.onLoadProgress = onLoadProgress;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(STUDIO_BG_HEX);

        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        this.camera = new THREE.PerspectiveCamera(34, w / h, 0.005, CAMERA_FAR);
        this.camera.position.set(0.24, 0.22, 0.36);

        this.setupLightsAndFloor();
        this.applyLightingToScene();
        this.scene.add(this.boxRoot);
    }

    private getQualityProfile(): QualityProfile {
        return QUALITY_PROFILES[this.activeQualityTier];
    }

    getQualityTier(): QualityTier {
        return this.activeQualityTier;
    }

    getQualityPreference(): QualityPreference {
        return this.qualityPreference;
    }

    private loadSavedQualityPreference(): QualityPreference {
        try {
            const raw = window.localStorage?.getItem(QUALITY_STORAGE_KEY);
            if (raw === 'auto' || raw === 'high' || raw === 'balanced' || raw === 'low') {
                return raw;
            }
        } catch {
            // ignore storage errors
        }
        return 'auto';
    }

    private detectHardwareQualityTier(
        backend: 'WebGPU' | 'WebGL2',
        webgpuAdapter?: any
    ): { tier: QualityTier; gpuLabel: string } {
        let gpuLabel = '';
        let isFallbackAdapter = false;

        if (backend === 'WebGPU' && webgpuAdapter) {
            const info = webgpuAdapter.info || {};
            gpuLabel = [info.vendor, info.architecture, info.description]
                .filter((s: unknown) => typeof s === 'string' && s.trim().length > 0)
                .join(' ')
                .trim();
            isFallbackAdapter = Boolean(webgpuAdapter.isFallbackAdapter);
        }

        if (!gpuLabel && this.renderer?.getContext) {
            try {
                const gl = this.renderer.getContext();
                if (gl) {
                    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                    if (dbg) {
                        gpuLabel = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
                    }
                    if (!gpuLabel) {
                        gpuLabel = String(gl.getParameter(gl.RENDERER) || '');
                    }
                }
            } catch {
                // ignore
            }
        }

        const lower = gpuLabel.toLowerCase();
        const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
        const memGb = typeof navigator !== 'undefined' ? Number((navigator as any).deviceMemory || 0) : 0;
        const isMobileUa =
            typeof navigator !== 'undefined' &&
            /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');

        if (
            isFallbackAdapter ||
            /swiftshader|llvmpipe|softpipe|mesa offscreen|basic render driver|microsoft basic/i.test(lower)
        ) {
            return { tier: 'low', gpuLabel: gpuLabel || 'Software' };
        }

        // Mobile GPUs & older/low-power Intel integrated graphics (HD / UHD / Iris Plus / Gen8-11)
        if (
            isMobileUa ||
            /mali|adreno|powervr|apple a\d+/i.test(lower) ||
            (/intel/i.test(lower) &&
                /(uhd|hd graphics|gma|iris plus|iris pro|whiskey|coffee|kaby|sky|comet|ice|amber)/i.test(lower) &&
                !/arc/i.test(lower))
        ) {
            return { tier: 'low', gpuLabel: gpuLabel || 'Integrated GPU' };
        }

        // Discrete workstation/gaming GPUs
        if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|\brx\s*\d{3,4}/i.test(lower)) {
            return { tier: 'high', gpuLabel };
        }

        // Modern integrated (Apple Silicon, Iris Xe, AMD Radeon integrated, Intel Arc integrated)
        if (/apple m|iris.*xe|intel.*arc|radeon|vega/i.test(lower)) {
            return { tier: backend === 'WebGPU' ? 'high' : 'balanced', gpuLabel };
        }

        // Masked renderer fallback heuristics
        if (cores <= 4 || (memGb > 0 && memGb <= 4)) {
            return { tier: 'low', gpuLabel: gpuLabel || 'Low-power device' };
        }

        return { tier: backend === 'WebGPU' ? 'high' : 'balanced', gpuLabel };
    }

    private markShadowsDirty(): void {
        if (this.renderer?.shadowMap) {
            this.renderer.shadowMap.needsUpdate = true;
        }
    }

    private getMaxAnisotropy(): number {
        const hwCap =
            this.renderer?.capabilities?.getMaxAnisotropy?.() ??
            this.renderer?.backend?.getMaxAnisotropy?.() ??
            16;
        const tierCap = this.getQualityProfile().maxAnisotropy;
        return Math.max(1, Math.min(tierCap, Number(hwCap) || tierCap));
    }

    private getTargetDpr(interactive = false): number {
        const profile = this.getQualityProfile();
        const nativeDpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);
        if (interactive && profile.interactiveDprScale < 1) {
            return Math.max(0.65, Number((nativeDpr * profile.interactiveDprScale).toFixed(2)));
        }
        return nativeDpr;
    }

    private applyPixelRatio(interactive = false): void {
        if (!this.renderer || this.disposed) return;
        const nextDpr = this.getTargetDpr(interactive);
        if (Math.abs(nextDpr - this.currentAppliedDpr) < 0.02) return;
        this.currentAppliedDpr = nextDpr;
        this.renderer.setPixelRatio(nextDpr);
        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        this.renderer.setSize(w, h);
        if (this.webglComposer) {
            this.webglComposer.setPixelRatio(nextDpr);
            this.webglComposer.setSize(w, h);
        }
    }

    private handleInteractionStart(): void {
        this.isInteracting = true;
        if (this.interactionSettleTimer !== null) {
            window.clearTimeout(this.interactionSettleTimer);
            this.interactionSettleTimer = null;
        }
        if (this.getQualityProfile().interactiveDprScale < 1) {
            this.applyPixelRatio(true);
        }
        this.requestRender(4);
    }

    private handleInteractionEnd(): void {
        this.isInteracting = false;
        if (this.getQualityProfile().interactiveDprScale < 1) {
            if (this.interactionSettleTimer !== null) {
                window.clearTimeout(this.interactionSettleTimer);
            }
            this.interactionSettleTimer = window.setTimeout(() => {
                this.interactionSettleTimer = null;
                if (this.disposed || this.isInteracting) return;
                this.applyPixelRatio(false);
                this.requestRender(2);
            }, 160);
        }
    }

    async setQualityPreference(pref: QualityPreference): Promise<QualityTier> {
        this.qualityPreference = pref;
        try {
            window.localStorage?.setItem(QUALITY_STORAGE_KEY, pref);
        } catch {
            // ignore
        }
        const targetTier =
            pref === 'auto'
                ? this.detectHardwareQualityTier(
                      this.status.backend === 'WebGPU' ? 'WebGPU' : 'WebGL2'
                  ).tier
                : pref;
        await this.applyQualityTier(targetTier, false);
        return this.activeQualityTier;
    }

    private async applyQualityTier(tier: QualityTier, isAutoDowngrade: boolean): Promise<void> {
        this.activeQualityTier = tier;
        this.consecutiveSlowWindows = 0;
        const profile = QUALITY_PROFILES[tier];

        this.fx = {
            ...this.fx,
            gtaoEnabled: profile.gtaoEnabled,
            smaaEnabled: profile.smaaEnabled,
            bloomEnabled: profile.bloomEnabled,
        };

        // Update shadow map sizes and rim shadow casting
        if (this.keyLight) {
            if (
                this.keyLight.shadow.mapSize.width !== profile.keyShadowSize ||
                this.keyLight.shadow.mapSize.height !== profile.keyShadowSize
            ) {
                this.keyLight.shadow.mapSize.width = profile.keyShadowSize;
                this.keyLight.shadow.mapSize.height = profile.keyShadowSize;
                if (this.keyLight.shadow.map) {
                    this.keyLight.shadow.map.dispose();
                    (this.keyLight.shadow as any).map = null;
                }
            }
        }
        if (this.rimLight) {
            if (this.rimLight.castShadow !== profile.rimCastShadow) {
                this.rimLight.castShadow = profile.rimCastShadow;
                if (!profile.rimCastShadow && this.rimLight.shadow.map) {
                    this.rimLight.shadow.map.dispose();
                    (this.rimLight.shadow as any).map = null;
                }
            }
        }

        // Update anisotropy across floor & kraft textures
        const aniso = this.getMaxAnisotropy();
        for (const tex of this.floorGridTextures.values()) {
            if (tex.anisotropy !== aniso) {
                tex.anisotropy = aniso;
                tex.needsUpdate = true;
            }
        }
        if (this.paperBumpTex && this.paperBumpTex.anisotropy !== aniso) {
            this.paperBumpTex.anisotropy = aniso;
            this.paperBumpTex.needsUpdate = true;
        }
        this.kraftSurface?.setAnisotropy(aniso);

        // Update procedural board warp uniforms (disabled on low tier to eliminate 5x/px FBM)
        this.syncProcWarpUniforms();

        // Update pixel ratio
        this.currentAppliedDpr = -1;
        this.applyPixelRatio(false);

        // Reconfigure post-processing pipeline for this tier
        if (this.renderer) {
            if (this.renderer?.backend?.isWebGPUBackend) {
                if (this.postProcessing) {
                    this.rebuildPostProcessingPipeline();
                } else if (this.isAnyFxEnabled()) {
                    await this.initPostProcessing();
                }
            } else {
                // WebGL2: dispose EffectComposer completely on low tier for direct native MSAA rendering
                this.disposePostProcessing();
                if (profile.gtaoEnabled) {
                    await this.initPostProcessing();
                }
            }
        }

        this.syncPostProcessingUniforms();
        this.markShadowsDirty();

        this.status = {
            ...this.status,
            postProcessingActive: this.postProcessing !== null || this.webglComposer !== null,
            qualityTier: this.activeQualityTier,
            qualityPreference: this.qualityPreference,
            gpuLabel: this.detectedGpuLabel || undefined,
        };
        this.onStatusChange({ ...this.status });

        if (isAutoDowngrade) {
            this.recordPerfOp(`Auto → ${profile.label}`, 0.1);
        }
        if (this.currentLoadedRef) {
            this.updateLidTextures(false, false);
        }
        this.requestRender(3);
    }

    private setupLightsAndFloor(): void {
        // Sculptural studio hemisphere fill
        this.hemiLight = new THREE.HemisphereLight(0xfafcff, 0xdbe3ee, 0.46);
        this.scene.add(this.hemiLight);

        // Warm-neutral front-left key light casting crisp 4096x4096 PCF shadows
        this.keyLight = new THREE.DirectionalLight(0xfffaf2, 1.56);
        this.keyLight.position.set(-0.9, 1.48, 1.0);
        this.keyLight.castShadow = true;
        this.keyLight.shadow.mapSize.width = 4096;
        this.keyLight.shadow.mapSize.height = 4096;
        this.keyLight.shadow.camera.near = 0.4;
        this.keyLight.shadow.camera.far = 3.2;
        this.keyLight.shadow.camera.left = -0.38;
        this.keyLight.shadow.camera.right = 0.38;
        this.keyLight.shadow.camera.top = 0.38;
        this.keyLight.shadow.camera.bottom = -0.38;
        this.keyLight.shadow.bias = -0.00012;
        this.keyLight.shadow.normalBias = 0.0014;
        this.keyLight.shadow.radius = 3.4;
        this.scene.add(this.keyLight);

        // Subtle right-front fill light (preserves shadow-side sculpting while keeping white kraft crisp)
        this.fillLight = new THREE.DirectionalLight(0xedf4ff, 0.46);
        this.fillLight.position.set(1.1, 0.9, 1.05);
        this.scene.add(this.fillLight);

        // Crisp back-left rim light for box edge separation, Foliedruk bevels & interior self-shadowing
        this.rimLight = new THREE.DirectionalLight(0xf0f6ff, 0.88);
        this.rimLight.position.set(-0.95, 1.25, -1.25);
        this.rimLight.castShadow = true;
        this.rimLight.shadow.mapSize.width = 1024;
        this.rimLight.shadow.mapSize.height = 1024;
        this.rimLight.shadow.camera.near = 0.4;
        this.rimLight.shadow.camera.far = 3.2;
        this.rimLight.shadow.camera.left = -0.38;
        this.rimLight.shadow.camera.right = 0.38;
        this.rimLight.shadow.camera.top = 0.38;
        this.rimLight.shadow.camera.bottom = -0.38;
        this.rimLight.shadow.bias = -0.00018;
        this.rimLight.shadow.normalBias = 0.0022;
        this.rimLight.shadow.radius = 3.4;
        this.scene.add(this.rimLight);

        // 1. Opaque depth-writing studio cyclorama floor disc (enables real per-pixel GTAO on the ground!).
        // toneMapped: false keeps WebGL2 direct rendering aligned with un-tone-mapped scene.background & fog.color
        // while EffectComposer OutputPass & WebGPURenderer apply tone mapping uniformly across the full frame.
        const floorGeo = new THREE.CircleGeometry(FLOOR_DISC_RADIUS, 96);
        this.floorMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color('#e2e4e7'),
            transparent: false,
            depthWrite: true,
            toneMapped: false,
        });
        const floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
        floorMesh.rotation.x = -Math.PI / 2;
        floorMesh.position.y = -0.0006;
        this.scene.add(floorMesh);

        // 2. Soft radial contact AO shadow plane tightly framing the closed box footprint
        const contactGeo = new THREE.PlaneGeometry(1, 1);
        this.contactShadowMat = new THREE.MeshBasicMaterial({
            map: createContactShadowTexture(),
            transparent: true,
            depthWrite: false,
            fog: false,
            toneMapped: false,
            opacity: 0.34,
        });
        this.contactShadowMesh = new THREE.Mesh(contactGeo, this.contactShadowMat);
        this.contactShadowMesh.rotation.x = -Math.PI / 2;
        this.contactShadowMesh.position.y = -0.0004;
        this.scene.add(this.contactShadowMesh);

        // 3. Dedicated ShadowMaterial plane receiving ONLY keyLight cast shadows (rimLight shadows stay product-only)
        const shadowPlaneGeo = new THREE.PlaneGeometry(2.2, 2.2);
        this.shadowPlaneMat = new THREE.ShadowMaterial({
            opacity: 0.28,
            depthWrite: false,
            transparent: true,
            fog: false,
        });
        if (this.keyLight) {
            // WebGPU path: restrict floor shadow catcher strictly to keyLight (rimLight shadows stay product-only)
            (this.shadowPlaneMat as any).lightsNode = lights([this.keyLight]);
        }
        this.shadowPlaneMat.onBeforeCompile = (shader: any) => {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <shadowmask_pars_fragment>',
                `float getShadowMask() {
                    float shadow = 1.0;
                    #ifdef USE_SHADOWMAP
                    #if NUM_DIR_LIGHT_SHADOWS > 0
                    DirectionalLightShadow directionalLight = directionalLightShadows[ 0 ];
                    shadow *= receiveShadow ? getShadow( directionalShadowMap[ 0 ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
                    #endif
                    #endif
                    return shadow;
                }`
            );
        };
        const shadowPlane = new THREE.Mesh(shadowPlaneGeo, this.shadowPlaneMat);
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.y = -0.0002;
        shadowPlane.receiveShadow = true;
        this.shadowPlaneMesh = shadowPlane;
        this.scene.add(shadowPlane);
    }

    getLightingSettings(): LightingSettings {
        return { ...this.lighting };
    }

    setLightingPreset(presetId: LightingPresetId): LightingSettings {
        const spec = LIGHTING_PRESETS[presetId] || LIGHTING_PRESETS.ecommerce;
        this.lighting = {
            preset: spec.id,
            ...spec.defaults,
        };
        this.applyLightingToScene();
        this.updateLidTextures();
        return this.getLightingSettings();
    }

    updateLighting(partial: Partial<LightingSettings>): LightingSettings {
        this.lighting = {
            ...this.lighting,
            ...partial,
        };
        const bevelChanged =
            partial.edgeBevelStrength !== undefined || partial.edgeBevelRadiusMm !== undefined;
        const aoChanged =
            partial.aoStrength !== undefined || partial.shadowOpacity !== undefined;
        this.applyLightingToScene({
            updateBevel: bevelChanged,
            bevelHighRes: false,
            updateAo: aoChanged,
        });
        if (bevelChanged) {
            this.scheduleStaggeredHighResSettle(true);
        }
        return this.getLightingSettings();
    }

    private applyLightingToScene(opts?: {
        updateBevel?: boolean;
        bevelHighRes?: boolean;
        updateAo?: boolean;
    }): void {
        const updateBevel = opts?.updateBevel ?? true;
        const bevelHighRes = opts?.bevelHighRes ?? true;
        const updateAo = opts?.updateAo ?? true;
        const spec = LIGHTING_PRESETS[this.lighting.preset] || LIGHTING_PRESETS.ecommerce;
        const l = this.lighting;

        const floorStyle: FloorStyle = l.floorStyle || 'grid_2d';
        const isGridFloor = floorStyle !== 'studio';
        const bgHex = isGridFloor ? FLOOR_STYLE_BG[floorStyle] : l.backdropHex || spec.bgHex;
        if (this.scene.background && typeof this.scene.background.set === 'function') {
            this.scene.background.set(bgHex);
        } else {
            this.scene.background = new THREE.Color(bgHex);
        }
        // Seamless studio cyclorama fog dissolves the outer horizon of the 24m floor disc well before its edge
        // without fading the box, shadows, or grid near the product when zoomed out
        if (this.scene.fog && (this.scene.fog as any).color) {
            (this.scene.fog as any).color.set(bgHex);
        } else {
            this.scene.fog = new THREE.Fog(bgHex, FLOOR_FOG_NEAR, FLOOR_FOG_FAR);
        }

        if (this.floorMat) {
            if (isGridFloor) {
                let gridTex = this.floorGridTextures.get(floorStyle);
                if (!gridTex) {
                    gridTex = createFloorGridTexture(floorStyle, this.getMaxAnisotropy());
                    this.floorGridTextures.set(floorStyle, gridTex);
                }
                if (this.floorMat.map !== gridTex) {
                    this.floorMat.map = gridTex;
                    this.floorMat.needsUpdate = true;
                }
                this.floorMat.color.set('#ffffff');
            } else {
                if (this.floorMat.map !== null) {
                    this.floorMat.map = null;
                    this.floorMat.needsUpdate = true;
                }
                if (bgHex.toLowerCase() === spec.bgHex.toLowerCase()) {
                    this.floorMat.color.set(spec.floorTintHex);
                } else {
                    this.floorMat.color.copy(computeFloorTintFromBackdrop(bgHex));
                }
            }
        }

        if (this.hemiLight) {
            this.hemiLight.color.set(spec.hemiSkyHex);
            this.hemiLight.groundColor.set(spec.hemiGroundHex);
            this.hemiLight.intensity = l.fillAmbient;
        }

        if (this.keyLight) {
            const rad = THREE.MathUtils.degToRad(l.keyAngleDeg);
            const radius = 1.35;
            this.keyLight.position.set(Math.sin(rad) * radius, 1.48, Math.cos(rad) * radius);
            this.keyLight.color.set(spec.keyHex);
            this.keyLight.intensity = l.keyIntensity;
            if (this.keyLight.shadow) {
                this.keyLight.shadow.radius = l.shadowSoftness;
            }
        }

        if (this.fillLight) {
            this.fillLight.color.set(spec.fillHex);
            this.fillLight.intensity = l.fillAmbient <= 0.001 ? 0 : l.fillAmbient * 0.86;
        }

        if (this.rimLight) {
            this.rimLight.color.set(spec.rimHex);
            this.rimLight.intensity = l.rimIntensity;
            if (this.rimLight.shadow) {
                this.rimLight.shadow.radius = l.shadowSoftness;
            }
        }

        if (this.shadowPlaneMat) {
            this.shadowPlaneMat.opacity = l.shadowOpacity;
        }

        if (this.renderer) {
            this.renderer.toneMappingExposure = l.exposure;
        }

        (this.scene as any).environmentIntensity = l.envIntensity;

        const product = this.store.product;
        const baseEnv = product.isDarkSubstrate ? 0.85 : 0.72;
        if (this.baseSubstrateMat) {
            this.baseSubstrateMat.envMapIntensity = baseEnv;
        }
        if (this.interiorSubstrateMat) {
            this.interiorSubstrateMat.envMapIntensity = baseEnv;
        }
        if (updateBevel) {
            this.applyEdgeBevelToMaterials(bevelHighRes);
        }
        if (updateAo) {
            this.updateContactShadowForProgress(this.store.data.lidOpenProgress);
            this.applyAoStrengthToMeshes();
        }
        this.syncPostProcessingUniforms();
        this.markShadowsDirty();
        this.requestRender(2);
    }

    private applyEdgeBevelToMaterials(highRes = true, zones?: PrintZone[]): void {
        const product = this.store.product;
        const strength = Math.max(0, Math.min(1, this.lighting.edgeBevelStrength ?? 0.45));
        const radiusMm = Math.max(0, Math.min(3, this.lighting.edgeBevelRadiusMm ?? 0.8));
        const isActive = strength > 0.001 && radiusMm > 0.001;
        const bevelKey = `${product.widthMm}x${product.depthMm}|${radiusMm.toFixed(2)}|${isActive ? '1' : '0'}`;

        if (bevelKey !== this.lastBevelKey || !this.lidBevelNormalTex || !this.bodyBevelNormalTex) {
            this.lastBevelKey = bevelKey;
            const aniso = this.getMaxAnisotropy();
            this.lidBevelNormalTex = createEdgeBevelNormalTexture(
                product.widthMm,
                product.depthMm,
                radiusMm,
                1.0,
                aniso,
                this.lidBevelNormalTex
            );
            this.bodyBevelNormalTex = createEdgeBevelNormalTexture(
                120,
                120,
                radiusMm * 0.75,
                1.0,
                aniso,
                this.bodyBevelNormalTex
            );
        }

        const applyLid = (zone: PrintZone, mat: THREE.MeshPhysicalMaterial | null) => {
            if (!mat) return;
            if (this.kraftSurface) {
                const nTex =
                    zone === 'outside_lid'
                        ? this.kraftSurface.lidNormalTex
                        : this.kraftSurface.lidInsideNormalTex;
                if (mat.normalMap !== nTex) {
                    mat.normalMap = nTex;
                    mat.needsUpdate = true;
                }
                mat.normalScale.set(1.0, 1.0);
                return;
            }
            const nextMap = isActive ? this.lidBevelNormalTex : null;
            if (mat.normalMap !== nextMap) {
                mat.normalMap = nextMap;
                mat.needsUpdate = true;
            }
            mat.normalScale.set(isActive ? strength : 0, isActive ? strength : 0);
        };

        const applyBody = (mat: THREE.MeshPhysicalMaterial | null) => {
            if (!mat) return;
            const nextMap = isActive ? this.bodyBevelNormalTex : null;
            if (mat.normalMap !== nextMap) {
                mat.normalMap = nextMap;
                mat.needsUpdate = true;
            }
            const bodyScale = isActive ? strength * 0.65 : 0;
            mat.normalScale.set(bodyScale, bodyScale);
        };

        if (this.kraftSurface) {
            const targetZones: PrintZone[] =
                zones ??
                (highRes ||
                this.store.data.lidOpenProgress > 0.02 ||
                this.store.data.printZone === 'inside_lid'
                    ? ['outside_lid', 'inside_lid']
                    : ['outside_lid']);
            for (const zId of targetZones) {
                const zState = this.store.data.zones[zId];
                const hasArt = Boolean(zState.enabled && zState.artwork);
                const maskCanvas = hasArt
                    ? this.zoneTextures[zId].set?.artworkMaskCanvas ?? null
                    : null;
                const debossCanvas =
                    hasArt && zState.printMethod === 'diepdruk'
                        ? this.zoneTextures[zId].set?.bumpCanvas ?? null
                        : null;
                this.kraftSurface.rebuildLidZone(
                    zId,
                    this.materialSettings,
                    product.widthMm,
                    product.depthMm,
                    getSubstrateRoughness(product),
                    this.lidBevelNormalTex,
                    isActive ? strength : 0,
                    maskCanvas,
                    highRes,
                    debossCanvas
                );
            }
        }

        applyLid('outside_lid', this.outsideLidMat);
        applyLid('inside_lid', this.insideLidMat);
        if (!this.kraftSurface) {
            applyBody(this.baseSubstrateMat);
        }
        applyBody(this.interiorSubstrateMat);
    }

    /**
     * Smooths vertex normals across shared 90° edges on all non-lid box meshes
     * (walls, flap, body, subflaps, hinges) so Edge Rounding softens highlights
     * across the entire box without re-exporting geometry.
     */
    private cacheSmoothNormalsForMesh(mesh: any): void {
        const geo = mesh?.geometry;
        if (!geo) return;
        const posAttr = geo.getAttribute('position');
        const normAttr = geo.getAttribute('normal');
        if (!posAttr || !normAttr || posAttr.count === 0) return;

        const count = posAttr.count;
        const orig = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            orig[i * 3] = normAttr.getX(i);
            orig[i * 3 + 1] = normAttr.getY(i);
            orig[i * 3 + 2] = normAttr.getZ(i);
        }

        const accum = new Map<string, [number, number, number]>();
        const keys: string[] = new Array(count);
        for (let i = 0; i < count; i++) {
            // Quantize to 0.1 mm so co-located edge vertices weld cleanly
            const kx = Math.round(posAttr.getX(i) * 10000);
            const ky = Math.round(posAttr.getY(i) * 10000);
            const kz = Math.round(posAttr.getZ(i) * 10000);
            const key = `${kx},${ky},${kz}`;
            keys[i] = key;
            const cur = accum.get(key);
            if (cur) {
                cur[0] += orig[i * 3];
                cur[1] += orig[i * 3 + 1];
                cur[2] += orig[i * 3 + 2];
            } else {
                accum.set(key, [orig[i * 3], orig[i * 3 + 1], orig[i * 3 + 2]]);
            }
        }

        const smooth = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const sum = accum.get(keys[i])!;
            const len = Math.hypot(sum[0], sum[1], sum[2]);
            if (len > 1e-6) {
                smooth[i * 3] = sum[0] / len;
                smooth[i * 3 + 1] = sum[1] / len;
                smooth[i * 3 + 2] = sum[2] / len;
            } else {
                smooth[i * 3] = orig[i * 3];
                smooth[i * 3 + 1] = orig[i * 3 + 1];
                smooth[i * 3 + 2] = orig[i * 3 + 2];
            }
        }

        mesh.userData.origNormals = orig;
        mesh.userData.smoothNormals = smooth;
    }

    private applyWholeBoxEdgeRounding(strength: number): void {
        const blend = Math.max(0, Math.min(1, strength)) * 0.85;
        for (const mesh of this.aoMeshes) {
            const orig = mesh.userData?.origNormals as Float32Array | undefined;
            const smooth = mesh.userData?.smoothNormals as Float32Array | undefined;
            const normAttr = mesh.geometry?.getAttribute?.('normal');
            if (!orig || !smooth || !normAttr) continue;
            const arr = normAttr.array as Float32Array;
            const count = normAttr.count;
            for (let i = 0; i < count; i++) {
                const i3 = i * 3;
                const nx = orig[i3] + (smooth[i3] - orig[i3]) * blend;
                const ny = orig[i3 + 1] + (smooth[i3 + 1] - orig[i3 + 1]) * blend;
                const nz = orig[i3 + 2] + (smooth[i3 + 2] - orig[i3 + 2]) * blend;
                const len = Math.hypot(nx, ny, nz) || 1;
                arr[i3] = nx / len;
                arr[i3 + 1] = ny / len;
                arr[i3 + 2] = nz / len;
            }
            normAttr.needsUpdate = true;
        }
    }

    getMaterialSettings(): MaterialSettings {
        return { ...this.materialSettings };
    }

    getTextureMode(): KraftTextureMode {
        return this.textureMode;
    }

    hasBakedTextures(): boolean {
        return Boolean(this.kraftSurface?.hasBakedTextures);
    }

    setTextureMode(mode: KraftTextureMode): KraftTextureMode {
        if (mode === 'baked' && !this.kraftSurface?.hasBakedTextures) {
            return this.textureMode;
        }
        this.textureMode = mode;
        if (mode === 'live' && this.kraftSurface && !this.kraftSurface.loaded) {
            void this.kraftSurface.loadTextures(() => {
                if (!this.disposed && this.textureMode === 'live') {
                    this.applyKraftSurfaceToMaterials(false);
                    this.scheduleStaggeredHighResSettle(false);
                }
            });
            return this.textureMode;
        }
        this.applyKraftSurfaceToMaterials(false, true);
        if (mode === 'live') {
            this.scheduleStaggeredHighResSettle(false);
        }
        this.requestRender(2);
        return this.textureMode;
    }

    async bakeCurrentMaterial(): Promise<boolean> {
        if (!this.kraftSurface) return false;
        const t0 = performance.now();
        if (!this.kraftSurface.loaded) {
            await this.kraftSurface.loadTextures();
        }
        await this.kraftSurface.bakeUniversalLook(
            this.materialSettings,
            this.store.product.isDarkSubstrate
        );
        this.textureMode = 'baked';
        this.applyKraftSurfaceToMaterials(false, true);
        this.recordPerfOp('Baked 2K (bg)', performance.now() - t0);
        this.requestRender(2);
        return true;
    }

    async downloadBakedTextures(): Promise<void> {
        await this.kraftSurface?.downloadBakedWebPs();
    }

    private onVisibilityChange = (): void => {
        if (this.disposed) return;
        if (document.hidden) {
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = 0;
            }
            return;
        }
        if (this.isViewportVisible) {
            this.requestRender(2);
        }
    };

    setVisible(visible: boolean): void {
        if (this.isViewportVisible === visible) return;
        this.isViewportVisible = visible;
        if (!visible) {
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = 0;
            }
            return;
        }
        if (this.lidTexturesDirtyWhileHidden) {
            this.lidTexturesDirtyWhileHidden = false;
            this.updateLidTextures(false, true);
        }
        this.handleResize();
        this.requestRender(3);
    }

    private requestRender(graceFrames = 2): void {
        this.needsRender = true;
        this.isIdleRendered = false;
        if (graceFrames > this.renderGraceFrames) {
            this.renderGraceFrames = graceFrames;
        }
        this.scheduleNextTick();
    }

    private recordPerfOp(label: string, ms: number): void {
        this.perfLastOp = { label, ms };
        this.renderPerfHud(null, null);
    }

    private renderPerfHud(fps: number | null, avgFrameMs: number | null, idle = false): void {
        if (!this.perfBadgeEl) return;
        const fpsStr = idle
            ? 'Idle'
            : fps !== null
              ? `${Math.round(fps)} fps`
              : this.perfBadgeEl.dataset.fps || '-- fps';
        const frameStr = idle
            ? '0.0 ms'
            : avgFrameMs !== null
              ? `${avgFrameMs.toFixed(1)} ms`
              : this.perfBadgeEl.dataset.frame || '-- ms';
        if (!idle && fps !== null) this.perfBadgeEl.dataset.fps = fpsStr;
        if (!idle && avgFrameMs !== null) this.perfBadgeEl.dataset.frame = frameStr;

        const op = this.perfLastOp;
        const isBgOp = op.label.includes('(bg)');
        const opText = op.ms > 0 ? ` · ${op.label}: ${op.ms.toFixed(op.ms >= 10 ? 0 : 1)}ms` : '';
        const tris = (this.renderer as any)?.info?.render?.triangles;
        const trisStr = typeof tris === 'number' && tris > 0 ? ` · ${(tris / 1000).toFixed(1)}kΔ` : '';
        this.perfBadgeEl.textContent = `${fpsStr} (${frameStr})${trisStr}${opText}`;
        this.perfBadgeEl.dataset.perfState =
            (!isBgOp && op.ms > 80) || (!idle && avgFrameMs !== null && avgFrameMs > 28)
                ? 'slow'
                : (!isBgOp && op.ms > 18) || (!idle && avgFrameMs !== null && avgFrameMs > 18)
                  ? 'warn'
                  : 'ok';
    }

    private cancelPendingMaterialWork(): void {
        this.materialSettleSeq++;
        if (this.materialHighResTimer !== null) {
            window.clearTimeout(this.materialHighResTimer);
            this.materialHighResTimer = null;
        }
        if (this.materialPreviewRaf !== null) {
            cancelAnimationFrame(this.materialPreviewRaf);
            this.materialPreviewRaf = null;
        }
    }

    private applySheenOnly(): void {
        const product = this.store.product;
        const sheenColor = new THREE.Color(product.surfaceHex).lerp(
            new THREE.Color('#ffffff'),
            product.isDarkSubstrate ? 0.28 : 0.10
        );
        const sheenStrength = Math.max(0, Math.min(1, this.materialSettings.paperSheen));
        for (const mat of [this.baseSubstrateMat, this.outsideLidMat, this.insideLidMat]) {
            if (!mat) continue;
            mat.sheen = sheenStrength;
            mat.sheenRoughness = 0.68;
            mat.sheenColor.copy(sheenColor);
        }
        this.requestRender(2);
    }

    private scheduleStaggeredHighResSettle(lidOnly: boolean): void {
        const seq = ++this.materialSettleSeq;
        if (this.materialHighResTimer !== null) {
            window.clearTimeout(this.materialHighResTimer);
        }
        this.materialHighResTimer = window.setTimeout(async () => {
            this.materialHighResTimer = null;
            if (this.disposed || this.materialSettleSeq !== seq || !this.kraftSurface) return;

            const product = this.store.product;
            const baseRough = getSubstrateRoughness(product);
            const strength = Math.max(0, Math.min(1, this.lighting.edgeBevelStrength ?? 0.45));
            const radiusMm = Math.max(0, Math.min(3, this.lighting.edgeBevelRadiusMm ?? 0.8));
            const bevelActive = strength > 0.001 && radiusMm > 0.001;

            // Progressive IPR-style background refinement for Box Substrate: 512 -> 1024 -> 2048
            // (Design Overlay is a separate material and never needs kraft body recompositing!)
            if (lidOnly || (this.textureMode === 'baked' && this.kraftSurface.hasBakedTextures)) {
                return;
            }
            const stages = [512, 1024, 2048];
            for (const resSize of stages) {
                if (this.disposed || this.materialSettleSeq !== seq) return;
                const tag = resSize === 2048 ? '2K' : `${resSize}px`;
                const tBody = performance.now();
                await this.kraftSurface.rebuildAsync(
                    this.materialSettings,
                    baseRough,
                    product.isDarkSubstrate,
                    resSize === 2048,
                    resSize
                );
                if (this.disposed || this.materialSettleSeq !== seq) return;
                if (
                    this.outsideLidMat &&
                    this.store.data.zones.outside_lid.printMethod !== 'diepdruk' &&
                    this.materialSettings.lidTextureScale > 0.005
                ) {
                    this.outsideLidMat.normalMap = this.kraftSurface.designNormalTex;
                    this.outsideLidMat.needsUpdate = true;
                }
                if (
                    this.insideLidMat &&
                    this.store.data.zones.inside_lid.printMethod !== 'diepdruk' &&
                    this.materialSettings.lidTextureScale > 0.005
                ) {
                    this.insideLidMat.normalMap = this.kraftSurface.designNormalTex;
                    this.insideLidMat.needsUpdate = true;
                }
                this.recordPerfOp(`Box ${tag} (bg)`, performance.now() - tBody);
                this.requestRender(2);
            }
        }, 120);
    }

    updateMaterialSettings(partial: Partial<MaterialSettings>): MaterialSettings {
        const prevBlur = this.materialSettings.debossBlurPx;
        this.materialSettings = {
            ...this.materialSettings,
            ...partial,
        };
        const keys = Object.keys(partial);

        // 1. Instant 0.01ms GPU uniform fast-path for Paper Sheen (zero texture rebuild)
        if (keys.length === 1 && partial.paperSheen !== undefined) {
            this.applySheenOnly();
            return this.getMaterialSettings();
        }

        // 1b. Instant 0.01ms GPU uniform fast-path for procedural Board Warp (zero tiling, zero CPU rebuild)
        const procOnly = keys.length > 0 && keys.every((k) => k.startsWith('proc'));
        if (procOnly) {
            const t0 = performance.now();
            this.syncProcWarpUniforms();
            this.recordPerfOp('Board Warp (GPU)', performance.now() - t0);
            this.requestRender(2);
            return this.getMaterialSettings();
        }

        // 2. Debounced path for Deboss Edge Blur (regenerates blurred height canvas + Web Worker 2K)
        if (partial.debossBlurPx !== undefined && partial.debossBlurPx !== prevBlur) {
            this.cancelPendingMaterialWork();
            this.materialHighResTimer = window.setTimeout(() => {
                this.materialHighResTimer = null;
                if (!this.disposed) this.updateLidTextures(false, true);
            }, 140);
            return this.getMaterialSettings();
        }

        // 3. Lid-only fast-path (Deboss Depth or Design Texture Scale only update Design Overlay)
        const lidOnly = keys.every((k) => k === 'debossBumpScale' || k === 'lidTextureScale');

        // Switch from baked textures to live Worker compositing only when a user edits substrate layer params
        if (!lidOnly && this.textureMode === 'baked') {
            this.setTextureMode('live');
        }

        // Coalesce live 256px preview to 1x per animation frame, then progressive 512->1024->2K in Worker
        if (this.materialPreviewRaf === null) {
            this.materialPreviewRaf = requestAnimationFrame(() => {
                this.materialPreviewRaf = null;
                if (this.disposed) return;
                const t0 = performance.now();
                if (lidOnly) {
                    this.updateLidTextures(false, false);
                } else {
                    this.applyKraftSurfaceToMaterials(false, true);
                }
                this.recordPerfOp(lidOnly ? 'Design' : 'Box Preview', performance.now() - t0);
                this.requestRender(2);
            });
        }
        if (!lidOnly) {
            this.scheduleStaggeredHighResSettle(false);
        }
        return this.getMaterialSettings();
    }

    private syncDebossBumpScale(): void {
        const zones: Array<[PrintZone, THREE.MeshPhysicalMaterial | null]> = [
            ['outside_lid', this.outsideLidMat],
            ['inside_lid', this.insideLidMat],
        ];
        for (const [zId, mat] of zones) {
            if (!mat) continue;
            const z = this.store.data.zones[zId];
            if (z.enabled && z.artwork && z.printMethod === 'diepdruk') {
                mat.bumpScale = this.materialSettings.debossBumpScale;
                mat.needsUpdate = true;
            }
        }
    }

    resetMaterialSettings(): MaterialSettings {
        this.cancelPendingMaterialWork();
        this.materialSettings = { ...DEFAULT_MATERIAL_SETTINGS };
        this.applyKraftSurfaceToMaterials(true);
        this.updateLidTextures();
        return this.getMaterialSettings();
    }

    private syncProcWarpUniforms(): void {
        const s = this.materialSettings;
        const warpEnabled = this.getQualityProfile().procWarpEnabled;
        const procAmt = warpEnabled ? Math.max(0, Math.min(1, s.procAmount)) : 0;
        // Inverted scale: higher procScale = larger waves; 5x finer base frequency (cycles per meter, zero tiling)
        this.uProcFreq.value = 50.0 / Math.max(0.05, s.procScale);
        this.uProcMaskGamma.value = Math.max(0.05, s.procMaskGamma ?? 1.0);
        this.uProcBump.value = s.procBumpAmount * procAmt * 0.65;
        this.uProcRoughAmt.value = Math.max(0, Math.min(1, s.procRoughAmount * procAmt));
        this.uProcRoughGamma.value = Math.max(0.05, s.procRoughGamma ?? 1.0);
        this.uProcRoughGain.value = s.procRoughGain ?? 1.0;
        this.uProcRoughLift.value = s.procRoughLift ?? 0.0;
        this.uProcColorAmt.value = Math.max(0, Math.min(1, s.procColorAmount * procAmt));
        this.uProcColorGamma.value = Math.max(0.05, s.procColorGamma ?? 1.0);
        this.uProcColorGain.value = s.procColorGain ?? 1.0;
        this.uProcColorLift.value = s.procColorLift ?? 0.0;
    }

    /**
     * Creates the shared Box Substrate material with zero-tiling GPU procedural Board Warp
     * evaluated directly in continuous rest-frame meters (WebGPU TSL + WebGL2 fallback).
     */
    private createSubstrateMaterial(
        params: THREE.MeshPhysicalMaterialParameters
    ): THREE.MeshPhysicalMaterial {
        this.syncProcWarpUniforms();

        if (this.renderer?.isWebGPURenderer) {
            const mat = new THREE.MeshPhysicalNodeMaterial({ ...params, fog: false });
            const restUv = uv(0); // TEXCOORD_0 on baseSubstrateMat is locked primvars:rest in exact meters
            const p = restUv.mul(this.uProcFreq);
            const eps = float(0.04);
            const n0 = clamp(
                mx_fractal_noise_float(vec3(p.x, p.y, 0.0), 3, 2.0, 0.5).mul(0.65).add(0.5),
                0.001,
                1.0
            );
            const nx = clamp(
                mx_fractal_noise_float(vec3(p.x.add(eps), p.y, 0.0), 3, 2.0, 0.5).mul(0.65).add(0.5),
                0.001,
                1.0
            );
            const ny = clamp(
                mx_fractal_noise_float(vec3(p.x, p.y.add(eps), 0.0), 3, 2.0, 0.5).mul(0.65).add(0.5),
                0.001,
                1.0
            );
            const invMaskG = float(1.0).div(this.uProcMaskGamma);
            const h0 = pow(n0, invMaskG);
            const dhx = pow(nx, invMaskG).sub(h0).div(eps);
            const dhy = pow(ny, invMaskG).sub(h0).div(eps);
            const warpNormalOffset = TBNViewMatrix.mul(
                vec3(dhx.mul(this.uProcBump).negate(), dhy.mul(this.uProcBump).negate(), 0.0)
            );
            (mat as any).normalNode = normalize(materialNormal.add(warpNormalOffset));

            // Unified Roughness ColorCorrect + Mask Mix (Gamma, Gain, Lift mixed by Board Warp mask)
            const inRough = clamp(materialRoughness, 0.04, 1.0);
            const corrRough = clamp(
                pow(inRough, float(1.0).div(this.uProcRoughGamma))
                    .mul(this.uProcRoughGain)
                    .add(this.uProcRoughLift),
                0.04,
                1.0
            );
            const roughMask = clamp(h0.mul(this.uProcRoughAmt), 0.0, 1.0);
            (mat as any).roughnessNode = mix(inRough, corrRough, roughMask);

            // Unified Color ColorCorrect + Mask Mix (decode 0.5-centered albedoModTex x2.0, then CC + mix)
            const baseRgb = materialColor.rgb.mul(2.0);
            const invColG = float(1.0).div(this.uProcColorGamma);
            const corrRgb = clamp(
                pow(max(baseRgb, vec3(0.001)), vec3(invColG))
                    .mul(this.uProcColorGain)
                    .add(vec3(this.uProcColorLift)),
                0.0,
                2.0
            );
            const colMask = clamp(h0.mul(this.uProcColorAmt), 0.0, 1.0);
            (mat as any).colorNode = vec4(mix(baseRgb, corrRgb, colMask), float(1.0));
            return mat as unknown as THREE.MeshPhysicalMaterial;
        }

        // WebGL2 fallback: inject non-repeating 3-octave 2D FBM in rest-frame meters via onBeforeCompile
        const mat = new THREE.MeshPhysicalMaterial({ ...params, fog: false });
        mat.customProgramCacheKey = () => 'kraft-substrate-gpu-warp-v2';
        mat.onBeforeCompile = (shader: any) => {
            shader.uniforms.uProcFreq = this.uProcFreq;
            shader.uniforms.uProcMaskGamma = this.uProcMaskGamma;
            shader.uniforms.uProcBump = this.uProcBump;
            shader.uniforms.uProcRoughAmt = this.uProcRoughAmt;
            shader.uniforms.uProcRoughGamma = this.uProcRoughGamma;
            shader.uniforms.uProcRoughGain = this.uProcRoughGain;
            shader.uniforms.uProcRoughLift = this.uProcRoughLift;
            shader.uniforms.uProcColorAmt = this.uProcColorAmt;
            shader.uniforms.uProcColorGamma = this.uProcColorGamma;
            shader.uniforms.uProcColorGain = this.uProcColorGain;
            shader.uniforms.uProcColorLift = this.uProcColorLift;

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                uniform float uProcFreq;
                uniform float uProcMaskGamma;
                uniform float uProcBump;
                uniform float uProcRoughAmt;
                uniform float uProcRoughGamma;
                uniform float uProcRoughGain;
                uniform float uProcRoughLift;
                uniform float uProcColorAmt;
                uniform float uProcColorGamma;
                uniform float uProcColorGain;
                uniform float uProcColorLift;

                float kraftHash21(vec2 p) {
                    p = fract(p * vec2(123.34, 456.21));
                    p += dot(p, p + 45.32);
                    return fract(p.x * p.y);
                }
                float kraftValueNoise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    vec2 u = f * f * (3.0 - 2.0 * f);
                    float a = kraftHash21(i);
                    float b = kraftHash21(i + vec2(1.0, 0.0));
                    float c = kraftHash21(i + vec2(0.0, 1.0));
                    float d = kraftHash21(i + vec2(1.0, 1.0));
                    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
                }
                float kraftWarpFbm(vec2 p) {
                    float v = 0.0;
                    float amp = 0.56;
                    v += kraftValueNoise(p) * amp; p = p * 2.03 + vec2(17.1, 31.7); amp *= 0.52;
                    v += kraftValueNoise(p) * amp; p = p * 2.01 + vec2(43.3, 11.9); amp *= 0.52;
                    v += kraftValueNoise(p) * amp;
                    return clamp(v, 0.001, 1.0);
                }`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_fragment>',
                `#include <map_fragment>
                #ifdef USE_MAP
                {
                    diffuseColor.rgb *= 2.0;
                    if (uProcColorAmt > 0.0005) {
                        vec2 kraftRestP = (vMapUv / 4.0) * uProcFreq;
                        float kraftH0 = pow(kraftWarpFbm(kraftRestP), 1.0 / max(0.05, uProcMaskGamma));
                        float kraftMask = clamp(kraftH0 * uProcColorAmt, 0.0, 1.0);
                        vec3 kraftCorr = clamp(
                            pow(max(diffuseColor.rgb, vec3(0.001)), vec3(1.0 / max(0.05, uProcColorGamma))) * uProcColorGain + vec3(uProcColorLift),
                            0.0,
                            2.0
                        );
                        diffuseColor.rgb = mix(diffuseColor.rgb, kraftCorr, kraftMask);
                    }
                }
                #endif`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <roughnessmap_fragment>',
                `#include <roughnessmap_fragment>
                #ifdef USE_ROUGHNESSMAP
                if (uProcRoughAmt > 0.0005) {
                    vec2 kraftRestP = (vRoughnessMapUv / 4.0) * uProcFreq;
                    float kraftH0 = pow(kraftWarpFbm(kraftRestP), 1.0 / max(0.05, uProcMaskGamma));
                    float kraftRMask = clamp(kraftH0 * uProcRoughAmt, 0.0, 1.0);
                    float kraftRCorr = clamp(
                        pow(max(roughnessFactor, 0.04), 1.0 / max(0.05, uProcRoughGamma)) * uProcRoughGain + uProcRoughLift,
                        0.04,
                        1.0
                    );
                    roughnessFactor = mix(roughnessFactor, kraftRCorr, kraftRMask);
                }
                #endif`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <normal_fragment_maps>',
                `#include <normal_fragment_maps>
                #ifdef USE_NORMALMAP_TANGENTSPACE
                if (abs(uProcBump) > 0.0005) {
                    vec2 kraftRestP = (vNormalMapUv / 4.0) * uProcFreq;
                    float eps = 0.04;
                    float invG = 1.0 / max(0.05, uProcMaskGamma);
                    float h0 = pow(kraftWarpFbm(kraftRestP), invG);
                    float hx = pow(kraftWarpFbm(kraftRestP + vec2(eps, 0.0)), invG);
                    float hy = pow(kraftWarpFbm(kraftRestP + vec2(0.0, eps)), invG);
                    vec2 dWarp = vec2((hx - h0) / eps, (hy - h0) / eps) * (-uProcBump);
                    vec3 warpMapN = normalize(vec3(dWarp.x, dWarp.y, 1.0));
                    normal = normalize(normal + (tbn * vec3(warpMapN.xy, 0.0)));
                }
                #endif`
            );
        };
        return mat;
    }

    private applyKraftSurfaceToMaterials(highRes = true, skipLidRebuild = false): void {
        const product = this.store.product;
        const baseRough = getSubstrateRoughness(product);
        const useBaked = this.textureMode === 'baked' && Boolean(this.kraftSurface?.hasBakedTextures);

        this.syncProcWarpUniforms();

        if (this.kraftSurface && !useBaked) {
            this.kraftSurface.rebuild(
                this.materialSettings,
                baseRough,
                product.isDarkSubstrate,
                highRes
            );
        }

        const sheenColor = new THREE.Color(product.surfaceHex).lerp(
            new THREE.Color('#ffffff'),
            product.isDarkSubstrate ? 0.28 : 0.10
        );
        const sheenStrength = Math.max(0, Math.min(1, this.materialSettings.paperSheen));

        if (this.baseSubstrateMat) {
            if (this.kraftSurface) {
                if (useBaked) {
                    this.baseSubstrateMat.map = this.kraftSurface.bakedAlbedoModTex;
                    this.baseSubstrateMat.normalMap = this.kraftSurface.bakedNormalTex;
                    this.baseSubstrateMat.normalScale.set(1.0, 1.0);
                    this.baseSubstrateMat.roughnessMap = this.kraftSurface.bakedRoughnessTex;
                    this.baseSubstrateMat.roughness = Math.min(1.25, baseRough / 0.8);
                } else {
                    this.baseSubstrateMat.map = this.kraftSurface.albedoModTex;
                    this.baseSubstrateMat.normalMap = this.kraftSurface.normalTex;
                    this.baseSubstrateMat.normalScale.set(1.0, 1.0);
                    this.baseSubstrateMat.roughnessMap = this.kraftSurface.roughnessTex;
                    this.baseSubstrateMat.roughness = 1.0;
                }
                this.baseSubstrateMat.bumpMap = null;
            }
            this.baseSubstrateMat.sheen = sheenStrength;
            this.baseSubstrateMat.sheenRoughness = 0.68;
            this.baseSubstrateMat.sheenColor.copy(sheenColor);
            this.baseSubstrateMat.needsUpdate = true;
        }

        for (const lidMat of [this.outsideLidMat, this.insideLidMat]) {
            if (!lidMat) continue;
            lidMat.sheen = sheenStrength;
            lidMat.sheenRoughness = 0.68;
            lidMat.sheenColor.copy(sheenColor);
            // Keep foil/ink overlay kraft fiber normal synced between Live and Baked modes
            if (
                this.kraftSurface &&
                (lidMat.normalMap === this.kraftSurface.designNormalTex ||
                    lidMat.normalMap === this.kraftSurface.designBakedNormalTex)
            ) {
                lidMat.normalMap = useBaked
                    ? this.kraftSurface.designBakedNormalTex
                    : this.kraftSurface.designNormalTex;
            }
            lidMat.needsUpdate = true;
        }

        if (!skipLidRebuild) {
            // Rebuild scaled lid surface maps (normal + roughness + smudge breakup) & re-composite onto printed lids
            const activeZones: PrintZone[] =
                highRes ||
                this.store.data.lidOpenProgress > 0.02 ||
                this.store.data.printZone === 'inside_lid'
                    ? ['outside_lid', 'inside_lid']
                    : ['outside_lid'];
            this.applyEdgeBevelToMaterials(highRes, activeZones);
            this.refreshPrintedLidComposites(activeZones);
        }
    }

    private refreshPrintedLidComposites(zones?: PrintZone[]): void {
        if (!this.kraftSurface) return;
        const targetZones: PrintZone[] = zones ?? ['outside_lid', 'inside_lid'];
        for (const zoneId of targetZones) {
            const zoneState = this.store.data.zones[zoneId];
            const holder = this.zoneTextures[zoneId];
            if (zoneState.enabled && zoneState.artwork && holder.set) {
                holder.compositedColor = this.kraftSurface.compositePrintedCanvas(
                    zoneId,
                    holder.set.colorCanvas,
                    'albedo',
                    holder.compositedColor
                );
                holder.compositedRough = this.kraftSurface.compositePrintedCanvas(
                    zoneId,
                    holder.set.roughnessCanvas,
                    'roughness',
                    holder.compositedRough,
                    holder.set.artworkMaskCanvas
                );
                if (holder.color) {
                    holder.color.image = holder.compositedColor;
                    holder.color.needsUpdate = true;
                }
                if (holder.rough) {
                    holder.rough.image = holder.compositedRough;
                    holder.rough.needsUpdate = true;
                }
            }
        }
    }

    isPostProcessingActive(): boolean {
        return this.postProcessing !== null || this.webglComposer !== null;
    }

    getPostProcessingSettings(): PostProcessingSettings {
        return { ...this.fx };
    }

    updatePostProcessing(partial: Partial<PostProcessingSettings>): PostProcessingSettings {
        const prev = this.fx;
        const needsRebuild =
            (partial.gtaoEnabled !== undefined && partial.gtaoEnabled !== prev.gtaoEnabled) ||
            (partial.gtaoPreset !== undefined && partial.gtaoPreset !== prev.gtaoPreset && this.postProcessing !== null) ||
            (partial.smaaEnabled !== undefined && partial.smaaEnabled !== prev.smaaEnabled) ||
            (partial.bloomEnabled !== undefined && partial.bloomEnabled !== prev.bloomEnabled) ||
            (partial.grainEnabled !== undefined && partial.grainEnabled !== prev.grainEnabled) ||
            (partial.caEnabled !== undefined && partial.caEnabled !== prev.caEnabled);

        this.fx = {
            ...this.fx,
            ...partial,
        };

        if (needsRebuild && this.postProcessing) {
            this.rebuildPostProcessingPipeline();
        } else if (
            partial.gtaoEnabled === true &&
            !this.renderer?.backend?.isWebGPUBackend &&
            !this.webglComposer
        ) {
            void this.initPostProcessing(true);
        } else {
            this.syncPostProcessingUniforms();
        }
        this.requestRender(2);
        return this.getPostProcessingSettings();
    }

    resetPostProcessing(): PostProcessingSettings {
        const profile = this.getQualityProfile();
        return this.updatePostProcessing({
            ...DEFAULT_POST_PROCESSING_SETTINGS,
            gtaoEnabled: profile.gtaoEnabled,
            smaaEnabled: profile.smaaEnabled,
            bloomEnabled: profile.bloomEnabled,
        });
    }

    private syncPostProcessingUniforms(): void {
        const preset = GTAO_PRESETS[this.fx.gtaoPreset] || GTAO_PRESETS.balanced;
        const profile = this.getQualityProfile();
        const effectiveSamples = Math.min(preset.samples, Math.max(8, profile.gtaoSamples || preset.samples));
        const effectiveDenoiseSamples = Math.max(4, profile.gtaoDenoiseSamples || 16);
        const gtaoMix = this.fx.gtaoEnabled
            ? Math.max(0, Math.min(1.5, this.lighting.aoStrength * preset.intensityMul))
            : 0;
        this.uGtaoMix.value = Math.min(1, gtaoMix);
        if (this.aoPass) {
            this.aoPass.radius.value = preset.radius;
            this.aoPass.thickness.value = preset.thickness;
            this.aoPass.distanceExponent.value = preset.distanceExponent;
            this.aoPass.samples.value = effectiveSamples;
        }
        if (this.denoisePass) {
            this.denoisePass.radius.value = preset.denoiseRadius;
        }
        if (this.webglGtaoPass) {
            this.webglGtaoPass.enabled = this.fx.gtaoEnabled && this.lighting.aoStrength > 0.005;
            this.webglGtaoPass.blendIntensity = gtaoMix;
            this.webglGtaoPass.updateGtaoMaterial({
                radius: preset.radius,
                distanceExponent: preset.distanceExponent,
                thickness: preset.thickness,
                scale: 1.0,
                samples: effectiveSamples,
                distanceFallOff: 1.0,
                screenSpaceRadius: false,
            });
            this.webglGtaoPass.updatePdMaterial({
                lumaPhi: 10,
                depthPhi: 2,
                normalPhi: 3,
                radius: preset.denoiseRadius,
                radiusExponent: 1,
                rings: effectiveDenoiseSamples <= 8 ? 1 : 2,
                samples: effectiveDenoiseSamples,
            });
        }
        this.uGrainStrength.value = this.fx.grainEnabled ? Math.max(0, this.fx.grainStrength) : 0;
        this.uCaStrength.value = this.fx.caEnabled ? Math.max(0, this.fx.caStrength) : 0;
        if (this.bloomPass) {
            this.bloomPass.strength.value = this.fx.bloomEnabled ? this.fx.bloomStrength : 0;
            this.bloomPass.threshold.value = this.fx.bloomThreshold;
        }
    }

    private isAnyFxEnabled(): boolean {
        return (
            this.fx.gtaoEnabled ||
            this.fx.smaaEnabled ||
            this.fx.bloomEnabled ||
            this.fx.grainEnabled ||
            this.fx.caEnabled
        );
    }

    private async initPostProcessing(forceWebglGtao = false): Promise<void> {
        const profile = this.getQualityProfile();
        if (!this.renderer?.backend?.isWebGPUBackend) {
            this.postProcessing = null;
            if (!forceWebglGtao && !profile.gtaoEnabled) {
                // Low-end / integrated GPU fast path: bypass EffectComposer + HalfFloat MSAA FBO
                // and render directly to the native antialiased WebGL2 canvas.
                this.status.postProcessingActive = false;
                this.onStatusChange({ ...this.status });
                return;
            }
            try {
                const [THREE_GL, { EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] =
                    await Promise.all([
                        import('three'),
                        import('three/examples/jsm/postprocessing/EffectComposer.js'),
                        import('three/examples/jsm/postprocessing/RenderPass.js'),
                        import('three/examples/jsm/postprocessing/GTAOPass.js'),
                        import('three/examples/jsm/postprocessing/OutputPass.js'),
                    ]);
                if (this.disposed || !this.renderer) return;
                const w = Math.max(1, this.container.clientWidth);
                const h = Math.max(1, this.container.clientHeight);
                const dpr = this.getTargetDpr(false);
                const msaaSamples = Math.max(0, profile.webglMsaaSamples || 2);
                const rt = new THREE_GL.WebGLRenderTarget(
                    Math.max(1, Math.round(w * dpr)),
                    Math.max(1, Math.round(h * dpr)),
                    {
                        type: THREE_GL.HalfFloatType,
                        samples: msaaSamples,
                    }
                );
                const composer = new EffectComposer(this.renderer, rt);
                composer.setPixelRatio(dpr);
                composer.setSize(w, h);

                const renderPass = new RenderPass(this.scene, this.camera);
                composer.addPass(renderPass);

                const gtaoW = Math.max(1, Math.round(w * profile.gtaoScale));
                const gtaoH = Math.max(1, Math.round(h * profile.gtaoScale));
                const gtaoPass = new GTAOPass(this.scene, this.camera, gtaoW, gtaoH);
                gtaoPass.output = GTAOPass.OUTPUT.Default;
                // Match WebGPU horizon fade (2.2–4.5 m) so shallow-angle floor pixels do not self-occlude
                // against quantized 24-bit depth and create a dark seam against the sky at the disc edge.
                const gtaoFrag = gtaoPass.gtaoMaterial?.fragmentShader;
                if (typeof gtaoFrag === 'string' && gtaoFrag.includes('gl_FragColor = FRAGMENT_OUTPUT;')) {
                    gtaoPass.gtaoMaterial.fragmentShader = gtaoFrag.replace(
                        'gl_FragColor = FRAGMENT_OUTPUT;',
                        `ao = mix(ao, 1.0, smoothstep(${GTAO_FADE_START.toFixed(1)}, ${GTAO_FADE_END.toFixed(1)}, -viewPos.z));\n\t\tgl_FragColor = FRAGMENT_OUTPUT;`
                    );
                    gtaoPass.gtaoMaterial.needsUpdate = true;
                }
                // Keep transparent depthWrite:false ground shadow planes out of GTAOPass's opaque MeshNormalMaterial G-buffer
                if (typeof gtaoPass.render === 'function') {
                    const origGtaoRender = gtaoPass.render.bind(gtaoPass);
                    gtaoPass.render = (...args: any[]) => {
                        const csVis = this.contactShadowMesh?.visible ?? false;
                        const spVis = this.shadowPlaneMesh?.visible ?? false;
                        if (this.contactShadowMesh) this.contactShadowMesh.visible = false;
                        if (this.shadowPlaneMesh) this.shadowPlaneMesh.visible = false;
                        try {
                            return origGtaoRender(...args);
                        } finally {
                            if (this.contactShadowMesh) this.contactShadowMesh.visible = csVis;
                            if (this.shadowPlaneMesh) this.shadowPlaneMesh.visible = spVis;
                        }
                    };
                }
                gtaoPass.updateGtaoMaterial({
                    radius: 0.032,
                    distanceExponent: 1.4,
                    thickness: 0.08,
                    scale: 1.0,
                    samples: Math.max(8, profile.gtaoSamples || 12),
                    distanceFallOff: 1.0,
                    screenSpaceRadius: false,
                });
                const pdSamples = Math.max(4, profile.gtaoDenoiseSamples || 8);
                gtaoPass.updatePdMaterial({
                    lumaPhi: 10,
                    depthPhi: 2,
                    normalPhi: 3,
                    radius: 4,
                    radiusExponent: 1,
                    rings: pdSamples <= 8 ? 1 : 2,
                    samples: pdSamples,
                });
                composer.addPass(gtaoPass);

                const outputPass = new OutputPass();
                composer.addPass(outputPass);

                this.webglComposer = composer;
                this.webglGtaoPass = gtaoPass;
                this.syncPostProcessingUniforms();
                this.status.postProcessingActive = true;
                this.onStatusChange({ ...this.status });
                this.requestRender(2);
            } catch (err) {
                console.warn('[Packaging 3D] WebGL2 GTAOPass unavailable:', err);
                this.webglComposer = null;
                this.webglGtaoPass = null;
            }
            return;
        }
        try {
            this.postProcessing = new THREE.PostProcessing(this.renderer);
            this.rebuildPostProcessingPipeline();
        } catch (err) {
            console.warn('[Packaging 3D] WebGPU PostProcessing unavailable, falling back:', err);
            this.disposePostProcessing();
        }
    }

    private rebuildPostProcessingPipeline(): void {
        if (!this.postProcessing) return;
        try {
            if (this.aoPass?.dispose) this.aoPass.dispose();
            if (this.bloomPass?.dispose) this.bloomPass.dispose();
            if (this.scenePass?.dispose) this.scenePass.dispose();
            this.aoPass = null;
            this.bloomPass = null;
            this.scenePass = null;

            const scenePass = pass(this.scene, this.camera);
            if (this.fx.gtaoEnabled) {
                scenePass.setMRT(
                    mrt({
                        output,
                        normal: normalViewGeometry,
                    })
                );
            }
            this.scenePass = scenePass;

            const scenePassColor = scenePass.getTextureNode('output');
            let currentNode: any = scenePassColor;

            if (this.fx.gtaoEnabled) {
                const preset = GTAO_PRESETS[this.fx.gtaoPreset] || GTAO_PRESETS.balanced;
                const scenePassNormal = scenePass.getTextureNode('normal');
                const scenePassDepth = scenePass.getTextureNode('depth');
                const aoPass = ao(scenePassDepth, scenePassNormal, this.camera);
                aoPass.radius.value = preset.radius;
                aoPass.thickness.value = preset.thickness;
                aoPass.distanceExponent.value = preset.distanceExponent;
                aoPass.scale.value = 1.0;
                aoPass.samples.value = preset.samples;
                this.aoPass = aoPass;

                const denoisePass = denoise(
                    aoPass.getTextureNode(),
                    scenePassDepth,
                    scenePassNormal,
                    this.camera
                );
                denoisePass.radius.value = preset.denoiseRadius;
                this.denoisePass = denoisePass;

                // Fade GTAO smoothly to 1.0 past 2.2–4.5 m using scenePass's own camera near/far
                // so the distant floor horizon never gets darkened by screen-space AO against the sky
                const viewDist = scenePass.getViewZNode('depth').negate();
                const aoDistFade = float(1.0).sub(smoothstep(GTAO_FADE_START, GTAO_FADE_END, viewDist));
                const rawAoFactor = mix(
                    float(1.0),
                    clamp(denoisePass.r, 0.0, 1.0),
                    this.uGtaoMix.mul(aoDistFade)
                );
                const aoFactor = select(
                    viewDist.greaterThanEqual(GTAO_FADE_END),
                    float(1.0),
                    rawAoFactor
                );
                currentNode = vec4(scenePassColor.rgb.mul(aoFactor), scenePassColor.a);
            }

            if (this.fx.bloomEnabled) {
                // Wide exponential multi-mip optical glow (radius 0.85 prevents tight clamped halo)
                const bloomPass = bloom(
                    currentNode,
                    this.fx.bloomStrength,
                    0.85,
                    this.fx.bloomThreshold
                );
                this.bloomPass = bloomPass;
                currentNode = vec4(currentNode.rgb.add(bloomPass.rgb), currentNode.a);
            }

            if (this.fx.smaaEnabled) {
                currentNode = smaa(currentNode);
            }

            if (this.fx.caEnabled) {
                currentNode = chromaticAberration(
                    currentNode,
                    this.uCaStrength,
                    vec2(0.5, 0.5),
                    1.1
                );
            }

            if (this.fx.grainEnabled) {
                currentNode = film(currentNode, this.uGrainStrength);
            }

            this.syncPostProcessingUniforms();
            this.postProcessing.outputNode = currentNode;
            this.postProcessing.needsUpdate = true;
        } catch (err) {
            console.warn('[Packaging 3D] Failed to build WebGPU PostProcessing pipeline:', err);
            this.disposePostProcessing();
        }
    }

    private disposePostProcessing(): void {
        try {
            if (this.webglGtaoPass?.dispose) this.webglGtaoPass.dispose();
            if (this.webglComposer?.dispose) this.webglComposer.dispose();
            if (this.aoPass?.dispose) this.aoPass.dispose();
            if (this.bloomPass?.dispose) this.bloomPass.dispose();
            if (this.scenePass?.dispose) this.scenePass.dispose();
            if (this.postProcessing?.dispose) this.postProcessing.dispose();
        } catch {
            // ignore
        }
        this.webglGtaoPass = null;
        this.webglComposer = null;
        this.aoPass = null;
        this.bloomPass = null;
        this.scenePass = null;
        this.postProcessing = null;
    }

    async init(): Promise<void> {
        let activeBackend: 'WebGPU' | 'WebGL2' = 'WebGL2';
        let usedStandardWebGLFallback = false;
        let detectedAdapter: any = null;

        // Try WebGPURenderer first when browser exposes WebGPU; fall back cleanly to WebGL2
        const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
        if (hasWebGpu) {
            try {
                const adapter = await (navigator as any).gpu?.requestAdapter?.();
                if (adapter) {
                    detectedAdapter = adapter;
                    const gpuRenderer = new THREE.WebGPURenderer({
                        antialias: true,
                        alpha: false,
                        preserveDrawingBuffer: true,
                    } as any);
                    await gpuRenderer.init();
                    if (this.disposed) {
                        gpuRenderer.dispose();
                        return;
                    }
                    if (gpuRenderer?.backend?.isWebGPUBackend) {
                        this.renderer = gpuRenderer;
                        activeBackend = 'WebGPU';
                    } else {
                        gpuRenderer.dispose();
                        this.renderer = null;
                    }
                }
            } catch (err) {
                console.warn('[Packaging 3D] WebGPURenderer init failed, falling back to WebGL2:', err);
                this.renderer = null;
            }
        }

        if (!this.renderer) {
            const THREE_GL = await import('three');
            if (this.disposed) return;
            this.renderer = new THREE_GL.WebGLRenderer({
                antialias: true,
                alpha: false,
                preserveDrawingBuffer: false,
                powerPreference: 'high-performance',
            });
            activeBackend = 'WebGL2';
            usedStandardWebGLFallback = true;
        }

        // Resolve adaptive GPU quality tier before allocating shadow maps, textures, and post-FX
        this.qualityPreference = this.loadSavedQualityPreference();
        const hwDetect = this.detectHardwareQualityTier(activeBackend, detectedAdapter);
        this.detectedGpuLabel = hwDetect.gpuLabel;
        this.activeQualityTier =
            this.qualityPreference === 'auto' ? hwDetect.tier : this.qualityPreference;
        const profile = this.getQualityProfile();
        this.fx = {
            ...this.fx,
            gtaoEnabled: profile.gtaoEnabled,
            smaaEnabled: profile.smaaEnabled,
            bloomEnabled: profile.bloomEnabled,
        };
        if (this.keyLight) {
            this.keyLight.shadow.mapSize.width = profile.keyShadowSize;
            this.keyLight.shadow.mapSize.height = profile.keyShadowSize;
        }
        if (this.rimLight) {
            this.rimLight.castShadow = profile.rimCastShadow;
        }

        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        this.currentAppliedDpr = this.getTargetDpr(false);
        this.renderer.setPixelRatio(this.currentAppliedDpr);
        this.renderer.setSize(w, h);
        if (this.webglComposer) {
            this.webglComposer.setSize(w, h);
        }
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.toneMappingExposure = this.lighting.exposure;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        if (this.renderer.shadowMap) {
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFShadowMap;
            // On-demand shadow updates: skip re-rendering shadow maps during camera orbit!
            this.renderer.shadowMap.autoUpdate = false;
            this.renderer.shadowMap.needsUpdate = true;
        }

        this.paperBumpTex = createPaperGrainBumpTexture(this.getMaxAnisotropy());
        this.kraftSurface = new KraftSurfaceComposer(this.getMaxAnisotropy());
        // Prefer pre-baked universal WebPs (1K on low tier, 2K on balanced/high) for instant startup;
        // fall back to live Web Worker compositing if baked maps are missing (and lazy-load raw maps if Studio switches to Live).
        void this.kraftSurface.loadBakedTexturesFromDisk(profile.bakedTexSize).then((ok) => {
            if (this.disposed || !this.kraftSurface) return;
            if (ok) {
                this.textureMode = 'baked';
                this.applyKraftSurfaceToMaterials(false, true);
                this.requestRender(2);
            } else {
                this.textureMode = 'live';
                this.kraftSurface.rebuild(
                    this.materialSettings,
                    getSubstrateRoughness(this.store.product),
                    this.store.product.isDarkSubstrate,
                    false
                );
                void this.kraftSurface.loadTextures(() => {
                    if (!this.disposed) {
                        this.applyKraftSurfaceToMaterials(false);
                        this.scheduleStaggeredHighResSettle(false);
                    }
                });
            }
        });

        this.container.innerHTML = '';
        this.container.appendChild(this.renderer.domElement);

        // Generate procedural studio softbox PMREM environment map
        try {
            const envScene = createStudioEnvironmentScene();
            if (usedStandardWebGLFallback) {
                const THREE_GL = await import('three');
                const pmrem = new THREE_GL.PMREMGenerator(this.renderer);
                this.envTexture = pmrem.fromScene(envScene, 0.04).texture;
                pmrem.dispose();
            } else {
                const pmrem = new THREE.PMREMGenerator(this.renderer);
                this.envTexture = pmrem.fromScene(envScene, 0.04).texture;
                pmrem.dispose();
            }
            this.scene.environment = this.envTexture;
        } catch (envErr) {
            console.warn('[Packaging 3D] Studio PMREM skipped:', envErr);
        }

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.07;
        this.controls.enablePan = true;
        this.controls.screenSpacePanning = false; // Horizontal X/Z plane panning only (no vertical drift)
        this.controls.minDistance = 0.14;
        this.controls.maxDistance = 1.8;
        this.controls.maxPolarAngle = Math.PI * 0.49;
        this.controls.addEventListener('start', () => this.handleInteractionStart());
        this.controls.addEventListener('end', () => this.handleInteractionEnd());
        this.controls.addEventListener('change', () => this.requestRender(4));

        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.container);
        document.addEventListener('visibilitychange', this.onVisibilityChange);

        await this.initPostProcessing();

        this.status.backend = activeBackend;
        this.status.postProcessingActive =
            this.postProcessing !== null || this.webglComposer !== null;
        this.status.qualityTier = this.activeQualityTier;
        this.status.qualityPreference = this.qualityPreference;
        this.status.gpuLabel = this.detectedGpuLabel || undefined;
        this.onStatusChange({ ...this.status });

        await this.loadProductRig(this.store.product);
        this.initCompletedTs = performance.now();
        this.startLoop();
    }

    resize(): void {
        this.handleResize();
    }

    setControlsEnabled(enabled: boolean): void {
        if (this.controls) {
            this.controls.enabled = enabled;
        }
    }

    private handleResize(): void {
        if (!this.renderer || this.disposed) return;
        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        if (w <= 1 || h <= 1) return;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
        if (this.webglComposer) {
            this.webglComposer.setSize(w, h);
        }
        this.requestRender(2);
    }

    private clearBoxRoot(): void {
        this.mixer = null;
        this.lidAction = null;
        this.currentRigRoot = null;
        this.skinnedMeshes = [];
        this.syncedChildMeshes = [];
        this.aoMeshes = [];
        this.lidPivot = null;
        this.flapPivot = null;
        this.outsideLidMat = null;
        this.insideLidMat = null;
        this.outsideLidOverlayMesh = null;
        this.insideLidOverlayMesh = null;
        this.baseSubstrateMat = null;
        this.interiorSubstrateMat = null;
        while (this.boxRoot.children.length > 0) {
            const child = this.boxRoot.children[0];
            this.boxRoot.remove(child);
        }
    }

    private computeMeshCavityAo(mesh: any, product: MagneticBoxProduct): void {
        const geo = mesh?.geometry;
        if (!geo) return;
        const posAttr = geo.getAttribute('position');
        if (!posAttr) return;
        const normAttr = geo.getAttribute('normal');
        const count = posAttr.count;
        if (count === 0) return;

        const m = mesh.matrixWorld?.elements as number[] | undefined;
        const hw = product.widthMm * MM_TO_SCENE * 0.5;
        const hd = product.depthMm * MM_TO_SCENE * 0.5;
        const h = product.heightMm * MM_TO_SCENE;
        const t = product.boardThicknessMm * MM_TO_SCENE;

        const baseAo = new Float32Array(count);
        const colors = new Float32Array(count * 3);

        for (let i = 0; i < count; i++) {
            const lx = posAttr.getX(i);
            const ly = posAttr.getY(i);
            const lz = posAttr.getZ(i);

            let wx = lx;
            let wy = ly;
            let wz = lz;
            let wnx = normAttr ? normAttr.getX(i) : 0;
            let wny = normAttr ? normAttr.getY(i) : 1;
            let wnz = normAttr ? normAttr.getZ(i) : 0;

            if (m && m.length === 16) {
                wx = m[0] * lx + m[4] * ly + m[8] * lz + m[12];
                wy = m[1] * lx + m[5] * ly + m[9] * lz + m[13];
                wz = m[2] * lx + m[6] * ly + m[10] * lz + m[14];

                const rnx = m[0] * wnx + m[4] * wny + m[8] * wnz;
                const rny = m[1] * wnx + m[5] * wny + m[9] * wnz;
                const rnz = m[2] * wnx + m[6] * wny + m[10] * wnz;
                const len = Math.hypot(rnx, rny, rnz) || 1;
                wnx = rnx / len;
                wny = rny / len;
                wnz = rnz / len;
            }

            // Direction toward interior tray centroid
            const dx = -wx;
            const dy = h * 0.45 - wy;
            const dz = -wz;
            const dLen = Math.hypot(dx, dy, dz) || 1;
            const inward = Math.max(
                0,
                Math.min(1, ((wnx * dx + wny * dy + wnz * dz) / dLen) * 0.65 + 0.35)
            );

            const insideTray =
                Math.abs(wx) < hw - t * 0.25 &&
                Math.abs(wz) < hd - t * 0.25 &&
                wy > t * 0.35 &&
                wy < h - t * 0.15;

            const depthFrac = Math.max(
                0,
                Math.min(1, 1.0 - (wy - t) / Math.max(0.014, h - t * 1.2))
            );
            const cx = Math.max(
                0,
                Math.min(1, (Math.abs(wx) - hw * 0.42) / Math.max(0.004, hw * 0.58))
            );
            const cz = Math.max(
                0,
                Math.min(1, (Math.abs(wz) - hd * 0.42) / Math.max(0.004, hd * 0.58))
            );
            const cornerFactor = 0.35 + 0.65 * Math.max(cx, cz) * (0.4 + 0.6 * Math.min(cx, cz));

            const interiorOcc = insideTray ? (0.12 + 0.24 * depthFrac * cornerFactor) * inward : 0;
            const groundOcc =
                wy < 0.014
                    ? (1.0 - Math.max(0, wy) / 0.014) * (wny < 0.2 ? 0.13 : 0.04)
                    : 0;
            const overhangOcc = wny < -0.25 && wy > t * 1.4 ? (-wny - 0.25) * 0.12 : 0;

            const occ = Math.max(0, Math.min(0.52, interiorOcc + groundOcc + overhangOcc));
            const ao = 1.0 - occ;
            baseAo[i] = ao;

            const c = Math.max(0.28, Math.min(1.0, 1.0 - this.lighting.aoStrength * (1.0 - ao)));
            colors[i * 3] = c;
            colors[i * 3 + 1] = c;
            colors[i * 3 + 2] = c;
        }

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        mesh.userData.baseAoFactors = baseAo;
        this.aoMeshes.push(mesh);
    }

    private getDynamicCavityFactor(progress: number): number {
        const clamped = Math.max(0, Math.min(1, progress));
        if (clamped <= 0.38) return 1.0;
        if (clamped >= 0.85) return 0.0;
        const t = (clamped - 0.38) / (0.85 - 0.38);
        return 1.0 - t * t * (3 - 2 * t);
    }

    private getBaseContactShadowOpacity(): number {
        const l = this.lighting;
        return Math.max(
            0.04,
            Math.min(0.75, l.shadowOpacity * 1.18 * (0.45 + 0.55 * l.aoStrength))
        );
    }

    private updateContactShadowForProgress(progress: number): void {
        const clamped = Math.max(0, Math.min(1, progress));
        const product = this.store.product;
        const wScene = product.widthMm * MM_TO_SCENE;
        const dScene = product.depthMm * MM_TO_SCENE;

        const unfoldT =
            clamped <= 0.38 ? 0 : Math.min(1, (clamped - 0.38) / (1.0 - 0.38));
        const smoothUnfold = unfoldT * unfoldT * (3 - 2 * unfoldT);

        if (this.contactShadowMesh) {
            const scaleX = THREE.MathUtils.lerp(1.28, 1.95, smoothUnfold);
            const scaleZ = THREE.MathUtils.lerp(1.28, 2.35, smoothUnfold);
            this.contactShadowMesh.scale.set(wScene * scaleX, dScene * scaleZ, 1);
            this.contactShadowMesh.position.z = THREE.MathUtils.lerp(0, -dScene * 0.22, smoothUnfold);
        }
        if (this.contactShadowMat) {
            const opacityMul = THREE.MathUtils.lerp(1.0, 0.45, smoothUnfold);
            this.contactShadowMat.opacity = this.getBaseContactShadowOpacity() * opacityMul;
        }
    }

    private applyAoStrengthToMeshes(effectiveStrength?: number): void {
        const strength =
            effectiveStrength !== undefined
                ? effectiveStrength
                : this.lighting.aoStrength *
                  this.getDynamicCavityFactor(this.store.data.lidOpenProgress);
        for (const mesh of this.aoMeshes) {
            const baseAo = mesh.userData?.baseAoFactors as Float32Array | undefined;
            const colorAttr = mesh.geometry?.getAttribute?.('color');
            if (!baseAo || !colorAttr) continue;
            const arr = colorAttr.array as Float32Array;
            for (let i = 0; i < baseAo.length; i++) {
                const c = Math.max(0.28, Math.min(1.0, 1.0 - strength * (1.0 - baseAo[i])));
                arr[i * 3] = c;
                arr[i * 3 + 1] = c;
                arr[i * 3 + 2] = c;
            }
            colorAttr.needsUpdate = true;
        }
    }

    async loadProductRig(product: MagneticBoxProduct): Promise<void> {
        if (this.disposed) return;
        const ticket = ++this.loadTicket;
        this.currentLoadedRef = product.ref;
        this.clearBoxRoot();

        // Update contact AO shadow footprint tightly around closed product dimensions
        if (this.contactShadowMesh) {
            const wScene = product.widthMm * MM_TO_SCENE;
            const dScene = product.depthMm * MM_TO_SCENE;
            this.contactShadowMesh.scale.set(wScene * 1.28, dScene * 1.28, 1);
        }

        const loadedGlb = await this.tryLoadGlb(product, ticket);
        if (this.disposed || this.loadTicket !== ticket || this.currentLoadedRef !== product.ref) {
            return;
        }

        if (!loadedGlb) {
            this.buildProceduralMagneticBox(product);
            this.status = {
                ...this.status,
                rigMode: 'placeholder',
                rigLabel: `Placeholder Rig (drop public${product.glbPath} to override)`,
            };
        } else {
            this.status = {
                ...this.status,
                rigMode: 'glb',
                rigLabel: `GLB Asset (${product.glbPath})`,
            };
        }

        const tRig = performance.now();
        this.onStatusChange({ ...this.status });
        this.applyLightingToScene({ updateBevel: false, updateAo: true });
        this.applyKraftSurfaceToMaterials(false, true);
        this.updateLidTextures(false);
        this.applyLidProgress(this.store.data.lidOpenProgress);
        this.resetCamera();
        this.recordPerfOp(`Load ${product.ref}`, performance.now() - tRig);
        this.scheduleStaggeredHighResSettle(false);
    }

    private emitLoadProgress(state: LoadProgressState): void {
        if (this.onLoadProgress) {
            this.onLoadProgress(state);
        }
    }

    private async fetchGlbWithProgress(
        product: MagneticBoxProduct,
        ticket: number
    ): Promise<ArrayBuffer | null> {
        const cached = this.glbBufferCache.get(product.ref);
        if (cached) {
            this.emitLoadProgress({ visible: false, progress: 100, ref: product.ref, cached: true });
            return cached;
        }

        this.emitLoadProgress({ visible: true, progress: 6, ref: product.ref });
        try {
            const res = await fetch(product.glbPath);
            if (!res.ok) return null;
            if (this.disposed || this.loadTicket !== ticket) return null;

            const contentLength = Number(res.headers.get('content-length') || 0);
            if (res.body && typeof res.body.getReader === 'function') {
                const reader = res.body.getReader();
                const chunks: Uint8Array[] = [];
                let received = 0;

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    if (this.disposed || this.loadTicket !== ticket) {
                        reader.cancel().catch(() => {});
                        return null;
                    }
                    if (value) {
                        chunks.push(value);
                        received += value.byteLength;
                        const pct =
                            contentLength > 0
                                ? Math.min(90, Math.round(10 + (received / contentLength) * 80))
                                : Math.min(86, 16 + Math.round((received / 160000) * 70));
                        this.emitLoadProgress({ visible: true, progress: pct, ref: product.ref });
                    }
                }

                const merged = new Uint8Array(received);
                let offset = 0;
                for (const chunk of chunks) {
                    merged.set(chunk, offset);
                    offset += chunk.byteLength;
                }
                const buffer = merged.buffer;
                this.glbBufferCache.set(product.ref, buffer);
                return buffer;
            }

            const buffer = await res.arrayBuffer();
            if (this.disposed || this.loadTicket !== ticket) return null;
            this.glbBufferCache.set(product.ref, buffer);
            return buffer;
        } catch {
            return null;
        }
    }

    private async tryLoadGlb(product: MagneticBoxProduct, ticket: number): Promise<boolean> {
        if (!product.glbPath) {
            if (this.loadTicket === ticket) {
                this.emitLoadProgress({ visible: false, progress: 0, ref: product.ref });
            }
            return false;
        }
        try {
            const wasCached = this.glbBufferCache.has(product.ref);
            const buffer = await this.fetchGlbWithProgress(product, ticket);
            if (!buffer || this.disposed || this.loadTicket !== ticket) {
                if (this.loadTicket === ticket) {
                    this.emitLoadProgress({ visible: false, progress: 0, ref: product.ref });
                }
                return false;
            }

            if (!wasCached) {
                this.emitLoadProgress({ visible: true, progress: 94, ref: product.ref });
            }

            const loader = new GLTFLoader();
            const gltf = await loader.parseAsync(buffer.slice(0), '');
            if (
                this.disposed ||
                this.loadTicket !== ticket ||
                this.currentLoadedRef !== product.ref
            ) {
                return false;
            }

            const root = gltf.scene as THREE.Group;
            // Normalize millimeter-scale GLB exports if needed; meter-scale GLBs stay 1:1
            const bbox = new THREE.Box3().setFromObject(root);
            const size = new THREE.Vector3();
            bbox.getSize(size);
            if (size.x > 10) {
                root.scale.multiplyScalar(0.001);
            }

            this.boxRoot.add(root);
            this.currentRigRoot = root;
            root.updateMatrixWorld(true);

            const baseRough = getSubstrateRoughness(product);
            const baseEnv = product.isDarkSubstrate ? 0.85 : 0.72;

            const ensureBaseMat = () => {
                if (!this.baseSubstrateMat) {
                    this.baseSubstrateMat = this.createSubstrateMaterial({
                        color: new THREE.Color(product.surfaceHex),
                        roughness: this.kraftSurface ? 1.0 : baseRough,
                        metalness: 0.0,
                        map: this.kraftSurface ? this.kraftSurface.albedoModTex : null,
                        normalMap: this.kraftSurface ? this.kraftSurface.normalTex : null,
                        roughnessMap: this.kraftSurface ? this.kraftSurface.roughnessTex : null,
                        bumpMap: this.kraftSurface ? null : this.paperBumpTex,
                        bumpScale: 0.00035,
                        envMapIntensity: baseEnv,
                        vertexColors: true,
                        side: THREE.DoubleSide,
                        sheen: this.materialSettings.paperSheen,
                        sheenRoughness: 0.68,
                        sheenColor: new THREE.Color(product.surfaceHex).lerp(
                            new THREE.Color('#ffffff'),
                            product.isDarkSubstrate ? 0.28 : 0.10
                        ),
                    });
                }
                return this.baseSubstrateMat;
            };

            const overlaysToAdd: Array<{ host: THREE.Object3D; overlay: THREE.Mesh }> = [];

            root.traverse((obj: any) => {
                if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                    if (obj.isSkinnedMesh) {
                        this.skinnedMeshes.push(obj);
                    }
                    const matName = (obj.material?.name || obj.name || '').toLowerCase();
                    if (matName.includes('print_lid_outside') || matName.includes('print_lid_inside')) {
                        const isOutside = matName.includes('print_lid_outside');
                        // 1. Separate transparent Design Overlay mesh keeps TEXCOORD_0 [0..1] artwork UVs
                        const overlayGeo = obj.geometry.clone();
                        const overlayMat = new THREE.MeshPhysicalMaterial({
                            color: new THREE.Color(0xffffff),
                            roughness: baseRough,
                            metalness: 0.0,
                            envMapIntensity: baseEnv,
                            transparent: true,
                            depthWrite: false,
                            fog: false,
                            polygonOffset: true,
                            polygonOffsetFactor: -2,
                            polygonOffsetUnits: -2,
                        });
                        const overlayMesh = new THREE.Mesh(overlayGeo, overlayMat);
                        overlayMesh.name = isOutside ? 'design_overlay_outside' : 'design_overlay_inside';
                        overlayMesh.position.copy(obj.position);
                        overlayMesh.quaternion.copy(obj.quaternion);
                        overlayMesh.scale.copy(obj.scale);
                        overlayMesh.castShadow = false;
                        overlayMesh.receiveShadow = true;
                        overlayMesh.renderOrder = 2;
                        if (obj.parent) {
                            overlaysToAdd.push({ host: obj.parent, overlay: overlayMesh });
                        }
                        if (isOutside) {
                            this.outsideLidMat = overlayMat;
                            this.outsideLidOverlayMesh = overlayMesh;
                        } else {
                            this.insideLidMat = overlayMat;
                            this.insideLidOverlayMesh = overlayMesh;
                        }

                        // 2. Base lid mesh switches to TEXCOORD_1 (meter UVs) & shares exact baseSubstrateMat!
                        const uv1 = obj.geometry.getAttribute('uv1');
                        if (uv1) {
                            obj.geometry.setAttribute('uv', uv1);
                        }
                        this.computeMeshCavityAo(obj, product);
                        obj.material = ensureBaseMat();
                    } else {
                        this.computeMeshCavityAo(obj, product);
                        obj.material = ensureBaseMat();
                    }
                }
            });

            for (const { host, overlay } of overlaysToAdd) {
                host.add(overlay);
            }

            if (gltf.animations && gltf.animations.length > 0) {
                this.mixer = new THREE.AnimationMixer(root);
                const clip = gltf.animations[0];
                this.lidDuration = Math.max(0.01, clip.duration || 1);
                this.lidAction = this.mixer.clipAction(clip);
                this.lidAction.setLoop(THREE.LoopOnce, 1);
                this.lidAction.clampWhenFinished = true;
                this.lidAction.play();
                this.lidAction.paused = true;
            }

            // Workaround for Three.js WebGPURenderer (WebGLBackend) stale matrix caching on
            // non-skinned Mesh children of animated Bones (e.g. multi-primitive box_lid):
            // hoist child Meshes to the animated node's parent and sync transforms directly.
            const toHoist: Array<{ parent: THREE.Object3D; mesh: THREE.Mesh }> = [];
            root.traverse((obj: any) => {
                if (obj.isMesh && !obj.isSkinnedMesh && obj.parent && obj.parent !== root && obj.parent.isBone) {
                    toHoist.push({ parent: obj.parent, mesh: obj as THREE.Mesh });
                }
            });
            for (const item of toHoist) {
                const targetHost = item.parent.parent ?? root;
                targetHost.add(item.mesh);
                item.mesh.position.copy(item.parent.position);
                item.mesh.quaternion.copy(item.parent.quaternion);
                item.mesh.scale.copy(item.parent.scale);
                item.mesh.updateMatrix();
                this.syncedChildMeshes.push(item);
            }
            this.emitLoadProgress({ visible: false, progress: 100, ref: product.ref });
            return true;
        } catch {
            if (this.loadTicket === ticket) {
                this.emitLoadProgress({ visible: false, progress: 0, ref: product.ref });
            }
            return false;
        }
    }

    private buildProceduralMagneticBox(product: MagneticBoxProduct): void {
        const w = product.widthMm * MM_TO_SCENE;
        const d = product.depthMm * MM_TO_SCENE;
        const h = product.heightMm * MM_TO_SCENE;
        const t = product.boardThicknessMm * MM_TO_SCENE;
        const flapDrop = product.flapDropMm * MM_TO_SCENE;
        const baseRough = getSubstrateRoughness(product);
        const baseEnv = product.isDarkSubstrate ? 0.85 : 0.72;

        this.baseSubstrateMat = this.createSubstrateMaterial({
            color: new THREE.Color(product.surfaceHex),
            roughness: baseRough,
            metalness: 0.0,
            bumpMap: this.paperBumpTex,
            bumpScale: 0.00035,
            envMapIntensity: baseEnv,
            vertexColors: true,
        });

        this.interiorSubstrateMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(product.surfaceHex),
            roughness: baseRough,
            metalness: 0.0,
            bumpMap: this.paperBumpTex,
            bumpScale: 0.00035,
            envMapIntensity: baseEnv,
            vertexColors: true,
            fog: false,
        });

        this.outsideLidMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(product.surfaceHex),
            roughness: baseRough,
            metalness: 0.0,
            fog: false,
            bumpMap: this.paperBumpTex,
            bumpScale: 0.00035,
            envMapIntensity: baseEnv,
        });

        this.insideLidMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(product.surfaceHex),
            roughness: baseRough,
            metalness: 0.0,
            fog: false,
            bumpMap: this.paperBumpTex,
            bumpScale: 0.00035,
            envMapIntensity: baseEnv,
        });

        const baseGroup = new THREE.Group();
        const wallH = Math.max(t * 2, h - t);

        const makeBoxPart = (
            pw: number,
            ph: number,
            pd: number,
            mat: THREE.MeshPhysicalMaterial,
            x: number,
            y: number,
            z: number
        ) => {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), mat);
            mesh.position.set(x, y, z);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        };

        // Bottom slab
        baseGroup.add(makeBoxPart(w, t, d, this.baseSubstrateMat, 0, t / 2, 0));
        // Inner tray floor liner
        baseGroup.add(
            makeBoxPart(
                Math.max(0.005, w - t * 2.1),
                0.0002,
                Math.max(0.005, d - t * 2.1),
                this.interiorSubstrateMat,
                0,
                t + 0.0001,
                0
            )
        );
        // Back wall
        baseGroup.add(
            makeBoxPart(w, wallH, t, this.baseSubstrateMat, 0, t + wallH / 2 - t * 0.5, -d / 2 + t / 2)
        );
        // Front wall (slightly lower & inset so magnetic flap wraps smoothly over it)
        const frontH = Math.max(t, wallH - t * 0.35);
        baseGroup.add(
            makeBoxPart(
                Math.max(0.005, w - t * 2.02),
                frontH,
                t,
                this.interiorSubstrateMat,
                0,
                t + frontH / 2 - t * 0.5,
                d / 2 - t * 0.65
            )
        );
        // Left & Right walls
        baseGroup.add(
            makeBoxPart(
                t,
                wallH,
                Math.max(0.005, d - t * 1.1),
                this.baseSubstrateMat,
                -w / 2 + t / 2,
                t + wallH / 2 - t * 0.5,
                0
            )
        );
        baseGroup.add(
            makeBoxPart(
                t,
                wallH,
                Math.max(0.005, d - t * 1.1),
                this.baseSubstrateMat,
                w / 2 - t / 2,
                t + wallH / 2 - t * 0.5,
                0
            )
        );

        this.boxRoot.add(baseGroup);

        // Hinged Lid Pivot at back top edge
        this.lidPivot = new THREE.Group();
        this.lidPivot.position.set(0, h - t / 2, -d / 2);

        const lidCore = makeBoxPart(w, t, d, this.baseSubstrateMat, 0, 0, d / 2);
        this.lidPivot.add(lidCore);

        // Print surface: Outside Lid (top face, +Y normal when closed)
        const outsidePlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.outsideLidMat);
        outsidePlane.rotation.x = -Math.PI / 2;
        outsidePlane.position.set(0, t / 2 + 0.00014, d / 2);
        outsidePlane.castShadow = true;
        outsidePlane.receiveShadow = true;
        outsidePlane.name = 'print_lid_outside';
        this.lidPivot.add(outsidePlane);

        // Print surface: Inside Lid (bottom face, -Y normal when closed -> faces viewer when open)
        const insidePlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.insideLidMat);
        insidePlane.rotation.x = Math.PI / 2;
        insidePlane.position.set(0, -t / 2 - 0.00014, d / 2);
        insidePlane.castShadow = true;
        insidePlane.receiveShadow = true;
        insidePlane.name = 'print_lid_inside';
        this.lidPivot.add(insidePlane);

        // Articulated Magnetic Front Flap Pivot at front edge of lid
        this.flapPivot = new THREE.Group();
        this.flapPivot.position.set(0, 0, d);
        const flapBoard = makeBoxPart(w, t, flapDrop, this.baseSubstrateMat, 0, 0, flapDrop / 2);
        this.flapPivot.add(flapBoard);

        const flapInner = makeBoxPart(
            Math.max(0.005, w - t * 0.4),
            0.0002,
            Math.max(0.005, flapDrop - t * 0.4),
            this.interiorSubstrateMat,
            0,
            t / 2 + 0.0001,
            flapDrop / 2
        );
        this.flapPivot.add(flapInner);

        this.lidPivot.add(this.flapPivot);
        this.boxRoot.add(this.lidPivot);

        this.boxRoot.updateMatrixWorld(true);
        this.boxRoot.traverse((obj: any) => {
            if (
                obj.isMesh &&
                (obj.material === this.baseSubstrateMat || obj.material === this.interiorSubstrateMat)
            ) {
                this.computeMeshCavityAo(obj, product);
            }
        });
    }

    updateLidTextures(highRes = true, scheduleBgHighRes = false): void {
        if (this.disposed) return;
        if (!this.isViewportVisible && !this.isCapturing) {
            this.lidTexturesDirtyWhileHidden = true;
            return;
        }
        this.lidTexturesDirtyWhileHidden = false;
        const product = this.store.product;
        const maxAniso = this.getMaxAnisotropy();
        const profile = this.getQualityProfile();
        const lidWidthPx = this.isCapturing ? 2048 : profile.lidTexWidth;
        const baseRough = getSubstrateRoughness(product);
        const baseEnv = product.isDarkSubstrate ? 0.85 : 0.72;
        const rebuiltZones = new Set<PrintZone>();

        const syncTex = (
            existing: THREE.CanvasTexture | null,
            canvas: HTMLCanvasElement,
            isSRGB: boolean
        ): THREE.CanvasTexture => {
            if (
                existing &&
                existing.image === canvas &&
                existing.userData._w === canvas.width &&
                existing.userData._h === canvas.height
            ) {
                existing.anisotropy = maxAniso;
                existing.generateMipmaps = true;
                existing.needsUpdate = true;
                return existing;
            }
            if (existing) existing.dispose();
            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.generateMipmaps = true;
            tex.anisotropy = maxAniso;
            tex.userData._w = canvas.width;
            tex.userData._h = canvas.height;
            tex.needsUpdate = true;
            return tex;
        };

        const applyZoneMaterial = (
            zoneId: PrintZone,
            mat: THREE.MeshPhysicalMaterial | null,
            overlayMesh: THREE.Mesh | null
        ) => {
            if (!mat) return;
            const zoneState = this.store.data.zones[zoneId];
            const isFoil = zoneState.printMethod === 'foliedruk';
            const isDeboss = zoneState.printMethod === 'diepdruk';
            const isOverlay = Boolean(overlayMesh);

            if (zoneState.enabled && zoneState.artwork) {
                if (overlayMesh) overlayMesh.visible = true;
                const holder = this.zoneTextures[zoneId];
                holder.set = generateLidTextures(this.store, zoneId, holder.set || undefined, {
                    debossBlurPx: this.materialSettings.debossBlurPx,
                    widthPx: lidWidthPx,
                });

                holder.color = syncTex(holder.color, holder.set.colorCanvas, true);
                holder.metal = syncTex(holder.metal, holder.set.metalnessCanvas, false);
                holder.rough = syncTex(holder.rough, holder.set.roughnessCanvas, false);
                holder.mask = syncTex(holder.mask ?? null, holder.set.artworkMaskCanvas, false);

                mat.color.setHex(0xffffff);
                mat.map = holder.color;
                mat.metalnessMap = holder.metal;
                mat.metalness = isFoil ? 1.0 : 0.0;
                mat.roughnessMap = holder.rough;
                mat.roughness = 1.0;
                mat.envMapIntensity = baseEnv;

                if (isOverlay) {
                    if (isDeboss && this.kraftSurface) {
                        const deb = this.kraftSurface.buildDebossOverlay(
                            holder.set.bumpCanvas,
                            this.materialSettings.debossBumpScale,
                            holder.debossNormalCanvas,
                            holder.debossAlphaCanvas,
                            lidWidthPx
                        );
                        holder.debossNormalCanvas = deb.normalCanvas;
                        holder.debossAlphaCanvas = deb.alphaCanvas;
                        holder.debossNormal = syncTex(holder.debossNormal ?? null, deb.normalCanvas, false);
                        holder.debossAlpha = syncTex(holder.debossAlpha ?? null, deb.alphaCanvas, false);
                        mat.normalMap = holder.debossNormal;
                        mat.normalScale.set(1.0, 1.0);
                        mat.alphaMap = holder.debossAlpha;
                        mat.bumpMap = null;
                    } else {
                        // Seamless pixel-aligned kraft fiber bleed-through via TEXCOORD_1 (channel=1)
                        mat.alphaMap = holder.mask;
                        if (this.kraftSurface) {
                            const useBaked =
                                this.textureMode === 'baked' && this.kraftSurface.hasBakedTextures;
                            const designScale = Math.max(
                                0,
                                Math.min(1, this.materialSettings.lidTextureScale)
                            );
                            mat.normalMap =
                                designScale > 0.005
                                    ? useBaked
                                        ? this.kraftSurface.designBakedNormalTex
                                        : this.kraftSurface.designNormalTex
                                    : null;
                            mat.normalScale.set(designScale, designScale);
                        } else {
                            mat.normalMap = null;
                        }
                        mat.bumpMap = null;
                    }
                    mat.transparent = true;
                    mat.depthWrite = false;
                } else {
                    mat.transparent = false;
                    mat.alphaMap = null;
                    mat.bumpMap = holder.bump;
                }
                mat.needsUpdate = true;
            } else {
                if (overlayMesh) {
                    overlayMesh.visible = false;
                } else {
                    mat.map = null;
                    mat.alphaMap = null;
                    mat.metalnessMap = null;
                    mat.roughnessMap = null;
                    mat.metalness = 0.0;
                    mat.roughness = baseRough;
                    mat.color.set(product.surfaceHex);
                    mat.needsUpdate = true;
                }
            }
        };

        applyZoneMaterial('outside_lid', this.outsideLidMat, this.outsideLidOverlayMesh);
        applyZoneMaterial('inside_lid', this.insideLidMat, this.insideLidOverlayMesh);
        this.requestRender(2);
    }

    applyLidProgress(progress: number): void {
        const clamped = Math.max(0, Math.min(1, progress));
        if (this.mixer && this.lidAction && this.currentRigRoot) {
            // Avoid exact 0 so Three.js AnimationMixer.setTime(0) -> update(0) never short-circuits track evaluation
            const maxT = Math.max(1e-4, this.lidDuration - 1e-4);
            const clampedTime = Math.max(1e-5, Math.min(clamped * this.lidDuration, maxT));
            this.lidAction.paused = false;
            this.lidAction.enabled = true;
            this.lidAction.play();
            this.mixer.setTime(clampedTime);
            this.lidAction.paused = true;
            for (const { parent, mesh } of this.syncedChildMeshes) {
                mesh.position.copy(parent.position);
                mesh.quaternion.copy(parent.quaternion);
                mesh.scale.copy(parent.scale);
                mesh.updateMatrix();
                mesh.matrixWorldNeedsUpdate = true;
            }
            this.currentRigRoot.position.y = 0;
            this.currentRigRoot.updateMatrixWorld(true);
            for (const sm of this.skinnedMeshes) {
                sm.skeleton?.update?.();
            }
            // Floor-clamp guard: ONLY needed for 8191 A4 whose deep lid dips below Y=0 mid-unfold
            if (this.store.product.ref === '8191') {
                const animBox = new THREE.Box3().setFromObject(this.currentRigRoot);
                if (isFinite(animBox.min.y) && animBox.min.y < 0) {
                    this.currentRigRoot.position.y = -animBox.min.y;
                    this.currentRigRoot.updateMatrixWorld(true);
                    for (const sm of this.skinnedMeshes) {
                        sm.skeleton?.update?.();
                    }
                }
            }
        } else {
            // Match Houdini animation timing: 0 -> 0.37 opens lid, 0.37 -> 1.0 stays open (no flat unfold)
            const openT = Math.min(1, Math.max(0, clamped / 0.37));
            if (this.lidPivot) {
                this.lidPivot.rotation.x = -THREE.MathUtils.lerp(0, (115 * Math.PI) / 180, openT);
            }
            if (this.flapPivot) {
                this.flapPivot.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, Math.PI * 0.36, openT);
            }
            this.boxRoot.updateMatrixWorld(true);
        }

        const cavityFactor = this.getDynamicCavityFactor(clamped);
        this.applyAoStrengthToMeshes(this.lighting.aoStrength * cavityFactor);
        this.updateContactShadowForProgress(clamped);
        this.markShadowsDirty();
        this.requestRender(2);
    }

    /**
     * Computes bounding-sphere camera distance so the entire box and its studio floor
     * shadow remain cleanly framed inside the viewport at fov=34° regardless of aspect ratio.
     */
    private computeBoundingFrame(marginScale = 1.12): {
        radius: number;
        boxHeight: number;
        center: THREE.Vector3;
        dist: number;
    } {
        this.boxRoot.updateMatrixWorld(true);
        const bbox = new THREE.Box3().setFromObject(this.boxRoot);
        const sphere = new THREE.Sphere();
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();

        bbox.getBoundingSphere(sphere);
        bbox.getSize(size);
        bbox.getCenter(center);

        const product = this.store.product;
        const fallbackRadius =
            Math.hypot(
                product.widthMm * MM_TO_SCENE,
                product.heightMm * MM_TO_SCENE,
                product.depthMm * MM_TO_SCENE
            ) * 0.5;
        const radius = sphere.radius > 0.001 ? sphere.radius : fallbackRadius;
        const boxHeight = Math.max(size.y, product.heightMm * MM_TO_SCENE);

        const vFovRad = THREE.MathUtils.degToRad(this.camera.fov || 34);
        const tanHalfV = Math.tan(vFovRad / 2);
        const tanHalfH = tanHalfV * Math.max(0.55, this.camera.aspect || 1);
        const baseDist = radius * 2.88;
        const fitDist = (radius * marginScale) / Math.min(tanHalfV, tanHalfH);
        const dist = Math.max(baseDist, fitDist);

        return { radius, boxHeight, center, dist };
    }

    private setCameraSpherical(
        targetX: number,
        targetY: number,
        targetZ: number,
        dist: number,
        azimuthDeg: number,
        elevationDeg: number
    ): void {
        const az = THREE.MathUtils.degToRad(azimuthDeg);
        const el = THREE.MathUtils.degToRad(elevationDeg);
        const horiz = dist * Math.cos(el);
        const camX = targetX + horiz * Math.sin(az);
        const camY = targetY + dist * Math.sin(el);
        const camZ = targetZ + horiz * Math.cos(az);

        this.camera.position.set(camX, camY, camZ);
        if (this.controls) {
            this.controls.target.set(targetX, targetY, targetZ);
            this.controls.update();
        } else {
            this.camera.lookAt(targetX, targetY, targetZ);
        }
    }

    resetCamera(): void {
        const { radius, boxHeight, dist } = this.computeBoundingFrame(1.56);
        const depthM = this.store.product.depthMm * MM_TO_SCENE;
        // Leave enough headroom & distance so both Closed and Open Lid (37%) fit fully above the bottom control pill
        const targetY = boxHeight * 0.62 + depthM * 0.14;
        const targetZ = -depthM * 0.1;

        if (this.controls) {
            this.controls.minDistance = Math.max(0.1, radius * 1.1);
            this.controls.maxDistance = Math.max(1.2, radius * 8.5);
        }

        // Crisp 3/4 product-photography hero angle (azimuth ~34°, elevation ~28°)
        this.setCameraSpherical(0, targetY, targetZ, dist, 34, 28);
        this.requestRender(3);
    }

    setCameraPreset(preset: 'reset' | 'top' | 'hero' | 'inside'): void {
        if (preset === 'reset' || preset === 'hero') {
            this.resetCamera();
            return;
        }
        const { boxHeight, dist } = this.computeBoundingFrame(1.32);
        const depthM = this.store.product.depthMm * MM_TO_SCENE;
        if (preset === 'top') {
            this.setCameraSpherical(0, boxHeight * 0.55, 0, dist * 0.96, 0, 84);
            this.requestRender(3);
            return;
        }
        // 'inside' — frame the open inside lid clearly
        const targetY = boxHeight * 0.85 + depthM * 0.24;
        const targetZ = -depthM * 0.22;
        this.setCameraSpherical(0, targetY, targetZ, dist * 1.05, 14, 34);
        this.requestRender(3);
    }

    frameForProgress(progress: number): void {
        if (progress < 0.15) {
            const { radius, boxHeight, dist } = this.computeBoundingFrame(1.12);
            const targetY = boxHeight * 0.52;

            if (this.controls) {
                this.controls.minDistance = Math.max(0.1, radius * 1.1);
                this.controls.maxDistance = Math.max(1.2, radius * 8.5);
            }

            // Crisp 3/4 product-photography hero angle (azimuth ~34°, elevation ~30°)
            this.setCameraSpherical(0, targetY, 0, dist, 34, 30);
            return;
        }
        if (progress <= 0.55) {
            this.focusInsideLid();
            return;
        }
        this.focusFlatSheet();
    }

    focusInsideLid(): void {
        const { radius, dist } = this.computeBoundingFrame(1.18);
        const boxHeight = this.store.product.heightMm * MM_TO_SCENE;
        const depthM = this.store.product.depthMm * MM_TO_SCENE;
        // Center directly on the open inside lid surface (tilted back ~120° at -Z hinge)
        const targetY = boxHeight + depthM * 0.36;
        const targetZ = -depthM * 0.38;

        if (this.controls) {
            this.controls.minDistance = Math.max(0.1, radius * 1.1);
            this.controls.maxDistance = Math.max(1.2, radius * 8.5);
        }

        this.setCameraSpherical(0, targetY, targetZ, dist * 1.04, 16, 18);
    }

    focusFlatSheet(): void {
        const { radius, center, dist } = this.computeBoundingFrame(1.16);
        const depthM = this.store.product.depthMm * MM_TO_SCENE;
        const targetY = 0.02;
        const targetZ = Math.abs(center.z) > 0.001 ? center.z : -depthM * 0.18;

        if (this.controls) {
            this.controls.minDistance = Math.max(0.1, radius * 0.9);
            this.controls.maxDistance = Math.max(1.4, radius * 8.5);
        }

        // Elevated wide view framing the full unfolded flat dieline sheet cleanly
        this.setCameraSpherical(center.x, targetY, targetZ, dist * 1.04, 18, 58);
    }

    async captureExportSnapshots(): Promise<{ outsidePng: string; insidePng: string | null }> {
        if (!this.renderer || this.disposed) {
            return { outsidePng: '', insidePng: null };
        }

        const savedCamPos = {
            x: this.camera.position.x,
            y: this.camera.position.y,
            z: this.camera.position.z,
        };
        const savedTarget = this.controls
            ? {
                  x: this.controls.target.x,
                  y: this.controls.target.y,
                  z: this.controls.target.z,
              }
            : null;
        const savedDamping = this.controls ? this.controls.enableDamping : false;
        const savedLidProgress = this.store.data.lidOpenProgress;

        const renderFrame = async () => {
            if (this.postProcessing && this.isAnyFxEnabled()) {
                try {
                    await this.postProcessing.renderAsync();
                    return;
                } catch (err) {
                    console.warn('[Packaging 3D] Snapshot PostProcessing fallback:', err);
                    this.disposePostProcessing();
                }
            }
            if (typeof this.renderer.renderAsync === 'function') {
                await this.renderer.renderAsync(this.scene, this.camera);
            } else {
                this.renderer.render(this.scene, this.camera);
            }
        };

        const renderAndCapture = async (): Promise<string> => {
            if (this.disposed || !this.renderer) return '';
            this.camera.updateProjectionMatrix();
            if (this.controls) this.controls.update();
            this.markShadowsDirty();

            if (!this.renderer?.isWebGPURenderer) {
                // Synchronous render + immediate readback works reliably with preserveDrawingBuffer: false
                if (this.webglComposer && this.fx.gtaoEnabled && this.lighting.aoStrength > 0.005) {
                    this.webglComposer.render();
                } else {
                    this.renderer.render(this.scene, this.camera);
                }
                try {
                    return (this.renderer.domElement as HTMLCanvasElement).toDataURL('image/png');
                } catch {
                    return '';
                }
            }

            await renderFrame();

            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            if (this.disposed || !this.renderer) return '';

            this.markShadowsDirty();
            await renderFrame();

            try {
                return (this.renderer.domElement as HTMLCanvasElement).toDataURL('image/png');
            } catch {
                return '';
            }
        };

        this.isCapturing = true;
        if (this.lidTexturesDirtyWhileHidden) {
            this.updateLidTextures(true, false);
        }
        if (this.controls) this.controls.enableDamping = false;

        try {
            // 1. Outside 3D Closed Hero Snapshot
            this.applyLidProgress(0);
            const outFrame = this.computeBoundingFrame(1.16);
            this.setCameraSpherical(0, outFrame.boxHeight * 0.52, 0, outFrame.dist, 34, 30);
            const outsidePng = await renderAndCapture();

            // 2. Inside 3D Open-Lid Snapshot (0.37 Open Lid pose looking cleanly into inside lid)
            this.applyLidProgress(0.37);
            const inFrame = this.computeBoundingFrame(1.2);
            this.setCameraSpherical(
                inFrame.center.x,
                inFrame.center.y * 0.95,
                inFrame.center.z,
                inFrame.dist,
                16,
                20
            );
            const insidePng = await renderAndCapture();

            return { outsidePng, insidePng };
        } finally {
            this.applyLidProgress(savedLidProgress);
            this.camera.position.set(savedCamPos.x, savedCamPos.y, savedCamPos.z);
            if (this.controls && savedTarget) {
                this.controls.target.set(savedTarget.x, savedTarget.y, savedTarget.z);
                this.controls.enableDamping = savedDamping;
                this.controls.update();
            }
            this.isCapturing = false;
            this.markShadowsDirty();
            if (this.renderer && !this.disposed) {
                if (this.postProcessing && this.isAnyFxEnabled()) {
                    this.postProcessing.render();
                } else if (this.webglComposer && this.fx.gtaoEnabled && this.lighting.aoStrength > 0.005) {
                    this.webglComposer.render();
                } else {
                    this.renderer.render(this.scene, this.camera);
                }
            }
        }
    }

    private loopTick = (now: number): void => {
        this.rafId = 0;
        if (this.disposed || !this.isViewportVisible || document.hidden) return;
        if (this.isCapturing) {
            this.scheduleNextTick();
            return;
        }

        const controlsMoved = this.controls ? Boolean(this.controls.update()) : false;
        const shouldRender = controlsMoved || this.needsRender || this.renderGraceFrames > 0;
        if (!shouldRender) {
            if (!this.isIdleRendered) {
                this.isIdleRendered = true;
                this.perfFrames = 0;
                this.perfFrameMsSum = 0;
                this.perfLastReportTs = now;
                this.renderPerfHud(0, 0, true);
            }
            // True idle sleep: do not reschedule rAF until next requestRender()
            return;
        }
        this.needsRender = false;
        if (this.renderGraceFrames > 0) this.renderGraceFrames--;

        const tStart = performance.now();
        if (this.postProcessing && this.isAnyFxEnabled()) {
            try {
                this.postProcessing.render();
            } catch (err) {
                console.warn('[Packaging 3D] Runtime PostProcessing fallback:', err);
                this.disposePostProcessing();
                this.status.postProcessingActive = false;
                this.onStatusChange({ ...this.status });
                if (this.renderer) this.renderer.render(this.scene, this.camera);
            }
        } else if (this.webglComposer && this.fx.gtaoEnabled && this.lighting.aoStrength > 0.005) {
            try {
                this.webglComposer.render();
            } catch (err) {
                console.warn('[Packaging 3D] WebGL2 GTAO render fallback:', err);
                this.disposePostProcessing();
                if (this.renderer) this.renderer.render(this.scene, this.camera);
            }
        } else if (this.renderer) {
            this.renderer.render(this.scene, this.camera);
        }
        const frameMs = performance.now() - tStart;
        this.perfFrames++;
        this.perfFrameMsSum += frameMs;
        const elapsed = now - this.perfLastReportTs;
        if (elapsed >= 350) {
            const fps = (this.perfFrames * 1000) / elapsed;
            const avgMs = this.perfFrameMsSum / Math.max(1, this.perfFrames);
            this.renderPerfHud(fps, avgMs, false);

            // Dynamic auto-downgrade if hardware stays slow (< ~24fps) under Auto quality
            if (
                this.qualityPreference === 'auto' &&
                this.activeQualityTier !== 'low' &&
                this.initCompletedTs > 0 &&
                now - this.initCompletedTs > 2000 &&
                this.perfFrames >= 4
            ) {
                if (avgMs > 42) {
                    this.consecutiveSlowWindows++;
                    if (this.consecutiveSlowWindows >= 3) {
                        const nextTier: QualityTier =
                            this.activeQualityTier === 'high' ? 'balanced' : 'low';
                        void this.applyQualityTier(nextTier, true);
                    }
                } else {
                    this.consecutiveSlowWindows = 0;
                }
            }

            this.perfFrames = 0;
            this.perfFrameMsSum = 0;
            this.perfLastReportTs = now;
        }

        // Keep ticking while damping or grace frames remain; next idle frame will sleep
        this.scheduleNextTick();
    };

    private scheduleNextTick(): void {
        if (this.disposed || this.rafId !== 0 || !this.isViewportVisible || document.hidden) return;
        this.rafId = requestAnimationFrame(this.loopTick);
    }

    private startLoop(): void {
        this.perfLastReportTs = performance.now();
        this.scheduleNextTick();
    }

    dispose(): void {
        this.disposed = true;
        this.cancelPendingMaterialWork();
        if (this.interactionSettleTimer !== null) {
            window.clearTimeout(this.interactionSettleTimer);
            this.interactionSettleTimer = null;
        }
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        if (this.resizeObserver) this.resizeObserver.disconnect();
        if (this.controls) this.controls.dispose();
        this.disposePostProcessing();
        for (const zoneId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
            const h = this.zoneTextures[zoneId];
            if (h.color) h.color.dispose();
            if (h.metal) h.metal.dispose();
            if (h.rough) h.rough.dispose();
            if (h.bump) h.bump.dispose();
        }
        if (this.paperBumpTex) this.paperBumpTex.dispose();
        if (this.kraftSurface) this.kraftSurface.dispose();
        if (this.lidBevelNormalTex) this.lidBevelNormalTex.dispose();
        if (this.bodyBevelNormalTex) this.bodyBevelNormalTex.dispose();
        if (this.envTexture?.dispose) this.envTexture.dispose();
        if (this.renderer) {
            try {
                this.renderer.dispose();
            } catch {
                // ignore
            }
        }
    }
}
