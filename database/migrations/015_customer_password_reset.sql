CREATE TABLE IF NOT EXISTS customer_password_resets (
  user_id INT UNSIGNED PRIMARY KEY,
  token_digest CHAR(64) UNIQUE,
  credential_digest CHAR(64),
  requested_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  session_version INT NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
