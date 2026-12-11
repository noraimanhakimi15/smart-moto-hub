-- Customer account, loyalty, campaign merchandising and trade-in assessment.
-- Apply once to an existing MySQL/TiDB database before using these features.
CREATE TABLE customer_addresses (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  label VARCHAR(40) NOT NULL DEFAULT 'Home',
  recipient_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  address_line VARCHAR(255) NOT NULL,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  postcode VARCHAR(12) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_customer_addresses_user (user_id),
  CONSTRAINT fk_customer_addresses_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE loyalty_transactions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  points INT NOT NULL,
  reason VARCHAR(120) NOT NULL,
  reference VARCHAR(80) UNIQUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_loyalty_user (user_id),
  CONSTRAINT fk_loyalty_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

ALTER TABLE products
  ADD COLUMN is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN promo_price DECIMAL(10,2) NULL;

ALTER TABLE trade_ins
  ADD COLUMN item_condition VARCHAR(30) NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'ASSESSED',
  ADD COLUMN resale_price DECIMAL(10,2) NULL,
  ADD COLUMN points_awarded INT NOT NULL DEFAULT 0,
  ADD COLUMN inspection_notes VARCHAR(1000) NULL;

-- Seed a small editable home-page assortment. Managers can change these flags
-- from the product editor; no customer stock or pricing data is fabricated.
UPDATE products SET is_featured=TRUE WHERE is_active=TRUE ORDER BY stock_qty DESC, id LIMIT 6;
UPDATE products SET is_new_arrival=TRUE WHERE is_active=TRUE ORDER BY id DESC LIMIT 6;
