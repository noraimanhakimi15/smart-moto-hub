-- Additional school-demo products based on public motorcycle-part listings
-- visible on Shopee Malaysia on 7 Dec 2026.
-- References: https://shopee.com.my/list/motorcycle/parts and https://shopee.com.my/list/motorcycle/spare%20parts
-- NLK product families already have entries in 003_demo_catalog_products.sql.
-- Names are concise catalogue labels; prices and stock are simulated, not supplier quotes.
-- Product photos are intentionally blank until X-One has permission to use the image assets.
-- Run after 002_product_variants.sql. Required categories and models are ensured here.
-- Safe to re-run by SKU; an existing product row will retain its edited price and stock.

INSERT INTO smart_moto_hub.categories (name, description) VALUES
 ('Drivetrain', 'Chains and sprockets'),
 ('Brakes', 'Brake pads and discs'),
 ('Engine & Oil', 'Engine oil and engine service parts'),
 ('Electrical', 'Electrical, lighting and starting parts'),
 ('Accessories', 'Motorcycle controls and accessories'),
 ('Wheels & Rims', 'Wheels, rims and wheel accessories'),
 ('Transmission', 'Clutch and transmission parts')
ON DUPLICATE KEY UPDATE name = VALUES(name); -- Leave any existing category descriptions intact.

INSERT INTO smart_moto_hub.motorcycle_models (brand, model, engine_cc, year_from)
SELECT additions.brand, additions.model, additions.engine_cc, additions.year_from
FROM (
 SELECT 'Yamaha' AS brand, 'Y125ZR' AS model, 125 AS engine_cc, 2000 AS year_from UNION ALL
 SELECT 'Yamaha', 'Y16ZR', 155, 2021 UNION ALL
 SELECT 'Yamaha', 'NMAX', 155, 2015 UNION ALL
 SELECT 'Yamaha', 'XMAX', 250, 2017 UNION ALL
 SELECT 'Yamaha', 'Y15ZR', 150, 2015 UNION ALL
 SELECT 'Yamaha', 'LC135', 135, 2006 UNION ALL
 SELECT 'Honda', 'RS150R', 150, 2016 UNION ALL
 SELECT 'Honda', 'EX5 Dream', 100, 2004 UNION ALL
 SELECT 'Honda', 'Wave 125', 125, 2002 UNION ALL
 SELECT 'Honda', 'Vario 160', 160, 2022 UNION ALL
 SELECT 'Honda', 'ADV 160', 160, 2022 UNION ALL
 SELECT 'Yamaha', 'NVX', 155, 2017 UNION ALL
 SELECT 'Kawasaki', 'ZX25R', 250, 2020 UNION ALL
 SELECT 'Kawasaki', 'KLX150', 150, 2009
) AS additions
WHERE NOT EXISTS (
 SELECT 1 FROM smart_moto_hub.motorcycle_models existing
 WHERE LOWER(existing.brand) = LOWER(additions.brand)
   AND LOWER(existing.model) = LOWER(additions.model)
);

INSERT INTO smart_moto_hub.products
 (sku, name, description, category_id, supplier_id, cost_price, selling_price,
  stock_qty, reorder_level, image_url, catalog_source, variant_options, is_active)
VALUES
 ('DEMO-SHP-428H-CHAIN', 'Heavy Duty 428H Motorcycle Chain', 'Marketplace demo listing inspired by Shopee Malaysia. Chain size and link count are selectable; confirm fitment before purchase.', (SELECT id FROM smart_moto_hub.categories WHERE name='Drivetrain'), NULL, 20.87, 27.83, 12, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Chain size', JSON_ARRAY('428H'), 'Length', JSON_ARRAY('Standard', '130 links', '132 links')), 1),
 ('DEMO-SHP-415-SPROCKET', '415 Steel Rear Sprocket', 'Marketplace demo listing inspired by Shopee Malaysia. Steel rear sprocket with selectable tooth count and finish.', (SELECT id FROM smart_moto_hub.categories WHERE name='Drivetrain'), NULL, 18.38, 24.50, 10, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR', 'LC135', 'Y125ZR'), 'Tooth count', JSON_ARRAY('26T', '32T', '38T', '42T'), 'Finish', JSON_ARRAY('Steel', 'Gold')), 1),
 ('DEMO-SHP-CHAIN-LUBE', 'Motorcycle Chain Lube Spray', 'Marketplace demo listing inspired by Shopee Malaysia. Chain lubricant for routine drivetrain maintenance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Drivetrain'), NULL, 6.90, 9.20, 25, 6, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Volume', JSON_ARRAY('220 ml', '330 ml')), 1),
 ('DEMO-SHP-PROTAPER-PADS', 'ProTaper Motorcycle Disc Brake Pads', 'Marketplace demo listing inspired by Shopee Malaysia. Model-specific disc brake pad listing; confirm front or rear position and fitment.', (SELECT id FROM smart_moto_hub.categories WHERE name='Brakes'), NULL, 7.80, 10.40, 18, 5, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('LC135', 'Y15ZR', 'Y16ZR', 'RS150R', 'Wave 125'), 'Position', JSON_ARRAY('Front', 'Rear')), 1),
 ('DEMO-SHP-UNIVERSAL-GRIP', 'Universal Motorcycle Handle Grips', 'Marketplace demo listing inspired by Shopee Malaysia. Pair of replacement handlebar grips; measure the handlebar before ordering.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 4.13, 5.50, 30, 8, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Style', JSON_ARRAY('Rubber', 'Dual density'), 'Colour', JSON_ARRAY('Black', 'Red', 'Blue')), 1),
 ('DEMO-SHP-GEAR-PEDAL', 'Gear Shift Pedal Y15ZR / LC135', 'Marketplace demo listing inspired by Shopee Malaysia. Replacement gear lever for the listed motorcycle models.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 7.79, 10.39, 12, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR', 'LC135'), 'Finish', JSON_ARRAY('Black', 'Silver')), 1),
 ('DEMO-SHP-CNC-SIDESTAND', 'Adjustable CNC Side Stand', 'Marketplace demo listing inspired by Shopee Malaysia. Adjustable alloy side stand; verify mounting point and length for your bike.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 14.93, 19.90, 8, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Finish', JSON_ARRAY('Black', 'Red', 'Gold')), 1),
 ('DEMO-SHP-KICKSTART-EX5', 'Kick Starter Pedal EX5 Dream', 'Marketplace demo listing inspired by Shopee Malaysia. Replacement kick-start pedal for the stated EX5 family; confirm spline and model year.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 5.91, 7.88, 10, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('EX5 Dream'), 'Finish', JSON_ARRAY('Chrome', 'Black')), 1),
 ('DEMO-SHP-STEERING-BEARING', 'Steering Cone Bearing Set', 'Marketplace demo listing inspired by Shopee Malaysia. Steering stem bearing set; check dimensions and vehicle fitment before installation.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 15.75, 21.00, 8, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('LC135', 'Y15ZR', 'EX5 Dream', 'Wave 125'), 'Set', JSON_ARRAY('Complete set')), 1),
 ('DEMO-SHP-LED-BULB', '12V LED Headlight Bulb H4 / H6', 'Marketplace demo listing inspired by Shopee Malaysia. LED replacement bulb; check connector type, wattage and local road-use requirements.', (SELECT id FROM smart_moto_hub.categories WHERE name='Electrical'), NULL, 6.38, 8.51, 20, 5, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Socket', JSON_ARRAY('H4', 'H6'), 'Colour temperature', JSON_ARRAY('White')), 1),
 ('DEMO-SHP-FOOTREST-Y15', 'Front Footrest Set Y15ZR', 'Marketplace demo listing inspired by Shopee Malaysia. Front footrest pair for Yamaha Y15ZR; confirm version and mounting points.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 9.71, 12.94, 8, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR'), 'Finish', JSON_ARRAY('Black', 'Silver')), 1),
 ('DEMO-SHP-REAR-FOOTREST', 'Rear Footrest Set EX5 / Wave', 'Marketplace demo listing inspired by Shopee Malaysia. Rear passenger footrest set; confirm the exact Wave or EX5 variant.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 4.28, 5.70, 10, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('EX5 Dream', 'Wave 125'), 'Set', JSON_ARRAY('Pair')), 1),
 ('DEMO-SHP-HANDLEBAR-Y15', 'Handlebar Y15ZR / Y16ZR', 'Marketplace demo listing inspired by Shopee Malaysia. Replacement steering handlebar; confirm clamp diameter and model version.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 29.27, 39.02, 5, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR', 'Y16ZR'), 'Finish', JSON_ARRAY('Black')), 1),
 ('DEMO-SHP-HANDGUARD', 'Universal Motorcycle Hand Guards', 'Marketplace demo listing inspired by Shopee Malaysia. Handlebar hand guards with selectable mounting size; check clearance and bar-end type.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 14.69, 19.58, 8, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Mount size', JSON_ARRAY('Standard', 'With bar-end lock'), 'Colour', JSON_ARRAY('Black', 'Red')), 1),
 ('DEMO-SHP-TIMING-KIT-WAVE', 'Timing Chain Tensioner Kit Wave 125', 'Marketplace demo listing inspired by Shopee Malaysia. Tensioner and guide components for the stated Wave 125 family; compare part numbers before fitting.', (SELECT id FROM smart_moto_hub.categories WHERE name='Engine & Oil'), NULL, 3.71, 4.95, 12, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Wave 125'), 'Set', JSON_ARRAY('Tensioner', 'Guide kit')), 1),
 ('DEMO-SHP-VBELT-NVX', 'CVT Drive Belt NVX / NMAX', 'Marketplace demo listing inspired by Shopee Malaysia. CVT replacement belt for selected Yamaha scooters; verify year and belt code.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 9.38, 12.50, 10, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('NVX', 'NMAX'), 'Version', JSON_ARRAY('Model specific')), 1),
 ('DEMO-SHP-CLUTCH-PLATE', 'Standard Clutch Plate Set', 'Marketplace demo listing inspired by Shopee Malaysia. Replacement clutch plates; confirm plate count and motorcycle compatibility.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 12.38, 16.50, 12, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR', 'LC135', 'Wave 125'), 'Set', JSON_ARRAY('Standard set')), 1),
 ('DEMO-SHP-CVT-ROLLER', 'CVT Roller Set 20×15', 'Marketplace demo listing inspired by Shopee Malaysia. Scooter CVT roller set with selectable weight; use the weight specified for your model.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 5.55, 7.40, 15, 4, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Vario 160', 'ADV 160'), 'Roller weight', JSON_ARRAY('6 g', '8 g', '10 g', '12 g')), 1),
 ('DEMO-SHP-IGNITION-FUSE', 'Motorcycle Fuse Tap Adapter', 'Marketplace demo listing inspired by Shopee Malaysia. Inline fuse tap adapter; electrical installation should be checked by a qualified mechanic.', (SELECT id FROM smart_moto_hub.categories WHERE name='Electrical'), NULL, 1.01, 1.35, 20, 5, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Fuse type', JSON_ARRAY('Standard', 'Mini', 'Micro')), 1),
 ('DEMO-SHP-EXHAUST-COVER', 'Exhaust End Cover Y15ZR', 'Marketplace demo listing inspired by Shopee Malaysia. Decorative exhaust-end cover; verify the exhaust pipe shape and mounting points.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 6.30, 8.40, 10, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR'), 'Colour', JSON_ARRAY('Black', 'Carbon-look')), 1),
 ('DEMO-SHP-CHAIN-SET-Y15', '428 / 428H Chain and Sprocket Combo', 'Marketplace demo listing inspired by Shopee Malaysia. Combined chain and sprocket listing with selectable tooth ratio and chain type; confirm fitment.', (SELECT id FROM smart_moto_hub.categories WHERE name='Drivetrain'), NULL, 44.78, 59.70, 8, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR', 'Y16ZR'), 'Chain type', JSON_ARRAY('Standard', 'O-ring'), 'Tooth set', JSON_ARRAY('14/37', '14/42', '15/42')), 1),
 ('DEMO-SHP-OIL-ROCK', 'Rock Oil Guardian Plus Racing 15W-50 1L', 'Marketplace demo listing inspired by a Shopee Malaysia listing. Engine oil; check the motorcycle manufacturer specification before use.', (SELECT id FROM smart_moto_hub.categories WHERE name='Engine & Oil'), NULL, 63.00, 84.00, 8, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Viscosity', JSON_ARRAY('15W-50'), 'Volume', JSON_ARRAY('1 L')), 1),
 ('DEMO-SHP-KAWASAKI-FILTER', 'Genuine Kawasaki Oil Filter 16097-0008', 'Marketplace demo listing inspired by Shopee Malaysia. Use the part number to verify compatibility; listing references ZX25R and selected Kawasaki models.', (SELECT id FROM smart_moto_hub.categories WHERE name='Engine & Oil'), NULL, 34.43, 45.90, 4, 1, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Part number', JSON_ARRAY('16097-0008'), 'Motorcycle model', JSON_ARRAY('ZX25R')), 1),
 ('DEMO-SHP-WHEEL-SET-KLX', 'Spoked Wheel Set KLX150', 'Marketplace demo listing inspired by Shopee Malaysia. Wheel and spoke set for selected KLX models; confirm rim diameter, hub and brake fitment.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 398.18, 530.90, 2, 1, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('KLX150'), 'Rim size', JSON_ARRAY('19/16', '21/18')), 1),
 ('DEMO-SHP-LED-SIGNAL', 'LED Motorcycle Signal Light Set', 'Marketplace demo listing inspired by Shopee Malaysia. Front or rear LED indicator set; wiring and flash rate may require a compatible relay.', (SELECT id FROM smart_moto_hub.categories WHERE name='Electrical'), NULL, 9.38, 12.50, 12, 3, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR', 'Y16ZR', 'LC135', 'RS150R'), 'Lens', JSON_ARRAY('Clear', 'Tinted')), 1),
 ('DEMO-SHP-EX5-SWITCH', 'Handlebar Switch Set EX5 Dream', 'Marketplace demo listing inspired by Shopee Malaysia. Left and right switch assembly; match connector layout and model generation before ordering.', (SELECT id FROM smart_moto_hub.categories WHERE name='Electrical'), NULL, 7.68, 10.24, 6, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('EX5 Dream'), 'Set', JSON_ARRAY('Left and right')), 1),
 ('DEMO-SHP-SPARK-IRIDIUM', 'Double Iridium Spark Plug Set', 'Marketplace demo listing inspired by Shopee Malaysia. Confirm plug thread, reach and heat range from your service manual before purchase.', (SELECT id FROM smart_moto_hub.categories WHERE name='Engine & Oil'), NULL, 30.82, 41.09, 6, 2, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Motorcycle model', JSON_ARRAY('Vario 160', 'ADV 160', 'XMAX'), 'Set', JSON_ARRAY('Pair')), 1),
 ('DEMO-SHP-NUMBER-PLATE', 'Aluminium Motorcycle Number Plate Bracket', 'Marketplace demo listing inspired by Shopee Malaysia. Compact plate holder; confirm hole spacing and local road-use requirements.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 3.63, 4.84, 15, 4, NULL, 'Shopee Malaysia · demo', JSON_OBJECT('Material', JSON_ARRAY('Aluminium'), 'Colour', JSON_ARRAY('Black', 'Silver')), 1)
ON DUPLICATE KEY UPDATE
 sku = VALUES(sku); -- Keep any existing catalogue edits and stock values on rerun.

-- Link only models explicitly named in the demo product options above.
INSERT IGNORE INTO smart_moto_hub.product_compatibility (product_id, motorcycle_model_id)
SELECT p.id, m.id
FROM smart_moto_hub.products p
JOIN smart_moto_hub.motorcycle_models m
  ON LOWER(m.model) IN ('y15zr', 'y16zr', 'lc135', 'y125zr', 'ex5 dream', 'wave 125', 'rs150r', 'nmax', 'nvx', 'vario 160', 'adv 160', 'xmax', 'zx25r', 'klx150')
WHERE p.sku IN (
 'DEMO-SHP-415-SPROCKET', 'DEMO-SHP-PROTAPER-PADS', 'DEMO-SHP-GEAR-PEDAL',
 'DEMO-SHP-KICKSTART-EX5', 'DEMO-SHP-STEERING-BEARING', 'DEMO-SHP-FOOTREST-Y15',
 'DEMO-SHP-REAR-FOOTREST', 'DEMO-SHP-HANDLEBAR-Y15', 'DEMO-SHP-TIMING-KIT-WAVE',
 'DEMO-SHP-VBELT-NVX', 'DEMO-SHP-CLUTCH-PLATE', 'DEMO-SHP-CVT-ROLLER',
 'DEMO-SHP-EXHAUST-COVER', 'DEMO-SHP-CHAIN-SET-Y15', 'DEMO-SHP-KAWASAKI-FILTER',
 'DEMO-SHP-WHEEL-SET-KLX', 'DEMO-SHP-LED-SIGNAL', 'DEMO-SHP-EX5-SWITCH',
 'DEMO-SHP-SPARK-IRIDIUM'
)
AND (
 (p.sku = 'DEMO-SHP-415-SPROCKET' AND LOWER(m.model) IN ('y15zr', 'lc135', 'y125zr')) OR
 (p.sku = 'DEMO-SHP-PROTAPER-PADS' AND LOWER(m.model) IN ('lc135', 'y15zr', 'y16zr', 'rs150r', 'wave 125')) OR
 (p.sku = 'DEMO-SHP-GEAR-PEDAL' AND LOWER(m.model) IN ('y15zr', 'lc135')) OR
 (p.sku = 'DEMO-SHP-KICKSTART-EX5' AND LOWER(m.model) = 'ex5 dream') OR
 (p.sku = 'DEMO-SHP-STEERING-BEARING' AND LOWER(m.model) IN ('lc135', 'y15zr', 'ex5 dream', 'wave 125')) OR
 (p.sku = 'DEMO-SHP-FOOTREST-Y15' AND LOWER(m.model) = 'y15zr') OR
 (p.sku = 'DEMO-SHP-REAR-FOOTREST' AND LOWER(m.model) IN ('ex5 dream', 'wave 125')) OR
 (p.sku = 'DEMO-SHP-HANDLEBAR-Y15' AND LOWER(m.model) IN ('y15zr', 'y16zr')) OR
 (p.sku = 'DEMO-SHP-TIMING-KIT-WAVE' AND LOWER(m.model) = 'wave 125') OR
 (p.sku = 'DEMO-SHP-VBELT-NVX' AND LOWER(m.model) IN ('nmax', 'nvx')) OR
 (p.sku = 'DEMO-SHP-CLUTCH-PLATE' AND LOWER(m.model) IN ('y15zr', 'lc135', 'wave 125')) OR
 (p.sku = 'DEMO-SHP-CVT-ROLLER' AND LOWER(m.model) IN ('vario 160', 'adv 160')) OR
 (p.sku = 'DEMO-SHP-EXHAUST-COVER' AND LOWER(m.model) = 'y15zr') OR
 (p.sku = 'DEMO-SHP-CHAIN-SET-Y15' AND LOWER(m.model) IN ('y15zr', 'y16zr')) OR
 (p.sku = 'DEMO-SHP-KAWASAKI-FILTER' AND LOWER(m.model) = 'zx25r') OR
 (p.sku = 'DEMO-SHP-WHEEL-SET-KLX' AND LOWER(m.model) = 'klx150') OR
 (p.sku = 'DEMO-SHP-LED-SIGNAL' AND LOWER(m.model) IN ('y15zr', 'y16zr', 'lc135', 'rs150r')) OR
 (p.sku = 'DEMO-SHP-EX5-SWITCH' AND LOWER(m.model) = 'ex5 dream') OR
 (p.sku = 'DEMO-SHP-SPARK-IRIDIUM' AND LOWER(m.model) IN ('vario 160', 'adv 160', 'xmax'))
);
