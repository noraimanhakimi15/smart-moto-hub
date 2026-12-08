// Single place to talk to the Flask backend.
// While VITE_USE_MOCK=true, it returns mock data so the UI works without Flask running.
import * as mock from '../data/mock.js';

// Live API is the safe default so a fresh checkout never silently pretends to
// save data. Set VITE_USE_MOCK=true explicitly only for a mock-only demo.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const BASE = import.meta.env.VITE_API_BASE ?? '/api';
let mockBookings = [];
let mockOrders = [...mock.orders];
let mockOrderItems = [...mock.order_items];
let mockChatHistory = [];
let mockNotifications = [];
let mockReturns = [];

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
  '/bookings': mockBookings,
  '/order-items': mock.order_items,
  '/e-invoices': mock.e_invoices,
  '/faqs': mock.faqs,
  '/chat-logs': mock.chat_logs,
  '/trade-ins': mock.trade_ins,
  '/batch-orders': mock.batch_orders,
  '/emission-factors': mock.emission_factors,
};

export const api = {
  get: (path) => (USE_MOCK ? Promise.resolve(structuredClone(path === '/bookings' ? mockBookings : path === '/orders' ? mockOrders : path === '/order-items' ? mockOrderItems : path === '/returns' ? mockReturns : path === '/chatbot/history' ? mockChatHistory : path === '/notifications' ? mockNotifications : mockMap[path] ?? [])) : request('GET', path)),
  post: (path, body) => {
    if (!USE_MOCK) return request('POST', path, body);
    if (path === '/notifications/read-all') { mockNotifications = mockNotifications.map((row) => ({ ...row, read_at: row.read_at || new Date().toISOString() })); return Promise.resolve({ updated: true }); }
    const notificationRead = path.match(/^\/notifications\/(\d+)\/read$/);
    if (notificationRead) { let updated; mockNotifications = mockNotifications.map((row) => { if (Number(row.id) !== Number(notificationRead[1])) return row; updated = { ...row, read_at: new Date().toISOString() }; return updated; }); return Promise.resolve(structuredClone(updated)); }
    if (path === '/batch-orders/suggest') return Promise.resolve([]);
    const newReturn = path.match(/^\/orders\/(\d+)\/returns$/);
    if (newReturn) {
      const order = mockOrders.find((row) => Number(row.id) === Number(newReturn[1]));
      const item = mockOrderItems.find((row) => Number(row.id) === Number(body.order_item_id));
      const product = mock.products.find((row) => Number(row.id) === Number(item?.product_id));
      const row = { id: Date.now(), order_id: Number(newReturn[1]), customer_id: order?.customer_id, status: 'REQUESTED', refund_amount: 0, created_at: new Date().toISOString(), ...body, product_name: product?.name };
      mockReturns = [row, ...mockReturns];
      return Promise.resolve(structuredClone(row));
    }
    const posVoid = path.match(/^\/orders\/(\d+)\/void$/);
    if (posVoid) {
      let updated;
      mockOrders = mockOrders.map((row) => { if (Number(row.id) !== Number(posVoid[1])) return row; updated = { ...row, status: 'CANCELLED' }; return updated; });
      return Promise.resolve(structuredClone(updated));
    }
    if (path === '/bookings') {
      const row = { id: Date.now(), status: 'PENDING', staff_id: null, scheduled_at: null, duration_minutes: null, deposit_amount: body.order_id ? 0 : 10, deposit_status: body.order_id ? 'NOT_REQUIRED' : 'DUE', ...body, created_at: new Date().toISOString() };
      mockBookings = [...mockBookings, row];
      return Promise.resolve(structuredClone(row));
    }
    if (path === '/orders') {
      const customer = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
      const row = { id: Date.now(), customer_id: customer?.id ?? null, staff_id: null, order_type: 'ONLINE', status: 'PENDING', payment_method: 'FPX_SANDBOX', total_amount: 0, delivery_method: body.delivery_method ?? 'PICKUP', shipping_address: body.shipping_address ?? null, shipping_phone: body.shipping_phone ?? null, tracking_number: null, ...body, created_at: new Date().toISOString() };
      row.total_amount = (body.items ?? []).reduce((sum, item) => sum + Number(mock.products.find((product) => product.id === item.product_id)?.selling_price ?? 0) * Number(item.quantity), 0) + (row.delivery_method === 'COURIER' ? 10 : 0);
      mockOrders = [...mockOrders, row];
      mockOrderItems = [...mockOrderItems, ...(body.items ?? []).map((item, index) => ({ id: row.id + index, order_id: row.id, product_id: item.product_id, quantity: item.quantity, unit_price: Number(mock.products.find((product) => product.id === item.product_id)?.selling_price ?? 0), unit_cost: Number(mock.products.find((product) => product.id === item.product_id)?.cost_price ?? 0), selected_options: item.selected_options ?? {} }))];
      return Promise.resolve(structuredClone(row));
    }
    const paymentMatch = path.match(/^\/bookings\/(\d+)\/simulate-deposit$/);
    if (paymentMatch) {
      mockBookings = mockBookings.map((row) => Number(row.id) === Number(paymentMatch[1]) ? { ...row, deposit_status: 'PAID' } : row);
      return Promise.resolve({ booking: structuredClone(mockBookings.find((row) => Number(row.id) === Number(paymentMatch[1]))), payment: 'SIMULATED' });
    }
    const orderPayment = path.match(/^\/orders\/(\d+)\/simulate-payment$/);
    if (orderPayment) {
      let updated;
      mockOrders = mockOrders.map((row) => { if (Number(row.id) !== Number(orderPayment[1])) return row; updated = { ...row, status: 'PROCESSING' }; return updated; });
      return Promise.resolve({ order: structuredClone(updated), payment: 'SIMULATED' });
    }
    const orderCancel = path.match(/^\/orders\/(\d+)\/cancel$/);
    if (orderCancel) {
      let updated;
      mockOrders = mockOrders.map((row) => { if (Number(row.id) !== Number(orderCancel[1])) return row; updated = { ...row, status: 'CANCELLED' }; return updated; });
      return Promise.resolve(structuredClone(updated));
    }
    const returnRefund = path.match(/^\/returns\/(\d+)\/simulate-refund$/);
    if (returnRefund) {
      let updated;
      mockReturns = mockReturns.map((row) => { if (Number(row.id) !== Number(returnRefund[1])) return row; updated = { ...row, status: 'REFUNDED', refunded_at: new Date().toISOString() }; return updated; });
      return Promise.resolve({ return_request: structuredClone(updated), refund: 'SIMULATED' });
    }
    return Promise.resolve({ id: Date.now(), ...body });
  },
  put: (path, body) => {
    if (!USE_MOCK) return request('PUT', path, body);
    if (path.startsWith('/product-compatibility/')) {
      const product_id = Number(path.split('/').pop());
      return Promise.resolve((body.motorcycle_model_ids ?? []).map((motorcycle_model_id) => ({ product_id, motorcycle_model_id })));
    }
    const bookingMatch = path.match(/^\/bookings\/(\d+)\/decision$/);
    if (bookingMatch) {
      let updated;
      mockBookings = mockBookings.map((row) => {
        if (Number(row.id) !== Number(bookingMatch[1])) return row;
        updated = { ...row, ...body, staff_id: body.status === 'CONFIRMED' ? 2 : row.staff_id, scheduled_at: body.status === 'CONFIRMED' ? body.scheduled_at : null, deposit_status: body.status === 'REJECTED' && row.deposit_status === 'PAID' ? 'REFUND_PENDING' : row.deposit_status };
        return updated;
      });
      return Promise.resolve(structuredClone(updated));
    }
    const orderMatch = path.match(/^\/orders\/(\d+)$/);
    if (orderMatch) {
      let updated;
      mockOrders = mockOrders.map((row) => { if (Number(row.id) !== Number(orderMatch[1])) return row; updated = { ...row, ...body, shipped_at: body.status === 'SHIPPED' ? new Date().toISOString() : row.shipped_at, delivered_at: body.status === 'DELIVERED' ? new Date().toISOString() : row.delivered_at }; return updated; });
      return Promise.resolve(structuredClone(updated));
    }
    const returnDecision = path.match(/^\/returns\/(\d+)\/decision$/);
    if (returnDecision) {
      let updated;
      mockReturns = mockReturns.map((row) => {
        if (Number(row.id) !== Number(returnDecision[1])) return row;
        updated = { ...row, ...body, reviewed_at: new Date().toISOString(), refund_amount: body.status === 'APPROVED' ? Number(mockOrderItems.find((item) => Number(item.id) === Number(row.order_item_id))?.unit_price ?? 0) * row.quantity : 0 };
        return updated;
      });
      return Promise.resolve(structuredClone(updated));
    }
    return Promise.resolve(body);
  },
  del: (path) => (USE_MOCK ? Promise.resolve(null) : request('DELETE', path)),
};

// Module 4: chatbot uses compatibility and FAQ records from Flask.
export async function askChatbot({ message, history = [] }) {
  if (!USE_MOCK) return request('POST', '/chatbot/ask', { message, history });
  const lower = message.toLowerCase();
  const faq = mock.faqs.find((item) => item.is_active && item.question.toLowerCase().split(/\W+/).some((term) => term.length > 3 && lower.includes(term)));
  const model = mock.motorcycle_models.find((item) => lower.includes(item.model.toLowerCase()));
  const compatibleIds = model ? mock.product_compatibility.filter((row) => row.motorcycle_model_id === model.id).map((row) => row.product_id) : null;
  const terms = lower.split(/\W+/).filter((term) => term.length > 2);
  const matches = faq ? [] : mock.products.filter((product) => product.is_active && product.stock_qty > 0 && (!compatibleIds || compatibleIds.includes(product.id)) && terms.some((term) => `${product.name} ${product.description}`.toLowerCase().includes(term))).slice(0, 8);
  const reply = faq ? faq.answer : matches.length ? `I found these in-stock catalogue matches${model ? ` for ${model.brand} ${model.model}` : ''}. Check product details and confirm fitment with staff.` : 'I could not find a matching answer or in-stock product. Try adding your bike model and the part or problem you mean, or ask shop staff to confirm.';
  const customer = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
  if (customer) mockChatHistory.unshift({ id: Date.now(), user_id: customer.id, motorcycle_model_id: model?.id ?? null, question: message, response_text: reply, recommended_product_ids: matches.map((product) => product.id), created_at: new Date().toISOString() });
  return new Promise((resolve) => setTimeout(() => resolve({ reply, products: matches, provider: faq ? 'FAQ' : 'Catalogue search' }), 350));
}
