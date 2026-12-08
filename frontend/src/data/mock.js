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
  { id: 6, name: 'Electrical', description: 'Electrical, lighting and starting parts' },
  { id: 7, name: 'Accessories', description: 'Motorcycle controls and accessories' },
  { id: 8, name: 'Transmission', description: 'Clutch and transmission parts' },
  { id: 9, name: 'Wheels & Rims', description: 'Wheels, rims and wheel accessories' },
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
  { id: 6, brand: 'Yamaha', model: 'Y16ZR', engine_cc: 155, year_from: 2021, year_to: null },
  { id: 7, brand: 'Yamaha', model: 'Y125ZR', engine_cc: 125, year_from: 2000, year_to: null },
  { id: 8, brand: 'Honda', model: 'EX5 Dream', engine_cc: 100, year_from: 2004, year_to: null },
  { id: 9, brand: 'Yamaha', model: 'NMAX', engine_cc: 155, year_from: 2015, year_to: null },
  { id: 10, brand: 'Yamaha', model: 'NVX', engine_cc: 155, year_from: 2017, year_to: null },
  { id: 11, brand: 'Honda', model: 'Vario 160', engine_cc: 160, year_from: 2022, year_to: null },
  { id: 12, brand: 'Honda', model: 'ADV 160', engine_cc: 160, year_from: 2022, year_to: null },
  { id: 13, brand: 'Yamaha', model: 'XMAX', engine_cc: 250, year_from: 2017, year_to: null },
  { id: 14, brand: 'Kawasaki', model: 'ZX25R', engine_cc: 250, year_from: 2020, year_to: null },
  { id: 15, brand: 'Kawasaki', model: 'KLX150', engine_cc: 150, year_from: 2009, year_to: null },
];

export const products = [
  { id: 1, sku: 'SPK-Y15-428', name: 'Sprocket Set 428 (14T/42T)', description: 'Steel sprocket set with selectable bike fitment and tooth ratio.', category_id: 1, supplier_id: 1, cost_price: 55.0, selling_price: 89.0, stock_qty: 12, reorder_level: 5, image_url: '', catalog_source: 'X-One demo catalog', variant_options: { 'Motorcycle model': ['Y15ZR', 'LC135'], 'Tooth set': ['14/42'] }, is_active: 1 },
  { id: 2, sku: 'CHN-428-130', name: 'Chain 428H 130L', description: 'Heavy duty chain', category_id: 1, supplier_id: 1, cost_price: 38.0, selling_price: 65.0, stock_qty: 3, reorder_level: 6, image_url: '', is_active: 1 },
  { id: 3, sku: 'BRK-RS-PAD', name: 'Brake Pad Front RS150', description: 'Semi-metallic pad', category_id: 2, supplier_id: 2, cost_price: 18.0, selling_price: 35.0, stock_qty: 20, reorder_level: 8, image_url: '', is_active: 1 },
  { id: 4, sku: 'EXH-RB-Y15', name: 'Racing Boy Exhaust Y15ZR', description: 'Full system exhaust', category_id: 3, supplier_id: 2, cost_price: 420.0, selling_price: 599.0, stock_qty: 2, reorder_level: 2, image_url: '', is_active: 1 },
  { id: 5, sku: 'OIL-MTL-10W40', name: 'Motul 5100 10W40 1L', description: 'Semi-synthetic', category_id: 4, supplier_id: 3, cost_price: 24.0, selling_price: 38.0, stock_qty: 40, reorder_level: 15, image_url: '', is_active: 1 },
  { id: 6, sku: 'TYR-70-90-17', name: 'Tyre 70/90-17 Front', description: 'Tubeless', category_id: 5, supplier_id: 1, cost_price: 70.0, selling_price: 115.0, stock_qty: 0, reorder_level: 4, image_url: '', is_active: 1 },
  { id: 7, sku: 'BRK-WV-SHOE', name: 'Brake Shoe Rear Wave 125', description: 'OEM grade', category_id: 2, supplier_id: 1, cost_price: 9.0, selling_price: 18.0, stock_qty: 25, reorder_level: 10, image_url: '', is_active: 1 },
  { id: 8, sku: 'SPK-NJ-520', name: 'Sprocket Set 520 Ninja 250', description: 'Steel sprocket set', category_id: 1, supplier_id: 2, cost_price: 110.0, selling_price: 175.0, stock_qty: 4, reorder_level: 3, image_url: '', is_active: 1 },
];

const marketplaceDemo = [
  ['DEMO-SHP-428H-CHAIN', 'Heavy Duty 428H Motorcycle Chain', 'Marketplace demo listing inspired by Shopee Malaysia. Select chain length and confirm fitment.', 1, 20.87, 27.83, 12, { 'Chain size': ['428H'], Length: ['Standard', '130 links', '132 links'] }],
  ['DEMO-SHP-415-SPROCKET', '415 Steel Rear Sprocket', 'Marketplace demo listing inspired by Shopee Malaysia. Select tooth count and finish; confirm fitment.', 1, 18.38, 24.50, 10, { 'Motorcycle model': ['Y15ZR', 'LC135', 'Y125ZR'], 'Tooth count': ['26T', '32T', '38T', '42T'], Finish: ['Steel', 'Gold'] }],
  ['DEMO-SHP-CHAIN-LUBE', 'Motorcycle Chain Lube Spray', 'Demo chain lubricant in 220 ml and 330 ml sizes.', 1, 6.90, 9.20, 25, { Volume: ['220 ml', '330 ml'] }],
  ['DEMO-SHP-PROTAPER-PADS', 'ProTaper Motorcycle Disc Brake Pads', 'Demo model-specific brake pad listing. Confirm position and exact fitment.', 2, 7.80, 10.40, 18, { 'Motorcycle model': ['LC135', 'Y15ZR', 'Y16ZR', 'RS150R', 'Wave 125'], Position: ['Front', 'Rear'] }],
  ['DEMO-SHP-UNIVERSAL-GRIP', 'Universal Motorcycle Handle Grips', 'Demo replacement grip pair; measure the handlebar before ordering.', 7, 4.13, 5.50, 30, { Style: ['Rubber', 'Dual density'], Colour: ['Black', 'Red', 'Blue'] }],
  ['DEMO-SHP-GEAR-PEDAL', 'Gear Shift Pedal Y15ZR / LC135', 'Demo replacement gear lever for the listed motorcycle models.', 7, 7.79, 10.39, 12, { 'Motorcycle model': ['Y15ZR', 'LC135'], Finish: ['Black', 'Silver'] }],
  ['DEMO-SHP-CNC-SIDESTAND', 'Adjustable CNC Side Stand', 'Demo adjustable alloy side stand; verify mounting point and length.', 7, 14.93, 19.90, 8, { Finish: ['Black', 'Red', 'Gold'] }],
  ['DEMO-SHP-KICKSTART-EX5', 'Kick Starter Pedal EX5 Dream', 'Demo replacement kick-start pedal; confirm spline and model year.', 7, 5.91, 7.88, 10, { 'Motorcycle model': ['EX5 Dream'], Finish: ['Chrome', 'Black'] }],
  ['DEMO-SHP-STEERING-BEARING', 'Steering Cone Bearing Set', 'Demo steering stem bearing set; check dimensions and vehicle fitment.', 9, 15.75, 21.00, 8, { 'Motorcycle model': ['LC135', 'Y15ZR', 'EX5 Dream', 'Wave 125'], Set: ['Complete set'] }],
  ['DEMO-SHP-LED-BULB', '12V LED Headlight Bulb H4 / H6', 'Demo LED bulb. Check connector type, wattage and road-use requirements.', 6, 6.38, 8.51, 20, { Socket: ['H4', 'H6'], 'Colour temperature': ['White'] }],
  ['DEMO-SHP-FOOTREST-Y15', 'Front Footrest Set Y15ZR', 'Demo front footrest pair; confirm version and mounting points.', 7, 9.71, 12.94, 8, { 'Motorcycle model': ['Y15ZR'], Finish: ['Black', 'Silver'] }],
  ['DEMO-SHP-REAR-FOOTREST', 'Rear Footrest Set EX5 / Wave', 'Demo passenger footrest set; confirm the exact Wave or EX5 variant.', 7, 4.28, 5.70, 10, { 'Motorcycle model': ['EX5 Dream', 'Wave 125'], Set: ['Pair'] }],
  ['DEMO-SHP-HANDLEBAR-Y15', 'Handlebar Y15ZR / Y16ZR', 'Demo replacement handlebar; confirm clamp diameter and version.', 7, 29.27, 39.02, 5, { 'Motorcycle model': ['Y15ZR', 'Y16ZR'], Finish: ['Black'] }],
  ['DEMO-SHP-HANDGUARD', 'Universal Motorcycle Hand Guards', 'Demo handlebar hand guards; check clearance and bar-end type.', 7, 14.69, 19.58, 8, { 'Mount size': ['Standard', 'With bar-end lock'], Colour: ['Black', 'Red'] }],
  ['DEMO-SHP-TIMING-KIT-WAVE', 'Timing Chain Tensioner Kit Wave 125', 'Demo tensioner and guide components; compare part numbers before fitting.', 3, 3.71, 4.95, 12, { 'Motorcycle model': ['Wave 125'], Set: ['Tensioner', 'Guide kit'] }],
  ['DEMO-SHP-VBELT-NVX', 'CVT Drive Belt NVX / NMAX', 'Demo scooter CVT replacement belt; verify year and belt code.', 8, 9.38, 12.50, 10, { 'Motorcycle model': ['NVX', 'NMAX'], Version: ['Model specific'] }],
  ['DEMO-SHP-CLUTCH-PLATE', 'Standard Clutch Plate Set', 'Demo replacement clutch plates; confirm plate count and compatibility.', 8, 12.38, 16.50, 12, { 'Motorcycle model': ['Y15ZR', 'LC135', 'Wave 125'], Set: ['Standard set'] }],
  ['DEMO-SHP-CVT-ROLLER', 'CVT Roller Set 20×15', 'Demo scooter CVT roller set with selectable weight.', 8, 5.55, 7.40, 15, { 'Motorcycle model': ['Vario 160', 'ADV 160'], 'Roller weight': ['6 g', '8 g', '10 g', '12 g'] }],
  ['DEMO-SHP-IGNITION-FUSE', 'Motorcycle Fuse Tap Adapter', 'Demo inline fuse tap adapter. Electrical installation should be checked by a mechanic.', 6, 1.01, 1.35, 20, { 'Fuse type': ['Standard', 'Mini', 'Micro'] }],
  ['DEMO-SHP-EXHAUST-COVER', 'Exhaust End Cover Y15ZR', 'Demo decorative exhaust-end cover; verify pipe shape and mounting points.', 3, 6.30, 8.40, 10, { 'Motorcycle model': ['Y15ZR'], Colour: ['Black', 'Carbon-look'] }],
  ['DEMO-SHP-CHAIN-SET-Y15', '428 / 428H Chain and Sprocket Combo', 'Demo combined chain and sprocket listing with selectable ratio and chain type.', 1, 44.78, 59.70, 8, { 'Motorcycle model': ['Y15ZR', 'Y16ZR'], 'Chain type': ['Standard', 'O-ring'], 'Tooth set': ['14/37', '14/42', '15/42'] }],
  ['DEMO-SHP-OIL-ROCK', 'Rock Oil Guardian Plus Racing 15W-50 1L', 'Demo engine oil listing. Check the motorcycle manufacturer specification before use.', 4, 63.00, 84.00, 8, { Viscosity: ['15W-50'], Volume: ['1 L'] }],
  ['DEMO-SHP-KAWASAKI-FILTER', 'Genuine Kawasaki Oil Filter 16097-0008', 'Demo part-number listing; verify exact compatibility before purchase.', 4, 34.43, 45.90, 4, { 'Part number': ['16097-0008'], 'Motorcycle model': ['ZX25R'] }],
  ['DEMO-SHP-WHEEL-SET-KLX', 'Spoked Wheel Set KLX150', 'Demo wheel and spoke set; confirm rim diameter, hub and brake fitment.', 9, 398.18, 530.90, 2, { 'Motorcycle model': ['KLX150'], 'Rim size': ['19/16', '21/18'] }],
  ['DEMO-SHP-LED-SIGNAL', 'LED Motorcycle Signal Light Set', 'Demo indicator set; wiring may require a compatible relay.', 6, 9.38, 12.50, 12, { 'Motorcycle model': ['Y15ZR', 'Y16ZR', 'LC135', 'RS150R'], Lens: ['Clear', 'Tinted'] }],
  ['DEMO-SHP-EX5-SWITCH', 'Handlebar Switch Set EX5 Dream', 'Demo left and right switch assembly; match connector layout and model generation.', 6, 7.68, 10.24, 6, { 'Motorcycle model': ['EX5 Dream'], Set: ['Left and right'] }],
  ['DEMO-SHP-SPARK-IRIDIUM', 'Double Iridium Spark Plug Set', 'Demo spark plug set. Verify thread, reach and heat range using your service manual.', 3, 30.82, 41.09, 6, { 'Motorcycle model': ['Vario 160', 'ADV 160', 'XMAX'], Set: ['Pair'] }],
  ['DEMO-SHP-NUMBER-PLATE', 'Aluminium Motorcycle Number Plate Bracket', 'Demo compact plate holder; confirm hole spacing and road-use requirements.', 7, 3.63, 4.84, 15, { Material: ['Aluminium'], Colour: ['Black', 'Silver'] }],
].map(([sku, name, description, category_id, cost_price, selling_price, stock_qty, variant_options], index) => ({
  id: index + 9, sku, name, description, category_id, supplier_id: null, cost_price, selling_price,
  stock_qty, reorder_level: Math.max(1, Math.floor(stock_qty / 4)), image_url: '',
  catalog_source: 'Shopee Malaysia · demo', variant_options, is_active: 1,
}));

products.push(...marketplaceDemo);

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

const fitmentBySku = {
  'DEMO-SHP-415-SPROCKET': ['Y15ZR', 'LC135', 'Y125ZR'],
  'DEMO-SHP-PROTAPER-PADS': ['LC135', 'Y15ZR', 'Y16ZR', 'RS150R', 'Wave 125'],
  'DEMO-SHP-GEAR-PEDAL': ['Y15ZR', 'LC135'],
  'DEMO-SHP-KICKSTART-EX5': ['EX5 Dream'],
  'DEMO-SHP-STEERING-BEARING': ['LC135', 'Y15ZR', 'EX5 Dream', 'Wave 125'],
  'DEMO-SHP-FOOTREST-Y15': ['Y15ZR'],
  'DEMO-SHP-REAR-FOOTREST': ['EX5 Dream', 'Wave 125'],
  'DEMO-SHP-HANDLEBAR-Y15': ['Y15ZR', 'Y16ZR'],
  'DEMO-SHP-TIMING-KIT-WAVE': ['Wave 125'],
  'DEMO-SHP-VBELT-NVX': ['NVX', 'NMAX'],
  'DEMO-SHP-CLUTCH-PLATE': ['Y15ZR', 'LC135', 'Wave 125'],
  'DEMO-SHP-CVT-ROLLER': ['Vario 160', 'ADV 160'],
  'DEMO-SHP-EXHAUST-COVER': ['Y15ZR'],
  'DEMO-SHP-CHAIN-SET-Y15': ['Y15ZR', 'Y16ZR'],
  'DEMO-SHP-KAWASAKI-FILTER': ['ZX25R'],
  'DEMO-SHP-WHEEL-SET-KLX': ['KLX150'],
  'DEMO-SHP-LED-SIGNAL': ['Y15ZR', 'Y16ZR', 'LC135', 'RS150R'],
  'DEMO-SHP-EX5-SWITCH': ['EX5 Dream'],
  'DEMO-SHP-SPARK-IRIDIUM': ['Vario 160', 'ADV 160', 'XMAX'],
};
product_compatibility.push(...marketplaceDemo.flatMap((product) => (fitmentBySku[product.sku] ?? []).flatMap((modelName) => {
  const model = motorcycle_models.find((entry) => entry.model.toLowerCase() === modelName.toLowerCase());
  return model ? [{ product_id: product.id, motorcycle_model_id: model.id }] : [];
})));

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
