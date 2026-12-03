# Paco Verpakkingen — 3D + 2D Interactive Drukproef Configurator

## 1. Editions & Routes

Both routes share [`src/components/paco-configurator/PacoConfiguratorPage.astro`](../src/components/paco-configurator/PacoConfiguratorPage.astro) and display an automatic build-time git version badge (`v0.1.<commitCount> · <shortHash>`). Website `<Nav>` and `<Footer>` are hidden (`hideNav`, `hideFooter`) so the workspace fills the viewport cleanly.

| Route | Edition | Purpose | Search / Sitemap |
| --- | --- | --- | --- |
| `/paco-configurator` | `preview` (default) | Client-facing stripped preview (`3D Proof Preview`) | Public |
| `/paco-studio-internal` | `studio` (private) | Full internal studio build (`3D Proof Studio`) | `noindex, nofollow` + excluded from `sitemap-0.xml` |

### Feature Rollout Registry (`features.ts`)
- Single source of truth: [`src/components/paco-configurator/features.ts`](../src/components/paco-configurator/features.ts)
- Roadmap board: [`docs/paco-configurator-roadmap.md`](paco-configurator-roadmap.md)
- Statuses:
  - `'todo'` — Planned backlog (not enabled anywhere)
  - `'staged'` — Built & active **only** on `/paco-studio-internal` (omitted from HTML + runtime-guarded on `/paco-configurator`)
  - `'preview'` — Active on both `/paco-configurator` and `/paco-studio-internal`

Promote any staged feature to the client preview by changing its status from `'staged'` → `'preview'` in `features.ts` and rebuilding.

---

## 2. Component Architecture (`src/components/paco-configurator/`)

- `PacoConfiguratorPage.astro` — Shared single-line header, left configuration sidebar, unified 3D & 2D full-height viewports, and build-time feature gating.
- `features.ts` — Typed `todo` / `staged` / `preview` feature flags.
- `catalog.ts` — Flagship magnetic box SKUs (`9367`, `8191`, `9410`) matching `pacoverpakkingen.nl` taxonomy (`Magneetdozen` / `Magnetic Boxes`, `Elegant+ FSC®`, `Premium+ FSC®`), unified `surfaceHex`/`interiorHex` substrate colors, refined satin-metallic foil gradients, PMS swatches, and 6 built-in dual-zone `PROOF_PRESETS`.
- `artwork-processor.ts` — Built-in vector sample brands (`Atelier Nord`, `Maison Lumière`, `De Vos Koffie`), `.SVG`/`.PDF`/`.AI` vector loader, and staged raster-to-vector tracer.
- `preflight.ts` — Live validation for 250 cm² max die area (`(W + 3 cm) × (H + 3 cm) ≤ 250 cm²`), print-method safe margins (`15 mm` Foil/Deboss, `20 mm` Zeefdruk, `10 mm` UV), and `computeMaxSafeWidthMm()`.
- `state.ts` — Reactive `ConfiguratorStore` keeping 3D, 2D, and UI synchronized.
- `canvas2d.ts` — Millimeter-locked (`10 mm` minor / `50 mm` major) sRGB 2D `Drukproef` / `Opstand` renderer with cartographic dynamic scale bar, identical `pxPerMm` across Outside & Inside lids, 60° top-left blind deboss bevel simulation, and `2048px` `generateLidTextures()` for crisp 3D PBR maps.
- `viewport3d.ts` — Battle-tested `THREE.WebGLRenderer` with `NeutralToneMapping` + `SRGBColorSpace` (mirroring Illustrator sRGB screen preview), tight close-distance `2048×2048` `PCFSoftShadowMap` shadows (`normalBias: 0.0008`), studio PMREM lighting, Houdini GLB loader (with hoisted multi-primitive `box_lid` transform sync), and 60 FPS interpolated ping-pong auto-play.
- `PacoConfiguratorApp.ts` — DOM controller, strict top-down taxonomy filters (`Type → Subtype → Size → Color`) + strict `Ref. nummer` search, 60 FPS slow-motion ping-pong animation loop, dynamic full-screen workspace sizing, and runtime edition guards.
- `pdf-export.ts` / `submission.ts` / `embedded-state.ts` — Staged production Drukproef PDF, ZIP submission package, and state persistence modules (active on `/paco-studio-internal` only).

---

## 3. Houdini → `GLB` Export Contract

Exported via `G:\studio\clients\PacoVerpakkingen\2026-06-PacoVerpakkingen\05_agent\scripts\paco_usd_to_glb.py` into `public/models/paco/`:

- `public/models/paco/9367.glb` — *Magneetdoos - Wit kraft - Elegant+ FSC®* (`180 × 180 × 80 mm`)
- `public/models/paco/8191.glb` — *Magneetdoos A4 - Zwart kraft - Premium+ FSC®* (`350 × 250 × 100 mm`)
- `public/models/paco/9410.glb` — *Magneetdoos - Koningsblauw kraft - Premium+ FSC®* (`190 × 90 × 70 mm`)

Contract:
- **Units & Orientation:** Meters (`1 m = 1000 mm`), Y-up, resting on `y = 0`, front magnetic flap facing `+Z`, back hinge along `-Z`.
- **Animation Clip:** Single `box_unfold` `AnimationClip` (`t = 0` closed → `t = 0.37 * duration` open lid → `t = duration` flat).
- **Material & Mesh Naming:** `print_lid_outside` (`UV 0..1`), `print_lid_inside` (`UV 0..1`), and `box_body`.

---

## 4. Local Dev Note
- Running `astro build` while `astro dev` is running can invalidate `node_modules/.vite` (`504 Outdated Optimize Dep`). If that happens, stop `astro dev`, delete `node_modules/.vite`, and restart `astro dev`.
