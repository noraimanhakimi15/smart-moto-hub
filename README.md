# Smart Moto-Hub

AI-powered web POS, e-commerce and green analytics system for X-One Motorsport.
Workshop 2 (BITU 3923) - Group 2 - Track 2: SME 4.0 & Green Transition.

## Modules
| # | Module | Owner |
|---|--------|-------|
| 1 | User & Staff Management | Nor Aiman Hakimi |
| 2 | Inventory & Stock Management | Nor Aiman Hakimi |
| 3 | Sales, POS, e-Invoicing & Online Store | Irfan Afham |
| 4 | AI Technical Consultation Chatbot | Rizat |
| 5 | Green Analytics, AI Finance Insights & Supplier Batching | Koh Hau Rui |

## Run the backend
```
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env      (then fill in your own values)
python run.py
```
Test: http://localhost:5000/api/users/ping

## Run the frontend
```
cd frontend
npm install
npm run dev
```

## Git rules
- Never push directly to `main`.
- Branch from `develop`: `feature/m<number>-<task>`
- Open a Pull Request into `develop` and get 1 review.
- Never commit `.env` or API keys.