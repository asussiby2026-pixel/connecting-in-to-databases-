-- SQLite Data Manipulation Language (DML) Script
-- Demonstrates INSERT, SELECT, UPDATE, and DELETE operations

BEGIN TRANSACTION;

-- 1. INSERT: Seed users
INSERT INTO users (username, email, role) VALUES
    ('alice', 'alice@example.com', 'admin'),
    ('bob', 'bob@example.com', 'customer'),
    ('charlie', 'charlie@example.com', 'customer')
ON CONFLICT(username) DO NOTHING;

-- 2. INSERT: Seed categories
INSERT INTO categories (name, description) VALUES
    ('Electronics', 'Gadgets, accessories, and devices'),
    ('Books', 'Technical and fiction books')
ON CONFLICT(name) DO NOTHING;

-- 3. INSERT: Seed products
INSERT INTO products (category_id, name, price, stock)
SELECT c.id, 'Wireless Mouse', 29.99, 50
FROM categories c WHERE c.name = 'Electronics'
AND NOT EXISTS (SELECT 1 FROM products p WHERE p.name = 'Wireless Mouse');

INSERT INTO products (category_id, name, price, stock)
SELECT c.id, 'Mechanical Keyboard', 89.50, 25
FROM categories c WHERE c.name = 'Electronics'
AND NOT EXISTS (SELECT 1 FROM products p WHERE p.name = 'Mechanical Keyboard');

INSERT INTO products (category_id, name, price, stock)
SELECT c.id, 'SQLite Internals Guide', 39.00, 15
FROM categories c WHERE c.name = 'Books'
AND NOT EXISTS (SELECT 1 FROM products p WHERE p.name = 'SQLite Internals Guide');

-- 4. INSERT: Create an order and order items for Bob
INSERT INTO orders (user_id, status, total_amount)
SELECT u.id, 'pending', 119.49
FROM users u WHERE u.username = 'bob'
AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, 1, p.price
FROM orders o
JOIN users u ON o.user_id = u.id
JOIN products p ON p.name = 'Wireless Mouse'
WHERE u.username = 'bob'
AND NOT EXISTS (
    SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_id = p.id
);

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, 1, p.price
FROM orders o
JOIN users u ON o.user_id = u.id
JOIN products p ON p.name = 'Mechanical Keyboard'
WHERE u.username = 'bob'
AND NOT EXISTS (
    SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_id = p.id
);

-- 5. UPDATE: Adjust product stock and mark Bob's order as paid
UPDATE products
SET stock = stock - 1
WHERE name IN ('Wireless Mouse', 'Mechanical Keyboard') AND stock > 0;

UPDATE orders
SET status = 'paid'
WHERE user_id = (SELECT id FROM users WHERE username = 'bob')
AND status = 'pending';

-- 6. DELETE: Remove a temporary/unneeded record example
INSERT INTO users (username, email, role)
VALUES ('temp_user', 'temp@example.com', 'customer')
ON CONFLICT(username) DO NOTHING;

DELETE FROM users
WHERE username = 'temp_user';

COMMIT;

-- 7. SELECT: Query joined data with aggregates
SELECT
    o.id AS order_id,
    u.username,
    o.status,
    COUNT(oi.id) AS item_count,
    ROUND(SUM(oi.quantity * oi.unit_price), 2) AS calculated_total
FROM orders o
JOIN users u ON o.user_id = u.id
JOIN order_items oi ON oi.order_id = o.id
GROUP BY o.id, u.username, o.status
ORDER BY o.id;
