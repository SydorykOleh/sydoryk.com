---
title: "AI-to-UE5 Soulslike Asset Pipeline & Three.js QC Review"
company: "Kirusoft"
role: "Senior 3D Pipeline, Houdini & Unreal Engine Specialist"
date: 2027-01-01
---

<style>
  .pipe-panel {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 14px;
    padding: 20px 22px;
    margin: 18px 0 28px;
  }
  .pipe-panel-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }
  .pipe-panel-title {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--color-100);
    letter-spacing: 0.01em;
  }
  .pipe-panel-tag {
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-blue);
    background: rgba(73, 154, 213, 0.12);
    border: 1px solid rgba(73, 154, 213, 0.28);
    border-radius: 999px;
    padding: 3px 10px;
  }
  .pipe-svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .qc-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(195px, 1fr));
    gap: 12px;
    margin: 16px 0 28px;
  }
  .qc-chip {
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 14px;
    padding: 14px 16px;
  }
  .qc-chip strong {
    display: block;
    color: var(--color-100);
    font-size: 0.88rem;
    margin-bottom: 4px;
  }
  .qc-chip span {
    display: block;
    color: var(--color-400);
    font-size: 0.8rem;
    line-height: 1.45;
  }
  .qc-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-blue);
    margin-right: 7px;
    vertical-align: middle;
  }
</style>

<p class="p-lead">A repeatable Houdini + manual-polish pipeline that turns raw AI-generated meshes into clean, close-up-ready Unreal Engine 5 soulslike RPG assets, complete with LOD chains, pure black-background screenshots, and a private interactive Three.js web page for automated QC and rotate/zoom sign-off.</p>

<div class="p-metrics">
  <div class="p-metric">
    <span class="p-metric-label">Hourly Rate</span>
    <span class="p-metric-value">$35/hr</span>
    <span class="p-metric-sub">Pilot + Portal: 8-10 hrs ($280-$350)</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Batch Speed</span>
    <span class="p-metric-value">1-2 hrs</span>
    <span class="p-metric-sub">Per asset after Houdini setup</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">UE5 Deliverables</span>
    <span class="p-metric-value">LOD0-LOD3</span>
    <span class="p-metric-sub">Clean geo, baked PBR &amp; black-BG shots</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Client Review</span>
    <span class="p-metric-value">Three.js</span>
    <span class="p-metric-sub">Browser rotate/zoom + automated QC</span>
  </div>
</div>

<a class="p-demo-banner" href="/detail/FabricConfigurator/" target="_blank">
  <img src="/assets/configurator/renders/BOS-04_angle1.jpeg" alt="Live Real-Time Three.js WebGL2 Inspection Viewer" style="object-fit: contain; background: #d7d7d7;" />
  <div class="p-demo-body">
    <span class="p-badge p-badge--live">Real-Time 3D &middot; Three.js WebGL2 &amp; glTF</span>
    <h4>Live Interactive Three.js Inspection Proof (What Your Review Portal Runs On)</h4>
    <p>Explore this live WebGL2 viewer to test smooth orbit rotation, close-up zoom, and PBR material fidelity in the browser. I will build a dedicated private review page like this for Kirusoft's assets so your team can inspect every item exactly how players will view it in-game.</p>
    <span class="p-demo-cta">Open Live Real-Time 3D Demo &rarr;</span>
  </div>
</a>

<div class="p-gallery">
  <a href="/assets/gallery/jewelry/Ring-Dragon_floating_main_Silver.webp" target="_blank">
    <img src="/assets/gallery/jewelry/Ring-Dragon_floating_main_Silver.webp" alt="Ornate silver dragon ring close-up detail for soulslike inventory inspection" />
  </a>
  <a href="/assets/gallery/jewelry/Malgari_front-tilt_925_sapphire_oxidised.webp" target="_blank">
    <img src="/assets/gallery/jewelry/Malgari_front-tilt_925_sapphire_oxidised.webp" alt="Oxidized metal and gemstone micro-detail PBR lookdev" />
  </a>
  <a href="/assets/gallery/industrial/005-SideSeamGluer_v003_angle1_4k_wire.webp" target="_blank">
    <img src="/assets/gallery/industrial/005-SideSeamGluer_v003_angle1_4k_wire.webp" alt="Clean production wireframe topology and geometry rebuild" />
  </a>
</div>

<div class="p-section-head">
  <h2>End-to-End Conversion &amp; QC Architecture</h2>
  <span class="p-kicker">Houdini SOPs/PDG + Manual Polish + Three.js</span>
</div>

<div class="pipe-panel">
  <div class="pipe-panel-head">
    <span class="pipe-panel-title">From Raw AI Mesh to Verified Unreal Engine 5 Inventory Asset</span>
    <span class="pipe-panel-tag">Repeatable Batch Pipeline</span>
  </div>
  <svg class="pipe-svg" viewBox="0 0 920 156" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Five stage pipeline from raw AI mesh through Houdini processing, manual fixes, Three.js automated QC portal, to UE5 deliverables and black background renders">
  <defs>
  <marker id="arrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
  <path d="M 0 1 L 10 5 L 0 9 z" fill="#499ad5" />
  </marker>
  </defs>
  <rect x="4" y="16" width="154" height="124" rx="12" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.12)" />
  <text x="18" y="40" fill="#499ad5" font-size="11" font-family="sans-serif" font-weight="600">01 / INGEST</text>
  <text x="18" y="64" fill="#f7f5f3" font-size="14" font-family="sans-serif" font-weight="600">Raw AI Mesh</text>
  <text x="18" y="88" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">Dense soup, holes,</text>
  <text x="18" y="105" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">bad UVs, noisy maps,</text>
  <text x="18" y="122" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">off-center pivots</text>
  <line x1="158" y1="78" x2="188" y2="78" stroke="#499ad5" stroke-width="1.6" marker-end="url(#arrowBlue)" />
  <rect x="192" y="16" width="174" height="124" rx="12" fill="rgba(73,154,213,0.08)" stroke="rgba(73,154,213,0.38)" />
  <text x="206" y="40" fill="#499ad5" font-size="11" font-family="sans-serif" font-weight="600">02 / HOUDINI PDG</text>
  <text x="206" y="64" fill="#f7f5f3" font-size="14" font-family="sans-serif" font-weight="600">Auto Repair &amp; Bake</text>
  <text x="206" y="88" fill="#e4e5e6" font-size="11.5" font-family="sans-serif">Manifold fix, normals,</text>
  <text x="206" y="105" fill="#e4e5e6" font-size="11.5" font-family="sans-serif">retopo, UV pack, map</text>
  <text x="206" y="122" fill="#e4e5e6" font-size="11.5" font-family="sans-serif">baking &amp; LOD0-LOD3</text>
  <line x1="366" y1="78" x2="396" y2="78" stroke="#499ad5" stroke-width="1.6" marker-end="url(#arrowBlue)" />
  <rect x="400" y="16" width="154" height="124" rx="12" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.12)" />
  <text x="414" y="40" fill="#499ad5" font-size="11" font-family="sans-serif" font-weight="600">03 / ARTIST PASS</text>
  <text x="414" y="64" fill="#f7f5f3" font-size="14" font-family="sans-serif" font-weight="600">Manual Fixes</text>
  <text x="414" y="88" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">Fix melted blades,</text>
  <text x="414" y="105" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">symmetry, crevices &amp;</text>
  <text x="414" y="122" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">PBR roughness/metal</text>
  <line x1="554" y1="78" x2="584" y2="78" stroke="#499ad5" stroke-width="1.6" marker-end="url(#arrowBlue)" />
  <rect x="588" y="16" width="158" height="124" rx="12" fill="rgba(73,154,213,0.08)" stroke="rgba(73,154,213,0.38)" />
  <text x="602" y="40" fill="#499ad5" font-size="11" font-family="sans-serif" font-weight="600">04 / THREE.JS QC</text>
  <text x="602" y="64" fill="#f7f5f3" font-size="14" font-family="sans-serif" font-weight="600">Web Review Page</text>
  <text x="602" y="88" fill="#e4e5e6" font-size="11.5" font-family="sans-serif">Orbit + zoom viewer,</text>
  <text x="602" y="105" fill="#e4e5e6" font-size="11.5" font-family="sans-serif">wire/LOD toggle &amp;</text>
  <text x="602" y="122" fill="#e4e5e6" font-size="11.5" font-family="sans-serif">auto QC pass/fail</text>
  <line x1="746" y1="78" x2="774" y2="78" stroke="#499ad5" stroke-width="1.6" marker-end="url(#arrowBlue)" />
  <rect x="778" y="16" width="138" height="124" rx="12" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.12)" />
  <text x="792" y="40" fill="#499ad5" font-size="11" font-family="sans-serif" font-weight="600">05 / DELIVERY</text>
  <text x="792" y="64" fill="#f7f5f3" font-size="14" font-family="sans-serif" font-weight="600">UE5 + Shots</text>
  <text x="792" y="88" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">FBX/uasset + ORM,</text>
  <text x="792" y="105" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">collision &amp; #000000</text>
  <text x="792" y="122" fill="#c0c0c0" font-size="11.5" font-family="sans-serif">black-BG renders</text>
  </svg>
</div>

<div class="p-section-head">
  <h2>Why This Approach Fits Soulslike Inventory Assets</h2>
  <span class="p-kicker">Close-Up Scrutiny + Gameplay Performance</span>
</div>

<div class="p-grid-2">
  <div class="p-card">
    <span class="p-card-num">01 / Houdini Mesh Repair</span>
    <h4>Fixing Polygonal Issues at Scale</h4>
    <p>AI generators output dense triangle soup full of non-manifold edges, internal faces, floating fragments, and inverted normals. I run every source mesh through custom SideFX Houdini SOP/PDG graphs to close holes, remove interior debris, enforce clean normals, and retopologize/reduce to target budgets without losing silhouette fidelity.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / UV Unwrap, Baking &amp; LODs</span>
    <h4>Inventory Zoom LOD0 + Gameplay LOD1-LOD3</h4>
    <p>Players inspecting soulslike weapons, rings, or relics at full screen need crisp normal, AO, curvature, and albedo bakes with zero UV seam stretching. Houdini automates UV packing, high-to-low baking, and consistent LOD0-LOD3 chains plus simple UE5 collision hulls so every item performs cleanly in combat and shines in the inventory.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">03 / Manual Artist Fixes</span>
    <h4>Fixing What Automation Cannot Catch</h4>
    <p>Pure automation misses warped handles, fused chain links, asymmetric emblems, and baked-in AI lighting on dark metals. After Houdini clears 80% of the heavy lifting, I apply targeted manual geometry fixes (Maya/Houdini) and PBR roughness/metallic cleanup so materials react naturally to Unreal Engine lighting.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">04 / Three.js Web Review &amp; Black-BG Shots</span>
    <h4>Interactive Sign-Off &amp; Automated QC</h4>
    <p>Instead of trading static screenshots in chat, I can set up a lightweight Three.js web page where your team rotates and zooms every asset on a pure black background, switches wireframe/LOD views, and checks automated QC metrics. The same Houdini batch stage exports consistent pure-black (#000000) renders of every model.</p>
  </div>
</div>

<div class="p-section-head">
  <h2>Automated Quality Control Gate</h2>
  <span class="p-kicker">Run on Every Asset Before Delivery</span>
</div>

<div class="qc-strip">
  <div class="qc-chip">
    <strong><span class="qc-dot"></span>Geometry Integrity</strong>
    <span>Zero non-manifold edges, zero flipped normals, zero stray vertices, clean triangulation for UE5.</span>
  </div>
  <div class="qc-chip">
    <strong><span class="qc-dot"></span>UV &amp; Texel Validation</strong>
    <span>Non-overlapping 0-1 UV island packing, verified texel density, seam placement hidden from hero angles.</span>
  </div>
  <div class="qc-chip">
    <strong><span class="qc-dot"></span>Scale, Pivot &amp; Rotation</strong>
    <span>Real-world UE5 centimeters, centered inspection pivot for smooth inventory orbit, frozen transforms.</span>
  </div>
  <div class="qc-chip">
    <strong><span class="qc-dot"></span>UE5 Material &amp; Black-BG</strong>
    <span>Packed ORM (AO/Roughness/Metallic) + DirectX Normal + BaseColor, plus framed pure-black PNG/JPG shots.</span>
  </div>
</div>

<div class="p-section-head">
  <h2>Raw AI Output vs. Production Deliverable</h2>
  <span class="p-kicker">Technical Comparison</span>
</div>

<div class="p-table-wrap">
  <table class="p-table">
    <thead>
      <tr>
        <th>Asset Criteria</th>
        <th class="p-col-rec">Houdini + Manual + Three.js QC (Recommended)</th>
        <th>Raw AI-Generated Mesh</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Topology &amp; Normals</td>
        <td class="p-col-rec">Watertight manifold mesh, clean shading groups, zero floating faces</td>
        <td>Dense unoptimized tris, holes, internal geo, broken smoothing</td>
      </tr>
      <tr>
        <td>Close-Up Inventory Zoom</td>
        <td class="p-col-rec">Clean LOD0 silhouette, crisp baked normal/AO, manual edge &amp; PBR polish</td>
        <td>Melted edges, baked shadows, stretched textures under zoom</td>
      </tr>
      <tr>
        <td>In-Game Optimization</td>
        <td class="p-col-rec">LOD0-LOD3 chain, UE5 collision, channel-packed ORM textures</td>
        <td>Single heavy mesh, high draw cost, uncalibrated material roughness</td>
      </tr>
      <tr>
        <td>Review &amp; Black-BG Shots</td>
        <td class="p-col-rec">Interactive Three.js rotate/zoom review page + automated #000000 renders</td>
        <td>Manual inspection inside DCC/engine only, inconsistent framing</td>
      </tr>
    </tbody>
  </table>
</div>

<div class="p-section-head">
  <h2>Execution Plan &amp; Transparent Pricing</h2>
  <span class="p-kicker">Hourly at $35/hr &middot; Predictable Batch Estimates</span>
</div>

<div class="p-grid-3">
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Step 1 &middot; Days 1-2</span>
      <span class="p-price">$315 (9 hrs)</span>
    </div>
    <h4>Pipeline, Pilot &amp; Review Page</h4>
    <ul>
      <li>Build Houdini SOP/PDG repair, UV, baking, LOD &amp; black-BG render setup</li>
      <li>Convert &amp; manually polish 2-3 pilot AI assets for UE5</li>
      <li>Launch private Three.js interactive review page with automated QC readouts</li>
    </ul>
  </div>
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Step 2 &middot; Days 3-5</span>
      <span class="p-price">$420 (12 hrs)</span>
    </div>
    <h4>Batch Conversion (10 Assets)</h4>
    <ul>
      <li>Run batch through automated Houdini cleanup, baking &amp; LOD0-LOD3 export</li>
      <li>Apply manual geometry and PBR fixes for close-up inventory zoom</li>
      <li>Publish to Three.js review page + export pure black-background screenshots</li>
    </ul>
  </div>
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Step 3 &middot; Day 6</span>
      <span class="p-price">$140 (4 hrs)</span>
    </div>
    <h4>UE5 Verification &amp; Scale</h4>
    <ul>
      <li>Verify FBX/uasset import, scale, pivots, ORM materials &amp; LOD switching in UE5</li>
      <li>Resolve any team review notes from the Three.js portal</li>
      <li>Ready to scale ongoing batches at 1-2 hrs per asset ($35/hr)</li>
    </ul>
  </div>
</div>

<div class="p-section-head">
  <h2>Relevant Portfolio Proof</h2>
  <span class="p-kicker">Metal Close-Ups, Topology, UE5 &amp; Batch Pipelines</span>
</div>

<div class="p-portfolio-grid">
  <a class="p-portfolio-card" href="/detail/jewelryConfigurator/" target="_blank">
    <img src="/assets/cover/jewelry_animated.webp" alt="Ornate metal ring close-up detail" />
    <div class="p-portfolio-body">
      <span class="p-badge">Radial Metal Geometry &amp; Finishes</span>
      <h4>Ornate Metal &amp; Relic Close-Ups</h4>
      <p>Fine oxidized silver, gold, and stone detail built to hold up under tight close-up camera inspection.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/detail/IndustrialEquipment/" target="_blank">
    <img src="/assets/cover/IndustrialEquipment.webp" alt="Clean topology rebuild and hard-surface metal lookdev" />
    <div class="p-portfolio-body">
      <span class="p-badge">CAD-to-3D &amp; Metal Lookdev</span>
      <h4>Complex Mesh Rebuild &amp; Lookdev</h4>
      <p>Rebuilding messy source geometry into clean wireframes and physically accurate metal shaders.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/detail/NaturaVision/" target="_blank">
    <img src="/assets/cover/NaturaVision_cover.webp" alt="Unreal Engine 5 real-time environment and asset pipeline" />
    <div class="p-portfolio-body">
      <span class="p-badge">Unreal Engine 5 Pipeline</span>
      <h4>UE5 Real-Time Asset Integration</h4>
      <p>Production experience preparing LODs, PBR materials, and lighting directly for Unreal Engine 5.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/detail/Sofas/" target="_blank">
    <img src="/assets/cover/Sofas.webp" alt="High-volume automated 3D batch pipeline" />
    <div class="p-portfolio-body">
      <span class="p-badge">3D Batch Pipeline &middot; 7,000+ Variants</span>
      <h4>Automated Multi-Asset Processing</h4>
      <p>Locked-camera batch rendering and procedural Houdini automation built for consistent high-volume output.</p>
    </div>
  </a>
</div>

<div class="p-section-head">
  <h2>Quick Kickoff Alignment</h2>
  <span class="p-kicker">3 Items to Start the Pilot</span>
</div>

<div class="p-kickoff">
  <div class="p-card">
    <span class="p-card-num">01 / Sample Mesh</span>
    <h4>1-2 Raw AI Exports</h4>
    <p>Send a sample OBJ/FBX/GLB from your generator so I can calibrate the Houdini repair and baking tolerances on your exact input quality.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / UE5 Spec</span>
    <h4>Target Poly &amp; Texture Budget</h4>
    <p>Confirm UE5 version (5.3-5.5), Nanite vs. standard LOD0-LOD3 targets, and whether inventory items use 2K or 4K ORM textures.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">03 / Black-BG Framing</span>
    <h4>Screenshot Spec</h4>
    <p>Confirm aspect ratio (e.g., 1:1 1024px or 16:9 4K) and lighting mood for the pure black-background inventory screenshots.</p>
  </div>
</div>

<div class="p-signoff">
  <div>
    <strong>Sydoryk Oleh</strong>
    <span>Senior 3D Pipeline, Houdini &amp; Unreal Engine Specialist &middot; 9+ Years Studio CGI &middot; Top Rated (100% JSS)</span>
  </div>
  <span>CET (UTC+1) &middot; 25-30 hrs/wk &middot; Ready for Pilot</span>
</div>
