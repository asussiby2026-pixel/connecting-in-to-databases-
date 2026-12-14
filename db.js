const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = path.join(__dirname, 'app.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

/**
 * Open a SQLite database connection, enforce foreign keys, and apply schema.sql.
 * @param {string} [dbPath] - File path for the SQLite database or ':memory:'.
 * @returns {DatabaseSync}
 */
function openDatabase(dbPath = DEFAULT_DB_PATH) {
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA foreign_keys = ON;');
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);
    return db;
}

/**
 * Execute all SQL statements in a .sql file.
 * @param {DatabaseSync} db
 * @param {string} filePath
 */
function runSqlFile(db, filePath) {
    const sql = fs.readFileSync(filePath, 'utf8');
    db.exec(sql);
}

/**
 * Execute a callback inside a SQLite transaction, rolling back on failure.
 * @template T
 * @param {DatabaseSync} db
 * @param {() => T} fn
 * @returns {T}
 */
function withTransaction(db, fn) {
    db.exec('BEGIN TRANSACTION;');
    try {
        const result = fn();
        db.exec('COMMIT;');
        return result;
    } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
    }
}

/**
 * Insert a new user.
 * @param {DatabaseSync} db
 * @param {{ username: string, email: string, role?: 'customer' | 'admin' }} user
 * @returns {number | bigint} Inserted row ID
 */
function createUser(db, { username, email, role = 'customer' }) {
    const stmt = db.prepare(
        'INSERT INTO users (username, email, role) VALUES (?, ?, ?)'
    );
    const info = stmt.run(username, email, role);
    return info.lastInsertRowid;
}

/**
 * Fetch a user by username.
 * @param {DatabaseSync} db
 * @param {string} username
 */
function getUserByUsername(db, username) {
    return db.prepare('SELECT * FROM users WHERE username = ?').get(username);
}

/**
 * List all users ordered by ID.
 * @param {DatabaseSync} db
 */
function listUsers(db) {
    return db.prepare('SELECT id, username, email, role, created_at FROM users ORDER BY id').all();
}

/**
 * Update a user's role.
 * @param {DatabaseSync} db
 * @param {string} username
 * @param {'customer' | 'admin'} role
 * @returns {number | bigint} Number of updated rows
 */
function updateUserRole(db, username, role) {
    const info = db
        .prepare('UPDATE users SET role = ? WHERE username = ?')
        .run(role, username);
    return info.changes;
}

/**
 * Delete a user by username.
 * @param {DatabaseSync} db
 * @param {string} username
 * @returns {number | bigint} Number of deleted rows
 */
function deleteUser(db, username) {
    const info = db.prepare('DELETE FROM users WHERE username = ?').run(username);
    return info.changes;
}

/**
 * Insert a product category (or return existing ID if already present).
 * @param {DatabaseSync} db
 * @param {{ name: string, description?: string | null }} category
 */
function createCategory(db, { name, description = null }) {
    const info = db
        .prepare('INSERT INTO categories (name, description) VALUES (?, ?)')
        .run(name, description);
    return info.lastInsertRowid;
}

/**
 * Insert a new product.
 * @param {DatabaseSync} db
 * @param {{ categoryId: number | bigint, name: string, price: number, stock?: number }} product
 */
function createProduct(db, { categoryId, name, price, stock = 0 }) {
    const info = db
        .prepare('INSERT INTO products (category_id, name, price, stock) VALUES (?, ?, ?, ?)')
        .run(categoryId, name, price, stock);
    return info.lastInsertRowid;
}

/**
 * List products joined with their category names.
 * @param {DatabaseSync} db
 */
function listProducts(db) {
    return db
        .prepare(`
            SELECT p.id, p.name, c.name AS category, p.price, p.stock
            FROM products p
            JOIN categories c ON p.category_id = c.id
            ORDER BY p.id
        `)
        .all();
}

/**
 * Adjust a product's stock by a signed delta. Rejects negative resulting stock.
 * @param {DatabaseSync} db
 * @param {number | bigint} productId
 * @param {number} delta
 * @returns {number | bigint} Number of updated rows
 */
function adjustProductStock(db, productId, delta) {
    const info = db
        .prepare('UPDATE products SET stock = stock + ? WHERE id = ? AND stock + ? >= 0')
        .run(delta, productId, delta);
    if (info.changes === 0) {
        throw new Error(`Unable to adjust stock for product ${productId} by ${delta}`);
    }
    return info.changes;
}

/**
 * Delete a product by ID.
 * @param {DatabaseSync} db
 * @param {number | bigint} productId
 */
function deleteProduct(db, productId) {
    const info = db.prepare('DELETE FROM products WHERE id = ?').run(productId);
    return info.changes;
}

/**
 * Place an order transactionally: inserts order, order_items, and decrements stock.
 * @param {DatabaseSync} db
 * @param {number | bigint} userId
 * @param {Array<{ productId: number | bigint, quantity: number }>} items
 */
function placeOrder(db, userId, items) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new Error('Order must contain at least one item');
    }

    return withTransaction(db, () => {
        const selectProduct = db.prepare('SELECT id, price, stock FROM products WHERE id = ?');
        let totalAmount = 0;
        const resolvedItems = [];

        for (const item of items) {
            if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
                throw new Error(`Invalid quantity ${item.quantity} for product ${item.productId}`);
            }
            const product = selectProduct.get(item.productId);
            if (!product) {
                throw new Error(`Product ${item.productId} not found`);
            }
            if (product.stock < item.quantity) {
                throw new Error(`Insufficient stock for product ${item.productId}`);
            }
            totalAmount += product.price * item.quantity;
            resolvedItems.push({
                productId: product.id,
                quantity: item.quantity,
                unitPrice: product.price,
            });
        }

        const orderInfo = db
            .prepare('INSERT INTO orders (user_id, status, total_amount) VALUES (?, ?, ?)')
            .run(userId, 'pending', Number(totalAmount.toFixed(2)));
        const orderId = orderInfo.lastInsertRowid;

        const insertItem = db.prepare(
            'INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)'
        );
        for (const item of resolvedItems) {
            insertItem.run(orderId, item.productId, item.quantity, item.unitPrice);
            adjustProductStock(db, item.productId, -item.quantity);
        }

        return orderId;
    });
}

/**
 * Update an order's status.
 * @param {DatabaseSync} db
 * @param {number | bigint} orderId
 * @param {'pending' | 'paid' | 'shipped' | 'cancelled'} status
 */
function updateOrderStatus(db, orderId, status) {
    const info = db
        .prepare('UPDATE orders SET status = ? WHERE id = ?')
        .run(status, orderId);
    return info.changes;
}

/**
 * Return order summaries joined with customer info and item aggregates.
 * @param {DatabaseSync} db
 */
function getOrderSummaries(db) {
    return db
        .prepare(`
            SELECT
                o.id AS order_id,
                u.username,
                o.status,
                COUNT(oi.id) AS item_count,
                ROUND(SUM(oi.quantity * oi.unit_price), 2) AS total_amount
            FROM orders o
            JOIN users u ON o.user_id = u.id
            LEFT JOIN order_items oi ON oi.order_id = o.id
            GROUP BY o.id, u.username, o.status
            ORDER BY o.id
        `)
        .all();
}

module.exports = {
    DEFAULT_DB_PATH,
    openDatabase,
    runSqlFile,
    withTransaction,
    createUser,
    getUserByUsername,
    listUsers,
    updateUserRole,
    deleteUser,
    createCategory,
    createProduct,
    listProducts,
    adjustProductStock,
    deleteProduct,
    placeOrder,
    updateOrderStatus,
    getOrderSummaries,
};
