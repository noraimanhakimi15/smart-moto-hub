-- Add an explicit listing group and SKU variation label for Shopee-style product cards.
ALTER TABLE products
  ADD COLUMN variant_group VARCHAR(80) NULL,
  ADD COLUMN variant_label VARCHAR(100) NULL,
  ADD KEY idx_products_variant_group (variant_group);

-- Group existing products that differ by fitment or pack size, while preserving
-- each SKU's independent price and stock record.
UPDATE products
SET variant_group='sprocket-set-428', variant_label='LC135',
    variant_options=JSON_OBJECT('Motorcycle model', JSON_ARRAY('LC135'), 'Tooth set', JSON_ARRAY('14/42', '15/41'))
WHERE sku='SPR-428-LC135';

UPDATE products
SET variant_group='sprocket-set-428', variant_label='Y15ZR',
    variant_options=JSON_OBJECT('Motorcycle model', JSON_ARRAY('Y15ZR'), 'Tooth set', JSON_ARRAY('14/42', '15/41'))
WHERE sku='SPR-428-Y15';

-- This demo row duplicated the two real sprocket SKUs. Retain it for history,
-- but keep it out of the customer catalogue after folding its tooth choices in above.
UPDATE products SET is_active=0 WHERE sku='DEMO-SPROCKET-SET-428';

UPDATE products SET variant_group='front-brake-pad', variant_label='LC135'
WHERE sku='BRK-PAD-F-LC';
UPDATE products SET variant_group='front-brake-pad', variant_label='RS150R'
WHERE sku='BRK-PAD-F-RS';

UPDATE products SET variant_group='engine-oil-10w40', variant_label='1 L'
WHERE sku='OIL-10W40-1L';
UPDATE products SET variant_group='engine-oil-10w40', variant_label='0.8 L'
WHERE sku='OIL-10W40-800';

UPDATE products SET variant_group='air-filter', variant_label='LC135'
WHERE sku='AIR-FLT-LC135';
UPDATE products SET variant_group='air-filter', variant_label='RS150R'
WHERE sku='AIR-FLT-RS150';

UPDATE products SET variant_group='tyre-17-tubeless', variant_label='70/90-17'
WHERE sku='TYR-70-90-17';
UPDATE products SET variant_group='tyre-17-tubeless', variant_label='80/90-17'
WHERE sku='TYR-80-90-17';

UPDATE products SET variant_group='nlk-adjustable-monoshock-lc135', variant_label='200 mm'
WHERE sku='DEMO-NLK-MONO-200';
UPDATE products SET variant_group='nlk-adjustable-monoshock-lc135', variant_label='203 mm'
WHERE sku='DEMO-NLK-MONO-203';
