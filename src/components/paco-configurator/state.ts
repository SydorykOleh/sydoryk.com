import {
    FOIL_PRESETS,
    PRODUCTS,
    PRINT_METHODS,
    PMS_SWATCHES,
    PROOF_PRESETS,
    type FoilPresetId,
    type MagneticBoxProduct,
    type PrintMethodId,
    type PrintZone,
} from './catalog';
import {
    createSampleArtwork,
    restoreArtworkFromDataUrl,
    type ArtworkAsset,
    type SampleSetId,
    type TraceSourcePayload,
} from './artwork-processor';
import {
    computeMaxEdgeWidthMm,
    computeMaxSafeWidthMm,
    computeRotatedBoundsMm,
    evaluatePreflight,
    type PreflightReport,
} from './preflight';

const STORAGE_KEY = 'paco_configurator_state_v2';
const MAX_LOCALSTORAGE_DATAURL_LEN = 1_500_000;

export type ProofLayoutStyle = 'classic' | 'modern' | 'editorial';

export interface SerializedArtwork {
    isSample: boolean;
    sampleId?: SampleSetId;
    sampleZone?: PrintZone;
    fileName: string;
    isRaster: boolean;
    mimeType: string;
    naturalWidth: number;
    naturalHeight: number;
    dataUrl?: string;
    traceSource?: TraceSourcePayload;
    pathCount?: number;
}

export interface SerializedZoneState {
    enabled: boolean;
    artwork: SerializedArtwork | null;
    artworkWidthMm: number;
    offsetXMm: number;
    offsetYMm: number;
    rotationDeg?: number;
    printMethod?: PrintMethodId;
    foilPrimary?: FoilPresetId;
    foilSecondary?: FoilPresetId | null;
    zeefdrukPmsPrimary?: string;
    zeefdrukPmsSecondary?: string | null;
    zeefdrukCustomHex?: string;
    zeefdrukKeepOriginal?: boolean;
}

export interface SerializedConfiguratorState {
    schema: 'paco-state-v2' | 'paco-state-v3';
    schemaVersion: '3.0';
    proofVersion: number;
    proofStyle?: ProofLayoutStyle;
    savedAt: string;
    language: ConfiguratorLang;
    productRef: '9367' | '8191' | '9410';
    printZone: PrintZone;
    printMethod: PrintMethodId;
    foilPrimary: FoilPresetId;
    foilSecondary: FoilPresetId | null;
    zeefdrukPmsPrimary: string;
    zeefdrukPmsSecondary: string | null;
    zeefdrukCustomHex: string;
    zeefdrukKeepOriginal: boolean;
    showDimensions: boolean;
    showBorderMargins?: boolean;
    showArtworkSize?: boolean;
    zones: Record<PrintZone, SerializedZoneState>;
}

export type ConfiguratorLang = 'nl' | 'en';

export interface ZoneDesignState {
    enabled: boolean;
    artwork: ArtworkAsset | null;
    artworkWidthMm: number;
    offsetXMm: number;
    offsetYMm: number;
    rotationDeg: number;
    printMethod: PrintMethodId;
    foilPrimary: FoilPresetId;
    foilSecondary: FoilPresetId | null;
    zeefdrukPmsPrimary: string;
    zeefdrukPmsSecondary: string | null;
    zeefdrukCustomHex: string;
    zeefdrukKeepOriginal: boolean;
}

export interface ConfiguratorStateData {
    language: ConfiguratorLang;
    productRef: '9367' | '8191' | '9410';
    printZone: PrintZone;
    printMethod: PrintMethodId;
    foilPrimary: FoilPresetId;
    foilSecondary: FoilPresetId | null;
    zeefdrukPmsPrimary: string;
    zeefdrukPmsSecondary: string | null;
    zeefdrukCustomHex: string;
    zeefdrukKeepOriginal: boolean;
    lidOpenProgress: number;
    zones: Record<PrintZone, ZoneDesignState>;
    selectedDesign: boolean;
    showDimensions: boolean;
    showBorderMargins: boolean;
    showArtworkSize: boolean;
    version: number;
    proofStyle: ProofLayoutStyle;
}

export type StateChangeReason =
    | 'all'
    | 'zone'
    | 'placement'
    | 'placement-live'
    | 'placement-commit'
    | 'lid'
    | 'artwork'
    | 'material'
    | 'ui';
export type StateListener = (state: ConfiguratorStore, reason: StateChangeReason) => void;

function createEmptyZoneState(
    overrides?: Partial<
        Pick<
            ZoneDesignState,
            | 'printMethod'
            | 'foilPrimary'
            | 'foilSecondary'
            | 'zeefdrukPmsPrimary'
            | 'zeefdrukPmsSecondary'
            | 'zeefdrukCustomHex'
            | 'zeefdrukKeepOriginal'
        >
    >
): ZoneDesignState {
    return {
        enabled: false,
        artwork: null,
        artworkWidthMm: 110,
        offsetXMm: 0,
        offsetYMm: 0,
        rotationDeg: 0,
        printMethod: overrides?.printMethod ?? 'foliedruk',
        foilPrimary: overrides?.foilPrimary ?? 'goudfolie',
        foilSecondary: overrides?.foilSecondary ?? null,
        zeefdrukPmsPrimary: overrides?.zeefdrukPmsPrimary ?? PMS_SWATCHES[0].code,
        zeefdrukPmsSecondary: overrides?.zeefdrukPmsSecondary ?? null,
        zeefdrukCustomHex: overrides?.zeefdrukCustomHex ?? PMS_SWATCHES[0].hex,
        zeefdrukKeepOriginal: overrides?.zeefdrukKeepOriginal ?? false,
    };
}

export class ConfiguratorStore {
    data: ConfiguratorStateData;
    private listeners: Set<StateListener> = new Set();
    private persistTimer: number | null = null;
    private isHydrating = false;
    private persistEnabled = true;

    constructor() {
        this.data = {
            language: 'en',
            productRef: '9367',
            printZone: 'outside_lid',
            printMethod: 'foliedruk',
            foilPrimary: 'goudfolie',
            foilSecondary: null,
            zeefdrukPmsPrimary: PMS_SWATCHES[0].code,
            zeefdrukPmsSecondary: null,
            zeefdrukCustomHex: PMS_SWATCHES[0].hex,
            zeefdrukKeepOriginal: false,
            lidOpenProgress: 0,
            zones: {
                outside_lid: {
                    ...createEmptyZoneState(),
                    enabled: true,
                },
                inside_lid: createEmptyZoneState(),
            },
            selectedDesign: false,
            showDimensions: true,
            showBorderMargins: true,
            showArtworkSize: true,
            version: 1,
            proofStyle: 'classic',
        };
    }

    setPersistenceEnabled(enabled: boolean): void {
        this.persistEnabled = enabled;
        if (!enabled && this.persistTimer !== null && typeof window !== 'undefined') {
            window.clearTimeout(this.persistTimer);
            this.persistTimer = null;
        }
    }

    async init(options?: {
        initialState?: SerializedConfiguratorState | null;
        disablePersistence?: boolean;
    }): Promise<void> {
        if (options?.disablePersistence) {
            this.setPersistenceEnabled(false);
        }

        let restored = false;
        if (options?.initialState) {
            try {
                restored = await this.importSerializedState(
                    JSON.stringify(options.initialState),
                    { silentNotify: true }
                );
            } catch {
                restored = false;
            }
        }

        if (!restored) {
            try {
                const raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
                if (raw) {
                    restored = await this.importSerializedState(raw, { silentNotify: true });
                }
            } catch {
                restored = false;
            }
        }

        if (!restored) {
            const sample = await createSampleArtwork();
            this.data.zones.outside_lid.enabled = true;
            this.data.zones.outside_lid.artwork = sample;
            this.fitDefaultArtwork('outside_lid');
        }
        this.syncTopLevelMirrorFromActiveZone();
        this.notify('all');
    }

    get product(): MagneticBoxProduct {
        return PRODUCTS[this.data.productRef];
    }

    get activeZone(): ZoneDesignState {
        return this.data.zones[this.data.printZone];
    }

    get printMethod(): PrintMethodId {
        return this.activeZone.printMethod;
    }

    getZoneDesign(zone: PrintZone): ZoneDesignState {
        return this.data.zones[zone];
    }

    hasActiveDesign(zone: PrintZone): boolean {
        const z = this.data.zones[zone];
        return z.enabled && z.artwork !== null;
    }

    getActiveZones(): PrintZone[] {
        const order: PrintZone[] = ['outside_lid', 'inside_lid'];
        return order.filter((z) => this.hasActiveDesign(z));
    }

    zoneNeedsStempel(zone: PrintZone): boolean {
        const z = this.data.zones[zone];
        return (
            this.hasActiveDesign(zone) &&
            (z.printMethod === 'foliedruk' || z.printMethod === 'diepdruk')
        );
    }

    getStempelZones(): PrintZone[] {
        return this.getActiveZones().filter((z) => this.zoneNeedsStempel(z));
    }

    needsStempel(): boolean {
        const active = this.getActiveZones();
        if (active.length === 0) {
            const m = this.activeZone.printMethod;
            return m === 'foliedruk' || m === 'diepdruk';
        }
        return this.getStempelZones().length > 0;
    }

    private syncTopLevelMirrorFromActiveZone(): void {
        const z = this.activeZone;
        this.data.printMethod = z.printMethod;
        this.data.foilPrimary = z.foilPrimary;
        this.data.foilSecondary = z.foilSecondary;
        this.data.zeefdrukPmsPrimary = z.zeefdrukPmsPrimary;
        this.data.zeefdrukPmsSecondary = z.zeefdrukPmsSecondary;
        this.data.zeefdrukCustomHex = z.zeefdrukCustomHex;
        this.data.zeefdrukKeepOriginal = z.zeefdrukKeepOriginal;
    }

    getPreflightForZone(zone: PrintZone): PreflightReport | null {
        const z = this.data.zones[zone];
        if (!z.enabled || !z.artwork) return null;
        return evaluatePreflight(
            this.product,
            z.printMethod,
            z.artwork,
            z.artworkWidthMm,
            z.offsetXMm,
            z.offsetYMm,
            z.zeefdrukKeepOriginal,
            z.rotationDeg
        );
    }

    get preflight(): PreflightReport | null {
        return this.getPreflightForZone(this.data.printZone);
    }

    get allZonePreflights(): Record<PrintZone, PreflightReport | null> {
        return {
            outside_lid: this.getPreflightForZone('outside_lid'),
            inside_lid: this.getPreflightForZone('inside_lid'),
        };
    }

    subscribe(listener: StateListener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private notify(reason: StateChangeReason): void {
        for (const listener of this.listeners) {
            listener(this, reason);
        }
        if (this.persistEnabled && !this.isHydrating && reason !== 'lid' && reason !== 'placement-live') {
            this.schedulePersist();
        }
    }

    private schedulePersist(): void {
        if (!this.persistEnabled || typeof window === 'undefined') return;
        if (this.persistTimer !== null) {
            window.clearTimeout(this.persistTimer);
        }
        this.persistTimer = window.setTimeout(() => {
            this.persistTimer = null;
            this.saveToLocalStorage();
        }, 200);
    }

    saveToLocalStorage(): void {
        if (!this.persistEnabled || typeof window === 'undefined') return;
        try {
            const payload = this.exportSerializedState(MAX_LOCALSTORAGE_DATAURL_LEN);
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        } catch {
            // Quota exceeded or private browsing — try saving without large raster dataUrls
            try {
                const compact = this.exportSerializedState(0);
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
            } catch {
                // ignore
            }
        }
    }

    exportSerializedState(maxDataUrlLen = 6_000_000): SerializedConfiguratorState {
        this.syncTopLevelMirrorFromActiveZone();
        const serializeZone = (zoneId: PrintZone): SerializedZoneState => {
            const z = this.data.zones[zoneId];
            let artwork: SerializedArtwork | null = null;
            if (z.artwork) {
                const canEmbed =
                    !z.artwork.isSample &&
                    z.artwork.dataUrl &&
                    z.artwork.dataUrl.length <= maxDataUrlLen;
                const canEmbedTrace =
                    z.artwork.traceSource &&
                    z.artwork.traceSource.dataUrl.length <= maxDataUrlLen;
                artwork = {
                    isSample: z.artwork.isSample,
                    ...(z.artwork.sampleId ? { sampleId: z.artwork.sampleId } : {}),
                    ...(z.artwork.sampleZone ? { sampleZone: z.artwork.sampleZone } : {}),
                    fileName: z.artwork.fileName,
                    isRaster: z.artwork.isRaster,
                    mimeType: z.artwork.mimeType,
                    naturalWidth: z.artwork.naturalWidth,
                    naturalHeight: z.artwork.naturalHeight,
                    ...(z.artwork.pathCount !== undefined ? { pathCount: z.artwork.pathCount } : {}),
                    ...(canEmbed ? { dataUrl: z.artwork.dataUrl } : {}),
                    ...(canEmbedTrace ? { traceSource: z.artwork.traceSource } : {}),
                };
            }
            return {
                enabled: z.enabled,
                artwork,
                artworkWidthMm: z.artworkWidthMm,
                offsetXMm: z.offsetXMm,
                offsetYMm: z.offsetYMm,
                rotationDeg: z.rotationDeg,
                printMethod: z.printMethod,
                foilPrimary: z.foilPrimary,
                foilSecondary: z.foilSecondary,
                zeefdrukPmsPrimary: z.zeefdrukPmsPrimary,
                zeefdrukPmsSecondary: z.zeefdrukPmsSecondary,
                zeefdrukCustomHex: z.zeefdrukCustomHex,
                zeefdrukKeepOriginal: z.zeefdrukKeepOriginal,
            };
        };

        return {
            schema: 'paco-state-v3',
            schemaVersion: '3.0',
            proofVersion: this.data.version,
            proofStyle: this.data.proofStyle,
            savedAt: new Date().toISOString(),
            language: this.data.language,
            productRef: this.data.productRef,
            printZone: this.data.printZone,
            printMethod: this.data.printMethod,
            foilPrimary: this.data.foilPrimary,
            foilSecondary: this.data.foilSecondary,
            zeefdrukPmsPrimary: this.data.zeefdrukPmsPrimary,
            zeefdrukPmsSecondary: this.data.zeefdrukPmsSecondary,
            zeefdrukCustomHex: this.data.zeefdrukCustomHex,
            zeefdrukKeepOriginal: this.data.zeefdrukKeepOriginal,
            showDimensions: this.data.showBorderMargins || this.data.showArtworkSize,
            showBorderMargins: this.data.showBorderMargins,
            showArtworkSize: this.data.showArtworkSize,
            zones: {
                outside_lid: serializeZone('outside_lid'),
                inside_lid: serializeZone('inside_lid'),
            },
        };
    }

    async importSerializedState(
        rawJson: string,
        opts?: { silentNotify?: boolean }
    ): Promise<boolean> {
        let parsed: any;
        try {
            parsed = JSON.parse(rawJson);
        } catch {
            return false;
        }
        if (!parsed || typeof parsed !== 'object') return false;

        this.isHydrating = true;
        try {
            if (parsed.schema === 'paco-state-v2' || parsed.schema === 'paco-state-v3' || parsed.schemaVersion === '3.0') {
                if (typeof parsed.proofVersion === 'number' && parsed.proofVersion >= 1) {
                    this.data.version = Math.round(parsed.proofVersion);
                } else if (typeof parsed.version === 'number' && parsed.version >= 1) {
                    this.data.version = Math.round(parsed.version);
                }
                if (
                    parsed.proofStyle === 'classic' ||
                    parsed.proofStyle === 'modern' ||
                    parsed.proofStyle === 'editorial'
                ) {
                    this.data.proofStyle = parsed.proofStyle;
                }
                if (parsed.language === 'nl' || parsed.language === 'en') {
                    this.data.language = parsed.language;
                } else {
                    this.data.language = 'en';
                }
                if (parsed.productRef && PRODUCTS[parsed.productRef as keyof typeof PRODUCTS]) {
                    this.data.productRef = parsed.productRef;
                }
                if (parsed.printZone === 'outside_lid' || parsed.printZone === 'inside_lid') {
                    this.data.printZone = parsed.printZone;
                }

                const fallbackMethod: PrintMethodId =
                    parsed.printMethod &&
                    PRINT_METHODS[parsed.printMethod as keyof typeof PRINT_METHODS]
                        ? parsed.printMethod
                        : 'foliedruk';
                const fallbackFoilPrimary: FoilPresetId =
                    parsed.foilPrimary &&
                    FOIL_PRESETS[parsed.foilPrimary as keyof typeof FOIL_PRESETS]
                        ? parsed.foilPrimary
                        : 'goudfolie';
                const fallbackFoilSecondary: FoilPresetId | null =
                    parsed.foilSecondary &&
                    FOIL_PRESETS[parsed.foilSecondary as keyof typeof FOIL_PRESETS]
                        ? parsed.foilSecondary
                        : null;
                const fallbackPmsPrimary =
                    typeof parsed.zeefdrukPmsPrimary === 'string'
                        ? parsed.zeefdrukPmsPrimary
                        : PMS_SWATCHES[0].code;
                const fallbackPmsSecondary =
                    typeof parsed.zeefdrukPmsSecondary === 'string'
                        ? parsed.zeefdrukPmsSecondary
                        : null;
                const fallbackCustomHex =
                    typeof parsed.zeefdrukCustomHex === 'string'
                        ? parsed.zeefdrukCustomHex
                        : PMS_SWATCHES[0].hex;
                const fallbackKeepOriginal = Boolean(parsed.zeefdrukKeepOriginal);

                const fallbackDims =
                    typeof parsed.showDimensions === 'boolean' ? parsed.showDimensions : true;
                this.data.showBorderMargins =
                    typeof parsed.showBorderMargins === 'boolean'
                        ? parsed.showBorderMargins
                        : fallbackDims;
                this.data.showArtworkSize =
                    typeof parsed.showArtworkSize === 'boolean'
                        ? parsed.showArtworkSize
                        : fallbackDims;
                this.data.showDimensions =
                    this.data.showBorderMargins || this.data.showArtworkSize;

                for (const zoneId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
                    const sz = parsed.zones?.[zoneId];
                    const zoneFinishFallback = {
                        printMethod: fallbackMethod,
                        foilPrimary: fallbackFoilPrimary,
                        foilSecondary: fallbackFoilSecondary,
                        zeefdrukPmsPrimary: fallbackPmsPrimary,
                        zeefdrukPmsSecondary: fallbackPmsSecondary,
                        zeefdrukCustomHex: fallbackCustomHex,
                        zeefdrukKeepOriginal: fallbackKeepOriginal,
                    };
                    if (!sz) {
                        this.data.zones[zoneId] = createEmptyZoneState(zoneFinishFallback);
                        continue;
                    }
                    let art: ArtworkAsset | null = null;
                    if (sz.enabled && sz.artwork) {
                        if (sz.artwork.isSample) {
                            art = await createSampleArtwork(
                                sz.artwork.sampleId || 'atelier-nord',
                                sz.artwork.sampleZone || zoneId
                            );
                        } else if (sz.artwork.dataUrl) {
                            try {
                                art = await restoreArtworkFromDataUrl({
                                    fileName: sz.artwork.fileName || 'artwork',
                                    isRaster: Boolean(sz.artwork.isRaster),
                                    mimeType: sz.artwork.mimeType || 'image/png',
                                    naturalWidth: Number(sz.artwork.naturalWidth) || 800,
                                    naturalHeight: Number(sz.artwork.naturalHeight) || 600,
                                    dataUrl: sz.artwork.dataUrl,
                                    traceSource: sz.artwork.traceSource,
                                    pathCount: sz.artwork.pathCount,
                                });
                            } catch {
                                art = null;
                            }
                        }
                    }
                    const zoneMethod: PrintMethodId =
                        sz.printMethod &&
                        PRINT_METHODS[sz.printMethod as keyof typeof PRINT_METHODS]
                            ? sz.printMethod
                            : fallbackMethod;
                    const zoneFoilPrimary: FoilPresetId =
                        sz.foilPrimary &&
                        FOIL_PRESETS[sz.foilPrimary as keyof typeof FOIL_PRESETS]
                            ? sz.foilPrimary
                            : fallbackFoilPrimary;
                    const zoneFoilSecondary: FoilPresetId | null =
                        'foilSecondary' in sz
                            ? sz.foilSecondary &&
                              FOIL_PRESETS[sz.foilSecondary as keyof typeof FOIL_PRESETS]
                                ? sz.foilSecondary
                                : null
                            : fallbackFoilSecondary;
                    const zonePmsPrimary =
                        typeof sz.zeefdrukPmsPrimary === 'string'
                            ? sz.zeefdrukPmsPrimary
                            : fallbackPmsPrimary;
                    const zonePmsSecondary =
                        'zeefdrukPmsSecondary' in sz
                            ? typeof sz.zeefdrukPmsSecondary === 'string'
                                ? sz.zeefdrukPmsSecondary
                                : null
                            : fallbackPmsSecondary;
                    const zoneCustomHex =
                        typeof sz.zeefdrukCustomHex === 'string'
                            ? sz.zeefdrukCustomHex
                            : fallbackCustomHex;
                    const zoneKeepOriginal =
                        typeof sz.zeefdrukKeepOriginal === 'boolean'
                            ? sz.zeefdrukKeepOriginal
                            : fallbackKeepOriginal;

                    this.data.zones[zoneId] = {
                        enabled: Boolean(sz.enabled && art),
                        artwork: art,
                        artworkWidthMm: Number(sz.artworkWidthMm) || 110,
                        offsetXMm: Number(sz.offsetXMm) || 0,
                        offsetYMm: Number(sz.offsetYMm) || 0,
                        rotationDeg: Math.max(-180, Math.min(180, Math.round(Number(sz.rotationDeg) || 0))),
                        printMethod: zoneMethod,
                        foilPrimary: zoneFoilPrimary,
                        foilSecondary: zoneFoilSecondary === zoneFoilPrimary ? null : zoneFoilSecondary,
                        zeefdrukPmsPrimary: zonePmsPrimary,
                        zeefdrukPmsSecondary:
                            zonePmsSecondary && zonePmsSecondary !== zonePmsPrimary
                                ? zonePmsSecondary
                                : null,
                        zeefdrukCustomHex: zoneCustomHex,
                        zeefdrukKeepOriginal: zoneKeepOriginal,
                    };
                    if (art) this.clampOffsets(zoneId);
                }
                this.syncTopLevelMirrorFromActiveZone();
                this.data.selectedDesign = false;
                this.data.lidOpenProgress = this.data.printZone === 'inside_lid' ? 0.37 : 0;
            } else if (parsed.packageType === 'PacoSubmissionPackage') {
                const ref = parsed.product?.ref;
                if (ref && PRODUCTS[ref as keyof typeof PRODUCTS]) {
                    this.data.productRef = ref;
                }
                const fallbackMethod: PrintMethodId =
                    parsed.configuration?.printMethod &&
                    PRINT_METHODS[parsed.configuration.printMethod as keyof typeof PRINT_METHODS]
                        ? parsed.configuration.printMethod
                        : 'foliedruk';
                this.data.zones.outside_lid = createEmptyZoneState({ printMethod: fallbackMethod });
                this.data.zones.inside_lid = createEmptyZoneState({ printMethod: fallbackMethod });
                const pkgZones = Array.isArray(parsed.zones) ? parsed.zones : [];
                for (const pz of pkgZones) {
                    const zId = pz.printZone as PrintZone;
                    if (zId !== 'outside_lid' && zId !== 'inside_lid') continue;
                    const sample = await createSampleArtwork();
                    const zMethod: PrintMethodId =
                        pz.printMethod &&
                        PRINT_METHODS[pz.printMethod as keyof typeof PRINT_METHODS]
                            ? pz.printMethod
                            : fallbackMethod;
                    this.data.zones[zId] = {
                        ...createEmptyZoneState({ printMethod: zMethod }),
                        enabled: true,
                        artwork: sample,
                        artworkWidthMm: Number(pz.artwork?.placedWidthMm) || 110,
                        offsetXMm: Number(pz.artwork?.centerOffsetMm?.x) || 0,
                        offsetYMm: Number(pz.artwork?.centerOffsetMm?.y) || 0,
                        rotationDeg: Math.max(-180, Math.min(180, Math.round(Number(pz.artwork?.rotationDeg) || 0))),
                    };
                    this.clampOffsets(zId);
                }
                const firstActive = this.getActiveZones()[0] || 'outside_lid';
                this.data.printZone = firstActive;
                this.syncTopLevelMirrorFromActiveZone();
                this.data.selectedDesign = false;
                this.data.lidOpenProgress = firstActive === 'inside_lid' ? 0.37 : 0;
            } else {
                return false;
            }
        } finally {
            this.isHydrating = false;
        }

        if (!opts?.silentNotify) {
            this.saveToLocalStorage();
            this.notify('all');
        }
        return true;
    }

    async resetToDefault(): Promise<void> {
        if (typeof window !== 'undefined') {
            try {
                window.localStorage.removeItem(STORAGE_KEY);
            } catch {
                // ignore
            }
        }
        this.isHydrating = true;
        try {
            this.data.language = 'en';
            this.data.productRef = '9367';
            this.data.printZone = 'outside_lid';
            this.data.lidOpenProgress = 0;
            this.data.selectedDesign = false;
            this.data.showDimensions = true;
            this.data.showBorderMargins = true;
            this.data.showArtworkSize = true;
            this.data.version = 1;
            this.data.proofStyle = 'classic';
            this.data.zones.inside_lid = createEmptyZoneState();

            const sample = await createSampleArtwork();
            this.data.zones.outside_lid = {
                ...createEmptyZoneState(),
                enabled: true,
                artwork: sample,
            };
            this.fitDefaultArtwork('outside_lid');
            this.syncTopLevelMirrorFromActiveZone();
        } finally {
            this.isHydrating = false;
        }
        this.saveToLocalStorage();
        this.notify('all');
    }

    private fitDefaultArtwork(zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (!zone.artwork) return;
        const maxSafe = computeMaxSafeWidthMm(
            this.product,
            zone.printMethod,
            zone.artwork.aspectRatio,
            zone.rotationDeg
        );
        const target = Math.min(maxSafe * 0.85, this.product.widthMm * 0.62);
        zone.artworkWidthMm = Math.min(maxSafe, Math.floor(target * 10) / 10);
        zone.offsetXMm = 0;
        zone.offsetYMm = 0;
    }

    setLanguage(lang: ConfiguratorLang): void {
        if (this.data.language === lang) return;
        this.data.language = lang;
        this.notify('ui');
    }

    setProofVersion(v: number): void {
        const next = Math.max(1, Math.min(99, Math.round(v)));
        if (this.data.version === next) return;
        this.data.version = next;
        this.notify('ui');
    }

    setProofStyle(style: ProofLayoutStyle): void {
        if (this.data.proofStyle === style) return;
        this.data.proofStyle = style;
        this.notify('ui');
    }

    setSelectedDesign(selected: boolean): void {
        const canSelect = selected && this.hasActiveDesign(this.data.printZone);
        if (this.data.selectedDesign === canSelect) return;
        this.data.selectedDesign = canSelect;
        this.notify('ui');
    }

    setShowDimensions(v: boolean): void {
        if (this.data.showBorderMargins === v && this.data.showArtworkSize === v) return;
        this.data.showBorderMargins = v;
        this.data.showArtworkSize = v;
        this.data.showDimensions = v;
        this.notify('ui');
    }

    setShowBorderMargins(v: boolean): void {
        if (this.data.showBorderMargins === v) return;
        this.data.showBorderMargins = v;
        this.data.showDimensions = this.data.showBorderMargins || this.data.showArtworkSize;
        this.notify('ui');
    }

    setShowArtworkSize(v: boolean): void {
        if (this.data.showArtworkSize === v) return;
        this.data.showArtworkSize = v;
        this.data.showDimensions = this.data.showBorderMargins || this.data.showArtworkSize;
        this.notify('ui');
    }

    setProduct(ref: '9367' | '8191' | '9410'): void {
        if (this.data.productRef === ref) return;
        this.data.productRef = ref;
        for (const zoneId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
            const zone = this.data.zones[zoneId];
            if (zone.artwork) {
                const maxSafe = computeMaxSafeWidthMm(
                    this.product,
                    zone.printMethod,
                    zone.artwork.aspectRatio,
                    zone.rotationDeg
                );
                zone.artworkWidthMm = Math.min(zone.artworkWidthMm, maxSafe);
                this.clampOffsets(zoneId);
            }
        }
        this.notify('all');
    }

    setPrintZone(zone: PrintZone): void {
        if (this.data.printZone === zone) return;
        this.data.printZone = zone;
        this.data.selectedDesign = false;
        this.syncTopLevelMirrorFromActiveZone();
        if (zone === 'inside_lid') {
            this.data.lidOpenProgress = 0.37;
        } else if (zone === 'outside_lid' && this.data.lidOpenProgress > 0.25) {
            this.data.lidOpenProgress = 0;
        }
        this.notify('zone');
    }

    setPrintMethod(method: PrintMethodId, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (zone.printMethod === method) return;
        zone.printMethod = method;
        // Adjust smart PMS default when switching to Zeefdruk on dark substrates
        if (method === 'zeefdruk') {
            if (this.product.isDarkSubstrate && zone.zeefdrukPmsPrimary === 'PMS Black C') {
                zone.zeefdrukPmsPrimary = 'PMS White';
                zone.zeefdrukCustomHex = '#FFFFFF';
            }
        }
        if (zoneId === this.data.printZone) {
            this.syncTopLevelMirrorFromActiveZone();
        }
        this.notify('material');
    }

    setFoilPrimary(preset: FoilPresetId, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        zone.foilPrimary = preset;
        if (zone.foilSecondary === preset) {
            zone.foilSecondary = null;
        }
        if (zoneId === this.data.printZone) {
            this.syncTopLevelMirrorFromActiveZone();
        }
        this.notify('material');
    }

    toggleFoilSecondary(preset: FoilPresetId | null, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (preset === zone.foilPrimary || zone.foilSecondary === preset) {
            zone.foilSecondary = null;
        } else {
            zone.foilSecondary = preset;
        }
        if (zoneId === this.data.printZone) {
            this.syncTopLevelMirrorFromActiveZone();
        }
        this.notify('material');
    }

    setZeefdrukPms(code: string, hex: string, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        zone.zeefdrukPmsPrimary = code;
        zone.zeefdrukCustomHex = hex;
        zone.zeefdrukKeepOriginal = false;
        if (zoneId === this.data.printZone) {
            this.syncTopLevelMirrorFromActiveZone();
        }
        this.notify('material');
    }

    setZeefdrukSecondary(code: string | null, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        zone.zeefdrukPmsSecondary = code && code !== zone.zeefdrukPmsPrimary ? code : null;
        if (zoneId === this.data.printZone) {
            this.syncTopLevelMirrorFromActiveZone();
        }
        this.notify('material');
    }

    setZeefdrukKeepOriginal(keep: boolean, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        zone.zeefdrukKeepOriginal = keep;
        if (zoneId === this.data.printZone) {
            this.syncTopLevelMirrorFromActiveZone();
        }
        this.notify('material');
    }

    setLidOpenProgress(progress: number): void {
        const clamped = Math.max(0, Math.min(1, progress));
        if (Math.abs(clamped - this.data.lidOpenProgress) < 0.001) return;
        this.data.lidOpenProgress = clamped;
        this.notify('lid');
    }

    setArtwork(artwork: ArtworkAsset, zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        zone.enabled = true;
        zone.artwork = artwork;
        zone.rotationDeg = 0;
        this.fitDefaultArtwork(zoneId);
        if (zoneId === this.data.printZone) {
            this.data.selectedDesign = true;
        }
        this.notify('artwork');
    }

    clearZoneDesign(zoneId: PrintZone = this.data.printZone): void {
        const prev = this.data.zones[zoneId];
        this.data.zones[zoneId] = createEmptyZoneState({
            printMethod: prev.printMethod,
            foilPrimary: prev.foilPrimary,
            foilSecondary: prev.foilSecondary,
            zeefdrukPmsPrimary: prev.zeefdrukPmsPrimary,
            zeefdrukPmsSecondary: prev.zeefdrukPmsSecondary,
            zeefdrukCustomHex: prev.zeefdrukCustomHex,
            zeefdrukKeepOriginal: prev.zeefdrukKeepOriginal,
        });
        if (zoneId === this.data.printZone) {
            this.data.selectedDesign = false;
        }
        this.notify('artwork');
    }

    setArtworkWidthMm(
        widthMm: number,
        commit = false,
        zoneId: PrintZone = this.data.printZone
    ): void {
        const zone = this.data.zones[zoneId];
        if (!zone.enabled || !zone.artwork) return;
        const clamped = Math.max(15, Math.min(Math.round(this.product.widthMm * 1.5), widthMm));
        zone.artworkWidthMm = Math.round(clamped * 10) / 10;
        this.clampOffsets(zoneId);
        this.notify(commit ? 'placement-commit' : 'placement-live');
    }

    setArtworkRotationDeg(
        deg: number,
        commit = false,
        zoneId: PrintZone = this.data.printZone
    ): void {
        const zone = this.data.zones[zoneId];
        if (!zone.enabled || !zone.artwork) return;
        const clamped = Math.max(-180, Math.min(180, Math.round(deg)));
        zone.rotationDeg = clamped;
        this.clampOffsets(zoneId);
        this.notify(commit ? 'placement-commit' : 'placement-live');
    }

    setArtworkOffset(
        offsetXMm: number,
        offsetYMm: number,
        commit = false,
        zoneId: PrintZone = this.data.printZone
    ): void {
        const zone = this.data.zones[zoneId];
        if (!zone.enabled || !zone.artwork) return;
        zone.offsetXMm = Math.round(offsetXMm * 10) / 10;
        zone.offsetYMm = Math.round(offsetYMm * 10) / 10;
        this.clampOffsets(zoneId);
        this.notify(commit ? 'placement-commit' : 'placement-live');
    }

    setArtworkOffsets(
        offsetXMm: number,
        offsetYMm: number,
        zoneId: PrintZone = this.data.printZone
    ): void {
        this.setArtworkOffset(offsetXMm, offsetYMm, false, zoneId);
    }

    centerArtwork(zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (!zone.enabled || !zone.artwork) return;
        zone.offsetXMm = 0;
        zone.offsetYMm = 0;
        this.notify('placement-commit');
    }

    fitMaxSafe(zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (!zone.enabled || !zone.artwork) return;
        const maxSafe = computeMaxSafeWidthMm(
            this.product,
            zone.printMethod,
            zone.artwork.aspectRatio,
            zone.rotationDeg
        );
        zone.artworkWidthMm = maxSafe;
        zone.offsetXMm = 0;
        zone.offsetYMm = 0;
        this.notify('placement-commit');
    }

    fitMaxEdge(zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (!zone.enabled || !zone.artwork) return;
        const maxEdge = computeMaxEdgeWidthMm(
            this.product,
            zone.printMethod,
            zone.artwork.aspectRatio,
            zone.rotationDeg
        );
        zone.artworkWidthMm = maxEdge;
        zone.offsetXMm = 0;
        zone.offsetYMm = 0;
        this.notify('placement-commit');
    }

    async applyProofPreset(presetId: string): Promise<void> {
        const preset = PROOF_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;

        this.isHydrating = true;
        try {
            this.data.productRef = preset.productRef;
            const outsideFinish: Partial<ZoneDesignState> = {
                printMethod: preset.printMethod,
                ...(preset.foilPrimary
                    ? { foilPrimary: preset.foilPrimary, foilSecondary: null }
                    : {}),
                ...(preset.pmsCode && preset.pmsHex
                    ? {
                          zeefdrukPmsPrimary: preset.pmsCode,
                          zeefdrukCustomHex: preset.pmsHex,
                          zeefdrukPmsSecondary: null,
                          zeefdrukKeepOriginal: false,
                      }
                    : {}),
            };

            const insideMethod = preset.insidePrintMethod ?? preset.printMethod;
            const insideFoil = preset.insideFoilPrimary ?? preset.foilPrimary;
            const insidePmsCode = preset.insidePmsCode ?? preset.pmsCode;
            const insidePmsHex = preset.insidePmsHex ?? preset.pmsHex;
            const insideFinish: Partial<ZoneDesignState> = {
                printMethod: insideMethod,
                ...(insideFoil
                    ? { foilPrimary: insideFoil, foilSecondary: null }
                    : {}),
                ...(insidePmsCode && insidePmsHex
                    ? {
                          zeefdrukPmsPrimary: insidePmsCode,
                          zeefdrukCustomHex: insidePmsHex,
                          zeefdrukPmsSecondary: null,
                          zeefdrukKeepOriginal: false,
                      }
                    : {}),
            };

            this.data.zones.outside_lid = createEmptyZoneState(outsideFinish);
            this.data.zones.inside_lid = createEmptyZoneState(insideFinish);

            for (const zId of preset.zones) {
                const art = await createSampleArtwork(preset.sampleId, zId);
                const finish = zId === 'inside_lid' ? insideFinish : outsideFinish;
                const rotDeg =
                    zId === 'inside_lid'
                        ? preset.insideRotationDeg ?? 0
                        : preset.outsideRotationDeg ?? 0;
                const offX =
                    zId === 'inside_lid'
                        ? preset.insideOffsetXMm ?? 0
                        : preset.outsideOffsetXMm ?? 0;
                const offY =
                    zId === 'inside_lid'
                        ? preset.insideOffsetYMm ?? 0
                        : preset.outsideOffsetYMm ?? 0;

                this.data.zones[zId] = {
                    ...createEmptyZoneState(finish),
                    enabled: true,
                    artwork: art,
                    artworkWidthMm: 100,
                    rotationDeg: rotDeg,
                };
                this.fitDefaultArtwork(zId);
                if (offX !== 0 || offY !== 0) {
                    this.data.zones[zId].offsetXMm = offX;
                    this.data.zones[zId].offsetYMm = offY;
                    this.clampOffsets(zId);
                }
            }

            this.data.printZone = preset.zones[0] || 'outside_lid';
            this.syncTopLevelMirrorFromActiveZone();
            this.data.lidOpenProgress = this.data.printZone === 'inside_lid' ? 0.37 : 0;
            this.data.selectedDesign = false;
        } finally {
            this.isHydrating = false;
        }
        this.saveToLocalStorage();
        this.notify('all');
    }

    getOpdrukKleurLabelForZone(zoneId: PrintZone = this.data.printZone): string {
        const z = this.data.zones[zoneId];
        const m = z.printMethod;
        if (m === 'foliedruk') {
            const formatFoil = (p: FoilPresetId) =>
                p === 'witfolie'
                    ? 'Wit folie'
                    : p === 'zwartfolie'
                      ? 'Zwart folie'
                      : p === 'rosegoudfolie'
                        ? 'Roségoudfolie'
                        : `${p.charAt(0).toUpperCase()}${p.slice(1)}`;
            const label1 = formatFoil(z.foilPrimary);
            if (z.foilSecondary) {
                return `${label1} + ${formatFoil(z.foilSecondary)}`;
            }
            return label1;
        }
        if (m === 'diepdruk') {
            return 'Blind (Diepdruk / zonder inkt)';
        }
        if (m === 'zeefdruk') {
            if (z.zeefdrukKeepOriginal) {
                return 'Originele klantkleuren (PMS nog te bepalen)';
            }
            return z.zeefdrukPmsSecondary
                ? `${z.zeefdrukPmsPrimary} + ${z.zeefdrukPmsSecondary}`
                : z.zeefdrukPmsPrimary;
        }
        return 'Full Colour (CMYK / Mimaki LH-100 UV)';
    }

    getOpdrukKleurLabel(): string {
        const active = this.getActiveZones();
        if (active.length === 2) {
            const outLabel = this.getOpdrukKleurLabelForZone('outside_lid');
            const inLabel = this.getOpdrukKleurLabelForZone('inside_lid');
            if (outLabel === inLabel) return outLabel;
            return `Buitenkant: ${outLabel} | Binnenkant: ${inLabel}`;
        }
        const targetZone = active[0] ?? this.data.printZone;
        return this.getOpdrukKleurLabelForZone(targetZone);
    }

    getDruktechniekLabelForZone(zoneId: PrintZone = this.data.printZone): string {
        return PRINT_METHODS[this.data.zones[zoneId].printMethod].proofLabel;
    }

    getDruktechniekLabel(): string {
        const active = this.getActiveZones();
        if (active.length === 2) {
            const outMethod = this.data.zones.outside_lid.printMethod;
            const inMethod = this.data.zones.inside_lid.printMethod;
            if (outMethod === inMethod) {
                return PRINT_METHODS[outMethod].proofLabel;
            }
            return `Buitenkant: ${PRINT_METHODS[outMethod].labelNl} | Binnenkant: ${PRINT_METHODS[inMethod].labelNl}`;
        }
        const targetZone = active[0] ?? this.data.printZone;
        return this.getDruktechniekLabelForZone(targetZone);
    }

    private clampOffsets(zoneId: PrintZone = this.data.printZone): void {
        const zone = this.data.zones[zoneId];
        if (!zone.artwork) return;
        const hMm = zone.artworkWidthMm / Math.max(0.1, zone.artwork.aspectRatio);
        const { rotatedWidthMm, rotatedHeightMm } = computeRotatedBoundsMm(
            zone.artworkWidthMm,
            hMm,
            zone.rotationDeg || 0
        );
        // Keep at least 20% of the artwork overlapping the lid while allowing intentional overhang/bleed
        const maxOffX = Math.max(0, this.product.widthMm / 2 + rotatedWidthMm * 0.3);
        const maxOffY = Math.max(0, this.product.depthMm / 2 + rotatedHeightMm * 0.3);
        zone.offsetXMm = Math.max(-maxOffX, Math.min(maxOffX, zone.offsetXMm));
        zone.offsetYMm = Math.max(-maxOffY, Math.min(maxOffY, zone.offsetYMm));
    }
}
