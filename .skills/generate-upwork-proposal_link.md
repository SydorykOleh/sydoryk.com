---
name: generate-upwork-proposal-link
description: Create a custom visual Upwork proposal webpage on sydoryk.com (src/content/upwork/) and pair it with a very short Upwork cover letter hook pointing to the deployed URL. Use this as the primary Upwork workflow.
---

# Generate Upwork Proposal Webpage + Short Link Hook

Create a dedicated, executive-grade, highly scannable proposal page in `src/content/upwork/` so the client sees visual proof and key numbers in the first 10 seconds on `sydoryk.com`, paired with a short plain-text hook for Upwork's cover letter box.

## Design Principle: Zero Walls of Text

Never write proposals as long Markdown bullet lists with visuals buried at the bottom. `ProposalLayout.astro` provides a built-in executive layout system (`.p-lead`, `.p-metrics`, `.p-demo-banner`, `.p-gallery`, `.p-grid-2`, `.p-grid-3`, `.p-card`, `.p-table`, `.p-portfolio-grid`, `.p-kickoff`, `.p-badge`, `.p-signoff`). Always structure proposals for 10-second executive scanning:

1. **Executive Lead (2 sentences max)** — `.p-lead` stating exact deliverable and fit.
2. **4-Tile KPI Strip** — `.p-metrics` (Budget, Timeline, Key Advantage/Cost, Deliverables/Scope).
3. **Visual Proof Above the Fold** — Put the strongest interactive demo (`.p-demo-banner`) and/or standalone render grid (`.p-gallery`) RIGHT BELOW the KPI strip, not at the bottom of the page.
4. **Scannable Bento Cards** — Use `.p-grid-2` + `.p-card` (3-4 concise cards with `01 / Label`, crisp title, and 2-3 line explanation) instead of dense bullet paragraphs.
5. **Decision Table (when comparing options/platforms/pricing)** — Use `.p-table-wrap` + `.p-table` with `.p-col-rec` highlighting the recommended path.
6. **Visual Milestone Roadmap** — Use `.p-grid-3` + `.p-card` + `.p-milestone-head` + `.p-price` (3-4 short bullets per milestone).
7. **Additional Portfolio Examples** — Use `.p-portfolio-grid` + `.p-portfolio-card` with honest `.p-badge` labels (explicitly distinguish `Real-Time 3D` vs `2D Pre-Rendered Configurator` vs `3D Batch Pipeline`).
8. **Compact Kickoff Alignment** — Use `.p-kickoff` (3 small cards framing edge cases or spec confirmations constructively, never an intimidating pre-hire quiz).
9. **Studio Sign-Off Bar** — Use `.p-signoff` (omit the website URL on the site's own page).

## Process

### 1. Gather Context & Inspect Attachments
- Read the job description, budget/timeline, and any screening questions.
- If the user provides an attachment folder or files (`.xlsx`, `.pdf`, `.step`, `.jpg`, `.png`), inspect every tab, formula, note, embedded image, drawing, metadata field, and reference render before writing. Report only verified facts observed directly in the brief or attachments.
- Read `src/content/experience/lrc.md`, `src/content/experience/technical.md`, `src/data/home.json`, and `docs/portfolio-assets.md` to pull accurate experience and verified asset paths.
- Never link internal client review pages (like `/fabric-configurator/`); always link clean public portfolio pages (like `/detail/FabricConfigurator/`).

### 2. Build the Proposal Webpage (`src/content/upwork/<slug>.md`)
- **Unique Filename:** Name the file `<client-or-project>.md` in lowercase with hyphens. Check `src/content/upwork/` first so existing files are never overwritten.
- **Frontmatter:**
  ```markdown
  ---
  title: <Concise Deliverable-Focused Title>
  company: <Client or Upwork Client>
  role: <Relevant Role Title>
  date: <YYYY-MM-DD>
  ---
  ```
- **Tone & Punctuation:**
  - Direct, plain, outcome-focused engineering and visual language.
  - Standard punctuation only (periods, commas, colons, parentheses, regular `-` hyphens). Zero em dashes (`—`), zero en dashes (`–`), and zero AI clichés ("perfectly aligns with", "I specialize in", "utilizing", "delve into", "testament to", "meticulously").
  - Keep every card concise (2-3 sentences max). If a client wants deeper detail, they will ask on the kickoff call.

### 3. Verify the Build
- Run `.\node_modules\.bin\astro.cmd build` and confirm `dist/upwork/<slug>/index.html` is generated without errors.

### 4. Commit, Sync & Post-Commit Deploy Verification
When the user asks to commit or publish to the website:
1. Stage and commit only the exact modified files (`src/content/upwork/<slug>.md` and any updated layout/assets).
2. Pull/rebase if needed (`git pull --rebase origin main`) and push (`git push origin main`) so Cloudflare Pages builds the updated site.
3. Run the post-commit deploy check to wait for Cloudflare Pages propagation and verify HTTP 200, title match, and 0 broken assets:
   ```powershell
   node scripts/verify-deploy.js src/content/upwork/<slug>.md
   ```
4. Never tell the user the link is ready for Upwork until `verify-deploy.js` reports `PASS`.

### 5. Draft the Very Short Upwork Cover Letter Hook
Write a tight, human plain-text message (~60-110 words) to paste directly into Upwork's cover letter field. Use zero Markdown (`#`, `*`, `_`, `[links]`), zero em/en dashes (`—`, `–`), and zero AI clichés.

Structure:
1. **First 2 lines (Upwork preview hook):** Immediately answer whether you can deliver their scope with concrete proof from their brief/attachments and relevant experience. Skip generic intros like "Hi, my name is...".
2. **Custom proposal link:** State in one crisp sentence what they will see on the custom page followed by the raw URL `https://sydoryk.com/upwork/<slug>/`.
3. **One easy reply question + short sign-off:** End with a single 10-second question to start the conversation, then:
   ```text
   Best regards,
   Sydoryk Oleh
   ```

### 6. Respond to the User
1. Link to the created `.md` file and state the verified build status plus local preview (`http://localhost:4321/upwork/<slug>/`) and production URL (`https://sydoryk.com/upwork/<slug>/`).
2. If committed and pushed, report the live `verify-deploy.js` check result; otherwise remind the user before submitting on Upwork.
3. Provide the **Short Upwork Hook** inside a `text` code block for instant copy-pasting.
4. Recommend 2-4 concrete `.jpg`/`.png` images from `public/assets/gallery/` or `src/assets/projects/` to upload as Upwork attachments alongside the hook (plus suggested milestones/screening answers if any).
