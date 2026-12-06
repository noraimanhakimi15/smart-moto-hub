-- Additive tables for module-specific features. No existing tables are dropped.
USE smart_moto_hub;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  action VARCHAR(20) NOT NULL,
  entity VARCHAR(80) NOT NULL,
  entity_id INT UNSIGNED NULL,
  detail VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_audit_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS e_invoices (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id INT UNSIGNED NOT NULL UNIQUE,
  invoice_no VARCHAR(40) NOT NULL UNIQUE,
  buyer_name VARCHAR(120) NOT NULL,
  buyer_tin VARCHAR(30) NOT NULL DEFAULT 'EI00000000010',
  total_excl_tax DECIMAL(10,2) NOT NULL,
  tax_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total_incl_tax DECIMAL(10,2) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'VALID (sandbox)',
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_invoice_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS faqs (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  question VARCHAR(255) NOT NULL,
  answer TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS chat_logs (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id INT UNSIGNED NULL,
  motorcycle_model_id INT UNSIGNED NULL,
  question VARCHAR(1000) NOT NULL,
  recommended_product_ids JSON NOT NULL,
  flagged_wrong BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chat_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_chat_model FOREIGN KEY (motorcycle_model_id) REFERENCES motorcycle_models(id) ON DELETE SET NULL,
  KEY idx_chat_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trade_ins (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_desc VARCHAR(255) NOT NULL,
  material VARCHAR(60) NOT NULL,
  weight_kg DECIMAL(10,2) NOT NULL,
  customer_id INT UNSIGNED NULL,
  created_at DATE NOT NULL DEFAULT (CURRENT_DATE),
  CONSTRAINT fk_tradein_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS batch_orders (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  supplier_id INT UNSIGNED NULL,
  product_ids JSON NOT NULL,
  separate_trips INT NOT NULL DEFAULT 0,
  batched_trips INT NOT NULL DEFAULT 1,
  status ENUM('SUGGESTED','APPROVED','REJECTED') NOT NULL DEFAULT 'SUGGESTED',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_batch_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS emission_factors (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  value DECIMAL(10,3) NOT NULL,
  source VARCHAR(255) NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO emission_factors (id, name, unit, value, source) VALUES
  (1, 'Van delivery (diesel)', 'kg CO2e / trip', 6.8, 'Illustrative estimate; replace with a cited local source.'),
  (2, 'Paper receipt', 'g per receipt', 2.5, 'Illustrative estimate; replace with a cited source.'),
  (3, 'Delivery savings per consolidated trip', 'RM / trip', 25, 'Illustrative estimate; replace with X-One supplier cost evidence.');
