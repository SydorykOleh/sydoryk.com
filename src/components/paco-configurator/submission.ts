import { PRINT_METHODS, PRINT_ZONES, type PrintZone } from './catalog';
import type { ConfiguratorStore } from './state';

export interface ZoneArtworkSubmission {
    printZone: PrintZone;
    printZoneLabel: string;
    printMethod: string;
    printMethodLabel: string;
    opdrukKleur: string;
    artwork: {
        fileName: string;
        isVector: boolean;
        sourcePixelDimensions: { width: number; height: number };
        effectiveDpiAtPlacedSize: number | null;
        placedWidthMm: number;
        placedHeightMm: number;
        rotationDeg: number;
        centerOffsetMm: { x: number; y: number };
        edgeMarginsMm: {
            top: number;
            bottom: number;
            left: number;
            right: number;
        };
        dieAreaCm2: number | null;
    };
    preflightWarnings: Array<{
        code: string;
        severity: string;
        messageNl: string;
        messageEn: string;
    }>;
}

export interface SubmissionPackage {
    schemaVersion: string;
    packageType: 'PacoSubmissionPackage';
    proofVersion: number;
    generatedAt: string;
    product: {
        ref: string;
        name: string;
        formatMm: string;
        materialBoard: string;
        paperColor: string;
        paperWeight: string;
        fscStatus: string;
    };
    configuration: {
        activeZones: PrintZone[];
        printZoneLabel: string;
        printMethod: string;
        printMethodLabel: string;
        opdrukKleur: string;
        safeMarginRequiredMm: number;
    };
    zones: ZoneArtworkSubmission[];
    preflightWarnings: Array<{
        zone: PrintZone;
        code: string;
        severity: string;
        messageNl: string;
        messageEn: string;
    }>;
    studioHandoff: {
        requiresManualVerification: boolean;
        recommendedDrukproefSlug: string;
    };
}

export function buildSubmissionPackage(store: ConfiguratorStore): SubmissionPackage {
    const product = store.product;
    const activeZones = store.getActiveZones();
    const primaryZoneId = activeZones[0] ?? store.data.printZone;
    const primaryMethod = store.data.zones[primaryZoneId].printMethod;
    const primaryMethodSpec = PRINT_METHODS[primaryMethod];

    const zoneSubmissions: ZoneArtworkSubmission[] = activeZones.map((zoneId) => {
        const zoneObj = PRINT_ZONES.find((z) => z.id === zoneId)!;
        const zoneState = store.data.zones[zoneId];
        const zoneMethodSpec = PRINT_METHODS[zoneState.printMethod];
        const art = zoneState.artwork!;
        const pf = store.getPreflightForZone(zoneId);
        const metrics = pf?.metrics;

        return {
            printZone: zoneId,
            printZoneLabel: `${zoneObj.labelNl} / ${zoneObj.labelEn}`,
            printMethod: zoneState.printMethod,
            printMethodLabel: zoneMethodSpec.proofLabel,
            opdrukKleur: store.getOpdrukKleurLabelForZone(zoneId),
            artwork: {
                fileName: art.fileName,
                isVector: !art.isRaster,
                sourcePixelDimensions: {
                    width: art.naturalWidth,
                    height: art.naturalHeight,
                },
                effectiveDpiAtPlacedSize: metrics?.effectiveDpi ?? null,
                placedWidthMm: metrics ? Number(metrics.artworkWidthMm.toFixed(1)) : 0,
                placedHeightMm: metrics ? Number(metrics.artworkHeightMm.toFixed(1)) : 0,
                rotationDeg: zoneState.rotationDeg || 0,
                centerOffsetMm: {
                    x: Number(zoneState.offsetXMm.toFixed(1)),
                    y: Number(zoneState.offsetYMm.toFixed(1)),
                },
                edgeMarginsMm: {
                    top: metrics ? Number(metrics.topMarginMm.toFixed(1)) : 0,
                    bottom: metrics ? Number(metrics.bottomMarginMm.toFixed(1)) : 0,
                    left: metrics ? Number(metrics.leftMarginMm.toFixed(1)) : 0,
                    right: metrics ? Number(metrics.rightMarginMm.toFixed(1)) : 0,
                },
                dieAreaCm2:
                    zoneMethodSpec.maxDieAreaCm2 !== null && metrics
                        ? Number(metrics.dieAreaCm2.toFixed(1))
                        : null,
            },
            preflightWarnings: (pf?.items || []).map((i) => ({
                code: i.code,
                severity: i.severity,
                messageNl: i.messageNl,
                messageEn: i.messageEn,
            })),
        };
    });

    const allWarnings = zoneSubmissions.flatMap((z) =>
        z.preflightWarnings.map((w) => ({
            zone: z.printZone,
            ...w,
        }))
    );

    const activeZoneLabels = zoneSubmissions.map((z) => z.printZoneLabel).join(' + ');
    const names = buildExportFilenames(store);
    const recommendedSlug = names.drukproefPdf.replace(/\.pdf$/i, '');

    return {
        schemaVersion: '3.0',
        packageType: 'PacoSubmissionPackage',
        proofVersion: store.data.version,
        generatedAt: new Date().toISOString(),
        product: {
            ref: product.ref,
            name: product.name,
            formatMm: product.formatMm,
            materialBoard: product.materialBoard,
            paperColor: product.colorName,
            paperWeight: product.paperWeight,
            fscStatus: product.fscStatus,
        },
        configuration: {
            activeZones,
            printZoneLabel: activeZoneLabels || 'Geen actieve drukzone / No active print zone',
            printMethod: primaryMethod,
            printMethodLabel: store.getDruktechniekLabel(),
            opdrukKleur: store.getOpdrukKleurLabel(),
            safeMarginRequiredMm: primaryMethodSpec.safeMarginMm,
        },
        zones: zoneSubmissions,
        preflightWarnings: allWarnings,
        studioHandoff: {
            requiresManualVerification: true,
            recommendedDrukproefSlug: recommendedSlug,
        },
    };
}

export interface ExportFilenames {
    dateCompact: string;
    versionTag: string;
    productSlug: string;
    designSlug: string;
    drukproefPdf: string;
    opstandPdf: string;
    stempelPdf: string;
    previewOutsidePng: string;
    previewInsidePng: string;
    zipPackage: string;
}

function sanitizeSlug(raw: string): string {
    return raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'Design';
}

export function buildExportFilenames(store: ConfiguratorStore): ExportFilenames {
    const now = new Date();
    const y = String(now.getFullYear());
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const dateCompact = `${y}${m}${d}`;

    const ver = Math.max(1, Math.round(store.data.version || 1));
    const versionTag = `v${String(ver).padStart(2, '0')}`;
    const ref = store.product.ref;
    const productSlug = sanitizeSlug(store.product.shortName);

    const primaryArt =
        store.data.zones.outside_lid.artwork ||
        store.data.zones.inside_lid.artwork ||
        null;
    const rawDesignName = primaryArt
        ? primaryArt.fileName
              .replace(/\.[^.]+$/, '')
              .replace(/-(Outside|Inside|traced)$/i, '')
        : store.product.shortName;
    const designSlug = sanitizeSlug(rawDesignName);

    return {
        dateCompact,
        versionTag,
        productSlug,
        designSlug,
        drukproefPdf: `DRUKPROEF-${ref}-${productSlug}-${versionTag}.pdf`,
        opstandPdf: `OPSTAND-${ref}-${productSlug}-${versionTag}.pdf`,
        stempelPdf: `STEMPEL-${ref}-${productSlug}-${versionTag}.pdf`,
        previewOutsidePng: '3D-Preview-Outside.png',
        previewInsidePng: '3D-Preview-Inside.png',
        zipPackage: `${dateCompact}-${ref}-${designSlug}-${versionTag}.zip`,
    };
}

export function triggerDownload(dataUrlOrBlob: string | Blob, filename: string): void {
    const a = document.createElement('a');
    if (typeof dataUrlOrBlob === 'string') {
        a.href = dataUrlOrBlob;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
    }
    const url = URL.createObjectURL(dataUrlOrBlob);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
