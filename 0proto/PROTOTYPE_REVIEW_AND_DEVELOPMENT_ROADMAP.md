# UrbanScope — Prototype Review & Development Roadmap

**Subject:** `0proto/index.html` (static single-file prototype)
**Prepared by:** Full-stack review · **Date:** 2026-11-20
**Baseline commit:** `3c89ab9` · branch `Theary`
**Authoritative scope:** `README/PROJECT_BRIEF.md`, `README/PRODUCT_REQUIREMENTS.md`, `README/USER_WORKFLOWS.md`, `docs/PROTOTYPE_IMPLEMENTATION_GUIDE.md`

> **How to read this report.** Every claim about current behaviour was verified against the source **and** re-tested in a real browser (Playwright/Chromium). Claims that could not be reproduced are explicitly marked. Line numbers refer to `0proto/index.html`. Items marked 🔴 are confirmed defects, 🟡 are gaps/risks, 🟢 are working as intended.

---

## Executive Summary

The prototype is a **genuinely well-built demo**: one connected journey, honest AI copy, no fake backend, and a scoring engine that is deterministic and explainable. It succeeds at its stated goal — *"one complete, connected, honest user journey."*

But it is **not a system**, and it is **not the system of record**. Three findings dominate this review:

1. **🔴 Four inline handlers are undefined in the global scope.** `toggleCompare`, `toggleSave`, `askCopilotAboutSite` and `updateSiteNote` are exported only on `window.UrbanScope`, yet **14 rendered elements** call them bare. Confirmed by browser test: `ReferenceError: toggleCompare is not defined`. **Comparing sites, saving from the detail panel, opening the Copilot from a site, and typing field notes on the Shortlist page all silently fail.** These are core journey steps.

2. **🔴 The map goes completely empty.** The topbar concept pills set `state.filters.mapConcept`, but `window.urbanScopeMap` is never assigned (`:4680`), so the handler returns early. Nothing appears to happen — then the *next* re-render evaluates `site.concept` (a property that does not exist on any site) and hides **every marker**. Measured: `8 → 8 → 0`.

3. **🔴 The scoring model in the prototype is not the approved model.** The docs freeze a 5-factor weight set (Population 25 / Target 25 / Competition 20 / Accessibility 15 / Facilities 15, "changing weights requires explicit owner approval"). The prototype implements a *different* 5-factor model (Budget 28 / Traffic 17.5–31.5 / Competition 11–23 / Demographic 24 / Parking 12) over *different* factors. Both are internally consistent; they are not the same product.

**Also material:** a **real backend already exists** at `apps/api` (FastAPI, 30 passing tests, Alembic migrations) with `apps/web/src/pages/` containing **exactly the nine approved pages** — and **no document in the repository references `0proto/` at all**. The prototype's relationship to the actual system is currently undefined. This is the single most important question to resolve before any further development (see **Q1**).

| Area | Verdict |
|---|---|
| Connected user journey | 🟢 Works end to end |
| Honesty / no success claims | 🟢 Compliant with `PROJECT_BRIEF §10.3` |
| Core interactions (compare/save/notes) | 🔴 4 broken handlers, 14 elements |
| Map concept filtering | 🔴 Latently destroys all markers |
| Scoring model alignment | 🔴 Divergent from frozen weights |
| Persistence | 🟡 Shortlist, compare queue and notes lost on refresh |
| Auth | 🟡 Demo-only; password never validated |
| Loading / error states | 🟡 Zero loading indicators exist |
| Accessibility | 🟡 8 `aria-label`s, no modal focus trap |
| Relationship to `apps/` | 🔴 Undefined — undocumented and divergent |

---

## ✅ Decisions Recorded (owner, 2026-11-20)

| # | Question | **Decision** | Consequence |
|---|---|---|---|
| **Q1** | What is `0proto/`? | **It's the demo — harden `0proto` (Track A)** | All near-term work happens in `0proto/index.html`. `apps/` is untouched for now. The prototype must therefore carry the correct scoring model itself. |
| **Q3** | Which scoring model? | **Adopt the frozen 25/25/20/15/15** | `evaluateSite()` must be rewritten. ⚠️ **Creates a data blocker — see §6.3.1.** |
| **Q2** | Authentication? | **Auth-ready schema only, defer login** | No real login built. Any future persistence layer keeps `user_id` ownership columns. `SECURITY §18` applies: do not claim isolation we do not have. |
| **Q4** | Plans / Roles / Google? | **Keep in `0proto` only, never ship** | They remain in the demo with existing disclaimers, and are explicitly excluded from any future `apps/` migration. |

**Still open:** Q5 (report export), Q6 (WorldPop), Q7 (performance targets).

**Net effect:** Track A + frozen weights means the prototype is the single artifact that must be both *demonstrable* and *spec-compliant*. The P0 defect fixes are unchanged; P1-1 (scoring) is now mandatory and is the largest single change in this roadmap.

---

## 1. Prototype Overview

### 1.1 What it is

A **single-file HTML/CSS/JS prototype** — no build step, no backend, no dependencies beyond two CDNs.

| Property | Value |
|---|---|
| File | `0proto/index.html` |
| Size | 238,101 bytes · 5,273 lines |
| Structure | `<head>` + inline `<style>` (L18–1388) · `<body>` (L1390+) · one `<script>` (L2485–5272) |
| External deps | Google Fonts (DM Sans, Manrope) · Leaflet 1.9.4 (SRI) · CARTO raster tiles · 1 Unsplash hero image |
| Network calls | **One** — `POST https://overpass-api.de/api/interpreter` (`:5180`) |
| Storage | `localStorage` — 10 keys, all wrapped in `try/catch` |
| Persistence | Client-side only; **no server, no database, no session** |

### 1.2 Purpose and target users

> "UrbanScope is an AI-powered business location intelligence platform designed to help entrepreneurs discover, evaluate, and compare potential business locations using open geographic data, demographic indicators, spatial analysis, and AI-assisted insights."
> — `PROJECT_BRIEF.md §1`

- **Primary users:** Aspiring entrepreneurs · existing SME owners considering expansion/relocation.
- **Secondary (not validated):** franchise operators, property professionals, consultants, investors.
- **Core value (7 points, `PROJECT_BRIEF §3.2`):** define requirements → discover locations → explore on a map → analyze indicators → compare candidates → understand via AI → save and revisit research.
- **Explicit non-goals:** not a map app, not a business directory, not a rental marketplace, not a general chatbot, **not a guaranteed business-success prediction system**.

### 1.3 System boundaries (what this artifact is *not*)

- ❌ No server → no authoritative scores, no cross-device state, no multi-user isolation.
- ❌ No authentication → any "account" is a `localStorage` string.
- ❌ No real AI → the Copilot is a deterministic keyword matcher over 8 rows.
- ❌ No billing → Plans/Roles are demo UI carrying explicit disclaimers.
- ❌ Data is **synthetic** — 8 hand-written Phnom Penh sites, labelled as such in Settings → Data Sources.

### 1.4 Prototype success definition (the bar it was built against)

> "Success for this prototype means: one complete, connected, honest user journey — from Business Profile → discovery → ranked results → map exploration → details → comparison → AI explanation → saved research → revisit later — that survives a demo without network access to external LLM services and without breaking when Overpass or tile servers fail."
> — `docs/PROTOTYPE_IMPLEMENTATION_GUIDE.md §1`

**Assessment: the journey connects, but three steps on the critical path are broken by defect #1.** A demo that clicks "Compare" and gets a silent `ReferenceError` does not meet "every control must actually work."

---

## 2. User Flow

### 2.1 Primary journey (entry → outcome)

```mermaid
flowchart TD
    A[Open index.html] --> B{Authenticated?}
    B -- "no session" --> C[Auth Modal<br/>Sign In / Sign Up]
    B -- "session exists" --> D[App Shell]
    C --> E{Action}
    E -- "Sign In" --> F[completeSignIn<br/>localStorage userEmail]
    E -- "Sign Up" --> G[completeSignUp<br/>creates biz-1]
    E -- "Google" --> H[demo.google@gmail.com<br/>UI-only]
    F --> I[Welcome Screen<br/>3-step checklist]
    G --> I
    H --> I
    I --> D

    D --> J[Overview Dashboard]
    J --> K[Workflow Bar Step 1<br/>Profile Wizard 5 steps]
    K --> L[Business Profile Saved<br/>urbanProfile + userBusinesses]
    L --> M[Step 2: Explore & Map]
    M --> N{Filter / Search / Select site}
    N --> O[Site Detail Panel]
    O --> P[Save ★ / Compare / Ask AI]
    P --> Q[Step 3: Compare Sites<br/>2-3 candidates]
    Q --> R[Copy Decision Brief]
    P --> S[Step 4: AI Copilot]
    S --> T[Grounded reply + evidence chips]
    T --> U[My Research<br/>Create Project]
    U --> V[Save Snapshot / Notes / Report]
    V --> W[Revisit later<br/>localStorage userProjects]
    W --> M
```

### 2.2 Branch flows

```mermaid
flowchart LR
    subgraph SCORING
      P1[Scoring Criteria] --> P2[Concept / Budget / Traffic / Comp / Parking]
      P2 --> P3["Apply & View Map"]
      P3 --> P4[All scores recomputed]
    end
    subgraph ANALYTICS
      A1[Analytics Dashboard] --> A2[KPIs + 5 SVG charts]
      A2 --> A3[Export CSV]
      A2 --> A4[Download Report .txt]
    end
    subgraph SETTINGS
      S1[Settings] --> S2[Account]
      S1 --> S3[Plan & Roles<br/>DEMO ONLY]
      S1 --> S4[Data Sources]
      S4 --> S5[Fetch Live OSM<br/>Overpass API]
      S5 --> S6{Success?}
      S6 -- yes --> S7[60 POIs on map]
      S6 -- no --> S8[Fallback to built-in data]
    end
```

### 2.3 Navigation map

```mermaid
flowchart TD
    SB[Sidebar] --> OV[Overview]
    SB --> EX[Explore &amp; Map]
    SB --> CP[Compare Sites]
    SB --> SV[Saved Shortlist]
    SB --> RS[My Research]
    SB --> AI[AI Site Copilot]
    SB --> CR[Scoring Criteria]
    SB --> AN[Analytics]
    SB --> ST[Settings]
    TB[Topbar search] -.auto-switches.-> EX
    TB[Concept pills] -.broken.-> EX
    WF[Workflow bar] --> EX & CP & AI
    DOCK[Compare dock] --> CP
```

**Route model:** there are no routes. `switchView(name)` (`:3797`) toggles `hidden` on `section#view-<name>`. **No URL change, no back button, no deep-linking, no refresh persistence of view.**

---

## 3. Page-by-Page Review

The prototype has **9 primary views** plus 2 auxiliary screens and 5 modals.

### 3.1 Inventory

| # | View id | Nav label / group | H1 | Primary action |
|---|---|---|---|---|
| 1 | `view-overview` | Overview · Workspace | Location Feasibility Overview | Customize Criteria / Explore Map |
| 2 | `view-explore` | Explore & Map · Workspace | Phnom Penh Commercial Sites | Adjust Weights / Compare (n) |
| 3 | `view-compare` | Compare Sites · Workspace | Compare Candidate Locations | Copy Decision Brief |
| 4 | `view-saved` | Saved Shortlist · Workspace | Saved Site Shortlist | Browse More Locations |
| 5 | `view-copilot` | AI Site Copilot · Intelligence | UrbanScope AI Site Copilot | Send |
| 6 | `view-criteria` | Scoring Criteria · Intelligence | Business Profile & Weights | Apply & View Map |
| 7 | `view-research` | My Research · Workspace | My Research | + New Research Project |
| 8 | `view-analytics` | Analytics · Intelligence | Analytics Dashboard | Export CSV / Download Report |
| 9 | `view-settings` | Settings · System | Settings | Save Changes |

**Auxiliary:** `#welcomeScreen` (post-sign-in overlay), `#businessesScreen` (unreachable), `#workflowBar` (4-step guide, global).
**Modals:** `#onboardingModal` (2-step), `#profileWizardModal` (5-step), `#authModal`, `#signUpModal`, `#reportModal`.
**Fixed:** `#compareDock`, `#toast`, off-canvas `#sidebar` (<820px).

---

### 3.2 Overview (`view-overview`)

**Purpose:** entry point, KPI summary, guided first steps.

| Element | id | Behaviour | Status |
|---|---|---|---|
| KPI cards | `#kpiTopScore`, `#kpiTopSite`, `#kpiAvgRent`, `#kpiWithinBudget`, `#kpiSavedCount` | Top score / avg rent / budget fit / saved count | 🟢 |
| Hero card | `#heroHeadline`, `#heroDesc` | "Corridor Insight · Q4 2026" | 🟡 static marketing copy |
| Top locations | `#overviewTopList` | Top 4 mini-rows → `selectAndExplore` | 🟢 |
| Recent activity | `#recentActivityList` | Feed from `state.activity`, empty state present | 🟢 |
| Mini map | `#miniLeafletMap` | Second Leaflet instance | 🟢 |
| District benchmarks | `#districtBenchmarkList` | 5 hardcoded districts with rent bands | 🟡 static |

**Empty state:** activity feed has one; KPI cards do not (they show seeded numbers regardless of state).

---

### 3.3 Explore & Map (`view-explore`) — the core workspace

| Element | id | Behaviour | Status |
|---|---|---|---|
| District filter | `#districtFilter` | 7 options → `state.filters.district` | 🟢 |
| Budget filter | `#budgetFilter` | all / within | 🟢 |
| Sort | `#sortFilter` | score / rent-asc / traffic-desc | 🟢 |
| Result list | `#exploreResultList` | Scored cards, empty state present | 🔴 compare button broken |
| Map layer pills | `#mapFilterPills` (topbar) | 5 concept pills | 🔴 **wipes all markers** |
| Map layer toggle | `#mapLayerToggle` | All / Score 80+ / Shortlisted | 🟢 |
| Recenter | `#recenterMapBtn` | `setView` Phnom Penh | 🟢 |
| Main map | `#leafletMap` | Leaflet + CARTO, tooltips, markers | 🟢 |
| Detail panel | `#siteDetailPanel` | Dynamic deep-dive | 🔴 2 buttons broken |

**Detail panel contents:** site name, score, breakdown bars, "Key Commercial Advantage", "Diligence & Risk Note", Save/Unsave, Compare, **Ask AI Copilot →**, **Open in Google Maps**, **Street View**, **Copy Address**.

> The Google link-outs are plain `https://www.google.com/maps/search/?api=1&query=lat,lng` and `map_action=pano` links (`:3001`, `:3008`) — no API key, no integration. This is a deliberate, documented choice and is **correct for a keyless prototype**.

---

### 3.4 Compare Sites (`view-compare`)

Dynamic `<table>`: Overall Match Score · Monthly Lease · Floor Area · Est. Daily Foot Traffic · Direct Competitors (350m) · Parking & Access Score · Primary Advantage · Key Risk · Actions.

- `#copyBriefBtn` → `execCommand("copy")` with toast 🟢
- **"Remove" buttons use bare `toggleCompare` → 🔴 broken**
- Empty state present and helpful 🟢

---

### 3.5 Saved Shortlist (`view-saved`)

Cards with score pill, name, **field-note input**, "View on Map", "Remove".

- 🔴 **The note input calls `updateSiteNote` which is undefined — typing a note and blurring throws. Field notes cannot be saved from this page.**
- 🔴 Shortlist is **not persisted** — `savedIds` lives only in `state` and reverts to seed values on refresh.

---

### 3.6 AI Site Copilot (`view-copilot`)

| Feature | Detail | Status |
|---|---|---|
| Mode toggle | `#chatModeToggle` — Owner ↔ Pre-owner | 🟢 |
| Owner prompts | 4 `data-prompt` suggestions | 🟢 |
| Pre-owner prompts | 4 `data-prompt` suggestions | 🟢 |
| Context badge | `#chatContextBadge` = active site | 🟢 |
| Evidence chips | `.evidence-chip` per reply | 🟢 |
| History | persisted to `urbanChat` | 🟢 |
| Enter to send / Shift+Enter newline | `:4253` | 🟢 |

**Engine:** `generateCopilotReply` (`:3743`) and `generatePreownerReply` (`:3699`) are **deterministic keyword matchers** over the 8 sites. No LLM, no API key, fully offline — exactly as decision **D3** requires.

**Compliance with `PROJECT_BRIEF §10.3` — 🟢 PASS.** Verified strings:
- *"our scores are decision support, not a guarantee"*
- *"no success predictions, just the data"*
- Never renders a percentage-chance-of-success claim.

---

### 3.7 Scoring Criteria (`view-criteria`)

| # | Control | id | Range / Default | Status |
|---|---|---|---|---|
| 1 | Business Concept | `#criteriaConceptChoices` | 4 choices | 🟢 |
| — | Custom business type | `#customBusinessType` | free text | 🔴 **dead — no binding** |
| 2 | Max monthly budget | `#criteriaBudgetSlider` | 1000–4500 / 2500 | 🟢 |
| 3 | Foot traffic weight | `#criteriaTrafficSlider` | 1–5 / 4 | 🟢 |
| 4 | Low-competition pref | `#criteriaCompSlider` | 1–5 / 3 | 🟢 |
| 5 | Parking requirement | `#criteriaParkingSelect` | 3 options | 🟢 |

`#saveCriteriaApplyBtn` clears chat, switches to Explore, toasts 🟢.

> **Note:** the free-text business type the requirements call for exists **only** in the 5-step Profile Wizard (`#pwType` + `<datalist>`), where it works. The Criteria page's copy of the field is inert — a trap for users who use this page instead.

---

### 3.8 My Research (`view-research`)

**List mode:** `#projectStatsGrid` (3 counters) + `#projectListGrid` (cards → open/delete).
**Detail mode:** 4 tabs (`overview` / `saved` / `compare` / `notes`), per-site notes, snapshot save, report open.

| Action | id | Status |
|---|---|---|
| Create project | `#newProjectBtn` → inline form `#newProjectInlineForm` | 🟢 |
| Save snapshot | `#projectSaveSnapshotBtn` | 🟢 |
| Open report | `#projectReportBtn` | 🟢 |
| Project notes | `#saveProjectNotesBtn` | 🟢 |
| Delete | `confirm()` → `deleteProject` | 🟢 |

Empty states for: no projects, no saved locations, no comparison, no notes 🟢 — **the best empty-state coverage in the app.**
Projects persist to `userProjects` 🟢.

---

### 3.9 Analytics (`view-analytics`)

`renderAnalytics()` (`:3437`) builds 4 KPI cards + 5 hand-rolled SVG charts: Score Distribution (bars), Rent vs Foot Traffic (scatter), District Averages, Scoring Factor Breakdown, Budget Bands. Plus `#analyticsExportBtn` (CSV) and `#analyticsReportBtn` (report modal).

🟢 All charts render; CSV export works; no external charting library.

---

### 3.10 Settings (`view-settings`)

| Tab | Contents | Status |
|---|---|---|
| Account | `#settingsName`, `#settingsEmail` (readonly), Save, Sign Out, localStorage disclaimer | 🟢 |
| Account | Business profiles list — Activate / Remove / Add | 🟢 |
| Plan & Roles | `PLANS` (Free $0 / Pro $12 / Team $29) + Role Simulator (user/admin/super) | 🟡 **demo-only, disclaimers present, but plan does not persist** |
| Data Sources | `DATA_SOURCES` table with licences (ODbL, CC BY 4.0, NIS, MEF, synthetic) | 🟢 |
| Data Sources | `#fetchOsmBtn` / `#clearOsmBtn` / `#osmStatus` | 🟢 |

**Disclaimers present and correct:**
> "Demo plans only — no billing, payment or subscription processing exists in this prototype."
> "No privileged actions are performed and no permissions are enforced."

🟡 `userPlan` is **written but never read** — verified: set `pro`, reload, `state.plan === "free"`.

---

## 4. Feature Behaviour (inputs → outputs)

### 4.1 Scoring engine — `evaluateSite()` (`:2665`)

```
budgetFit   = in-budget ? min(100, 82 + savingsRatio*35) : max(25, 78 - overRatio*130)
traffic     = min(100, footTraffic / 5000 * 100)
competition = clamp(105 - competitors*9, 30, 100)
demographic = demographics[concept] || 85
parking     = base; high-need & <75 → -14; low-need → min(100, +15)

wBudget  = 0.28                       (fixed)
wTraffic = 0.14 + trafficWeight*0.035 (0.175 … 0.315)
wComp    = 0.08 + lowCompWeight*0.03  (0.11 … 0.23)
wDemo    = 0.24                       (fixed)
wPark    = 0.12                       (fixed)

score = clamp(round(Σ(subscore*weight) / Σ(weight)), 35, 99)
```

**Properties:**
- 🟢 **Deterministic** — same inputs, same output, no randomness or time dependence.
- 🟢 **Explainable** — always returns a 5-row `breakdown` with `warn` thresholds (68/65/75/60/68).
- 🟢 **Normalised** — dividing by `totalWeight` means the slider ranges stay stable (default total = 1.09).
- 🟡 **Clamped at 35–99** — no site can score below 35 or reach 100. Undocumented in the UI.
- 🔴 **Not the approved model** — see §6.3.

### 4.2 Data flow

```
RAW_SITES (8, hardcoded) ──┐
state.profile ─────────────┼─► evaluateSite() ─► getScoredSites() ─► sort desc
localStorage ──────────────┘                              │
                                                          ├─► renderAll() → 9 views
                                                          ├─► renderMapMarkers()
                                                          ├─► renderAnalytics()
                                                          └─► generateCopilotReply()
```

**Everything is derived client-side from 8 rows.** There is no query, no cache layer, no pagination.

### 4.3 Persistence matrix

| Key | Read | Write | Survives refresh? |
|---|---|---|---|
| `userEmail` / `userName` | ✅ | ✅ | 🟢 yes |
| `userBusinesses` | ✅ | ✅ | 🟢 yes |
| `urbanProfile` | ✅ | ✅ | 🟢 yes |
| `userProjects` | ✅ | ✅ | 🟢 yes |
| `userActivity` | ✅ | ✅ (cap 30) | 🟢 yes |
| `urbanChat` | ✅ | ✅ | 🟢 yes |
| `urbanOsmPois` | ✅ | ✅ | 🟢 yes |
| `userPlan` | ❌ | ✅ | 🔴 **write-only** |
| — `savedIds` | — | — | 🔴 **lost on refresh** |
| — `compareIds` | — | — | 🔴 **lost on refresh** |
| — `savedNotes` | — | — | 🔴 **lost on refresh** |
| — `filters` | — | — | 🔴 **lost on refresh** |

---

## 5. UX Analysis

### 5.1 What works well

- **Consistent header pattern** — eyebrow + H1 + subtitle + right-aligned action on all 9 views.
- **Empty states are genuinely good** in Research and Compare; every one offers a next action.
- **Evidence chips** under AI replies visually signal grounding.
- **The compare dock** is an excellent pattern — persistent, dismissible, always showing queue state.
- **Toasts** (`:2839`) give feedback on every mutation; 2600 ms auto-hide.
- **Responsive** — verified at 1344 / 1100 / 900 / 760 px: no horizontal overflow, sidebar goes off-canvas at 820 px.
- **Workflow bar** ties the 4-step journey to navigation and highlights the current step.

### 5.2 Problems

| # | Issue | Severity | Evidence |
|---|---|---|---|
| U1 | **Silent failures** — 4 broken handlers throw with no user feedback; buttons appear clickable but do nothing | 🔴 Critical | browser test, §6.1 |
| U2 | **Map empties without explanation** after using a concept pill | 🔴 Critical | measured `8→8→0` |
| U3 | **No loading states anywhere** — Overpass call shows text, but no spinner/skeleton exists in the file | 🟡 High | `grep -c loading = 0` |
| U4 | **Modals have no Escape key and no backdrop-click close**; auth modal is visible on first paint | 🟡 High | verified |
| U5 | **No URL routing** — refresh returns to Overview; no back button; not shareable | 🟡 High | `switchView` only toggles class |
| U6 | **Data loss on refresh** — shortlist, compare queue, notes all revert | 🟡 High | §4.3 |
| U7 | **Two wizards for one concept** — `#onboardingModal` (2-step) and `#profileWizardModal` (5-step) overlap and use different control ids for the same fields | 🟡 Medium | §3.7 |
| U8 | **Dead controls** — `#customBusinessType`, `#chartsSection`, `#toggleChartsBtn`, "Forgot your password?", `#navSiteCount` (static "8") | 🟡 Medium | verified |
| U9 | **`#businessesScreen` unreachable** — only rendered by `removeBusiness()` | 🟡 Medium | verified |
| U10 | **Accessibility** — 8 `aria-label`s, 3 `role=` attributes, no focus trap, no `aria-live` on toasts | 🟡 Medium | counted |
| U11 | **`confirm()` for delete** — native dialog, inconsistent with the app's own modal system | 🟢 Low | `deleteProject` |
| U12 | **Report uses a different dataset than the UI** — users see mismatched numbers | 🔴 Critical | §6.4 |

---

## 6. Functional Gaps

### 6.1 🔴 Confirmed defects (browser-verified)

| id | Defect | Instances | Error |
|---|---|---|---|
| **D1** | Bare `toggleCompare(...)` | **10** (8 explore compare buttons + 2 compare-view Remove) | `ReferenceError: toggleCompare is not defined` |
| **D2** | Bare `updateSiteNote(...)` | **2** (Saved Shortlist note inputs) | `ReferenceError: updateSiteNote is not defined` |
| **D3** | Bare `askCopilotAboutSite(...)` | **1** (detail panel "Ask AI Copilot →") | `ReferenceError: askCopilotAboutSite is not defined` |
| **D4** | Bare `toggleSave(...)` | **1** (detail panel save when unsaved) | `ReferenceError: toggleSave is not defined` |
| **D5** | Concept pills: `window.urbanScopeMap` never assigned → early return; then `site.concept` undefined → **all markers hidden on next render** | 5 pills | markers `8 → 8 → 0` |
| **D6** | `#customBusinessType` has no event binding — typing does nothing | 1 | silent |
| **D7** | `userPlan` written, never read — plan resets to `free` | 1 | silent |
| **D8** | `generateReport()` contains a **second, divergent `RAW_SITES`** and its own `scoreSite()` with different weights | 1 | wrong numbers |

**Root cause of D1–D4:** the functions are exported as `UrbanScope.toggleCompare = function...` (`:3853`) but the templates call `toggleCompare(...)`. Twelve other call sites correctly use the `UrbanScope.` prefix — these five do not.

**Fix:** prefix the five call sites (or expose the four names on `window`). ~10 lines, zero risk.

**Root cause of D5:** `filterMapByConcept` (`:4680`) reads `window.urbanScopeMap`, which is never set — the main map is held in the module-local `mainMap` (`:2729`). The `site.concept` field does not exist on `RAW_SITES`.

### 6.2 🟡 Simulated / hardcoded / static

| Area | Reality |
|---|---|
| Site data | 8 synthetic rows, hand-written |
| District benchmarks | 5 static rows |
| Hero "Corridor Insight · Q4 2026" | static marketing copy |
| AI | keyword templates, not a model |
| Auth | `localStorage` string; password never validated |
| Google sign-in | hardcodes `demo.google@gmail.com` |
| Plans / Roles | UI only, correctly disclaimed |
| Nav badge `#navSiteCount` | hardcoded "8" |
| Analytics charts | hand-rolled SVG over 8 rows |
| Data Sources table | static, statuses not checked at runtime |

### 6.3 🔴 Scoring model divergence — **DECIDED: adopt the frozen weights**

| | Approved (`PROJECT_BRIEF §10.1`) | Prototype (`:2665`) |
|---|---|---|
| Factors | Population, Target Customer Proximity, Competition, Accessibility, Commercial Facilities | Budget Fit, Foot Traffic, Competition, Concept Demographic, Parking |
| Weights | 25 / 25 / 20 / 15 / 15 | 28 / 17.5–31.5 / 11–23 / 24 / 12 |
| Status | **Frozen 2026-11-18**; "Changing weights requires explicit owner approval" | Implemented and used everywhere |
| Missing data | `missing` status, never 0; renormalise; reduce confidence | `demographics[concept] \|\| 85` — **silently substitutes 85** |

**Decision:** rewrite `evaluateSite()` to `S = 0.25P + 0.25T + 0.20C + 0.15A + 0.15F`, normalised 0–100.

#### 6.3.1 ⚠️ New blocker — the frozen model needs two factors that do not exist in the data

`RAW_SITES` (`:2491`) carries only: `rent`, `sqm`, `footTraffic`, `competitors`, `parkingScore`, `demographics{4 concepts}`, `lat/lng`, `strength`, `caution`.

| Frozen factor | Available proxy? | Verdict |
|---|---|---|
| **Target Customer Proximity** (25%) | `demographics[concept]` — already concept-specific | ✅ direct fit |
| **Competition** (20%) | `competitors` (350 m) | ✅ direct fit |
| **Commercial Facilities** (15%) | `parkingScore` | 🟡 partial — parking is one facility, not the set |
| **Population** (25%) | **none** | 🔴 **missing** |
| **Accessibility** (15%) | **none** (road/transit access not stored) | 🔴 **missing** |

Two full factors — **40% of the weight** — have no source. This is exactly the situation `FR-SCORE-005` governs: *"Missing factor → status `missing`, never 0; renormalise weights over available factors; reduce confidence."*

**Options (Q8):**
- **(a) Add fields to `RAW_SITES`** — hand-author `population` and `accessibility` per site, labelled synthetic. Cheapest, honest, keeps the demo offline. Requires a visible "synthetic" flag per `DATA_STRATEGY §15.4`.
- **(b) Derive from district benchmarks** — the existing `districts` array (`:2900`) has 5 rows with a `pct` figure. Population/Accessibility become district-level proxies. Less precise, less honest per-site.
- **(c) Wire WorldPop (Q6)** — real population grids, but adds a network dependency and licence handling (CC BY 4.0) to a demo that currently works offline.
- **(d) Ship renormalised over 3 factors now** — `T+C+F` only, weights rescaled to 100, confidence marked Low. Spec-compliant today, but the demo then only shows 60% of the model.

> **Also flag:** the frozen model has **no budget factor**. The prototype's current dominant factor (28% Lease Budget Fit) disappears entirely. Budget remains in the UI as a *filter* (`#budgetFilter`), in KPIs (`#kpiWithinBudget`), and in the Analytics "Budget Bands" chart — but it no longer moves the score. Confirm this is intended, because it materially changes what the demo shows a founder.

**Recommendation:** **(a) + confirm budget filter intent.** Hand-author the two missing fields with an explicit synthetic label, and keep budget as a filter/KPI rather than a score factor. This preserves offline capability, satisfies the frozen decision, and stays within the honesty rules.

### 6.4 🔴 Report numbers disagree with UI numbers

`generateReport()` (`:4643`) uses its own `RAW_SITES` (`:4572`) where e.g. `bkk1-st282` rents at **$3,200** (UI says **$2,350**) and `ttp-st155` is named *"Toulg Bat Pasteur"* in **Toul Kork** (UI says *Toul Tom Poung St. 155 Hub*, **$1,650**), plus three sites that do not exist in the UI (`oton-278`, `sangkat-417`, `btb-186`).

**A user who downloads a report gets different scores from the ones on screen.** This violates `FR-REPORT-005` (report accuracy) and the guide's rule *"Every control must actually work… no untested claims."*

**Fix:** delete the duplicate dataset and call `getScoredSites()`.

---

## 7. Backend Requirements

> The prototype has none. This section specifies what a real system needs, aligned to the **existing** `README/API_SPECIFICATION.md` and `README/DATABASE_DESIGN.md` — not invented here.

### 7.1 Existing API surface (`API_SPECIFICATION.md §8`, 38 endpoints)

| Module | Method + Endpoint |
|---|---|
| Health | `GET /health` · `GET /health/ready` |
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` |
| Categories | `GET /categories` |
| Business Profiles | `POST/GET/PATCH/DELETE /business-profiles[/{id}]` |
| Projects | `POST/GET/PATCH/DELETE /projects[/{id}]` |
| Geographic Areas | `GET /geographic-areas[/{id}]` |
| Discovery | `POST /discovery/search` · `GET /discovery/searches/{id}` |
| Locations | `GET /locations/{id}` · `POST /locations/{id}/analyze` · `GET /locations/{id}/nearby` |
| Comparison | `POST /comparisons` · `GET /comparisons/{id}` |
| Saved Locations | `POST/GET/DELETE /saved-locations[/{id}]` |
| AI Advisor | `POST/GET /ai/conversations[/{id}]` · `POST /ai/conversations/{id}/messages` |
| Data | `GET /data/sources` · `GET /data/health` |

**Status per docs:** §10 (auth) and §24.3 (async jobs) are **deliberately not implemented** in the prototype — they must be *marked*, not deleted.

### 7.2 Database entities (`DATABASE_DESIGN.md`, PostgreSQL + PostGIS)

```
users ─┬─ user_preferences
       ├─ business_categories ─ business_profiles
       ├─ research_projects ─ research_notes
       ├─ saved_locations
       ├─ comparisons
       ├─ discovery_searches ─ candidate_analyses (immutable snapshots)
       ├─ ai_conversations ─ ai_messages
       └─ scoring_configs (versioned weights)
geographic_areas ─ points_of_interest / road_segments
data_sources (provenance registry)
```

**Design rules that must be honoured:**
- **Backend-authoritative scoring** — *"the frontend never computes authoritative suitability scores"* (`SYSTEM_ARCHITECTURE §2.2`). The prototype computes everything client-side; this must invert.
- **Immutable analysis snapshots** + `scoring_configs` version → reproducibility.
- **Ownership columns** on every user-owned row, kept even while auth is deferred (schema stays auth-ready).
- **Explicit missing values** — `missing` ≠ 0; four data modes `live / cached / bundled / synthetic`.

### 7.3 Business logic to implement server-side

| Logic | Today | Required |
|---|---|---|
| Scoring | client `evaluateSite()` | `POST /locations/{id}/analyze`, deterministic, versioned |
| Discovery | n/a (8 fixed rows) | `POST /discovery/search` — area + radius → candidates, **marked as analytical suggestions, not properties** (`BR-001`) |
| Ranking | client sort | server-side, with `explain` payload |
| Comparison | client table | `POST /comparisons`, 2–3 members |
| AI | keyword templates | `AdvisorProvider` interface — rule-based first, LLM slot later (**D3**) |
| Provenance | static table | `GET /data/sources`, `GET /data/health` with freshness |

### 7.4 Validation rules to enforce

- Budget ≥ 300; range `min < max` (already client-side in `pwValidateStep` `:4911`) — **must be re-enforced server-side**.
- Comparison membership 2–3.
- Score never presented as a probability (`FR-SCORE-008`).
- AI responses must cite backend-provided evidence only (`FR-AI-004`).
- Ownership check on every read/write of a user resource — *"Hiding UI elements is not sufficient. The backend must enforce authorization."* (`FR-AUTH-005`)

---

## 8. Authentication & Authorization

### 8.1 Current state (prototype)

| Aspect | Reality | Status |
|---|---|---|
| Sign in | `completeSignIn(email, name)` writes `userEmail`/`userName` to `localStorage` | 🟡 demo |
| Sign up | `completeSignUp` — creates `biz-1` | 🟡 demo |
| Password | collected, **never validated or stored** | 🔴 misleading |
| Google | hardcodes `demo.google@gmail.com` | 🟡 UI-only, labelled |
| Session | restored from `localStorage` on boot | 🟡 no expiry, no revocation |
| Roles | `state.role` = user/admin/super, **no permission checks anywhere** | 🟡 correctly disclaimed |
| Isolation | none — one browser, one key namespace | 🔴 |

### 8.2 The documented conflict (must be surfaced, not silently resolved)

| Source | Says |
|---|---|
| `PROTOTYPE_IMPLEMENTATION_GUIDE D4` | "**no authentication/registration/login**", auto-provisioned demo user |
| `SYSTEM_ARCHITECTURE §5.2` | "The prototype runs without authentication." |
| `SECURITY §18` | "If authentication is excluded… **do not claim** that user-specific data isolation or account security has been implemented." |
| `PRODUCT_REQUIREMENTS` FR-AUTH-001/002/003 | "**Must**" — register, login, logout |
| `PRODUCT_REQUIREMENTS §5.3` | MVP-01 User authentication — **High** |
| `IMPLEMENTATION_PLAN §3.2` | User Authentication — **Should Have** |

**The prototype ships sign-in/sign-up/Google UI anyway** — beyond D4. It is honestly labelled ("Demo authentication — account data is stored only in this browser via localStorage. No data sent to a server"), which is the right mitigation.

### 8.3 What a real system needs

1. **Session-based or JWT auth** with `POST /auth/register|login|logout`, `GET /auth/me`.
2. **Password hashing** (argon2/bcrypt) — never store or log plaintext (`NFR-010`).
3. **Ownership enforcement in the data layer** — every query filtered by `user_id`; RLS considered (`DATABASE_DESIGN §25.5`).
4. **Role model only if scope approves it** — `SECURITY §6.3`: *"Administrative functionality is not required unless included in the approved product scope. Prevent users from assigning themselves privileged roles."*
5. **No secrets in the client** — `SECURITY §10.1`: LLM keys backend-only, never in bundled JS.

---

## 9. Data Integration

### 9.1 Current integrations

| Source | Use | Key? | Status |
|---|---|---|---|
| **OSM via Overpass** | `POST https://overpass-api.de/api/interpreter` — bbox `(11.48,104.80,11.65,105.00)`, `amenity~cafe|restaurant|bar`, `out center 60` | none | 🟢 works, with fallback |
| **CARTO/OSM raster tiles** | Leaflet basemap | none | 🟢 |
| **Google Maps** | link-outs only (search + Street View pano) | none | 🟢 correct keyless choice |
| **Google Fonts** | DM Sans, Manrope | none | 🟢 |
| **Unsplash** | hero image | none | 🟢 |

**Overpass etiquette is respected** (`DATA_STRATEGY §5.7`: *"Do not treat them as unlimited production data APIs"*) — a bounded query with `out center 60` and a 25 s timeout, plus graceful degradation to built-in data on failure.

### 9.2 Documented sources not yet wired

| Source | Licence | Purpose | Status |
|---|---|---|---|
| WorldPop | CC BY 4.0 | population grids / catchment | ❌ not integrated |
| NIS Cambodia | review before redistribution | admin boundaries, census | ❌ not integrated |
| MEF | review | economic indicators | ❌ not integrated |
| ODC | confirm | development datasets | ❌ not integrated |

The Settings → Data Sources table **lists these as "Approved source"** — accurate as an intention, but no runtime check backs the status. `FR-DATA-006` (source registry) and `GET /data/health` would make it real.

### 9.3 Licensing obligations (must not be missed)

- **OSM = ODbL** — attribution required *and* share-alike evaluated. `DATA_STRATEGY §5.6`: *"Avoid assuming that attribution alone resolves every licensing obligation."* Current tile attribution renders `© OSM © CARTO` 🟢.
- **WorldPop = CC BY 4.0** — confirm before use.
- **NIS / MEF / ODC** — *"Do not assume that every file published by an official institution has identical reuse permissions."*
- **Synthetic data must stay visibly labelled** — `§15.4`: synthetic is never presented as verified measurement.

---

## 10. Next Development Phase

### ✅ Track A confirmed — harden `0proto` as the demo artifact (owner decision Q1)

The prototype **is** the product for this phase. `apps/` is untouched. Everything below happens in `0proto/index.html`.

**This raises the bar:** a single-file client-only demo must now carry the *frozen, spec-compliant* scoring model, since there is no backend to hold it. The prototype is the only place the model exists.

### Shared foundation (required)

1. **Fix D1–D4** — 5 call sites, restores Compare / Save / Copilot / Notes.
2. **Fix D5** — concept pills; use module `mainMap` and a real filter field.
3. **Fix D6–D7** — bind `#customBusinessType`, persist or remove `userPlan`.
4. **Fix D8** — delete the duplicate report dataset.
5. **Rewrite `evaluateSite()` to 25/25/20/15/15** — ⚠️ blocked on **Q8** (§6.3.1: Population and Accessibility have no data source; 40% of the weight).
6. **Persist `savedIds` / `compareIds` / `savedNotes`.**

---

## 11. Production Readiness

| Dimension | Current | Gap to production |
|---|---|---|
| **Error handling** | 13 `try`, 12 `catch`; Overpass has a real fallback | No global error boundary; broken handlers throw silently to console |
| **Loading states** | **None exist** | Skeletons for lists, spinner for map tiles, `aria-live` progress (`NFR-002`: page nav < 2 s, analysis < 10 s) |
| **Empty states** | Good in Research/Compare; absent on Overview KPIs | Consistent pattern across all views |
| **Security** | `htmlEscape` on 37 `innerHTML` sites 🟢; no secrets in client 🟢 | No CSP (29 inline `onclick` block it); no rate limiting; no input sanitisation server-side; password ignored |
| **Performance** | 238 KB single file, 2 CDN deps, instant render | Split bundle, code-split Leaflet, tile caching, API caching (`NFR-002` < 1 s cached read) |
| **Accessibility** | 8 `aria-label`, 3 `role` | Focus traps, `aria-live` toasts, keyboard nav, contrast audit (`NFR-009`) — *"don't rely on colour alone"* |
| **Observability** | none | Structured logs; *"must not expose passwords, API secrets, or unnecessary personal information"* (`NFR-010`) |
| **Testing** | 0 in `0proto`; 30 in `apps/api` | Unit (scoring), integration (API), E2E (journey), determinism test (`apps/api` already has the pattern) |
| **Deployment** | open the file | Docker Compose (approved **D5**); hosting deferred to Phase 9 |
| **i18n** | English only | Khmer is "Could" — deferred (**D4**) |

### Technical debt / decisions

| Item | Recommendation |
|---|---|
| 29 inline `onclick` | Move to delegated listeners → enables a strict CSP |
| 37 `innerHTML` | Keep `htmlEscape`, but prefer `textContent` where markup isn't needed |
| Two overlapping wizards | Merge into the 5-step Profile Wizard; make Criteria a thin editor |
| No routing | Adopt the nine approved routes; use History API |
| `execCommand("copy")` | Deprecated — use `navigator.clipboard` |
| Single 238 KB file | Split into modules **only** if Track A continues; otherwise discard |
| Native `confirm()` | Reuse the app's modal component |

---

## 12. Development Roadmap

### P0 — Broken core journey (do first; ~1–2 days)

| # | Task | Why | Effort |
|---|---|---|---|
| P0-1 | Prefix 5 inline handlers with `UrbanScope.` (D1–D4) | Compare/Save/Copilot/Notes are dead | XS |
| P0-2 | Fix concept pill: use `mainMap`, add real filter field (D5) | Map empties | S |
| P0-3 | Remove duplicate `RAW_SITES` in `generateReport()` (D8) | Reports show wrong numbers | XS |
| P0-4 | Persist `savedIds`, `compareIds`, `savedNotes` | Data loss on refresh | S |
| P0-5 | Bind `#customBusinessType` (D6) / drop it | Dead control | XS |

**Gate:** all 9 views render; every visible control has a tested handler; no `pageerror` on a full journey walkthrough.

### P1 — Make it honest and coherent (~1 week)

| # | Task | Why |
|---|---|---|
| P1-1 | **Rewrite `evaluateSite()` → 25/25/20/15/15** ⚠️ *blocked on Q8* | Frozen decision (Q3). Requires sourcing Population + Accessibility (§6.3.1) and adding missing/estimated/synthetic status instead of `\|\| 85` |
| P1-2 | Implement missing-data policy — no `\|\| 85`; emit `missing`/`estimated`/`synthetic` | `FR-SCORE-005`, `FR-DATA-005` |
| P1-3 | Merge the two wizards | Confusing duplication |
| P1-4 | Add loading states (Overpass, map, lists) | `NFR-002` |
| P1-5 | Modal a11y — Escape, backdrop close, focus trap, `aria-live` | `NFR-009` |
| P1-6 | Persist or remove `userPlan`; remove dead UI (`#chartsSection`, `#businessesScreen`, "Forgot password?") | Honesty rule |
| P1-7 | Routing with History API + deep links | Shareable, back button |

**Gate:** no dead controls (guide §15 AC-8); every synthetic value visibly labelled.

### P2 — Real system (~3–6 weeks)

| # | Task | Depends on |
|---|---|---|
| P2-1 | Decide Track A vs B (**Q1**) | owner |
| P2-2 | Backend-authoritative scoring: `POST /locations/{id}/analyze` | P1-1 |
| P2-3 | Wire `business_profiles`, `research_projects`, `saved_locations` to Postgres/PostGIS | P2-1 |
| P2-4 | `POST /discovery/search` + area/radius selection | P2-3 |
| P2-5 | Auth: register/login/logout + ownership enforcement | Q2 |
| P2-6 | `AdvisorProvider` — rule-based engine, LLM slot, **Demo Mode label** | P2-2 |
| P2-7 | Provenance: `GET /data/sources`, `GET /data/health`, freshness | P2-3 |
| P2-8 | WorldPop integration for population factor | P1-1 |

**Gate:** *"with network egress blocked, the advisor still answers correctly using persisted evidence; test suite proves no fabricated numbers."*

### P3 — Production (Phase 9)

CI/CD · hosting (deferred **D5**) · rate limiting · observability · score sensitivity/validation · i18n decision · PDF export decision.

---

## Recommended Architecture (target state)

```
┌────────────────────────────────────────────────────────┐
│  Web (React/Vite) — 9 approved routes                 │
│  Dashboard · Find Locations · Location Results ·       │
│  Location Details · Compare · AI Advisor ·             │
│  Saved Research · Research History · Settings          │
│  · displays scores, never computes them               │
└───────────────┬────────────────────────────────────────┘
                │  REST /api/v1  (API_SPECIFICATION.md)
┌───────────────▼────────────────────────────────────────┐
│  API (FastAPI)                                         │
│  scoring service (deterministic, versioned)            │
│  discovery service · comparison service                │
│  AdvisorProvider: [rule-based demo] → [LLM slot]       │
│  auth (phase-dependent) · ownership enforcement        │
└───────┬──────────────────────────┬────────────────────┘
        │                          │
┌───────▼──────────┐   ┌───────────▼────────────────────┐
│ PostgreSQL+PostGIS│   │ Data layer                     │
│ users, profiles,  │   │ Overpass (live) → cache →      │
│ projects, saved,  │   │ bundled snapshot → synthetic   │
│ comparisons,      │   │ WorldPop (separately versioned)│
│ scoring_configs,  │   │ provenance: live/cached/       │
│ candidate_analyses│   │ bundled/synthetic              │
│ ai_conversations  │   │ OSM tiles (no key)             │
└──────────────────┘   └────────────────────────────────┘
```

**Non-negotiables carried from the docs:** backend-authoritative scoring · deterministic (same input → same output, byte-identical) · frozen weights unless owner approves · AI never fabricates a number · synthetic always labelled · no success-probability claims · no keys in the client.

---

## Risks & Technical Decisions

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | **`0proto` vs `apps/` fork** — effort spent on the wrong artifact | High | High | **Q1** — decide before any P2 work |
| R2 | Scoring divergence ships to users | High | High | **Q3** — owner approves one model |
| R3 | Broken controls shown in a live demo | High | High | P0-1 |
| R4 | Report contradicts UI (credibility) | Medium | High | P0-3 |
| R5 | OSM/Overpass rate limits or outage | Medium | Medium | already has fallback; add caching + `data/health` |
| R6 | ODbL share-alike obligations missed | Medium | High | licence review before redistribution |
| R7 | Synthetic data mistaken for real listings | Medium | High | persistent labelling; `BR-001` copy |
| R8 | AI produces an unsupported claim | Low | **Critical** | keep rule-based first; add test asserting no success-probability strings |
| R9 | Scope creep into billing/roles/mobile | Medium | Medium | PRD §5.4 is explicit; any addition needs approval |
| R10 | Performance targets unreconciled (PRD NFR-002 vs D8) | Medium | Low | agree one set at Phase 9 |

### Technical decisions already made (do not reopen without asking)

- **D1** no-key OSM-compatible raster tiles — no vector tiles, no MapTiler/Mapbox key.
- **D3** rule-based Advisor behind `AdvisorProvider`, no API key, no external service for the prototype.
- **D4** exactly nine pages, **no auth screens**, English only, Business Profile as a step inside Find Locations.
- **D5** local Docker Compose; hosting deferred to Phase 9.
- **Frozen weights** 25/25/20/15/15 — *"Changing weights requires explicit owner approval."*

---

## Questions Requiring Your Decisions

> **Resolved 2026-11-20:** Q1 → harden `0proto` · Q2 → auth-ready schema only, defer login · Q3 → adopt frozen 25/25/20/15/15 · Q4 → Plans/Roles/Google stay in `0proto`, never ship.
> The remaining questions below still block work.

| # | Question | Why it matters | Options |
|---|---|---|---|
| **Q8** ⚠️ | **How do we source Population (25%) and Accessibility (15%)?** Neither exists in `RAW_SITES`. Together they are **40% of the frozen weight set**, so Q3 cannot be implemented without this. | Adopting the frozen model without them means shipping a score that claims to be the approved model but silently computes something else — the exact failure `FR-SCORE-005` forbids. See §6.3.1. | **(a)** Hand-author the two fields in `RAW_SITES`, labelled synthetic (recommended) · **(b)** Derive district-level proxies from `districts[]` · **(c)** Wire WorldPop now (adds network + CC BY 4.0 licence handling) · **(d)** Ship renormalised over 3 factors with Low confidence |
| **Q9** ⚠️ | **Should budget still influence the score?** The frozen set has no budget factor, so Lease Budget Fit (currently 28%, the dominant factor) drops out of scoring entirely. | Materially changes what the demo shows a founder. Budget would remain only as a filter, a KPI and an Analytics band. | **(a)** Budget is a filter/KPI only, not a score factor (spec-literal) · **(b)** Add budget as a 6th factor — but this breaks the frozen set and needs owner approval |
| **Q5** | **Is report export in scope?** Guide §2 puts it out of prototype scope; PRD marks it "Could"; `PROJECT_BRIEF §14.2` calls it supporting. | Determines whether we fix D8 (duplicate dataset) or delete the report feature outright. | **(a)** Fix and keep · **(b)** Remove for now · **(c)** Defer to Phase 9 |
| **Q6** | **Is WorldPop integration next?** It is "Essential" in `DATA_STRATEGY` but not wired; population is 25% of the frozen model. | Coupled to Q8(c). Only relevant if you reject hand-authoring. | **(a)** Wire it next · **(b)** Use bundled snapshot first · **(c)** Defer |
| **Q7** | **Target performance set:** PRD NFR-002 (nav < 2 s, analysis < 10 s) vs D8 (discovery ≤ 2 s warm, spatial query ≤ 500 ms, interactive < 2.5 s). | Both are labelled provisional; neither is reconciled. | **(a)** PRD NFR-002 · **(b)** D8 · **(c)** Agree a single set at Phase 9 |
| **Q10** | **Is `apps/` now out of scope entirely?** Q1 says harden `0proto`, but `apps/` holds a passing API and the nine approved pages. | Determines whether it stays frozen as reference, gets maintained in parallel, or is formally abandoned for this phase. | **(a)** Freeze `apps/`, do not touch · **(b)** Maintain both in parallel · **(c)** Formally de-scope `apps/` this phase |

---

## Appendix A — Verification Method

All findings were reproduced in Chromium via Playwright at 1344/1100/900/760 px:

```
markup balance     304 div / 304 div · 9 section / 9 section · 1 main / 1 main
JS syntax          node --check  → OK
render harness     26 / 26 PASS
flow harness       28 / 28 PASS
smoke test         9 views × 2 viewports = 18/18 PASS, 0 JS errors
inline handlers    4 root identifiers undefined → 14 elements, 4 confirmed ReferenceErrors
concept pill       markers 8 → 8 → 0 (all wiped)
userPlan           written 'pro' → reload → state.plan 'free'
customBusinessType attributes = type,id,class,placeholder (no binding)
```

**Note on history:** the header rendering defect reported earlier in this session was traced to a stray `</div>` at `:1921` that closed `.form-grid` early and re-parented three views out of `.main-content`. It was fixed and is present in commit `3c89ab9` (verified: 304/304 balanced). The reference image `image.png` has since been deleted from the working tree.

## Appendix B — Document Conflicts to Surface

Per `PROJECT_BRIEF §19` / `AGENTS.md`, conflicts are surfaced rather than silently resolved:

1. **Page set** — approved nine (`SYSTEM_ARCHITECTURE §4.2`) vs `USER_WORKFLOWS §2.1` nav (Dashboard/Business Profiles/Discover/My Research/AI Advisor) vs §20's 14 pages vs §22's 9-screen demo order.
2. **Auth** — PRD "Must/High" vs D4 "no authentication".
3. **Business Profile** — first-class page (PRD §10, `USER_WORKFLOWS §6`) vs step inside Find Locations (D4).
4. **Weights** — PRD FR-SCORE-001 "initial hypotheses" vs the 2026-11-18 freeze; Q-003 still listed open.
5. **AI provider** — `IMPLEMENTATION_PLAN §4` "LLM API" vs D3 "rule-based, no key".
6. **Deployment** — `DEPLOYMENT §20.1` Vercel/Render vs D5 local Docker Compose.
7. **Performance** — PRD NFR-002 vs D8 targets.
8. **Comparison count** — PRD "up to three" vs API "2–3".
9. **Report export** — in scope (`PROJECT_BRIEF §14.2`) vs out of prototype scope (guide §2).
10. **Document status** — headers still say "Draft / Pending Review" while `PROJECT_BRIEF §20` claims approval.
11. **`0proto/`** — referenced by no document; implements plans, roles, Google auth, its own nine-view IA and a different scoring model.
12. **Root `README.md`** — a one-line stub (`Hi!`) despite `AGENTS.md` requiring it be read first.
