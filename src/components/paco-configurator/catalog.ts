import type { SampleSetId } from './artwork-processor';

export type ProductRef = '9367' | '8191' | '9410';
export type PrintZone = 'outside_lid' | 'inside_lid';
export type PrintMethodId = 'foliedruk' | 'diepdruk' | 'zeefdruk' | 'digitale_druk';
export type FoilPresetId =
    | 'goudfolie'
    | 'zilverfolie'
    | 'rosegoudfolie'
    | 'koperfolie'
    | 'witfolie'
    | 'zwartfolie';

export interface ProofPreset {
    id: string;
    labelNl: string;
    labelEn: string;
    detailNl: string;
    detailEn: string;
    productRef: ProductRef;
    sampleId: SampleSetId;
    printMethod: PrintMethodId;
    foilPrimary?: FoilPresetId;
    pmsCode?: string;
    pmsHex?: string;
    insidePrintMethod?: PrintMethodId;
    insideFoilPrimary?: FoilPresetId;
    insidePmsCode?: string;
    insidePmsHex?: string;
    outsideOffsetXMm?: number;
    outsideOffsetYMm?: number;
    outsideRotationDeg?: number;
    insideOffsetXMm?: number;
    insideOffsetYMm?: number;
    insideRotationDeg?: number;
    zones: PrintZone[];
}

export interface MagneticBoxProduct {
    ref: ProductRef;
    name: string;
    shortName: string;
    productTypeNl: string;
    productTypeEn: string;
    subtypeNl: string;
    subtypeEn: string;
    sizeLabel: string;
    formatMm: string;
    widthMm: number;
    depthMm: number;
    heightMm: number;
    flapDropMm: number;
    boardThicknessMm: number;
    colorName: string;
    colorNameEn: string;
    surfaceHex: string;
    surfaceHex2d?: string;
    interiorHex: string;
    edgeHex: string;
    isDarkSubstrate: boolean;
    materialBoard: string;
    paperWeight: string;
    fscStatus: string;
    glbPath: string;
}

export interface FoilPreset {
    id: FoilPresetId;
    label: string;
    labelNl: string;
    labelEn: string;
    proofLabel: string;
    type: 'gradient' | 'solid';
    angleDeg: number;
    stops: Array<{ pos: number; color: string }>;
    flatHex: string;
    pbrMetalness: number;
    pbrRoughness: number;
}

export interface PmsSwatch {
    code: string;
    label: string;
    labelNl: string;
    labelEn: string;
    hex: string;
}

export interface PrintMethodSpec {
    id: PrintMethodId;
    labelNl: string;
    labelEn: string;
    proofLabel: string;
    summary: string;
    summaryNl: string;
    summaryEn: string;
    maxColoursLabel: string;
    safeMarginMm: number;
    maxDieAreaCm2: number | null;
    dieMarginCm: number;
    hardwareNote?: string;
}

export const PRODUCTS: Record<ProductRef, MagneticBoxProduct> = {
    '9367': {
        ref: '9367',
        name: 'Magneetdoos - Wit kraft - Elegant FSC®',
        shortName: 'Wit Kraft Elegant',
        productTypeNl: 'Magneetdozen',
        productTypeEn: 'Magnetic Boxes',
        subtypeNl: 'Elegant+ FSC®',
        subtypeEn: 'Elegant+ FSC®',
        sizeLabel: '18 × 18 × 8 cm',
        formatMm: '180 × 180 × 80 mm',
        widthMm: 180,
        depthMm: 180,
        heightMm: 80,
        flapDropMm: 46,
        boardThicknessMm: 2.8,
        colorName: 'Wit Kraft',
        colorNameEn: 'White Kraft',
        surfaceHex: '#FAF9F6',
        interiorHex: '#FAF9F6',
        edgeHex: '#E8E4DC',
        isDarkSubstrate: false,
        materialBoard: 'Hard karton 1400 grs',
        paperWeight: '147 grams',
        fscStatus: 'FSC Mix 70%',
        glbPath: '/models/paco/9367.glb',
    },
    '8191': {
        ref: '8191',
        name: 'Magneetdoos A4 - Zwart Kraft - Premium FSC®',
        shortName: 'A4 Zwart Kraft',
        productTypeNl: 'Magneetdozen',
        productTypeEn: 'Magnetic Boxes',
        subtypeNl: 'Premium+ FSC®',
        subtypeEn: 'Premium+ FSC®',
        sizeLabel: '35 × 25 × 10 cm (A4)',
        formatMm: '350 × 250 × 100 mm',
        widthMm: 250,
        depthMm: 350,
        heightMm: 100,
        flapDropMm: 56,
        boardThicknessMm: 3.0,
        colorName: 'Zwart Kraft',
        colorNameEn: 'Black Kraft',
        surfaceHex: '#1F2126',
        surfaceHex2d: '#18191C',
        interiorHex: '#1F2126',
        edgeHex: '#2C2E34',
        isDarkSubstrate: true,
        materialBoard: 'Hard karton 1400 grs',
        paperWeight: '120 grams',
        fscStatus: 'FSC Mix 70%',
        glbPath: '/models/paco/8191.glb',
    },
    '9410': {
        ref: '9410',
        name: 'Magneetdoos 19×9×7 cm Koningsblauw Kraft FSC®',
        shortName: 'Koningsblauw Kraft',
        productTypeNl: 'Magneetdozen',
        productTypeEn: 'Magnetic Boxes',
        subtypeNl: 'Premium+ FSC®',
        subtypeEn: 'Premium+ FSC®',
        sizeLabel: '19 × 9 × 7 cm',
        formatMm: '190 × 90 × 70 mm',
        widthMm: 190,
        depthMm: 90,
        heightMm: 70,
        flapDropMm: 40,
        boardThicknessMm: 2.6,
        colorName: 'Koningsblauw Kraft',
        colorNameEn: 'Royal Blue Kraft',
        surfaceHex: '#243045',
        surfaceHex2d: '#2B364C',
        interiorHex: '#243045',
        edgeHex: '#1B2436',
        isDarkSubstrate: true,
        materialBoard: 'Hard karton 1400 grs',
        paperWeight: '120 grams',
        fscStatus: 'FSC Mix 70%',
        glbPath: '/models/paco/9410.glb',
    },
};

export const PRODUCT_LIST: MagneticBoxProduct[] = [
    PRODUCTS['9367'],
    PRODUCTS['8191'],
    PRODUCTS['9410'],
];

export const PRINT_ZONES: Array<{ id: PrintZone; labelNl: string; labelEn: string }> = [
    { id: 'outside_lid', labelNl: 'Buitenkant deksel', labelEn: 'Outside Lid' },
    { id: 'inside_lid', labelNl: 'Binnenkant deksel', labelEn: 'Inside Lid' },
];

export const PRINT_METHODS: Record<PrintMethodId, PrintMethodSpec> = {
    foliedruk: {
        id: 'foliedruk',
        labelNl: 'Foliedruk',
        labelEn: 'Hot Foil',
        proofLabel: 'Foliedruk (Stempel)',
        summary: 'Warmdruk met metalen stempel; max. 250 cm² stempeloppervlak incl. 3 cm marge.',
        summaryNl: 'Warmdruk met metalen stempel; max. 250 cm² stempeloppervlak incl. 3 cm marge.',
        summaryEn: 'Hot foil stamping with metal die; max 250 cm² die area incl. 3 cm margin.',
        maxColoursLabel: 'Max. 2 foliekleuren',
        safeMarginMm: 10,
        maxDieAreaCm2: 250,
        dieMarginCm: 3,
    },
    diepdruk: {
        id: 'diepdruk',
        labelNl: 'Diepdruk',
        labelEn: 'Debossing',
        proofLabel: 'Diepdruk (Blind / zonder inkt)',
        summary: 'Blinde verdiepte preeg in het karton zonder folie of inkt; max. 250 cm² stempeloppervlak incl. 3 cm marge.',
        summaryNl: 'Blinde verdiepte preeg in het karton zonder folie of inkt; max. 250 cm² stempeloppervlak incl. 3 cm marge.',
        summaryEn: 'Blind debossed impression in board without foil or ink; max 250 cm² die area incl. 3 cm margin.',
        maxColoursLabel: 'Blind (geen inkt/folie)',
        safeMarginMm: 10,
        maxDieAreaCm2: 250,
        dieMarginCm: 3,
    },
    zeefdruk: {
        id: 'zeefdruk',
        labelNl: 'Zeefdruk',
        labelEn: 'Screen Print',
        proofLabel: 'Zeefdruk (PMS)',
        summary: 'PMS-zeefdruk; geen afloop (full bleed), min. 10 mm vrije veiligheidsmarge vanaf de randen.',
        summaryNl: 'PMS-zeefdruk; geen afloop (full bleed), min. 10 mm vrije veiligheidsmarge vanaf de randen.',
        summaryEn: 'PMS screen printing; no full bleed, minimum 10 mm safe margin from all edges.',
        maxColoursLabel: 'Max. 2 PMS-kleuren',
        safeMarginMm: 10,
        maxDieAreaCm2: null,
        dieMarginCm: 0,
    },
    digitale_druk: {
        id: 'digitale_druk',
        labelNl: 'Digitale Druk',
        labelEn: 'Full Colour UV',
        proofLabel: 'Digitale Druk (Mimaki UJF-3042 · LH-100 UV)',
        summary: 'Onbeperkte kleuren (UV-inkt); geen afloop, min. 10 mm randmarge; licht gedempte UV-kleursimulatie.',
        summaryNl: 'Onbeperkte kleuren (UV-inkt); geen afloop, min. 10 mm randmarge; licht gedempte UV-kleursimulatie.',
        summaryEn: 'Unlimited colours (UV ink); no full bleed, min 10 mm edge margin; slightly muted UV colour simulation.',
        maxColoursLabel: 'Onbeperkt (Full Colour / UV)',
        safeMarginMm: 10,
        maxDieAreaCm2: null,
        dieMarginCm: 0,
        hardwareNote: 'Mimaki UJF-3042 · LH-100 UV ink',
    },
};

// Sourced from Paco Verpakkingen canonical 05_agent/scripts/foil_presets.json
export const FOIL_PRESETS: Record<FoilPresetId, FoilPreset> = {
    goudfolie: {
        id: 'goudfolie',
        label: 'Goudfolie',
        labelNl: 'Goudfolie',
        labelEn: 'Gold Foil',
        proofLabel: 'Goudfolie',
        type: 'gradient',
        angleDeg: 35,
        stops: [
            { pos: 0, color: '#EEDCA0' },
            { pos: 16, color: '#D9B85B' },
            { pos: 33, color: '#C69E3E' },
            { pos: 50, color: '#EAD58F' },
            { pos: 67, color: '#D2AE4E' },
            { pos: 84, color: '#BE9537' },
            { pos: 100, color: '#E5CE82' },
        ],
        flatHex: '#D9AE43',
        pbrMetalness: 0.94,
        pbrRoughness: 0.21,
    },
    zilverfolie: {
        id: 'zilverfolie',
        label: 'Zilverfolie',
        labelNl: 'Zilverfolie',
        labelEn: 'Silver Foil',
        proofLabel: 'Zilverfolie',
        type: 'gradient',
        angleDeg: 35,
        stops: [
            { pos: 0, color: '#E6E9EC' },
            { pos: 16, color: '#C6CCD2' },
            { pos: 33, color: '#D9DEE3' },
            { pos: 50, color: '#B5BCC3' },
            { pos: 67, color: '#D4D9DE' },
            { pos: 84, color: '#C2C8CE' },
            { pos: 100, color: '#E2E6EA' },
        ],
        flatHex: '#C7CCD2',
        pbrMetalness: 0.95,
        pbrRoughness: 0.19,
    },
    rosegoudfolie: {
        id: 'rosegoudfolie',
        label: 'Roségoudfolie',
        labelNl: 'Roségoudfolie',
        labelEn: 'Rose Gold Foil',
        proofLabel: 'Roségoudfolie',
        type: 'gradient',
        angleDeg: 35,
        stops: [
            { pos: 0, color: '#ECC9BF' },
            { pos: 16, color: '#D8A396' },
            { pos: 33, color: '#C68B7D' },
            { pos: 50, color: '#E8C0B5' },
            { pos: 67, color: '#D2998B' },
            { pos: 84, color: '#BF8376' },
            { pos: 100, color: '#E4B9AE' },
        ],
        flatHex: '#D49587',
        pbrMetalness: 0.92,
        pbrRoughness: 0.23,
    },
    koperfolie: {
        id: 'koperfolie',
        label: 'Koperfolie',
        labelNl: 'Koperfolie',
        labelEn: 'Copper Foil',
        proofLabel: 'Koperfolie',
        type: 'gradient',
        angleDeg: 35,
        stops: [
            { pos: 0, color: '#E4B698' },
            { pos: 16, color: '#CA8962' },
            { pos: 33, color: '#B47049' },
            { pos: 50, color: '#DFAC8B' },
            { pos: 67, color: '#C4815A' },
            { pos: 84, color: '#AC6842' },
            { pos: 100, color: '#D9A280' },
        ],
        flatHex: '#C87544',
        pbrMetalness: 0.93,
        pbrRoughness: 0.23,
    },
    witfolie: {
        id: 'witfolie',
        label: 'Wit folie',
        labelNl: 'Wit folie',
        labelEn: 'White Foil',
        proofLabel: 'Wit folie',
        type: 'solid',
        angleDeg: 35,
        stops: [{ pos: 0, color: '#FFFFFF' }, { pos: 100, color: '#F4F4F4' }],
        flatHex: '#FFFFFF',
        pbrMetalness: 0.08,
        pbrRoughness: 0.34,
    },
    zwartfolie: {
        id: 'zwartfolie',
        label: 'Zwart folie',
        labelNl: 'Zwart folie',
        labelEn: 'Black Foil',
        proofLabel: 'Zwart folie',
        type: 'solid',
        angleDeg: 35,
        stops: [{ pos: 0, color: '#1A1A1A' }, { pos: 100, color: '#262626' }],
        flatHex: '#1A1A1A',
        pbrMetalness: 0.14,
        pbrRoughness: 0.26,
    },
};

export const FOIL_PRESET_LIST: FoilPreset[] = [
    FOIL_PRESETS.goudfolie,
    FOIL_PRESETS.zilverfolie,
    FOIL_PRESETS.rosegoudfolie,
    FOIL_PRESETS.koperfolie,
    FOIL_PRESETS.witfolie,
    FOIL_PRESETS.zwartfolie,
];

export const PMS_SWATCHES: PmsSwatch[] = [
    { code: 'PMS White', label: 'Wit (PMS White)', labelNl: 'Wit (PMS White)', labelEn: 'White (PMS White)', hex: '#FFFFFF' },
    { code: 'PMS Black C', label: 'Zwart (PMS Black C)', labelNl: 'Zwart (PMS Black C)', labelEn: 'Black (PMS Black C)', hex: '#1B1B1D' },
    { code: 'PMS Cool Gray 11 C', label: 'Donkergrijs (Cool Gray 11 C)', labelNl: 'Donkergrijs (Cool Gray 11 C)', labelEn: 'Dark Gray (Cool Gray 11 C)', hex: '#53565A' },
    { code: 'PMS 871 C', label: 'Metallic Goud (871 C)', labelNl: 'Metallic Goud (871 C)', labelEn: 'Metallic Gold (871 C)', hex: '#84754E' },
    { code: 'PMS 877 C', label: 'Metallic Zilver (877 C)', labelNl: 'Metallic Zilver (877 C)', labelEn: 'Metallic Silver (877 C)', hex: '#8A8D8F' },
    { code: 'PMS 286 C', label: 'Koningsblauw (286 C)', labelNl: 'Koningsblauw (286 C)', labelEn: 'Royal Blue (286 C)', hex: '#0033A0' },
    { code: 'PMS 186 C', label: 'Klassiek Rood (186 C)', labelNl: 'Klassiek Rood (186 C)', labelEn: 'Classic Red (186 C)', hex: '#C8102E' },
    { code: 'PMS 3425 C', label: 'Bosgroen (3425 C)', labelNl: 'Bosgroen (3425 C)', labelEn: 'Forest Green (3425 C)', hex: '#006341' },
    { code: 'PMS 130 C', label: 'Amber Goud (130 C)', labelNl: 'Amber Goud (130 C)', labelEn: 'Amber Gold (130 C)', hex: '#F2A900' },
    { code: 'PMS 7527 C', label: 'Zandbeige (7527 C)', labelNl: 'Zandbeige (7527 C)', labelEn: 'Sand Beige (7527 C)', hex: '#D6D2C4' },
];

export const PROOF_PRESETS: ProofPreset[] = [
    {
        id: 'preset-9367-atelier-gold',
        labelNl: '9367 · Atelier Nord',
        labelEn: '9367 · Atelier Nord',
        detailNl: 'Buiten: Goudfolie · Binnen: Diepdruk',
        detailEn: 'Out: Gold Foil · In: Blind Deboss',
        productRef: '9367',
        sampleId: 'atelier-nord',
        printMethod: 'foliedruk',
        foilPrimary: 'goudfolie',
        insidePrintMethod: 'diepdruk',
        zones: ['outside_lid', 'inside_lid'],
    },
    {
        id: 'preset-8191-maison-silver',
        labelNl: '8191 · Maison Lumière',
        labelEn: '8191 · Maison Lumière',
        detailNl: 'Buiten: Zilverfolie · Binnen: PMS White',
        detailEn: 'Out: Silver Foil · In: PMS White',
        productRef: '8191',
        sampleId: 'maison-lumiere',
        printMethod: 'foliedruk',
        foilPrimary: 'zilverfolie',
        insidePrintMethod: 'zeefdruk',
        insidePmsCode: 'PMS White',
        insidePmsHex: '#FFFFFF',
        zones: ['outside_lid', 'inside_lid'],
    },
    {
        id: 'preset-9410-atelier-rose',
        labelNl: '9410 · Atelier Nord',
        labelEn: '9410 · Atelier Nord',
        detailNl: 'Buiten: Roségoud · Binnen: Goudfolie',
        detailEn: 'Out: Rose Gold · In: Gold Foil',
        productRef: '9410',
        sampleId: 'atelier-nord',
        printMethod: 'foliedruk',
        foilPrimary: 'rosegoudfolie',
        insidePrintMethod: 'foliedruk',
        insideFoilPrimary: 'goudfolie',
        zones: ['outside_lid', 'inside_lid'],
    },
    {
        id: 'preset-9367-devos-deboss',
        labelNl: '9367 · De Vos Koffie',
        labelEn: '9367 · De Vos Koffie',
        detailNl: 'Buiten: Diepdruk · Binnen: PMS 286 C',
        detailEn: 'Out: Blind Deboss · In: PMS 286 C',
        productRef: '9367',
        sampleId: 'de-vos-koffie',
        printMethod: 'diepdruk',
        insidePrintMethod: 'zeefdruk',
        insidePmsCode: 'PMS 286 C',
        insidePmsHex: '#0033A0',
        zones: ['outside_lid', 'inside_lid'],
    },
    {
        id: 'preset-8191-devos-zeefdruk',
        labelNl: '8191 · De Vos Koffie',
        labelEn: '8191 · De Vos Koffie',
        detailNl: 'Buiten: PMS White · Binnen: Digitaal UV',
        detailEn: 'Out: PMS White · In: Digital UV',
        productRef: '8191',
        sampleId: 'de-vos-koffie',
        printMethod: 'zeefdruk',
        pmsCode: 'PMS White',
        pmsHex: '#FFFFFF',
        insidePrintMethod: 'digitale_druk',
        zones: ['outside_lid', 'inside_lid'],
    },
    {
        id: 'preset-9410-maison-uv',
        labelNl: '9410 · Maison Lumière',
        labelEn: '9410 · Maison Lumière',
        detailNl: 'Digitale Druk UV · Enkele zone',
        detailEn: 'Digital UV Print · Single zone',
        productRef: '9410',
        sampleId: 'maison-lumiere',
        printMethod: 'digitale_druk',
        zones: ['outside_lid'],
    },
];
