-- Customers who register with email must confirm the address before logging in.
-- A row exists only while the address is unconfirmed; existing accounts have no row.
CREATE TABLE IF NOT EXISTS customer_email_verifications (
  user_id INT UNSIGNED PRIMARY KEY,
  token_digest CHAR(64) NOT NULL UNIQUE,
  requested_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
