export interface EngineeringMetric {
	label: string;
	value: string;
	sub: string;
}

export interface EngineeringHighlight {
	num: string;
	title: string;
	body: string;
}

export interface EngineeringCaseStudy {
	slug: string;
	num: string;
	badge: string;
	title: string;
	shortTitle: string;
	role: string;
	description: string;
	lead: string;
	cardImage: string;
	diagramImage: string;
	secondaryImage?: string;
	secondaryCaption?: string;
	stack: string[];
	metrics: EngineeringMetric[];
	problem: string;
	architecture: EngineeringHighlight[];
	testingAndDevops: string[];
	agenticNotes: string;
}

export const ENGINEERING_CASE_STUDIES: EngineeringCaseStudy[] = [
	{
		slug: 'packaging-proof-platform',
		num: '01',
		badge: 'Full-Stack · Python Worker · GitOps',
		title: 'B2B 2D/3D Packaging Proofing & Vector-PDF Platform',
		shortTitle: '2D/3D Packaging Proofing Platform',
		role: 'Lead Full-Stack Engineer & System Architect',
		description:
			'TypeScript monorepo, Fastify + Drizzle ORM + PostgreSQL 17, hardened Python SKIP LOCKED worker, synchronized Three.js + 2D Canvas configurator, and 100% pure-vector PDF output deployed via FluxCD.',
		lead: 'A full-stack B2B web platform enabling internal staff and end-clients to configure packaging artwork in synchronized 2D/3D views, run automated print-preflight rules, lock versioned proof approvals, and export 100% pure-vector production PDFs.',
		cardImage: '/assets/engineering/packaging-proof-platform.png',
		diagramImage: '/assets/engineering/packaging-proof-platform-diagram.png',
		stack: [
			'TypeScript',
			'Fastify',
			'Drizzle ORM',
			'PostgreSQL 17',
			'Zod',
			'Python',
			'Three.js',
			'HTML5 2D Canvas',
			'Docker',
			'Kubernetes (k3s)',
			'FluxCD',
			'GitHub Actions',
		],
		metrics: [
			{ label: 'Core Architecture', value: 'TS Monorepo', sub: 'Shared Zod spec + API + Worker + Web' },
			{ label: 'Database Integrity', value: 'PostgreSQL 17', sub: 'DB triggers enforce locked-proof immutability' },
			{ label: 'Background Queue', value: 'Python Worker', sub: 'SKIP LOCKED · SVG sanitize · vector tracing' },
			{ label: 'Print Delivery', value: '100% Vector PDF', sub: 'Zero rasterization of artwork or text' },
		],
		problem:
			'Print proofing workflows typically break down across disconnected tools: static PDF emails, unvalidated raster uploads, accidental edits to already-approved specs, and manual die-area checks. This platform unifies specification validation, interactive 2D/3D proofing, background file hardening, and vector export in one auditable system.',
		architecture: [
			{
				num: '01 / Shared Domain Core',
				title: 'Canonical Specification & Preflight Rules',
				body: 'A shared TypeScript package defines the Zod specification schema, SKU catalog defaults, deterministic version/variation labels (v01a, v01b, v02a), and foil die-area preflight validation so backend and frontend never drift.',
			},
			{
				num: '02 / Hardened REST API',
				title: 'Fastify, Drizzle ORM & Three-Tier Auth',
				body: 'Structured /api/v1 endpoints return RFC 7807 errors and enforce locked-proof immutability directly in PostgreSQL triggers. Authentication supports invite-only JWT / Entra ID SSO, scoped agent API keys, and signed client review links with pluggable local/S3 storage.',
			},
			{
				num: '03 / Background Processing',
				title: 'Hardened Python SKIP LOCKED Worker',
				body: 'A dedicated Python worker polls PostgreSQL background tasks using SKIP LOCKED concurrency control to run magic-byte verification, SVG sanitization, and automated raster-to-vector conversion before assets enter print export.',
			},
			{
				num: '04 / Synchronized 2D + 3D Client',
				title: 'Three.js Preview + Pure-Vector Print Output',
				body: 'Bilingual frontend pairing a live Three.js 3D viewer with a precision 2D Canvas placement editor, role-gated workflows, and strict 100% vector PDF generation for press-ready proofs.',
			},
		],
		testingAndDevops: [
			'Mandatory pre-merge verification suite: TypeScript typecheck, automated test suite, API build, and web bundle build.',
			'Trunk-based GitOps deployment on self-hosted Kubernetes (k3s) using Kustomize overlays (base/staging) reconciled by FluxCD.',
			'SemVer tag release automation publishing immutable versioned container images and GitHub Releases.',
			'Opt-in autonomous GitHub Issue -> Ephemeral k3s ARC Runner -> tested PR workflow (agent:ready -> agent:in-progress -> agent:review).',
		],
		agenticNotes:
			'Repository design tokens, glossary terms, auth specs, and vector-PDF invariants are documented as machine-readable engineering contracts so Gemini and Claude Code sessions produce reviewable, test-passing PRs without architectural drift.',
	},
	{
		slug: 'multi-agent-gitops-hub',
		num: '02',
		badge: 'Gemini AI · OAuth 2.1 MCP · GitOps',
		title: 'Multi-Agent Operations Hub, MCP Pipeline & GitOps',
		shortTitle: 'Multi-Agent Hub & GitOps Platform',
		role: 'Creator, Full-Stack & DevOps Engineer',
		description:
			'Always-on Astro 5 + TypeScript + PostgreSQL 17 hub combining rate-limited OAuth 2.1 MCP ingestion, tiered Gemini AI evaluation and drafting with guardrails, isolated SSR preview container, and FluxCD + SOPS/age GitOps.',
		lead: 'An always-on, compliance-safe operations studio that ingests live data through official OAuth 2.1 MCP APIs, orchestrates tiered Gemini AI workflows with deterministic guardrails, renders isolated live SSR previews, and ships via immutable SHA GitOps.',
		cardImage: '/assets/engineering/multi-agent-gitops-hub.png',
		diagramImage: '/assets/engineering/multi-agent-gitops-hub-diagram.png',
		stack: [
			'TypeScript',
			'Astro 5',
			'Node.js',
			'PostgreSQL 17',
			'Tailwind CSS',
			'OAuth 2.1 MCP',
			'Gemini & Multi-Agent AI',
			'Docker',
			'Kubernetes (k3s)',
			'FluxCD',
			'SOPS / age',
			'GitHub Actions',
		],
		metrics: [
			{ label: 'Ingestion Safety', value: 'OAuth 2.1 MCP', sub: 'Hard rate budgets + 429 auto-pause + 24h TTL' },
			{ label: 'AI Orchestration', value: '3-Tier Gemini', sub: '0-token ingest -> fast triage -> deep drafting' },
			{ label: 'Live Preview', value: 'Private SSR Pod', sub: 'Tailscale-only container · zero public leak' },
			{ label: 'Deploy Pipeline', value: 'Immutable GitOps', sub: 'sha-* promotion PRs + FluxCD + SOPS/age' },
		],
		problem:
			'Naive AI automation scripts either burn token budgets on unfiltered feeds, violate API rate limits and data retention rules, or push unverified drafts straight into public repositories. This hub separates deterministic ingestion from tiered AI reasoning and human-in-the-loop publishing.',
		architecture: [
			{
				num: '01 / Compliance-First Ingestion',
				title: 'Rate-Limited OAuth 2.1 MCP & 24h Raw TTL',
				body: 'Ingests data using official OAuth 2.1 MCP endpoints with enforced per-minute, hourly, and daily caps, immediate auto-pause on HTTP 429 throttling, and database-enforced 24-hour TTL purging of raw external payloads.',
			},
			{
				num: '02 / Tiered Multi-Model Engine',
				title: 'Gemini Triage, Multimodal Inspection & Guardrails',
				body: 'Decouples 0-token ingestion from fast batch triage and deep high-reasoning Gemini drafting with safe client attachment inspection (PDFs, Office docs, images), followed by deterministic guardrail validation and an automatic repair pass.',
			},
			{
				num: '03 / Studio UI & Isolated Preview',
				title: 'Astro 5 + Postgres 17 + Private SSR Container',
				body: 'Full-stack TypeScript dashboard with analytics telemetry, prompt-steering controls, structured field editing, and a separate private SSR preview container rendering the real site layout over zero-trust Tailscale before any public commit.',
			},
			{
				num: '04 / GitOps & CI Governance',
				title: 'Immutable SHA Promotion & Docs-Lint CI',
				body: 'Runs on self-hosted Kubernetes (k3s) managed declaratively via FluxCD with SOPS/age encrypted secrets, reusable GitHub Actions workflows opening automerge SHA-pinned promotion PRs, and automated PR invariant/docs linting.',
			},
		],
		testingAndDevops: [
			'Automated Node test suite, Astro/TypeScript check, and production build verification on every change.',
			'Two-repo immutable sha-* image promotion workflow eliminating mutable :latest tags in Kubernetes manifests.',
			'Zero-trust network boundary separating private Tailscale/LAN services from public Cloudflare Pages builds.',
			'Structured telemetry tables tracking ingest volume, filter precision, token usage, and timing metrics.',
		],
		agenticNotes:
			'Designed around hub-and-spoke multi-agent orchestration (Gemini & Claude Code) with strict repo operating rules, scoped git staging for parallel sessions, and deterministic verification before every deployment.',
	},
	{
		slug: 'corporate-data-platform',
		num: '03',
		badge: 'Python ETL · Postgres 17 · Zero-PII',
		title: 'Corporate & Financial Data Intelligence Platform',
		shortTitle: 'Corporate & Financial Data Platform',
		role: 'Founder, Data Pipeline & Full-Stack Engineer',
		description:
			'Python ETL & XML/RDF ingestion pipelines, Cloudflare R2 Bronze to PostgreSQL 17 Silver/Gold temporal schemas, automated Zero-PII ingestion boundary, bilingual Astro SSR frontend, and ADR-driven agentic engineering.',
		lead: 'A multi-country-ready corporate, financial, and public-grant intelligence platform combining automated Python open-data pipelines, temporal PostgreSQL 17 modeling, strict privacy-by-design ingestion filtering, and a fast bilingual web interface.',
		cardImage: '/assets/engineering/corporate-data-platform.png',
		diagramImage: '/assets/engineering/corporate-data-platform-diagram.png',
		stack: [
			'Python',
			'XML / RDF ETL',
			'PostgreSQL 17',
			'Cloudflare R2',
			'TypeScript',
			'Astro SSR',
			'ECharts & MapLibre',
			'Kubernetes (k3s)',
			'ADRs & Spec-Driven AI',
		],
		metrics: [
			{ label: 'Indexed Entities', value: '448,827', sub: 'Legal corporate entities · 27,454 EU grants' },
			{ label: 'Data Pipeline', value: 'Bronze / Silver / Gold', sub: 'Immutable R2 snapshots -> temporal Postgres 17' },
			{ label: 'Privacy Guard', value: 'Zero-PII Boundary', sub: 'Rejects natural-person records at ingestion' },
			{ label: 'Engineering Model', value: 'ADR + Decision Gate', sub: 'Bilingual EN/PL SSR · spec-first AI workflow' },
		],
		problem:
			'Public corporate registries and financial filings arrive in fragmented government APIs and verbose XML/RDF dumps while carrying strict European privacy boundaries. Building a maintainable data product requires clean lineage, temporal versioning, and non-negotiable compliance filtering before data ever hits the application database.',
		architecture: [
			{
				num: '01 / Open-Data Python ETL',
				title: 'Rate-Limited Connectors & XML/RDF Parsing',
				body: 'Python ingestion workers fetch official registry APIs and financial statements under polite rate limits, archiving raw immutable payloads in Cloudflare R2 (Bronze layer) for full replayability and audit lineage.',
			},
			{
				num: '02 / Privacy-by-Design Boundary',
				title: 'Automated Zero-PII Compliance Filter',
				body: 'Enforces a hard ingestion invariant: legal corporate entities and public buyers only. Natural-person sole proprietorships and personal identifiers are rejected automatically at the ingestion boundary before persistence.',
			},
			{
				num: '03 / Temporal Relational Model',
				title: 'Multi-Country PostgreSQL 17 Silver/Gold',
				body: 'Country-scoped temporal tables model company histories, financial filings, and entity resolution cleanly from Day 1 without hardcoding a single jurisdiction.',
			},
			{
				num: '04 / Bilingual SSR Web & SEO',
				title: 'Astro SSR with Server-Side Tier Gating',
				body: 'Delivers fast server-rendered English and Polish pages on canonical English URL slugs with structured metadata, hreflang sitemaps, and server-side access controls.',
			},
		],
		testingAndDevops: [
			'Fixture-backed ETL parser tests, linting, formatting, and strict typechecks on every branch.',
			'Isolated Git worktrees branched off fresh origin/main for clean parallel AI-assisted feature development.',
			'Data lineage documentation updated in lockstep inside the same PR whenever an ingestion source changes.',
			'Kubernetes (k3s) deployment paired with Cloudflare R2 backups and edge caching.',
		],
		agenticNotes:
			'Operated with a mandatory pre-implementation Decision Gate: before writing application code, agents route to domain guidelines, surface any unresolved trade-offs, and record permanent architectural choices as numbered ADRs.',
	},
	{
		slug: '3d-configurator-engine',
		num: '04',
		badge: 'React 19 · Three.js WebGPU · Monorepo',
		title: 'Modular 3D WebGPU & Path-Traced Configurator Engine',
		shortTitle: 'Modular 3D WebGPU Configurator Engine',
		role: 'Lead Graphics & Front-End Architect',
		description:
			'Clean-room React 19, TypeScript, Vite 6, and Three.js monorepo separating a shared WebGPU/WebGL2 + GPU path-tracing engine and adaptive UI kit from domain-specific 3D configurator apps.',
		lead: 'A reusable, clean-room 3D product configurator monorepo built to deliver studio-grade real-time PBR rendering and BVH-accelerated GPU path tracing across multiple product verticals without duplicating graphics engine or UI code.',
		cardImage: '/assets/engineering/3d-configurator-engine.png',
		diagramImage: '/assets/engineering/3d-configurator-engine-diagram.png',
		secondaryImage: '/assets/engineering/3d-configurator-firepit.png',
		secondaryCaption: 'Second vertical on the same @studio/engine core: procedural volumetric TSL fire, brushed metal SSR, and real-time dusk lookdev.',
		stack: [
			'React 19',
			'TypeScript',
			'Vite 6',
			'Three.js',
			'WebGPU / TSL',
			'WebGL2',
			'three-mesh-bvh',
			'three-gpu-pathtracer',
		],
		metrics: [
			{ label: 'Code Structure', value: 'Workspace Monorepo', sub: '@studio/engine + @studio/ui + apps/*' },
			{ label: 'Rendering Stack', value: 'WebGPU + Path Tracer', sub: 'BVH GPU path tracing + AgX + SSGI/GTAO' },
			{ label: 'UI Layer', value: 'React 19 + TS', sub: 'Adaptive control primitives & glass tokens' },
			{ label: 'Licensing Model', value: 'Self-Hosted Static', sub: 'Zero monthly SaaS fees · drop-in GLB support' },
		],
		problem:
			'Custom 3D e-commerce configurators are often rebuilt from scratch for every product category or locked behind expensive recurring SaaS fees. Separating a studio-grade rendering engine and reusable UI controls into workspace packages turns new product launches into thin catalog + scene modules.',
		architecture: [
			{
				num: '01 / Core Graphics Package',
				title: '@studio/engine (Three.js + TSL + Path Tracing)',
				body: 'Encapsulates the real-time WebGPU/WebGL2 renderer, BVH-accelerated GPU path tracer, OIDN denoising hooks, procedural studio lighting environments, AgX tone mapping, multi-layer PBR controls, and volumetric shader effects.',
			},
			{
				num: '02 / Reusable Control Kit',
				title: '@studio/ui (React 19 Adaptive Primitives)',
				body: 'Provides domain-agnostic configurator controls, swatch selectors, lighting/camera toggles, and adaptive glass design tokens shared consistently across every showcase app.',
			},
			{
				num: '03 / Thin Domain Apps',
				title: 'Fast Onboarding for New Product Verticals',
				body: 'Each domain app (architectural ceiling fans, outdoor fire features, or new product lines) contains only catalog definitions, a thin scene controller, and drop-in glTF/GLB asset manifests from Houdini or Blender.',
			},
			{
				num: '04 / Clean-Room Boundary',
				title: 'Zero Client IP & Self-Hosted Deployment',
				body: 'Built strictly clean-room with original procedural or licensed geometry, compiling down to lightweight static Vite bundles deployable on any CDN with zero per-seat or per-view SaaS fees.',
			},
		],
		testingAndDevops: [
			'Full-workspace TypeScript verification across @studio/engine, @studio/ui, and all domain apps.',
			'Isolated production Vite build targets per app for fast static CDN deployment.',
			'Documented raster-to-path-tracing parity and lookdev architecture specs kept alongside code.',
		],
		agenticNotes:
			'Strict monorepo package boundaries and clean-room rules make it fast to iterate on shaders, scene controllers, and React UI primitives in parallel using Gemini and Claude Code without cross-app regressions.',
	},
];
