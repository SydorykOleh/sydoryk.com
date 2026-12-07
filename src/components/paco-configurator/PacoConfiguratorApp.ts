import {
    PMS_SWATCHES,
    PRINT_METHODS,
    PRINT_ZONES,
    PRODUCT_LIST,
    PRODUCTS,
    type FoilPresetId,
    type PrintMethodId,
    type PrintZone,
    type ProductRef,
} from './catalog';
import {
    DEFAULT_TRACE_SETTINGS,
    classifyUploadedFile,
    createSampleArtwork,
    createTracedVectorArtwork,
    loadRasterPreviewPayload,
    loadVectorArtworkFromFile,
    traceRasterDataUrlToSvg,
    type OriginalFilePayload,
    type SampleSetId,
    type TraceSettings,
} from './artwork-processor';
import { DrukproefCanvas2D } from './canvas2d';
import {
    dataUrlToUint8Array,
    decodeStateFromUrlHash,
    embedStateInPngDataUrl,
    encodeStateToUrlHash,
    extractStateFromFile,
} from './embedded-state';
import type { GeneratedPdfBundle, PdfDeliverableKind } from './pdf-export';
import { computeMaxEdgeWidthMm, computeMaxSafeWidthMm } from './preflight';
import {
    ConfiguratorStore,
    type ConfiguratorLang,
    type ProofLayoutStyle,
    type StateChangeReason,
} from './state';
import {
    buildExportFilenames,
    buildSubmissionPackage,
    triggerDownload,
} from './submission';
import {
    LIGHTING_PRESETS,
    Viewport3D,
    type LightingPresetId,
    type LightingSettings,
    type LoadProgressState,
    type MaterialSettings,
    type PostProcessingSettings,
    type ViewportStatus,
} from './viewport3d';
import { PMS_CATALOG, findNearestPms, searchPms } from './pms-catalog';
import { isFeatureEnabled, type ConfiguratorEdition } from './features';

export class PacoConfiguratorApp {
    private store: ConfiguratorStore;
    private viewport3d: Viewport3D;
    private canvas2d: DrukproefCanvas2D;
    private unsubscribe: (() => void) | null = null;
    private resizeHandler: () => void;
    private last3dOutsideUrl = '';
    private last3dInsideUrl = '';
    private pdfBundle: GeneratedPdfBundle | null = null;
    private pdfBlobUrls: Record<PdfDeliverableKind, string | null> = {
        drukproef: null,
        opstand: null,
        stempel: null,
    };
    private activePdfTab: PdfDeliverableKind = 'drukproef';
    private pdfGenTicket = 0;
    private wasReloadedFromProof = false;
    private activePresetId: string | null = null;
    private toastTimer: number | null = null;
    private vecDataUrl = '';
    private vecFileName = '';
    private vecOriginalFile: OriginalFilePayload | undefined = undefined;
    private vecSettings: TraceSettings = { ...DEFAULT_TRACE_SETTINGS };
    private vecPreviewTicket = 0;
    private isReviewMode = false;
    private isLockedReview = false;
    private heroView: '3d' | '2d' = '3d';
    private edition: ConfiguratorEdition = 'preview';
    private lidAutoPlay = false;
    private lidAutoPlayDir: 1 | -1 = 1;
    private lidAutoPlayRaf = 0;
    private lidAutoPlayLastTs = 0;
    private lidAutoPlayHoldMs = 0;
    private introPeekTimer: number | null = null;
    private introPeekRaf = 0;
    private introPeekCancelled = false;
    private disposed = false;
    private outsideClickHandler: ((e: MouseEvent) => void) | null = null;

    constructor() {
        const container3d = document.getElementById('paco-3d-container');
        const canvas2dEl = document.getElementById('paco-2d-canvas') as HTMLCanvasElement | null;
        if (!container3d || !canvas2dEl) {
            throw new Error('Paco configurator DOM containers not found.');
        }

        const rootEl = document.getElementById('paco-studio-root');
        this.edition = rootEl?.dataset.edition === 'studio' ? 'studio' : 'preview';

        this.store = new ConfiguratorStore();
        this.canvas2d = new DrukproefCanvas2D(canvas2dEl, this.store);
        this.viewport3d = new Viewport3D(
            container3d,
            this.store,
            (status) => this.updateViewportStatusUI(status),
            (loadState) => this.updateLoadProgressUI(loadState)
        );

        this.resizeHandler = () => {
            this.syncWorkspaceHeight();
            this.canvas2d.render();
            this.viewport3d.resize();
        };
        window.addEventListener('resize', this.resizeHandler);
    }

    private syncWorkspaceHeight(): void {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;
        const workspace = document.querySelector<HTMLElement>('.paco-workspace');
        if (!workspace) return;
        if (window.innerWidth <= 900) {
            workspace.style.removeProperty('--paco-workspace-h');
            return;
        }
        const docTop = Math.max(0, workspace.getBoundingClientRect().top + window.scrollY);
        const targetHeight = Math.max(520, Math.floor(window.innerHeight - docTop - 12));
        workspace.style.setProperty('--paco-workspace-h', `${targetHeight}px`);
    }

    async init(): Promise<void> {
        const params =
            typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const rawHash = typeof window !== 'undefined' ? window.location.hash : '';
        const modeParam = params?.get('mode');
        const lockParam = params?.get('locked') ?? params?.get('lock');
        this.isLockedReview = lockParam === '1' || lockParam === 'true';

        const hasProofHash = /(?:^|[#&])proof=/.test(rawHash);
        const decodedState = hasProofHash ? await decodeStateFromUrlHash(rawHash) : null;

        this.isReviewMode = modeParam === 'review' || (hasProofHash && modeParam !== 'editor');
        const disablePersistence = this.isReviewMode || Boolean(decodedState);

        await this.store.init({
            initialState: decodedState,
            disablePersistence,
        });
        this.bindControls();

        this.unsubscribe = this.store.subscribe((_store, reason) => {
            this.handleStateChange(reason);
        });

        this.applyReviewModeDOM(this.isReviewMode);
        this.syncAllUI();
        this.syncLightingUI(this.viewport3d.getLightingSettings());
        this.syncMaterialUI(this.viewport3d.getMaterialSettings());
        this.syncPostProcessingUI(this.viewport3d.getPostProcessingSettings());
        this.canvas2d.render();

        if (typeof document !== 'undefined' && document.fonts?.ready) {
            document.fonts.ready.then(() => {
                if (!this.disposed) this.canvas2d.render();
            });
        }

        await this.viewport3d.init();
        this.viewport3d.setControlsEnabled(this.heroView === '3d');
        this.viewport3d.resize();
        this.canvas2d.render();
        this.scheduleIntroLidPeek();
        if (hasProofHash && !decodedState) {
            const lang = this.store.data.language;
            this.showToast(
                lang === 'en'
                    ? 'Could not decode proof link; loaded default draft instead.'
                    : 'Kon proeflink niet decoderen; standaardconcept geladen.'
            );
        }
    }

    private handleStateChange(reason: StateChangeReason): void {
        if (reason === 'placement-live') {
            // Fast 60fps path during 2D drag / width slider scrub: skip 3D texture regeneration
            this.syncPlacementReadouts();
            this.canvas2d.render();
            return;
        }
        if (reason === 'all') {
            this.viewport3d.loadProductRig(this.store.product);
        } else if (
            reason === 'artwork' ||
            reason === 'material' ||
            reason === 'placement' ||
            reason === 'placement-commit'
        ) {
            // Yield 1 animation frame so clicked buttons/UI highlight immediately, then preview + Web Worker 2K
            requestAnimationFrame(() => {
                if (!this.disposed) {
                    this.viewport3d.updateLidTextures(false, true);
                }
            });
        }
        if (reason === 'all' || reason === 'lid' || reason === 'zone') {
            this.viewport3d.applyLidProgress(this.store.data.lidOpenProgress);
        }
        this.syncAllUI();
        this.canvas2d.render();
    }

    private bindControls(): void {
        // Language switcher (NL / EN)
        document.querySelectorAll<HTMLButtonElement>('[data-paco-lang]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const lang = btn.dataset.pacoLang as ConfiguratorLang;
                if (lang === 'nl' || lang === 'en') {
                    this.store.setLanguage(lang);
                }
            });
        });

        // Ref. nummer searchable autocomplete
        const refInput = document.getElementById('paco-ref-input') as HTMLInputElement | null;
        const refDropdown = document.getElementById('paco-ref-dropdown');
        const refWrap = document.getElementById('paco-ref-autocomplete');

        refInput?.addEventListener('focus', () => {
            refInput.select();
            this.renderRefDropdown('');
        });
        refInput?.addEventListener('input', () => {
            this.renderRefDropdown(refInput.value);
        });
        refInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (refDropdown) refDropdown.hidden = true;
                refInput.value = this.store.product.ref;
                refInput.blur();
                return;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                const cleaned = refInput.value.trim().toLowerCase().replace(/^ref\.?\s*/i, '');
                const exact = PRODUCT_LIST.find((p) => p.ref.toLowerCase() === cleaned);
                if (exact) {
                    this.activePresetId = null;
                    this.store.setProduct(exact.ref);
                    if (refDropdown) refDropdown.hidden = true;
                    refInput.blur();
                }
            }
        });
        refInput?.addEventListener('blur', () => {
            setTimeout(() => {
                if (this.disposed) return;
                if (refDropdown) refDropdown.hidden = true;
                refInput.value = this.store.product.ref;
            }, 120);
        });

        this.outsideClickHandler = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (refWrap && refDropdown && target && !refWrap.contains(target)) {
                refDropdown.hidden = true;
            }
        };
        document.addEventListener('click', this.outsideClickHandler);

        // Cascading product taxonomy dropdowns (Product Type, Subtype, Size, Color)
        const prodTypeSelect = document.getElementById('paco-prod-type') as HTMLSelectElement | null;
        const prodSubtypeSelect = document.getElementById('paco-prod-subtype') as HTMLSelectElement | null;
        const prodSizeSelect = document.getElementById('paco-prod-size') as HTMLSelectElement | null;
        const prodColorSelect = document.getElementById('paco-prod-color') as HTMLSelectElement | null;

        prodTypeSelect?.addEventListener('change', () => {
            const selectedType = prodTypeSelect.value;
            const cur = this.store.product;
            if (cur.productTypeEn === selectedType) return;
            const match = PRODUCT_LIST.find((p) => p.productTypeEn === selectedType);
            if (match) {
                this.activePresetId = null;
                this.store.setProduct(match.ref);
            }
        });

        prodSubtypeSelect?.addEventListener('change', () => {
            const selectedSubtype = prodSubtypeSelect.value;
            const cur = this.store.product;
            if (cur.subtypeEn === selectedSubtype) return;
            const match =
                PRODUCT_LIST.find(
                    (p) => p.productTypeEn === cur.productTypeEn && p.subtypeEn === selectedSubtype
                ) ?? PRODUCT_LIST.find((p) => p.subtypeEn === selectedSubtype);
            if (match) {
                this.activePresetId = null;
                this.store.setProduct(match.ref);
            }
        });

        prodSizeSelect?.addEventListener('change', () => {
            const selectedSize = prodSizeSelect.value;
            const cur = this.store.product;
            if (cur.sizeLabel === selectedSize) return;
            const byTypeAndSubtype = PRODUCT_LIST.filter(
                (p) =>
                    p.productTypeEn === cur.productTypeEn &&
                    p.subtypeEn === cur.subtypeEn &&
                    p.sizeLabel === selectedSize
            );
            const fallbackMatches = PRODUCT_LIST.filter((p) => p.sizeLabel === selectedSize);
            const match =
                byTypeAndSubtype.find((p) => p.colorNameEn === cur.colorNameEn) ??
                byTypeAndSubtype[0] ??
                fallbackMatches.find((p) => p.colorNameEn === cur.colorNameEn) ??
                fallbackMatches[0];
            if (match) {
                this.activePresetId = null;
                this.store.setProduct(match.ref);
            }
        });

        prodColorSelect?.addEventListener('change', () => {
            const selectedColor = prodColorSelect.value;
            const cur = this.store.product;
            if (cur.colorNameEn === selectedColor) return;
            const byParent = PRODUCT_LIST.filter(
                (p) =>
                    p.productTypeEn === cur.productTypeEn &&
                    p.subtypeEn === cur.subtypeEn &&
                    p.sizeLabel === cur.sizeLabel &&
                    p.colorNameEn === selectedColor
            );
            const fallbackMatches = PRODUCT_LIST.filter((p) => p.colorNameEn === selectedColor);
            const match =
                byParent[0] ??
                fallbackMatches.find(
                    (p) => p.productTypeEn === cur.productTypeEn && p.subtypeEn === cur.subtypeEn
                ) ??
                fallbackMatches[0];
            if (match) {
                this.activePresetId = null;
                this.store.setProduct(match.ref);
            }
        });

        // Print zone selector
        document.querySelectorAll<HTMLButtonElement>('[data-paco-zone]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const zone = btn.dataset.pacoZone as PrintZone;
                if (zone) {
                    this.store.setPrintZone(zone);
                }
            });
        });

        // Print method selector
        document.querySelectorAll<HTMLButtonElement>('[data-paco-method]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const method = btn.dataset.pacoMethod as PrintMethodId;
                if (method) {
                    this.activePresetId = null;
                    this.store.setPrintMethod(method);
                }
            });
        });

        // Foil colour select
        const foilSelect = document.getElementById('paco-foil-select') as HTMLSelectElement | null;
        foilSelect?.addEventListener('change', () => {
            const foil = foilSelect.value as FoilPresetId;
            if (foil) {
                this.activePresetId = null;
                this.store.setFoilPrimary(foil);
            }
        });

        // Zeefdruk PMS select + PMS / #HEX lookup + colour picker
        const pmsSelect = document.getElementById('paco-pms-select') as HTMLSelectElement | null;
        pmsSelect?.addEventListener('change', () => {
            const code = pmsSelect.value;
            if (!code) return;
            const swatch = PMS_SWATCHES.find((s) => s.code === code);
            const catalogEntry = PMS_CATALOG.find((c) => c.code === code);
            const hex =
                swatch?.hex ||
                catalogEntry?.hex ||
                this.store.activeZone.zeefdrukCustomHex ||
                '#FFFFFF';
            this.activePresetId = null;
            this.store.setZeefdrukPms(code, hex);
        });

        const pmsLookupInput = document.getElementById('paco-pms-lookup') as HTMLInputElement | null;
        const customPmsHex = document.getElementById('paco-custom-pms-hex') as HTMLInputElement | null;
        const applyNearestPmsBtn = document.getElementById('paco-apply-nearest-pms');

        const parseHexInput = (raw: string): string | null => {
            const clean = raw.trim();
            const match = clean.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
            if (!match) return null;
            // Only treat 3-char strings as hex when prefixed with '#' so e.g. "286" searches PMS 286!
            if (match[1].length === 3 && !clean.startsWith('#')) return null;
            const body =
                match[1].length === 3
                    ? match[1]
                          .split('')
                          .map((c) => c + c)
                          .join('')
                    : match[1];
            return '#' + body.toUpperCase();
        };

        pmsLookupInput?.addEventListener('input', () => {
            const hexMatch = parseHexInput(pmsLookupInput.value);
            if (hexMatch) {
                if (customPmsHex) customPmsHex.value = hexMatch;
                this.syncNearestPmsMatch(hexMatch);
            }
            this.renderPmsSearchResults(false);
        });
        pmsLookupInput?.addEventListener('focus', () => {
            if (pmsLookupInput.value.trim()) {
                this.renderPmsSearchResults(true);
            }
        });
        pmsLookupInput?.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const hexMatch = parseHexInput(pmsLookupInput.value);
            if (hexMatch) {
                const { entry } = findNearestPms(hexMatch);
                this.activePresetId = null;
                this.store.setZeefdrukPms(entry.code, entry.hex);
                pmsLookupInput.value = '';
                const resultsEl = document.getElementById('paco-pms-search-results');
                if (resultsEl) resultsEl.hidden = true;
                return;
            }
            const firstMatch = searchPms(pmsLookupInput.value, 1)[0];
            if (firstMatch) {
                this.activePresetId = null;
                this.store.setZeefdrukPms(firstMatch.code, firstMatch.hex);
                pmsLookupInput.value = '';
                const resultsEl = document.getElementById('paco-pms-search-results');
                if (resultsEl) resultsEl.hidden = true;
            }
        });

        customPmsHex?.addEventListener('input', () => {
            this.syncNearestPmsMatch(customPmsHex.value);
        });
        customPmsHex?.addEventListener('change', () => {
            this.syncNearestPmsMatch(customPmsHex.value);
        });

        applyNearestPmsBtn?.addEventListener('click', () => {
            const hex = customPmsHex?.value || this.store.activeZone.zeefdrukCustomHex || '#FFFFFF';
            const { entry } = findNearestPms(hex);
            this.activePresetId = null;
            this.store.setZeefdrukPms(entry.code, entry.hex);
            if (pmsLookupInput) pmsLookupInput.value = '';
            const resultsEl = document.getElementById('paco-pms-search-results');
            if (resultsEl) resultsEl.hidden = true;
        });

        // Zeefdruk keep original colours toggle
        const keepOrigToggle = document.getElementById('paco-zeefdruk-keep-orig') as HTMLInputElement | null;
        keepOrigToggle?.addEventListener('change', () => {
            this.activePresetId = null;
            this.store.setZeefdrukKeepOriginal(keepOrigToggle.checked);
        });

        // Artwork upload (vector direct import or Vectorize Studio for rasters)
        const uploadInput = document.getElementById('paco-artwork-upload') as HTMLInputElement | null;
        uploadInput?.addEventListener('change', async () => {
            const file = uploadInput.files?.[0];
            if (!file) return;
            try {
                await this.handleUploadedFile(file);
            } finally {
                uploadInput.value = '';
            }
        });

        // Drag-and-drop artwork (or exported PDF/PNG/ZIP session) onto 2D canvas
        const dropHost = document.querySelector<HTMLElement>('.proof-canvas-wrap');
        dropHost?.addEventListener('dragover', (e) => {
            if (this.isReviewMode) return;
            e.preventDefault();
        });
        dropHost?.addEventListener('drop', async (e) => {
            if (this.isReviewMode) return;
            e.preventDefault();
            const file = e.dataTransfer?.files?.[0];
            if (!file) return;
            const lower = file.name.toLowerCase();
            if (
                lower.endsWith('.zip') ||
                lower.endsWith('.json') ||
                lower.endsWith('.pdf') ||
                lower.endsWith('.png')
            ) {
                const extracted = await extractStateFromFile(file);
                if (extracted) {
                    const ok = await this.store.importSerializedState(extracted.json);
                    if (ok) {
                        this.activePresetId = null;
                        this.wasReloadedFromProof = extracted.sourceType !== 'json';
                        const lang = this.store.data.language;
                        const verStr = `v${String(this.store.data.version).padStart(2, '0')}`;
                        this.showToast(
                            lang === 'en'
                                ? `Restored configurator session (${verStr}) from ${file.name}.`
                                : `Configuratiesessie (${verStr}) hersteld uit ${file.name}.`
                        );
                        return;
                    }
                }
                if (lower.endsWith('.zip') || lower.endsWith('.json')) {
                    const lang = this.store.data.language;
                    this.showToast(
                        lang === 'en'
                            ? `No Paco configuration state found in ${file.name}.`
                            : `Geen Paco-configuratiedata gevonden in ${file.name}.`
                    );
                    return;
                }
            }
            await this.handleUploadedFile(file);
        });

        // 3 Sample Vector Sets (Atelier Nord / De Vos Koffie / Maison Lumière)
        document.querySelectorAll<HTMLButtonElement>('[data-paco-sample]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const sampleId = btn.dataset.pacoSample as SampleSetId;
                if (!sampleId) return;
                this.activePresetId = null;
                const sample = await createSampleArtwork(sampleId, this.store.data.printZone);
                this.store.setArtwork(sample);
            });
        });

        // Re-open Vectorize Studio for traced raster artwork
        document.getElementById('paco-edit-trace-btn')?.addEventListener('click', () => {
            const art = this.store.activeZone.artwork;
            if (!art?.traceSource) return;
            this.openVectorizeModal({
                fileName: art.traceSource.fileName,
                dataUrl: art.traceSource.dataUrl,
                settings: { ...art.traceSource.settings },
                originalFile: art.originalFile,
            });
        });

        // Remove design on active zone
        document.getElementById('paco-remove-design')?.addEventListener('click', () => {
            this.activePresetId = null;
            this.store.clearZoneDesign();
        });

        // Interactive Vectorize Studio Modal bindings
        this.bindVectorizeModal();

        // 3D Viewport controls (Orbit/Zoom, Reset Camera, Lighting Presets & Debug, Lid)
        document.getElementById('paco-reset-camera')?.addEventListener('click', () => {
            this.viewport3d.resetCamera();
        });

        // Mutually exclusive Studio Popovers: Lighting, Material, Post-FX (closed by default)
        const studioPopovers: Array<{
            id: 'lighting' | 'material' | 'fx';
            btn: HTMLElement | null;
            panel: HTMLElement | null;
            closeBtn: HTMLElement | null;
        }> = [
            {
                id: 'lighting',
                btn: document.getElementById('paco-lighting-toggle'),
                panel: document.getElementById('paco-lighting-popover'),
                closeBtn: document.getElementById('paco-lighting-close'),
            },
            {
                id: 'material',
                btn: document.getElementById('paco-material-toggle'),
                panel: document.getElementById('paco-material-popover'),
                closeBtn: document.getElementById('paco-material-close'),
            },
            {
                id: 'fx',
                btn: document.getElementById('paco-fx-toggle'),
                panel: document.getElementById('paco-fx-popover'),
                closeBtn: document.getElementById('paco-fx-close'),
            },
        ];

        const setActiveStudioPopover = (activeId: 'lighting' | 'material' | 'fx' | null) => {
            for (const entry of studioPopovers) {
                const open = entry.id === activeId;
                if (entry.panel) entry.panel.hidden = !open;
                if (entry.btn) {
                    entry.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
                    entry.btn.classList.toggle('active', open);
                }
            }
        };

        for (const entry of studioPopovers) {
            entry.btn?.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = entry.panel ? !entry.panel.hidden : false;
                setActiveStudioPopover(isOpen ? null : entry.id);
            });
            entry.closeBtn?.addEventListener('click', () => setActiveStudioPopover(null));
        }

        // Material Layer Tabs (Base1 / Imperfection1 / Imperfection2 / Procedural)
        const matTabBtns = document.querySelectorAll<HTMLButtonElement>('[data-paco-mat-tab]');
        const matPanes = document.querySelectorAll<HTMLElement>('[data-paco-mat-pane]');
        matTabBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.pacoMatTab;
                matTabBtns.forEach((b) => {
                    const active = b.dataset.pacoMatTab === target;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-selected', active ? 'true' : 'false');
                });
                matPanes.forEach((pane) => {
                    pane.hidden = pane.dataset.pacoMatPane !== target;
                });
            });
        });

        const bindMaterialSlider = (id: string, key: keyof MaterialSettings) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            el?.addEventListener('input', () => {
                const val = parseFloat(el.value);
                if (!Number.isNaN(val)) {
                    const next = this.viewport3d.updateMaterialSettings({ [key]: val });
                    this.syncMaterialUI(next);
                }
            });
        };

        bindMaterialSlider('paco-mat-sheen', 'paperSheen');
        bindMaterialSlider('paco-mat-lid-scale', 'lidTextureScale');
        bindMaterialSlider('paco-mat-deboss-bump', 'debossBumpScale');
        bindMaterialSlider('paco-mat-deboss-blur', 'debossBlurPx');

        const bindUnifiedLayer = (
            prefix: 'base' | 'scratch' | 'smudge' | 'proc',
            bumpKey: keyof MaterialSettings
        ) => {
            bindMaterialSlider(`paco-mat-${prefix}-amt`, `${prefix}Amount` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-scale`, `${prefix}Scale` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-mgamma`, `${prefix}MaskGamma` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-bump`, bumpKey);
            bindMaterialSlider(`paco-mat-${prefix}-rough`, `${prefix}RoughAmount` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-rgamma`, `${prefix}RoughGamma` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-rgain`, `${prefix}RoughGain` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-rlift`, `${prefix}RoughLift` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-col`, `${prefix}ColorAmount` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-cgamma`, `${prefix}ColorGamma` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-cgain`, `${prefix}ColorGain` as keyof MaterialSettings);
            bindMaterialSlider(`paco-mat-${prefix}-clift`, `${prefix}ColorLift` as keyof MaterialSettings);
        };
        bindUnifiedLayer('base', 'baseNormalAmount');
        bindUnifiedLayer('scratch', 'scratchBumpAmount');
        bindUnifiedLayer('smudge', 'smudgeBumpAmount');
        bindUnifiedLayer('proc', 'procBumpAmount');

        document.getElementById('paco-mat-reset')?.addEventListener('click', () => {
            const next = this.viewport3d.resetMaterialSettings();
            this.syncMaterialUI(next);
        });

        const syncTexModeButtons = () => {
            const mode = this.viewport3d.getTextureMode();
            const hasBaked = this.viewport3d.hasBakedTextures();
            const liveBtn = document.getElementById('paco-mat-mode-live');
            const bakedBtn = document.getElementById('paco-mat-mode-baked') as HTMLButtonElement | null;
            const dlBtn = document.getElementById('paco-mat-dl-baked');
            liveBtn?.classList.toggle('active', mode === 'live');
            if (bakedBtn) {
                bakedBtn.disabled = !hasBaked;
                bakedBtn.classList.toggle('active', mode === 'baked');
            }
            if (dlBtn) dlBtn.hidden = !hasBaked;
        };

        document.querySelectorAll<HTMLButtonElement>('[data-paco-tex-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.pacoTexMode as 'live' | 'baked' | undefined;
                if (mode) {
                    this.viewport3d.setTextureMode(mode);
                    syncTexModeButtons();
                }
            });
        });

        document.getElementById('paco-mat-bake')?.addEventListener('click', async () => {
            const bakeBtn = document.getElementById('paco-mat-bake') as HTMLButtonElement | null;
            if (bakeBtn) {
                bakeBtn.disabled = true;
                bakeBtn.textContent = 'Baking…';
            }
            await this.viewport3d.bakeCurrentMaterial();
            if (bakeBtn) {
                bakeBtn.disabled = false;
                bakeBtn.textContent = 'Bake';
            }
            syncTexModeButtons();
            this.showToast('Baked universal 2K kraft tile — switched to Baked mode (click Save to export WebP)');
        });

        document.getElementById('paco-mat-dl-baked')?.addEventListener('click', async () => {
            await this.viewport3d.downloadBakedTextures();
            this.showToast('Downloaded kraft_baked_normal/rough/albedo.webp');
        });

        document.getElementById('paco-mat-copy')?.addEventListener('click', async () => {
            const payload = JSON.stringify(this.viewport3d.getMaterialSettings(), null, 2);
            try {
                await navigator.clipboard.writeText(payload);
                const lang = this.store.data.language;
                this.showToast(
                    lang === 'en'
                        ? 'Material defaults JSON copied to clipboard.'
                        : 'Materiaal-standaardwaarden (JSON) gekopieerd.'
                );
            } catch {
                console.log('[Paco Material Defaults]', payload);
            }
        });

        document.getElementById('paco-fx-reset')?.addEventListener('click', () => {
            const fxNext = this.viewport3d.resetPostProcessing();
            this.syncPostProcessingUI(fxNext);
        });

        document.querySelectorAll<HTMLButtonElement>('[data-paco-light-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const presetId = btn.dataset.pacoLightPreset as LightingPresetId;
                if (presetId && LIGHTING_PRESETS[presetId]) {
                    const next = this.viewport3d.setLightingPreset(presetId);
                    this.syncLightingUI(next);
                }
            });
        });

        document.getElementById('paco-light-reset')?.addEventListener('click', () => {
            const current = this.viewport3d.getLightingSettings().preset;
            const next = this.viewport3d.setLightingPreset(current);
            this.syncLightingUI(next);
        });

        const bindLightingSlider = (
            id: string,
            key: Exclude<keyof Omit<LightingSettings, 'preset'>, 'backdropHex'>
        ) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            el?.addEventListener('input', () => {
                const val = parseFloat(el.value);
                if (!Number.isNaN(val)) {
                    const next = this.viewport3d.updateLighting({ [key]: val });
                    this.syncLightingUI(next);
                }
            });
        };

        const bindLightingExposureSlider = (
            id: string,
            key: 'keyIntensity' | 'fillAmbient' | 'envIntensity' | 'rimIntensity'
        ) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            el?.addEventListener('input', () => {
                const ev = parseFloat(el.value);
                if (!Number.isNaN(ev)) {
                    const intensity = ev <= -3.98 ? 0 : Math.pow(2, ev);
                    const next = this.viewport3d.updateLighting({ [key]: intensity });
                    this.syncLightingUI(next);
                }
            });
        };

        bindLightingSlider('paco-light-angle', 'keyAngleDeg');
        bindLightingExposureSlider('paco-light-key', 'keyIntensity');
        bindLightingExposureSlider('paco-light-fill', 'fillAmbient');
        bindLightingExposureSlider('paco-light-env', 'envIntensity');
        bindLightingExposureSlider('paco-light-rim', 'rimIntensity');
        bindLightingSlider('paco-light-exposure', 'exposure');
        bindLightingSlider('paco-light-shadow-soft', 'shadowSoftness');
        bindLightingSlider('paco-light-shadow-opacity', 'shadowOpacity');
        bindLightingSlider('paco-light-ao', 'aoStrength');
        bindLightingSlider('paco-light-edge-bevel', 'edgeBevelStrength');
        bindLightingSlider('paco-light-bevel-radius', 'edgeBevelRadiusMm');

        const bgColorInput = document.getElementById('paco-light-bg-color') as HTMLInputElement | null;
        bgColorInput?.addEventListener('input', () => {
            const next = this.viewport3d.updateLighting({
                backdropHex: bgColorInput.value,
                floorStyle: 'studio',
            });
            this.syncLightingUI(next);
        });
        document.querySelectorAll<HTMLButtonElement>('[data-paco-bg-swatch]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const hex = btn.dataset.pacoBgSwatch;
                if (!hex) return;
                const next = this.viewport3d.updateLighting({
                    backdropHex: hex,
                    floorStyle: 'studio',
                });
                this.syncLightingUI(next);
            });
        });
        document.querySelectorAll<HTMLButtonElement>('[data-paco-floor-style]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const style = btn.dataset.pacoFloorStyle as any;
                if (!style) return;
                const next = this.viewport3d.updateLighting({ floorStyle: style });
                this.syncLightingUI(next);
            });
        });

        // Click-to-type exact numeric values on every Studio Lighting / Material / FX slider badge
        this.initInlineSliderEditors();

        // WebGPU Post-Processing / FX toggles & sliders
        const bindFxCheck = (
            id: string,
            key: 'gtaoEnabled' | 'smaaEnabled' | 'bloomEnabled' | 'grainEnabled' | 'caEnabled'
        ) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            el?.addEventListener('change', () => {
                const patch: Partial<PostProcessingSettings> = { [key]: el.checked };
                const current = this.viewport3d.getPostProcessingSettings();
                if (key === 'grainEnabled' && el.checked && current.grainStrength <= 0.001) {
                    patch.grainStrength = 0.12;
                }
                if (key === 'caEnabled' && el.checked && current.caStrength <= 0.001) {
                    patch.caStrength = 0.25;
                }
                const next = this.viewport3d.updatePostProcessing(patch);
                this.syncPostProcessingUI(next);
            });
        };
        bindFxCheck('paco-fx-gtao', 'gtaoEnabled');
        bindFxCheck('paco-fx-smaa', 'smaaEnabled');
        bindFxCheck('paco-fx-bloom', 'bloomEnabled');
        bindFxCheck('paco-fx-grain', 'grainEnabled');
        bindFxCheck('paco-fx-ca', 'caEnabled');

        document.querySelectorAll<HTMLButtonElement>('[data-paco-gtao-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.pacoGtaoPreset as 'subtle' | 'balanced' | 'deep' | undefined;
                if (preset) {
                    const next = this.viewport3d.updatePostProcessing({
                        gtaoEnabled: true,
                        gtaoPreset: preset,
                    });
                    this.syncPostProcessingUI(next);
                }
            });
        });

        const bindFxSlider = (
            id: string,
            key: 'bloomStrength' | 'bloomThreshold' | 'grainStrength' | 'caStrength',
            enableKey?: 'bloomEnabled' | 'grainEnabled' | 'caEnabled'
        ) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            el?.addEventListener('input', () => {
                const val = parseFloat(el.value);
                if (Number.isNaN(val)) return;
                const patch: Partial<PostProcessingSettings> = { [key]: val };
                if (enableKey) {
                    patch[enableKey] = val > 0.001;
                }
                const next = this.viewport3d.updatePostProcessing(patch);
                this.syncPostProcessingUI(next);
            });
        };
        bindFxSlider('paco-fx-bloom-strength', 'bloomStrength', 'bloomEnabled');
        bindFxSlider('paco-fx-bloom-threshold', 'bloomThreshold');
        bindFxSlider('paco-fx-grain-strength', 'grainStrength', 'grainEnabled');
        bindFxSlider('paco-fx-ca-strength', 'caStrength', 'caEnabled');

        const lidSlider = document.getElementById('paco-lid-slider') as HTMLInputElement | null;
        lidSlider?.addEventListener('input', () => {
            this.stopLidAutoPlay();
            const pct = parseFloat(lidSlider.value) / 100;
            this.store.setLidOpenProgress(pct);
        });

        document.getElementById('paco-lid-autoplay')?.addEventListener('click', () => {
            if (this.lidAutoPlay) {
                this.stopLidAutoPlay();
            } else {
                this.startLidAutoPlay();
            }
        });

        document.querySelectorAll<HTMLButtonElement>('[data-paco-lid-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.stopLidAutoPlay();
                const val = parseFloat(btn.dataset.pacoLidPreset || '0');
                if (!Number.isNaN(val)) {
                    this.store.setLidOpenProgress(val);
                }
            });
        });

        // 2D Artwork Width / Scale slider & placement buttons (contextual toolbar)
        const widthSlider = document.getElementById('paco-art-width-slider') as HTMLInputElement | null;
        widthSlider?.addEventListener('input', () => {
            const wMm = parseFloat(widthSlider.value);
            if (!Number.isNaN(wMm)) {
                this.store.setArtworkWidthMm(wMm, false);
            }
        });
        widthSlider?.addEventListener('change', () => {
            const wMm = parseFloat(widthSlider.value);
            if (!Number.isNaN(wMm)) {
                this.store.setArtworkWidthMm(wMm, true);
            }
        });

        document.getElementById('paco-center-art')?.addEventListener('click', () => {
            this.store.centerArtwork();
        });

        document.getElementById('paco-fit-safe')?.addEventListener('click', () => {
            this.store.fitMaxSafe();
        });
        document.getElementById('paco-fit-edge')?.addEventListener('click', () => {
            this.store.fitMaxEdge();
        });

        // Exact numeric positioning (X, Y, W, H in mm) + Rotation (°) in selection toolbar
        const inputX = document.getElementById('paco-input-x') as HTMLInputElement | null;
        const inputY = document.getElementById('paco-input-y') as HTMLInputElement | null;
        const inputW = document.getElementById('paco-input-w') as HTMLInputElement | null;
        const inputH = document.getElementById('paco-input-h') as HTMLInputElement | null;
        const inputRot = document.getElementById('paco-input-rot') as HTMLInputElement | null;

        inputX?.addEventListener('input', () => {
            const val = parseFloat(inputX.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkOffset(val, this.store.activeZone.offsetYMm, false);
            }
        });
        inputX?.addEventListener('change', () => {
            const val = parseFloat(inputX.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkOffset(val, this.store.activeZone.offsetYMm, true);
            }
        });

        inputY?.addEventListener('input', () => {
            const val = parseFloat(inputY.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkOffset(this.store.activeZone.offsetXMm, val, false);
            }
        });
        inputY?.addEventListener('change', () => {
            const val = parseFloat(inputY.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkOffset(this.store.activeZone.offsetXMm, val, true);
            }
        });

        inputW?.addEventListener('input', () => {
            const val = parseFloat(inputW.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkWidthMm(val, false);
            }
        });
        inputW?.addEventListener('change', () => {
            const val = parseFloat(inputW.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkWidthMm(val, true);
            }
        });

        const applyHeightInput = (commit: boolean) => {
            if (!inputH) return;
            const val = parseFloat(inputH.value);
            const art = this.store.activeZone.artwork;
            if (Number.isFinite(val) && val > 0 && art && art.aspectRatio > 0) {
                this.store.setArtworkWidthMm(val * art.aspectRatio, commit);
            }
        };
        inputH?.addEventListener('input', () => applyHeightInput(false));
        inputH?.addEventListener('change', () => applyHeightInput(true));

        inputRot?.addEventListener('input', () => {
            const val = parseFloat(inputRot.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkRotationDeg(val, false);
            }
        });
        inputRot?.addEventListener('change', () => {
            const val = parseFloat(inputRot.value);
            if (Number.isFinite(val)) {
                this.store.setArtworkRotationDeg(val, true);
            }
        });

        document.querySelectorAll<HTMLButtonElement>('[data-paco-rot-quick]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const deg = parseFloat(btn.dataset.pacoRotQuick || '0');
                if (Number.isFinite(deg)) {
                    this.store.setArtworkRotationDeg(deg, true);
                }
            });
        });

        // 2D Dimensions overlay toggles (Border margins & Artwork W×H size)
        const marginsToggle = document.getElementById('paco-toggle-margins') as HTMLInputElement | null;
        marginsToggle?.addEventListener('change', () => {
            this.store.setShowBorderMargins(marginsToggle.checked);
        });
        const sizeToggle = document.getElementById('paco-toggle-size') as HTMLInputElement | null;
        sizeToggle?.addEventListener('change', () => {
            this.store.setShowArtworkSize(sizeToggle.checked);
        });

        // 2D Zoom controls
        document.getElementById('paco-2d-zoom-out')?.addEventListener('click', () => {
            this.canvas2d.stepZoom(-0.25);
        });
        document.getElementById('paco-2d-zoom-in')?.addEventListener('click', () => {
            this.canvas2d.stepZoom(0.25);
        });
        document.getElementById('paco-2d-zoom-reset')?.addEventListener('click', () => {
            this.canvas2d.resetView();
        });
        document.getElementById('paco-2d-view-reset')?.addEventListener('click', () => {
            this.canvas2d.resetView();
        });
        this.canvas2d.onViewChange((zoom) => {
            const zoomResetBtn = document.getElementById('paco-2d-zoom-reset');
            if (zoomResetBtn) {
                zoomResetBtn.textContent = `${Math.round(zoom * 100)}%`;
            }
        });

        // Save / Load / Reset State controls (supports .pdf, .png, .zip, .json)
        document.getElementById('paco-save-state')?.addEventListener('click', () => {
            const serialized = this.store.exportSerializedState();
            const blob = new Blob([JSON.stringify(serialized, null, 2)], {
                type: 'application/json',
            });
            triggerDownload(blob, `paco-config-${this.store.product.ref}.paco.json`);
        });

        const loadStateInput = document.getElementById('paco-load-state-input') as HTMLInputElement | null;
        loadStateInput?.addEventListener('change', async () => {
            const file = loadStateInput.files?.[0];
            if (!file) return;
            const lang = this.store.data.language;
            try {
                const extracted = await extractStateFromFile(file);
                if (!extracted) {
                    this.showToast(
                        lang === 'en'
                            ? `No saved Paco configuration found in ${file.name}.`
                            : `Geen opgeslagen Paco-configuratie gevonden in ${file.name}.`
                    );
                    return;
                }
                const ok = await this.store.importSerializedState(extracted.json);
                if (ok) {
                    this.activePresetId = null;
                    this.wasReloadedFromProof = extracted.sourceType !== 'json';
                    const verStr = `v${String(this.store.data.version).padStart(2, '0')}`;
                    this.showToast(
                        lang === 'en'
                            ? `Loaded ${file.name} (${verStr}).`
                            : `${file.name} geladen (${verStr}).`
                    );
                } else {
                    this.showToast(
                        lang === 'en'
                            ? `Invalid Paco configuration in ${file.name}.`
                            : `Ongeldige Paco-configuratie in ${file.name}.`
                    );
                }
            } catch (err) {
                console.error('Failed to load Paco configuration:', err);
                this.showToast(
                    lang === 'en'
                        ? `Could not read ${file.name}.`
                        : `Kon ${file.name} niet lezen.`
                );
            } finally {
                loadStateInput.value = '';
            }
        });

        document.getElementById('paco-reset-all')?.addEventListener('click', async () => {
            this.activePresetId = null;
            this.wasReloadedFromProof = false;
            await this.store.resetToDefault();
            this.canvas2d.resetView();
            this.viewport3d.resetCamera();
        });

        // Client-Facing Export & Proof Modal
        document.getElementById('paco-open-submission')?.addEventListener('click', () => {
            this.openSubmissionModal();
        });
        document.getElementById('paco-close-modal')?.addEventListener('click', () => {
            this.closeSubmissionModal();
        });
        document.getElementById('paco-modal-backdrop')?.addEventListener('click', (e) => {
            if (e.target === e.currentTarget) this.closeSubmissionModal();
        });

        // Proof layout style picker
        document.querySelectorAll<HTMLButtonElement>('[data-paco-proof-style]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const style = btn.dataset.pacoProofStyle as ProofLayoutStyle;
                if (!style) return;
                this.store.setProofStyle(style);
                this.syncExportModalControls();
                void this.refreshExportPdfs();
            });
        });

        // Proof version controls
        const verInput = document.getElementById('paco-proof-version') as HTMLInputElement | null;
        verInput?.addEventListener('change', () => {
            const val = parseInt(verInput.value, 10);
            if (!Number.isNaN(val)) {
                this.store.setProofVersion(val);
                this.syncExportModalControls();
                void this.refreshExportPdfs();
            }
        });
        document.getElementById('paco-ver-dec')?.addEventListener('click', () => {
            this.store.setProofVersion(this.store.data.version - 1);
            this.syncExportModalControls();
            void this.refreshExportPdfs();
        });
        document.getElementById('paco-ver-inc')?.addEventListener('click', () => {
            this.store.setProofVersion(this.store.data.version + 1);
            this.wasReloadedFromProof = false;
            this.syncExportModalControls();
            void this.refreshExportPdfs();
        });
        document.getElementById('paco-ver-bump-hint')?.addEventListener('click', () => {
            this.store.setProofVersion(this.store.data.version + 1);
            this.wasReloadedFromProof = false;
            this.syncExportModalControls();
            void this.refreshExportPdfs();
        });

        // PDF Preview deliverable tabs
        document.querySelectorAll<HTMLButtonElement>('[data-paco-pdf-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.pacoPdfTab as PdfDeliverableKind;
                if (!tab) return;
                this.activePdfTab = tab;
                this.updateActivePdfFrame();
            });
        });

        // Download currently viewed PDF
        document.getElementById('paco-download-active-pdf')?.addEventListener('click', () => {
            if (!this.pdfBundle) return;
            const bytes =
                this.activePdfTab === 'drukproef'
                    ? this.pdfBundle.drukproefBytes
                    : this.activePdfTab === 'opstand'
                      ? this.pdfBundle.opstandBytes
                      : this.pdfBundle.stempelBytes;
            const fileName =
                this.activePdfTab === 'drukproef'
                    ? this.pdfBundle.filenames.drukproef
                    : this.activePdfTab === 'opstand'
                      ? this.pdfBundle.filenames.opstand
                      : this.pdfBundle.filenames.stempel;
            if (!bytes || !fileName) return;
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            triggerDownload(new Blob([copy], { type: 'application/pdf' }), fileName);
        });

        document.getElementById('paco-download-3d-outside')?.addEventListener('click', () => {
            if (!this.last3dOutsideUrl) return;
            const names = buildExportFilenames(this.store);
            triggerDownload(this.last3dOutsideUrl, names.previewOutsidePng);
        });

        document.getElementById('paco-download-3d-inside')?.addEventListener('click', () => {
            if (!this.last3dInsideUrl) return;
            const names = buildExportFilenames(this.store);
            triggerDownload(this.last3dInsideUrl, names.previewInsidePng);
        });

        document.getElementById('paco-download-zip')?.addEventListener('click', () => {
            void this.downloadZipPackage();
        });

        // Client Review Mode, Hero/PiP Swapper, Preset Switcher & Shareable URL Controls
        document.getElementById('paco-mode-toggle')?.addEventListener('click', () => {
            if (this.isReviewMode) {
                this.exitReviewMode();
            } else {
                this.enterReviewMode();
            }
        });

        document.getElementById('paco-copy-review-link')?.addEventListener('click', () => {
            void this.copyReviewLink();
        });

        document.getElementById('paco-modal-copy-review-link')?.addEventListener('click', () => {
            void this.copyReviewLink();
        });

        document.getElementById('paco-modal-client-preview')?.addEventListener('click', () => {
            void this.openClientPreviewNewTab();
        });

        const headerPresetSelect = document.getElementById(
            'paco-preset-select'
        ) as HTMLSelectElement | null;
        headerPresetSelect?.addEventListener('change', async () => {
            const presetId = headerPresetSelect.value;
            if (!presetId) return;
            this.activePresetId = presetId;
            await this.store.applyProofPreset(presetId);
        });

        document.querySelectorAll<HTMLButtonElement>('[data-paco-hero]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const hero = btn.dataset.pacoHero === '2d' ? '2d' : '3d';
                this.setHeroView(hero);
            });
        });

        document.getElementById('paco-pip-to-2d')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.setHeroView('2d');
        });

        document.getElementById('paco-pip-to-3d')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.setHeroView('3d');
        });

        document.querySelector<HTMLElement>('.paco-proof-panel')?.addEventListener('click', () => {
            if (this.isReviewMode && this.heroView === '3d') {
                this.setHeroView('2d');
            }
        });

        document.querySelector<HTMLElement>('.paco-viewport-panel')?.addEventListener('click', () => {
            if (this.isReviewMode && this.heroView === '2d') {
                this.setHeroView('3d');
            }
        });

        document.getElementById('paco-review-download-pdf')?.addEventListener('click', () => {
            void this.downloadReviewDrukproefPdf();
        });
    }

    private updateViewportStatusUI(status: ViewportStatus): void {
        const backendBadge = document.getElementById('paco-backend-badge');
        if (backendBadge) {
            backendBadge.textContent = status.backend;
            backendBadge.dataset.backend = status.backend.toLowerCase();
        }
        const rigBadge = document.getElementById('paco-rig-badge');
        if (rigBadge) {
            rigBadge.textContent = status.rigLabel;
            rigBadge.dataset.mode = status.rigMode;
        }
        const fxBadge = document.getElementById('paco-fx-mode-badge');
        if (fxBadge) {
            const active = Boolean(status.postProcessingActive);
            fxBadge.dataset.active = active ? 'true' : 'false';
            fxBadge.textContent = active ? 'WebGPU' : 'Fallback';
        }
    }

    private updateLoadProgressUI(state: LoadProgressState): void {
        const loaderEl = document.getElementById('paco-3d-loader');
        const titleEl = document.getElementById('paco-3d-loader-title');
        const pctEl = document.getElementById('paco-3d-loader-pct');
        const fillEl = document.getElementById('paco-3d-loader-fill');
        if (!loaderEl) return;

        loaderEl.hidden = !state.visible;
        if (state.visible) {
            const lang = this.store.data.language;
            if (titleEl) {
                titleEl.textContent =
                    lang === 'en'
                        ? `Loading 3D model Ref. ${state.ref}...`
                        : `3D-model Ref. ${state.ref} laden...`;
            }
            const pct = Math.max(0, Math.min(100, Math.round(state.progress)));
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (fillEl) fillEl.style.width = `${pct}%`;
        }
    }

    private async handleUploadedFile(file: File): Promise<void> {
        const lang = this.store.data.language;
        const kind = classifyUploadedFile(file);

        if (kind === 'eps') {
            this.showToast(
                lang === 'en'
                    ? '.eps is not supported directly in the browser demo. Please save as .ai (PDF-compatible), .pdf, or .svg.'
                    : '.eps wordt niet direct ondersteund in de browserdemo. Sla het bestand op als .ai (PDF-compatibel), .pdf of .svg.'
            );
            return;
        }

        if (kind === 'unsupported') {
            this.showToast(
                lang === 'en'
                    ? `Unsupported file (${file.name}). Please upload .svg, .pdf, .ai, or .png/.jpg/.webp.`
                    : `Bestandstype niet ondersteund (${file.name}). Upload .svg, .pdf, .ai, of .png/.jpg/.webp.`
            );
            return;
        }

        if (kind === 'raster') {
            if (!isFeatureEnabled('raster_vectorize', this.edition)) {
                this.showToast(
                    lang === 'en'
                        ? 'Raster-to-vector conversion (.PNG/.JPG) is not enabled in this preview. Please upload a vector logo (.SVG, .PDF, or .AI).'
                        : 'Raster-naar-vector conversie (.PNG/.JPG) is niet ingeschakeld in deze preview. Upload een vectorlogo (.SVG, .PDF of .AI).'
                );
                return;
            }
            try {
                const payload = await loadRasterPreviewPayload(file);
                this.openVectorizeModal({
                    fileName: payload.fileName,
                    dataUrl: payload.dataUrl,
                    settings: { ...DEFAULT_TRACE_SETTINGS },
                    originalFile: {
                        name: payload.fileName,
                        mimeType: payload.mimeType,
                        bytes: payload.bytes,
                    },
                });
            } catch (err) {
                console.error('Failed to open raster in Vectorize Studio:', err);
                this.showToast(
                    lang === 'en'
                        ? 'Could not read image file for Vectorize Studio.'
                        : 'Kon afbeeldingsbestand niet openen in Vectorize Studio.'
                );
            }
            return;
        }

        try {
            const asset = await loadVectorArtworkFromFile(file);
            this.activePresetId = null;
            this.store.setArtwork(asset);
        } catch (err) {
            console.error('Failed to load vector artwork:', err);
            this.showToast(
                lang === 'en'
                    ? `Could not parse vector file (${file.name}). Ensure .ai files are saved with PDF compatibility.`
                    : `Kon vectorbestand niet laden (${file.name}). Controleer of het .ai-bestand PDF-compatibel is opgeslagen.`
            );
        }
    }

    private showToast(message: string, durationMs = 5200): void {
        const toast = document.getElementById('paco-toast');
        if (!toast) return;
        toast.textContent = message;
        toast.hidden = false;
        if (this.toastTimer !== null) {
            window.clearTimeout(this.toastTimer);
        }
        this.toastTimer = window.setTimeout(() => {
            this.toastTimer = null;
            toast.hidden = true;
        }, durationMs);
    }

    private bindVectorizeModal(): void {
        const backdrop = document.getElementById('paco-vectorize-modal');
        const threshEl = document.getElementById('paco-vec-threshold') as HTMLInputElement | null;
        const despeckleEl = document.getElementById('paco-vec-despeckle') as HTMLInputElement | null;
        const smoothEl = document.getElementById('paco-vec-smoothing') as HTMLInputElement | null;
        const invertEl = document.getElementById('paco-vec-invert') as HTMLInputElement | null;

        document.getElementById('paco-vec-close')?.addEventListener('click', () => {
            this.closeVectorizeModal();
        });
        document.getElementById('paco-vec-cancel')?.addEventListener('click', () => {
            this.closeVectorizeModal();
        });
        backdrop?.addEventListener('click', (e) => {
            if (e.target === backdrop) this.closeVectorizeModal();
        });

        const onControlChange = () => {
            this.vecSettings = {
                threshold: Number(threshEl?.value ?? DEFAULT_TRACE_SETTINGS.threshold),
                despeckle: Number(despeckleEl?.value ?? DEFAULT_TRACE_SETTINGS.despeckle),
                smoothing: Number(smoothEl?.value ?? DEFAULT_TRACE_SETTINGS.smoothing),
                invert: Boolean(invertEl?.checked),
            };
            this.syncVectorizeControlsUI();
            this.refreshVectorizePreview();
        };

        threshEl?.addEventListener('input', onControlChange);
        despeckleEl?.addEventListener('input', onControlChange);
        smoothEl?.addEventListener('input', onControlChange);
        invertEl?.addEventListener('change', onControlChange);

        document.getElementById('paco-vec-reset')?.addEventListener('click', () => {
            this.vecSettings = { ...DEFAULT_TRACE_SETTINGS };
            this.syncVectorizeControlsUI();
            this.refreshVectorizePreview();
        });

        document.getElementById('paco-vec-apply')?.addEventListener('click', async () => {
            if (!this.vecDataUrl) return;
            const applyBtn = document.getElementById('paco-vec-apply') as HTMLButtonElement | null;
            if (applyBtn) applyBtn.disabled = true;
            try {
                const asset = await createTracedVectorArtwork({
                    fileName: this.vecFileName,
                    dataUrl: this.vecDataUrl,
                    settings: { ...this.vecSettings },
                    originalFile: this.vecOriginalFile,
                });
                this.activePresetId = null;
                this.store.setArtwork(asset);
                this.closeVectorizeModal();
            } catch (err) {
                console.error('Vectorize apply failed:', err);
            } finally {
                if (applyBtn) applyBtn.disabled = false;
            }
        });
    }

    private syncVectorizeControlsUI(): void {
        const threshEl = document.getElementById('paco-vec-threshold') as HTMLInputElement | null;
        const threshVal = document.getElementById('paco-vec-threshold-val');
        const despeckleEl = document.getElementById('paco-vec-despeckle') as HTMLInputElement | null;
        const despeckleVal = document.getElementById('paco-vec-despeckle-val');
        const smoothEl = document.getElementById('paco-vec-smoothing') as HTMLInputElement | null;
        const smoothVal = document.getElementById('paco-vec-smoothing-val');
        const invertEl = document.getElementById('paco-vec-invert') as HTMLInputElement | null;

        if (threshEl) threshEl.value = String(this.vecSettings.threshold);
        if (threshVal) threshVal.textContent = String(this.vecSettings.threshold);
        if (despeckleEl) despeckleEl.value = String(this.vecSettings.despeckle);
        if (despeckleVal) despeckleVal.textContent = `${this.vecSettings.despeckle} px`;
        if (smoothEl) smoothEl.value = String(this.vecSettings.smoothing);
        if (smoothVal) smoothVal.textContent = String(this.vecSettings.smoothing);
        if (invertEl) invertEl.checked = this.vecSettings.invert;
    }

    private openVectorizeModal(payload: {
        fileName: string;
        dataUrl: string;
        settings?: TraceSettings;
        originalFile?: OriginalFilePayload;
    }): void {
        if (!isFeatureEnabled('raster_vectorize', this.edition)) return;
        const modal = document.getElementById('paco-vectorize-modal');
        const origImg = document.getElementById('paco-vec-orig-img') as HTMLImageElement | null;
        const origMeta = document.getElementById('paco-vec-orig-meta');
        if (!modal) return;

        this.vecDataUrl = payload.dataUrl;
        this.vecFileName = payload.fileName;
        this.vecOriginalFile = payload.originalFile;
        this.vecSettings = payload.settings
            ? { ...payload.settings }
            : { ...DEFAULT_TRACE_SETTINGS };

        if (origImg) {
            origImg.onload = () => {
                if (origMeta) {
                    origMeta.textContent = `${payload.fileName} (${origImg.naturalWidth}×${origImg.naturalHeight})`;
                }
            };
            origImg.src = payload.dataUrl;
        }
        if (origMeta) origMeta.textContent = payload.fileName;

        this.syncVectorizeControlsUI();
        modal.hidden = false;
        document.body.style.overflow = 'hidden';
        this.refreshVectorizePreview();
    }

    private closeVectorizeModal(): void {
        const modal = document.getElementById('paco-vectorize-modal');
        if (modal) modal.hidden = true;
        document.body.style.overflow = '';
    }

    private async refreshVectorizePreview(): Promise<void> {
        if (!this.vecDataUrl) return;
        const ticket = ++this.vecPreviewTicket;
        const previewHost = document.getElementById('paco-vec-svg-preview');
        const traceMeta = document.getElementById('paco-vec-trace-meta');
        const lang = this.store.data.language;

        try {
            const res = await traceRasterDataUrlToSvg(this.vecDataUrl, this.vecSettings);
            if (this.disposed || ticket !== this.vecPreviewTicket) return;
            if (previewHost) {
                previewHost.innerHTML = res.svgText;
            }
            if (traceMeta) {
                traceMeta.textContent =
                    lang === 'en'
                        ? `${res.pathCount} paths · ${res.width}×${res.height}`
                        : `${res.pathCount} paden · ${res.width}×${res.height}`;
            }
        } catch (err) {
            console.error('Vectorize preview error:', err);
        }
    }

    private initInlineSliderEditors(): void {
        const rows = document.querySelectorAll<HTMLElement>(
            '#paco-lighting-popover .lighting-slider-row, #paco-material-popover .lighting-slider-row, #paco-fx-popover .lighting-slider-row'
        );
        rows.forEach((row) => {
            const range = row.querySelector<HTMLInputElement>('input[type="range"]');
            const badge = row.querySelector<HTMLElement>('.ls-meta strong');
            if (!range || !badge || badge.dataset.inlineEditable === '1') return;
            badge.dataset.inlineEditable = '1';
            badge.title = 'Click to type exact value (Enter to apply, Esc to cancel)';

            badge.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (row.querySelector('.ls-inline-num-input')) return;

                const isPercent = (badge.textContent || '').trim().endsWith('%');
                const currentNum = parseFloat(range.value);
                const displayVal = isPercent
                    ? Math.round(currentNum * 100)
                    : Number(currentNum.toFixed(3));

                const input = document.createElement('input');
                input.type = 'number';
                input.className = 'ls-inline-num-input';
                input.step = 'any';
                input.value = String(displayVal);

                badge.style.display = 'none';
                badge.insertAdjacentElement('afterend', input);
                input.focus();
                input.select();

                let finished = false;
                const finish = (commit: boolean) => {
                    if (finished) return;
                    finished = true;
                    if (commit) {
                        const raw = parseFloat(input.value.replace(',', '.'));
                        if (Number.isFinite(raw)) {
                            const nextVal = isPercent ? raw / 100 : raw;
                            const curMin = parseFloat(range.min);
                            const curMax = parseFloat(range.max);
                            if (Number.isFinite(curMin) && nextVal < curMin) {
                                range.min = String(nextVal);
                            }
                            if (Number.isFinite(curMax) && nextVal > curMax) {
                                range.max = String(nextVal);
                            }
                            range.value = String(nextVal);
                            range.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                    }
                    input.remove();
                    badge.style.display = '';
                };

                input.addEventListener('click', (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                });
                input.addEventListener('keydown', (ev) => {
                    if (ev.key === 'Enter') {
                        ev.preventDefault();
                        finish(true);
                    } else if (ev.key === 'Escape') {
                        ev.preventDefault();
                        finish(false);
                    }
                });
                input.addEventListener('blur', () => finish(true));
            });
        });
    }

    private syncLightingUI(s: LightingSettings): void {
        const lang = this.store.data.language;
        document.querySelectorAll<HTMLButtonElement>('[data-paco-light-preset]').forEach((btn) => {
            const id = btn.dataset.pacoLightPreset as LightingPresetId;
            btn.classList.toggle('active', id === s.preset);
            const spec = LIGHTING_PRESETS[id];
            if (spec) {
                btn.textContent = lang === 'en' ? spec.labelEn : spec.labelNl;
            }
        });

        const setSlider = (id: string, valId: string, val: number, fmt: (v: number) => string) => {
            const input = document.getElementById(id) as HTMLInputElement | null;
            const out = document.getElementById(valId);
            if (input) input.value = String(val);
            if (out) out.textContent = fmt(val);
        };

        const toEv = (intensity: number) =>
            intensity <= 0.001 ? -4.0 : Math.max(-4.0, Math.min(3.0, Math.log2(intensity)));
        const fmtEv = (ev: number) =>
            ev <= -3.98 ? 'Off' : `${ev >= 0 ? '+' : ''}${ev.toFixed(2)} EV`;

        setSlider('paco-light-angle', 'paco-light-angle-val', s.keyAngleDeg, (v) => `${Math.round(v)}°`);
        setSlider('paco-light-key', 'paco-light-key-val', toEv(s.keyIntensity), fmtEv);
        setSlider('paco-light-fill', 'paco-light-fill-val', toEv(s.fillAmbient), fmtEv);
        setSlider('paco-light-env', 'paco-light-env-val', toEv(s.envIntensity), fmtEv);
        setSlider('paco-light-rim', 'paco-light-rim-val', toEv(s.rimIntensity), fmtEv);
        setSlider('paco-light-exposure', 'paco-light-exposure-val', s.exposure, (v) => v.toFixed(2));
        setSlider('paco-light-shadow-soft', 'paco-light-shadow-soft-val', s.shadowSoftness, (v) => v.toFixed(1));
        setSlider('paco-light-shadow-opacity', 'paco-light-shadow-opacity-val', s.shadowOpacity, (v) => v.toFixed(2));
        setSlider('paco-light-ao', 'paco-light-ao-val', s.aoStrength, (v) => `${Math.round(v * 100)}%`);
        setSlider('paco-light-edge-bevel', 'paco-light-edge-bevel-val', s.edgeBevelStrength, (v) => v.toFixed(2));
        setSlider('paco-light-bevel-radius', 'paco-light-bevel-radius-val', s.edgeBevelRadiusMm, (v) => `${v.toFixed(2)} mm`);

        const bgColorInput = document.getElementById('paco-light-bg-color') as HTMLInputElement | null;
        const bgValOut = document.getElementById('paco-light-bg-val');
        const activeBg = (s.backdropHex || '#d4d6d9').toLowerCase();
        if (bgColorInput && document.activeElement !== bgColorInput) {
            bgColorInput.value = activeBg;
        }
        if (bgValOut) bgValOut.textContent = activeBg.toUpperCase();
        const activeFloor = s.floorStyle || 'grid_2d';
        document.querySelectorAll<HTMLButtonElement>('[data-paco-bg-swatch]').forEach((btn) => {
            const sw = (btn.dataset.pacoBgSwatch || '').toLowerCase();
            btn.classList.toggle('active', sw === activeBg && activeFloor === 'studio');
        });
        document.querySelectorAll<HTMLButtonElement>('[data-paco-floor-style]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoFloorStyle === activeFloor);
        });
    }

    private syncMaterialUI(m: MaterialSettings): void {
        const setRange = (id: string, valId: string, val: number) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            const out = document.getElementById(valId);
            if (el) el.value = String(val);
            if (out) out.textContent = val.toFixed(2);
        };
        setRange('paco-mat-sheen', 'paco-mat-sheen-val', m.paperSheen);
        const lidScaleEl = document.getElementById('paco-mat-lid-scale') as HTMLInputElement | null;
        const lidScaleOut = document.getElementById('paco-mat-lid-scale-val');
        if (lidScaleEl) lidScaleEl.value = String(m.lidTextureScale);
        if (lidScaleOut) lidScaleOut.textContent = `${Math.round(m.lidTextureScale * 100)}%`;
        const debBumpEl = document.getElementById('paco-mat-deboss-bump') as HTMLInputElement | null;
        const debBumpOut = document.getElementById('paco-mat-deboss-bump-val');
        if (debBumpEl) debBumpEl.value = String(m.debossBumpScale);
        if (debBumpOut) debBumpOut.textContent = m.debossBumpScale.toFixed(2);
        const debBlurEl = document.getElementById('paco-mat-deboss-blur') as HTMLInputElement | null;
        const debBlurOut = document.getElementById('paco-mat-deboss-blur-val');
        if (debBlurEl) debBlurEl.value = String(m.debossBlurPx);
        if (debBlurOut) debBlurOut.textContent = `${m.debossBlurPx.toFixed(1)} px`;

        const syncUnifiedLayer = (
            prefix: 'base' | 'scratch' | 'smudge' | 'proc',
            bumpVal: number
        ) => {
            setRange(`paco-mat-${prefix}-amt`, `paco-mat-${prefix}-amt-val`, m[`${prefix}Amount`]);
            setRange(`paco-mat-${prefix}-scale`, `paco-mat-${prefix}-scale-val`, m[`${prefix}Scale`]);
            setRange(`paco-mat-${prefix}-mgamma`, `paco-mat-${prefix}-mgamma-val`, m[`${prefix}MaskGamma`]);
            setRange(`paco-mat-${prefix}-bump`, `paco-mat-${prefix}-bump-val`, bumpVal);
            setRange(`paco-mat-${prefix}-rough`, `paco-mat-${prefix}-rough-val`, m[`${prefix}RoughAmount`]);
            setRange(`paco-mat-${prefix}-rgamma`, `paco-mat-${prefix}-rgamma-val`, m[`${prefix}RoughGamma`]);
            setRange(`paco-mat-${prefix}-rgain`, `paco-mat-${prefix}-rgain-val`, m[`${prefix}RoughGain`]);
            setRange(`paco-mat-${prefix}-rlift`, `paco-mat-${prefix}-rlift-val`, m[`${prefix}RoughLift`]);
            setRange(`paco-mat-${prefix}-col`, `paco-mat-${prefix}-col-val`, m[`${prefix}ColorAmount`]);
            setRange(`paco-mat-${prefix}-cgamma`, `paco-mat-${prefix}-cgamma-val`, m[`${prefix}ColorGamma`]);
            setRange(`paco-mat-${prefix}-cgain`, `paco-mat-${prefix}-cgain-val`, m[`${prefix}ColorGain`]);
            setRange(`paco-mat-${prefix}-clift`, `paco-mat-${prefix}-clift-val`, m[`${prefix}ColorLift`]);
        };
        syncUnifiedLayer('base', m.baseNormalAmount);
        syncUnifiedLayer('scratch', m.scratchBumpAmount);
        syncUnifiedLayer('smudge', m.smudgeBumpAmount);
        syncUnifiedLayer('proc', m.procBumpAmount);
    }

    private syncPostProcessingUI(fx: PostProcessingSettings): void {
        const setCheck = (id: string, checked: boolean) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            if (el) el.checked = checked;
        };
        const setRange = (id: string, valId: string, val: number) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            const out = document.getElementById(valId);
            if (el) el.value = String(val);
            if (out) out.textContent = val.toFixed(2);
        };

        setCheck('paco-fx-gtao', fx.gtaoEnabled);
        document.querySelectorAll<HTMLButtonElement>('[data-paco-gtao-preset]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoGtaoPreset === fx.gtaoPreset);
        });
        setCheck('paco-fx-smaa', fx.smaaEnabled);
        setCheck('paco-fx-bloom', fx.bloomEnabled);
        setCheck('paco-fx-grain', fx.grainEnabled);
        setCheck('paco-fx-ca', fx.caEnabled);

        setRange('paco-fx-bloom-strength', 'paco-fx-bloom-val', fx.bloomStrength);
        setRange('paco-fx-bloom-threshold', 'paco-fx-bloom-thresh-val', fx.bloomThreshold);
        setRange('paco-fx-grain-strength', 'paco-fx-grain-val', fx.grainStrength);
        setRange('paco-fx-ca-strength', 'paco-fx-ca-val', fx.caStrength);

        const fxBadge = document.getElementById('paco-fx-mode-badge');
        if (fxBadge) {
            const active = this.viewport3d.isPostProcessingActive();
            fxBadge.dataset.active = active ? 'true' : 'false';
            fxBadge.textContent = active ? 'WebGPU' : 'Fallback';
        }
    }

    private renderRefDropdown(query: string): void {
        const dropdown = document.getElementById('paco-ref-dropdown');
        const refInput = document.getElementById('paco-ref-input') as HTMLInputElement | null;
        if (!dropdown) return;

        const lang = this.store.data.language;
        const activeRef = this.store.product.ref;
        const q = query.trim().toLowerCase().replace(/^ref\.?\s*/i, '');
        const matches = q
            ? PRODUCT_LIST.filter((p) => p.ref.toLowerCase().includes(q))
            : PRODUCT_LIST;

        if (matches.length === 0) {
            dropdown.innerHTML = `<div class="ref-empty-msg">${
                lang === 'en' ? 'No matching product (9367, 8191, 9410)' : 'Geen product gevonden (9367, 8191, 9410)'
            }</div>`;
            dropdown.hidden = false;
            return;
        }

        dropdown.innerHTML = matches
            .map((prod) => {
                const typeLabel = lang === 'en' ? prod.productTypeEn : prod.productTypeNl;
                const subtypeLabel = lang === 'en' ? prod.subtypeEn : prod.subtypeNl;
                const colorLabel = lang === 'en' ? prod.colorNameEn : prod.colorName;
                return `
                <button
                    type="button"
                    role="option"
                    aria-selected="${prod.ref === activeRef ? 'true' : 'false'}"
                    class="ref-option-btn ${prod.ref === activeRef ? 'active' : ''}"
                    data-ref-option="${prod.ref}"
                >
                    <span class="ref-opt-swatch" style="background:${prod.surfaceHex};"></span>
                    <span class="ref-opt-meta">
                        <span class="ref-opt-top">
                            <strong>Ref. ${prod.ref}</strong>
                            <span class="ref-opt-color">${colorLabel}</span>
                        </span>
                        <span class="ref-opt-desc">${typeLabel} — ${subtypeLabel} · ${prod.sizeLabel}</span>
                    </span>
                </button>`;
            })
            .join('');
        dropdown.hidden = false;

        dropdown.querySelectorAll<HTMLButtonElement>('[data-ref-option]').forEach((btn) => {
            btn.addEventListener('mousedown', (e) => {
                e.preventDefault();
                const ref = btn.dataset.refOption as ProductRef | undefined;
                if (ref && PRODUCTS[ref]) {
                    this.activePresetId = null;
                    this.store.setProduct(ref);
                }
                dropdown.hidden = true;
                if (refInput) {
                    refInput.value = this.store.product.ref;
                    refInput.blur();
                }
            });
        });
    }

    private syncNearestPmsMatch(hex: string): void {
        const lang = this.store.data.language;
        const { entry } = findNearestPms(hex);
        const chip = document.getElementById('paco-nearest-pms-chip');
        const label = document.getElementById('paco-nearest-pms-label');
        if (chip) chip.style.background = entry.hex;
        if (label) {
            label.textContent =
                lang === 'en' ? `Nearest: ${entry.code}` : `Dichtstbijzijnde: ${entry.code}`;
            label.title = `${entry.code} — ${entry.name} (${entry.hex})`;
        }
    }

    private renderPmsSearchResults(forceShow = false): void {
        const input = document.getElementById('paco-pms-lookup') as HTMLInputElement | null;
        const container = document.getElementById('paco-pms-search-results');
        if (!input || !container) return;

        if (this.store.activeZone.zeefdrukKeepOriginal) {
            container.hidden = true;
            return;
        }

        const query = input.value.trim();
        if (!query && !forceShow) {
            container.hidden = true;
            return;
        }

        const hexMatch = query.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
        const isHexQuery =
            Boolean(hexMatch) && (hexMatch![1].length === 6 || query.startsWith('#'));

        const matches = isHexQuery
            ? [
                  findNearestPms(
                      '#' +
                          (hexMatch![1].length === 3
                              ? hexMatch![1]
                                    .split('')
                                    .map((c) => c + c)
                                    .join('')
                              : hexMatch![1])
                  ).entry,
              ]
            : searchPms(query, 24);
        const activeCode = this.store.activeZone.zeefdrukPmsPrimary;
        const lang = this.store.data.language;

        if (matches.length === 0) {
            container.innerHTML = `<div class="pms-search-empty">${
                lang === 'en' ? 'No PMS colour found' : 'Geen PMS-kleur gevonden'
            }</div>`;
            container.hidden = false;
            return;
        }

        container.innerHTML = matches
            .map(
                (entry) => `
                <button
                    type="button"
                    class="pms-result-btn ${entry.code === activeCode ? 'active' : ''}"
                    data-pms-pick-code="${entry.code}"
                    data-pms-pick-hex="${entry.hex}"
                >
                    <span class="pms-result-chip" style="background:${entry.hex};"></span>
                    <span class="pms-result-code">${entry.code}</span>
                    <span class="pms-result-name">${entry.name}</span>
                </button>`
            )
            .join('');
        container.hidden = false;

        container.querySelectorAll<HTMLButtonElement>('[data-pms-pick-code]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const code = btn.dataset.pmsPickCode || 'PMS White';
                const hex = btn.dataset.pmsPickHex || '#FFFFFF';
                this.activePresetId = null;
                this.store.setZeefdrukPms(code, hex);
                input.value = '';
                container.hidden = true;
            });
        });
    }

    private syncProductTaxonomyDropdowns(): void {
        const lang = this.store.data.language;
        const product = this.store.product;

        const populateSelect = (
            el: HTMLSelectElement | null,
            options: Array<{ value: string; label: string }>,
            selectedValue: string
        ) => {
            if (!el) return;
            const frag = document.createDocumentFragment();
            for (const opt of options) {
                const optionEl = document.createElement('option');
                optionEl.value = opt.value;
                optionEl.textContent = opt.label;
                frag.appendChild(optionEl);
            }
            el.replaceChildren(frag);
            el.value = selectedValue;
        };

        const collectUnique = (
            items: typeof PRODUCT_LIST,
            getValue: (p: (typeof PRODUCT_LIST)[number]) => string,
            getLabel: (p: (typeof PRODUCT_LIST)[number]) => string
        ): Array<{ value: string; label: string }> => {
            const out: Array<{ value: string; label: string }> = [];
            const seen = new Set<string>();
            for (const p of items) {
                const value = getValue(p);
                if (seen.has(value)) continue;
                seen.add(value);
                out.push({ value, label: getLabel(p) });
            }
            return out;
        };

        const byType = PRODUCT_LIST.filter((p) => p.productTypeEn === product.productTypeEn);
        const bySubtype = byType.filter((p) => p.subtypeEn === product.subtypeEn);
        const bySize = bySubtype.filter((p) => p.sizeLabel === product.sizeLabel);

        populateSelect(
            document.getElementById('paco-prod-type') as HTMLSelectElement | null,
            collectUnique(
                PRODUCT_LIST,
                (p) => p.productTypeEn,
                (p) => (lang === 'en' ? p.productTypeEn : p.productTypeNl)
            ),
            product.productTypeEn
        );

        populateSelect(
            document.getElementById('paco-prod-subtype') as HTMLSelectElement | null,
            collectUnique(
                byType,
                (p) => p.subtypeEn,
                (p) => (lang === 'en' ? p.subtypeEn : p.subtypeNl)
            ),
            product.subtypeEn
        );

        populateSelect(
            document.getElementById('paco-prod-size') as HTMLSelectElement | null,
            collectUnique(
                bySubtype,
                (p) => p.sizeLabel,
                (p) => p.sizeLabel
            ),
            product.sizeLabel
        );

        populateSelect(
            document.getElementById('paco-prod-color') as HTMLSelectElement | null,
            collectUnique(
                bySize,
                (p) => p.colorNameEn,
                (p) => (lang === 'en' ? p.colorNameEn : p.colorName)
            ),
            product.colorNameEn
        );
    }

    private syncAllUI(): void {
        const lang = this.store.data.language;
        const product = this.store.product;
        const activeZoneId = this.store.data.printZone;
        const activeZone = this.store.activeZone;
        const hasActiveArt = this.store.hasActiveDesign(activeZoneId);
        const activePreflight = this.store.preflight;
        void activePreflight;
        const method = activeZone.printMethod;
        const methodSpec = PRINT_METHODS[method];

        // Language toggle active state + i18n text swap
        document.querySelectorAll<HTMLButtonElement>('[data-paco-lang]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoLang === lang);
        });
        document.querySelectorAll<HTMLElement>('[data-i18n-nl][data-i18n-en]').forEach((el) => {
            const text = lang === 'en' ? el.dataset.i18nEn : el.dataset.i18nNl;
            if (text !== undefined) el.textContent = text;
        });

        this.syncProductTaxonomyDropdowns();

        const refInputEl = document.getElementById('paco-ref-input') as HTMLInputElement | null;
        if (refInputEl) {
            refInputEl.placeholder =
                lang === 'en'
                    ? 'Type ref. number (9367, 8191, 9410)...'
                    : 'Typ ref. nummer (9367, 8191, 9410)...';
            if (document.activeElement !== refInputEl) {
                refInputEl.value = product.ref;
            }
        }
        const specLineEl = document.getElementById('paco-product-spec-line');
        if (specLineEl) {
            const paperShort = product.paperWeight.replace(/\s*grams$/i, 'g');
            specLineEl.textContent = `${product.materialBoard} · ${paperShort} · ${product.fscStatus}`;
        }

        const pmsLookupEl = document.getElementById('paco-pms-lookup') as HTMLInputElement | null;
        if (pmsLookupEl) {
            pmsLookupEl.placeholder =
                lang === 'en' ? 'PMS code (e.g. 286) or #HEX' : 'PMS nr. (bijv. 286) of #HEX';
        }
        this.syncLightingUI(this.viewport3d.getLightingSettings());
        this.syncMaterialUI(this.viewport3d.getMaterialSettings());
        this.syncPostProcessingUI(this.viewport3d.getPostProcessingSettings());

        // Active print zone buttons & status indicators
        document.querySelectorAll<HTMLButtonElement>('[data-paco-zone]').forEach((btn) => {
            const zId = btn.dataset.pacoZone as PrintZone;
            btn.classList.toggle('active', zId === activeZoneId);
        });
        for (const zId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
            const zActive = this.store.hasActiveDesign(zId);
            document
                .querySelectorAll<HTMLElement>(`[data-paco-zone-dot="${zId}"]`)
                .forEach((dot) => {
                    dot.dataset.active = zActive ? 'true' : 'false';
                });
        }

        // Active zone pill in Logo/Artwork card
        const zonePillLabel =
            activeZoneId === 'outside_lid'
                ? lang === 'en'
                    ? 'Outside Lid'
                    : 'Buitenkant'
                : lang === 'en'
                  ? 'Inside Lid'
                  : 'Binnenkant';
        const activeZonePill = document.getElementById('paco-active-zone-pill');
        if (activeZonePill) {
            activeZonePill.textContent = zonePillLabel;
        }

        // 2D Dimensions checkboxes
        const marginsToggle = document.getElementById('paco-toggle-margins') as HTMLInputElement | null;
        if (marginsToggle) {
            marginsToggle.checked = this.store.data.showBorderMargins;
        }
        const sizeToggle = document.getElementById('paco-toggle-size') as HTMLInputElement | null;
        if (sizeToggle) {
            sizeToggle.checked = this.store.data.showArtworkSize;
        }

        // Active print method buttons
        document.querySelectorAll<HTMLButtonElement>('[data-paco-method]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoMethod === method);
        });

        // Print method sub-panels
        document.querySelectorAll<HTMLElement>('[data-paco-method-panel]').forEach((el) => {
            el.hidden = el.dataset.pacoMethodPanel !== method;
        });

        const methodSummary = document.getElementById('paco-method-summary');
        if (methodSummary) {
            methodSummary.textContent = lang === 'en' ? methodSpec.summaryEn : methodSpec.summaryNl;
        }

        // Foil select dropdown (translated to active language)
        const foilSelectEl = document.getElementById('paco-foil-select') as HTMLSelectElement | null;
        if (foilSelectEl) {
            Array.from(foilSelectEl.options).forEach((opt) => {
                const label = lang === 'en' ? opt.dataset.enLabel : opt.dataset.nlLabel;
                if (label) opt.textContent = label;
            });
            if (document.activeElement !== foilSelectEl) {
                foilSelectEl.value = activeZone.foilPrimary;
            }
        }

        // Zeefdruk select, lookup, colour picker, and Full colour toggle
        const keepOrig = activeZone.zeefdrukKeepOriginal;
        const keepOrigEl = document.getElementById('paco-zeefdruk-keep-orig') as HTMLInputElement | null;
        if (keepOrigEl) keepOrigEl.checked = keepOrig;

        const pmsSelectEl = document.getElementById('paco-pms-select') as HTMLSelectElement | null;
        if (pmsSelectEl) {
            Array.from(pmsSelectEl.options).forEach((opt) => {
                if (opt.dataset.customPmsOpt === 'true') {
                    opt.remove();
                    return;
                }
                const label = lang === 'en' ? opt.dataset.enLabel : opt.dataset.nlLabel;
                if (label) opt.textContent = label;
            });
            const currentPms = activeZone.zeefdrukPmsPrimary || 'PMS White';
            const hasOption = Array.from(pmsSelectEl.options).some(
                (opt) => opt.value === currentPms
            );
            if (!hasOption) {
                const customOpt = document.createElement('option');
                customOpt.value = currentPms;
                customOpt.textContent = currentPms;
                customOpt.dataset.customPmsOpt = 'true';
                pmsSelectEl.appendChild(customOpt);
            }
            if (document.activeElement !== pmsSelectEl) {
                pmsSelectEl.value = currentPms;
            }
            pmsSelectEl.disabled = keepOrig;
        }

        if (pmsLookupEl) pmsLookupEl.disabled = keepOrig;

        const customPmsHexEl = document.getElementById('paco-custom-pms-hex') as HTMLInputElement | null;
        if (customPmsHexEl) {
            if (document.activeElement !== customPmsHexEl) {
                customPmsHexEl.value = activeZone.zeefdrukCustomHex || '#FFFFFF';
            }
            customPmsHexEl.disabled = keepOrig;
        }
        const applyNearestBtn = document.getElementById(
            'paco-apply-nearest-pms'
        ) as HTMLButtonElement | null;
        if (applyNearestBtn) applyNearestBtn.disabled = keepOrig;
        const nearestBar = document.getElementById('paco-nearest-pms-bar');
        if (nearestBar) nearestBar.dataset.disabled = keepOrig ? 'true' : 'false';

        this.syncNearestPmsMatch(customPmsHexEl?.value || activeZone.zeefdrukCustomHex || '#FFFFFF');
        this.renderPmsSearchResults(false);

        // Lid slider & animation presets
        const lidSlider = document.getElementById('paco-lid-slider') as HTMLInputElement | null;
        const lidPctEl = document.getElementById('paco-lid-pct');
        const pct = Math.round(this.store.data.lidOpenProgress * 100);
        if (lidSlider && Math.abs(parseFloat(lidSlider.value) - pct) > 0.5) {
            lidSlider.value = String(pct);
        }
        if (lidPctEl) lidPctEl.textContent = `${pct}%`;
        document.querySelectorAll<HTMLButtonElement>('[data-paco-lid-preset]').forEach((btn) => {
            const target = parseFloat(btn.dataset.pacoLidPreset || '0');
            btn.classList.toggle('active', Math.abs(this.store.data.lidOpenProgress - target) < 0.02);
        });

        // Artwork info, sample/add button, remove button
        const art = activeZone.artwork;

        const artFileBadge = document.getElementById('paco-artwork-meta');
        if (artFileBadge) {
            if (hasActiveArt && art) {
                const pathSuffix =
                    art.pathCount !== undefined
                        ? ` · ${art.pathCount} ${lang === 'en' ? 'paths' : 'paden'}`
                        : '';
                artFileBadge.textContent = `${art.fileName} · ${art.isRaster ? 'Raster' : 'Vector'} (${art.naturalWidth}×${art.naturalHeight}${pathSuffix})`;
                artFileBadge.dataset.kind = art.isRaster ? 'raster' : 'vector';
            } else {
                artFileBadge.textContent =
                    lang === 'en' ? 'No design on this zone' : 'Geen ontwerp voor deze zone';
                artFileBadge.dataset.kind = 'empty';
            }
        }

        // Highlight active sample set button (matching active zone's sampleId)
        document.querySelectorAll<HTMLButtonElement>('[data-paco-sample]').forEach((btn) => {
            const isMatch = Boolean(
                hasActiveArt && art?.isSample && art.sampleId === btn.dataset.pacoSample
            );
            btn.classList.toggle('active', isMatch);
        });

        const editTraceBtn = document.getElementById('paco-edit-trace-btn') as HTMLButtonElement | null;
        if (editTraceBtn) {
            editTraceBtn.hidden = !(hasActiveArt && art?.traceSource);
        }

        const removeDesignBtn = document.getElementById('paco-remove-design') as HTMLButtonElement | null;
        if (removeDesignBtn) {
            removeDesignBtn.disabled = !hasActiveArt;
        }

        this.syncReviewUI();
        this.syncPlacementReadouts();
    }

    private syncPlacementReadouts(): void {
        const lang = this.store.data.language;
        const product = this.store.product;
        const activeZoneId = this.store.data.printZone;
        const activeZone = this.store.activeZone;
        const hasActiveArt = this.store.hasActiveDesign(activeZoneId);
        const activePreflight = this.store.preflight;
        void activePreflight;
        const method = activeZone.printMethod;
        const methodSpec = PRINT_METHODS[method];
        const art = activeZone.artwork;

        // Active Design Controls (always shown whenever active zone has a design, hidden in review mode)
        const selectionToolbar = document.getElementById('paco-selection-toolbar');
        const selectionHintText = document.getElementById('paco-selection-hint-text');
        const showToolbar = hasActiveArt && !this.isReviewMode;

        if (selectionToolbar) selectionToolbar.hidden = !showToolbar;
        if (selectionHintText) {
            if (this.isReviewMode) {
                selectionHintText.textContent =
                    lang === 'en'
                        ? 'Read-only proof · Drag canvas: Pan · Scroll: Zoom'
                        : 'Alleen-lezen proef · Sleep canvas: Verschuiven · Scroll: Zoom';
            } else if (hasActiveArt) {
                selectionHintText.textContent =
                    lang === 'en'
                        ? 'Drag logo: Move · Drag canvas: Pan · Scroll: Zoom · Top-left: Scale & Rotate'
                        : 'Sleep logo: Verplaatsen · Sleep canvas: Verschuiven · Scroll: Zoom · Linksboven: Schaal & Rotatie';
            } else {
                selectionHintText.textContent =
                    lang === 'en'
                        ? 'Upload logo in sidebar · Drag canvas: Pan · Scroll: Zoom'
                        : 'Upload logo in zijbalk · Sleep canvas: Verschuiven · Scroll: Zoom';
            }
        }

        const widthSlider = document.getElementById('paco-art-width-slider') as HTMLInputElement | null;
        if (widthSlider && hasActiveArt && art) {
            const maxSliderW = Math.max(25, Math.round(product.widthMm * 1.5));
            widthSlider.min = '15';
            widthSlider.max = String(maxSliderW);
            widthSlider.step = '0.5';
            widthSlider.value = String(activeZone.artworkWidthMm);
        }

        const widthValEl = document.getElementById('paco-art-width-val');
        const coordsValEl = document.getElementById('paco-art-coords-val');
        const inputX = document.getElementById('paco-input-x') as HTMLInputElement | null;
        const inputY = document.getElementById('paco-input-y') as HTMLInputElement | null;
        const inputW = document.getElementById('paco-input-w') as HTMLInputElement | null;
        const inputH = document.getElementById('paco-input-h') as HTMLInputElement | null;
        const inputRot = document.getElementById('paco-input-rot') as HTMLInputElement | null;

        if (hasActiveArt && activePreflight) {
            const m = activePreflight.metrics;
            const rotDeg = activeZone.rotationDeg || 0;
            if (widthValEl) {
                widthValEl.textContent = `${m.artworkWidthMm.toFixed(1)} × ${m.artworkHeightMm.toFixed(1)} mm`;
            }
            if (coordsValEl) {
                const rotSuffix = rotDeg !== 0 ? ` · Rot: ${rotDeg}°` : '';
                coordsValEl.textContent = `X: ${activeZone.offsetXMm.toFixed(1)} mm · Y: ${activeZone.offsetYMm.toFixed(1)} mm${rotSuffix}`;
            }
            if (inputX && document.activeElement !== inputX) {
                inputX.value = activeZone.offsetXMm.toFixed(1);
            }
            if (inputY && document.activeElement !== inputY) {
                inputY.value = activeZone.offsetYMm.toFixed(1);
            }
            if (inputW && document.activeElement !== inputW) {
                inputW.max = String(Math.max(25, Math.round(product.widthMm * 1.5)));
                inputW.value = activeZone.artworkWidthMm.toFixed(1);
            }
            if (inputH && document.activeElement !== inputH) {
                inputH.max = String(Math.max(25, Math.round(product.depthMm * 1.5)));
                inputH.value = m.artworkHeightMm.toFixed(1);
            }
            if (inputRot && document.activeElement !== inputRot) {
                inputRot.value = String(rotDeg);
            }
            document.querySelectorAll<HTMLButtonElement>('[data-paco-rot-quick]').forEach((btn) => {
                const targetDeg = parseFloat(btn.dataset.pacoRotQuick || '0');
                btn.classList.toggle('active', Math.round(rotDeg) === Math.round(targetDeg));
            });
        } else {
            if (widthValEl) widthValEl.textContent = '—';
            if (coordsValEl) {
                coordsValEl.textContent =
                    lang === 'en'
                        ? 'No active design on this zone'
                        : 'Geen actief ontwerp op deze zone';
            }
        }

        // Die Area Meter (for Foliedruk / Diepdruk on active zone)
        const dieMeterWrap = document.getElementById('paco-die-meter');
        const dieFill = document.getElementById('paco-die-meter-fill');
        const dieLabel = document.getElementById('paco-die-meter-label');
        if (dieMeterWrap && dieFill && dieLabel) {
            if (methodSpec.maxDieAreaCm2 !== null && hasActiveArt && activePreflight) {
                const m = activePreflight.metrics;
                dieMeterWrap.hidden = false;
                const pctDie = Math.min(100, (m.dieAreaCm2 / methodSpec.maxDieAreaCm2) * 100);
                dieFill.style.width = `${pctDie}%`;
                dieFill.dataset.status = m.isDieAreaOk ? 'ok' : 'over';
                dieLabel.textContent =
                    lang === 'en'
                        ? `${m.dieAreaCm2.toFixed(1)} / ${methodSpec.maxDieAreaCm2} cm² (${m.dieWidthCm.toFixed(1)} × ${m.dieHeightCm.toFixed(1)} cm incl. 3 cm die margin)`
                        : `${m.dieAreaCm2.toFixed(1)} / ${methodSpec.maxDieAreaCm2} cm² (${m.dieWidthCm.toFixed(1)} × ${m.dieHeightCm.toFixed(1)} cm incl. 3 cm stempelmarge)`;
            } else {
                dieMeterWrap.hidden = true;
            }
        }

        // Max safe & max edge hints
        const maxSafeBtn = document.getElementById('paco-fit-safe');
        const maxEdgeBtn = document.getElementById('paco-fit-edge');
        if (hasActiveArt && art) {
            if (maxSafeBtn) {
                const maxSafeW = computeMaxSafeWidthMm(
                    product,
                    method,
                    art.aspectRatio,
                    activeZone.rotationDeg || 0
                );
                maxSafeBtn.title = `Fit max safe width (${maxSafeW} mm — respects 250 cm² die limit)`;
            }
            if (maxEdgeBtn) {
                const maxEdgeW = computeMaxEdgeWidthMm(
                    product,
                    method,
                    art.aspectRatio,
                    activeZone.rotationDeg || 0
                );
                maxEdgeBtn.title = `Fit to safe edge margin (${maxEdgeW} mm — ignores 250 cm² die limit)`;
            }
        }

        // Print Check (Drukcontrole) across ALL active zones
        const pfCard = document.getElementById('paco-preflight-card');
        const pfBody = document.getElementById('paco-preflight-body');
        const warnList = document.getElementById('paco-preflight-list');
        const warnCountBadge = document.getElementById('paco-preflight-badge');
        const allPreflights = this.store.allZonePreflights;
        const activeZoneIds = this.store.getActiveZones();

        if (warnList && warnCountBadge) {
            if (activeZoneIds.length === 0) {
                warnList.innerHTML = `
                    <li class="pf-item pf-info">
                        <span class="pf-tag">INFO</span>
                        <div class="pf-copy">
                            <p class="pf-nl">${
                                lang === 'en'
                                    ? 'No active design — upload artwork to Outside Lid or Inside Lid.'
                                    : 'Geen actief ontwerp — voeg een logo toe aan buiten- of binnenkant.'
                            }</p>
                        </div>
                    </li>`;
                warnList.hidden = false;
                if (pfBody) pfBody.hidden = false;
                if (pfCard) pfCard.dataset.hasBody = 'true';
                warnCountBadge.textContent = 'IDLE';
                warnCountBadge.dataset.status = 'idle';
            } else {
                const itemsHtml: string[] = [];
                let errorCount = 0;
                let warningCount = 0;

                for (const zId of activeZoneIds) {
                    const pf = allPreflights[zId];
                    if (!pf) continue;
                    const zoneObj = PRINT_ZONES.find((z) => z.id === zId)!;
                    const zoneTag =
                        lang === 'en'
                            ? zoneObj.labelEn
                            : zId === 'outside_lid'
                              ? 'Buitenkant'
                              : 'Binnenkant';

                    for (const item of pf.items) {
                        if (item.severity !== 'error' && item.severity !== 'warning') continue;
                        if (item.severity === 'error') errorCount++;
                        else if (item.severity === 'warning') warningCount++;

                        const msg = lang === 'en' ? item.messageEn : item.messageNl;
                        const prefix = activeZoneIds.length > 1 ? `[${zoneTag}] ` : '';
                        itemsHtml.push(`
                            <li class="pf-item pf-${item.severity}">
                                <span class="pf-tag">${item.severity.toUpperCase()}</span>
                                <div class="pf-copy">
                                    <p class="pf-nl">${prefix}${msg}</p>
                                </div>
                            </li>`);
                    }
                }

                if (errorCount === 0 && warningCount === 0) {
                    warnList.innerHTML = '';
                    warnList.hidden = true;
                    if (pfBody) pfBody.hidden = true;
                    if (pfCard) pfCard.dataset.hasBody = 'false';
                    warnCountBadge.textContent = '✓ OK';
                    warnCountBadge.dataset.status = 'ok';
                } else {
                    warnList.innerHTML = itemsHtml.join('');
                    warnList.hidden = false;
                    if (pfBody) pfBody.hidden = false;
                    if (pfCard) pfCard.dataset.hasBody = 'true';
                    warnCountBadge.dataset.status = errorCount > 0 ? 'error' : 'warning';
                    if (errorCount > 0 && warningCount > 0) {
                        warnCountBadge.textContent = `${errorCount} ERROR${errorCount > 1 ? 'S' : ''} · ${warningCount} WARN`;
                    } else if (errorCount > 0) {
                        warnCountBadge.textContent = `${errorCount} ERROR${errorCount > 1 ? 'S' : ''}`;
                    } else {
                        warnCountBadge.textContent = `${warningCount} WARNING${warningCount > 1 ? 'S' : ''}`;
                    }
                }
            }
        }
    }

    private revokePdfBlobUrls(): void {
        for (const k of ['drukproef', 'opstand', 'stempel'] as PdfDeliverableKind[]) {
            const url = this.pdfBlobUrls[k];
            if (url) {
                URL.revokeObjectURL(url);
                this.pdfBlobUrls[k] = null;
            }
        }
    }

    private syncExportModalControls(): void {
        const style = this.store.data.proofStyle;
        document.querySelectorAll<HTMLButtonElement>('[data-paco-proof-style]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoProofStyle === style);
        });

        const verInput = document.getElementById('paco-proof-version') as HTMLInputElement | null;
        if (verInput && document.activeElement !== verInput) {
            verInput.value = String(this.store.data.version);
        }

        const bumpHint = document.getElementById('paco-ver-bump-hint');
        if (bumpHint) {
            bumpHint.hidden = !this.wasReloadedFromProof;
        }

        const needsStempel = this.store.needsStempel();
        const stempelTab = document.querySelector<HTMLButtonElement>('[data-paco-pdf-tab="stempel"]');
        if (stempelTab) {
            stempelTab.hidden = !needsStempel;
        }
        if (!needsStempel && this.activePdfTab === 'stempel') {
            this.activePdfTab = 'drukproef';
        }

        this.renderZipManifest();
    }

    private renderZipManifest(): void {
        const listEl = document.getElementById('paco-zip-contents-list');
        if (!listEl) return;
        const names = buildExportFilenames(this.store);
        const needsStempel = this.store.needsStempel();

        const rows: Array<[string, string]> = [
            [names.drukproefPdf, 'PDF + STATE'],
            [names.opstandPdf, 'PDF'],
        ];
        if (needsStempel) {
            rows.push([names.stempelPdf, 'PDF 100% K']);
        }
        rows.push([names.previewOutsidePng, 'PNG + STATE']);
        rows.push([names.previewInsidePng, 'PNG + STATE']);

        const addedOriginals = new Set<string>();
        for (const zId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
            const z = this.store.data.zones[zId];
            if (z.enabled && z.artwork && !z.artwork.isSample && z.artwork.originalFile) {
                let origName = z.artwork.originalFile.name;
                if (addedOriginals.has(origName)) {
                    origName = `${zId === 'outside_lid' ? 'outside' : 'inside'}-${origName}`;
                }
                addedOriginals.add(origName);
                rows.push([`01_Original_Artwork/${origName}`, 'ORIGINAL']);
            }
        }

        listEl.innerHTML = rows
            .map(([f, tag]) => `<li><span>${f}</span><span class="zip-tag">${tag}</span></li>`)
            .join('');
    }

    private updateActivePdfFrame(): void {
        document.querySelectorAll<HTMLButtonElement>('[data-paco-pdf-tab]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoPdfTab === this.activePdfTab);
        });

        const frame = document.getElementById('paco-pdf-preview-frame') as HTMLIFrameElement | null;
        const namePill = document.getElementById('paco-active-pdf-name');
        const dlBtn = document.getElementById('paco-download-active-pdf') as HTMLButtonElement | null;
        const names = buildExportFilenames(this.store);

        const activeName =
            this.activePdfTab === 'drukproef'
                ? names.drukproefPdf
                : this.activePdfTab === 'opstand'
                  ? names.opstandPdf
                  : names.stempelPdf;

        if (namePill) namePill.textContent = activeName;
        if (dlBtn) {
            const labelMap: Record<PdfDeliverableKind, string> = {
                drukproef: 'Download Drukproef PDF',
                opstand: 'Download Opstand PDF',
                stempel: 'Download Stempel PDF',
            };
            dlBtn.textContent = labelMap[this.activePdfTab];
            dlBtn.disabled = !this.pdfBundle;
        }

        const blobUrl = this.pdfBlobUrls[this.activePdfTab];
        if (frame && blobUrl) {
            frame.src = `${blobUrl}#view=FitH&toolbar=0&navpanes=0`;
        }
    }

    private async refreshExportPdfs(): Promise<void> {
        const ticket = ++this.pdfGenTicket;
        const loadingBadge = document.getElementById('paco-pdf-loading');
        if (loadingBadge) loadingBadge.hidden = false;

        try {
            const { generateAllProofPdfs } = await import('./pdf-export');
            const bundle = await generateAllProofPdfs(this.store);
            if (this.disposed || ticket !== this.pdfGenTicket) return;

            this.revokePdfBlobUrls();
            this.pdfBundle = bundle;

            const makeUrl = (bytes: Uint8Array): string => {
                const copy = new Uint8Array(bytes.byteLength);
                copy.set(bytes);
                return URL.createObjectURL(new Blob([copy], { type: 'application/pdf' }));
            };

            this.pdfBlobUrls.drukproef = makeUrl(bundle.drukproefBytes);
            this.pdfBlobUrls.opstand = makeUrl(bundle.opstandBytes);
            this.pdfBlobUrls.stempel = bundle.stempelBytes ? makeUrl(bundle.stempelBytes) : null;

            this.updateActivePdfFrame();
        } catch (err) {
            console.error('Failed to generate PDF deliverables:', err);
        } finally {
            if (loadingBadge && ticket === this.pdfGenTicket) {
                loadingBadge.hidden = true;
            }
        }
    }

    private async downloadZipPackage(): Promise<void> {
        const zipBtn = document.getElementById('paco-download-zip') as HTMLButtonElement | null;
        if (zipBtn) zipBtn.disabled = true;
        try {
            if (!this.pdfBundle) {
                await this.refreshExportPdfs();
            }
            if (!this.pdfBundle) return;

            const { default: JSZip } = await import('jszip');
            const names = buildExportFilenames(this.store);
            const zip = new JSZip();

            zip.file(names.drukproefPdf, this.pdfBundle.drukproefBytes);
            zip.file(names.opstandPdf, this.pdfBundle.opstandBytes);
            if (this.pdfBundle.stempelBytes && names.stempelPdf) {
                zip.file(names.stempelPdf, this.pdfBundle.stempelBytes);
            }

            if (this.last3dOutsideUrl) {
                zip.file(names.previewOutsidePng, dataUrlToUint8Array(this.last3dOutsideUrl));
            }
            if (this.last3dInsideUrl) {
                zip.file(names.previewInsidePng, dataUrlToUint8Array(this.last3dInsideUrl));
            }

            const origFolder = zip.folder('01_Original_Artwork');
            const addedOriginals = new Set<string>();
            if (origFolder) {
                for (const zId of ['outside_lid', 'inside_lid'] as PrintZone[]) {
                    const z = this.store.data.zones[zId];
                    if (z.enabled && z.artwork && !z.artwork.isSample && z.artwork.originalFile) {
                        let origName = z.artwork.originalFile.name;
                        if (addedOriginals.has(origName)) {
                            origName = `${zId === 'outside_lid' ? 'outside' : 'inside'}-${origName}`;
                        }
                        addedOriginals.add(origName);
                        origFolder.file(origName, z.artwork.originalFile.bytes);
                    }
                }
            }

            const zipBlob = await zip.generateAsync({ type: 'blob' });
            triggerDownload(zipBlob, names.zipPackage);
        } finally {
            if (zipBtn) zipBtn.disabled = false;
        }
    }

    private async openSubmissionModal(): Promise<void> {
        if (!isFeatureEnabled('export_submission_package', this.edition)) return;
        const backdrop = document.getElementById('paco-modal-backdrop');
        const summaryGrid = document.getElementById('paco-submission-summary');
        const preview3dOut = document.getElementById('paco-submission-3d-outside') as HTMLImageElement | null;
        const preview3dIn = document.getElementById('paco-submission-3d-inside') as HTMLImageElement | null;
        const dl3dOutBtn = document.getElementById('paco-download-3d-outside') as HTMLButtonElement | null;
        const dl3dInBtn = document.getElementById('paco-download-3d-inside') as HTMLButtonElement | null;
        if (!backdrop || !summaryGrid) return;

        const pkg = buildSubmissionPackage(this.store);
        const zoneCards = pkg.zones
            .map(
                (z) => `
                <div>
                    <span>${z.printZoneLabel}</span>
                    <strong>${z.artwork.placedWidthMm} × ${z.artwork.placedHeightMm} mm (L${z.artwork.edgeMarginsMm.left}/R${z.artwork.edgeMarginsMm.right}/T${z.artwork.edgeMarginsMm.top}/B${z.artwork.edgeMarginsMm.bottom})</strong>
                </div>`
            )
            .join('');

        summaryGrid.innerHTML = `
            <div><span>Ref. nummer</span><strong>${pkg.product.ref}</strong></div>
            <div><span>Formaat</span><strong>${pkg.product.formatMm}</strong></div>
            <div><span>Actieve drukzones</span><strong>${pkg.configuration.printZoneLabel}</strong></div>
            <div><span>Druktechniek</span><strong>${pkg.configuration.printMethodLabel}</strong></div>
            <div><span>Opdruk kleur</span><strong>${pkg.configuration.opdrukKleur}</strong></div>
            ${zoneCards}
        `;

        if (preview3dOut) preview3dOut.removeAttribute('src');
        if (preview3dIn) preview3dIn.removeAttribute('src');
        if (dl3dOutBtn) dl3dOutBtn.disabled = true;
        if (dl3dInBtn) dl3dInBtn.disabled = true;

        this.activePdfTab = 'drukproef';
        this.syncExportModalControls();

        backdrop.hidden = false;
        document.body.style.overflow = 'hidden';

        const pdfPromise = this.refreshExportPdfs();
        const snapshots = await this.viewport3d.captureExportSnapshots();
        if (this.disposed) return;

        const serialized = this.store.exportSerializedState(6_000_000);
        this.last3dOutsideUrl = snapshots.outsidePng
            ? embedStateInPngDataUrl(snapshots.outsidePng, serialized)
            : '';
        this.last3dInsideUrl = snapshots.insidePng
            ? embedStateInPngDataUrl(snapshots.insidePng, serialized)
            : '';

        if (preview3dOut && this.last3dOutsideUrl) {
            preview3dOut.src = this.last3dOutsideUrl;
        }
        if (preview3dIn && this.last3dInsideUrl) {
            preview3dIn.src = this.last3dInsideUrl;
        }
        if (dl3dOutBtn) dl3dOutBtn.disabled = !this.last3dOutsideUrl;
        if (dl3dInBtn) dl3dInBtn.disabled = !this.last3dInsideUrl;

        await pdfPromise;
    }

    private closeSubmissionModal(): void {
        const backdrop = document.getElementById('paco-modal-backdrop');
        if (backdrop) backdrop.hidden = true;
        document.body.style.overflow = '';
        this.revokePdfBlobUrls();
        this.pdfBundle = null;
    }

    private applyReviewModeDOM(enabled: boolean): void {
        this.isReviewMode = enabled;
        const root = document.getElementById('paco-studio-root');
        if (root) {
            root.dataset.mode = enabled ? 'review' : 'editor';
            root.dataset.hero = this.heroView;
        }

        const reviewEyebrow = document.querySelector<HTMLElement>('.paco-review-eyebrow');
        if (reviewEyebrow) reviewEyebrow.hidden = !enabled;

        const reviewPdfBtn = document.getElementById('paco-review-download-pdf');
        if (reviewPdfBtn) reviewPdfBtn.hidden = !enabled;

        const modeToggleBtn = document.getElementById('paco-mode-toggle');
        if (modeToggleBtn) {
            modeToggleBtn.hidden = enabled && this.isLockedReview;
        }

        if (enabled) {
            for (const key of ['lighting', 'material', 'fx']) {
                const pop = document.getElementById(`paco-${key}-popover`);
                const btn = document.getElementById(`paco-${key}-toggle`);
                if (pop) pop.hidden = true;
                if (btn) {
                    btn.setAttribute('aria-expanded', 'false');
                    btn.classList.remove('active');
                }
            }
            this.closeSubmissionModal();
            this.closeVectorizeModal();
        }

        this.canvas2d.setReadOnly(enabled);
        this.syncWorkspaceHeight();
        this.setHeroView(this.heroView);
        if (typeof window !== 'undefined') {
            window.requestAnimationFrame(() => {
                if (this.disposed) return;
                this.syncWorkspaceHeight();
                this.canvas2d.render();
                this.viewport3d.resize();
            });
        }
    }

    private enterReviewMode(): void {
        this.store.setPersistenceEnabled(false);
        this.heroView = '3d';
        this.applyReviewModeDOM(true);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('mode', 'review');
            window.history.replaceState(null, '', url.toString());
        }
        this.syncAllUI();
    }

    private exitReviewMode(): void {
        this.applyReviewModeDOM(false);
        const hasProofHash =
            typeof window !== 'undefined' && /(?:^|[#&])proof=/.test(window.location.hash || '');
        if (!hasProofHash) {
            this.store.setPersistenceEnabled(true);
        }
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('mode');
            window.history.replaceState(null, '', url.toString());
        }
        this.syncAllUI();
    }

    private setHeroView(hero: '3d' | '2d'): void {
        this.heroView = hero;
        const root = document.getElementById('paco-studio-root');
        if (root) {
            root.dataset.hero = hero;
        }

        document.querySelectorAll<HTMLButtonElement>('[data-paco-hero]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.pacoHero === hero);
        });

        const pip2d = document.getElementById('paco-pip-2d-overlay');
        if (pip2d) pip2d.hidden = true;

        const pip3d = document.getElementById('paco-pip-3d-overlay');
        if (pip3d) pip3d.hidden = true;

        this.canvas2d.setPipMode(false);
        this.viewport3d.setControlsEnabled(hero === '3d');

        if (this.isReviewMode && hero === '2d') {
            this.canvas2d.resetView();
        }

        requestAnimationFrame(() => {
            if (this.disposed) return;
            if (hero === '2d') {
                this.canvas2d.render();
            } else {
                this.viewport3d.resize();
            }
        });
    }

    private syncReviewUI(): void {
        const lang = this.store.data.language;
        const product = this.store.product;

        const modeToggleBtn = document.getElementById('paco-mode-toggle');
        if (modeToggleBtn) {
            modeToggleBtn.dataset.active = this.isReviewMode ? 'true' : 'false';
            modeToggleBtn.textContent = this.isReviewMode
                ? lang === 'en'
                    ? '← Back to Editor'
                    : '← Terug naar Editor'
                : lang === 'en'
                  ? 'Client Review'
                  : 'Klantvoorbeeld';
        }

        const specPanel = document.getElementById('paco-review-spec-panel');
        if (specPanel) {
            const wCm = Number((product.widthMm / 10).toFixed(1));
            const dCm = Number((product.depthMm / 10).toFixed(1));
            const hCm = Number((product.heightMm / 10).toFixed(1));
            const dimsCm = `${wCm}×${dCm}×${hCm} cm`;
            const activeZones = this.store.getActiveZones();
            const zoneCardsHtml = activeZones
                    .map((zId) => {
                        const z = this.store.data.zones[zId];
                        const pf = this.store.getPreflightForZone(zId);
                        const zTitle =
                            zId === 'outside_lid'
                                ? lang === 'en'
                                    ? 'Outside Lid'
                                    : 'Buitenkant deksel'
                                : lang === 'en'
                                  ? 'Inside Lid'
                                  : 'Binnenkant deksel';
                        const mLabel =
                            lang === 'en'
                                ? PRINT_METHODS[z.printMethod].labelEn
                                : PRINT_METHODS[z.printMethod].labelNl;
                        const cLabel = this.store.getOpdrukKleurLabelForZone(zId);
                        const sizeStr = pf
                            ? `${pf.metrics.rotatedWidthMm.toFixed(1)} × ${pf.metrics.rotatedHeightMm.toFixed(1)} mm`
                            : `${z.artworkWidthMm.toFixed(1)} mm`;
                        const rotStr = z.rotationDeg ? `${z.rotationDeg}°` : '0°';
                        const marginStr = pf
                            ? `L ${pf.metrics.leftMarginMm.toFixed(1)} · R ${pf.metrics.rightMarginMm.toFixed(1)} · T ${pf.metrics.topMarginMm.toFixed(1)} · B ${pf.metrics.bottomMarginMm.toFixed(1)} mm`
                            : '—';
                        return `
                            <div class="review-zone-card">
                                <div class="review-zone-head">${zTitle}</div>
                                <div class="review-zone-line"><span>${lang === 'en' ? 'Print method' : 'Druktechniek'}</span><strong>${mLabel}</strong></div>
                                <div class="review-zone-line"><span>${lang === 'en' ? 'Print colour' : 'Opdruk kleur'}</span><strong>${cLabel}</strong></div>
                                <div class="review-zone-line"><span>${lang === 'en' ? 'Artwork size' : 'Formaat opdruk'}</span><strong>${sizeStr}</strong></div>
                                ${z.rotationDeg ? `<div class="review-zone-line"><span>${lang === 'en' ? 'Rotation' : 'Rotatie'}</span><strong>${rotStr}</strong></div>` : ''}
                                <div class="review-zone-line"><span>${lang === 'en' ? 'Margins' : 'Marges'}</span><strong>${marginStr}</strong></div>
                            </div>
                        `;
                    })
                    .join('');

                specPanel.innerHTML = `
                    <div>
                        <p class="review-spec-title">${lang === 'en' ? 'Proof Specifications' : 'Drukproef Specificaties'}</p>
                        <h2 class="review-spec-product">${product.name}</h2>
                    </div>
                    <div class="review-spec-list">
                        <div class="review-spec-row"><span>Ref. nummer</span><strong>${product.ref}</strong></div>
                        <div class="review-spec-row"><span>${lang === 'en' ? 'Size' : 'Formaat'}</span><strong>${dimsCm} (${product.formatMm})</strong></div>
                        <div class="review-spec-row"><span>${lang === 'en' ? 'Material' : 'Materiaal'}</span><strong>${product.materialBoard}</strong></div>
                        <div class="review-spec-row"><span>${lang === 'en' ? 'Paper' : 'Papier'}</span><strong>${product.paperWeight} · ${product.fscStatus}</strong></div>
                        <div class="review-spec-row"><span>${lang === 'en' ? 'Box colour' : 'Materiaal kleur'}</span><strong><i class="review-swatch-dot" style="background:${product.surfaceHex}"></i>${product.colorName}</strong></div>
                        <div class="review-spec-row"><span>${lang === 'en' ? 'Version' : 'Versie'}</span><strong>VERSIE ${this.store.data.version} / VERSION ${this.store.data.version}</strong></div>
                    </div>
                    ${zoneCardsHtml}
                `;
        }

        const presetSelect = document.getElementById(
            'paco-preset-select'
        ) as HTMLSelectElement | null;
        if (presetSelect) {
            Array.from(presetSelect.options).forEach((opt) => {
                if (!opt.value) {
                    opt.textContent =
                        lang === 'en' ? 'Presets (6) · Custom' : 'Presets (6) · Aangepast';
                } else {
                    const label =
                        lang === 'en' ? opt.dataset.enLabel : opt.dataset.nlLabel;
                    if (label) opt.textContent = label;
                }
            });
            presetSelect.value = this.activePresetId || '';
        }
    }

    private async buildReviewUrl(): Promise<string> {
        const serialized = this.store.exportSerializedState(1_500_000);
        const hash = await encodeStateToUrlHash(serialized);
        const url = new URL(window.location.href);
        url.searchParams.set('mode', 'review');
        url.hash = hash;
        return url.toString();
    }

    private async copyReviewLink(): Promise<void> {
        const lang = this.store.data.language;
        try {
            const reviewUrl = await this.buildReviewUrl();
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(reviewUrl);
            } else {
                const ta = document.createElement('textarea');
                ta.value = reviewUrl;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            this.showToast(
                lang === 'en'
                    ? 'Review link copied to clipboard (read-only client preview).'
                    : 'Review link gekopieerd naar klembord (alleen-lezen klantvoorbeeld).'
            );
        } catch (err) {
            console.error('Failed to copy review link:', err);
            this.showToast(
                lang === 'en'
                    ? 'Could not copy review link to clipboard.'
                    : 'Kon review link niet kopiëren naar klembord.'
            );
        }
    }

    private async openClientPreviewNewTab(): Promise<void> {
        const win = window.open('', '_blank');
        if (win) {
            win.opener = null;
            try {
                const reviewUrl = await this.buildReviewUrl();
                win.location.href = reviewUrl;
                return;
            } catch {
                win.close();
            }
        }
        const reviewUrl = await this.buildReviewUrl();
        window.history.replaceState(null, '', reviewUrl);
        this.enterReviewMode();
    }

    private async downloadReviewDrukproefPdf(): Promise<void> {
        if (!isFeatureEnabled('export_drukproef_pdf', this.edition)) return;
        const btn = document.getElementById('paco-review-download-pdf') as HTMLButtonElement | null;
        const lang = this.store.data.language;
        if (btn) {
            btn.disabled = true;
            btn.textContent = lang === 'en' ? 'Generating PDF...' : 'PDF genereren...';
        }
        try {
            const { generateDrukproefPdf } = await import('./pdf-export');
            const { bytes, filename } = await generateDrukproefPdf(this.store);
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            triggerDownload(new Blob([copy], { type: 'application/pdf' }), filename);
        } catch (err) {
            console.error('Failed to export Drukproef PDF in review mode:', err);
            this.showToast(
                lang === 'en'
                    ? 'Could not generate Drukproef PDF.'
                    : 'Kon Drukproef PDF niet genereren.'
            );
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Download Drukproef PDF';
            }
        }
    }

    private scheduleIntroLidPeek(): void {
        if (this.disposed || this.introPeekCancelled || this.heroView !== '3d') return;
        if (this.store.data.lidOpenProgress > 0.02) return;

        // Cancel immediately on any user interaction with the 3D viewport
        const container3d = document.getElementById('paco-3d-container');
        const cancelOnInteract = () => {
            this.cancelIntroLidPeek();
            container3d?.removeEventListener('pointerdown', cancelOnInteract);
            container3d?.removeEventListener('wheel', cancelOnInteract);
        };
        container3d?.addEventListener('pointerdown', cancelOnInteract, { passive: true });
        container3d?.addEventListener('wheel', cancelOnInteract, { passive: true });

        this.introPeekTimer = window.setTimeout(() => {
            this.introPeekTimer = null;
            if (this.disposed || this.introPeekCancelled || this.lidAutoPlay || this.heroView !== '3d') {
                return;
            }
            const peak = 0.37; // Open Lid preset
            const halfCycleMs = 9300; // Base speed matching ▶ Play button
            // Cosine ease-in-out (~1.25x duration so mid-swing matches Play speed while gliding smoothly into/out of Open Lid)
            const openMs = peak * halfCycleMs * 1.25;
            const holdMs = 650;
            const closeMs = peak * halfCycleMs * 1.25;
            const totalMs = openMs + holdMs + closeMs;
            const smoothEase = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));

            let startTs = 0;
            const step = (ts: number) => {
                if (this.disposed || this.introPeekCancelled || this.lidAutoPlay || this.heroView !== '3d') {
                    this.introPeekRaf = 0;
                    return;
                }
                if (startTs === 0) startTs = ts;
                const elapsed = ts - startTs;
                let progress = 0;
                if (elapsed < openMs) {
                    progress = peak * smoothEase(elapsed / openMs);
                } else if (elapsed < openMs + holdMs) {
                    progress = peak;
                } else if (elapsed < totalMs) {
                    progress = peak * (1 - smoothEase((elapsed - openMs - holdMs) / closeMs));
                } else {
                    progress = 0;
                }

                this.store.data.lidOpenProgress = progress;
                this.viewport3d.applyLidProgress(progress);

                const pct = progress * 100;
                const lidSlider = document.getElementById('paco-lid-slider') as HTMLInputElement | null;
                if (lidSlider) lidSlider.value = pct.toFixed(2);
                const lidPctEl = document.getElementById('paco-lid-pct');
                if (lidPctEl) lidPctEl.textContent = `${Math.round(pct)}%`;
                document.querySelectorAll<HTMLButtonElement>('[data-paco-lid-preset]').forEach((btn) => {
                    const target = parseFloat(btn.dataset.pacoLidPreset || '0');
                    btn.classList.toggle('active', Math.abs(progress - target) < 0.02);
                });

                if (elapsed < totalMs) {
                    this.introPeekRaf = window.requestAnimationFrame(step);
                } else {
                    this.introPeekRaf = 0;
                    container3d?.removeEventListener('pointerdown', cancelOnInteract);
                    container3d?.removeEventListener('wheel', cancelOnInteract);
                }
            };
            this.introPeekRaf = window.requestAnimationFrame(step);
        }, 900);
    }

    private cancelIntroLidPeek(): void {
        this.introPeekCancelled = true;
        if (this.introPeekTimer !== null) {
            window.clearTimeout(this.introPeekTimer);
            this.introPeekTimer = null;
        }
        if (this.introPeekRaf) {
            window.cancelAnimationFrame(this.introPeekRaf);
            this.introPeekRaf = 0;
        }
    }

    private startLidAutoPlay(): void {
        this.cancelIntroLidPeek();
        if (this.lidAutoPlay || this.disposed) return;
        this.lidAutoPlay = true;
        this.lidAutoPlayLastTs = 0;
        this.lidAutoPlayHoldMs = 0;
        if (this.store.data.lidOpenProgress >= 0.995) {
            this.lidAutoPlayDir = -1;
        } else if (this.store.data.lidOpenProgress <= 0.005) {
            this.lidAutoPlayDir = 1;
        }
        this.syncLidAutoPlayButton();

        // Smooth 60+ FPS interpolated slow-motion ping-pong (70% speed: 9.3s per half-cycle + 350ms gentle pause at ends)
        const halfCycleMs = 9300;
        const endHoldMs = 350;

        const step = (ts: number) => {
            if (!this.lidAutoPlay || this.disposed) return;
            if (this.lidAutoPlayLastTs === 0) {
                this.lidAutoPlayLastTs = ts;
                this.lidAutoPlayRaf = window.requestAnimationFrame(step);
                return;
            }
            const dt = Math.min(64, Math.max(0, ts - this.lidAutoPlayLastTs));
            this.lidAutoPlayLastTs = ts;

            if (this.lidAutoPlayHoldMs > 0) {
                this.lidAutoPlayHoldMs = Math.max(0, this.lidAutoPlayHoldMs - dt);
                this.lidAutoPlayRaf = window.requestAnimationFrame(step);
                return;
            }

            let next = this.store.data.lidOpenProgress + (dt / halfCycleMs) * this.lidAutoPlayDir;
            if (next >= 1) {
                next = 1;
                this.lidAutoPlayDir = -1;
                this.lidAutoPlayHoldMs = endHoldMs;
            } else if (next <= 0) {
                next = 0;
                this.lidAutoPlayDir = 1;
                this.lidAutoPlayHoldMs = endHoldMs;
            }

            this.store.data.lidOpenProgress = next;
            this.viewport3d.applyLidProgress(next);

            const pct = next * 100;
            const lidSlider = document.getElementById('paco-lid-slider') as HTMLInputElement | null;
            if (lidSlider) lidSlider.value = pct.toFixed(2);
            const lidPctEl = document.getElementById('paco-lid-pct');
            if (lidPctEl) lidPctEl.textContent = `${Math.round(pct)}%`;
            document.querySelectorAll<HTMLButtonElement>('[data-paco-lid-preset]').forEach((btn) => {
                const target = parseFloat(btn.dataset.pacoLidPreset || '0');
                btn.classList.toggle('active', Math.abs(next - target) < 0.02);
            });

            this.lidAutoPlayRaf = window.requestAnimationFrame(step);
        };
        this.lidAutoPlayRaf = window.requestAnimationFrame(step);
    }

    private stopLidAutoPlay(): void {
        this.cancelIntroLidPeek();
        if (!this.lidAutoPlay && !this.lidAutoPlayRaf) return;
        this.lidAutoPlay = false;
        if (this.lidAutoPlayRaf) {
            window.cancelAnimationFrame(this.lidAutoPlayRaf);
            this.lidAutoPlayRaf = 0;
        }
        this.syncLidAutoPlayButton();
    }

    private syncLidAutoPlayButton(): void {
        const btn = document.getElementById('paco-lid-autoplay');
        if (!btn) return;
        btn.classList.toggle('playing', this.lidAutoPlay);
        btn.setAttribute('aria-pressed', this.lidAutoPlay ? 'true' : 'false');
        btn.textContent = this.lidAutoPlay ? '⏸' : '▶';
    }

    dispose(): void {
        this.disposed = true;
        this.stopLidAutoPlay();
        if (this.toastTimer !== null) {
            window.clearTimeout(this.toastTimer);
            this.toastTimer = null;
        }
        this.revokePdfBlobUrls();
        if (this.unsubscribe) this.unsubscribe();
        window.removeEventListener('resize', this.resizeHandler);
        if (this.outsideClickHandler) {
            document.removeEventListener('click', this.outsideClickHandler);
            this.outsideClickHandler = null;
        }
        this.canvas2d.dispose();
        this.viewport3d.dispose();
    }
}
