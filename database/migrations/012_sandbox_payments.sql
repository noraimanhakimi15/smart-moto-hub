-- Persist each FPX sandbox checkout attempt for online orders and booking deposits.
-- Apply once before enabling the payment gateway simulation.
CREATE TABLE IF NOT EXISTS smart_moto_hub.payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED,
  booking_id INT UNSIGNED,
  provider VARCHAR(30) NOT NULL DEFAULT 'FPX_SANDBOX',
  bank_code VARCHAR(30) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'MYR',
  status ENUM('PENDING','SUCCEEDED','FAILED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  gateway_reference VARCHAR(40) NOT NULL,
  failure_reason VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_gateway_reference (gateway_reference),
  KEY idx_payments_user_created (user_id, created_at),
  KEY idx_payments_order_status (order_id, status),
  KEY idx_payments_booking_status (booking_id, status),
  CONSTRAINT fk_payments_user FOREIGN KEY (user_id) REFERENCES smart_moto_hub.users(id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES smart_moto_hub.orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES smart_moto_hub.service_bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB;
