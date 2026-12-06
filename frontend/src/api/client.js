// Single place to talk to the Flask backend.
// While VITE_USE_MOCK=true, it returns mock data so the UI works without Flask running.
import * as mock from '../data/mock.js';

// Live API is the safe default so a fresh checkout never silently pretends to
// save data. Set VITE_USE_MOCK=true explicitly only for a mock-only demo.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const BASE = import.meta.env.VITE_API_BASE ?? '/api';

async function request(method, path, body) {
  const token = sessionStorage.getItem('smh_token');
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    const error = new Error('Cannot reach the Smart Moto-Hub API. Check that the Flask backend is running.');
    window.dispatchEvent(new CustomEvent('smh-api-error', { detail: error.message }));
    throw error;
  }
  if (res.status === 204) return null;
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(payload.error ?? `${method} ${path} failed: ${res.status}`);
    window.dispatchEvent(new CustomEvent('smh-api-error', { detail: error.message }));
    throw error;
  }
  return payload;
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
  post: (path, body) => (USE_MOCK
    ? Promise.resolve(path === '/batch-orders/suggest' ? [] : { id: Date.now(), ...body })
    : request('POST', path, body)),
  put: (path, body) => {
    if (!USE_MOCK) return request('PUT', path, body);
    if (path.startsWith('/product-compatibility/')) {
      const product_id = Number(path.split('/').pop());
      return Promise.resolve((body.motorcycle_model_ids ?? []).map((motorcycle_model_id) => ({ product_id, motorcycle_model_id })));
    }
    return Promise.resolve(body);
  },
  del: (path) => (USE_MOCK ? Promise.resolve(null) : request('DELETE', path)),
};

// Module 4: chatbot uses compatibility and FAQ records from Flask.
export async function askChatbot({ motorcycle_model_id, budget, message }) {
  if (!USE_MOCK) return request('POST', '/chatbot/ask', { motorcycle_model_id, budget, message });
  const ids = mock.product_compatibility.filter((c) => c.motorcycle_model_id === Number(motorcycle_model_id)).map((c) => c.product_id);
  const matches = mock.products.filter((p) => ids.includes(p.id) && p.stock_qty > 0 && (!budget || p.selling_price <= Number(budget)));
  const model = mock.motorcycle_models.find((m) => m.id === Number(motorcycle_model_id));
  const reply = matches.length
    ? `For your ${model.brand} ${model.model}, these parts are compatible and in stock:`
    : `Sorry, no compatible in-stock parts found for ${model?.brand ?? ''} ${model?.model ?? ''}${budget ? ` under RM${budget}` : ''}. Staff will follow up.`;
  return new Promise((r) => setTimeout(() => r({ reply, products: matches }), 500));
}
