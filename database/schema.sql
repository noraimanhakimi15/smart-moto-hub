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

-- Drop in reverse dependency order so the script can be re-run in dev
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS order_items, orders, stock_movements,
  product_compatibility, motorcycle_models, products,
  suppliers, categories, users, roles;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------- Module 1: users & roles ----------
CREATE TABLE roles (
  id    TINYINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name  VARCHAR(20) NOT NULL UNIQUE          -- admin | staff | customer
) ENGINE=InnoDB;

CREATE TABLE users (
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
CREATE TABLE categories (
  id           INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name         VARCHAR(80) NOT NULL UNIQUE,
  description  VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE suppliers (
  id               INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name             VARCHAR(120) NOT NULL,
  contact_person   VARCHAR(100),
  phone            VARCHAR(20),
  email            VARCHAR(120),
  address          VARCHAR(255),
  lead_time_days   SMALLINT UNSIGNED NOT NULL DEFAULT 3,  -- used by Module 5 batching
  is_active        BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE products (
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
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                 ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id),
  CONSTRAINT fk_products_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    ON DELETE SET NULL,
  CONSTRAINT chk_products_price CHECK (selling_price >= 0 AND cost_price >= 0)
) ENGINE=InnoDB;

CREATE TABLE stock_movements (
  id             INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_id     INT UNSIGNED NOT NULL,
  user_id        INT UNSIGNED,                           -- who did it
  movement_type  ENUM('IN','OUT','ADJUST') NOT NULL,
  quantity       INT NOT NULL,                           -- always positive; type gives direction
  reference      VARCHAR(60),                            -- e.g. order id or supplier invoice no.
  note           VARCHAR(255),
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sm_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_sm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_sm_qty CHECK (quantity > 0)
) ENGINE=InnoDB;

-- ---------- Compatibility (used by Module 4 chatbot) ----------
CREATE TABLE motorcycle_models (
  id         INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  brand      VARCHAR(40) NOT NULL,
  model      VARCHAR(60) NOT NULL,
  engine_cc  SMALLINT UNSIGNED,
  year_from  SMALLINT UNSIGNED,
  year_to    SMALLINT UNSIGNED,                          -- NULL = still in production
  UNIQUE KEY uq_brand_model (brand, model)
) ENGINE=InnoDB;

CREATE TABLE product_compatibility (
  product_id           INT UNSIGNED NOT NULL,
  motorcycle_model_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id, motorcycle_model_id),
  CONSTRAINT fk_pc_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_pc_model FOREIGN KEY (motorcycle_model_id) REFERENCES motorcycle_models(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------- Module 3: sales (minimal core; Irfan extends) ----------
CREATE TABLE orders (
  id              INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  customer_id     INT UNSIGNED,                          -- NULL = walk-in customer
  staff_id        INT UNSIGNED,                          -- NULL = online order
  order_type      ENUM('POS','ONLINE') NOT NULL,
  status          ENUM('PENDING','PAID','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
  payment_method  VARCHAR(30),                           -- CASH | DUITNOW | FPX ...
  total_amount    DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id           INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id     INT UNSIGNED NOT NULL,
  product_id   INT UNSIGNED NOT NULL,
  quantity     INT NOT NULL,
  unit_price   DECIMAL(10,2) NOT NULL,                   -- price at time of sale
  unit_cost    DECIMAL(10,2) NOT NULL DEFAULT 0.00,      -- cost at time of sale (margin reports)
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT chk_oi_qty CHECK (quantity > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_orders_created ON orders(created_at);
CREATE INDEX idx_sm_product_date ON stock_movements(product_id, created_at);
