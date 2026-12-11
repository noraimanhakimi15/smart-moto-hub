CREATE TABLE IF NOT EXISTS monthly_sales_targets (
  target_month DATE PRIMARY KEY,
  amount DECIMAL(14,2) NOT NULL
);
