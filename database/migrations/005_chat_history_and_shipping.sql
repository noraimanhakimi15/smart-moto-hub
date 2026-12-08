-- Customer chat history and online order fulfilment fields.
ALTER TABLE smart_moto_hub.chat_logs ADD COLUMN response_text TEXT NULL;

ALTER TABLE smart_moto_hub.orders
  MODIFY COLUMN status ENUM('PENDING','PAID','PROCESSING','SHIPPED','DELIVERED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN delivery_method VARCHAR(20) NOT NULL DEFAULT 'PICKUP',
  ADD COLUMN shipping_address TEXT NULL,
  ADD COLUMN shipping_phone VARCHAR(20) NULL,
  ADD COLUMN tracking_number VARCHAR(100) NULL,
  ADD COLUMN shipped_at DATETIME NULL,
  ADD COLUMN delivered_at DATETIME NULL;
