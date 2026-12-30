export type PrintZone = 'outside_lid' | 'inside_lid';

export type PrintMethodId = 'foliedruk' | 'diepdruk' | 'zeefdruk' | 'digitale_druk';

export type FoilPresetId = 'goudfolie';

export interface FoilPresetSpec {
    id: FoilPresetId;
    label: string;
    type: 'gradient' | 'solid';
    angleDeg: number;
    stops: Array<{ pos: number; color: string }>;
    flatHex: string;
    pbrMetalness: number;
    pbrRoughness: number;
}

export const FOIL_PRESETS: Record<FoilPresetId, FoilPresetSpec> = {
    goudfolie: {
        id: 'goudfolie',
        label: 'Gold Foil',
        type: 'gradient',
        angleDeg: 35,
        stops: [
            { pos: 0, color: '#FFF2BD' },
            { pos: 18, color: '#E2BA50' },
            { pos: 36, color: '#9E741E' },
            { pos: 54, color: '#F9E69B' },
            { pos: 72, color: '#C99B32' },
            { pos: 88, color: '#8F6717' },
            { pos: 100, color: '#F3DA82' },
        ],
        flatHex: '#D9AE43',
        pbrMetalness: 0.94,
        pbrRoughness: 0.21,
    },
};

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
    svgText?: string;
}

export interface ZoneDesignState {
    enabled: boolean;
    printMethod: PrintMethodId;
    foilPrimary: FoilPresetId;
    zeefdrukCustomHex?: string;
    zeefdrukKeepOriginal?: boolean;
    artwork: ArtworkAsset | null;
    artworkWidthMm: number;
    offsetXMm: number;
    offsetYMm: number;
    rotationDeg: number;
}

export interface MagneticBoxProduct {
    ref: string;
    name: string;
    widthMm: number;
    depthMm: number;
    heightMm: number;
    flapDropMm: number;
    boardThicknessMm: number;
    surfaceHex: string;
    interiorHex: string;
    edgeHex: string;
    isDarkSubstrate: boolean;
    glbPath: string;
}

export interface ShowcaseStore {
    product: MagneticBoxProduct;
    data: {
        lidOpenProgress: number;
        printZone: PrintZone;
        zones: Record<PrintZone, ZoneDesignState>;
    };
    getZoneDesign(zoneId: PrintZone): ZoneDesignState;
}

export const SHOWCASE_PRODUCT: MagneticBoxProduct = {
    ref: 'black-kraft-180',
    name: 'Rigid Magnetic Box — Matte Black Kraft (180 × 180 × 80 mm)',
    widthMm: 180,
    depthMm: 180,
    heightMm: 80,
    flapDropMm: 46,
    boardThicknessMm: 2.8,
    surfaceHex: '#1A1817',
    interiorHex: '#22201F',
    edgeHex: '#0D0C0C',
    isDarkSubstrate: true,
    glbPath: '/demos/packaging/box-white-kraft.glb',
};

export const SHOWCASE_SVGS: Record<PrintZone, { fileName: string; svg: string }> = {
    outside_lid: {
        fileName: 'Atelier-Nord-Outside.svg',
        svg: `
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
    },
    inside_lid: {
        fileName: 'Atelier-Nord-Inside.svg',
        svg: `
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
};
