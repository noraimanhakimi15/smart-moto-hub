// Single place to talk to the Flask backend.
// While VITE_USE_MOCK=true, it returns mock data so the UI works without Flask running.
import * as mock from '../data/mock.js';

const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') === 'true';
const USE_CHATBOT_MOCK = (import.meta.env.VITE_CHATBOT_USE_MOCK ?? String(USE_MOCK)) === 'true';
const BASE = import.meta.env.VITE_API_BASE ?? '/api';

async function request(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} failed: ${res.status}`);
  return res.status === 204 ? null : res.json();
}

// Map of Flask endpoints -> mock table. Keep these names when writing Flask routes.
const mockMap = {
  '/users': mock.users,
  '/roles': mock.roles,
  '/audit-logs': mock.audit_logs,
  '/products': mock.products,
  '/categories': mock.categories,
  '/suppliers': mock.suppliers,
  '/motorcycle-models': mock.motorcycle_models,
  '/product-compatibility': mock.product_compatibility,
  '/stock-movements': mock.stock_movements,
  '/orders': mock.orders,
  '/order-items': mock.order_items,
  '/e-invoices': mock.e_invoices,
  '/faqs': mock.faqs,
  '/chat-logs': mock.chat_logs,
  '/trade-ins': mock.trade_ins,
  '/batch-orders': mock.batch_orders,
  '/emission-factors': mock.emission_factors,
};

export const api = {
  get: (path) => (USE_MOCK ? Promise.resolve(structuredClone(mockMap[path] ?? [])) : request('GET', path)),
  post: (path, body) => (USE_MOCK ? Promise.resolve({ id: Date.now(), ...body }) : request('POST', path, body)),
  put: (path, body) => (USE_MOCK ? Promise.resolve(body) : request('PUT', path, body)),
  del: (path) => (USE_MOCK ? Promise.resolve(null) : request('DELETE', path)),
};

// Module 4: chatbot. In real mode Flask calls Gemini and restricts answers to DB results.
export async function askChatbot({ motorcycle_model_id, budget, message, history = [] }) {
  if (!USE_CHATBOT_MOCK) {
    return request('POST', '/chatbot/ask', {
      motorcycle_model_id,
      budget,
      message,
      history,
    });
  }
  const ids = mock.product_compatibility.filter((c) => c.motorcycle_model_id === Number(motorcycle_model_id)).map((c) => c.product_id);
  const matches = mock.products.filter((p) => ids.includes(p.id) && p.stock_qty > 0 && (!budget || p.selling_price <= Number(budget)));
  const model = mock.motorcycle_models.find((m) => m.id === Number(motorcycle_model_id));
  const reply = matches.length
    ? `For your ${model.brand} ${model.model}, these parts are compatible and in stock:`
    : `Sorry, no compatible in-stock parts found for ${model?.brand ?? ''} ${model?.model ?? ''}${budget ? ` under RM${budget}` : ''}. Staff will follow up.`;
  return new Promise((r) => setTimeout(() => r({ reply, products: matches }), 500));
}
