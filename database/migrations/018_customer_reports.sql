CREATE TABLE IF NOT EXISTS customer_reports (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 customer_id INT UNSIGNED NOT NULL,
 subject VARCHAR(120) NOT NULL,
 details TEXT NOT NULL,
 status VARCHAR(20) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX customer_reports_owner (customer_id,id),
 FOREIGN KEY (customer_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS report_updates (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 report_id INT UNSIGNED NOT NULL,
 status VARCHAR(20) NOT NULL,
 message TEXT NOT NULL,
 email_state VARCHAR(12) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX report_updates_parent (report_id,id),
 FOREIGN KEY (report_id) REFERENCES customer_reports(id)
);
