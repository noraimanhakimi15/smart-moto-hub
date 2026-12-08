-- Classroom demo catalog, based on public product listings from NLK, ESR, MKA and RCB.
-- Run after 002_product_variants.sql. All quantities are simulated demo stock.
-- Prices shown in original listings are snapshots, not current supplier quotes.
INSERT INTO smart_moto_hub.categories (name, description) VALUES
 ('Performance Engine', 'Demo performance engine, cooling and fuel parts'),
 ('Transmission', 'Demo clutch, sprocket and transmission parts'),
 ('Suspension', 'Demo motorcycle suspension parts'),
 ('Wheels & Rims', 'Demo sport rims and wheel accessories'),
 ('Accessories', 'Demo motorcycle parts and accessories'),
 ('Brakes', 'Demo braking parts'),
 ('Drivetrain', 'Demo sprockets and drive-chain parts'),
 ('Electrical', 'Demo electrical and starting parts')
ON DUPLICATE KEY UPDATE name = VALUES(name); -- Preserve descriptions already set in this database.

INSERT INTO smart_moto_hub.motorcycle_models (brand, model, engine_cc, year_from)
SELECT 'Yamaha', new_models.model, new_models.engine_cc, new_models.year_from
FROM (
 SELECT 'AEROX' AS model, 155 AS engine_cc, 2017 AS year_from UNION ALL
 SELECT 'R15 V3', 155, 2017 UNION ALL
 SELECT 'XMAX', 250, 2017 UNION ALL
 SELECT 'NMAX', 155, 2015 UNION ALL
 SELECT 'Y16ZR', 155, 2021
) AS new_models
WHERE NOT EXISTS (
 SELECT 1 FROM smart_moto_hub.motorcycle_models existing
 WHERE LOWER(existing.brand) = 'yamaha' AND LOWER(existing.model) = LOWER(new_models.model)
);

-- Captured from public listings on 6 Dec 2026. Ranges use the lowest displayed option.
-- MKA prices are SGD converted at an approximate RM3.2273/SGD solely for this mock.
INSERT INTO smart_moto_hub.products
 (sku, name, description, category_id, supplier_id, cost_price, selling_price, stock_qty, reorder_level, image_url, catalog_source, variant_options, is_active)
VALUES
 ('DEMO-SPROCKET-SET-428', 'Demo Sprocket Set 428', 'Shopee-style grouped demo listing. Choose a supported bike and tooth set; source price and availability are simulated.', (SELECT id FROM smart_moto_hub.categories WHERE name='Drivetrain'), NULL, 89.00, 89.00, 10, 3, NULL, 'X-One demo catalog', JSON_OBJECT('Motorcycle model', JSON_ARRAY('LC135', 'Y15ZR'), 'Tooth set', JSON_ARRAY('14/42', '15/41')), 1),
 ('DEMO-NLK-TIMING-CHAIN', 'NLK HP Racing Timing Chain for Jackrod', 'Demo listing; source: NLK Performance. Universal racing timing chain.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 45.00, 45.00, 8, 2, NULL, 'NLK Performance', JSON_OBJECT('Length', JSON_ARRAY('Standard', 'Long')), 1),
 ('DEMO-NLK-RADIATOR', 'NLK Radiator with Fan Y15ZR / RS150 / LC135', 'Demo listing; source: NLK Performance. Listed price RM190–RM210.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 190.00, 190.00, 8, 2, NULL, 'NLK Performance', JSON_OBJECT('Fan', JSON_ARRAY('Single fan', 'Double fan')), 1),
 ('DEMO-NLK-MONO-200', 'NLK Adjustable Monoshock LC135 200mm', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Suspension'), NULL, 230.00, 230.00, 8, 2, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Red', 'Gold')), 1),
 ('DEMO-NLK-MONO-203', 'NLK Adjustable Monoshock LC135 203mm', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Suspension'), NULL, 230.00, 230.00, 8, 2, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Red', 'Gold')), 1),
 ('DEMO-NLK-TIMING-GEAR', 'NLK Adjustable Timing Gear Y15ZR / Y16ZR / LC135 / NVX155', 'Demo listing; source: NLK Performance. Listed price RM35–RM68.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 35.00, 35.00, 10, 3, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Red', 'Gold')), 1),
 ('DEMO-NLK-ADAPTER', 'NLK Alloy Adapter Y15ZR / LC135', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 15.00, 15.00, 12, 3, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Silver', 'Black')), 1),
 ('DEMO-NLK-CARB-TRUMPET', 'NLK Alloy Carburetor Trumpet LC135', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 22.00, 22.00, 10, 3, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Silver', 'Black', 'Red')), 1),
 ('DEMO-NLK-BALANCER', 'NLK Balancer Stopper LC135 / SRL115-FI', 'Demo listing; source: NLK Performance. Listed price RM88–RM115.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 88.00, 88.00, 8, 2, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Red')), 1),
 ('DEMO-NLK-SPACER', 'NLK Alloy Spacer Gasket LC135', 'Demo listing; source: NLK Performance. Listed price RM6–RM68.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 6.00, 6.00, 15, 4, NULL, 'NLK Performance', JSON_OBJECT('Thickness', JSON_ARRAY('Standard', 'Thick')), 1),
 ('DEMO-NLK-BOLT-FLANGE', 'NLK Bolt Flange Y16ZR / Y15ZR / LC135 / RS150', 'Demo listing; source: NLK Performance. Listed price RM40–RM48.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 40.00, 40.00, 10, 3, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Silver', 'Black')), 1),
 ('DEMO-NLK-CAM-BEARING', 'NLK Cam Bearing 6001 / 6906', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 32.00, 32.00, 10, 3, NULL, 'NLK Performance', JSON_OBJECT('Bearing size', JSON_ARRAY('6001', '6906')), 1),
 ('DEMO-NLK-CAM-STOPPER', 'NLK Cam Shaft Stopper LC135 / Y115ZR', 'Demo listing; source: NLK Performance. Listed price RM12–RM25.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 12.00, 12.00, 10, 3, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Silver', 'Black')), 1),
 ('DEMO-NLK-THROTTLE', 'NLK Throttle Body Y15ZR Silver CNC', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 170.00, 170.00, 5, 2, NULL, 'NLK Performance', JSON_OBJECT('Colour', JSON_ARRAY('Silver')), 1),
 ('DEMO-NLK-SUPERHEAD-RS', 'NLK Superhead RS150 CNC', 'Demo listing; source: NLK Performance. Listed price RM590–RM629.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 590.00, 590.00, 4, 1, NULL, 'NLK Performance', JSON_OBJECT('Finish', JSON_ARRAY('CNC')), 1),
 ('DEMO-NLK-PISTON', 'NLK Forged 62mm Superhead Piston LC135 / Y15ZR / RS150', 'Demo listing; source: NLK Performance. Listed price RM145–RM165.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 145.00, 145.00, 6, 2, NULL, 'NLK Performance', JSON_OBJECT('Bore', JSON_ARRAY('62mm')), 1),
 ('DEMO-NLK-HYPERCLUTCH', 'NLK Hyperclutch Racing Y15ZR', 'Demo listing; source: NLK Performance.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 85.00, 85.00, 8, 2, NULL, 'NLK Performance', JSON_OBJECT('Plate', JSON_ARRAY('Standard', 'Heavy duty')), 1),

 ('DEMO-ESR-MONOSHOCK', 'ESR Monoshock Y15ZR', 'Demo listing; source: ESR Motor Parts. Fitment shown as Y15ZR V1 / V2.', (SELECT id FROM smart_moto_hub.categories WHERE name='Suspension'), NULL, 210.00, 210.00, 6, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Colour', JSON_ARRAY('Purple', 'Green', 'Red')), 1),
 ('DEMO-ESR-STARTER', 'ESR Racing Starter', 'Demo listing; source: ESR Motor Parts. Listed product has multiple motorcycle-model options.', (SELECT id FROM smart_moto_hub.categories WHERE name='Electrical'), NULL, 145.00, 145.00, 6, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Model', JSON_ARRAY('Y15ZR / Y16ZR', 'LC135 5S', 'LC135 4S', 'RS150 / RSX / Z15GT')), 1),
 ('DEMO-ESR-SEAT', 'ESR Motorcycle Seat', 'Demo listing; source: ESR Motor Parts. Multiple model, logo and shape options are listed.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 130.00, 130.00, 6, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Model/Style', JSON_ARRAY('Y15 curve logo', 'Y15 flat logo', 'Y16ZR curve logo', 'LC135 V1 logo', 'LC135 V8 flat logo', 'RS150 curve logo')), 1),
 ('DEMO-ESR-HYPERCLUTCH', 'ESR Hyperclutch', 'Demo listing; source: ESR Motor Parts. Multiple motorcycle-model options.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 70.00, 70.00, 8, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Model', JSON_ARRAY('Y15ZR', 'LC135 4S', 'LC135 5S', 'Y125ZR', 'EX5 Dream')), 1),
 ('DEMO-ESR-BEARING', 'ESR Engine Bearing', 'Demo listing; source: ESR Motor Parts. Multiple motorcycle-model options.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 85.00, 85.00, 8, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Model', JSON_ARRAY('Y15ZR', 'Y16ZR', 'LC135 5S', 'LC135 4S', 'Wave 125', 'RS150')), 1),
 ('DEMO-ESR-RADIATOR', 'ESR Racing Radiator', 'Demo listing; source: ESR Motor Parts. Listed as a big-capacity radiator with fan options.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 330.00, 330.00, 4, 1, NULL, 'ESR Motor Parts', JSON_OBJECT('Model/Fan', JSON_ARRAY('Y15ZR double fan', 'Y15ZR single fan', 'LC135 double fan', 'Y16ZR single fan', 'NVX V1', 'NVX V2')), 1),
 ('DEMO-ESR-CAMSHAFT', 'ESR Bearing Camshaft EX5', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 65.00, 65.00, 8, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Version', JSON_ARRAY('Standard', 'Bearing')), 1),
 ('DEMO-ESR-BRAKE-DISC', 'ESR Floating T-Drive Brake Disc RXZ', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Brakes'), NULL, 290.00, 290.00, 4, 1, NULL, 'ESR Motor Parts', JSON_OBJECT('Colour', JSON_ARRAY('Silver', 'Gold')), 1),
 ('DEMO-ESR-AUTO-SHOE', 'ESR Auto Shoe', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 38.00, 38.00, 10, 3, NULL, 'ESR Motor Parts', JSON_OBJECT('Fitment', JSON_ARRAY('Standard')), 1),
 ('DEMO-ESR-CLUTCH-HOUSING', 'ESR Clutch Housing', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 95.00, 95.00, 8, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Fitment', JSON_ARRAY('Standard')), 1),
 ('DEMO-ESR-SPRING-CLUTCH', 'ESR Clutch Spring', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 40.00, 40.00, 12, 3, NULL, 'ESR Motor Parts', JSON_OBJECT('Set', JSON_ARRAY('Standard set')), 1),
 ('DEMO-ESR-GEAR-SET', 'ESR Racing Gear Set', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 90.00, 90.00, 6, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Ratio', JSON_ARRAY('Standard', 'Racing')), 1),
 ('DEMO-ESR-THROTTLE-XMAX', 'ESR Throttle Body XMAX', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 190.00, 190.00, 4, 1, NULL, 'ESR Motor Parts', JSON_OBJECT('Size', JSON_ARRAY('Standard')), 1),
 ('DEMO-ESR-AIR-FILTER', 'ESR Air Filter Z15GT', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 35.00, 35.00, 10, 3, NULL, 'ESR Motor Parts', JSON_OBJECT('Type', JSON_ARRAY('Standard')), 1),
 ('DEMO-ESR-EXHAUST', 'ESR Exhaust Back Pressure Y15ZR', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 220.00, 220.00, 4, 1, NULL, 'ESR Motor Parts', JSON_OBJECT('Colour', JSON_ARRAY('Silver', 'Black')), 1),
 ('DEMO-ESR-PUSH-ROD', 'ESR 6-Plate Push Rod Conversion Kit', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Transmission'), NULL, 15.00, 15.00, 10, 3, NULL, 'ESR Motor Parts', JSON_OBJECT('Plate', JSON_ARRAY('6 plate')), 1),
 ('DEMO-ESR-ENGINE-BALANCER', 'ESR Engine Balancer Y15ZR', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 95.00, 95.00, 6, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Finish', JSON_ARRAY('Standard')), 1),
 ('DEMO-ESR-OIL-PUMP', 'ESR Oil Pump', 'Demo listing; source: ESR Motor Parts.', (SELECT id FROM smart_moto_hub.categories WHERE name='Performance Engine'), NULL, 65.00, 65.00, 8, 2, NULL, 'ESR Motor Parts', JSON_OBJECT('Fitment', JSON_ARRAY('Standard')), 1),

 ('DEMO-RCB-CT600', 'RCB Sport Rim CT600', 'Demo listing; source: RCB Malaysia. Starting price RM777.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 777.00, 777.00, 4, 1, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold', 'Red'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-SP500', 'RCB SP500 Sport Rim', 'Demo listing; source: RCB Malaysia. Starting price RM293.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 293.00, 293.00, 6, 2, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold', 'Red'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-ALLOY-WHEELS', 'RCB Alloy Wheels', 'Demo listing; source: RCB Malaysia. Starting price RM133.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 133.00, 133.00, 8, 2, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-CR55', 'RCB CR55 Carbon Sport Rim', 'Demo listing; source: RCB Malaysia. Starting price RM7,822.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 7822.00, 7822.00, 2, 1, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-E-SERIES', 'RCB E-Series Alloy Wheels', 'Demo listing; source: RCB Malaysia. Product page showed sold out when surveyed.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 159.00, 159.00, 0, 1, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-FG560', 'RCB Forged Rim FG560', 'Demo listing; source: RCB Malaysia. Starting price RM5,258.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 5258.00, 5258.00, 2, 1, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-JET-VALVE', 'RCB Jet Air Valve Stems', 'Demo listing; source: RCB Malaysia.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 63.00, 63.00, 12, 3, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Red', 'Blue', 'Gold')), 1),
 ('DEMO-RCB-SPOKES', 'RCB Spokes', 'Demo listing; source: RCB Malaysia.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 37.00, 37.00, 15, 4, NULL, 'RCB', JSON_OBJECT('Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-SP800', 'RCB Sport Rim SP800', 'Demo listing; source: RCB Malaysia. Starting price RM610.', (SELECT id FROM smart_moto_hub.categories WHERE name='Wheels & Rims'), NULL, 610.00, 610.00, 4, 1, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold', 'Red'), 'Size', JSON_ARRAY('Model specific')), 1),
 ('DEMO-RCB-TANK-VALVE', 'RCB Tank V2 Air Valve Stems', 'Demo listing; source: RCB Malaysia. Product page showed sold out when surveyed.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 63.00, 63.00, 0, 1, NULL, 'RCB', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Red', 'Blue', 'Gold')), 1),

 ('DEMO-MKA-BALANCER', 'RCB M5 Balancer', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD15; approx RM48.41 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 48.41, 48.41, 8, 2, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold', 'Red')), 1),
 ('DEMO-MKA-LEVER-S3', 'RCB S3 Series Lever Set', 'Merged demo listing for several models; source: MKA Motorparts Asia. Listed at SGD45; approx RM145.23 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 145.23, 145.23, 6, 2, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Motorcycle model', JSON_ARRAY('AEROX', 'R15 V3', 'XMAX', 'NMAX', 'Y15ZR', 'Y16ZR'), 'Colour', JSON_ARRAY('Black', 'Gold', 'Red')), 1),
 ('DEMO-MKA-SUOMY-PINLOCK', 'SUOMY SR-GP Pinlock 120 MaxVision', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD50; approx RM161.37 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 161.37, 161.37, 5, 1, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Size', JSON_ARRAY('Standard')), 1),
 ('DEMO-MKA-SUOMY-VISOR', 'SUOMY SR-GP Visor', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD80; approx RM258.18 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 258.18, 258.18, 5, 1, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Tint', JSON_ARRAY('Clear', 'Smoke', 'Iridium')), 1),
 ('DEMO-MKA-ENGINE-GUARD', 'Bonamici Racing Engine Guard Set', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD225; approx RM726.14 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 726.14, 726.14, 3, 1, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Fitment', JSON_ARRAY('Model specific')), 1),
 ('DEMO-MKA-CBR-CAP', 'Bonamici Racing Honda CBR1000 2017 Fuel Tank Cap', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD160; approx RM516.37 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 516.37, 516.37, 3, 1, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold', 'Red')), 1),
 ('DEMO-MKA-GSX-CAP', 'Bonamici Racing Suzuki GSX-R1000 2017 Fuel Tank Cap', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD160; approx RM516.37 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 516.37, 516.37, 3, 1, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold', 'Red')), 1),
 ('DEMO-MKA-DUCATI-CLAMP', 'Bonamici Racing Ducati Panigale V4 Triple Clamp', 'Demo listing; source: MKA Motorparts Asia. Listed at SGD500; approx RM1,613.65 at SGD/MYR 3.2273 on 6 Dec 2026.', (SELECT id FROM smart_moto_hub.categories WHERE name='Accessories'), NULL, 1613.65, 1613.65, 2, 1, NULL, 'MKA Motorparts Asia', JSON_OBJECT('Colour', JSON_ARRAY('Black', 'Gold')), 1)
ON DUPLICATE KEY UPDATE
 name = VALUES(name), description = VALUES(description), category_id = VALUES(category_id),
 selling_price = VALUES(selling_price), catalog_source = VALUES(catalog_source),
 variant_options = VALUES(variant_options), is_active = VALUES(is_active);

-- Only assign fitment when the model is stated in the product title.
INSERT IGNORE INTO smart_moto_hub.product_compatibility (product_id, motorcycle_model_id)
SELECT p.id, m.id
FROM smart_moto_hub.products p
JOIN smart_moto_hub.motorcycle_models m ON LOWER(p.name) LIKE CONCAT('%', LOWER(m.model), '%')
WHERE p.sku LIKE 'DEMO-%';

INSERT IGNORE INTO smart_moto_hub.product_compatibility (product_id, motorcycle_model_id)
SELECT p.id, m.id
FROM smart_moto_hub.products p
JOIN smart_moto_hub.motorcycle_models m ON LOWER(m.model) IN ('lc135', 'y15zr')
WHERE p.sku = 'DEMO-SPROCKET-SET-428';

INSERT IGNORE INTO smart_moto_hub.product_compatibility (product_id, motorcycle_model_id)
SELECT p.id, m.id
FROM smart_moto_hub.products p
JOIN smart_moto_hub.motorcycle_models m ON LOWER(m.model) IN ('aerox', 'r15 v3', 'xmax', 'nmax', 'y15zr', 'y16zr')
WHERE p.sku = 'DEMO-MKA-LEVER-S3';
