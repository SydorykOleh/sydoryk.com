# Paco Configurator — Feature Roadmap & Rollout Board

Single source of truth for runtime/build-time feature flags:
[`src/components/paco-configurator/features.ts`](../src/components/paco-configurator/features.ts)

## Routes & Editions

| Route | Edition | Audience | Indexed / Sitemap |
| --- | --- | --- | --- |
| `/paco-configurator` | `preview` (default) | Client preview / pitch demo | Yes (public demo) |
| `/paco-studio-internal` | `studio` (private) | Internal / full latest build | **No** (`noindex, nofollow` + excluded from sitemap) |

## Feature Status Lifecycle

- **`todo`** — Planned backlog item (not built yet; great for Phase 2 / Q1–Q2 scope proposals).
- **`staged`** — Built and active **only** on `/paco-studio-internal` (hidden & unrendered on `/paco-configurator`).
- **`preview`** — Active on **both** `/paco-configurator` (client preview) and `/paco-studio-internal`.

> **How to promote a feature:** Change its `status` in `src/components/paco-configurator/features.ts` (e.g. `'staged'` → `'preview'`) and run `astro build`.

---

## Current Board

### `preview` (Client-Facing Default)
- [x] `viewer_3d` — Interactive 3D Viewport + Houdini Fold Animation
- [x] `viewer_2d_drukproef` — Live 1:1 Synced 2D Drukproef / Opstand
- [x] `catalog_taxonomy` — Product Taxonomy (`Type → Subtype → Size → Color`) & Strict `Ref. nummer` Search (`9367`, `8191`, `9410`)
- [x] `print_methods_rules` — Print Techniques (`Foliedruk`, `Diepdruk`, `Zeefdruk`, `Digitale Druk`) + Live 250 cm² / Margin Validation
- [x] `dual_print_zones` — Outside Lid & Inside Lid Print Zones
- [x] `vector_upload` — Vector Logo Upload (`.SVG`, `.PDF`, `.AI`) + Sample Logos
- [x] `client_review_mode` — Read-Only Client Review View
- [x] `bilingual_ui` — NL / EN Bilingual Interface
- [x] `presets_switcher` — Built-In 6-Preset Proof Switcher

### `staged` (Private Studio Only — Ready to Unlock After Approval)
- [x] `raster_vectorize` — Raster-to-Vector Auto-Conversion Studio (`.PNG`/`.JPG` → `.SVG`)
- [x] `export_submission_package` — Export Submission Package (ZIP + Production Files)
- [x] `export_drukproef_pdf` — Print-Ready Drukproef PDF Export
- [x] `save_load_state` — Save / Load Project State (`.json` / `.pdf` / `.png` / `.zip`)
- [x] `share_review_link` — Shareable Client Review Link (`#proof=...`)
- [x] `lighting_postfx_studio` — 3D Lighting & Post-Processing Studio Controls

### `todo` (Future Roadmap Backlog)
- [ ] `full_catalog_sync` — Expanded Paco SKU Catalog (Top 25–50 Boxes & Bags)
- [ ] `magento_embed_api` — Magento / `pacoverpakkingen.nl` Embed & Cart Handoff
- [ ] `illustrator_bridge` — Direct Illustrator / Pre-Press Proof Handoff
- [ ] `multi_color_zeefdruk` — Multi-PMS Spot Color Separation for Zeefdruk
- [ ] `client_approval_signoff` — Client Sign-Off & Timestamped Approval Log
- [ ] `auto_crop_safe_margins` — Auto-Crop Artwork to Safe Margins (Checkbox)
- [ ] `custom_safe_margins` — Adjustable Safe Margin Size Controls

---

## Technical References (Phase 1 / Future Integrations)

### Client-Side Raster-to-Vector (`raster_vectorize`) — `Jeramai/unraster`
- **Repository:** https://github.com/Jeramai/unraster (live demo: https://unraster.app)
- **License:** **MIT** (third-party decoders under permissive MIT/BSD/Apache/IJG/libtiff — retain `LICENSE` and `THIRD-PARTY-NOTICES.md` when vendoring).
- **Pre-built WASM bundle (no Rust/Docker needed to integrate):** Located in `web/src/wasm/` of the repo:
  - `engine.js` (~10.3 KB)
  - `engine.d.ts` (~2.2 KB)
  - `engine_bg.wasm` (~1.19 MB — lazy-load inside a Web Worker **only** when a raster image is uploaded so initial page load stays 0 KB heavier).
- **Worker API:** `init({ module_or_path })` → `vectorize(bytes, filename, progressCb)` returning `svg`, `pdf`, `eps`, and `dxf` buffers completely client-side (zero server cost, client logos never leave the browser).
- **Paco Notes:** For 1-color `Foliedruk` / `Diepdruk`, consider an optional background-removal or monochrome threshold pre-pass (or flattening the output SVG to 1 spot color) so die/stempel paths stay clean.
