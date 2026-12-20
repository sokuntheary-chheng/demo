# Where2Open: Project Playbook

**Team: Where2OPEN** · Institute of Technology of Cambodia (ITC)

**Open Data × AI Venture Hackathon 1.0** · Theme: Smart City & Urban Services · Demo Day: 26 December 2026

*Find the right place. Make smarter decisions.*

> **Document preparation note:** This version preserves the updated project narrative and marks information that must be supplied or verified by the team. Bracketed owner-input notes are not intended to appear in the final organiser-facing copy.

---

## Introduction

### The team

| Member | Role | Contribution |
|---|---|---|
| HY Leanggech | [OWNER INPUT REQUIRED: actual role] | [OWNER INPUT REQUIRED: actual contribution] |
| CHHENG Sokuntheary | Full-stack developer, project owner | Frontend and backend features, REST APIs and database, site suitability analysis, geospatial data integration, testing and debugging, deployment. Built most of the implementation with AI coding assistance. |
| LIM Sopharoth | [OWNER INPUT REQUIRED: actual role] | [OWNER INPUT REQUIRED: actual contribution] |
| CHIM Sreynith | [OWNER INPUT REQUIRED: actual role] | [OWNER INPUT REQUIRED: actual contribution] |

Team name: Where2OPEN

### The project

Where2Open (formerly UrbanScope) is an open-data location intelligence tool that helps small business owners in Phnom Penh compare candidate sites. The user chooses a business type and places candidate sites on a map. Where2Open returns a 0-100 suitability score for each site, a five-factor breakdown, the data sources used, and warnings about missing or weak data. A rule-based analyst then explains the result in plain language, using only numbers the scoring engine has already calculated. The initial business types are cafés (coffee shops), marts and restaurants.

**Tagline:** Find the right place. Make smarter decisions.

**Scope.** Where2Open measures location suitability from open data. It does not predict revenue, profit, foot traffic or business survival, because the project has no rent, sales, transaction or outcome data.

---

## 1. Problem Identification

### 1.1 The real-world problem and opportunity

Choosing a location is one of the most important decisions for a new small business, and first-time owners usually make it by intuition, advice from friends, and walking around. The facts they would want are spread over different places: how many people live nearby, whether their customers are nearby, how many competitors there are, how easy the access is, and which facilities are close. They check Google Maps, visit sites, and ask people they know. These methods give useful local knowledge, but they do not give a consistent way to compare several candidate sites against the same criteria.

**Opportunity.** Open datasets (OpenStreetMap, WorldPop population estimates, administrative boundaries) already contain most of this information. Joining them into one comparable assessment is mainly a software and data-integration problem.

**Problem statement.** Small business owners lack an accessible and transparent way to compare candidate business locations using geographic and demographic information, so location choice depends on intuition and fragmented research.

### 1.2 Root causes and target users

**Root causes**
1. **Fragmented information.** Population, places, roads and boundaries sit in separate sources and formats, and owners must collect and interpret them alone.
2. **Limited access to location intelligence.** Advanced site-selection tools are designed for large businesses and other markets.
3. **Time-consuming evaluation.** Visiting and comparing several sites takes days.
4. **No standard comparison.** Owners judge sites by different criteria, so comparisons are hard to defend.

**Target users**

| Segment | Need |
|---|---|
| First-time entrepreneurs | Guidance when choosing a first location |
| Existing SME owners | Evaluate sites before opening another branch |
| Small business operators | Affordable, accessible location analysis |
| Business advisers | Evidence to support their advice |
| Banks and microfinance institutions | Possible future use for location-related assessment (not yet validated) |

The primary market is SME owners in Phnom Penh, starting with coffee shops, restaurants and marts.

### 1.3 Validating the problem with evidence and data

**Technical validation.** We tested whether open data could support location suitability analysis in Phnom Penh. We integrated OpenStreetMap places, roads and water bodies, WorldPop population estimates, and administrative boundaries. We then examined how existing cafés are distributed in relation to population, facilities and road accessibility (see the back-test in Section 4.2).

**Customer validation status.** We have not conducted formal interviews with business owners or potential customers. Therefore, customer needs, demand, product-market fit and willingness to pay remain unvalidated assumptions. Our initial understanding of the problem is based on desk research and analysis of available open datasets.

[OWNER INPUT REQUIRED: If any interviews are completed before submission, replace the paragraph above with the real number, who was interviewed, and one or two consented quotes. If none, keep "0 interviews conducted".]

To prepare for future validation, we developed an interview script consisting of eight questions, designed for approximately 15-minute interviews in Khmer or English, together with an interview log template. These materials will support future discussions with SME owners and aspiring entrepreneurs in Phnom Penh, particularly those interested in opening coffee shops.

**Limitations of the evidence.** Our current analysis demonstrates that open geographic and demographic data can be used to compare candidate business locations. However, the distribution of existing cafés does not establish that a high-scoring location will lead to business success. Further validation requires interviews with potential customers, pilot testing with business owners, and real-world business outcome data, such as business openings and closures.

---

## 2. Solution Development

### 2.1 Brainstorming and researching potential solutions

| Option | Advantage | Limitation |
|---|---|---|
| Interactive map with layers | Allows users to explore geographic information and compare locations visually. | Users must interpret multiple layers themselves to determine suitability. |
| Hotspot heat map | Quickly highlights areas with high concentrations of activity or points of interest. | Shows where activity is concentrated but does not explain suitability for a specific business type. |
| **Multi-factor suitability score with explanation (chosen)** | Combines multiple location factors into a comparable score, with a breakdown explaining each factor's contribution. | Depends on data quality, appropriate factor weights, and a transparent scoring methodology. |

**Why we chose it.** We chose a multi-factor suitability score displayed on an interactive map, with editable weights and explanations, because it helps business owners compare potential locations and understand why one site ranks higher than another. It also allows them to adjust factor weights based on their business priorities.

### 2.2 Existing solutions and market gaps

| Existing solution | What it does | Limitation for our users |
|---|---|---|
| Google Maps | Provides business locations, reviews, and navigation. | Primarily supports finding and navigating to places rather than comparing potential business sites using a configurable suitability model. |
| OpenStreetMap | Provides open map data, including roads, places, and other map features. | Provides the underlying geographic data but requires additional processing and analysis to assess business location suitability. |
| Commercial site-selection platforms | Provide advanced location analytics, site evaluation, and market insights. | May be designed primarily for franchise and multi-location businesses, making their solutions less aligned with the needs and resources of individual small-business owners. |
| Site visits and local advice | Provide firsthand knowledge of neighbourhood conditions and local demand. | Can be time-consuming and difficult to compare consistently across multiple locations. |

**Market gap.** Where2Open aims to address the gap between general-purpose mapping tools and advanced commercial site-selection platforms by providing an explainable, open-data-based location suitability tool focused on Phnom Penh SMEs, with a Khmer-language interface.

This is our intended market positioning, not a claim that no competing or similar solutions exist. A named competitor comparison is provided in Section 3.2.

### 2.3 The proposed solution, value proposition and key features

**Unique value proposition.** Compare potential business locations using transparent, explainable suitability scores built on traceable open data, with adjustable criteria that reflect different business priorities.

**Five-factor model (`where2open-5f-v1`).** Where2Open initially focuses on three business categories: cafés, marts, and restaurants.

| Factor | Measures | Weight |
|---|---|---|
| Population | Estimated residents inside the radius (WorldPop grid) | 25% |
| Target customers | Proximity to relevant universities, schools, and offices, using distance-weighted measurements | 25% |
| Competition | Density of nearby businesses in the same category | 20% |
| Accessibility | Road access and connectivity | 15% |
| Facilities | Relevant nearby amenities | 15% |
| **Total** | | **100%** |

Each factor is scaled to a score from 0 to 100. The overall suitability score is calculated as a weighted sum of the available factor scores.

When a factor has insufficient data, it is excluded from the calculation and the remaining weights are re-normalised to total 100%. Missing factors are identified in the result rather than automatically receiving a score of zero.

The factor weights and relevance may differ between cafés, marts, and restaurants. The coffee-shop configuration is the reference preset; other business-type configurations should be labelled according to their actual calibration and validation status.

**Key features**

*Core location-analysis features*
- Interactive map with ranked candidate locations.
- Overall suitability score and per-factor breakdown.
- Editable factor weights for what-if analysis, with candidate rankings updated accordingly.
- Site comparison, including comparison across different search radii.
- Existing-location evaluation, with alternative locations nearby.

*Data and decision support*
- Business-type selection for cafés, marts, and restaurants, with business-specific factor configurations.
- AI analyst that explains calculated results and factor contributions using stored analysis data. It does not independently generate scores or predict business-performance figures.
- Data-source information, including source, licence, and retrieval date where available.
- Data limitations and missing-data explanations.

*Platform features*
- User accounts and subscription plans.
- Admin console for managing business types and platform settings.
- Reports and exports (PDF, CSV, and share links), according to implementation status.
- English and Khmer interface.

**Conceptual features.** Screens such as the lender view are labelled "Concept" and illustrate possible future applications. They are not claims about currently available functionality.

### 2.4 The initial prototype and solution workflow

Where2Open evolved from an initial location-analysis prototype into a deployed MVP. The development focused on turning geographic data and multi-factor suitability scoring into a practical workflow that helps business owners explore, compare, and evaluate potential business locations.

**Current solution workflow**
1. **Select a business type:** Choose a coffee shop, mart, or restaurant.
2. **Configure an analysis:** Enter the target location, search radius, and available analysis preferences.
3. **Run location analysis:** The system processes available geographic indicators using the selected suitability-scoring configuration.
4. **Explore results:** Review ranked candidate locations on an interactive map, including overall scores and five-factor breakdowns.
5. **Compare locations:** Adjust factor weights, compare candidate sites, inspect site details, and save favourites.
6. **Evaluate and decide:** Evaluate an existing business location, explore alternatives, and use the rule-based AI advisor to understand the analysis results.
7. **Export results:** Generate PDF and CSV reports or share analysis results through share links.

[OWNER INPUT REQUIRED — VISUALS: Insert (1) a screenshot of the original prototype, (2) screenshots of the current MVP (sign-in card, dashboard, new-analysis wizard, analysis workspace, site details, compare, report preview), and (3) a simple workflow diagram. Add short captions and make sure the screenshots contain no real personal data.]

**Current MVP status**

The following status reflects the project's development notes and local testing. The application is deployed, with automatic deployment enabled.

*Implemented and tested locally*
- Demo-account sign-in and user accounts with session management.
- User dashboard.
- Analysis wizard with autosaved drafts.
- Analysis execution with queue and progress tracking.
- Ranked candidate map, five-factor breakdown, and adjustable what-if weights.
- Individual site details.
- Site comparison and existing-location evaluation.
- Favorite locations.
- PDF and CSV reports, and share links.
- Rule-based AI advisor.
- Administrative boundary support, including sangkat-level searches.

*Partially implemented or awaiting further validation*
- **Business types:** The initial product focus covers coffee shops, marts, and restaurants. The coffee-shop preset is the calibrated reference model; mart and restaurant configurations require further calibration and validation. Other business types are candidates for future expansion.
- **Registration:** Public sign-up is currently closed while email delivery is disabled.
- **Privacy and terms:** The privacy notice and terms of service remain draft documents pending approval.
- **Billing:** Subscription plans support manual administrator approval; online payment processing is not implemented. A static payment screen on the Subscription page is labelled "Not implemented" and processes nothing.

*Planned future development*
- Interviews with business owners and aspiring entrepreneurs, followed by pilot testing.
- Calibration of scoring weights using business outcome data.
- Further validation and refinement of coffee-shop, mart, and restaurant configurations.
- Support for additional business types beyond the initial three categories.
- Travel-time-based accessibility analysis.
- Integration of additional partner data sources.
- Real email delivery and account verification.
- Online payment processing.
- Expansion to other Cambodian cities and districts.
- Conceptual applications, including lender and market-gap views, clearly labelled as "Concept".

**Current development position.** Where2Open has progressed beyond a basic prototype into a deployed MVP with an integrated location-analysis workflow. Its current capabilities demonstrate how open geographic data can support structured comparisons of potential business locations.

However, technical implementation and local testing do not establish commercial validation or prove that higher-scoring locations will achieve better business outcomes. Customer interviews, pilot testing, and outcome-based calibration remain important next steps.

---

## 3. Business Model Development

### 3.1 Target customers and market size

**Primary target customers:** Small and medium-sized business owners and aspiring entrepreneurs in Phnom Penh who are planning to open, relocate, or evaluate a business location.

Where2Open initially focuses on three business categories:
- **Cafés:** Entrepreneurs and café owners evaluating locations based on population, target customers, nearby competitors, accessibility, and relevant facilities.
- **Marts:** Small retail business owners looking for locations with suitable residential coverage, accessibility, and nearby demand.
- **Restaurants:** Restaurant owners and entrepreneurs comparing potential locations based on surrounding customers, competition, accessibility, and relevant amenities.

**Potential future customer segments:** Banks and microfinance institutions, real-estate platforms, business incubators, restaurant and retail chains, public institutions, and NGOs. These are potential partners or customer segments that have not yet been validated as paying customers.

**Market size.** The following figures are preliminary market-size proxies based on establishment counts from the Cambodia Economic Census 2022. They represent the broader business landscape, not the number of confirmed potential buyers or projected revenue.

| Level | Definition | Value |
|---|---|---|
| TAM | Total business establishments across Cambodia | 753,670 |
| SAM | Business establishments in Phnom Penh | 149,888 |
| SOM | Initial customer acquisition target within the first 12–24 months | 50–100 customers |

Source: Cambodia Economic Census 2022, National Institute of Statistics (NIS). [OWNER INPUT REQUIRED — MARKET-SIZE SOURCE: Verify both establishment counts against the exact NIS table, and add the table number, page and a working URL. If the source does not support a figure, correct or remove it.]

**Market-size limitations.** Not every establishment is a suitable customer for Where2Open. The actual addressable market should be narrowed to relevant cafés, marts, and restaurants that have a need for location-analysis services and the willingness and ability to pay.

The SOM figure represents an initial business target, not an existing customer count or validated forecast. A more defensible revenue-based TAM, SAM, and SOM calculation will require verified category-specific establishment counts, customer research, and validated pricing assumptions.

### 3.2 Market and competitor analysis

Where2Open operates in a market where business owners can already use general mapping tools, property platforms, and commercial location-analysis services. These solutions address different parts of the location-selection process, but they provide useful alternatives and benchmarks for evaluating Where2Open's positioning.

| Competitor | Type | Key features | Pricing | Coverage |
|---|---|---|---|---|
| Google Maps | Indirect alternative | Place discovery, business information, ratings, reviews, and directions | Free for general users; advertising and commercial services are separately monetized | Global |
| Realestate.com.kh | Indirect alternative | Property listings, property search, and real-estate information | Free browsing; commercial fees are not publicly confirmed | Cambodia |
| IPS Cambodia | Indirect alternative | Commercial property services, property listings, and real-estate advisory services | Not publicly confirmed | Cambodia |
| SiteZeus | International specialist benchmark | AI-assisted site scoring, demographic analysis, competition analysis, and territory planning | Custom pricing; public rates not confirmed | International; Cambodia not verified |

**Competitive positioning.** Existing alternatives help users discover businesses, explore properties, navigate locations, or access specialist site-selection services. Where2Open aims to bring several location-evaluation factors together in one transparent suitability assessment designed around SMEs in Phnom Penh.

Its initial focus is on cafés, marts, and restaurants, using population, target customers, competition, accessibility, and facilities to help users compare potential locations and understand the factors behind each score.

*Research note:* This comparison is based on publicly available information reviewed in December 2026. Pricing and geographic coverage that could not be confirmed are explicitly identified as unverified rather than estimated. The comparison describes product positioning and does not claim that competing platforms lack similar capabilities.

### 3.3 Value proposition and competitive advantage

Where2Open differentiates itself through five main value propositions:
- **Transparent decision-making.** Users can inspect the suitability factors, scoring weights, data sources, and warnings behind each result. Recommendations are supported by visible evidence rather than unexplained scores.
- **Open-data-driven and adaptable.** Where2Open uses accessible geographic and demographic datasets to reduce reliance on costly proprietary data. New business types can be introduced through configurable scoring presets, although each preset requires appropriate data mapping, calibration, and validation.
- **Locally focused.** Designed for Phnom Penh's administrative areas, including khans and sangkats, with location analysis tailored to the local business environment.
- **Explainable AI assistance.** The rule-based analyst interprets computed results, highlights relevant factors, and explains trade-offs. It does not independently generate or fabricate suitability scores.
- **Honest about limitations.** The platform communicates data gaps, coverage constraints, assumptions, and back-testing limitations so users can interpret results responsibly.

### 3.4 Revenue streams and operational costs

**Proposed revenue (not yet validated; no payments are processed in the MVP)**

| Plan | Approach | For |
|---|---|---|
| Free | Limited analysis usage and basic features | Individual entrepreneurs exploring potential business locations |
| Business | Fixed monthly or yearly subscription, with higher usage quotas and reporting features | Active SME owners planning to open, relocate, or evaluate business locations |
| Enterprise | Custom quotation based on usage, integration, and support requirements | Organisations requiring higher-volume analysis or tailored solutions |

Business subscription pricing and usage quotas are still to be finalized. A yearly subscription may include a discount compared with monthly billing.

**Potential future revenue opportunities:** Partnerships with banks, microfinance institutions, real-estate platforms, and business-support organisations, as well as grants for public-interest applications. These are prospective opportunities, not confirmed revenue sources.

**Operating costs**

| Cost category | Current arrangement / cost information |
|---|---|
| Database hosting | Neon PostgreSQL with PostGIS. Actual monthly cost: [OWNER INPUT REQUIRED] |
| API hosting | Render. Actual monthly cost: [OWNER INPUT REQUIRED] |
| Web hosting | Vercel. Actual monthly cost: [OWNER INPUT REQUIRED] |
| Domain and networking | Domain registration and any applicable networking or related service fees: [OWNER INPUT REQUIRED] |
| Data acquisition and refresh | Primarily open-data sources; costs include team time for collection, cleaning, processing, and updates |
| AI service | None with the default rule-based advisor; optional LLM cost only if enabled |
| Development and maintenance | Team time for development, bug fixes, testing, and infrastructure maintenance |
| Customer support and operations | Team time for user assistance, account administration, and operational tasks |
| Other services | Email delivery, backups, monitoring, and other third-party services, if enabled: [OWNER INPUT REQUIRED] |

### 3.5 Business Model Canvas and sustainability strategy

| Business Model Canvas block | Where2Open |
|---|---|
| Customer segments | Primary: SME owners and aspiring entrepreneurs in Phnom Penh, initially targeting cafés, marts, and restaurants. Potential future segments: banks, MFIs, property-listing platforms, business chains, and public organisations. |
| Value propositions | Transparent, explainable location-suitability assessments using open geographic data, allowing users to compare potential sites and understand the factors behind each score. |
| Channels | Current: web application. Potential: business communities, entrepreneurship programmes, incubators, and partner referrals. |
| Customer relationships | Self-service analysis, reports, and account-based access. Future possibilities include tailored advisory support and organizational assistance. |
| Revenue streams | Proposed Free, Business, and Enterprise subscription plans; potential future grants and institutional partnerships. |
| Key resources | Open geographic and demographic datasets, spatial database, scoring engine, software platform, and technical expertise. |
| Key activities | Data collection and refresh, ETL and data quality management, spatial analysis, platform development and maintenance, scoring configuration, and model calibration. |
| Key partners | Potential partners include Open Development Cambodia, the National Institute of Statistics (NIS), the OpenStreetMap community, Khmer Enterprise, banks, and MFIs. No formal partnerships are confirmed. |
| Cost structure | Database and application hosting, domain and third-party services, data processing and maintenance, software development, and customer support. |

**Sustainability strategy.** Where2Open uses open datasets to reduce dependence on costly proprietary data. Its modular scoring engine allows additional business types to be introduced through configurable presets rather than requiring a complete platform redesign. However, each new preset still requires appropriate data mapping, calibration, and validation.

Long-term sustainability depends on maintaining reliable datasets, improving the scoring methodology, and developing a viable revenue model. A key future priority is collecting real-world business outcome data, such as whether businesses opened, remained operational, relocated, or closed. With appropriate consent and data-sharing arrangements, pilot programmes involving business owners, advisers, or institutional partners could provide evidence to refine scoring weights and assess whether higher-scoring locations correspond to better business outcomes.

---

## 4. Open Data & Data Processing

### 4.1 Open data sources and datasets

| Dataset | Source | Purpose | Type |
|---|---|---|---|
| Places and points of interest (cafés, marts, restaurants, schools, universities, offices, and other relevant facilities) | OpenStreetMap | Identify competitors, potential customer destinations, and complementary facilities | Vector |
| Road network | OpenStreetMap | Assess road connectivity and accessibility around candidate locations | Vector |
| Water bodies | OpenStreetMap | Identify geographic constraints and exclude unsuitable candidate areas | Vector |
| Population distribution (approximately 100 m grid) | WorldPop | Estimate the residential population surrounding potential business locations | Raster |
| Administrative boundaries (14 khans and 105 sangkats) | Official or OpenStreetMap boundary data; NCDD administrative-area names | Support administrative-area search, filtering, and result labelling | Vector |

**Data licensing and provenance.** OpenStreetMap data is licensed under the Open Database License (ODbL), which requires appropriate attribution and compliance with its applicable share-alike conditions. Where2Open credits OpenStreetMap as a data source.

[OWNER INPUT REQUIRED — DATA PROVENANCE: Record the exact WorldPop dataset release/version, licence, download URL, and retrieval date. Identify the actual administrative-boundary provider and dataset/version, licence, source URL, and retrieval date. Verify the attribution and redistribution requirements for every dataset.]

**Data classification and traceability.** Where2Open separates information into three data classes:
- **Open data:** Geographic, demographic, and administrative datasets obtained from external sources.
- **User-entered data:** Information supplied by users when configuring an analysis or evaluating an existing business location.
- **Calculated data:** Derived indicators, factor scores, weighted suitability scores, and ranked results generated by the analysis engine.

Stored data records retain relevant provenance metadata, including source, licence, and retrieval date, to support traceability and responsible interpretation of results.

### 4.2 Data quality, reliability and relevance

**Known limits.** Where2Open relies on external geographic and demographic datasets. Their coverage, accuracy, and update frequency affect the reliability of the analysis.
- **OpenStreetMap completeness:** Data completeness varies across Phnom Penh. Central khans may have more comprehensively mapped places and facilities than outer areas. Missing businesses or facilities can lead to underestimated competitor and facility counts. Therefore, a low mapped count should not automatically be interpreted as low competition.
- **Modelled population estimates:** WorldPop provides modelled population estimates rather than live population counts. Actual population distribution may differ from the estimates.
- **Category consistency and freshness:** Place categories may be inconsistently tagged, incorrectly classified, duplicated, or outdated, affecting business and facility analysis.
- **Geographic coverage:** Differences in data availability across administrative areas may affect comparisons between locations.

**Preliminary back-test (10 December 2026).** A preliminary spatial back-test examined whether existing cafés mapped in OpenStreetMap were concentrated in high-scoring areas. The analysis used 642 mapped cafés and a grid of 250 m cells.

| Measure | Result |
|---|---|
| Existing cafés located in the top 30% of cells by full suitability score | 95.6% |
| Existing cafés located in the top 30% by population score alone | 91.5% |
| Random baseline | 30% |
| Dense core only: existing cafés in the top 30% by full suitability score | 86.6% |
| Dense core only: existing cafés in the top 30% by facilities score alone | 88.7% |

[OWNER INPUT REQUIRED — BACK-TEST: Recheck all counts, percentages, grid definition, ranking method, baseline and date against the original analysis report (`research/backtest-2026-12-10.md`). Do not submit unverified figures.]

**Interpretation.** The results indicate that existing cafés are concentrated in areas ranked highly by the full suitability score. The 95.6% result exceeds the 30% random baseline and the 91.5% population-only result.

However, population alone performs relatively close to the full model, with a difference of 4.1 percentage points. Within the dense core, the facilities-only result also exceeds the full-score result. These findings do not establish that combining five factors consistently produces better rankings than using individual factors.

**What the back-test does not establish**
- It does not demonstrate that higher-scoring locations generate greater sales or profitability.
- It does not predict business survival, failure, or future demand.
- It does not establish that the current scoring weights are optimal.
- It does not independently validate the model because existing café locations and some input data originate from OpenStreetMap.
- It does not establish that the scoring approach generalises to marts, restaurants, or other business categories.

The scoring weights remain heuristic configurations. Further calibration requires reliable business outcome data and additional validation.

### 4.3 Processing, cleaning and integrating datasets (ETL)

Where2Open uses a batch Python ETL pipeline to prepare external datasets before loading them into PostgreSQL with PostGIS. This separates data preparation from the application's runtime operations.

**ETL process**
1. **Extract:** Obtain OpenStreetMap extracts, WorldPop population raster data, and administrative boundary datasets.
2. **Transform:** Clean and normalise geographic records, map relevant OpenStreetMap categories, process population raster data, prepare road and water layers, and perform spatial validation.
3. **Load:** Insert the processed records and spatial data into PostgreSQL with PostGIS, retaining relevant provenance information. Prisma migrations manage the database schema separately from the data-loading pipeline.

**Candidate filtering.** Where2Open applies geographic constraints to remove unsuitable candidate grid cells before location scoring. These include water-body exclusions and a road-distance rule.

Approximately 40% of candidate cells are excluded because no major road is located within 300 metres. This threshold is a modelling constraint used by the current implementation. It should not be interpreted as proof that excluded locations are unsuitable for every business.

**Loaded data.** As of 18 December 2026, the hosted database contained 9,351 reference-place records. This represents the recorded dataset at that point in time, rather than a count of unique businesses or currently operating establishments.

**Data processing flow**

```
Open data sources (OpenStreetMap, WorldPop, administrative boundaries)
        |
        v
Python ETL pipeline: extract -> clean and transform -> load (inserts rows only)
        |
        v
PostgreSQL + PostGIS (schema managed by Prisma migrations)
        |
        v
Spatial queries (ST_DWithin on geography)
        |
        v
Shared five-factor scoring engine
        |
        v
Where2Open application (ranked results, breakdown, AI explanation)
```

[OWNER INPUT REQUIRED — ETL EVIDENCE: Add a short evidence note or appendix for the ETL run and the database record-count check, or remove the reference to supporting evidence.]

### 4.4 Preparing and integrating data into the app and AI

Where2Open integrates prepared geographic data into its application through a spatial database, a shared scoring engine, and an AI-assisted analysis layer.

- **Spatial database:** PostgreSQL with PostGIS supports geographic queries. GiST indexes are applied to geometry columns, while distance queries use `ST_DWithin` with geography casts where metre-based distance calculations are required. This prevents geographic coordinate degrees from being incorrectly treated as metres.
- **Scoring engine:** A shared, pure TypeScript package implements the suitability-scoring logic in both the browser and API. The browser supports immediate what-if previews when users adjust scoring weights, while the API remains authoritative for saved analysis results.
- **AI analyst:** The default advisor is rule-based. It interprets fields from stored analyses, including overall scores, factor values, missing factors, warnings, and data sources. It explains computed results rather than independently generating suitability scores or geographic measurements. An optional LLM integration is controlled through a feature flag, with user-written text treated as untrusted input in the prompt design.

### 4.5 Data privacy, quality and responsible use

Where2Open applies data governance, security, and transparency practices to support responsible use of location-analysis results.

- **Open-data licensing and attribution:** External datasets are used according to their applicable licence and attribution requirements. Modelled estimates, such as population estimates, are identified as estimates rather than live measurements.
- **Demo and synthetic data:** Demonstration or synthetic records are clearly labelled and are not presented as actual city-level observations.
- **Result limitations:** Relevant data limitations, missing factors, and warnings are presented alongside analysis results to help users interpret recommendations responsibly.
- **Account security and data management:** User accounts use cookie-based sessions, with passwords hashed using scrypt. Users can access the implemented data export and deletion functions. Application secrets are stored in environment variables rather than source control.
- **Demo account isolation:** Shared demo accounts follow a cleanup process between visitors to reduce exposure of one visitor's activity to another.
- **Privacy notice and terms of use:** The privacy notice and terms of use are currently drafts pending final approval and publication.

---

## 5. MVP Development & Vibe Coding

### 5.1 Application structure and technology stack

Where2Open is developed as a pnpm monorepo that separates the frontend, backend, shared packages, and data-processing responsibilities. This structure supports code reuse, independent application development, and consistent data contracts between components.

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js, TypeScript, Leaflet, next-intl | User interface, interactive maps, and internationalization |
| Backend | NestJS, TypeScript | REST API, business logic, authentication, and analysis management |
| Data access | Prisma (tables, migrations); raw PostGIS SQL for spatial queries | Database access, schema migrations, and spatial queries |
| Database | PostgreSQL 16 with PostGIS 3.4 | Relational storage and geographic data operations |
| Data pipeline | Python (OpenStreetMap, WorldPop raster) | Extraction and processing of OpenStreetMap, WorldPop, and administrative-boundary data |
| Shared code | `packages/scoring`, `packages/contracts` (zod schemas) | Shared scoring logic, validation schemas and data contracts |
| Testing | Unit and integration tests, Playwright, axe | Functional, integration, browser, and accessibility testing |
| Package management | pnpm workspaces | Monorepo dependency and package management |

**Repository structure**

```
where2open/
├── apps/
│   ├── web/          Next.js frontend
│   └── api/          NestJS API, Prisma schema and migrations
├── packages/
│   ├── scoring/      Pure TypeScript scoring engine (browser and API)
│   └── contracts/    Shared zod schemas and types
├── data/
│   └── pipeline/     Python ingestion (OpenStreetMap, WorldPop)
├── scripts/          Browser test and load-test scripts
└── docs/             Project documentation
```

**Application architecture**

Request flow:

```
User -> Next.js web app -> NestJS API -> Repository classes (Prisma + raw PostGIS SQL) -> PostgreSQL with PostGIS
```

The shared `packages/scoring` package is used in two places:
- **Browser:** Runs the scoring engine for instant what-if previews when users adjust scoring weights.
- **API:** Runs the same scoring engine to produce authoritative saved analysis results.

Data ingestion flow:

```
Open data sources -> Python pipeline (inserts rows only) -> PostgreSQL/PostGIS
```

Prisma migrations manage and create the database schema. The Python pipeline does not create or modify the schema.

At request time, the API retrieves data through spatial queries, calculates suitability scores using `packages/scoring`, and returns results with provenance metadata, including source, licence, and retrieval date. The web application displays these results to users.

**Deployment**

| Component | Hosting service |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Neon PostgreSQL with PostGIS |

The frontend communicates with the deployed API, which connects to the hosted database.

Frontend and API deployments are triggered from the connected Git branch through their respective Vercel and Render dashboard configurations.

**Database migration process.** The API container runs `prisma migrate deploy` when it starts, so pending migrations are applied to the hosted database on each API deploy. Before deploying a new API version, the project owner can check `prisma migrate status` and apply migrations manually using the direct (non-pooled) Neon database URL.

### 5.2 Development environment and tools

Development was carried out primarily on Windows using WSL2 with Ubuntu as the Linux development environment and Visual Studio Code as the main editor.

| Category | Tools and technologies |
|---|---|
| Operating system and environment | Windows, WSL2, Ubuntu |
| Code editor | Visual Studio Code |
| Runtime and package management | Node.js 24, pnpm |
| Local infrastructure | Docker, PostgreSQL with PostGIS |
| Version control | Git and GitHub |
| Continuous integration | GitHub Actions |
| Database hosting | Neon |
| API hosting | Render |
| Frontend hosting | Vercel |

The local Docker environment supports development and testing against PostgreSQL with PostGIS. The deployed application uses Neon for the database, Render for the backend API, and Vercel for the frontend.

### 5.3 AI coding assistants and prompt engineering

Claude Code was used as the primary AI coding assistant throughout development. It supported code exploration, frontend and backend implementation, test creation, debugging, code review, and documentation.

**Providing project context.** A root-level `AGENTS.md` file provides the coding assistant with essential project context, including the technology stack, architecture rules, testing commands, and data-handling requirements.

Key rules include:
- **Test-first scoring:** Scoring logic must be supported by tests.
- **Missing-factor handling:** A missing factor is excluded from the calculation rather than treated as a zero score.
- **Demo-data labelling:** Synthetic or demonstration data must always be clearly identified.
- **AI accuracy:** The AI advisor must not invent numerical results or geographic measurements.

Project notes are also maintained to preserve development context across sessions. They include the current project state, decision log, and task queue with acceptance criteria. These records help ensure that subsequent coding sessions can continue from established decisions rather than relying on incomplete conversational context.

**Prompt engineering practices.** Effective prompts generally include five elements:
1. **Context:** Relevant project architecture, existing code, and technical constraints.
2. **Objective:** A clearly defined task or problem.
3. **Constraints:** Requirements and implementation rules that must be respected.
4. **Acceptance criteria:** Observable conditions that determine whether the task is complete.
5. **Verification:** Specific tests, checks, or commands to run after implementation.

**Practical prompt examples**

[OWNER INPUT REQUIRED — REAL AI PROMPT EXAMPLES: Add two prompts actually used (remove secrets and personal data): one that produced a useful result, and one that produced a poor result. For each, include the relevant output or problem and how the prompt or code review was improved. Do not invent examples.]

**Lessons learned.** AI-generated code should be treated as a proposed implementation, not automatically accepted as correct. The development process reinforced several practices:
- Read and understand generated code before accepting it.
- Run tests and inspect actual results rather than relying solely on an AI-generated completion report.
- Review database migrations carefully before applying them to the hosted database.
- Manually inspect security-sensitive code, particularly authentication, authorization, input validation, and data access.
- Preserve project decisions and implementation context in documentation.

### 5.4 Frontend, backend and database

The MVP is composed of three main application layers.

**Frontend.** The Next.js application provides the user-facing interface and includes:
- Landing page and authentication screens.
- User dashboard.
- New-analysis wizard.
- Analysis workspace with ranked candidates, interactive map, adjustable scoring weights, and AI advisor.
- Location comparison and favorites.
- PDF and CSV reports, and share links.
- Notifications and account settings.
- Subscription management.
- Administrative console.

**Backend.** The NestJS API handles application logic, data access, and user operations. Its main capabilities include:
- Authentication and role-based access control.
- Subscription plans and usage limits.
- Analysis execution, including queue and worker processing.
- Geographic data retrieval and suitability scoring.
- Report generation and sharing.
- Rule-based AI advisor.
- Administrative operations.

**Database.** The application uses PostgreSQL with PostGIS for relational and spatial data storage. Its main data areas include:
- Users and authentication sessions.
- Analysis runs and calculated results.
- Reference places and geographic features.
- Population grid data.
- Road networks and water-body layers.
- Reports and sharing records.
- Subscription plans and usage information.

Prisma manages the database schema and migration history. The project has more than 18 Prisma migrations.

### 5.5 Integrating APIs, open data and AI

Where2Open connects its offline data pipeline, spatial database, backend API, and AI advisor to deliver location-analysis results.

**Open-data integration.** External geographic datasets are processed through the Python pipeline and loaded into PostgreSQL with PostGIS. The backend retrieves relevant records using spatial queries rather than requiring the frontend to process the original datasets.

**API and spatial analysis.** The NestJS API retrieves geographic information for candidate locations, calculates the required suitability factors, and passes the results through the shared scoring engine. The API returns the calculated results and associated provenance metadata, including data sources, licences, and retrieval dates.

A public search endpoint supports searches across mapped places and a bundled administrative-area list containing khan and sangkat names in Khmer and English.

**AI advisor integration.** The AI advisor uses stored analysis results to generate explanations. It can interpret overall scores, individual factor values, missing factors, and warnings, but the numerical calculations remain separate from the explanatory text.

This separation helps ensure that the advisor explains the results produced by the scoring engine instead of independently generating or changing suitability scores.

### 5.6 Testing, debugging and improving the application

Testing and debugging were integrated throughout development to improve the reliability, correctness, and usability of the Where2Open MVP.

**Verification results.** Verified on 18–19 December 2026, the project completed the following checks:
- TypeScript type checking for the frontend and backend.
- Linting with zero reported errors.
- 241 API unit tests.
- Web application unit tests.
- Database integration specifications.
- A 58-check browser test suite, including accessibility checks with axe and Content-Security-Policy (CSP) violation checks.

The suitability-scoring engine was ported from the initial prototype using a test-first approach. Existing prototype test vectors were used to verify scoring consistency, with calculated results matching the expected values within a tolerance of ±0.01.

**Bugs found and resolved**

| Area | Problem identified | Resolution |
|---|---|---|
| Spatial calculations | Distance queries needed to use metres rather than geographic degrees. | Used geography casts with `ST_DWithin` for metre-based distance calculations. |
| Map stability | Leaflet raised a `_leaflet_pos` error when the map was unmounted during an animation. | Stopped active map animations before unmounting the component. |
| Business-type selection | Restaurant appeared as the default business type because the list was sorted alphabetically. | Adjusted the ordering so calibrated business types appear first. |
| Deployment configuration | Vercel builds did not build shared packages first, the hosted API referenced a local database address, and CSP rules blocked some pages during browser testing. | Corrected the build configuration and database connection, then tested the deployed application in a real browser and resolved the identified CSP issues. |

**Continuous improvement.** These issues demonstrated the importance of testing beyond code compilation. Unit tests and integration specifications helped verify application logic and database behaviour, while browser testing exposed problems involving map interactions, user flows, accessibility, and deployment configuration.

The MVP is now deployed and close to its intended product state. Further improvements will focus on resolving remaining defects, validating the application with real users, and refining suitability configurations using more reliable business-outcome data.

### 5.7 Team collaboration and version control

Where2Open's source code is maintained in a GitHub repository. Git and GitHub are used for version control, collaboration, and maintaining the project's development history.

**Version control and CI**
- **Repository:** GitHub.
- **Main branch:** `main`.
- **Development branch:** `developer`.
- **Continuous integration:** GitHub Actions runs the configured quality checks, including linting, type checking, unit tests, and database specifications.
- **Project documentation:** Technical decisions, architecture decisions (ADRs), current development status, and task records are maintained in project notes.

**Team workflow**

[OWNER INPUT REQUIRED — TEAM WORKFLOW: Describe the actual division of work, who reviewed code, how changes were merged, and whether all members used the same workflow. Do not claim reviews or contributions that did not happen.]

### 5.8 Deploying and presenting the MVP

Where2Open is deployed using separate hosting services for its frontend, backend API, and database. This deployment architecture allows each application component to be hosted and managed independently.

**Deployment architecture**

| Component | Service | Purpose |
|---|---|---|
| Web application | Vercel | Hosts the Next.js frontend. |
| Backend API | Render | Runs the NestJS application and API services. |
| Database | Neon PostgreSQL with PostGIS | Hosts PostgreSQL with PostGIS for relational and spatial data. |

**MVP access and demonstration**
- Live application: [OWNER INPUT REQUIRED: public application URL and the date you tested it]
- Demo video: [OWNER INPUT REQUIRED: demo video link, with viewing permission for the organisers and judges]
- Shared demo accounts allow judges to access and explore the application without creating personal accounts. Each visitor receives a clean demo account, with previous visitor activity cleared between sessions.

---

## 6. Pitching & Presentation

### 6.1 Structuring the pitch (7 minutes; adjusted to the official limit)

| # | Part | Time |
|---|---|---|
| 1 | Problem: a founder's location story | 30 s |
| 2 | Evidence | 30 s |
| 3 | Solution and live demo | 3 min |
| 4 | How it works: open data, spatial analysis, scoring, AI | 45 s |
| 5 | Validation: back-test and its limits | 30 s |
| 6 | Business model and partners | 45 s |
| 7 | Team and roadmap | 45 s |

The pitch prioritises the problem, working product demonstration, and value proposition while reserving time to explain the underlying technology, validation, and business sustainability.

### 6.2 Presenting the problem, solution and unique value

The presentation begins with a business owner's challenge: selecting a suitable location often requires combining scattered information, visiting potential sites, and relying on personal judgement.

We then introduce Where2Open with the following value proposition:

> "Google Maps shows where things are. Where2Open helps you evaluate which candidate locations may better fit your business, and explains why using open geographic data."

Where2Open supports location-related decision-making through multi-factor suitability scores, transparent factor breakdowns, and location comparisons. It is a decision-support tool, not a guarantee of business success, profitability, or customer demand.

### 6.3 Demonstrating the MVP and explaining AI and open data

**Demo story.** The demonstration follows a café owner evaluating three potential locations in Phnom Penh.
1. Select the café business type.
2. Configure a search radius of 1 km.
3. Select three candidate locations on the map.
4. Run the location analysis.
5. Compare the suitability scores and five-factor breakdowns, including available data sources.
6. Ask the AI advisor to explain why one location scores higher than another.
7. Adjust the competition or accessibility weight to demonstrate how different priorities affect the results.
8. Open the generated report and inspect its data sources.

The café demonstration uses the calibrated reference configuration. Mart and restaurant configurations are part of the initial business-type focus and require further calibration and validation.

**Key message about AI.** The AI advisor explains numerical results already calculated by the scoring engine. It interprets stored scores, factor values, missing data, and warnings; it does not independently generate suitability scores, predict revenue, or guarantee business outcomes.

**Prepared questions and answers.** The team prepares explanations for the following technical and product questions:
- Why might an area with few mapped businesses receive a low suitability score?
- Why can users select a search radius of up to 10 km?
- Why do scores become more similar at larger search radii?
- Why does Where2Open use five factors when facilities alone performed comparably in parts of the back-test?
- What does the back-test demonstrate, and what does it not establish?
- How does the AI advisor avoid inventing numerical results?
- How are missing data and incomplete geographic coverage handled?

These answers should distinguish measured results, modelling assumptions, and known limitations.

### 6.4 Presenting the business model and market potential

The business model presentation focuses on SME owners and aspiring entrepreneurs in Phnom Penh, with initial coverage targeting cafés, marts, and restaurants.

The proposed revenue model consists of three plans:
- **Free:** Limited analysis usage for individuals exploring potential business locations.
- **Business:** A proposed fixed monthly or yearly subscription with higher usage limits and additional reporting capabilities.
- **Enterprise:** Custom pricing for organisations requiring higher-volume analysis, integration, or support.

The presentation also introduces the preliminary market-size estimates, clearly distinguishing broad market proxies from the actual addressable customer segment. Pricing and willingness to pay remain subject to market validation.

Banks, microfinance institutions, real-estate platforms, and business-support organisations are presented as potential future partners rather than confirmed partnerships. Future growth may include further calibration of the initial business-type configurations, additional business categories, and expansion to other Cambodian cities and districts.

---

## 7. Challenges & Lessons Learned

### 7.1 Major technical and non-technical challenges

Developing Where2Open involved challenges related to geographic data quality, spatial computation, model reliability, deployment, and business validation.

**Technical challenges**
1. **Uneven open-data coverage.** OpenStreetMap coverage varies across geographic areas, which can result in incomplete competitor and facility counts. Where2Open addresses this limitation by displaying data warnings and excluding unavailable factors from scoring rather than treating missing data as zero.
2. **Modelled population data.** WorldPop provides population estimates rather than live population counts. These estimates are useful for geographic analysis but cannot represent real-time population distribution.
3. **Spatial accuracy and distance calculations.** Geographic coordinates are expressed in degrees, not metres. Accurate distance-based analysis therefore required appropriate geography calculations and spatial queries.
4. **Map lifecycle management.** Integrating Leaflet with the application lifecycle introduced stability issues when map components were unmounted during active animations.
5. **Deployment configuration.** Problems involving shared-package build order, database connection configuration, and Content-Security-Policy rules became apparent in the hosted environment and required additional deployment-level testing.
6. **Suitability-model validation.** Back-testing showed that individual factors could perform comparably to the combined suitability score in some comparisons. This challenged the assumption that combining more factors necessarily produces better results.

**Non-technical challenges**
1. **Limited development time.** The fixed hackathon schedule required prioritising essential product capabilities over less critical features.
2. **Limited customer validation.** Product development progressed faster than direct engagement with business owners. Consequently, customer demand, usability, and willingness to pay remain insufficiently validated.
3. **Business-model uncertainty.** Subscription pricing, operating costs, and customer acquisition assumptions still require evidence from potential customers and market research.
4. **Localisation quality.** Khmer interface text requires native-language review to ensure accurate terminology, natural wording, and usability for local users.

### 7.2 How we overcame obstacles and managed time

The team used several practices to manage technical complexity and maintain development progress within the hackathon timeline.
- **Documented decisions:** Maintained project notes, a decision log, and architecture decision records (ADRs) to preserve technical decisions and reduce repeated discussions.
- **Prioritised core functionality:** Focused development on the main user journey: selecting a business type, analysing locations, comparing results, understanding recommendations, and generating reports.
- **Structured AI-assisted development:** Used an AI coding assistant with documented architecture rules, task definitions, and acceptance criteria to guide implementation.
- **Applied automated testing:** Used unit tests, database integration specifications, and browser testing to identify regressions and verify application behaviour.
- **Focused on a working MVP:** Prioritised an integrated and deployed product over implementing every possible feature within the available time.

These practices helped the project progress from an initial prototype to a deployed MVP with a complete location-analysis workflow.

### 7.3 Key lessons, mistakes and areas for improvement

**Key lessons learned**
1. **Technical completion is not market validation.** A functioning product does not prove customer demand or willingness to pay. Customer interviews and pilot testing should begin alongside product development.
2. **More factors do not automatically produce better predictions.** Each scoring factor must contribute meaningful information, and its relevance should be evaluated through testing rather than assumed.
3. **Transparency is essential for decision-support tools.** Users need to understand the data sources, scoring methodology, assumptions, and limitations behind recommendations.
4. **AI-generated code requires engineering oversight.** Generated implementations must be reviewed, tested, and checked against the existing architecture and security requirements.
5. **Deployment must be tested early.** Local development does not fully reproduce hosted infrastructure, security policies, or production configuration.
6. **Business sustainability must be considered during development.** Hosting, data maintenance, customer support, and acquisition costs need to be understood alongside the proposed revenue model.

**Mistakes and areas for improvement.** The main weaknesses in the development process were prioritising implementation ahead of customer validation and discovering some deployment issues relatively late. These experiences highlighted the need to balance product development with market research, operational planning, and earlier production-environment testing.

Future improvements include:
- Conducting structured interviews with SME owners and aspiring entrepreneurs, followed by pilot testing.
- Evaluating willingness to pay and refining subscription pricing.
- Improving the completeness and freshness of geographic datasets.
- Calibrating scoring weights using reliable business-outcome data.
- Validating mart and restaurant configurations before treating them as fully calibrated presets.
- Introducing additional business types only after reviewing their data availability and factor mappings.
- Exploring travel-time-based accessibility analysis as an alternative to straight-line distance.
- Strengthening application monitoring, security testing, and operational reliability.

These improvements will help Where2Open progress from a technically functional MVP toward a more reliable, validated, and sustainable product.

---

## 8. Conclusion

Where2Open transforms open geographic and demographic data into transparent, explainable location assessments to help small businesses make more informed site-selection decisions in Phnom Penh. Its initial focus is on three business categories: cafés, marts, and restaurants.

Throughout the Open Data × AI Venture Hackathon 1.0, the project progressed from identifying a business-location problem to developing and deploying an MVP. The team researched and processed open datasets, developed a five-factor suitability-scoring methodology, integrated spatial analysis and an AI advisor, and built a complete workflow from business-type selection and location analysis to site comparison and shareable reports. The project also established a proposed business model and prepared a demonstration of its core capabilities.

However, Where2Open recognises the limitations of its current implementation. OpenStreetMap coverage is uneven, population data represents modelled estimates, and the back-test provides evidence about geographic patterns in mapped cafés rather than proof of business success. The suitability configurations also require further validation across the initial business categories. Customer interviews, pilot testing, and real business-outcome data are necessary to establish practical value and improve the scoring methodology.

Where2Open is designed to support better-informed decisions, not guarantee business success.

**Future development.** Future development will focus on improving the reliability, practical value, and sustainability of the platform:
1. **Customer validation:** Conduct interviews and pilot tests with business owners, advisers, and potential institutional users to evaluate usefulness, usability, and willingness to pay. Where possible, collect business-outcome data for future model evaluation.
2. **Scoring calibration:** Refine scoring weights using reliable evidence and validate the configurations for cafés, marts, and restaurants before introducing additional business categories.
3. **Data enhancement:** Improve geographic data coverage and freshness through additional open datasets, official administrative boundaries, updated population estimates, travel-time accessibility data, and potential partnerships for rental and property-listing information.
4. **Geographic expansion:** Extend location-analysis coverage to other Cambodian cities and districts.
5. **Institutional collaboration:** Explore potential partnerships with banks, microfinance institutions, incubators, and public-sector organisations.
6. **Business sustainability:** Refine the proposed subscription plans and explore enterprise services to support long-term platform operation and maintenance.

### Acknowledgements

We would like to express our appreciation to the organisers of the Open Data × AI Venture Hackathon 1.0, including TSA, the Ministry of Posts and Telecommunications, Open Development Cambodia, and the CBRD Fund. We also thank the trainers and mentors for their guidance, knowledge-sharing, and support throughout the programme.
