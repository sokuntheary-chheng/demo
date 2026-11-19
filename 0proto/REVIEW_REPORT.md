# HTML Prototype Code Review: UrbanScope Phnom Penh Location Intelligence

**File Reviewed:** `D:\demo\0proto\index.html`  
**Date:** November 19, 2026  
**Reviewer:** Senior Full-Stack Engineer, Senior UI/UX Designer, Software Architect

---

## Overall Assessment

| Metric | Rating |
|--------|--------|
| **Overall Quality Rating** | 7/10 |
| **Prototype Readiness** | 75% ready for hackathon demo |
| **Strongest Aspects** | Visual design consistency, interactive Leaflet map, clear workflow bar, well-structured scoring engine, responsive breakpoints |
| **Biggest Weaknesses** | XSS vulnerabilities via unescaped innerHTML, global namespace pollution, excessive re-renders, missing HTML escaping, inconsistent interaction patterns (inline onclick vs addEventListener) |

**Pros:**
- Professional visual design with cohesive color typography system
- Leaflet interactive map provides the "wow" factor for a hackathon
- Scoring engine is mathematically coherent and updates responsively
- 6-view navigation creates a complete user journey
- Responsive breakpoints cover desktop → tablet → mobile
- Good use of CSS custom properties for theming
- AI copilot with contextual responses adds polish

**Cons:**
- Security: XSS risk from unescaped data in innerHTML
- Architecture: 7 functions attached to `window` object; onclick mixed with addEventListener
- Performance: `renderAll()` re-renders everything on every interaction; Leaflet markers recreated from scratch each time
- Maintainability: Hardcoded dataset in JS, no separation of concerns between data and UI
- Accessibility: Some interactive elements lack proper aria labels; color-scheme: light only

---

## B. Critical Issues

| # | Issue | Severity | Location | Description |
|---|-------|----------|----------|-------------|
| C1 | **XSS Vulnerability — innerHTML with unescaped data** | **HIGH** | Lines 2116-2191 (renderExplore, renderAll), multiple places | Site names, addresses, and other data inserted via template literals into `innerHTML` without HTML escaping. If any site name contained `<script>` tags, they would execute. The `savedNotes` are only quote-escaped but not HTML-escaped. |
| C2 | **Global namespace pollution** | **HIGH** | Lines 2410-2463 | 7 functions attached to `window`: `selectSite`, `selectAndExplore`, `toggleSave`, `toggleCompare`, `updateSiteNote`, `askCopilotAboutSite`, `sendUserMessage`. Risk of conflicts with other scripts. |
| C3 | **No HTML escaping for dynamic content** | **HIGH** | Lines 2307, 2319, etc. | `state.savedNotes[s.id]` inserted via `.replace(/"/g, """)` only. Missing full HTML entity escaping (`&`, `<`, `>`, `"`). |
| C4 | **Excessive re-renders — renderAll() on every interaction** | **MEDIUM** | Line 2490-2498 | `renderAll()` is called on every click, slider move, filter change. Re-renders all 6 views + map markers unnecessarily. Leaflet marker creation is expensive. |
| C5 | **Leaflet markers recreated from scratch on every render** | **MEDIUM** | Line 1919-1971 | `renderMapMarkers()` calls `clearLayers()` and recreates all markers every time `renderAll()` fires. For 8 sites this is fine, but the pattern is wasteful. |
| C6 | **Mixed event handling patterns** | **LOW-MEDIUM** | Throughout | Inline `onclick` attributes in HTML (12 occurrences) mixed with `addEventListener` in JS. Inconsistent pattern; inline handlers also carry XSS risk if they embed data. |
| C7 | **Missing dark mode support** | **LOW** | Line 20, `color-scheme: light` | Only light color scheme defined. Hackathon demo environments often have variable lighting; dark mode would improve versatility. |

---

## C. Improvement Recommendations

### ESSENTIAL — Must fix before hackathon demo

| # | Recommendation | Effort | Impact |
|---|----------------|--------|--------|
| E1 | **Fix XSS vulnerabilities — HTML-escape all dynamic content** | 1-2 hours | Critical security fix. Create a `htmlEscape()` utility and apply to all innerHTML insertions. Specifically: `renderExplore` result cards (lines 2075-2106), `renderAll` site detail panel (lines 2116-2191), `renderSaved` grid (line 2307-2309), chip/badge constructions. |
| E2 | **Remove window global functions — encapsulate in an object/namespace** | 2-3 hours | High code quality improvement. Wrap all `window.selectX` functions in an `UrbanScope = {}` namespace or IIFE. Update HTML references from `window.toggleCompare('id', event)` to `UrbanScope.toggleCompare('id', event)`. |
| E3 | **Implement HTML escaping utility and apply to all dynamic insertions** | 2 hours | Prevents XSS. Add `function htmlEscape(str) { return str.replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">").replace(/"/g, """); }` and use everywhere innerHTML is used with user/data-driven content. |
| E4 | **Debounce filter/search inputs to reduce re-renders** | 1 hour | High impact for performance. Wrap `document.getElementById("globalSearchInput").addEventListener("input", ...)` and filter select change listeners in a debounce (250ms) so rapid typing doesn't trigger constant re-renders. |

### USEFUL — Significant improvements to quality

| # | Recommendation | Effort | Impact |
|---|----------------|--------|--------|
| U1 | **Memoize scoring results — cache getScoredSites() output** | 1 hour | Medium performance gain. The scoring engine recomputes all 8 sites on every profile change. Cache the result in state or use a simple memoization pattern that invalidates only when profile changes. |
| U2 | **Virtualize/optimize result list rendering** | 1 hour | Medium. The explore result list has max-height 540px with overflow-y:auto. For 8 sites this is fine, but the re-render of the entire list on every filter change could be optimized to only update changed items. |
| U3 | **Refactor renderAll() to smart-render only changed views** | 2-3 hours | High. Instead of re-rendering everything, track which view/components changed and update only those. E.g., if only the filter changed, only re-render the result list, not the compare dock or KPI stats. |
| U4 | ** debounce slider input events** | 30 min | Low. The range slider `input` events fire continuously. Use a timeout debounce or change event instead for the wizard sliders. |
| U5 | **Add dark mode support with color-scheme meta and CSS overrides** | 2 hours | Medium-high. Add `color-scheme: light dark;` to `:root`, extend CSS variables with dark-mode variants (e.g., `--ink: #f5f6f2; --canvas: #1d2925;`), and add `@media (prefers-color-scheme: dark)` overrides. Improves demo robustness. |
| U6 | **Fix compare dock chip close buttons to actually remove from compare** | 1 hour | The `toggleCompare` function works, but the close `×` buttons inside `dock-chip` use `onclick="toggleCompare('${id}', event)"` — verify the event.stopPropagation() correctly prevents the dock from closing and that the chip removal UI updates cleanly. |
| U7 | **Add aria-labels to interactive elements missing them** | 30 min | Medium accessibility improvement. Key targets: Leaflet map markers, filter selects, slider ranges, workflow bar buttons, comparison table action buttons. |

### ADVANCED — Optional refinements

| # | Recommendation | Effort | Impact |
|---|----------------|--------|--------|
| A1 | **Implement virtual scrolling for result lists** | 3-4 hours | Low. Only relevant if scaling beyond ~20 sites. Use IntersectionObserver or a simple virtual list pattern. |
| A2 | **Replace Leaflet marker recreation with marker.update() / setOpacity()** | 2-3 hours | Medium. Instead of `clearLayers()` + recreate, update existing marker styles based on score changes. |
| A3 | **Move CSS to external stylesheet + modularize JS** | 3-5 hours | Medium-high. Breaking the monolithic HTML into CSS/JS modules improves maintainability and cache browsing. |
| A4 | **Add unit tests for scoring engine** | 2-3 hours | Low-Medium. The `evaluateSite()` function has clear input/output; tests would prevent regression if weights change. |
| A5 | **Implement proper form validation for budget/slider ranges** | 1 hour | Low. Currently sliders have min/max/step but no client-side validation beyond what the HTML input provides. |
| A6 | **Add loading states for async operations** | 1 hour | Low. Currently all operations are synchronous; adding skeleton loaders would improve perceived performance. |

---

## D. Technical Findings

### 1. XSS Vulnerability Details

**Problem:** Multiple locations use `innerHTML` with template literals containing data from `RAW_SITES`, `state.profile`, `state.savedIds`, etc. without escaping.

**Affected Locations:**

| Line(s) | Code Pattern | Risk |
|---------|-------------|------|
| 2085 | `<span class="pill ${s.withinBudget ? "green" : "amber"}">${s.withinBudget ? "In Budget" : "Over Budget"}</span>` | Site data — safe currently since values are controlled, but pattern is risky |
| 2116-2191 | `document.getElementById("siteDetailPanel").innerHTML = \`...${selected.name}...${selected.address}...\`` | **HIGH** — selected site name and address directly interpolated |
| 2307 | `<input type="text" ... value="${(state.savedNotes[s.id] || "").replace(/"/g, """)}"` | **HIGH** — only quote-esaped, missing &, <, > escaping |
| 2366 | `state.chatHistory.push({ role: "user", text: trimmed });` | Chat text — safer since it goes through `.replace()` in render, but still not escaped in `m.text` |
| 2676-2678 | `const brief = [...].join("\n");` + `ta.value = brief;` | Safe — plain text in textarea, not HTML-inserted |
| Various pill/badge constructions (lines 403-407) | Hardcoded CSS classes with controlled values — low risk |

**Solution:** Create `htmlEscape()` utility and apply everywhere innerHTML is used with dynamic data.

### 2. Global Namespace Pollution

**Problem:** 7 functions attached to `window` object:
- `window.selectSite = function(id) { ... }` (line 2410)
- `window.selectAndExplore = function(id) { ... }` (line 2417)
- `window.toggleSave = function(id, e) { ... }` (line 2424)
- `window.toggleCompare = function(id, e) { ... }` (line 2437)
- `window.updateSiteNote = function(id, val) { ... }` (line 2453)
- `window.askCopilotAboutSite = function(id) { ... }` (line 2458)
- `window.sendUserMessage = function(text) { ... }` (line 2465)

**Also:** `window.addEventListener("DOMContentLoaded", ...)` (line 2502)

**Solution:** Wrap in a namespace:

```javascript
const UrbanScope = {
  selectSite(id) { ... },
  selectAndExplore(id) { ... },
  toggleSave(id, e) { ... },
  toggleCompare(id, e) { ... },
  updateSiteNote(id, val) { ... },
  askCopilotAboutSite(id) { ... },
  sendUserMessage(text) { ... },
  // init and other methods...
};
```

Then update HTML references:
- `onclick="UrbanScope.toggleCompare('${id}', event)"` instead of `onclick="toggleCompare('${id}', event)"`
- Update event listeners from `window.addEventListener` to `UrbanScope.init()`

### 3. Rendering Performance

**Current Pattern:** `renderAll()` → `renderOverview()` + `renderExplore()` + `renderCompare()` + `renderSaved()` + `renderChat()` + `renderMapMarkers()`

**Issues:**
- All 6 views re-render on every interaction, even unrelated ones
- `renderMapMarkers()` clears and recreates all Leaflet markers every time
- `getScoredSites()` recomputes scores from RAW_SITES array every call
- No batched updates — each interaction triggers 6+ reflows

**Optimization Opportunities:**
1. Track current view and only re-render the active view + dependent components
2. Cache `getScoredSites()` result in state, recompute only when `state.profile` changes
3. In `renderMapMarkers()`, only update marker styles/colors instead of removing and recreating
4. Use document fragments for DOM updates instead of innerHTML when possible

### 4. Inline vs addEventListener Pattern

**Mixed Patterns Found:**

- **Inline onclick in HTML:** 12 instances (result cards, dock chips, save/compare buttons, chat buttons, wizard buttons)
- **addEventListener in JS:** Navigation, filters, sliders, map interactions, form controls

**Examples of inline onclick:**
```html
<!-- Result card click -->
<div class="result-card" onclick="selectAndExplore('${s.id}')">
<!-- Dock chip close -->
<button onclick="toggleCompare('${id}', event)" title="Remove">×</button>
<!-- Save button -->
<button onclick="toggleSave('${s.id}', event)" title="Bookmark site">...</button>
<!-- Compare button -->
<button onclick="toggleCompare('${s.id}', event)" title="Compare site">...</button>
<!-- Ask AI -->
<button onclick="askCopilotAboutSite('${selected.id}')">Ask AI Copilot →</button>
<!-- In compare table -->
<button onclick="selectAndExplore('${s.id}')">Inspect</button>
<button onclick="toggleCompare('${s.id}', event)">Remove</button>
<!-- Wizard buttons -->
<button onclick="...">Next Step →</button>
<button onclick="...">Use Sample Café Profile</button>
```

**Recommendation:** Choose one pattern and stick with it. `addEventListener` is preferable for maintainability and separation of concerns. If keeping inline onclick, ensure all data embedded is HTML-escaped.

### 5. Map Marker Recreation Anti-Pattern

**Current code** (lines 1919-1971):
```javascript
function renderMapMarkers(scoredSites) {
  if (!mainMap || !miniMap) return;
  mainMarkersLayer.clearLayers();  // Removes ALL markers
  miniMarkersLayer.clearLayers();
  scoredSites.forEach(site => { /* creates new marker */ });
}
```

**Issue:** On every `renderAll()`, all 8+ markers are removed and recreated. Leaflet's `clearLayers()` + re-add pattern is valid but wasteful when only colors/labels change slightly.

**Better approach:** Track markers by ID, update only changed properties (class, tooltip text), and add/remove only new/deleted markers.

### 6. Scoring Engine — Verification

The `evaluateSite()` function computes a weighted total with these weights:
- wBudget = 0.28 (fixed)
- wTraffic = 0.175 to 0.315 (depends on trafficWeight 1-5)
- wComp = 0.11 to 0.23 (depends on lowCompWeight 1-5)
- wDemo = 0.24 (fixed)
- wPark = 0.12 (fixed)
- Total = always 1.0 (0.28 + [0.175-0.315] + [0.11-0.23] + 0.24 + 0.12 = 1.0 to 1.065)

**Notable:** The totalWeight can exceed 1.0 (max 1.065), which means the weighted average is slightly normalized down by `Math.min(99, Math.max(35, rawScore))`. This is fine.

**Edge case:** When `site.rent > p.maxBudget`, budgetFit can drop to 25. When `site.rent <= p.maxBudget`, budgetFit ranges 82-100. This creates a steep penalty for over-budget sites, which is good UX.

---

## E. UI/UX Recommendations

### Visual Hierarchy & Information Architecture

1. **Active context pill is strong** — clearly communicates current business profile and allows editing. Consider making the pill slightly larger or with a more distinctive cursor to signal interactivity.

2. **Workflow bar provides excellent progression tracking** — the 4-step bar with done/current/future states is clear and reinforces the user journey. Consider adding subtle animation when steps transition.

3. **KPI stats grid is effective** — 4 cards with icons provide quick scanning. The "Within Budget" note is particularly useful for decision-making.

4. **Hero card below KPIs is well-designed** — combines headline, description, and CTA buttons in a compact layout. The gradient background on the image side adds visual interest without distraction.

5 **Compare table is solid** — data-table with clear metrics side-by-side. Consider adding a summary row at the bottom with "Best overall" highlighting.

### Typography & Readability

1. **Base font size 14px with line-height 1.55** is comfortable for extended reading. Good choice.

2. **Manrope 800 weight for headers, DM Sans for body** — the two-font system is cohesive. Manrope's geometric style matches the modern product aesthetic.

3. **Color contrast is generally good** — green text on white background meets WCAG AA. The muted color `#66736c` for secondary text has sufficient contrast. Check: `#c98724` (amber) on `#fbf3e4` (amber-soft) — may need verification at small sizes.

4. **Font size hierarchy works**: h1 26px → h2 16px → h3 14px → body 14px. Consider adding a `h4` style for sub-section headers within cards.

### Color Consistency & Contrast

1. **Primary green `#245c49`** is consistently used throughout — strongest brand signal. The green color family (--green, --green-dark, --green-soft) creates a cohesive palette.

2. **Amber warnings `#c98724`** and **red `#c25949`** provide clear visual distinction for cautions and over-budget status.

3. **Blue `#467396`** used sparingly but effectively for secondary actions.

4. **Background hierarchy:** `--canvas: #f5f6f2` (very light gray-green) → `--paper: #ffffff` (cards) → `--ink: #1d2925` (text). Good depth.

5. ****Recommendation:** Add a `prefers-contrast-media` media query or high-contrast mode styles as a bonus.

### Spacing, Alignment & Layout Consistency

1. **8px/4px grid foundation** is visible throughout — padding, gaps, and margins follow consistent multiples.

2. **Sidebar 262px width** on desktop is compact yet functional. The 230px breakpoint at 1120px width is appropriate for tablets.

3. **Content max-width 1460px** centered with margin: 0 auto — good for line length control on large screens.

4. **Grid systems** (dashboard-grid at 1.35fr / 0.9fr, explore-grid, detail-grid, saved-grid) adapt well across breakpoints.

5. **The `mini-row` in overview has hover effect** with `padding-left: 6px` — creates subtle motion without being distracting.

**Minor issues:**
- The `.compare-dock` has `transform: translateY(120%)` hidden state and `translateY(0)` when visible — the animation duration is 0.25s ease but there's no `transform-origin` set; it will pivot from the element's natural center which may look slightly off on some screen widths.
- The `.us-marker.selected` has `transform: scale(1.24)` which enlarges the marker significantly. On mobile this could cause overflow or layout shift.

### Navigation & User Experience

1. **Workflow bar + sidebar nav dual navigation** — users can navigate either via the top workflow bar or the left sidebar. Consistent active states between both.

2. **Active-context-pill inline "Edit Criteria"** — excellent UX pattern. Clicking the pill opens the wizard, which is contextual and doesn't lose the current state.

3. **Compare dock at bottom** — sticky footer showing comparison queue. The "Open Matrix →" button navigates to compare view. Good touch.

4. **Breadcrumb-like context** — the topbar shows the active business profile everywhere, which is crucial for a multi-criteria decision tool.

5. **Search across views** — the global search input filters by name/district/address and navigates to explore view if already there. Very useful.

**UX improvements:**
- Add subtle focus states beyond the default `focus-visible` outline (though the current outline is already good).
- Consider adding keyboard shortcuts power-user hints (e.g., `?` to open help/coach marks).
- The "Reset Sample Data" button — confirm action or make less prominent to avoid accidental clicks during demo.

### Dashboard Information Density

1. **Overview view packs a lot of info well** — KPI stats, hero card, top 4 sites, district benchmarks, and mini map all visible without scrolling on a 1440px width.

2. **Explore view splits effectively** — left column (filters + result list) + right column (map) at 1.12fr / 0.88 ratio. The map takes slightly less width which is appropriate since the list is the primary decision tool.

3. **Detail panel (selected site)** — the score panel with ring visualization + factor breakdown + analysis cards is comprehensive without being overwhelming.

4. **Compare table** — 11 metric rows × up to 3 columns is dense but readable. The "best-cell" highlighting guides the eye.

5. **Saved shortlist** — grid of 3 cards with notes input. Good for organizing user's selected sites.

**Optimization:** On mobile (540px breakpoint), the dashboard-bottom splits into 1 column each, which is appropriate. The explore result list becomes a single column with full-width cards.

### Responsive Behavior

| Breakpoint | Changes | Assessment |
|------------|---------|------------|
| **> 1120px** | Full layout, 262px sidebar, 4-column stats grid, 3-column saved grid | ✅ Optimal desktop experience |
| **820-1120px** | Sidebar sticky/floating, 2-column stats, 2-column saved grid, hero-card single column | ✅ Good tablet experience |
| **540-820px** | Sidebar drawer, 2-column stats → 1 column, saved grid → 2 columns, hero-image min-height 160px, top-search hidden | ✅ Good phone experience |
| **< 540px** | Single column everywhere, analysis-cards 1 column, factor-row adjusted widths | ✅ Acceptable but tight; some text may be small |

**Mobile concerns:**
- The mini-Leaflet map at 270px height may be very short on small phones. Consider `min-height: 200px` or `height: 40vh`.
- The `us-marker.selected` scale(1.24) may cause the marker to overflow its container on narrow screens.
- The workflow bar steps may wrap unpredictably; test at 320px minimum width.

### Loading, Empty, Error & Success States

| State | Assessment |
|-------|------------|
| **Loading** | Not explicitly handled — `renderAll()` renders immediately with initial data. Consider adding a loading spinner for the initial render if data fetching is async (currently all data is inline). |
| **Empty** | Well-handled: explore result list shows "No Phnom Penh sites match your current filter" message; saved grid shows "Your shortlist is currently empty" with CTA. |
| **Error** | No error states — since all data is local, this is acceptable. If API were added, would need error boundaries. |
| **Success** | Toast notifications for save/compare/reset actions. Good feedback. The "Score updated" toast after wizard completion is a nice touch. |
| **Success (map)** | Markers appear immediately on initMaps(); no loading state needed for static data. |

### Overall Visual Consistency & Professional Appearance

**Strengths:**
- Color palette is cohesive and intentional, not random.
- Consistent border-radius (10px-14px throughout), box-shadow usage.
- Uniform button styles across the prototype (`.btn` base style, `.btn-primary`, `.btn-soft`, `.btn-sm` variations).
- Iconography is consistent — all SVGs use the same stroke-width 2, round line-cap, and color inheritance.
- Spacing rhythm is consistent (padding/gap values follow the 4px/8px grid).

**Areas for polish:**
- **Focus styles:** The `focus-visible` outline is `3px solid rgba(36, 92, 73, 0.32)` with `2px` offset — this is the green accent color, which is a nice branded touch but may not satisfy all WCAG contrast requirements for 3:1 minimum. Verify contrast.
- **Image fallback:** The hero card uses an Unsplash image with a solid background color `#cfd8ce` as fallback. This is a good pattern.
- **SVG icons:** All use `fill="none" stroke="currentColor"` pattern which inherits the current text color. This is efficient but ensures all icons are the same stroke width (2.2-2.3) for visual consistency.

---

## F. Prioritized Action Plan

### Phase 1 — Critical (Fix before hackathon demo)

| # | Task | Estimated Time | Description |
|---|------|----------------|-------------|
| 1 | **HTML-escape all dynamic innerHTML content** | 2 hours | Create `htmlEscape()` utility and apply to: result cards, site detail panel, saved notes inputs, pill/badge constructions. Prevents XSS if demo environment or data changes. |
| 2 | **Encapsulate window globals into UrbanScope namespace** | 2-3 hours | Wrap all `window.selectX` functions in `const UrbanScope = { ... }`. Update all inline `onclick` handlers and JS references. Reduces collision risk and improves code organization. |
| 3 | **Implement debounce on search/filter inputs** | 1 hour | Add 250ms debounce to `globalSearchInput`, `districtFilter`, `budgetFilter`, `sortFilter` change events. Prevents unnecessary re-renders during rapid typing/slider adjustment. |
| 4 | **Verify and fix compare dock chip removal** | 30 min | Ensure the `×` close buttons on compare dock chips properly remove sites from `state.compareIds` and re-render the compare dock correctly. |

### Phase 2 — High Impact (Improve quality & polish)

| # | Task | Estimated Time | Description |
|---|------|----------------|-------------|
| 5 | **Memoize scoring engine output** | 1 hour | Cache `getScoredSites()` result in state, recompute only when `state.profile.concept`, `maxBudget`, `trafficWeight`, `lowCompWeight`, or `parkingNeed` changes. |
| 6 | **Refactor renderAll() to smart-view rendering** | 2-3 hours | Track which view is active and only re-render the active view + immediately dependent components (e.g., if view = "explore", re-render explore result list + map markers + top context, but not compare dock or saved grid). |
| 7 | **Add dark mode support** | 2 hours | Add `color-scheme: light dark;` to `:root`, extend CSS variables with dark mode contrasts, test all views in dark mode. Improves demo robustness for different room lighting. |
| 8 | **Add aria-labels to key interactive elements** | 30 min | Add `aria-label` attributes to: filter selects, slider ranges, workflow bar buttons, comparison table action buttons, map markers tooltips. Improves accessibility score. |

### Phase 3 — Polish & Advanced (Optional refinements)

| # | Task | Estimated Time | Description |
|---|------|----------------|-------------|
| 9 | **Replace Leaflet marker recreation with selective updates** | 2-3 hours | Track existing markers by site ID, update only `className` (for top-match/selected styling) and tooltip text instead of `clearLayers()` + recreate. |
| 10 | **Move CSS to external stylesheet, modularize JS** | 3-5 hours | Split the monolithic HTML into `index.html` (structure), `styles.css` (all `<style>` content), `main.js` (all `<script>` content). Improves cacheability and developer experience. |
| 11 | **Add unit tests for evaluateSite() scoring function** | 2-3 hours | Create test cases for: budget at limit, budget well under, traffic score normalization, competition headroom, parking need adjustments, demographic fit lookup. |
| 12 | **Implement virtual list for result rows (scale)** | 3-4 hours | If prototype grows beyond 8 sites, add a simple virtual scrolling pattern using IntersectionObserver to only render visible items. |

### Quick Wins (Can do in < 30 min each)

- [ ] Verify focus-visible contrast meets WCAG AA (3:1 minimum for non-text graphics)
- [ ] Test all 6 views on browser resize from 320px to 1440px
- [ ] Confirm toast notifications dismiss after 2.6s and don't overlap
- [ ] Check that ESC key closes open sidebar/modal
- [ ] Verify keyboard navigation: Tab through all interactive elements, Enter/Space activate buttons
- [ ] Ensure `resize` event on window doesn't break layout (add `overflow-x: hidden` to body if needed)

---

## Summary

The UrbanScope prototype is a **strong foundation** for a hackathon demonstration. The core value proposition is clear, the interactive Leaflet map provides immediate visual impact, and the scoring engine demonstrates thoughtful design. The visual design is professional and cohesive throughout.

**The most important fixes before the demo are:**
1. **HTML escaping** — critical for security and robustness
2. **Namespace encapsulation** — prevents global conflicts and organizes code
3. **Debounced inputs** — improves performance and user experience

**With these three essential fixes applied, the prototype would be approximately 85% ready** for a live hackathon presentation. The remaining improvements are refinements that can be applied iteratively.

The prototype's strongest assets — the interactive map, the workflow bar, the KPI overview, and the AI copilot with contextual responses — should be tested thoroughly during the demo. These features demonstrate the product's unique value and differentiate it from basic location-finder mockups.

**Final recommendation:** Apply the Phase 1 essential fixes at least 1 day before the hackathon, do a full browser test on the demo machine, and have a fallback static screenshot ready in case of any CDN or runtime issues.