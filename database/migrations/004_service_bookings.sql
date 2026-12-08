-- Additive service booking table for Smart Moto-Hub.
-- Safe to run on TiDB/MySQL after selecting smart_moto_hub.
CREATE TABLE IF NOT EXISTS smart_moto_hub.service_bookings (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  staff_id INT UNSIGNED NULL,
  order_id INT UNSIGNED NULL,
  customer_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  bike_model VARCHAR(100) NOT NULL,
  bike_year SMALLINT UNSIGNED NULL,
  registration_no VARCHAR(20) NULL,
  service_type VARCHAR(80) NOT NULL,
  description VARCHAR(1000) NOT NULL,
  requested_at DATETIME NOT NULL,
  scheduled_at DATETIME NULL,
  duration_minutes INT NULL,
  status ENUM('PENDING','CONFIRMED','REJECTED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
  deposit_amount DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  deposit_status VARCHAR(20) NOT NULL DEFAULT 'NOT_REQUIRED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_service_booking_date_status (requested_at, status),
  KEY idx_service_booking_staff_time (staff_id, scheduled_at, status),
  CONSTRAINT fk_service_booking_customer FOREIGN KEY (customer_id) REFERENCES smart_moto_hub.users(id) ON DELETE CASCADE,
  CONSTRAINT fk_service_booking_staff FOREIGN KEY (staff_id) REFERENCES smart_moto_hub.users(id) ON DELETE SET NULL,
  CONSTRAINT fk_service_booking_order FOREIGN KEY (order_id) REFERENCES smart_moto_hub.orders(id) ON DELETE SET NULL
) ENGINE=InnoDB;
