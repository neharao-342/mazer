<div align="center">

<img src="src/assets/static/images/logo/favicon.svg" width="64" alt="ShopPulse logo">

# ShopPulse — E-commerce Admin Dashboard

**A data-driven customisation of the [Mazer](https://github.com/zuramai/mazer) Bootstrap 5 admin template**

Bootstrap 5.3 · Vanilla JavaScript (ES2022 modules) · Vite · SCSS · ApexCharts · json-server

**[Live demo](https://YOUR-GITHUB-USERNAME.github.io/mazer/)** · [Quick start](#-quick-start) · [Architecture](#-architecture) · [What changed](#-what-changed-from-mazer)

![ShopPulse dashboard](docs/screenshots/dashboard.png)

</div>

---

## Contents

1. [Overview](#-overview)
2. [Features](#-features)
3. [Quick start](#-quick-start)
4. [Data sources: JSON or REST API](#-data-sources-json-or-rest-api)
5. [Architecture](#-architecture)
6. [Data model & API reference](#-data-model--api-reference)
7. [What changed from Mazer](#-what-changed-from-mazer)
8. [Theming approach](#-theming-approach)
9. [Responsiveness & accessibility](#-responsiveness--accessibility)
10. [Quality: tests, linting, verification](#-quality-tests-linting-verification)
11. [Deployment](#-deployment)
12. [Design decisions & trade-offs](#-design-decisions--trade-offs)
13. [Known limitations & next steps](#-known-limitations--next-steps)
14. [Credits & licence](#-credits--licence)

---

## 🎯 Overview

This project is a front-end skill assessment: take an existing open-source admin template (Mazer), and **adapt it to a real-world use case** instead of building from scratch. I turned Mazer into **ShopPulse**, an admin console for an Indian online retailer:

| Assessment requirement | How ShopPulse meets it |
|---|---|
| **UI/UX customisation** — theme, layout, new components | New brand (palette, typography, logo, light + dark themes) applied through SCSS tokens; new layout with a data-bound top navbar; 10+ new components (KPI cards, data table, status workflow, timeline, order builder, offcanvas profile …) |
| **Data-driven** — sample `data.json` **or** API endpoints | **Both.** A seeded `db.json` (855 orders, 72 customers, 40 products) is served as a static file *and* as a full REST API via json-server. One service layer, two interchangeable adapters |
| Understanding & modifying existing code | Mazer's Vite + Nunjucks build, sidebar JSON, layouts and SCSS variables were extended, not bypassed (see [What changed](#-what-changed-from-mazer)) |
| Binding components to external data | No hard-coded numbers in the HTML: every KPI, chart, table, badge and notification renders from data, with loading, empty and error states |
| Bootstrap 5, JS/ES6, responsiveness, integration | Bootstrap grid/components/utilities + JS plugins (Modal, Offcanvas, Toast, Dropdown); ES modules, classes, private methods, async/await, destructuring; tested at 390 px → 1440 px |
| Fully functional & visually consistent | Create orders, move them through a validated workflow, CRUD products, edit settings, export CSV, switch theme — all persisted |

---

## ✨ Features

<table>
<tr>
<td width="50%"><img src="docs/screenshots/orders.png" alt="Orders page"></td>
<td width="50%"><img src="docs/screenshots/order-form.png" alt="Create order form"></td>
</tr>
<tr>
<td><img src="docs/screenshots/order-detail.png" alt="Order detail"></td>
<td><img src="docs/screenshots/products-grid.png" alt="Products grid"></td>
</tr>
<tr>
<td><img src="docs/screenshots/customer-drawer.png" alt="Customer profile drawer"></td>
<td><img src="docs/screenshots/dashboard-dark.png" alt="Dark mode"></td>
</tr>
</table>

### Dashboard (`index.html`)
- **4 KPI cards** (revenue, orders, average order value, active customers) with % change vs the previous period and sparklines.
- **Period switcher** (7D / 30D / 90D / 12M) recomputes every widget and updates charts in place.
- **Revenue & orders** combo chart (dual axis), **sales by category** donut, **sales channels** bar chart, **payment methods** split.
- **Revenue target** progress (monthly target prorated to the selected period), **order pipeline** by status (each links to a filtered Orders view).
- **Top products**, **recent orders**, **inventory alerts** (low / out of stock) and a **latest activity** timeline built from order histories.

### Orders (`orders.html`)
- Reusable **DataTable**: sortable columns (with `aria-sort`), pagination with ellipsis, rows-per-page selector.
- **Status tabs with live counts**, free-text search (order #, customer, email, city, product), payment / channel / date-range filters.
- **Filter state is kept in the URL** (`?status=pending&q=…&page=2`), so filtered views can be bookmarked and shared.
- **Create order** modal: customer picker, dynamic line items, stock-aware validation, discount, live totals (same calculation as the service layer), GST-inclusive pricing, free-shipping rule. Creating an order **reserves stock** and **raises a notification**.
- **Export CSV** of the current filtered/sorted result (Excel-friendly UTF-8 with BOM); delete with confirmation.

### Order detail (`order-detail.html?id=…`)
- Line items, totals, customer card with lifetime stats and segment, payment & delivery details.
- **Status workflow state machine**: pending → processing → shipped → delivered (+ cancel / refund branches). Only valid next steps are offered; each change appends to the **timeline** with an optional note; cancellations and refunds **return items to stock** and update the payment status.
- **Printable tax invoice** (print stylesheet; `?print=1` opens the dialog directly).

### Products (`products.html`)
- Inventory summary (catalogue size, inventory value at cost, low/out-of-stock counts that act as quick filters).
- **Table ⇄ grid view**, filters by category / stock level / status.
- **Add / edit product** form with HTML5 + custom validation: unique SKU, `ABC-1234` pattern, cost ≤ price, and a **live margin preview** that warns below 20%.
- Publish / move to draft, delete with confirmation.

### Customers (`customers.html`)
- Customers joined with order history → **lifetime value, order count, last order, segment** (VIP / Regular / New).
- Summary tiles (repeat-purchase rate, average LTV), **top cities**, **segment mix** (click to filter).
- **Offcanvas profile** with stats, contact details, order history and a "New order" shortcut that pre-selects the customer.

### Settings (`settings.html`)
- **Store profile** form (GSTIN pattern, email, phone validation), currency & number format (switches app-wide formatting, e.g. `₹1,00,000` → `$100,000`), tax rate, free-shipping threshold, low-stock threshold.
- **Notification preferences** (auto-saved switches), **my profile** (updates the navbar live), **appearance** (light / dark / system — synced with Mazer's toggle).
- **Data source switcher**: Automatic / REST API / Static JSON, "Test API connection", and "Reset demo data".

### Shell & extras
- Data-bound navbar: signed-in user, **notification bell** (unread count, mark as read, updates live when an order is created), **active data-source indicator**, global search (press <kbd>/</kbd>).
- Rebranded **login** (validated, demo credentials, simulated auth) and **404** pages.

---

## 🚀 Quick start

**Prerequisites:** Node.js ≥ 18.18 and Yarn 1 (or npm).

```bash
git clone https://github.com/YOUR-GITHUB-USERNAME/mazer.git shoppulse
cd shoppulse
yarn install            # or: npm install
```

| Goal | Command | Then open |
|---|---|---|
| Run with the **static JSON** file only | `yarn dev` | http://localhost:5173 |
| Run the **mock REST API** + app together | `yarn dev:full` | http://localhost:5173 (API on :3001) |
| Run only the API | `yarn api` | http://localhost:3001/api/orders |
| Reset the API's data to the seed | `yarn api:reset` | |
| Production build → `dist/` | `yarn build` | |
| Preview the production build | `yarn preview` | http://localhost:4173 |
| Unit tests | `yarn test` | |
| Lint | `yarn lint` | |
| Regenerate the dataset | `yarn data:generate` | (deterministic — same seed, same data) |

> **Demo login:** `admin@shoppulse.example` / `demo1234` (pre-filled). Authentication is simulated; every page is reachable directly.

---

## 🔌 Data sources: JSON or REST API

The brief allowed *either* a sample `data.json` *or* API endpoints. ShopPulse supports **both through the same code path**:

| Mode | What it reads | Writes | When to use |
|---|---|---|---|
| `json` | `data/db.json` (copied from `mock/db.json` at build time) | Stored as a small **change journal** in `localStorage` on top of the snapshot (only changed records, not the whole DB). "Reset demo data" discards it. | Static hosting / live demo |
| `api` | REST API (`json-server`, `http://localhost:3001/api`) | Real `POST` / `PATCH` / `PUT` / `DELETE` requests | Local development, integration |
| `auto` *(default)* | API if it answers on localhost, otherwise JSON | — | Zero-config |

**How the mode is chosen** (first match wins):

1. URL parameter: `?source=api` · `?source=json` · `?source=auto` (handy for reviewers)
2. Choice saved on the Settings page
3. Build-time env variable `VITE_DATA_SOURCE` (see [`.env.example`](.env.example))
4. `auto`

`auto` only probes the API when the app itself is served from `localhost`, so a deployed demo never tries to reach a visitor's machine. The active source is always shown in the navbar badge.

---

## 🏗 Architecture

### Layers

```mermaid
flowchart LR
    subgraph Pages["Page modules (pages/*.js)"]
        D[dashboard] --- O[orders] --- OD[order-detail] --- P[products] --- C[customers] --- S[settings]
    end
    subgraph UI["Components"]
        DT[DataTable] --- CH[Chart] --- OF[OrderForm] --- FB[toast / confirm] --- ST[states]
    end
    Pages --> UI
    Pages --> SV["Service layer<br/>services/store.js"]
    Pages --> AN["Pure business logic<br/>services/analytics.js"]
    SV --> AN
    SV --> F["db facade<br/>core/data-source.js"]
    F -->|mode = api| API["ApiAdapter<br/>fetch + timeout"]
    F -->|mode = json| LOC["LocalAdapter<br/>db.json + change journal"]
    API --> JS[(json-server<br/>mock/db.json copy)]
    LOC --> SNAP[(data/db.json)]
    F -. "data:changed events" .-> SH["App shell<br/>navbar, notifications"]
```

- **Pages never call `fetch`.** They call services → the `db` facade → whichever adapter is active. Swapping json-server for a real backend means changing one base URL.
- **Adapters share one interface**: `list`, `get`, `create`, `update`, `remove`, `getResource`, `saveResource`.
- **`analytics.js` is pure** (no DOM, no I/O): KPIs, series, breakdowns, segmentation, order building and the status state machine. That's what the unit tests cover.
- **Event bus** (`core/events.js`): writes emit `data:changed`, so independent widgets (e.g. the notification bell) refresh without coupling.
- **Safe rendering**: the `html` tagged template escapes every interpolated value, so data can't inject markup (XSS-safe without a framework).

### Folder structure (new code)

```
├── mock/
│   ├── db.json                 # seed database (generated, committed)
│   └── server.cjs              # json-server with /api prefix, latency, validation
├── scripts/generate-data.mjs   # deterministic, seeded data generator
├── tests/analytics.test.mjs    # node:test unit tests (19 tests)
├── src/
│   ├── index.html · orders.html · order-detail.html · products.html
│   ├── customers.html · settings.html · auth-login.html · error-404.html
│   ├── layouts/app.html        # new app layout (navbar, page header, blocks)
│   ├── partials/               # footer, logo mark
│   ├── sidebar-items.json      # new navigation
│   └── assets/
│       ├── scss/shoppulse/     # _brand, _brand-dark, _fonts, _components, _components-dark
│       └── js/shoppulse/
│           ├── core/           # config, http, data-source (+ adapters/), events, shell
│           ├── services/       # store.js (domain operations), analytics.js (pure logic)
│           ├── components/     # data-table, charts, order-form, feedback, states, ui
│           ├── utils/          # dom (safe html), format (Intl), url, csv, storage
│           └── pages/          # one entry module per page
├── .github/workflows/deploy.yml  # CI (lint, test, build) + GitHub Pages deploy
└── .env.example
```

### How a page loads (example: Orders)

1. The Nunjucks layout renders the static shell at build time (sidebar from `sidebar-items.json`, page header, empty containers).
2. `pages/orders.js` runs: the table shows **skeleton rows** and the shell binds the user, notifications and data-source badge.
3. `loadStore(['orders','customers','products','settings'])` fetches in parallel through the active adapter.
4. Rows are rendered by `DataTable`, filters are restored from the URL, tab counts are computed.
5. Network failure → an **error state with Retry** and a link to the data-source settings.

---

## 🗂 Data model & API reference

Generated by `scripts/generate-data.mjs` (seed 42): 12 months of orders ending 10 Dec 2026, with realistic **seasonality** (Navratri/Diwali spike, Republic Day & Independence Day sales, summer lull, weekend uplift), long-tail product popularity, loyal-customer skew, and an order lifecycle that depends on order age.

| Collection / resource | Records | Key fields |
|---|---|---|
| `orders` | 855 | `id`, `number`, `customerId`, `items[] {productId, name, sku, qty, unitPrice}`, `subtotal`, `discount`, `shipping`, `tax`, `total`, `status`, `paymentMethod`, `paymentStatus`, `channel`, `shippingAddress`, `createdAt`, `updatedAt`, `history[] {status, at, note}` |
| `products` | 40 | `id`, `sku`, `name`, `categoryId`, `price`, `cost`, `stock`, `sold`, `rating`, `status` |
| `customers` | 72 | `id`, `name`, `email`, `phone`, `city`, `state`, `joinedAt`, `newsletter` |
| `categories` | 6 | `id`, `name`, `icon`, `color` |
| `notifications` | 6+ | `id`, `type`, `icon`, `color`, `title`, `message`, `link`, `read`, `createdAt` |
| `settings` *(singular)* | — | store profile, `currency`, `locale`, `taxRate`, thresholds, notification prefs |
| `profile` *(singular)* | — | signed-in admin |
| `targets`, `meta` *(singular)* | — | monthly targets; dataset metadata |

**Endpoints** (base `http://localhost:3001/api`):

| Method | Path | Used by |
|---|---|---|
| `GET` | `/orders`, `/orders/:id` | Dashboard, Orders, Order detail, Customers |
| `POST` | `/orders` | Create order |
| `PATCH` | `/orders/:id` | Status workflow |
| `DELETE` | `/orders/:id` | Delete order |
| `GET` `POST` `PATCH` `DELETE` | `/products[/:id]` | Products CRUD, stock reservation |
| `GET` | `/customers[/:id]`, `/categories` | Customers, forms |
| `GET` `POST` `PATCH` | `/notifications[/:id]` | Navbar bell |
| `GET` `PUT` | `/settings`, `/profile` | Settings, navbar |
| `GET` | `/meta`, `/health` | Connectivity probe |

Derived values (revenue, LTV, segments, stock status) are **computed on the client** from raw records rather than stored, so they can never drift out of sync.

---

## 🔁 What changed from Mazer

**Added**
- 6 data-driven pages (Dashboard rewrite, Orders, Order detail, Products, Customers, Settings) and an `app.html` layout with a data-bound navbar.
- `src/assets/js/shoppulse/` — 27 ES modules (~3.5k lines): data layer, services, components, pages.
- `src/assets/scss/shoppulse/` — brand tokens, fonts, components, dark-mode layer (~720 lines).
- Mock API (`mock/`), data generator (`scripts/`), unit tests (`tests/`), ESLint config, `.env.example`, CI/CD workflow, nginx Dockerfile.

**Modified**
- `app.scss` / `themes/dark/app-dark.scss`: import brand tokens *before* Mazer's variables and the component layer after; Plus Jakarta Sans replaces Nunito.
- `pages/auth.scss`, `pages/error.scss`: use brand tokens; login showcase panel.
- `layouts/sidebar.html` (brand logo, accessible toggle), `layouts/auth.html`, `layouts/error.html`, `partials/footer.html`, `sidebar-items.json`.
- `auth-login.html` and `error-404.html` rebranded; `index.html` rewritten.
- `vite.config.js`: app title, publishes `mock/db.json` as minified `data/db.json`, copies only the vendor files still used (build output **96 MB → 6.8 MB**).
- `package.json`: scripts for API, tests, lint, data generation; `Dockerfile` now builds production assets (the original ran the dev server).

**Removed** (demo content not relevant to an e-commerce admin)
- 72 demo pages (`component-*`, `extra-component-*`, `form-*`, `table-*`, `ui-*`, `layout-*`, `application-*`, `account-*` (replaced by Settings), auth register/forgot, error 403/500), their page scripts (`static/js/pages/`), sample media (videos, flags, gallery, samples) and the unused layouts (horizontal, RTL, vertical-1-column, master, vertical-navbar).
- Upstream-only GitHub workflows (demo deploy to the author's `docs` branch, release, stale bot), `FUNDING.yml`, and the contribution guides / Indonesian README that described the original template.

Mazer's own SCSS component library, sidebar script, theme toggle and build pipeline are **kept and reused**.

---

## 🎨 Theming approach

- **Tokens, not overrides.** Every Mazer/Bootstrap variable is declared `!default`, so `shoppulse/_brand.scss` is imported *first* and simply wins. No Mazer source was forked to change colours, radii, fonts or shadows, which keeps the template upgradeable.
- **Dark mode.** Mazer's dark theme re-declares its variables without `!default` and re-emits Bootstrap under `html[data-bs-theme="dark"]`, so `_brand-dark.scss` is imported *after* the dark variables and the component layer is re-applied inside the dark scope with matching specificity. Custom properties (`--sp-*`) carry per-theme values.
- **Charts follow the theme**: a `MutationObserver` on `data-bs-theme` restyles ApexCharts live when the toggle is used.
- **Self-hosted font** (`@fontsource/plus-jakarta-sans`): no third-party CDN request.

---

## 📱 Responsiveness & accessibility

- Verified at **390 px (phone), 768 px (tablet), 1024 px and 1440 px**, light and dark, with no horizontal page scrolling. Low-priority table columns collapse with `hideBelow` (`d-none d-md-table-cell`); tables scroll inside their card; status tabs scroll horizontally; Mazer's off-canvas sidebar is used on mobile.
- **Accessibility:** skip-to-content link, semantic landmarks, `aria-sort` on sortable headers, labelled controls (visually-hidden labels where the design has none), `aria-live` regions for toasts and totals, `role="alert"` on errors, keyboard-reachable actions, visible focus styles, `prefers-reduced-motion` respected for skeletons and chart animations.
- **Resilience:** every data widget has loading (skeleton), empty and error (retry) states; storage access is wrapped for private-mode browsers.

---

## ✅ Quality: tests, linting, verification

- **Unit tests** — `yarn test` runs 19 tests (Node's built-in runner, no extra dependencies) over the business logic: date ranges, KPI deltas, revenue rules (cancelled/refunded excluded), zero-filled series, segmentation, stock thresholds, GST-inclusive order building, discount capping, and the status state machine.
- **Linting** — `yarn lint` (ESLint 9 flat config: `eqeqeq`, `prefer-const`, `no-var`, no unused vars).
- **End-to-end verification** — every flow was exercised in headless Chrome against **both** data sources: filters and URL state, order creation (validation → stock reservation → notification), status transitions, product validation (duplicate SKU, cost > price), settings persistence, 404 handling, and zero console errors. In API mode the json-server log confirmed the expected `POST /orders`, `PATCH /products/:id`, `POST /notifications`, `PATCH /orders/:id`, `PUT /settings` calls, while the committed seed file stayed untouched.
- **CI** — `.github/workflows/deploy.yml` runs lint → test → build on every push and pull request.

---

## 🌐 Deployment

### GitHub Pages (live demo)
1. Push to `main` on your fork.
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions** (one time).
3. The workflow builds with `VITE_DATA_SOURCE=json` and publishes `dist/` to `https://<username>.github.io/<repo>/`.

All asset paths are relative (`base: './'`), so the site works from a sub-path with no extra configuration.

### Docker
```bash
docker build -t shoppulse .
docker run -p 8080:80 shoppulse     # http://localhost:8080
```

### Any static host
`yarn build` and upload `dist/` (Netlify, Vercel, S3, nginx …).

---

## 🧭 Design decisions & trade-offs

| Decision | Why |
|---|---|
| **Vanilla ES modules, no framework** | The brief evaluates Bootstrap 5 + JS/ES6 inside an *existing* template. Adding React/Vue would sidestep the integration being assessed. |
| **Own `DataTable` instead of Mazer's bundled simple-datatables** | Needed async data, custom cell renderers, external filter predicates, URL sync, CSV export of the processed rows and Bootstrap-native markup. ~250 lines, no dependency. |
| **Adapter pattern for data** | Satisfies "JSON *or* API" with one code path; makes a real backend a configuration change. |
| **Client-side filtering & aggregation** | The dataset is small (855 orders). With a large dataset, list endpoints would move to server-side paging (`_page`, `_sort`, `_q` in json-server terms) behind the same service methods. |
| **Data-anchored time ranges** | "Last 30 days" is measured from the latest order, so the dashboard stays meaningful for a fixed snapshot whenever it's viewed. |
| **Prices taken from the catalogue when creating an order** | The form never trusts client-entered prices; totals are computed by the same pure function used in tests. |
| **Local change journal (not a full DB copy) in `localStorage`** | Keeps the static demo fully interactive within storage quotas and lets "Reset demo data" restore the original snapshot instantly. |
| **Bootstrap JS used from Mazer's global bundle** | Importing Bootstrap again into page bundles would create two instances and double-bind dropdowns. |

---

## 🚧 Known limitations & next steps

- Authentication is simulated (no token, no route guard). Next: an auth endpoint + guarded pages.
- Concurrent edits in API mode are last-write-wins. Next: `updatedAt` checks / ETags.
- No product images (category tiles are used); an upload flow could use Mazer's bundled FilePond.
- Next: server-side pagination for large datasets, i18n of UI strings, Playwright tests in CI.

---

## 🙏 Credits & licence

- Original template: **[Mazer](https://github.com/zuramai/mazer)** by [Ahmad Saugi (zuramai)](https://github.com/zuramai), MIT licence. This fork keeps the original [LICENSE](LICENSE).
- Libraries: Bootstrap 5, Bootstrap Icons, ApexCharts, Perfect Scrollbar, json-server, Vite, Sass, Plus Jakarta Sans (OFL, via Fontsource).
- All customers, orders and companies in the dataset are fictional; emails use the reserved `example.com` / `.example` domains.
