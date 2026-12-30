---
title: Interactive 3D Chair Configurator Proposal
company: August Marlow
role: 3D Product Visualization & Configurator Specialist
date: 2026-12-30
---

<p class="p-lead">
  A modular real-time 3D chair configurator and expandable Momentum Textiles material library for <strong>Model P</strong>, <strong>Model F</strong>, and <strong>Model M</strong>, built from your Donati and Bock CAD models with high-res dealer image downloads and clean Shopify B2B handoff.
</p>

<div class="p-metrics">
  <div class="p-metric">
    <span class="p-metric-label">Fixed Budget</span>
    <span class="p-metric-value">$5,000</span>
    <span class="p-metric-sub">3 milestones ($1.5k / $2.5k / $1k)</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Timeline</span>
    <span class="p-metric-value">5-6 Weeks</span>
    <span class="p-metric-sub">Proof of concept in Weeks 1-2</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Ongoing SaaS Cost</span>
    <span class="p-metric-value">$0 / mo</span>
    <span class="p-metric-sub">100% owned code &amp; source files</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Scope</span>
    <span class="p-metric-value">3 Chairs</span>
    <span class="p-metric-sub">Shared parts + Momentum PBR library</span>
  </div>
</div>

<div class="p-section-head">
  <h2>Relevant Interactive &amp; Chair Proof</h2>
  <span class="p-kicker">Live Demo &amp; 4K Renders</span>
</div>

<a class="p-demo-banner" href="/detail/FabricConfigurator/" target="_blank">
  <img src="/assets/configurator/renders/BOS-04_angle1.jpeg" alt="Live Real-Time 3D Fabric and Upholstery Configurator" />
  <div class="p-demo-body">
    <span class="p-badge p-badge--live">Real-Time 3D &middot; Three.js WebGL2</span>
    <h4>Live 3D Fabric &amp; Upholstery Configurator</h4>
    <p>
      Interactive Three.js chair viewer with calibrated PBR swatches, automated woven vs. velvet sheen shading, and multi-angle baked studio lighting. Same core pipeline proposed for August Marlow's Momentum Textiles library.
    </p>
    <span class="p-demo-cta">Open Interactive 3D Demo &rarr;</span>
  </div>
</a>

<div class="p-gallery">
  <a href="/assets/gallery/furniture/ChairCoco_sandLinen_v003_Side_4k.webp" target="_blank">
    <img src="/assets/gallery/furniture/ChairCoco_sandLinen_v003_Side_4k.webp" alt="Sand linen upholstered chair studio render" />
  </a>
  <a href="/assets/gallery/furniture/ChairLily_mohair_v010_Closeup_4k.webp" target="_blank">
    <img src="/assets/gallery/furniture/ChairLily_mohair_v010_Closeup_4k.webp" alt="Close-up upholstery weave and stitching detail" />
  </a>
  <a href="/assets/gallery/furniture/MistChair_sandLinen_bronze_v006_Angle_4k.webp" target="_blank">
    <img src="/assets/gallery/furniture/MistChair_sandLinen_bronze_v006_Angle_4k.webp" alt="Metal frame and linen upholstered chair render" />
  </a>
  <a href="/assets/gallery/furniture/ChairLadyBird_boucle_v003_Angle_4k.webp" target="_blank">
    <img src="/assets/gallery/furniture/ChairLadyBird_boucle_v003_Angle_4k.webp" alt="Boucle fabric chair three-quarter studio render" />
  </a>
  <a href="/assets/gallery/furniture/ChairMona_leather_v001_Angle_4k.webp" target="_blank">
    <img src="/assets/gallery/furniture/ChairMona_leather_v001_Angle_4k.webp" alt="Leather chair studio render" />
  </a>
  <a href="/assets/gallery/furniture/ChairLara_nabuck_v002_Front_4k.webp" target="_blank">
    <img src="/assets/gallery/furniture/ChairLara_nabuck_v002_Front_4k.webp" alt="Nubuck chair front studio render" />
  </a>
</div>

<div class="p-section-head">
  <h2>Technical Approach</h2>
  <span class="p-kicker">Modular Architecture</span>
</div>

<div class="p-grid-2">
  <div class="p-card">
    <span class="p-card-num">01 / Donati &amp; Bock CAD Pipeline</span>
    <h4>Shared Modular Component Library</h4>
    <p>
      Convert manufacturer CAD into clean, Draco-compressed <code>.GLB</code> modules (backs, arms, mechanisms, bases, casters, glides) with shared pivot anchors and baked ambient occlusion. Shared components across Model P, F, and M are authored once and reused across all three chairs.
    </p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / Momentum Textiles &amp; Finishes</span>
    <h4>Expandable JSON Material Library</h4>
    <p>
      Physically calibrated PBR materials for upholstery weave and sheen, translucent knitted mesh backs, molded plastics, and metal frames. Adding future Momentum swatches takes optimized texture maps plus one manifest entry with zero 3D model rebuilds.
    </p>
  </div>
  <div class="p-card">
    <span class="p-card-num">03 / Interactive Viewer &amp; Export</span>
    <h4>360-Degree View + High-Res Dealer Images</h4>
    <p>
      Smooth desktop, tablet, and mobile 360-degree rotation with zoom and instant part/color updates, paired with client-side 2K-4K PNG/JPG studio snapshot export so dealers can drop configured chairs directly into proposals.
    </p>
  </div>
  <div class="p-card">
    <span class="p-card-num">04 / Team Integration</span>
    <h4>Clean Shopify B2B &amp; Brand Handoff</h4>
    <p>
      Packaged as a headless web component with a clean JS API/event contract (model, component SKUs, fabric/finish codes, export trigger). Your Shopify B2B developer controls pricing, quoting, cart logic, and your new brand UI cleanly.
    </p>
  </div>
</div>

<div class="p-section-head">
  <h2>Recommended Platform &amp; Ongoing Costs</h2>
  <span class="p-kicker">Three.js vs. Commercial SaaS</span>
</div>

<div class="p-table-wrap">
  <table class="p-table">
    <thead>
      <tr>
        <th>Criteria</th>
        <th class="p-col-rec">Custom Three.js WebGL2 (Recommended)</th>
        <th>Commercial SaaS (Threekit / Cylindo / Zakeke)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Ongoing License Cost</td>
        <td class="p-col-rec"><strong>$0 / month</strong> (hosted on Shopify CDN or Cloudflare R2 under $5/mo)</td>
        <td>Typically $500-$2,500+ / month recurring subscription</td>
      </tr>
      <tr>
        <td>File &amp; Code Ownership</td>
        <td class="p-col-rec">100% owned editable CAD/3D sources, textures, shaders, and viewer code</td>
        <td>Vendor-locked runtime; ongoing fees to keep viewer live</td>
      </tr>
      <tr>
        <td>Mesh &amp; Fabric Fidelity</td>
        <td class="p-col-rec">Full custom shader control for translucent office mesh and fabric sheen</td>
        <td>Limited to platform shader templates</td>
      </tr>
      <tr>
        <td>Shopify B2B Flexibility</td>
        <td class="p-col-rec">Headless JS events integrate cleanly with custom B2B dealer pricing</td>
        <td>Heavier embedded widgets, harder to match bespoke brand redesigns</td>
      </tr>
    </tbody>
  </table>
</div>

<p style="font-size: 0.9rem; color: var(--color-300); margin-top: -0.75rem;">
  <strong>3D Production Stack:</strong> SideFX Houdini (CAD prep, procedural UVs, AO baking, reference lookdev) + Blender / PBR texture calibration + Draco-compressed GLB delivery. If you still want to evaluate a managed SaaS option during Milestone 1, all modular GLB and PBR assets remain portable.
</p>

<div class="p-section-head">
  <h2>Milestones &amp; Schedule</h2>
  <span class="p-kicker">$5,000 Fixed &middot; 5-6 Weeks</span>
</div>

<div class="p-grid-3">
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Milestone 1 &middot; Wks 1-2</span>
      <span class="p-price">$1,500</span>
    </div>
    <h4>Proof of Concept Chair</h4>
    <ul>
      <li>Audit Donati &amp; Bock CAD models</li>
      <li>Align architecture &amp; API with Shopify B2B dev</li>
      <li>Build 1 fully configurable chair + core materials</li>
      <li>Validate visual quality &amp; high-res image export</li>
    </ul>
  </div>
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Milestone 2 &middot; Wks 3-4</span>
      <span class="p-price">$2,500</span>
    </div>
    <h4>Full 3-Chair Line &amp; Library</h4>
    <ul>
      <li>Build remaining 2 chairs on shared parts</li>
      <li>Complete modular component library</li>
      <li>Build expandable Momentum fabric, mesh &amp; finish library</li>
      <li>Wire full interactivity across all 3 models</li>
    </ul>
  </div>
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Milestone 3 &middot; Wks 5-6</span>
      <span class="p-price">$1,000</span>
    </div>
    <h4>Polish, Handoff &amp; Launch</h4>
    <ul>
      <li>Desktop, tablet &amp; mobile performance tuning</li>
      <li>Validate high-res dealer proposal downloads</li>
      <li>Integration support with Shopify B2B partner</li>
      <li>Deliver all editable source files &amp; docs</li>
    </ul>
  </div>
</div>

<div class="p-section-head">
  <h2>Additional Portfolio Examples</h2>
  <span class="p-kicker">Furniture &amp; Pre-Rendered Configurators</span>
</div>

<div class="p-portfolio-grid">
  <a class="p-portfolio-card" href="/detail/Sofas/" target="_blank">
    <img src="/assets/cover/Sofas.webp" alt="Furniture and Seating Visualization Pipeline" />
    <div class="p-portfolio-body">
      <span class="p-badge">3D Pipeline &middot; 7,000+ Variants</span>
      <h4>Seating &amp; Furniture Catalog</h4>
      <p>CAD-to-render furniture modeling, realistic fabric lookdev, and automated multi-variant Houdini pipeline.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/detail/Headphones/" target="_blank">
    <img src="/assets/cover/headphoneConfig.webp" alt="2D Pre-Rendered Headphones Configurator" />
    <div class="p-portfolio-body">
      <span class="p-badge p-badge--2d">2D Pre-Rendered Configurator</span>
      <h4>Headphones Configurator</h4>
      <p>Interactive 2D multi-part and multi-finish configurator showcasing plastics, metals, and cushion materials.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/detail/MicConfigurator/" target="_blank">
    <img src="/assets/cover/micConfig.jpg" alt="2D Pre-Rendered Microphone Configurator" />
    <div class="p-portfolio-body">
      <span class="p-badge p-badge--2d">2D Pre-Rendered Configurator</span>
      <h4>Microphone Configurator</h4>
      <p>Interactive 2D studio-lit configurator with instant metal, grille mesh, and body finish switching.</p>
    </div>
  </a>
</div>

<div class="p-section-head">
  <h2>Milestone 1 Kickoff Alignment</h2>
  <span class="p-kicker">3 Quick Details to Start</span>
</div>

<div class="p-kickoff">
  <div class="p-card">
    <span class="p-card-num">01 / Source CAD</span>
    <h4>Donati &amp; Bock Formats</h4>
    <p>Confirm CAD format (STEP, SolidWorks, IGES, or FBX) and which chair you want prioritized for Milestone 1.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / Initial Swatches</span>
    <h4>Momentum Launch Set</h4>
    <p>Approximate initial swatch count and which digital textures Momentum supplies vs. materials needing custom PBR setup.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">03 / Dealer Exports</span>
    <h4>Snapshot Specs</h4>
    <p>Preferred resolution and backdrop (pure white, transparent PNG, or studio shadow) for dealer proposal images.</p>
  </div>
</div>

<div class="p-signoff">
  <div>
    <strong>Sydoryk Oleh</strong>
    <span>3D Visualization &amp; Interactive Product Configurators &middot; 9+ Years Commercial CGI</span>
  </div>
  <span>Available immediately for Milestone 1 &amp; ongoing catalog additions</span>
</div>
