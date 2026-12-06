-- Smart Moto-Hub role split.
-- Run once against the existing database before creating Manager/Boss accounts.
-- Existing users keep their role_id; renaming role id 1 turns current admins into Managers.
UPDATE roles
SET name = 'manager'
WHERE name = 'admin';

-- Current project roles use ids 1-3, so id 4 is reserved for Boss.
INSERT IGNORE INTO roles (id, name)
VALUES (4, 'boss');
