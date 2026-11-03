# Smart Moto-Hub — Frontend (React 19 + Vite)

Workshop II · Group 2 · Track 2: SME 4.0 & Green Transition
Case study: X-One Motorsport · Supervisor: Dr Mailasan A/L Jayakrishnan

Stack (as per proposal): **React.js** (this repo) → **Python Flask** API → **MySQL** (`smart_moto_hub`).

## Run it

```bash
cd frontend
npm install        # first time only
copy .env.example .env   # Windows (cp on Mac/Linux)
npm run dev        # http://localhost:5173
npm run lint       # run before every PR
```

Login screen has demo buttons for **Admin / Staff / Customer** (mock mode).

## Folder ownership

| Folder | Module | Owner |
|---|---|---|
| `src/modules/m1_users/` | 1. User & Staff Management | Nor Aiman Hakimi |
| `src/modules/m2_inventory/` | 2. Inventory & Stock Management | Nor Aiman Hakimi |
| `src/modules/m3_sales/` (+ `store/`) | 3. Sales, POS, e-Invoicing & Online Store | Irfan Afham |
| `src/modules/m4_chatbot/` | 4. AI Technical Consultation | Rizat |
| `src/modules/m5_analytics/` | 5. Green Analytics, AI Finance & Batching | Koh Hau Rui |
| `src/components`, `src/context`, `src/api`, `src/data`, `App.jsx` | Shared — change via PR, tell the group | Everyone |

Only edit your own module folder on your branch. Shared files = PR + one reviewer.

## Mock → Flask

- `src/data/mock.js` mirrors `database/schema.sql` column names exactly.
- `src/api/client.js` maps routes like `/products`, `/orders` to mock data.
- When your Flask routes are ready, set `VITE_USE_MOCK=false` in `.env`. Vite proxies `/api/*` to `http://localhost:5000`.
- Keep the same route names in Flask (`GET /api/products`, `POST /api/orders`, …) inside `backend/app/mX_*/` and the UI just works.

## Module-specific tables (not in shared schema yet)

The UI already uses these (marked `NOT IN ERD YET` in `mock.js`). Each owner adds theirs in `database/mX_extra.sql`:

- `audit_logs` (M1)
- `e_invoices` (M3) — plus payment/gateway reference on `orders`
- `faqs`, `chat_logs` (M4)
- `trade_ins`, `batch_orders` (+ `batch_order_items`), `emission_factors` (M5)

## Git workflow

```bash
git checkout develop && git pull           # start from latest develop
git checkout -b feature/m3-pos             # one branch per feature
git add . && git commit -m "feat(m3): POS checkout + change calculation"
git push -u origin feature/m3-pos          # then open a Pull Request into develop (not main)
```
