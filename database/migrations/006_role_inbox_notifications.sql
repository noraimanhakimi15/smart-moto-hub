-- Persistent per-user inbox for role-specific shop, sales and booking updates.
CREATE TABLE IF NOT EXISTS smart_moto_hub.notifications (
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
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES smart_moto_hub.users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
