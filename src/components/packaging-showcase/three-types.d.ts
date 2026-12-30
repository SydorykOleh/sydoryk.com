declare module 'three/webgpu' {
    export class WebGPURenderer {
        backend: { isWebGPUBackend?: boolean; isWebGLBackend?: boolean } | null;
        shadowMap: { enabled: boolean; type: unknown };
        toneMapping: number;
        toneMappingExposure: number;
        outputColorSpace: string;
        domElement: HTMLCanvasElement;
        constructor(parameters?: Record<string, unknown>);
        init(): Promise<void>;
        setPixelRatio(value: number): void;
        setSize(width: number, height: number, updateStyle?: boolean): void;
        render(scene: unknown, camera: unknown): void;
        renderAsync?(scene: unknown, camera: unknown): Promise<void>;
        dispose(): void;
    }

    export class PMREMGenerator {
        constructor(renderer: unknown);
        fromScene(scene: unknown, sigma?: number, near?: number, far?: number): { texture: any; dispose(): void };
        dispose(): void;
    }

    export class Scene {
        background: any;
        environment: any;
        fog: any;
        add(...objects: any[]): this;
    }

    export class Fog {
        constructor(color: unknown, near?: number, far?: number);
    }

    export class Object3D {
        position: { set(x: number, y: number, z: number): void; copy(v: any): any; x: number; y: number; z: number };
        rotation: { x: number; y: number; z: number; set?(x: number, y: number, z: number): void };
        quaternion: { copy(q: any): any; set(x: number, y: number, z: number, w: number): any };
        scale: { set(x: number, y: number, z: number): void; copy(v: any): any; multiplyScalar(s: number): void };
        name: string;
        visible: boolean;
        renderOrder: number;
        userData: Record<string, any>;
        parent: Object3D | null;
        children: Object3D[];
        matrixWorldNeedsUpdate: boolean;
        add(...objects: any[]): this;
        remove(object: any): this;
        traverse(callback: (object: any) => any): void;
        lookAt(x: number | Vector3, y?: number, z?: number): void;
        updateMatrix(): void;
        updateMatrixWorld(force?: boolean): void;
    }

    export class Group extends Object3D {}

    export class PerspectiveCamera {
        fov: number;
        aspect: number;
        position: { set(x: number, y: number, z: number): void; x: number; y: number; z: number };
        constructor(fov?: number, aspect?: number, near?: number, far?: number);
        updateProjectionMatrix(): void;
        lookAt(x: number, y: number, z: number): void;
    }

    export class Mesh extends Object3D {
        castShadow: boolean;
        receiveShadow: boolean;
        material: any;
        constructor(geometry?: any, material?: any);
    }

    export class BoxGeometry {
        constructor(width?: number, height?: number, depth?: number);
    }

    export class PlaneGeometry {
        constructor(width?: number, height?: number);
    }

    export class CircleGeometry {
        constructor(radius?: number, segments?: number);
    }

    export class MeshBasicMaterial {
        color: Color;
        opacity: number;
        transparent: boolean;
        toneMapped: boolean;
        map: any;
        needsUpdate: boolean;
        constructor(parameters?: Record<string, unknown>);
    }

    export class ShadowMaterial {
        opacity: number;
        onBeforeCompile?: (shader: any, renderer: any) => void;
        constructor(parameters?: Record<string, unknown>);
    }

    export interface MeshPhysicalMaterialParameters {
        [key: string]: any;
    }

    export class MeshPhysicalMaterial {
        color: { set(v: unknown): void; setHex(hex: number): void };
        map: any;
        alphaMap: any;
        metalnessMap: any;
        metalness: number;
        roughnessMap: any;
        roughness: number;
        bumpMap: any;
        bumpScale: number;
        normalMap: any;
        normalScale: { set(x: number, y: number): void; x: number; y: number };
        envMapIntensity: number;
        sheen: number;
        sheenRoughness: number;
        sheenColor: Color;
        transparent: boolean;
        depthWrite: boolean;
        vertexColors: boolean;
        needsUpdate: boolean;
        customProgramCacheKey?: () => string;
        onBeforeCompile?: (shader: any, renderer: any) => void;
        constructor(parameters?: Record<string, unknown>);
    }

    export class MeshPhysicalNodeMaterial extends MeshPhysicalMaterial {
        colorNode: any;
        normalNode: any;
        roughnessNode: any;
        emissiveNode: any;
    }

    export class BufferAttribute {
        array: Float32Array;
        count: number;
        itemSize: number;
        needsUpdate: boolean;
        constructor(array: Float32Array, itemSize: number, normalized?: boolean);
        getX(index: number): number;
        getY(index: number): number;
        getZ(index: number): number;
        setXYZ(index: number, x: number, y: number, z: number): this;
    }

    export class CanvasTexture {
        image: any;
        colorSpace: string;
        anisotropy: number;
        generateMipmaps: boolean;
        wrapS: number;
        wrapT: number;
        repeat: { set(x: number, y: number): void };
        userData: Record<string, any>;
        needsUpdate: boolean;
        constructor(canvas: HTMLCanvasElement);
        dispose(): void;
    }

    export class AmbientLight {
        intensity: number;
        color: Color;
        constructor(color?: unknown, intensity?: number);
    }

    export class HemisphereLight {
        intensity: number;
        color: Color;
        groundColor: Color;
        position: { set(x: number, y: number, z: number): void };
        constructor(skyColor?: unknown, groundColor?: unknown, intensity?: number);
    }

    export class DirectionalLight {
        intensity: number;
        color: Color;
        position: { set(x: number, y: number, z: number): void };
        castShadow: boolean;
        shadow: any;
        constructor(color?: unknown, intensity?: number);
    }

    export class AnimationMixer {
        constructor(root: any);
        clipAction(clip: any): any;
        update(deltaTime: number): void;
        setTime(time: number): void;
        stopAllAction(): void;
    }

    export class Color {
        constructor(r?: unknown, g?: number, b?: number);
        set(v: unknown): this;
        setHex(hex: number): this;
        clone(): Color;
        copy(color: Color): this;
        lerp(color: Color, alpha: number): this;
    }

    export class Vector3 {
        x: number;
        y: number;
        z: number;
        constructor(x?: number, y?: number, z?: number);
        set(x: number, y: number, z: number): this;
        copy(v: Vector3 | { x: number; y: number; z: number }): this;
    }

    export class Sphere {
        center: Vector3;
        radius: number;
        constructor(center?: Vector3, radius?: number);
    }

    export class Box3 {
        min: Vector3;
        max: Vector3;
        setFromObject(object: any): this;
        getSize(target: Vector3): Vector3;
        getCenter(target: Vector3): Vector3;
        getBoundingSphere(target: Sphere): Sphere;
    }

    export const MathUtils: {
        lerp(x: number, y: number, t: number): number;
        degToRad(degrees: number): number;
    };

    export class RenderPipeline {
        renderer: unknown;
        outputNode: any;
        outputColorTransform: boolean;
        needsUpdate: boolean;
        constructor(renderer: unknown, outputNode?: unknown);
        render(): void;
        renderAsync(): Promise<void>;
        dispose(): void;
    }

    export class PostProcessing extends RenderPipeline {
        constructor(renderer: unknown, outputNode?: unknown);
    }

    export const ACESFilmicToneMapping: number;
    export const NeutralToneMapping: number;
    export const PCFShadowMap: number;
    export const PCFSoftShadowMap: number;
    export const RepeatWrapping: number;
    export const ClampToEdgeWrapping: number;
    export const DoubleSide: number;
    export const SRGBColorSpace: string;
    export const NoColorSpace: string;
    export const LoopOnce: number;
}

declare module 'three' {
    export class WebGLRenderer {
        shadowMap: { enabled: boolean; type: unknown };
        toneMapping: number;
        toneMappingExposure: number;
        outputColorSpace: string;
        domElement: HTMLCanvasElement;
        constructor(parameters?: Record<string, unknown>);
        setPixelRatio(value: number): void;
        setSize(width: number, height: number, updateStyle?: boolean): void;
        render(scene: unknown, camera: unknown): void;
        renderAsync?(scene: unknown, camera: unknown): Promise<void>;
        dispose(): void;
    }
    export class PMREMGenerator {
        constructor(renderer: unknown);
        fromScene(scene: unknown, sigma?: number, near?: number, far?: number): { texture: any; dispose(): void };
        dispose(): void;
    }
    export class WebGLRenderTarget {
        constructor(width?: number, height?: number, options?: Record<string, unknown>);
        dispose(): void;
    }
    export const HalfFloatType: number;
}

declare module 'three/examples/jsm/controls/OrbitControls.js' {
    export class OrbitControls {
        enabled: boolean;
        target: { set(x: number, y: number, z: number): void; copy(v: unknown): void; x: number; y: number; z: number };
        enableDamping: boolean;
        dampingFactor: number;
        enablePan: boolean;
        screenSpacePanning: boolean;
        minDistance: number;
        maxDistance: number;
        maxPolarAngle: number;
        minPolarAngle: number;
        constructor(object: unknown, domElement?: HTMLElement);
        update(): boolean;
        dispose(): void;
        addEventListener(type: string, listener: (event: any) => void): void;
        removeEventListener(type: string, listener: (event: any) => void): void;
    }
}

declare module 'three/examples/jsm/loaders/GLTFLoader.js' {
    export interface GLTFResult {
        scene: any;
        scenes: any[];
        animations: any[];
    }
    export class GLTFLoader {
        loadAsync(url: string): Promise<GLTFResult>;
        parseAsync(data: ArrayBuffer | string, path: string): Promise<GLTFResult>;
    }
}

declare module 'three/tsl' {
    export const output: any;
    export const normalView: any;
    export const normalViewGeometry: any;
    export const materialColor: any;
    export const materialNormal: any;
    export const materialRoughness: any;
    export const TBNViewMatrix: any;
    export function lights(...args: any[]): any;
    export function pass(scene: unknown, camera: unknown, options?: Record<string, unknown>): any;
    export function mrt(outputNodes: Record<string, unknown>): any;
    export function uniform<T = any>(value: T): { value: T; mul(v: any): any; add(v: any): any };
    export function float(value: number): any;
    export function vec2(x: number, y?: number): any;
    export function vec3(x: unknown, y?: unknown, z?: unknown): any;
    export function vec4(x: unknown, y?: unknown, z?: unknown, w?: unknown): any;
    export function mix(a: unknown, b: unknown, t: unknown): any;
    export function clamp(x: unknown, min: unknown, max: unknown): any;
    export function max(a: unknown, b: unknown): any;
    export function pow(a: unknown, b: unknown): any;
    export function select(cond: unknown, a: unknown, b: unknown): any;
    export function smoothstep(edge0: unknown, edge1: unknown, x: unknown): any;
    export function normalize(v: unknown): any;
    export function uv(index?: number): any;
    export function mx_fractal_noise_float(...args: any[]): any;
}

declare module 'three/examples/jsm/tsl/display/GTAONode.js' {
    export function ao(depthNode: unknown, normalNode: unknown, camera: unknown): {
        radius: { value: number };
        thickness: { value: number };
        distanceExponent: { value: number };
        distanceFallOff: { value: number };
        scale: { value: number };
        samples: { value: number };
        resolutionScale: number;
        getTextureNode(): any;
        dispose(): void;
    };
}

declare module 'three/examples/jsm/tsl/display/DenoiseNode.js' {
    export function denoise(
        node: unknown,
        depthNode: unknown,
        normalNode: unknown,
        camera: unknown
    ): any;
}

declare module 'three/examples/jsm/tsl/display/BloomNode.js' {
    export function bloom(
        node: unknown,
        strength?: number,
        radius?: number,
        threshold?: number
    ): {
        strength: { value: number };
        radius: { value: number };
        threshold: { value: number };
        smoothWidth: { value: number };
        rgb: any;
        getTextureNode(): any;
        dispose(): void;
    };
}

declare module 'three/examples/jsm/tsl/display/SMAANode.js' {
    export function smaa(node: unknown): any;
}

declare module 'three/examples/jsm/tsl/display/FilmNode.js' {
    export function film(inputNode: unknown, intensityNode?: unknown, uvNode?: unknown): any;
}

declare module 'three/examples/jsm/tsl/display/ChromaticAberrationNode.js' {
    export function chromaticAberration(
        node: unknown,
        strength?: unknown,
        center?: unknown,
        scale?: unknown
    ): any;
}

declare module 'three/examples/jsm/postprocessing/EffectComposer.js' {
    export class EffectComposer {
        constructor(renderer: any, renderTarget?: any);
        setPixelRatio(value: number): void;
        setSize(width: number, height: number): void;
        addPass(pass: any): void;
        render(deltaTime?: number): void;
        dispose(): void;
    }
}

declare module 'three/examples/jsm/postprocessing/RenderPass.js' {
    export class RenderPass {
        constructor(scene: any, camera: any);
    }
}

declare module 'three/examples/jsm/postprocessing/GTAOPass.js' {
    export class GTAOPass {
        static OUTPUT: Record<string, any>;
        output: any;
        enabled: boolean;
        blendIntensity: number;
        gtaoMaterial?: any;
        render?: (...args: any[]) => any;
        constructor(scene: any, camera: any, width?: number, height?: number);
        updateGtaoMaterial(params: Record<string, any>): void;
        updatePdMaterial(params: Record<string, any>): void;
        dispose(): void;
    }
}

declare module 'three/examples/jsm/postprocessing/OutputPass.js' {
    export class OutputPass {
        constructor();
    }
}
