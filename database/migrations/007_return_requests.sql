-- Customer return requests and sandbox refund records.
-- Review and apply once before enabling the Returns pages on the live database.
CREATE TABLE IF NOT EXISTS smart_moto_hub.return_requests (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id INT UNSIGNED NOT NULL,
  order_item_id INT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  reviewed_by INT UNSIGNED,
  quantity INT UNSIGNED NOT NULL,
  reason VARCHAR(80) NOT NULL,
  description VARCHAR(1000) NOT NULL,
  evidence_url VARCHAR(500),
  status ENUM('REQUESTED','APPROVED','REJECTED','REFUNDED') NOT NULL DEFAULT 'REQUESTED',
  refund_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  staff_note VARCHAR(500),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME,
  refunded_at DATETIME,
  KEY idx_return_customer_status (customer_id, status, created_at),
  KEY idx_return_order_item (order_item_id, status),
  CONSTRAINT fk_return_order FOREIGN KEY (order_id) REFERENCES smart_moto_hub.orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_order_item FOREIGN KEY (order_item_id) REFERENCES smart_moto_hub.order_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_customer FOREIGN KEY (customer_id) REFERENCES smart_moto_hub.users(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_reviewer FOREIGN KEY (reviewed_by) REFERENCES smart_moto_hub.users(id) ON DELETE SET NULL,
  CONSTRAINT chk_return_quantity CHECK (quantity > 0)
) ENGINE=InnoDB;
