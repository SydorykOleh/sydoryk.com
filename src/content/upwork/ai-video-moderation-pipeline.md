---
title: "AI Video Moderation Pipeline Shipment & Technical Operations"
company: "Consumer Entertainment Network"
role: "Technical Product & Operations Manager"
date: "2027-01-01"
---

<p class="p-lead">Hi George - this 1-page brief outlines how I will move your Qwen video moderation pipeline from the 899-video benchmark into live production across your 25,000+ backlog without retraining, backed by my production AI triage, Python queue-worker, and studio operations track record.</p>

<div class="p-metrics">
  <div class="p-metric">
    <span class="p-metric-label">Hourly Rate</span>
    <span class="p-metric-value">$45 / hr</span>
    <span class="p-metric-sub">25-30 hrs/wk &middot; Part-time</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Milestone 1 Audit</span>
    <span class="p-metric-value">4-6 hrs</span>
    <span class="p-metric-sub">2-page shipment plan</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Backlog Target</span>
    <span class="p-metric-value">7 Days</span>
    <span class="p-metric-sub">25k+ Queue A &amp; Queue B</span>
  </div>
  <div class="p-metric">
    <span class="p-metric-label">Async Overlap</span>
    <span class="p-metric-value">5-6 hrs/day</span>
    <span class="p-metric-sub">CET &middot; 100% written ops</span>
  </div>
</div>

<div class="p-section-head">
  <h2>Closing the 11.0% to &lt;8.7% Gap Without Retraining</h2>
  <span class="p-kicker">4-Step Production Rollout</span>
</div>

<div class="p-grid-2">
  <div class="p-card">
    <span class="p-card-num">01 / Deterministic Pre-Filter</span>
    <h4>Gate Auto-Publish With Metadata First</h4>
    <p>Run safety hashes, name/keyword lookup lists, and creator trust tiers before a video ever qualifies for auto-publish. New accounts, repeat-offender profiles, and blocklist hits bypass auto-publish immediately, cutting the highest-violation tail out of the 11.0% bucket at zero model cost.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / 3-Lane Cutoff Calibration</span>
    <h4>Narrow Auto-Publish, Expand 1-Click Review</h4>
    <p>Join the 899-video blind test scores with creator history and lookup flags in SQL/Python. Tighten the upper auto-publish threshold from 37.5% down to the top ~22-28% clean-metadata slice targeting &lt;=7.0% violations (leaving safety margin under 8.7%), and route the borderline middle slice to fast 1-click human review.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">03 / 200-Video Stratified Audit</span>
    <h4>Empirical Go/No-Go Before Turning On Traffic</h4>
    <p>Manually inspect 200 stratified videos across Queue A and Queue B (120 proposed auto-publish, 50 1-click review, 30 auto-reject). Measure real false-approve and false-reject rates with concrete failure examples and deliver a 1-page Go/No-Go memo before scaling.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">04 / Controlled 7-Day Drain</span>
    <h4>Timed Pilot + Backpressure Protection</h4>
    <p>Run a 500-1,000 video pilot to validate encoding queue depth, page generation latency, and moderator speed. Scale to ~4,500-5,000 videos/day with rate-limited workers and 50 daily random auto-publish audits that tighten cutoffs automatically if rolling violations approach 8.0%.</p>
  </div>
</div>

<div class="p-section-head">
  <h2>3-Lane Production Routing Model</h2>
  <span class="p-kicker">Target Split for 25,000-Video Drain (~3,600-5,000/day)</span>
</div>

<div class="p-table-wrap">
  <table class="p-table">
    <thead>
      <tr>
        <th>Production Lane</th>
        <th class="p-col-rec">Routing Rule (Score + Metadata)</th>
        <th>Est. Share</th>
        <th>Operational Guardrail</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Lane 1: Auto-Hold / Reject</strong></td>
        <td class="p-col-rec">Safety hash hit, hard blocklist match, or high-confidence Qwen violation score</td>
        <td>~45%</td>
        <td>Zero encoder/DB cost; logged for periodic false-reject spot-checks</td>
      </tr>
      <tr>
        <td><strong>Lane 2: 1-Click Human Review</strong></td>
        <td class="p-col-rec">Borderline Qwen score, untrusted/new creator tier, or soft name-lookup flag</td>
        <td>~27-33%</td>
        <td>Pre-sorted by risk with flagged frames/timestamps (~150-200 videos/hr/mod)</td>
      </tr>
      <tr>
        <td><strong>Lane 3: Safe Auto-Publish</strong></td>
        <td class="p-col-rec"><strong>Top Qwen clean score + trusted creator history + clean hash &amp; lookup lists</strong></td>
        <td>~22-28%</td>
        <td>Target &lt;=7.0% false-approve (&lt;8.7% hard bar); 50-video daily rolling audit</td>
      </tr>
    </tbody>
  </table>
</div>

<div class="p-section-head">
  <h2>Relevant Production Systems &amp; Ops Background</h2>
  <span class="p-kicker">Private Engineering Pipelines &amp; Verified Track Record</span>
</div>

<div class="p-grid-2">
  <div class="p-card">
    <span class="p-card-num">01 / Production AI Triage Pipeline</span>
    <h4>Tiered LLM Scoring, Persistent Queue &amp; Telemetry</h4>
    <p>Moved a stalled AI classification workflow from ~2.46M to 38.8k tokens/sweep (~78.8M to 155k/day, -99.8%) by decoupling deterministic pre-filters, a persistent 24h queue, and a 14-day dedup cache from tiered LLM scoring, backed by PostgreSQL funnel telemetry and human approval gates.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / Queue Workers &amp; Data Pipelines</span>
    <h4>Python Workers, PostgreSQL &amp; Deterministic Filtering</h4>
    <p>Built and operate private production systems running Python SKIP LOCKED queue workers, Fastify/TypeScript/React apps, automated Python ETL pipelines with deterministic Zero-PII filtering, and GitOps deployments via written PR/ADR workflows (GitHub: SydorykOleh).</p>
  </div>
</div>

<div class="p-section-head">
  <h2>Execution Roadmap</h2>
  <span class="p-kicker">From Blind-Test Audit to Ongoing Async Ops</span>
</div>

<div class="p-grid-3">
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Milestone 1 &middot; 4-6 hrs</span>
      <span class="p-price">Paid Audit</span>
    </div>
    <h4>2-Page Shipment Plan</h4>
    <ul>
      <li>Audit blind-test tables, failure buckets, and ticket history</li>
      <li>Model metadata + threshold cutoffs in Python/SQL</li>
      <li>Deliver exact 3-lane rules, pilot batch spec, and risk gates</li>
    </ul>
  </div>
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Milestone 2 &middot; Days 1-7</span>
      <span class="p-price">Live Rollout</span>
    </div>
    <h4>Audit, Pilot &amp; Backlog Drain</h4>
    <ul>
      <li>Inspect 200 stratified videos and ship 1-page Go/No-Go</li>
      <li>Coordinate backend, ML, and moderators through 500-video pilot</li>
      <li>Drain Queue A &amp; Queue B cleanly without choking encoding</li>
    </ul>
  </div>
  <div class="p-card">
    <div class="p-milestone-head">
      <span class="p-card-num">Ongoing &middot; 25-30 hrs/wk</span>
      <span class="p-price">$45/hr</span>
    </div>
    <h4>Technical PM &amp; Daily Ops</h4>
    <ul>
      <li>Own written Jira handoffs across Python, React, Go, and MySQL</li>
      <li>Test shipped features across all 4 live sites before release</li>
      <li>Send one concise written digest of owner-only decisions</li>
    </ul>
  </div>
</div>

<div class="p-section-head">
  <h2>Verified Public Media Pipeline &amp; Supervision History</h2>
  <span class="p-kicker">9+ Years Studio Leadership, Batch Automation &amp; Technical Ops</span>
</div>

<div class="p-portfolio-grid">
  <a class="p-portfolio-card" href="/detail/Sofas/" target="_blank">
    <img src="/assets/cover/Sofas.webp" alt="High-Volume 7,000+ Asset Batch Media Pipeline" />
    <div class="p-portfolio-body">
      <span class="p-badge">3D Batch Pipeline &middot; 7,000+ Variants</span>
      <h4>High-Volume Automated Media Pipeline</h4>
      <p>Turnkey procedural batch pipeline automating 7,000+ visual deliverables with consistent QA rules, camera framing, and zero manual drift.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/detail/SunnyBunny/" target="_blank">
    <img src="/assets/cover/SunnyBunny.webp" alt="UE5 Pipeline Rollout and 50+ Shot Coordination" />
    <div class="p-portfolio-body">
      <span class="p-badge">Pipeline Rollout &middot; Team Coordination</span>
      <h4>UE5 Production Rollout (50+ Shots)</h4>
      <p>Coordinated Technical Directors and artists to move an Unreal Engine 5 pipeline from stalled R&amp;D templates into 50+ shipped theater shots.</p>
    </div>
  </a>
  <a class="p-portfolio-card" href="/resume/" target="_blank">
    <img src="/assets/cover/NaturaVision_cover.webp" alt="Technical Supervision and Render Farm Operations" />
    <div class="p-portfolio-body">
      <span class="p-badge">9+ Years Studio Ops &middot; Full Resume</span>
      <h4>CG Supervision, Technical Pipelines &amp; Resume</h4>
      <p>Full technical, pipeline automation, Python scripting, and multi-node queue management background across 300+ production shots.</p>
    </div>
  </a>
</div>

<div class="p-section-head">
  <h2>Milestone 1 Kickoff Inputs</h2>
  <span class="p-kicker">Three Things I Will Check in Hour 1</span>
</div>

<div class="p-kickoff">
  <div class="p-card">
    <span class="p-card-num">01 / Blind-Test Export</span>
    <h4>Per-Video Scores &amp; Labels</h4>
    <p>Raw Qwen score distribution and human rejection reason codes for the 899 videos so we can isolate which policy categories drive the 11.0% leak.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">02 / Metadata Tables</span>
    <h4>Creator &amp; Hash Coverage</h4>
    <p>Schema for creator upload history, rejection rates, safety hash tables, and name lookup lists available at ingest time in MySQL.</p>
  </div>
  <div class="p-card">
    <span class="p-card-num">03 / Throughput Caps</span>
    <h4>Encoder &amp; Moderator Limits</h4>
    <p>Current daily video-encoding ceiling and active moderator headcount so the 7-day drain rate stays below infrastructure and review bottlenecks.</p>
  </div>
</div>

<div class="p-signoff">
  <div><strong>Sydoryk Oleh</strong><span>Technical Product Ops, AI/Data Pipelines &amp; Async Engineering Delivery</span></div>
  <span>Available immediately for Milestone 1 (4-6 hrs)</span>
</div>
