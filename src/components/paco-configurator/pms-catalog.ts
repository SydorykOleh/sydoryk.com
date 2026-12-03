export type PmsFamily =
    | 'Neutral'
    | 'Metallic'
    | 'Yellow'
    | 'Orange'
    | 'Red'
    | 'Pink'
    | 'Purple'
    | 'Blue'
    | 'Teal'
    | 'Green'
    | 'Brown';

export interface PmsEntry {
    code: string;
    name: string;
    family: PmsFamily;
    hex: string;
}

export interface NearestPmsResult {
    entry: PmsEntry;
    distance: number;
}

/**
 * Curated commercial Pantone Solid Coated (PMS C) library spanning all hue families.
 * Hex approximations are sRGB coated-stock equivalents for live screen preview & matching.
 */
export const PMS_CATALOG: PmsEntry[] = [
    // Neutrals: Whites, Blacks, Cool & Warm Grays
    { code: 'PMS White', name: 'Opaque White', family: 'Neutral', hex: '#FFFFFF' },
    { code: 'PMS Black C', name: 'Process / Solid Black', family: 'Neutral', hex: '#1B1B1D' },
    { code: 'PMS Black 2 C', name: 'Charcoal Olive Black', family: 'Neutral', hex: '#332F21' },
    { code: 'PMS Black 3 C', name: 'Deep Forest Black', family: 'Neutral', hex: '#212721' },
    { code: 'PMS Black 6 C', name: 'Deep Navy Black', family: 'Neutral', hex: '#101820' },
    { code: 'PMS Black 7 C', name: 'Warm Charcoal Black', family: 'Neutral', hex: '#3D3935' },
    { code: 'PMS Cool Gray 1 C', name: 'Cool Gray 1', family: 'Neutral', hex: '#D9D9D6' },
    { code: 'PMS Cool Gray 3 C', name: 'Cool Gray 3', family: 'Neutral', hex: '#C8C9C7' },
    { code: 'PMS Cool Gray 5 C', name: 'Cool Gray 5', family: 'Neutral', hex: '#B1B3B3' },
    { code: 'PMS Cool Gray 7 C', name: 'Cool Gray 7', family: 'Neutral', hex: '#97999B' },
    { code: 'PMS Cool Gray 9 C', name: 'Cool Gray 9', family: 'Neutral', hex: '#75787B' },
    { code: 'PMS Cool Gray 11 C', name: 'Cool Gray 11', family: 'Neutral', hex: '#53565A' },
    { code: 'PMS Warm Gray 1 C', name: 'Warm Gray 1', family: 'Neutral', hex: '#D7D2CB' },
    { code: 'PMS Warm Gray 3 C', name: 'Warm Gray 3', family: 'Neutral', hex: '#BFB8AF' },
    { code: 'PMS Warm Gray 6 C', name: 'Warm Gray 6', family: 'Neutral', hex: '#A59C94' },
    { code: 'PMS Warm Gray 9 C', name: 'Warm Gray 9', family: 'Neutral', hex: '#83786F' },
    { code: 'PMS Warm Gray 11 C', name: 'Warm Gray 11', family: 'Neutral', hex: '#6E6259' },
    { code: 'PMS 427 C', name: 'Light Slate Gray', family: 'Neutral', hex: '#D0D3D4' },
    { code: 'PMS 429 C', name: 'Medium Silver Gray', family: 'Neutral', hex: '#A2AAAD' },
    { code: 'PMS 431 C', name: 'Steel Slate', family: 'Neutral', hex: '#5B6770' },
    { code: 'PMS 432 C', name: 'Anthracite Slate', family: 'Neutral', hex: '#333F48' },
    { code: 'PMS 433 C', name: 'Dark Graphite', family: 'Neutral', hex: '#1D252D' },

    // Metallics: Golds, Bronzes, Silvers
    { code: 'PMS 871 C', name: 'Metallic Classic Gold', family: 'Metallic', hex: '#84754E' },
    { code: 'PMS 872 C', name: 'Metallic Warm Gold', family: 'Metallic', hex: '#85714D' },
    { code: 'PMS 873 C', name: 'Metallic Rich Bronze', family: 'Metallic', hex: '#866D4B' },
    { code: 'PMS 874 C', name: 'Metallic Copper Gold', family: 'Metallic', hex: '#8A6B4A' },
    { code: 'PMS 875 C', name: 'Metallic Rose Copper', family: 'Metallic', hex: '#8B634B' },
    { code: 'PMS 876 C', name: 'Metallic Burnished Copper', family: 'Metallic', hex: '#8D5B45' },
    { code: 'PMS 877 C', name: 'Metallic Silver', family: 'Metallic', hex: '#8A8D8F' },
    { code: 'PMS 8003 C', name: 'Metallic Champagne', family: 'Metallic', hex: '#A89968' },

    // Yellows
    { code: 'PMS Yellow C', name: 'Process Solid Yellow', family: 'Yellow', hex: '#FEDD00' },
    { code: 'PMS Yellow 012 C', name: 'Bright Canary Yellow', family: 'Yellow', hex: '#FFD700' },
    { code: 'PMS 100 C', name: 'Pastel Lemon', family: 'Yellow', hex: '#F6EB61' },
    { code: 'PMS 102 C', name: 'Vivid Lemon Yellow', family: 'Yellow', hex: '#FCE300' },
    { code: 'PMS 108 C', name: 'Sunburst Yellow', family: 'Yellow', hex: '#FEDB00' },
    { code: 'PMS 109 C', name: 'Bright Marigold', family: 'Yellow', hex: '#FFD100' },
    { code: 'PMS 115 C', name: 'Warm Butter Yellow', family: 'Yellow', hex: '#FDDA24' },
    { code: 'PMS 116 C', name: 'Golden Yellow', family: 'Yellow', hex: '#FFCD00' },
    { code: 'PMS 123 C', name: 'Daffodil Gold', family: 'Yellow', hex: '#FFC72C' },
    { code: 'PMS 1235 C', name: 'Saffron Gold', family: 'Yellow', hex: '#FFB81C' },
    { code: 'PMS 130 C', name: 'Amber Gold', family: 'Yellow', hex: '#F2A900' },

    // Oranges
    { code: 'PMS Orange 021 C', name: 'Pure Signal Orange', family: 'Orange', hex: '#FE5000' },
    { code: 'PMS 137 C', name: 'Honey Tangerine', family: 'Orange', hex: '#FFA300' },
    { code: 'PMS 1375 C', name: 'Warm Marigold Orange', family: 'Orange', hex: '#FF9E1B' },
    { code: 'PMS 144 C', name: 'Harvest Orange', family: 'Orange', hex: '#ED8B00' },
    { code: 'PMS 1505 C', name: 'Vibrant Mandarin', family: 'Orange', hex: '#FF6900' },
    { code: 'PMS 151 C', name: 'Dutch Orange', family: 'Orange', hex: '#FF8200' },
    { code: 'PMS 158 C', name: 'Burnt Tangerine', family: 'Orange', hex: '#E87722' },
    { code: 'PMS 165 C', name: 'Bright Persimmon', family: 'Orange', hex: '#FF671F' },
    { code: 'PMS 1655 C', name: 'Coral Vermilion', family: 'Orange', hex: '#FC4C02' },
    { code: 'PMS 172 C', name: 'Fiery Red Orange', family: 'Orange', hex: '#FA4616' },

    // Reds & Corals
    { code: 'PMS Warm Red C', name: 'Warm Scarlet Red', family: 'Red', hex: '#F9423A' },
    { code: 'PMS Red 032 C', name: 'Signal Red 032', family: 'Red', hex: '#EF3340' },
    { code: 'PMS 1788 C', name: 'Bright Poppy Red', family: 'Red', hex: '#EE2737' },
    { code: 'PMS 1795 C', name: 'Vermilion Red', family: 'Red', hex: '#D22630' },
    { code: 'PMS 1797 C', name: 'Crimson Flame', family: 'Red', hex: '#CB333B' },
    { code: 'PMS 185 C', name: 'True Cardinal Red', family: 'Red', hex: '#E4002B' },
    { code: 'PMS 186 C', name: 'Classic Brand Red', family: 'Red', hex: '#C8102E' },
    { code: 'PMS 187 C', name: 'Deep Heritage Red', family: 'Red', hex: '#A6192E' },
    { code: 'PMS 193 C', name: 'Ruby Crimson', family: 'Red', hex: '#BF0D3E' },
    { code: 'PMS 199 C', name: 'Cherry Red', family: 'Red', hex: '#D50032' },
    { code: 'PMS 200 C', name: 'Deep Carmine', family: 'Red', hex: '#BA0C2F' },
    { code: 'PMS 201 C', name: 'Oxblood Red', family: 'Red', hex: '#9D2235' },
    { code: 'PMS 202 C', name: 'Bordeaux Burgundy', family: 'Red', hex: '#862633' },
    { code: 'PMS 208 C', name: 'Wine Merlot', family: 'Red', hex: '#8C1D40' },

    // Pinks & Magentas
    { code: 'PMS Rubine Red C', name: 'Rubine Magenta', family: 'Pink', hex: '#CE0058' },
    { code: 'PMS Rhodamine Red C', name: 'Rhodamine Pink', family: 'Pink', hex: '#E10098' },
    { code: 'PMS Process Magenta C', name: 'Process Magenta', family: 'Pink', hex: '#D6006E' },
    { code: 'PMS 1895 C', name: 'Soft Blush Pink', family: 'Pink', hex: '#F395C7' },
    { code: 'PMS 1905 C', name: 'Powder Rose Pink', family: 'Pink', hex: '#EF709D' },
    { code: 'PMS 197 C', name: 'Rosewood Pink', family: 'Pink', hex: '#E89CAE' },
    { code: 'PMS 205 C', name: 'Raspberry Pink', family: 'Pink', hex: '#E04F80' },
    { code: 'PMS 211 C', name: 'Bubblegum Pink', family: 'Pink', hex: '#F57EB6' },
    { code: 'PMS 213 C', name: 'Hot Berry Pink', family: 'Pink', hex: '#E31C79' },
    { code: 'PMS 219 C', name: 'Vivid Cerise', family: 'Pink', hex: '#DA1884' },
    { code: 'PMS 226 C', name: 'Deep Fuchsia', family: 'Pink', hex: '#D0006F' },
    { code: 'PMS 232 C', name: 'Orchid Pink', family: 'Pink', hex: '#EB6FBD' },

    // Purples & Violets
    { code: 'PMS Purple C', name: 'Vibrant Purple', family: 'Purple', hex: '#BB29BB' },
    { code: 'PMS Violet C', name: 'Classic Violet', family: 'Purple', hex: '#440099' },
    { code: 'PMS 252 C', name: 'Bright Lavender Orchid', family: 'Purple', hex: '#C964CF' },
    { code: 'PMS 2587 C', name: 'Royal Amethyst', family: 'Purple', hex: '#8246AF' },
    { code: 'PMS 2597 C', name: 'Imperial Plum', family: 'Purple', hex: '#5C068C' },
    { code: 'PMS 2607 C', name: 'Deep Aubergine', family: 'Purple', hex: '#500778' },
    { code: 'PMS 266 C', name: 'Electric Violet', family: 'Purple', hex: '#753BBD' },
    { code: 'PMS 268 C', name: 'Rich Iris Purple', family: 'Purple', hex: '#582C83' },
    { code: 'PMS 2685 C', name: 'Midnight Violet', family: 'Purple', hex: '#330072' },
    { code: 'PMS 2725 C', name: 'Periwinkle Violet', family: 'Purple', hex: '#685BC7' },
    { code: 'PMS 2735 C', name: 'Indigo Violet', family: 'Purple', hex: '#3C1053' },
    { code: 'PMS 2755 C', name: 'Deep Velvet Indigo', family: 'Purple', hex: '#280071' },

    // Blues & Navies
    { code: 'PMS Process Blue C', name: 'Process Cyan Blue', family: 'Blue', hex: '#0085CA' },
    { code: 'PMS Reflex Blue C', name: 'Reflex Cobalt Blue', family: 'Blue', hex: '#001489' },
    { code: 'PMS Blue 072 C', name: 'Royal Ultramarine', family: 'Blue', hex: '#10069F' },
    { code: 'PMS 279 C', name: 'Sky Cornflower Blue', family: 'Blue', hex: '#418FDE' },
    { code: 'PMS 285 C', name: 'Azure Cerulean', family: 'Blue', hex: '#0072CE' },
    { code: 'PMS 286 C', name: 'Royal Blue', family: 'Blue', hex: '#0033A0' },
    { code: 'PMS 287 C', name: 'Deep Sapphire', family: 'Blue', hex: '#003087' },
    { code: 'PMS 288 C', name: 'Marine Navy', family: 'Blue', hex: '#002D72' },
    { code: 'PMS 289 C', name: 'Midnight Navy', family: 'Blue', hex: '#0C2340' },
    { code: 'PMS 2925 C', name: 'Bright Sky Blue', family: 'Blue', hex: '#009CDE' },
    { code: 'PMS 293 C', name: 'Cobalt Blue', family: 'Blue', hex: '#003DA5' },
    { code: 'PMS 294 C', name: 'Classic Heritage Navy', family: 'Blue', hex: '#002F6C' },
    { code: 'PMS 295 C', name: 'Oxford Dark Navy', family: 'Blue', hex: '#002855' },
    { code: 'PMS 299 C', name: 'Vivid Lagoon Blue', family: 'Blue', hex: '#00A3E0' },
    { code: 'PMS 300 C', name: 'Strong Ocean Blue', family: 'Blue', hex: '#005EB8' },
    { code: 'PMS 3005 C', name: 'Mediterranean Blue', family: 'Blue', hex: '#0077C8' },
    { code: 'PMS 301 C', name: 'Nautical Blue', family: 'Blue', hex: '#004B87' },
    { code: 'PMS 534 C', name: 'Muted Slate Navy', family: 'Blue', hex: '#1B365D' },
    { code: 'PMS 540 C', name: 'Deep Maritime Navy', family: 'Blue', hex: '#002B49' },
    { code: 'PMS 654 C', name: 'Dark Prussian Blue', family: 'Blue', hex: '#002E5D' },

    // Teals & Cyans
    { code: 'PMS Process Cyan C', name: 'Process Cyan', family: 'Teal', hex: '#00A9E0' },
    { code: 'PMS 306 C', name: 'Electric Aqua Cyan', family: 'Teal', hex: '#00B5E2' },
    { code: 'PMS 3125 C', name: 'Tropical Turquoise', family: 'Teal', hex: '#00AEC7' },
    { code: 'PMS 3135 C', name: 'Deep Caribbean Teal', family: 'Teal', hex: '#008C95' },
    { code: 'PMS 319 C', name: 'Mint Lagoon', family: 'Teal', hex: '#2DCCD3' },
    { code: 'PMS 320 C', name: 'Peacock Teal', family: 'Teal', hex: '#009CA6' },
    { code: 'PMS 321 C', name: 'Deep Petrol Teal', family: 'Teal', hex: '#00859B' },
    { code: 'PMS 326 C', name: 'Bright Jade', family: 'Teal', hex: '#00B2A9' },
    { code: 'PMS 3272 C', name: 'Emerald Lagoon', family: 'Teal', hex: '#00A499' },
    { code: 'PMS 3282 C', name: 'Rich Viridian Teal', family: 'Teal', hex: '#00847F' },
    { code: 'PMS 3292 C', name: 'Deep Spruce Teal', family: 'Teal', hex: '#00594F' },

    // Greens
    { code: 'PMS Green C', name: 'Pure Emerald Green', family: 'Green', hex: '#00AB84' },
    { code: 'PMS 340 C', name: 'Kelly Meadow Green', family: 'Green', hex: '#009A44' },
    { code: 'PMS 341 C', name: 'Pine Green', family: 'Green', hex: '#007A53' },
    { code: 'PMS 342 C', name: 'Evergreen Forest', family: 'Green', hex: '#006747' },
    { code: 'PMS 3425 C', name: 'Bosgroen / Forest Green', family: 'Green', hex: '#006341' },
    { code: 'PMS 3435 C', name: 'Dark British Racing Green', family: 'Green', hex: '#154734' },
    { code: 'PMS 347 C', name: 'Vibrant Shamrock Green', family: 'Green', hex: '#009A44' },
    { code: 'PMS 348 C', name: 'Classic Leaf Green', family: 'Green', hex: '#00843D' },
    { code: 'PMS 349 C', name: 'Hunter Green', family: 'Green', hex: '#046A38' },
    { code: 'PMS 354 C', name: 'Bright Grass Green', family: 'Green', hex: '#00B140' },
    { code: 'PMS 355 C', name: 'Rich Clover Green', family: 'Green', hex: '#009639' },
    { code: 'PMS 361 C', name: 'Fresh Apple Green', family: 'Green', hex: '#43B02A' },
    { code: 'PMS 368 C', name: 'Spring Lime Green', family: 'Green', hex: '#78BE20' },
    { code: 'PMS 375 C', name: 'Electric Chartreuse', family: 'Green', hex: '#97D700' },
    { code: 'PMS 376 C', name: 'Citrus Leaf Green', family: 'Green', hex: '#84BD00' },
    { code: 'PMS 5535 C', name: 'Deep Moss Pine', family: 'Green', hex: '#1E4D2B' },
    { code: 'PMS 5753 C', name: 'Olive Sage', family: 'Green', hex: '#5D6E33' },

    // Browns, Terracottas & Creams/Beiges
    { code: 'PMS 4625 C', name: 'Dark Espresso Brown', family: 'Brown', hex: '#4F2C1D' },
    { code: 'PMS 4635 C', name: 'Roast Coffee Brown', family: 'Brown', hex: '#7D4E2D' },
    { code: 'PMS 4655 C', name: 'Caramel Taupe', family: 'Brown', hex: '#B48867' },
    { code: 'PMS 468 C', name: 'Natural Cream Parchment', family: 'Brown', hex: '#DDCBA4' },
    { code: 'PMS 469 C', name: 'Roasted Umber', family: 'Brown', hex: '#693F23' },
    { code: 'PMS 471 C', name: 'Warm Terracotta', family: 'Brown', hex: '#B95915' },
    { code: 'PMS 476 C', name: 'Dark Chocolate', family: 'Brown', hex: '#4E3629' },
    { code: 'PMS 478 C', name: 'Chestnut Brown', family: 'Brown', hex: '#74402D' },
    { code: 'PMS 483 C', name: 'Mahogany Rust', family: 'Brown', hex: '#651D1B' },
    { code: 'PMS 490 C', name: 'Deep Cocoa', family: 'Brown', hex: '#5C2621' },
    { code: 'PMS 7500 C', name: 'Soft Ecru Cream', family: 'Brown', hex: '#EFE0B9' },
    { code: 'PMS 7502 C', name: 'Warm Sandstone', family: 'Brown', hex: '#D0B787' },
    { code: 'PMS 7506 C', name: 'Ivory Linen', family: 'Brown', hex: '#F3DFC1' },
    { code: 'PMS 7527 C', name: 'Zandbeige / Sand Stone', family: 'Brown', hex: '#D6D2C4' },
    { code: 'PMS 7530 C', name: 'Greige Taupe', family: 'Brown', hex: '#ACA39A' },
    { code: 'PMS 7535 C', name: 'Warm Kraft Taupe', family: 'Brown', hex: '#B5AEA7' },
];

interface LabTuple {
    l: number;
    a: number;
    b: number;
}

function normalizeHex(hex: string): string {
    const clean = hex.trim().replace(/^#/, '');
    if (clean.length === 3) {
        return (
            '#' +
            clean
                .split('')
                .map((c) => c + c)
                .join('')
                .toUpperCase()
        );
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
        return '#' + clean.toUpperCase();
    }
    return '#FFFFFF';
}

function hexToLab(hex: string): LabTuple {
    const full = normalizeHex(hex).slice(1);
    const rSrgb = parseInt(full.slice(0, 2), 16) / 255;
    const gSrgb = parseInt(full.slice(2, 4), 16) / 255;
    const bSrgb = parseInt(full.slice(4, 6), 16) / 255;

    const toLinear = (c: number) =>
        c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

    const r = toLinear(rSrgb);
    const g = toLinear(gSrgb);
    const b = toLinear(bSrgb);

    // sRGB D65 -> XYZ
    const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
    const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / 1.0;
    const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;

    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const fx = f(x);
    const fy = f(y);
    const fz = f(z);

    return {
        l: 116 * fy - 16,
        a: 500 * (fx - fy),
        b: 200 * (fy - fz),
    };
}

const PMS_LAB_INDEX: Array<{ entry: PmsEntry; lab: LabTuple }> = PMS_CATALOG.map((entry) => ({
    entry,
    lab: hexToLab(entry.hex),
}));

/**
 * Finds the perceptually nearest Pantone Solid Coated (PMS C) match using CIE Lab Delta-E.
 */
export function findNearestPms(hex: string): NearestPmsResult {
    const target = hexToLab(hex);
    let bestEntry = PMS_CATALOG[0];
    let bestDist = Infinity;

    for (const item of PMS_LAB_INDEX) {
        const dl = target.l - item.lab.l;
        const da = target.a - item.lab.a;
        const db = target.b - item.lab.b;
        const dist = Math.sqrt(dl * dl + da * da + db * db);
        if (dist < bestDist) {
            bestDist = dist;
            bestEntry = item.entry;
        }
    }

    return {
        entry: bestEntry,
        distance: Math.round(bestDist * 10) / 10,
    };
}

/**
 * Searches PMS_CATALOG by code, descriptive name, hue family, or hex prefix.
 */
export function searchPms(query: string, limit = 18): PmsEntry[] {
    const q = query.trim().toLowerCase();
    if (!q) {
        return PMS_CATALOG.slice(0, limit);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored: Array<{ entry: PmsEntry; score: number }> = [];

    for (const entry of PMS_CATALOG) {
        const codeLower = entry.code.toLowerCase();
        const nameLower = entry.name.toLowerCase();
        const familyLower = entry.family.toLowerCase();
        const hexLower = entry.hex.toLowerCase();
        const haystack = `${codeLower} ${nameLower} ${familyLower} ${hexLower}`;

        if (!tokens.every((t) => haystack.includes(t))) continue;

        let score = 0;
        const strippedCode = codeLower.replace(/^pms\s+/, '');
        if (strippedCode === q || codeLower === q) score += 100;
        else if (strippedCode.startsWith(q)) score += 60;
        else if (codeLower.includes(q)) score += 35;
        if (nameLower.startsWith(q)) score += 25;
        else if (nameLower.includes(q)) score += 15;
        if (familyLower.includes(q)) score += 8;

        scored.push({ entry, score });
    }

    scored.sort((a, b) => b.score - a.score || a.entry.code.localeCompare(b.entry.code));
    return scored.slice(0, limit).map((s) => s.entry);
}
