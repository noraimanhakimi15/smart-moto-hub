-- ============================================================
-- Smart Moto-Hub - shared database schema (MySQL 8 / XAMPP MariaDB)
-- Workshop 2 (BITU 3923) - Group 2
--
-- Only SHARED tables live here. Module owners add their own tables
-- (payments, chat logs, forecasts, batching...) in new files:
--   database/m3_extra.sql, database/m4_extra.sql, ...
-- Announce changes to shared tables in the group chat BEFORE pushing.
-- ============================================================

CREATE DATABASE IF NOT EXISTS smart_moto_hub
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smart_moto_hub;

-- (No DROP statements: this DB is SHARED. Never drop tables here.)

-- ---------- Module 1: users & roles ----------
CREATE TABLE IF NOT EXISTS roles (
  id    TINYINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name  VARCHAR(20) NOT NULL UNIQUE          -- admin | staff | customer
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id             INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  role_id        TINYINT UNSIGNED NOT NULL,
  full_name      VARCHAR(100) NOT NULL,
  email          VARCHAR(120) NOT NULL UNIQUE,
  phone          VARCHAR(20),
  password_hash  VARCHAR(255) NOT NULL,       -- never store plain passwords
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                 ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

-- ---------- Module 2: inventory ----------
CREATE TABLE IF NOT EXISTS categories (
  id           INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name         VARCHAR(80) NOT NULL UNIQUE,
  description  VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
  id               INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name             VARCHAR(120) NOT NULL,
  contact_person   VARCHAR(100),
  phone            VARCHAR(20),
  email            VARCHAR(120),
  address          VARCHAR(255),
  lead_time_days   SMALLINT UNSIGNED NOT NULL DEFAULT 3,  -- used by Module 5 batching
  is_active        BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id             INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  sku            VARCHAR(40) NOT NULL UNIQUE,
  name           VARCHAR(150) NOT NULL,
  description    TEXT,
  category_id    INT UNSIGNED NOT NULL,
  supplier_id    INT UNSIGNED,
  cost_price     DECIMAL(10,2) NOT NULL DEFAULT 0.00,   -- needed for margin (Module 5)
  selling_price  DECIMAL(10,2) NOT NULL,
  stock_qty      INT NOT NULL DEFAULT 0,
  reorder_level  INT NOT NULL DEFAULT 5,                -- low-stock alert threshold
  image_url      VARCHAR(255),
  catalog_source VARCHAR(80),
  variant_options JSON NULL,                            -- e.g. {"Colour":["Black","Red"],"Size":["S","M"]}
  variant_group  VARCHAR(80) NULL,                      -- products in one Shopee-style listing
  variant_label  VARCHAR(100) NULL,                     -- specific SKU choice, e.g. LC135 / 0.8 L
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                 ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id),
  CONSTRAINT fk_products_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    ON DELETE SET NULL,
  KEY idx_products_category (category_id),
  CONSTRAINT chk_products_price CHECK (selling_price >= 0 AND cost_price >= 0),
  KEY idx_products_variant_group (variant_group)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_movements (
  id             INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_id     INT UNSIGNED NOT NULL,
  user_id        INT UNSIGNED,                           -- who did it
  movement_type  ENUM('IN','OUT','ADJUST') NOT NULL,
  quantity       INT NOT NULL,                           -- always positive; type gives direction
  reference      VARCHAR(60),                            -- e.g. order id or supplier invoice no.
  note           VARCHAR(255),
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sm_product_date (product_id, created_at),
  CONSTRAINT fk_sm_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_sm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_sm_qty CHECK (quantity > 0)
) ENGINE=InnoDB;

-- ---------- Compatibility (used by Module 4 chatbot) ----------
CREATE TABLE IF NOT EXISTS motorcycle_models (
  id         INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  brand      VARCHAR(40) NOT NULL,
  model      VARCHAR(60) NOT NULL,
  engine_cc  SMALLINT UNSIGNED,
  year_from  SMALLINT UNSIGNED,
  year_to    SMALLINT UNSIGNED,                          -- NULL = still in production
  UNIQUE KEY uq_brand_model (brand, model)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_compatibility (
  product_id           INT UNSIGNED NOT NULL,
  motorcycle_model_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id, motorcycle_model_id),
  CONSTRAINT fk_pc_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_pc_model FOREIGN KEY (motorcycle_model_id) REFERENCES motorcycle_models(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- Module 3: sales (minimal core; Irfan extends) ----------
CREATE TABLE IF NOT EXISTS orders (
  id              INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  customer_id     INT UNSIGNED,                          -- NULL = walk-in customer
  staff_id        INT UNSIGNED,                          -- NULL = online order
  order_type      ENUM('POS','ONLINE') NOT NULL,
  status          ENUM('PENDING','PAID','PROCESSING','READY_FOR_PICKUP','SHIPPED','DELIVERED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  payment_method  VARCHAR(30),                           -- CASH | DUITNOW | FPX ...
  delivery_method VARCHAR(20) NOT NULL DEFAULT 'PICKUP',
  shipping_address TEXT,
  shipping_phone  VARCHAR(20),
  tracking_number VARCHAR(100),
  shipped_at      DATETIME,
  delivered_at    DATETIME,
  total_amount    DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_orders_created (created_at),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id           INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id     INT UNSIGNED NOT NULL,
  product_id   INT UNSIGNED NOT NULL,
  quantity     INT NOT NULL,
  unit_price   DECIMAL(10,2) NOT NULL,                   -- price at time of sale
  unit_cost    DECIMAL(10,2) NOT NULL DEFAULT 0.00,      -- cost at time of sale (margin reports)
  selected_options JSON NULL,                            -- selected product colour/size etc.
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT chk_oi_qty CHECK (quantity > 0)
) ENGINE=InnoDB;

-- ---------- Demo return / refund requests ----------
CREATE TABLE IF NOT EXISTS return_requests (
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
  CONSTRAINT fk_return_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_return_quantity CHECK (quantity > 0)
) ENGINE=InnoDB;

-- ---------- Service bookings ----------
CREATE TABLE IF NOT EXISTS service_bookings (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  staff_id INT UNSIGNED,
  order_id INT UNSIGNED,
  customer_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  bike_model VARCHAR(100) NOT NULL,
  bike_year SMALLINT UNSIGNED,
  registration_no VARCHAR(20),
  service_type VARCHAR(80) NOT NULL,
  description VARCHAR(1000) NOT NULL,
  requested_at DATETIME NOT NULL,
  scheduled_at DATETIME,
  duration_minutes INT,
  status ENUM('PENDING','CONFIRMED','REJECTED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
  deposit_amount DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  deposit_status VARCHAR(20) NOT NULL DEFAULT 'NOT_REQUIRED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_service_booking_date_status (requested_at, status),
  KEY idx_service_booking_staff_time (staff_id, scheduled_at, status),
  CONSTRAINT fk_service_booking_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_service_booking_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_service_booking_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------- Role-aware inbox ----------
CREATE TABLE IF NOT EXISTS notifications (
  id          INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  category    VARCHAR(24) NOT NULL,
  title       VARCHAR(140) NOT NULL,
  message     VARCHAR(500) NOT NULL,
  entity_type VARCHAR(40),
  entity_id   INT UNSIGNED,
  link        VARCHAR(255),
  read_at     DATETIME,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notifications_user_unread (user_id, read_at, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
