# Smart Moto-Hub

Data-backed web POS, e-commerce and green analytics system for X-One Motorsport.
Workshop 2 (BITU 3923) - Group 2 - Track 2: SME 4.0 & Green Transition.

## Modules
| # | Module | Owner |
|---|--------|-------|
| 1 | User & Staff Management | Nor Aiman Hakimi |
| 2 | Inventory & Stock Management | Nor Aiman Hakimi |
| 3 | Sales, POS, e-Invoicing & Online Store | Irfan Afham |
| 4 | Rules-based Parts Consultation Assistant | Rizat |
| 5 | Green Analytics, Finance Insights & Supplier Batching | Koh Hau Rui |

## Run the backend

The backend reads database settings from `backend/.env`. Keep the existing file
and its database credentials private. Run the connection check before starting
Flask:

```
cd backend
venv\Scripts\activate
pip install -r requirements.txt
python check_db.py
python run.py
```

The app creates missing module tables and default FAQs/emission-factor examples
when it starts. It does not drop or rewrite the existing shared tables. Verify
the backend at `http://localhost:5000/api/health`.

Create the first manager once, using a password prompt that does not echo
the password or put it in shell history:

```
python seed_admin.py manager@example.com "Shop Manager"
```

If an existing manager forgets their password, use the reset helper. It
asks for the existing manager email and prompts for the new password without
displaying it:

```
python reset_admin_password.py
```

### Manager and Boss roles

The Manager role handles daily operations and the existing administrative tools.
The Boss role has read-only access to the dashboard, audit log, sales report, and
green analytics. Staff retain their day-to-day sales and inventory access.

For an existing database, apply `database/migrations/001_manager_boss_roles.sql`
once to rename role id 1 from `admin` to `manager` and add the `boss` role. Existing
accounts keep their role id, so former admin accounts become Managers. Do not run
the migration against a database where role id 4 is already assigned to another
role; inspect the `roles` table first.

## Run the frontend

Set `VITE_USE_MOCK=false` in `frontend/.env` to use the Flask API. The local
development server proxies `/api` to Flask on port 5000.

```
cd frontend
npm install
npm run dev
```

Online FPX checkout is a clearly labelled payment simulation. e-invoices are
stored as demo records and are not submitted to live LHDN. Chatbot recommendations
are restricted to compatible, in-stock database records.

### Returns and refunds (demo)

The customer and staff Returns pages use a simulated request/review/refund flow.
Before enabling them against an existing database, review and apply
`database/migrations/007_return_requests.sql` once in DBeaver. Backend startup
intentionally skips creating this table automatically. Refund records do not
initiate a bank transfer or payment-provider refund.

## Verify the project

Backend workflow tests use an isolated in-memory database and do not write to
the configured TiDB database:

```
cd backend
venv\Scripts\activate
python -m unittest discover -s tests -v
```

Frontend checks:

```
cd frontend
npm run lint
npm run build
```

## Git rules
- Never push directly to `main`.
- Branch from `develop`: `feature/m<number>-<task>`
- Open a Pull Request into `develop` and get 1 review.
- Never commit `.env` or API keys.
