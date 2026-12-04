# Paco 3D+2D Configurator — Session Handoff (2026-12-04)

## 1. Completed in This Session

### 3D Material & Realism (`kraft-material.ts`, `viewport3d.ts`, `public/textures/paco/`)
- **2K GSG Kraft Textures (`2048×2048` WebP):** Baked from `G:\studio\library\Greyscalegorilla\` into `public/textures/paco/`:
  - `kraft_base_normal.webp` (660 KB) & `kraft_base_rough.webp` (147 KB) — `EggshellCelluloseCardstock`
  - `kraft_scratches.webp` (1823 KB) — `Scratches13`
  - `kraft_smudges.webp` (1004 KB) — `Smudges35`
- **4-Layer Houdini Parity (`KraftSurfaceComposer` in `kraft-material.ts`):**
  - `Base1` (Cellulose): `Amount`, `Scale`, `Normal Amount`, `Rough CC (Gamma / Lift / Gain)`, `Color Effect (Amount / Gamma)`
  - `Imperfection1` (Scratches): `Amount`, `Scale`, `Bump Amount`, `Rough Effect`, `Color Effect (Amount / Gamma)`
  - `Imperfection2` (Smudges): `Amount`, `Scale`, `Color Effect (Amount / Gamma)`, `Rough Effect`
  - `Procedural` (Board Warp): `Amount`, `Scale`, `Gamma`, `Bump Amount`, `Rough Effect`, `Color Effect (Amount / Gamma)`
  - Setting all 4 `Amount` sliders to `0` yields pure flat normal/roughness/albedo (same as no textures).
  - Fixed `Scale` (`0.25–3.0`, step `0.25`) using `Math.max(1, Math.round(scale * 4))` on a `1.0 tile/m` base so every step visibly changes density while staying 100% seamless.
  - **2K + Responsive Preview:** Renders 512px live preview while scrubbing sliders and settles to crisp 2K (`2048×2048` body / `1024×1024` lid) 140 ms after release (fixed-size output canvases for WebGPU + WebGL2 safety).
- **Masked Lid Surface & Exact Lid-to-Body Parity:**
  - Added `artworkMaskCanvas` to `LidTextureSet` (`canvas2d.ts`).
  - Bare kraft areas on both `outside_lid` and `inside_lid` receive **100% direct kraft roughness, normal, and smudge breakup** (matching adjacent flaps/walls identically).
  - **Only design/artwork pixels** are attenuated by `Design Texture Scale` (`lidTextureScale`, default `50%`).
- **Physical 3D Debossing (`diepdruk`):**
  - Removed fake baked 2D highlight/shadow bevels from 3D `colorCanvas` (kept only on 2D Drukproef); left subtle compressed-fiber cavity darkening only.
  - Replaced bump with a 3-pass blurred height ramp (`debossBlurPx`, default `5.0 px`) converted directly into tangent-space **normals** blended into `lidNormalTex` (avoids Three.js ignoring `bumpMap` when `normalMap` is active).
  - `Deboss Depth` (`debossBumpScale`, default `1.0`) and `Deboss Edge Blur` react dynamically to 3D studio lighting.
- **White Studio PMREM & Seam/Floor Fixes:**
  - Added dark negative-fill flags to `createStudioEnvironmentScene()` and enabled `sheen` on substrate materials.
  - Enabled `THREE.DoubleSide` on `baseSubstrateMat` and added a `minY < 0` floor-clamp guard in `applyLidProgress()` so `8191`'s lid never clips under the floor.

### Houdini → USD → GLB Pipeline (`paco_usd_to_glb.py`, `paco-usd-to-glb.cmd`)
- Updated `G:\studio\clients\PacoVerpakkingen\2026-06-PacoVerpakkingen\05_agent\scripts\paco_usd_to_glb.py`:
  - Exports locked rest-frame (`1001`) meter-scale UVs (honoring Houdini `primvars:st` if present) into `TEXCOORD_0` (body/walls/flaps/hinges) and `TEXCOORD_1` (lid print faces, keeping `TEXCOORD_0` as `[0..1]` for artwork).
  - Tightened keyframe interpolation target (`0.90 mm → 0.15 mm`) to eliminate ~78% subflap seam gaps.
  - Updated `PRODUCT_SUBSTRATE_RGB['9410']` to `#243045`.
  - Re-exported `public/models/paco/9367.glb`, `8191.glb`, `9410.glb`.
- Added Houdini TOPs wrapper: `G:\studio\clients\PacoVerpakkingen\2026-06-PacoVerpakkingen\05_agent\scripts\paco-usd-to-glb.cmd`.
  - TOPs command: `...\paco-usd-to-glb.cmd "@pdg_input" --out-dir "G:\studio\tech\sydoryk.com\public\models\paco"`

### UI, Spec & Parser Fixes
- **3 Mutually-Exclusive Studio Menus (`/paco-studio-internal` only):** Split into **Lighting**, **Material** (`Global Surface` + 4 layer tabs + `Copy` JSON defaults), and **Post-FX**. Only one popover can be open at a time; `/paco-configurator` client preview stays clean and uses defaults.
- **Animation Label:** Renamed `Lid` / `Deksel` → **`Fold`** / **`Vouwen`**.
- **Unified Top Header:** Editor and Client Review modes now keep the same top menu bar without shifting or hiding controls.
- **9410 Royal Blue Kraft Color:** Calibrated from overly vivid `#152F66` to muted matte kraft **`#243045`** (3D PBR) and **`#2B364C`** (2D Drukproef, via `surfaceHex2d`).
- **Safe Margin:** Updated `safeMarginMm` to **10 mm** across print methods in `catalog.ts`.
- **PDF/AI Upload Fix (`artwork-processor.ts`):** Fixed Vite/Astro worker bundling via `import('pdfjs-dist/build/pdf.worker.min.mjs?url')` (previously 404'd in production, causing `Could not parse vector file` on `.pdf`/`.ai` uploads including raster-in-PDF logos like `Dame_Blanche_logo.pdf`).

---

## 2. Open Items / Next Session Plan

1. **Quick Bug Fix (Inside Gusset Color Mismatch):**
   - In `viewport3d.ts` (`computeMeshCavityAo`), `isFoldPart` (`subflap` / `hinge`) adds an extra `+18%` `creaseOcc` vertex-color darkening that `box_back`/`box_front` do not get — causing the two diagonal inner gusset flaps to look darker than the back wall behind them. This is physically inaccurate (on real boxes, inner gussets are the same continuous kraft paper sheet and should match 100%, with only real shadow along the 1 mm step). Remove `creaseOcc` on flat inner gusset faces so the whole interior matches evenly.
2. **Test & Dial In Final Material Defaults:**
   - Open `/paco-studio-internal`, verify lid-to-flap roughness parity on `9410` / `8191` / `9367`, tune `Base1` / `Imperfection1` / `Imperfection2` / `Procedural` + `Deboss Depth` (`1.0`), click **Copy** in the Material menu, and paste the finalized defaults into `DEFAULT_MATERIAL_SETTINGS` (`kraft-material.ts`).
2. **Houdini Re-Export (Animation, UVs, Bevels, TOPs):**
   - Fix `8191` lid dip under floor in Houdini animation (floor-clamp guard in `viewport3d.ts` handles it cleanly until then).
   - Overwrite `uv` (`primvars:st`) on flat rest frame `1001` in real-world meter scale and add subtle `0.5–0.8 mm` `PolyBevel` on outer box edges.
   - Wire `paco-usd-to-glb.cmd` into Houdini TOPs downstream of the USD ROP for one-click `.usda → .glb` export directly into `public/models/paco/`.
3. **Commit & Deploy:**
   - Review `git status` in both `G:\studio\tech\sydoryk.com` and `G:\studio\clients\PacoVerpakkingen\2026-06-PacoVerpakkingen`, commit changes, and push when ready.
4. **Future Features (Backlog):**
   - Lifestyle scenes (table/studio environments) and automated multi-angle render collages.
   - **2D vs. 3D Color Architecture (for full catalog scaling):** Store **1 canonical accurate color** per product (`surfaceHex` for 2D Drukproef) and apply an automatic `calibrateKraftAlbedoFor3D(hex)` PBR correction in `viewport3d.ts` (subtle desaturation + physically plausible albedo floor/ceiling for matte kraft), with an optional `surfaceHex3d?: string` override only when a specific dye needs manual tuning.
   - Note on WebGPU vs. WebGL2: App runs `THREE.WebGPURenderer` first (Chrome/Edge) and automatically falls back to WebGL2 on browsers without default WebGPU (e.g., Zen/Firefox).


---

## 3. Completed in Session 2 (2026-12-04 Evening — v0.2)

### Two-Material Architecture (`viewport3d.ts`, `kraft-material.ts`)
- **Box Substrate Material (`baseSubstrateMat`):** Now covers the **entire box including both lid faces** (`outside_lid` & `inside_lid` base meshes swap `uv = uv1` / `TEXCOORD_1` from Houdini `primvars:rest`). Tiling is **4 tiles/m (`25 × 25 cm` at `2048px` = `8.2 px/mm`)**, giving 100% identical texel density and seamless fiber alignment across lids, walls, flaps, and gussets.
- **Separate Design / Print Overlay Material (`outsideLidMat` / `insideLidMat`):** Dedicated transparent overlay mesh (`TEXCOORD_0` `[0..1]`, `depthWrite: false`, `polygonOffset: -2`) renders only the printed pixels (`Hot Foil`, `Screen Print`, `Full Colour UV`, `Debossing`):
  - Changing artwork, 2D placement, or print method **never rebuilds the box material**.
  - **Hot Foil / Screen Print / UV:** Binds shared-canvas `designNormalTex` / `designBakedNormalTex` on **`TEXCOORD_1` (`channel = 1`)** so exact pixel-aligned kraft fibers press through foil/ink (controlled by `Design Texture Scale`, 0 ms CPU).
  - **Debossing (`diepdruk`):** Dedicated `2048×2048` 3×3 Sobel normal + soft-shoulder alpha map (`buildDebossOverlay`) with physical `maxSlope = 0.28` (~15.6°) soft-knee clamp and smoothed 3-pass height blur (`1.5 / 0.9 / 0.55`). Defaults: `debossBumpScale: 4.0`, `debossBlurPx: 2.5`.

### Universal Texture Baking Workflow (`Live` / `Baked` / `Bake` / `Save`)
- Added **Main Material** → `Live | Baked | Bake | Save` in `/paco-studio-internal`:
  - **`Bake`** composites the 4 procedural/GSG layers off-thread into **one universal 2K neutral tile set** (baked at reference roughness `0.80` to avoid `clamp01` loss; every product applies its own `surfaceHex` and `mat.roughness = baseRough / 0.80` on top—no per-product baked textures needed).
  - **`Save`** exports `kraft_baked_normal.webp`, `kraft_baked_rough.webp`, and `kraft_baked_albedo.webp`.
  - **Future production cutover note:** Once the final kraft look is locked in, drop those 3 `.webp` files into `public/textures/paco/`, re-enable `loadBakedTexturesFromDisk()` on startup, and default `/paco-configurator` to `textureMode = 'baked'` for instant 0 ms client load (keeping `Live` mode in `/paco-studio-internal` for lookdev).

### Performance, WebGPU, Rendering & Lighting
- **Web Worker Progressive IPR (`kraft-worker.ts`):** Offloads all texture compositing off the main thread with zero-copy `Transferable` buffers and progressive **`256px` (live drag) → `512px` → `1024px` → `2048px`** refinement (with instant cancellation on new slider input).
- **On-Demand Rendering + Perf HUD (`#paco-perf-badge`):** `startLoop()` skips rendering when camera/unfold/settings are static (`Idle (0.0 ms)` = 0% GPU).
- **WebGPU Re-Enabled + WebGL2 `GTAOPass` Parity:** Initializes `THREE.WebGPURenderer` first (with TSL `GTAONode` + `DenoiseNode` using **`normalViewGeometry`** to eliminate 5° grazing-angle black speckles), falling back cleanly to `WebGLRenderer` + `EffectComposer`/`GTAOPass`. Added **3 GTAO Presets** in Post-FX (`Tight` / `Balanced` [default] / `Deep`).
- **Ground GTAO & Shadow Tuning:** Switched cyclorama floor disc to opaque `depthWrite: true` + matching `scene.fog` so real per-pixel GTAO renders onto the studio floor. Upgraded `keyLight` shadow map to `4096×4096` (`shadowOpacity: 0.55`, `shadowSoftness: 3.4`), enabled product-only shadows on `rimLight` (excluded from floor via TSL `lights([keyLight])` on WebGPU and `onBeforeCompile` on WebGL2), and tuned exponential **Foil Bloom** (`radius: 0.85`, default `bloomStrength: 0.03`).
- **Lighting EV Exposure:** Converted Key, Fill/Ambient (`-0.5 EV` lower default), Environment/IBL, and Rim Light sliders to EV stops (`-4.0` to `+3.0 EV`, `-4.0 = Off`).

### UI & Houdini `v004` GLB Pipeline
- **Material Popover Split:** Organized into **Main Material**, **Design Controls**, and **Layer Controls (4)** (`Paper Grain`, `Scratches`, `Smudges`, `Board Warp`; inverted `Scale` where higher = bigger; Board Warp frequency 10× finer + 6× stronger symmetric normal/bump).
- **Unfold Animation:** Renamed `Fold` / `Vouwen` → **`Unfold` / `Uitvouwen`**, slowed autoplay to 70% speed (`9300 ms` half-cycle at 60+ FPS), restricted `minY < 0` floor-clamp strictly to `8191` so `9367` and `9410` sit flat on `y = 0`.
- **Houdini `v004` Conversion (`paco_usd_to_glb.py`):** Added `primvars:rest` parsing with automatic unit normalization (dm/cm → meters) + `nan` sanitization, and converted all 3 `v004.usda` exports (`8191.glb`, `9367.glb`, `9410.glb`, `bad_wind: 0`, `base_fit_err_mm: 0.0`).

### Next Session Backlog
1. **Finalize & Save Baked Universal Kraft Maps:** Dial in final 4-layer sliders in `/paco-studio-internal`, click **Bake** → **Save**, drop `kraft_baked_*.webp` into `public/textures/paco/`, and enable automatic Baked startup for `/paco-configurator` client preview.
2. **Fix `8191` Houdini Unfold Dip:** Keep `8191` lid/flap `y >= 0` in Houdini so the `8191` floor-clamp guard can be removed.
3. **2D vs. 3D Canonical Color Calibration:** Implement `calibrateKraftAlbedoFor3D(hex)` for full catalog scaling.
4. **Update `THREE.PostProcessing` → `THREE.RenderPipeline`:** Clear the Three.js r184 rename warning.

---

## 4. Completed in Session 3 (2026-12-05 Late Night — v0.2.x Polish)

### Unified 4-Layer Lookdev Material Engine (`kraft-material.ts`, `kraft-worker.ts`, `viewport3d.ts`, `PacoConfiguratorPage.astro`, `PacoConfiguratorApp.ts`)
- **Zero-Tiling GPU Procedural Board Warp:** Moved Layer 4 (`Board Warp`) off CPU onto the GPU shader (WebGPU TSL `mx_fractal_noise_float` via explicit `uv(0)` + `TBNViewMatrix`, plus WebGL2 `onBeforeCompile` FBM fallback) in continuous rest-frame meters with **0.0 ms** slider updates, 5× finer base frequency (`50.0 / procScale`), and zero tiling at any box size.
- **Unified ColorCorrect + Mask Mix Pipeline (All 4 Layers):**
  - Every layer (`Paper Grain`, `Scratches`, `Smudges`, `Board Warp`) now has the **exact same 4 visual sub-groups in the exact same order**:
    1. **Main:** `Amount` (`0..1`), `Scale` (`0.25..4.0` / `0.05..4.0` for Board Warp), `Mask Gamma` (`0.1..5.0`)
    2. **Normal / Bump:** `Amount` (`-1.5..1.5`)
    3. **Roughness:** `Amount` (`0..1`), `Gamma` (`0.1..5.0`), `Gain` (`0..2.0`), `Lift` (`-0.5..0.5`)
    4. **Color:** `Amount` (`0..1`), `Gamma` (`0.1..5.0`), `Gain` (`0..2.0`), `Lift` (`-0.5..0.5`)
  - True Houdini/lookdev gamma semantics: `1.0` = exact no-op, `0–1` = darker/smoother, `1–5` = brighter/rougher, blended onto the accumulated incoming layer via that channel's mask (`mask * channelAmount * layerAmount`).
  - Encoded `albedoModTex` (Live & Baked) as linear `0.5`-centered (`0.5 = 1.0×` decoded `× 2.0` in shader) so `gamma > 1` and `gain > 1` genuinely brighten up to `2×`.
- **Click-to-Type Exact Numeric Inputs:** Clicking any blue parameter readout across **Lighting**, **Material**, or **Post-FX** opens an inline numeric editor (`Enter`/blur to apply, `Esc` to cancel, auto-expands slider min/max if needed, supports `%` and `,` decimals).

### 3D Floor, Horizon & 2D Placement UX
- **3D 2D-Grid Floor (New Default):** Added 5 switchable 3D floor styles in the **Lighting** popover (`Studio`, `2D Grid` [default], `2D Dots`, `Light Grid`, `Dark Grid`) with true 1:1 physical `10 mm` minor / `50 mm` major drafting grid + intersection dots matching the 2D Drukproef canvas (`#ECF2F9`, muted slate-blue ink).
- **Clean Horizon & Zoom-Out Fog:** Set `fog: false` on all product & shadow materials, expanded floor disc to `14 m` (`repeat: 560×560`), pushed horizon fog to `2.8–7.5 m`, and added `scenePass.getViewZNode('depth')` distance fade (`2.2–4.5 m`) on WebGPU GTAO to eliminate the horizon AO band.
- **Header & 2D Placement Polish:**
  - Removed `#paco-review-spec-strip` from Client Review header and locked identical `48px` header height between Editor and Client Review modes.
  - Stacked the 2D **Outside Lid / Inside Lid** switcher directly under the centered **3D View / 2D Proof** switcher.
  - Centered the 2D live view on the **main lid** (so Outside ↔ Inside switching never jumps vertically).
  - Enlarged the 2D placement controls panel to ~120% (`332px`), pinned flush top-left, added proportional **`H (mm)`** input in a 2×2 `X/Y/W/H` grid, and placed **`Center` | `Max Safe` | `Max Edge`** in 1 row (`Max Safe` respects `10 mm` margin + `250 cm²` die cap; `Max Edge` goes up to the `10 mm` safe margin ignoring the `250 cm²` cap).
- **Pitch Draft Ready:** Updated `G:\studio\clients\PacoVerpakkingen\2026-06-PacoVerpakkingen\docs\paco-configurator-pitch-draft.md` (Magento integration, performance/mobile optimization, accurate Preview Mode wording).

---

## 5. Tomorrow's TODO List & Open Questions

### Priority 1 — Dial In Final Lookdev Defaults (Main Focus)
1. **Configure 4 Material Layers** in `/paco-studio-internal` (`Paper Grain`, `Scratches`, `Smudges`, `Board Warp`):
   - Check across all 3 substrates: **White Kraft (`9367`)**, **Black Kraft (`8191`)**, and **Royal Blue Kraft (`9410`)**.
   - Click **Copy** in the Material popover and paste into `DEFAULT_MATERIAL_SETTINGS` (`kraft-material.ts`).
2. **Configure Lighting & Post-FX Defaults:**
   - Dial in `Key / Fill / Env / Rim` EVs, `Shadow Softness / Opacity`, `GTAO Preset`, and `Bloom Strength` across White, Black, and Royal Blue boxes.
   - Update `LIGHTING_PRESETS.ecommerce.defaults` and `DEFAULT_POST_PROCESSING_SETTINGS` (`viewport3d.ts`).
3. **Bake & Lock Universal 2K Kraft Textures (Optional for Monday Pitch):**
   - Click **Bake** → **Save** to export `kraft_baked_normal/rough/albedo.webp` into `public/textures/paco/`, and switch `/paco-configurator` default to `Baked` for instant client load.

### Priority 2 — Final Pre-Pitch Checks (Before Monday 10:30 AM CET)
4. **Verify Live Deployed Preview URL:** Test `https://sydoryk.com/paco-configurator` in both Chrome/Edge (WebGPU) and Firefox/Zen (WebGL2), Editor Mode + Client Review Mode + 2D/3D switching + PDF/SVG upload.
5. **Insert Preview Link & Send Pitch:** Paste the live preview URL into `docs/paco-configurator-pitch-draft.md` and send 1-on-1 to supervisor on Monday morning (10:30–11:15 AM CET).

### Open Questions to Decide Tomorrow
- **Board Warp Swimming Check:** After the `uv(0)` + `TBNViewMatrix` fix, confirm whether Board Warp stays 100% locked during unfold/orbit on all 3 boxes (especially `8191` and `9367`).
- **Horizon Seam Verification:** Confirm the `scenePass.getViewZNode('depth')` GTAO fade completely eliminated the horizon band when zoomed out at low grazing angles.
- **Per-Substrate Roughness / Color Multipliers:** Do White (`9367`), Black (`8191`), and Blue (`9410`) all look great with the same single set of 4-layer defaults, or should dark vs. light substrates have slightly different color-gamma / sheen defaults?
- **Default 3D Floor for Client Preview (`/paco-configurator`):** Keep **2D Grid** (`#ECF2F9`) as the default for the Monday pitch, or use **Studio** solid cyclorama for clients and **2D Grid** for Studio?
- **Baked vs. Live for Monday Demo:** Ship Monday's pitch link with **Baked WebP** textures (instant load, zero CPU work) or keep **Live** worker compositing?
