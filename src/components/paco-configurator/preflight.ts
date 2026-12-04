import { PRINT_METHODS, type MagneticBoxProduct, type PrintMethodId } from './catalog';
import type { ArtworkAsset } from './artwork';

export type PreflightSeverity = 'error' | 'warning' | 'info' | 'ok';

export interface PreflightItem {
    code: string;
    severity: PreflightSeverity;
    messageNl: string;
    messageEn: string;
}

export interface PlacementMetrics {
    artworkWidthMm: number;
    artworkHeightMm: number;
    rotationDeg: number;
    rotatedWidthMm: number;
    rotatedHeightMm: number;
    leftMarginMm: number;
    rightMarginMm: number;
    topMarginMm: number;
    bottomMarginMm: number;
    minEdgeMarginMm: number;
    requiredMarginMm: number;
    dieWidthCm: number;
    dieHeightCm: number;
    dieAreaCm2: number;
    effectiveDpi: number | null;
    isSafeMarginOk: boolean;
    isDieAreaOk: boolean;
    isInsideLid: boolean;
}

export interface PreflightReport {
    metrics: PlacementMetrics;
    items: PreflightItem[];
    hasErrors: boolean;
    hasWarnings: boolean;
}

export function computeRotatedBoundsMm(
    widthMm: number,
    heightMm: number,
    rotationDeg = 0
): { rotatedWidthMm: number; rotatedHeightMm: number } {
    const rad = (rotationDeg * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    return {
        rotatedWidthMm: widthMm * absCos + heightMm * absSin,
        rotatedHeightMm: widthMm * absSin + heightMm * absCos,
    };
}

export function computePlacementMetrics(
    product: MagneticBoxProduct,
    printMethod: PrintMethodId,
    artwork: ArtworkAsset,
    artworkWidthMm: number,
    offsetXMm: number,
    offsetYMm: number,
    rotationDeg = 0
): PlacementMetrics {
    const methodSpec = PRINT_METHODS[printMethod];
    const artworkHeightMm = artworkWidthMm / Math.max(0.05, artwork.aspectRatio);
    const { rotatedWidthMm, rotatedHeightMm } = computeRotatedBoundsMm(
        artworkWidthMm,
        artworkHeightMm,
        rotationDeg
    );

    const halfLidW = product.widthMm / 2;
    const halfLidH = product.depthMm / 2;
    const halfArtW = rotatedWidthMm / 2;
    const halfArtH = rotatedHeightMm / 2;

    const leftMarginMm = halfLidW + offsetXMm - halfArtW;
    const rightMarginMm = halfLidW - offsetXMm - halfArtW;
    const topMarginMm = halfLidH + offsetYMm - halfArtH;
    const bottomMarginMm = halfLidH - offsetYMm - halfArtH;

    const minEdgeMarginMm = Math.min(leftMarginMm, rightMarginMm, topMarginMm, bottomMarginMm);
    const requiredMarginMm = methodSpec.safeMarginMm;

    const dieWidthCm = rotatedWidthMm / 10 + methodSpec.dieMarginCm;
    const dieHeightCm = rotatedHeightMm / 10 + methodSpec.dieMarginCm;
    const dieAreaCm2 = methodSpec.maxDieAreaCm2 !== null ? dieWidthCm * dieHeightCm : 0;

    const effectiveDpi = artwork.isRaster
        ? Math.round(artwork.naturalWidth / Math.max(0.1, artworkWidthMm / 25.4))
        : null;

    const isInsideLid = minEdgeMarginMm >= 0;
    const isSafeMarginOk = minEdgeMarginMm >= requiredMarginMm - 0.05;
    const isDieAreaOk =
        methodSpec.maxDieAreaCm2 === null || dieAreaCm2 <= methodSpec.maxDieAreaCm2 + 0.05;

    return {
        artworkWidthMm,
        artworkHeightMm,
        rotationDeg,
        rotatedWidthMm,
        rotatedHeightMm,
        leftMarginMm,
        rightMarginMm,
        topMarginMm,
        bottomMarginMm,
        minEdgeMarginMm,
        requiredMarginMm,
        dieWidthCm,
        dieHeightCm,
        dieAreaCm2,
        effectiveDpi,
        isSafeMarginOk,
        isDieAreaOk,
        isInsideLid,
    };
}

export function evaluatePreflight(
    product: MagneticBoxProduct,
    printMethod: PrintMethodId,
    artwork: ArtworkAsset,
    artworkWidthMm: number,
    offsetXMm: number,
    offsetYMm: number,
    zeefdrukKeepOriginal: boolean,
    rotationDeg = 0
): PreflightReport {
    const metrics = computePlacementMetrics(
        product,
        printMethod,
        artwork,
        artworkWidthMm,
        offsetXMm,
        offsetYMm,
        rotationDeg
    );
    const methodSpec = PRINT_METHODS[printMethod];
    const items: PreflightItem[] = [];

    // 1. Raster upload check
    if (artwork.isRaster) {
        items.push({
            code: 'RASTER_UPLOAD',
            severity: 'warning',
            messageNl: `Rasterbestand (${artwork.fileName}) gedetecteerd. Vectorisatie (.AI/.SVG via paco-vectorize) vereist vóór Stempel- of zeefdrukproductie.`,
            messageEn: `Raster upload (${artwork.fileName}) requires vectorization before Stempel or screen production.`,
        });

        if (metrics.effectiveDpi !== null && metrics.effectiveDpi < 300) {
            items.push({
                code: 'LOW_RESOLUTION',
                severity: metrics.effectiveDpi < 150 ? 'error' : 'warning',
                messageNl: `Lage resolutie: effectief ${metrics.effectiveDpi} DPI op ${metrics.artworkWidthMm.toFixed(0)} mm breedte (min. 300 DPI aanbevolen).`,
                messageEn: `Low resolution: ${metrics.effectiveDpi} effective DPI at placed width (300+ DPI recommended).`,
            });
        }
    }

    // 2. Out-of-bounds / Safe margin check
    if (!metrics.isInsideLid) {
        items.push({
            code: 'OUT_OF_BOUNDS',
            severity: 'error',
            messageNl: `Ontwerp valt buiten het deksel (${metrics.minEdgeMarginMm.toFixed(1)} mm). Verklein of centreer het logo.`,
            messageEn: `Artwork extends past lid edge (${metrics.minEdgeMarginMm.toFixed(1)} mm).`,
        });
    } else if (!metrics.isSafeMarginOk) {
        items.push({
            code: 'SAFE_MARGIN_VIOLATION',
            severity: 'error',
            messageNl: `Veiligheidsmarge geschonden: kleinste randafstand is ${metrics.minEdgeMarginMm.toFixed(1)} mm (min. ${metrics.requiredMarginMm} mm vereist voor ${methodSpec.labelNl}; geen afloop mogelijk).`,
            messageEn: `Safe margin violation: ${metrics.minEdgeMarginMm.toFixed(1)} mm edge clearance (min ${metrics.requiredMarginMm} mm required; full bleed not possible).`,
        });
    }

    // 3. Foil / Deboss 250 cm² die area check (including 3 cm die margin)
    if (methodSpec.maxDieAreaCm2 !== null && !metrics.isDieAreaOk) {
        items.push({
            code: 'DIE_AREA_EXCEEDED',
            severity: 'error',
            messageNl: `Stempeloppervlak ${metrics.dieAreaCm2.toFixed(1)} cm² (${metrics.dieWidthCm.toFixed(1)} × ${metrics.dieHeightCm.toFixed(1)} cm incl. 3 cm marge) overschrijdt max. ${methodSpec.maxDieAreaCm2} cm² — voorafgaande goedkeuring vereist.`,
            messageEn: `Die area ${metrics.dieAreaCm2.toFixed(1)} cm² (incl. 3 cm margin) exceeds ${methodSpec.maxDieAreaCm2} cm² limit — prior approval required.`,
        });
    }

    // 4. Screen printing original colour warning
    if (printMethod === 'zeefdruk' && zeefdrukKeepOriginal) {
        items.push({
            code: 'PMS_CONVERSION_NEEDED',
            severity: 'info',
            messageNl: 'Originele klantkleuren gekozen bij Zeefdruk — exacte omzetting naar max. 2 PMS-codes vereist voor productie.',
            messageEn: 'Original client colours selected for Screen Printing — exact matching to max 2 PMS codes required.',
        });
    }

    if (items.length === 0) {
        items.push({
            code: 'PREFLIGHT_OK',
            severity: 'ok',
            messageNl: 'Alle technische controles geslaagd: vectordata, randmarges en stempel/druklimieten zijn in orde.',
            messageEn: 'All pre-flight checks passed: vector artwork, safe margins, and print constraints satisfied.',
        });
    }

    return {
        metrics,
        items,
        hasErrors: items.some((i) => i.severity === 'error'),
        hasWarnings: items.some((i) => i.severity === 'warning'),
    };
}

/**
 * Computes maximum aspect-preserving width (mm) that satisfies BOTH safe edge margins
 * and (when applicable) the 250 cm² die area rule: (w_cm + 3) * (h_cm + 3) <= 250.
 */
export function computeMaxSafeWidthMm(
    product: MagneticBoxProduct,
    printMethod: PrintMethodId,
    aspectRatio: number,
    rotationDeg = 0
): number {
    const spec = PRINT_METHODS[printMethod];
    const safeAspect = Math.max(0.1, aspectRatio);
    const rad = (rotationDeg * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const kW = Math.max(0.05, absCos + absSin / safeAspect);
    const kH = Math.max(0.05, absSin + absCos / safeAspect);

    const maxWByMargin = Math.max(10, (product.widthMm - 2 * spec.safeMarginMm) / kW);
    const maxHByMargin = Math.max(10, (product.depthMm - 2 * spec.safeMarginMm) / kH);
    let maxW = Math.min(maxWByMargin, maxHByMargin);

    if (spec.maxDieAreaCm2 !== null) {
        // Solve (w_cm * kW + dieMarginCm) * (w_cm * kH + dieMarginCm) <= maxDieAreaCm2
        const a = kW * kH;
        const b = spec.dieMarginCm * (kW + kH);
        const c = spec.dieMarginCm * spec.dieMarginCm - spec.maxDieAreaCm2;
        const disc = b * b - 4 * a * c;
        if (disc > 0) {
            const maxWCm = (-b + Math.sqrt(disc)) / (2 * a);
            maxW = Math.min(maxW, Math.max(10, maxWCm * 10));
        }
    }

    return Math.floor(maxW * 10) / 10;
}

/**
 * Computes the maximum artwork width (mm) that fits right up to the safe printable
 * edge margins (ignoring the 250 cm² die-area cap), accounting for current rotation.
 */
export function computeMaxEdgeWidthMm(
    product: MagneticBoxProduct,
    printMethod: PrintMethodId,
    aspectRatio: number,
    rotationDeg = 0
): number {
    const spec = PRINT_METHODS[printMethod];
    const safeAspect = Math.max(0.1, aspectRatio);
    const rad = (rotationDeg * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const kW = Math.max(0.05, absCos + absSin / safeAspect);
    const kH = Math.max(0.05, absSin + absCos / safeAspect);

    const maxWByMargin = Math.max(10, (product.widthMm - 2 * spec.safeMarginMm) / kW);
    const maxHByMargin = Math.max(10, (product.depthMm - 2 * spec.safeMarginMm) / kH);
    const maxW = Math.min(maxWByMargin, maxHByMargin);
    return Math.floor(maxW * 10) / 10;
}
