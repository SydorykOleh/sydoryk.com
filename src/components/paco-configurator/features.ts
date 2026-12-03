export type ConfiguratorEdition = 'preview' | 'studio';

/**
 * Feature rollout lifecycle:
 * - 'todo'    : Planned backlog item (not enabled anywhere yet).
 * - 'staged'  : Built & active ONLY on the private internal Studio route (/paco-studio-internal).
 * - 'preview' : Active on BOTH the public Client Preview route (/paco-configurator) and Studio.
 *
 * To promote a feature for the client after approval, change its status
 * from 'staged' -> 'preview' and rebuild.
 */
export type FeatureStatus = 'todo' | 'staged' | 'preview';

export type FeatureId =
    | 'viewer_3d'
    | 'viewer_2d_drukproef'
    | 'catalog_taxonomy'
    | 'print_methods_rules'
    | 'dual_print_zones'
    | 'vector_upload'
    | 'client_review_mode'
    | 'bilingual_ui'
    | 'raster_vectorize'
    | 'export_submission_package'
    | 'export_drukproef_pdf'
    | 'save_load_state'
    | 'share_review_link'
    | 'presets_switcher'
    | 'lighting_postfx_studio'
    | 'full_catalog_sync'
    | 'magento_embed_api'
    | 'illustrator_bridge'
    | 'multi_color_zeefdruk'
    | 'client_approval_signoff'
    | 'auto_crop_safe_margins'
    | 'custom_safe_margins';

export interface FeatureDefinition {
    id: FeatureId;
    title: string;
    category: 'Core Viewer' | 'Artwork & Print' | 'Export & Handoff' | 'Studio & Workflow' | 'Platform';
    status: FeatureStatus;
    notes: string;
}

export const PACO_FEATURES: readonly FeatureDefinition[] = [
    // --- PREVIEW (Client-facing default /paco-configurator + Studio) ---
    {
        id: 'viewer_3d',
        title: 'Interactive 3D Viewport + Houdini Fold Animation',
        category: 'Core Viewer',
        status: 'preview',
        notes: 'Real-time 3D magnetic box viewer with open/close fold playback and camera presets.',
    },
    {
        id: 'viewer_2d_drukproef',
        title: 'Live 1:1 Synced 2D Drukproef / Opstand',
        category: 'Core Viewer',
        status: 'preview',
        notes: 'Interactive 2D technical layout sheet synchronized in real time with the 3D viewport.',
    },
    {
        id: 'catalog_taxonomy',
        title: 'Product Taxonomy & Strict Ref. Nummer Search',
        category: 'Core Viewer',
        status: 'preview',
        notes: 'Top-down Type -> Subtype -> Size -> Color filters + Ref. nummer search (9367, 8191, 9410).',
    },
    {
        id: 'print_methods_rules',
        title: 'Print Techniques + Live 250 cm² / Margin Validation',
        category: 'Artwork & Print',
        status: 'preview',
        notes: 'Foliedruk, Diepdruk, Zeefdruk, and Digitale Druk with real Paco print constraints.',
    },
    {
        id: 'dual_print_zones',
        title: 'Outside Lid & Inside Lid Print Zones',
        category: 'Artwork & Print',
        status: 'preview',
        notes: 'Independent artwork placement and print method configuration per zone.',
    },
    {
        id: 'vector_upload',
        title: 'Vector Logo Upload (.SVG, .PDF, .AI) + Sample Logos',
        category: 'Artwork & Print',
        status: 'preview',
        notes: 'Direct vector artwork upload works in preview; raster auto-conversion stays staged.',
    },
    {
        id: 'client_review_mode',
        title: 'Read-Only Client Review View',
        category: 'Core Viewer',
        status: 'preview',
        notes: 'Clean client-facing read-only proof inspection view (3D + 2D switcher + specs).',
    },
    {
        id: 'bilingual_ui',
        title: 'NL / EN Bilingual Interface',
        category: 'Core Viewer',
        status: 'preview',
        notes: 'Full Dutch and English UI labels and domain terminology.',
    },

    // --- STAGED (Built, private /paco-studio-internal ONLY) ---
    {
        id: 'raster_vectorize',
        title: 'Raster-to-Vector Auto-Conversion Studio (.PNG/.JPG -> .SVG)',
        category: 'Artwork & Print',
        status: 'staged',
        notes: 'Interactive threshold/trace modal for converting raster logos into production vectors.',
    },
    {
        id: 'export_submission_package',
        title: 'Export Submission Package (ZIP + Production Files)',
        category: 'Export & Handoff',
        status: 'staged',
        notes: 'Packages Drukproef PDF, vector artwork, preview renders, and order metadata into ZIP.',
    },
    {
        id: 'export_drukproef_pdf',
        title: 'Print-Ready Drukproef PDF Export',
        category: 'Export & Handoff',
        status: 'staged',
        notes: 'Generates official Paco Drukproef PDF directly from the live configurator state.',
    },
    {
        id: 'save_load_state',
        title: 'Save / Load Project State (.json / .pdf / .png / .zip)',
        category: 'Studio & Workflow',
        status: 'staged',
        notes: 'Persist and restore full multi-zone configurator sessions from embedded state files.',
    },
    {
        id: 'share_review_link',
        title: 'Shareable Client Review Link (#proof=...)',
        category: 'Studio & Workflow',
        status: 'staged',
        notes: 'Encodes proof state into a compact shareable URL for client review.',
    },
    {
        id: 'presets_switcher',
        title: 'Built-In 6-Preset Proof Switcher',
        category: 'Studio & Workflow',
        status: 'preview',
        notes: 'One-click showcase presets across box SKUs, zones, brands, and printing methods.',
    },
    {
        id: 'lighting_postfx_studio',
        title: '3D Lighting & Post-Processing Studio Controls',
        category: 'Studio & Workflow',
        status: 'staged',
        notes: 'Fine-tuning popover for studio HDRI lighting, exposure, and post-processing.',
    },

    // --- TODO (Planned Roadmap Backlog) ---
    {
        id: 'full_catalog_sync',
        title: 'Expanded Paco SKU Catalog (Top 25-50 Boxes & Bags)',
        category: 'Platform',
        status: 'todo',
        notes: 'Procedural Houdini batch export for Paco top-selling magnetic boxes, gift boxes, and bags.',
    },
    {
        id: 'magento_embed_api',
        title: 'Magento / pacoverpakkingen.nl Embed & Cart Handoff',
        category: 'Platform',
        status: 'todo',
        notes: 'Iframe/widget integration directly on product pages with quote/cart payload handoff.',
    },
    {
        id: 'illustrator_bridge',
        title: 'Direct Illustrator / Pre-Press Proof Handoff',
        category: 'Export & Handoff',
        status: 'todo',
        notes: 'Export structured coordinates + artwork to auto-populate production .ai templates.',
    },
    {
        id: 'multi_color_zeefdruk',
        title: 'Multi-PMS Spot Color Separation for Zeefdruk',
        category: 'Artwork & Print',
        status: 'todo',
        notes: 'Support 2+ PMS ink layers with individual color swatches and pricing tiers.',
    },
    {
        id: 'client_approval_signoff',
        title: 'Client Sign-Off & Timestamped Approval Log',
        category: 'Platform',
        status: 'todo',
        notes: 'One-click "Approve Proof" workflow with email confirmation and revision lock.',
    },
    {
        id: 'auto_crop_safe_margins',
        title: 'Auto-Crop Artwork to Safe Margins (Checkbox)',
        category: 'Artwork & Print',
        status: 'todo',
        notes: 'Toggleable checkbox to automatically clip/fit uploaded artwork strictly inside safe print margins.',
    },
    {
        id: 'custom_safe_margins',
        title: 'Adjustable Safe Margin Size Controls',
        category: 'Artwork & Print',
        status: 'todo',
        notes: 'Allow customizing safe margin clearances (mm) per product SKU or print technique.',
    },
] as const;

export const FEATURE_MAP: Record<FeatureId, FeatureDefinition> = PACO_FEATURES.reduce(
    (acc, feature) => {
        acc[feature.id] = feature;
        return acc;
    },
    {} as Record<FeatureId, FeatureDefinition>
);

export function isFeatureEnabled(id: FeatureId, edition: ConfiguratorEdition): boolean {
    const status = FEATURE_MAP[id].status;
    if (edition === 'studio') {
        return status === 'staged' || status === 'preview';
    }
    return status === 'preview';
}

export function getFeaturesByStatus(status: FeatureStatus): FeatureDefinition[] {
    return PACO_FEATURES.filter((f) => f.status === status);
}
