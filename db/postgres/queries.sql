SELECT o.id, o.status, o.created_at,
       COALESCE(SUM(oi.qty * oi.unit_price), 0)::numeric(12,2) AS total_value
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.id
WHERE o.customer_id = $1
GROUP BY o.id
ORDER BY o.created_at DESC;

SELECT p.id, p.name, SUM(oi.qty) AS total_qty
FROM order_items oi
JOIN orders o   ON o.id = oi.order_id AND o.status = 'paid'
JOIN products p ON p.id = oi.product_id
GROUP BY p.id, p.name
ORDER BY total_qty DESC, p.id
LIMIT 5;

SELECT c.id, c.email, c.name
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);

CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order   ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_orders_paid ON orders (id) WHERE status = 'paid';
