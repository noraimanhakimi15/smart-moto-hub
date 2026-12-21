// Single place to talk to the Flask backend.
// While VITE_USE_MOCK=true, it returns mock data so the UI works without Flask running.
import * as mock from '../data/mock.js';

// Live API is the safe default so a fresh checkout never silently pretends to
// save data. Set VITE_USE_MOCK=true explicitly only for a mock-only demo.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const BASE = import.meta.env.VITE_API_BASE ?? '/api';
let mockBookings = [];
const mockInvoices = [...mock.e_invoices];
let mockOrders = [...mock.orders];
let mockOrderItems = [...mock.order_items];
let mockChatHistory = [];
let mockNotifications = [];
let mockReturns = [];

const FORM_PAGES = new Set(['/users/login', '/users/register', '/users/verify-email', '/users/resend-verification', '/users/forgot-password', '/users/reset-password']);

async function request(method, path, body) {
  const token = sessionStorage.getItem('smh_token');
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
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
    if (token && res.status === 401 && token === sessionStorage.getItem('smh_token') && path !== '/users/login') {
      window.dispatchEvent(new Event('smh-session-ended'));
      payload.error = 'Your session ended. Please log in again.';
    }
    const error = new Error(payload.error ?? `${method} ${path} failed: ${res.status}`);
    error.status = res.status;
    error.code = payload.code;
    // Sign-in pages show their own message under the form; a second red banner only repeats it.
    if (!(res.status < 500 && FORM_PAGES.has(path))) window.dispatchEvent(new CustomEvent('smh-api-error', { detail: error.message }));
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
  '/e-invoices': mockInvoices,
  '/faqs': mock.faqs,
  '/chat-logs': mock.chat_logs,
  '/trade-ins': mock.trade_ins,
  '/batch-orders': mock.batch_orders,
  '/emission-factors': mock.emission_factors,
};

function mockMonthlyTarget() {
  const now = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 19);
  const month = now.slice(0, 7);
  const start = month + '-01T00:00:00';
  const previousEnd = new Date(Date.parse(start + 'Z') - 1).toISOString();
  const previousMonth = previousEnd.slice(0, 7);
  const previousStart = previousMonth + '-01T00:00:00';
  const comparable = now.slice(8, 10) > previousEnd.slice(8, 10) ? start : previousMonth + now.slice(7);
  function activity(from, to) {
    const inRange = date => date && date.replace(' ', 'T') >= from && date.replace(' ', 'T') < to;
    return {
      sales: mockOrders.filter(o => !['PENDING','CANCELLED'].includes(o.status) && inRange(o.created_at))
        .reduce((sum,o) => sum + Number(o.total_amount), 0),
      bookings: mockBookings.filter(b => ['CONFIRMED','COMPLETED'].includes(b.status) && inRange(b.scheduled_at)).length,
    };
  }
  return { month, previous_month: previousMonth, through: now.replace('T',' '),
    target: Number(sessionStorage.getItem('smh_demo_target_' + month)) || null,
    current: activity(start, now), previous: activity(previousStart, comparable), previous_full: activity(previousStart, start) };
}

function mockBriefing() {
  const low = mock.products.filter(p => p.is_active && p.stock_qty <= p.reorder_level).sort((a, b) => a.stock_qty - b.stock_qty);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const bookings = mockBookings.filter(b => b.status === 'CONFIRMED' && b.scheduled_at?.startsWith(day));
  return { day, low_count: low.length, stock_watch: low.slice(0, 5).map(p => ({
    id: p.id, name: p.name, quantity: p.stock_qty, reorder: p.reorder_level })),
    appointments: bookings.length, booked_minutes: bookings.reduce((sum,b) => sum + Number(b.duration_minutes || 0), 0),
    waiting_bookings: mockBookings.filter(b => b.status === 'PENDING').length,
    packing: mockOrders.filter(o => o.order_type === 'ONLINE' && ['PAID','PROCESSING'].includes(o.status)).length,
    uncollected: mockOrders.filter(o => o.status === 'READY_FOR_PICKUP').length,
    open_returns: mockReturns.filter(r => ['REQUESTED','APPROVED'].includes(r.status)).length };
}

function mockReport(path) {
  const params = new URLSearchParams(path.split('?')[1]);
  const user = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
  const orders = mockOrders.filter(o => {
    const day = o.created_at.slice(0, 10);
    return (user?.role_id !== 2 || o.staff_id === user.id) &&
      (!params.get('staff_id') || o.staff_id === Number(params.get('staff_id'))) &&
      (!params.get('channel') || o.order_type === params.get('channel')) &&
      (!params.get('status') || o.status === params.get('status')) &&
      (!params.get('date_from') || day >= params.get('date_from')) &&
      (!params.get('date_to') || day <= params.get('date_to'));
  });
  return { orders, items: mockOrderItems.filter(i => orders.some(o => o.id === i.order_id)),
    products: mock.products, staff: mock.users.filter(u => u.role_id === 2) };
}

function mockReceipt(path) {
  const id = Number(path.split('/').pop());
  const order = mockOrders.find(row => row.id === id);
  if (!order || ['PENDING', 'CANCELLED'].includes(order.status)) return {};
  const items = mockOrderItems.filter(item => item.order_id === id).map(item => ({
    name: mock.products.find(p => p.id === item.product_id)?.name, options: item.selected_options,
    quantity: item.quantity, unit_price: item.unit_price,
  }));
  return { receipt_no: `R-${String(id).padStart(6, '0')}`, order_id: id, order_date: order.created_at,
    total: order.total_amount, payment_method: order.payment_method, items };
}

function mockIssueInvoice(order) {
  if (!order?.invoice_request || mockInvoices.some(invoice => invoice.order_id === order.id)) return;
  mockInvoices.push({ id: order.id, order_id: order.id, invoice_no: `INV-${order.id}`,
    buyer_name: order.invoice_request.name, buyer_tin: order.invoice_request.tin,
    issued_at: new Date().toISOString(), status: 'ISSUED (sandbox)', tax_amount: 0, total_incl_tax: order.total_amount });
}

export const api = {
  get: (path) => (USE_MOCK ? Promise.resolve(structuredClone(path === '/owner/monthly-target' ? mockMonthlyTarget() : path === '/owner/briefing' ? mockBriefing() : path.startsWith('/sales-report/data?') ? mockReport(path) : path.startsWith('/receipts/') ? mockReceipt(path) : path === '/bookings' ? mockBookings : path === '/orders' ? mockOrders : path === '/order-items' ? mockOrderItems : path === '/returns' ? mockReturns : path === '/chatbot/history' ? mockChatHistory : path === '/notifications' ? mockNotifications : mockMap[path] ?? [])) : request('GET', path)),
  post: (path, body) => {
    if (!USE_MOCK) return request('POST', path, body);
    if (path === '/users/forgot-password' || path === '/users/reset-password') {
      return Promise.reject(new Error('Email recovery requires the live backend. This demo is using mock accounts.'));
    }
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
      if (row.order_type === 'POS') {
        row.status = 'COMPLETED';
        row.staff_id = customer?.id;
        row.customer_id = null;
        mockIssueInvoice(row);
      }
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
      mockIssueInvoice(updated);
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
    if (path === '/owner/monthly-target') {
      const user = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
      if (user?.role_id !== 4) return Promise.reject(new Error('Boss access required.'));
      sessionStorage.setItem('smh_demo_target_' + body.month, body.amount);
      return Promise.resolve(mockMonthlyTarget());
    }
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
