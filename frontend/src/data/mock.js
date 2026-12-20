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
  { id: 1, sku: 'SPK-Y15-428', name: 'Sprocket Set 428 (14T/42T)', description: 'Steel sprocket set with selectable bike fitment and tooth ratio.', category_id: 1, supplier_id: 1, cost_price: 55.0, selling_price: 89.0, stock_qty: 12, reorder_level: 5, image_url: '', catalog_source: 'X-One catalogue', variant_options: { 'Motorcycle model': ['Y15ZR', 'LC135'], 'Tooth set': ['14/42'] }, is_active: 1 },
  { id: 2, sku: 'CHN-428-130', name: 'Chain 428H 130L', description: 'Heavy duty chain', category_id: 1, supplier_id: 1, cost_price: 38.0, selling_price: 65.0, stock_qty: 3, reorder_level: 6, image_url: '', is_active: 1 },
  { id: 3, sku: 'BRK-RS-PAD', name: 'Brake Pad Front RS150', description: 'Semi-metallic pad', category_id: 2, supplier_id: 2, cost_price: 18.0, selling_price: 35.0, stock_qty: 20, reorder_level: 8, image_url: '', is_active: 1 },
  { id: 4, sku: 'EXH-RB-Y15', name: 'Racing Boy Exhaust Y15ZR', description: 'Full system exhaust', category_id: 3, supplier_id: 2, cost_price: 420.0, selling_price: 599.0, stock_qty: 2, reorder_level: 2, image_url: '', is_active: 1 },
  { id: 5, sku: 'OIL-MTL-10W40', name: 'Motul 5100 10W40 1L', description: 'Semi-synthetic', category_id: 4, supplier_id: 3, cost_price: 24.0, selling_price: 38.0, stock_qty: 40, reorder_level: 15, image_url: '', is_active: 1 },
  { id: 6, sku: 'TYR-70-90-17', name: 'Tyre 70/90-17 Front', description: 'Tubeless', category_id: 5, supplier_id: 1, cost_price: 70.0, selling_price: 115.0, stock_qty: 0, reorder_level: 4, image_url: '', is_active: 1 },
  { id: 7, sku: 'BRK-WV-SHOE', name: 'Brake Shoe Rear Wave 125', description: 'OEM grade', category_id: 2, supplier_id: 1, cost_price: 9.0, selling_price: 18.0, stock_qty: 25, reorder_level: 10, image_url: '', is_active: 1 },
  { id: 8, sku: 'SPK-NJ-520', name: 'Sprocket Set 520 Ninja 250', description: 'Steel sprocket set', category_id: 1, supplier_id: 2, cost_price: 110.0, selling_price: 175.0, stock_qty: 4, reorder_level: 3, image_url: '', is_active: 1 },
];

const marketplaceDemo = [
  ['X1-CHN-428H', 'Heavy Duty 428H Motorcycle Chain', 'Heavy-duty 428H drive chain with a choice of lengths. Match the sprocket series and required link count.', 1, 20.87, 27.83, 12, { 'Chain size': ['428H'], Length: ['Standard', '130 links', '132 links'] }],
  ['X1-SPR-415-REAR', '415 Steel Rear Sprocket', 'Steel rear sprocket for 415 chains. Select the bike model, tooth count and finish, then check the mounting pattern.', 1, 18.38, 24.50, 10, { 'Motorcycle model': ['Y15ZR', 'LC135', 'Y125ZR'], 'Tooth count': ['26T', '32T', '38T', '42T'], Finish: ['Steel', 'Gold'] }],
  ['X1-LUBE-CHAIN', 'Universal Motorcycle Chain Lubricant', 'Universal maintenance spray for chain-driven motorcycles. Choose 220 ml or 330 ml and check seal compatibility on the label.', 1, 6.90, 9.20, 25, { Volume: ['220 ml', '330 ml'] }],
  ['PROTAPER-PAD-DISC', 'ProTaper Motorcycle Disc Brake Pads', 'Disc brake pads available by motorcycle and wheel position. Match the selected pad profile to the caliper.', 2, 7.80, 10.40, 18, { 'Motorcycle model': ['LC135', 'Y15ZR', 'Y16ZR', 'RS150R', 'Wave 125'], Position: ['Front', 'Rear'] }],
  ['X1-GRIP-PAIR', 'Universal Motorcycle Handle Grips', 'Universal-style replacement grips sold as a pair. Measure both the handlebar and throttle tube before selecting a finish.', 7, 4.13, 5.50, 30, { Style: ['Rubber', 'Dual density'], Colour: ['Black', 'Red', 'Blue'] }],
  ['X1-PEDAL-Y15-LC135', 'Gear Shift Pedal Y15ZR / LC135', 'Replacement gear shift pedal for Y15ZR or LC135 applications. Check the shift shaft spline and lever offset.', 7, 7.79, 10.39, 12, { 'Motorcycle model': ['Y15ZR', 'LC135'], Finish: ['Black', 'Silver'] }],
  ['X1-STAND-CNC-ADJ', 'Adjustable CNC Side Stand', 'Adjustable side stand for compatible mounting brackets. Check the pivot, spring position and required parked height.', 7, 14.93, 19.90, 8, { Finish: ['Black', 'Red', 'Gold'] }],
  ['X1-KICK-EX5', 'Kick Starter Pedal EX5 Dream', 'Kick-start pedal for the Honda EX5 Dream. Match the shaft spline and folded clearance to the original lever.', 7, 5.91, 7.88, 10, { 'Motorcycle model': ['EX5 Dream'], Finish: ['Chrome', 'Black'] }],
  ['X1-BRG-STEERING', 'Steering Cone Bearing Set', 'Bearing set for the steering head. Match both bearing dimensions and race profiles to the steering stem.', 9, 15.75, 21.00, 8, { 'Motorcycle model': ['LC135', 'Y15ZR', 'EX5 Dream', 'Wave 125'], Set: ['Complete set'] }],
  ['X1-LED-12V-H4-H6', '12V LED Headlight Bulb H4 / H6', '12 V LED headlamp with H4 or H6 base options. Verify the socket and clearance behind the reflector.', 6, 6.38, 8.51, 20, { Socket: ['H4', 'H6'], 'Colour temperature': ['White'] }],
  ['X1-REST-F-Y15ZR', 'Front Footrest Set Y15ZR', 'Front footrest set for the Y15ZR. Match the bracket and pivot layout before choosing a finish.', 7, 9.71, 12.94, 8, { 'Motorcycle model': ['Y15ZR'], Finish: ['Black', 'Silver'] }],
  ['X1-REST-R-EX5-WAVE', 'Rear Footrest Set EX5 / Wave', 'Passenger footrests for EX5 and Wave applications. Compare the rear bracket spacing and folding pivots.', 7, 4.28, 5.70, 10, { 'Motorcycle model': ['EX5 Dream', 'Wave 125'], Set: ['Pair'] }],
  ['X1-BAR-Y15-Y16', 'Handlebar Y15ZR / Y16ZR', 'Handlebar for Y15ZR or Y16ZR applications. Check clamp diameter, switch positions and cable clearance.', 7, 29.27, 39.02, 5, { 'Motorcycle model': ['Y15ZR', 'Y16ZR'], Finish: ['Black'] }],
  ['X1-GUARD-HAND', 'Universal Motorcycle Hand Guards', 'Universal-style hand guards with a choice of mounting hardware. Check the bar ends and lever clearance at full steering lock.', 7, 14.69, 19.58, 8, { 'Mount size': ['Standard', 'With bar-end lock'], Colour: ['Black', 'Red'] }],
  ['X1-TENSION-WAVE125', 'Timing Chain Tensioner Kit Wave 125', 'Timing chain tensioner kit for the Wave 125. Check the engine code and tensioner mounting pattern.', 3, 3.71, 4.95, 12, { 'Motorcycle model': ['Wave 125'], Set: ['Tensioner', 'Guide kit'] }],
  ['X1-CVT-NVX-NMAX', 'CVT Drive Belt NVX / NMAX', 'CVT drive belt for selected NVX and NMAX scooters. Compare the belt code, width and length with the original.', 8, 9.38, 12.50, 10, { 'Motorcycle model': ['NVX', 'NMAX'], Version: ['Model specific'] }],
  ['X1-CLUTCH-PLATE', 'Standard Clutch Plate Set', 'Replacement clutch plates for a compatible clutch basket. Check plate count, diameter and stack thickness.', 8, 12.38, 16.50, 12, { 'Motorcycle model': ['Y15ZR', 'LC135', 'Wave 125'], Set: ['Standard set'] }],
  ['X1-CVT-ROLLER-2015', 'CVT Roller Set 20×15', '20 × 15 mm variator rollers. Select the weight specified for your scooter and verify the roller dimensions.', 8, 5.55, 7.40, 15, { 'Motorcycle model': ['Vario 160', 'ADV 160'], 'Roller weight': ['6 g', '8 g', '10 g', '12 g'] }],
  ['X1-FUSE-TAP', 'Motorcycle Fuse Tap Adapter', 'Fuse tap for connecting an accessory circuit. Match the fuse format and electrical load to the wiring specification.', 6, 1.01, 1.35, 20, { 'Fuse type': ['Standard', 'Mini', 'Micro'] }],
  ['X1-EXH-COVER-Y15ZR', 'Exhaust End Cover Y15ZR', 'Exhaust end cover for the Y15ZR. Compare the end profile and fastener spacing with the fitted silencer.', 3, 6.30, 8.40, 10, { 'Motorcycle model': ['Y15ZR'], Colour: ['Black', 'Carbon-look'] }],
  ['X1-KIT-428-Y15-Y16', '428 / 428H Chain and Sprocket Combo', 'Chain and sprocket set with selectable gearing. Match the chain series, motorcycle and tooth combination.', 1, 44.78, 59.70, 8, { 'Motorcycle model': ['Y15ZR', 'Y16ZR'], 'Chain type': ['Standard', 'O-ring'], 'Tooth set': ['14/37', '14/42', '15/42'] }],
  ['ROCK-GUARDIAN-15W50', 'Rock Oil Guardian Plus Racing 15W-50 1L', 'One litre of Guardian Plus Racing 15W-50 oil. Check the viscosity and service specification required by your engine.', 4, 63.00, 84.00, 8, { Viscosity: ['15W-50'], Volume: ['1 L'] }],
  ['KAW-FILTER-16097-0008', 'Kawasaki Oil Filter 16097-0008', 'Replacement oil filter referenced to Kawasaki 16097-0008. Verify the part number against your engine model.', 4, 34.43, 45.90, 4, { 'Part number': ['16097-0008'], 'Motorcycle model': ['ZX25R'] }],
  ['X1-WHL-KLX150', 'Spoked Wheel Set KLX150', 'Spoked wheel set for KLX150 applications. Check axle, hub and brake dimensions for your version.', 9, 398.18, 530.90, 2, { 'Motorcycle model': ['KLX150'], 'Rim size': ['19/16', '21/18'] }],
  ['X1-LED-SIGNAL', 'LED Motorcycle Signal Light Set', 'LED direction indicators for compatible motorcycle wiring. Check mounting threads, connectors and flasher requirements.', 6, 9.38, 12.50, 12, { 'Motorcycle model': ['Y15ZR', 'Y16ZR', 'LC135', 'RS150R'], Lens: ['Clear', 'Tinted'] }],
  ['X1-SWITCH-EX5', 'Handlebar Switch Set EX5 Dream', 'Handlebar switch assembly for the EX5 Dream. Compare the connector layout and switch functions to your original unit.', 6, 7.68, 10.24, 6, { 'Motorcycle model': ['EX5 Dream'], Set: ['Left and right'] }],
  ['X1-PLUG-IRIDIUM', 'Double Iridium Spark Plug Set', 'Double iridium spark plug set. Check plug code, reach, thread size and required quantity for your engine.', 3, 30.82, 41.09, 6, { 'Motorcycle model': ['Vario 160', 'ADV 160', 'XMAX'], Set: ['Pair'] }],
  ['X1-PLATE-ALU', 'Aluminium Motorcycle Number Plate Bracket', 'Aluminium number plate bracket with selectable finish. Measure the mounting holes and plate size before ordering.', 7, 3.63, 4.84, 15, { Material: ['Aluminium'], Colour: ['Black', 'Silver'] }],
].map(([sku, name, description, category_id, cost_price, selling_price, stock_qty, variant_options], index) => ({
  id: index + 9, sku, name, description, category_id, supplier_id: null, cost_price, selling_price,
  stock_qty, reorder_level: Math.max(1, Math.floor(stock_qty / 4)), image_url: '',
  catalog_source: 'X-One catalogue', variant_options, is_active: 1,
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
  'X1-SPR-415-REAR': ['Y15ZR', 'LC135', 'Y125ZR'],
  'PROTAPER-PAD-DISC': ['LC135', 'Y15ZR', 'Y16ZR', 'RS150R', 'Wave 125'],
  'X1-PEDAL-Y15-LC135': ['Y15ZR', 'LC135'],
  'X1-KICK-EX5': ['EX5 Dream'],
  'X1-BRG-STEERING': ['LC135', 'Y15ZR', 'EX5 Dream', 'Wave 125'],
  'X1-REST-F-Y15ZR': ['Y15ZR'],
  'X1-REST-R-EX5-WAVE': ['EX5 Dream', 'Wave 125'],
  'X1-BAR-Y15-Y16': ['Y15ZR', 'Y16ZR'],
  'X1-TENSION-WAVE125': ['Wave 125'],
  'X1-CVT-NVX-NMAX': ['NVX', 'NMAX'],
  'X1-CLUTCH-PLATE': ['Y15ZR', 'LC135', 'Wave 125'],
  'X1-CVT-ROLLER-2015': ['Vario 160', 'ADV 160'],
  'X1-EXH-COVER-Y15ZR': ['Y15ZR'],
  'X1-KIT-428-Y15-Y16': ['Y15ZR', 'Y16ZR'],
  'KAW-FILTER-16097-0008': ['ZX25R'],
  'X1-WHL-KLX150': ['KLX150'],
  'X1-LED-SIGNAL': ['Y15ZR', 'Y16ZR', 'LC135', 'RS150R'],
  'X1-SWITCH-EX5': ['EX5 Dream'],
  'X1-PLUG-IRIDIUM': ['Vario 160', 'ADV 160', 'XMAX'],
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
