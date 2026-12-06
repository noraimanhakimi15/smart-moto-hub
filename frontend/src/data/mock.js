// Mock data — field names match the MySQL ERD (smart_moto_hub) 1:1
// so swapping to the Flask API later needs no renaming.
// Tables marked "NOT IN ERD YET" are placeholders the team still needs to design.

export const roles = [
  { id: 1, name: 'manager' },
  { id: 2, name: 'staff' },
  { id: 3, name: 'customer' },
  { id: 4, name: 'boss' },
];

export const users = [
  { id: 1, role_id: 1, full_name: 'Owner X-One', email: 'admin@xone.my', phone: '012-3456789', is_active: 1, created_at: '2026-09-28 10:00', updated_at: '2026-10-01 09:12' },
  { id: 2, role_id: 2, full_name: 'Hafiz Staff', email: 'hafiz@xone.my', phone: '013-2223344', is_active: 1, created_at: '2026-09-29 11:30', updated_at: '2026-09-29 11:30' },
  { id: 3, role_id: 2, full_name: 'Amir Staff', email: 'amir@xone.my', phone: '017-8889900', is_active: 0, created_at: '2026-09-30 14:00', updated_at: '2026-10-20 16:40' },
  { id: 4, role_id: 3, full_name: 'Danial Customer', email: 'danial@gmail.com', phone: '011-5556677', is_active: 1, created_at: '2026-10-05 20:15', updated_at: '2026-10-05 20:15' },
  { id: 5, role_id: 3, full_name: 'Mei Ling', email: 'meiling@gmail.com', phone: '016-1112233', is_active: 1, created_at: '2026-10-11 08:45', updated_at: '2026-10-11 08:45' },
  { id: 6, role_id: 4, full_name: 'X-One Boss', email: 'boss@xone.my', phone: '012-0000000', is_active: 1, created_at: '2026-10-12 09:00', updated_at: '2026-10-12 09:00' },
];

export const categories = [
  { id: 1, name: 'Sprocket & Chain', description: 'Drive chain kits, front/rear sprockets' },
  { id: 2, name: 'Brake', description: 'Pads, discs, calipers' },
  { id: 3, name: 'Exhaust', description: 'Performance exhaust systems' },
  { id: 4, name: 'Engine Oil', description: 'Lubricants and additives' },
  { id: 5, name: 'Tyre', description: 'Front and rear tyres' },
];

export const suppliers = [
  { id: 1, name: 'Sinar Moto Parts Sdn Bhd', contact_person: 'Mr Lim', phone: '06-2831122', email: 'sales@sinarmoto.my', address: 'Ayer Keroh, Melaka', lead_time_days: 3, is_active: 1 },
  { id: 2, name: 'Racing Boy Distributor', contact_person: 'Ms Aida', phone: '03-77889900', email: 'order@rbdist.my', address: 'Shah Alam, Selangor', lead_time_days: 5, is_active: 1 },
  { id: 3, name: 'Motul Malaysia Agent', contact_person: 'Mr Ravi', phone: '07-3334455', email: 'ravi@motulagent.my', address: 'Johor Bahru, Johor', lead_time_days: 4, is_active: 1 },
];

export const motorcycle_models = [
  { id: 1, brand: 'Yamaha', model: 'Y15ZR', engine_cc: 150, year_from: 2015, year_to: 2024 },
  { id: 2, brand: 'Honda', model: 'RS150R', engine_cc: 150, year_from: 2016, year_to: 2023 },
  { id: 3, brand: 'Honda', model: 'Wave 125', engine_cc: 125, year_from: 2012, year_to: null },
  { id: 4, brand: 'Yamaha', model: 'LC135', engine_cc: 135, year_from: 2006, year_to: 2022 },
  { id: 5, brand: 'Kawasaki', model: 'Ninja 250', engine_cc: 250, year_from: 2013, year_to: 2025 },
];

export const products = [
  { id: 1, sku: 'SPK-Y15-428', name: 'Sprocket Set 428 (14T/42T)', description: 'Steel sprocket set', category_id: 1, supplier_id: 1, cost_price: 55.0, selling_price: 89.0, stock_qty: 12, reorder_level: 5, image_url: '', is_active: 1 },
  { id: 2, sku: 'CHN-428-130', name: 'Chain 428H 130L', description: 'Heavy duty chain', category_id: 1, supplier_id: 1, cost_price: 38.0, selling_price: 65.0, stock_qty: 3, reorder_level: 6, image_url: '', is_active: 1 },
  { id: 3, sku: 'BRK-RS-PAD', name: 'Brake Pad Front RS150', description: 'Semi-metallic pad', category_id: 2, supplier_id: 2, cost_price: 18.0, selling_price: 35.0, stock_qty: 20, reorder_level: 8, image_url: '', is_active: 1 },
  { id: 4, sku: 'EXH-RB-Y15', name: 'Racing Boy Exhaust Y15ZR', description: 'Full system exhaust', category_id: 3, supplier_id: 2, cost_price: 420.0, selling_price: 599.0, stock_qty: 2, reorder_level: 2, image_url: '', is_active: 1 },
  { id: 5, sku: 'OIL-MTL-10W40', name: 'Motul 5100 10W40 1L', description: 'Semi-synthetic', category_id: 4, supplier_id: 3, cost_price: 24.0, selling_price: 38.0, stock_qty: 40, reorder_level: 15, image_url: '', is_active: 1 },
  { id: 6, sku: 'TYR-70-90-17', name: 'Tyre 70/90-17 Front', description: 'Tubeless', category_id: 5, supplier_id: 1, cost_price: 70.0, selling_price: 115.0, stock_qty: 0, reorder_level: 4, image_url: '', is_active: 1 },
  { id: 7, sku: 'BRK-WV-SHOE', name: 'Brake Shoe Rear Wave 125', description: 'OEM grade', category_id: 2, supplier_id: 1, cost_price: 9.0, selling_price: 18.0, stock_qty: 25, reorder_level: 10, image_url: '', is_active: 1 },
  { id: 8, sku: 'SPK-NJ-520', name: 'Sprocket Set 520 Ninja 250', description: 'Steel sprocket set', category_id: 1, supplier_id: 2, cost_price: 110.0, selling_price: 175.0, stock_qty: 4, reorder_level: 3, image_url: '', is_active: 1 },
];

export const product_compatibility = [
  { product_id: 1, motorcycle_model_id: 1 },
  { product_id: 1, motorcycle_model_id: 4 },
  { product_id: 2, motorcycle_model_id: 1 },
  { product_id: 2, motorcycle_model_id: 2 },
  { product_id: 2, motorcycle_model_id: 4 },
  { product_id: 3, motorcycle_model_id: 2 },
  { product_id: 4, motorcycle_model_id: 1 },
  { product_id: 5, motorcycle_model_id: 1 },
  { product_id: 5, motorcycle_model_id: 2 },
  { product_id: 5, motorcycle_model_id: 3 },
  { product_id: 5, motorcycle_model_id: 4 },
  { product_id: 6, motorcycle_model_id: 3 },
  { product_id: 7, motorcycle_model_id: 3 },
  { product_id: 8, motorcycle_model_id: 5 },
];

export const stock_movements = [
  { id: 1, product_id: 5, user_id: 1, movement_type: 'IN', quantity: 24, reference: 'PO-SINAR-0012', note: 'Monthly restock', created_at: '2026-10-28 09:10' },
  { id: 2, product_id: 2, user_id: 2, movement_type: 'OUT', quantity: 2, reference: 'ORD-1003', note: 'POS sale', created_at: '2026-10-30 15:22' },
  { id: 3, product_id: 6, user_id: 2, movement_type: 'OUT', quantity: 1, reference: 'ORD-1004', note: 'Online order', created_at: '2026-10-31 11:05' },
  { id: 4, product_id: 3, user_id: 1, movement_type: 'ADJUST', quantity: 1, reference: 'STOCKTAKE-OCT', note: 'Damaged unit', created_at: '2026-11-01 17:40' },
];

export const orders = [
  { id: 1001, customer_id: null, staff_id: 2, order_type: 'POS', status: 'COMPLETED', payment_method: 'CASH', total_amount: 154.0, created_at: '2026-10-29 10:12' },
  { id: 1002, customer_id: 4, staff_id: null, order_type: 'ONLINE', status: 'PAID', payment_method: 'FPX', total_amount: 599.0, created_at: '2026-10-29 21:40' },
  { id: 1003, customer_id: null, staff_id: 2, order_type: 'POS', status: 'COMPLETED', payment_method: 'DUITNOW', total_amount: 130.0, created_at: '2026-10-30 15:22' },
  { id: 1004, customer_id: 5, staff_id: null, order_type: 'ONLINE', status: 'PENDING', payment_method: 'FPX', total_amount: 115.0, created_at: '2026-10-31 11:05' },
  { id: 1005, customer_id: null, staff_id: 2, order_type: 'POS', status: 'CANCELLED', payment_method: 'CASH', total_amount: 38.0, created_at: '2026-11-01 12:00' },
];

export const order_items = [
  { id: 1, order_id: 1001, product_id: 1, quantity: 1, unit_price: 89.0, unit_cost: 55.0 },
  { id: 2, order_id: 1001, product_id: 2, quantity: 1, unit_price: 65.0, unit_cost: 38.0 },
  { id: 3, order_id: 1002, product_id: 4, quantity: 1, unit_price: 599.0, unit_cost: 420.0 },
  { id: 4, order_id: 1003, product_id: 2, quantity: 2, unit_price: 65.0, unit_cost: 38.0 },
  { id: 5, order_id: 1004, product_id: 6, quantity: 1, unit_price: 115.0, unit_cost: 70.0 },
  { id: 6, order_id: 1005, product_id: 5, quantity: 1, unit_price: 38.0, unit_cost: 24.0 },
];

// ---------- NOT IN ERD YET (placeholders for the team to design) ----------

// Module 1 — audit_logs
export const audit_logs = [
  { id: 1, user_id: 1, action: 'UPDATE', entity: 'users', entity_id: 3, detail: 'Deactivated staff account', created_at: '2026-10-20 16:40' },
  { id: 2, user_id: 2, action: 'CREATE', entity: 'orders', entity_id: 1003, detail: 'POS sale RM130.00', created_at: '2026-10-30 15:22' },
  { id: 3, user_id: 1, action: 'LOGIN', entity: 'auth', entity_id: null, detail: 'Admin login', created_at: '2026-11-02 08:55' },
];

// Module 3 — e_invoices (MyInvois-aligned fields, sandbox only)
export const e_invoices = [
  { id: 1, order_id: 1001, invoice_no: 'INV-2026-0001', buyer_name: 'General Public', buyer_tin: 'EI00000000010', total_excl_tax: 154.0, tax_amount: 0, total_incl_tax: 154.0, status: 'VALID (sandbox)', issued_at: '2026-10-29 10:12' },
  { id: 2, order_id: 1002, invoice_no: 'INV-2026-0002', buyer_name: 'Danial Customer', buyer_tin: 'IG12345678090', total_excl_tax: 599.0, tax_amount: 0, total_incl_tax: 599.0, status: 'VALID (sandbox)', issued_at: '2026-10-29 21:41' },
  { id: 3, order_id: 1003, invoice_no: 'INV-2026-0003', buyer_name: 'General Public', buyer_tin: 'EI00000000010', total_excl_tax: 130.0, tax_amount: 0, total_incl_tax: 130.0, status: 'VALID (sandbox)', issued_at: '2026-10-30 15:22' },
];

// Module 4 — faqs + chat_logs
export const faqs = [
  { id: 1, question: 'Do you install parts?', answer: 'Yes, installation is available at the shop. Labour charges depend on the part.', is_active: 1 },
  { id: 2, question: 'Opening hours?', answer: 'Mon–Sat, 10am–7pm. Closed Sunday.', is_active: 1 },
  { id: 3, question: 'Can I return a wrong part?', answer: 'Unused parts in original packaging can be exchanged within 7 days.', is_active: 1 },
];
export const chat_logs = [
  { id: 1, user_id: 4, motorcycle_model_id: 1, question: 'Sprocket mana fit Y15 saya?', recommended_product_ids: [1], flagged_wrong: 0, created_at: '2026-10-29 21:30' },
  { id: 2, user_id: 5, motorcycle_model_id: 3, question: 'Tayar depan Wave 125 budget bawah RM120', recommended_product_ids: [6], flagged_wrong: 0, created_at: '2026-10-31 10:58' },
  { id: 3, user_id: null, motorcycle_model_id: 2, question: 'Exhaust untuk RS150?', recommended_product_ids: [], flagged_wrong: 1, created_at: '2026-11-01 19:12' },
];

// Module 5 — trade_ins, batch_orders, emission_factors
export const trade_ins = [
  { id: 1, product_desc: 'Used sprocket set (steel)', material: 'Steel', weight_kg: 1.2, customer_id: 4, created_at: '2026-10-29' },
  { id: 2, product_desc: 'Old exhaust (stainless)', material: 'Stainless steel', weight_kg: 4.5, customer_id: 4, created_at: '2026-10-29' },
  { id: 3, product_desc: 'Worn brake discs', material: 'Cast iron', weight_kg: 2.0, customer_id: null, created_at: '2026-11-01' },
];
export const emission_factors = [
  { id: 1, name: 'Van delivery (diesel)', unit: 'kg CO2e / trip', value: 6.8, source: 'Editable — cite source in report' },
  { id: 2, name: 'Paper receipt', unit: 'g per receipt', value: 2.5, source: 'Editable — cite source in report' },
];
export const batch_orders = [
  { id: 1, supplier_id: 1, product_ids: [2, 6], separate_trips: 2, batched_trips: 1, status: 'SUGGESTED' },
  { id: 2, supplier_id: 2, product_ids: [4, 8], separate_trips: 2, batched_trips: 1, status: 'APPROVED' },
];
