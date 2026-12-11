CREATE TABLE IF NOT EXISTS replacement_inspections (
 booking_id INT UNSIGNED PRIMARY KEY,
 order_item_id INT UNSIGNED NOT NULL,
 part_name VARCHAR(150) NOT NULL,
 outcome VARCHAR(20) NULL,
 notes VARCHAR(1000) NULL,
 points INT NOT NULL DEFAULT 0,
 listing_id INT UNSIGNED UNIQUE,
 KEY idx_inspection_item (order_item_id),
 FOREIGN KEY (booking_id) REFERENCES service_bookings(id),
 FOREIGN KEY (order_item_id) REFERENCES order_items(id),
 FOREIGN KEY (listing_id) REFERENCES products(id)
);
