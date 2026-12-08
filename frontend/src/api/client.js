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
let mockPayments = [];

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
  get: (path) => {
    if (!USE_MOCK) return request('GET', path);
    if (path === '/payments/sandbox/banks') return Promise.resolve([
      { code: 'MAYBANK', label: 'Maybank2u' },
      { code: 'CIMB', label: 'CIMB Clicks' },
      { code: 'PUBLIC_BANK', label: 'Public Bank' },
      { code: 'RHB', label: 'RHB' },
      { code: 'BANK_ISLAM', label: 'Bank Islam' },
      { code: 'BSN', label: 'BSN' },
    ]);
    const paymentMatch = path.match(/^\/payments\/(\d+)$/);
    if (paymentMatch) {
      const customer = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
      const payment = mockPayments.find((row) => Number(row.id) === Number(paymentMatch[1]) && row.user_id === customer?.id);
      return payment ? Promise.resolve(structuredClone(payment)) : Promise.reject(new Error('Payment not found.'));
    }
    return Promise.resolve(structuredClone(path === '/bookings' ? mockBookings : path === '/orders' ? mockOrders : path === '/order-items' ? mockOrderItems : path === '/returns' ? mockReturns : path === '/chatbot/history' ? mockChatHistory : path === '/notifications' ? mockNotifications : mockMap[path] ?? []));
  },
  post: (path, body) => {
    if (!USE_MOCK) return request('POST', path, body);
    if (path === '/notifications/read-all') { mockNotifications = mockNotifications.map((row) => ({ ...row, read_at: row.read_at || new Date().toISOString() })); return Promise.resolve({ updated: true }); }
    const notificationRead = path.match(/^\/notifications\/(\d+)\/read$/);
    if (notificationRead) { let updated; mockNotifications = mockNotifications.map((row) => { if (Number(row.id) !== Number(notificationRead[1])) return row; updated = { ...row, read_at: new Date().toISOString() }; return updated; }); return Promise.resolve(structuredClone(updated)); }
    if (path === '/users/forgot-password') return Promise.resolve({ message: 'If an active account uses that email, a password reset link will be sent shortly.' });
    if (path === '/users/reset-password') {
      if (!body?.token || !body?.password) return Promise.reject(new Error('This password reset link is invalid or has expired.'));
      return Promise.resolve({ message: 'Password updated. You can now sign in.' });
    }
    if (path === '/batch-orders/suggest') return Promise.resolve([]);
    if (path === '/payments/sandbox') {
      const customer = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
      let target = null;
      if (body.target_type === 'ORDER') {
        target = mockOrders.find((row) => Number(row.id) === Number(body.target_id) && row.customer_id === customer?.id && row.order_type === 'ONLINE' && row.status === 'PENDING');
      } else if (body.target_type === 'BOOKING_DEPOSIT') {
        target = mockBookings.find((row) => Number(row.id) === Number(body.target_id) && row.customer_id === customer?.id && row.status === 'PENDING' && row.deposit_status === 'DUE');
      }
      if (!target) return Promise.reject(new Error('This order or booking is not available for payment.'));
      if (!['MAYBANK', 'CIMB', 'PUBLIC_BANK', 'RHB', 'BANK_ISLAM', 'BSN'].includes(body.bank_code)) return Promise.reject(new Error('Choose a supported FPX sandbox bank.'));
      const isOrder = body.target_type === 'ORDER';
      const pending = mockPayments.find((row) => row.status === 'PENDING' && (isOrder ? row.order_id === target.id : row.booking_id === target.id));
      if (pending?.bank_code === body.bank_code) return Promise.resolve(structuredClone(pending));
      if (pending) {
        pending.status = 'CANCELLED';
        pending.failure_reason = 'Replaced with a new bank selection';
        pending.completed_at = new Date().toISOString();
      }
      const payment = {
        id: mockPayments.reduce((nextId, row) => Math.max(nextId, row.id), 0) + 1,
        user_id: customer.id,
        order_id: isOrder ? target.id : null,
        booking_id: isOrder ? null : target.id,
        provider: 'FPX_SANDBOX',
        bank_code: body.bank_code,
        amount: isOrder ? target.total_amount : target.deposit_amount,
        currency: 'MYR',
        status: 'PENDING',
        gateway_reference: `SMH-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
        failure_reason: null,
        created_at: new Date().toISOString(),
        completed_at: null,
      };
      mockPayments = [...mockPayments, payment];
      return Promise.resolve(structuredClone(payment));
    }
    const sandboxResult = path.match(/^\/payments\/(\d+)\/sandbox-result$/);
    if (sandboxResult) {
      const customer = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
      const payment = mockPayments.find((row) => Number(row.id) === Number(sandboxResult[1]) && row.user_id === customer?.id);
      if (!payment) return Promise.reject(new Error('Payment not found.'));
      if (!['SUCCEEDED', 'FAILED', 'CANCELLED'].includes(body.result)) return Promise.reject(new Error('Choose a valid sandbox payment result.'));
      if (payment.status !== 'PENDING') {
        return payment.status === body.result ? Promise.resolve({ payment: structuredClone(payment) }) : Promise.reject(new Error('This payment attempt has already finished.'));
      }
      let failureReason = null;
      let paidOrder = null;
      let paidBooking = null;
      if (body.result === 'SUCCEEDED' && payment.order_id) {
        const order = mockOrders.find((row) => row.id === payment.order_id && row.customer_id === customer?.id && row.status === 'PENDING');
        if (!order) failureReason = 'This order is no longer payable';
        else {
          const items = mockOrderItems.filter((row) => row.order_id === order.id);
          const required = new Map();
          items.forEach((item) => required.set(item.product_id, (required.get(item.product_id) ?? 0) + item.quantity));
          const products = [...required].map(([id, quantity]) => ({ product: mock.products.find((row) => row.id === id && row.is_active), quantity }));
          if (!products.length || products.some(({ product, quantity }) => !product || product.stock_qty < quantity)) failureReason = 'One or more products no longer have enough stock';
          else {
            products.forEach(({ product, quantity }) => { product.stock_qty -= quantity; });
            mockOrders = mockOrders.map((row) => {
              if (row.id !== order.id) return row;
              paidOrder = { ...row, status: 'PROCESSING' };
              return paidOrder;
            });
          }
        }
      } else if (body.result === 'SUCCEEDED' && payment.booking_id) {
        const booking = mockBookings.find((row) => row.id === payment.booking_id && row.customer_id === customer?.id && row.status === 'PENDING' && row.deposit_status === 'DUE');
        if (!booking) failureReason = 'This booking deposit is no longer payable';
        else mockBookings = mockBookings.map((row) => {
          if (row.id !== booking.id) return row;
          paidBooking = { ...row, deposit_status: 'PAID' };
          return paidBooking;
        });
      }
      payment.status = failureReason ? 'FAILED' : body.result;
      if (failureReason) payment.failure_reason = failureReason;
      else if (body.result === 'FAILED') payment.failure_reason = 'Sandbox bank declined the authorization';
      else if (body.result === 'CANCELLED') payment.failure_reason = 'Customer cancelled the authorization';
      else payment.failure_reason = null;
      payment.completed_at = new Date().toISOString();
      return Promise.resolve({
        payment: structuredClone(payment),
        ...(paidOrder ? { order: structuredClone(paidOrder) } : {}),
        ...(paidBooking ? { booking: structuredClone(paidBooking) } : {}),
      });
    }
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
      const customer = JSON.parse(sessionStorage.getItem('smh_user') || 'null');
      const row = { id: Date.now(), customer_id: customer?.id ?? null, status: 'PENDING', staff_id: null, scheduled_at: null, duration_minutes: null, deposit_amount: body.order_id ? 0 : 10, deposit_status: body.order_id ? 'NOT_REQUIRED' : 'DUE', ...body, created_at: new Date().toISOString() };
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
    const orderCancel = path.match(/^\/orders\/(\d+)\/cancel$/);
    if (orderCancel) {
      let updated;
      mockOrders = mockOrders.map((row) => { if (Number(row.id) !== Number(orderCancel[1])) return row; updated = { ...row, status: 'CANCELLED' }; return updated; });
      mockPayments.forEach((payment) => {
        if (payment.order_id === Number(orderCancel[1]) && payment.status === 'PENDING') {
          payment.status = 'CANCELLED';
          payment.failure_reason = 'Customer cancelled the pending order';
          payment.completed_at = new Date().toISOString();
        }
      });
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

export async function completeSandboxPayment(targetType, targetId) {
  const attempt = await api.post('/payments/sandbox', {
    target_type: targetType,
    target_id: targetId,
    bank_code: 'MAYBANK',
  });
  const result = await api.post(`/payments/${attempt.id}/sandbox-result`, { result: 'SUCCEEDED' });
  if (result.payment?.status !== 'SUCCEEDED') {
    throw new Error(result.payment?.failure_reason || 'The sandbox payment could not be completed.');
  }
  return result;
}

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
