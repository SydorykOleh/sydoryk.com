import * as THREE from 'three/webgpu';
import {
    clamp,
    float,
    mix,
    mrt,
    normalView,
    output,
    pass,
    uniform,
    vec2,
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
import { generateLidTextures, type LidTextureSet } from './canvas2d';
import type { ConfiguratorStore } from './state';
import type { MagneticBoxProduct, PrintZone } from './catalog';

const MM_TO_SCENE = 0.001; // True meter scale: 180 mm = 0.18 m (matches Houdini GLBs)
const STUDIO_BG_HEX = '#d4d6d9';

export interface ViewportStatus {
    backend: 'WebGPU' | 'WebGL2' | 'Initializing';
    rigMode: 'placeholder' | 'glb';
    rigLabel: string;
    postProcessingActive?: boolean;
}

export interface PostProcessingSettings {
    gtaoEnabled: boolean;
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
    smaaEnabled: true,
    bloomEnabled: true,
    bloomStrength: 0.12,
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
            fillAmbient: 0.46,
            envIntensity: 0.56,
            rimIntensity: 0.54,
            exposure: 1.03,
            shadowSoftness: 2.2,
            shadowOpacity: 0.3,
            aoStrength: 1.0,
            backdropHex: '#d4d6d9',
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
}

function createEmptyTextureHolder(): ZoneTextureHolder {
    return { set: null, color: null, metal: null, rough: null, bump: null };
}

/**
 * Custom procedural studio softbox rig for PMREM environment reflections.
 * Gives metallic Foliedruk authentic catchlights and crisp plane separation on matte Kraft.
 */
function createStudioEnvironmentScene(): THREE.Scene {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#6c7480');

    // Balanced studio overhead diffuser panel (0.45–0.75 range prevents White Kraft blowout)
    const topPanel = new THREE.Mesh(
        new THREE.BoxGeometry(8, 0.2, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.61, 0.60) })
    );
    topPanel.position.set(0, 5.4, 0.2);
    envScene.add(topPanel);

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

    return envScene;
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
    private lidBevelNormalTex: THREE.CanvasTexture | null = null;
    private bodyBevelNormalTex: THREE.CanvasTexture | null = null;
    private lastBevelKey = '';

    private hemiLight: THREE.HemisphereLight | null = null;
    private keyLight: THREE.DirectionalLight | null = null;
    private fillLight: THREE.DirectionalLight | null = null;
    private rimLight: THREE.DirectionalLight | null = null;
    private floorMat: THREE.MeshBasicMaterial | null = null;
    private contactShadowMat: THREE.MeshBasicMaterial | null = null;
    private shadowPlaneMat: THREE.ShadowMaterial | null = null;

    private lighting: LightingSettings = {
        preset: 'ecommerce',
        ...LIGHTING_PRESETS.ecommerce.defaults,
    };

    private fx: PostProcessingSettings = { ...DEFAULT_POST_PROCESSING_SETTINGS };
    private postProcessing: THREE.PostProcessing | null = null;
    private scenePass: any = null;
    private aoPass: any = null;
    private bloomPass: any = null;
    private uGtaoMix = uniform(0.72);
    private uGrainStrength = uniform(0.0);
    private uCaStrength = uniform(0.0);

    private boxRoot: THREE.Group = new THREE.Group();
    private currentRigRoot: THREE.Group | null = null;
    private skinnedMeshes: any[] = [];
    private syncedChildMeshes: Array<{ parent: THREE.Object3D; mesh: THREE.Mesh }> = [];
    private aoMeshes: any[] = [];
    private lidPivot: THREE.Group | null = null;
    private flapPivot: THREE.Group | null = null;
    private outsideLidMat: THREE.MeshPhysicalMaterial | null = null;
    private insideLidMat: THREE.MeshPhysicalMaterial | null = null;
    private baseSubstrateMat: THREE.MeshPhysicalMaterial | null = null;
    private interiorSubstrateMat: THREE.MeshPhysicalMaterial | null = null;
    private contactShadowMesh: THREE.Mesh | null = null;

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
        this.camera = new THREE.PerspectiveCamera(34, w / h, 0.005, 25);
        this.camera.position.set(0.24, 0.22, 0.36);

        this.setupLightsAndFloor();
        this.applyLightingToScene();
        this.scene.add(this.boxRoot);
    }

    private getMaxAnisotropy(): number {
        const cap =
            this.renderer?.capabilities?.getMaxAnisotropy?.() ??
            this.renderer?.backend?.getMaxAnisotropy?.() ??
            16;
        return Math.max(1, Math.min(16, Number(cap) || 16));
    }

    private setupLightsAndFloor(): void {
        // Sculptural studio hemisphere fill
        this.hemiLight = new THREE.HemisphereLight(0xfafcff, 0xdbe3ee, 0.46);
        this.scene.add(this.hemiLight);

        // Warm-neutral front-left key light casting crisp 2048x2048 PCFSoftShadowMap shadows
        this.keyLight = new THREE.DirectionalLight(0xfffaf2, 1.56);
        this.keyLight.position.set(-0.9, 1.48, 1.0);
        this.keyLight.castShadow = true;
        this.keyLight.shadow.mapSize.width = 2048;
        this.keyLight.shadow.mapSize.height = 2048;
        this.keyLight.shadow.camera.near = 0.4;
        this.keyLight.shadow.camera.far = 3.2;
        this.keyLight.shadow.camera.left = -0.38;
        this.keyLight.shadow.camera.right = 0.38;
        this.keyLight.shadow.camera.top = 0.38;
        this.keyLight.shadow.camera.bottom = -0.38;
        this.keyLight.shadow.bias = -0.00008;
        this.keyLight.shadow.normalBias = 0.0008;
        this.keyLight.shadow.radius = 2.2;
        this.scene.add(this.keyLight);

        // Subtle right-front fill light (preserves shadow-side sculpting while keeping white kraft crisp)
        this.fillLight = new THREE.DirectionalLight(0xedf4ff, 0.46);
        this.fillLight.position.set(1.1, 0.9, 1.05);
        this.scene.add(this.fillLight);

        // Crisp back-left rim light for box edge separation & Foliedruk bevels
        this.rimLight = new THREE.DirectionalLight(0xf0f6ff, 0.88);
        this.rimLight.position.set(-0.95, 1.25, -1.25);
        this.scene.add(this.rimLight);

        // 1. Radial studio cyclorama floor disc
        const floorGeo = new THREE.CircleGeometry(2.6, 64);
        this.floorMat = new THREE.MeshBasicMaterial({
            map: createCycloramaFloorTexture(),
            transparent: true,
            depthWrite: false,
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
            opacity: 0.34,
        });
        this.contactShadowMesh = new THREE.Mesh(contactGeo, this.contactShadowMat);
        this.contactShadowMesh.rotation.x = -Math.PI / 2;
        this.contactShadowMesh.position.y = -0.0004;
        this.scene.add(this.contactShadowMesh);

        // 3. Dedicated ShadowMaterial plane receiving real PCFSoftShadowMap cast shadows
        const shadowPlaneGeo = new THREE.PlaneGeometry(2.2, 2.2);
        this.shadowPlaneMat = new THREE.ShadowMaterial({
            opacity: 0.28,
            depthWrite: false,
            transparent: true,
        });
        const shadowPlane = new THREE.Mesh(shadowPlaneGeo, this.shadowPlaneMat);
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.y = -0.0002;
        shadowPlane.receiveShadow = true;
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
        this.applyLightingToScene();
        if (partial.aoStrength !== undefined || partial.shadowOpacity !== undefined) {
            this.applyAoStrengthToMeshes();
        }
        return this.getLightingSettings();
    }

    private applyLightingToScene(): void {
        const spec = LIGHTING_PRESETS[this.lighting.preset] || LIGHTING_PRESETS.ecommerce;
        const l = this.lighting;

        const bgHex = l.backdropHex || spec.bgHex;
        if (this.scene.background && typeof this.scene.background.set === 'function') {
            this.scene.background.set(bgHex);
        } else {
            this.scene.background = new THREE.Color(bgHex);
        }

        if (this.floorMat) {
            if (bgHex.toLowerCase() === spec.bgHex.toLowerCase()) {
                this.floorMat.color.set(spec.floorTintHex);
            } else {
                this.floorMat.color.copy(computeFloorTintFromBackdrop(bgHex));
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
            this.fillLight.intensity = Math.max(0.04, l.fillAmbient * 0.86);
        }

        if (this.rimLight) {
            this.rimLight.color.set(spec.rimHex);
            this.rimLight.intensity = l.rimIntensity;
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
        this.applyEdgeBevelToMaterials();
        this.updateContactShadowForProgress(this.store.data.lidOpenProgress);
        this.applyAoStrengthToMeshes();
        this.syncPostProcessingUniforms();
    }

    private applyEdgeBevelToMaterials(): void {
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

        const applyLid = (mat: THREE.MeshPhysicalMaterial | null) => {
            if (!mat) return;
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

        applyLid(this.outsideLidMat);
        applyLid(this.insideLidMat);
        applyBody(this.baseSubstrateMat);
        applyBody(this.interiorSubstrateMat);
    }

    isPostProcessingActive(): boolean {
        return this.postProcessing !== null;
    }

    getPostProcessingSettings(): PostProcessingSettings {
        return { ...this.fx };
    }

    updatePostProcessing(partial: Partial<PostProcessingSettings>): PostProcessingSettings {
        const prev = this.fx;
        const needsRebuild =
            (partial.gtaoEnabled !== undefined && partial.gtaoEnabled !== prev.gtaoEnabled) ||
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
        } else {
            this.syncPostProcessingUniforms();
        }
        return this.getPostProcessingSettings();
    }

    resetPostProcessing(): PostProcessingSettings {
        return this.updatePostProcessing({ ...DEFAULT_POST_PROCESSING_SETTINGS });
    }

    private syncPostProcessingUniforms(): void {
        this.uGtaoMix.value = this.fx.gtaoEnabled
            ? Math.max(0, Math.min(1, this.lighting.aoStrength * 0.72))
            : 0;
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

    private initPostProcessing(): void {
        if (!this.renderer?.backend?.isWebGPUBackend) {
            this.postProcessing = null;
            return;
        }
        try {
            this.postProcessing = new THREE.PostProcessing(this.renderer);
            this.rebuildPostProcessingPipeline();
        } catch (err) {
            console.warn('[Paco 3D] WebGPU PostProcessing unavailable, falling back:', err);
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
                        normal: normalView,
                    })
                );
            }
            this.scenePass = scenePass;

            const scenePassColor = scenePass.getTextureNode('output');
            let currentNode: any = scenePassColor;

            if (this.fx.gtaoEnabled) {
                const scenePassNormal = scenePass.getTextureNode('normal');
                const scenePassDepth = scenePass.getTextureNode('depth');
                const aoPass = ao(scenePassDepth, scenePassNormal, this.camera);
                aoPass.radius.value = 0.055;
                aoPass.thickness.value = 0.65;
                aoPass.distanceExponent.value = 1.25;
                aoPass.scale.value = 1.0;
                aoPass.samples.value = 16;
                this.aoPass = aoPass;

                const denoisePass = denoise(
                    aoPass.getTextureNode(),
                    scenePassDepth,
                    scenePassNormal,
                    this.camera
                );
                denoisePass.radius.value = 4;

                const aoFactor = mix(float(1.0), clamp(denoisePass.r, 0.0, 1.0), this.uGtaoMix);
                currentNode = vec4(scenePassColor.rgb.mul(aoFactor), scenePassColor.a);
            }

            if (this.fx.bloomEnabled) {
                const bloomPass = bloom(
                    currentNode,
                    this.fx.bloomStrength,
                    0.32,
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
            console.warn('[Paco 3D] Failed to build WebGPU PostProcessing pipeline:', err);
            this.disposePostProcessing();
        }
    }

    private disposePostProcessing(): void {
        try {
            if (this.aoPass?.dispose) this.aoPass.dispose();
            if (this.bloomPass?.dispose) this.bloomPass.dispose();
            if (this.scenePass?.dispose) this.scenePass.dispose();
            if (this.postProcessing?.dispose) this.postProcessing.dispose();
        } catch {
            // ignore
        }
        this.aoPass = null;
        this.bloomPass = null;
        this.scenePass = null;
        this.postProcessing = null;
    }

    async init(): Promise<void> {
        let activeBackend: 'WebGPU' | 'WebGL2' = 'WebGL2';
        let usedStandardWebGLFallback = false;

        // Use battle-tested WebGLRenderer directly (avoids Three.js r182 WebGPURenderer
        // stale modelWorldMatrix caching on animated multi-primitive lid meshes).
        const THREE_GL = await import('three');
        if (this.disposed) return;
        this.renderer = new THREE_GL.WebGLRenderer({
            antialias: true,
            alpha: false,
            preserveDrawingBuffer: true,
        });
        activeBackend = 'WebGL2';
        usedStandardWebGLFallback = true;

        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(w, h);
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.toneMappingExposure = this.lighting.exposure;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        if (this.renderer.shadowMap) {
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }

        this.paperBumpTex = createPaperGrainBumpTexture(this.getMaxAnisotropy());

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
            console.warn('[Paco 3D] Studio PMREM skipped:', envErr);
        }

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.07;
        this.controls.enablePan = true;
        this.controls.screenSpacePanning = false; // Horizontal X/Z plane panning only (no vertical drift)
        this.controls.minDistance = 0.14;
        this.controls.maxDistance = 1.8;
        this.controls.maxPolarAngle = Math.PI * 0.49;

        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.container);

        this.initPostProcessing();

        this.status.backend = activeBackend;
        this.status.postProcessingActive = this.postProcessing !== null;
        this.onStatusChange({ ...this.status });

        await this.loadProductRig(this.store.product);
        this.updateLidTextures();
        this.applyLidProgress(this.store.data.lidOpenProgress);
        this.resetCamera();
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
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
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
        const meshName = String(mesh.name || '').toLowerCase();
        const isFoldPart = meshName.includes('subflap') || meshName.includes('hinge');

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
            const creaseOcc = isFoldPart ? 0.06 + 0.12 * (1 - Math.abs(wny)) : 0;
            const groundOcc =
                wy < 0.014
                    ? (1.0 - Math.max(0, wy) / 0.014) * (wny < 0.2 ? 0.13 : 0.04)
                    : 0;
            const overhangOcc = wny < -0.25 && wy > t * 1.4 ? (-wny - 0.25) * 0.12 : 0;

            const occ = Math.max(0, Math.min(0.52, interiorOcc + creaseOcc + groundOcc + overhangOcc));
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

        this.onStatusChange({ ...this.status });
        this.applyLightingToScene();
        this.updateLidTextures();
        this.applyLidProgress(this.store.data.lidOpenProgress);
        this.resetCamera();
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

            root.traverse((obj: any) => {
                if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                    if (obj.isSkinnedMesh) {
                        this.skinnedMeshes.push(obj);
                    }
                    const matName = (obj.material?.name || obj.name || '').toLowerCase();
                    if (matName.includes('print_lid_outside')) {
                        this.outsideLidMat = new THREE.MeshPhysicalMaterial({
                            color: new THREE.Color(product.surfaceHex),
                            roughness: baseRough,
                            metalness: 0.0,
                            bumpMap: this.paperBumpTex,
                            bumpScale: 0.00035,
                            envMapIntensity: baseEnv,
                        });
                        obj.material = this.outsideLidMat;
                    } else if (matName.includes('print_lid_inside')) {
                        this.insideLidMat = new THREE.MeshPhysicalMaterial({
                            color: new THREE.Color(product.surfaceHex),
                            roughness: baseRough,
                            metalness: 0.0,
                            bumpMap: this.paperBumpTex,
                            bumpScale: 0.00035,
                            envMapIntensity: baseEnv,
                        });
                        obj.material = this.insideLidMat;
                    } else {
                        if (!this.baseSubstrateMat) {
                            this.baseSubstrateMat = new THREE.MeshPhysicalMaterial({
                                color: new THREE.Color(product.surfaceHex),
                                roughness: baseRough,
                                metalness: 0.0,
                                bumpMap: this.paperBumpTex,
                                bumpScale: 0.00035,
                                envMapIntensity: baseEnv,
                                vertexColors: true,
                            });
                        }
                        this.computeMeshCavityAo(obj, product);
                        obj.material = this.baseSubstrateMat;
                    }
                }
            });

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

        this.baseSubstrateMat = new THREE.MeshPhysicalMaterial({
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
        });

        this.outsideLidMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(product.surfaceHex),
            roughness: baseRough,
            metalness: 0.0,
            bumpMap: this.paperBumpTex,
            bumpScale: 0.00035,
            envMapIntensity: baseEnv,
        });

        this.insideLidMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(product.surfaceHex),
            roughness: baseRough,
            metalness: 0.0,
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

    updateLidTextures(): void {
        if (this.disposed) return;
        const product = this.store.product;
        const maxAniso = this.getMaxAnisotropy();
        const baseRough = getSubstrateRoughness(product);
        const baseEnv = product.isDarkSubstrate ? 0.85 : 0.72;

        const syncTex = (
            existing: THREE.CanvasTexture | null,
            canvas: HTMLCanvasElement,
            isSRGB: boolean
        ): THREE.CanvasTexture => {
            if (existing && existing.image === canvas) {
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
            tex.needsUpdate = true;
            return tex;
        };

        const applyZoneMaterial = (zoneId: PrintZone, mat: THREE.MeshPhysicalMaterial | null) => {
            if (!mat) return;
            const zoneState = this.store.data.zones[zoneId];
            const isFoil = zoneState.printMethod === 'foliedruk';
            const isDeboss = zoneState.printMethod === 'diepdruk';
            const substrateHex = product.surfaceHex;

            if (zoneState.enabled && zoneState.artwork) {
                const holder = this.zoneTextures[zoneId];
                holder.set = generateLidTextures(this.store, zoneId, holder.set || undefined);
                holder.color = syncTex(holder.color, holder.set.colorCanvas, true);
                holder.metal = syncTex(holder.metal, holder.set.metalnessCanvas, false);
                holder.rough = syncTex(holder.rough, holder.set.roughnessCanvas, false);
                holder.bump = syncTex(holder.bump, holder.set.bumpCanvas, false);

                mat.color.setHex(0xffffff);
                mat.map = holder.color;
                mat.metalnessMap = holder.metal;
                mat.metalness = isFoil ? 1.0 : 0.0;
                mat.roughnessMap = holder.rough;
                mat.roughness = 1.0;
                mat.bumpMap = holder.bump;
                mat.bumpScale = isDeboss ? 0.0036 : isFoil ? 0.0012 : 0.0008;
                mat.envMapIntensity = baseEnv;
                mat.needsUpdate = true;
            } else {
                mat.map = null;
                mat.metalnessMap = null;
                mat.roughnessMap = null;
                mat.bumpMap = this.paperBumpTex;
                mat.bumpScale = 0.00035;
                mat.metalness = 0.0;
                mat.roughness = baseRough;
                mat.envMapIntensity = baseEnv;
                mat.color.set(substrateHex);
                mat.needsUpdate = true;
            }
        };

        applyZoneMaterial('outside_lid', this.outsideLidMat);
        applyZoneMaterial('inside_lid', this.insideLidMat);
        this.applyEdgeBevelToMaterials();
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
            this.currentRigRoot.updateMatrixWorld(true);
            for (const sm of this.skinnedMeshes) {
                sm.skeleton?.update?.();
            }
        } else {
            if (this.lidPivot) {
                this.lidPivot.rotation.x = -THREE.MathUtils.lerp(0, (115 * Math.PI) / 180, clamped);
            }
            if (this.flapPivot) {
                this.flapPivot.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, Math.PI * 0.36, clamped);
            }
            this.boxRoot.updateMatrixWorld(true);
        }

        const cavityFactor = this.getDynamicCavityFactor(clamped);
        this.applyAoStrengthToMeshes(this.lighting.aoStrength * cavityFactor);
        this.updateContactShadowForProgress(clamped);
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
        const { radius, boxHeight, dist } = this.computeBoundingFrame(1.12);
        const targetY = boxHeight * 0.52;

        if (this.controls) {
            this.controls.minDistance = Math.max(0.1, radius * 1.1);
            this.controls.maxDistance = Math.max(1.2, radius * 8.5);
        }

        // Crisp 3/4 product-photography hero angle (azimuth ~34°, elevation ~30°)
        this.setCameraSpherical(0, targetY, 0, dist, 34, 30);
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
                    console.warn('[Paco 3D] Snapshot PostProcessing fallback:', err);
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

            await renderFrame();

            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            if (this.disposed || !this.renderer) return '';

            await renderFrame();

            try {
                return (this.renderer.domElement as HTMLCanvasElement).toDataURL('image/png');
            } catch {
                return '';
            }
        };

        this.isCapturing = true;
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
            if (this.renderer && !this.disposed) {
                if (this.postProcessing && this.isAnyFxEnabled()) {
                    this.postProcessing.render();
                } else {
                    this.renderer.render(this.scene, this.camera);
                }
            }
        }
    }

    private startLoop(): void {
        const tick = () => {
            if (this.disposed) return;
            this.rafId = requestAnimationFrame(tick);
            if (this.isCapturing) return;
            if (this.controls) this.controls.update();
            if (this.postProcessing && this.isAnyFxEnabled()) {
                try {
                    this.postProcessing.render();
                    return;
                } catch (err) {
                    console.warn('[Paco 3D] Runtime PostProcessing fallback:', err);
                    this.disposePostProcessing();
                    this.status.postProcessingActive = false;
                    this.onStatusChange({ ...this.status });
                }
            }
            if (this.renderer) {
                this.renderer.render(this.scene, this.camera);
            }
        };
        this.rafId = requestAnimationFrame(tick);
    }

    dispose(): void {
        this.disposed = true;
        if (this.rafId) cancelAnimationFrame(this.rafId);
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
