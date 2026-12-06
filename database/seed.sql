-- ============================================================
-- Smart Moto-Hub - DUMMY seed data (dev only)
-- Replace products/prices/suppliers with real X-One Motorsport data
-- once the shop gives you their list. Run AFTER schema.sql. Safe to re-run (INSERT IGNORE).
-- Users are NOT seeded here: create the first manager via the
-- Module 1 register/seed script (passwords must be hashed).
-- ============================================================
USE smart_moto_hub;

INSERT IGNORE INTO roles (id, name) VALUES (1,'manager'), (2,'staff'), (3,'customer'), (4,'boss');

INSERT IGNORE INTO categories (id, name, description) VALUES
 (1, 'Drivetrain',  'Chains and sprockets'),
 (2, 'Brakes',      'Brake pads and discs'),
 (3, 'Engine & Oil','Engine oil, spark plugs, filters'),
 (4, 'Electrical',  'Batteries, bulbs'),
 (5, 'Tyres',       'Tyres and tubes');

INSERT IGNORE INTO suppliers (id, name, contact_person, phone, email, lead_time_days) VALUES
 (1, 'Southern Moto Parts Sdn Bhd', 'Mr Tan',  '06-1234567', 'sales@southernmoto.example', 3),
 (2, 'Melaka Lubricant Trading',    'Ms Siti', '06-7654321', 'order@melakalube.example',   2),
 (3, 'Johor Performance Supply',    'Mr Raj',  '07-1112223', 'hello@johorperf.example',    5);

INSERT IGNORE INTO motorcycle_models (id, brand, model, engine_cc, year_from, year_to) VALUES
 (1, 'Yamaha', 'LC135',       135, 2011, NULL),
 (2, 'Yamaha', 'Y15ZR',       150, 2013, NULL),
 (3, 'Honda',  'RS150R',      150, 2012, NULL),
 (4, 'Honda',  'EX5 Dream',   100, 2004, NULL),
 (5, 'Honda',  'Wave Alpha',  110, 2017, NULL),
 (6, 'Suzuki', 'Raider R150', 150, 2015, NULL);

-- NOTE: all prices below are made-up examples
INSERT IGNORE INTO products
 (id, sku, name, description, category_id, supplier_id, cost_price, selling_price, stock_qty, reorder_level)
VALUES
 (1,  'SPR-428-LC135', 'Sprocket Set 428 (LC135)',           'Front and rear sprocket set',        1, 1,  42.00,  65.00, 15, 5),
 (2,  'SPR-428-Y15',   'Sprocket Set 428 (Y15ZR)',           'Front and rear sprocket set',        1, 1,  45.00,  68.00, 10, 5),
 (3,  'CHN-428H-132',  'Drive Chain 428H 132L',              'Heavy-duty chain',                   1, 1,  38.00,  58.00, 20, 8),
 (4,  'BRK-PAD-F-LC',  'Front Brake Pad (LC135)',            'Semi-metallic brake pad',            2, 1,  14.00,  25.00, 30, 10),
 (5,  'BRK-PAD-F-RS',  'Front Brake Pad (RS150R)',           'Semi-metallic brake pad',            2, 1,  16.00,  28.00,  4, 8),
 (6,  'BRK-PAD-R-EX5', 'Rear Brake Shoe (EX5 / Wave Alpha)', 'Drum brake shoe set',                2, 1,  10.00,  18.00, 25, 10),
 (7,  'OIL-10W40-1L',  'Engine Oil 10W-40 1L',               'Semi-synthetic motorcycle oil',      3, 2,  22.00,  35.00, 40, 15),
 (8,  'OIL-10W40-800', 'Engine Oil 10W-40 0.8L',             'Semi-synthetic scooter/cub oil',     3, 2,  18.00,  29.00, 35, 15),
 (9,  'SPK-CPR8EA9',   'Spark Plug CPR8EA-9',                'Iridium-tip spark plug',             3, 3,   8.00,  16.00, 50, 20),
 (10, 'AIR-FLT-LC135', 'Air Filter (LC135)',                 'Replacement air filter element',     3, 1,  12.00,  22.00, 12, 6),
 (11, 'AIR-FLT-RS150', 'Air Filter (RS150R)',                'Replacement air filter element',     3, 1,  13.00,  24.00,  3, 6),
 (12, 'BAT-YTX7A',     'Battery YTX7A-BS',                   'Maintenance-free 12V 6Ah battery',   4, 3,  55.00,  85.00,  8, 4),
 (13, 'BLB-H4-35W',    'Headlamp Bulb H4 35W',               'Halogen bulb',                       4, 3,   6.00,  14.00, 30, 10),
 (14, 'TYR-80-90-17',  'Tyre 80/90-17 Tubeless',             'Rear tyre for underbone bikes',      5, 3,  75.00, 115.00,  6, 4),
 (15, 'TYR-70-90-17',  'Tyre 70/90-17 Tubeless',             'Front tyre for underbone bikes',     5, 3,  68.00, 105.00,  6, 4);

INSERT IGNORE INTO product_compatibility (product_id, motorcycle_model_id) VALUES
 (1,1),
 (2,2),
 (3,1),(3,2),(3,3),(3,6),
 (4,1),
 (5,3),
 (6,4),(6,5),
 (7,1),(7,2),(7,3),(7,4),(7,5),(7,6),
 (8,4),(8,5),
 (9,1),(9,2),(9,3),(9,6),
 (10,1),
 (11,3),
 (12,1),(12,2),(12,3),(12,6),
 (13,1),(13,2),(13,3),(13,4),(13,5),(13,6),
 (14,1),(14,2),(14,6),
 (15,1),(15,2),(15,6);
