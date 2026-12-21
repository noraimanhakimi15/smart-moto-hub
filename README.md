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

### Role access

- Customers shop, book appointments, view receipts, request returns and redeem points.
- Staff run the POS, handle online orders, confirm bookings, record their own service completions and inspect trade-ins. Their sales report covers their own POS sales.
- Managers review POS sales, manage inventory, suppliers, accounts and audit records, and record demo deposit refunds under Service bookings.
- The boss sets monthly sales targets and reviews performance, sales and green analytics. Audit records are restricted to managers.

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

### Customer sign-in and password recovery

Use the same frontend origin for the browser and `PUBLIC_APP_URL`, normally
`http://localhost:5173`. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
on the backend for Google sign-in. For this local setup use
`AUTH_BACKEND_URL=http://localhost:5000` and register the exact Google callback
`http://localhost:5000/api/auth/google/callback`. Open the app using localhost
on port 5173 so the sign-in cookie stays on the same host.
Existing password accounts are not linked automatically.

Password reset emails require separate settings in `backend/.env`. For Gmail,
use `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURITY=starttls`,
your sending address for `SMTP_USERNAME` and `SMTP_FROM`, and a Google app
password for `SMTP_PASSWORD`. Restart Flask after changing these settings.
Use a test customer whose inbox you control. Reset links expire after 20 minutes.
A localhost reset link must be opened on the machine running the frontend.

### Checkout and workshop checks

1. Use a test customer to buy an in-stock part for pickup. Request a demo
   e-invoice before payment if needed. Confirm the simulated payment and open
   the receipt. Unpaid orders expire after three minutes, enforced on API access.
2. As staff, mark the order ready, then confirm collection. Check the customer
   receipt again. The seven-day return period starts at handover.
3. Book an installation or trade-in inspection from the paid order. Staff claim
   a slot. For ordinary services the assigned worker records completion after
   the start time. For trade-ins use the inspection desk to record the physical
   check, resale price if usable, and points. Check the second-hand listing.
4. Unlinked consultations require a demo RM10 deposit. Customers can pay from
   My bookings. A manager records any pending deposit refunds in Service bookings.

Sales reports attribute completed refunds to the original sale day in Malaysia
time. Original receipts retain the amount paid. Product rankings show gross
sales before discounts and returns. Refunds do not automatically put parts
back into sellable stock.

### Returns and refunds (demo)

The customer and staff Returns pages use a simulated request/review/refund flow.
Before enabling them against an existing database, review and apply
`database/migrations/007_return_requests.sql` once in DBeaver. Backend startup
intentionally skips creating this table automatically. Refund records do not
initiate a bank transfer or payment-provider refund.

## Demo readiness

Run `venv\Scripts\python.exe check_demo.py` from the backend directory after
starting both services. It checks local URLs, the active database schema,
Google and Gemini configuration, and SMTP login. It sends no messages and
never prints credentials. A successful login check still requires an inbox
test to confirm delivery. Keep the demo on localhost. Before publishing,
set the public HTTPS origins and Google callback for the deployment, configure
shared rate-limit storage, and use a production server.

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

## Second-hand listings and local sign-in

Install the current backend requirements and apply database/migrations/017_trade_in_photos.sql after the earlier migrations. Staff can open Inspection desk, record or reopen a walk-in, then choose a part photo. Accepted keeps the item off the shop. To publish, choose GOOD or FAIR, LISTED, a category and a positive price. Save & publish links one listing to the inspection. For older listed records with no link, reopen and save with a category. Only put shopper-facing information in the item name, condition description and photo.

For local Google sign-in, AUTH_BACKEND_URL must match the registered redirect origin. Append /api/auth/google/callback when registering the redirect in Google Cloud. If the local API uses a different port, run.py also listens for the callback on the configured loopback port. Resolve any port conflict before testing. Keep the client secret in the ignored backend environment file.
