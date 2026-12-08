-- Run once against smart_moto_hub before restarting the backend.
-- Adds product option choices and stores the customer's selections on order lines.
ALTER TABLE smart_moto_hub.products ADD COLUMN variant_options JSON NULL;
ALTER TABLE smart_moto_hub.products ADD COLUMN catalog_source VARCHAR(80) NULL;
ALTER TABLE smart_moto_hub.order_items ADD COLUMN selected_options JSON NULL;
