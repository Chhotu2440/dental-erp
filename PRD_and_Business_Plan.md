# Dental E-Commerce & B2B Procurement Replica — Product Requirements Document (PRD), Market Intelligence & Business Stabilization Plan

> **Benchmark Source:** Grounded in full catalog extraction of `https://www.dentalkart.com/` (`16,820` active SKUs/variants across `1,092` category nodes and `363` brands, audited on 2026-12-03).

---

## 1. Extracted Market & Catalog Intelligence (Dentalkart Teardown)

Before building or stabilizing a replica, these observed unit economics and catalog mechanics explain **why** Dentalkart works and where the profit lies:

### 1.1 Catalog Architecture & Demand Shape
| Metric | Observed Value | Strategic Implication |
| :--- | :--- | :--- |
| **Total Active SKUs** | `16,820` (`14,645` simple variants + `2,175` grouped parents) | Variant-rich taxonomy (`size`, `taper`, `shade`, `pack size`) requires parent-child grouping so search isn't cluttered. |
| **Master Category Mix** | Consumable: `11,310` (**67.2%**) · Instrument: `3,412` (**20.3%**) · Equipment: `1,134` (**6.7%**) · Merchandise: `682` · Misc: `233` | **Consumables are the repeat-order engine** (every 15–45 days); Instruments & Equipment drive high-AOV clinic acquisition. |
| **Price Distribution** | Median: **₹739** · Mean: **₹8,208** · `< ₹500`: `6,638` SKUs · `₹500–₹2,000`: `6,356` SKUs · `₹50,000+`: `207` SKUs | `77.3%` of SKUs are under ₹2,000 (basket builders); high-value equipment (`₹50k–₹77L`) requires RFQ/EMI/demo flows. |
| **Average Discount vs MRP** | **41.54%** average off MRP | Dentists anchor heavily on MRP discount; pricing engine must support dynamic tiering + GST-exclusive display. |
| **GST Split** | `5%` GST: `12,706` SKUs · `18%` GST: `1,643` SKUs | B2B clinics claim GST Input Tax Credit (ITC) — clean GST invoicing is a major conversion driver. |
| **Top Clinical Specialties** | Restorative (`2,667`), Endodontics (`2,424`), Orthodontics (`2,215`), Oral Surgery (`2,000`), Implantology (`1,584`), Lab (`1,496`) | Navigation, search facets, and CRM campaigns should be structured around **clinical specialty**, not generic retail categories. |

### 1.2 Private-Label ("Own Brands") vs. MNC Brand Flywheel
- **363 total brands:** `191` international/MNC brands (`Dentsply`, `3M ESPE`, `Mani`, etc.) + `155` other domestic brands + **`46` in-house/own brands** (`27` `own brands` + `14` `own mnc` + `5` additional in-house lines such as `Waldent`, `Waldent Instruments`, `Waldent Endo`, `OSL`, `Dentaltech`, `iDENTical`, `Labodent`).
- **32.4% SKU Share from Own Brands:** Those `46` own brands account for **`5,449` of `16,820` SKUs**.
- **Playbook:** Use MNC brands (low margin, 8–15%) as **traffic & trust magnets**, then cross-sell/upsell high-margin private-label alternatives (35–55%+ gross margin) alongside them on PDPs, search, and clinic setup kits.

### 1.3 B2B Monetization, Lifecycle & Risk Levers
- **Bulk Tier Pricing:** Enabled on **`14,293` SKUs (85.0%)** (e.g., Buy 2+, Buy 5+ fixed slab discounts) to lift units per order and reduce fulfillment cost % of AOV.
- **Institutional / College Channel:** **`7,240` SKUs** carry `institute_applicable` flags with `institute_price`, `institute_moq`, and `institute_tier_prices`.
- **High-Ticket Capex Funnel:** `73` equipment SKUs use **Price Request (RFQ)** and `4` use **Book Demo** (consultative sales conversion).
- **Lifecycle Hooks:** `Student Section` (`398` SKUs) acquires dentists in college; `New Clinic Set Up Kits` (`39` bundled kits) captures bulk clinic opening orders; `Spare Parts` (`153` SKUs; `846` products flagged `has_spare_parts`) and `Compatibility` (`109` products) drive locked-in aftermarket revenue.
- **Operations & Risk Controls:**
  - **Regional Hub Fulfillment:** Stock concentrated across primary central hub (`WH_DWK`: `6,687` SKUs / `1.52M` units) + regional spokes (`WH_CWH`: `4,272` SKUs, `WH_BOM`: `3,664` SKUs, `WH_FNG`: `319` SKUs).
  - **COD & Returns:** `COD` enabled on `14,486` SKUs (`86.1%`); `10-day` return policy on `16,071` SKUs (`95.5%`), `0-day` non-returnable on `749` sterile/sensitive SKUs.
  - **Expiry Governance:** `2,690` SKUs carry tracked `expiry_date` fields (requires FEFO — First Expired, First Out).

---

## 2. Product Requirements Document (PRD) — PM Specification

### 2.1 Product Vision & Target Personas
**Vision:** Build India's most reliable B2B/B2C dental procurement platform offering transparent GST pricing, guaranteed authentic consumables/instruments, bulk & institutional tiers, and regional next-day/2-day clinic delivery.

| Persona | Profile | Core Pain Points | Key Platform Features Needed |
| :--- | :--- | :--- | :--- |
| **P1: Solo / Small Clinic Dentist** | 1–2 chairs, orders ₹3k–₹15k every 2–3 weeks | Stockouts, counterfeit risk, opaque local dealer pricing | Fast reorder, bulk tier pricing, expiry visibility, COD/UPI, GST invoices |
| **P2: Multi-Chair / Chain Clinic Manager** | 4+ chairs, monthly procurement ₹50k–₹3L+ | Multi-branch billing, approval workflows, credit terms | Saved clinics/addresses, PO/invoice export, credit limit, account manager |
| **P3: Dental College / Hospital Buyer** | Bulk semester/tender orders | MOQ pricing, formal quotations, compliance docs | Institute pricing tier, downloadable quotes/spec sheets, bulk upload |
| **P4: Dental Student (BDS/MDS)** | Kit & preclinical instrument buyer | Budget constraints, knowing exact college list | Student section, curated preclinical kits, bundle discounts |
| **P5: Internal Ops / Merchandising / Admin** | Category managers, warehouse & finance teams | Margin leakage, dead stock, near-expiry write-offs | PIM, margin guardrails, FEFO warehouse allocation, RFQ CRM |

### 2.2 Functional Requirements

#### Module A: Product Information Management (PIM) & Catalog Architecture
- **FR-A1 (3-Layer Taxonomy):** Every SKU must support:
  1. `Master Category` (`Consumable`, `Instrument`, `Equipment`, `Merchandise`, `Miscellaneous`)
  2. `Clinical Activity` (`Primary` + `Secondary`, e.g., `Endodontics`, `Restorative`) & `Product Group`
  3. `Storefront Hierarchy` (`L1 > L2 > L3+` category breadcrumbs + Brand Hub + Offer Zone).
- **FR-A2 (Parent-Child / Grouped SKUs):** Support `grouped` parent pages containing selectable `simple` child variants (size, diameter, taper, shade, pack count) with independent SKUs, prices, stock, and expiry dates.
- **FR-A3 (Structured Clinical Content):** Every PDP must store structured tabs: `Short Description`, `Description`, `Features`, `Key Specifications`, `Packaging`, `Directions to Use`, `Warranty Info`, `Manufacturer & Country of Origin` (mandatory Legal Metrology compliance in India), plus optional `PDF Manuals/Brochures` and `3D/Video` assets.
- **FR-A4 (Cross-Linking):** Support `Compatible Products`, `Spare Parts`, and `Frequently Bought Together` mappings per SKU.

#### Module B: Search, Discovery & Merchandising
- **FR-B1 (Instant Faceted Search):** Sub-100ms typo-tolerant search across `name`, `SKU`, `brand`, `child names`, and `clinical use cases`, with facets for `Category`, `Brand`, `Price Range`, `In Stock`, `Rating`, and `Discount %`.
- **FR-B2 (Specialty & Problem-Solver Hubs):** Dedicated landing pages for `Brands A–Z`, `Student Section`, `New Clinic Setup Kits`, `Clinical Problem Solvers`, and `Refurbished/Demo Equipment`.
- **FR-B3 (Recommendations & Reorder):** "Buy Again / Most Bought Products" widget on homepage and account dashboard for 1-click consumable replenishment.

#### Module C: Pricing, Promotions & B2B Quotations
- **FR-C1 (Multi-Tier Pricing Engine):** Support `MRP`, `Selling Price`, `Price Excl. Tax`, `GST % (5%/12%/18%)`, `Bulk Tier Slabs` (e.g., 2+, 5+, 10+ units), `Customer Group / Institute Pricing` (with MOQ), and `Custom Handling Fees`.
- **FR-C2 (RFQ & Demo Flow):** For high-ticket equipment (`is_price_request = true` or `is_demo = true`), replace "Add to Cart" with **Request Quote / Book Demo** capturing clinic name, city, pincode, and phone into the Sales CRM.
- **FR-C3 (Loyalty & Cart Promotions):** Reward coins earned per SKU (`reward_points`), milestone freebies (`free_product`), coupon codes, and bulk-order request forms.

#### Module D: Auth, Verification & Account Management
- **FR-D1 (Frictionless Auth):** Mobile OTP + Password login + Email/Google SSO.
- **FR-D2 (Dentist/Clinic KYC):** Capture `Dental Council Registration ID` + `State`, `Speciality`, and `GSTIN` (optional for B2B ITC invoices) with verification status unlocking institutional/restricted clinical items.
- **FR-D3 (Multi-Address & Pincode Serviceability):** Header pincode selector driving live delivery ETA, warehouse routing, and COD eligibility per SKU.

#### Module E: Cart, Checkout, Payments & Fulfillment
- **FR-E1 (Smart Cart):** Live stock check, bulk tier savings nudge ("Add 1 more to save ₹X/unit"), GST invoice toggle, and free-shipping threshold bar.
- **FR-E2 (Payments):** UPI, Cards, NetBanking, Wallets, No-Cost/Standard EMI (critical for equipment > ₹10,000), COD (subject to SKU `is_cod` + pincode + order cap), and B2B Credit (for verified repeat clinics).
- **FR-E3 (Multi-Warehouse & FEFO Allocation):** Route orders to nearest stocked warehouse (`DWK/DEL`, `BOM`, `CWH/CHE`, `BLR`, `KOL`, etc.); enforce batch & expiry tracking (`FEFO`) and block dispatch of items with `< 6 months` shelf life unless explicitly marked clearance.
- **FR-E4 (Post-Order & Returns):** Real-time shipment scan tracking, downloadable GST tax invoices, automated return/pickup workflow respecting SKU `returnable_days` (`10` days vs `0` days non-returnable).

### 2.3 Non-Functional Requirements
- **Performance:** SSR/ISR storefront (e.g., Next.js App Router) with CDN caching; `< 2.0s` LCP on PDP/PLP; `< 150ms` search API P95.
- **SEO & Clean URLs:** Canonical `/c/<category>.html` and `/p/<product>.html` routes, auto-generated XML sitemaps (split by 5k URLs), `Schema.org` `Product` + `BreadcrumbList` JSON-LD, query-param canonicalization.
- **Security & Compliance:** JWT auth with refresh/expiry, encrypted PII, Legal Metrology fields (`Country of Origin`, `Manufacturer/Importer`, `MRP`, `Expiry`), CDSCO/Medical Device class compliance where applicable.
- **Observability:** Full funnel event tracking (`view_item`, `search`, `add_to_cart`, `begin_checkout`, `purchase`, `rfq_submit`), API error alerting, zero-result search query logging.

### 2.4 Product Release Roadmap & North Star Metrics
- **North Star Metric:** **Monthly Active Ordering Clinics (MAOC)** & **Net Repeat Revenue Retention (NRR)**.
- **Guardrail Metrics:** Gross Margin % (target blended `>= 22%`), Order Defect/Return Rate (`< 2.5%`), On-Time Dispatch (`>= 96%`), Out-of-Stock Rate on Top-500 SKUs (`< 3%`).
- **Releases:**
  - **V1 (MVP — Weeks 1–8):** Core PIM, 1,500–3,000 fast-moving consumables/instruments, search, PDP/PLP, OTP auth, UPI/COD checkout, GST invoicing, single central warehouse.
  - **V2 (Growth — Weeks 9–16):** Full 10k+ catalog, bulk tier pricing, WhatsApp reorder/notifications, RFQ/demo lead flow, loyalty coins, 2nd regional warehouse.
  - **V3 (Margin & B2B — Months 5–9):** Private-label launch (top 100 consumables/instruments), Institute/College portal, Clinic Setup Kit configurator, credit line for repeat clinics.
  - **V4 (Scale — Months 10–15):** Hyperlocal same-day delivery ("InstaDent" dark-store model in top metros), spare-parts & service-engineer ticketing.

---

## 3. Step-by-Step Business Plan to Build & Stabilize the Replica

### Phase 0: Legal, Compliance & Foundation (Weeks 1–3)
1. **Entity & Tax Setup:** Incorporate Pvt Ltd / LLP, obtain **GST Registration**, Current Bank Account, MSME/Udyam registration.
2. **Regulatory Licenses:**
   - **CDSCO Medical Device Registration / Wholesale License** (MD-41 / MD-42 where required for Class A/B/C dental devices & consumables).
   - **Wholesale Drug License (Form 20B/21B)** if stocking local anesthetics, medicaments, or pharmacy SKUs (`87` pharmacy SKUs in benchmark).
   - **State Shop & Establishment / Warehouse Fire & Safety NOC**.
3. **Banking & Payment Gateway:** Onboard Razorpay / Cashfree (enable UPI, Cards, EMI, Payment Links) + Logistics aggregators (Shiprocket / Delhivery / BlueDart B2B Air + Surface).

### Phase 1: Supply Chain, Sourcing & Anchor Catalog (Weeks 3–8)
1. **Pareto Sourcing (80/20 Rule):** Do NOT start by stocking 16,820 SKUs. Start with the **top 1,200–2,000 high-velocity Consumables & Instruments** across **Endodontics, Restorative, Orthodontics, Oral Surgery, and Sterilization** (these 5 categories represent `~55%+` of catalog and `70%+` of repeat demand).
2. **2-Track Vendor Onboarding:**
   - **Track A (Authorized Distributors / Importers for MNC Brands):** Secure authorized sub-distributor agreements for `Dentsply`, `3M`, `Mani`, `GC`, `Ivoclar`, `Septodont` (target 12–18% margin, 15–30 day credit after initial orders).
   - **Track B (OEM / Contract Manufacturers for High-Margin Domestic & Private Label):** Source instruments from **Jalandhar/Sialkot-grade Indian hubs**, gloves/masks/consumables from **Bhiwadi/Ahmedabad/Mumbai/Delhi NCR**, and partner with OEMs for your own brand (target 40–60% gross margin).
3. **Catalog Enrichment:** Structure clean SKUs, MRP, GST %, HSN codes, batch/expiry tracking, high-res photos, and clinical usage descriptions (using the schema modeled in `dentalkart_catalog_v2.xlsx`).

### Phase 2: Tech Launch & Initial Go-To-Market (Weeks 6–12)
1. **Launch Storefront & ERP/WMS:** Deploy Next.js + Headless/Custom Backend + Search (Typesense/Meilisearch) + WMS with barcode + expiry/FEFO tracking.
2. **Pricing Guardrails:** Set minimum contribution-margin floor per SKU (`>= 10%` on MNC anchors, `>= 30%` on domestic/own brands) after payment gateway (`~1.8%`) and shipping (`₹65–₹120`).
3. **Initial Customer Acquisition (First 500 Clinics):**
   - **Local Field Blitz + Tele-Sales:** Target 1,000 clinics in Tier-1/Tier-2 clusters around your first warehouse with a crisp WhatsApp price-comparison sheet on top 50 consumables.
   - **Google Shopping + High-Intent Search Ads:** Bid on exact product/SKU searches (e.g., *ProTaper Gold*, *3M Filtek*, *GDC forceps*) where dentists already know what they want.
   - **SEO Foundation:** Clean `/c/` and `/p/` pages with Schema.org JSON-LD and clinical guides.

### Phase 3: Margin Expansion & B2B Lock-In (Months 4–8)
1. **Launch Private Label (Target 15–30% of GMV):** Start with high-turn, low-R&D-risk SKUs (cotton rolls, suction tips, burs, endo files, surgical instruments, alginate, composite polishing kits) at 20–30% lower price than MNCs and 45%+ gross margin.
2. **Launch Bulk Tiers & Clinic Setup Kits:** Introduce 2-pack / 5-pack / 10-pack slab pricing (replicating Dentalkart's `85%` tier-pricing coverage) to push AOV above **₹3,500–₹4,500**.
3. **Dental College & Student Funnel:** Partner with dental colleges for BDS/MDS student kits (`student-section` equivalent) and institutional MOQ supply contracts.
4. **Equipment RFQ + EMI Desk:** Add top 50 fast-moving equipment SKUs (scalers, apex locators, micromotors, autoclaves, RVG sensors, dental chairs via drop-ship/partner installation).

### Phase 4: Stabilization, Regional Hubs & Scale (Months 9–15)
1. **Stabilize Working Capital:**
   - Maintain **Inventory Days of Supply (DOS) <= 35–45 days** on consumables; drop-ship slow-moving/heavy equipment (`> ₹25k`).
   - Negotiate **30–45 day vendor credit** on top 20 suppliers so Cash Conversion Cycle turns near-zero or negative.
2. **Open 2nd & 3rd Regional Hubs (e.g., Mumbai/West & Bengaluru/South):** Cut air-freight costs and achieve `< 48h` delivery for 75%+ of orders.
3. **Retention Engine:** Automated WhatsApp reorder nudges at Day 21/30/45, loyalty coins, and dedicated account managers for top 20% clinics (`> ₹25k/month`).

---

## 4. Operational Trackers & Stabilization Cadence

All ready-to-use trackers (with live Excel formulas) are built in **`dental_business_trackers.xlsx`**:

| Tracker Sheet | Purpose | Key Tracked Metrics & Formulas | Review Cadence |
| :--- | :--- | :--- | :--- |
| **`1_Market_Benchmarks`** | Reference data from Dentalkart's `16,820` SKUs | Category share, price bands, own-brand vs MNC share, warehouse hubs | Monthly strategy review |
| **`2_Stabilization_Roadmap`** | Phase 0–4 step-by-step execution checklist | Task ID, Phase, Workstream, Owner, Week, Status, Exit Gate | Weekly leadership standup |
| **`3_Purchase_Procurement`** | Vendor sourcing, cost, MOQ, stock cover & expiry control | Landed Cost, Gross Margin %, Stock Cover Days, Reorder Alert, Expiry Risk | Daily / Twice-weekly buying |
| **`4_Sales_Margin_Tracker`** | Order & channel-level unit economics | Net Revenue (ex-GST), COGS, Logistics/COD fee, Contribution Margin ₹ & % | Daily P&L check |
| **`5_Marketing_Funnel_Tracker`** | Acquisition, verification & ROAS by channel | Spend, CTR %, Verified Dentists, Orders, CAC, ROAS, Repeat Order % | Weekly growth review |
| **`6_Monthly_PnL_KPI`** | 12-month financial & business stabilization model | GMV, Net Revenue, Blended GM%, Burn/EBITDA, Inventory Turns, Health Gates | Monthly board/founder close |

### Stabilization "Green Light" Exit Gates (When Is the Business Truly Stabilized?)
1. **Contribution Margin Positive per Order (CM2 > 8%):** After COGS, gateway fees, packaging, shipping, and returns.
2. **Repeat Revenue Share >= 55%:** Majority of monthly GMV comes from returning clinics (CAC payback `< 2` orders).
3. **Private-Label Mix >= 20–25% of GMV:** Lifting blended gross margin from `~15%` (pure MNC trading) to `24–28%+`.
4. **Stockout Rate < 3% on Top-500 SKUs & Expiry Write-Off < 0.5% of GMV.**
5. **Return / RTO Rate < 3%** (enforced via OTP-verified COD + pincode risk scoring).
