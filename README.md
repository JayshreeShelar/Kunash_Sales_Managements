# Kunash Sales – Frontend (DEMO MODE: no backend needed)

This copy runs **entirely in the browser with dummy data**. The Spring Boot backend is replaced by `assets/js/mock-backend.js`
(an in-memory database saved in `localStorage`). Every module works: create / edit / confirm / cancel / invoice / pay / return, reports, CSV export, audit logs.

## Demo logins

| Role | Email | Password |
|---|---|---|
| Admin | `admin@kunash.com` | `Admin@123` |
| Sales Executive | `sales@kunash.com` | `Sales@123` |

All other Sales Executives (Users page) use the password `Sales@123`. The same credentials are shown on the login page with a **Use** button.

## Dummy data included

| Module | Records |
|---|---|
| Users (Sales Executives) | 10 (+1 Admin) |
| Categories | 10 |
| Customers | 10 (GST and Non-GST, 1 inactive) |
| Products | 10 (4 low-stock, 1 inactive) |
| Inventory history | 49 stock movements |
| Sales orders | 15 (Confirmed, Draft, Cancelled; 2 confirmed without invoice) |
| Invoices | 11 (Paid / Partially Paid / Unpaid) |
| Payments | 10 (Cash, UPI, Bank transfer, Cheque) |
| Sales returns | 10 |
| Audit logs | ~60 |

Dates are relative to the day you first open the app, so the dashboard always has data (including a few transactions for "today").

## Run

```bash
cd kunash-sales-frontend
node serve.js          # open http://localhost:3000
```
Any static server also works now (VS Code Live Server, `npx serve`, ...) because no `/api` proxy is needed. Do not open the files with `file://` (the sidebar is loaded with `fetch`).

- Data persists in the browser (localStorage). **Reset demo data**: link on the login page, or `MockBackend.reset()` in the browser console.
- Role rules behave like the real app: Sales Executives get HTTP 403 on admin pages/APIs; stock cannot go negative; overpayment, duplicate invoices and over-returns are rejected.

## Switching back to the real backend
Open `assets/js/api.js` and set `var USE_MOCK = false;` (then follow the original instructions below). Nothing else changes.

---

# Original documentation

Plain HTML / CSS / JavaScript frontend (no build step) for the existing Kunash Sales Spring Boot backend.
Theme: **KUNASH MEDIA Orange & Charcoal** (logo in `assets/img/kunash-logo.png`). Currency: INR. Roles: Admin and Sales Executive.

## Run

Requirements: Node.js 16+ (only to run the small static server) and the backend running (default `http://localhost:9093`).

```bash
cd kunash-sales-frontend
node serve.js
# open http://localhost:3000
```

`serve.js` serves the frontend and **proxies `/api/*` to the backend**. This is needed because the backend has no CORS configuration, so a page opened from another origin (VS Code Live Server, `file://`) cannot call it.

| Setting | How |
|---|---|
| Frontend port | `PORT=4000 node serve.js` |
| Backend URL | `BACKEND_URL=http://localhost:8080 node serve.js` |
| Call backend directly (only if you enable CORS yourself) | set `API_BASE_URL` at the top of `assets/js/api.js`, or in the browser console `localStorage.setItem('kunash_api_base','http://localhost:9093')` |

Log in with the Admin account created by your backend's initializer, or a Sales Executive created from **Users**.

### Option B: VS Code Live Server
Open the `kunash-sales-frontend` folder in VS Code (the `.vscode/settings.json` here enables Live Server's proxy: `/api` -> `http://localhost:9093/api`). Close and restart Live Server after the first open, then use `http://127.0.0.1:5500/login.html` (or your Live Server port). Change the port in `.vscode/settings.json` if your backend differs.

## Structure (original folders preserved; new ones added only for backend-supported modules)

```
assets/css/theme.css          shared theme
assets/js/api.js              ONE API layer (base URL, JWT header, errors, CSV download)
assets/js/auth.js             JWT storage, expiry, role guards, logout
assets/js/ui.js               toast, modal, confirm, pager, validation, print
assets/js/pickers.js          searchable customer/product/invoice/order pickers
assets/js/charts.js           SVG charts
assets/js/documents.js        printable invoice and receipt
assets/js/nav-sidebar.js      shell: guard + sidebar + header
partials/nav-sidebar.html     sidebar/header markup
login.html
customers/ products/ categories/ inventory/ sales-orders/      (existing folders)
dashboard/ invoices/ payments/ sales-returns/ reports/ audit-logs/ users/   (new)
serve.js                      static server + /api proxy
docs/REQUIREMENT_MAPPING.md   requirement-to-API mapping, completed / pending list
```

## Rules followed
- Every figure comes from an API response (in demo mode the response comes from `mock-backend.js`; set `USE_MOCK = false` for the real backend).
- Prices, GST, discounts, totals, stock changes, payment status, refunds are calculated by the backend and only displayed.
- Duplicate submissions are blocked (buttons lock while a request runs); success messages appear only after the API confirms.
- Role checks hide admin menus and buttons; the backend still enforces them (403 message is shown).

## APIs used per module
| Module | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout` |
| Dashboard | `GET /api/admin/dashboard` |
| Customers | `GET/POST /api/customers`, `GET/PUT /api/customers/{id}`, `PATCH /api/customers/{id}/deactivate`, `GET /api/customers/{id}/summary`, `GET /api/customers/{id}/transactions` |
| Categories | `GET/POST /api/categories` |
| Products | `GET/POST /api/products`, `GET/PUT /api/products/{id}`, `PATCH /api/products/{id}/deactivate` |
| Inventory | `GET /api/inventory/history`, `POST /api/inventory/stock-adjustments`, `GET /api/products` |
| Sales orders | `GET/POST /api/sales-orders`, `GET/PUT /api/sales-orders/{id}`, `PATCH …/confirm`, `PATCH …/cancel` |
| Invoices | `GET /api/invoices`, `GET /api/invoices/{id}`, `POST /api/invoices/sales-orders/{id}` |
| Payments | `GET/POST /api/payments`, `GET /api/payments/{id}` |
| Sales returns | `GET/POST /api/sales-returns`, `GET /api/sales-returns/{id}` |
| Reports | `GET /api/admin/reports/{sales,inventory,outstanding,payments,sales-returns,low-stock}` and `/export` |
| Audit logs | `GET /api/admin/audit-logs` |
| Users | `GET/POST /api/admin/users` |

## Known limitations (backend)
1. No CORS configuration → use `node serve.js` (proxy) or add CORS in the backend.
2. No reactivate for customers/products; users cannot be edited or deactivated.
3. Audit logs have paging only; Inventory and Low-stock reports have no date filter.
4. Reports return all rows; the page shows them 25 per page.
5. Invoice header has no seller details (no endpoint).

## Testing note
The UI was smoke-tested in Chromium against a temporary stand-in server that mimics the backend's response format (not included in this package). Please run the full scenarios (TC-001 to TC-015) against your real backend.


## Latest additions (4 Dec 2026)
- Sales Executive: edit, deactivate and reset password actions.
- Customers and Products: admin reactivation actions for inactive records.
- Audit Logs: search, action, entity and date filters.
- Inventory and Low-stock reports: date filters are now sent to the backend.
- Invoice generation picker: uses the dedicated confirmed-orders-without-invoice endpoint.
- Printed invoice header: displays seller details returned by the invoice API; defaults are demo-only and must be replaced before production.
